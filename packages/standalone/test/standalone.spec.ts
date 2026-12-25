// SPDX-License-Identifier: GPL-3.0-or-later
// The files in dist/, as the examples of docs/guias/no-build.md load them: the module over HTTP under a
// Content Security Policy, and the classic script from the disk.
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, '../dist');
const examples = join(here, '../examples');

/** Policies the module is served with: the one of an app that bans inline scripts, and a strict one. */
const POLICIES = {
  'script-self': "script-src 'self'",
  strict: "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; require-trusted-types-for 'script'; trusted-types 'none'",
} as const;

/** What a page and its windows break: errors, and anything the policy refused. */
const WATCH = `addEventListener('securitypolicyviolation', (e) => (globalThis.__refused ??= []).push(e.violatedDirective + ' ' + (e.blockedURI || '')), true);`;

const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      await context.addInitScript(WATCH);
      const watch = (p: Page): void => {
        p.on('pageerror', (e) => errors.push(e.message));
      };
      context.pages().forEach(watch);
      context.on('page', watch);
      await use(errors);
      for (const p of context.pages()) errors.push(...(await p.evaluate(() => (globalThis as { __refused?: string[] }).__refused ?? []).catch(() => [])));
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

/** The example of the module with dist/ in its vendor folder, and the classic one with dist/ beside it; one copy per worker. */
function site(name: string): string {
  const root = join(here, '../node_modules/.standalone', name);
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  cpSync(join(examples, 'module'), join(root, 'module'), { recursive: true });
  cpSync(dist, join(root, 'module/vendor'), { recursive: true });
  cpSync(join(examples, 'classic'), join(root, 'classic'), { recursive: true });
  for (const f of ['tessellae.global.js', 'tessellae.css']) copyFileSync(join(dist, f), join(root, 'classic', f));
  // A single file: the script and the style sheet pasted in place of <script src> and <link>.
  const page = readFileSync(join(examples, 'classic/index.html'), 'utf8')
    .replace('<link rel="stylesheet" href="tessellae.css">', () => `<style>\n${readFileSync(join(dist, 'tessellae.css'), 'utf8')}</style>`)
    .replace('<script src="tessellae.global.js"></script>', () => `<script>\n${readFileSync(join(dist, 'tessellae.global.js'), 'utf8')}</script>`);
  if (!page.includes('var tessellae =') || page.includes('tessellae.css"')) throw new Error('the single file was not made');
  mkdirSync(join(root, 'single'));
  writeFileSync(join(root, 'single/index.html'), page);
  return root;
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

/** Serves the module example under /<policy>/, with that policy. */
async function serve(root: string): Promise<{ server: Server; url: (policy: keyof typeof POLICIES) => string }> {
  const server = createServer((req, res) => {
    const [, policy, ...rest] = new URL(req.url ?? '/', 'http://x').pathname.split('/');
    const file = join(root, 'module', rest.join('/') || 'index.html');
    try {
      const body = readFileSync(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-security-policy': POLICIES[policy as keyof typeof POLICIES] });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as { port: number };
  return { server, url: (policy) => `http://127.0.0.1:${port}/${policy}/` };
}

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });

async function ready(page: Page): Promise<void> {
  await expect(tab(page, 'Library')).toBeVisible();
  await expect(page.getByText('What you opened.')).toBeVisible();
}

/** «Move…» on a tab, then an item of its menu, by keyboard as a user would. */
async function moveTo(page: Page, name: string, item: string): Promise<void> {
  await tab(page, name).click();
  await page.keyboard.press('Alt+Shift+M');
  for (let k = 0; k < 15; k++) {
    if ((await page.evaluate(() => document.activeElement?.textContent?.trim())) === item) break;
    await page.keyboard.press('ArrowDown');
  }
  await expect(page.locator(':focus')).toHaveText(item);
  await page.keyboard.press('Enter');
}

/** The whole dock works: menus, dialogs, a floating and a separate window, all styled; the layout survives a reload. */
async function wholeDock(page: Page, context: BrowserContext): Promise<void> {
  await ready(page);
  const tabHeight = await tab(page, 'Library').evaluate((t) => getComputedStyle(t).minBlockSize);
  expect(tabHeight).not.toBe('auto');

  await page.getByRole('button', { name: 'Layout' }).click();
  await page.getByRole('menuitem', { name: 'Preferences…' }).click();
  await expect(page.getByRole('dialog', { name: 'Layout preferences' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await moveTo(page, 'Library', 'Floating window');
  await expect(page.getByRole('region', { name: /Floating window/ })).toBeVisible();

  const [popup] = await Promise.all([context.waitForEvent('page'), moveTo(page, 'Viewer', 'Separate window')]);
  await expect(popup.getByRole('tab', { name: 'Viewer', exact: true })).toBeVisible();
  expect(await popup.getByRole('tab', { name: 'Viewer', exact: true }).evaluate((t) => getComputedStyle(t).minBlockSize)).toBe(tabHeight);
  // What the policy refused in the window, read before it closes.
  expect(await popup.evaluate(() => (globalThis as { __refused?: string[] }).__refused ?? [])).toEqual([]);
  await popup.close();

  // The separate window floats back in when it closes; the layout is saved and comes back on loading again.
  await expect(page.getByRole('region', { name: /Floating window/ })).toHaveCount(2);
  await page.waitForTimeout(1500);
  await page.reload();
  await ready(page);
  await expect(page.getByRole('region', { name: /Floating window/ })).toHaveCount(2);
}

test.describe('the module over HTTP', () => {
  let server: Server;
  let url: (policy: keyof typeof POLICIES) => string;
  test.beforeAll(async ({}, info) => {
    ({ server, url } = await serve(site(`http-${info.project.name}-${info.workerIndex}`)));
  });
  test.afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

  for (const policy of Object.keys(POLICIES) as (keyof typeof POLICIES)[]) {
    test(`works whole under «${POLICIES[policy]}»`, async ({ page, context }) => {
      await page.goto(url(policy));
      await wholeDock(page, context);
    });
  }
});

test.describe('from the disk', () => {
  let root: string;
  test.beforeAll(({}, info) => {
    root = site(`file-${info.project.name}-${info.workerIndex}`);
  });

  test('the classic script works whole', async ({ page, context }) => {
    await page.goto(pathToFileURL(join(root, 'classic/index.html')).href);
    await wholeDock(page, context);
  });

  test('pasted inside a single page, it works whole', async ({ page, context }) => {
    await page.goto(pathToFileURL(join(root, 'single/index.html')).href);
    await wholeDock(page, context);
  });

  test('the classic script brings the custom element', async ({ page }) => {
    await page.goto(pathToFileURL(join(root, 'classic/index.html')).href);
    await ready(page);
    expect(await page.evaluate(() => {
      (globalThis as unknown as { tessellae: { defineDockElement(): void } }).tessellae.defineDockElement();
      return !!customElements.get('tessellae-dock');
    })).toBe(true);
  });

  test('the module does not load from the disk in Chromium and WebKit', async ({ page, browserName }) => {
    // Firefox loads modules from the same folder as the page; the guide does not count on it.
    test.skip(browserName === 'firefox', 'Firefox loads it');
    page.on('console', () => {});
    await page.goto(pathToFileURL(join(root, 'module/index.html')).href);
    await page.waitForTimeout(1000);
    await expect(page.getByRole('tab')).toHaveCount(0);
  });
});

test.describe('the files', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Once is enough');

  test('carry the licence, their sums, and nothing that ends a pasted script', () => {
    const banner = /^\/\*! tessellae \d+\.\d+\.\d+ \| GPL-3\.0-or-later \| https:\/\/github\.com\/memoriainfinita\/tessellae \*\//;
    for (const f of ['tessellae.js', 'tessellae.global.js', 'tessellae.css']) expect(readFileSync(join(dist, f), 'utf8')).toMatch(banner);
    expect(readFileSync(join(dist, 'LICENSE'), 'utf8')).toContain('GNU GENERAL PUBLIC LICENSE');
    const classic = readFileSync(join(dist, 'tessellae.global.js'), 'utf8');
    expect(classic).not.toMatch(/<\/script|<!--/i);
    expect(readFileSync(join(dist, 'tessellae.js'), 'utf8')).not.toMatch(/^\s*import\s/m);
    for (const line of readFileSync(join(dist, 'SHA256SUMS'), 'utf8').trim().split('\n')) {
      const [sum, file] = line.split(/\s+/);
      expect(createHash('sha256').update(readFileSync(join(dist, file as string))).digest('hex'), file).toBe(sum);
    }
  });

  test('export what an app without a framework needs', async () => {
    const m = (await import(pathToFileURL(join(dist, 'tessellae.js')).href)) as Record<string, unknown>;
    for (const name of ['createDock', 'mountDock', 'indexedDbStorage', 'build', 'cmd', 'en', 'es', 'mounted', 'defineDockElement']) expect(m[name], name).toBeDefined();
  });
});
