// Builds the website for Cloudflare Pages. Nothing here talks to Cloudflare.
//   node build.mjs local     the copy to try on this computer, on the sample backend (serve.mjs runs it)
//   node build.mjs release   the copy to publish, with the public settings the mobile app is published with
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

process.chdir(import.meta.dirname);
const mode = process.argv[2];
assert(mode === 'local' || mode === 'release', 'Say which copy to build: local or release');
const release = mode === 'release';
const name = 'mawgoodfen-app';
const project = 'njnhowxtoojnlttolvta';

/** Takes the named settings out of a settings file and leaves everything else in it alone. */
const read = (path, names) => Object.fromEntries(readFileSync(path, 'utf8').split(/\r?\n/).flatMap((line) => {
  const [, key, value] = /^([A-Z_]+)=(.*)$/.exec(line) ?? [];
  return names[key] ? [[names[key], value.trim().replace(/^(["'])(.*)\1$/, '$2')]] : [];
}));
const shared = {
  SUPABASE_URL: 'NEXT_PUBLIC_SUPABASE_URL',
  SUPABASE_PUBLISHABLE_KEY: 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  AUTH_ENABLE_PASSKEYS: 'NEXT_PUBLIC_AUTH_PASSKEYS',
  AUTH_ENABLE_IDENTITY_LINKING: 'NEXT_PUBLIC_AUTH_IDENTITY_LINKING',
  FEN_TERMS_URL: 'NEXT_PUBLIC_TERMS_URL',
  FEN_GUIDELINES_URL: 'NEXT_PUBLIC_GUIDELINES_URL',
  FEN_SOCIAL_URL: 'NEXT_PUBLIC_SOCIAL_URL',
  MARKET_TILE_URL: 'NEXT_PUBLIC_MAP_TILE_URL',
  MARKET_TILE_ATTRIBUTION: 'NEXT_PUBLIC_MAP_TILE_ATTRIBUTION',
};
const settings = release
  ? { ...read('../../app/.env.production', shared), NEXT_PUBLIC_SITE_URL: `https://${name}.pages.dev` }
  : { ...read('../.env.local', Object.fromEntries(Object.values(shared).map((key) => [key, key]))), NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3302' };
if (release) {
  assert.equal(settings.NEXT_PUBLIC_SUPABASE_URL, `https://${project}.supabase.co`, 'The app points at another backend');
  assert(/^sb_publishable_[\w-]+$/.test(settings.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY), 'The key in the app settings is not a public one');
} else assert.match(settings.NEXT_PUBLIC_SUPABASE_URL, /^http:\/\/127\.0\.0\.1:\d+$/, 'The local copy only runs on the local backend');

// A copy of the site, so the build never writes in the site's own folders.
const stage = resolve(`stage-${mode}`);
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage);
for (const entry of ['src', 'public', 'next.config.ts', 'postcss.config.mjs', 'tsconfig.json', 'package.json']) cpSync(resolve('..', entry), join(stage, entry), { recursive: true });
for (const entry of ['worker.js', 'vite.config.js']) cpSync(entry, join(stage, entry));
// Under its usual name in this folder, Wrangler would also take it for the finished site below.
cpSync('build.config.json', join(stage, 'wrangler.json'));
// The About page lists what the site ships with, so it must name this copy's versions and not those of the Next.js one.
const packages = (path) => JSON.parse(readFileSync(path, 'utf8')).packages;
const shipped = Object.fromEntries(Object.entries(packages('../package-lock.json')).filter(([path, item]) => path && path !== 'node_modules/next' && !item.dev && !item.devOptional && !item.optional));
for (const item of ['react', 'react-dom', 'scheduler', 'react-server-dom-webpack', 'vinext']) {
  const { version, license } = packages('package-lock.json')[`node_modules/${item}`];
  shipped[`node_modules/${item}`] = { version, license };
}
writeFileSync(join(stage, 'package-lock.json'), JSON.stringify({ packages: shipped }));
const inherited = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(NEXT_|FEN_|WEB_|CLOUDFLARE_|SUPABASE_)/.test(key)));
const run = spawnSync(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'build'], {
  cwd: stage, stdio: 'inherit', windowsHide: true, env: { ...inherited, ...settings, FEN_RELEASE: Date.now().toString(36), NODE_ENV: 'production', WRANGLER_SEND_METRICS: 'false' },
});
if (run.status !== 0) process.exit(run.status ?? 1);

// What Cloudflare Pages takes: the files, one worker, and which addresses go to it.
const output = resolve('output', mode);
const site = join(output, name);
rmSync(output, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
const files = (folder) => readdirSync(folder, { recursive: true }).map((file) => file.replaceAll('\\', '/')).filter((file) => statSync(join(folder, file)).isFile()).sort();
const client = join(stage, 'dist/client');
for (const entry of ['_next', 'branding', 'fonts', 'illustrations', 'mail', 'recorder.js']) {
  assert(existsSync(join(client, entry)), `${entry} is missing from the build`);
  cpSync(join(client, entry), join(site, entry), { recursive: true, filter: (path) => !/\.(map|br|gz)$/.test(path) });
}
const bundle = await build({
  entryPoints: [join(stage, 'dist/server/index.js')], bundle: true, write: false, minify: true, legalComments: 'none', logLevel: 'silent',
  target: 'es2022', format: 'esm', platform: 'neutral', mainFields: ['module', 'main'], external: ['node:*', 'cloudflare:*'],
});
const worker = bundle.outputFiles[0].contents;
writeFileSync(join(site, '_worker.js'), worker);
writeFileSync(join(site, '_routes.json'), JSON.stringify({ version: 1, include: ['/*'], exclude: ['/_next/static/*', '/branding/*', '/fonts/*', '/illustrations/*', '/mail/*', '/recorder.js'] }));
writeFileSync(join(site, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Robots-Tag: noindex
${release ? '  Strict-Transport-Security: max-age=86400\n' : ''}/_next/static/*
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=2592000
`);
const { compatibility_date, compatibility_flags } = JSON.parse(readFileSync('build.config.json', 'utf8'));
writeFileSync(join(output, 'wrangler.json'), JSON.stringify({ name, pages_build_output_dir: `./${name}`, compatibility_date, compatibility_flags }, null, 2));

// The copy must be complete, hold nothing private and point at the right backend only.
const manifest = {};
for (const file of files(site)) {
  const body = readFileSync(join(site, file));
  assert(!/(^|\/)\.|\.(env|p12|toml|map|pem|key|sqlite|log)$/i.test(file), `${file} does not belong in the site`);
  assert(body.byteLength < 25 * 1024 * 1024, `${file} is too large for Pages`);
  if (/\.(js|css|json)$/.test(file)) {
    const text = body.toString();
    assert(!/sb_secret_[a-z0-9_-]{15,}|service_role|-----BEGIN [A-Z ]*PRIVATE KEY-----|GOCSPX-[\w-]+/i.test(text), `${file} holds a private key`);
    for (const [, host] of text.matchAll(/([a-z]{20})\.supabase\.co/g)) assert(release && host === project, `${file} points at another backend`);
    // Libraries name localhost:9999 and localhost:3000 as defaults the site replaces. The ports of the local setup may not appear.
    if (release) assert(!/127\.0\.0\.1:\d|localhost:(33\d\d|5\d{4})\b/.test(text), `${file} points at this computer`);
    for (const [, version] of text.matchAll(/(?:reconcilerVersion:|\.version=)["'`](19\.[\w.-]+)["'`]/g)) assert.equal(version, shipped['node_modules/react'].version, `${file} holds a second copy of React`);
  }
  manifest[file] = createHash('sha256').update(body).digest('hex');
}
assert(Object.keys(manifest).length < 20_000);
const browser = files(join(site, '_next')).filter((file) => file.endsWith('.js')).map((file) => readFileSync(join(site, '_next', file), 'utf8'));
for (const key of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SITE_URL']) assert(browser.some((text) => text.includes(settings[key])), `${key} is missing from the site`);
const gzip = gzipSync(worker).byteLength;
assert(gzip < 3 * 1024 * 1024, 'The worker is larger than expected');
writeFileSync(join(output, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify({ mode, address: settings.NEXT_PUBLIC_SITE_URL, files: Object.keys(manifest).length, workerKB: Math.round(worker.byteLength / 1024), workerGzipKB: Math.round(gzip / 1024), css: files(join(site, '_next')).filter((file) => file.endsWith('.css')).map((file) => `${file} ${Math.round(statSync(join(site, '_next', file)).size / 1024)} KB`) }, null, 2));
