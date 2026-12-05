/** Cliente do Web Worker do Whisper. */

export const MODELOS_WHISPER = {
  base: { id: 'onnx-community/whisper-base', rotulo: 'Base (recomendado)', tamanho: 'cerca de 80 a 150 MB', nota: 'bom equilíbrio entre velocidade e qualidade' },
  small: { id: 'onnx-community/whisper-small', rotulo: 'Small (melhor qualidade)', tamanho: 'cerca de 250 a 350 MB', nota: 'mais preciso, mais lento; melhor em computador' },
} as const;
export type ModeloWhisper = keyof typeof MODELOS_WHISPER;

export interface Progresso {
  progresso: number; // 0-100
  baixado: number;
  total: number;
  arquivo?: string;
}

export function temWebGPU(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

let worker: Worker | null = null;
let carregado = '';

function obterWorker(): Worker {
  worker ??= new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
  return worker;
}

function esperar<T>(w: Worker, fim: string, aoProgresso?: (p: Progresso) => void, aoAviso?: (t: string) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const h = (e: MessageEvent) => {
      const m = e.data as { tipo: string; texto?: string } & Progresso & { status?: string };
      if (m.tipo === 'progresso') aoProgresso?.(m);
      else if (m.tipo === 'aviso') aoAviso?.(m.texto ?? '');
      else if (m.tipo === 'erro') {
        w.removeEventListener('message', h);
        reject(new Error(m.texto));
      } else if (m.tipo === fim) {
        w.removeEventListener('message', h);
        resolve(m as T);
      }
    };
    w.addEventListener('message', h);
  });
}

export async function carregarWhisper(modelo: ModeloWhisper, aoProgresso?: (p: Progresso) => void, aoAviso?: (t: string) => void) {
  const id = MODELOS_WHISPER[modelo].id;
  if (carregado === id) return;
  const w = obterWorker();
  const p = esperar(w, 'pronto', aoProgresso, aoAviso);
  w.postMessage({ tipo: 'carregar', modelo: id, webgpu: temWebGPU() });
  await p;
  carregado = id;
}

export async function transcreverWhisper(audio: Float32Array): Promise<string> {
  const w = obterWorker();
  const p = esperar<{ texto: string }>(w, 'resultado');
  w.postMessage({ tipo: 'transcrever', audio }, [audio.buffer]);
  return (await p).texto;
}

/** Verifica se algum arquivo do modelo já está no cache do navegador. */
export async function modeloEmCache(modelo: ModeloWhisper): Promise<boolean> {
  try {
    const c = await caches.open('transformers-cache');
    const ks = await c.keys();
    return ks.some((r) => r.url.includes(MODELOS_WHISPER[modelo].id));
  } catch {
    return false;
  }
}

export function formatarMB(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(0)} MB`;
}
