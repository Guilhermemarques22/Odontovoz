/**
 * WhatsApp sem API não oficial: usamos só links wa.me, que abrem o WhatsApp
 * do próprio dentista com a mensagem pronta. Ele confere e aperta "enviar".
 *
 * Não usamos Baileys, Evolution API, whatsapp-web.js etc. (risco de banir o número).
 * A interface `EnviadorWhatsApp` deixa pronto o encaixe para a API oficial da Meta
 * (WhatsApp Business Platform) no futuro, que exige servidor e conta aprovada.
 */
import { soDigitosWhats } from '../orcamento/link';

export interface EnviadorWhatsApp {
  nome: string;
  /** Envia (ou prepara) uma mensagem. Retorna true se foi entregue ao WhatsApp. */
  enviar(numero: string, texto: string): Promise<boolean>;
}

export function linkWhatsApp(numero: string, texto: string): string {
  const n = soDigitosWhats(numero);
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

export const enviadorWaMe: EnviadorWhatsApp = {
  nome: 'Link wa.me (abre o seu WhatsApp)',
  async enviar(numero, texto) {
    window.open(linkWhatsApp(numero, texto), '_blank', 'noopener,noreferrer');
    return true;
  },
};

/** Espaço reservado para a API oficial da Meta (precisa de servidor; não implementado no MVP). */
export class EnviadorApiOficialMeta implements EnviadorWhatsApp {
  nome = 'API oficial do WhatsApp (Meta) — futuro';
  constructor(private readonly endpointServidor: string) {}
  async enviar(numero: string, texto: string): Promise<boolean> {
    void numero;
    void texto;
    throw new Error(`Ainda não disponível. Requer um servidor próprio em ${this.endpointServidor} com a conta Business aprovada.`);
  }
}

/** Troca {variaveis} por valores. Variáveis desconhecidas ficam como estão. */
export function preencherModelo(modelo: string, vars: Record<string, string>): string {
  return modelo.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m));
}
