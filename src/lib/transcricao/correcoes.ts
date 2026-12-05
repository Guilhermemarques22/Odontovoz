/**
 * Correção da transcrição depois que o áudio vira texto (vale para os modos Privado e Rápido).
 *
 * 1. "Minhas correções": o dentista ensina uma vez ("irmãos jaro" → "Mounjaro") e o app corrige sempre.
 * 2. Vocabulário de saúde: nomes de remédios e siglas comuns na anamnese. Uma palavra parecida
 *    (pelo som, em português) é trocada pelo nome certo.
 *
 * Toda troca fica registrada para o dentista conferir: remédio errado no prontuário é coisa séria.
 */

export interface MinhaCorrecao {
  de: string;
  para: string;
}

export interface Troca {
  de: string;
  para: string;
  origem: 'minha' | 'vocabulario';
}

interface Termo {
  certo: string;
  /** formas erradas conhecidas que o som não pega (ex.: siglas soletradas) */
  apelidos?: string[];
}

/**
 * Remédios e siglas comuns na anamnese odontológica. Ficaram de fora nomes que também são palavras
 * comuns do português (ex.: "Concerta" x "conserta"), para não trocar o que estava certo.
 */
export const VOCABULARIO: Termo[] = [
  // emagrecimento / diabetes
  { certo: 'Mounjaro' },
  { certo: 'Ozempic' },
  { certo: 'Wegovy' },
  { certo: 'Saxenda' },
  { certo: 'Victoza' },
  { certo: 'tirzepatida' },
  { certo: 'semaglutida' },
  { certo: 'liraglutida' },
  { certo: 'metformina' },
  { certo: 'Glifage' },
  { certo: 'insulina' },
  { certo: 'Jardiance' },
  { certo: 'glibenclamida' },
  // TDAH, sono, ansiedade, depressão
  { certo: 'TDAH', apelidos: ['tdh', 'tdha', 'tth', 'tedah', 'tedeah', 't d a h', 'te de a aga'] },
  { certo: 'Venvanse' },
  { certo: 'lisdexanfetamina' },
  { certo: 'Ritalina' },
  { certo: 'metilfenidato' },
  { certo: 'Rivotril' },
  { certo: 'clonazepam' },
  { certo: 'alprazolam' },
  { certo: 'zolpidem' },
  { certo: 'fluoxetina' },
  { certo: 'sertralina' },
  { certo: 'escitalopram' },
  { certo: 'paroxetina' },
  { certo: 'venlafaxina' },
  { certo: 'desvenlafaxina' },
  { certo: 'bupropiona' },
  { certo: 'quetiapina' },
  { certo: 'pregabalina' },
  { certo: 'amitriptilina' },
  // pressão e coração
  { certo: 'losartana' },
  { certo: 'enalapril' },
  { certo: 'captopril' },
  { certo: 'anlodipino' },
  { certo: 'atenolol' },
  { certo: 'propranolol' },
  { certo: 'hidroclorotiazida' },
  { certo: 'sinvastatina' },
  { certo: 'atorvastatina' },
  { certo: 'rosuvastatina' },
  // sangue (atenção em extração e cirurgia)
  { certo: 'AAS' },
  { certo: 'clopidogrel' },
  { certo: 'varfarina' },
  { certo: 'Marevan' },
  { certo: 'Xarelto' },
  { certo: 'rivaroxabana' },
  { certo: 'Eliquis' },
  { certo: 'apixabana' },
  { certo: 'heparina' },
  // ossos (bisfosfonatos)
  { certo: 'alendronato' },
  { certo: 'Prolia' },
  { certo: 'denosumabe' },
  { certo: 'zoledronato' },
  // tireoide, estômago, outros
  { certo: 'levotiroxina' },
  { certo: 'Puran T4' },
  { certo: 'Euthyrox' },
  { certo: 'omeprazol' },
  { certo: 'pantoprazol' },
  { certo: 'isotretinoína' },
  { certo: 'Roacutan' },
  { certo: 'prednisona' },
  { certo: 'dexametasona' },
  { certo: 'anticoncepcional' },
  // analgésicos e antibióticos
  { certo: 'dipirona' },
  { certo: 'paracetamol' },
  { certo: 'ibuprofeno' },
  { certo: 'nimesulida' },
  { certo: 'amoxicilina' },
  { certo: 'azitromicina' },
  { certo: 'clindamicina' },
  { certo: 'cefalexina' },
  { certo: 'metronidazol' },
  // siglas de saúde
  { certo: 'AVC', apelidos: ['a v c', 'a ve ce'] },
  { certo: 'DPOC', apelidos: ['d p o c', 'de pe o ce'] },
  { certo: 'HIV', apelidos: ['h i v', 'aga i ve'] },
];

/** Sem acento e em minúsculas. */
export function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

/** Forma "como soa" em português, para comparar palavras parecidas. */
export function fonetica(s: string): string {
  return normalizar(s)
    .replace(/[^a-z0-9]/g, '')
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/ch|sh/g, 'x')
    .replace(/lh/g, 'li')
    .replace(/nh/g, 'ni')
    .replace(/qu/g, 'k')
    .replace(/c([ei])/g, 's$1')
    .replace(/g([ei])/g, 'j$1')
    .replace(/c/g, 'k')
    .replace(/ou/g, 'u')
    .replace(/y/g, 'i')
    .replace(/w/g, 'v')
    .replace(/z/g, 's')
    .replace(/h/g, '')
    .replace(/(.)\1+/g, '$1');
}

function distancia(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let anterior = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, anterior + (a[i - 1] === b[j - 1] ? 0 : 1));
      anterior = t;
    }
  }
  return d[b.length];
}

