'use client';

import React, { useState } from 'react';
import { IrrigationScheduleItem } from '../lib/types';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../lib/api';
import { 
  Clock, 
  Droplet, 
  CheckCircle, 
  XCircle, 
  Sparkles, 
  Calendar,
  AlertTriangle
} from 'lucide-react';

const SCHEDULE_STRINGS: Record<string, {
  subtitle: string;
  emptyNotice: string;
  mins: string;
  liters: string;
  calculating: string;
  statusCompleted: string;
  statusSkipped: string;
  statusPending: string;
  statusRunning: string;
}> = {
  kn: {
    subtitle: "ವಿದ್ಯುತ್ ಮತ್ತು ನೀರು ಉಳಿಸುವ ಸಮಯ-ಆಧಾರಿತ ನೀರಾವರಿ ಯೋಜನೆಗಳು",
    emptyNotice: "ಇಂದಿಗೆ ಯಾವುದೇ ಬಾಕಿ ನೀರಾವರಿ ಕಾರ್ಯಗಳಿಲ್ಲ.",
    mins: "ನಿಮಿಷ",
    liters: "ಲೀಟರ್",
    calculating: "ಲೆಕ್ಕಾಚಾರ ಮಾಡಲಾಗುತ್ತಿದೆ...",
    statusCompleted: "ಪೂರ್ಣಗೊಂಡಿದೆ",
    statusSkipped: "ದಾಟಿಸಲಾಗಿದೆ",
    statusPending: "ಬಾಕಿ ಇದೆ",
    statusRunning: "ಚಾಲನೆಯಲ್ಲಿದೆ",
  },
  te: {
    subtitle: "సమయ ఆధారిత విద్యుత్ మరియు నీటి పొదుపు సాగునీటి ప్రణాళికలు",
    emptyNotice: "ఈ రోజుకు ఎలాంటి బాకీ సాగునీటి పనులు లేవు.",
    mins: "నిమిషాలు",
    liters: "లీటర్లు",
    calculating: "లెక్కించబడుతోంది...",
    statusCompleted: "పూర్తయింది",
    statusSkipped: "దాటవేయబడింది",
    statusPending: "షెడ్యూల్ చేయబడింది",
    statusRunning: "నడుస్తోంది",
  },
  hi: {
    subtitle: "बिजली और पानी की बचत वाली समयबद्ध सिंचाई योजनाएं",
    emptyNotice: "आज के लिए कोई लंबित सिंचाई कार्य नहीं है।",
    mins: "मिनट",
    liters: "लीटर",
    calculating: "गणना हो रही है...",
    statusCompleted: "पूर्ण हुआ",
    statusSkipped: "छोड़ दिया गया",
    statusPending: "लंबित",
    statusRunning: "चल रहा है",
  },
  ta: {
    subtitle: "மின்சாரம் மற்றும் நீர் சேமிக்கும் நேர அடிப்படையிலான பாசனத் திட்டங்கள்",
    emptyNotice: "இன்று நிலுவையில் உள்ள பாசனப் பணிகள் எதுவும் இல்லை.",
    mins: "நிமிடங்கள்",
    liters: "லிட்டர்",
    calculating: "கணக்கிடப்படுகிறது...",
    statusCompleted: "முடிந்தது",
    statusSkipped: "தவிர்க்கப்பட்டது",
    statusPending: "நிலுவையில்",
    statusRunning: "இயங்குகிறது",
  },
  en: {
    subtitle: "Time-slotted energy-efficient irrigation plans",
    emptyNotice: "No pending irrigation tasks scheduled for today.",
    mins: "mins",
    liters: "Liters",
    calculating: "Calculating...",
    statusCompleted: "COMPLETED",
    statusSkipped: "SKIPPED",
    statusPending: "PENDING",
    statusRunning: "RUNNING",
  }
};

const FIELD_NAME_MAP: Record<string, Record<string, string>> = {
  kn: {
    "North Parcel - Tomato": "ಉತ್ತರ ಪಾರ್ಸೆಲ್ - ಟೊಮ್ಯಾಟೊ",
    "East Canal - Paddy": "ಪೂರ್ವ ಕಾಲುವೆ - ಭತ್ತ",
    "South Ridge - Maize": "ದಕ್ಷಿಣ ಸಾಲು - ಜೋಳ",
    "West Borewell - Sugarcane": "ಪಶ್ಚಿಮ ಕೊಳವೆಬಾವಿ - ಕಬ್ಬು"
  },
  te: {
    "North Parcel - Tomato": "ఉత్తర పార్సెల్ - టొమాటో",
    "East Canal - Paddy": "తూర్పు కాలువ - వరి",
    "South Ridge - Maize": "దక్షిణ గట్టు - మొక్కజొన్న",
    "West Borewell - Sugarcane": "పశ్చిమ బోరుబావి - చెరకు"
  },
  hi: {
    "North Parcel - Tomato": "उत्तर पार्सल - टमाटर",
    "East Canal - Paddy": "पूर्वी नहर - धान",
    "South Ridge - Maize": "दक्षिणी टीला - मक्का",
    "West Borewell - Sugarcane": "पश्चिमी बोरवेल - गन्ना"
  },
  ta: {
    "North Parcel - Tomato": "வடக்கு பார்சல் - தக்காளி",
    "East Canal - Paddy": "கிழக்கு கால்வாய் - நெல்",
    "South Ridge - Maize": "தெற்கு வரப்பு - மக்காச்சோளம்",
    "West Borewell - Sugarcane": "மேற்கு ஆழ்துளைக்கிணறு - கரும்பு"
  }
};

