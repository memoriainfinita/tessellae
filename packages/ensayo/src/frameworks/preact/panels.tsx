/** @jsxImportSource preact */
// SPDX-License-Identifier: GPL-3.0-or-later
import { panel, usePanel } from '@tessellae/preact';
import { createContext } from 'preact';
import { useContext, useState } from 'preact/hooks';
import type { NoteState } from '../dock.ts';

export const Project = createContext('(none)');

export function Counter() {
  const { state: n = 0, setState } = usePanel<number>();
  const project = useContext(Project);
  return (
    <div class="panel">
      <p>Preact. Project: {project}</p>
      <p>Count: <output>{n}</output></p>
      <button type="button" onClick={() => setState(n + 1)}>Add one</button>
      <label>Not saved <input /></label>
    </div>
  );
}

export function About() {
  const { fail } = usePanel();
  return (
    <div class="panel">
      <p>A panel made with Preact.</p>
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
    <div class="panel">
      <textarea aria-label="Note text" value={text} onInput={(e) => change(e.currentTarget.value)} />
      <button type="button" onClick={save}>Save</button>
    </div>
  );
}

export const create = panel(Counter);
