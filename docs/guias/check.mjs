// SPDX-License-Identifier: GPL-3.0-or-later
// Type-checks every example of the guides: `node docs/guias/check.mjs [guide…]`.
// Each block with code starts with its file name in a comment. The blocks of a guide are written to
// `.guides/` in the package it is about, with `dock.ts` from `start.md`, and compiled there as an app's would be.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const packages = join(here, '../../packages');
const react = { jsx: 'react-jsx' };
const GUIDES = {
  start: { in: ['dom'] },
  react: { in: ['react'], options: react },
  preact: { in: ['preact'], options: { ...react, jsxImportSource: 'preact' } },
  // Vue's compiler does not say the type of what a slot receives.
  vue: { in: ['vue'], options: { noImplicitAny: false } },
  svelte: { in: ['svelte'], options: { types: ['svelte'] } },
  solid: { in: ['solid', 'solid-1'], options: { jsx: 'preserve' } },
  angular: { in: ['angular'], options: { experimentalDecorators: true } },
  element: { in: ['element'] },
  html: { in: ['dom'] },
};

/**
 * Guides whose examples are files that tests load as they are: each block of HTML, CSS and JavaScript,
 * in order, must be the file of the same place.
 */
const EXAMPLES = {
  'no-build': { dir: 'standalone/examples', files: ['module/index.html', 'module/app.css', 'module/app.js', 'classic/index.html'] },
};

/** The code of a guide, by file name. A block of code without a name is an error. */
function blocks(guide) {
  const out = new Map();
  const text = readFileSync(join(here, `${guide}.md`), 'utf8').replaceAll('\r\n', '\n');
  for (const [, lang, body] of text.matchAll(/^```(\w+)\n([\s\S]*?)^```$/gm)) {
    if (['sh', 'css', 'html', 'yaml'].includes(lang)) continue;
    const name = /^(?:\/\/|<!--) ([\w.-]+)/.exec(body)?.[1];
    if (!name) throw new Error(`${guide}.md: a block without its file name:\n${body}`);
    // «// dock.ts, at the end» goes after the block of that file.
    const more = /^(?:\/\/|<!--) [\w.-]+, at the end/.test(body);
    if (out.has(name) !== more) throw new Error(`${guide}.md: ${name} ${more ? 'is not there yet' : 'twice'}`);
    out.set(name, `${out.get(name) ?? ''}${body}`);
  }
  return out;
}

/** Compiles the component whole, which checks its template, and gives its script for `tsc`. */
async function component(name, body, pkg) {
  const need = createRequire(join(packages, pkg, 'package.json'));
  const load = (id) => import(pathToFileURL(need.resolve(id)).href);
  if (name.endsWith('.vue')) {
    const sfc = await load('vue/compiler-sfc');
    const { descriptor, errors } = sfc.parse(body, { filename: name });
    if (errors.length) throw errors[0];
    if (!descriptor.scriptSetup) {
      const t = sfc.compileTemplate({ source: descriptor.template.content, filename: name, id: name });
      if (t.errors.length) throw t.errors[0];
      return "import { defineComponent } from 'vue';\nexport default defineComponent({});\n";
    }
    // With the template inlined, what it uses is checked too.
    return sfc.compileScript(descriptor, { id: name, inlineTemplate: true }).content;
  }
  const { compile } = (await load('svelte/compiler')).default;
  const { warnings } = compile(body, { filename: name, generate: 'client' });
  if (warnings.length) throw new Error(`${name}: ${warnings.map((w) => w.message).join('\n')}`);
  return /<script lang="ts">\n([\s\S]*?)<\/script>/.exec(body)?.[1] ?? 'export {};\n';
}

const shared = blocks('start').get('dock.ts');
const asked = process.argv.slice(2);
let failed = false;
for (const [guide, { in: where, options = {} }] of Object.entries(GUIDES)) {
  if (asked.length && !asked.includes(guide)) continue;
  for (const pkg of where) {
    const dir = join(packages, pkg, '.guides');
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir);
    const files = blocks(guide);
    files.set('dock.ts', shared);
    const shims = [];
    for (let [name, body] of files) {
      if (pkg === 'solid-1') body = body.replaceAll("'@tessellae/solid'", "'@tessellae/solid-1'").replaceAll("'@solidjs/web'", "'solid-js/web'");
      if (/\.(vue|svelte)$/.test(name)) {
        writeFileSync(join(dir, `${name}.check.ts`), await component(name, body, pkg));
        if (name.endsWith('.svelte')) shims.push(name);
      } else writeFileSync(join(dir, name), body);
    }
    const types = {
      vue: "declare module '*.vue' {\n  import type { DefineComponent } from 'vue';\n  const c: DefineComponent;\n  export default c;\n}\n",
      svelte: "declare module '*.svelte' {\n  import type { Component } from 'svelte';\n  const c: Component<any>;\n  export default c;\n}\n",
    };
    writeFileSync(join(dir, 'shims.d.ts'), `declare module '*.css';\ninterface ImportMeta {\n  readonly hot?: { dispose(fn: () => void): void };\n}\n${types[pkg] ?? ''}`);
    const jsxImportSource = { solid: '@solidjs/web', 'solid-1': 'solid-js' }[pkg];
    writeFileSync(
      join(dir, 'tsconfig.json'),
      JSON.stringify({
        extends: '../../../tsconfig.base.json',
        compilerOptions: {
          module: 'preserve',
          moduleResolution: 'bundler',
          erasableSyntaxOnly: false,
          lib: ['ES2024', 'DOM', 'DOM.Iterable'],
          types: [],
          ...options,
          ...(jsxImportSource && { jsxImportSource }),
        },
        // By name: a folder that starts with a dot is left out of `include`.
        files: readdirSync(dir),
      }),
    );
    const r = spawnSync('npx tsc -p .guides/tsconfig.json', { cwd: join(packages, pkg), shell: true, encoding: 'utf8' });
    const said = `${r.stdout}${r.stderr}`.trim();
    console.log(`${r.status === 0 ? 'ok  ' : 'FAIL'} ${guide}.md in ${pkg}: ${files.size} files${said ? `\n${said}` : ''}`);
    if (r.status === 0) rmSync(dir, { recursive: true, force: true });
    else failed = true;
  }
}
for (const [guide, { dir, files }] of Object.entries(EXAMPLES)) {
  if (asked.length && !asked.includes(guide)) continue;
  const text = readFileSync(join(here, `${guide}.md`), 'utf8').replaceAll('\r\n', '\n');
  const code = [...text.matchAll(/^```(html|css|js)\n([\s\S]*?)^```$/gm)].map((m) => m[2]);
  const differ = files.filter((f, i) => code[i] !== readFileSync(join(packages, dir, f), 'utf8').replaceAll('\r\n', '\n'));
  if (code.length !== files.length) differ.push(`${code.length} blocks for ${files.length} files`);
  console.log(`${differ.length ? 'FAIL' : 'ok  '} ${guide}.md against packages/${dir}${differ.length ? `: ${differ.join(', ')}` : ''}`);
  if (differ.length) failed = true;
}
process.exitCode = failed ? 1 : 0;
