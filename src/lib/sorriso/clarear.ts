/**
 * Clareamento ILUSTRATIVO: mexe só na cor dos pixels claros dentro da boca.
 * Não mede cor real dos dentes, não prevê resultado e não faz diagnóstico.
 * Funções puras (testadas em clarear.test.ts).
 */

export interface Ponto {
  x: number;
  y: number;
}

/** Contorno interno dos lábios no modelo de 478 pontos do MediaPipe Face Landmarker. */
export const LABIO_INTERNO = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];

export const AVISO_SIMULACAO = 'Simulação ilustrativa, não representa garantia de resultado';

/** Máscara 0/1 de um polígono (preenchimento por linhas, regra par-ímpar). */
export function mascaraPoligono(w: number, h: number, pts: Ponto[]): Float32Array {
  const m = new Float32Array(w * h);
  if (pts.length < 3) return m;
  const minY = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y))));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(...pts.map((p) => p.y))));
  for (let y = minY; y <= maxY; y++) {
    const yc = y + 0.5;
    const xs: number[] = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i];
      const b = pts[j];
      if (a.y > yc !== b.y > yc) xs.push(a.x + ((yc - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(0, Math.ceil(xs[k] - 0.5));
      const x1 = Math.min(w - 1, Math.floor(xs[k + 1] - 0.5));
      for (let x = x0; x <= x1; x++) m[y * w + x] = 1;
    }
  }
  return m;
}

/** Desfoque simples (caixa, duas passadas) para a borda da máscara não ficar marcada. */
export function suavizar(m: Float32Array, w: number, h: number, raio: number): Float32Array {
  if (raio < 1) return m;
  const tmp = new Float32Array(m.length);
  const out = new Float32Array(m.length);
  const n = raio * 2 + 1;
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -raio; x <= raio; x++) s += m[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = s / n;
      s += m[y * w + Math.min(w - 1, x + raio + 1)] - m[y * w + Math.max(0, x - raio)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -raio; y <= raio; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / n;
      s += tmp[Math.min(h - 1, y + raio + 1) * w + x] - tmp[Math.max(0, y - raio) * w + x];
    }
  }
  return out;
}

// ---- cor: sRGB <-> CIELAB (D65) ----
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (t * 24389) / 27 / 116 + 16 / 116);
const fi = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
const XN = 0.95047;
const ZN = 1.08883;

export function rgbParaLab(r: number, g: number, b: number): [number, number, number] {
  const R = lin(r / 255);
  const G = lin(g / 255);
  const B = lin(b / 255);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / XN;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / ZN;
  const fy = f(Y);
  return [116 * fy - 16, 500 * (f(X) - fy), 200 * (fy - f(Z))];
}

export function labParaRgb(L: number, a: number, b: number): [number, number, number] {
  const fy = (L + 16) / 116;
  const X = fi(fy + a / 500) * XN;
  const Y = fi(fy);
  const Z = fi(fy - b / 200) * ZN;
  const R = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
  const G = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
  const B = 0.0557 * X - 0.204 * Y + 1.057 * Z;
  const c = (v: number) => Math.round(Math.min(1, Math.max(0, gam(v))) * 255);
  return [c(R), c(G), c(B)];
}

const passo = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Clareia (de verdade, só a cor) os pixels com cara de dente dentro da máscara:
 * claros e pouco avermelhados. Gengiva, lábio e língua (avermelhados) e o fundo escuro da boca ficam quase intactos.
 * `intensidade` vai de 0 a 1. Altera `px` (RGBA) no lugar e retorna quantos pixels mudaram.
 */
export function clarearDentes(px: Uint8ClampedArray, mascara: Float32Array, intensidade: number): number {
  const k = Math.min(1, Math.max(0, intensidade));
  if (k === 0) return 0;
  // limite de claridade relativo a esta boca (fotos mais escuras ou mais claras)
  const Ls: number[] = [];
  for (let i = 0; i < mascara.length; i++) if (mascara[i] > 0.5) Ls.push(rgbParaLab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2])[0]);
  if (!Ls.length) return 0;
  Ls.sort((a, b) => a - b);
  const limite = Ls[Math.floor(Ls.length * 0.4)];
  let mudou = 0;
  for (let i = 0; i < mascara.length; i++) {
    const m = mascara[i];
    if (m <= 0.01) continue;
    const o = i * 4;
    const [L, a, b] = rgbParaLab(px[o], px[o + 1], px[o + 2]);
    const pareceDente = passo(limite - 6, limite + 6, L) * passo(28, 14, a);
    const peso = m * pareceDente * k;
    if (peso <= 0.01) continue;
    const L2 = L + (96 - L) * 0.35 * peso;
    const a2 = a * (1 - 0.35 * peso);
    const b2 = b - Math.max(0, b) * 0.85 * peso;
    const [r, g, bl] = labParaRgb(L2, a2, b2);
    px[o] = r;
    px[o + 1] = g;
    px[o + 2] = bl;
    mudou++;
  }
  return mudou;
}

/** A boca está aberta o suficiente para ver os dentes? (altura interna vs. largura) */
export function bocaAberta(pts: Ponto[]): boolean {
  if (pts.length < 3) return false;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const larg = Math.max(...xs) - Math.min(...xs);
  const alt = Math.max(...ys) - Math.min(...ys);
  return larg > 0 && alt / larg > 0.12;
}
