// What a buyer and a store do with each other, from the first request to the review.
import { key, picture, sql } from '../scripts/local/api.mjs';
import { type Person, answer, button, dialog, expect, newPerson, newProduct, newRequest, newStore, test } from './people';
import { site } from './session';

const photo = async (name = 'part.jpg') => ({ name, mimeType: 'image/jpeg', buffer: await picture('automotive') });
const rows = async (text: string, values: unknown[]) => (await sql(text, values)) as unknown as Record<string, unknown>[];
const row = async (text: string, values: unknown[]) => (await rows(text, values))[0]!;
/** An offer sent by the store, without going through the form. */
async function newOffer(owner: Person, store: string, request: string, fields: Record<string, unknown> = {}) {
  return (await owner.rpc('save_market_offer', {
    p_request: request, p_store: store, p_send: true,
    p_fields: { title: 'Front brake pads', price_minor: 120000, quantity: 3, condition: 'new', originality: 'original', delivery: true, delivery_minor: 5000, warranty_days: 30, availability_days: 0, notes: '', ...fields },
  })) as { id: string; updated_at: string };
}
async function newBooking(buyer: Person, seller: Person, store: string, method: 'pickup' | 'delivery', confirmed: boolean) {
  const request = await newRequest(buyer);
  const offer = await newOffer(seller, store, request);
  const version = ((await buyer.rpc('market_offer_details', { p_offer: offer.id })) as { updated_at: string }).updated_at;
  const id = (await buyer.rpc('reserve_market_offer', { p_offer: offer.id, p_key: key(), p_method: method, p_version: version })) as string;
  if (confirmed) await seller.rpc('market_reservation_action', { p_reservation: id, p_action: 'confirm', p_hours: 24, p_note: null });
  return { id, request, offer: offer.id };
}

