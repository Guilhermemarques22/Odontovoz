import { describe, expect, it } from 'vitest';
import { candidatosReativacao, diasEntre, followupsDeHoje, orcamentosVencidos } from './cadencia';
import { PRESSAO, ROTULO_OBJECAO, gerarMensagem, temPressao, textoPadrao, validarReescrita, type Objecao } from './mensagens';
import { calcularMetricas, gerarCsv } from './metricas';
import type { Cadencia, Consulta, Contato, Orcamento, Paciente, Tom } from '../tipos';
import type { Estagio } from './cadencia';
import { mudarEtapa } from './etapas';

const DIA = 86_400_000;
const AGORA = new Date('2026-06-15T10:00:00').getTime();
const CAD: Cadencia = { ativa: true, dias: [1, 3, 7, 14, 60] };

const pac = (id: string, extra: Partial<Paciente> = {}): Paciente => ({ id, nome: `Paciente ${id}`, whatsapp: '11999990000', criadoEm: AGORA - 400 * DIA, ...extra });
const orc = (id: string, pacienteId: string, diasAtras: number, extra: Partial<Orcamento> = {}): Orcamento => ({
  id,
  pacienteId,
  etapa: 'enviado',
  criadoEm: AGORA - diasAtras * DIA,
  atualizadoEm: AGORA - diasAtras * DIA,
  enviadoEm: AGORA - diasAtras * DIA,
  validadeDias: 15,
  itens: [{ id: 'i', procedimento: 'profilaxia', nome: 'Profilaxia', faces: [], quantidade: 1, valorUnit: 20000 }],
  descontoPct: 0,
  pagamento: { avista: true, descontoAvistaPct: 5, pix: true, cartao: true, parcelasCartao: 10, boleto: false },
  observacoes: '',
  historico: [],
  ...extra,
});
const contato = (pacienteId: string, quandoMs: number, extra: Partial<Contato> = {}): Contato => ({ id: crypto.randomUUID(), pacienteId, tipo: 'followup', quando: quandoMs, feito: quandoMs, ...extra });

