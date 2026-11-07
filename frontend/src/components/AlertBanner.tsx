'use client';

import React, { useState } from 'react';
import { AlertItem } from '../lib/types';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../lib/api';
import { 
  AlertTriangle, 
  Info, 
  CheckCircle, 
  Radio, 
  X,
  Volume2
} from 'lucide-react';

const ALERT_BANNER_STRINGS: Record<string, {
  telemetryOnline: string;
  activeNodesDesc: string;
  sendingPulse: string;
}> = {
  kn: {
    telemetryOnline: "ಐಒಟಿ ಸಂವೇದಕ ಟೆಲಿಮೆಟ್ರಿ ನೆಟ್‌ವರ್ಕ್ ಆನ್‌ಲೈನ್‌ನಲ್ಲಿದೆ",
    activeNodesDesc: "(4 ಸಕ್ರಿಯ LoRaWAN & WiFi ಮಣ್ಣಿನ ತೇವಾಂಶ ನೋಡ್‌ಗಳು)",
    sendingPulse: "ಪಲ್ಸ್ ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...",
  },
  te: {
    telemetryOnline: "ఐఓటీ సెన్సార్ టెలిమెట్రీ నెట్‌వర్క్ ఆన్‌లైన్‌లో ఉంది",
    activeNodesDesc: "(4 సక్రియ LoRaWAN & WiFi నేల తేమ నోడ్లు)",
    sendingPulse: "పల్స్ పంపుతోంది...",
  },
  hi: {
    telemetryOnline: "आईओटी सेंसर टेलीमेट्री नेटवर्क ऑनलाइन है",
    activeNodesDesc: "(4 सक्रिय LoRaWAN और WiFi मिट्टी नमी नोड्स)",
    sendingPulse: "पल्स भेजा जा रहा है...",
  },
  ta: {
    telemetryOnline: "IoT சென்சார் டெலிமெட்ரி நெட்வொர்க் ஆன்லைனில் உள்ளது",
    activeNodesDesc: "(4 செயலில் உள்ள LoRaWAN மற்றும் WiFi மண் ஈரப்பத முனைகள்)",
    sendingPulse: "துடிப்பு அனுப்பப்படுகிறது...",
  },
  en: {
    telemetryOnline: "IoT Sensor Telemetry Network Online",
    activeNodesDesc: "(4 active LoRaWAN & WiFi soil moisture nodes)",
    sendingPulse: "Sending Pulse...",
  }
};

interface AlertBannerProps {
  alerts: AlertItem[];
  onRefresh?: () => void;
}

export default function AlertBanner({ alerts, onRefresh }: AlertBannerProps) {
  const { language, t, speakText } = useLanguage();
  const ds = ALERT_BANNER_STRINGS[language] || ALERT_BANNER_STRINGS['hi'] || ALERT_BANNER_STRINGS['en'];
  const [isSimulating, setIsSimulating] = useState(false);

  // Unread alerts only
  const activeAlerts = alerts.filter(a => !a.is_read).slice(0, 2);

  const handleSimulateTick = async () => {
    try {
      setIsSimulating(true);
      await api.simulateSensorTick();
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Simulation tick failed:', err);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleDismiss = async (id: number) => {
    try {
      await api.markAlertRead(id);
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Failed to dismiss alert:', err);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Simulation Trigger Bar */}
      <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-2xl p-3 flex items-center justify-between shadow-2xs">
        <div className="flex items-center space-x-2 text-xs text-emerald-900 font-semibold">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>{ds.telemetryOnline}</span>
          <span className="hidden sm:inline text-emerald-600 font-normal">
            {ds.activeNodesDesc}
          </span>
        </div>

        <button
          onClick={handleSimulateTick}
          disabled={isSimulating}
          className="flex items-center space-x-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-2xs active:scale-95"
        >
          <Radio className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '3s' }} />
          <span>{isSimulating ? ds.sendingPulse : t('simulateTelemetry')}</span>
        </button>
      </div>

      {/* Active High-Priority Alerts */}
      {activeAlerts.map((alert) => {
        const isCritical = alert.severity === 'CRITICAL';
        const isWarning = alert.severity === 'WARNING';

        return (
          <div
            key={alert.id}
            className={`p-3.5 sm:p-4 rounded-2xl border flex items-start justify-between gap-3 shadow-2xs transition-all ${
              isCritical
                ? 'bg-red-50 border-red-300 text-red-900'
                : isWarning
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-sky-50 border-sky-300 text-sky-900'
            }`}
          >
            <div className="flex items-start space-x-3">
              {isCritical ? (
                <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5 animate-bounce" />
              ) : (
                <Info className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              )}
              <div>
                <div className="flex items-center space-x-2">
                  <h4 className="text-sm font-bold leading-tight">
                    {alert.title}
                  </h4>
                  <span className="text-[10px] font-mono uppercase bg-white/70 px-1.5 py-0.2 rounded border border-black/10">
                    {alert.sent_channels}
                  </span>
                </div>
                <p className="text-xs mt-1 opacity-90 leading-relaxed">
                  {alert.message}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1 flex-shrink-0">
              <button
                onClick={() => speakText(`${alert.title}. ${alert.message}`)}
                className="p-1.5 rounded-lg hover:bg-black/5 text-slate-700 transition-colors"
                title="Listen to alert in farmer language"
              >
                <Volume2 className="w-4 h-4" />
              </button>

              <button
                onClick={() => handleDismiss(alert.id)}
                className="p-1.5 rounded-lg hover:bg-black/5 text-slate-700 transition-colors"
                title="Dismiss alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
