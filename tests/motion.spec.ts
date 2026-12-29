// Motion as a person meets it: scrolling, pressing and moving between pages. Always run with motion on, except where it says so.
import type { Browser, Page } from '@playwright/test';
import { button, expect, newPerson, newRequest, newStore, test } from './people';
import { site, useSession } from './session';
import { signIn } from '../scripts/local/api.mjs';

type Size = { width: number; height: number };
const wide: Size = { width: 1366, height: 700 };
const phone: Size = { width: 390, height: 844 };
const see = test.extend<{ visit: (path: string, size: Size, motion?: 'reduce' | 'no-preference') => Promise<Page> }>({
  visit: async ({ browser }, use) => {
    const contexts: { close: () => Promise<void> }[] = [];
    await use(async (path, size, motion = 'no-preference') => {
      const context = await browser.newContext({ viewport: size, reducedMotion: motion });
      contexts.push(context);
      await useSession(context, (await signIn('buyer@example.test')).session, { locale: 'en', role: 'buyer' });
      const page = await context.newPage();
      await page.goto(site + path);
      await expect(page.locator('h1').first()).toBeVisible();
      return page;
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
});
/** Cards still waiting below the screen, and how many of them a person could already see. */
const waiting = (page: Page) => page.evaluate(() => {
  const cards = [...document.querySelectorAll('#page *')].filter((e) => e.getAnimations().some((a) => a.playState === 'paused'));
  return { all: cards.length, seen: cards.filter((e) => e.getBoundingClientRect().top < innerHeight - 50).length };
});
const style = (page: Page, selector: string, name: string) => page.locator(selector).first().evaluate((e, key) => getComputedStyle(e).getPropertyValue(key), name);

see('cards below the screen arrive while scrolling, and a jump to the end leaves none behind', async ({ visit }) => {
  const page = await visit('/home', wide);
  await expect(page.getByRole('heading', { name: 'Latest parts in stores' })).toBeAttached();
  await expect.poll(async () => (await waiting(page)).all).toBeGreaterThan(0);
  expect((await waiting(page)).seen).toBe(0);
  await page.keyboard.press('End');
  await expect.poll(async () => (await waiting(page)).all).toBe(0);
  // Chrome drops a key pressed in the very frame in which the scrolling before it ends, so wait until the page rests.
  await expect(async () => {
    const from = await page.evaluate(() => scrollY);
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => scrollY)).toBe(from);
  }).toPass();
  await page.keyboard.press('Home');
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 15_000 }).toBe(0);
  expect((await waiting(page)).all).toBe(0);
});

// Six times slower than this computer. A laptop on its battery is slow already: FEN_SLOW=3 there.
see('on a slow computer, cards whose data comes late still arrive', async ({ visit }) => {
  const page = await visit('/profile', wide);
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FEN_SLOW ?? 6) });
  await page.route('**/rest/v1/**', async (route) => { await new Promise((done) => setTimeout(done, 1500)); await route.continue(); });
  await page.goto(`${site}/home`);
  await expect(page.locator('h1').first()).toBeVisible();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.getByRole('heading', { name: 'Latest parts in stores' })).toBeAttached({ timeout: 20_000 });
  await expect.poll(async () => (await waiting(page)).seen, { timeout: 15_000 }).toBe(0);
  await expect(async () => {
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    expect((await waiting(page)).all).toBe(0);
  }).toPass({ timeout: 15_000 });
});

see('with motion off nothing waits and nothing moves', async ({ visit }) => {
  const page = await visit('/home', wide, 'reduce');
  await expect(page.getByRole('heading', { name: 'Latest parts in stores' })).toBeAttached();
  await page.waitForTimeout(500);
  expect((await waiting(page)).all).toBe(0);
  expect(await style(page, '.drift', 'animation-name')).toBe('none');
});

see('the bar lifts off the page, names it on a phone, and a long page has a way back up', async ({ visit }) => {
  const page = await visit('/settings/help', phone);
  const bar = page.locator('header').first();
  const name = await page.locator('h1').first().innerText();
  await expect(bar).not.toHaveAttribute('data-raised');
  await expect(page.locator('.to-top')).toBeHidden();
  await page.addStyleTag({ content: '#page{min-height:4000px}' });
  await page.evaluate(() => scrollTo(0, 2500));
  await expect(bar).toHaveAttribute('data-raised');
  await expect(bar.getByText(name, { exact: true })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Mawgood Fen' })).toBeVisible();
  await button(page, 'Back to the top').click();
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 15_000 }).toBe(0);
  await expect(bar).not.toHaveAttribute('data-raised');
  await expect(page.locator('.to-top')).toBeHidden();
});

