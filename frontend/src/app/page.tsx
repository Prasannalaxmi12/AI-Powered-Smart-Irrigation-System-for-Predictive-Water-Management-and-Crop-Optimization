'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import FieldCard from '../components/FieldCard';
import WeatherWidget from '../components/WeatherWidget';
import QuickScheduleCard from '../components/QuickScheduleCard';
import WaterSavingsCard from '../components/WaterSavingsCard';
import AlertBanner from '../components/AlertBanner';
import MobileDashboard from '../components/MobileDashboard';
import VoiceAssistantModal from '../components/VoiceAssistantModal';
import ExplainableRecommendationModal from '../components/ExplainableRecommendationModal';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../lib/api';
import { useFarmer, personalGreeting } from '../lib/session';
import { 
  FieldItem, 
  WeatherData, 
  IrrigationScheduleItem, 
  AlertItem, 
  AnalyticsSummary,
  MLPrediction 
} from '../lib/types';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer 
} from 'recharts';
import { 
  Sprout, 
  RefreshCw, 
  Droplet, 
  Sparkles, 
  Layers, 
  Clock, 
  Activity, 
  TrendingUp, 
  Mic, 
  CheckCircle2, 
  ArrowRight,
  ShieldCheck,
  Calendar
} from 'lucide-react';

