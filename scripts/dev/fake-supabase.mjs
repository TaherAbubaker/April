#!/usr/bin/env node
/**
 * Local stand-in for Supabase, for development and automated testing ONLY.
 *
 * Runs the real migrations in supabase/migrations on an in-process Postgres (PGlite) and speaks
 * just enough of GoTrue (auth) and PostgREST (data + RPC) for April to run against it. Row Level
 * Security, grants, triggers and functions are the real thing, so permission and rule bugs show up.
 *
 * NOT emulated: Realtime websockets (April falls back to polling when realtime is unavailable)
 * and Storage. Usage: node scripts/dev/fake-supabase.mjs [port]   (default 54321)
 */
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const PORT = Number(process.argv[2] ?? process.env.PORT ?? 54321);
const SECRET = "fake-supabase-dev-secret";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`
  create schema if not exists extensions;
  create schema if not exists auth;
  create role anon nologin; create role authenticated nologin;
  create table auth.users (
    id uuid primary key default gen_random_uuid(), email text unique, encrypted_password text,
    raw_user_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
await db.exec(`create extension if not exists pgcrypto schema extensions;`).catch(() => {});
await db.exec(fs.readFileSync(path.join(root, "scripts/dev/storage-stub.sql"), "utf8"));
const migDir = path.join(root, "supabase/migrations");
for (const f of fs.readdirSync(migDir).filter((n) => n.endsWith(".sql")).sort()) {
  try { await db.exec(fs.readFileSync(path.join(migDir, f), "utf8")); console.log("applied", f); }
  catch (e) { console.error("MIGRATION FAILED", f, e.message); process.exit(1); }
}

// Mirror what Supabase's platform grants: nothing implicit. Only what migrations grant explicitly counts.

// ---- serialise all DB work (PGlite is single-connection; role/claims are session state)
let chain = Promise.resolve();
const queue = (fn) => { const r = chain.then(fn, fn); chain = r.catch(() => {}); return r; };

const b64u = (b) => Buffer.from(b).toString("base64url");
const sign = (payload) => {
  const h = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const p = b64u(JSON.stringify(payload));
  const s = crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url");
  return `${h}.${p}.${s}`;
};
const verify = (token) => {
  const [h, p, s] = String(token ?? "").split(".");
  if (!s) return null;
  const ok = crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url") === s;
  if (!ok) return null;
  const payload = JSON.parse(Buffer.from(p, "base64url").toString());
  return payload.exp * 1000 > Date.now() ? payload : null;
};
const hashPw = (pw) => crypto.createHash("sha256").update(`pw:${pw}`).digest("hex");
const sessionFor = (user) => {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + 3600;
  const access_token = sign({ aud: "authenticated", role: "authenticated", sub: user.id, email: user.email, iat: now, exp });
  const refresh_token = sign({ typ: "refresh", sub: user.id, iat: now, exp: now + 86400 * 30 });
  return {
    access_token, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token,
    user: { id: user.id, aud: "authenticated", role: "authenticated", email: user.email,
      app_metadata: { provider: "email" }, user_metadata: user.raw_user_meta_data ?? {}, created_at: user.created_at },
  };
};
const publicUser = async (id) => (await db.query(`select id, email, raw_user_meta_data, created_at from auth.users where id=$1`, [id])).rows[0];

const files = new Map(); // storage bytes, keyed bucket/name (memory only)
const IDENT = /^[a-z_][a-z0-9_]*$/;
async function asRole(claims, fn) {
  return queue(async () => {
    const role = claims ? "authenticated" : "anon";
    await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${claims?.sub ?? ""}', false);`);
    try { return await fn(); }
    finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
  });
}

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
};
const readBody = (req) => new Promise((r) => { let d = ""; req.on("data", (c) => (d += c)); req.on("end", () => r(d ? JSON.parse(d) : {})); });
const pgError = (e) => ({ code: e.code ?? "XX000", message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
const pgStatus = (e) => (e.code === "42501" ? 403 : e.code === "28000" ? 401 : 400);

function whereFrom(params, values) {
  const clauses = [];
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset", "columns"].includes(k)) continue;
    if (!IDENT.test(k)) throw Object.assign(new Error(`bad column ${k}`), { code: "PGRST100" });
    const m = /^(eq|neq|gt|gte|lt|lte|is|in)\.(.*)$/.exec(v);
    if (!m) throw Object.assign(new Error(`unsupported filter ${k}=${v}`), { code: "PGRST100" });
    const [, op, val] = m;
    if (op === "is") { clauses.push(`${k} is ${val === "null" ? "null" : val === "true" ? "true" : "false"}`); continue; }
    if (op === "in") { const items = val.replace(/^\(|\)$/g, "").split(","); values.push(items); clauses.push(`${k}::text = any($${values.length}::text[])`); continue; }
    values.push(val);
    // Timestamps from the client are ISO strings; compare them as real timestamps, not as text.
    if (/^\d{4}-\d\d-\d\dT/.test(val)) {
      clauses.push(`${k} ${{ eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" }[op]} $${values.length}::timestamptz`);
      continue;
    }
    clauses.push(`${k}::text ${{ eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" }[op]} $${values.length}`);
  }
  return clauses.length ? `where ${clauses.join(" and ")}` : "";
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") return send(res, 204, undefined, { "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" });
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const claims = verify((req.headers.authorization ?? "").replace(/^Bearer /i, ""));
  const log = (s) => process.env.FAKE_SB_LOG && console.log(req.method, url.pathname + url.search, s);

  try {
    // Test-only peek into the database (never exists on real Supabase): POST /__sql {"sql": "..."}.
    if (url.pathname === "/__sql" && req.method === "POST") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const { sql } = JSON.parse(Buffer.concat(chunks).toString() || "{}");
      return send(res, 200, (await db.query(sql)).rows);
    }
    // ------------------------------------------------------------------ GoTrue
    if (url.pathname === "/auth/v1/health") return send(res, 200, { ok: true });
    if (url.pathname === "/auth/v1/signup" && req.method === "POST") {
      const { email, password, data } = await readBody(req);
      return queue(async () => {
        if ((await db.query(`select 1 from auth.users where email=$1`, [email])).rows.length)
          return send(res, 422, { code: 422, error_code: "user_already_exists", msg: "User already registered" });
        try {
          const r = await db.query(`insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1,$2,$3::jsonb) returning id, email, raw_user_meta_data, created_at`, [email, hashPw(password), JSON.stringify(data ?? {})]);
          return send(res, 200, sessionFor(r.rows[0]));
        } catch (e) {
          return send(res, 500, { code: 500, error_code: "unexpected_failure", msg: "Database error saving new user" });
        }
      });
    }
    if (url.pathname === "/auth/v1/token" && req.method === "POST") {
      const grant = url.searchParams.get("grant_type");
      const body = await readBody(req);
      return queue(async () => {
        if (grant === "password") {
          const r = (await db.query(`select id, email, raw_user_meta_data, created_at, encrypted_password from auth.users where email=$1`, [body.email])).rows[0];
          if (!r || r.encrypted_password !== hashPw(body.password)) return send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
          return send(res, 200, sessionFor(r));
        }
        if (grant === "refresh_token") {
          const p = verify(body.refresh_token);
          const u = p && (await db.query(`select id, email, raw_user_meta_data, created_at from auth.users where id=$1`, [p.sub])).rows[0];
          return u ? send(res, 200, sessionFor(u)) : send(res, 400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
        }
        return send(res, 400, { msg: "unsupported grant" });
      });
    }
    if (url.pathname === "/auth/v1/user") {
      if (!claims) return send(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
      const u = await queue(() => publicUser(claims.sub));
      return u ? send(res, 200, { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, app_metadata: {}, user_metadata: u.raw_user_meta_data, created_at: u.created_at }) : send(res, 401, { msg: "user not found" });
    }
    if (url.pathname === "/auth/v1/logout") return send(res, 204, undefined);

    // --------------------------------------------------------------- Storage (just enough for private photos)
    const storageErr = (res, status, message) => send(res, status, { statusCode: String(status), error: status === 403 ? "Unauthorized" : "Error", message });
    const rawBody = (r) => new Promise((ok) => { const chunks = []; r.on("data", (c) => chunks.push(c)); r.on("end", () => ok(Buffer.concat(chunks))); });
    const sto = /^\/storage\/v1\/object\/(?:(sign)\/)?([a-z0-9-]+)(?:\/(.+))?$/.exec(url.pathname);
    if (sto) {
      const [, signed, bucket, objPath] = sto;
      const key = (n) => `${bucket}/${decodeURIComponent(n)}`;
      if (!signed && objPath && req.method === "POST") {
        let bytes = await rawBody(req);
        let type = req.headers["content-type"] ?? "application/octet-stream";
        const boundary = /boundary=(.+)$/.exec(type)?.[1]; // supabase-js sends files as multipart/form-data
        if (boundary) {
          // The file is the part with a filename (supabase-js also sends a small cacheControl field first).
          const marker = Buffer.from(`--${boundary}`);
          let from = 0;
          for (;;) {
            const at = bytes.indexOf(marker, from);
            const next = at < 0 ? -1 : bytes.indexOf(marker, at + marker.length);
            if (at < 0 || next < 0) break;
            const part = bytes.subarray(at + marker.length + 2, next - 2); // drop CRLF either side
            const split = part.indexOf("\r\n\r\n");
            const head = part.subarray(0, split).toString("latin1");
            if (/filename=/i.test(head)) {
              type = /content-type:\s*([^\r\n]+)/i.exec(head)?.[1] ?? "image/jpeg";
              bytes = part.subarray(split + 4);
              break;
            }
            from = next;
          }
        }
        try {
          await asRole(claims, async () => db.query(`insert into storage.objects (bucket_id, name) values ($1, $2)`, [bucket, decodeURIComponent(objPath)]));
        } catch (e) {
          return e.code === "23505" ? storageErr(res, 409, "The resource already exists") : storageErr(res, 403, "new row violates row-level security policy");
        }
        files.set(key(objPath), { bytes, type });
        return send(res, 200, { Id: key(objPath), Key: key(objPath) });
      }
      if (signed === "sign" && !objPath && req.method === "POST") {
        const { paths = [] } = await readBody(req);
        const out = [];
        for (const pth of paths) {
          const ok = await asRole(claims, async () => (await db.query(`select 1 from storage.objects where bucket_id = $1 and name = $2`, [bucket, pth])).rows.length > 0);
          out.push(ok ? { error: null, path: pth, signedURL: `/object/sign/${bucket}/${pth}?token=fake` } : { error: "Object not found", path: pth, signedURL: null });
        }
        return send(res, 200, out);
      }
      if (signed === "sign" && objPath && req.method === "GET") {
        const f = files.get(key(objPath));
        if (!f) return storageErr(res, 404, "Object not found");
        res.writeHead(200, { "Content-Type": f.type, "Access-Control-Allow-Origin": "*", "Cache-Control": "private, max-age=60" });
        return res.end(f.bytes);
      }
      if (!signed && !objPath && req.method === "DELETE") {
        const { prefixes = [] } = await readBody(req);
        const gone = [];
        for (const pth of prefixes) {
          const rows = await asRole(claims, async () => (await db.query(`delete from storage.objects where bucket_id = $1 and name = $2 returning name`, [bucket, pth])).rows);
          if (rows.length) { files.delete(key(pth)); gone.push({ name: pth, bucket_id: bucket }); }
        }
        return send(res, 200, gone);
      }
    }

    // --------------------------------------------------------------- PostgREST
    const rpc = /^\/rest\/v1\/rpc\/([a-z_][a-z0-9_]*)$/.exec(url.pathname);
    if (rpc && req.method === "POST") {
      const args = await readBody(req);
      const names = Object.keys(args);
      if (!names.every((n) => IDENT.test(n))) return send(res, 400, { code: "PGRST100", message: "bad arg" });
      const call = `public.${rpc[1]}(${names.map((n, i) => `${n} => $${i + 1}`).join(", ")})`;
      try {
        const out = await asRole(claims, async () => (await db.query(`select to_json(${call}) as r`, names.map((n) => (typeof args[n] === "object" && args[n] !== null ? JSON.stringify(args[n]) : args[n])))).rows[0].r);
        log("ok");
        return send(res, 200, out ?? null);
      } catch (e) {
        log(`ERR ${e.message}`);
        return send(res, e.message.includes("function") && e.message.includes("does not exist") ? 404 : pgStatus(e), pgError(e));
      }
    }
    const tbl = /^\/rest\/v1\/([a-z_][a-z0-9_]*)$/.exec(url.pathname);
    if (tbl) {
      const table = `public.${tbl[1]}`;
      const wantsObject = (req.headers.accept ?? "").includes("application/vnd.pgrst.object+json");
      const values = [];
      try {
        if (req.method === "GET") {
          const where = whereFrom(url.searchParams, values);
          const order = url.searchParams.get("order");
          let orderSql = "";
          if (order) orderSql = "order by " + order.split(",").map((o) => { const [c, d] = o.split("."); if (!IDENT.test(c)) throw new Error("bad order"); return `${c} ${d === "desc" ? "desc" : "asc"}`; }).join(", ");
          const limit = url.searchParams.get("limit");
          const rows = await asRole(claims, async () => (await db.query(`select * from ${table} ${where} ${orderSql} ${limit ? `limit ${Number(limit)}` : ""}`, values)).rows);
          log(`${rows.length} rows`);
          if (wantsObject) return rows.length === 1 ? send(res, 200, rows[0]) : send(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${rows.length} rows`, hint: null });
          return send(res, 200, rows);
        }
        if (req.method === "PATCH") {
          const body = await readBody(req);
          const cols = Object.keys(body);
          if (!cols.length || !cols.every((c) => IDENT.test(c))) return send(res, 400, { code: "PGRST102", message: "bad body" });
          const set = cols.map((c, i) => { values.push(typeof body[c] === "object" && body[c] !== null ? JSON.stringify(body[c]) : body[c]); return `${c} = $${i + 1}`; }).join(", ");
          const where = whereFrom(url.searchParams, values);
          await asRole(claims, async () => db.query(`update ${table} set ${set} ${where}`, values));
          return send(res, 204, undefined);
        }
      } catch (e) {
        log(`ERR ${e.message}`);
        return send(res, pgStatus(e), pgError(e));
      }
    }
    log("404");
    return send(res, 404, { message: "not emulated by fake-supabase" });
  } catch (e) {
    console.error("fake-supabase internal error", e);
    return send(res, 500, { message: String(e) });
  }
});

server.listen(PORT, () => console.log(`fake-supabase listening on http://localhost:${PORT}`));
