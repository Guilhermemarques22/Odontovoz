/**
 * IA de texto LOCAL (WebLLM): roda na placa de vídeo do aparelho via WebGPU.
 * Opcional. Nada é enviado a servidores; só o modelo é baixado (uma vez).
 */
import type { WebWorkerMLCEngine } from '@mlc-ai/web-llm';

export const MODELO_LLM = {
  f16: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
  f32: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
  tamanho: 'cerca de 1 GB',
  memoria: 'cerca de 1,6 a 1,9 GB de memória de vídeo',
};

export async function webgpuDisponivel(): Promise<{ ok: boolean; f16: boolean }> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu;
  if (!gpu) return { ok: false, f16: false };
  try {
    const ad = await gpu.requestAdapter();
    return { ok: !!ad, f16: !!ad?.features.has('shader-f16') };
  } catch {
    return { ok: false, f16: false };
  }
}

let motor: WebWorkerMLCEngine | null = null;

export async function carregarLLM(aoProgresso: (texto: string, fracao: number) => void): Promise<WebWorkerMLCEngine> {
  if (motor) return motor;
  const { CreateWebWorkerMLCEngine } = await import('@mlc-ai/web-llm');
  const { f16 } = await webgpuDisponivel();
  const w = new Worker(new URL('./llm.worker.ts', import.meta.url), { type: 'module' });
  motor = await CreateWebWorkerMLCEngine(w, f16 ? MODELO_LLM.f16 : MODELO_LLM.f32, {
    initProgressCallback: (r) => aoProgresso(r.text, r.progress),
  });
  return motor;
}

export async function perguntarJSON(sistema: string, usuario: string, aoProgresso: (t: string, f: number) => void): Promise<string> {
  const m = await carregarLLM(aoProgresso);
  const r = await m.chat.completions.create({
    messages: [
      { role: 'system', content: sistema },
      { role: 'user', content: usuario },
    ],
    temperature: 0,
    max_tokens: 1200,
    response_format: { type: 'json_object' },
  });
  return r.choices[0]?.message?.content ?? '';
}

export async function gerarTexto(sistema: string, usuario: string, aoProgresso: (t: string, f: number) => void): Promise<string> {
  const m = await carregarLLM(aoProgresso);
  const r = await m.chat.completions.create({
    messages: [
      { role: 'system', content: sistema },
      { role: 'user', content: usuario },
    ],
    temperature: 0.5,
    max_tokens: 400,
  });
  return (r.choices[0]?.message?.content ?? '').trim();
}
