// SPDX-License-Identifier: GPL-3.0-or-later
import '@angular/compiler';
import { ElementRef, inject, InjectionToken, provideZonelessChangeDetection, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { injectDock, injectDockSlot, injectDockState, injectLayoutButton } from '@tessellae/angular';
import type { Dock } from '@tessellae/core';
import { newNote, onScreen } from '../dock.ts';
import { About, component, Counter, Note, PROJECT } from './panels.ts';

const DOCK = new InjectionToken<Dock>('dock');

const Header = component(
  { selector: 'e-header', template: `@if (slot.group === 'docs') { <button type="button" (click)="add()">Add note</button> }` },
  class {
    readonly slot = injectDockSlot();
    add(): void {
      newNote(this.slot.dock);
    }
  },
);

const DockHere = component(
  { selector: 'e-dock', template: '', host: { class: 'dock' } },
  class {
    constructor() {
      const dock = inject(DOCK);
      injectDock(inject(ElementRef), () => ({ dock, panels: { counter: Counter, about: About, note: Note }, headerActions: Header }));
    }
  },
);

const Button = component(
  { selector: 'e-layout', template: '' },
  class {
    constructor() {
      injectLayoutButton(inject(ElementRef), inject(DOCK));
    }
  },
);

const App = component(
  {
    selector: 'e-root',
    imports: [DockHere, Button],
    host: { style: 'display: contents' },
    template: `
      <div class="bar">
        <e-layout />
        <button type="button" (click)="add()">New note</button>
        <label>Project <input [value]="project()" (input)="project.set($any($event.target).value)" /></label>
        <label><input type="checkbox" [checked]="shown()" (change)="shown.set($any($event.target).checked)" /> Show the dock</label>
        <span>On screen: <output>{{ n() }}</output></span>
      </div>
      <main>@if (shown()) { <e-dock /> }</main>
    `,
  },
  class {
    readonly dock = inject(DOCK);
    readonly project = inject(PROJECT);
    readonly shown = signal(true);
    readonly n = injectDockState(this.dock, (_state, d) => onScreen(d));
    add(): void {
      newNote(this.dock);
    }
  },
);

export async function start(node: HTMLElement, dock: Dock): Promise<void> {
  node.append(document.createElement('e-root'));
  await bootstrapApplication(App, {
    providers: [provideZonelessChangeDetection(), { provide: DOCK, useValue: dock }, { provide: PROJECT, useFactory: () => signal('Atlas') }],
  });
}
