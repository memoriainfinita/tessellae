// SPDX-License-Identifier: GPL-3.0-or-later
// The built single files, loaded as an app without a build step would load them (docs/guias/no-build.md).
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test',
  outputDir: 'node_modules/.playwright',
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: 'list',
  use: { viewport: { width: 1280, height: 800 }, locale: 'en-GB' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: { args: ['--mute-audio'] } } },
    { name: 'firefox', use: { browserName: 'firefox', launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } } } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
