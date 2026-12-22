// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The showcase: a gallery of live examples, one address each (`#<id>`), and a
 * page per example with the dock and a column beside it (`docs/diseno-demo.md`).
 * `?bare=<id>` paints one example alone, for the phone frame.
 */
import '@tessellae/dom/styles.css';
import './style.css';
import { EXAMPLES } from './examples/index.ts';
import { GUIDE, type Example, type Started } from './example.ts';
import { el } from './ui.ts';

const REPO = 'https://github.com/memoriainfinita/tessellae';
const app = document.getElementById('app') as HTMLElement;
const logo = (): SVGSVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'logo');
  svg.innerHTML = '<rect x="1" y="1" width="8" height="6" rx="1"/><rect x="10" y="1" width="5" height="9" rx="1" class="lit"/><rect x="1" y="8" width="8" height="7" rx="1"/><rect x="10" y="11" width="5" height="4" rx="1"/>';
  return svg;
};

let running: Started | null = null;
/** The example last shown, so its card gets the focus back. */
let last: string | null = null;

function stop(): void {
  running?.dispose();
  running = null;
}

function header(): HTMLElement {
  const brand = el('a', { href: '#', class: 'brand' }, logo(), 'tessellae');
  const nav = el('nav', {}, el('a', { href: `${GUIDE}README.md`, textContent: 'User guide' }), el('a', { href: REPO, textContent: 'Source' }), el('a', { href: './ensayo/', textContent: 'Rehearsal app' }));
  nav.setAttribute('aria-label', 'Project');
  return el('header', { class: 'top' }, brand, nav);
}

function thumb(ex: Example): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 120 75');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'thumb');
  svg.innerHTML = ex.thumb;
  return svg;
}

function gallery(): void {
  document.title = 'tessellae: docking layouts for web apps';
  const cards = el('ul', { class: 'cards' });
  for (const ex of EXAMPLES) {
    const link = el('a', { href: `#${ex.id}`, class: 'card' }, thumb(ex), el('h2', { textContent: ex.name }), el('p', { textContent: ex.blurb }));
    link.dataset.example = ex.id;
    cards.append(el('li', {}, link));
  }
  const main = el(
    'main',
    { id: 'main', class: 'gallery' },
    el('h1', { textContent: 'Docking layouts for web apps' }),
    el('p', { class: 'lead', textContent: 'The people who use the app choose what to see and where, with the mouse, the keyboard, a touch screen or a screen reader. Each example below is live: open it and arrange it as you like.' }),
    cards,
  );
  app.replaceChildren(header(), main);
  const back = last && main.querySelector<HTMLElement>(`[data-example="${last}"]`);
  if (back) back.focus();
}

/** After the dock has painted, the focus goes to its first selected tab. */
async function focusDock(stage: HTMLElement, started: Started): Promise<void> {
  await started.dock?.ready;
  started.view?.flush();
  // Some presentations (the board) lay out after a frame or two.
  for (let i = 0; i < 20 && running === started; i++) {
    const target = stage.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ?? stage.querySelector<HTMLElement>('iframe, button, [tabindex="0"]');
    if (target) return target.focus();
    await new Promise((r) => requestAnimationFrame(r));
  }
}

function page(ex: Example): void {
  document.title = `${ex.name}: tessellae`;
  last = ex.id;
  const tries = el('ul', { class: 'tries' }, ...ex.tries.map((t) => el('li', { textContent: t })));
  const notes = el('div', { class: 'notes', id: 'notes' }, el('h1', { textContent: ex.name }), tries, el('p', {}, el('a', { href: `${GUIDE}${ex.guide.page}`, textContent: ex.guide.label })));
  const fold = el('button', { type: 'button', class: 'fold', textContent: 'Hide notes' });
  fold.setAttribute('aria-expanded', 'true');
  fold.setAttribute('aria-controls', 'notes');
  const about = el('aside', { class: 'about' }, el('a', { href: '#', class: 'back', textContent: 'All examples' }), notes);
  about.setAttribute('aria-label', 'About this example');
  const tools = el('div', { class: 'tools' }, fold);
  const stage = el('div', { class: 'stage' });
  const work = el('div', { class: 'work' }, tools, stage);
  const main = el('main', { id: 'main', class: 'example' }, about, work);
  fold.addEventListener('click', () => {
    const open = fold.getAttribute('aria-expanded') !== 'true';
    fold.setAttribute('aria-expanded', String(open));
    fold.textContent = open ? 'Hide notes' : 'Show notes';
    main.classList.toggle('folded', !open);
  });
  app.replaceChildren(header(), main);
  running = ex.start(stage, tools);
  void focusDock(stage, running);
}

function route(): void {
  stop();
  const id = decodeURIComponent(location.hash.slice(1));
  const ex = EXAMPLES.find((e) => e.id === id);
  if (ex) page(ex);
  else gallery();
}

const bare = new URLSearchParams(location.search).get('bare');
const alone = bare && EXAMPLES.find((e) => e.id === bare);
if (alone) {
  document.documentElement.classList.add('bare');
  document.title = `${alone.name}: tessellae`;
  const tools = el('div', { class: 'tools' });
  const stage = el('div', { class: 'stage' });
  app.replaceChildren(el('main', { id: 'main', class: 'example' }, el('div', { class: 'work' }, tools, stage)));
  running = alone.start(stage, tools);
} else {
  addEventListener('hashchange', route);
  route();
}
