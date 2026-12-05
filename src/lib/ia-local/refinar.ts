import { z } from 'zod';
import { CATALOGO } from '../catalogo';
import { ehFDIValido } from '../parser/dentes';
import type { ResultadoParser } from '../parser/parser';
import type { Achado, CondicaoKey, Face, ItemPlano } from '../tipos';

const CONDICOES: CondicaoKey[] = ['carie', 'restauracao', 'fratura', 'ausente', 'canal', 'coroa', 'implante', 'extracao_indicada', 'mancha_branca', 'selante', 'resto_radicular', 'mobilidade', 'sensibilidade', 'tartaro', 'gengivite', 'bruxismo'];
const PROCS = CATALOGO.map((c) => c.id);

const Dente = z.number().int().refine(ehFDIValido).nullable().optional();
const Faces = z.string().regex(/^[MODVLPI]{0,5}$/).optional();
export const EsquemaIA = z.object({
  achados: z.array(z.object({ dente: Dente, faces: Faces, condicao: z.enum(CONDICOES as [CondicaoKey, ...CondicaoKey[]]) })).max(60).default([]),
  plano: z.array(z.object({ dente: Dente, faces: Faces, procedimento: z.enum(PROCS as [string, ...string[]]) })).max(60).default([]),
});

export const SISTEMA_ESTRUTURAR = `Você ajuda um dentista brasileiro a organizar a própria fala da consulta.
Regras OBRIGATÓRIAS:
- Você NÃO diagnostica. Só registre o que o dentista DISSE explicitamente.
- Não invente dentes, faces, condições ou procedimentos.
- Dentes em numeração FDI (11-48 permanentes, 51-85 de leite).
- Faces: M, O, D, V, L, P, I.
- Use somente as chaves permitidas.
Responda APENAS com JSON no formato {"achados":[{"dente":36,"faces":"O","condicao":"carie"}],"plano":[{"dente":36,"faces":"O","procedimento":"restauracao_resina_1f"}]}.
Condições permitidas: ${CONDICOES.join(', ')}.
Procedimentos permitidos: ${PROCS.join(', ')}.`;

export function montarPergunta(transcricao: string, base: ResultadoParser): string {
  const resumo = {
    achados: base.achados.map((a) => ({ dente: a.dente ?? null, faces: a.faces.join(''), condicao: a.condicao })),
    plano: base.plano.map((p) => ({ dente: p.dente ?? null, faces: p.faces.join(''), procedimento: p.procedimento })),
  };
  return `Transcrição da consulta:\n"""${transcricao.slice(0, 6000)}"""\n\nOrganização automática inicial (pode ter faltas):\n${JSON.stringify(resumo)}\n\nDevolva a lista completa corrigida em JSON.`;
}

/**
 * Junta o que a IA sugeriu com o resultado do leitor. Nada do leitor é apagado:
 * itens NOVOS vindos da IA entram marcados como incertos para o dentista conferir.
 */
export function mesclarSugestoesIA(base: ResultadoParser, respostaJSON: string): { resultado: ResultadoParser; novos: number } {
  let bruto: unknown;
  try {
    bruto = JSON.parse(respostaJSON);
  } catch {
    return { resultado: base, novos: 0 };
  }
  const v = EsquemaIA.safeParse(bruto);
  if (!v.success) return { resultado: base, novos: 0 };
  const r: ResultadoParser = { ...base, achados: [...base.achados], plano: [...base.plano] };
  let novos = 0;
  const motivo = 'sugerido pela IA local: confira';
  for (const a of v.data.achados) {
    const dente = a.dente ?? undefined;
    if (r.achados.some((x) => x.dente === dente && x.condicao === a.condicao)) continue;
    const novo: Achado = { id: crypto.randomUUID(), dente, faces: (a.faces ?? '').split('').filter(Boolean) as Face[], condicao: a.condicao, incerto: true, motivoIncerto: motivo, trecho: '', origem: 'ia' };
    r.achados.push(novo);
    novos++;
  }
  for (const p of v.data.plano) {
    const dente = p.dente ?? undefined;
    if (r.plano.some((x) => x.dente === dente && x.procedimento === p.procedimento)) continue;
    const novo: ItemPlano = { id: crypto.randomUUID(), dente, faces: (p.faces ?? '').split('').filter(Boolean) as Face[], procedimento: p.procedimento, prioridade: 'media', incerto: true, motivoIncerto: motivo, trecho: '', origem: 'ia' };
    r.plano.push(novo);
    novos++;
  }
  return { resultado: r, novos };
}
