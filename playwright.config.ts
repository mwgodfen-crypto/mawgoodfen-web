import { defineConfig } from '@playwright/test';

/** Runs against a website and a local backend that are already running; see docs/SETUP.md. */
export default defineConfig({
  testDir: 'tests',
  outputDir: '.local/test-results',
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['line'], ['json', { outputFile: process.env.FEN_REPORT ?? '.local/test-report.json' }]],
  use: { channel: 'chrome', actionTimeout: 10_000, screenshot: 'only-on-failure', contextOptions: { reducedMotion: 'reduce' } },
});
