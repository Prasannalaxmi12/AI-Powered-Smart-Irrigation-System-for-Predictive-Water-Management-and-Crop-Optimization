'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Navbar from '../../components/Navbar';
import VoiceAssistantModal from '../../components/VoiceAssistantModal';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../lib/api';
import {
  AnalyticsSummary,
  FieldItem,
  IrrigationScheduleItem,
  MoistureStatus,
  SensorHistoryPoint
} from '../../lib/types';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer
} from 'recharts';
import {
  BarChart3,
  FileSpreadsheet,
  FileText,
  Droplet,
  Droplets,
  Zap,
  IndianRupee,
  Leaf,
  Award,
  Cpu,
  ExternalLink,
  CheckCircle2,
  Activity,
  RefreshCw,
  AlertTriangle,
  Thermometer,
  Layers,
  Sprout
} from 'lucide-react';

/* -------------------------------------------------------------------------- */
/*  Types & constants                                                         */
/* -------------------------------------------------------------------------- */

type DailyTrend = AnalyticsSummary['daily_trends'][number];
type ModelComparison = Awaited<ReturnType<typeof api.getModelComparison>>;
type RangeDays = 7 | 14 | 30;

interface Resource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/** Validated sensor history point; any metric may be missing (null). */
interface HistoryPoint {
  timestamp: string;
  soil_moisture: number | null;
  soil_temp: number | null;
  air_temp: number | null;
  humidity: number | null;
  /** Only an explicit `false` from the API counts as a real sensor reading. */
  is_simulated: boolean;
}

type MetricKey = 'soil_moisture' | 'soil_temp' | 'air_temp' | 'humidity';
type SeriesRow = Record<string, string | number | null>;

const DAY_MS = 86400000;
const RANGE_OPTIONS: RangeDays[] = [7, 14, 30];
const FIELD_COLORS = ['#10b981', '#0284c7', '#d97706', '#7c3aed', '#e11d48', '#0f766e'];
const FOCUS_RING =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-agri-700 focus-visible:ring-offset-2';

const MOISTURE_META: Record<MoistureStatus, { label: string; badge: string }> = {
  CRITICAL_DRY: { label: 'Critical - Dry', badge: 'bg-red-50 text-red-800 border-red-200' },
  MODERATE: { label: 'Moderate', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  OPTIMAL: { label: 'Optimal', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  OVER_WATERED: { label: 'Over-watered', badge: 'bg-blue-50 text-blue-800 border-blue-200' }
};

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const toNumOrNull = (v: unknown): number | null => (isNum(v) ? v : null);

const fmt = (v: unknown, decimals = 0): string =>
  isNum(v) ? v.toLocaleString('en-IN', { maximumFractionDigits: decimals }) : 'N/A';

const sum = (values: Array<number | null | undefined>): number =>
  values.reduce<number>((acc, v) => (isNum(v) ? acc + v : acc), 0);

const fieldLabel = (f: FieldItem): string => f.name.split(' (')[0];

const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Monday of the week containing `d`. */
const weekStart = (d: Date): Date => {
  const x = startOfDay(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};

/**
 * Parses a trend label such as "2026-10-14" or "Oct 14". Labels without a year are
 * assumed to be the current year, or the previous year if that would be in the future.
 * Returns null when the label cannot be understood.
 */
function parseTrendDate(raw: unknown, now: Date): Date | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw) || /\d{4}/.test(raw)) {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(`${raw} ${now.getFullYear()}`);
  if (Number.isNaN(d.getTime())) return null;
  if (d.getTime() > now.getTime() + DAY_MS) d.setFullYear(d.getFullYear() - 1);
  return d;
}

function parseIsoDate(raw: unknown): Date | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(raw)) return null;
  const d = new Date(`${raw.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function sanitizeHistory(raw: SensorHistoryPoint[] | undefined | null): HistoryPoint[] {
  if (!Array.isArray(raw)) return [];
  const out: HistoryPoint[] = [];
  for (const p of raw) {
    if (!p || typeof p.timestamp !== 'string') continue;
    const point: HistoryPoint = {
      timestamp: p.timestamp,
      soil_moisture: toNumOrNull(p.soil_moisture),
      soil_temp: toNumOrNull(p.soil_temp),
      air_temp: toNumOrNull(p.air_temp),
      humidity: toNumOrNull(p.humidity),
      is_simulated: p.is_simulated !== false
    };
    if (
      point.soil_moisture !== null ||
      point.soil_temp !== null ||
      point.air_temp !== null ||
      point.humidity !== null
    ) {
      out.push(point);
    }
  }
  return out;
}

/** Turns a settled promise into a Resource, keeping the previous data on failure. */
function settle<T>(
  result: PromiseSettledResult<T>,
  message: string,
  prev: Resource<T>,
  valid: (v: T) => boolean = () => true
): Resource<T> {
  if (result.status === 'rejected') {
    console.error(message, result.reason);
    return { data: prev.data, loading: false, error: message };
  }
  if (!valid(result.value)) {
    return { data: prev.data, loading: false, error: `${message} (unexpected response)` };
  }
  return { data: result.value, loading: false, error: null };
}

/** Average of a metric across several fields, per timestamp. */
function averageSeries(lists: HistoryPoint[][], metric: MetricKey): SeriesRow[] {
  const map = new Map<string, { total: number; count: number }>();
  for (const list of lists) {
    for (const p of list) {
      const v = p[metric];
      if (v === null) continue;
      const entry = map.get(p.timestamp) ?? { total: 0, count: 0 };
      entry.total += v;
      entry.count += 1;
      map.set(p.timestamp, entry);
    }
  }
  return Array.from(map, ([timestamp, e]) => ({
    timestamp,
    value: Number((e.total / e.count).toFixed(1))
  }));
}

/** One column per field, rows keyed by timestamp. */
function mergeByTimestamp(series: Array<{ key: string; points: HistoryPoint[] }>, metric: MetricKey): SeriesRow[] {
  const rows = new Map<string, SeriesRow>();
  for (const s of series) {
    for (const p of s.points) {
      const row = rows.get(p.timestamp) ?? { timestamp: p.timestamp };
      row[s.key] = p[metric];
      rows.set(p.timestamp, row);
    }
  }
  return Array.from(rows.values());
}

function statsOf(rows: SeriesRow[]): { min: number; avg: number; max: number } | null {
  const values = rows.map((r) => r.value).filter(isNum);
  if (values.length === 0) return null;
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    avg: values.reduce((a, b) => a + b, 0) / values.length
  };
}

/* -------------------------------------------------------------------------- */
/*  Presentational components                                                 */
/* -------------------------------------------------------------------------- */

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 ${className}`}>{children}</div>
  );
}

