// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * @tessellae/element: tessellae as a custom element, for plain HTML and for
 * any framework without an adapter. Importing it does nothing; call
 * `defineDockElement()`.
 */
import type { Dock } from '@tessellae/core';
import { mountDock, type DomPanelType, type MountedDock, type MountOptions } from '@tessellae/dom';
import { followTexts, passOn } from '@tessellae/dom/adapter';

/** The `<tessellae-dock>` element. */
export interface TessellaeDockElement extends HTMLElement {
  /** The dock to paint, from `createDock`. Another one unmounts the first. May be set before the element is defined or placed. */
  dock: Dock | null;
  /**
   * The options of `mountDock`. Set again, the language, the texts and the
   * functions (`onError`, `entry`, `print`…) are followed; the rest is read
   * when the dock is mounted.
   */
  options: MountOptions;
  /** What the mounted dock can be asked for, or null while it is not mounted. */
  readonly mounted: MountedDock | null;
}

/** `tessellae-mount`, fired on the element each time its dock is mounted; it bubbles. */
export type TessellaeMountEvent = CustomEvent<MountedDock>;

declare global {
  interface HTMLElementTagNameMap {
    'tessellae-dock': TessellaeDockElement;
  }
  interface HTMLElementEventMap {
    'tessellae-mount': TessellaeMountEvent;
  }
}

/** The content of `<template data-panel="id">`, a child of the element, for a type that brings none. */
function templateFor(el: HTMLElement, type: string): HTMLTemplateElement | undefined {
  for (const c of el.children) if (c.localName === 'template' && (c as HTMLElement).dataset.panel === type) return c as HTMLTemplateElement;
  return undefined;
}

function createClass(): CustomElementConstructor {
  return class extends HTMLElement implements TessellaeDockElement {
    static readonly observedAttributes = ['lang'];

    #dock: Dock | null = null;
    #options: MountOptions = {};
    #mounted: MountedDock | null = null;
    #texts = (): void => {};
    /** The document it is mounted in: in another one it is mounted anew. */
    #where: Document | null = null;
    /** Templates the page adds later give content to the panels without it. */
    #templates: MutationObserver | null = null;

    get dock(): Dock | null {
      return this.#dock;
    }
    set dock(dock: Dock | null) {
      if (dock === this.#dock) return;
      this.#unmount();
      this.#dock = dock;
      this.#mount();
    }

    get options(): MountOptions {
      return this.#options;
    }
    set options(options: MountOptions) {
      this.#options = options ?? {};
      this.#texts();
      this.#mounted?.refreshContent();
    }

    get mounted(): MountedDock | null {
      return this.#mounted;
    }

    connectedCallback(): void {
      // Set before the element was defined: those are plain properties of the node, over the accessors.
      for (const name of ['options', 'dock'] as const) {
        if (!Object.hasOwn(this, name)) continue;
        const value = this[name];
        delete (this as Partial<TessellaeDockElement>)[name];
        (this as Record<typeof name, unknown>)[name] = value;
      }
      if (this.#mounted && this.#where !== this.ownerDocument) this.#unmount();
      this.#mount();
    }

    /** Moved with `moveBefore()`: everything in it stays as it is. */
    connectedMoveCallback(): void {}

    /** Taken out and put back in the same task, as `append` does when it moves it, it stays mounted. */
    disconnectedCallback(): void {
      queueMicrotask(() => {
        if (!this.isConnected) this.#unmount();
      });
    }

    attributeChangedCallback(): void {
      this.#texts();
    }

    readonly #read = (): MountOptions => {
      const lang = this.#options.lang ?? this.getAttribute('lang');
      return lang ? { ...this.#options, lang } : this.#options;
    };

    readonly #content = (type: DomPanelType): DomPanelType['create'] | null => {
      const given = this.#options.content?.(type);
      if (given) return given;
      if (!templateFor(this, type.id)) return null;
      return (ctx) => {
        const t = templateFor(this, type.id);
        if (t) ctx.host.append(ctx.host.ownerDocument.importNode(t.content, true));
      };
    };

    #mount(): void {
      if (!this.#dock || this.#mounted || !this.isConnected) return;
      this.#where = this.ownerDocument;
      const { icons, dockIcons, headerActions, entryActions, empty } = this.#options;
      const own = { icons, dockIcons, headerActions, entryActions, empty, content: this.#content };
      // Not a spread: what `passOn` gives reads the functions each time.
      const m = mountDock(this.#dock, this, Object.assign(passOn(this.#read), own) as MountOptions);
      this.#mounted = m;
      this.#texts = followTexts(m, this.#read);
      this.#templates = new MutationObserver((records) => {
        if (records.some((r) => [...r.addedNodes].some((n) => n.nodeName === 'TEMPLATE'))) m.refreshContent();
      });
      this.#templates.observe(this, { childList: true });
      this.dispatchEvent(new CustomEvent('tessellae-mount', { detail: m, bubbles: true }));
    }

    #unmount(): void {
      const m = this.#mounted;
      if (!m) return;
      this.#mounted = null;
      this.#texts = () => {};
      this.#templates?.disconnect();
      this.#templates = null;
      m.dispose();
    }
  };
}

/**
 * Define the element, `<tessellae-dock>` unless given another name. Does
 * nothing on a server, or when that name is already defined.
 */
export function defineDockElement(name = 'tessellae-dock'): void {
  if (typeof customElements === 'undefined' || customElements.get(name)) return;
  customElements.define(name, createClass());
}