test('a buyer writes a request in Arabic on a phone, with an extra part and a photo', async ({ open }) => {
  const me = await newPerson('Phone Buyer');
  const page = await open(me, '/new-request', { locale: 'ar' });
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, 'كمل').click();
  await expect(page.getByText('اكمل الخانة دي.')).toBeVisible();
  await page.getByLabel('اسم قطعة الغيار').fill('كومبروسر تكييف');
  await button(page, 'ضيف قطعة لنفس العربية').click();
  await dialog(page).getByRole('textbox').first().fill('فلتر تكييف');
  await dialog(page).getByRole('button', { name: 'ضيف', exact: true }).click();
  await expect(page.getByText('فلتر تكييف × 1')).toBeVisible();
  await page.getByTestId('gallery').setInputFiles(await photo());
  await expect(button(page, /^احذف الصورة/)).toBeVisible();
  await button(page, 'كمل').click();
  await page.getByLabel('الماركة', { exact: true }).click();
  await page.getByPlaceholder('دور بالعربي أو الإنجليزي').fill('toy');
  await dialog(page).getByRole('button', { name: /Toyota|تويوتا/ }).first().click();
  await page.getByLabel('الموديل', { exact: true }).click();
  await page.getByPlaceholder('دور بالعربي أو الإنجليزي').fill('coro');
  await dialog(page).getByRole('button', { name: /Corolla|كورولا/ }).first().click();
  const year = page.getByLabel('سنة الصنع');
  await expect(year).toBeEnabled();
  if ((await year.evaluate((e) => e.tagName)) === 'INPUT') await year.fill('2017');
  else { await year.click(); await dialog(page).getByRole('button', { name: '2017' }).click(); }
  await button(page, 'كمل').click();
  await page.getByLabel('المنطقة').selectOption({ index: 1 });
  await page.getByLabel(/الميزانية بالجنيه/).fill('٢٥٠٠');
  await button(page, 'كمل').click();
  await expect(page.getByRole('heading', { name: 'كومبروسر تكييف' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await button(page, 'انشر الطلب').click();
  await expect(page).toHaveURL(/\/market\/request\/[0-9a-f-]{36}$/);
  const saved = await rows('select title, budget_minor::int as budget, status, (select count(*)::int from storage.objects where bucket_id=\'marketplace-photos\' and name like \'%request/\' || r.id || \'%\') as photos from public.requests r where customer_id=$1', [me.id]);
  expect(saved).toHaveLength(2);
  expect(saved.find((r) => r.title === 'كومبروسر تكييف')).toMatchObject({ budget: 250000, status: 'searching', photos: 1 });
});

test('a half-written request survives a reload, is kept as a draft, continued, and deleted', async ({ open }) => {
  const me = await newPerson('Draft Buyer');
  const page = await open(me, '/new-request');
  await page.getByLabel('Spare part name').fill('Radiator');
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByLabel('Spare part name')).toHaveValue('Radiator');
  await button(page, 'Save as draft').click();
  await expect(page).toHaveURL(/\/market\/request\//);
  await page.getByRole('link', { name: 'Keep editing' }).first().click();
  await expect(page.getByLabel('Spare part name')).toHaveValue('Radiator');
  await page.goto(`${site}/requests?group=draft`);
  await page.getByRole('link', { name: 'Radiator' }).first().click();
  await button(page, /Delete draft/).click();
  await answer(page, 'Confirm');
  await expect(page).toHaveURL(/group=draft/);
  await expect(page.getByText('Radiator')).toHaveCount(0);
});

test('a request can be edited, widened, extended, shared with a guest, copied, and cancelled', async ({ open }) => {
  const me = await newPerson('Managing Buyer');
  const request = await newRequest(me);
  const page = await open(me, `/market/request/${request}`);
  await page.getByRole('link', { name: /Edit request/ }).click();
  await page.getByLabel('Spare part name').fill('Rear brake pads');
  for (let i = 0; i < 3; i++) await button(page, 'Next').click();
  await button(page, 'Save changes').click();
  await expect(page.getByRole('heading', { name: 'Rear brake pads' })).toBeVisible();
  await button(page, /Expand search/).click();
  await answer(page, 'Confirm');
  await expect(button(page, /Grow the radius to 25 km/)).toBeVisible();
  // When two changes collide, the database undoes one of them; the site sends it again by itself.
  let collisions = 0;
  await page.route('**/rpc/market_request_action', (route) => (route.request().method() === 'POST' && ++collisions === 1
    ? route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, json: { code: '40P01', message: 'deadlock detected', details: null, hint: null } }) : route.continue()));
  await button(page, /Extend search/).click();
  await answer(page, 'Confirm');
  await expect.poll(() => collisions).toBe(2);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  await expect.poll(async () => Number((await row('select radius_km from public.requests where id=$1', [request])).radius_km)).toBe(20);
  await button(page, /Share request/).click();
  await answer(page, 'Confirm');
  await answer(page, 'Copy link');
  await expect(page.getByText('Link copied.')).toBeVisible();
  const address = (await page.evaluate(() => navigator.clipboard.readText())).match(/\/market\/shared\/[\w-]+$/)![0];
  const guest = await open(null, address);
  await expect(guest.getByRole('heading', { name: 'Rear brake pads' })).toBeVisible();
  await button(page, /Turn off share link/).click();
  await answer(page, 'Confirm');
  await expect(button(page, /Turn off share link/)).toHaveCount(0);
  await guest.reload();
  await expect(guest.getByText('This link has expired or is not available.')).toBeVisible();
  await button(page, /Copy request/).click();
  await answer(page, 'Confirm');
  await expect(page).toHaveURL(/\/edit$/);
  await expect(page.getByLabel('Spare part name')).toHaveValue('Rear brake pads');
  await page.goto(`${site}/market/request/${request}`);
  await button(page, /Cancel request/).click();
  await answer(page, 'Confirm');
  await expect.poll(async () => (await row('select status from public.requests where id=$1', [request])).status).toBe('cancelled');
});

