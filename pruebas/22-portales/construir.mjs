// One ESM bundle per framework into 22-portales/dist. Preact 10 and Solid 1 are aliases of the installed packages.
import { build } from 'vite';
import solid from '@solidjs/vite-plugin';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const src = (f) => fileURLToPath(new URL(`./src/${f}`, import.meta.url));
const alias = (de, a) => [{ find: new RegExp(`^${de}(/.*)?$`), replacement: `${a}$1` }];

const MARCOS = {
  react: { entry: src('react.js') },
  preact: { entry: src('preact.js') },
  preact10: { entry: src('preact.js'), alias: alias('preact', 'preact-10') },
  vue: { entry: src('vue.js') },
  solid: { entry: src('solid.jsx'), plugins: [solid()], oxc: false },
  solid1: { entry: src('solid1.js'), alias: alias('solid-js', 'solid-js-1') },
};

for (const [nombre, cfg] of Object.entries(MARCOS)) {
  await build({
    root: dir,
    configFile: false,
    logLevel: 'warn',
    plugins: cfg.plugins ?? [],
    ...(cfg.alias ? { resolve: { alias: cfg.alias } } : {}),
    ...(cfg.oxc !== undefined ? { oxc: cfg.oxc } : {}),
    define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' },
    build: { outDir: 'dist', emptyOutDir: false, minify: false, lib: { entry: cfg.entry, formats: ['es'], fileName: () => `${nombre}.js` } },
  });
  console.log('ok', nombre);
}
