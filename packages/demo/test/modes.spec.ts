// SPDX-License-Identifier: GPL-3.0-or-later
/** The gallery on a phone-sized screen, in the light look and with forced colours (`docs/diseno-demo.md`, 7). */
import { expect, test as base, type Page } from '@playwright/test';
import axe from 'axe-core';

const EXAMPLES = ['editor', 'live', 'board', 'grid', 'nested', 'phone', 'keyboard', 'layouts', 'rtl', 'frameworks', 'entry', 'theme'];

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

/**
 * Painted; for the framework example, its panels on screen too (one on a phone, six otherwise), whose code comes later.
 * Only those in sight count: a first measure taken before the stage has its phone width can make all six, and the
 * phone layout keeps what was made.
 */
async function ready(page: Page, id: string, shown = 6): Promise<void> {
  await expect(page.locator('.stage [role="tab"], .stage iframe, .stage .tsl-board .tsl-group').first()).toBeVisible();
  if (id === 'frameworks') await expect(page.locator('.stage .made').filter({ visible: true })).toHaveCount(shown, { timeout: 20_000 });
}

/** Nothing on the page scrolls sideways. */
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('on a phone-sized screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the gallery fits and passes axe', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.card')).toHaveCount(EXAMPLES.length);
    expect(await sideways(page)).toBe(0);
    expect(await violations(page)).toEqual([]);
  });

  for (const id of EXAMPLES) {
    test(`example ${id} works, fits and passes axe`, async ({ page }) => {
      await page.goto(`/#${id}`);
      await ready(page, id, 1);
      await expect(page.locator('.stage .tsl-failure')).toHaveCount(0);
      await page.waitForTimeout(300);
      expect(await sideways(page)).toBe(0);
      expect(await violations(page)).toEqual([]);
    });
  }
});

test.describe('in the light look', () => {
  test.use({ colorScheme: 'light' });

  test('the gallery passes axe, contrast included', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.card')).toHaveCount(EXAMPLES.length);
    expect(await violations(page)).toEqual([]);
  });

  for (const id of EXAMPLES) {
    test(`example ${id} passes axe, contrast included`, async ({ page }) => {
      await page.goto(`/#${id}`);
      await ready(page, id);
      await page.waitForTimeout(300);
      expect(await violations(page)).toEqual([]);
    });
  }
});
