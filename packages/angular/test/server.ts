// SPDX-License-Identifier: GPL-3.0-or-later
import '@angular/compiler';
import { Component, ElementRef, enableProdMode, inject, provideZonelessChangeDetection, type Type } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { check, serverDock } from '@tessellae/conformance/server';
import { injectDock, injectDockEvent, injectDockState, injectLayoutButton } from '../src/index.ts';

enableProdMode();
const { dock, left } = serverDock();
const component = (meta: Component, type: Type<unknown>): Type<unknown> => Component(meta)(type) as Type<unknown>;

const Main = component({ selector: 's-main', template: 'Panel of the app' }, class {});
const Here = component(
  { selector: 's-dock', template: '' },
  class {
    constructor() {
      injectDock(inject(ElementRef), () => ({ dock, panels: { main: Main } }));
    }
  },
);
const App = component(
  { selector: 's-root', imports: [Here], template: '<span></span><p>{{ n() }} visible</p><s-dock class="mine" />' },
  class {
    readonly n = injectDockState(dock, (_s, d) => d.visiblePanels().length);
    constructor() {
      injectDockEvent(() => dock, 'announce', () => {});
      injectLayoutButton(inject(ElementRef), dock);
    }
  },
);
const html = await renderApplication(
  (context: BootstrapContext) => bootstrapApplication(App, { providers: [provideServerRendering(), provideZonelessChangeDetection()] }, context),
  { document: '<html><body><s-root></s-root></body></html>', url: 'http://localhost/', allowedHosts: ['localhost'] },
);
check(html, left());
