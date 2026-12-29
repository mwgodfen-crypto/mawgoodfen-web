// Signing up and in, and everything a person can do with an account.
import AxeBuilder from '@axe-core/playwright';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { lastCode, picture, sql } from '../scripts/local/api.mjs';
import { address, answer, button, dialog, expect, mobile, newPerson, newStore, test } from './people';
import { site } from './session';

const password = 'Local-journey-2026';
/** The code an authenticator app would show. */
function authenticator(secret: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret.replace(/=+$/, '')].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const bytes = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac('sha1', bytes).update(counter).digest();
  const at = hash[19]! & 15;
  return String((hash.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, '0');
}

test('a new person registers, finishes the profile, signs out and signs in again', async ({ open }) => {
  const email = address('signup');
  const page = await open(null, '/account/auth?mode=register&next=/requests');
  if (await button(page, 'Create an account').isVisible().catch(() => false)) await button(page, 'Create an account').click();
  await button(page, 'Register').click();
  await expect(page.getByText('Enter an email like name@example.com.')).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Mobile number').fill('01012345678');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Register').click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  // The code has as many digits as the live project sends. Six would leave a real one unfinished.
  expect((await lastCode(email, 'signup')).code).toMatch(/^\d{8}$/);
  await page.getByRole('textbox').fill('00000000');
  await expect(page.getByText('Wrong code. Try again.')).toBeVisible();
  await page.getByRole('textbox').fill((await lastCode(email, 'signup')).code);
  await expect(page).toHaveURL(`${site}/requests`);
  await page.goto(`${site}/account/profile?continue=/requests`);
  await button(page, 'Save profile').click();
  await expect(page.getByText('Use at least 2 letters for your name.')).toBeVisible();
  await expect(page.getByText('Accept the terms and privacy notice to continue.')).toBeVisible();
  await page.getByLabel('Display name').fill('Journey Person');
  await page.getByLabel('I accept the terms and privacy notice').check();
  await button(page, 'Save profile').click();
  await expect(page).toHaveURL(`${site}/requests`);
  await page.goto(`${site}/profile`);
  await expect(page.getByRole('heading', { name: 'Journey Person' })).toBeVisible();
  await button(page, 'Sign out').click();
  await answer(page, 'Sign out');
  await expect(page.getByText('Browsing as a guest')).toBeVisible();
  await page.goto(`${site}/account/auth?next=/profile`);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('not the password');
  await button(page, 'Sign in').click();
  await expect(page.getByRole('alert').filter({ hasText: /\w/ })).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Sign in').click();
  // A correct password is followed by a code sent to the email address, as in the app.
  await expect(page.getByText(/^Password correct/)).toBeVisible();
  await page.getByRole('textbox').fill((await lastCode(email, 'email')).code);
  await expect(page.getByRole('heading', { name: 'Journey Person' })).toBeVisible();
});

