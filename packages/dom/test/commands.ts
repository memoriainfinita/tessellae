// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Real input for the drag tests (`diseno-arrastre.md`, 2): Playwright's mouse
 * in every browser, and touch through CDP in Chromium. Points come in the
 * test page's client coordinates and are turned into the window's, through
 * the iframe's place and scale.
 */
import type {} from '@vitest/browser-playwright';
import type { CDPSession } from 'playwright';
import type { BrowserCommand } from 'vitest/node';

declare module 'vitest/browser' {
  interface BrowserCommands {
    mouse(steps: Step[], innerWidth: number): Promise<void>;
    touch(steps: Step[], innerWidth: number): Promise<void>;
  }
}

export interface Step {
  readonly type: 'down' | 'move' | 'up' | 'wait';
  readonly x?: number;
  readonly y?: number;
  /** Moves: split into this many events. Wait: milliseconds. */
  readonly n?: number;
}

async function toPage(ctx: Parameters<BrowserCommand>[0], innerWidth: number): Promise<(x: number, y: number) => { x: number; y: number }> {
  const frame = await ctx.frame();
  const box = await (await frame.frameElement()).boundingBox();
  if (!box) throw new Error('no test frame');
  const scale = box.width / innerWidth;
  return (x, y) => ({ x: box.x + x * scale, y: box.y + y * scale });
}

export const mouse: BrowserCommand<[steps: Step[], innerWidth: number]> = async (ctx, steps, innerWidth) => {
  const at = await toPage(ctx, innerWidth);
  const m = ctx.page.mouse;
  for (const s of steps) {
    if (s.type === 'wait') await new Promise((r) => setTimeout(r, s.n ?? 0));
    else {
      const p = at(s.x ?? 0, s.y ?? 0);
      if (s.type === 'move') await m.move(p.x, p.y, { steps: s.n ?? 1 });
      else {
        await m.move(p.x, p.y);
        await (s.type === 'down' ? m.down() : m.up());
      }
    }
  }
};

export const touch: BrowserCommand<[steps: Step[], innerWidth: number]> = async (ctx, steps, innerWidth) => {
  if (ctx.context.browser()?.browserType().name() !== 'chromium') throw new Error('touch needs Chromium');
  const at = await toPage(ctx, innerWidth);
  // One session per page: a touch goes on across calls, so the test can look between them.
  let cdp = sessions.get(ctx.page);
  if (!cdp) {
    cdp = await ctx.context.newCDPSession(ctx.page);
    sessions.set(ctx.page, cdp);
  }
  let last = lastTouch.get(ctx.page) ?? { x: 0, y: 0 };
  try {
    for (const s of steps) {
      if (s.type === 'wait') {
        await new Promise((r) => setTimeout(r, s.n ?? 0));
        continue;
      }
      const p = at(s.x ?? 0, s.y ?? 0);
      if (s.type === 'move') {
        const n = s.n ?? 1;
        for (let i = 1; i <= n; i++) {
          const q = { x: last.x + ((p.x - last.x) * i) / n, y: last.y + ((p.y - last.y) * i) / n };
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [q] });
        }
      } else await cdp.send('Input.dispatchTouchEvent', { type: s.type === 'down' ? 'touchStart' : 'touchEnd', touchPoints: s.type === 'down' ? [p] : [] });
      last = p;
    }
  } finally {
    lastTouch.set(ctx.page, last);
  }
};

const sessions = new WeakMap<object, CDPSession>();
const lastTouch = new WeakMap<object, { x: number; y: number }>();
