// Builds one ESM bundle per framework into 05-marcos/dist/<marco>.js.
// Each build only sees its own entry and plugins, so the JSX setups never collide.
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import solid from '@solidjs/vite-plugin';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const src = (f) => fileURLToPath(new URL(`./src/${f}`, import.meta.url));

const MARCOS = {
  react: { entry: src('react.jsx'), oxc: { jsx: { runtime: 'automatic', importSource: 'react' } } },
  preact: { entry: src('preact.jsx'), oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } } },
  vue: { entry: src('vue.js'), plugins: [vue()] },
  svelte: { entry: src('svelte.js'), plugins: [svelte()] },
  solid: { entry: src('solid.jsx'), plugins: [solid()], oxc: false },
  angular: { entry: src('angular.js') },
};

const only = process.argv.slice(2);
for (const [nombre, cfg] of Object.entries(MARCOS)) {
  if (only.length && !only.includes(nombre)) continue;
  await build({
    root: dir,
    configFile: false,
    logLevel: 'warn',
    plugins: cfg.plugins ?? [],
    ...(cfg.oxc !== undefined ? { oxc: cfg.oxc } : {}),
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      minify: false,
      lib: { entry: cfg.entry, formats: ['es'], fileName: () => `${nombre}.js` },
    },
  });
  console.log('ok', nombre);
}
