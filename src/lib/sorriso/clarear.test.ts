import { describe, expect, it } from 'vitest';
import { bocaAberta, clarearDentes, labParaRgb, mascaraPoligono, rgbParaLab, suavizar } from './clarear';

function imagem(w: number, h: number, cor: (x: number, y: number) => [number, number, number]) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = cor(x, y);
      px.set([r, g, b, 255], (y * w + x) * 4);
    }
  return px;
}

describe('prévia do sorriso (clareamento ilustrativo)', () => {
  it('converte cor ida e volta sem perder', () => {
    for (const c of [[230, 210, 160], [180, 60, 70], [20, 20, 20], [255, 255, 255]] as [number, number, number][]) {
      const back = labParaRgb(...rgbParaLab(...c));
      back.forEach((v, i) => expect(Math.abs(v - c[i])).toBeLessThanOrEqual(1));
    }
  });

  it('preenche polígono e suaviza a borda', () => {
    const m = mascaraPoligono(10, 10, [{ x: 2, y: 2 }, { x: 8, y: 2 }, { x: 8, y: 8 }, { x: 2, y: 8 }]);
    expect(m[5 * 10 + 5]).toBe(1);
    expect(m[0]).toBe(0);
    expect(m.reduce((s, v) => s + v, 0)).toBe(36);
    const s = suavizar(m, 10, 10, 1);
    expect(s[5 * 10 + 5]).toBeCloseTo(1);
    expect(s[2 * 10 + 2]).toBeGreaterThan(0);
    expect(s[2 * 10 + 2]).toBeLessThan(1);
  });

  it('clareia o "dente" amarelado e quase não mexe na gengiva vermelha nem fora da boca', () => {
    const w = 20;
    const h = 10;
    // metade esquerda: dente amarelado; metade direita: gengiva vermelha
    const px = imagem(w, h, (x) => (x < 10 ? [225, 200, 140] : [190, 70, 80]));
    const antes = px.slice();
    const mascara = mascaraPoligono(w, h, [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 5 }, { x: 0, y: 5 }]);
    clarearDentes(px, mascara, 0.8);
    const lab = (o: number, arr: Uint8ClampedArray) => rgbParaLab(arr[o], arr[o + 1], arr[o + 2]);
    const dente = (2 * w + 3) * 4;
    expect(lab(dente, px)[2]).toBeLessThan(lab(dente, antes)[2] - 10); // menos amarelo
    expect(lab(dente, px)[0]).toBeGreaterThan(lab(dente, antes)[0]); // mais claro
    const gengiva = (2 * w + 15) * 4;
    expect(Math.abs(px[gengiva] - antes[gengiva])).toBeLessThanOrEqual(3);
    const fora = (8 * w + 3) * 4; // fora da máscara
    expect([px[fora], px[fora + 1], px[fora + 2]]).toEqual([antes[fora], antes[fora + 1], antes[fora + 2]]);
  });

  it('intensidade zero não muda nada', () => {
    const px = imagem(4, 4, () => [225, 200, 140]);
    const antes = px.slice();
    clarearDentes(px, new Float32Array(16).fill(1), 0);
    expect(px).toEqual(antes);
  });

  it('detecta boca fechada', () => {
    expect(bocaAberta([{ x: 0, y: 0 }, { x: 100, y: 2 }, { x: 50, y: 4 }])).toBe(false);
    expect(bocaAberta([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 30 }])).toBe(true);
  });
});
