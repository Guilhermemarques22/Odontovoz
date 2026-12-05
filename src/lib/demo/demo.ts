import { tabelaInicial } from '../catalogo';
import { config, consultas, contatos, orcamentos, pacientes, clinicaPadrao } from '../db/repositorio';
import { itensDoPlano, pagamentoPadrao } from '../orcamento/calculo';
import { montarOdontograma } from '../odontograma';
import { parsearTranscricao } from '../parser/parser';
import type { Consulta, Etapa, MotivoRecusa, Orcamento, Paciente } from '../tipos';

/** Preços de exemplo (centavos) — só para a demonstração. */
const PRECOS_DEMO: Record<string, number> = {
  avaliacao: 15000, profilaxia: 25000, raspagem: 30000, aplicacao_fluor: 8000, selante: 12000,
  restauracao_resina_1f: 25000, restauracao_resina_2f: 32000, restauracao_resina_3f: 40000, restauracao_ionomero: 18000,
  troca_restauracao: 28000, endo_anterior: 70000, endo_premolar: 85000, endo_molar: 110000, nucleo_pino: 35000,
  coroa_ceramica: 180000, coroa_provisoria: 30000, implante: 350000, coroa_implante: 200000, exodontia_simples: 25000,
  exodontia_terceiro_molar: 60000, exodontia_deciduo: 15000, pulpotomia: 30000, clareamento_caseiro: 90000,
  clareamento_consultorio: 120000, faceta_porcelana: 250000, faceta_resina: 60000, radiografia_periapical: 4000,
  radiografia_panoramica: 12000, placa_bruxismo: 60000,
};

interface Caso {
  nome: string;
  whatsapp: string;
  nascimento: string;
  responsavel?: string;
  transcricao: string;
  etapa: Etapa;
  diasAtras: number;
  motivo?: MotivoRecusa;
  descontoPct?: number;
  /** passos de acompanhamento já feitos (Modelo 2); sem isto, nenhum contato registrado */
  followups?: number[];
}

export const CASOS_DEMO: Caso[] = [
  {
    nome: 'Mariana Costa Albuquerque', whatsapp: '11981112233', nascimento: '1988-05-14',
    transcricao: 'Paciente veio com dor ao mastigar do lado esquerdo. Nega alergia. O 36 tem cárie profunda na oclusal e distal, indicar canal no 36 e depois coroa. O 25 com cárie mesial, vamos fazer resina no 25. Profilaxia.',
    etapa: 'enviado', diasAtras: 3, followups: [1],
  },
  {
    nome: 'Rafael Nunes', whatsapp: '11982223344', nascimento: '1975-11-02',
    transcricao: 'Queixa de dente quebrado. O 46 está fraturado, já tem canal. Precisa de pino e coroa no 46. O 18 e o 28 estão ausentes. Muito tártaro, vamos fazer raspagem.',
    etapa: 'conversa', diasAtras: 7, followups: [1, 3],
  },
  {
    nome: 'Lucas Pereira (Luquinhas)', whatsapp: '11983334455', nascimento: '2019-03-20', responsavel: 'Patrícia Pereira (mãe)',
    transcricao: 'Criança de seis anos, veio para revisão. O 55 e o 65 têm cárie na oclusal, vamos fazer ionômero no 55 e no 65. O 84 está com cárie grande, pulpotomia no 84. Aplicação de flúor.',
    etapa: 'aceito', diasAtras: 10, followups: [1],
  },
  {
    nome: 'Beatriz Fontes', whatsapp: '11984445566', nascimento: '1995-08-30',
    transcricao: 'Paciente quer melhorar o sorriso. Vamos fazer clareamento caseiro e depois lente de contato no 11 e no 21.',
    etapa: 'recusado', diasAtras: 70, motivo: 'preco', followups: [1, 3],
  },
  {
    nome: 'Antônio Ribeiro', whatsapp: '11985556677', nascimento: '1962-01-11',
    transcricao: 'Paciente hipertenso, toma losartana. O 36 está ausente, indico implante no 36 e coroa sobre implante. O 47 com restauração antiga de amálgama, trocar a restauração do 47.',
    etapa: 'tratamento', diasAtras: 200,
  },
  {
    nome: 'Mariana Costa Albuquerque', whatsapp: '11981112233', nascimento: '1988-05-14',
    transcricao: 'Retorno. O 17 com cárie oclusal, vamos fazer resina no 17.',
    etapa: 'rascunho', diasAtras: 0,
  },
  {
    nome: 'Rafael Nunes', whatsapp: '11982223344', nascimento: '1975-11-02',
    transcricao: 'O 38 está incluso, extração indicada.',
    etapa: 'expirado', diasAtras: 75,
  },
  {
    nome: 'Antônio Ribeiro', whatsapp: '11985556677', nascimento: '1962-01-11',
    transcricao: 'Paciente quer dentes mais claros. Clareamento no consultório.',
    etapa: 'expirado', diasAtras: 120,
  },
];

