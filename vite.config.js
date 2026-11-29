import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// مسار الموقع: '/' افتراضياً، و '/thmani/' على GitHub Pages (يتحدد من BASE_PATH وقت البناء)
const base = process.env.BASE_PATH || '/';

import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __BUILD_TIME__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) },
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // نستخدم Service Worker مخصص (src/sw.js) عشان نتحكم بالإشعارات و Push
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      injectRegister: false, // التسجيل يدوي في src/services/pwa.js
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'ضماني - فواتيرك وضماناتك',
        short_name: 'ضماني',
        description: 'احفظ فواتيرك وضماناتك في مكان واحد وتنبّه قبل انتهائها',
        lang: 'ar',
        dir: 'rtl',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f8fafc',
        theme_color: '#0f766e',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['samples/**'],
      },
      devOptions: {
        enabled: true,
        type: 'module',
      },
    }),
  ],
});
