// SPDX-License-Identifier: GPL-3.0-or-later
// Svelte's compiler as a Vite plugin, only for these tests: the official one asks for a newer Svelte than the lowest supported here.
import type { Plugin } from 'vite';

interface Compiler {
  compile(code: string, options: object): { js: { code: string; map: unknown } };
  compileModule(code: string, options: object): { js: { code: string; map: unknown } };
}

export function svelte(from: string): Plugin {
  let compiler: Compiler;
  return {
    name: 'tessellae-svelte',
    enforce: 'pre',
    async buildStart() {
      compiler ??= (await import(from)) as Compiler;
    },
    async transform(code, id) {
      const filename = id.split('?')[0] as string;
      const module = /\.svelte\.js$/.test(filename);
      if (!module && !filename.endsWith('.svelte')) return undefined;
      compiler ??= (await import(from)) as Compiler;
      const options = { filename, generate: 'client', dev: false };
      const { js } = module ? compiler.compileModule(code, options) : compiler.compile(code, { ...options, css: 'injected', runes: true });
      return { code: js.code, map: js.map as never };
    },
  };
}
