import type { CondicaoKey } from '../tipos';

/**
 * Dicionário de termos da fala odontológica. Todas as frases são escritas
 * SEM acento e em minúsculas (o texto é normalizado antes da busca).
 *
 * O dentista pode acrescentar sinônimos em Configurações > Dicionário;
 * eles são somados a esta base (ver `montarDicionario`).
 */

export type Generico =
  | 'restauracao'
  | 'endo'
  | 'extracao'
  | 'coroa'
  | 'implante'
  | 'selante'
  | 'radiografia'
  | 'clareamento'
  | 'faceta'
  | 'fluor'
  | 'profilaxia'
  | 'raspagem'
  | 'raspagem_subgengival'
  | 'pino'
  | 'pulpotomia'
  | 'placa_bruxismo'
  | 'protese_total'
  | 'protese_parcial'
  | 'mantenedor_espaco'
  | 'frenectomia'
  | 'gengivoplastia'
  | 'ajuste_oclusal'
  | 'dessensibilizacao'
  | 'ortodontia'
  | 'troca_restauracao'
  | 'retratamento_endo'
  | 'coroa_implante'
  | 'avaliacao';

export interface EntradaDicionario {
  chave: string;
  frases: string[];
  /** condição relatada (achado) quando não há intenção de fazer */
  condicao?: CondicaoKey;
  /** procedimento quando há intenção de fazer/indicar ou quando foi feito hoje */
  procedimento?: Generico;
  /** não precisa de dente (ex.: profilaxia, gengivite) */
  global?: boolean;
  /** a face do dente é relevante (cárie, restauração…) */
  usaFace?: boolean;
  /** sempre é plano/indicação, mesmo sem verbo (ex.: "extração") */
  sempreIntencao?: boolean;
}

