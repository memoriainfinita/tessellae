// SPDX-License-Identifier: GPL-3.0-or-later
import solid from '@solidjs/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import vue from '@vitejs/plugin-vue';
import { defaultClientConditions, defineConfig, type Plugin, type PluginOption } from 'vite';
import solid1 from 'vite-plugin-solid';

/**
 * Solid 1 and 2 side by side, each with its compiler. Their plugins ask Vite
 * for a single `solid-js` in the whole app, which here would mix them.
 */
const apart = (plugins: PluginOption): Plugin[] =>
  ([plugins].flat(Infinity) as (Plugin | false | null)[])
    .filter((p): p is Plugin => !!p)
    .map((p) => {
      if (typeof p.config !== 'function') return p;
      const { config } = p;
      return {
        ...p,
        async config(...args) {
          const c = await (config as Function).apply(this, args);
          delete c?.resolve?.dedupe;
          delete c?.optimizeDeps?.include;
          return c;
        },
      } as Plugin;
    });

export default defineConfig({
  // Relative, so the same build works at the root and under /tessellae/ on GitHub Pages.
  base: './',
  resolve: { conditions: ['tessellae-source', ...defaultClientConditions] },
  plugins: [
    vue(),
    svelte(),
    apart(solid({ refresh: false, include: /frameworks\/solid\// })),
    apart(solid1({ hot: false, include: /frameworks\/solid-1\//, solid: { moduleName: 'solid-js-1/web' } })),
  ],
  optimizeDeps: {
    entries: ['index.html', 'framework.html'],
    exclude: ['solid-js', 'solid-js-1', '@solidjs/web'],
    include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'preact/jsx-runtime', 'preact/jsx-dev-runtime', 'preact/hooks', 'preact/compat', 'vue', '@angular/compiler', '@angular/core', '@angular/platform-browser'],
  },
  build: { rolldownOptions: { input: ['index.html', 'framework.html'] }, target: 'es2024' },
  server: { port: 5181, strictPort: true },
  preview: { port: 5182, strictPort: true },
});
