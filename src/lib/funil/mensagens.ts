/**
 * Gerador de mensagens para WhatsApp: por etapa, tom e objeção.
 *
 * Princípios (testados em mensagens.test.ts):
 * - nada de pressão, urgência falsa ou "última chance";
 * - toda mensagem de acompanhamento oferece uma saída fácil ("parar");
 * - nenhuma mensagem fala de diagnóstico: só retoma o que o dentista já explicou.
 */
import type { MotivoRecusa, Tom } from '../tipos';
import type { Estagio } from './cadencia';

export type Objecao = Exclude<MotivoRecusa, 'outro'>;

export interface VariaveisMensagem {
  primeiro_nome: string;
  procedimento_simples: string;
  valor: string;
  parcelas: string;
  clinica: string;
  dentista: string;
  link?: string;
}

export const VARIAVEIS: { chave: keyof VariaveisMensagem; descricao: string }[] = [
  { chave: 'primeiro_nome', descricao: 'primeiro nome do paciente' },
  { chave: 'procedimento_simples', descricao: 'tratamento principal, em palavras simples' },
  { chave: 'valor', descricao: 'valor total' },
  { chave: 'parcelas', descricao: 'parcelamento (ex.: 10x de R$ 120,00)' },
  { chave: 'clinica', descricao: 'nome da clínica' },
  { chave: 'dentista', descricao: 'seu nome' },
  { chave: 'link', descricao: 'link do orçamento' },
];

export const ROTULO_ESTAGIO: Record<Estagio, string> = {
  envio: 'Envio do orçamento',
  d1: '1 dia depois',
  d3: '3 dias depois',
  d7: '7 dias depois',
  d14: '14 dias depois',
  d60: '60 dias depois',
  expirado: 'Orçamento vencido',
  reativacao: 'Reativação',
  revisao: 'Lembrete de revisão',
  aceito: 'Confirmação de agendamento',
};

export const ROTULO_OBJECAO: Record<Objecao, string> = {
  preco: 'Achou caro',
  medo: 'Tem medo',
  tempo: 'Sem tempo',
  vai_pensar: 'Vai pensar',
  convenio: 'Convênio',
  outro_dentista: 'Foi para outro dentista',
};

const SAUDACAO: Record<Tom, string> = {
  formal: 'Olá, {primeiro_nome}. Aqui é {dentista}, da {clinica}.',
  acolhedor: 'Oi, {primeiro_nome}! Tudo bem? Aqui é {dentista}, da {clinica}. 😊',
  descontraido: 'Oi, {primeiro_nome}! Tudo certo? {dentista} aqui, da {clinica} 🙂',
};

const SAIDA: Record<Tom, string> = {
  formal: 'Caso prefira não receber mais mensagens sobre isso, basta responder "parar".',
  acolhedor: 'Se preferir que eu não mande mais mensagens sobre isso, é só responder "parar" que eu entendo.',
  descontraido: 'Se não quiser mais mensagens sobre isso, é só responder "parar", sem problema nenhum.',
};

const DESPEDIDA: Record<Tom, string> = {
  formal: 'Atenciosamente,\n{dentista}',
  acolhedor: 'Um abraço!',
  descontraido: 'Até mais!',
};