export const DICIONARIO_BASE: EntradaDicionario[] = [
  // ---- condições apenas (achados) ----
  { chave: 'carie', condicao: 'carie', usaFace: true, frases: ['carie', 'caries', 'cariado', 'cariada', 'cariados', 'cariadas', 'lesao cariosa', 'lesao de carie', 'cavidade', 'cavitacao', 'cavitado'] },
  { chave: 'fratura', condicao: 'fratura', usaFace: true, frases: ['fratura', 'fraturado', 'fraturada', 'quebrado', 'quebrada', 'quebrou', 'trinca', 'trincado', 'trincada', 'lascado', 'lascada', 'lascou'] },
  { chave: 'ausente', condicao: 'ausente', frases: ['ausente', 'ausentes', 'perdido', 'dente perdido', 'nao tem o dente', 'ja foi extraido', 'ja foi extraida', 'extraido', 'extraida', 'ja extraido'] },
  { chave: 'mancha_branca', condicao: 'mancha_branca', usaFace: true, frases: ['mancha branca', 'manchas brancas', 'mancha branca ativa'] },
  { chave: 'resto_radicular', condicao: 'resto_radicular', frases: ['resto radicular', 'restos radiculares', 'raiz residual', 'resto de raiz', 'so a raiz'] },
  { chave: 'mobilidade', condicao: 'mobilidade', frases: ['mobilidade', 'dente mole', 'balancando', 'esta mole', 'ta mole'] },
  { chave: 'sensibilidade', condicao: 'sensibilidade', frases: ['sensibilidade', 'sensivel', 'hipersensibilidade'] },
  { chave: 'tartaro', condicao: 'tartaro', global: true, frases: ['tartaro', 'calculo', 'calculos', 'calculo dental'] },
  { chave: 'gengivite', condicao: 'gengivite', global: true, frases: ['gengivite', 'sangramento gengival', 'gengiva inflamada', 'sangramento na gengiva', 'gengiva sangrando', 'periodontite', 'doenca periodontal'] },
  { chave: 'bruxismo', condicao: 'bruxismo', global: true, frases: ['bruxismo', 'range os dentes', 'aperta os dentes', 'desgaste por bruxismo'] },

  // ---- condição OU procedimento, conforme a intenção ----
  { chave: 'restauracao', condicao: 'restauracao', procedimento: 'restauracao', usaFace: true, frases: ['restauracao', 'restauracoes', 'restaurado', 'restaurada', 'restaurar', 'restaura', 'obturacao', 'obturado', 'obturada', 'obturar', 'resina', 'resina composta', 'amalgama', 'ionomero', 'ionomero de vidro', 'massinha'] },
  { chave: 'canal', condicao: 'canal', procedimento: 'endo', frases: ['canal', 'tratamento de canal', 'endodontia', 'endo', 'tratamento endodontico', 'tratado endodonticamente', 'pulpectomia', 'tratar o canal'] },
  { chave: 'coroa', condicao: 'coroa', procedimento: 'coroa', frases: ['coroa', 'coroas', 'protese fixa', 'capa', 'coroa de porcelana', 'coroa de ceramica', 'coroa metalocermica', 'coroa provisoria', 'provisorio', 'provisoria'] },
  { chave: 'implante', condicao: 'implante', procedimento: 'implante', frases: ['implante', 'implantes'] },
  { chave: 'selante', condicao: 'selante', procedimento: 'selante', usaFace: true, frases: ['selante', 'selantes', 'selar', 'selado', 'selada'] },
  { chave: 'extracao', condicao: 'extracao_indicada', procedimento: 'extracao', sempreIntencao: true, frases: ['extracao', 'extracoes', 'extrair', 'exodontia', 'arrancar', 'tirar o dente', 'tirar esse dente', 'tirar este dente', 'remover o dente', 'extrai', 'extraimos'] },

  // ---- procedimentos ----
  { chave: 'troca_restauracao', procedimento: 'troca_restauracao', usaFace: true, sempreIntencao: true, frases: ['trocar a restauracao', 'troca de restauracao', 'trocar restauracao', 'substituir a restauracao', 'refazer a restauracao', 'trocar a resina', 'trocar o amalgama', 'substituir o amalgama'] },
  { chave: 'retratamento_endo', procedimento: 'retratamento_endo', sempreIntencao: true, frases: ['retratamento', 'retratamento de canal', 'refazer o canal', 'retratar o canal'] },
  { chave: 'coroa_implante', procedimento: 'coroa_implante', sempreIntencao: true, frases: ['coroa sobre implante', 'protese sobre implante', 'coroa no implante'] },
  { chave: 'pino', procedimento: 'pino', sempreIntencao: true, frases: ['pino', 'nucleo', 'pino de fibra', 'nucleo metalico'] },
  { chave: 'pulpotomia', procedimento: 'pulpotomia', sempreIntencao: true, frases: ['pulpotomia'] },
  { chave: 'profilaxia', procedimento: 'profilaxia', global: true, sempreIntencao: true, frases: ['profilaxia', 'limpeza', 'polimento', 'profi'] },
  { chave: 'raspagem', procedimento: 'raspagem', global: true, sempreIntencao: true, frases: ['raspagem', 'tartarectomia', 'remover o tartaro', 'tirar o tartaro', 'raspar', 'remocao de tartaro'] },
  { chave: 'raspagem_subgengival', procedimento: 'raspagem_subgengival', global: true, sempreIntencao: true, frases: ['raspagem subgengival', 'raspagem profunda', 'curetagem', 'raspagem e alisamento radicular'] },
  { chave: 'fluor', procedimento: 'fluor', global: true, sempreIntencao: true, frases: ['fluor', 'fluoretacao', 'aplicacao de fluor', 'aplicacao topica de fluor', 'fluorterapia', 'verniz de fluor', 'verniz fluoretado'] },
  { chave: 'clareamento', procedimento: 'clareamento', global: true, sempreIntencao: true, frases: ['clareamento', 'clarear', 'clareamento caseiro', 'clareamento de consultorio', 'clareamento no consultorio', 'clareamento dental'] },
  { chave: 'radiografia', procedimento: 'radiografia', sempreIntencao: true, frases: ['radiografia', 'raio x', 'raiox', 'rx', 'periapical', 'panoramica', 'radiografia panoramica', 'radiografia periapical'] },
  { chave: 'faceta', procedimento: 'faceta', sempreIntencao: true, frases: ['faceta', 'facetas', 'lente de contato', 'lentes de contato', 'laminado', 'laminados'] },
  { chave: 'placa_bruxismo', procedimento: 'placa_bruxismo', global: true, sempreIntencao: true, frases: ['placa de bruxismo', 'placa miorrelaxante', 'placa noturna', 'placa de mordida', 'placa para bruxismo'] },
  { chave: 'protese_total', procedimento: 'protese_total', global: true, sempreIntencao: true, frases: ['protese total', 'dentadura'] },
  { chave: 'protese_parcial', procedimento: 'protese_parcial', global: true, sempreIntencao: true, frases: ['protese parcial', 'ppr', 'protese removivel', 'protese parcial removivel'] },
  { chave: 'mantenedor_espaco', procedimento: 'mantenedor_espaco', global: true, sempreIntencao: true, frases: ['mantenedor de espaco', 'mantenedor'] },
  { chave: 'frenectomia', procedimento: 'frenectomia', global: true, sempreIntencao: true, frases: ['frenectomia', 'cirurgia do freio', 'cortar o freio', 'frenulectomia'] },
  { chave: 'gengivoplastia', procedimento: 'gengivoplastia', global: true, sempreIntencao: true, frases: ['gengivoplastia', 'gengivectomia'] },
  { chave: 'ajuste_oclusal', procedimento: 'ajuste_oclusal', global: true, sempreIntencao: true, frases: ['ajuste oclusal', 'ajuste de mordida', 'ajustar a mordida', 'ajuste da mordida'] },
  { chave: 'dessensibilizacao', procedimento: 'dessensibilizacao', sempreIntencao: true, frases: ['dessensibilizante', 'dessensibilizacao', 'dessensibilizar'] },
  { chave: 'ortodontia', procedimento: 'ortodontia', global: true, sempreIntencao: true, frases: ['aparelho ortodontico', 'ortodontia', 'aparelho fixo', 'aparelho', 'alinhar os dentes', 'alinhador', 'alinhadores'] },
  { chave: 'avaliacao', procedimento: 'avaliacao', global: true, sempreIntencao: true, frases: ['consulta de avaliacao', 'reavaliacao', 'avaliacao completa'] },
];

