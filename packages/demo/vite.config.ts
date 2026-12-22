// SPDX-License-Identifier: GPL-3.0-or-later
import solid from '@solidjs/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import vue from '@vitejs/plugin-vue';
import { defaultClientConditions, defineConfig } from 'vite';

export default defineConfig({
  // Relative, so the same build works at the root and under /tessellae/ on GitHub Pages.
  base: './',
  resolve: { conditions: ['tessellae-source', ...defaultClientConditions] },
  // The framework example (`docs/diseno-demo.md`, 4): Solid compiles only its own file, the rest of the JSX is React's and Preact's.
  plugins: [vue(), svelte(), solid({ refresh: false, include: /examples\/frameworks\/solid\.tsx$/ })],
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'preact/jsx-runtime', 'preact/jsx-dev-runtime', 'preact/hooks', 'vue', '@angular/compiler', '@angular/core', '@angular/platform-browser'],
  },
  build: { target: 'es2024' },
  server: { port: 5183, strictPort: true },
  preview: { port: 5184, strictPort: true },
});
