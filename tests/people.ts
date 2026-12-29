// Fresh people for each journey, so journeys can run side by side and be repeated.
import { type Browser, type Page, expect, test as base } from '@playwright/test';
import { key, person, picture, put, sql } from '../scripts/local/api.mjs';
import { site, useSession } from './session';

export type Person = Awaited<ReturnType<typeof person>>;
let count = 0;
const unique = () => `${process.pid}${Date.now()}${++count}`;
export const address = (name: string) => `${name}-${unique()}@example.test`;
export const mobile = () => `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
export const newPerson = (name: string | null, tag = 'person') => person(address(tag), name, mobile());

/** A verified store with one branch, set up the way the app and the admin would leave it. */
export async function newStore(owner: Person, name: string) {
  const id = (await owner.rpc('save_merchant_application', {
    p_store: { category_id: 'automotive', name, specialization: 'Brakes', description: 'Brake parts', business_phone: '+201001000003', business_email: owner.email, delivery: true },
    p_branches: [{ address: '15 Abbas El Akkad St', opening_hours: '10:00 - 22:00', latitude: 30.0595, longitude: 31.3399 }],
  })) as string;
  const file = `${owner.id}/${id}/verification`;
  await put(owner, 'merchant-applications', file, await picture('stores'));
  await owner.rpc('submit_merchant_application', { p_document: file, p_logo: null, p_photo: null });
  await sql("update public.stores set status='verified' where id=$1", [id]);
  await owner.rpc('market_store_preferences', { p_store: id, p_enabled: true, p_delivery: true, p_part_groups: ['filters', 'brakes', 'electrical', 'suspension', 'other'] });
  return id;
}
/** A listed product with a photo, saved the way the form does it: hidden first, shown once its photo is there. */
export async function newProduct(owner: Person, store: string, fields: Record<string, unknown> = {}) {
  const all = { title: 'Radiator', price_minor: 90000, part_group: 'other', branch_position: 1, contact_phone: '+201001000003', whatsapp: false, condition: 'new', originality: 'original', description: '', make: '', model: '', ...fields };
  const { id } = (await owner.rpc('save_market_product', { p_store: store, p_product: null, p_fields: { ...all, status: 'hidden' } })) as { id: string };
  await put(owner, 'product-photos', `product/${id}/0.jpg`, await picture('automotive'));
  await owner.rpc('save_market_product', { p_store: store, p_product: id, p_fields: { ...all, status: 'active' } });
  return id;
}
export async function newRequest(owner: Person, fields: Record<string, unknown> = {}) {
  const id = (await owner.rpc('save_market_request', {
    p_key: key(),
    p_fields: { title: 'Front brake pads', make: 'Toyota', model: 'Corolla', model_year: 2016, part_group: 'brakes', quantity: 1, condition: 'any', originality: 'any', area_id: 'nasr-city', radius_km: 15, fulfillment: 'either', duration_hours: 72, notes: '', ...fields },
  })) as string;
  await owner.rpc('publish_market_request', { p_request: id });
  return id;
}

type Open = (who: Person | null, path: string, preferences?: Record<string, unknown>) => Promise<Page>;
/** Opens the website as somebody, and fails the test if the page reported a problem. */
export const test = base.extend<{ open: Open }>({
  open: async ({ browser }, use) => {
    const problems: string[] = [];
    const contexts: Awaited<ReturnType<Browser['newContext']>>[] = [];
    await use(async (who, path, preferences = {}) => {
      const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 1366, height: 900 }, reducedMotion: process.env.FEN_MOTION ? 'no-preference' : 'reduce', acceptDownloads: true });
      contexts.push(context);
      await useSession(context, who?.session ?? null, { locale: 'en', ...preferences });
      const page = await context.newPage();
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('console', (m) => m.type() === 'error' && !/status of (4\d\d|500)|net::ERR_FAILED/.test(m.text()) && problems.push(m.text()));
      // A server error counts, unless it is a collision the site is meant to repeat.
      page.on('response', (r) => { if (r.status() >= 500) void r.text().then((text) => text.includes('40P01') || problems.push(`${r.status()} ${r.url()} ${text}`), () => {}); });
      await page.goto(site + path);
      return page;
    });
    await Promise.all(contexts.map((c) => c.close()));
    expect(problems, 'errors reported by the pages').toEqual([]);
  },
});
export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, ...(typeof name === 'string' && { exact: true }) });
export const dialog = (page: Page) => page.getByRole('dialog').or(page.getByRole('alertdialog')).last();
/** Presses a button inside the open dialog. */
export const answer = (page: Page, name: string | RegExp) => dialog(page).getByRole('button', { name, ...(typeof name === 'string' && { exact: true }) }).click();
export { expect };
