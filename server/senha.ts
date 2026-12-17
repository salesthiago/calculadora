/** Mesmo formato de hash do Portal Quebec (server/senha.ts do quebec-dp). */
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (
  senha: string,
  salt: Buffer,
  tamanho: number,
  opcoes: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

// scrypt: lento de propósito (dificulta força bruta se o banco vazar)
const N = 16384;
const R = 8;
const P = 1;
const TAMANHO = 64;
const MAXMEM = 64 * 1024 * 1024;

/** Gera o hash no formato scrypt$N$r$p$salt$hash (base64). */
export async function hashSenha(senha: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(senha, salt, TAMANHO, { N, r: R, p: P, maxmem: MAXMEM });
  return ['scrypt', N, R, P, salt.toString('base64'), hash.toString('base64')].join('$');
}

export async function conferirSenha(senha: string, armazenado: string): Promise<boolean> {
  const partes = armazenado.split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, hashB64] = partes;
  const esperado = Buffer.from(hashB64, 'base64');
  const calculado = await scryptAsync(senha, Buffer.from(saltB64, 'base64'), esperado.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: MAXMEM,
  });
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

/** Hash usado quando o login não existe, para o tempo de resposta não denunciar isso. */
let hashFalso: Promise<string> | null = null;
export function hashParaLoginInexistente(): Promise<string> {
  hashFalso ??= hashSenha(randomBytes(12).toString('base64'));
  return hashFalso;
}

export function novoToken(): string {
  return randomBytes(32).toString('base64url');
}

export function sha256(texto: string): string {
  return createHash('sha256').update(texto).digest('hex');
}
