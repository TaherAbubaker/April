/**
 * Test harness: a real Postgres (PGlite) with just enough of Supabase's `auth` schema and roles,
 * running the real migrations. Deliberately grants NOTHING implicitly, so a missing GRANT fails
 * here exactly as it would on a fresh Supabase project.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migDir = path.join(root, "supabase/migrations");
export const migrations = fs.readdirSync(migDir).filter((n) => n.endsWith(".sql")).sort();

export async function createDb({ upTo } = {}) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create schema if not exists extensions;
    create schema if not exists auth;
    create role anon nologin; create role authenticated nologin;
    create table auth.users (
      id uuid primary key default gen_random_uuid(), email text,
      raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  await db.exec(`create extension if not exists pgcrypto schema extensions;`).catch(() => {});
  await db.exec(fs.readFileSync(path.join(root, "scripts/dev/storage-stub.sql"), "utf8"));
  for (const f of migrations) {
    if (upTo && f > upTo) break;
    await applyMigration(db, f);
  }
  return db;
}

export async function applyMigration(db, file) {
  await db.exec(fs.readFileSync(path.join(migDir, file), "utf8"));
}

export function helpers(db) {
  const as = async (uid, fn) => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
    try { return await fn(); }
    finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
  };
  const anon = async (fn) => {
    await db.exec(`set role anon; select set_config('request.jwt.claim.sub', '', false);`);
    try { return await fn(); } finally { await db.exec(`reset role;`); }
  };
  const signup = async (email, name, code = "") =>
    (await db.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id`,
      [email, JSON.stringify({ display_name: name, invite_code: code })])).rows[0].id;
  const rpc = (uid, fn, ...args) =>
    as(uid, async () => (await db.query(`select to_json(public.${fn}(${args.map((_, i) => `$${i + 1}`).join(",")})) as r`, args)).rows[0].r);
  const actors = async (uid) => as(uid, async () => (await db.query(`select * from public.room_actors order by kind, user_id`)).rows);
  return { as, anon, signup, rpc, actors };
}
