// Compiles the app of src/ ahead of time with Angular 20, 21 and 22, each with its own compiler and TypeScript.
// The tessellae packages go in as they would be published: their dist/, copied into each node_modules.
// Before: `pnpm -r build` in the project.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const packages = (p) => here(`../../packages/${p}`);

for (const v of ['20', '21', '22']) {
  await rm(here(`${v}/src`), { recursive: true, force: true });
  await cp(here('src'), here(`${v}/src`), { recursive: true });
  await cp(here('tsconfig.json'), here(`${v}/tsconfig.json`));
  const config = JSON.parse(await readFile(here('angular.json'), 'utf8'));
  // Angular 20 here with zone.js, its default; 21 and 22 without, theirs.
  if (v === '20') config.projects.app.architect.build.options.polyfills = ['zone.js'];
  await writeFile(here(`${v}/angular.json`), JSON.stringify(config, null, 2));
  for (const name of ['core', 'dom', 'angular']) {
    const to = here(`${v}/node_modules/@tessellae/${name}`);
    await rm(to, { recursive: true, force: true });
    await mkdir(to, { recursive: true });
    await cp(`${packages(name)}/package.json`, `${to}/package.json`);
    await cp(`${packages(name)}/dist`, `${to}/dist`, { recursive: true });
  }
  await mkdir(here(`${v}/node_modules/@tessellae/dom/src`), { recursive: true });
  await cp(`${packages('dom')}/src/styles.css`, here(`${v}/node_modules/@tessellae/dom/src/styles.css`));
  // Angular 22 asks for a newer Node than the machine's: the one its package.json brings (`devEngines`).
  const own = ['node.exe', 'bin/node'].map((f) => here(`${v}/node_modules/node/${f}`)).find(existsSync);
  execFileSync(own ?? process.execPath, [here(`${v}/node_modules/@angular/cli/bin/ng.js`), 'build'], {
    cwd: here(v),
    stdio: 'inherit',
    env: { ...process.env, NG_CLI_ANALYTICS: 'false', CI: '1' },
  });
  console.log('ok', v);
}