test('a store answers a request with an offer: draft, preview, send, change, withdraw', async ({ open }) => {
  const [buyer, seller] = await Promise.all([newPerson('Offer Buyer'), newPerson('Offer Seller')]);
  const store = await newStore(seller, 'Offer Parts');
  const request = await newRequest(buyer, { title: 'Water pump', part_group: 'other' });
  const page = await open(seller, `/market/store/${store}`, { role: 'seller' });
  const card = page.getByRole('article').filter({ hasText: 'Water pump' }).filter({ has: page.locator(`a[href$="${request}"]`) });
  await card.getByRole('button', { name: /Save request/ }).click();
  await button(page, 'Filter').click();
  await dialog(page).getByRole('button', { name: 'Saved', exact: true }).click();
  await answer(page, 'Show results');
  await expect(page.getByRole('article')).toHaveCount(1);
  await card.getByRole('link', { name: /Prepare offer/ }).click();
  await expect(page.getByRole('heading', { name: 'New offer' })).toBeVisible();
  await button(page, 'Send offer').click();
  await expect(page.getByText('Enter a name, valid price, and enough stock for the request.')).toBeVisible();
  await page.getByLabel('Unit price in EGP').fill('950');
  await page.getByLabel('Number in stock').fill('4');
  await page.getByLabel('Warranty in days').fill('60');
  await page.getByTestId('gallery').setInputFiles(await photo());
  await button(page, 'Save as draft').click();
  await expect(page.getByText('Offer draft saved.')).toBeVisible();
  await button(page, 'Check your offer').click();
  await expect(dialog(page).getByText(/950/).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await button(page, 'Send offer').click();
  await answer(page, 'Confirm');
  await expect(page.getByText('Offer sent to the customer.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Edit offer' })).toBeVisible();
  await page.getByLabel('Unit price in EGP').fill('900');
  await button(page, 'Update offer').click();
  await answer(page, 'Confirm');
  await expect(page.getByText('Offer updated.')).toBeVisible();
  const offer = await row('select id, status, price_minor::int as price from public.offers where request_id=$1', [request]);
  expect(offer).toMatchObject({ status: 'active', price: 90000 });
  const shopper = await open(buyer, `/market/request/${request}/offers`);
  await expect(shopper.getByText('Offer Parts').first()).toBeVisible();
  await expect(shopper.getByRole('article').locator('img').first()).toBeVisible();
  await button(page, /Withdraw offer/).click();
  await answer(page, 'Confirm');
  await expect.poll(async () => (await row('select status from public.offers where id=$1', [offer.id])).status).toBe('withdrawn');
  // The buyer's open page follows by itself.
  await expect(shopper.getByRole('article').getByText('Withdrawn')).toBeVisible();
});

test('a store replies to an urgent request, hides one and reports one', async ({ open }) => {
  const [buyer, seller] = await Promise.all([newPerson('Urgent Buyer'), newPerson('Urgent Seller')]);
  const store = await newStore(seller, 'Urgent Parts');
  const request = await newRequest(buyer, { title: 'Clutch cable', part_group: 'other', urgent: true });
  const page = await open(seller, `/market/store/${store}/request/${request}`, { role: 'seller' });
  await button(page, 'Available now').click();
  await answer(page, 'Confirm');
  await expect(page.getByRole('button', { name: 'Available now', pressed: true })).toBeVisible();
  await button(page, /Report request/).click();
  await dialog(page).getByRole('textbox').fill('bad');
  await answer(page, 'Send report');
  await expect(dialog(page).getByText('Enter at least 5 characters.')).toBeVisible();
  await dialog(page).getByRole('textbox').fill('This is a test report');
  await answer(page, 'Send report');
  await expect(page.getByText('Report sent.')).toBeVisible();
  await button(page, /Ignore request/).click();
  await answer(page, 'Confirm');
  await expect(page).toHaveURL(new RegExp(`/market/store/${store}$`));
  await expect(page.locator(`a[href$="${request}"]`)).toHaveCount(0);
});