const CORPO: Record<Estagio, string> = {
  envio:
    'Como combinamos, preparei o seu plano de tratamento com tudo explicado de um jeito simples:\n{link}\n\nQualquer dúvida é só me chamar por aqui. Se preferir não seguir agora, tudo bem também, é só me avisar.',
  d1: 'Passando só para saber se o orçamento chegou certinho e se ficou alguma dúvida sobre {procedimento_simples}. Está tudo aqui: {link}',
  d3: 'Fiquei pensando se ficou alguma dúvida sobre o tratamento. O valor total ficou em {valor} e dá para dividir em {parcelas}. Posso explicar qualquer parte com calma.',
  d7: 'Sei que a rotina é corrida. Quando quiser conversar sobre {procedimento_simples}, estou à disposição, sem compromisso.',
  d14: 'O seu orçamento continua guardado aqui: {link}\nSe ajudar, posso ajustar a forma de pagamento ou a ordem do tratamento.',
  d60: 'Faz um tempinho que conversamos sobre {procedimento_simples}. Se fizer sentido para você agora, posso rever o plano com você numa consulta rápida.',
  expirado: 'A validade do seu orçamento terminou, mas posso renovar sem problema. Se quiser, revemos juntos os valores e a forma de pagamento.',
  reativacao: 'Faz um tempo que conversamos sobre {procedimento_simples}. Se quiser retomar, posso rever o plano e as condições com você, sem compromisso.',
  revisao: 'Faz um tempo desde a sua última consulta. Que tal marcar uma revisão para ver como está tudo? Me diga o melhor dia e horário.',
  aceito: 'Que bom que vamos seguir com o tratamento! Me diga o melhor dia e horário para você e eu já reservo.',
};

const COM_SAIDA = new Set<Estagio>(['d1', 'd3', 'd7', 'd14', 'd60', 'expirado', 'reativacao', 'revisao']);

const RESPOSTA_OBJECAO: Record<Objecao, string> = {
  preco:
    'Entendo, o valor pesa mesmo. Algumas opções: dividir em {parcelas}, pagar à vista com desconto, ou começar pelo que é mais importante e deixar o resto para depois. Quer que eu monte uma dessas opções para você?',
  medo: 'É muito comum sentir receio, e é importante você me contar. A gente vai no seu ritmo, com anestesia e pausas quando precisar. Se ajudar, explico cada etapa antes de começar.',
  tempo: 'Entendo a correria. Dá para organizar o tratamento em menos sessões ou em horários que caibam na sua rotina. Quais dias e horários são melhores para você?',
  vai_pensar: 'Claro, pense com calma. Se surgir qualquer dúvida no caminho, me chama por aqui.',
  convenio: 'Posso ver com você o que o convênio cobre e o que fica de fora, para você decidir com tudo claro.',
  outro_dentista: 'Tudo bem, o importante é você se cuidar. Se precisar de algo, estamos por aqui.',
};

/** Chave usada para guardar uma mensagem personalizada pelo dentista. */
export const chaveModelo = (e: Estagio | `objecao_${Objecao}`) => e;

export function textoPadrao(alvo: { estagio: Estagio } | { objecao: Objecao }, tom: Tom): string {
  const partes = [SAUDACAO[tom]];
  if ('objecao' in alvo) partes.push(RESPOSTA_OBJECAO[alvo.objecao]);
  else {
    partes.push(CORPO[alvo.estagio]);
    if (COM_SAIDA.has(alvo.estagio)) partes.push(SAIDA[tom]);
  }
  partes.push(DESPEDIDA[tom]);
  return partes.join('\n\n');
}