see('a button gives under the finger and comes back', async ({ visit }) => {
  const page = await visit('/home', wide);
  // This person has a request, so Home changes once it has been read.
  const target = page.getByRole('link', { name: /^(View request|View offer|Compare offers)$/ }).first();
  const scale = () => target.evaluate((e) => Number.parseFloat(getComputedStyle(e).scale) || 1);
  // Waits until the button has stopped moving with the arriving page.
  await target.hover();
  await page.mouse.down();
  await expect.poll(scale).toBeCloseTo(0.97, 2);
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect.poll(scale).toBe(1);
});

/** Opens a page on a connection so slow that the page is there and its scripts are not. `deliver` lets them arrive. */
const early = async (browser: Browser, path: string, session: unknown = null) => {
  const context = await browser.newContext({ viewport: wide });
  await useSession(context, session, { locale: 'en' });
  const page = await context.newPage();
  let deliver = () => {};
  const arrived = new Promise<void>((done) => { deliver = done; });
  await page.route('**/_next/static/chunks/**', async (route) => { if (route.request().resourceType() === 'script') await arrived; await route.continue(); });
  await page.goto(site + path, { waitUntil: 'commit' });
  return { page, deliver, close: () => context.close() };
};
see('a button pressed before the page is ready answers once, as soon as it is', async ({ browser }) => {
  const { page, deliver, close } = await early(browser, '/settings/accessibility');
  const target = page.getByRole('switch').first();
  const before = await target.getAttribute('aria-checked');
  await target.click();
  await expect(target).toHaveAttribute('aria-checked', before!);
  await target.evaluate((e) => { new MutationObserver((list) => { e.dataset.turns = String(Number(e.dataset.turns ?? 0) + list.length); }).observe(e, { attributeFilter: ['aria-checked'] }); });
  deliver();
  await expect(target).toHaveAttribute('data-turns', '1');
  await page.waitForTimeout(500);
  await expect(target).toHaveAttribute('data-turns', '1');
  await close();
});
see('a choice made and a search typed before the page is ready are kept', async ({ browser }) => {
  const [language, home] = await Promise.all([early(browser, '/settings/language'), early(browser, '/home')]);
  await language.page.getByLabel('Interface language').selectOption('ar');
  await expect(language.page.locator('html')).toHaveAttribute('dir', 'ltr');
  language.deliver();
  await expect(language.page.locator('html')).toHaveAttribute('dir', 'rtl');
  const search = home.page.locator('header').getByRole('searchbox').first();
  await search.fill('brake pads');
  await search.press('Enter');
  await home.page.waitForTimeout(300);
  expect(home.page.url()).toBe(`${site}/home`);
  home.deliver();
  await expect(home.page).toHaveURL(/\/market\/products\?q=brake(\+|%20)pads$/);
  await Promise.all([language.close(), home.close()]);
});
see('somebody signed in who presses early is not sent to the sign-in page', async ({ browser }) => {
  const { page, deliver, close } = await early(browser, '/settings/privacy', (await signIn('buyer@example.test')).session);
  await button(page, /Download profile data/).click();
  deliver();
  await expect(page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: 'Download', exact: true })).toBeVisible();
  expect(page.url()).toBe(`${site}/settings/privacy`);
  await close();
});