test('a buyer sorts, filters and compares offers, saves, reports, declines one and chooses another', async ({ open }) => {
  const [buyer, one, two] = await Promise.all([newPerson('Choosing Buyer'), newPerson('First Seller'), newPerson('Second Seller')]);
  const [first, second] = await Promise.all([newStore(one, 'Cheap Parts'), newStore(two, 'Quality Parts')]);
  const request = await newRequest(buyer);
  const cheap = await newOffer(one, first, request, { price_minor: 80000, condition: 'used', delivery: false, delivery_minor: 0 });
  const good = await newOffer(two, second, request, { price_minor: 150000 });
  const page = await open(buyer, `/market/request/${request}/offers`);
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText('Cheap Parts');
  await page.getByLabel('Condition').first().selectOption('new');
  await button(page, 'Apply filters').click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Quality Parts');
  await button(page, 'Reset filters').click();
  await expect(cards).toHaveCount(2);
  for (const card of await cards.all()) await card.getByRole('button', { name: 'Compare' }).click();
  await button(page, /^Compare \(2\/3\)/).click();
  await expect(dialog(page).getByRole('table')).toContainText('Cheap Parts');
  await expect(dialog(page).getByRole('table')).toContainText('Quality Parts');
  await page.keyboard.press('Escape');
  await page.goto(`${site}/market/offer/${cheap.id}`);
  await button(page, 'Save offer').click();
  await expect(button(page, 'Remove from saved')).toBeVisible();
  await button(page, 'Report offer').click();
  await dialog(page).getByRole('textbox').fill('This is a test report');
  await answer(page, 'Send report');
  await expect(page.getByText('Report sent.')).toBeVisible();
  await button(page, 'Decline offer').click();
  await answer(page, 'Confirm');
  await expect(button(page, 'Decline offer')).toHaveCount(0);
  await page.goto(`${site}/market/offer/${good.id}`);
  await button(page, /^Choose offer only/).click();
  await answer(page, 'Confirm');
  await expect(button(page, /^Choose offer only/)).toHaveCount(0);
  expect((await row('select status from public.offers where id=$1', [cheap.id])).status).toBe('declined');
  expect((await row('select status from public.offers where id=$1', [good.id])).status).toBe('selected');
});

