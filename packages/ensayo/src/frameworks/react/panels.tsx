/** @jsxImportSource react */
// SPDX-License-Identifier: GPL-3.0-or-later
import { panel, usePanel } from '@tessellae/react';
import { createContext, useContext, useState } from 'react';
import type { NoteState } from '../dock.ts';

export const Project = createContext('(none)');

export function Counter() {
  const { state: n = 0, setState } = usePanel<number>();
  const project = useContext(Project);
  return (
    <div className="panel">
      <p>React. Project: {project}</p>
      <p>Count: <output>{n}</output></p>
      <button type="button" onClick={() => setState(n + 1)}>Add one</button>
      <label>Not saved <input /></label>
    </div>
  );
}

export function About() {
  const { fail } = usePanel();
  return (
    <div className="panel">
      <p>A panel made with React.</p>
      <button type="button" onClick={() => fail(new Error('Broken on purpose.'))}>Break it</button>
    </div>
  );
}

export function Note() {
  const { state, setState, setDecorations } = usePanel<NoteState>();
  const saved = state?.text ?? '';
  const [text, setText] = useState(saved);
  usePanel({ onClose: () => text === saved || confirm('Close without saving?') });
  const change = (next: string): void => {
    setText(next);
    setDecorations({ modified: next !== saved });
  };
  const save = (): void => {
    setState({ text });
    setDecorations({ modified: false });
  };
  return (
    <div className="panel">
      <textarea aria-label="Note text" value={text} onChange={(e) => change(e.target.value)} />
      <button type="button" onClick={save}>Save</button>
    </div>
  );
}

export const create = panel(Counter);
