/**
 * Criptografia local com Web Crypto (nativo do navegador).
 * A chave é derivada do PIN com PBKDF2-SHA256 e usada em AES-GCM 256.
 * A chave nunca é gravada: fica só na memória enquanto o app está desbloqueado.
 */

export const ITERACOES_PADRAO = 600_000;

export interface Cifrado {
  iv: Uint8Array;
  ct: ArrayBuffer;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export function bytesAleatorios(n: number): Uint8Array {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

export async function derivarChave(segredo: string, sal: Uint8Array, iteracoes = ITERACOES_PADRAO): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(segredo), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal as BufferSource, iterations: iteracoes },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function cifrar(chave: CryptoKey, dados: unknown): Promise<Cifrado> {
  const iv = bytesAleatorios(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, chave, enc.encode(JSON.stringify(dados)));
  return { iv, ct };
}

export async function decifrar<T>(chave: CryptoKey, c: Cifrado): Promise<T> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: c.iv as BufferSource }, chave, c.ct);
  return JSON.parse(dec.decode(pt)) as T;
}

export function paraBase64(b: ArrayBuffer | Uint8Array): string {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

export function deBase64(s: string): Uint8Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

/** Valida o formato do PIN/senha: 4 a 6 números, ou uma senha com 8+ caracteres. */
export function pinValido(pin: string): boolean {
  return /^\d{4,6}$/.test(pin) || pin.length >= 8;
}