interface QuickScheduleCardProps {
  schedules: IrrigationScheduleItem[];
  onRefresh?: () => void;
}

export default function QuickScheduleCard({ schedules, onRefresh }: QuickScheduleCardProps) {
  const { language, t } = useLanguage();
  const ds = SCHEDULE_STRINGS[language] || SCHEDULE_STRINGS['hi'] || SCHEDULE_STRINGS['en'];
  const nameMap = FIELD_NAME_MAP[language] || {};

  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const handleStatusUpdate = async (id: number, status: 'COMPLETED' | 'SKIPPED') => {
    try {
      setUpdatingId(id);
      await api.updateScheduleStatus(id, status);
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Failed to update status:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleAutoGenerate = async () => {
    try {
      setIsGenerating(true);
      await api.autoGenerateSchedules();
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Failed to generate schedules:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-lg font-black text-slate-800 tracking-tight flex items-center">
            <Calendar className="w-5 h-5 text-agri-700 mr-2" />
            {t('todaysSchedules')}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            {ds.subtitle}
          </p>
        </div>

        <button
          onClick={handleAutoGenerate}
          disabled={isGenerating}
          className="flex items-center space-x-1.5 bg-agri-50 hover:bg-agri-100 text-agri-800 px-3 py-1.5 rounded-xl border border-agri-200 text-xs font-bold transition-all"
        >
          <Sparkles className="w-3.5 h-3.5 text-agri-600 animate-spin" style={{ animationDuration: '6s' }} />
          <span>{isGenerating ? ds.calculating : t('generateAutoSchedule')}</span>
        </button>
      </div>

      {schedules.length === 0 ? (
        <div className="text-center py-8 text-slate-400 text-sm">
          {ds.emptyNotice}
        </div>
      ) : (
        <div className="space-y-3">
          {schedules.map((item) => {
            const isCompleted = item.status === 'COMPLETED';
            const isSkipped = item.status === 'SKIPPED';
            const isPending = item.status === 'PENDING' || item.status === 'RUNNING';

            const cleanName = (item.field_name || `Field #${item.field_id}`).replace(/\s*\(.*$/, '').trim();
            const localizedFieldName = nameMap[cleanName] || nameMap[item.field_name || ''] || cleanName;

            const statusLabel = 
              item.status === 'COMPLETED' ? ds.statusCompleted :
              item.status === 'SKIPPED' ? ds.statusSkipped :
              item.status === 'RUNNING' ? ds.statusRunning :
              ds.statusPending;

            return (
              <div
                key={item.id}
                className={`p-4 rounded-2xl border transition-all ${
                  isCompleted
                    ? 'bg-emerald-50/60 border-emerald-200 opacity-80'
                    : isSkipped
                    ? 'bg-slate-50 border-slate-200 opacity-60'
                    : 'bg-white border-slate-200 hover:border-agri-300 shadow-2xs'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Left: Time & Field */}
                  <div className="flex items-start space-x-3">
                    <div className="w-12 h-12 rounded-2xl bg-agri-100/70 border border-agri-200 flex flex-col items-center justify-center text-agri-900 font-bold flex-shrink-0">
                      <Clock className="w-4 h-4 text-agri-700 mb-0.5" />
                      <span className="text-[10px] leading-none">{item.start_time.split(' ')[0]}</span>
                    </div>

                    <div>
                      <div className="flex items-center space-x-2">
                        <h4 className="text-sm font-bold text-slate-800">
                          {localizedFieldName}
                        </h4>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          isCompleted ? 'bg-emerald-100 text-emerald-800' :
                          isSkipped ? 'bg-slate-200 text-slate-700' :
                          'bg-amber-100 text-amber-800'
                        }`}>
                          {statusLabel}
                        </span>
                      </div>

                      <div className="flex items-center space-x-3 text-xs text-slate-500 mt-1">
                        <span className="flex items-center font-medium">
                          <Clock className="w-3.5 h-3.5 mr-1 text-slate-400" />
                          {item.duration_minutes} {ds.mins}
                        </span>
                        <span>•</span>
                        <span className="flex items-center font-medium text-sky-700">
                          <Droplet className="w-3.5 h-3.5 mr-1 text-sky-500" />
                          {item.water_volume_liters.toLocaleString()} {ds.liters}
                        </span>
                      </div>

                      {item.reason && (
                        <p className="text-[11px] text-slate-500 mt-1 italic">
                          "{item.reason}"
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Actions */}
                  {isPending && (
                    <div className="flex items-center space-x-2 self-end sm:self-center">
                      <button
                        onClick={() => handleStatusUpdate(item.id, 'COMPLETED')}
                        disabled={updatingId === item.id}
                        className="flex items-center space-x-1 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-2xs active:scale-95 transition-all"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>{t('markCompleted')}</span>
                      </button>

                      <button
                        onClick={() => handleStatusUpdate(item.id, 'SKIPPED')}
                        disabled={updatingId === item.id}
                        className="flex items-center space-x-1 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-xl text-xs font-bold transition-all"
                      >
                        <XCircle className="w-3.5 h-3.5 text-slate-400" />
                        <span>{t('skipRain')}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