test('pickup: book, confirm, ask for more time, collect, review, and the store replies', async ({ open }) => {
  const [buyer, seller] = await Promise.all([newPerson('Pickup Buyer'), newPerson('Pickup Seller')]);
  const store = await newStore(seller, 'Pickup Parts');
  const request = await newRequest(buyer);
  const offer = await newOffer(seller, store, request);
  const page = await open(buyer, `/market/offer/${offer.id}`);
  await button(page, 'Request a booking').click();
  await answer(page, /^Pickup/);
  await answer(page, 'Confirm');
  await expect(page).toHaveURL(/\/interaction\/reservation\//);
  const id = page.url().split('/').pop()!;
  const shop = await open(seller, `/interaction/reservation/${id}`, { role: 'seller' });
  await button(shop, 'Confirm booking').click();
  await answer(shop, '24 hours');
  // The buyer's page hears about it without reloading.
  await expect(button(page, 'Confirm pickup')).toBeVisible();
  await button(page, /Request extension/).click();
  await answer(page, '12 hours');
  await expect(page.getByText('Extension requested')).toBeVisible();
  await button(shop, /Approve extension/).click();
  await expect(button(shop, /Approve extension/)).toHaveCount(0);
  await button(page, 'Confirm pickup').click();
  await answer(page, 'Confirm');
  await expect(button(page, 'Confirm pickup')).toHaveCount(0);
  expect((await row('select status from public.reservations where id=$1', [id])).status).toBe('completed');

  await page.goto(`${site}/interaction/reservation/${id}/review`);
  await expect(button(page, 'Send review')).toBeDisabled();
  for (const stars of await page.getByRole('radio', { name: '4 / 5' }).all()) await stars.check({ force: true });
  await page.getByLabel(/Write a review/).fill('Good part, quick pickup.');
  await page.locator('input[type=file]').setInputFiles(await photo('review.jpg'));
  await expect(button(page, 'Remove photo')).toBeVisible();
  await button(page, 'Send review').click();
  await expect(page.getByText('Review sent.')).toBeVisible();
  await shop.goto(`${site}/interaction/store/${store}/reviews`);
  await expect(shop.getByText('Good part, quick pickup.')).toBeVisible();
  await expect(shop.getByText('4.0 / 5')).toBeVisible();
  await button(shop, 'Reply').click();
  await dialog(shop).getByRole('textbox').fill('Thank you');
  await answer(shop, 'Send reply');
  // The list refreshes just before the dialog closes, so for a moment the words are in both.
  await expect(shop.getByRole('paragraph').filter({ hasText: 'Thank you' })).toBeVisible();
  await button(shop, 'Report').click();
  await dialog(shop).getByRole('textbox').fill('This is a test report');
  await answer(shop, 'Send report');
  await expect(shop.getByText('Report sent.')).toBeVisible();
});

test('delivery: arrival time, on the way, arrived, and handed over with the code', async ({ open }) => {
  const [buyer, seller] = await Promise.all([newPerson('Delivery Buyer'), newPerson('Delivery Seller')]);
  const store = await newStore(seller, 'Delivery Parts');
  const { id } = await newBooking(buyer, seller, store, 'delivery', false);
  const shop = await open(seller, `/interaction/reservation/${id}`, { role: 'seller' });
  await button(shop, 'Confirm delivery').click();
  await dialog(shop).getByRole('textbox').fill('0');
  await answer(shop, 'Confirm');
  await expect(dialog(shop).getByText('Enter a duration from one minute to seven days.')).toBeVisible();
  await dialog(shop).getByRole('textbox').fill('45');
  await answer(shop, 'Confirm');
  await button(shop, 'Start delivery').click();
  await button(shop, 'Mark as arrived').click();
  await answer(shop, 'Confirm');
  await expect(button(shop, 'Enter delivery code')).toBeVisible();
  const page = await open(buyer, `/interaction/reservation/${id}`);
  const code = String(((await buyer.rpc('market_reservation_details', { p_reservation: id })) as { delivery_code: string }).delivery_code);
  expect(code).toMatch(/^\d{6}$/);
  await expect(page.getByText(new RegExp(code.split('').join('\\s*')))).toBeVisible();
  await button(shop, 'Enter delivery code').click();
  await dialog(shop).getByRole('textbox').fill(code === '111111' ? '222222' : '111111');
  await answer(shop, 'Confirm');
  await expect(shop.getByRole('alert').filter({ hasText: /\w/ }).first()).toBeVisible();
  await button(shop, 'Enter delivery code').click();
  await dialog(shop).getByRole('textbox').fill(code);
  await answer(shop, 'Confirm');
  await expect(button(shop, 'Enter delivery code')).toHaveCount(0);
  await expect.poll(async () => (await row('select status from public.reservations where id=$1', [id])).status).toBe('completed');
});

test('a store refuses a booking with a reason, and a buyer cancels one', async ({ open }) => {
  const [buyer, seller] = await Promise.all([newPerson('Cancel Buyer'), newPerson('Cancel Seller')]);
  const store = await newStore(seller, 'Cancel Parts');
  const refused = await newBooking(buyer, seller, store, 'pickup', false);
  const shop = await open(seller, `/interaction/store/${store}/reservations`, { role: 'seller' });
  await shop.getByRole('article').getByRole('link').first().click();
  await button(shop, /Decline booking/).click();
  await dialog(shop).getByRole('textbox').fill('Sold this morning');
  await answer(shop, 'Decline booking');
  await expect(shop.getByText('Sold this morning')).toBeVisible();
  expect((await row('select status from public.reservations where id=$1', [refused.id])).status).toBe('rejected');
  const second = await newBooking(buyer, seller, store, 'pickup', true);
  const page = await open(buyer, '/interaction/reservations');
  await page.locator(`a[href$="${second.id}"]`).click();
  await button(page, /Cancel booking/).click();
  await answer(page, 'Confirm');
  await expect(button(page, /Cancel booking/)).toHaveCount(0);
  expect((await row('select status from public.reservations where id=$1', [second.id])).status).toBe('cancelled');
});

test('a store adds a product, a guest finds it, then it is hidden and removed', async ({ open }) => {
  const seller = await newPerson('Product Seller');
  const store = await newStore(seller, 'Product Parts');
  const name = `Turbo hose ${Date.now()}`;
  const page = await open(seller, `/market/store/${store}/product/new`, { role: 'seller' });
  await button(page, 'Save product').click();
  await expect(page.getByRole('textbox', { name: 'Product name' })).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Product name').fill(name);
  await page.getByLabel('Price in EGP').fill('640');
  await page.getByTestId('gallery').setInputFiles(await photo());
  await page.getByLabel('Contact mobile number').fill('01001234567');
  await button(page, 'Save product').click();
  await expect(page.getByText('Your product is now visible to buyers.')).toBeVisible();
  const { id } = await row('select id from public.products where store_id=$1', [store]);

  const guest = await open(null, `/market/products?q=${encodeURIComponent(name)}`);
  await expect(guest.getByRole('link', { name })).toBeVisible();
  await button(guest, 'Save search').click();
  await expect(guest.getByText('Search saved.')).toBeVisible();
  await guest.getByRole('link', { name }).click();
  await expect(guest.getByRole('heading', { name })).toBeVisible();
  await button(guest, 'Save product').click();
  await expect(button(guest, 'Remove saved product')).toBeVisible();

  await page.goto(`${site}/market/store/${store}/product/${String(id)}`);
  // The number is kept with its country code, which the field already shows beside it.
  await expect(page.getByLabel('Contact mobile number')).toHaveValue('010 0123 4567');
  await page.getByRole('switch', { name: /Show to buyers/ }).click();
  await button(page, 'Save product').click();
  await expect(page.getByText('Saved and hidden from buyers.')).toBeVisible();
  await guest.goto(`${site}/market/products?q=${encodeURIComponent(name)}`);
  await expect(guest.getByRole('link', { name: 'Request a spare part' }).first()).toBeVisible();
  await expect(guest.getByRole('link', { name, exact: true })).toHaveCount(0);
  await page.goto(`${site}/market/store/${store}/product/${String(id)}`);
  await button(page, 'Remove product').click();
  await answer(page, 'Remove');
  await expect(page).toHaveURL(/\/products$/);
  await expect(page.getByText(name)).toHaveCount(0);
});

test('a buyer asks about a product in a chat, and the store answers', async ({ open }) => {
  const [buyer, seller] = await Promise.all([newPerson('Asking Buyer'), newPerson('Answering Seller')]);
  const store = await newStore(seller, 'Chat Parts');
  const id = await newProduct(seller, store);
  const page = await open(buyer, `/market/product/${id}`);
  await button(page, 'Chat in the app').click();
  await expect(page).toHaveURL(/\/interaction\/chat\//);
  const box = (who: typeof page) => who.getByRole('textbox', { name: 'Write a message' });
  // A message that could not leave is kept and can be sent again.
  await page.route('**/rpc/send_market_message', (route) => route.abort());
  await box(page).fill('Is it still there?');
  await page.keyboard.press('Enter');
  await expect(button(page, 'Retry message')).toBeVisible();
  await page.unroute('**/rpc/send_market_message');
  await button(page, 'Retry message').click();
  await expect(button(page, 'Retry message')).toHaveCount(0);
  const shop = await open(seller, new URL(page.url()).pathname, { role: 'seller' });
  await expect(shop.locator('ol li').filter({ hasText: 'Is it still there?' })).toHaveCount(1);
  await box(shop).fill('Yes, come any time.');
  await shop.keyboard.press('Enter');
  await expect(page.locator('ol li').filter({ hasText: 'Yes, come any time.' })).toBeVisible();
});

test('store settings: receiving, part types, branch place and delivery fees', async ({ open }) => {
  const seller = await newPerson('Settings Seller');
  const store = await newStore(seller, 'Settings Parts');
  const page = await open(seller, `/market/store/${store}/settings`, { role: 'seller' });
  await page.getByRole('switch', { name: /Receive requests/ }).click();
  await expect(page.getByRole('switch', { name: /Receive requests/ })).not.toBeChecked();
  await page.goto(`${site}/market/store/${store}`);
  await expect(page.getByText('Requests paused').first()).toBeVisible();
  await page.goto(`${site}/market/store/${store}/settings`);
  await page.getByRole('switch', { name: /Receive requests/ }).click();
  await expect(page.getByRole('switch', { name: /Receive requests/ })).toBeChecked();
  await page.getByRole('switch', { name: /Turn on delivery/ }).click();
  await page.getByLabel('Delivery fee in EGP').fill('35');
  await button(page, 'Save delivery setting').click();
  await expect(button(page, 'Remove city setting')).toBeVisible();
  await button(page, /Abbas El Akkad/).click();
  await dialog(page).getByLabel('Latitude').fill('200');
  await answer(page, 'Save');
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByLabel('Latitude').fill('30.061');
  await answer(page, 'Save');
  await expect(page.getByText(/30\.061/)).toBeVisible();
});

test('the free trial starts once', async ({ open }) => {
  const seller = await newPerson('Trial Seller');
  const store = await newStore(seller, 'Trial Parts');
  const page = await open(seller, `/market/store/${store}/subscription`, { role: 'seller' });
  await button(page, /^Start free trial/).click();
  await expect(page.getByText('Your 7-day free Basic trial has started.')).toBeVisible();
  await expect(button(page, /^Start free trial/)).toHaveCount(0);
});

test('Part Radar watches a part, tells the buyer, and stops', async ({ open }) => {
  const [buyer, seller] = await Promise.all([newPerson('Radar Buyer'), newPerson('Radar Seller')]);
  const page = await open(buyer, '/market/radar');
  await button(page, 'Watch this part').click();
  await expect(page.getByText('Enter at least 2 letters.')).toBeVisible();
  await page.getByLabel('Part name').fill('Zebra gearbox');
  await button(page, 'Watch this part').click();
  await expect(page.getByText('We will tell you when it is available.').first()).toBeVisible();
  await expect(page.getByText('1 / 10')).toBeVisible();
  const store = await newStore(seller, 'Radar Parts');
  const other = await newPerson('Other Buyer');
  await newOffer(seller, store, await newRequest(other, { title: 'Zebra gearbox', part_group: 'other' }), { title: 'Zebra gearbox' });
  await page.goto(`${site}/interaction/notifications`);
  await expect(page.getByText(/Zebra gearbox/).first()).toBeVisible();
  await page.goto(`${site}/market/radar`);
  await button(page, 'Stop watching').click();
  await expect(page.getByText('Not watching any parts')).toBeVisible();
});

test('notifications: read one, read all, undo a deletion, delete', async ({ open }) => {
  const [buyer, seller] = await Promise.all([newPerson('Notified Buyer'), newPerson('Notifying Seller')]);
  const store = await newStore(seller, 'News Parts');
  const request = await newRequest(buyer);
  const offer = await newOffer(seller, store, request);
  await newOffer(seller, store, await newRequest(buyer, { title: 'Oil filter', part_group: 'filters' }), { title: 'Oil filter' });
  const page = await open(buyer, '/interaction/notifications');
  const items = page.getByRole('article');
  await expect(items).toHaveCount(2);
  await items.filter({ hasText: 'Front brake pads' }).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(offer.id));
  await page.goBack();
  await expect(items.filter({ hasText: 'Unread' })).toHaveCount(1);
  await button(page, 'Mark all as read').click();
  await expect(items.filter({ hasText: 'Unread' })).toHaveCount(0);
  await items.first().getByRole('button', { name: 'Delete notification' }).click();
  await expect(items).toHaveCount(1);
  await button(page, 'Undo').click();
  await expect(items).toHaveCount(2);
  await items.first().getByRole('button', { name: 'Delete notification' }).click();
  await expect(items).toHaveCount(1);
  await page.getByRole('link', { name: 'Home', exact: true }).first().click(); // leaving deletes it for real
  await expect.poll(async () => (await rows('select 1 from public.notifications where user_id=$1 and dismissed_at is null', [buyer.id])).length).toBe(1);
});

test('support: a ticket is opened and answered', async ({ open }) => {
  const me = await newPerson('Support Person');
  const page = await open(me, '/interaction/support');
  await button(page, 'New support ticket').click();
  await button(page, 'Send ticket').click();
  await expect(page.getByText('Enter at least 5 characters.')).toBeVisible();
  await page.getByLabel('Subject').fill('A question about a booking');
  await page.getByLabel('Message').fill('Can I change the time?');
  await button(page, 'Add website version and browser to the message').click();
  await button(page, 'Send ticket').click();
  await expect(page).toHaveURL(/\/interaction\/support\/[0-9a-f-]{36}/);
  await expect(page.getByText('Can I change the time?')).toBeVisible();
  await page.getByLabel('Your reply').fill('Adding one more detail.');
  await button(page, 'Send reply').click();
  await expect(page.locator('ol').getByText('Adding one more detail.')).toBeVisible();
});

test('people cannot open what belongs to somebody else', async ({ open }) => {
  const [buyer, stranger, seller] = await Promise.all([newPerson('Private Buyer'), newPerson('Curious Stranger'), newPerson('Private Seller')]);
  const store = await newStore(seller, 'Private Parts');
  const { id, request, offer } = await newBooking(buyer, seller, store, 'pickup', true);
  const page = await open(stranger, '/home');
  for (const path of [`/market/request/${request}`, `/market/offer/${offer}`, `/interaction/reservation/${id}`, `/market/store/${store}`, `/market/store/${store}/settings`]) {
    await page.goto(site + path);
    await expect(button(page, 'Try again').or(page.getByRole('main').getByRole('alert')).first(), path).toBeVisible();
    await expect(page.getByText('Front brake pads'), path).toHaveCount(0);
  }
});
