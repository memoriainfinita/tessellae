// SPDX-License-Identifier: GPL-3.0-or-later
import { playwright } from '@vitest/browser-playwright';
import { defaultClientConditions, type Plugin } from 'vite';
import { defineConfig, type ViteUserConfig } from 'vitest/config';

const BROWSERS = ['chromium', 'firefox', 'webkit'] as const;

export interface Suite {
  /** Vite plugins for the fixtures (Solid's and Svelte's compilers). */
  readonly plugins?: readonly Plugin[];
  readonly define?: Readonly<Record<string, string>>;
  /** Packages Vite prepares beforehand, so a run does not reload in the middle. */
  readonly optimize?: readonly string[];
  /** Packages Vite serves as they are. */
  readonly leave?: readonly string[];
  readonly include?: readonly string[];
}

/** Vitest in the three browsers, plus forced colours and reduced motion, as in `packages/dom`. */
export function suite({ plugins = [], define = {}, optimize = [], leave = [], include = ['test/*.test.ts', 'test/*.test.tsx'] }: Suite = {}): ViteUserConfig {
  return defineConfig({
    resolve: { conditions: ['tessellae-source', ...defaultClientConditions] },
    plugins: [...plugins],
    define: { ...define },
    optimizeDeps: { exclude: [...leave], include: [...optimize, '@tessellae/conformance > axe-core'] },
    test: {
      include: [...include],
      testTimeout: 15000,
      // The tests run in browsers. Without this, Solid 1's plugin asks for jsdom and the run ends in error.
      environment: 'node',
      api: { host: '127.0.0.1' },
      browser: {
        enabled: true,
        headless: true,
        provider: playwright(),
        viewport: { width: 1280, height: 800 },
        instances: [
          ...BROWSERS.map((browser) => ({ browser })),
          ...BROWSERS.map((browser) => ({
            browser,
            name: `${browser}-media`,
            testNamePattern: /forced colours/,
            provider: playwright({ contextOptions: { forcedColors: 'active', reducedMotion: 'reduce' } }),
          })),
        ],
      },
    },
  });
}

/** Run the tests of a package against other versions of its framework, installed under another name. */
export function aliased(names: Readonly<Record<string, string>>): Plugin {
  return {
    name: 'tessellae-aliased',
    enforce: 'pre',
    config: () => ({
      resolve: {
        alias: Object.entries(names).map(([from, to]) => ({ find: new RegExp(`^${from}(/.*)?$`), replacement: `${to}$1` })),
      },
    }),
  };
}
