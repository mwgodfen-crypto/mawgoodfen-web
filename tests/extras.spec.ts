// Parts the backend keeps switched off until the Admin turns them on, and the finer points of a chat.
// The switches are turned on in the local test database for this file, then put back.
import { picture, sql } from '../scripts/local/api.mjs';
import { answer, button, dialog, expect, newPerson, newProduct, newRequest, newStore, test } from './people';
import { site, useSession } from './session';

const photo = async (name: string) => ({ name, mimeType: 'image/jpeg', buffer: await picture('automotive') });
const one = async (text: string, values: unknown[]) => ((await sql(text, values)) as unknown as Record<string, unknown>[])[0]!;
const switches = ['seller_payments_in_app', 'image_recognition', 'voice_search'];
const turn = async (on: boolean) => {
  await sql('update public.feature_flags set enabled=$1 where id=any($2)', [on, switches]);
  await sql("update public.payment_methods set enabled=$1 where id='vodafone-cash'", [on]);
};
test.describe.configure({ mode: 'serial' });
test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } });
test.beforeAll(() => turn(true));
test.afterAll(() => turn(false));

test('a buyer boosts a request with a transfer, then cancels the boost', async ({ open }) => {
  const me = await newPerson('Boost Buyer');
  const request = await newRequest(me);
  const page = await open(me, `/market/request/${request}`);
  await button(page, 'Boost this request').click();
  await dialog(page).getByLabel('Amount in EGP').fill('10');
  await expect(dialog(page).getByText('Enter an amount from 25 to 25,000 EGP.')).toBeVisible();
  await dialog(page).getByLabel('Amount in EGP').fill('500');
  await expect(button(page, 'Send for review')).toBeDisabled();
  await dialog(page).getByLabel('Transaction reference after paying').fill('TEST-REF-1');
  await answer(page, 'Send for review');
  await expect(page.getByText(/^Sent for review/)).toBeVisible();
  expect(await one('select status, amount_minor::int as amount, payer_reference from public.request_boosts where request_id=$1', [request])).toEqual({ status: 'pending', amount: 50000, payer_reference: 'TEST-REF-1' });
  await button(page, 'Cancel boost').click();
  await answer(page, 'Cancel boost');
  await expect(button(page, 'Boost this request')).toBeVisible();
});

test('a store pays for a plan with a screenshot, then withdraws the payment', async ({ open }) => {
  const seller = await newPerson('Paying Seller');
  const store = await newStore(seller, 'Paying Parts');
  const page = await open(seller, `/market/store/${store}/subscription`, { role: 'seller' });
  await button(page, 'Subscribe').first().click();
  await expect(button(page, 'Upload the screenshot first')).toBeDisabled();
  await page.getByTestId('proof').setInputFiles(await photo('transfer.jpg'));
  await dialog(page).getByLabel(/Transaction number/).fill('TEST-REF-2');
  await answer(page, 'Send for review');
  await expect(page.getByText(/^Transfer received/)).toBeVisible();
  const payment = await one('select status, proof_path from public.seller_payments where store_id=$1', [store]);
  expect(payment.status).toBe('pending');
  expect(await one("select 1 as kept from storage.objects where bucket_id='payment-proofs' and name=$1", [payment.proof_path])).toEqual({ kept: 1 });
  await button(page, 'Cancel request').click();
  await answer(page, 'Cancel request');
  await expect(button(page, 'Cancel request')).toHaveCount(0);
});

