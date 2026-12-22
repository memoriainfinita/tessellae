// SPDX-License-Identifier: GPL-3.0-or-later
// Angular compiles this in the browser, so the demo needs no Angular build step; an app compiles ahead of time.
import '@angular/compiler';
import { Component, DestroyRef, inject, provideZonelessChangeDetection, signal, type EnvironmentInjector, type Type } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { panel } from '@tessellae/angular';
import { studio } from './studio.ts';

const Tracks = Component({
  selector: 'demo-tracks',
  host: { class: 'box' },
  template: `
    <ul class="tracklist">
      @for (t of s().tracks; track t.id) {
        <li [class.muted-track]="t.muted">
          <span>{{ t.name }}</span>
          <button type="button" [attr.aria-pressed]="t.muted" [attr.aria-label]="'Mute ' + t.name" (click)="mute(t.id)">Mute</button>
        </li>
      }
    </ul>
    <p class="muted made">Made with Angular</p>
  `,
})(
  class {
    readonly s = signal(studio.get());
    constructor() {
      inject(DestroyRef).onDestroy(studio.subscribe(() => this.s.set(studio.get())));
    }
    mute(id: string): void {
      studio.mute(id);
    }
  },
) as Type<unknown>;

/** One small Angular application for every Tracks panel, made the first time one is shown. */
let injector: Promise<EnvironmentInjector> | undefined;

export const create: ReturnType<typeof panel> = (ctx) =>
  panel(Tracks, (injector ??= createApplication({ providers: [provideZonelessChangeDetection()] }).then((app) => app.injector)))(ctx);
