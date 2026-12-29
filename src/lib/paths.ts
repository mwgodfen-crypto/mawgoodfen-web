const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isId = (value: string | undefined) => value !== undefined && uuid.test(value);

const I = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const known = [
  '/(home|requests|new-request|messages|profile)',
  '/settings(/[a-z-]+)?',
  '/account/(profile|merchant|merchant-mode|delete)',
  '/market/(radar|products)',
  `/market/(product|request|offer|store)/${I}`,
  `/market/request/${I}/(edit|offers)`,
  `/market/store/${I}/(subscription|products|insights|settings|product/new|(product|request)/${I})`,
  '/interaction/(messages|reservations|notifications|notification-preferences|support)',
  `/interaction/(chat|reservation|location|support)/${I}`,
  `/interaction/store/${I}/(reviews|reservations)`,
  `/interaction/reservation/${I}/review`,
  `/interaction/request/${I}/map`,
].map((pattern) => new RegExp(`^${pattern}$`));

/** Keeps the page to return to after sign-in limited to this site's own pages. */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/home';
  const [path = ''] = value.split(/[?#]/);
  return known.some((pattern) => pattern.test(path)) ? value : '/home';
}
export const authPath = (next: string, mode?: 'register') =>
  `/account/auth?${new URLSearchParams({ ...(mode ? { mode } : {}), next })}`;

/** Pages that need a signed-in account. Everything else is open to guests, as in the app. */
export const needsAccount = (path: string) =>
  /^\/account\/(profile|merchant|merchant-mode|delete)$/.test(path) ||
  /^\/interaction\//.test(path) ||
  /^\/market\/(request|offer)\//.test(path) ||
  (/^\/market\/store\//.test(path));
