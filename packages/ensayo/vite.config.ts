// SPDX-License-Identifier: GPL-3.0-or-later
import { defineConfig } from 'vite';

export default defineConfig({
  resolve: { conditions: ['tessellae-source'] },
  server: { port: 5181, strictPort: true },
});
