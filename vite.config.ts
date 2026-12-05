import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { resolve } from 'node:path';

// No GitHub Pages o site fica em /odontovoz/. Em outra hospedagem, use BASE=/ npm run build
const base = process.env.BASE ?? '/odontovoz/';

export default defineConfig({
  base,
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        app: resolve(import.meta.dirname, 'index.html'),
        publico: resolve(import.meta.dirname, 'o/index.html'),
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'OdontoVoz',
        short_name: 'OdontoVoz',
        description: 'Prontuário por voz e orçamentos para dentistas. Seus dados ficam só no seu aparelho.',
        lang: 'pt-BR',
        theme_color: '#0f5c63',
        background_color: '#f6f9f9',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallbackDenylist: [/^.*\/o\//],
      },
    }),
  ],
});
