'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Navbar from '../../components/Navbar';
import VoiceAssistantModal from '../../components/VoiceAssistantModal';
import MoistureGauge from '../../components/MoistureGauge';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../lib/api';
import { FieldItem, SensorHistoryPoint, MLPrediction, MoistureStatus } from '../../lib/types';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  AreaChart,
  Area
} from 'recharts';
import {
  Layers,
  Sparkles,
  Radio,
  Activity,
  Send,
  RefreshCw,
  Thermometer,
  Wind,
  Droplets,
  Droplet,
  Sprout,
  AlertTriangle,
  CheckCircle2,
  Gauge,
  BatteryMedium,
  WifiOff,
  Wifi,
  HelpCircle
} from 'lucide-react';

/* -------------------------------------------------------------------------- */
/*  Constants & helpers                                                       */
/* -------------------------------------------------------------------------- */

const HISTORY_DAYS = 7;
const AUTO_REFRESH_INTERVAL_MS = 45000; // within the requested 30-60 second window

/** Sensor history point after validation: any metric may be missing (null). */
interface HistoryPoint {
  timestamp: string;
  soil_moisture: number | null;
  soil_temp: number | null;
  air_temp: number | null;
  humidity: number | null;
  /** Only an explicit `false` from the backend counts as a real sensor reading. */
  is_simulated: boolean;
}

type MetricKey = 'soil_moisture' | 'soil_temp' | 'air_temp' | 'humidity';

interface LatestReading {
  value: number | null;
  timestamp: string | null;
  simulated: boolean;
}

type SensorConnection = 'online' | 'offline' | 'unknown';
type DataSource = 'sensor' | 'simulated' | 'mixed' | 'none';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const toNumOrNull = (v: unknown): number | null => (isNum(v) ? v : null);

/**
 * Validates the raw API payload. Points without a timestamp or without any usable
 * metric are dropped; non-numeric metrics become null (shown as "Data unavailable").
 */
function sanitizeHistory(raw: SensorHistoryPoint[] | undefined | null): HistoryPoint[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: HistoryPoint[] = [];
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
      cleaned.push(point);
    }
  }
  return cleaned;
}

/** Latest non-missing reading for one metric, scanning from the newest point. */
function latestFor(points: HistoryPoint[], key: MetricKey): LatestReading {
  for (let i = points.length - 1; i >= 0; i--) {
    const v = points[i][key];
    if (v !== null) {
      return { value: v, timestamp: points[i].timestamp, simulated: points[i].is_simulated };
    }
  }
  return { value: null, timestamp: null, simulated: false };
}

function classifyConnection(status?: string | null): SensorConnection {
  if (!status) return 'unknown';
  const s = status.trim().toUpperCase();
  if (['ONLINE', 'ACTIVE', 'CONNECTED', 'OK'].includes(s)) return 'online';
  if (['OFFLINE', 'INACTIVE', 'DISCONNECTED', 'ERROR', 'FAULT', 'LOW_BATTERY'].includes(s)) return 'offline';
  return 'unknown';
}

function formatDateTime(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const MOISTURE_META: Record<MoistureStatus, { label: string; badge: string; dot: string }> = {
  CRITICAL_DRY: { label: 'Critical - Dry', badge: 'bg-red-50 text-red-800 border-red-200', dot: 'bg-red-500' },
  MODERATE: { label: 'Moderate', badge: 'bg-amber-50 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  OPTIMAL: { label: 'Optimal', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
  OVER_WATERED: { label: 'Over-watered', badge: 'bg-blue-50 text-blue-800 border-blue-200', dot: 'bg-blue-500' }
};

const FOCUS_RING =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-agri-700 focus-visible:ring-offset-2';

/* -------------------------------------------------------------------------- */
/*  Small presentational components (local to this page)                      */
/* -------------------------------------------------------------------------- */

function SourceBadge({ simulated }: { simulated: boolean }) {
  return simulated ? (
    <span
      className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800"
      title="Simulated or unverified data - not a confirmed hardware reading"
    >
      Simulated
    </span>
  ) : (
    <span
      className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800"
      title="Reading flagged as real sensor data by the backend"
    >
      Sensor
    </span>
  );
}

function ConnectionBadge({ state }: { state: SensorConnection }) {
  if (state === 'online') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
        <Wifi className="h-3 w-3" aria-hidden="true" /> Online
      </span>
    );
  }
  if (state === 'offline') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-800">
        <WifiOff className="h-3 w-3" aria-hidden="true" /> Offline
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
      <HelpCircle className="h-3 w-3" aria-hidden="true" /> Status unknown
    </span>
  );
}