test('Home keeps its bars after a chat', async ({ open }) => {
  const [me, seller] = [await newPerson('Chat Leaver'), await newPerson('Chat Store')];
  await newStore(seller, `Bars ${Date.now()}`);
  await newRequest(me);
  const page = await open(me, '/messages');
  await page.setViewportSize(phone);
  await expect(page.getByRole('heading', { name: 'Messages' }).first()).toBeVisible();
  await page.getByRole('navigation', { name: 'Quick navigation' }).getByRole('link', { name: 'Home' }).click();
  await expect(page).toHaveURL(`${site}/home`);
  await expect(page.getByRole('navigation', { name: 'Quick navigation' })).toBeVisible();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  // The bar belongs to the whole page again, not to the height of the chat.
  await expect.poll(() => page.locator('header').first().evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(0);
});

test('every icon of the phone menu answers a press, and none does with less motion', async ({ open }) => {
  const me = await newPerson('Icon Presser');
  const page = await open(me, '/home');
  // "open" asks for less motion unless FEN_MOTION is set.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await page.setViewportSize(phone);
  const menu = page.getByRole('navigation', { name: 'Quick navigation' });
  const moving = (link: ReturnType<typeof menu.getByRole>) => link.evaluate((e) => {
    e.addEventListener('click', (event) => event.preventDefault(), { once: true });
    (e as HTMLElement).click();
    return e.querySelector('.fen-icon')!.getAnimations().filter((a) => a.id === 'tap').map((a) => JSON.stringify((a.effect as KeyframeEffect).getKeyframes().map((k) => [k.translate, k.rotate, k.scale])));
  });
  const links = await menu.getByRole('link').all();
  expect(links).toHaveLength(5);
  // The page listens once it has woken up.
  await expect.poll(async () => (await moving(links[0]!)).length).toBe(1);
  const seen: string[] = [];
  for (const link of links) seen.push(...await moving(link));
  // Five icons, five different movements.
  expect(new Set(seen).size).toBe(5);
  await page.evaluate(() => document.documentElement.classList.add('still'));
  await page.waitForTimeout(700);
  for (const link of links) expect(await moving(link)).toEqual([]);
});

/** Follows a change of page: what the browser animates for it, and any moment with neither page on the screen. */
const follow = (page: Page) => page.evaluate(() => {
  const seen = { moves: [] as string[], empty: 0 };
  (window as unknown as { seen: typeof seen }).seen = seen;
  const look = () => {
    for (const a of document.getAnimations()) {
      const effect = a.effect as KeyframeEffect;
      const name = `${effect.pseudoElement ?? effect.target?.id ?? ''} ${(a as CSSAnimation).animationName ?? ''}`.trim();
      if (/^(::view-transition-|page)/.test(name) && !seen.moves.includes(name)) seen.moves.push(name);
    }
    if (!document.querySelector('#page h1')) seen.empty++;
    requestAnimationFrame(look);
  };
  look();
});
const followed = (page: Page) => page.evaluate(() => (window as unknown as { seen: { moves: string[]; empty: number } }).seen);

see('a new page follows the old one, Back returns it, and the menu can be pressed all along', async ({ visit }) => {
  const page = await visit('/home', wide);
  const menu = page.getByRole('navigation', { name: 'Main navigation' });
  // A link pressed before the scripts have connected the page opens like on any website, as a whole new page.
  await page.waitForFunction(() => Object.keys(document.querySelector('nav a[href="/market/products"]') ?? {}).some((key) => key.startsWith('__reactProps')));
  await follow(page);
  await menu.getByRole('link', { name: 'Parts in nearby stores' }).click();
  await expect(page).toHaveURL(`${site}/market/products`);
  await expect.poll(async () => (await followed(page)).moves.join()).toMatch(/view-transition-old\(.+\) fen-leave.*view-transition-new\(.+\) fen-arrive|fen-arrive.*fen-leave/);
  // Pressed while the page is still arriving.
  await menu.getByRole('link', { name: 'My cars' }).click();
  await expect(page).toHaveURL(`${site}/settings/cars`);
  await page.waitForTimeout(700);
  await follow(page);
  await page.goBack();
  await expect(page).toHaveURL(`${site}/market/products`);
  await expect.poll(async () => (await followed(page)).moves).toContain('page');
  expect((await followed(page)).empty).toBe(0);
  await expect(page.locator('html')).toHaveAttribute('data-way', 'up');
});

see('the photo of a part grows from its card into its page', async ({ visit }) => {
  const page = await visit('/market/products', wide);
  const card = page.locator('main a[href*="/market/product/"]').first();
  const name = await card.locator('bdi').first().innerText();
  await follow(page);
  await card.click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect.poll(async () => (await followed(page)).moves.join()).toMatch(/view-transition-group\(part-/);
});

see('with motion off pages change at once', async ({ visit }) => {
  const page = await visit('/home', wide, 'reduce');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Requests' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Requests' })).toBeVisible();
  const lasting = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && Number(a.effect?.getComputedTiming().duration) > 1).length);
  expect(lasting).toBe(0);
  expect(await style(page, '.logo-lens', 'animation-duration')).toBe('1e-06s');
});

see('the brake disc at the top of Home turns when the page opens and comes to rest on the photograph', async ({ visit }) => {
  const page = await visit('/home', wide);
  const disc = page.locator('[data-disc]');
  await expect(disc).toHaveCSS('opacity', '1', { timeout: 20_000 });
  // It runs down by itself, and then only the photograph is left.
  await expect(disc).toHaveCSS('opacity', '0', { timeout: 15_000 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.timeline === document.timeline && Number.isFinite(a.effect?.getComputedTiming().endTime)).length)).toBe(0);
  // A passing pointer gives it another turn.
  await page.getByRole('heading', { name: 'Track your request' }).or(page.getByRole('heading', { name: 'Need a spare part?' })).first().hover();
  await expect(disc).toHaveCSS('opacity', '1');
});

see('the brake disc stays still for people who asked for less motion', async ({ visit }) => {
  const page = await visit('/home', phone, 'reduce');
  const asked: string[] = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.locator('[data-disc]')).toHaveCSS('opacity', '0');
  expect(asked.filter((url) => url.includes('/disc-'))).toEqual([]);
});