export function preencher(modelo: string, v: VariaveisMensagem): string {
  return modelo
    .replace(/\{(\w+)\}/g, (m, k: string) => {
      const val = (v as unknown as Record<string, string | undefined>)[k];
      return val === undefined ? m : val;
    })
    .replace(/\n?\{link\}\n?/g, '\n') // sem link disponível: remove o espaço reservado
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Gera a mensagem final: usa a versão personalizada do dentista, se houver. */
export function gerarMensagem(
  alvo: { estagio: Estagio } | { objecao: Objecao },
  tom: Tom,
  v: VariaveisMensagem,
  personalizados: Record<string, string> = {},
): string {
  const chave = 'objecao' in alvo ? `objecao_${alvo.objecao}` : alvo.estagio;
  let modelo = personalizados[chave]?.trim() || textoPadrao(alvo, tom);
  // texto personalizado antigo sem a saída fácil: o app acrescenta
  if ('estagio' in alvo && COM_SAIDA.has(alvo.estagio) && !/(?<!\p{L})parar(?!\p{L})/iu.test(modelo)) modelo = `${modelo}\n\n${SAIDA[tom]}`;
  return preencher(modelo, v);
}

/** Palavras e expressões de pressão que nunca devem aparecer. */
export const PRESSAO = [
  'última chance',
  'ultima chance',
  'só hoje',
  'so hoje',
  'corra',
  'imperdível',
  'imperdivel',
  'não perca',
  'nao perca',
  'urgente',
  'vai perder',
  'últimas vagas',
  'ultimas vagas',
  'antes que',
  'promoção',
  'promocao',
  'agora ou nunca',
  'piorar',
  'perder o dente',
  'aproveite',
  'vagas limitadas',
  'oferta',
];

/** Palavras que a IA não pode acrescentar (só ficam se o dentista já tinha escrito). */
export const PROIBIDO_ACRESCENTAR = ['desconto', 'grátis', 'gratis', 'garantia', 'garantido', 'garantimos', 'infecção', 'infeccao', 'grave', 'risco', 'dor', 'perder', 'cura', 'definitivo'];

const palavra = (p: string) => new RegExp(`(?<!\\p{L})${p}(?!\\p{L})`, 'iu');

export function temPressao(texto: string): string | undefined {
  const t = texto.toLowerCase();
  // palavra inteira: "corra" não pode bater em "corrida"
  return PRESSAO.find((p) => palavra(p).test(t));
}

/**
 * Confere o texto reescrito pela IA local antes de aceitar:
 * não pode inventar números (preço, prazo), perder o link, tirar a saída ("parar") nem pressionar.
 */
export function validarReescrita(original: string, nova: string, manter: string[] = []): { ok: true } | { ok: false; motivo: string } {
  const t = nova.trim();
  if (t.length < 20) return { ok: false, motivo: 'a resposta veio vazia' };
  if (t.length > Math.max(700, original.length * 1.6)) return { ok: false, motivo: 'a mensagem ficou longa demais' };
  const urls = original.match(/https?:\/\/\S+/g) ?? [];
  for (const u of urls) if (!t.includes(u)) return { ok: false, motivo: 'a IA tirou o link do orçamento' };
  const semUrl = (s: string) => s.replace(/https?:\/\/\S+/g, '');
  const numsOriginal = new Set(semUrl(original).match(/\d+(?:[.,]\d+)*/g) ?? []);
  const novos = (semUrl(t).match(/\d+(?:[.,]\d+)*/g) ?? []).filter((n) => !numsOriginal.has(n));
  if (novos.length) return { ok: false, motivo: `a IA colocou números que não estavam no texto (${novos.join(', ')})` };
  if (palavra('parar').test(original) && !palavra('parar').test(t)) return { ok: false, motivo: 'a IA tirou a opção de "parar"' };
  const p = temPressao(t);
  if (p) return { ok: false, motivo: `a IA usou uma expressão de pressão ("${p}")` };
  const extra = PROIBIDO_ACRESCENTAR.find((w) => palavra(w).test(t) && !palavra(w).test(original));
  if (extra) return { ok: false, motivo: `a IA acrescentou “${extra}”, que não estava no texto` };
  const sumiu = manter.find((n) => n.trim() && original.includes(n) && !t.includes(n));
  if (sumiu) return { ok: false, motivo: `a IA tirou “${sumiu}” do texto` };
  return { ok: true };
}

export const SISTEMA_REESCREVER = (tom: Tom) =>
  `Você ajuda um dentista brasileiro a escrever mensagens de WhatsApp para pacientes.
Reescreva a mensagem do usuário em português do Brasil, com tom ${tom === 'formal' ? 'formal e respeitoso' : tom === 'descontraido' ? 'leve e descontraído' : 'acolhedor e gentil'}.
Regras obrigatórias:
- Mantenha todos os links e todos os valores exatamente como estão. Não invente preços, prazos, descontos ou promoções.
- Não pressione o paciente. Não crie urgência. Não fale de doença piorar.
- Não faça diagnóstico nem prometa resultado.
- Se a mensagem tiver a opção de responder "parar", mantenha essa opção.
- Mantenha curta (no máximo 5 frases). Responda só com a mensagem, sem explicações.`;
