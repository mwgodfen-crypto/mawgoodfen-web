// node scripts/local/shots.mjs <who|guest> <ar|en> <width> <path> [path...]: full-page pictures into .local/shots.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { signIn } from './api.mjs';
import { local } from './config.mjs';
import { site, useSession } from '../../tests/session.ts';

const [who, locale, width, ...rest] = process.argv.slice(2);
const paths = rest.map((path) => `/${path.replace(/^\//, '')}`); // written without the first slash, which Git Bash rewrites
const theme = process.env.THEME ?? 'light';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: Number(width), height: Number(width) < 700 ? 844 : 900 }, reducedMotion: 'reduce' });
const session = who === 'guest' ? null : (await signIn(`${who}@example.test`)).session;
await useSession(context, session, { locale, theme, role: who.startsWith('seller') ? 'seller' : 'buyer', ...(process.env.FRESH && { onboarded: false }) });
const folder = join(local, 'shots');
mkdirSync(folder, { recursive: true });
await Promise.all(paths.map(async (path, i) => {
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text().slice(0, 300)));
  page.on('pageerror', (e) => problems.push(`PAGE ERROR ${e.message.slice(0, 300)}`));
  await page.goto(site + path, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await page.waitForFunction(() => !document.querySelector('.skeleton'), null, { timeout: 15000 }).catch(() => problems.push('still loading'));
  await page.waitForTimeout(500);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await page.screenshot({ path: join(folder, `${process.env.NAME ?? 'shot'}-${i}.png`), fullPage: process.env.FULL !== '0' });
  console.log(path, '->', new URL(page.url()).pathname, wide > 0 ? `OVERFLOW ${wide}px` : 'fits', [...new Set(problems)].join(' | '));
}));
await browser.close();