/** Marcas de intenção de PLANO/INDICAÇÃO. */
export const INTENCAO_PLANO = [
  'vamos fazer', 'vou fazer', 'vamos', 'vou', 'indicar', 'indico', 'indicado', 'indicada', 'indicacao',
  'precisa', 'precisar', 'precisando', 'necessita', 'necessario', 'necessaria', 'tem que', 'temos que', 'teremos que',
  'planejar', 'planejo', 'plano', 'programar', 'agendar', 'marcar', 'proxima consulta', 'proxima sessao',
  'orcar', 'orcamento', 'recomendo', 'sugiro', 'sugerir', 'fazer', 'faremos', 'fara', 'sera feito', 'vai fazer',
  'vai precisar', 'devemos', 'deve', 'a fazer', 'para fazer', 'pra fazer', 'tratar', 'tratamento',
];

/** Marcas de que foi FEITO HOJE. */
export const INTENCAO_FEITO = [
  'fiz', 'fizemos', 'feito hoje', 'feita hoje', 'foi feito hoje', 'foi feita hoje', 'realizei', 'realizado hoje', 'realizada hoje',
  'realizamos', 'apliquei', 'aplicamos', 'removi', 'extrai', 'extraimos', 'coloquei', 'colocamos', 'hoje fiz', 'hoje fizemos',
  'acabei de fazer', 'terminei', 'terminamos', 'ja fiz', 'ja fizemos',
];

/** Marcas de que algo JÁ EXISTE na boca (interrompem a intenção anterior). */
export const EXISTENCIA = ['tem', 'ja tem', 'apresenta', 'antiga', 'antigo', 'existente', 'presente', 'esta', 'ta', 'possui', 'satisfatoria', 'satisfatorio'];

export const NEGACAO = ['nao', 'sem', 'nenhum', 'nenhuma', 'nega', 'ausencia de', 'nada de'];

/** Marcadores de conversa que funcionam como pausa (separam ideias quando a transcrição vem sem pontuação). */
export const PAUSAS = ['tambem', 'alem disso', 'depois', 'agora', 'outra coisa', 'entao', 'ai', 'ok', 'beleza', 'certo', 'e ai'];

export const FACES_PALAVRAS: Record<string, string> = {
  oclusal: 'O', ocluso: 'O', oclusais: 'O',
  mesial: 'M', mesio: 'M',
  distal: 'D', disto: 'D',
  vestibular: 'V', vestibulo: 'V', bucal: 'V', vestibulares: 'V',
  lingual: 'L', linguo: 'L',
  palatina: 'P', palatino: 'P', palatal: 'P', palato: 'P',
  incisal: 'I', incisais: 'I',
};

/** Abreviações de faces em minúsculo que não colidem com palavras comuns ("do", "da", "o" ficam de fora). */
export const FACES_ABREV_MINUSCULAS = new Set(['mod', 'mo', 'od', 'mov', 'odv', 'mol', 'odl', 'modv', 'modl', 'ov', 'ol', 'mi', 'di', 'mid']);

export const MATERIAIS: Record<string, 'resina' | 'amalgama' | 'ionomero' | 'porcelana'> = {
  resina: 'resina',
  amalgama: 'amalgama',
  ionomero: 'ionomero',
  porcelana: 'porcelana',
  ceramica: 'porcelana',
};

export const MARCAS_QUEIXA = ['queixa', 'reclama', 'veio porque', 'veio por', 'esta sentindo', 'sente dor', 'sentindo dor', 'dor', 'doendo', 'doi', 'incomoda', 'incomodando', 'incomodo', 'motivo da consulta'];

export const MARCAS_ANAMNESE = [
  'alergia', 'alergico', 'alergica', 'diabetes', 'diabetico', 'diabetica', 'hipertenso', 'hipertensa', 'hipertensao', 'pressao alta',
  'gravida', 'gestante', 'gestacao', 'anticoagulante', 'marcapasso', 'fumante', 'fuma', 'cardiaco', 'cardiaca', 'asma', 'asmatico',
  'toma remedio', 'medicamento', 'medicacao', 'remedio', 'cirurgia', 'hepatite', 'epilepsia', 'nega', 'amamentando', 'problema de coracao',
];

/** Sinônimos extras definidos pelo dentista: { frase, chave } */
export interface SinonimoUsuario {
  frase: string;
  chave: string;
}

export function semAcento(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function montarDicionario(extras: SinonimoUsuario[] = []): EntradaDicionario[] {
  const base = DICIONARIO_BASE.map((e) => ({ ...e, frases: [...e.frases] }));
  for (const s of extras) {
    const e = base.find((b) => b.chave === s.chave);
    const frase = semAcento(s.frase).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (e && frase && !e.frases.includes(frase)) e.frases.push(frase);
  }
  return base;
}
