import { Pool, type QueryResultRow } from 'pg';

import { SCHEMA_SQL } from './schema.js';

/** Banco do Portal Quebec (Neon), pela variável DATABASE_URL. */
let pool: Pool | null = null;
let schemaPronto: Promise<void> | null = null;

function obterPool(): Pool {
  if (!pool) {
    const url = process.env['DATABASE_URL'];
    if (!url) throw new Error('DATABASE_URL não configurada');
    pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 });
  }
  return pool;
}

async function criarSchema(): Promise<void> {
  const cliente = await obterPool().connect();
  try {
    await cliente.query('BEGIN');
    // duas instâncias subindo juntas não podem criar as tabelas ao mesmo tempo
    await cliente.query("SELECT pg_advisory_xact_lock(hashtext('calculadora.schema'))");
    await cliente.query(SCHEMA_SQL);
    await cliente.query('COMMIT');
  } catch (e) {
    await cliente.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    cliente.release();
  }
}

/** Cria as tabelas se ainda não existirem (uma vez por instância). */
function garantirSchema(): Promise<void> {
  schemaPronto ??= criarSchema().catch((e: unknown) => {
    schemaPronto = null;
    throw e;
  });
  return schemaPronto;
}

export async function sql<T extends QueryResultRow = QueryResultRow>(
  texto: string,
  params: unknown[] = [],
): Promise<T[]> {
  await garantirSchema();
  const r = await obterPool().query<T>(texto, params);
  return r.rows;
}

export async function fecharBanco(): Promise<void> {
  await pool?.end();
  pool = null;
  schemaPronto = null;
}
