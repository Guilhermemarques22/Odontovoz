import type { ItemOrcamento, ItemPlano, Orcamento, Pagamento, ProcedimentoPreco } from '../tipos';
import { NOME_FACE } from '../tipos';

export const pagamentoPadrao = (): Pagamento => ({
  avista: true,
  descontoAvistaPct: 5,
  pix: true,
  cartao: true,
  parcelasCartao: 10,
  boleto: false,
});

export function formatarReais(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** "1.234,56" / "1234,5" / "R$ 80" → centavos */
export function lerReais(texto: string): number {
  const limpo = texto.replace(/[^\d,.-]/g, '');
  if (!limpo) return 0;
  // Sem vírgula, "1.500" ou "12.000.000" são milhares; "80.5" segue como decimal.
  const normal = limpo.includes(',')
    ? limpo.replace(/\./g, '').replace(',', '.')
    : /^\d{1,3}(\.\d{3})+$/.test(limpo)
      ? limpo.replace(/\./g, '')
      : limpo;
  const v = Math.round(parseFloat(normal) * 100);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

export function itensDoPlano(plano: ItemPlano[], precos: ProcedimentoPreco[]): ItemOrcamento[] {
  const porId = new Map(precos.map((p) => [p.id, p]));
  const itens: ItemOrcamento[] = [];
  for (const pl of plano) {
    const pr = porId.get(pl.procedimento);
    const existente = itens.find((i) => i.procedimento === pl.procedimento && i.dente === pl.dente && !pr?.porDente);
    if (existente) continue; // procedimentos da boca toda entram uma vez só
    itens.push({
      id: crypto.randomUUID(),
      procedimento: pl.procedimento,
      nome: pr?.nome ?? pl.procedimento,
      dente: pl.dente,
      faces: pl.faces,
      quantidade: 1,
      valorUnit: pr?.preco ?? 0,
    });
  }
  return itens;
}

export interface Totais {
  subtotal: number;
  desconto: number;
  total: number;
  avista: number;
  parcela: number;
  parcelas: number;
}

export function calcularTotais(o: Pick<Orcamento, 'itens' | 'descontoPct' | 'pagamento'>): Totais {
  const subtotal = o.itens.reduce((s, i) => s + i.valorUnit * i.quantidade, 0);
  const desconto = Math.round((subtotal * Math.min(100, Math.max(0, o.descontoPct))) / 100);
  const total = subtotal - desconto;
  const avista = Math.round(total * (1 - Math.min(100, Math.max(0, o.pagamento.descontoAvistaPct)) / 100));
  const parcelas = Math.max(1, Math.floor(o.pagamento.parcelasCartao || 1));
  return { subtotal, desconto, total, avista, parcelas, parcela: Math.ceil(total / parcelas) };
}

export function descreverDente(dente?: number, faces: string[] = []): string {
  if (!dente) return '';
  const f = faces.length ? ` (${faces.map((x) => NOME_FACE[x as keyof typeof NOME_FACE] ?? x).join(', ')})` : '';
  return `dente ${dente}${f}`;
}

export function validadeAte(o: Pick<Orcamento, 'criadoEm' | 'enviadoEm' | 'validadeDias'>): number {
  return (o.enviadoEm ?? o.criadoEm) + o.validadeDias * 86_400_000;
}

export function formatarData(ms: number): string {
  return new Date(ms).toLocaleDateString('pt-BR');
}
