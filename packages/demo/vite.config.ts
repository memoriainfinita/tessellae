// SPDX-License-Identifier: GPL-3.0-or-later
import { defaultClientConditions, defineConfig } from 'vite';

export default defineConfig({
  // Relative, so the same build works at the root and under /tessellae/ on GitHub Pages.
  base: './',
  resolve: { conditions: ['tessellae-source', ...defaultClientConditions] },
  build: { target: 'es2024' },
  server: { port: 5183, strictPort: true },
  preview: { port: 5184, strictPort: true },
});
