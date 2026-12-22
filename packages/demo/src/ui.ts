// SPDX-License-Identifier: GPL-3.0-or-later
/** Small DOM helpers and made-up content shared by the examples. Nothing is downloaded. */

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...kids: (Node | string | null | false)[]): HTMLElementTagNameMap[K] {
  const { class: cls, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (cls) e.className = cls;
  for (const k of kids) if (k !== null && k !== false) e.append(k);
  return e;
}

export const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A canvas that draws every frame while it is on screen; with reduced motion,
 * one still frame. Returns the canvas and a stop function.
 */
export function animated(width: number, height: number, draw: (g: CanvasRenderingContext2D, t: number) => void): { canvas: HTMLCanvasElement; stop: () => void; pause: (on: boolean) => void } {
  const canvas = el('canvas', { width, height });
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const started = performance.now();
  let raf = 0;
  let paused = false;
  const frame = (): void => {
    draw(g, (performance.now() - started) / 1000);
    if (!paused && !reduced()) raf = requestAnimationFrame(frame);
  };
  frame();
  return {
    canvas,
    stop: () => cancelAnimationFrame(raf),
    pause: (on) => {
      paused = on;
      cancelAnimationFrame(raf);
      if (!on) frame();
    },
  };
}

/** A small moving picture, as a camera or a programme feed would show. */
export function scene(hue: number, label: string): (g: CanvasRenderingContext2D, t: number) => void {
  return (g, t) => {
    const { width: w, height: h } = g.canvas;
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, `hsl(${hue} 45% 22%)`);
    sky.addColorStop(1, `hsl(${hue} 50% 6%)`);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) {
      const x = w / 2 + Math.cos(t * (0.5 + i * 0.2) + i * 2) * w * 0.32;
      const y = h * 0.55 + Math.sin(t * (0.7 + i * 0.15) + i) * h * 0.18;
      const r = h * (0.08 + i * 0.03);
      const spot = g.createRadialGradient(x, y, 0, x, y, r * 2.4);
      spot.addColorStop(0, `hsl(${(hue + 40 * i) % 360} 80% 70% / 0.9)`);
      spot.addColorStop(1, 'transparent');
      g.fillStyle = spot;
      g.fillRect(0, 0, w, h);
    }
    g.fillStyle = 'rgb(255 255 255 / 0.85)';
    g.font = `${Math.round(h / 11)}px system-ui, sans-serif`;
    g.fillText(label, h / 14, h / 7);
    const s = Math.floor(t);
    g.fillText(`${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`, w - h / 14 - g.measureText('00:00').width, h / 7);
  };
}

/** A list of buttons: each opens something. */
export function choices(label: string, items: readonly string[], pick: (item: string) => void): HTMLElement {
  const list = el('ul', { class: 'choices' });
  list.setAttribute('aria-label', label);
  for (const item of items) {
    const b = el('button', { type: 'button', textContent: item });
    b.addEventListener('click', () => pick(item));
    list.append(el('li', {}, b));
  }
  return list;
}

/** A panel's padded box. */
export const box = (...kids: (Node | string | null | false)[]): HTMLElement => el('div', { class: 'box' }, ...kids);
