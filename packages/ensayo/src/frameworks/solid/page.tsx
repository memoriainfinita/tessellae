/** @jsxImportSource @solidjs/web */
// SPDX-License-Identifier: GPL-3.0-or-later
import type { Dock } from '@tessellae/core';
import { LayoutButton, TessellaeDock, useDockState } from '@tessellae/solid';
import { render } from '@solidjs/web';
import { createSignal, Show } from 'solid-js';
import { newNote, onScreen } from '../dock.ts';
import { About, Counter, Note, Project } from './panels.tsx';

function App(props: { readonly dock: Dock }) {
  const [project, setProject] = createSignal('Atlas');
  const [shown, setShown] = createSignal(true);
  const n = useDockState(() => props.dock, (_state, d) => onScreen(d));
  return (
    <Project value={project}>
      <div class="bar">
        <LayoutButton dock={props.dock} />
        <button type="button" onClick={() => newNote(props.dock)}>New note</button>
        <label>Project <input value={project()} onInput={(e) => setProject(e.currentTarget.value)} /></label>
        <label><input type="checkbox" checked={shown()} onChange={(e) => setShown(e.currentTarget.checked)} /> Show the dock</label>
        <span>On screen: <output>{n()}</output></span>
      </div>
      <main>
        <Show when={shown()}>
          <TessellaeDock
            dock={props.dock}
            class="dock"
            panels={{ counter: Counter, about: About, note: Note }}
            headerActions={(group, dock) => group === 'docs' && <button type="button" onClick={() => newNote(dock)}>Add note</button>}
          />
        </Show>
      </main>
    </Project>
  );
}

export function start(node: HTMLElement, dock: Dock): void {
  render(() => <App dock={dock} />, node);
}
