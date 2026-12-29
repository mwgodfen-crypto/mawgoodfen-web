// node scripts/local/server.mjs: stands in for Supabase Auth, PostgREST, Storage and Realtime over the local database.
// Every query runs the project's real SQL as the signed-in role, so row level security applies.
// Emailed and texted codes are never sent: read them at GET /local/codes?to=<address>.
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import pg from 'pg';
import { WebSocketServer } from 'ws';
import { apiPort, config, database, host, local } from './config.mjs';

pg.types.setTypeParser(20, Number);
const pool = new pg.Pool({ ...database, max: 20, options: '-c search_path=public,extensions' });
pool.on('error', () => {});
const files = join(local, 'files');
const fail = (status, code, message = code) => Object.assign(new Error(message), { status, api: { code, error_code: code, message, msg: message } });
const ident = (value) => { if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw fail(400, 'PGRST100', 'bad identifier'); return `"${value}"`; };

async function as(claims, work) {
  const db = await pool.connect();
  try {
    await db.query('begin');
    if (claims) {
      const role = claims.role === 'authenticated' ? 'authenticated' : claims.role === 'service_role' ? 'service_role' : 'anon';
      await db.query("select set_config('request.jwt.claims',$1,true),set_config('request.jwt.claim.sub',$2,true),set_config('request.jwt.claim.role',$3,true)", [JSON.stringify(claims), claims.sub ?? '', role]);
      await db.query(`set local role ${role}`);
    }
    const out = await work(db);
    await db.query('commit');
    return out;
  } catch (error) {
    await db.query('rollback').catch(() => {});
    throw error;
  } finally { db.release(); }
}
const admin = (text, values) => as(null, async (db) => (await db.query(text, values)).rows);
const service = { role: 'service_role' };

// ---- Database functions and tables
const signatures = new Map();
async function rpc(name, args, claims) {
  if (!signatures.has(name)) {
    signatures.set(name, await admin(`select proretset as set, prorettype='void'::regtype as void, p.prorettype='record'::regtype as record, pronargs, pronargdefaults,
      (select json_object_agg(n,format_type(t,null)) from unnest(proargnames[1:pronargs],proargtypes::oid[]) x(n,t)) as args,
      (select json_agg(n) from unnest(proargnames[1:pronargs-pronargdefaults]) n) as needed
      from pg_proc p where pronamespace='public'::regnamespace and proname=$1`, [name]));
  }
  const keys = Object.keys(args);
  const fn = signatures.get(name).find((f) => keys.every((k) => k in (f.args ?? {})) && (f.needed ?? []).every((k) => keys.includes(k)));
  if (!fn) throw fail(404, 'PGRST202', `Could not find the function public.${name}`);
  const values = keys.map((k) => { const v = args[k]; return v !== null && /^jsonb?$/.test(fn.args[k]) ? JSON.stringify(v) : v; });
  const call = `public.${ident(name)}(${keys.map((k, i) => `${ident(k)} => $${i + 1}::${fn.args[k]}`).join(',')})`;
  return as(claims, async (db) => {
    if (fn.void) { await db.query(`select ${call}`, values); return null; }
    const { rows } = await db.query(fn.set ? `select coalesce(json_agg(r),'[]') v from ${call} r` : `select to_json(r) v from ${call} r`, values);
    return rows[0]?.v ?? null;
  });
}
async function table(name, query, claims) {
  const values = [];
  const columns = (text, from) => {
    const parts = text.split(/,(?![^(]*\))/);
    return parts.map((part) => {
      const embed = /^(\w+)\((.*)\)$/.exec(part);
      if (!embed) return part === '*' ? '*' : ident(part);
      const [, rel, inner] = embed;
      const many = rel !== 'store_verifications';
      const body = `select ${columns(inner, rel)} from public.${ident(rel)} where store_id=${ident(from)}.id`;
      return many ? `(select coalesce(json_agg(x),'[]') from (${body}) x) as ${ident(rel)}` : `(select row_to_json(x) from (${body}) x) as ${ident(rel)}`;
    }).join(',');
  };
  const where = [];
  for (const [key, value] of query) {
    if (['select', 'order', 'limit', 'offset'].includes(key)) continue;
    const eq = /^eq\.(.*)$/.exec(value);
    if (!eq) throw fail(400, 'PGRST100', 'unsupported filter');
    values.push(eq[1]);
    where.push(`${ident(key)}=$${values.length}`);
  }
  const order = query.get('order')?.split(',').map((o) => { const [c, d] = o.split('.'); return `${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}`; }).join(',');
  const text = `select ${columns(query.get('select') || '*', name)} from public.${ident(name)}${where.length ? ` where ${where.join(' and ')}` : ''}${order ? ` order by ${order}` : ''}`;
  return as(claims, async (db) => (await db.query(`select coalesce(json_agg(r),'[]') v from (${text}) r`, values)).rows[0].v);
}

