/** Utilidades de numeração FDI. */

export function ehDentePermanente(n: number): boolean {
  const q = Math.floor(n / 10);
  const u = n % 10;
  return q >= 1 && q <= 4 && u >= 1 && u <= 8;
}

export function ehDenteDeciduo(n: number): boolean {
  const q = Math.floor(n / 10);
  const u = n % 10;
  return q >= 5 && q <= 8 && u >= 1 && u <= 5;
}

export function ehFDIValido(n: number): boolean {
  return Number.isInteger(n) && (ehDentePermanente(n) || ehDenteDeciduo(n));
}

export type GrupoDente = 'anterior' | 'premolar' | 'molar';

export function grupoDente(n: number): GrupoDente {
  const u = n % 10;
  if (ehDenteDeciduo(n)) return u <= 3 ? 'anterior' : 'molar';
  if (u <= 3) return 'anterior';
  if (u <= 5) return 'premolar';
  return 'molar';
}

export function ehTerceiroMolar(n: number): boolean {
  return ehDentePermanente(n) && n % 10 === 8;
}

/** Ordem de exibição do odontograma (visão do dentista, arcada superior e inferior). */
export const PERMANENTES_SUP = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
export const PERMANENTES_INF = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
export const DECIDUOS_SUP = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
export const DECIDUOS_INF = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];

/** Idade em anos a partir de AAAA-MM-DD. */
export function idade(nascimento?: string, hoje = new Date()): number | undefined {
  if (!nascimento) return undefined;
  const d = new Date(nascimento + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return undefined;
  let a = hoje.getFullYear() - d.getFullYear();
  const m = hoje.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && hoje.getDate() < d.getDate())) a--;
  return a;
}

/** Dentição sugerida pela idade: decíduos até ~6, mista até ~12. */
export function denticaoPorIdade(anos?: number): 'permanente' | 'mista' | 'decidua' {
  if (anos === undefined) return 'permanente';
  if (anos < 6) return 'decidua';
  if (anos < 13) return 'mista';
  return 'permanente';
}

/** Localização do dente em palavras simples, para o paciente. Ex.: 36 → "de baixo, lado esquerdo, no fundo". */
export function localSimples(n: number): string {
  const q = Math.floor(n / 10);
  const cima = [1, 2, 5, 6].includes(q) ? 'de cima' : 'de baixo';
  const lado = [1, 4, 5, 8].includes(q) ? 'lado direito' : 'lado esquerdo';
  const g = grupoDente(n);
  const pos = g === 'anterior' ? 'na frente' : g === 'premolar' ? 'no meio' : 'no fundo';
  return `${cima}, ${lado}, ${pos}${ehDenteDeciduo(n) ? ' (dente de leite)' : ''}`;
}
