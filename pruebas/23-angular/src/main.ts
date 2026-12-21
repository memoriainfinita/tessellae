// An Angular app compiled ahead of time, the same for Angular 20, 21 and 22. `construir.mjs` copies it into each.
// With decorators and templates, as an app of its own would be written.
import { Component, computed, ElementRef, ErrorHandler, inject, Injectable, NgZone, signal, VERSION, viewChild } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { build, cmd, createDock, type Dock } from '@tessellae/core';
import type { DomPanelType } from '@tessellae/dom';
import { injectDock, injectDockEvent, injectDockSlot, injectDockState, injectLayoutButton, injectPanel } from '@tessellae/angular';

@Injectable({ providedIn: 'root' })
class Project {
  readonly name = signal('one');
}

@Component({
  selector: 'app-main',
  template: `
    <span data-test="ctx">{{ project.name() }}</span>
    <span data-test="count">{{ panel.state()?.n ?? 0 }}</span>
    <button data-test="add" (click)="add()">Add</button>
    <span data-test="local">{{ local() }}</span>
    <button data-test="bump" (click)="local.set(local() + 1)">Bump</button>
    <span data-test="visible">{{ panel.visible() ? 'yes' : 'no' }}</span>
    <span data-test="zone">{{ zone() }}</span>
  `,
})
class Main {
  protected readonly panel = injectPanel<{ n: number }>();
  protected readonly project = inject(Project);
  protected readonly local = signal(0);
  protected readonly zone = signal('');
  add(): void {
    this.zone.set(NgZone.isInAngularZone() ? 'in' : 'out');
    this.panel.setState({ n: (this.panel.state()?.n ?? 0) + 1 });
  }
}

/** Holds its count in a plain field: with zone.js it is painted only if the click runs in Angular's zone. */
@Component({
  selector: 'app-plain',
  template: '<span data-test="plain">{{ n }}</span><button data-test="plain-add" (click)="n = n + 1">Add</button>',
})
class Plain {
  protected n = 0;
}

@Component({
  selector: 'app-fails',
  template: `<p data-test="fine">{{ fine() }}</p>
    <button data-test="break" (click)="broken.set(true)">Break</button>
    <button data-test="say" (click)="panel.fail(error)">Say it</button>`,
})
class Fails {
  protected readonly panel = injectPanel();
  protected readonly error = new Error('said by the app');
  protected readonly broken = signal(false);
  protected readonly fine = computed(() => {
    if (this.broken()) throw new Error('broke later');
    return 'Fine';
  });
  constructor() {
    if (control.failMade) throw new Error('made badly');
  }
}

@Component({ selector: 'app-header', template: '<button data-test="header">{{ slot.group }} {{ project.name() }}</button>' })
class Header {
  protected readonly slot = injectDockSlot();
  protected readonly project = inject(Project);
}

const control = { failMade: false, errors: [] as string[], handled: [] as string[], heard: 0 };

const types: DomPanelType[] = [
  { id: 'main', name: 'Main', single: true },
  { id: 'plain', name: 'Plain', single: true },
  { id: 'fails', name: 'Fails', single: true },
];
const dock: Dock = createDock({
  types,
  layouts: [
    {
      id: 'desktop',
      widths: ['compact', 'medium', 'expanded'],
      main: build.split('inline', [1, build.tabs(['main'], { id: 'a' })], [1, build.tabs(['plain'], { id: 'b' })]),
    },
  ],
});

@Component({
  selector: 'app-root',
  template: `
    <header><span #button></span> <span data-test="outside">{{ panels() }}</span></header>
    @if (show()) { <div #dock class="dock"></div> }
  `,
})
class App {
  readonly show = signal(true);
  readonly lang = signal('en');
  readonly project = inject(Project);
  protected readonly panels = injectDockState(dock, (_s, d) => d.visiblePanels().length);
  private readonly place = viewChild<ElementRef<HTMLElement>>('dock');
  private readonly button = viewChild<ElementRef<HTMLElement>>('button');
  constructor() {
    injectDock(this.place, () => ({
      dock,
      panels: { main: Main, plain: Plain, fails: Fails },
      headerActions: Header,
      lang: this.lang(),
      onError: (e) => control.errors.push(String((e as Error).message ?? e)),
    }));
    injectLayoutButton(this.button, dock);
    injectDockEvent(dock, 'announce', () => control.heard++);
  }
}

class Handler implements ErrorHandler {
  handleError(e: unknown): void {
    control.handled.push(String((e as Error)?.message ?? e));
  }
}

void bootstrapApplication(App, { providers: [{ provide: ErrorHandler, useClass: Handler }] }).then((ref) => {
  const app = ref.components[0]!.instance as App;
  Object.assign(window, { prueba: { version: VERSION.full, zone: 'Zone' in window, control, dock, cmd, app, destroy: () => ref.destroy() } });
});