export async function carregarDemonstracao() {
  const dia = 86_400_000;
  const agora = Date.now();
  const clin = await config.clinica();
  if (!clin || !clin.nome) {
    await config.salvarClinica({ ...clinicaPadrao(), nome: 'Clínica Sorriso Leve (demo)', dentista: 'Dra. Ana Lima', cro: '123456', uf: 'SP', whatsapp: '11999990000' });
  }
  const precosAtuais = await config.precos();
  const precos = precosAtuais.map((p) => ({ ...p, preco: p.preco || PRECOS_DEMO[p.id] || 0 }));
  await config.salvarPrecos(precos.length ? precos : tabelaInicial());

  const porNome = new Map<string, Paciente>();
  for (const caso of CASOS_DEMO) {
    let pac = porNome.get(caso.nome);
    if (!pac) {
      pac = { id: crypto.randomUUID(), nome: caso.nome, whatsapp: caso.whatsapp, nascimento: caso.nascimento, responsavel: caso.responsavel, criadoEm: agora - caso.diasAtras * dia - dia };
      await pacientes.salvar(pac);
      porNome.set(caso.nome, pac);
    }
    const data = agora - caso.diasAtras * dia;
    const lido = parsearTranscricao(caso.transcricao);
    // na demonstração as consultas já foram conferidas e aprovadas pelo dentista
    const conferido = <T extends { incerto?: boolean; motivoIncerto?: string }>(xs: T[]) => xs.map((x) => ({ ...x, incerto: false, motivoIncerto: undefined }));
    const r = { ...lido, achados: conferido(lido.achados), plano: conferido(lido.plano), feitoHoje: conferido(lido.feitoHoje) };
    const consulta: Consulta = {
      id: crypto.randomUUID(), pacienteId: pac.id, data, status: 'aprovada', consentimentoGravacaoEm: data, motor: 'digitado',
      transcricao: caso.transcricao,
      prontuario: { queixa: r.queixa, anamnese: r.anamnese.join('\n'), achados: r.achados, feitoHoje: r.feitoHoje, plano: r.plano, observacoes: '' },
      odontograma: montarOdontograma(r.achados, r.feitoHoje, r.plano), aprovadaEm: data,
    };
    await consultas.salvar(consulta);
    const hist: Orcamento['historico'] = [{ etapa: 'rascunho', em: data }];
    const ordem: Etapa[] = ['enviado', 'conversa', 'aceito', 'tratamento'];
    const enviado = caso.etapa !== 'rascunho';
    if (enviado) hist.push({ etapa: 'enviado', em: data + 3600_000 });
    for (const et of ordem.slice(1)) if (ordem.indexOf(caso.etapa) >= ordem.indexOf(et)) hist.push({ etapa: et, em: data + 2 * dia });
    if (caso.etapa === 'recusado' || caso.etapa === 'expirado') hist.push({ etapa: caso.etapa, em: data + 5 * dia });
    const o: Orcamento = {
      id: crypto.randomUUID(), pacienteId: pac.id, consultaId: consulta.id, etapa: caso.etapa, criadoEm: data, atualizadoEm: hist[hist.length - 1].em,
      enviadoEm: enviado ? data + 3600_000 : undefined, aceitoEm: ['aceito', 'tratamento'].includes(caso.etapa) ? data + 2 * dia : undefined,
      validadeDias: 15, itens: itensDoPlano(r.plano, precos), descontoPct: caso.descontoPct ?? 0, pagamento: pagamentoPadrao(),
      observacoes: '', historico: hist, motivoRecusa: caso.motivo,
    };
    await orcamentos.salvar(o);
    if (caso.followups) {
      await contatos.salvar({ id: crypto.randomUUID(), pacienteId: pac.id, orcamentoId: o.id, tipo: 'envio', quando: data + 3600_000, feito: data + 3600_000 });
      for (const d of caso.followups) {
        const em = data + d * dia + 2 * 3600_000;
        await contatos.salvar({ id: crypto.randomUUID(), pacienteId: pac.id, orcamentoId: o.id, tipo: 'followup', dia: d, quando: em, feito: em });
      }
    }
  }
}
