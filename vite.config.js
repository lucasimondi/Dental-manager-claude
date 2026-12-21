import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { copyFileSync, mkdirSync } from 'node:fs';
import { VitePWA } from 'vite-plugin-pwa';
import { ocrAssets } from './scripts/viteOcrAssets.mjs';
import { pdfjsAssets } from './scripts/vitePdfjsAssets.mjs';

export default defineConfig({
  plugins: [
    react(),
    ocrAssets(),
    pdfjsAssets(),
    VitePWA({
      registerType: 'autoUpdate',
      // POL-UI-029: registered explicitly in src/App.jsx (via
      // `virtual:pwa-register`) instead of the default auto-injected
      // script, so an update installing in the background can surface a
      // "tocca per aggiornare" banner — the default left new deploys
      // invisible to an already-open PWA (backgrounded/resumed, never a
      // real reload) until the next full relaunch.
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'poliedron.webmanifest', 'poliedron-*.png'],
      manifest: {
        name: 'Poliedron',
        short_name: 'Poliedron',
        description: 'Gestionale per studi professionali e sanitari',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#F0F4F8',
        theme_color: '#185FA5',
        orientation: 'portrait',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // POL-UI-035 — Product Owner: "ogni volta prima di recepire
        // aggiornamenti impiega tanto e qualche volta non li aggiorna".
        // Root cause: vite-plugin-pwa only auto-sets skipWaiting/clientsClaim
        // for registerType:'autoUpdate' when injectRegister is 'auto' or
        // unset (see its source, generateSW branch) — but POL-UI-029 set
        // injectRegister:false (to register the SW ourselves and show an
        // update banner), which silently opted back OUT of skipWaiting/
        // clientsClaim too. Verified live: the deployed sw.js only listened
        // for a SKIP_WAITING postMessage instead of calling it unconditionally
        // at install — so a new service worker sat in "waiting" and never
        // activated until literally every open tab/PWA instance of the app
        // was closed at once, which a single reload (POL-UI-032) or
        // logout/login essentially never achieves. Setting these explicitly
        // restores the behavior registerType:'autoUpdate' is supposed to
        // have: the new SW takes over as soon as it finishes installing.
        skipWaiting: true,
        clientsClaim: true,
        // PDF-PRO fase 3: anche il worker di pdf.js (.mjs), così i PDF si aprono offline.
        globPatterns: ['**/*.{js,mjs,css,html,png,svg,ico,woff2}'],
        // SCAN-PDF-MANAGER: il motore OCR (~5 MB) si scarica solo quando serve, non con l'app.
        globIgnores: ['ocr/**', 'pdfjs/**'],
        // The Poliedron phone app has its own page (icon + manifest). Without
        // this, the studio app's service worker answered /poliedron/ with the
        // studio's index.html, so "Installa" installed Poliedra, not Poliedron.
        navigateFallbackDenylist: [/^\/poliedron/, /^\/personal/, /^\/scan(\/|$)/, /^\/pdf(\/|$)/, /^\/(auto|casa|salute|rubrica|liste|banche|bimbe)(\/|$)/, /^\/archivio/, /^\/oauth\/consent\/?$/],
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) => request.mode === 'navigate' && (url.pathname.startsWith('/poliedron') || url.pathname.startsWith('/personal') || /^\/scan(\/|$)/.test(url.pathname) || /^\/pdf(\/|$)/.test(url.pathname) || /^\/(auto|casa|salute|rubrica|liste|banche|bimbe)(\/|$)/.test(url.pathname) || url.pathname.startsWith('/archivio')),
            handler: 'NetworkFirst',
            options: { cacheName: 'poliedron-app-shell', networkTimeoutSeconds: 4 },
          },
          {
            // PDF-PRO fase 3: decoder e font di pdf.js (versionati) restano in cache dopo il primo uso, anche offline.
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.startsWith('/pdfjs/'),
            handler: 'CacheFirst',
            options: { cacheName: 'pdfjs-risorse', expiration: { maxEntries: 200 } },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 365, maxEntries: 20 },
            },
          },
        ],
      },
    }),
    {
      // POL-VITA-002: dashboard dell'archivio personale (file unico, fonte poliedron/archivio/index.html),
      // pubblicata così com'è su /archivio/. Si collega solo al progetto Supabase archivio-documenti.
      name: 'archivio-dashboard',
      apply: 'build',
      closeBundle() {
        mkdirSync(resolve('dist/archivio'), { recursive: true });
        copyFileSync(resolve('poliedron/archivio/index.html'), resolve('dist/archivio/index.html'));
      },
    },
    {
      name: 'poliedron-install-identity',
      enforce: 'post',
      transformIndexHtml: {
        order: 'post',
        handler(html, context) {
          const file = context.filename.replaceAll('\\', '/');
          // POL-VITA-001: Poliedron Personal (/personal/) ha anch'essa una propria identità.
          const manifest = file.endsWith('/poliedron/index.html') ? '/poliedron.webmanifest'
            : file.endsWith('/personal/index.html') ? '/personal.webmanifest' : null;
          if (!manifest) return html;
          // vite-plugin-pwa injects the main app's manifest into every entry.
          // This install must have its own identity and launch URL.
          return html.replace(/<link\b[^>]*rel=["']manifest["'][^>]*>/g, '')
            .replace('</head>', `<link rel="manifest" href="${manifest}"/></head>`);
        },
      },
    },
  ],
  build: {
    outDir: 'dist', // cache bust 155200,
    rollupOptions: {
      input: { main: resolve('index.html'), poliedron: resolve('poliedron/index.html'), personal: resolve('personal/index.html') },
      output: {
        // POL-PERF-001: funzione invece dell'elenco fisso. Con l'elenco,
        // Rollup metteva React e alcuni helper condivisi dentro i chunk di
        // recharts e jsPDF: il file iniziale li importava da lì e ogni
        // avvio scaricava ~880 kB di grafici e PDF anche se non servivano.
        // Ora React/scheduler, gli helper Babel e quelli di Vite hanno chunk
        // propri, e jsPDF (creare un PDF) e pdf.js (leggere un PDF) sono separati.
        manualChunks(id) {
          // L'helper di preload di Vite (usato da ogni import()) finiva nel
          // chunk di jsPDF, che a sua volta usa import(): senza questa riga
          // jsPDF tornerebbe nel download iniziale.
          if (id.includes('vite/preload-helper') || id.includes('commonjsHelpers')) return 'vite-helpers';
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
          if (/node_modules[\\/]@babel[\\/]runtime[\\/]/.test(id)) return 'babel-runtime';
          if (id.includes('@supabase')) return 'supabase';
          if (/node_modules[\\/]recharts[\\/]/.test(id)) return 'recharts';
          if (/node_modules[\\/]jspdf[\\/]/.test(id)) return 'jspdf';
          if (/node_modules[\\/]pdfjs-dist[\\/]/.test(id)) return 'pdfjs';
          return undefined;
        },
      },
    },
  },
});
