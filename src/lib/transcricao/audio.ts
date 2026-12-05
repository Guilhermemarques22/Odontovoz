/** Gravação de áudio no navegador (MediaRecorder) com medidor de volume para a onda na tela. */

export class Gravador {
  private stream?: MediaStream;
  private rec?: MediaRecorder;
  private partes: Blob[] = [];
  private ctx?: AudioContext;
  private analisador?: AnalyserNode;
  private buffer?: Uint8Array<ArrayBuffer>;

  static suportado(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
  }

  async iniciar(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    const tipo = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t));
    this.rec = new MediaRecorder(this.stream, tipo ? { mimeType: tipo } : undefined);
    this.partes = [];
    this.rec.ondataavailable = (e) => e.data.size && this.partes.push(e.data);
    this.rec.start(1000);
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analisador = this.ctx.createAnalyser();
    this.analisador.fftSize = 256;
    src.connect(this.analisador);
    this.buffer = new Uint8Array(new ArrayBuffer(this.analisador.frequencyBinCount));
  }

  pausar() {
    if (this.rec?.state === 'recording') this.rec.pause();
  }
  retomar() {
    if (this.rec?.state === 'paused') this.rec.resume();
  }

  /** Nível de volume entre 0 e 1. */
  nivel(): number {
    if (!this.analisador || !this.buffer) return 0;
    this.analisador.getByteTimeDomainData(this.buffer);
    let soma = 0;
    for (const v of this.buffer) soma += ((v - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(soma / this.buffer.length) * 4);
  }

  async parar(): Promise<Blob> {
    const rec = this.rec;
    const fim = new Promise<void>((r) => {
      if (!rec || rec.state === 'inactive') return r();
      rec.onstop = () => r();
    });
    if (rec && rec.state !== 'inactive') rec.stop();
    await fim;
    this.liberar();
    return new Blob(this.partes, { type: rec?.mimeType || 'audio/webm' });
  }

  liberar() {
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => undefined);
    this.stream = undefined;
    this.ctx = undefined;
  }
}

/** Converte o áudio gravado para 16 kHz mono (formato que o Whisper espera). */
export async function paraPcm16k(blob: Blob): Promise<Float32Array> {
  const bytes = await blob.arrayBuffer();
  const ctx = new AudioContext();
  const decod = await ctx.decodeAudioData(bytes);
  await ctx.close();
  const alvo = 16000;
  const off = new OfflineAudioContext(1, Math.ceil(decod.duration * alvo), alvo);
  const src = off.createBufferSource();
  src.buffer = decod;
  src.connect(off.destination);
  src.start();
  const r = await off.startRendering();
  return r.getChannelData(0);
}
