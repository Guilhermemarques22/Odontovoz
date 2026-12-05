// Modelo de dados compartilhado entre o Modelo 1 (prontuário/orçamento) e o Modelo 2 (funil).

export type Face = 'O' | 'M' | 'D' | 'V' | 'L' | 'P' | 'I';
export const FACES: Face[] = ['O', 'M', 'D', 'V', 'L', 'P', 'I'];
export const NOME_FACE: Record<Face, string> = {
  O: 'oclusal',
  M: 'mesial',
  D: 'distal',
  V: 'vestibular',
  L: 'lingual',
  P: 'palatina',
  I: 'incisal',
};

/** Condições que o dentista pode relatar (achados). */
export type CondicaoKey =
  | 'carie'
  | 'restauracao'
  | 'fratura'
  | 'ausente'
  | 'canal'
  | 'coroa'
  | 'implante'
  | 'extracao_indicada'
  | 'mancha_branca'
  | 'selante'
  | 'resto_radicular'
  | 'mobilidade'
  | 'sensibilidade'
  | 'tartaro'
  | 'gengivite'
  | 'bruxismo';

export type Material = 'resina' | 'amalgama' | 'ionomero' | 'porcelana';

export interface Achado {
  id: string;
  dente?: number; // FDI
  faces: Face[];
  condicao: CondicaoKey;
  material?: Material;
  incerto: boolean;
  motivoIncerto?: string;
  trecho: string; // pedaço da fala que originou
  origem: 'parser' | 'ia' | 'manual';
}

export type Prioridade = 'alta' | 'media' | 'baixa';

export interface ItemPlano {
  id: string;
  procedimento: string; // chave do catálogo
  dente?: number;
  faces: Face[];
  prioridade: Prioridade;
  incerto: boolean;
  motivoIncerto?: string;
  trecho: string;
  origem: 'parser' | 'ia' | 'manual';
}

export interface Prontuario {
  queixa: string;
  anamnese: string;
  achados: Achado[];
  feitoHoje: ItemPlano[];
  plano: ItemPlano[];
  observacoes: string;
}

export type StatusDente =
  | 'higido'
  | 'carie'
  | 'restaurado'
  | 'ausente'
  | 'canal'
  | 'coroa'
  | 'implante'
  | 'extracao'
  | 'fratura'
  | 'selante'
  | 'mancha';

export interface EstadoDente {
  status: StatusDente;
  faces: Partial<Record<Face, 'carie' | 'restaurado' | 'selante'>>;
  planejado?: boolean;
  nota?: string;
}
export type Odontograma = Record<number, EstadoDente>;

export interface Clinica {
  nome: string;
  dentista: string;
  cro: string;
  uf: string;
  whatsapp: string; // só dígitos, com DDD
  logo?: string; // data URL pequena
  tom: Tom;
  motorTranscricao: 'whisper' | 'navegador';
  modeloWhisper: 'base' | 'small';
  validadeDias: number;
  modeloMensagemEnvio: string;
}
export type Tom = 'formal' | 'acolhedor' | 'descontraido';

export interface Paciente {
  id: string;
  nome: string;
  whatsapp: string;
  nascimento?: string; // AAAA-MM-DD
  responsavel?: string;
  convenio?: string;
  naoContatar?: boolean; // paciente disse que não tem interesse
  criadoEm: number;
}

export interface Consulta {
  id: string;
  pacienteId: string;
  data: number;
  status: 'rascunho' | 'aprovada';
  consentimentoGravacaoEm?: number;
  duracaoSeg?: number;
  motor?: 'whisper' | 'navegador' | 'digitado';
  transcricao: string;
  /** texto como saiu do transcritor, antes das correções automáticas */
  transcricaoOriginal?: string;
  /** palavras trocadas pelo app (remédios, siglas, correções do dentista), para conferir */
  correcoes?: { de: string; para: string; origem: 'minha' | 'vocabulario' }[];
  prontuario: Prontuario;
  odontograma: Odontograma;
  aprovadaEm?: number;
}

// Funil usado pelo Modelo 2; no Modelo 1 o orçamento já nasce com etapa.
export type Etapa = 'rascunho' | 'enviado' | 'conversa' | 'aceito' | 'tratamento' | 'recusado' | 'expirado';
export type MotivoRecusa = 'preco' | 'medo' | 'tempo' | 'vai_pensar' | 'outro_dentista' | 'convenio' | 'outro';

export interface ItemOrcamento {
  id: string;
  procedimento: string;
  nome: string;
  dente?: number;
  faces: Face[];
  quantidade: number;
  valorUnit: number; // em centavos
}

export interface Pagamento {
  avista: boolean;
  descontoAvistaPct: number;
  pix: boolean;
  cartao: boolean;
  parcelasCartao: number;
  boleto: boolean;
}

export interface Orcamento {
  id: string;
  pacienteId: string;
  consultaId?: string;
  etapa: Etapa;
  criadoEm: number;
  atualizadoEm: number;
  enviadoEm?: number;
  aceitoEm?: number;
  validadeDias: number;
  itens: ItemOrcamento[];
  descontoPct: number;
  pagamento: Pagamento;
  observacoes: string;
  historico: { etapa: Etapa; em: number }[];
  motivoRecusa?: MotivoRecusa;
  motivoRecusaTexto?: string;
  incluirFoto?: boolean;
}

export interface ProcedimentoPreco {
  id: string; // chave do catálogo
  nome: string;
  nomeSimples: string;
  explicacao: string;
  categoria: string;
  porDente: boolean;
  preco: number; // centavos; 0 = ainda não preenchido
}

// ---------------- Modelo 2: fechamento de orçamentos ----------------

/** Um contato feito (ou pulado) com o paciente. Guardado criptografado. */
export interface Contato {
  id: string;
  pacienteId: string;
  orcamentoId?: string;
  tipo: 'envio' | 'followup' | 'reativacao' | 'resposta';
  dia?: number; // passo da cadência (1, 3, 7, 14, 60)
  quando: number; // quando foi registrado
  feito?: number; // preenchido quando a mensagem foi enviada (não preenchido = pulado)
  mensagem?: string;
}

export interface Cadencia {
  ativa: boolean;
  dias: number[]; // ex.: [1, 3, 7, 14, 60]
}

export interface ItemFaq {
  p: string;
  r: string;
}

/** O que aparece a mais na página do paciente (v2). */
export interface PaginaPaciente {
  porQueAgora: boolean;
  faq: ItemFaq[];
}

/** Simulação de clareamento. Fica só no aparelho, criptografada. */
export interface FotoSorriso {
  id: string;
  pacienteId: string;
  orcamentoId?: string;
  criadoEm: number;
  consentimentoImagemEm: number; // paciente autorizou tirar e guardar a foto
  autorizouEnvioEm?: number; // paciente autorizou enviar a imagem para ele mesmo
  intensidade: number; // 0 a 1
  antes: string; // data URL (jpeg reduzido)
  depois: string; // data URL (jpeg com o aviso gravado)
}