/** Palavras comuns que nunca são trocadas, mesmo parecendo um remédio. */
const COMUNS = new Set(
  'para pela pelo como quando ainda agora entao porque pressao dente dentes resina coroa canal limpeza clareamento faceta implante protese aparelho gengiva sangue sangra sangramento dor doi alergia alergico alergica remedio remedios medicamento medicamentos toma tomando usa usando uso tratamento diabetes diabetico diabetica hipertensao hipertenso hipertensa gestante gravida fumante'.split(
    ' ',
  ),
);

interface Palavra {
  texto: string;
  ini: number;
  fim: number;
  norm: string;
}

function palavras(texto: string): Palavra[] {
  return [...texto.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ texto: m[0], ini: m.index!, fim: m.index! + m[0].length, norm: normalizar(m[0]) }));
}

/** As palavras da janela [i, i+n) estão separadas só por espaço (não atravessa vírgula ou ponto)? */
function janelaContinua(texto: string, ps: Palavra[], i: number, n: number): boolean {
  for (let k = i; k < i + n - 1; k++) if (!/^\s+$/.test(texto.slice(ps[k].fim, ps[k + 1].ini))) return false;
  return true;
}

interface Alvo {
  certo: string;
  chaves: string[][]; // sequências de palavras normalizadas (exatas)
  som?: string; // forma fonética (para parecidos)
  origem: Troca['origem'];
}

function montarAlvos(minhas: MinhaCorrecao[], vocabulario: boolean): Alvo[] {
  const alvos: Alvo[] = [];
  for (const m of minhas) {
    const chave = palavras(m.de).map((p) => p.norm);
    if (chave.length && m.para.trim()) alvos.push({ certo: m.para.trim(), chaves: [chave], origem: 'minha' });
  }
  if (vocabulario) for (const t of VOCABULARIO) {
    const chaves = [palavras(t.certo).map((p) => p.norm), ...(t.apelidos ?? []).map((a) => palavras(a).map((p) => p.norm))];
    alvos.push({ certo: t.certo, chaves, som: fonetica(t.certo), origem: 'vocabulario' });
  }
  return alvos;
}

/**
 * Corrige a transcrição. Devolve o texto novo e a lista do que mudou (para o dentista conferir).
 * Uma troca só acontece entre palavras separadas por espaço, nunca atravessa vírgula ou ponto.
 */
export function corrigirTranscricao(texto: string, minhas: MinhaCorrecao[] = [], opcoes: { vocabulario?: boolean } = {}): { texto: string; trocas: Troca[] } {
  const ps = palavras(texto);
  const alvos = montarAlvos(minhas, opcoes.vocabulario ?? true);
  const trocas: (Troca & { ini: number; fim: number })[] = [];

  let i = 0;
  while (i < ps.length) {
    let achou: { n: number; alvo: Alvo } | null = null;
    // 1º: correspondência exata (minhas correções primeiro, depois nomes e apelidos), da janela maior para a menor
    for (const alvo of alvos) {
      for (const chave of alvo.chaves) {
        const n = chave.length;
        if (i + n > ps.length || (achou && achou.n >= n)) continue;
        if (!janelaContinua(texto, ps, i, n)) continue;
        if (chave.every((w, k) => ps[i + k].norm === w)) achou = { n, alvo };
      }
      if (achou && alvo.origem === 'minha') break;
    }
    // 2º: parecido pelo som (1 ou 2 palavras juntas: "mon jaro" → Mounjaro)
    if (!achou) {
      let melhor = { nota: 0, n: 0, alvo: null as Alvo | null };
      for (const n of [2, 1]) {
        if (i + n > ps.length || !janelaContinua(texto, ps, i, n)) continue;
        const janela = ps.slice(i, i + n);
        if (janela.some((p) => COMUNS.has(p.norm) || /^\d/.test(p.norm))) continue;
        const som = fonetica(janela.map((p) => p.texto).join(''));
        if (som.length < 5) continue;
        for (const alvo of alvos) {
          if (!alvo.som || alvo.som.length < 5 || alvo.som[0] !== som[0]) continue;
          const nota = 1 - distancia(som, alvo.som) / Math.max(som.length, alvo.som.length);
          const minimo = n === 1 ? 0.8 : 0.85;
          if (nota >= minimo && nota > melhor.nota) melhor = { nota, n, alvo };
        }
      }
      if (melhor.alvo) achou = { n: melhor.n, alvo: melhor.alvo };
    }
    if (achou) {
      const ini = ps[i].ini;
      const fim = ps[i + achou.n - 1].fim;
      const de = texto.slice(ini, fim);
      if (de !== achou.alvo.certo) trocas.push({ de, para: achou.alvo.certo, origem: achou.alvo.origem, ini, fim });
      i += achou.n;
    } else i++;
  }

  let novo = texto;
  for (const t of [...trocas].reverse()) novo = novo.slice(0, t.ini) + t.para + novo.slice(t.fim);
  // só mudança de maiúscula/minúscula não precisa de conferência
  const relevantes = trocas.filter((t) => normalizar(t.de) !== normalizar(t.para)).map(({ de, para, origem }) => ({ de, para, origem }));
  return { texto: novo, trocas: relevantes };
}

/** Acrescenta (ou substitui) uma correção na lista do dentista. */
export function juntarCorrecao(lista: MinhaCorrecao[], nova: MinhaCorrecao): MinhaCorrecao[] {
  const chave = (c: MinhaCorrecao) => palavras(c.de).map((p) => p.norm).join(' ');
  const k = chave(nova);
  return [...lista.filter((c) => chave(c) !== k), { de: nova.de.trim(), para: nova.para.trim() }];
}
