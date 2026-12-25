// SPDX-License-Identifier: GPL-3.0-or-later
// Builds the single files in dist/ from what tsc made of the core, the DOM layer and the element:
// tessellae.js (ES module, no imports), tessellae.global.js (classic script, global `tessellae`),
// tessellae.css, LICENSE and SHA256SUMS. Not minified: Oxc's minifier, the one Rolldown uses,
// is still alpha (docs/guias/no-build.md; state.md).
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'dist');
const { version, license } = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
const banner = `/*! tessellae ${version} | ${license} | https://github.com/memoriainfinita/tessellae */`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
const bundle = await rolldown({ input: join(here, 'src/index.js'), logLevel: 'warn', onLog(level, log) { throw new Error(`${level}: ${log.message}`); } });
await bundle.write({ format: 'es', file: join(out, 'tessellae.js'), banner });
await bundle.write({ format: 'iife', name: 'tessellae', file: join(out, 'tessellae.global.js'), banner });
await bundle.close();

const css = createRequire(join(here, 'package.json')).resolve('@tessellae/dom/styles.css');
writeFileSync(join(out, 'tessellae.css'), `${banner}\n${readFileSync(css, 'utf8')}`);
copyFileSync(join(here, '../../LICENSE'), join(out, 'LICENSE'));

// Pasted inside a page, the classic script must not end the <script> element or open a comment there.
const classic = readFileSync(join(out, 'tessellae.global.js'), 'utf8');
for (const bad of [/<\/script/i, /<!--/]) if (bad.test(classic)) throw new Error(`tessellae.global.js contains ${bad}: it cannot be pasted inside a page`);

const files = ['tessellae.js', 'tessellae.global.js', 'tessellae.css', 'LICENSE'];
const sums = files.map((f) => `${createHash('sha256').update(readFileSync(join(out, f))).digest('hex')}  ${f}`);
writeFileSync(join(out, 'SHA256SUMS'), `${sums.join('\n')}\n`);
for (const f of files) console.log(`${f.padEnd(20)} ${(readFileSync(join(out, f)).length / 1024).toFixed(0)} KiB`);
