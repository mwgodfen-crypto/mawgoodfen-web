// Settings for the local test backend. Everything lives in `.local/` and on 127.0.0.1; nothing here can reach Supabase.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const local = join(root, '.local');
export const project = process.env.FEN_PROJECT_DIR ?? resolve(root, '../app');
export const pgHome = process.env.FEN_PG_HOME ?? resolve(root, '../.dev/preview-20261218/pg');
export const host = '127.0.0.1';
export const pgPort = Number(process.env.FEN_PG_PORT ?? 56440);
export const apiPort = Number(process.env.FEN_API_PORT ?? 54421);

mkdirSync(local, { recursive: true });
const file = join(local, 'config.json');
if (!existsSync(file)) {
  const secret = (n) => randomBytes(n).toString('base64url');
  writeFileSync(file, JSON.stringify({ jwt: secret(32), publishable: `sb_publishable_local_${secret(9)}`, testPassword: `Local-${secret(9)}` }, null, 2));
}
export const config = JSON.parse(readFileSync(file, 'utf8'));
export const database = { host, port: pgPort, user: 'postgres', database: 'postgres' };
