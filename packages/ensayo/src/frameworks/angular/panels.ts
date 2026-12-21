// SPDX-License-Identifier: GPL-3.0-or-later
// Angular compiles these in the browser, only in this rehearsal; an app uses decorators and compiles before (`pruebas/23-angular`).
import '@angular/compiler';
import { Component, effect, inject, InjectionToken, provideZonelessChangeDetection, signal, type Signal, type Type } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { injectPanel, panel } from '@tessellae/angular';
import type { NoteState } from '../dock.ts';

export const component = (meta: Component, type: Type<unknown>): Type<unknown> => Component(meta)(type) as Type<unknown>;

export const PROJECT = new InjectionToken<Signal<string>>('project', { providedIn: 'root', factory: () => signal('(none)') });

export const Counter = component(
  {
    selector: 'e-counter',
    host: { class: 'panel' },
    template: `
      <p>Angular. Project: {{ project() }}</p>
      <p>Count: <output>{{ panel.state() ?? 0 }}</output></p>
      <button type="button" (click)="panel.setState((panel.state() ?? 0) + 1)">Add one</button>
      <label>Not saved <input /></label>
    `,
  },
  class {
    readonly panel = injectPanel<number>();
    readonly project = inject(PROJECT);
  },
);

export const About = component(
  {
    selector: 'e-about',
    host: { class: 'panel' },
    template: `<p>A panel made with Angular.</p><button type="button" (click)="breakIt()">Break it</button>`,
  },
  class {
    readonly panel = injectPanel();
    breakIt(): void {
      this.panel.fail(new Error('Broken on purpose.'));
    }
  },
);

export const Note = component(
  {
    selector: 'e-note',
    host: { class: 'panel' },
    template: `
      <textarea aria-label="Note text" [value]="text()" (input)="text.set($any($event.target).value)"></textarea>
      <button type="button" (click)="panel.setState({ text: text() })">Save</button>
    `,
  },
  class {
    readonly panel = injectPanel<NoteState>();
    readonly text = signal(this.panel.state()?.text ?? '');
    constructor() {
      const same = (): boolean => this.text() === (this.panel.state()?.text ?? '');
      effect(() => this.panel.setDecorations({ modified: !same() }));
      this.panel.onClose(() => same() || confirm('Close without saving?'));
    }
  },
);

/** For the dock with every framework, where there is no Angular app: one only for the panel. */
export const create: ReturnType<typeof panel> = (ctx) =>
  panel(
    Counter,
    createApplication({ providers: [provideZonelessChangeDetection()] }).then((app) => app.injector),
  )(ctx);
