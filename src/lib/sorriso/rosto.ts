/**
 * Encontra a boca na foto com o MediaPipe Face Landmarker (Apache-2.0).
 * O motor (wasm) e o modelo (face_landmarker.task, ~3,6 MB) vêm DENTRO do app:
 * a foto nunca sai do aparelho e nada é baixado de fora.
 * A biblioteca original manda estatísticas de uso ao Google; esse envio é desligado no build
 * (veja semTelemetriaMediapipe em vite.config.ts) e a política de segurança da página também o barra.
 */
import { FaceLandmarker } from '@mediapipe/tasks-vision';
import carregador from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import binario from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import { LABIO_INTERNO, type Ponto } from './clarear';

let detector: Promise<FaceLandmarker> | null = null;

async function criar(delegate: 'GPU' | 'CPU') {
  return FaceLandmarker.createFromOptions(
    { wasmLoaderPath: carregador, wasmBinaryPath: binario },
    {
      baseOptions: { modelAssetPath: `${import.meta.env.BASE_URL}modelos/face_landmarker.task`, delegate },
      runningMode: 'IMAGE',
      numFaces: 1,
    },
  );
}

/** Libera a memória do leitor de rosto (chamado ao sair da tela). */
export async function fecharDetector() {
  const d = detector;
  detector = null;
  if (d) (await d.catch(() => null))?.close();
}

export function carregarDetector(): Promise<FaceLandmarker> {
  detector ??= criar('GPU').catch(() => criar('CPU'));
  detector.catch(() => (detector = null));
  return detector;
}

/** Contorno interno dos lábios em pixels da imagem, ou null se não achou um rosto. */
export async function encontrarBoca(img: HTMLCanvasElement): Promise<Ponto[] | null> {
  const d = await carregarDetector();
  const r = d.detect(img);
  const pts = r.faceLandmarks?.[0];
  if (!pts?.length) return null;
  return LABIO_INTERNO.map((i) => ({ x: pts[i].x * img.width, y: pts[i].y * img.height }));
}
