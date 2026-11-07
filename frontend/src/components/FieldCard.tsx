'use client';

import React, { useState } from 'react';
import { FieldItem, MLPrediction } from '../lib/types';
import { useLanguage } from '../context/LanguageContext';
import MoistureGauge from './MoistureGauge';
import { api } from '../lib/api';
import { 
  Power, 
  Sparkles, 
  Clock, 
  MapPin, 
  Layers, 
  Droplets,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';

const FIELD_STRINGS: Record<string, {
  soilType: string;
  irrigationSystem: string;
  sensorTelemetry: string;
  simulatedNode: string;
  hardwareNode: string;
  analyzingText: string;
  loamy: string;
  clay: string;
  sandyLoam: string;
  blackSoil: string;
  drip: string;
  sprinkler: string;
  flood: string;
  awd: string;
  flowering: string;
  vegetative: string;
  maturity: string;
  tillering: string;
  liveUpdate: string;
}> = {
  kn: {
    soilType: "ಮಣ್ಣಿನ ವಿಧ",
    irrigationSystem: "ನೀರಾವರಿ ವ್ಯವಸ್ಥೆ",
    sensorTelemetry: "ಸಂವೇದಕ ಮಾಹಿತಿ",
    simulatedNode: "• ಸಿಮ್ಯುಲೇಶನ್ ನೋಡ್",
    hardwareNode: "• ಹಾರ್ಡ್‌ವೇರ್ ನೋಡ್",
    analyzingText: "ಮಣ್ಣು & ಹವಾಮಾನ ವಿಶ್ಲೇಷಣೆ...",
    loamy: "ಗೋಡು ಮಣ್ಣು",
    clay: "ಜೇಡಿ ಮಣ್ಣು",
    sandyLoam: "ಮರಳು ಮಿಶ್ರಿತ ಗೋಡು",
    blackSoil: "ಕಪ್ಪು ಮಣ್ಣು",
    drip: "ಹನಿ ನೀರಾವರಿ (Drip)",
    sprinkler: "ಸಿಂಪಡಣೆ (Sprinkler)",
    flood: "ಕಾಲುವೆ ನೀರಾವರಿ",
    awd: "ಪರ್ಯಾಯ ತೇವ-ಒಣಗಿಸುವಿಕೆ",
    flowering: "ಹೂಬಿಡುವ ಹಂತ",
    vegetative: "ಬೆಳವಣಿಗೆಯ ಹಂತ",
    maturity: "ಪಕ್ವತೆಯ ಹಂತ",
    tillering: "ತೆನೆ ಕಟ್ಟುವ ಹಂತ",
    liveUpdate: "ಲೈವ್ ಅಪ್‌ಡೇಟ್",
  },
  te: {
    soilType: "నేల రకం",
    irrigationSystem: "సాగునీటి విధానం",
    sensorTelemetry: "సెన్సార్ సమాచారం",
    simulatedNode: "• సిమ్యులేషన్ నోడ్",
    hardwareNode: "• హార్డ్‌వేర్ నోడ్",
    analyzingText: "నేల & వాతావరణ విశ్లేషణ...",
    loamy: "ఒండ్రు నేల (Loamy)",
    clay: "బంకమట్టి నేల (Clay)",
    sandyLoam: "ఇసుక ఒండ్రు నేల",
    blackSoil: "నల్లరేగడి నేల",
    drip: "బిందు సేద్యం (Drip)",
    sprinkler: "స్ప్రింక్లర్ విధానం",
    flood: "సాంప్రదాయ కాలువ",
    awd: "ప్రత్యామ్నాయ తడి-ఆరబెట్టడం",
    flowering: "పూత దశ",
    vegetative: "శాకీయ పెరుగుదల దశ",
    maturity: "పక్వత దశ",
    tillering: "పిలకల దశ",
    liveUpdate: "ప్రత్యక్ష అప్‌డేట్",
  },
  hi: {
    soilType: "मिट्टी का प्रकार",
    irrigationSystem: "सिंचाई प्रणाली",
    sensorTelemetry: "सेंसर टेलीमेट्री",
    simulatedNode: "• सिम्युलेशन नोड",
    hardwareNode: "• हार्डवेयर नोड",
    analyzingText: "मिट्टी व मौसम का विश्लेषण...",
    loamy: "दोमट मिट्टी",
    clay: "चिकनी मिट्टी",
    sandyLoam: "बलुई दोमट",
    blackSoil: "काली मिट्टी",
    drip: "ड्रिप सिंचाई (Drip)",
    sprinkler: "स्प्रिंकलर प्रणाली",
    flood: "नहर/बाढ़ सिंचाई",
    awd: "वैकल्पिक आद्र्रता-सुखाना",
    flowering: "फूल आने की अवस्था",
    vegetative: "वानस्पतिक अवस्था",
    maturity: "परिपक्वता अवस्था",
    tillering: "कल्ले निकलने की अवस्था",
    liveUpdate: "लाइव अपडेट",
  },
  ta: {
    soilType: "மண் வகை",
    irrigationSystem: "பாசன முறை",
    sensorTelemetry: "சென்சார் டெலிமெட்ரி",
    simulatedNode: "• உருவகப்படுத்துதல் நோட்",
    hardwareNode: "• வன்பொருள் நோட்",
    analyzingText: "மண் மற்றும் வானிலை ஆய்வு...",
    loamy: "வண்டல் மண்",
    clay: "களிமண்",
    sandyLoam: "மணல் வண்டல் மண்",
    blackSoil: "கரிசல் மண்",
    drip: "சொட்டு நீர் பாசனம்",
    sprinkler: "தெளிப்பு நீர் பாசனம்",
    flood: "கால்வாய் பாசனம்",
    awd: "மாற்று ஈரம்-உலர்த்தல்",
    flowering: "பூக்கும் நிலை",
    vegetative: "வளர்ச்சி நிலை",
    maturity: "முதிர்ச்சி நிலை",
    tillering: "தூர்கட்டும் நிலை",
    liveUpdate: "நேரலை புதுப்பிப்பு",
  },
  en: {
    soilType: "Soil Type",
    irrigationSystem: "Irrigation System",
    sensorTelemetry: "Sensor Telemetry",
    simulatedNode: "• Labeled Simulation",
    hardwareNode: "• Hardware Node",
    analyzingText: "Analyzing Soil & Weather...",
    loamy: "Loamy",
    clay: "Clay",
    sandyLoam: "Sandy Loam",
    blackSoil: "Black Soil",
    drip: "Drip Irrigation",
    sprinkler: "Sprinkler",
    flood: "Furrow / Flood",
    awd: "Alternate Wetting & Drying",
    flowering: "Flowering Stage",
    vegetative: "Vegetative Stage",
    maturity: "Maturity Stage",
    tillering: "Tillering Stage",
    liveUpdate: "Live update",
  }
};

const CROP_TRANSLATIONS: Record<string, Record<string, string>> = {
  kn: {
    "Tomato": "ಟೊಮ್ಯಾಟೊ",
    "Rice": "ಭತ್ತ",
    "Paddy": "ಭತ್ತ",
    "Maize": "ಜೋಳ",
    "Sugarcane": "ಕಬ್ಬು",
    "North Parcel - Tomato": "ಉತ್ತರ ಪಾರ್ಸೆಲ್ - ಟೊಮ್ಯಾಟೊ",
    "East Canal - Paddy": "ಪೂರ್ವ ಕಾಲುವೆ - ಭತ್ತ",
    "South Ridge - Maize": "ದಕ್ಷಿಣ ಸಾಲು - ಜೋಳ",
    "West Borewell - Sugarcane": "ಪಶ್ಚಿಮ ಕೊಳವೆಬಾವಿ - ಕಬ್ಬು"
  },
  te: {
    "Tomato": "టొమాటో",
    "Rice": "వరి",
    "Paddy": "వరి",
    "Maize": "మొక్కజొన్న",
    "Sugarcane": "చెరకు",
    "North Parcel - Tomato": "ఉత్తర పార్సెల్ - టొమాటో",
    "East Canal - Paddy": "తూర్పు కాలువ - వరి",
    "South Ridge - Maize": "దక్షిణ గట్టు - మొక్కజొన్న",
    "West Borewell - Sugarcane": "పశ్చిమ బోరుబావి - చెరకు"
  },
  hi: {
    "Tomato": "टमाटर",
    "Rice": "धान",
    "Paddy": "धान",
    "Maize": "मक्का",
    "Sugarcane": "गन्ना",
    "North Parcel - Tomato": "उत्तर पार्सल - टमाटर",
    "East Canal - Paddy": "पूर्वी नहर - धान",
    "South Ridge - Maize": "दक्षिणी टीला - मक्का",
    "West Borewell - Sugarcane": "पश्चिमी बोरवेल - गन्ना"
  },
  ta: {
    "Tomato": "தக்காளி",
    "Rice": "நெல்",
    "Paddy": "நெல்",
    "Maize": "மக்காச்சோளம்",
    "Sugarcane": "கரும்பு",
    "North Parcel - Tomato": "வடக்கு பார்சல் - தக்காளி",
    "East Canal - Paddy": "கிழக்கு கால்வாய் - நெல்",
    "South Ridge - Maize": "தெற்கு வரப்பு - மக்காச்சோளம்",
    "West Borewell - Sugarcane": "மேற்கு ஆழ்துளைக்கிணறு - கரும்பு"
  }
};

interface FieldCardProps {
  field: FieldItem;
  onRefresh?: () => void;
  onOpenPredictionModal?: (prediction: MLPrediction, field: FieldItem) => void;
}

export default function FieldCard({ field, onRefresh, onOpenPredictionModal }: FieldCardProps) {
  const { language, t } = useLanguage();
  const ds = FIELD_STRINGS[language] || FIELD_STRINGS['hi'] || FIELD_STRINGS['en'];
  const cropMap = CROP_TRANSLATIONS[language] || {};

  const cleanName = field.name.replace(/\s*\(.*$/, '').trim();
  const localizedFieldName = cropMap[cleanName] || cropMap[field.name] || cleanName;
  const localizedCropName = cropMap[field.crop_type] || field.crop_type;

  // Localize growth stage
  const localizedGrowthStage = 
    field.growth_stage?.toLowerCase().includes('flower') ? ds.flowering :
    field.growth_stage?.toLowerCase().includes('veget') ? ds.vegetative :
    field.growth_stage?.toLowerCase().includes('tiller') ? ds.tillering :
    field.growth_stage?.toLowerCase().includes('matur') ? ds.maturity :
    field.growth_stage;

  // Localize soil type
  const localizedSoilType =
    field.soil_type?.toLowerCase().includes('loam') && field.soil_type?.toLowerCase().includes('sand') ? ds.sandyLoam :
    field.soil_type?.toLowerCase().includes('loam') ? ds.loamy :
    field.soil_type?.toLowerCase().includes('clay') ? ds.clay :
    field.soil_type?.toLowerCase().includes('black') ? ds.blackSoil :
    field.soil_type;

  // Localize irrigation type
  const localizedIrrigationType =
    field.irrigation_type?.toLowerCase().includes('drip') ? ds.drip :
    field.irrigation_type?.toLowerCase().includes('sprink') ? ds.sprinkler :
    field.irrigation_type?.toLowerCase().includes('awd') ? ds.awd :
    field.irrigation_type?.toLowerCase().includes('flood') ? ds.flood :
    field.irrigation_type;

  const [isTogglingPump, setIsTogglingPump] = useState(false);
  const [isRunningML, setIsRunningML] = useState(false);
  const [localPumpStatus, setLocalPumpStatus] = useState(field.pump_status);
  const [quickPrediction, setQuickPrediction] = useState<MLPrediction | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  // Handle Smart Pump Toggle
  const handleTogglePump = async (newStatus: 'ON' | 'OFF' | 'AUTO') => {
    try {
      setIsTogglingPump(true);
      const res = await api.togglePump(field.id, newStatus);
      setLocalPumpStatus(res.pump_status as any);
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Failed to toggle pump:', err);
    } finally {
      setIsTogglingPump(false);
    }
  };

  // Run ML Prediction for this field
  const handleRunML = async () => {
    try {
      setIsRunningML(true);
      const res = await api.predictIrrigation({ field_id: field.id });
      setQuickPrediction(res);
      setIsExpanded(true);
      if (onOpenPredictionModal) {
        onOpenPredictionModal(res, field);
      }
    } catch (err) {
      console.error('Failed to run ML prediction:', err);
    } finally {
      setIsRunningML(false);
    }
  };

  const isPumpActive = localPumpStatus === 'ON';
  const isAutoMode = localPumpStatus === 'AUTO';

  return (
    <div className={`bg-white rounded-3xl shadow-sm border transition-all duration-200 overflow-hidden ${
      field.moisture_status === 'CRITICAL_DRY' 
        ? 'border-red-300 ring-2 ring-red-100' 
        : 'border-slate-200/80 hover:border-agri-300 hover:shadow-md'
    }`}>
      {/* Top Banner & Crop Tag */}
      <div className="bg-gradient-to-r from-agri-50 to-white px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-xl bg-agri-100 flex items-center justify-center text-agri-800 font-bold text-sm">
            {field.crop_type.charAt(0)}
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800 leading-tight">
              {localizedFieldName}
            </h3>
            <div className="flex items-center space-x-2 text-xs text-slate-500 font-medium">
              <span>{localizedCropName}</span>
              <span>•</span>
              <span className="text-agri-700 font-semibold">{localizedGrowthStage}</span>
            </div>
          </div>
        </div>

        {/* Area Badge */}
        <div className="bg-white px-2.5 py-1 rounded-full border border-slate-200 text-xs font-semibold text-slate-600 shadow-2xs">
          {field.area_acres} {t('acres')}
        </div>
      </div>

      {/* Main Body: Moisture Gauge & Quick Agronomic Properties */}
      <div className="p-5">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Circular Moisture Gauge */}
          <div className="flex-shrink-0">
            <MoistureGauge
              value={field.latest_moisture}
              minTarget={field.target_moisture_min}
              maxTarget={field.target_moisture_max}
              status={field.moisture_status}
              size={135}
            />
          </div>

          {/* Field Agronomic Metrics */}
          <div className="flex-1 w-full grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
              <span className="text-slate-600 block text-[10px] font-bold uppercase">{t('moistureLevel')}</span>
              <span className="text-sm font-bold text-slate-800 flex items-center mt-0.5">
                <Droplets className="w-3.5 h-3.5 text-blue-500 mr-1" />
                {field.latest_moisture.toFixed(1)}%
              </span>
            </div>

            <div className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
              <span className="text-slate-600 block text-[10px] font-bold uppercase">{ds.soilType}</span>
              <span className="text-sm font-bold text-slate-800 flex items-center mt-0.5">
                <Layers className="w-3.5 h-3.5 text-amber-600 mr-1" />
                {localizedSoilType}
              </span>
            </div>

            <div className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
              <span className="text-slate-600 block text-[10px] font-bold uppercase">{ds.irrigationSystem}</span>
              <span className="text-xs font-bold text-slate-800 truncate block mt-0.5">
                {localizedIrrigationType}
              </span>
            </div>

            <div className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
              <span className="text-slate-600 block text-[10px] font-bold uppercase">{ds.sensorTelemetry}</span>
              <div className="flex items-center space-x-1 mt-0.5">
                <span className={`w-2 h-2 rounded-full ${
                  field.sensor_device_status === 'ONLINE' ? 'bg-emerald-500' :
                  field.sensor_device_status === 'LOW_BATTERY' ? 'bg-amber-500' : 'bg-red-400'
                }`} />
                <span className="text-xs font-bold text-slate-800 truncate">
                  {field.last_sensor_update_relative || ds.liveUpdate}
                </span>
              </div>
              <span className={`text-[10px] block font-semibold ${field.is_sensor_simulated ? 'text-amber-600' : 'text-emerald-700'}`}>
                {field.is_sensor_simulated ? ds.simulatedNode : ds.hardwareNode}
              </span>
            </div>
          </div>
        </div>

        {/* Smart Motor Remote Control Row */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Current Motor Status Indicator */}
          <div className="flex items-center space-x-2">
            <span className={`w-3 h-3 rounded-full ${isPumpActive ? 'bg-emerald-500 animate-ping' : isAutoMode ? 'bg-blue-500' : 'bg-slate-300'}`} />
            <span className="text-xs font-bold text-slate-700">
              {t('pumpStatus')}:{' '}
              <strong className={isPumpActive ? 'text-emerald-700' : isAutoMode ? 'text-blue-700' : 'text-slate-500'}>
                {localPumpStatus}
              </strong>
            </span>
          </div>

          {/* Action Buttons: Pump Controls */}
          <div className="flex items-center space-x-1.5 w-full sm:w-auto">
            {isPumpActive ? (
              <button
                disabled={isTogglingPump}
                onClick={() => handleTogglePump('OFF')}
                className="flex-1 sm:flex-none flex items-center justify-center space-x-1.5 bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all"
              >
                <Power className="w-3.5 h-3.5" />
                <span>{t('turnOffPump')}</span>
              </button>
            ) : (
              <button
                disabled={isTogglingPump}
                onClick={() => handleTogglePump('ON')}
                className="flex-1 sm:flex-none flex items-center justify-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all"
              >
                <Power className="w-3.5 h-3.5" />
                <span>{t('turnOnPump')}</span>
              </button>
            )}

            <button
              disabled={isTogglingPump}
              onClick={() => handleTogglePump(isAutoMode ? 'OFF' : 'AUTO')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                isAutoMode 
                  ? 'bg-blue-100 text-blue-800 border-blue-300' 
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
              }`}
            >
              {t('pumpAuto')}
            </button>
          </div>
        </div>

        {/* AI Prediction Quick Button */}
        <div className="mt-3">
          <button
            onClick={handleRunML}
            disabled={isRunningML}
            className="w-full bg-gradient-to-r from-agri-700 to-agri-800 hover:from-agri-800 hover:to-agri-900 text-white py-2.5 px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 shadow-sm transition-all active:scale-[0.99]"
          >
            <Sparkles className="w-4 h-4 text-amber-300 animate-spin" style={{ animationDuration: '4s' }} />
            <span>{isRunningML ? ds.analyzingText : t('predictWithAi')}</span>
          </button>
        </div>

        {/* Expanded AI Recommendation Box */}
        {quickPrediction && (
          <div className="mt-3 bg-agri-50/70 border border-agri-200 rounded-2xl p-3.5 text-xs text-slate-700 animate-fadeIn">
            <div className="flex items-center justify-between font-bold mb-1.5">
              <span className="flex items-center text-agri-900">
                <Sparkles className="w-3.5 h-3.5 text-agri-600 mr-1" />
                {t('aiAdvisory')}
              </span>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                quickPrediction.needs_irrigation ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
              }`}>
                {quickPrediction.urgency}
              </span>
            </div>
            <p className="text-slate-600 mb-2 leading-relaxed">
              {quickPrediction.explanation}
            </p>
            {quickPrediction.needs_irrigation ? (
              <div className="grid grid-cols-2 gap-2 bg-white/80 p-2 rounded-xl border border-agri-100 font-medium">
                <div>
                  <span className="text-[10px] text-slate-600 block">{t('recVolume')}</span>
                  <span className="text-agri-900 font-bold">{quickPrediction.total_field_volume_liters.toLocaleString()} L</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-600 block">{t('optimalSlot')}</span>
                  <span className="text-agri-900 font-bold">{quickPrediction.recommended_time_slot.split(' (')[0]}</span>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
