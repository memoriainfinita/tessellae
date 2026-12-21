/** @jsxImportSource react */
// SPDX-License-Identifier: GPL-3.0-or-later
import type { Dock } from '@tessellae/core';
import { LayoutButton, TessellaeDock, useDockState } from '@tessellae/react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { newNote, onScreen } from '../dock.ts';
import { About, Counter, Note, Project } from './panels.tsx';

function App({ dock }: { readonly dock: Dock }) {
  const [project, setProject] = useState('Atlas');
  const [shown, setShown] = useState(true);
  const n = useDockState(dock, (_state, d) => onScreen(d));
  return (
    <Project.Provider value={project}>
      <div className="bar">
        <LayoutButton dock={dock} />
        <button type="button" onClick={() => newNote(dock)}>New note</button>
        <label>Project <input value={project} onChange={(e) => setProject(e.target.value)} /></label>
        <label><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} /> Show the dock</label>
        <span>On screen: <output>{n}</output></span>
      </div>
      <main>
        {shown && (
          <TessellaeDock
            dock={dock}
            className="dock"
            panels={{ counter: Counter, about: About, note: Note }}
            headerActions={(group) => group === 'docs' && <button type="button" onClick={() => newNote(dock)}>Add note</button>}
          />
        )}
      </main>
    </Project.Provider>
  );
}

export function start(node: HTMLElement, dock: Dock): void {
  createRoot(node).render(<StrictMode><App dock={dock} /></StrictMode>);
}
