// SPDX-License-Identifier: GPL-3.0-or-later
// Full journeys over the built rehearsal app, as a user would do them (`docs/diseno-adaptadores.md`, hueco 16).
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test',
  outputDir: 'node_modules/.playwright',
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: 'list',
  // By address: with `localhost` Firefox sometimes tried the one Vite does not listen on.
  use: { baseURL: 'http://127.0.0.1:5182', viewport: { width: 1280, height: 800 }, locale: 'en-GB' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: { args: ['--mute-audio'] } } },
    { name: 'firefox', use: { browserName: 'firefox', launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } } } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: { command: 'pnpm exec vite preview --host 127.0.0.1', url: 'http://127.0.0.1:5182/framework.html', reuseExistingServer: false },
});
