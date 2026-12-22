// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, test as base, type Page } from '@playwright/test';
import axe from 'axe-core';

const EXAMPLES = ['editor', 'live', 'board', 'grid', 'nested', 'phone', 'keyboard', 'layouts', 'rtl', 'frameworks', 'entry', 'theme'];

/** Every journey ends without an error on the page. */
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

async function violations(page: Page): Promise<string[]> {
  await page.evaluate(axe.source);
  return page.evaluate(async () => {
    const r = await (window as unknown as { axe: typeof axe }).axe.run(document.body);
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
}

/** The example has painted: tabs, widget headers or the phone frame. */
const painted = (page: Page) => page.locator('.stage [role="tab"], .stage iframe, .stage .tsl-board .tsl-group').first();

/** Painted, and for the framework example also its six panels, whose code comes later. */
async function ready(page: Page, id: string): Promise<void> {
  await expect(painted(page)).toBeVisible();
  if (id === 'frameworks') await expect(page.locator('.stage .made')).toHaveCount(6, { timeout: 20_000 });
}

test('the gallery lists every example and passes axe', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Docking layouts for web apps');
  await expect(page.locator('.card')).toHaveCount(EXAMPLES.length);
  expect(await violations(page)).toEqual([]);
});

for (const id of EXAMPLES) {
  test(`example ${id} loads, with no failed panel and no axe violation`, async ({ page }) => {
    await page.goto(`/#${id}`);
    await ready(page, id);
    await expect(page.locator('.stage .tsl-failure')).toHaveCount(0);
    expect(await violations(page)).toEqual([]);
  });

  test(`example ${id} fits a narrower screen: no panel content wider than its panel`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(`/#${id}`);
    await ready(page, id);
    await page.waitForTimeout(300);
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.stage .tsl-tabpanel, .stage .tsl-host')]
        .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1)
        .map((e) => `${e.closest('[data-tsl-instance]')?.getAttribute('data-tsl-instance') ?? e.className}: ${e.scrollWidth}/${e.clientWidth}`),
    );
    expect(wide).toEqual([]);
  });
}

test('from the keyboard: a card opens its example, the focus goes into the dock and comes back to the card', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('[data-example="keyboard"]');
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('Without a mouse: tessellae');
  await expect(page.locator('.stage [role="tab"]').filter({ has: page.locator(':focus') }).or(page.locator('.stage [role="tab"]:focus'))).toHaveCount(1);
  await page.getByRole('link', { name: 'All examples' }).click();
  await expect(card).toBeFocused();
});

test('the notes fold away and come back', async ({ page }) => {
  await page.goto('/#editor');
  const fold = page.getByRole('button', { name: 'Hide notes' });
  await fold.click();
  await expect(page.getByRole('button', { name: 'Show notes' })).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.notes')).toBeHidden();
  await page.getByRole('button', { name: 'Show notes' }).click();
  await expect(page.locator('.notes')).toBeVisible();
});

test('any framework: six frameworks in one dock, and a change in one shows in the others', async ({ page }) => {
  await page.goto('/#frameworks');
  await ready(page, 'frameworks');
  const stage = page.locator('.stage');
  for (const f of ['React', 'Preact', 'Vue', 'Svelte', 'Solid', 'Angular']) await expect(stage.getByText(`Made with ${f}`, { exact: true })).toBeVisible();
  // Typed key by key, through values out of range on the way.
  const tempo = stage.getByRole('spinbutton', { name: 'Tempo' });
  await tempo.selectText();
  await tempo.pressSequentially('150');
  await expect(stage.getByText('150 BPM')).toBeVisible();
  await stage.getByRole('button', { name: 'Play' }).click();
  await expect(stage.getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(stage.locator('.seq td.now')).toHaveCount(4);
  await stage.getByRole('button', { name: 'Mute Bass' }).click();
  await expect(stage.getByRole('slider', { name: /^Bass\s*, muted$/ })).toBeVisible();
  await stage.getByRole('button', { name: 'Drums, step 2' }).click();
  await expect(stage.getByRole('button', { name: 'Drums, step 2' })).toHaveAttribute('aria-pressed', 'true');
  expect(await violations(page)).toEqual([]);
});

test('any framework: a React panel moved to a floating window keeps driving the others', async ({ page }) => {
  await page.goto('/#frameworks');
  await ready(page, 'frameworks');
  await page.getByRole('tab', { name: /^Transport/ }).focus();
  await page.keyboard.press('Shift+F10');
  await page.getByRole('menuitem', { name: /^Move/ }).click();
  await page.getByRole('menuitem', { name: /^Floating window/ }).click();
  const float = page.locator('[data-tsl="float"]');
  await expect(float.getByText('Made with React')).toBeVisible();
  await float.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('.stage .beats li.on')).not.toHaveText('1', { timeout: 5_000 });
});

test('live show: Go runs the next cue and writes it in the log', async ({ page }) => {
  await page.goto('/#live');
  await page.getByRole('button', { name: 'Go: cue 3' }).click();
  await expect(page.getByRole('button', { name: 'Go: cue 4' })).toBeVisible();
  await page.getByRole('tab', { name: 'Log', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Show log' })).toContainText('Cue 3 Opening film');
});

test('bring things in: a card opens as a note where the user chooses, without dragging', async ({ page }) => {
  await page.goto('/#entry');
  await page.getByRole('button', { name: 'Set list' }).click();
  await page.getByRole('menuitem', { name: /^To group/ }).press('ArrowRight');
  await page.getByRole('menu', { name: 'To group' }).getByRole('menuitem', { name: 'Empty documents area' }).click();
  await expect(page.getByRole('tab', { name: 'Set list', exact: true })).toBeVisible();
});

test('the phone frame shows the phone layout', async ({ page }) => {
  await page.goto('/#phone');
  const phone = page.frameLocator('iframe.phone');
  await expect(phone.getByRole('tab', { name: 'Today', exact: true })).toBeVisible();
  await phone.getByRole('tab', { name: 'Map', exact: true }).click();
  await expect(phone.getByRole('img', { name: /Map of the day/ })).toBeVisible();
});

test('every example is its own address, and Back returns to the gallery', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-example="board"]').click();
  await expect(page).toHaveURL(/#board$/);
  await page.goBack();
  await expect(page.locator('.card')).toHaveCount(EXAMPLES.length);
});