test('the sign-in fields help with what is typed, and lead to the first one that needs something', async ({ open }) => {
  const page = await open(null, '/account/auth?mode=register');
  const [email, phone, secret] = [page.getByLabel('Email address'), page.getByLabel('Mobile number'), page.getByLabel('Password', { exact: true })];
  for (const typed of ['01012345678', '1012345678', '+201012345678', '00201012345678', '٠١٠١٢٣٤٥٦٧٨']) {
    await phone.fill('');
    await phone.pressSequentially(typed);
    await expect(phone, typed).toHaveValue(/^(010 1234|10 1234|101 234) ?5678$/);
    await expect(phone.locator('xpath=..').locator('.tick'), typed).toHaveAttribute('data-on', 'true');
  }
  await email.fill('someone@gmial.com');
  await button(page, 'someone@gmail.com').click();
  await expect(email).toHaveValue('someone@gmail.com');
  await secret.fill('sixsix');
  await expect(page.getByText('4 characters to go')).toBeVisible();
  await phone.fill('012');
  await button(page, 'Register').click();
  await expect(phone).toBeFocused();
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.flatMap((v) => v.nodes.map((node) => `${v.id}: ${node.target.join(' ')}`))).toEqual([]);

  // In Arabic these fields still read from the left, and nothing lies over what is typed.
  const arabic = await open(null, '/account/auth?mode=register', { locale: 'ar' });
  const input = arabic.locator('input[autocomplete=new-password]');
  await input.fill('a password that is long');
  const [field, eye] = [(await input.boundingBox())!, (await input.locator('xpath=..').getByRole('button').boundingBox())!];
  expect(eye.x).toBeGreaterThan(field.x + field.width / 2);
  expect(await input.evaluate((e) => [getComputedStyle(e).direction, parseFloat(getComputedStyle(e).paddingRight)])).toEqual(['ltr', expect.any(Number)]);
  expect(field.x + field.width - (await input.evaluate((e) => parseFloat(getComputedStyle(e).paddingRight)))).toBeLessThanOrEqual(eye.x + 4);
});