interface EnvCardProps {
  label: string;
  unit: string;
  icon: React.ReactNode;
  reading: LatestReading;
  decimals?: number;
  caption?: string;
  loading: boolean;
}

function EnvCard({ label, unit, icon, reading, decimals = 1, caption, loading }: EnvCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-600">{label}</span>
        <span className="text-agri-700" aria-hidden="true">
          {icon}
        </span>
      </div>
      {loading ? (
        <div className="h-8 w-24 animate-pulse rounded-lg bg-slate-100" aria-label={`Loading ${label}`} />
      ) : reading.value !== null ? (
        <>
          <div className="text-2xl font-black tracking-tight text-slate-900">
            {reading.value.toFixed(decimals)}
            <span className="ml-0.5 text-sm font-semibold text-slate-500">{unit}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <SourceBadge simulated={reading.simulated} />
            {reading.timestamp && <span className="text-[10px] text-slate-500">{reading.timestamp}</span>}
          </div>
          {caption && <div className="mt-1 text-[11px] text-slate-500">{caption}</div>}
        </>
      ) : (
        <div className="text-sm font-semibold text-slate-500">Data unavailable</div>
      )}
    </div>
  );
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ value?: number | string | null; payload?: HistoryPoint }>;
  label?: string | number;
  name: string;
  unit: string;
}

function ChartTooltip({ active, payload, label, name, unit }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0];
  const value = entry.value;
  const simulated = entry.payload?.is_simulated;
  return (
    <div className="rounded-xl bg-slate-900 px-3 py-2 text-xs text-white shadow-lg">
      <div className="font-semibold">{label}</div>
      <div className="mt-0.5">
        {name}: <strong>{isNum(value) ? `${value}${unit}` : 'Data unavailable'}</strong>
      </div>
      {simulated !== undefined && (
        <div className={`mt-0.5 ${simulated ? 'text-amber-300' : 'text-emerald-300'}`}>
          {simulated ? 'Simulated data' : 'Sensor reading'}
        </div>
      )}
    </div>
  );
}

interface TrendChartProps {
  title: string;
  name: string;
  unit: string;
  dataKey: MetricKey;
  color: string;
  data: HistoryPoint[];
  loading: boolean;
  domain?: [number, number];
}

