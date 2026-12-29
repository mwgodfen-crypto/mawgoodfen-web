import type { BrowserContext } from '@playwright/test';

export const site = process.env.FEN_SITE ?? 'http://127.0.0.1:3300';
/** Puts a session in the browser the way the site stores it, so a test can start signed in. */
export async function useSession(context: BrowserContext, session: unknown, preferences: Record<string, unknown> = {}) {
  await context.addCookies([{ name: 'fen-preferences', value: encodeURIComponent(JSON.stringify({ onboarded: true, role: 'buyer', ...preferences })), url: site }]);
  if (!session) return;
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`;
  const chunks = value.match(/.{1,3180}/g)!;
  await context.addCookies(chunks.map((chunk, i) => ({ name: `sb-127-auth-token${chunks.length > 1 ? `.${i}` : ''}`, value: chunk, url: site })));
}
