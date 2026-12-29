// node scripts/local/db.mjs [start|stop|reset]: a disposable PostgreSQL with the project's own migrations.
// It only reads ../app/supabase. The server listens on 127.0.0.1 and its files stay in .local/pg.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { database, host, local, pgHome, pgPort, project } from './config.mjs';

const data = join(local, 'pg');
const bin = (name) => join(pgHome, 'bin', process.platform === 'win32' ? `${name}.exe` : name);
const run = (name, args) => execFileSync(bin(name), args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', windowsHide: true });
const running = () => { try { run('pg_isready', ['-h', host, '-p', String(pgPort)]); return true; } catch { return false; } };

async function start() {
  if (running()) return;
  if (!existsSync(join(data, 'PG_VERSION'))) run('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C', '--no-sync']);
  // pg_ctl with a hidden console, which every connection's process then shares. Started detached instead,
  // the server has no console, and Windows opens a Terminal tab for each connection.
  const options = `-h ${host} -p ${pgPort} -c fsync=off -c max_connections=60`;
  execFileSync(bin('pg_ctl'), ['-D', data, '-l', join(local, 'pg.log'), '-o', options, '-W', 'start'], { stdio: 'ignore', windowsHide: true });
  for (let i = 0; i < 60 && !running(); i++) await new Promise((r) => setTimeout(r, 250));
  if (!running()) throw new Error('PostgreSQL did not start. See .local/pg.log');
}
const stop = () => running() && run('pg_ctl', ['-D', data, 'stop', '-m', 'fast']);

function csv(name) {
  const text = readFileSync(join(project, 'supabase/catalog', name), 'utf8').replace(/^\uFEFF/, '');
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  if (cell) rows.at(-1).push(cell);
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return JSON.stringify(body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || null]))));
}

async function migrate() {
  const db = new pg.Client(database);
  await db.connect();
  try {
    if ((await db.query("select to_regnamespace('local_dev') as done")).rows[0].done) return;
    const file = async (path) => {
      try { await db.query(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')); }
      catch (error) { throw new Error(`${path}: ${error.message}`); }
    };
    await db.query('create schema if not exists extensions; grant usage on schema extensions to public; alter database postgres set search_path to public, extensions; set search_path to public, extensions');
    for (const name of ['supabase_interfaces', 'auth_sessions', 'fen_control_auth_columns']) await file(join(project, 'supabase/tests/fixtures', `${name}.sql`));
    await db.query(`
      alter table auth.sessions add column if not exists created_at timestamptz default now(), add column if not exists updated_at timestamptz default now(),
        add column if not exists aal text default 'aal1', add column if not exists user_agent text, add column if not exists ip inet;
      do $$ begin if not exists (select from pg_publication where pubname='supabase_realtime') then create publication supabase_realtime; end if; end $$;`);
    const folder = join(project, 'supabase/migrations');
    for (const name of readdirSync(folder).filter((n) => n.endsWith('.sql')).sort()) await file(join(folder, name));
    await db.query(`insert into public.car_brands(id,name_en,name_ar,country,aliases,in_egypt,position,enabled)
      select b->>'id',b->>'name_en',coalesce(b->>'name_ar',b->>'name_en'),b->>'country',coalesce(string_to_array(b->>'aliases','|'),'{}'),(b->>'in_egypt')::bool,coalesce((b->>'position')::int,100),(b->>'enabled')::bool
      from json_array_elements($1::json) b on conflict (id) do nothing`, [csv('brands.csv')]);
    await db.query(`insert into public.car_models(brand_id,type_id,name_en,name_ar,year_from,year_to,aliases,in_egypt,enabled,source_url)
      select m->>'brand_id',m->>'type_id',m->>'name_en',coalesce(m->>'name_ar',m->>'name_en'),(m->>'year_from')::int,(m->>'year_to')::int,coalesce(string_to_array(m->>'aliases','|'),'{}'),(m->>'in_egypt')::bool,(m->>'enabled')::bool,m->>'source_url'
      from json_array_elements($1::json) m on conflict do nothing`, [csv('models.csv')]);
    await db.query(`insert into public.car_trims(model_id,name_en,name_ar,year_from,year_to,position,enabled,source_url)
      select c.id,t->>'name_en',coalesce(t->>'name_ar',t->>'name_en'),(t->>'year_from')::int,(t->>'year_to')::int,coalesce((t->>'position')::int,100),(t->>'enabled')::bool,t->>'source_url'
      from json_array_elements($1::json) t join public.car_models c on c.brand_id=t->>'brand_id' and c.type_id=t->>'type_id' and c.name_en=t->>'model' on conflict do nothing`, [csv('trims.csv')]);
    // What the hosted service keeps for itself: factor secrets, and a feed of row changes for Realtime.
    await db.query(`
      create schema local_dev;
      create table local_dev.factor_secrets(id uuid primary key references auth.mfa_factors(id) on delete cascade, secret text not null, name text);
      create function local_dev.changed() returns trigger language plpgsql security definer set search_path='' as $f$
      declare v jsonb := to_jsonb(case when tg_op='DELETE' then old else new end);
      begin
        perform pg_notify('fen_changes', jsonb_build_object('table',tg_table_name,'type',tg_op,'row',
          (select coalesce(jsonb_object_agg(k,x),'{}') from jsonb_each(v) e(k,x) where k='id' or k like '%\\_id'))::text);
        return null;
      end $f$;
      do $$ declare t text; begin
        foreach t in array array['requests','offers','conversations','messages','chat_typing','reservations','notifications'] loop
          execute format('create trigger zz_local_changes after insert or update or delete on public.%I for each row execute function local_dev.changed()', t);
        end loop; end $$;`);
  } finally { await db.end(); }
}

const command = process.argv[2] ?? 'start';
if (command === 'stop') stop();
else {
  if (command === 'reset') {
    stop();
    // Only this script's own folders inside .local.
    for (const folder of ['pg', 'files']) rmSync(join(local, folder), { recursive: true, force: true });
  }
  await start();
  await migrate();
  console.log(`Local database ready on ${host}:${pgPort}`);
}
