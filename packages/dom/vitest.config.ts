// SPDX-License-Identifier: GPL-3.0-or-later
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { mouse, touch } from './test/commands.ts';

const BROWSERS = ['chromium', 'firefox', 'webkit'] as const;

export default defineConfig({
  resolve: { conditions: ['tessellae-source'] },
  test: {
    include: ['test/*.test.ts'],
    testTimeout: 15000,
    // The browser server listened on «localhost», which Node bound to ::1 only; Firefox
    // sometimes reached for 127.0.0.1 and got a refused connection mid-run. One address
    // for the server and the pages; still local only (2026-12-12).
    api: { host: '127.0.0.1' },
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      commands: { mouse, touch },
      viewport: { width: 1280, height: 800 },
      instances: [
        ...BROWSERS.map((browser) => ({ browser })),
        // Forced colours and reduced motion, emulated by Playwright where the engine allows it;
        // test/media checks what each browser actually reports.
        ...BROWSERS.map((browser) => ({
          browser,
          name: `${browser}-media`,
          include: ['test/media/*.test.ts'],
          provider: playwright({ contextOptions: { forcedColors: 'active', reducedMotion: 'reduce' } }),
        })),
      ],
    },
  },
});