// ---- Auth
const b64 = (value) => Buffer.from(value).toString('base64url');
const seal = (claims) => { const body = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify(claims))}`; return `${body}.${createHmac('sha256', config.jwt).update(body).digest('base64url')}`; };
function open(token) {
  try {
    const [head, body, signature] = token.split('.');
    const expected = createHmac('sha256', config.jwt).update(`${head}.${body}`).digest();
    const given = Buffer.from(signature, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const claims = JSON.parse(Buffer.from(body, 'base64url'));
    return claims.exp > Date.now() / 1000 ? claims : null;
  } catch { return null; }
}
const hash = (password) => createHash('sha256').update(`local:${password}`).digest('hex');
const userSelect = `select u.*, coalesce((select json_agg(json_build_object('id',f.id,'factor_type',f.factor_type,'status',f.status,'friendly_name',s.name,'created_at',f.created_at,'updated_at',f.updated_at)) from auth.mfa_factors f left join local_dev.factor_secrets s on s.id=f.id where f.user_id=u.id),'[]') factors from auth.users u`;
const find = async (column, value) => (await admin(`${userSelect} where ${column}=$1`, [value]))[0];
const publicUser = (u) => ({
  id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email ?? '', phone: (u.phone ?? '').replace(/^\+/, ''), created_at: u.created_at, last_sign_in_at: u.last_sign_in_at,
  email_confirmed_at: u.email_confirmed_at, phone_confirmed_at: u.phone_confirmed_at, app_metadata: u.raw_app_meta_data, user_metadata: u.raw_user_meta_data, factors: u.factors,
  identities: (u.raw_app_meta_data?.providers ?? ['email']).map((provider) => ({ id: u.id, identity_id: u.id, user_id: u.id, provider, identity_data: { email: u.email, sub: u.id } })),
});
async function tokens(userId, method, sid = null, aal = 'aal1') {
  const now = Math.floor(Date.now() / 1000);
  if (sid) await admin('update auth.sessions set aal=$2, updated_at=now() where id=$1', [sid, aal]);
  else {
    sid = randomUUID();
    await admin("insert into auth.sessions(id,user_id,aal,user_agent) values($1,$2,$3,'Local browser')", [sid, userId, aal]);
    await admin('update auth.users set last_sign_in_at=now() where id=$1', [userId]);
  }
  const user = publicUser(await find('u.id', userId));
  const access = seal({ sub: userId, role: 'authenticated', aud: 'authenticated', email: user.email, phone: user.phone, aal, session_id: sid, amr: [{ method, timestamp: now }], app_metadata: user.app_metadata, user_metadata: user.user_metadata, iat: now, exp: now + 3600 });
  return { access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: sid, user };
}
const codes = new Map(); // "kind:address" -> { code, at }
const links = new Map(); // one-time link or PKCE code -> { user, type }
const hashes = new Map(); // token_hash -> { kind, to, code }
const outbox = [];
const pending = new Map(); // user -> { email | phone }
function issue(kind, to, extra = {}) {
  // As long as the real ones: 8 digits by email, 6 by text message.
  const digits = kind === 'sms' || kind === 'phone_change' ? 6 : 8;
  const code = String(randomInt(0, 10 ** digits)).padStart(digits, '0');
  codes.set(`${kind}:${to}`, { code, at: Date.now() });
  // What the link in the email carries. It stands for the same code, so using one uses up the other.
  const token_hash = randomBytes(28).toString('hex');
  hashes.set(token_hash, { kind, to, code });
  outbox.push({ to, kind, code, token_hash, at: new Date().toISOString(), ...extra });
  if (outbox.length > 200) outbox.shift();
}
function redeem(kind, to, code) {
  const key = `${kind}:${to}`;
  const found = codes.get(key);
  if (!found || found.code !== code || Date.now() - found.at > 3_600_000) throw fail(403, 'otp_expired', 'Token has expired or is invalid');
  codes.delete(key);
}
const base32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function totp(secret, at = Date.now()) {
  const bits = [...secret].map((c) => base32.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const mac = createHmac('sha1', key).update(counter).digest();
  const o = mac[19] & 15;
  return String((mac.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
const strong = (password) => { if (typeof password !== 'string' || password.length < 10) throw fail(422, 'weak_password'); };

async function auth(path, method, query, body, claims) {
  const user = claims && (await find('u.id', claims.sub));
  const live = claims && (await admin('select 1 from auth.sessions where id=$1', [claims.session_id])).length > 0;
  const need = () => { if (!user) throw fail(401, 'no_authorization'); if (!live) throw fail(403, 'session_not_found'); };
  if (path === 'settings') return { external: { email: true, phone: true, google: true, apple: false }, disable_signup: false };
  if (path === '.well-known/jwks.json') return { keys: [] };
  if (path === 'token') {
    const grant = query.get('grant_type');
    if (grant === 'refresh_token') {
      const [row] = await admin('select user_id, aal from auth.sessions where id=$1', [/^[0-9a-f-]{36}$/.test(body.refresh_token) ? body.refresh_token : null]);
      if (!row) throw fail(400, 'refresh_token_not_found');
      return tokens(row.user_id, 'token_refresh', body.refresh_token, row.aal);
    }
    if (grant === 'pkce') {
      const link = links.get(body.auth_code);
      links.delete(body.auth_code);
      if (!link) throw fail(404, 'flow_state_not_found');
      return tokens(link.user, link.type);
    }
    const found = await find('lower(u.email)', String(body.email ?? '').toLowerCase());
    if (!found?.encrypted_password || found.encrypted_password !== hash(body.password ?? '')) throw fail(400, 'invalid_credentials', 'Invalid login credentials');
    if (!found.email_confirmed_at) throw fail(400, 'email_not_confirmed', 'Email not confirmed');
    const [{ verdict }] = await admin('select public.require_email_code($1::jsonb) verdict', [JSON.stringify({ authentication_method: 'password', user_id: found.id })]);
    if (verdict?.error) throw fail(verdict.error.http_code, 'hook_error', verdict.error.message);
    return tokens(found.id, 'password');
  }
  if (path === 'signup') {
    strong(body.password);
    const email = String(body.email).toLowerCase();
    let found = await find('lower(u.email)', email);
    if (!found) {
      await admin(`insert into auth.users(id,email,encrypted_password,raw_user_meta_data,raw_app_meta_data) values($1,$2,$3,$4,'{"provider":"email","providers":["email"]}')`, [randomUUID(), email, hash(body.password), JSON.stringify(body.data ?? {})]);
      found = await find('u.email', email);
    } else if (found.email_confirmed_at) return { ...publicUser(found), id: randomUUID(), identities: [] }; // as hosted: does not reveal the account
    issue('signup', email);
    return publicUser(found);
  }
  if (path === 'otp') {
    if (body.email) {
      const found = await find('lower(u.email)', body.email.toLowerCase());
      if (!found) { if (body.create_user === false) throw fail(422, 'otp_disabled', 'Signups not allowed for otp'); throw fail(400, 'validation_failed'); }
      issue('email', body.email.toLowerCase());
    } else issue('sms', body.phone);
    return {};
  }
  if (path === 'resend') { issue(body.type === 'signup' ? 'signup' : body.type, (body.email ?? body.phone).toLowerCase()); return {}; }
  if (path === 'recover') {
    const found = await find('lower(u.email)', String(body.email).toLowerCase());
    if (found) {
      const token = randomBytes(24).toString('hex');
      links.set(token, { user: found.id, type: 'recovery' });
      issue('recovery', found.email, { link: `http://${host}:${apiPort}/auth/v1/verify?token=${token}&type=recovery&redirect_to=${encodeURIComponent(query.get('redirect_to') ?? '')}` });
    }
    return {};
  }
  if (path === 'verify' && method === 'GET') {
    const link = links.get(query.get('token'));
    links.delete(query.get('token'));
    const back = new URL(query.get('redirect_to'));
    if (!/^(localhost|127\.0\.0\.1)$/.test(back.hostname)) throw fail(400, 'validation_failed');
    if (!link) { back.searchParams.set('error', 'access_denied'); back.searchParams.set('error_code', 'otp_expired'); }
    else { const code = randomUUID(); links.set(code, link); back.searchParams.set('code', code); }
    return { redirect: back.href };
  }
  if (path === 'authorize') {
    const back = new URL(query.get('redirect_to'));
    if (!/^(localhost|127\.0\.0\.1)$/.test(back.hostname)) throw fail(400, 'validation_failed');
    const email = 'google.person@example.test';
    let found = await find('u.email', email);
    if (!found) {
      await admin(`insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data) values($1,$2,now(),'{"full_name":"Google Person"}','{"provider":"google","providers":["google"]}')`, [randomUUID(), email]);
      found = await find('u.email', email);
    }
    const code = randomUUID();
    links.set(code, { user: found.id, type: 'oauth' });
    back.searchParams.set('code', code);
    return { redirect: back.href };
  }
  if (path === 'verify') {
    if (body.token_hash) {
      const found = hashes.get(body.token_hash);
      if (!found || (found.kind === 'recovery') !== (body.type === 'recovery')) throw fail(403, 'otp_expired', 'Email link is invalid or has expired');
      Object.assign(body, { type: found.kind, email: found.to, token: found.code });
    }
    const to = (body.email ?? body.phone ?? '').toLowerCase();
    if (['email_change', 'phone_change'].includes(body.type)) {
      redeem(body.type, to, body.token);
      // As in Supabase, the code itself says whose change this is; no session is sent with it.
      const known = (await find('lower(u.email)', to))?.id;
      const owner = [...pending].find(([id, wanted]) => id === known || wanted.email === to || wanted.phone === to)?.[0];
      if (!owner) throw fail(403, 'otp_expired');
      const change = pending.get(owner);
      if (body.type === 'phone_change') await admin('update auth.users set phone=$2, phone_confirmed_at=now() where id=$1', [owner, to]);
      else {
        change.confirmed = [...(change.confirmed ?? []), to];
        // Both addresses confirm, like the project's setting.
        if (change.confirmed.length < 2) return { msg: 'Confirmation link accepted. Please proceed to confirm link sent to the other email' };
        await admin('update auth.users set email=$2, email_confirmed_at=now() where id=$1', [owner, change.email]);
      }
      pending.delete(owner);
      return tokens(owner, 'otp');
    }
    redeem(body.type, to, body.token);
    if (body.type === 'sms') {
      let found = await find('u.phone', to);
      if (!found) {
        await admin(`insert into auth.users(id,phone,phone_confirmed_at,raw_app_meta_data) values($1,$2,now(),'{"provider":"phone","providers":["phone"]}')`, [randomUUID(), to]);
        found = await find('u.phone', to);
      }
      return tokens(found.id, 'otp');
    }
    const found = await find('lower(u.email)', to);
    if (!found.email_confirmed_at) await admin('update auth.users set email_confirmed_at=now() where id=$1', [found.id]);
    return tokens(found.id, 'otp');
  }
  need();
  if (path === 'user') {
    if (method === 'PUT') {
      if (body.password !== undefined) {
        strong(body.password);
        if (hash(body.password) === user.encrypted_password) throw fail(422, 'same_password');
        if (body.nonce !== undefined) redeem('reauthentication', user.email ?? user.phone, body.nonce);
        else if (Date.now() - new Date(user.last_sign_in_at) > 86_400_000) throw fail(400, 'reauthentication_needed');
        await admin('update auth.users set encrypted_password=$2 where id=$1', [user.id, hash(body.password)]);
      }
      if (body.data) await admin('update auth.users set raw_user_meta_data=raw_user_meta_data||$2 where id=$1', [user.id, JSON.stringify(body.data)]);
      if (body.email) {
        if (await find('lower(u.email)', body.email.toLowerCase())) throw fail(422, 'email_exists');
        pending.set(user.id, { email: body.email.toLowerCase() });
        issue('email_change', user.email); issue('email_change', body.email.toLowerCase());
      }
      if (body.phone) {
        if (await find('u.phone', body.phone)) throw fail(422, 'phone_exists');
        pending.set(user.id, { phone: body.phone });
        issue('phone_change', body.phone);
      }
      return publicUser(await find('u.id', user.id));
    }
    return publicUser(user);
  }
  if (path === 'reauthenticate') { issue('reauthentication', user.email ?? user.phone); return {}; }
  if (path === 'logout') {
    const scope = query.get('scope');
    await admin(scope === 'global' ? 'delete from auth.sessions where user_id=$2 or id=$1' : scope === 'others' ? 'delete from auth.sessions where user_id=$2 and id<>$1' : 'delete from auth.sessions where id=$1 and user_id=$2', [claims.session_id, user.id]);
    return null;
  }
  const factor = /^factors(?:\/([0-9a-f-]{36})(?:\/(challenge|verify))?)?$/.exec(path);
  if (factor) {
    const [, id, step] = factor;
    if (!id) {
      const secret = [...randomBytes(32)].map((b) => base32[b & 31]).join('');
      const [row] = await admin("insert into auth.mfa_factors(user_id,factor_type,status) values($1,'totp','unverified') returning id", [user.id]);
      await admin('insert into local_dev.factor_secrets values($1,$2,$3)', [row.id, secret, body.friendly_name]);
      const cells = [...createHash('sha256').update(secret).digest()].flatMap((b, y) => [...Array(8)].map((_, x) => (b >> x) & 1 ? `<path d="M${x} ${y}h1v1h-1z"/>` : '')).join('');
      return { id: row.id, type: 'totp', friendly_name: body.friendly_name, totp: { qr_code: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="#fff" d="M0 0h32v32H0z"/><g>${cells}</g></svg>`, secret, uri: `otpauth://totp/local?secret=${secret}` } };
    }
    if (step === 'challenge') return { id: randomUUID(), type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 };
    const [row] = await admin('select f.id, f.status, s.secret from auth.mfa_factors f join local_dev.factor_secrets s on s.id=f.id where f.id=$1 and f.user_id=$2', [id, user.id]);
    if (!row) throw fail(404, 'mfa_factor_not_found');
    if (step === 'verify') {
      if (![0, -30_000, 30_000].some((d) => totp(row.secret, Date.now() + d) === body.code)) throw fail(422, 'mfa_verification_failed', 'Invalid TOTP code entered');
      await admin("update auth.mfa_factors set status='verified', updated_at=now() where id=$1", [id]);
      return tokens(user.id, 'totp', claims.session_id, 'aal2');
    }
    if (row.status === 'verified' && claims.aal !== 'aal2') throw fail(422, 'insufficient_aal');
    await admin('delete from auth.mfa_factors where id=$1', [id]);
    return { id };
  }
  throw fail(404, 'not_found');
}

// ---- Storage
const inBucket = (bucket, name) => { const path = join(files, bucket, name); if (!path.startsWith(join(files, bucket))) throw fail(400, 'InvalidKey'); return path; };
const readable = async (claims, bucket, name) => (await as(claims, (db) => db.query('select 1 from storage.objects where bucket_id=$1 and name=$2', [bucket, name]))).rows.length > 0;
async function storage(path, method, query, body, raw, headers, claims) {
  const signed = /^sign\/([^/]+)\/(.+)$/.exec(path);
  if (signed) {
    const [, bucket, name] = signed;
    if (method === 'GET') {
      const token = open(query.get('token') ?? '');
      if (token?.url !== `${bucket}/${name}`) throw fail(400, 'InvalidJWT');
      return { file: inBucket(bucket, name) };
    }
    if (!(await readable(claims, bucket, name))) throw fail(400, 'not_found', 'Object not found');
    return { signedURL: `/object/sign/${bucket}/${name}?token=${seal({ url: `${bucket}/${name}`, exp: Math.floor(Date.now() / 1000) + (body.expiresIn ?? 3600) })}` };
  }
  if (path.startsWith('public/')) {
    const [, bucket, name] = /^public\/([^/]+)\/(.+)$/.exec(path);
    if (!(await admin('select 1 from storage.buckets where id=$1 and public', [bucket])).length) throw fail(400, 'not_found');
    return { file: inBucket(bucket, name) };
  }
  if (path.startsWith('list/')) {
    const prefix = body.prefix ? `${body.prefix.replace(/\/$/, '')}/` : '';
    return as(claims, async (db) => (await db.query('select id, substr(name,length($2)+1) as name, created_at from storage.objects where bucket_id=$1 and starts_with(name,$2) order by name', [path.slice(5), prefix])).rows);
  }
  if (method === 'DELETE') {
    const gone = await as(claims, async (db) => { await db.query("set local storage.allow_delete_query='true'"); return (await db.query('delete from storage.objects where bucket_id=$1 and name=any($2) returning name,bucket_id', [path, body.prefixes])).rows; });
    for (const row of gone) rmSync(inBucket(row.bucket_id, row.name), { force: true });
    return gone;
  }
  const [, bucket, name] = /^([^/]+)\/(.+)$/.exec(path);
  let data = raw, type = headers['content-type'] ?? '';
  if (type.startsWith('multipart/')) {
    const form = await new Response(raw, { headers: { 'content-type': type } }).formData();
    const part = [...form.values()].find((v) => typeof v !== 'string');
    data = Buffer.from(await part.arrayBuffer());
    type = part.type;
  }
  const [rules] = await admin('select file_size_limit l, allowed_mime_types m from storage.buckets where id=$1', [bucket]);
  if (!rules) throw fail(404, 'Bucket not found');
  if (rules.l && data.length > rules.l) throw fail(413, 'Payload too large');
  if (rules.m && !rules.m.includes(type)) throw fail(415, 'invalid_mime_type', `mime type ${type} is not supported`);
  await as(claims, async (db) => {
    const meta = JSON.stringify({ size: data.length, mimetype: type });
    const owner = claims.sub ?? null;
    if (headers['x-upsert'] === 'true') {
      const { rowCount } = await db.query('update storage.objects set version=gen_random_uuid()::text, metadata=$3, owner_id=$4 where bucket_id=$1 and name=$2', [bucket, name, meta, owner]);
      if (rowCount) return;
    }
    await db.query('insert into storage.objects(bucket_id,name,owner_id,version,metadata) values($1,$2,$3,gen_random_uuid()::text,$4)', [bucket, name, owner, meta]);
  });
  const target = inBucket(bucket, name);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
  return { Key: path, Id: randomUUID() };
}

// ---- Edge functions the site calls
async function edge(name, body, claims) {
  if (name === 'google-login-email') return {};
  if (name === 'market-assist') throw Object.assign(fail(503, 'AI_UNAVAILABLE'), { api: { code: 'AI_UNAVAILABLE' } });
  if (name !== 'delete-account') throw fail(404, 'NOT_FOUND');
  if (claims.role !== 'authenticated' || body.expected_user_id !== claims.sub) throw fail(401, 'AUTH_REQUIRED');
  await rpc('begin_verified_account_deletion', {}, claims);
  for (const [bucket, cleanup] of Object.entries({ 'marketplace-photos': 'market_account_photo_cleanup', 'market-chat-photos': 'market_chat_photo_cleanup', 'market-review-photos': 'market_review_photo_cleanup', 'product-photos': 'market_product_photo_cleanup', 'payment-proofs': 'market_payment_proof_cleanup' })) {
    const names = (await rpc(cleanup, {}, claims)) ?? [];
    await admin("select set_config('storage.allow_delete_query','true',true)");
    await admin('delete from storage.objects where bucket_id=$1 and name=any($2)', [bucket, names]);
  }
  await admin("delete from storage.objects where bucket_id in ('merchant-applications','avatars') and starts_with(name,$1)", [`${claims.sub}/`]);
  await admin('delete from auth.users where id=$1', [claims.sub]);
  return { code: 'DELETED' };
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${host}:${apiPort}`);
  const cors = { 'Access-Control-Allow-Origin': request.headers.origin ?? '*', 'Access-Control-Allow-Headers': request.headers['access-control-request-headers'] ?? '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS', 'Access-Control-Expose-Headers': '*' };
  const send = (status, value) => { response.writeHead(status, { ...cors, 'Content-Type': 'application/json' }); response.end(status === 204 ? undefined : JSON.stringify(value)); };
  if (request.method === 'OPTIONS') return send(204);
  try {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    let body = {};
    if ((request.headers['content-type'] ?? '').includes('json') && raw.length) body = JSON.parse(raw);
    const bearer = (request.headers.authorization ?? '').replace(/^Bearer /, '');
    const claims = bearer.split('.').length === 3 ? open(bearer) : null;
    if (bearer.split('.').length === 3 && !claims) throw fail(401, 'PGRST301', 'JWT expired');
    const who = claims ?? { role: 'anon' };
    const path = decodeURIComponent(url.pathname);
    let out;
    if (path === '/local/health') out = { ok: true };
    else if (path === '/local/codes') out = outbox.filter((m) => m.to === (url.searchParams.get('to') ?? '').toLowerCase()).reverse();
    else if (path.startsWith('/rest/v1/rpc/')) {
      out = await rpc(path.slice(13), request.method === 'GET' ? Object.fromEntries(url.searchParams) : body, who);
      if (/pgrst\.object/.test(request.headers.accept ?? '') && Array.isArray(out)) { if (out.length !== 1) throw fail(406, 'PGRST116', 'not a single row'); out = out[0]; }
    } else if (path.startsWith('/rest/v1/')) {
      out = await table(path.slice(9), url.searchParams, who);
      if (/pgrst\.object/.test(request.headers.accept ?? '')) { if (out.length !== 1) throw fail(406, 'PGRST116', 'not a single row'); out = out[0]; }
    } else if (path.startsWith('/auth/v1/')) {
      out = await auth(path.slice(9), request.method, url.searchParams, body, claims);
      if (out?.redirect) { response.writeHead(302, { ...cors, Location: out.redirect }); return response.end(); }
    } else if (path.startsWith('/storage/v1/object/')) {
      out = await storage(path.slice(19), request.method, url.searchParams, body, raw, request.headers, who);
      if (out?.file) {
        if (!existsSync(out.file)) throw fail(404, 'not_found');
        const data = readFileSync(out.file);
        const type = data[0] === 0xff ? 'image/jpeg' : data[0] === 0x89 ? 'image/png' : data[0] === 0x25 ? 'application/pdf' : 'image/webp';
        response.writeHead(200, { ...cors, 'Content-Type': type, 'Cache-Control': 'no-cache' });
        return response.end(data);
      }
    } else if (path.startsWith('/functions/v1/')) out = await edge(path.slice(14), body, who);
    else throw fail(404, 'not_found');
    send(200, out ?? null);
  } catch (error) {
    if (error.api) return send(error.status, error.api);
    if (!error.code) console.error(request.method, url.pathname, error);
    send(error.code === '42501' ? (request.headers.authorization ? 403 : 401) : 400, { code: error.code ?? 'XX000', message: error.message, details: error.detail ?? null, hint: error.hint ?? null });
  }
});

// ---- Realtime: only the row-change feed the site listens to
const sockets = new Set();
new WebSocketServer({ server }).on('connection', (socket, request) => {
  const query = new URL(request.url, 'http://x').searchParams;
  const lists = query.get('vsn') !== '1.0.0';
  const say = (topic, event, payload, ref = null, join = null) => socket.readyState === 1 && socket.send(JSON.stringify(lists ? [join, ref, topic, event, payload] : { topic, event, payload, ref, join_ref: join }));
  const state = { say, topics: new Map() };
  sockets.add(state);
  socket.on('close', () => sockets.delete(state));
  socket.on('message', (data) => {
    const m = JSON.parse(data);
    const [join, ref, topic, event, payload] = Array.isArray(m) ? m : [m.join_ref, m.ref, m.topic, m.event, m.payload];
    if (event === 'phx_join') {
      const wanted = (payload.config?.postgres_changes ?? []).map((c) => ({ ...c, id: randomInt(1, 1e9) }));
      state.topics.set(topic, { wanted, claims: open(payload.access_token ?? '') ?? { role: 'anon' }, join });
      say(topic, 'phx_reply', { status: 'ok', response: { postgres_changes: wanted } }, ref, join);
      say(topic, 'system', { status: 'ok', extension: 'postgres_changes', message: 'Subscribed to PostgreSQL', channel: topic });
    } else if (event === 'access_token') { const t = state.topics.get(topic); if (t) t.claims = open(payload.access_token ?? '') ?? t.claims; }
    else {
      if (event === 'phx_leave') state.topics.delete(topic);
      say(topic, 'phx_reply', { status: 'ok', response: {} }, ref, join);
    }
  });
});
async function listen() {
  const listener = new pg.Client(database);
  // PostgreSQL restarts itself after a console interrupt on Windows, so come back when it does.
  listener.on('error', () => setTimeout(() => listen().catch(() => setTimeout(listen, 2000)), 1500));
  await listener.connect();
  await listener.query('listen fen_changes');
  listener.on('notification', publish);
}
async function publish({ payload }) {
  const change = JSON.parse(payload);
  for (const { say, topics } of sockets) for (const [topic, { wanted, claims, join }] of topics) {
    const hits = wanted.filter((w) => { const eq = /^(\w+)=eq\.(.*)$/.exec(w.filter ?? ''); return w.table === change.table && (w.event === '*' || w.event === change.type) && (!eq || String(change.row[eq[1]]) === eq[2]); });
    if (!hits.length) continue;
    if (change.type !== 'DELETE') {
      const key = change.row.id ? 'id' : Object.keys(change.row)[0];
      const seen = await as(claims, (db) => db.query(`select 1 from public.${ident(change.table)} where ${ident(key)}::text=$1 limit 1`, [String(change.row[key])])).then((r) => r.rows.length, () => 0);
      if (!seen) continue;
    }
    say(topic, 'postgres_changes', { ids: hits.map((h) => h.id), data: { schema: 'public', table: change.table, type: change.type, commit_timestamp: new Date().toISOString(), columns: [], record: change.type === 'DELETE' ? {} : change.row, old_record: change.type === 'DELETE' ? change.row : {}, errors: null } }, null, join);
  }
}
await listen();

// Timed jobs the hosted project runs from its worker.
setInterval(() => { for (const job of ['expire_market_items', 'expire_market_reservations']) rpc(job, {}, service).catch(() => {}); }, 60_000).unref();
server.listen(apiPort, host, () => console.log(`Local backend ready at http://${host}:${apiPort}`));