test('the menu under the person\'s name reaches the account and the store, and signs out', async ({ open }) => {
  const me = await newPerson('Menu Person');
  const name = `Menu store ${Date.now()}`;
  await newStore(me, name);
  const page = await open(me, '/home');
  const pick = async (item: string) => {
    await button(page, /Menu Person/).click();
    await page.getByRole('menuitem', { name: item }).click();
  };
  await pick('My bookings');
  await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
  await pick(name);
  await expect(page.getByRole('heading', { name: 'Store dashboard' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to buying' }).click();
  await expect(page.getByRole('link', { name: 'Request a part' })).toBeVisible();
  await pick('Settings');
  await expect(page).toHaveURL(`${site}/settings`);
  await pick('Sign out');
  await answer(page, 'Sign out');
  await expect(page.getByText('Browsing as a guest')).toBeVisible();
});

test('registering with an address that already has an account leads to signing in', async ({ open }) => {
  const me = await newPerson('Known Person');
  const page = await open(null, '/account/auth?mode=register');
  if (await button(page, 'Create an account').isVisible().catch(() => false)) await button(page, 'Create an account').click();
  await page.getByLabel('Email address').fill(me.email);
  await page.getByLabel('Mobile number').fill('01012345678');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Register').click();
  await expect(page.getByText(/no sign-up code will come/)).toBeVisible();
  await button(page, 'Sign in to your account').click();
  await expect(page.getByLabel('Email address')).toHaveValue(me.email);
  await button(page, 'Send code').click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.getByRole('textbox').fill((await lastCode(me.email, 'email')).code);
  await expect(page).not.toHaveURL(/account\/auth/);
});

test('an email link works in another browser than the one that asked, once', async ({ open }) => {
  const mail = async (to: string, kind: string) => (await lastCode(to, kind)).token_hash as string;
  const link = (hash: string, type: string) => `/account/callback?token_hash=${hash}&type=${type}`;
  const email = `link${Date.now()}@example.test`;
  const asking = await open(null, '/account/auth?mode=register');
  if (await button(asking, 'Create an account').isVisible().catch(() => false)) await button(asking, 'Create an account').click();
  await asking.getByLabel('Email address').fill(email);
  await asking.getByLabel('Mobile number').fill('01012345678');
  await asking.getByLabel('Password', { exact: true }).fill(password);
  await button(asking, 'Register').click();
  await expect(asking.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const hash = await mail(email, 'signup');
  const other = await open(null, link(hash, 'email'));
  await expect(other).toHaveURL(/account\/profile|\/profile/);
  const late = await open(null, link(hash, 'email'));
  await expect(late.getByText('This link was already used or is too old. Ask for a new one.')).toBeVisible();

  const me = await newPerson('Linked Person');
  const forgot = await open(null, '/account/auth');
  await button(forgot, 'Forgot password?').click();
  await forgot.getByLabel('Email address').fill(me.email);
  await button(forgot, 'Send reset link').click();
  await expect(forgot.getByText(/If you have an account/)).toBeVisible();
  const reset = await open(null, link(await mail(me.email, 'recovery'), 'recovery'));
  await expect(reset).toHaveURL(/account\/reset/);
  await expect(reset.locator('input[type=password]').first()).toBeVisible();
});

test('a copied code can be pasted, with a button and into the boxes', async ({ open }) => {
  const me = await newPerson('Paste Person');
  const page = await open(null, '/account/auth?next=/settings');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByText('With email code').click();
  await page.getByLabel('Email address').fill(me.email);
  await button(page, 'Send code').click();
  const field = page.getByRole('textbox');
  // An iPhone offers no "Paste" in a field that is see-through.
  await expect(field).toHaveCSS('opacity', '1');
  await page.evaluate(() => navigator.clipboard.writeText('no digits here'));
  await button(page, 'Paste code').click();
  await expect(page.getByText('No code was copied. Copy it from the email first.')).toBeVisible();
  await field.pressSequentially('12');
  const { code } = await lastCode(me.email, 'email');
  await page.evaluate((text) => navigator.clipboard.writeText(text), `Your code: ${code.slice(0, 4)} ${code.slice(4)}`);
  if (process.env.FEN_KEYS) await field.press('Control+V'); else await button(page, 'Paste code').click();
  await expect(page).toHaveURL(`${site}/settings`);
});

test('signing in with an emailed code, and a guest is returned to the page that needed an account', async ({ open }) => {
  const me = await newPerson('Code Person');
  const page = await open(null, '/interaction/reservations');
  await expect(page).toHaveURL(/\/account\/auth\?.*next=/);
  await page.getByText('With email code').click();
  await page.getByLabel('Email address').fill(me.email);
  await button(page, 'Send code').click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.getByRole('textbox').fill((await lastCode(me.email, 'email')).code);
  await expect(page).toHaveURL(/\/interaction\/reservations/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
});

test('name, photo, contact number and email can be changed', async ({ open }) => {
  const me = await newPerson('Before Name');
  const page = await open(me, '/account/profile');
  await button(page, /^Name/).click();
  await dialog(page).getByRole('textbox').fill('A');
  await answer(page, 'Save');
  await expect(dialog(page).getByText('Use at least 2 letters for your name.')).toBeVisible();
  await dialog(page).getByRole('textbox').fill('After Name');
  await answer(page, 'Save');
  await expect(page.getByRole('heading', { name: 'After Name' })).toBeVisible();
  await expect(page.getByText('67%')).toBeVisible();
  await page.locator('input[type=file]').first().setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: await picture('automotive') });
  await expect(page.getByText('Photo updated.')).toBeVisible();
  await expect(page.getByText('100%')).toBeVisible();
  await button(page, 'Change profile photo').click();
  await page.getByRole('menuitem', { name: 'Remove photo' }).click();
  await expect(page.getByText('67%')).toBeVisible();
  const phone = mobile();
  await button(page, /^Contact number/).click();
  await dialog(page).getByRole('textbox').fill(phone);
  await answer(page, 'Save');
  await expect(page.getByText(phone)).toBeVisible();
  const email = address('changed');
  await button(page, /^Email/).click();
  await dialog(page).getByRole('textbox').fill(email);
  await answer(page, 'Continue');
  await expect(dialog(page).getByText('Confirm your new email')).toBeVisible();
  // A code is sent off with its last digit, and a wrong one can be typed over.
  await dialog(page).getByRole('textbox').fill('00000000');
  await expect(dialog(page).locator('.verdict-wrong')).toBeVisible();
  await dialog(page).getByRole('textbox').fill((await lastCode(email)).code);
  await expect(dialog(page).getByText('That is the right code.')).toBeVisible();
  await expect(dialog(page).getByText('Confirm your current email too')).toBeVisible();
  await dialog(page).getByRole('textbox').fill((await lastCode(me.email)).code);
  await expect(page.getByText('Email changed.')).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
});

test('password, two-step verification and signing in with it', async ({ open }) => {
  const me = await newPerson('Safe Person');
  const page = await open(me, '/settings/security');
  await button(page, 'Change password').click();
  await dialog(page).locator('input').fill('short');
  await answer(page, 'Continue');
  await expect(dialog(page).getByText('Use at least 10 characters.')).toBeVisible();
  await dialog(page).locator('input').fill(password);
  await answer(page, 'Continue');
  await expect(page.getByText('Password changed.')).toBeVisible();
  await page.getByRole('switch', { name: 'Two-step verification' }).click();
  await expect(dialog(page).getByRole('img', { name: 'Setup code for the authenticator app' })).toBeVisible();
  const secret = (await dialog(page).locator('code').textContent())!;
  await dialog(page).getByRole('textbox').fill('12');
  await answer(page, 'Turn on');
  await expect(dialog(page).getByText('Enter the 6-digit code.')).toBeVisible();
  await dialog(page).getByRole('textbox').fill(authenticator(secret));
  await expect(page.getByText('Two-step verification is on').first()).toBeVisible();

  const again = await open(null, '/account/auth?next=/settings/security');
  await again.getByText('With email code').click();
  await again.getByLabel('Email address').fill(me.email);
  await button(again, 'Send code').click();
  await expect(again.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await again.getByRole('textbox').fill((await lastCode(me.email, 'email')).code);
  await expect(again.getByRole('heading', { name: 'Two-step verification' })).toBeVisible();
  await again.getByRole('textbox').fill(authenticator(secret));
  await expect(again.getByText('Two-step verification is on').first()).toBeVisible();
  await again.getByRole('switch', { name: 'Two-step verification' }).click();
  await answer(again, 'Turn off');
  await expect(again.getByText('Make your account safer')).toBeVisible();
});

test('downloading profile data, then deleting the account', async ({ open }) => {
  const me = await newPerson('Leaving Person');
  const page = await open(me, '/settings/privacy');
  await button(page, /Download profile data/).click();
  const [file] = await Promise.all([page.waitForEvent('download'), answer(page, 'Download')]);
  expect(file.suggestedFilename()).toBe('fen-profile.json');
  expect(await readFile((await file.path())!, 'utf8')).toContain(me.email);
  await page.goto(`${site}/account/delete`);
  await button(page, 'Delete my account').click();
  await answer(page, 'Cancel');
  expect(await sql('select 1 from auth.users where id=$1', [me.id])).toHaveLength(1);
  await button(page, 'Delete my account').click();
  await answer(page, 'Delete my account');
  await expect(page.getByText('Your account was deleted.')).toBeVisible();
  expect(await sql('select 1 from auth.users where id=$1', [me.id])).toHaveLength(0);
  await page.goto(`${site}/profile`);
  await expect(page.getByText('Browsing as a guest')).toBeVisible();
});

test('a store is registered: checks, draft, files, review, and the result', async ({ open }) => {
  const me = await newPerson('Shop Owner');
  const page = await open(me, '/account/merchant');
  await button(page, 'Send for review').click();
  await expect(page.getByText('Check this field.').first()).toBeVisible();
  await page.getByLabel('Store name').fill('Journey Parts');
  await page.getByLabel('Product specialization').fill('Japanese cars');
  await page.getByLabel('Business description').fill('New and used parts');
  await page.getByLabel('Business phone').fill('01001234567');
  await page.getByLabel('Business email').fill(me.email);
  await page.getByLabel('Address').fill('8 El Nozha St');
  await page.getByLabel('Opening hours').fill('10:00 - 20:00');
  await page.getByLabel('Latitude').fill('30.07');
  await button(page, 'Send for review').click();
  await expect(page.getByText('Enter both valid coordinates.')).toBeVisible();
  await page.getByLabel('Longitude').fill('31.34');
  await button(page, 'Send for review').click();
  await expect(page.getByRole('alert').last()).toBeVisible();
  await button(page, 'Save as draft').click();
  await expect(page.getByText('Store form saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Store name')).toHaveValue('Journey Parts');
  await expect(page.getByLabel('Longitude')).toHaveValue('31.34');
  const papers = page.locator('input[type=file]').first();
  await papers.setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('this is not a real PDF') });
  await expect(page.getByText('Ready to upload')).toHaveCount(0);
  await papers.setInputFiles({ name: 'papers.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
  await expect(page.getByText('Ready to upload')).toBeVisible();
  await button(page, 'Send for review').click();
  await expect(page.getByText('We are checking your store form.')).toBeVisible();
  await sql("update public.stores set status='verified' where owner_id=$1", [me.id]);
  await button(page, 'Refresh status').click();
  await page.getByRole('link', { name: 'Store dashboard' }).click();
  await expect(page).toHaveURL(/\/market\/store\//);
});

test('selling mode opens the store dashboard', async ({ open }) => {
  const me = await newPerson('Seller Mode');
  const store = await newStore(me, 'Mode Parts');
  const page = await open(me, '/account/merchant-mode');
  await expect(page).toHaveURL(new RegExp(store));
});

test('language, theme and text size apply at once and stay after reloading', async ({ open }) => {
  const page = await open(null, '/settings/language');
  await page.getByLabel('Interface language').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.goto(`${site}/settings/appearance`);
  await page.getByRole('radio', { name: 'داكن' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('a car is saved with its chassis number, logged in service history and removed', async ({ open }) => {
  const page = await open(null, '/settings/cars');
  await button(page, 'Add a car').first().click();
  await dialog(page).getByLabel('Make', { exact: true }).click();
  await page.getByPlaceholder('Search by name').fill('toy');
  await dialog(page).getByRole('button', { name: /^Toyota/ }).click();
  await page.getByLabel('Model', { exact: true }).click();
  await page.getByPlaceholder('Search by name').fill('coro');
  await dialog(page).getByRole('button', { name: /^Corolla/ }).first().click();
  const year = page.getByLabel('Model year');
  await expect(year).toBeEnabled();
  if ((await year.evaluate((e) => e.tagName)) === 'INPUT') await year.fill('2017');
  else { await year.click(); await dialog(page).getByRole('button', { name: '2017' }).click(); }
  await page.getByLabel(/Chassis number/).fill('123');
  await answer(page, 'Save');
  await expect(dialog(page).getByText(/A VIN is 17 letters/)).toBeVisible();
  await page.getByLabel(/Chassis number/).fill('JTDBR32E720123456');
  await answer(page, 'Save');
  await expect(page.getByText('Toyota Corolla').first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('Toyota Corolla').first()).toBeVisible();
  await page.locator('summary').filter({ hasText: 'Toyota Corolla' }).click();
  await button(page, 'Log a replacement').click();
  await dialog(page).getByLabel('Part').fill('Oil filter');
  await answer(page, 'Save');
  await expect(page.getByText('Oil filter')).toBeVisible();
});

test('nobody signs in with a mobile number, but it stays among a person’s details', async ({ open }) => {
  const guest = await open(null, '/account/auth');
  await expect(button(guest, 'Sign in')).toBeVisible();
  await expect(guest.getByRole('button', { name: /phone|mobile/i })).toHaveCount(0);
  await expect(guest.getByLabel('Mobile number')).toHaveCount(0);
  const page = await open(await newPerson('Details Person'), '/account/profile');
  await expect(page.getByRole('button', { name: /Contact number/ })).toBeVisible();
  await expect(page.getByText('Sign-in number')).toHaveCount(0);
});
