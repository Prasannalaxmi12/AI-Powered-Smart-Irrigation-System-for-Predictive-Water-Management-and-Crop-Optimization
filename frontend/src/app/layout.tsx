import type { Metadata, Viewport } from 'next';
import './globals.css';
import { LanguageProvider } from '../context/LanguageContext';
import InstallPrompt from '../components/InstallPrompt';
import OfflineBanner from '../components/OfflineBanner';

export const metadata: Metadata = {
  title: 'Krishi Jal | AI-Powered Smart Irrigation System',
  description: 'Predictive Water Management and Crop Optimization PWA for Smallholder Indian Farmers',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Krishi Jal',
  },
  icons: {
    icon: '/icons/icon.svg',
    apple: '/icons/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#1b4d3e',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="kn" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
      </head>
      <body className="font-sans antialiased bg-slate-50 text-slate-900 pb-20 md:pb-8 selection:bg-emerald-200" suppressHydrationWarning>
        <LanguageProvider>
          <OfflineBanner />
          {children}
          <InstallPrompt />
        </LanguageProvider>

        {/* Service Worker Management: Dev unregister / Prod PWA register */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                // In local development, purge any stale service workers or cached chunk hashes
                if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
                  navigator.serviceWorker.getRegistrations().then(function(registrations) {
                    for (var r of registrations) {
                      r.unregister().then(function() { console.log('Cleaned stale SW on localhost'); });
                    }
                  });
                  if ('caches' in window) {
                    caches.keys().then(function(names) {
                      for (var name of names) {
                        if (name.indexOf('krishi-jal') !== -1) caches.delete(name);
                      }
                    });
                  }
                } else {
                  window.addEventListener('load', function() {
                    navigator.serviceWorker.register('/sw.js').then(
                      function(reg) { console.log('Krishi Jal PWA ServiceWorker registered: ', reg.scope); },
                      function(err) { console.log('Krishi Jal PWA ServiceWorker registration failed: ', err); }
                    );
                  });
                }
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
