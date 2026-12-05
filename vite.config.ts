import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { resolve } from 'node:path';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * O leitor de rosto do MediaPipe (Apache-2.0) manda, por padrão, estatísticas de uso para o Google
 * (odml.pa.googleapis.com) a cada minuto. Para cumprir "nada sai do aparelho", desligamos esse envio
 * no momento do build. Se uma atualização da biblioteca mudar esse trecho, o build para com erro
 * (melhor quebrar do que vazar).
 */
function semTelemetriaMediapipe(): Plugin {
  const trocas: [string, string][] = [
    ['flush(t,e){if(this.error)', 'flush(t,e){this.i=[];t?.();return;if(this.error)'],
    ['this.h=setInterval(()=>{this.flush()},6e4)', 'this.h=void 0'],
    ['"https://odml.pa.googleapis.com/v1/log"', '""'],
  ];
  return {
    name: 'odontovoz-sem-telemetria-mediapipe',
    enforce: 'pre',
    transform(codigo, id) {
      if (!/@mediapipe[\\/]tasks-vision[\\/]vision_bundle\.m?js/.test(id)) return;
      let novo = codigo;
      for (const [de, para] of trocas) {
        if (!novo.includes(de)) throw new Error(`MediaPipe mudou: não achei "${de}". Revise o bloqueio de telemetria em vite.config.ts.`);
        novo = novo.split(de).join(para);
      }
      return { code: novo, map: null };
    },
  };
}

/**
 * A página de venda (pasta landing/) é HTML puro, sem o pacote do app. Depois do build ela é copiada
 * para a raiz do site (dist/), e o app fica em dist/app/. Também cria:
 * - o/index.html: os links de orçamento enviados antes da mudança (…/o/#…) continuam abrindo;
 * - sw.js: desliga o service worker antigo, que ficava na raiz e mostraria o app no lugar da página
 *   de venda. Os dados (IndexedDB) não são tocados: o endereço é o mesmo, então continuam lá.
 */
function paginaDeVenda(): Plugin {
  const dist = resolve(import.meta.dirname, 'dist');
  return {
    name: 'oclusia-pagina-de-venda',
    apply: 'build',
    buildStart() {
      rmSync(dist, { recursive: true, force: true });
    },
    closeBundle() {
      cpSync(resolve(import.meta.dirname, 'landing'), dist, { recursive: true });
      mkdirSync(resolve(dist, 'o'), { recursive: true });
      writeFileSync(
        resolve(dist, 'o/index.html'),
        `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer"><title>Seu orçamento</title>` +
          `<script>location.replace('../app/o/' + location.search + location.hash)</script></head>` +
          `<body><p><a href="../app/o/">Abrir o orçamento</a></p></body></html>`,
      );
      writeFileSync(
        resolve(dist, 'sw.js'),
        `/* Desliga o service worker antigo (de quando o app ficava na raiz). O app agora usa o de app/. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const escopo = self.registration.scope;
    for (const nome of await caches.keys()) if (nome.startsWith('workbox-precache') && nome.endsWith(escopo)) await caches.delete(nome);
    await self.registration.unregister();
    for (const j of await self.clients.matchAll({ type: 'window' })) j.navigate(j.url);
  })());
});
`,
      );
    },
  };
}

// No GitHub Pages o site fica em /odontovoz/ (página de venda) e o app em /odontovoz/app/.
// Em outra hospedagem, use BASE=/ npm run build
const raiz = process.env.BASE ?? '/odontovoz/';
const base = `${raiz}app/`;

export default defineConfig({
  base,
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  worker: { format: 'es' },
  // sem pré-empacotar, para o bloqueio de telemetria valer também no modo de desenvolvimento
  optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
  build: {
    target: 'es2022',
    outDir: 'dist/app',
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
    paginaDeVenda(),
    semTelemetriaMediapipe(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Oclusia',
        short_name: 'Oclusia',
        description: 'Prontuário e orçamento por voz para dentistas',
        lang: 'pt-BR',
        theme_color: '#0f5c63',
        background_color: '#f6f9f9',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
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
