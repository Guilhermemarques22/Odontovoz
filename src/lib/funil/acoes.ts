/** Ações do funil que tocam no banco (o resto do Modelo 2 é lógica pura, testada à parte). */
import { CATALOGO_POR_ID } from '../catalogo';
import { contatos, orcamentos } from '../db/repositorio';
import { calcularTotais, formatarReais } from '../orcamento/calculo';
import { primeiroNome } from '../orcamento/link';
import type { Clinica, Contato, Orcamento, Paciente } from '../tipos';
import { orcamentosVencidos } from './cadencia';
import { mudarEtapa } from './etapas';
import type { VariaveisMensagem } from './mensagens';

/** Tratamento principal (o de maior valor), em palavras simples. */
export function procedimentoPrincipal(o?: Orcamento): string {
  if (!o?.itens.length) return 'o seu tratamento';
  const maior = [...o.itens].sort((a, b) => b.valorUnit * b.quantidade - a.valorUnit * a.quantidade)[0];
  const nome = CATALOGO_POR_ID[maior.procedimento]?.nomeSimples ?? maior.nome;
  const base = nome.charAt(0).toLowerCase() + nome.slice(1);
  return o.itens.length > 1 ? `${base} e os outros itens do plano` : base;
}

export function variaveisDo(p: Paciente, cli: Clinica, o?: Orcamento, link?: string): VariaveisMensagem {
  const t = o ? calcularTotais(o) : undefined;
  return {
    primeiro_nome: primeiroNome(p.nome),
    procedimento_simples: procedimentoPrincipal(o),
    valor: t ? formatarReais(t.total) : '',
    parcelas: t ? `${t.parcelas}x de ${formatarReais(t.parcela)}` : '',
    clinica: cli.nome,
    dentista: cli.dentista,
    link,
  };
}

export async function registrarContato(c: Omit<Contato, 'id' | 'quando'> & { quando?: number }): Promise<Contato> {
  const novo: Contato = { id: crypto.randomUUID(), quando: Date.now(), ...c };
  await contatos.salvar(novo);
  return novo;
}

/** Marca como "expirado" os orçamentos enviados cuja validade passou. Retorna quantos mudaram. */
export async function vencerOrcamentos(agora = Date.now()): Promise<number> {
  const vencidos = orcamentosVencidos(await orcamentos.todos(), agora);
  for (const o of vencidos) await orcamentos.salvar(mudarEtapa(o, 'expirado', undefined, agora));
  return vencidos.length;
}