function TrendChart({ title, name, unit, dataKey, color, data, loading, domain }: TrendChartProps) {
  const hasData = data.some((p) => p[dataKey] !== null);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h4 className="mb-2 text-sm font-bold text-slate-900">{title}</h4>
      <div className="h-52 w-full">
        {loading ? (
          <div className="h-full w-full animate-pulse rounded-xl bg-slate-100" aria-label={`Loading ${title}`} />
        ) : !hasData ? (
          <div className="flex h-full items-center justify-center text-xs font-medium text-slate-500">
            No {name.toLowerCase()} readings available
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis
                dataKey="timestamp"
                stroke="#94a3b8"
                fontSize={10}
                tickLine={false}
                interval="preserveStartEnd"
                minTickGap={36}
              />
              <YAxis
                stroke="#94a3b8"
                fontSize={10}
                width={44}
                domain={domain ?? ['auto', 'auto']}
                unit={unit}
                label={{ value: `${name} (${unit})`, angle: -90, position: 'insideLeft', fill: '#64748b', fontSize: 10, offset: 14 }}
              />
              <Tooltip content={<ChartTooltip name={name} unit={unit} />} />
              <Line
                type="monotone"
                dataKey={dataKey}
                stroke={color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
                name={`${name} (${unit})`}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                      */
/* -------------------------------------------------------------------------- */

export default function FieldsPage() {
  const { t } = useLanguage();
  const [fields, setFields] = useState<FieldItem[]>([]);
  const [selectedFieldId, setSelectedFieldId] = useState<number | null>(null);
  const [historyData, setHistoryData] = useState<HistoryPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [fieldsError, setFieldsError] = useState<string | null>(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const [prediction, setPrediction] = useState<MLPrediction | null>(null);
  const [predictionError, setPredictionError] = useState<string | null>(null);
  const [isPredicting, setIsPredicting] = useState(false);

  // Hardware ingestion simulator
  const [isSubmittingTelemetry, setIsSubmittingTelemetry] = useState(false);
  const [telemetrySuccess, setTelemetrySuccess] = useState(false);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  // Request bookkeeping: prevents overlapping refreshes and ignores stale responses.
  const requestSeq = useRef(0);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      requestSeq.current += 1; // invalidate any pending response
      if (successTimer.current) clearTimeout(successTimer.current);
    };
  }, []);

  // Load fields
  useEffect(() => {
    let cancelled = false;
    api
      .getFields()
      .then((data) => {
        if (cancelled) return;
        if (!Array.isArray(data)) {
          setFieldsError('Received an unexpected response while loading fields.');
          return;
        }
        setFields(data);
        if (data.length > 0) {
          setSelectedFieldId(data[0].id);
        }
      })
      .catch((err) => {
        console.error('Failed to load fields:', err);
        if (!cancelled) setFieldsError('Could not load fields. Please check your connection and try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedField = fields.find((f) => f.id === selectedFieldId) || fields[0];
  const activeFieldId = selectedField ? selectedField.id : null;

  /**
   * Loads sensor history for a field.
   * - `initial`: shows the chart loading state (used when switching fields).
   * - `force`: bypasses the overlap guard (field switch, after telemetry pulse).
   * Invalid or empty responses never replace readings that are already on screen.
   */
  const fetchHistory = useCallback(
    async (fieldId: number, opts: { initial?: boolean; force?: boolean } = {}) => {
      if (inFlight.current && !opts.force) return;
      const seq = ++requestSeq.current;
      inFlight.current = true;
      setIsRefreshing(true);
      if (opts.initial) setChartLoading(true);

      try {
        const res = await api.getSensorHistory(fieldId, HISTORY_DAYS);
        if (!mounted.current || seq !== requestSeq.current) return;

        const cleaned = sanitizeHistory(res?.data);
        if (cleaned.length === 0) {
          setHistoryError('No valid sensor readings were returned. Showing the last available data.');
          return;
        }
        setHistoryData(cleaned);
        setHistoryError(null);
        setLastUpdated(new Date());
      } catch (err) {
        console.error('Failed to load sensor history:', err);
        if (mounted.current && seq === requestSeq.current) {
          setHistoryError('Could not refresh sensor data. Showing the last available readings.');
        }
      } finally {
        if (mounted.current && seq === requestSeq.current) {
          inFlight.current = false;
          setIsRefreshing(false);
          setChartLoading(false);
        }
      }
    },
    []
  );

  // Switching fields: clear the previous field's readings, then load the new ones.
  useEffect(() => {
    if (activeFieldId === null) return;
    setHistoryData([]);
    setHistoryError(null);
    setLastUpdated(null);
    setPrediction(null);
    setPredictionError(null);
    void fetchHistory(activeFieldId, { initial: true, force: true });
  }, [activeFieldId, fetchHistory]);

  // Automatic refresh of the selected field's history
  useEffect(() => {
    if (activeFieldId === null || !autoRefresh) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void fetchHistory(activeFieldId);
    }, AUTO_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [activeFieldId, autoRefresh, fetchHistory]);

  const reloadFields = useCallback(async () => {
    const updated = await api.getFields();
    if (mounted.current && Array.isArray(updated) && updated.length > 0) {
      setFields(updated);
    }
  }, []);

  const handleManualRefresh = async () => {
    if (activeFieldId === null || isRefreshing) return;
    await Promise.allSettled([fetchHistory(activeFieldId), reloadFields()]);
  };

  const handleRunPrediction = async () => {
    if (!selectedField) return;
    try {
      setIsPredicting(true);
      setPredictionError(null);
      const res = await api.predictIrrigation({ field_id: selectedField.id });
      setPrediction(res);
    } catch (err) {
      console.error(err);
      setPredictionError('AI analysis failed. Please try again.');
    } finally {
      setIsPredicting(false);
    }
  };

  const handleManualIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedField) return;

    try {
      setIsSubmittingTelemetry(true);
      setTelemetryError(null);
      await api.simulateSensorTick();
      setTelemetrySuccess(true);
      if (successTimer.current) clearTimeout(successTimer.current);
      successTimer.current = setTimeout(() => setTelemetrySuccess(false), 3000);
      void fetchHistory(selectedField.id, { force: true });
      // Refresh fields list
      await reloadFields();
    } catch (err) {
      console.error(err);
      setTelemetryError('Telemetry pulse failed. Please try again.');
    } finally {
      setIsSubmittingTelemetry(false);
    }
  };

  /* ----------------------------- Derived values ---------------------------- */

  const overview = useMemo(() => {
    const critical = fields.filter((f) => f.moisture_status === 'CRITICAL_DRY').length;
    const optimal = fields.filter((f) => f.moisture_status === 'OPTIMAL').length;
    const attention = fields.filter(
      (f) => f.moisture_status === 'MODERATE' || f.moisture_status === 'OVER_WATERED'
    ).length;
    return { total: fields.length, critical, optimal, attention };
  }, [fields]);

  const latest = useMemo(
    () => ({
      soil_moisture: latestFor(historyData, 'soil_moisture'),
      soil_temp: latestFor(historyData, 'soil_temp'),
      air_temp: latestFor(historyData, 'air_temp'),
      humidity: latestFor(historyData, 'humidity')
    }),
    [historyData]
  );

  const dataSource: DataSource = useMemo(() => {
    if (historyData.length === 0) return 'none';
    const simulatedCount = historyData.filter((p) => p.is_simulated).length;
    if (simulatedCount === 0) return 'sensor';
    if (simulatedCount === historyData.length) return 'simulated';
    return 'mixed';
  }, [historyData]);

  const moistureDomain = useMemo<[number, number]>(() => {
    const values = historyData.map((p) => p.soil_moisture).filter(isNum);
    if (selectedField) {
      if (isNum(selectedField.target_moisture_min)) values.push(selectedField.target_moisture_min);
      if (isNum(selectedField.target_moisture_max)) values.push(selectedField.target_moisture_max);
    }
    if (values.length === 0) return [0, 60];
    return [Math.max(0, Math.floor(Math.min(...values) - 3)), Math.min(100, Math.ceil(Math.max(...values) + 3))];
  }, [historyData, selectedField]);

  const showChartSkeleton = chartLoading && historyData.length === 0;
  const hasMoistureData = historyData.some((p) => p.soil_moisture !== null);

  /* --------------------------------- Render -------------------------------- */

  const sourceBanner =
    dataSource === 'sensor'
      ? { text: 'Real sensor data', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' }
      : dataSource === 'simulated'
        ? { text: 'Simulated data - not live hardware', cls: 'border-amber-200 bg-amber-50 text-amber-800' }
        : dataSource === 'mixed'
          ? { text: 'Mixed real and simulated data', cls: 'border-amber-200 bg-amber-50 text-amber-800' }
          : { text: 'No data loaded', cls: 'border-slate-200 bg-slate-100 text-slate-700' };

  const sensorList = selectedField?.sensors ?? [];
  const fieldConnection = classifyConnection(selectedField?.sensor_device_status);
  const fieldSensorSource =
    selectedField?.is_sensor_simulated === true
      ? 'Simulated'
      : selectedField?.is_sensor_simulated === false
        ? 'Real sensor'
        : 'Not reported';
  const lastSensorUpdate =
    selectedField?.last_sensor_update_relative ||
    formatDateTime(selectedField?.last_sensor_update) ||
    'Not reported';

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar onOpenVoiceModal={() => setIsVoiceOpen(false)} />

      <main className="mx-auto max-w-7xl space-y-6 px-3 py-6 sm:px-6 lg:px-8">
        {/* Title & Field Switcher Pills */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h1 className="flex items-center text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                <Layers className="mr-2 h-6 w-6 text-agri-700" aria-hidden="true" />
                {t('navFields')} & Soil Telemetry
              </h1>
              <p className="text-xs font-medium text-slate-500">
                Detailed microclimate monitoring and sensor timeline
              </p>
            </div>
          </div>

          {/* Field Selection Tabs */}
          <div className="flex space-x-2 overflow-x-auto pb-2 scrollbar-none" role="tablist" aria-label="Select field">
            {loading &&
              [1, 2, 3].map((i) => <div key={i} className="h-10 w-40 shrink-0 animate-pulse rounded-2xl bg-slate-100" />)}
            {fields.map((f) => {
              const isSelected = selectedField ? f.id === selectedField.id : false;
              const meta = MOISTURE_META[f.moisture_status] ?? MOISTURE_META.OPTIMAL;
              return (
                <button
                  key={f.id}
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedFieldId(f.id)}
                  className={`flex items-center space-x-2 whitespace-nowrap rounded-2xl border px-4 py-2.5 text-xs font-bold transition-colors sm:text-sm ${FOCUS_RING} ${
                    isSelected
                      ? 'border-agri-900 bg-agri-800 text-white shadow-md'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                  <span>{f.name.split(' (')[0]}</span>
                  <span className="text-[10px] font-normal opacity-75">({f.crop_type})</span>
                </button>
              );
            })}
          </div>
        </div>

        {fieldsError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{fieldsError}</span>
          </div>
        )}

        {/* Field Monitoring Overview */}
        <section aria-label="Field monitoring overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Total Fields', value: overview.total, icon: <Layers className="h-4 w-4" />, tone: 'text-agri-700', sub: 'Registered fields' },
            { label: 'Critical Fields', value: overview.critical, icon: <AlertTriangle className="h-4 w-4" />, tone: 'text-red-600', sub: 'Critically dry' },
            { label: 'Optimal Fields', value: overview.optimal, icon: <CheckCircle2 className="h-4 w-4" />, tone: 'text-emerald-600', sub: 'Moisture in target range' },
            { label: 'Need Attention', value: overview.attention, icon: <Gauge className="h-4 w-4" />, tone: 'text-amber-600', sub: 'Moderate or over-watered' }
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">{card.label}</span>
                <span className={card.tone} aria-hidden="true">
                  {card.icon}
                </span>
              </div>
              {loading ? (
                <div className="h-8 w-12 animate-pulse rounded-lg bg-slate-100" aria-label={`Loading ${card.label}`} />
              ) : (
                <div className="text-3xl font-black tracking-tight text-slate-900">{card.value}</div>
              )}
              <div className="mt-1 text-[11px] text-slate-500">{card.sub}</div>
            </div>
          ))}
        </section>

        {!loading && !selectedField && !fieldsError && (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <Sprout className="mx-auto mb-2 h-8 w-8 text-agri-700" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-800">No fields found</p>
            <p className="text-xs text-slate-500">Add a field to start monitoring soil and climate telemetry.</p>
          </div>
        )}

        {selectedField && (
          <>
            {/* Live monitoring status bar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${sourceBanner.cls}`}>
                  {sourceBanner.text}
                </span>
                <span className="text-xs font-medium text-slate-600" aria-live="polite">
                  {isRefreshing ? (
                    'Refreshing sensor data...'
                  ) : lastUpdated ? (
                    <>Last successful update: {lastUpdated.toLocaleTimeString('en-IN')}</>
                  ) : (
                    'No successful update yet'
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoRefresh}
                  onClick={() => setAutoRefresh((v) => !v)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${FOCUS_RING} ${
                    autoRefresh
                      ? 'border-agri-200 bg-agri-50 text-agri-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  Auto-refresh {autoRefresh ? `on (${AUTO_REFRESH_INTERVAL_MS / 1000}s)` : 'off'}
                </button>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  disabled={isRefreshing}
                  aria-label="Refresh sensor data now"
                  className={`flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Refresh
                </button>
              </div>
            </div>

            {historyError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{historyError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Left 2 Cols: Environmental readings, charts, AI prediction */}
              <div className="space-y-6 lg:col-span-2">
                {/* Environmental Monitoring Cards */}
                <section aria-label="Latest environmental readings" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <EnvCard
                    label="Soil Moisture"
                    unit="%"
                    icon={<Droplets className="h-4 w-4" />}
                    reading={latest.soil_moisture}
                    caption={`Target ${selectedField.target_moisture_min}% - ${selectedField.target_moisture_max}%`}
                    loading={showChartSkeleton}
                  />
                  <EnvCard
                    label="Soil Temperature"
                    unit="°C"
                    icon={<Thermometer className="h-4 w-4" />}
                    reading={latest.soil_temp}
                    loading={showChartSkeleton}
                  />
                  <EnvCard
                    label="Air Temperature"
                    unit="°C"
                    icon={<Wind className="h-4 w-4" />}
                    reading={latest.air_temp}
                    loading={showChartSkeleton}
                  />
                  <EnvCard
                    label="Humidity"
                    unit="%"
                    icon={<Droplet className="h-4 w-4" />}
                    reading={latest.humidity}
                    decimals={0}
                    loading={showChartSkeleton}
                  />
                </section>

                {/* 7-day soil moisture chart (existing) */}
                <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center text-base font-black tracking-tight text-slate-900 sm:text-lg">
                        <Activity className="mr-2 h-5 w-5 text-emerald-600" aria-hidden="true" />
                        7-Day Soil Moisture & Stress Timeline
                      </h3>
                      <p className="text-xs font-medium text-slate-500">
                        Sensor readings with optimal root zone thresholds ({selectedField.target_moisture_min}% -{' '}
                        {selectedField.target_moisture_max}%)
                      </p>
                    </div>
                  </div>

                  {/* Recharts Area Chart */}
                  <div className="h-72 w-full sm:h-80">
                    {showChartSkeleton ? (
                      <div
                        className="h-full w-full animate-pulse rounded-2xl bg-slate-100"
                        aria-label="Loading sensor timeline"
                      />
                    ) : !hasMoistureData ? (
                      <div className="flex h-full flex-col items-center justify-center text-center text-sm text-slate-500">
                        <Activity className="mb-2 h-6 w-6 text-slate-400" aria-hidden="true" />
                        No soil moisture readings available for this field.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={historyData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id="moistureGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                              <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                          <XAxis
                            dataKey="timestamp"
                            stroke="#94a3b8"
                            fontSize={10}
                            tickLine={false}
                            interval="preserveStartEnd"
                            minTickGap={36}
                          />
                          <YAxis
                            stroke="#94a3b8"
                            fontSize={10}
                            width={44}
                            domain={moistureDomain}
                            unit="%"
                            label={{ value: 'Soil Moisture (%)', angle: -90, position: 'insideLeft', fill: '#64748b', fontSize: 10, offset: 14 }}
                          />
                          <Tooltip content={<ChartTooltip name="Soil Moisture" unit="%" />} />
                          <ReferenceLine
                            y={selectedField.target_moisture_min}
                            stroke="#ef4444"
                            strokeDasharray="4 4"
                            label={{ value: 'Drought Threshold', fill: '#ef4444', fontSize: 10, position: 'insideTopRight' }}
                          />
                          <ReferenceLine
                            y={selectedField.target_moisture_max}
                            stroke="#3b82f6"
                            strokeDasharray="4 4"
                            label={{ value: 'Field Capacity', fill: '#3b82f6', fontSize: 10, position: 'insideBottomRight' }}
                          />
                          <Area
                            type="monotone"
                            dataKey="soil_moisture"
                            stroke="#10b981"
                            strokeWidth={2.5}
                            fillOpacity={1}
                            fill="url(#moistureGrad)"
                            name="Soil Moisture (%)"
                            connectNulls={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  {/* Legend & Guide */}
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-4 border-t border-slate-100 pt-3 text-xs font-medium text-slate-600">
                    <div className="flex items-center space-x-1.5">
                      <span className="h-3 w-3 rounded-full bg-emerald-500" />
                      <span>Soil Moisture Reading</span>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <span className="h-1 w-3 bg-red-500" />
                      <span>Drought Stress Limit ({selectedField.target_moisture_min}%)</span>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <span className="h-1 w-3 bg-blue-500" />
                      <span>Field Capacity Limit ({selectedField.target_moisture_max}%)</span>
                    </div>
                  </div>
                </div>

                {/* Temperature & humidity trends */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <TrendChart
                    title="Soil Temperature Trend"
                    name="Soil Temp"
                    unit="°C"
                    dataKey="soil_temp"
                    color="#b45309"
                    data={historyData}
                    loading={showChartSkeleton}
                  />
                  <TrendChart
                    title="Air Temperature Trend"
                    name="Air Temp"
                    unit="°C"
                    dataKey="air_temp"
                    color="#ea580c"
                    data={historyData}
                    loading={showChartSkeleton}
                  />
                  <div className="md:col-span-2">
                    <TrendChart
                      title="Humidity Trend"
                      name="Humidity"
                      unit="%"
                      dataKey="humidity"
                      color="#0284c7"
                      data={historyData}
                      loading={showChartSkeleton}
                      domain={[0, 100]}
                    />
                  </div>
                </div>

                {/* AI Prediction Section */}
                <div className="rounded-3xl border border-agri-200 bg-gradient-to-br from-agri-50 to-white p-5 shadow-sm sm:p-6">
                  <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h3 className="flex items-center text-base font-black tracking-tight text-slate-900 sm:text-lg">
                        <Sparkles className="mr-2 h-5 w-5 text-amber-500" aria-hidden="true" />
                        Random Forest Predictive Water Optimizer
                      </h3>
                      <p className="text-xs font-medium text-slate-500">
                        Multi-parameter agronomic inference for {selectedField.crop_type} ({selectedField.growth_stage} stage)
                      </p>
                    </div>

                    <button
                      onClick={handleRunPrediction}
                      disabled={isPredicting}
                      className={`flex items-center space-x-2 rounded-2xl bg-agri-800 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:bg-agri-900 active:scale-95 disabled:opacity-60 sm:text-sm ${FOCUS_RING}`}
                    >
                      <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      <span>{isPredicting ? 'Evaluating Crop...' : t('predictWithAi')}</span>
                    </button>
                  </div>

                  {predictionError && (
                    <div role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                      {predictionError}
                    </div>
                  )}

                  {prediction ? (
                    <div className="animate-fadeIn space-y-3 rounded-2xl border border-agri-200 bg-white p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase text-slate-600">AI Decision Status:</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            prediction.needs_irrigation ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {prediction.urgency}
                        </span>
                      </div>

                      <p className="text-xs font-medium leading-relaxed text-slate-700 sm:text-sm">{prediction.explanation}</p>

                      {prediction.needs_irrigation && (
                        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-xs sm:grid-cols-4">
                          <div className="rounded-xl bg-slate-50 p-2.5">
                            <span className="block text-[10px] font-bold uppercase text-slate-600">{t('recVolume')}</span>
                            <span className="text-sm font-black text-agri-900">
                              {prediction.total_field_volume_liters.toLocaleString()} L
                            </span>
                          </div>

                          <div className="rounded-xl bg-slate-50 p-2.5">
                            <span className="block text-[10px] font-bold uppercase text-slate-600">{t('recDuration')}</span>
                            <span className="text-sm font-black text-agri-900">{prediction.duration_minutes} Mins</span>
                          </div>

                          <div className="rounded-xl bg-slate-50 p-2.5">
                            <span className="block text-[10px] font-bold uppercase text-slate-600">{t('optimalSlot')}</span>
                            <span className="block truncate text-xs font-bold text-agri-900">
                              {prediction.recommended_time_slot.split(' (')[0]}
                            </span>
                          </div>

                          <div className="rounded-xl bg-slate-50 p-2.5">
                            <span className="block text-[10px] font-bold uppercase text-slate-600">{t('waterSavedEst')}</span>
                            <span className="text-sm font-black text-emerald-700">
                              ~{prediction.water_saved_liters_est.toLocaleString()} L
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-slate-200 bg-white/60 p-3 text-xs italic text-slate-500">
                      Click 'Run AI Analysis' to compute real-time agronomic root-zone water requirements.
                    </p>
                  )}
                </div>
              </div>

              {/* Right Col: Field profile, sensors, simulator */}
              <div className="space-y-6">
                {/* Field Health & Agronomic Profile */}
                <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <h3 className="mb-1 text-base font-bold text-slate-900">Field Agronomic Profile</h3>
                  <p className="mb-4 border-b border-slate-100 pb-2 text-xs font-medium text-slate-500">
                    {selectedField.name.split(' (')[0]}
                  </p>

                  <div className="mb-4 flex justify-center">
                    {isNum(selectedField.latest_moisture) ? (
                      <MoistureGauge
                        value={selectedField.latest_moisture}
                        minTarget={selectedField.target_moisture_min}
                        maxTarget={selectedField.target_moisture_max}
                        status={selectedField.moisture_status}
                        size={130}
                      />
                    ) : (
                      <div className="py-6 text-sm font-semibold text-slate-500">Data unavailable</div>
                    )}
                  </div>

                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <dt className="text-slate-500">Moisture Status</dt>
                      <dd>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                            (MOISTURE_META[selectedField.moisture_status] ?? MOISTURE_META.OPTIMAL).badge
                          }`}
                        >
                          {(MOISTURE_META[selectedField.moisture_status] ?? MOISTURE_META.OPTIMAL).label}
                        </span>
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <dt className="text-slate-500">Crop Type</dt>
                      <dd className="font-bold text-slate-800">{selectedField.crop_type}</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <dt className="text-slate-500">Growth Stage</dt>
                      <dd className="font-bold text-agri-800">{selectedField.growth_stage}</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <dt className="text-slate-500">Soil Texture</dt>
                      <dd className="font-bold text-slate-800">{selectedField.soil_type}</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <dt className="text-slate-500">Irrigation Technique</dt>
                      <dd className="text-right font-bold text-slate-800">{selectedField.irrigation_type}</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <dt className="text-slate-500">Field Size</dt>
                      <dd className="font-bold text-slate-800">
                        {selectedField.area_acres} {t('acres')}
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <dt className="text-slate-500">Target Moisture</dt>
                      <dd className="font-bold text-slate-800">
                        {selectedField.target_moisture_min}% - {selectedField.target_moisture_max}%
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <dt className="text-slate-500">Pump Status</dt>
                      <dd className="font-bold text-slate-800">{selectedField.pump_status}</dd>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <dt className="text-slate-500">Last Irrigated</dt>
                      <dd className="font-bold text-slate-800">{formatDateTime(selectedField.last_irrigated_at) ?? 'Not recorded'}</dd>
                    </div>
                  </dl>
                </div>

                {/* IoT Sensor Status */}
                <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <div className="mb-3 flex items-center gap-2">
                    <Radio className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <h3 className="text-base font-bold text-slate-900">IoT Sensor Status</h3>
                  </div>

                  <div className="mb-3 space-y-2 rounded-2xl bg-slate-50 p-3 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Last sensor update</span>
                      <span className="font-bold text-slate-800">{lastSensorUpdate}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Device status</span>
                      <ConnectionBadge state={fieldConnection} />
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Data source</span>
                      <span className="font-bold text-slate-800">{fieldSensorSource}</span>
                    </div>
                  </div>

                  {sensorList.length > 0 ? (
                    <ul className="space-y-3">
                      {sensorList.map((s) => {
                        const state = classifyConnection(s.status);
                        const battery = isNum(s.battery_pct) ? Math.min(100, Math.max(0, s.battery_pct)) : null;
                        const batteryColor =
                          battery === null ? '' : battery < 20 ? 'bg-red-500' : battery < 40 ? 'bg-amber-500' : 'bg-emerald-500';
                        return (
                          <li key={s.id} className="rounded-2xl border border-slate-200 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-slate-800">{s.device_identifier}</span>
                              <ConnectionBadge state={state} />
                            </div>
                            <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-600">
                              <BatteryMedium className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                              {battery !== null ? (
                                <>
                                  <div
                                    className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200"
                                    role="progressbar"
                                    aria-label={`Battery ${battery.toFixed(0)} percent`}
                                    aria-valuenow={Math.round(battery)}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                  >
                                    <div className={`h-full ${batteryColor}`} style={{ width: `${battery}%` }} />
                                  </div>
                                  <span className="font-bold">{battery.toFixed(0)}%</span>
                                </>
                              ) : (
                                <span>Battery not reported</span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : selectedField.sensor_device_id ? (
                    <div className="rounded-2xl border border-slate-200 p-3 text-xs">
                      <span className="font-mono font-bold text-slate-800">{selectedField.sensor_device_id}</span>
                      <p className="mt-1 text-slate-500">Battery not reported</p>
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                      No sensor is registered for this field.
                    </p>
                  )}
                </div>

                {/* IoT Hardware Simulator Card */}
                <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <div className="mb-3 flex items-center space-x-2">
                    <Radio className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <h4 className="text-sm font-bold text-slate-900">Hardware Ingestion Simulator</h4>
                  </div>
                  <p className="mb-4 text-xs text-slate-500">
                    Simulate live IoT telemetry pulse from in-field sensor nodes to trigger real-time ML re-evaluations.
                  </p>

                  <form onSubmit={handleManualIngest} className="space-y-3">
                    <button
                      type="submit"
                      disabled={isSubmittingTelemetry}
                      className={`flex w-full items-center justify-center space-x-1.5 rounded-2xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-md transition-all hover:bg-emerald-700 active:scale-95 disabled:opacity-60 ${FOCUS_RING}`}
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isSubmittingTelemetry ? 'Transmitting...' : 'Send Live Telemetry Pulse'}</span>
                    </button>
                    {telemetrySuccess && (
                      <div role="status" className="animate-fadeIn text-center text-xs font-bold text-emerald-700">
                        ✓ Telemetry ingested & alerts updated!
                      </div>
                    )}
                    {telemetryError && (
                      <div role="alert" className="text-center text-xs font-bold text-red-700">
                        {telemetryError}
                      </div>
                    )}
                  </form>
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      <VoiceAssistantModal isOpen={isVoiceOpen} onClose={() => setIsVoiceOpen(false)} />
    </div>
  );
}
