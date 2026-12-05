import { ITERACOES_PADRAO, bytesAleatorios, cifrar, decifrar, deBase64, derivarChave, paraBase64 } from './crypto/cofre';
import { db } from './db/banco';
import { avisarMudanca, consultas, orcamentos, pacientes } from './db/repositorio';
import { chaveAtual } from './db/sessao';
import { z } from 'zod';
import type { Consulta, Orcamento, Paciente } from './tipos';

/**
 * Backup: um arquivo .odontovoz criptografado com uma SENHA DE BACKUP
 * (pode ser diferente do PIN). O dentista guarda onde quiser (pendrive, e-mail, nuvem).
 */
interface ConteudoBackup {
  pacientes: Paciente[];
  consultas: Consulta[];
  orcamentos: Orcamento[];
  contatos: unknown[];
  fotos: unknown[];
  meta: { chave: string; valor: unknown }[];
}

interface ArquivoBackup {
  app: 'odontovoz';
  versao: 1;
  criadoEm: string;
  sal: string;
  iteracoes: number;
  iv: string;
  dados: string;
}

const META_EXPORTAVEL = ['clinica', 'precos', 'sinonimos', 'modelos', 'cadencia', 'faq', 'correcoes'];

/** Casca do arquivo: valida antes de gastar tempo derivando a chave. */
const EsquemaArquivo = z.object({
  app: z.literal('odontovoz'),
  versao: z.literal(1),
  criadoEm: z.string(),
  sal: z.string().max(64),
  iteracoes: z.number().int().min(100_000).max(5_000_000),
  iv: z.string().max(64),
  dados: z.string(),
});
const comId = z.object({ id: z.string().min(1).max(100) }).passthrough();
const EsquemaConteudo = z.object({
  pacientes: z.array(comId.extend({ nome: z.string() })),
  consultas: z.array(comId.extend({ pacienteId: z.string() })),
  orcamentos: z.array(comId.extend({ pacienteId: z.string() })),
  contatos: z.array(comId),
  fotos: z.array(comId),
  meta: z.array(z.object({ chave: z.string(), valor: z.unknown() })),
});

export async function gerarBackup(senha: string): Promise<Blob> {
  const decif = async (t: typeof db.contatos) => {
    return Promise.all((await t.toArray()).map((l) => decifrar(chaveAtual(), l.enc)));
  };
  const conteudo: ConteudoBackup = {
    pacientes: await pacientes.todos(),
    consultas: await consultas.todos(),
    orcamentos: await orcamentos.todos(),
    contatos: await decif(db.contatos),
    fotos: await decif(db.fotos),
    meta: (await db.meta.toArray()).filter((m) => META_EXPORTAVEL.includes(m.chave)),
  };
  const sal = bytesAleatorios(16);
  const k = await derivarChave(senha, sal, ITERACOES_PADRAO);
  const c = await cifrar(k, conteudo);
  const arq: ArquivoBackup = { app: 'odontovoz', versao: 1, criadoEm: new Date().toISOString(), sal: paraBase64(sal), iteracoes: ITERACOES_PADRAO, iv: paraBase64(c.iv), dados: paraBase64(c.ct) };
  await db.meta.put({ chave: 'ultimoBackup', valor: Date.now() });
  return new Blob([JSON.stringify(arq)], { type: 'application/json' });
}

export async function restaurarBackup(arquivo: Blob, senha: string): Promise<{ pacientes: number; orcamentos: number }> {
  let arq: ArquivoBackup;
  try {
    arq = EsquemaArquivo.parse(JSON.parse(await arquivo.text()));
  } catch {
    throw new Error('Este arquivo não é um backup da Oclusia (ou do OdontoVoz).');
  }
  const k = await derivarChave(senha, deBase64(arq.sal), arq.iteracoes);
  let c: ConteudoBackup;
  try {
    c = await decifrar<ConteudoBackup>(k, { iv: deBase64(arq.iv), ct: deBase64(arq.dados).buffer as ArrayBuffer });
  } catch {
    throw new Error('Senha do backup incorreta.');
  }
  if (!EsquemaConteudo.safeParse(c).success) throw new Error('O backup está danificado ou é de uma versão incompatível.');
  for (const p of c.pacientes) await pacientes.salvar(p);
  for (const x of c.consultas) await consultas.salvar(x);
  for (const o of c.orcamentos) await orcamentos.salvar(o);
  for (const x of c.contatos as { id: string; orcamentoId?: string; pacienteId?: string; quando?: number; feito?: number }[])
    await db.contatos.put({ id: x.id, orcamentoId: x.orcamentoId, pacienteId: x.pacienteId, quando: x.quando, feito: x.feito, enc: await cifrar(chaveAtual(), x) });
  for (const x of c.fotos as { id: string; pacienteId?: string }[]) await db.fotos.put({ id: x.id, pacienteId: x.pacienteId, enc: await cifrar(chaveAtual(), x) });
  for (const m of c.meta) if (META_EXPORTAVEL.includes(m.chave)) await db.meta.put(m);
  avisarMudanca();
  return { pacientes: c.pacientes.length, orcamentos: c.orcamentos.length };
}

export async function ultimoBackup(): Promise<number | undefined> {
  return (await db.meta.get('ultimoBackup'))?.valor as number | undefined;
}

export async function apagarTudo() {
  db.close();
  await db.delete();
}

export function baixarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Pede ao navegador para não apagar os dados sozinho quando faltar espaço
 * (ou, no Safari, após dias sem uso). Retorna se o pedido foi aceito.
 */
export async function pedirArmazenamentoPersistente(): Promise<boolean | undefined> {
  try {
    if (!navigator.storage?.persist) return undefined;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return undefined;
  }
}