const DASHBOARD_STRINGS: Record<string, {
  systemActive: string;
  lastSensorUpdate: string;
  aiPipelineDesc: string;
  earlyMorningBadge: string;
  recCard1Title: string;
  recCard1Desc: string;
  recCard1Status: string;
  recCard2Title: string;
  recCard2Desc: string;
  recCard2Status: string;
  recCard3Title: string;
  recCard3Desc: string;
  recCard3Status: string;
  explainAi: string;
  fieldHealthTitle: string;
  fieldHealthSubtitle: string;
  usageChartTitle: string;
  usageChartSubtitle: string;
  legendFlood: string;
  legendAi: string;
  legendSaved: string;
}> = {
  kn: {
    systemActive: "ವ್ಯವಸ್ಥೆ ಸಕ್ರಿಯವಾಗಿದೆ",
    lastSensorUpdate: "ಕಳೆದ ಸಂವೇದಕ ನವೀಕರಣ: ಇದೀಗ",
    aiPipelineDesc: "ರಾಂಡಮ್ ಫಾರೆಸ್ಟ್ ಎಐ ವ್ಯವಸ್ಥೆ (FAO-56 ಪೆನ್ಮನ್-ಮಾಂಟೀತ್ ಸೂತ್ರ • 98.1% ನಿಖರತೆ)",
    earlyMorningBadge: "ಮುಂಜಾನೆಯ ನೀರಾವರಿ ಕಿಟಕಿ ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ",
    recCard1Title: "1. ಉತ್ತರ ಪಾರ್ಸೆಲ್ (ಟೊಮ್ಯಾಟೊ - ಹೂಬಿಡುವ ಹಂತ)",
    recCard1Desc: "ಮಣ್ಣಿನ ತೇವಾಂಶವು 16.8% ಕ್ಕೆ ಇಳಿದಿದೆ. ಹೂವು ಉದುರುವುದನ್ನು ತಡೆಯಲು ಬೆಳಗ್ಗೆ 06:00 ರಿಂದ 06:45 ರೊಳಗೆ 11,500 ಲೀಟರ್ ನೀರುಣಿಸಲು ಎಐ ಶಿಫಾರಸು ಮಾಡುತ್ತದೆ.",
    recCard1Status: "ಸ್ಥಿತಿ: ತುರ್ತು ಆದ್ಯತೆ",
    recCard2Title: "2. ಪೂರ್ವ ಕಾಲುವೆ (ಭತ್ತ - ಪರ್ಯಾಯ ನೀರಾವರಿ)",
    recCard2Desc: "ಮಣ್ಣಿನ ತೇವಾಂಶವು 36.1% ಸಮೃದ್ಧವಾಗಿದೆ. ಬುಧವಾರ ಬರಲಿರುವ 18 ಮಿ.ಮೀ ಮಳೆಯ ಕಾರಣ ರೇನ್ ಗಾರ್ಡ್ ನೀರಾವರಿಯನ್ನು ಮುಂದೂಡಿದೆ.",
    recCard2Status: "ಸ್ಥಿತಿ: ರೇನ್ ಗಾರ್ಡ್ ನೀರು ಉಳಿಸುತ್ತಿದೆ",
    recCard3Title: "3. ದಕ್ಷಿಣ ಸಾಲು (ಜೋಳ - ಆರಂಭಿಕ ಹಂತ)",
    recCard3Desc: "ತೇವಾಂಶವು 20.6% ರಷ್ಟಿದ್ದು ಸ್ಥಿರವಾಗಿದೆ. ಇಂದು ಬೆಳಗ್ಗೆ 35 ನಿಮಿಷಗಳ ಸಿಂಪಡಣೆ ನೀರಾವರಿ ಪೂರ್ಣಗೊಂಡಿದೆ.",
    recCard3Status: "ಸ್ಥಿತಿ: ಅತ್ಯುತ್ತಮ ಬೆಳವಣಿಗೆ",
    explainAi: "ಎಐ ನಿರ್ಧಾರ ವಿವರಣೆ",
    fieldHealthTitle: "ಹೊಲಗಳ ಆರೋಗ್ಯ ಕಾರ್ಡ್‌ಗಳು ಮತ್ತು ನಿಯಂತ್ರಣಗಳು",
    fieldHealthSubtitle: "ಸ್ಮಾರ್ಟ್ ಪಂಪ್ ನಿಯಂತ್ರಣದೊಂದಿಗೆ (ಆನ್, ಆಫ್, ಆಟೋ) ನಿರಂತರ ಬೇರು-ಮಟ್ಟದ ತೇವಾಂಶ ಮಾಹಿತಿ",
    usageChartTitle: "ವಾರದ ನೀರಿನ ಬಳಕೆ ಮತ್ತು ಉಳಿತಾಯ ಪ್ರವೃತ್ತಿ",
    usageChartSubtitle: "ಸಾಂಪ್ರದಾಯಿಕ ಕಾಲುವೆ ನೀರಾವರಿಗೆ ಹೋಲಿಸಿದರೆ ಎಐ ಹನಿ ನೀರಾವರಿ ಉಳಿತಾಯ",
    legendFlood: "ಸಾಂಪ್ರದಾಯಿಕ ಕಾಲುವೆ ನೀರಾವರಿ (ಲೀ)",
    legendAi: "ಎಐ ನಿಖರ ನೀರಾವರಿ (ಲೀ)",
    legendSaved: "ಉಳಿಸಿದ ನೀರು (ಲೀ)",
  },
  te: {
    systemActive: "సిస్టమ్ సక్రియంగా ఉంది",
    lastSensorUpdate: "చివరి సెన్సార్ అప్‌డేట్: ఇప్పుడే",
    aiPipelineDesc: "రాండమ్ ఫారెస్ట్ ఏఐ పైప్‌లైన్ (FAO-56 పెన్మాన్-మాంటీత్ ప్రమాణం • 98.1% ఖచ్చితత్వం)",
    earlyMorningBadge: "తెల్లవారుజామున నీరందించడం శ్రేయస్కరం",
    recCard1Title: "1. ఉత్తర పార్సెల్ (టొమాటో - పూత దశ)",
    recCard1Desc: "నేల తేమ 16.8% కి తగ్గింది. పూత రాలకుండా నిరోధించడానికి ఉదయం 06:00 నుండి 06:45 మధ్య 11,500 లీటర్ల నీరు అందించాలని ఏఐ సిఫార్సు చేస్తోంది.",
    recCard1Status: "స్థితి: అధిక ప్రాధాన్యత",
    recCard2Title: "2. తూర్పు కాలువ (వరి - ప్రత్యామ్నాయ తడి)",
    recCard2Desc: "నేల తేమ 36.1% వద్ద అనుకూలంగా ఉంది. బుధవారం రాబోయే 18 మి.మీ వర్షం కారణంగా రెయిన్ గార్డ్ సాగునీటిని వాయిదా వేసింది.",
    recCard2Status: "స్థితి: రెయిన్ గార్డ్ నీటిని ఆదా చేస్తోంది",
    recCard3Title: "3. దక్షిణ గట్టు (మొక్కజొన్న - ప్రారంభ దశ)",
    recCard3Desc: "తేమ 20.6% వద్ద స్థిరంగా ఉంది. ఈ ఉదయం 35 నిమిషాల స్ప్రింక్లర్ నిర్వహణ చక్రం పూర్తయింది.",
    recCard3Status: "స్థితి: అనుకూలమైన పెరుగుదల",
    explainAi: "ఏఐ నిర్ణయ వివరణ",
    fieldHealthTitle: "పొలాల ఆరోగ్య కార్డులు & రిమోట్ కంట్రోల్స్",
    fieldHealthSubtitle: "స్మార్ట్ మోటార్ పంప్ నియంత్రణలతో (ఆన్, ఆఫ్, ఆటో) నిరంతర వేరు-మండల నేల తేమ వివరాలు",
    usageChartTitle: "వారపు నీటి వినియోగం & పొదుపు పోకడలు",
    usageChartSubtitle: "సాంప్రదాయ ముంపు సాగునీటితో పోల్చితే ఏఐ బిందు/స్ప్రింక్లర్ ఖచ్చితత్వ పొదుపు",
    legendFlood: "సాంప్రదాయ ముంపు నీటిపారుదల (లీ)",
    legendAi: "ఏఐ ఖచ్చితత్వ వినియోగం (లీ)",
    legendSaved: "ఆదా చేసిన నీరు (లీ)",
  },
  hi: {
    systemActive: "प्रणाली सक्रिय है",
    lastSensorUpdate: "अंतिम सेंसर अपडेट: अभी",
    aiPipelineDesc: "रैंडम फॉरेस्ट एआई मॉडल (FAO-56 पेनमैन-मोंटीथ मानक • 98.1% सटीकता)",
    earlyMorningBadge: "सुबह के समय सिंचाई की सिफारिश",
    recCard1Title: "1. उत्तर पार्सल (टमाटर - फूल आने की अवस्था)",
    recCard1Desc: "मिट्टी की नमी घटकर 16.8% हो गई है। फूलों को गिरने से रोकने के लिए सुबह 06:00 से 06:45 के बीच 11,500 लीटर पानी देने की एआई सलाह देता है।",
    recCard1Status: "स्थिति: उच्च प्राथमिकता",
    recCard2Title: "2. पूर्वी नहर (धान - आल्टरनेट वेटिंग)",
    recCard2Desc: "मिट्टी की नमी 36.1% पर पर्याप्त है। बुधवार को 18 मिमी बारिश के पूर्वानुमान के कारण रेन गार्ड ने सिंचाई स्थगित कर दी है।",
    recCard2Status: "स्थिति: रेन गार्ड पानी बचा रहा है",
    recCard3Title: "3. दक्षिणी मेढ़ (मक्का - प्रारंभिक)",
    recCard3Desc: "नमी 20.6% पर स्थिर है। आज सुबह 35 मिनट का फव्वारा सिंचाई चक्र पूरा हुआ।",
    recCard3Status: "स्थिति: इष्टतम विकास अवस्था",
    explainAi: "एआई निर्णय व्याख्या",
    fieldHealthTitle: "खेत स्वास्थ्य कार्ड और रिमोट कंट्रोल",
    fieldHealthSubtitle: "स्मार्ट पंप नियंत्रण (चालू, बंद, ऑटो) के साथ निरंतर जड़-क्षेत्र मिट्टी की नमी",
    usageChartTitle: "साप्ताहिक जल उपयोग और बचत रुझान",
    usageChartSubtitle: "पारंपरिक बाढ़ सिंचाई की तुलना में एआई ड्रिप/स्प्रिंकलर बचत",
    legendFlood: "पारंपरिक बाढ़ सिंचाई (लीटर)",
    legendAi: "एआई सटीक सिंचाई (लीटर)",
    legendSaved: "बचाया गया पानी (लीटर)",
  },
  ta: {
    systemActive: "அமைப்பு செயலில் உள்ளது",
    lastSensorUpdate: "கடைசி சென்சார் புதுப்பிப்பு: சற்று முன்",
    aiPipelineDesc: "ரேண்டம் ஃபாரஸ்ட் AI மாதிரி (FAO-56 பென்மேன்-மாண்டீத் • 98.1% துல்லியம்)",
    earlyMorningBadge: "அதிகாலை பாசன நேரம் பரிந்துரைக்கப்படுகிறது",
    recCard1Title: "1. வடக்கு பார்சல் (தக்காளி - பூக்கும் நிலை)",
    recCard1Desc: "மண் ஈரப்பதம் 16.8% ஆக குறைந்துள்ளது. பூ உதிர்வதைத் தடுக்க காலை 06:00 முதல் 06:45 வரை 11,500 லிட்டர் தண்ணீர் பாய்ச்ச AI பரிந்துரைக்கிறது.",
    recCard1Status: "நிலை: உயர் முன்னுரிமை",
    recCard2Title: "2. கிழக்கு கால்வாய் (நெல் - மாற்று பாசனம்)",
    recCard2Desc: "மண் ஈரப்பதம் 36.1% ஆக ஆரோக்கியமாக உள்ளது. புதன்கிழமை வரவிருக்கும் 18 மிமீ மழை காரணமாக ரெயின் கார்டு பாசனத்தை ஒத்திவைத்துள்ளது.",
    recCard2Status: "நிலை: ரெயின் கார்டு தண்ணீரை சேமிக்கிறது",
    recCard3Title: "3. தெற்கு பகுதி (மக்காச்சோளம் - ஆரம்ப நிலை)",
    recCard3Desc: "ஈரப்பதம் 20.6% ஆக சீராக உள்ளது. இன்று காலை 35 நிமிட தெளிப்பு பாசன சுழற்சி முடிந்தது.",
    recCard3Status: "நிலை: உகந்த வளர்ச்சி நிலை",
    explainAi: "AI முடிவை விளக்குக",
    fieldHealthTitle: "நில ஆரோக்கிய அட்டைகள் & கட்டுப்பாடுகள்",
    fieldHealthSubtitle: "ஸ்மார்ட் பம்ப் கட்டுப்பாடுகளுடன் (ஆன், ஆஃப், ஆட்டோ) தொடர்ச்சியான வேர்-மண்டல மண் ஈரப்பதம்",
    usageChartTitle: "வாராந்திர நீர் பயன்பாடு & சேமிப்பு போக்குகள்",
    usageChartSubtitle: "பாரம்பரிய வெள்ளப் பாசனத்துடன் ஒப்பிடும்போது AI சொட்டுநீர் பாசன சேமிப்பு",
    legendFlood: "பாரம்பரிய வெள்ள பாசனம் (லி)",
    legendAi: "AI துல்லிய பாசனம் (லி)",
    legendSaved: "சேமிக்கப்பட்ட நீர் (லி)",
  },
  en: {
    systemActive: "System Active",
    lastSensorUpdate: "Last sensor update: Just now",
    aiPipelineDesc: "Random Forest Multi-Target Pipeline (FAO-56 Penman-Monteith Baseline • 98.1% Accuracy)",
    earlyMorningBadge: "Early Morning Window Recommended",
    recCard1Title: "1. North Parcel (Tomato - Flowering)",
    recCard1Desc: "Soil moisture is depleted to 16.8%. AI recommends 11,500 L between 06:00 AM and 06:45 AM to avoid blossom end rot.",
    recCard1Status: "Status: High Priority",
    recCard2Title: "2. East Canal (Paddy - Alternate Wetting)",
    recCard2Desc: "Standing soil moisture is healthy at 36.1%. Rain Guard has deferred Wednesday cycle due to upcoming 18mm monsoon shower.",
    recCard2Status: "Status: Rain Guard Conserving Water",
    recCard3Title: "3. South Ridge (Maize - Initial)",
    recCard3Desc: "Moisture is stable at 20.6%. 35-minute sprinkler maintenance cycle completed this morning.",
    recCard3Status: "Status: Optimal Growth Condition",
    explainAi: "Explain AI Decision",
    fieldHealthTitle: "Field Health Cards & Remote Controls",
    fieldHealthSubtitle: "Continuous root-zone soil telemetry with smart pump toggles (ON, OFF, AUTO)",
    usageChartTitle: "Weekly Water Usage & Conservation Trends",
    usageChartSubtitle: "Precision AI Drip/Sprinkler volume vs Traditional Flood Irrigation baseline",
    legendFlood: "Traditional Flood Irrigation (L)",
    legendAi: "AI Precision Applied (L)",
    legendSaved: "Water Conserved (L)",
  }
};

