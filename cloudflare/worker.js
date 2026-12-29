import handler from 'vinext/server/fetch-handler';
import { parsePreferences, preferencesCookie } from './src/lib/preferences';

const reject = (status) => new Response(null, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
/** What the framework's own page requests say about themselves. */
const routing = /^(rsc|accept|next-(url|router-.+)|x-vinext-.+)$/;

/**
 * Everything a page may depend on. The website keeps people's data in the browser and Supabase, so the server needs only the
 * address, the display preferences and whether somebody is signed in. The session itself is left out.
 */
function essentials(request, url) {
  const cookies = Object.fromEntries((request.headers.get('Cookie') ?? '').split(/;\s*/).map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]));
  const preferences = parsePreferences(cookies[preferencesCookie], request.headers.get('Accept-Language') ?? '');
  const signedIn = Object.keys(cookies).some((name) => /^sb-.+-auth-token(\.\d+)?$/.test(name));
  const headers = [...request.headers].filter(([name]) => routing.test(name));
  headers.push(['accept-language', preferences.locale], ['cookie', `${preferencesCookie}=${encodeURIComponent(JSON.stringify(preferences))}${signedIn ? '; sb-any-auth-token=1' : ''}`]);
  return { url: url.href, headers };
}

/** The address a finished page is kept under, one per release and set of essentials. */
async function shelf(page) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(page)));
  return `${__SITE_ORIGIN__}/__pages/${__RELEASE__}/${[...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

function finish(result, url) {
  const response = new Response(result.body, result);
  // Every page depends on the visitor's own preferences, so only this worker may keep it.
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('X-Robots-Tag', 'noindex');
  if (url.protocol === 'https:') response.headers.set('Strict-Transport-Security', 'max-age=86400');
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Cloudflare also gives every deployment an address of its own. Sign-in would not work there.
    if (url.origin !== __SITE_ORIGIN__) return reject(421);
    if (request.method !== 'GET' && request.method !== 'HEAD') return reject(405);
    try {
      const page = essentials(request, url);
      const make = () => handler.fetch(new Request(page.url, { method: request.method, headers: page.headers }), env, ctx);
      // Making a page takes most of the 10 ms the free plan allows; a kept one takes about one. Sign-in links carry codes, so those are never kept.
      const keep = request.method === 'GET' && !url.pathname.startsWith('/account/') && [...url.searchParams.keys()].every((key) => key === '_rsc');
      if (!keep) return finish(await make(), url);
      const address = await shelf(page);
      const kept = await caches.default.match(address);
      if (kept) return finish(kept, url);
      const made = await make();
      if (made.status === 200 && !made.headers.has('Set-Cookie')) {
        const copy = new Response(made.clone().body, made);
        copy.headers.delete('Vary');
        copy.headers.set('Cache-Control', 'public, max-age=604800');
        ctx.waitUntil(caches.default.put(address, copy).catch((error) => console.error(error)));
      }
      return finish(made, url);
    } catch (error) {
      console.error(error);
      return reject(503);
    }
  },
};
