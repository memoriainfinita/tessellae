// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import axe from 'axe-core';

const PAGES: [id: string, name: string][] = [
  ['react', 'React'],
  ['preact', 'Preact'],
  ['vue', 'Vue'],
  ['solid', 'Solid'],
  ['solid-1', 'Solid 1'],
  ['svelte', 'Svelte'],
  ['angular', 'Angular'],
  ['element', 'Custom element'],
];

/** Every journey ends without an error on the page or in its windows. */
const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      context.on('weberror', (e) => errors.push(String(e.error())));
      context.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

const tab = (page: Page, name: string): Locator => page.getByRole('tab', { name, exact: true });
/** The panel of a type; hidden ones stay mounted, so by its instance. */
const panel = (page: Page, instance: string): Locator => page.locator(`.tsl-tabpanel[data-tsl-instance="${instance}"], .tsl-panel[data-tsl-instance="${instance}"]`).first();
const count = (page: Page, instance = 'counter'): Locator => panel(page, instance).locator('output').last();
const group = (page: Page, id: string): Locator => page.locator(`.tsl-group[data-tsl-node="${id}"]`);
const inGroup = (page: Page, id: string, name: string): Locator => group(page, id).getByRole('tab', { name, exact: true });

async function violations(page: Page): Promise<string[]> {
  await page.evaluate(axe.source);
  return page.evaluate(async () => {
    const r = await (window as unknown as { axe: typeof axe }).axe.run(document.body, { rules: { region: { enabled: false } } });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
}

/** «Move…» from a tab with the keyboard, and through its menu. */
async function move(page: Page, name: string, ...path: string[]): Promise<void> {
  await tab(page, name).click();
  await page.keyboard.press('Alt+Shift+M');
  for (const label of path) {
    const item = page.getByRole('menuitem', { name: label }).first();
    await expect(item).toBeVisible();
    for (let k = 0; k < 15 && !(await item.evaluate((e) => e === document.activeElement)); k++) await page.keyboard.press('ArrowDown');
    await expect(item).toBeFocused();
    await page.keyboard.press('Enter');
  }
}

async function drag(page: Page, from: Locator, to: Locator): Promise<void> {
  const a = (await from.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  const b = (await to.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  await page.mouse.move(a.x + 20, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 40, a.y + a.height / 2 + 20, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

/** What is saved goes to the disk a moment later: wait until another page would read it. */
async function reload(page: Page): Promise<void> {
  await page.waitForTimeout(700);
  await page.reload();
}

for (const [id, name] of PAGES) {
  test.describe(name, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(`/framework.html?with=${id}`);
      await expect(panel(page, 'counter')).toContainText(`${name}. Project: Atlas`);
    });

    test('used, dragged, moved with the keyboard, saved and loaded again', async ({ page }) => {
      const add = panel(page, 'counter').getByRole('button', { name: 'Add one' });
      await add.click();
      await add.click();
      await expect(count(page)).toHaveText('2');
      await page.getByLabel('Project').fill('Borealis');
      await expect(panel(page, 'counter')).toContainText('Project: Borealis');
      const field = panel(page, 'counter').getByLabel('Not saved');
      await field.fill('typed');

      await drag(page, tab(page, 'Counter'), group(page, 'docs'));
      await expect(inGroup(page, 'docs', 'Counter')).toBeVisible();
      await expect(page.locator('.bar output')).toHaveText('2');
      await expect(field).toHaveValue('typed');
      await add.click();
      await expect(count(page)).toHaveText('3');

      await move(page, 'Counter', 'To group', 'About');
      await expect(inGroup(page, 'side', 'Counter')).toBeVisible();
      await expect(field).toHaveValue('typed');

      await drag(page, tab(page, 'Counter'), group(page, 'docs'));
      await expect(inGroup(page, 'docs', 'Counter')).toBeVisible();
      await reload(page);
      await expect(inGroup(page, 'docs', 'Counter')).toBeVisible();
      await expect(count(page)).toHaveText('3');
      await expect(field).toHaveValue('');
    });

    test('in a separate window, and opened again after loading the page', async ({ page }) => {
      const field = panel(page, 'counter').getByLabel('Not saved');
      await field.fill('typed');
      const opening = page.waitForEvent('popup');
      await move(page, 'Counter', 'Separate window');
      const win = await opening;
      await panel(win, 'counter').getByRole('button', { name: 'Add one' }).click();
      await expect(count(win)).toHaveText('1');
      await expect(panel(win, 'counter').getByLabel('Not saved')).toHaveValue('typed');
      await page.getByLabel('Project').fill('Borealis');
      await expect(panel(win, 'counter')).toContainText('Project: Borealis');

      await reload(page);
      const again = page.waitForEvent('popup');
      await page.getByRole('button', { name: 'Reopen 1 window' }).click();
      const win2 = await again;
      await expect(count(win2)).toHaveText('1');
      await panel(win2, 'counter').getByRole('button', { name: 'Add one' }).click();
      await expect(count(win2)).toHaveText('2');
      await win2.close();
      await expect(count(page)).toHaveText('2');
    });

    test('a document asks before closing; its text is saved', async ({ page }) => {
      await page.getByRole('button', { name: 'New note' }).click();
      await page.getByRole('button', { name: 'Add note' }).click();
      const notes = group(page, 'docs').getByRole('tab');
      await expect(notes).toHaveCount(2);
      const text = page.getByLabel('Note text').last();
      await text.fill('draft');
      const asked: string[] = [];
      let answer = false;
      page.on('dialog', (d) => {
        asked.push(d.message());
        void (answer ? d.accept() : d.dismiss());
      });
      const close = async (): Promise<void> => {
        await notes.last().focus();
        await page.keyboard.press('Delete');
      };
      await close();
      await expect.poll(() => asked).toEqual(['Close without saving?']);
      await expect(notes).toHaveCount(2);
      await page.getByRole('button', { name: 'Save' }).last().click();
      await reload(page);
      await expect(notes).toHaveCount(2);
      await notes.last().click();
      await expect(page.getByLabel('Note text').last()).toHaveValue('draft');
      await page.getByLabel('Note text').last().fill('changed');
      answer = true;
      await close();
      await expect(notes).toHaveCount(1);
      expect(asked).toHaveLength(2);
    });

    test('taken away and put back; a panel that breaks is made again', async ({ page, errors }) => {
      await panel(page, 'counter').getByRole('button', { name: 'Add one' }).click();
      await page.getByLabel('Show the dock').uncheck();
      await expect(page.locator('[data-tsl="dock"] [role="tab"]')).toHaveCount(0);
      await page.getByLabel('Show the dock').check();
      await expect(count(page)).toHaveText('1');
      await tab(page, 'About').click();
      if (id === 'element') {
        await expect(panel(page, 'about')).toContainText('A panel made with a template.');
        return;
      }
      await panel(page, 'about').getByRole('button', { name: 'Break it' }).click();
      const retry = page.getByRole('button', { name: 'Try again' });
      await expect(retry).toBeVisible();
      // Without `onError` the dock logs it, once; Firefox and WebKit give its text in their own way.
      await expect.poll(() => errors.length).toBe(1);
      errors.length = 0;
      await retry.click();
      await expect(panel(page, 'about').getByRole('button', { name: 'Break it' })).toBeVisible();
      await expect(retry).toHaveCount(0);
    });

    test('on a phone', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 780 });
      await expect(page.locator('[data-tsl="mobile-top"]')).toBeVisible();
      await panel(page, 'counter').getByRole('button', { name: 'Add one' }).click();
      await expect(count(page)).toHaveText('1');
      await tab(page, 'About').click();
      await expect(panel(page, 'about')).toBeVisible();
      await tab(page, 'Counter').click();
      await expect(count(page)).toHaveText('1');
      expect(await violations(page)).toEqual([]);
      await page.setViewportSize({ width: 1280, height: 800 });
      await expect(page.locator('[data-tsl="mobile-top"]')).toHaveCount(0);
      await expect(count(page)).toHaveText('1');
      expect(await violations(page)).toEqual([]);
    });
  });
}

test('the seven frameworks in one dock: used, dragged, saved and loaded again', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Layout', exact: true }).click();
  await page.getByRole('menuitemradio', { name: 'Frameworks' }).click();
  const all = PAGES.filter(([id]) => id !== 'element');
  for (const [id, name] of all) {
    await tab(page, name).click();
    await expect(panel(page, id)).toContainText(`${name}. Project: (none)`);
    await panel(page, id).getByRole('button', { name: 'Add one' }).click();
    await expect(count(page, id)).toHaveText('1');
    await panel(page, id).getByLabel('Not saved').fill(name);
  }
  // Each to the next group, with its text.
  for (const [id, name, to] of [['react', 'React', 'fw-b'], ['vue', 'Vue', 'fw-c'], ['solid', 'Solid', 'fw-a']] as const) {
    await tab(page, name).click();
    await drag(page, tab(page, name), group(page, to));
    await expect(inGroup(page, to, name)).toBeVisible();
    await expect(panel(page, id).getByLabel('Not saved')).toHaveValue(name);
  }
  await reload(page);
  await expect(inGroup(page, 'fw-b', 'React')).toBeVisible();
  for (const [id, name] of all) {
    await tab(page, name).click();
    await expect(count(page, id)).toHaveText('1');
  }
});