const CROP_TRANSLATIONS: Record<string, Record<string, string>> = {
  Tomato: { kn: 'ಟೊಮ್ಯಾಟೊ', te: 'టొమాటో', hi: 'टमाटर', ta: 'தக்காளி', en: 'Tomato' },
  'Rice (Paddy)': { kn: 'ಭತ್ತ', te: 'వరి', hi: 'धान', ta: 'நெல்', en: 'Rice (Paddy)' },
  Rice: { kn: 'ಭತ್ತ', te: 'వరి', hi: 'धान', ta: 'நெல்', en: 'Rice' },
  Paddy: { kn: 'ಭತ್ತ', te: 'వరి', hi: 'धान', ta: 'நெல்', en: 'Paddy' },
  'Maize (Corn)': { kn: 'ಜೋಳ', te: 'మొక్కజొన్న', hi: 'मक्का', ta: 'மக்காச்சோளம்', en: 'Maize (Corn)' },
  Maize: { kn: 'ಜೋಳ', te: 'మొక్కజొన్న', hi: 'मक्का', ta: 'மக்காச்சோளம்', en: 'Maize' },
  Sugarcane: { kn: 'ಕಬ್ಬು', te: 'చెరకు', hi: 'गन्ना', ta: 'கரும்பு', en: 'Sugarcane' },
};

