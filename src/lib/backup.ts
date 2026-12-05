import { ITERACOES_PADRAO, bytesAleatorios, cifrar, decifrar, deBase64, derivarChave, paraBase64 } from './crypto/cofre';
import { db } from './db/banco';
import { avisarMudanca, consultas, orcamentos, pacientes } from './db/repositorio';
import { chaveAtual } from './db/sessao';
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

const META_EXPORTAVEL = ['clinica', 'precos', 'sinonimos', 'modelos', 'cadencia', 'faq'];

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
    arq = JSON.parse(await arquivo.text());
  } catch {
    throw new Error('Este arquivo não é um backup do OdontoVoz.');
  }
  if (arq.app !== 'odontovoz') throw new Error('Este arquivo não é um backup do OdontoVoz.');
  const k = await derivarChave(senha, deBase64(arq.sal), arq.iteracoes);
  let c: ConteudoBackup;
  try {
    c = await decifrar<ConteudoBackup>(k, { iv: deBase64(arq.iv), ct: deBase64(arq.dados).buffer as ArrayBuffer });
  } catch {
    throw new Error('Senha do backup incorreta.');
  }
  for (const p of c.pacientes) await pacientes.salvar(p);
  for (const x of c.consultas) await consultas.salvar(x);
  for (const o of c.orcamentos) await orcamentos.salvar(o);
  for (const x of c.contatos as { id: string; orcamentoId?: string; pacienteId?: string; quando?: number; feito?: number }[])
    await db.contatos.put({ id: x.id, orcamentoId: x.orcamentoId, pacienteId: x.pacienteId, quando: x.quando, feito: x.feito, enc: await cifrar(chaveAtual(), x) });
  for (const x of c.fotos as { id: string; pacienteId?: string }[]) await db.fotos.put({ id: x.id, pacienteId: x.pacienteId, enc: await cifrar(chaveAtual(), x) });
  for (const m of c.meta) await db.meta.put(m);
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
