import { ITERACOES_PADRAO, bytesAleatorios, cifrar, decifrar, derivarChave, type Cifrado } from '../crypto/cofre';
import { db, type Linha } from './banco';

/**
 * Sessão: guarda a chave na memória enquanto o app está desbloqueado.
 * Bloqueia sozinho depois de um tempo sem uso.
 */

interface Cofre {
  sal: Uint8Array;
  iteracoes: number;
  verificador: Cifrado;
}

const VERIFICADOR = 'odontovoz-ok';
let chave: CryptoKey | null = null;
const ouvintes = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
export const MINUTOS_BLOQUEIO = 15;

export function chaveAtual(): CryptoKey {
  if (!chave) throw new Error('App bloqueado. Digite o PIN.');
  return chave;
}

export function estaDesbloqueado(): boolean {
  return chave !== null;
}

export function aoMudarSessao(fn: () => void): () => void {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

function avisar() {
  ouvintes.forEach((f) => f());
}

export function registrarAtividade() {
  if (!chave) return;
  clearTimeout(timer);
  timer = setTimeout(bloquear, MINUTOS_BLOQUEIO * 60_000);
}

export function bloquear() {
  chave = null;
  clearTimeout(timer);
  avisar();
}

export async function cofreExiste(): Promise<boolean> {
  return !!(await db.meta.get('cofre'));
}

/** Cria o cofre. `preparar` roda já com a chave pronta, antes de o app mostrar a tela inicial. */
export async function criarCofre(pin: string, iteracoes = ITERACOES_PADRAO, preparar?: () => Promise<void>): Promise<void> {
  const sal = bytesAleatorios(16);
  const k = await derivarChave(pin, sal, iteracoes);
  const verificador = await cifrar(k, VERIFICADOR);
  const cofre: Cofre = { sal, iteracoes, verificador };
  await db.meta.put({ chave: 'cofre', valor: cofre });
  chave = k;
  registrarAtividade();
  if (preparar) await preparar();
  avisar();
}

/** Tentativas erradas aumentam a espera (dificulta adivinhar o PIN no próprio app). */
async function esperaPorTentativas(): Promise<number> {
  const t = ((await db.meta.get('tentativas'))?.valor as { n: number; ultima: number } | undefined) ?? { n: 0, ultima: 0 };
  if (t.n < 5) return 0;
  const espera = Math.min(15 * 60_000, 30_000 * 2 ** (t.n - 5));
  return Math.max(0, t.ultima + espera - Date.now());
}

export async function segundosParaNovaTentativa(): Promise<number> {
  return Math.ceil((await esperaPorTentativas()) / 1000);
}

export async function desbloquear(pin: string): Promise<boolean> {
  if ((await esperaPorTentativas()) > 0) return false;
  const cofre = (await db.meta.get('cofre'))?.valor as Cofre | undefined;
  if (!cofre) return false;
  const k = await derivarChave(pin, cofre.sal, cofre.iteracoes);
  try {
    const v = await decifrar<string>(k, cofre.verificador);
    if (v !== VERIFICADOR) throw new Error();
  } catch {
    const t = ((await db.meta.get('tentativas'))?.valor as { n: number } | undefined) ?? { n: 0 };
    await db.meta.put({ chave: 'tentativas', valor: { n: t.n + 1, ultima: Date.now() } });
    return false;
  }
  await db.meta.delete('tentativas');
  chave = k;
  registrarAtividade();
  avisar();
  return true;
}

/** Troca o PIN: recriptografa todas as linhas com a nova chave. */
/**
 * Trava de escrita: enquanto o PIN é trocado, nenhuma gravação nova começa,
 * e a troca espera as gravações em andamento terminarem. Assim nada é salvo com a chave antiga.
 */
let trava: Promise<void> | null = null;
let emAndamento = 0;

export async function comEscrita<T>(f: () => Promise<T>): Promise<T> {
  while (trava) await trava;
  emAndamento++;
  try {
    return await f();
  } finally {
    emAndamento--;
  }
}

export async function trocarPin(pinAtual: string, novoPin: string): Promise<boolean> {
  if (trava) return false;
  let soltar!: () => void;
  trava = new Promise<void>((r) => (soltar = r));
  try {
    while (emAndamento > 0) await new Promise((r) => setTimeout(r, 10));
    return await trocarPinTravado(pinAtual, novoPin);
  } finally {
    trava = null;
    soltar();
  }
}

async function trocarPinTravado(pinAtual: string, novoPin: string): Promise<boolean> {
  const cofre = (await db.meta.get('cofre'))?.valor as Cofre | undefined;
  if (!cofre) return false;
  const antiga = await derivarChave(pinAtual, cofre.sal, cofre.iteracoes);
  try {
    await decifrar(antiga, cofre.verificador);
  } catch {
    return false;
  }
  const sal = bytesAleatorios(16);
  const nova = await derivarChave(novoPin, sal, cofre.iteracoes);
  const tabelas = [db.pacientes, db.consultas, db.orcamentos, db.contatos, db.fotos];
  // a criptografia acontece FORA da transação (o IndexedDB fecha transações que esperam outras promessas)
  const recifradas: { t: (typeof tabelas)[number]; linhas: Linha[] }[] = [];
  for (const t of tabelas) {
    const linhas = await t.toArray();
    for (const l of linhas) l.enc = await cifrar(nova, await decifrar(antiga, l.enc));
    recifradas.push({ t, linhas });
  }
  const verificador = await cifrar(nova, VERIFICADOR);
  await db.transaction('rw', [db.meta, ...tabelas], async () => {
    for (const { t, linhas } of recifradas) await t.bulkPut(linhas);
    await db.meta.put({ chave: 'cofre', valor: { sal, iteracoes: cofre.iteracoes, verificador } });
  });
  chave = nova;
  return true;
}
