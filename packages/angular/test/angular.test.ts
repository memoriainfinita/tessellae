// SPDX-License-Identifier: GPL-3.0-or-later
import '@angular/compiler';
import {
  ApplicationRef,
  Component,
  computed,
  createComponent,
  ElementRef,
  inject,
  InjectionToken,
  provideZonelessChangeDetection,
  signal,
  VERSION,
  type Signal,
  type Type,
  type WritableSignal,
} from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { battery, control, type App, type AppProps } from '@tessellae/conformance';
import { expect, it } from 'vitest';
import { injectDock, injectDockEvent, injectDockSlot, injectDockState, injectLayoutButton, injectPanel, panel } from '../src/index.ts';

const CTX = new InjectionToken<Signal<string>>('ctx');
const AT = new InjectionToken<WritableSignal<AppProps>>('at');

/** `@Component` without decorator syntax, which these tests are not compiled with. */
const component = (meta: Component, type: Type<unknown>): Type<unknown> => Component(meta)(type) as Type<unknown>;

const Main = component(
  {
    selector: 'fx-main',
    template: `
      <span data-test="ctx">{{ ctx() }}</span>
      <span data-test="count">{{ p.state()?.n ?? 0 }}</span>
      <button data-test="add" (click)="add()">Add</button>
      <span data-test="local">{{ local() }}</span>
      <button data-test="bump" (click)="local.set(local() + 1)">Bump</button>
      <input data-test="field" aria-label="Field" />
      <span data-test="visible">{{ p.visible() ? 'yes' : 'no' }}</span>
      <span data-test="seen">{{ seen().join(' ') }}</span>
      <button data-test="rename" (click)="p.setTitle('Renamed')">Rename</button>
      <button data-test="mark" (click)="p.setDecorations({ modified: true })">Mark</button>
    `,
  },
  class {
    readonly p = injectPanel<{ n: number }>();
    readonly ctx = inject(CTX);
    readonly local = signal(0);
    readonly seen = injectDockState(this.p.dock, (_s, d) => d.visiblePanels());
    constructor() {
      this.p.setIcon('star');
    }
    add(): void {
      this.p.setState({ n: (this.p.state()?.n ?? 0) + 1 });
    }
  },
);

const LOWEST = !!(import.meta as { env?: { LOWEST?: unknown } }).env?.LOWEST;

const Other = component({ selector: 'fx-other', template: '<p>Other</p>' }, class {});

const Doc = component(
  { selector: 'fx-doc', template: '<p data-test="doc">A document</p>' },
  class {
    constructor() {
      injectPanel().onClose(() => control.mayClose);
    }
  },
);

const Fails = component(
  { selector: 'fx-fails', template: '<p data-test="fine">{{ fine() }}</p><button data-test="break" (click)="breakIt()">Break</button>' },
  class {
    readonly broken = signal(false);
    readonly panel = injectPanel();
    breakIt(): void {
      // Before Angular 22 nothing tells the dock of what breaks later: the app does, as the guide says.
      if (LOWEST) this.panel.fail(new Error('broke later'));
      else this.broken.set(true);
    }
    readonly fine = computed(() => {
      if (this.broken()) throw new Error('broke later');
      return 'Fine';
    });
    constructor() {
      if (control.failMade) throw new Error('made badly');
    }
  },
);

const Plug = component(
  { selector: 'fx-plug', template: '<span data-test="plugged">{{ p.state()?.n ?? 0 }}</span><button data-test="plug-add" (click)="add()">Add</button>' },
  class {
    readonly p = injectPanel<{ n: number }>();
    add(): void {
      this.p.setState({ n: (this.p.state()?.n ?? 0) + 1 });
    }
  },
);

const Star = component({ selector: 'fx-star', template: '<svg class="star" viewBox="0 0 8 8" width="8" height="8"><circle cx="4" cy="4" r="3" /></svg>' }, class {});

const Header = component(
  { selector: 'fx-header', template: '<button data-test="header" (click)="press()">{{ slot.group }} {{ ctx() }}</button>' },
  class {
    readonly slot = injectDockSlot();
    readonly ctx = inject(CTX);
    press(): void {
      control.pressed++;
    }
  },
);
const Nothing = component(
  { selector: 'fx-nothing', template: '<p data-test="nothing">{{ ctx() }}</p>' },
  class {
    readonly ctx = inject(CTX);
  },
);
const Boom = component(
  { selector: 'fx-boom', template: '' },
  class {
    constructor() {
      throw new Error('slot');
    }
  },
);

const SLOTS = { none: {}, fine: { headerActions: Header, empty: Nothing }, fail: { headerActions: Boom, empty: Boom } };

const DockHere = component(
  { selector: 'fx-dock', template: '', host: { '[class]': 'at().className' } },
  class {
    readonly at = inject(AT);
    constructor() {
      injectDock(inject(ElementRef), () => {
        const { dock, lang, messages, onError, onMount, slots, rev } = this.at();
        return { dock, panels: rev >= 0 ? { main: Main, other: Other, doc: Doc, fails: Fails } : {}, icons: { star: Star }, lang, messages, onError, onMount, ...SLOTS[slots] };
      });
    }
  },
);

const ButtonHere = component(
  { selector: 'fx-button', template: '' },
  class {
    constructor() {
      const at = inject(AT);
      injectLayoutButton(inject(ElementRef), () => at().dock);
    }
  },
);

const Root = component(
  {
    selector: 'fx-root',
    imports: [DockHere, ButtonHere],
    providers: [
      {
        provide: CTX,
        useFactory: () => {
          const at = inject(AT);
          return computed(() => at().ctx);
        },
      },
    ],
    template: `
      <header><fx-button /><span data-test="outside">{{ outside() }}</span></header>
      @if (at().show) { <fx-dock /> }
    `,
  },
  class {
    readonly at = inject(AT);
    readonly outside = injectDockState(() => this.at().dock, (_s, d) => d.visiblePanels().length);
    constructor() {
      injectDockEvent(() => this.at().dock, 'announce', () => control.heard.push('announce'));
    }
  },
);

battery({
  name: 'Angular',
  plug: panel(Plug, createApplication({ providers: [provideZonelessChangeDetection()] }).then((app) => app.injector)),
  mount(node, first): App {
    const at = signal(first);
    let gone = false;
    let app: ApplicationRef | undefined;
    void createApplication({ providers: [provideZonelessChangeDetection(), { provide: AT, useValue: at }] }).then((a) => {
      app = a;
      if (gone) return a.destroy();
      const host = document.createElement('div');
      node.append(host);
      a.attachView(createComponent(Root, { environmentInjector: a.injector, hostElement: host }).hostView);
    });
    return {
      set: (next) => at.update((p) => ({ ...p, ...next })),
      unmount() {
        gone = true;
        app?.destroy();
      },
    };
  },
});

it('runs with the version it says', () => expect(VERSION.major).toBe(LOWEST ? '20' : '22'));

it('injectPanel outside a panel says so', async () => {
  const app = await createApplication({ providers: [provideZonelessChangeDetection()] });
  expect(() => createComponent(Doc, { environmentInjector: app.injector })).toThrow('injectPanel() works only inside a panel');
  app.destroy();
});