test('photo and voice help fill in a request only after the person agrees', async ({ open }) => {
  const me = await newPerson('Assisted Buyer');
  const page = await open(me, '/new-request');
  // The real service is outside this project, so its answer is played back here.
  const sent: { kind: string; consent: string; data: string }[] = [];
  await page.route('**/functions/v1/market-assist', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const body = route.request().postDataJSON() as (typeof sent)[number];
    sent.push(body);
    await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: body.kind === 'image' ? { name: 'Alternator', part_number: 'AL-77', specifications: '12V', group: 'electrical', alternatives: '' } : { text: 'Alternator for a Corolla, 90 amps' } });
  });
  await page.getByTestId('gallery').setInputFiles(await photo('part.jpg'));
  await button(page, 'Analyze part photo').click();
  expect(sent).toHaveLength(0);
  await dialog(page).getByRole('button').filter({ hasNotText: 'Cancel' }).last().click();
  await expect(dialog(page).getByLabel('Part name')).toHaveValue('Alternator');
  await answer(page, 'Use details');
  await expect(page.getByLabel('Spare part name')).toHaveValue('Alternator');
  await button(page, 'Describe by voice').click();
  await dialog(page).getByRole('button', { name: /record|start/i }).click();
  await expect(dialog(page).getByText(/Recording… 2/)).toBeVisible();
  await answer(page, 'Stop recording');
  await answer(page, 'Transcribe');
  await expect(dialog(page).getByLabel('Transcript')).toHaveValue(/90 amps/);
  await answer(page, 'Use details');
  expect(sent.map((s) => [s.kind, s.consent])).toEqual([['image', 'media-ai-v1'], ['voice', 'media-ai-v1']]);
  expect(Buffer.from(sent[1]!.data, 'base64').subarray(0, 4).toString()).toBe('RIFF');
});

test('a chat: quick reply, photo, reply to a message, mute, report and block', async ({ open }) => {
  const [buyer, seller] = await Promise.all([newPerson('Chatty Buyer'), newPerson('Chatty Seller')]);
  const store = await newStore(seller, 'Chatty Parts');
  const page = await open(buyer, `/market/product/${await newProduct(seller, store)}`);
  await button(page, 'Chat in the app').click();
  await expect(page).toHaveURL(/\/interaction\/chat\//);
  const messages = page.locator('ol li');
  await page.getByRole('region', { name: 'Conversation' }).getByRole('button').filter({ hasText: /\?|available/i }).first().click();
  await page.keyboard.press('Enter');
  await expect(messages).toHaveCount(1);
  await page.getByTestId('chat-photo').setInputFiles(await photo('chat.jpg'));
  await expect(messages).toHaveCount(2);
  await expect(messages.nth(1).locator('img')).toBeVisible();
  await messages.first().hover();
  await messages.first().getByRole('button', { name: 'Reply' }).click();
  await page.getByRole('textbox', { name: 'Write a message' }).fill('One more question');
  await page.keyboard.press('Enter');
  await expect(messages.nth(2)).toContainText('One more question');
  const option = async (name: string) => { await button(page, 'Chat options').click(); await page.getByRole('menuitem', { name, exact: true }).click(); };
  await option('Mute');
  await button(page, 'Chat options').click();
  await expect(page.getByRole('menuitem', { name: 'Unmute' })).toBeVisible();
  await page.keyboard.press('Escape');
  await option('Report chat');
  await dialog(page).getByRole('textbox').fill('This is a test report');
  await answer(page, 'Send report');
  await expect(page.getByText('Report sent.')).toBeVisible();
  await option('Block');
  await answer(page, 'Confirm');
  await expect(page.getByText('This chat is closed.')).toBeVisible();
  await option('Unblock');
  await answer(page, 'Confirm');
  await expect(page.getByRole('textbox', { name: 'Write a message' })).toBeEditable();
});

// The server writes the page first. When its day or its hour was not the visitor's, React threw the page away and drew it again.
for (const timezoneId of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Africa/Cairo'])
  test(`Home says the same day and greeting on the server and in ${timezoneId}`, async ({ browser }) => {
    const context = await browser.newContext({ timezoneId });
    await useSession(context, null, { locale: 'en' });
    const page = await context.newPage();
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    const sent = await (await page.goto(`${site}/home`))!.text();
    const today = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date());
    expect(sent).toContain(today);
    await expect(page.getByText(today, { exact: true })).toBeVisible();
    await page.waitForTimeout(1500);
    expect(problems).toEqual([]);
    await context.close();
  });