export default function DashboardPage() {
  const { t, language } = useLanguage();
  const ds = DASHBOARD_STRINGS[language] || DASHBOARD_STRINGS.en;
  const { farmer } = useFarmer();

  const [fields, setFields] = useState<FieldItem[]>([]);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [schedules, setSchedules] = useState<IrrigationScheduleItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modals & Active Prediction
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const [activePrediction, setActivePrediction] = useState<{ prediction: MLPrediction; field: FieldItem } | null>(null);

  // Fetch all dashboard data
  const loadDashboardData = useCallback(async () => {
    try {
      const [fieldsData, weatherData, schedulesData, alertsData, analyticsData] = await Promise.all([
        api.getFields(),
        api.getWeather(),
        api.getSchedules('today'),
        api.getAlerts(),
        api.getAnalytics()
      ]);

      setFields(fieldsData);
      setWeather(weatherData);
      setSchedules(schedulesData);
      setAlerts(alertsData);
      setAnalytics(analyticsData);
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    loadDashboardData();
  };

  const handleOpenFieldExplanation = async (fieldId?: number) => {
    const targetField = (fieldId ? fields.find(f => f.id === fieldId) : fields[0]) || fields[0];
    if (!targetField) return;
    try {
      setRefreshing(true);
      const pred = await api.predictIrrigation({ field_id: targetField.id });
      setActivePrediction({ prediction: pred, field: targetField });
    } catch (e) {
      console.error('Failed to get prediction:', e);
    } finally {
      setRefreshing(false);
    }
  };

  const unreadAlerts = alerts.filter(a => !a.is_read).length;

  // Calculated Dashboard KPI Metrics
  const totalFieldsCount = fields.length || 4;
  const uniqueCrops = Array.from(new Set(fields.map(f => f.crop_type))).filter(Boolean);
  const avgMoisture = fields.length 
    ? (fields.reduce((acc, f) => acc + f.latest_moisture, 0) / fields.length).toFixed(1)
    : '26.0';
  const lowestField = [...fields].sort((a, b) => a.latest_moisture - b.latest_moisture)[0];

  // Water Consumed Today (sum of completed/running schedules today)
  const waterConsumedToday = schedules
    .filter(s => s.status === 'COMPLETED' || s.status === 'RUNNING')
    .reduce((acc, s) => acc + s.water_volume_liters, 0) || 8200;

  // Next Irrigation Time (first pending schedule)
  const nextPendingSchedule = schedules.find(s => s.status === 'PENDING') || {
    start_time: '06:00 AM',
    field_name: 'North Parcel - Tomato',
    duration_minutes: 45
  };

  const chartData = analytics?.daily_trends || [
    { date: 'Oct 20', water_used: 8500, baseline: 14800, water_saved: 6300 },
    { date: 'Oct 22', water_used: 0, baseline: 16000, water_saved: 16000 },
    { date: 'Oct 24', water_used: 9400, baseline: 15000, water_saved: 5600 },
    { date: 'Oct 26', water_used: 8200, baseline: 14500, water_saved: 6300 },
    { date: 'Today', water_used: waterConsumedToday, baseline: 15000, water_saved: 15000 - waterConsumedToday },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar Navigation */}
      <Sidebar
        unreadAlertsCount={unreadAlerts}
        onOpenVoiceModal={() => setIsVoiceOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <Navbar
          onOpenVoiceModal={() => setIsVoiceOpen(true)}
          unreadAlertsCount={unreadAlerts}
        />

        <MobileDashboard
          fields={fields}
          weather={weather}
          schedules={schedules}
          alerts={alerts}
          analytics={analytics}
          loading={loading}
          refreshing={refreshing}
          onRefresh={handleManualRefresh}
          onOpenVoice={() => setIsVoiceOpen(true)}
          onExplain={handleOpenFieldExplanation}
        />

        <main className="hidden lg:block max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
          {/* Top Welcome Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center space-x-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-agri-700 to-agri-900 flex items-center justify-center text-white font-bold shadow-md">
                <Sprout className="w-7 h-7 text-agri-200" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    {personalGreeting(t('welcomeFarmer'), farmer.name)}
                  </h1>
                  <span className="hidden sm:inline bg-emerald-100 text-emerald-800 text-xs px-2.5 py-0.5 rounded-full font-bold">
                    {ds.systemActive}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span>{farmer.district || 'Mandya'}, {farmer.state || 'Karnataka'} • {farmer.acres || 8.8} {t('acres')} total</span>
                  <span>•</span>
                  <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60" suppressHydrationWarning>
                    {ds.lastSensorUpdate}
                  </span>
                </p>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setIsVoiceOpen(true)}
                className="flex items-center space-x-2 bg-gradient-to-r from-emerald-600 to-agri-700 hover:from-emerald-700 hover:to-agri-800 text-white px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold shadow-md active:scale-95 transition-all"
              >
                <Mic className="w-4 h-4 text-amber-300 animate-pulse" />
                <span>{t('navVoice')}</span>
              </button>

              <button
                onClick={handleManualRefresh}
                disabled={refreshing}
                className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition-all border border-slate-200 shadow-2xs"
                title={t('refresh')}
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-agri-600' : ''}`} />
              </button>
            </div>
          </div>

          {/* Critical Alerts Banner (Drought risk, Rain guard notices, Hardware status) */}
          <AlertBanner
            alerts={alerts}
            onRefresh={loadDashboardData}
          />

          {/* 4 Explicit Dashboard KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* KPI 1: Total Fields and Crops */}
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-600 uppercase">
                  {t('navFields')}
                </span>
                <Layers className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900">
                {totalFieldsCount} <span className="text-sm font-bold text-slate-500">{t('navFields')}</span>
              </div>
              <div className="text-xs font-semibold text-agri-700 mt-1 truncate">
                {uniqueCrops.slice(0, 3).map(c => CROP_TRANSLATIONS[c]?.[language] || c).join(', ')}
              </div>
            </div>

            {/* KPI 2: Current Soil Moisture */}
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-600 uppercase">
                  {t('moistureLevel')}
                </span>
                <Droplet className="w-4 h-4 text-sky-500" fill="#0ea5e9" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900">
                {avgMoisture}
                <span className="text-sm font-bold text-slate-500 ml-0.5">%</span>
              </div>
              <div className="text-xs font-bold text-red-600 mt-1 truncate">
                {lowestField ? `${CROP_TRANSLATIONS[lowestField.crop_type]?.[language] || lowestField.crop_type}: ${lowestField.latest_moisture}% (${t('criticalDry')})` : t('allCaughtUp')}
              </div>
            </div>

            {/* KPI 3: Water Consumed Today */}
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-600 uppercase">
                  {t('waterSavingsTitle')}
                </span>
                <TrendingUp className="w-4 h-4 text-sky-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900">
                {waterConsumedToday.toLocaleString()}
                <span className="text-sm font-bold text-slate-500 ml-0.5">{t('litersUnit')}</span>
              </div>
              <div className="text-xs font-bold text-emerald-600 mt-1">
                ↓ 38% {t('waterSavedEst')}
              </div>
            </div>

            {/* KPI 4: Next Irrigation Time */}
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-600 uppercase">
                  {t('navSchedule')}
                </span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900 truncate">
                {nextPendingSchedule.start_time}
              </div>
              <div className="text-xs font-bold text-slate-600 mt-1 truncate">
                {nextPendingSchedule.field_name} ({nextPendingSchedule.duration_minutes}m)
              </div>
            </div>
          </div>

          {/* Daily Irrigation Recommendations (AI ML Random Forest Card) */}
          <div className="bg-gradient-to-br from-agri-50 to-emerald-50/40 p-5 rounded-3xl border border-agri-200 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-emerald-100 rounded-xl text-emerald-800">
                  <Sparkles className="w-5 h-5 text-agri-800" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {t('aiAdvisory')}
                  </h3>
                  <span className="text-xs text-agri-700 font-medium">
                    {ds.aiPipelineDesc}
                  </span>
                </div>
              </div>

              <span className="bg-white text-agri-800 text-xs px-3 py-1 rounded-full font-bold border border-agri-200 self-start sm:self-auto">
                {ds.earlyMorningBadge}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="bg-white p-3.5 rounded-2xl border border-agri-100 shadow-2xs flex flex-col justify-between">
                <div>
                  <span className="font-bold text-slate-800 block text-sm mb-1">
                    {ds.recCard1Title}
                  </span>
                  <p className="text-slate-600 leading-relaxed">
                    {ds.recCard1Desc}
                  </p>
                  <div className="mt-2 text-red-600 font-bold">
                    {ds.recCard1Status}
                  </div>
                </div>
                <button
                  onClick={() => handleOpenFieldExplanation(fields[0]?.id || 1)}
                  className="mt-3 w-full py-1.5 px-2 bg-red-50 hover:bg-red-100 text-red-700 font-bold rounded-xl border border-red-200 transition-all flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{ds.explainAi}</span>
                </button>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-agri-100 shadow-2xs flex flex-col justify-between">
                <div>
                  <span className="font-bold text-slate-800 block text-sm mb-1">
                    {ds.recCard2Title}
                  </span>
                  <p className="text-slate-600 leading-relaxed">
                    {ds.recCard2Desc}
                  </p>
                  <div className="mt-2 text-emerald-600 font-bold">
                    {ds.recCard2Status}
                  </div>
                </div>
                <button
                  onClick={() => handleOpenFieldExplanation(fields[1]?.id || 2)}
                  className="mt-3 w-full py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-xl border border-emerald-200 transition-all flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{ds.explainAi}</span>
                </button>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-agri-100 shadow-2xs flex flex-col justify-between">
                <div>
                  <span className="font-bold text-slate-800 block text-sm mb-1">
                    {ds.recCard3Title}
                  </span>
                  <p className="text-slate-600 leading-relaxed">
                    {ds.recCard3Desc}
                  </p>
                  <div className="mt-2 text-agri-700 font-bold">
                    {ds.recCard3Status}
                  </div>
                </div>
                <button
                  onClick={() => handleOpenFieldExplanation(fields[2]?.id || 3)}
                  className="mt-3 w-full py-1.5 px-2 bg-agri-50 hover:bg-agri-100 text-agri-800 font-bold rounded-xl border border-agri-200 transition-all flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{ds.explainAi}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Weather Forecast Card */}
          <WeatherWidget weather={weather} />

          {/* Field Health Cards Grid */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-black text-slate-900 tracking-tight">
                  {ds.fieldHealthTitle}
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  {ds.fieldHealthSubtitle}
                </p>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="bg-white rounded-3xl p-6 border border-slate-200 h-64 animate-pulse"></div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {fields.map((field) => (
                  <FieldCard
                    key={field.id}
                    field={field}
                    onRefresh={loadDashboardData}
                    onOpenPredictionModal={(pred, f) => setActivePrediction({ prediction: pred, field: f })}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Weekly Water Usage Charts (Directly on Dashboard) */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center">
                  <Activity className="w-5 h-5 text-agri-700 mr-2" />
                  {ds.usageChartTitle}
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  {ds.usageChartSubtitle}
                </p>
              </div>
            </div>

            <div className="w-full h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} unit="L" />
                  <Tooltip
                    formatter={(value: any) => [`${Number(value).toLocaleString()} ${t('litersUnit')}`]}
                    contentStyle={{ backgroundColor: '#0f172a', borderRadius: '16px', border: 'none', color: '#fff', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar dataKey="baseline" fill="#cbd5e1" name={ds.legendFlood} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="water_used" fill="#2e7d32" name={ds.legendAi} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="water_saved" fill="#38bdf8" name={ds.legendSaved} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Section: Today's Schedule & Water Conservation Metrics */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <QuickScheduleCard
              schedules={schedules}
              onRefresh={loadDashboardData}
            />
            <WaterSavingsCard
              analytics={analytics}
            />
          </div>
        </main>
      </div>

      {/* Krishi Mitra Voice Assistant Modal */}
      <VoiceAssistantModal
        isOpen={isVoiceOpen}
        onClose={() => setIsVoiceOpen(false)}
        onActionComplete={loadDashboardData}
      />

      {/* Explainable AI Irrigation Recommendation Modal */}
      <ExplainableRecommendationModal
        isOpen={!!activePrediction}
        onClose={() => setActivePrediction(null)}
        prediction={activePrediction?.prediction || null}
        field={activePrediction?.field || null}
        onActionComplete={loadDashboardData}
      />
    </div>
  );
}
