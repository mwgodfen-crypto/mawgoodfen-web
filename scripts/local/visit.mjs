// node scripts/local/visit.mjs <who> <ar|en> <width> <query>: pictures of the pages built from sample records.
// The query is SQL returning one text column, each row a path. Same settings as shots.mjs.
import { spawnSync } from 'node:child_process';
import { sql } from './api.mjs';
const [who, locale, width, query] = process.argv.slice(2);
const paths = (await sql(query)).map((row) => String(Object.values(row)[0]).replace(/^\//, ''));
process.exit(spawnSync(process.execPath, ['scripts/local/shots.mjs', who, locale, width, ...paths], { stdio: 'inherit' }).status ?? 1);
