// Opens the copy that will be published in Cloudflare's own runtime, with no way out to the internet.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

const output = resolve(import.meta.dirname, 'output/release');
const { name, compatibility_date, compatibility_flags } = JSON.parse(readFileSync(join(output, 'wrangler.json'), 'utf8'));
const origin = `https://${name}.pages.dev`;
const backend = 'https://njnhowxtoojnlttolvta.supabase.co';
const outside = [];
const runtime = new Miniflare(convertV4MiniflareOptions({
  workers: [{
    name, compatibilityDate: compatibility_date, compatibilityFlags: compatibility_flags,
    modules: [{ type: 'ESModule', path: 'index.mjs', contents: readFileSync(join(output, name, '_worker.js'), 'utf8') }],
    outboundService: (request) => { outside.push(request.url); return new Response(null, { status: 503 }); },
  }],
}));
const cookie = (preferences, more = '') => ({ Cookie: `fen-preferences=${encodeURIComponent(JSON.stringify({ onboarded: true, role: 'buyer', ...preferences }))}${more}` });
const get = (path, headers = {}, init = {}) => runtime.dispatchFetch(origin + path, { redirect: 'manual', headers, ...init });
/** The site's own pages, with a made-up id where one is needed. */
const pages = readdirSync(resolve(import.meta.dirname, '../src/app'), { recursive: true }).map((file) => file.replaceAll('\\', '/')).filter((file) => /(^|\/)page\.tsx$/.test(file))
  .map((file) => `/${file.replace(/\/?page\.tsx$/, '').replace(/\([^)]*\)\//g, '').replace(/\[[^\]]+\]/g, '11111111-1111-4111-8111-111111111111')}`).sort();

try {
  let opened = 0, moved = 0;
  for (const path of pages) {
    const response = await get(path, cookie({}, '; sb-check-auth-token=x'));
    if (response.status >= 300 && response.status < 400) { assert(new URL(response.headers.get('location'), origin).origin === origin, path); moved++; continue; }
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert(html.includes('</html>') && !html.includes('127.0.0.1'), path);
    assert.equal(response.headers.get('cache-control'), 'private, no-store', path);
    assert(response.headers.get('content-security-policy').includes(`connect-src 'self' ${backend} wss://`), path);
    opened++;
  }
  for (const [locale, start] of [['ar', '<html lang="ar" dir="rtl"'], ['en', '<html lang="en" dir="ltr"']]) assert((await (await get('/home', cookie({ locale }))).text()).includes(start), `${locale} page`);
  assert.equal(new URL((await get('/home')).headers.get('location'), origin).href, `${origin}/onboarding?next=%2Fhome`);
  // The scripts written into a page run by themselves, so nothing a build tool adds may be missing there.
  const home = await (await get('/home', cookie({}))).text();
  assert(home.includes('fenEarly') && !/\b__name\d*\(/.test(home), 'A script in the page is missing or calls a helper that the page does not have');
  // Finished pages are kept. A kept one may only reach somebody it was made for, and never holds a session.
  const secret = 'base64-check-session-value';
  const member = cookie({ locale: 'en' }, `; sb-check-auth-token=${secret}`);
  const first = await (await get('/interaction/notifications', member)).text();
  await new Promise((done) => setTimeout(done, 200));
  assert.equal(await (await get('/interaction/notifications', member)).text(), first, 'A kept page differs from the one that was made');
  assert(!first.includes(secret), 'The page holds a session');
  assert.equal((await get('/interaction/notifications', cookie({ locale: 'en' }))).status, 307, 'A guest got a page kept for a member');
  assert((await (await get('/interaction/notifications', cookie({ locale: 'ar' }, '; sb-check-auth-token=x'))).text()).includes('<html lang="ar"'), 'A page kept in another language was used');
  assert.equal((await get('/no-such-page', cookie({}))).status, 404);
  assert.equal((await get('/home', {}, { method: 'POST' })).status, 405);
  assert.equal((await runtime.dispatchFetch(`https://abc123.${name}.pages.dev/home`)).status, 421);
  assert.deepEqual(outside, [], 'The server contacted another site');

  const files = readdirSync(join(output, name), { recursive: true }).filter((file) => file.endsWith('.js') && statSync(join(output, name, file)).isFile() && !file.startsWith('_worker'));
  assert(files.some((file) => readFileSync(join(output, name, file), 'utf8').includes(backend)), 'The browser code does not know the backend');
  // An email program asks for its pictures without cookies, so they must be plain files that no page rule touches.
  const mails = resolve(import.meta.dirname, '../emails');
  const pictures = new Set(readdirSync(mails).filter((file) => file.endsWith('.html')).flatMap((file) => readFileSync(join(mails, file), 'utf8').match(new RegExp(`(?<=https://${name}\\.pages\\.dev/)[^"')]+\\.(png|jpg)`, 'g')) ?? []));
  assert(pictures.size > 0, 'The emails show no picture');
  const { exclude } = JSON.parse(readFileSync(join(output, name, '_routes.json'), 'utf8'));
  for (const picture of pictures) assert(existsSync(join(output, name, picture)) && exclude.includes(`/${picture.split('/')[0]}/*`), `The emails show ${picture}, which is not published`);

  // The free plan allows 10 ms of processor time per visit. Wall time here is an upper limit for it.
  const times = [];
  for (let i = 0; i < 150; i++) { const start = performance.now(); await (await get('/home', cookie({}))).text(); times.push(performance.now() - start); }
  times.sort((a, b) => a - b);
  console.log(JSON.stringify({ address: origin, pages: pages.length, opened, moved, serverContactedOthers: outside.length, homeMs: { middle: +times[75].toFixed(1), slowest5percent: +times[142].toFixed(1) } }, null, 2));
} finally {
  await runtime.dispose();
}
