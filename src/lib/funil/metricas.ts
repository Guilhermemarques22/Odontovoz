/** Números do painel de resultados. Tudo calculado no aparelho, a partir dos dados locais. */
import { calcularTotais } from '../orcamento/calculo';
import { ROTULO_ETAPA, ROTULO_MOTIVO } from '../rotulos';
import type { Contato, Etapa, MotivoRecusa, Orcamento, Paciente } from '../tipos';
import { ETAPAS } from './etapas';

const DIA = 86_400_000;
const FECHADO: Etapa[] = ['aceito', 'tratamento'];

export interface Metricas {
  enviados: number;
  aceitos: number;
  recusados: number;
  taxaAceite: number; // 0 a 1
  valorEnviado: number;
  valorAceito: number;
  valorEmAberto: number;
  ticketMedio: number;
  diasAteAceitar: number | null;
  contatosFeitos: number;
  aceitosComFollowup: number;
  porEtapa: { etapa: Etapa; rotulo: string; quantidade: number; valor: number }[];
  motivos: { motivo: MotivoRecusa; rotulo: string; quantidade: number }[];
  porMes: { mes: string; enviados: number; aceitos: number; valorAceito: number }[];
}

export function calcularMetricas(orcs: Orcamento[], contatos: Contato[], desde: number, agora = Date.now()): Metricas {
  const total = (o: Orcamento) => calcularTotais(o).total;
  const enviados = orcs.filter((o) => o.enviadoEm && o.enviadoEm >= desde);
  const aceitos = enviados.filter((o) => FECHADO.includes(o.etapa) && o.aceitoEm);
  const recusados = enviados.filter((o) => o.etapa === 'recusado');
  const valorAceito = aceitos.reduce((s, o) => s + total(o), 0);
  const tempos = aceitos.map((o) => (o.aceitoEm! - o.enviadoEm!) / DIA).filter((d) => d >= 0);

  const motivos = new Map<MotivoRecusa, number>();
  for (const o of orcs) if (o.etapa === 'recusado' && o.motivoRecusa && o.atualizadoEm >= desde) motivos.set(o.motivoRecusa, (motivos.get(o.motivoRecusa) ?? 0) + 1);

  const followups = contatos.filter((c) => c.feito && c.feito >= desde && (c.tipo === 'followup' || c.tipo === 'reativacao' || c.tipo === 'resposta'));
  const aceitosComFollowup = aceitos.filter((o) => contatos.some((c) => c.orcamentoId === o.id && c.tipo !== 'envio' && c.feito && c.feito <= o.aceitoEm!)).length;

  // últimos 6 meses (inclui o atual)
  const porMes: Metricas['porMes'] = [];
  const ref = new Date(agora);
  for (let i = 5; i >= 0; i--) {
    const ini = new Date(ref.getFullYear(), ref.getMonth() - i, 1).getTime();
    const fim = new Date(ref.getFullYear(), ref.getMonth() - i + 1, 1).getTime();
    const no = (ms?: number) => !!ms && ms >= ini && ms < fim;
    const ac = orcs.filter((o) => FECHADO.includes(o.etapa) && no(o.aceitoEm));
    porMes.push({
      mes: new Date(ini).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
      enviados: orcs.filter((o) => no(o.enviadoEm)).length,
      aceitos: ac.length,
      valorAceito: ac.reduce((s, o) => s + total(o), 0),
    });
  }

  return {
    enviados: enviados.length,
    aceitos: aceitos.length,
    recusados: recusados.length,
    taxaAceite: enviados.length ? aceitos.length / enviados.length : 0,
    valorEnviado: enviados.reduce((s, o) => s + total(o), 0),
    valorAceito,
    valorEmAberto: orcs.filter((o) => o.etapa === 'enviado' || o.etapa === 'conversa').reduce((s, o) => s + total(o), 0),
    ticketMedio: aceitos.length ? Math.round(valorAceito / aceitos.length) : 0,
    diasAteAceitar: tempos.length ? Math.round((tempos.reduce((a, b) => a + b, 0) / tempos.length) * 10) / 10 : null,
    contatosFeitos: followups.length,
    aceitosComFollowup,
    porEtapa: ETAPAS.map((e) => {
      const d = orcs.filter((o) => o.etapa === e);
      return { etapa: e, rotulo: ROTULO_ETAPA[e], quantidade: d.length, valor: d.reduce((s, o) => s + total(o), 0) };
    }),
    motivos: [...motivos.entries()].map(([motivo, quantidade]) => ({ motivo, rotulo: ROTULO_MOTIVO[motivo], quantidade })).sort((a, b) => b.quantidade - a.quantidade),
    porMes,
  };
}

/** CSV para Excel/Planilhas em português: separador ";", vírgula decimal e acentos (BOM UTF-8). */
export function gerarCsv(orcs: Orcamento[], pacientes: Paciente[]): string {
  const nomes = new Map(pacientes.map((p) => [p.id, p.nome]));
  const data = (ms?: number) => (ms ? new Date(ms).toLocaleDateString('pt-BR') : '');
  const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');
  const cel = (v: string | number) => {
    const s = String(v);
    // evita que a planilha interprete o texto como fórmula
    const seguro = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[;"\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
  };
  const cab = ['Paciente', 'Etapa', 'Criado em', 'Enviado em', 'Aceito em', 'Valor total (R$)', 'Motivo da recusa', 'Procedimentos'];
  const linhas = [...orcs]
    .sort((a, b) => b.criadoEm - a.criadoEm)
    .map((o) => [
      nomes.get(o.pacienteId) ?? '',
      ROTULO_ETAPA[o.etapa],
      data(o.criadoEm),
      data(o.enviadoEm),
      data(o.aceitoEm),
      reais(calcularTotais(o).total),
      o.motivoRecusa ? ROTULO_MOTIVO[o.motivoRecusa] : '',
      o.itens.map((i) => (i.dente ? `${i.nome} (${i.dente})` : i.nome)).join(' + '),
    ]);
  return '﻿' + [cab, ...linhas].map((l) => l.map(cel).join(';')).join('\r\n');
}
