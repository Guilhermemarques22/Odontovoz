import type { Etapa, MotivoRecusa, CondicaoKey } from './tipos';

export const ROTULO_ETAPA: Record<Etapa, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviado',
  conversa: 'Em conversa',
  aceito: 'Aceito',
  tratamento: 'Em tratamento',
  recusado: 'Recusado',
  expirado: 'Expirado',
};
export const COR_ETAPA: Record<Etapa, 'cinza' | 'azul' | 'petroleo' | 'verde' | 'vermelho' | 'ambar'> = {
  rascunho: 'cinza',
  enviado: 'azul',
  conversa: 'petroleo',
  aceito: 'verde',
  tratamento: 'verde',
  recusado: 'vermelho',
  expirado: 'ambar',
};
export const ROTULO_MOTIVO: Record<MotivoRecusa, string> = {
  preco: 'Preço',
  medo: 'Medo',
  tempo: 'Falta de tempo',
  vai_pensar: 'Vai pensar',
  outro_dentista: 'Foi para outro dentista',
  convenio: 'Convênio',
  outro: 'Outro',
};
export const ROTULO_CONDICAO: Record<CondicaoKey, string> = {
  carie: 'Cárie',
  restauracao: 'Restauração existente',
  fratura: 'Fratura',
  ausente: 'Ausente',
  canal: 'Canal tratado',
  coroa: 'Coroa',
  implante: 'Implante',
  extracao_indicada: 'Extração indicada',
  mancha_branca: 'Mancha branca',
  selante: 'Selante',
  resto_radicular: 'Resto radicular',
  mobilidade: 'Mobilidade',
  sensibilidade: 'Sensibilidade',
  tartaro: 'Tártaro',
  gengivite: 'Gengivite / sangramento',
  bruxismo: 'Bruxismo',
};

export function diasDesde(ms?: number): number {
  if (!ms) return 0;
  return Math.floor((Date.now() - ms) / 86_400_000);
}

export function inicioDoMes(d = new Date()): number {
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

export function ehHoje(ms: number): boolean {
  const a = new Date(ms);
  const b = new Date();
  return a.toDateString() === b.toDateString();
}