describe('cadência de follow-up', () => {
  it('conta dias de calendário', () => {
    expect(diasEntre(new Date('2026-06-14T23:00:00').getTime(), new Date('2026-06-15T01:00:00').getTime())).toBe(1);
  });

  it('sugere o passo do dia certo (1, 3, 7…)', () => {
    const r = followupsDeHoje([orc('o1', 'a', 1), orc('o2', 'b', 3), orc('o3', 'c', 2)], [pac('a'), pac('b'), pac('c')], [], CAD, AGORA);
    const porPac = Object.fromEntries(r.pendentes.map((p) => [p.paciente.id, p.dia]));
    expect(porPac.a).toBe(1);
    expect(porPac.b).toBe(3);
    expect(porPac.c).toBe(1); // dia 1 ficou para trás: ainda sugere, com 1 dia de atraso
  });

  it('não repete passo já feito e pula passos antigos', () => {
    const o = orc('o1', 'a', 8);
    const feito = contato('a', AGORA - 5 * DIA, { orcamentoId: 'o1', dia: 3 });
    const r = followupsDeHoje([o], [pac('a')], [feito], CAD, AGORA);
    expect(r.pendentes[0].dia).toBe(7);
    const r2 = followupsDeHoje([o], [pac('a')], [feito, contato('a', AGORA - 1 * DIA, { orcamentoId: 'o1', dia: 7 })], CAD, AGORA);
    expect(r2.pendentes).toHaveLength(0);
  });

  it('no máximo 1 mensagem por dia por paciente', () => {
    const r = followupsDeHoje([orc('o1', 'a', 3)], [pac('a')], [contato('a', AGORA - 3600_000, { tipo: 'envio', orcamentoId: 'outro' })], CAD, AGORA);
    expect(r.pendentes).toHaveLength(0);
    expect(r.contatadosHoje).toBe(1);
    // dois orçamentos do mesmo paciente: só uma sugestão
    const r2 = followupsDeHoje([orc('o1', 'a', 3), orc('o2', 'a', 1)], [pac('a')], [], CAD, AGORA);
    expect(r2.pendentes).toHaveLength(1);
  });

  it('respeita "não contatar" e etapas fechadas', () => {
    const r = followupsDeHoje(
      [orc('o1', 'a', 3), orc('o2', 'b', 3, { etapa: 'aceito' }), orc('o3', 'c', 3, { etapa: 'rascunho' }), orc('o4', 'd', 3, { etapa: 'tratamento' })],
      [pac('a', { naoContatar: true }), pac('b'), pac('c'), pac('d')],
      [],
      CAD,
      AGORA,
    );
    expect(r.pendentes).toHaveLength(0);
  });

  it('recusa: só um contato gentil aos 60 dias, e nunca para quem foi a outro dentista', () => {
    const recPreco = orc('o1', 'a', 60, { etapa: 'recusado', motivoRecusa: 'preco' });
    const recOutro = orc('o2', 'b', 60, { etapa: 'recusado', motivoRecusa: 'outro_dentista' });
    const recCedo = orc('o3', 'c', 7, { etapa: 'recusado', motivoRecusa: 'preco' });
    const r = followupsDeHoje([recPreco, recOutro, recCedo], [pac('a'), pac('b'), pac('c')], [], CAD, AGORA);
    expect(r.pendentes.map((p) => p.paciente.id)).toEqual(['a']);
    expect(r.pendentes[0].estagio).toBe('reativacao');
  });

  it('orçamento vencido recebe a mensagem de renovação', () => {
    const r = followupsDeHoje([orc('o1', 'a', 20, { validadeDias: 15 })], [pac('a')], [contato('a', AGORA - 6 * DIA, { orcamentoId: 'o1', dia: 7 })], CAD, AGORA);
    expect(r.pendentes[0].dia).toBe(14);
    expect(r.pendentes[0].estagio).toBe('expirado');
    expect(orcamentosVencidos([orc('o1', 'a', 20), orc('o2', 'a', 2)], AGORA).map((o) => o.id)).toEqual(['o1']);
  });

  it('recusa conta os 60 dias a partir da data da recusa', () => {
    // enviado há 70 dias, recusado há 30: ainda não é hora
    const o = orc('o1', 'a', 70, { etapa: 'recusado', motivoRecusa: 'preco', historico: [{ etapa: 'recusado', em: AGORA - 30 * DIA }] });
    expect(followupsDeHoje([o], [pac('a')], [], CAD, AGORA).pendentes).toHaveLength(0);
    const o2 = { ...o, historico: [{ etapa: 'recusado' as const, em: AGORA - 61 * DIA }] };
    expect(followupsDeHoje([o2], [pac('a')], [], CAD, AGORA).pendentes[0].dia).toBe(60);
    // uma reativação já feita depois da recusa conta como passo cumprido
    const reat = contato('a', AGORA - 1 * DIA - 3600_000, { orcamentoId: 'o1', tipo: 'reativacao' });
    expect(followupsDeHoje([o2], [pac('a')], [reat], CAD, AGORA).pendentes).toHaveLength(0);
  });

  it('em conversa não vence sozinho; reenviar renova a validade e recomeça a cadência', () => {
    expect(orcamentosVencidos([orc('o1', 'a', 20, { etapa: 'conversa' })], AGORA)).toHaveLength(0);
    const vencido = orc('o1', 'a', 40, { etapa: 'expirado' });
    const renovado = mudarEtapa(vencido, 'enviado', undefined, AGORA);
    expect(renovado.enviadoEm).toBe(AGORA);
    expect(orcamentosVencidos([renovado], AGORA + 2 * DIA)).toHaveLength(0);
    // passos feitos antes da renovação não contam mais
    const antigo = contato('a', AGORA - 30 * DIA, { orcamentoId: 'o1', dia: 7 });
    expect(followupsDeHoje([renovado], [pac('a')], [antigo], CAD, AGORA + 1 * DIA).pendentes[0].dia).toBe(1);
  });

  it('cadência desligada não sugere nada', () => {
    expect(followupsDeHoje([orc('o1', 'a', 3)], [pac('a')], [], { ativa: false, dias: [3] }, AGORA).pendentes).toHaveLength(0);
  });
});

describe('reativação', () => {
  const consulta = (pacienteId: string, diasAtras: number) => ({ id: crypto.randomUUID(), pacienteId, data: AGORA - diasAtras * DIA }) as Consulta;

  it('lista orçamento parado há 60+ dias e revisão de 6+ meses', () => {
    const r = candidatosReativacao(
      [orc('o1', 'a', 90, { etapa: 'expirado' }), orc('o2', 'b', 90, { etapa: 'recusado', motivoRecusa: 'outro_dentista' }), orc('o3', 'c', 30, { etapa: 'expirado' })],
      [pac('a'), pac('b'), pac('c'), pac('d'), pac('e', { naoContatar: true })],
      [consulta('d', 200), consulta('e', 200), consulta('c', 30)],
      [],
      AGORA,
    );
    expect(r.map((x) => `${x.paciente.id}:${x.motivo}`).sort()).toEqual(['a:orcamento_parado', 'd:revisao']);
  });

  it('não lista quem foi contatado há menos de 60 dias ou tem orçamento ativo', () => {
    const r = candidatosReativacao(
      [orc('o1', 'a', 90, { etapa: 'expirado' }), orc('o2', 'b', 90, { etapa: 'expirado' }), orc('o3', 'b', 2)],
      [pac('a'), pac('b')],
      [],
      [contato('a', AGORA - 10 * DIA)],
      AGORA,
    );
    expect(r).toHaveLength(0);
  });
});

