// Every page, for the person who uses it, in both languages, both themes and four screen sizes.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { signIn, sql } from '../scripts/local/api.mjs';
import { site, useSession } from './session';

const looks = [
  { name: 'ar-desktop-light', locale: 'ar', theme: 'light', width: 1440, height: 900 },
  { name: 'en-phone-light', locale: 'en', theme: 'light', width: 390, height: 844 },
  { name: 'ar-tablet-dark', locale: 'ar', theme: 'dark', width: 820, height: 1180 },
  { name: 'en-wide-dark', locale: 'en', theme: 'dark', width: 1920, height: 1080 },
  { name: 'en-laptop-light', locale: 'en', theme: 'light', width: 1100, height: 800 },
] as const;
const settings = ['', '/security', '/privacy', '/appearance', '/language', '/accessibility', '/discovery', '/cars', '/store', '/smart', '/storage', '/help', '/about'].map((path) => `/settings${path}`);
const pages: Record<string, string[]> = {
  guest: ['/home', '/market/products', '/market/product/{product}', '/requests', '/new-request', '/messages', '/profile', '/account/auth', '/account/reset', '/account/profile', '/account/merchant', '/account/delete', '/privacy', '/onboarding', '/settings', '/settings/security', '/nowhere'],
  buyer: ['/home', '/market/products', '/market/product/{product}', '/market/radar', '/requests', '/new-request', '/market/request/{request}', '/market/request/{request}/offers', '/market/request/{request}/edit', '/market/offer/{offer}', '/interaction/request/{request}/map', '/interaction/reservations', '/interaction/reservation/{reservation}', '/interaction/reservation/{reservation}/review', '/interaction/store/{store}/reviews', '/interaction/messages', '/interaction/chat/{chat}', '/interaction/notifications', '/interaction/notification-preferences', '/interaction/support', '/interaction/support/{ticket}', '/profile', '/account/profile', '/account/merchant', '/account/merchant-mode', '/account/delete', ...settings],
  seller: ['/home', '/requests', '/market/store/{store}', '/market/store/{store}/products', '/market/store/{store}/product/new', '/market/store/{store}/product/{product}', '/market/store/{store}/request/{request}', '/market/store/{store}/settings', '/market/store/{store}/insights', '/market/store/{store}/subscription', '/interaction/store/{store}/reservations', '/interaction/store/{store}/reviews', '/interaction/chat/{chat}', '/account/merchant', '/profile'],
  new: ['/profile', '/account/profile', '/account/merchant', '/new-request'],
};
let ids: Record<string, string>;
const sessions: Record<string, unknown> = { guest: null };
test.beforeAll(async () => {
  ids = (await sql(`select b.id::text as buyer, s.id::text as store, p.id::text as product, r.id::text as request, o.id::text as offer, v.id::text as reservation, c.id::text as chat, t.id::text as ticket
    from auth.users b
    join public.stores s on s.name='النور لقطع الغيار'
    join public.products p on p.store_id=s.id
    join public.requests r on r.customer_id=b.id and r.status='searching'
    join public.offers o on o.request_id=r.id and o.store_id=s.id
    join public.reservations v on v.customer_id=b.id
    join public.conversations c on c.customer_id=b.id
    join public.support_tickets t on t.user_id=b.id
    where b.email='buyer@example.test' order by p.created_at, r.created_at limit 1`))[0] as unknown as Record<string, string>;
});

for (const look of looks)
  for (const [who, paths] of Object.entries(pages))
    for (const path of paths)
      test(`${look.name} ${who} ${path}`, async ({ browser }) => {
        if (!(who in sessions)) sessions[who] = (await signIn(`${who}@example.test`)).session;
        const context = await browser.newContext({ viewport: { width: look.width, height: look.height }, reducedMotion: process.env.FEN_MOTION ? 'no-preference' : 'reduce' });
        await useSession(context, sessions[who], { locale: look.locale, theme: look.theme, role: who === 'seller' ? 'seller' : 'buyer', ...(path === '/onboarding' && { onboarded: false }) });
        // Notes when a page that was already on screen disappears for a moment, which a picture taken later cannot show.
        await context.addInitScript(() => {
          let shown = false;
          const look = () => {
            const here = (document.querySelector('header, h1')?.getBoundingClientRect().width ?? 0) > 0;
            if (shown && !here) document.documentElement.dataset.blinked = String(Math.round(performance.now()));
            shown ||= here;
            requestAnimationFrame(look);
          };
          look();
        });
        const page = await context.newPage();
        const problems: string[] = [];
        page.on('pageerror', (e) => problems.push(e.message));
        page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
        await page.goto(site + path.replace(/\{(\w+)\}/g, (_, key: string) => ids[key]!), { waitUntil: 'load' });
        await expect(page.locator('h1').first()).toBeVisible({ timeout: 20_000 });
        // Photos further down load when they come near the screen, so go through the page as a person would.
        await expect(async () => {
          for (const placeholder of await page.locator('.skeleton:visible').all()) await placeholder.scrollIntoViewIfNeeded({ timeout: 500 }).catch(() => {});
          await expect(page.locator('.skeleton:visible')).toHaveCount(0, { timeout: 1000 });
        }).toPass({ timeout: 20_000 });
        // Cards arrive while scrolling. Data can come after the first way down, so go down again, as a person would. No card may stay behind.
        await expect(async () => {
          await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
          await page.waitForTimeout(process.env.FEN_MOTION ? 600 : 50);
          expect(await page.evaluate(() => [...document.querySelectorAll('#page *')].filter((e) => e.getAnimations().some((a) => a.playState === 'paused')).length), 'cards that never arrived').toBe(0);
        }).toPass({ timeout: 15_000 });
        await page.evaluate(() => scrollTo(0, 0));
        // Contrast is only right once nothing is fading in any more. Endless animations and those tied to scrolling do not count.
        await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.timeline === document.timeline && Number.isFinite(a.effect?.getComputedTiming().endTime)).length), 'animations still running').toBe(0);
        if (path.endsWith('/map')) await expect(page.locator('.map-pin').first()).toBeAttached();
        await page.waitForTimeout(400);
        await expect(page.locator('html')).toHaveAttribute('dir', look.locale === 'ar' ? 'rtl' : 'ltr');
        await page.screenshot({ path: join('.local/screens', look.name, `${who}${path.replace(/[{}]/g, '').replaceAll('/', '_')}.png`) });
        expect.soft(await page.evaluate(() => document.documentElement.dataset.blinked), 'the page disappeared after it was shown').toBeUndefined();
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'the page is wider than the screen').toBeLessThanOrEqual(0);
        if (look.locale === 'ar') expect.soft(await page.evaluate(() => {
          const said = [document.title, document.body.innerText, ...[...document.querySelectorAll('[aria-label],[placeholder],[alt],[title]')].flatMap((e) => ['aria-label', 'placeholder', 'alt', 'title'].map((name) => e.getAttribute(name) ?? ''))];
          return said.join('\n').split('\n').filter((line) => /[\u064b-\u0652\u0670]/.test(line));
        }), 'Arabic with vowel marks or shadda').toEqual([]);
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        expect.soft(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} | ${n.any[0]?.message ?? n.failureSummary}`)), 'accessibility').toEqual([]);
        // A page that does not exist answers with 404, which the browser reports by itself.
        expect.soft(path === '/nowhere' ? problems.filter((p) => !p.includes('404')) : problems, 'console').toEqual([]);
        await context.close();
      });
