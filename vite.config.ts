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
      output: {
        // nomes previsíveis para deixar a IA local fora do pré-cache do app
        chunkFileNames: (c) => (c.moduleIds.some((m) => m.includes('@mlc-ai/web-llm')) ? 'assets/ia-local-[hash].js' : 'assets/[name]-[hash].js'),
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
        globIgnores: ['**/ia-local-*.js', '**/llm.worker-*.js', '**/*.wasm'],
        // a IA local (WebLLM) e o motor do Whisper são grandes e opcionais: ficam fora do pré-cache
        // e entram no cache só quando o dentista usa pela primeira vez.
        maximumFileSizeToCacheInBytes: 2.5 * 1024 * 1024,
        navigateFallbackDenylist: [/\/o\//],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/assets\/.+\.(wasm|js)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'odontovoz-motores', expiration: { maxEntries: 20 } },
          },
          {
            // modelo do leitor de rosto (prévia do sorriso): guardado na primeira vez que é usado
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/modelos\/.+\.task$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'odontovoz-modelos', expiration: { maxEntries: 5 } },
          },
        ],
        // clique no aviso de "pacientes para acompanhar" abre o app na tela Hoje
        importScripts: ['sw-avisos.js'],
      },
    }),
  ],
});
