/** Conversão de números falados (português) para dígitos. Trabalha sobre tokens já normalizados (sem acento, minúsculos). */

export const UNIDADES: Record<string, number> = {
  zero: 0,
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  meia: 6, // "três meia" = 36 (forma comum de ditar números)
  sete: 7,
  oito: 8,
  nove: 9,
};

export const DEZ_A_DEZENOVE: Record<string, number> = {
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  catorze: 14,
  quatorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezasseis: 16,
  dezeseis: 16,
  dezessete: 17,
  dezasete: 17,
  dezesete: 17,
  dezoito: 18,
  dezenove: 19,
  dezanove: 19,
};

export const DEZENAS: Record<string, number> = {
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  cincoenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
  noventa: 90,
};

/** Palavras que são números só quando estão ao lado de outro número ("um um" = 11, mas "um dente" não). */
const AMBIGUAS = new Set(['um', 'uma', 'meia']);

export interface TokenNum {
  texto: string;
  valor?: number;
  /** número de um algarismo só (pode ser juntado com o próximo: "três seis" = 36) */
  algarismo?: boolean;
}

function ehNumeroPalavra(t?: string): boolean {
  if (!t) return false;
  return t in UNIDADES || t in DEZ_A_DEZENOVE || t in DEZENAS || /^\d+$/.test(t);
}

/**
 * Recebe tokens e devolve tokens com números já convertidos.
 * "trinta e seis" -> 36 ; "trinta seis" -> 36 ; "dezoito" -> 18 ; "três seis" -> [3,6] (juntados depois).
 */
export function converterNumeros(tokens: string[]): TokenNum[] {
  const out: TokenNum[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^\d+$/.test(t)) {
      out.push({ texto: t, valor: parseInt(t, 10), algarismo: t.length === 1 });
      continue;
    }
    if (t in DEZENAS) {
      const dez = DEZENAS[t];
      const a = tokens[i + 1];
      const b = tokens[i + 2];
      if (a === 'e' && b && b in UNIDADES && UNIDADES[b] > 0) {
        out.push({ texto: `${t} e ${b}`, valor: dez + UNIDADES[b] });
        i += 2;
        continue;
      }
      if (a && a in UNIDADES && UNIDADES[a] > 0 && a !== 'uma') {
        // erro comum de transcrição: "trinta seis" sem o "e"
        out.push({ texto: `${t} ${a}`, valor: dez + UNIDADES[a] });
        i += 1;
        continue;
      }
      out.push({ texto: t, valor: dez });
      continue;
    }
    if (t in DEZ_A_DEZENOVE) {
      out.push({ texto: t, valor: DEZ_A_DEZENOVE[t] });
      continue;
    }
    if (t in UNIDADES) {
      if (AMBIGUAS.has(t)) {
        const vizinhoNum = ehNumeroPalavra(tokens[i + 1]) || ehNumeroPalavra(tokens[i - 1]);
        if (!vizinhoNum) {
          out.push({ texto: t });
          continue;
        }
      }
      out.push({ texto: t, valor: UNIDADES[t], algarismo: true });
      continue;
    }
    out.push({ texto: t });
  }
  return out;
}
