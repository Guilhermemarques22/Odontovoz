import LZString from 'lz-string';
import { z } from 'zod';
import { ehFDIValido } from '../parser/dentes';
import { CATALOGO_POR_ID } from '../catalogo';
import type { Clinica, Orcamento, PaginaPaciente, Paciente, ProcedimentoPreco } from '../tipos';
import { calcularTotais, validadeAte } from './calculo';

/**
 * Dados que vão DENTRO do link público (compactados com lz-string, depois do #).
 * O que vem depois do # não é enviado a nenhum servidor pelo navegador.
 *
 * Minimização (LGPD): só o primeiro nome do paciente, os procedimentos, valores e
 * dados públicos da clínica. Nada de CPF, telefone do paciente, data de nascimento,
 * anamnese ou achados clínicos.
 */
export const EsquemaPublico = z.object({
  v: z.literal(1),
  c: z.object({
    n: z.string().max(120), // nome da clínica
    d: z.string().max(120), // dentista
    r: z.string().max(40).optional(), // CRO/UF
    w: z.string().regex(/^\d{10,15}$/), // WhatsApp da clínica
  }),
  p: z.string().max(40), // primeiro nome do paciente
  i: z
    .array(
      z.object({
        k: z.string().max(60), // id do procedimento no catálogo
        n: z.string().max(120).optional(), // nome simples personalizado
        e: z.string().max(400).optional(), // explicação personalizada
        d: z.number().int().refine(ehFDIValido).optional(), // dente
        f: z.string().max(7).optional(), // faces
        q: z.number().int().min(1).max(99),
        v: z.number().int().min(0), // centavos (unitário)
      }),
    )
    .max(60),
  dp: z.number().min(0).max(100), // desconto %
  pg: z.object({
    a: z.boolean(),
    ad: z.number().min(0).max(100),
    x: z.boolean(),
    c: z.boolean(),
    cp: z.number().int().min(1).max(36),
    b: z.boolean(),
  }),
  em: z.number().int(), // emitido em
  ate: z.number().int(), // válido até
  ms: z.string().max(400).optional(), // observação para o paciente
  // v2 (Modelo 2): tudo opcional, para links antigos continuarem abrindo
  pq: z.boolean().optional(), // mostrar "Por que fazer agora"
  fq: z.array(z.object({ p: z.string().max(120), r: z.string().max(400) })).max(8).optional(), // perguntas frequentes
  ft: z.boolean().optional(), // uma simulação do sorriso foi enviada à parte (a foto NÃO vai no link)
});
export type DadosPublicos = z.infer<typeof EsquemaPublico>;

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? '';
}

export function montarDadosPublicos(
  o: Orcamento,
  pac: Paciente,
  cli: Clinica,
  precos: ProcedimentoPreco[],
  pagina?: PaginaPaciente,
  extras: { fotoEnviada?: boolean } = {},
): DadosPublicos {
  const porId = new Map(precos.map((p) => [p.id, p]));
  return {
    v: 1,
    c: { n: cli.nome, d: cli.dentista, r: cli.cro ? `CRO-${cli.uf} ${cli.cro}` : undefined, w: soDigitosWhats(cli.whatsapp) },
    p: primeiroNome(pac.nome),
    i: o.itens.map((it) => {
      const pr = porId.get(it.procedimento);
      const base = CATALOGO_POR_ID[it.procedimento];
      // só manda o texto se o dentista personalizou (deixa o link curto)
      const n = pr && base && pr.nomeSimples !== base.nomeSimples ? pr.nomeSimples : !base ? it.nome : undefined;
      const e = pr && base && pr.explicacao !== base.explicacao ? pr.explicacao : undefined;
      return { k: it.procedimento, n, e, d: it.dente, f: it.faces.join('') || undefined, q: it.quantidade, v: it.valorUnit };
    }),
    dp: o.descontoPct,
    pg: {
      a: o.pagamento.avista,
      ad: o.pagamento.descontoAvistaPct,
      x: o.pagamento.pix,
      c: o.pagamento.cartao,
      cp: Math.max(1, Math.min(36, o.pagamento.parcelasCartao || 1)),
      b: o.pagamento.boleto,
    },
    em: o.enviadoEm ?? o.criadoEm,
    ate: validadeAte(o),
    pq: pagina?.porQueAgora || undefined,
    fq: pagina?.faq.length ? pagina.faq.filter((f) => f.p.trim() && f.r.trim()).slice(0, 8).map((f) => ({ p: f.p.trim().slice(0, 120), r: f.r.trim().slice(0, 400) })) : undefined,
    ft: extras.fotoEnviada || undefined,
  };
}

export function codificar(d: DadosPublicos): string {
  return LZString.compressToEncodedURIComponent(JSON.stringify(d));
}

export function decodificar(hash: string): DadosPublicos | null {
  try {
    const json = LZString.decompressFromEncodedURIComponent(hash.replace(/^#/, ''));
    if (!json) return null;
    const r = EsquemaPublico.safeParse(JSON.parse(json));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export function urlPublica(d: DadosPublicos, origem = location.origin + import.meta.env.BASE_URL): string {
  const base = origem.endsWith('/') ? origem : origem + '/';
  return `${base}o/#${codificar(d)}`;
}

export function totaisPublicos(d: DadosPublicos) {
  return calcularTotais({
    itens: d.i.map((i) => ({ id: '', procedimento: i.k, nome: '', faces: [], quantidade: i.q, valorUnit: i.v })),
    descontoPct: d.dp,
    pagamento: { avista: d.pg.a, descontoAvistaPct: d.pg.ad, pix: d.pg.x, cartao: d.pg.c, parcelasCartao: d.pg.cp, boleto: d.pg.b },
  });
}

export function soDigitosWhats(n: string): string {
  const d = n.replace(/\D/g, '');
  if (!d) return '';
  return d.startsWith('55') && d.length >= 12 ? d : `55${d}`;
}