describe('mensagens', () => {
  const v = { primeiro_nome: 'Mariana', procedimento_simples: 'restauração', valor: 'R$ 500,00', parcelas: '5x de R$ 100,00', clinica: 'Clínica Sorriso', dentista: 'Dra. Ana', link: 'https://x.test/o/#abc' };
  const tons: Tom[] = ['formal', 'acolhedor', 'descontraido'];
  const estagios: Estagio[] = ['envio', 'd1', 'd3', 'd7', 'd14', 'd60', 'expirado', 'reativacao', 'revisao', 'aceito'];

  it('preenche todas as variáveis', () => {
    for (const tom of tons)
      for (const estagio of estagios) {
        const m = gerarMensagem({ estagio }, tom, v);
        expect(m, `${estagio}/${tom}`).not.toMatch(/\{\w+\}/);
        expect(m).toContain('Mariana');
      }
  });

  it('nenhuma mensagem padrão tem pressão', () => {
    for (const tom of tons) {
      for (const estagio of estagios) expect(temPressao(textoPadrao({ estagio }, tom)), `${estagio}/${tom}`).toBeUndefined();
      for (const objecao of Object.keys(ROTULO_OBJECAO) as Objecao[]) expect(temPressao(textoPadrao({ objecao }, tom))).toBeUndefined();
    }
    expect(PRESSAO.length).toBeGreaterThan(5);
    expect(temPressao('Corra, é a última chance!')).toBeDefined();
    expect(temPressao('a rotina é corrida')).toBeUndefined();
  });

  it('todo acompanhamento oferece "parar"', () => {
    for (const tom of tons) for (const estagio of ['d1', 'd3', 'd7', 'd14', 'd60', 'expirado', 'reativacao', 'revisao'] as Estagio[]) expect(textoPadrao({ estagio }, tom)).toMatch(/parar/);
  });

  it('usa a versão personalizada do dentista', () => {
    expect(gerarMensagem({ estagio: 'd3' }, 'acolhedor', v, { d3: 'Oi {primeiro_nome}, {valor}. Responda parar se quiser.' })).toBe('Oi Mariana, R$ 500,00. Responda parar se quiser.');
    // personalizada sem a saída fácil: o app acrescenta
    expect(gerarMensagem({ estagio: 'd3' }, 'acolhedor', v, { d3: 'Oi {primeiro_nome}' })).toMatch(/^Oi Mariana\n\n.*parar/s);
    expect(gerarMensagem({ objecao: 'preco' }, 'formal', v)).toContain('5x de R$ 100,00');
  });

  it('confere o texto reescrito pela IA', () => {
    const orig = gerarMensagem({ estagio: 'd14' }, 'acolhedor', v);
    expect(validarReescrita(orig, orig).ok).toBe(true);
    expect(validarReescrita(orig, orig.replace('https://x.test/o/#abc', '')).ok).toBe(false);
    expect(validarReescrita(orig, orig + ' Desconto de 30% só esta semana.').ok).toBe(false);
    expect(validarReescrita(orig, orig.replace(/parar/g, 'sair')).ok).toBe(false);
    expect(validarReescrita(orig, orig + ' Não perca!').ok).toBe(false);
    expect(validarReescrita(orig, orig + ' Aproveite a condição especial com desconto.').ok).toBe(false);
    expect(validarReescrita(orig, orig + ' Resultado garantido.').ok).toBe(false);
    expect(validarReescrita(orig, orig.replace(/parar/g, 'pararmos')).ok).toBe(false); // "parar" como palavra inteira
    expect(validarReescrita(orig, orig.replaceAll(v.primeiro_nome, 'Olá'), [v.primeiro_nome]).ok).toBe(false);
  });
});

describe('painel', () => {
  it('calcula taxa de aceite, valores e tempo até aceitar', () => {
    const os = [
      orc('o1', 'a', 10, { etapa: 'aceito', aceitoEm: AGORA - 6 * DIA }),
      orc('o2', 'b', 5, { etapa: 'enviado' }),
      orc('o3', 'c', 8, { etapa: 'recusado', motivoRecusa: 'preco', atualizadoEm: AGORA - 2 * DIA }),
      orc('o4', 'd', 400, { etapa: 'aceito', aceitoEm: AGORA - 390 * DIA }), // fora do período
    ];
    const m = calcularMetricas(os, [contato('a', AGORA - 8 * DIA, { orcamentoId: 'o1', dia: 1 })], AGORA - 30 * DIA, AGORA);
    expect(m.enviados).toBe(3);
    expect(m.aceitos).toBe(1);
    expect(m.taxaAceite).toBeCloseTo(1 / 3);
    expect(m.valorAceito).toBe(20000);
    expect(m.valorEmAberto).toBe(20000);
    expect(m.diasAteAceitar).toBe(4);
    expect(m.aceitosComFollowup).toBe(1);
    expect(m.motivos).toEqual([{ motivo: 'preco', rotulo: 'Preço', quantidade: 1 }]);
    expect(m.porMes).toHaveLength(6);
  });

  it('gera CSV em português e protege contra fórmulas', () => {
    const csv = gerarCsv([orc('o1', 'a', 1)], [pac('a', { nome: '=HYPERLINK("x")' })]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const [cab, linha] = csv.slice(1).split('\r\n');
    expect(cab.split(';')).toHaveLength(8);
    expect(linha).toContain('200,00');
    expect(linha.startsWith('"\'=HYPERLINK(""x"")"')).toBe(true);
  });
});
