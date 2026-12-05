/// <reference lib="webworker" />
/**
 * Modo PRIVADO: Whisper rodando no próprio aparelho (transformers.js).
 * O modelo é baixado uma única vez e fica guardado no cache do navegador.
 * O áudio NUNCA sai do aparelho.
 */
import { pipeline, env, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';

// O motor (wasm) vem do próprio app, não de um CDN externo: o único download de fora é o modelo, do Hugging Face.
import motorWasm from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url';

env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends.onnx?.wasm) env.backends.onnx.wasm.wasmPaths = { wasm: new URL(motorWasm, self.location.href).href };

type Msg =
  | { tipo: 'carregar'; modelo: string; webgpu: boolean }
  | { tipo: 'transcrever'; audio: Float32Array };

let asr: AutomaticSpeechRecognitionPipeline | null = null;
let modeloAtual = '';

async function carregar(modelo: string, webgpu: boolean) {
  if (asr && modeloAtual === modelo) return;
  const opcoes = {
    device: webgpu ? ('webgpu' as const) : ('wasm' as const),
    dtype: webgpu ? { encoder_model: 'fp32' as const, decoder_model_merged: 'q4' as const } : ('q8' as const),
    progress_callback: (p: { status: string; file?: string; progress?: number; loaded?: number; total?: number }) => {
      if (p.status === 'progress_total' || p.status === 'progress') {
        self.postMessage({ tipo: 'progresso', status: p.status, arquivo: p.file, progresso: p.progress ?? 0, baixado: p.loaded ?? 0, total: p.total ?? 0 });
      }
    },
  };
  asr = (await pipeline('automatic-speech-recognition', modelo, opcoes)) as AutomaticSpeechRecognitionPipeline;
  modeloAtual = modelo;
}

self.onmessage = async (e: MessageEvent<Msg>) => {
  const m = e.data;
  try {
    if (m.tipo === 'carregar') {
      try {
        await carregar(m.modelo, m.webgpu);
      } catch (err) {
        if (!m.webgpu) throw err;
        // WebGPU falhou: tenta de novo com WASM (mais lento, funciona em quase todo lugar)
        self.postMessage({ tipo: 'aviso', texto: 'WebGPU indisponível, usando o modo compatível (mais lento).' });
        await carregar(m.modelo, false);
      }
      self.postMessage({ tipo: 'pronto' });
    } else if (m.tipo === 'transcrever') {
      if (!asr) throw new Error('Modelo não carregado');
      const r = await asr(m.audio, { language: 'portuguese', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 });
      const texto = Array.isArray(r) ? r.map((x) => x.text).join(' ') : r.text;
      self.postMessage({ tipo: 'resultado', texto: texto.trim() });
    }
  } catch (err) {
    self.postMessage({ tipo: 'erro', texto: err instanceof Error ? err.message : String(err) });
  }
};
