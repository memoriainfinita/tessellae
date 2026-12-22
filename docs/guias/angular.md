# Angular

For Angular 20 or later, with zone.js or without. Read [Getting started](start.md) first: `dock.ts` comes from there.

Install `@tessellae/core`, `@tessellae/dom` and `@tessellae/angular` as [Getting started](start.md#install) shows.

Add the style sheet to `styles` in `angular.json`, or import it from your own:

```css
@import '@tessellae/dom/styles.css';
```

The adapter is made of functions, to call where `inject()` works: in a field or in the constructor.

## The dock

```ts
// app.ts
import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { injectDock, injectLayoutButton } from '@tessellae/angular';
import { dock } from './dock';
import { Header } from './header';
import { Help, Mixer, Note } from './panels';

@Component({
  selector: 'app-root',
  template: `
    <span #layout></span>
    <div #place class="dock"></div>
  `,
})
export class App {
  readonly lang = signal('en');
  private readonly place = viewChild<ElementRef<HTMLElement>>('place');
  private readonly layout = viewChild<ElementRef<HTMLElement>>('layout');

  constructor() {
    injectDock(this.place, () => ({
      dock,
      lang: this.lang(),
      panels: { mixer: Mixer, help: Help, note: Note },
      headerActions: Header,
      onError: (error) => console.error(error),
    }));
    injectLayoutButton(this.layout, dock);
  }
}
```

The options go in a function: when a signal it reads changes, the dock follows without mounting again. The `<div>` may be inside an `@if`. To use the component's own element, pass `inject(ElementRef)`.

## A panel

Panels are components created with the injectors of the one that called `injectDock`. Call `injectPanel()` at any depth inside a panel.

```ts
// panels.ts
import { Component, effect, signal } from '@angular/core';
import { injectPanel } from '@tessellae/angular';

@Component({
  selector: 'app-mixer',
  template: `
    <label>
      Gain
      <input #range type="range" [value]="panel.state()?.gain ?? 0" (input)="panel.setState({ gain: range.valueAsNumber })" />
    </label>
  `,
})
export class Mixer {
  protected readonly panel = injectPanel<{ gain: number }>();
}

@Component({ selector: 'app-help', template: '<p>Press F6 to go from one group to the next.</p>' })
export class Help {}

@Component({
  selector: 'app-note',
  template: `
    <textarea #area aria-label="Text" [value]="text()" (input)="text.set(area.value)"></textarea>
    <button type="button" (click)="panel.setState({ text: text() })">Save</button>
  `,
})
export class Note {
  protected readonly panel = injectPanel<{ text: string }>();
  protected readonly text = signal(this.panel.state()?.text ?? '');

  constructor() {
    const saved = () => this.panel.state()?.text ?? '';
    effect(() => this.panel.setDecorations({ modified: this.text() !== saved() }));
    // Asked before the document closes; `false` keeps it open.
    this.panel.onClose(() => this.text() === saved() || confirm('Close without saving?'));
  }
}
```

- `state`, a signal: what is saved with the panel. It also changes when something else changes it, such as an import. `setState` saves a plain copy
- `visible`, a signal: whether it is shown now. Hidden panels stay mounted; use it to stop what need not run
- `setTitle`, `setIcon`, `setDecorations`: what its tab says
- `fail(error)`: puts the failure panel in its place, with «Try again»
- `signal`: an `AbortSignal`, aborted when the panel goes
- `onClose`, `onBeforeMove`, `onAfterMove`: what the dock asks or tells, until the component goes

Angular makes an element with the component's selector inside the panel, as everywhere else. Style it with `:host`.

## Read the dock

```ts
// status.ts
import { Component } from '@angular/core';
import { injectDockEvent, injectDockState } from '@tessellae/angular';
import { dock } from './dock';

@Component({
  selector: 'app-status',
  template: `
    {{ open() }} on screen
    <button type="button" [disabled]="!canUndo()" (click)="undo()">Undo</button>
  `,
})
export class Status {
  protected readonly open = injectDockState(dock, (_state, d) => d.visiblePanels().length);
  protected readonly canUndo = injectDockState(dock, (_state, d) => d.history.canUndo());

  constructor() {
    injectDockEvent(dock, 'saveFailed', () => alert('The layout could not be saved.'));
  }

  protected undo(): void {
    dock.commands.history.undo();
  }
}
```

The signal changes only when what the selector returns does. It is compared one level deep; give a third argument to compare in another way.

## Headers, empty state and icons

`headerActions`, `entryActions` and `empty` are components. `injectDockSlot()` tells each which group or which panel it is for:

```ts
// header.ts
import { Component } from '@angular/core';
import { injectDockSlot } from '@tessellae/angular';

@Component({
  selector: 'app-header',
  template: `
    @if (slot.group === 'docs') {
      <button type="button" (click)="open()">New note</button>
    }
  `,
})
export class Header {
  protected readonly slot = injectDockSlot();

  protected open(): void {
    this.slot.dock.commands.panel.open({ panelType: 'note' });
  }
}
```

`icons` and `dockIcons` take components too: they are painted once and copied, as decoration, without events.

## Errors

A panel that breaks while it is created shows the failure panel; the rest of the dock goes on, and the error goes to `onError`.

With Angular 22, one that breaks later does the same. Angular 20 and 21 have no way to know it: there the error goes to your `ErrorHandler`, and the panel can tell the dock with `injectPanel().fail(error)`.

## Plug-ins and several frameworks

`panel()` gives the `create` of a single type. It works in a dock painted by any framework. It needs the injector of an Angular application:

```ts
// plugin.ts
import { provideZonelessChangeDetection } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { panel } from '@tessellae/angular';
import { dock } from './dock';
import { Help } from './panels';

const app = createApplication({ providers: [provideZonelessChangeDetection()] });

dock.registerType({ id: 'guide', name: 'Guide', single: true, create: panel(Help, app.then((ref) => ref.injector)) });
```

## Good to know

- Taking the element away keeps the dock: back again, every panel is where it was, with its saved state. What only lived in the component is new
- Mounting the same dock in two places at once throws an error that says so
- With a strict Content Security Policy, compile ahead of time, as `ng build` does. With Trusted Types, Angular asks for the policy `angular`: add it to your `trusted-types` directive
