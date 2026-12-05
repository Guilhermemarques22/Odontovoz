/**
 * Cadência de follow-up e lista de reativação.
 *
 * Regras de respeito ao paciente (valem para tudo aqui):
 * - no máximo 1 mensagem por dia para cada paciente (contando o envio do orçamento);
 * - paciente que pediu para não receber mensagens (naoContatar) nunca aparece;
 * - orçamento aceito, em tratamento ou ainda em rascunho não recebe follow-up;
 * - recusa por "foi para outro dentista" não recebe reativação.
 */
import { calcularTotais, validadeAte } from '../orcamento/calculo';
import type { Cadencia, Consulta, Contato, MotivoRecusa, Orcamento, Paciente } from '../tipos';

const DIA = 86_400_000;

export function inicioDoDia(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Dias de calendário entre duas datas (ignora o horário). */
export function diasEntre(de: number, ate: number): number {
  return Math.round((inicioDoDia(ate) - inicioDoDia(de)) / DIA);
}

/** Tipo de mensagem sugerida. */
export type Estagio = 'envio' | 'd1' | 'd3' | 'd7' | 'd14' | 'd60' | 'expirado' | 'reativacao' | 'revisao' | 'aceito';

export interface Pendencia {
  orcamento: Orcamento;
  paciente: Paciente;
  dia: number; // passo da cadência
  estagio: Estagio;
  diasDesdeEnvio: number;
  atraso: number; // dias depois do dia previsto
  vencido: boolean;
  valor: number; // centavos
}

const ESTAGIOS_CADENCIA: Estagio[] = ['d1', 'd3', 'd7', 'd14', 'd60', 'expirado', 'reativacao'];

/** Motivos de recusa que ainda permitem um contato gentil depois de 60 dias. */
const RECUSA_REATIVAVEL: MotivoRecusa[] = ['preco', 'tempo', 'vai_pensar', 'medo', 'convenio'];

export function contatadoHoje(pacienteId: string, contatos: Contato[], agora = Date.now()): boolean {
  const hoje = inicioDoDia(agora);
  return contatos.some((c) => c.pacienteId === pacienteId && c.feito !== undefined && inicioDoDia(c.feito) === hoje);
}

/** Pendências de follow-up para hoje, no máximo uma por paciente. */
export function followupsDeHoje(
  orcamentos: Orcamento[],
  pacientes: Paciente[],
  contatos: Contato[],
  cadencia: Cadencia,
  agora = Date.now(),
): { pendentes: Pendencia[]; contatadosHoje: number } {
  if (!cadencia.ativa) return { pendentes: [], contatadosHoje: 0 };
  const dias = [...new Set(cadencia.dias)].filter((d) => d > 0).sort((a, b) => a - b);
  const porId = new Map(pacientes.map((p) => [p.id, p]));
  const porPaciente = new Map<string, Pendencia>();
  const bloqueadosHoje = new Set<string>();

  for (const o of orcamentos) {
    const p = porId.get(o.pacienteId);
    if (!p || p.naoContatar || !o.enviadoEm) continue;
    if (contatadoHoje(p.id, contatos, agora)) {
      bloqueadosHoje.add(p.id);
      continue;
    }
    let permitidos: number[];
    if (o.etapa === 'enviado' || o.etapa === 'conversa' || o.etapa === 'expirado') permitidos = dias;
    else if (o.etapa === 'recusado' && o.motivoRecusa && RECUSA_REATIVAVEL.includes(o.motivoRecusa)) permitidos = dias.filter((d) => d >= 60);
    else continue;

    // recusado conta a partir da recusa; os demais, a partir do envio
    const base = o.etapa === 'recusado' ? dataDaEtapa(o, 'recusado') : o.enviadoEm;
    const n = diasEntre(base, agora);
    const ultimo = dias[dias.length - 1] ?? 0;
    if (n > ultimo + 30) continue; // muito antigo: vai para a lista de reativação
    // mensagens já feitas depois da data-base (acompanhamento ou reativação) contam como passos cumpridos
    const feitos = contatos
      .filter((c) => c.orcamentoId === o.id && (c.tipo === 'followup' || c.tipo === 'reativacao') && c.quando >= inicioDoDia(base))
      .map((c) => c.dia ?? diasEntre(base, c.quando));
    const maiorFeito = Math.max(0, ...feitos);
    // o passo mais recente que já chegou e ainda não foi feito (os anteriores, se ficaram para trás, são pulados)
    const devidos = permitidos.filter((d) => d <= n && d > maiorFeito);
    if (!devidos.length) continue;
    const dia = devidos[devidos.length - 1];

    const vencido = o.etapa === 'expirado' || (o.etapa !== 'recusado' && agora > validadeAte(o));
    const estagio: Estagio = o.etapa === 'recusado' ? 'reativacao' : vencido && dia >= 7 ? 'expirado' : (`d${dia}` as Estagio);
    const pend: Pendencia = {
      orcamento: o,
      paciente: p,
      dia,
      estagio: ESTAGIOS_CADENCIA.includes(estagio) ? estagio : 'd7', // dias personalizados usam o texto do 7º dia
      diasDesdeEnvio: diasEntre(o.enviadoEm, agora),
      atraso: n - dia,
      vencido,
      valor: calcularTotais(o).total,
    };
    const atual = porPaciente.get(p.id);
    if (!atual || (o.enviadoEm ?? 0) > (atual.orcamento.enviadoEm ?? 0)) porPaciente.set(p.id, pend);
  }
  const pendentes = [...porPaciente.values()].sort((a, b) => b.atraso - a.atraso || b.valor - a.valor);
  return { pendentes, contatadosHoje: bloqueadosHoje.size };
}

/** Quando o orçamento entrou nesta etapa pela última vez. */
export function dataDaEtapa(o: Orcamento, etapa: Orcamento['etapa']): number {
  for (let i = o.historico.length - 1; i >= 0; i--) if (o.historico[i].etapa === etapa) return o.historico[i].em;
  return o.atualizadoEm;
}

export interface CandidatoReativacao {
  paciente: Paciente;
  motivo: 'orcamento_parado' | 'revisao';
  orcamento?: Orcamento;
  diasSemContato: number;
  valor: number;
}

/**
 * Pacientes para reativar:
 * - orçamento recusado/expirado há 60 dias ou mais (exceto quem foi para outro dentista);
 * - ou última consulta há 6 meses ou mais (lembrete de revisão).
 * Ninguém contatado nos últimos 60 dias, ninguém com "não contatar".
 */
export function candidatosReativacao(
  orcamentos: Orcamento[],
  pacientes: Paciente[],
  consultas: Consulta[],
  contatos: Contato[],
  agora = Date.now(),
): CandidatoReativacao[] {
  const r: CandidatoReativacao[] = [];
  for (const p of pacientes) {
    if (p.naoContatar) continue;
    const ultimoContato = Math.max(0, ...contatos.filter((c) => c.pacienteId === p.id && c.feito).map((c) => c.feito!));
    if (ultimoContato && diasEntre(ultimoContato, agora) < 60) continue;
    const dele = orcamentos.filter((o) => o.pacienteId === p.id);
    if (dele.some((o) => ['rascunho', 'enviado', 'conversa', 'aceito'].includes(o.etapa))) continue;
    const parados = dele
      .filter((o) => (o.etapa === 'recusado' && o.motivoRecusa !== 'outro_dentista') || o.etapa === 'expirado')
      .filter((o) => diasEntre(o.atualizadoEm, agora) >= 60)
      .sort((a, b) => b.atualizadoEm - a.atualizadoEm);
    if (parados.length) {
      // sem contato desde a última mensagem; se nunca houve, desde que o orçamento parou
      const desde = ultimoContato || parados[0].atualizadoEm;
      r.push({ paciente: p, motivo: 'orcamento_parado', orcamento: parados[0], diasSemContato: diasEntre(desde, agora), valor: calcularTotais(parados[0]).total });
      continue;
    }
    const ultimaConsulta = Math.max(0, ...consultas.filter((c) => c.pacienteId === p.id).map((c) => c.data));
    if (ultimaConsulta && diasEntre(ultimaConsulta, agora) >= 180 && !dele.some((o) => o.etapa === 'tratamento' && diasEntre(o.atualizadoEm, agora) < 180)) {
      r.push({ paciente: p, motivo: 'revisao', diasSemContato: diasEntre(Math.max(ultimoContato, ultimaConsulta), agora), valor: 0 });
    }
  }
  return r.sort((a, b) => b.valor - a.valor || b.diasSemContato - a.diasSemContato);
}

/**
 * Orçamentos enviados, sem resposta, cuja validade já passou.
 * Quem está "em conversa" não vence sozinho: o dentista decide (a tela mostra que a validade passou).
 */
export function orcamentosVencidos(orcamentos: Orcamento[], agora = Date.now()): Orcamento[] {
  return orcamentos.filter((o) => o.etapa === 'enviado' && o.enviadoEm && agora > validadeAte(o));
}
