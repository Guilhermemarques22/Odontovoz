import type { Table } from 'dexie';
import { cifrar, decifrar } from '../crypto/cofre';
import type { Cadencia, Clinica, Consulta, Contato, FotoSorriso, Orcamento, Paciente, PaginaPaciente, ProcedimentoPreco } from '../tipos';
import { tabelaInicial } from '../catalogo';
import type { SinonimoUsuario } from '../parser/dicionario';
import type { MinhaCorrecao } from '../transcricao/correcoes';
import { db, type Linha } from './banco';
import { chaveAtual, comEscrita } from './sessao';

// avisa as telas quando algo muda (para recarregar)
const ouvintesDados = new Set<() => void>();
export function aoMudarDados(fn: () => void): () => void {
  ouvintesDados.add(fn);
  return () => ouvintesDados.delete(fn);
}
export function avisarMudanca() {
  ouvintesDados.forEach((f) => f());
}

/**
 * Repositório genérico: grava só os campos de índice em claro (ids, datas, etapa)
 * e todo o resto criptografado com a chave do PIN.
 */
function repo<T extends { id: string }>(tabela: () => Table<Linha, string>, indices: (keyof T)[]) {
  async function selar(obj: T): Promise<Linha> {
    const linha: Linha = { id: obj.id, enc: await cifrar(chaveAtual(), obj) };
    for (const k of indices) if (obj[k] !== undefined) linha[k as string] = obj[k];
    return linha;
  }
  async function abrir(l: Linha): Promise<T> {
    return decifrar<T>(chaveAtual(), l.enc);
  }
  return {
    async salvar(obj: T): Promise<T> {
      await comEscrita(async () => tabela().put(await selar(obj)));
      avisarMudanca();
      return obj;
    },
    async obter(id: string): Promise<T | undefined> {
      const l = await tabela().get(id);
      return l ? abrir(l) : undefined;
    },
    async todos(): Promise<T[]> {
      const ls = await tabela().toArray();
      return Promise.all(ls.map(abrir));
    },
    async onde(indice: string, valor: string | number): Promise<T[]> {
      const ls = await tabela().where(indice).equals(valor).toArray();
      return Promise.all(ls.map(abrir));
    },
    async excluir(id: string) {
      await comEscrita(() => tabela().delete(id));
      avisarMudanca();
    },
    async contar() {
      return tabela().count();
    },
  };
}

export const pacientes = repo<Paciente>(() => db.pacientes, ['criadoEm']);
export const consultas = repo<Consulta>(() => db.consultas, ['pacienteId', 'data', 'status']);
export const orcamentos = repo<Orcamento>(() => db.orcamentos, ['pacienteId', 'consultaId', 'etapa', 'criadoEm', 'atualizadoEm']);
export const contatos = repo<Contato>(() => db.contatos, ['orcamentoId', 'pacienteId', 'quando', 'feito']);
export const fotos = repo<FotoSorriso>(() => db.fotos, ['pacienteId']);

// ---- configurações (não sensíveis, em claro) ----
async function lerMeta<T>(chave: string, padrao: T): Promise<T> {
  const m = await db.meta.get(chave);
  return (m?.valor as T) ?? padrao;
}
async function gravarMeta<T>(chave: string, valor: T) {
  await db.meta.put({ chave, valor });
  avisarMudanca();
}

export const MENSAGEM_ENVIO_PADRAO =
  'Olá, {primeiro_nome}! Tudo bem? Aqui é {dentista}, da {clinica}. 😊\n\nComo combinamos, preparei o seu plano de tratamento com tudo explicado de um jeito simples:\n{link}\n\nQualquer dúvida é só me chamar por aqui. Se preferir não seguir agora, tudo bem também, é só me avisar.';

export const CADENCIA_PADRAO: Cadencia = { ativa: true, dias: [1, 3, 7, 14, 60] };

export const PAGINA_PACIENTE_PADRAO: PaginaPaciente = {
  porQueAgora: true,
  faq: [
    { p: 'Vai doer?', r: 'Usamos anestesia sempre que precisa e vamos no seu ritmo. Se sentir qualquer desconforto, é só levantar a mão que a gente para.' },
    { p: 'Posso fazer o tratamento por partes?', r: 'Pode, sim. Combinamos juntos a ordem, começando pelo que é mais importante para a sua saúde.' },
    { p: 'Quanto tempo leva?', r: 'Depende do tratamento. Na consulta explicamos quantas sessões são e marcamos nos horários que funcionam para você.' },
    { p: 'O valor pode mudar?', r: 'O orçamento vale até a data indicada. Ele pode precisar de ajuste se, durante o tratamento, aparecer algo que não dava para ver antes. Nesse caso, conversamos antes de qualquer mudança.' },
  ],
};

export const clinicaPadrao = (): Clinica => ({
  nome: '',
  dentista: '',
  cro: '',
  uf: '',
  whatsapp: '',
  tom: 'acolhedor',
  motorTranscricao: 'whisper',
  modeloWhisper: 'base',
  validadeDias: 15,
  modeloMensagemEnvio: MENSAGEM_ENVIO_PADRAO,
});

export const config = {
  clinica: () => lerMeta<Clinica | null>('clinica', null),
  salvarClinica: (c: Clinica) => gravarMeta('clinica', c),
  precos: async () => {
    const salvos = await lerMeta<ProcedimentoPreco[] | null>('precos', null);
    if (!salvos) return tabelaInicial();
    // procedimentos novos do catálogo entram sem apagar os preços já preenchidos
    const ids = new Set(salvos.map((s) => s.id));
    return [...salvos, ...tabelaInicial().filter((t) => !ids.has(t.id))];
  },
  salvarPrecos: (p: ProcedimentoPreco[]) => gravarMeta('precos', p),
  cadencia: () => lerMeta<Cadencia>('cadencia', CADENCIA_PADRAO),
  salvarCadencia: (c: Cadencia) => gravarMeta('cadencia', c),
  /** Mensagens personalizadas pelo dentista (chave = etapa da mensagem). */
  modelos: () => lerMeta<Record<string, string>>('modelos', {}),
  salvarModelos: (m: Record<string, string>) => gravarMeta('modelos', m),
  paginaPaciente: () => lerMeta<PaginaPaciente>('faq', PAGINA_PACIENTE_PADRAO),
  salvarPaginaPaciente: (p: PaginaPaciente) => gravarMeta('faq', p),
  sinonimos: () => lerMeta<SinonimoUsuario[]>('sinonimos', []),
  salvarSinonimos: (s: SinonimoUsuario[]) => gravarMeta('sinonimos', s),
  /** "Minhas correções" da transcrição: quando ouvir X, escrever Y */
  correcoes: () => lerMeta<MinhaCorrecao[]>('correcoes', []),
  salvarCorrecoes: (c: MinhaCorrecao[]) => gravarMeta('correcoes', c),
};