function SectionTitle({
  icon,
  title,
  subtitle,
  right
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
      <div>
        <h3 className="flex items-center text-base font-black tracking-tight text-slate-900 sm:text-lg">
          <span className="mr-2 text-agri-700" aria-hidden="true">
            {icon}
          </span>
          {title}
        </h3>
        {subtitle && <p className="mt-0.5 text-xs font-medium text-slate-500">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

function Banner({
  tone,
  children,
  onRetry
}: {
  tone: 'error' | 'warn' | 'info';
  children: React.ReactNode;
  onRetry?: () => void;
}) {
  const cls =
    tone === 'error'
      ? 'border-red-200 bg-red-50 text-red-800'
      : tone === 'warn'
        ? 'border-amber-200 bg-amber-50 text-amber-900'
        : 'border-slate-200 bg-slate-50 text-slate-700';
  return (
    <div role={tone === 'info' ? 'status' : 'alert'} className={`flex items-start gap-2 rounded-2xl border p-3 text-xs font-medium ${cls}`}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="flex-1">{children}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={`rounded-lg border border-current px-2 py-0.5 text-[11px] font-bold ${FOCUS_RING}`}
        >
          Retry
        </button>
      )}
    </div>
  );
}

function ChartFrame({
  loading,
  empty,
  emptyText,
  heightClass = 'h-72',
  children
}: {
  loading: boolean;
  empty: boolean;
  emptyText: string;
  heightClass?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`w-full ${heightClass}`}>
      {loading ? (
        <div className="h-full w-full animate-pulse rounded-2xl bg-slate-100" aria-label="Loading chart" />
      ) : empty ? (
        <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 text-center text-sm text-slate-500">
          <Activity className="mb-2 h-5 w-5 text-slate-400" aria-hidden="true" />
          <span className="max-w-xs px-4">{emptyText}</span>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

interface ChartTipProps {
  active?: boolean;
  payload?: Array<{ name?: string | number; value?: number | string | null; color?: string }>;
  label?: string | number;
  unit?: string;
  decimals?: number;
}

function ChartTip({ active, payload, label, unit = '', decimals = 1 }: ChartTipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl bg-slate-900 px-3 py-2 text-xs text-white shadow-lg">
      <div className="mb-1 font-semibold">{label}</div>
      {payload.map((p, i) => (
        <div key={`${p.name}-${i}`} className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} aria-hidden="true" />
          <span>{p.name}:</span>
          <strong>{isNum(p.value) ? `${fmt(p.value, decimals)}${unit}` : 'N/A'}</strong>
        </div>
      ))}
    </div>
  );
}

function StatCard({
  label,
  value,
  unit,
  note,
  icon,
  tone,
  loading
}: {
  label: string;
  value: string;
  unit?: string;
  note?: string;
  icon: React.ReactNode;
  tone: string;
  loading: boolean;
}) {
  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-bold uppercase text-slate-600">{label}</span>
        <span className={tone} aria-hidden="true">
          {icon}
        </span>
      </div>
      {loading ? (
        <div className="h-8 w-24 animate-pulse rounded-lg bg-slate-100" aria-label={`Loading ${label}`} />
      ) : (
        <div className="text-2xl font-black text-slate-900 sm:text-3xl">
          {value}
          {unit && value !== 'N/A' && <span className="ml-1 text-xs font-bold text-slate-500">{unit}</span>}
        </div>
      )}
      {note && <p className="mt-1 text-xs font-semibold text-slate-500">{note}</p>}
    </div>
  );
}

function SimBadge({ state }: { state: 'sensor' | 'simulated' | 'mixed' | 'none' }) {
  if (state === 'none') return null;
  const real = state === 'sensor';
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full border px-2.5 py-1 text-[11px] font-bold ${
        real ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'
      }`}
      title="Based on the is_simulated flag returned with each sensor reading"
    >
      {real ? 'Real sensor data' : state === 'mixed' ? 'Mixed real and simulated data' : 'Simulated sensor data'}
    </span>
  );
}

function EnvChart({
  title,
  unit,
  name,
  color,
  rows,
  loading,
  domain
}: {
  title: string;
  unit: string;
  name: string;
  color: string;
  rows: SeriesRow[];
  loading: boolean;
  domain?: [number, number];
}) {
  const stats = statsOf(rows);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h4 className="mb-2 text-sm font-bold text-slate-900">{title}</h4>
      <ChartFrame loading={loading} empty={rows.length === 0} emptyText={`No ${name.toLowerCase()} readings available`} heightClass="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="timestamp" stroke="#94a3b8" fontSize={10} tickLine={false} interval="preserveStartEnd" minTickGap={36} />
            <YAxis
              stroke="#94a3b8"
              fontSize={10}
              width={46}
              unit={unit}
              domain={domain ?? ['auto', 'auto']}
              label={{ value: `${name} (${unit})`, angle: -90, position: 'insideLeft', fill: '#64748b', fontSize: 10, offset: 14 }}
            />
            <Tooltip content={<ChartTip unit={unit} />} />
            <Line type="monotone" dataKey="value" name={name} stroke={color} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartFrame>
      {stats && !loading && (
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
          {[
            { k: 'Min', v: stats.min },
            { k: 'Avg', v: stats.avg },
            { k: 'Max', v: stats.max }
          ].map((s) => (
            <div key={s.k} className="rounded-xl bg-slate-50 p-2">
              <dt className="font-semibold text-slate-500">{s.k}</dt>
              <dd className="font-black text-slate-900">
                {fmt(s.v, 1)}
                {unit}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Per-field current moisture marker against its target band. */
function MoistureComparison({ fields }: { fields: FieldItem[] }) {
  const scaleMax = Math.max(
    60,
    Math.ceil(Math.max(...fields.map((f) => Math.max(f.latest_moisture ?? 0, f.target_moisture_max ?? 0))) / 10) * 10
  );
  return (
    <ul className="space-y-4">
      {fields.map((f) => {
        const valid = isNum(f.latest_moisture) && isNum(f.target_moisture_min) && isNum(f.target_moisture_max);
        const meta = MOISTURE_META[f.moisture_status] ?? MOISTURE_META.OPTIMAL;
        return (
          <li key={f.id}>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800">{fieldLabel(f)}</span>
              <span className="flex items-center gap-2">
                <span className="font-black text-slate-900">{isNum(f.latest_moisture) ? `${f.latest_moisture.toFixed(1)}%` : 'Data unavailable'}</span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}>{meta.label}</span>
              </span>
            </div>
            {valid ? (
              <div
                className="relative h-3 rounded-full bg-slate-100"
                role="img"
                aria-label={`${fieldLabel(f)}: current ${f.latest_moisture}%, target ${f.target_moisture_min}% to ${f.target_moisture_max}%`}
              >
                <div
                  className="absolute top-0 h-3 rounded-full bg-emerald-200"
                  style={{
                    left: `${(f.target_moisture_min / scaleMax) * 100}%`,
                    width: `${((f.target_moisture_max - f.target_moisture_min) / scaleMax) * 100}%`
                  }}
                />
                <div
                  className="absolute -top-1 h-5 w-1.5 rounded-full bg-agri-900"
                  style={{ left: `calc(${Math.min(100, Math.max(0, (f.latest_moisture / scaleMax) * 100))}% - 3px)` }}
                />
              </div>
            ) : (
              <div className="h-3 rounded-full bg-slate-100" />
            )}
            <div className="mt-1 text-[11px] text-slate-500">
              Target {fmt(f.target_moisture_min, 1)}% - {fmt(f.target_moisture_max, 1)}%
            </div>
          </li>
        );
      })}
      <li className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-[11px] font-medium text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-full bg-emerald-200" /> Target range
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-1.5 rounded-full bg-agri-900" /> Current moisture
        </span>
      </li>
    </ul>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                      */
/* -------------------------------------------------------------------------- */

export default function AnalyticsPage() {
  const { t } = useLanguage();
  const [analytics, setAnalytics] = useState<Resource<AnalyticsSummary>>({ data: null, loading: true, error: null });
  const [fields, setFields] = useState<Resource<FieldItem[]>>({ data: null, loading: true, error: null });
  const [schedules, setSchedules] = useState<Resource<IrrigationScheduleItem[]>>({ data: null, loading: true, error: null });
  const [mlflow, setMlflow] = useState<Resource<ModelComparison>>({ data: null, loading: true, error: null });
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);

  const [rangeDays, setRangeDays] = useState<RangeDays>(30);
  const [selectedFieldId, setSelectedFieldId] = useState<number | 'all'>('all');
  const [asOf, setAsOf] = useState<Date>(() => new Date());
  const [reloadToken, setReloadToken] = useState(0);

  const [historyByField, setHistoryByField] = useState<Record<number, HistoryPoint[]>>({});
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyFailures, setHistoryFailures] = useState(0);

  const mounted = useRef(true);
  const historyCache = useRef(new Map<string, HistoryPoint[]>());

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /* ------------------------------ Data loading ----------------------------- */

  const loadCore = useCallback(async () => {
    setAsOf(new Date());
    setAnalytics((p) => ({ ...p, loading: true }));
    setFields((p) => ({ ...p, loading: true }));
    setSchedules((p) => ({ ...p, loading: true }));
    setMlflow((p) => ({ ...p, loading: true }));

    const [a, f, s, m] = await Promise.allSettled([
      api.getAnalytics(),
      api.getFields(),
      api.getSchedules('all'),
      api.getModelComparison()
    ]);
    if (!mounted.current) return;

    setAnalytics((p) => settle(a, 'Could not load analytics summary.', p, (v) => !!v && typeof v === 'object' && !!v.summary));
    setFields((p) => settle(f, 'Could not load fields.', p, (v) => Array.isArray(v)));
    setSchedules((p) => settle(s, 'Could not load irrigation schedules.', p, (v) => Array.isArray(v)));
    setMlflow((p) => settle(m, 'Could not load model comparison.', p, (v) => !!v && Array.isArray(v.models)));
  }, []);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  const handleRefresh = () => {
    historyCache.current.clear();
    setReloadToken((n) => n + 1);
    void loadCore();
  };

  // Sensor history for every field, for the selected range (the API supports a `days` parameter).
  const fieldList = fields.data;
  useEffect(() => {
    if (fieldList === null) return;
    if (fieldList.length === 0) {
      setHistoryByField({});
      setHistoryLoading(false);
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);

    Promise.allSettled(
      fieldList.map(async (f) => {
        const key = `${f.id}:${rangeDays}`;
        const cached = historyCache.current.get(key);
        if (cached) return { id: f.id, points: cached };
        const res = await api.getSensorHistory(f.id, rangeDays);
        const points = sanitizeHistory(res?.data);
        historyCache.current.set(key, points);
        return { id: f.id, points };
      })
    ).then((results) => {
      if (cancelled || !mounted.current) return;
      const next: Record<number, HistoryPoint[]> = {};
      let failures = 0;
      for (const r of results) {
        if (r.status === 'fulfilled') next[r.value.id] = r.value.points;
        else failures += 1;
      }
      setHistoryByField(next);
      setHistoryFailures(failures);
      setHistoryLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [fieldList, rangeDays, reloadToken]);

  /* ----------------------------- Derived values ---------------------------- */

  const cutoff = useMemo(() => startOfDay(asOf).getTime() - (rangeDays - 1) * DAY_MS, [asOf, rangeDays]);

  const allFields = useMemo(() => fields.data ?? [], [fields.data]);
  const selectedFields = useMemo(
    () => (selectedFieldId === 'all' ? allFields : allFields.filter((f) => f.id === selectedFieldId)),
    [allFields, selectedFieldId]
  );
  const singleField = selectedFieldId === 'all' ? null : (selectedFields[0] ?? null);

  // Water trend rows within the selected range (farm-wide; the API has no per-field breakdown).
  const trend = useMemo(() => {
    const rows = (analytics.data?.daily_trends ?? []).filter((r): r is DailyTrend => !!r && typeof r.date === 'string');
    const parsed = rows.map((row) => ({ row, date: parseTrendDate(row.date, asOf) }));
    const filterApplied = parsed.length > 0 && parsed.every((p) => p.date !== null);
    const inRange = filterApplied ? parsed.filter((p) => (p.date as Date).getTime() >= cutoff) : parsed;
    return { total: rows.length, filterApplied, parsed: inRange, rows: inRange.map((p) => p.row) };
  }, [analytics.data, asOf, cutoff]);

  const rangeTotals = useMemo(() => {
    const used = sum(trend.rows.map((r) => r.water_used));
    const baseline = sum(trend.rows.map((r) => r.baseline));
    const saved = sum(trend.rows.map((r) => r.water_saved));
    const power = sum(trend.rows.map((r) => r.electricity_saved_kwh));
    return { used, baseline, saved, power, savingsPct: baseline > 0 ? (saved / baseline) * 100 : null };
  }, [trend.rows]);

  const weekly = useMemo(() => {
    if (!trend.filterApplied) return null;
    const map = new Map<number, { label: string; water_used: number; baseline: number; water_saved: number }>();
    for (const p of trend.parsed) {
      const d = p.date as Date;
      const start = weekStart(d);
      const key = start.getTime();
      const entry = map.get(key) ?? {
        label: `Week of ${start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
        water_used: 0,
        baseline: 0,
        water_saved: 0
      };
      entry.water_used += isNum(p.row.water_used) ? p.row.water_used : 0;
      entry.baseline += isNum(p.row.baseline) ? p.row.baseline : 0;
      entry.water_saved += isNum(p.row.water_saved) ? p.row.water_saved : 0;
      map.set(key, entry);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, v]) => v);
  }, [trend]);

  // Schedules within the selected range, plus field filter.
  const scheduleStats = useMemo(() => {
    const inRange = (schedules.data ?? []).filter((s) => {
      const d = parseIsoDate(s.scheduled_date);
      return d !== null && d.getTime() >= cutoff;
    });
    const scoped = selectedFieldId === 'all' ? inRange : inRange.filter((s) => s.field_id === selectedFieldId);

    const blank = () => ({ completed: 0, pending: 0, skipped: 0, completedCount: 0 });
    const addTo = (acc: ReturnType<typeof blank>, s: IrrigationScheduleItem) => {
      const liters = isNum(s.water_volume_liters) ? s.water_volume_liters : 0;
      if (s.status === 'COMPLETED') {
        acc.completed += liters;
        acc.completedCount += 1;
      } else if (s.status === 'PENDING' || s.status === 'RUNNING') {
        acc.pending += liters;
      } else if (s.status === 'SKIPPED') {
        acc.skipped += liters;
      }
    };

    const byField = new Map<number, ReturnType<typeof blank>>();
    for (const s of inRange) {
      const acc = byField.get(s.field_id) ?? blank();
      addTo(acc, s);
      byField.set(s.field_id, acc);
    }

    const byDate = new Map<string, ReturnType<typeof blank>>();
    for (const s of scoped) {
      const key = s.scheduled_date.slice(0, 10);
      const acc = byDate.get(key) ?? blank();
      addTo(acc, s);
      byDate.set(key, acc);
    }

    const total = blank();
    scoped.forEach((s) => addTo(total, s));

    return {
      scopedCount: scoped.length,
      total,
      byField,
      dateRows: Array.from(byDate.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, v]) => ({ date, ...v }))
    };
  }, [schedules.data, cutoff, selectedFieldId]);

  const fieldVolumeRows = useMemo(
    () =>
      selectedFields.map((f) => {
        const v = scheduleStats.byField.get(f.id);
        return { name: fieldLabel(f), completed: v?.completed ?? 0, pending: v?.pending ?? 0, skipped: v?.skipped ?? 0 };
      }),
    [selectedFields, scheduleStats.byField]
  );

  // Sensor-derived analytics
  const selectedHistory = useMemo(
    () => selectedFields.map((f) => ({ field: f, points: historyByField[f.id] ?? [] })),
    [selectedFields, historyByField]
  );

  const sensorState = useMemo(() => {
    const all = selectedHistory.flatMap((h) => h.points);
    if (all.length === 0) return 'none' as const;
    const simulated = all.filter((p) => p.is_simulated).length;
    if (simulated === 0) return 'sensor' as const;
    return simulated === all.length ? ('simulated' as const) : ('mixed' as const);
  }, [selectedHistory]);

  const moistureRows = useMemo(
    () => mergeByTimestamp(selectedHistory.map((h) => ({ key: `f${h.field.id}`, points: h.points })), 'soil_moisture'),
    [selectedHistory]
  );

  const envLists = useMemo(() => selectedHistory.map((h) => h.points), [selectedHistory]);
  const soilTempRows = useMemo(() => averageSeries(envLists, 'soil_temp'), [envLists]);
  const airTempRows = useMemo(() => averageSeries(envLists, 'air_temp'), [envLists]);
  const humidityRows = useMemo(() => averageSeries(envLists, 'humidity'), [envLists]);

  const timeInRange = useMemo(
    () =>
      selectedHistory
        .map(({ field, points }) => {
          const vals = points.map((p) => p.soil_moisture).filter(isNum);
          if (vals.length === 0 || !isNum(field.target_moisture_min) || !isNum(field.target_moisture_max)) return null;
          const below = vals.filter((v) => v < field.target_moisture_min).length;
          const above = vals.filter((v) => v > field.target_moisture_max).length;
          const pct = (n: number) => Number(((n / vals.length) * 100).toFixed(1));
          return {
            id: field.id,
            name: fieldLabel(field),
            below: pct(below),
            inRange: pct(vals.length - below - above),
            above: pct(above),
            avg: vals.reduce((a, b) => a + b, 0) / vals.length
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null),
    [selectedHistory]
  );

  const optimalFields = allFields.filter((f) => f.moisture_status === 'OPTIMAL').length;
  const summary = analytics.data?.summary ?? null;
  const coreLoading = analytics.loading && !analytics.data;
  const hasModels = !!mlflow.data && mlflow.data.models.length > 0;
  const averageLabel = selectedFields.length > 1 ? `Average across ${selectedFields.length} fields` : singleField ? fieldLabel(singleField) : '';

  /* --------------------------------- Render -------------------------------- */

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar onOpenVoiceModal={() => setIsVoiceOpen(true)} />

      <main className="mx-auto max-w-7xl space-y-6 px-3 py-6 sm:px-6 lg:px-8">
        {/* Top Header & Export Buttons */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div>
            <h1 className="flex items-center text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
              <BarChart3 className="mr-2 h-6 w-6 text-agri-700" aria-hidden="true" />
              {t('navAnalytics')} & Optimization Reports
            </h1>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Historical water conservation, energy reductions, and downloadable field records
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              aria-label="Reload analytics data"
              className={`flex items-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 sm:text-sm ${FOCUS_RING}`}
            >
              <RefreshCw
                className={`h-4 w-4 ${analytics.loading || fields.loading || schedules.loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <a
              href={api.getCsvReportUrl()}
              download
              className={`flex items-center space-x-1.5 rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 sm:text-sm ${FOCUS_RING}`}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>{t('downloadCsv')}</span>
            </a>
            <a
              href={api.getPdfReportUrl()}
              download
              className={`flex items-center space-x-1.5 rounded-2xl bg-agri-800 px-3.5 py-2 text-xs font-bold text-white shadow-md transition-colors hover:bg-agri-900 sm:text-sm ${FOCUS_RING}`}
            >
              <FileText className="h-4 w-4 text-agri-200" aria-hidden="true" />
              <span>{t('downloadPdf')}</span>
            </a>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <label htmlFor="analytics-field" className="text-xs font-bold text-slate-600">
              Field
            </label>
            <select
              id="analytics-field"
              value={selectedFieldId}
              onChange={(e) => setSelectedFieldId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
              disabled={allFields.length === 0}
              className={`rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 disabled:opacity-60 sm:text-sm ${FOCUS_RING}`}
            >
              <option value="all">All fields</option>
              {allFields.map((f) => (
                <option key={f.id} value={f.id}>
                  {fieldLabel(f)} ({f.crop_type})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2" role="group" aria-label="Date range">
            <span className="text-xs font-bold text-slate-600">Date range</span>
            {RANGE_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={rangeDays === d}
                onClick={() => setRangeDays(d)}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${FOCUS_RING} ${
                  rangeDays === d ? 'border-agri-900 bg-agri-800 text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Last {d} days
              </button>
            ))}
          </div>
        </div>

        {/* Errors */}
        <div className="space-y-2">
          {analytics.error && <Banner tone="error" onRetry={() => void loadCore()}>{analytics.error}</Banner>}
          {fields.error && <Banner tone="error" onRetry={() => void loadCore()}>{fields.error}</Banner>}
          {schedules.error && <Banner tone="error" onRetry={() => void loadCore()}>{schedules.error}</Banner>}
          {historyFailures > 0 && (
            <Banner tone="warn" onRetry={handleRefresh}>
              Sensor history could not be loaded for {historyFailures} field{historyFailures > 1 ? 's' : ''}.
            </Banner>
          )}
          {analytics.data && trend.total > 0 && !trend.filterApplied && (
            <Banner tone="info">
              The date range could not be applied to the water usage trend because its date labels were not recognised. All available
              entries are shown.
            </Banner>
          )}
          {singleField && (
            <Banner tone="info">
              Water savings, weekly totals and electricity figures come from farm-wide totals; the API does not break them down per field.
              Irrigation volumes, moisture and environment charts follow the selected field.
            </Banner>
          )}
        </div>

        {/* Analytics overview (selected range) */}
        <section aria-label="Analytics overview" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard
            label="Water Used"
            value={trend.rows.length > 0 ? fmt(rangeTotals.used) : 'N/A'}
            unit="L"
            note={`Last ${rangeDays} days, AI irrigation`}
            icon={<Droplet className="h-4 w-4" />}
            tone="text-sky-600"
            loading={coreLoading}
          />
          <StatCard
            label="Water Saved"
            value={trend.rows.length > 0 ? fmt(rangeTotals.saved) : 'N/A'}
            unit="L"
            note={rangeTotals.savingsPct !== null ? `${rangeTotals.savingsPct.toFixed(1)}% vs flood baseline` : `Last ${rangeDays} days`}
            icon={<Droplets className="h-4 w-4" />}
            tone="text-emerald-600"
            loading={coreLoading}
          />
          <StatCard
            label="Irrigation Efficiency"
            value={summary ? fmt(summary.irrigation_efficiency_score, 1) : 'N/A'}
            unit="score"
            note="API summary (not date-filtered)"
            icon={<Award className="h-4 w-4" />}
            tone="text-amber-600"
            loading={coreLoading}
          />
          <StatCard
            label="Active Fields"
            value={summary ? fmt(summary.active_fields) : 'N/A'}
            note={allFields.length > 0 ? `${optimalFields} of ${allFields.length} fields in optimal moisture` : 'API summary'}
            icon={<Sprout className="h-4 w-4" />}
            tone="text-agri-700"
            loading={coreLoading}
          />
        </section>

        {/* Existing savings cards (API summary) */}
        <section aria-label="Savings summary" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard
            label="Water Conserved"
            value={summary ? fmt(summary.total_water_saved_liters) : 'N/A'}
            unit="L"
            note={summary && isNum(summary.savings_percentage) ? `${summary.savings_percentage}% vs flood watering` : undefined}
            icon={<Droplet className="h-4 w-4" fill="#0ea5e9" />}
            tone="text-sky-500"
            loading={coreLoading}
          />
          <StatCard
            label="Power Conserved"
            value={summary ? fmt(summary.electricity_saved_kwh, 1) : 'N/A'}
            unit="kWh"
            note="Pumping runtime reduced"
            icon={<Zap className="h-4 w-4" fill="#f59e0b" />}
            tone="text-amber-500"
            loading={coreLoading}
          />
          <StatCard
            label="Tariff Savings"
            value={summary && isNum(summary.cost_saved_inr) ? `₹${fmt(summary.cost_saved_inr)}` : 'N/A'}
            note="Direct electricity cost savings"
            icon={<IndianRupee className="h-4 w-4" />}
            tone="text-emerald-600"
            loading={coreLoading}
          />
          <StatCard
            label="Carbon Offset"
            value={summary ? fmt(summary.carbon_offset_kg, 1) : 'N/A'}
            unit="kg CO₂"
            note="Clean solar/grid savings"
            icon={<Leaf className="h-4 w-4" />}
            tone="text-green-600"
            loading={coreLoading}
          />
        </section>

        {/* Water usage analytics */}
        <Card>
          <SectionTitle
            icon={<Droplet className="h-5 w-5" />}
            title="Daily Water Consumption: AI Optimization vs Conventional Flood Baseline"
            subtitle="Demonstrating water conserved through micro-dosing and rain guard deferrals (farm-wide)"
          />
          <ChartFrame
            loading={coreLoading}
            empty={trend.rows.length === 0}
            emptyText={
              analytics.data
                ? `No water usage entries in the last ${rangeDays} days.`
                : 'Water usage data is unavailable.'
            }
            heightClass="h-72 sm:h-80"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend.rows} margin={{ top: 20, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={11}
                  width={56}
                  unit="L"
                  label={{ value: 'Water (L)', angle: -90, position: 'insideLeft', fill: '#64748b', fontSize: 10, offset: 4 }}
                />
                <Tooltip content={<ChartTip unit=" L" decimals={0} />} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                <Bar dataKey="baseline" fill="#cbd5e1" name="Traditional Flood Irrigation (L)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="water_used" fill="#2e7d32" name="AI Precision Irrigation (L)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="water_saved" fill="#38bdf8" name="Water Conserved (L)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartFrame>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <SectionTitle icon={<BarChart3 className="h-5 w-5" />} title="Weekly Water Consumption" subtitle="Totals grouped by calendar week (Monday start)" />
            <ChartFrame
              loading={coreLoading}
              empty={!weekly || weekly.length === 0}
              emptyText={weekly === null ? 'Weekly totals need recognisable dates in the trend data.' : `No entries in the last ${rangeDays} days.`}
              heightClass="h-64"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekly ?? []} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={10} width={56} unit="L" />
                  <Tooltip content={<ChartTip unit=" L" decimals={0} />} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="baseline" fill="#cbd5e1" name="Flood baseline (L)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="water_used" fill="#2e7d32" name="AI applied (L)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartFrame>
          </Card>

          <Card>
            <SectionTitle icon={<Droplets className="h-5 w-5" />} title="Water Savings Comparison" subtitle={`Totals for the last ${rangeDays} days`} />
            {coreLoading ? (
              <div className="h-52 animate-pulse rounded-2xl bg-slate-100" aria-label="Loading comparison" />
            ) : trend.rows.length === 0 || rangeTotals.baseline <= 0 ? (
              <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-slate-200 px-4 text-center text-sm text-slate-500">
                No baseline data available to compare in this range.
              </div>
            ) : (
              <div className="space-y-5">
                {[
                  { label: 'Conventional flood baseline', value: rangeTotals.baseline, bar: 'bg-slate-300' },
                  { label: 'AI precision irrigation', value: rangeTotals.used, bar: 'bg-agri-700' },
                  { label: 'Water conserved', value: rangeTotals.saved, bar: 'bg-sky-400' }
                ].map((row) => (
                  <div key={row.label}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-semibold text-slate-700">{row.label}</span>
                      <span className="font-black text-slate-900">{fmt(row.value)} L</span>
                    </div>
                    <div className="h-3 rounded-full bg-slate-100">
                      <div className={`h-3 rounded-full ${row.bar}`} style={{ width: `${Math.min(100, (row.value / rangeTotals.baseline) * 100)}%` }} />
                    </div>
                  </div>
                ))}
                {rangeTotals.savingsPct !== null && (
                  <div className="rounded-2xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800">
                    {rangeTotals.savingsPct.toFixed(1)}% less water than the flood-irrigation baseline over this period.
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>

        {/* Irrigation usage (schedules) */}
        <Card>
          <SectionTitle
            icon={<Activity className="h-5 w-5" />}
            title="Irrigation Usage Trends"
            subtitle={`Scheduled irrigation volume from the schedules API, last ${rangeDays} days${singleField ? ` - ${fieldLabel(singleField)}` : ''}`}
            right={
              !schedules.loading && scheduleStats.scopedCount > 0 ? (
                <span className="text-xs font-semibold text-slate-600">
                  {scheduleStats.total.completedCount} completed cycles - {fmt(scheduleStats.total.completed)} L applied
                </span>
              ) : undefined
            }
          />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <h4 className="mb-2 text-sm font-bold text-slate-900">Volume by date and status</h4>
              <ChartFrame
                loading={schedules.loading && !schedules.data}
                empty={scheduleStats.dateRows.length === 0}
                emptyText={schedules.data ? 'No irrigation schedules in the selected range.' : 'Schedule data is unavailable.'}
                heightClass="h-64"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={scheduleStats.dateRows} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={10} tickLine={false} minTickGap={24} />
                    <YAxis stroke="#94a3b8" fontSize={10} width={56} unit="L" />
                    <Tooltip content={<ChartTip unit=" L" decimals={0} />} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="completed" stackId="v" fill="#2e7d32" name="Completed (L)" />
                    <Bar dataKey="pending" stackId="v" fill="#f59e0b" name="Pending / running (L)" />
                    <Bar dataKey="skipped" stackId="v" fill="#cbd5e1" name="Skipped (L)" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartFrame>
            </div>

            <div>
              <h4 className="mb-2 text-sm font-bold text-slate-900">Volume by field</h4>
              <ChartFrame
                loading={(schedules.loading && !schedules.data) || (fields.loading && !fields.data)}
                empty={fieldVolumeRows.length === 0 || scheduleStats.scopedCount === 0}
                emptyText={schedules.data ? 'No irrigation schedules in the selected range.' : 'Schedule data is unavailable.'}
                heightClass="h-64"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fieldVolumeRows} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} tickLine={false} interval={0} />
                    <YAxis stroke="#94a3b8" fontSize={10} width={56} unit="L" />
                    <Tooltip content={<ChartTip unit=" L" decimals={0} />} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="completed" stackId="f" fill="#2e7d32" name="Completed (L)" />
                    <Bar dataKey="pending" stackId="f" fill="#f59e0b" name="Pending / running (L)" />
                    <Bar dataKey="skipped" stackId="f" fill="#cbd5e1" name="Skipped (L)" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartFrame>
            </div>
          </div>
        </Card>

        {/* Electricity (existing chart) */}
        <Card>
          <SectionTitle
            icon={<Zap className="h-5 w-5" />}
            title="Pumping Electricity Conserved (kWh)"
            subtitle="Reduced agricultural motor pump wear and rural grid load (farm-wide)"
            right={
              trend.rows.length > 0 ? (
                <span className="text-xs font-semibold text-slate-600">{fmt(rangeTotals.power, 1)} kWh in range</span>
              ) : undefined
            }
          />
          <ChartFrame
            loading={coreLoading}
            empty={trend.rows.length === 0}
            emptyText={analytics.data ? `No electricity entries in the last ${rangeDays} days.` : 'Electricity data is unavailable.'}
            heightClass="h-64"
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend.rows} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={11}
                  width={56}
                  unit=" kWh"
                  label={{ value: 'Energy (kWh)', angle: -90, position: 'insideLeft', fill: '#64748b', fontSize: 10, offset: -2 }}
                />
                <Tooltip content={<ChartTip unit=" kWh" />} />
                <Line type="monotone" dataKey="electricity_saved_kwh" stroke="#f59e0b" strokeWidth={3} dot={{ r: 4, fill: '#f59e0b' }} name="Energy Saved (kWh)" />
              </LineChart>
            </ResponsiveContainer>
          </ChartFrame>
        </Card>

        {/* Soil moisture analytics */}
        <Card>
          <SectionTitle
            icon={<Droplets className="h-5 w-5" />}
            title="Soil Moisture Analytics"
            subtitle={`Moisture trend, field comparison and time in target range, last ${rangeDays} days`}
            right={<SimBadge state={historyLoading ? 'none' : sensorState} />}
          />

          <h4 className="mb-2 text-sm font-bold text-slate-900">Soil moisture trend</h4>
          <ChartFrame
            loading={historyLoading || (fields.loading && !fields.data)}
            empty={moistureRows.length === 0}
            emptyText="No soil moisture readings available for the selected field and range."
            heightClass="h-72"
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={moistureRows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="timestamp" stroke="#94a3b8" fontSize={10} tickLine={false} interval="preserveStartEnd" minTickGap={40} />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={10}
                  width={46}
                  unit="%"
                  domain={['auto', 'auto']}
                  label={{ value: 'Soil moisture (%)', angle: -90, position: 'insideLeft', fill: '#64748b', fontSize: 10, offset: 14 }}
                />
                <Tooltip content={<ChartTip unit="%" />} />
                {selectedFields.length > 1 && <Legend wrapperStyle={{ fontSize: '11px' }} />}
                {singleField && isNum(singleField.target_moisture_min) && (
                  <ReferenceLine
                    y={singleField.target_moisture_min}
                    stroke="#ef4444"
                    strokeDasharray="4 4"
                    label={{ value: 'Drought Threshold', fill: '#ef4444', fontSize: 10, position: 'insideTopRight' }}
                  />
                )}
                {singleField && isNum(singleField.target_moisture_max) && (
                  <ReferenceLine
                    y={singleField.target_moisture_max}
                    stroke="#3b82f6"
                    strokeDasharray="4 4"
                    label={{ value: 'Field Capacity', fill: '#3b82f6', fontSize: 10, position: 'insideBottomRight' }}
                  />
                )}
                {selectedFields.map((f, i) => (
                  <Line
                    key={f.id}
                    type="monotone"
                    dataKey={`f${f.id}`}
                    name={fieldLabel(f)}
                    stroke={FIELD_COLORS[i % FIELD_COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </ChartFrame>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <h4 className="mb-3 text-sm font-bold text-slate-900">Field-wise moisture comparison</h4>
              {fields.loading && !fields.data ? (
                <div className="h-40 animate-pulse rounded-2xl bg-slate-100" aria-label="Loading fields" />
              ) : selectedFields.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">No fields available.</div>
              ) : (
                <MoistureComparison fields={selectedFields} />
              )}
            </div>

            <div>
              <h4 className="mb-2 text-sm font-bold text-slate-900">Moisture level analysis (time in target range)</h4>
              <ChartFrame
                loading={historyLoading}
                empty={timeInRange.length === 0}
                emptyText="Not enough moisture readings to analyse."
                heightClass="h-60"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={timeInRange} layout="vertical" margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} unit="%" stroke="#94a3b8" fontSize={10} />
                    <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={10} width={96} />
                    <Tooltip content={<ChartTip unit="%" />} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="below" stackId="t" fill="#ef4444" name="Below target" />
                    <Bar dataKey="inRange" stackId="t" fill="#10b981" name="In target" />
                    <Bar dataKey="above" stackId="t" fill="#3b82f6" name="Above target" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartFrame>
            </div>
          </div>
        </Card>

        {/* Environmental analytics */}
        <Card>
          <SectionTitle
            icon={<Thermometer className="h-5 w-5" />}
            title="Environmental Analytics"
            subtitle={`${averageLabel ? `${averageLabel} - ` : ''}last ${rangeDays} days`}
            right={<SimBadge state={historyLoading ? 'none' : sensorState} />}
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <EnvChart title="Soil Temperature Trend" name="Soil Temp" unit="°C" color="#b45309" rows={soilTempRows} loading={historyLoading} />
            <EnvChart title="Air Temperature Trend" name="Air Temp" unit="°C" color="#ea580c" rows={airTempRows} loading={historyLoading} />
            <div className="md:col-span-2">
              <EnvChart title="Humidity Analysis" name="Humidity" unit="%" color="#0284c7" rows={humidityRows} loading={historyLoading} domain={[0, 100]} />
            </div>
          </div>
        </Card>

        {/* Field-wise performance */}
        <Card>
          <SectionTitle
            icon={<Layers className="h-5 w-5" />}
            title="Field Performance"
            subtitle={`Per-field moisture and irrigation summary, last ${rangeDays} days`}
          />
          {fields.loading && !fields.data ? (
            <div className="h-40 animate-pulse rounded-2xl bg-slate-100" aria-label="Loading field performance" />
          ) : allFields.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              No fields available.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2.5">Field</th>
                    <th className="px-3 py-2.5">Moisture now</th>
                    <th className="px-3 py-2.5">Avg in range</th>
                    <th className="px-3 py-2.5">In target</th>
                    <th className="px-3 py-2.5">Applied (L)</th>
                    <th className="px-3 py-2.5">Cycles</th>
                    <th className="px-3 py-2.5">L / acre</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allFields.map((f) => {
                    const meta = MOISTURE_META[f.moisture_status] ?? MOISTURE_META.OPTIMAL;
                    const tir = timeInRange.find((r) => r.id === f.id);
                    const sched = scheduleStats.byField.get(f.id);
                    const litersPerAcre = sched && sched.completed > 0 && isNum(f.area_acres) && f.area_acres > 0 ? sched.completed / f.area_acres : null;
                    const isSel = selectedFieldId === f.id;
                    return (
                      <tr key={f.id} className={isSel ? 'bg-agri-50/60' : ''}>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedFieldId(isSel ? 'all' : f.id)}
                            aria-pressed={isSel}
                            className={`text-left ${FOCUS_RING} rounded-md`}
                          >
                            <span className="block font-bold text-slate-900">{fieldLabel(f)}</span>
                            <span className="text-[11px] text-slate-500">
                              {f.crop_type} - {f.growth_stage} - {fmt(f.area_acres, 1)} acres
                            </span>
                          </button>
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-mono font-bold">{isNum(f.latest_moisture) ? `${f.latest_moisture.toFixed(1)}%` : 'N/A'}</span>
                          <span className={`ml-2 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}>{meta.label}</span>
                        </td>
                        <td className="px-3 py-3 font-mono">{tir ? `${tir.avg.toFixed(1)}%` : 'N/A'}</td>
                        <td className="px-3 py-3 font-mono">{tir ? `${tir.inRange}%` : 'N/A'}</td>
                        <td className="px-3 py-3 font-mono">{sched ? fmt(sched.completed) : '0'}</td>
                        <td className="px-3 py-3 font-mono">{sched ? sched.completedCount : 0}</td>
                        <td className="px-3 py-3 font-mono">{litersPerAcre !== null ? fmt(litersPerAcre) : 'N/A'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* MLflow Tracking & Multi-Model Evaluation */}
        <Card className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <div className="rounded-xl bg-blue-50 p-2 text-blue-700">
                <Cpu className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="flex flex-wrap items-center gap-2 text-base font-black tracking-tight text-slate-900 sm:text-lg">
                  MLflow Experiment Tracking & Multi-Model Evaluation
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-800">
                    MLflow 3.x
                  </span>
                </h3>
                <p className="text-xs font-medium text-slate-500">
                  Experiment: <code className="font-mono font-bold text-blue-700">{mlflow.data?.experiment || 'Not available'}</code>
                  {mlflow.data?.tracking_uri && <> | Store: {mlflow.data.tracking_uri}</>}
                </p>
              </div>
            </div>

            <a
              href="http://127.0.0.1:5000"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-blue-700 ${FOCUS_RING}`}
            >
              <Activity className="h-4 w-4" aria-hidden="true" />
              <span>Open MLflow Dashboard</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          {mlflow.error && <Banner tone="error" onRetry={() => void loadCore()}>{mlflow.error}</Banner>}

          {mlflow.loading && !mlflow.data ? (
            <div className="h-28 animate-pulse rounded-2xl bg-slate-100" aria-label="Loading model comparison" />
          ) : !hasModels ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
              No model evaluation data available.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2.5">Model Architecture</th>
                    <th className="px-3 py-2.5">Role / Status</th>
                    <th className="px-3 py-2.5">Accuracy</th>
                    <th className="px-3 py-2.5">F1-Score</th>
                    <th className="px-3 py-2.5">MAE (L/m²)</th>
                    <th className="px-3 py-2.5">Volume R²</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(mlflow.data?.models ?? []).map((m, idx) => {
                    const isChampion = m.status === 'CHAMPION';
                    return (
                      <tr key={m.run_id || idx} className={isChampion ? 'bg-agri-50/50 font-semibold' : 'text-slate-600'}>
                        <td className="flex items-center gap-2 px-3 py-3">
                          {isChampion && <CheckCircle2 className="h-4 w-4 shrink-0 text-agri-700" aria-hidden="true" />}
                          <span className="font-bold text-slate-900">{m.model_name}</span>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              isChampion ? 'bg-agri-100 text-agri-800' : m.status === 'CHALLENGER' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {m.status}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-mono">{isNum(m.accuracy) ? `${(m.accuracy * 100).toFixed(1)}%` : 'N/A'}</td>
                        <td className="px-3 py-3 font-mono">{isNum(m.f1_score) ? m.f1_score.toFixed(4) : 'N/A'}</td>
                        <td className="px-3 py-3 font-mono">{isNum(m.mae_volume) ? m.mae_volume.toFixed(3) : 'N/A'}</td>
                        <td className="px-3 py-3 font-mono">{isNum(m.r2_volume) ? m.r2_volume.toFixed(3) : 'N/A'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200/60 bg-slate-50 p-3 text-[11px] text-slate-600 sm:flex-row sm:items-center">
            <div>
              <span className="font-bold text-slate-800">Production Champion: </span>
              {mlflow.data?.champion || 'Not available'}
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              Launch UI: <code className="rounded border border-slate-200 bg-white px-1.5 py-0.5">.\start_mlflow_ui.bat</code>
            </div>
          </div>
        </Card>

        <p className="pb-2 text-center text-[11px] text-slate-500">
          Values are shown exactly as returned by the API. Sensor-based charts are labelled as simulated unless the API flags the readings as real.
        </p>
      </main>

      <VoiceAssistantModal isOpen={isVoiceOpen} onClose={() => setIsVoiceOpen(false)} />
    </div>
  );
}
