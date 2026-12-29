// Small helpers that act as a person against the local backend, through the same HTTP calls the site makes.
import pg from 'pg';
import sharp from 'sharp';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { apiPort, config, database, host, root } from './config.mjs';

export const base = `http://${host}:${apiPort}`;
export async function call(path, { token, body, method = body === undefined ? 'GET' : 'POST', headers = {} } = {}) {
  const raw = body instanceof Uint8Array;
  const response = await fetch(base + path, { method, headers: { apikey: config.publishable, ...(token && { authorization: `Bearer ${token}` }), ...(!raw && body !== undefined && { 'content-type': 'application/json' }), ...headers }, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  const value = text ? JSON.parse(text) : null;
  if (value?.code === '40P01') return call(path, { token, body, method, headers }); // undone by the database because of a collision
  if (!response.ok) throw new Error(`${path}: ${value?.message ?? text}`);
  return value;
}
export const lastCode = async (to, kind) => (await call(`/local/codes?to=${encodeURIComponent(to)}`)).find((m) => !kind || m.kind === kind);
export async function sql(text, values) {
  const db = new pg.Client(database);
  await db.connect();
  try { return (await db.query(text, values)).rows; } finally { await db.end(); }
}
export async function signIn(email) {
  // Two tests asking for the same person at the same moment replace each other's code, so ask again.
  const enter = async (tries) => {
    await call('/auth/v1/otp', { body: { email, create_user: false } });
    const { code } = await lastCode(email, 'email');
    try { return await call('/auth/v1/verify', { body: { type: 'email', email, token: code } }); } catch (error) { if (!tries) throw error; return enter(tries - 1); }
  };
  const session = await enter(4);
  const token = session.access_token;
  return { id: session.user.id, email, token, session, rpc: (name, args = {}) => call(`/rest/v1/rpc/${name}`, { token, body: args }) };
}
export async function person(email, name, phone) {
  if (!(await sql('select 1 from auth.users where email=$1', [email])).length) {
    await call('/auth/v1/signup', { body: { email, password: config.testPassword, data: { contact_mobile: phone } } });
    await call('/auth/v1/verify', { body: { type: 'signup', email, token: (await lastCode(email, 'signup')).code } });
  }
  const me = await signIn(email);
  if (name) await me.rpc('complete_profile', { p_name: name, p_consent_version: 'phase2-v1' });
  return me;
}
export const picture = (art, position = 'centre') => sharp(join(root, 'public/illustrations', `${art}.webp`)).resize(1000, 750, { fit: 'cover', position }).flatten({ background: '#eceaf6' }).jpeg({ quality: 80 }).toBuffer();
export const put = (me, bucket, path, data, type = 'image/jpeg') => call(`/storage/v1/object/${bucket}/${path}`, { token: me.token, body: new Uint8Array(data), headers: { 'content-type': type, 'x-upsert': 'true' } });
export const key = randomUUID;
