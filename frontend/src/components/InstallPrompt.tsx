'use client';

import React, { useState, useEffect } from 'react';
import { Download, X } from 'lucide-react';

export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowPrompt(true);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setShowPrompt(false);
    }
    setDeferredPrompt(null);
  };

  if (!showPrompt) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-50 bg-agri-900 text-white p-4 rounded-3xl shadow-2xl border border-agri-700 flex items-center justify-between gap-3 animate-slideUp">
      <div className="flex items-center space-x-3">
        <div className="w-10 h-10 rounded-2xl bg-emerald-500 flex items-center justify-center text-white font-bold flex-shrink-0">
          <Download className="w-5 h-5" />
        </div>
        <div>
          <h4 className="text-sm font-bold leading-tight">Install Krishi Jal App</h4>
          <p className="text-[11px] text-agri-200 mt-0.5">
            Works offline in rural areas with 1-tap home screen access.
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-1 flex-shrink-0">
        <button
          onClick={handleInstall}
          className="bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-md transition-all"
        >
          Install
        </button>
        <button
          onClick={() => setShowPrompt(false)}
          className="p-1.5 text-agri-300 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
