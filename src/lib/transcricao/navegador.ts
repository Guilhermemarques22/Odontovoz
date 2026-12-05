/**
 * Modo RÁPIDO: reconhecimento de voz do próprio navegador (Web Speech API).
 * Atenção: no Chrome e no Safari o áudio é enviado ao serviço de voz do fabricante
 * do navegador (Google/Apple). Por isso o app avisa o dentista antes de usar.
 */

interface SRResultado {
  isFinal: boolean;
  0: { transcript: string };
}
interface SREvento {
  resultIndex: number;
  results: ArrayLike<SRResultado>;
}
interface SR {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SREvento) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}

function construtor(): (new () => SR) | undefined {
  const w = globalThis as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function reconhecimentoSuportado(): boolean {
  return !!construtor();
}

export class ReconhecimentoNavegador {
  private sr?: SR;
  private ativo = false;
  private finais: string[] = [];
  private parcial = '';

  constructor(private aoAtualizar: (texto: string) => void, private aoErro: (msg: string) => void) {}

  texto(): string {
    return [...this.finais, this.parcial].join(' ').replace(/\s+/g, ' ').trim();
  }

  iniciar() {
    const C = construtor();
    if (!C) throw new Error('Este navegador não tem reconhecimento de voz. Use o modo Privado.');
    this.ativo = true;
    this.sr = new C();
    this.sr.lang = 'pt-BR';
    this.sr.continuous = true;
    this.sr.interimResults = true;
    this.sr.onresult = (e) => {
      let parcial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) this.finais.push(r[0].transcript.trim());
        else parcial += r[0].transcript;
      }
      this.parcial = parcial;
      this.aoAtualizar(this.texto());
    };
    // o Chrome encerra sozinho após silêncio: reinicia enquanto estiver gravando
    this.sr.onend = () => {
      if (this.ativo) {
        try {
          this.sr?.start();
        } catch {
          /* já iniciado */
        }
      }
    };
    this.sr.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'not-allowed') this.aoErro('O navegador não deu permissão para usar o microfone.');
      else if (e.error === 'network') this.aoErro('O modo rápido precisa de internet. Use o modo Privado se estiver sem conexão.');
      else this.aoErro(`Erro no reconhecimento de voz: ${e.error}`);
    };
    this.sr.start();
  }

  pausar() {
    this.ativo = false;
    this.sr?.stop();
    if (this.parcial) {
      this.finais.push(this.parcial.trim());
      this.parcial = '';
    }
  }

  retomar() {
    this.iniciar();
  }

  parar(): string {
    this.pausar();
    return this.texto();
  }
}
