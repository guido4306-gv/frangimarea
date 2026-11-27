import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

/** Stub minimale dell'ambiente Supabase: ruoli, schema auth, auth.uid(), publication realtime */
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  -- come Supabase: ogni nuovo oggetto in public nasce con tutti i permessi per i ruoli client
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`;

export const schemaSql = readFileSync(new URL('../../supabase/schema.sql', import.meta.url), 'utf8');

export async function freshDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  try {
    await db.exec('create publication supabase_realtime');
  } catch {
    /* PGlite potrebbe non supportare le publication: lo schema lo gestisce */
  }
  await db.exec(schemaSql);
  return db;
}

export type Db = Awaited<ReturnType<typeof freshDb>>;

/** Esegue `sql` come utente autenticato `uid` (ruolo authenticated + RLS attiva) */
export async function asUser<T = Record<string, unknown>>(db: Db, uid: string | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
    await tx.query('set local role authenticated');
    return (await tx.query<T>(sql, params)).rows;
  });
}

/** Esegue come superuser (per preparare scenari di test) */
export async function asAdmin<T = Record<string, unknown>>(db: Db, sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows;
}

export async function expectSqlError(p: Promise<unknown>, code: string) {
  try {
    await p;
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.includes(code)) return;
    throw new Error(`atteso ${code}, ricevuto: ${msg}`);
  }
  throw new Error(`atteso ${code}, ma la query è riuscita`);
}
