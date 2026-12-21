/** @jsxImportSource @solidjs/web */
// SPDX-License-Identifier: GPL-3.0-or-later
import { panel, usePanel } from '@tessellae/solid';
import { createContext, createSignal, untrack, useContext, type Accessor } from 'solid-js';
import type { NoteState } from '../dock.ts';

export const Project = createContext<Accessor<string>>(() => '(none)');

export function Counter() {
  const { state, setState } = usePanel<number>();
  const project = useContext(Project);
  return (
    <div class="panel">
      <p>Solid. Project: {project()}</p>
      <p>Count: <output>{state() ?? 0}</output></p>
      <button type="button" onClick={() => setState((state() ?? 0) + 1)}>Add one</button>
      <label>Not saved <input /></label>
    </div>
  );
}

export function About() {
  const { fail } = usePanel();
  return (
    <div class="panel">
      <p>A panel made with Solid.</p>
      <button type="button" onClick={() => fail(new Error('Broken on purpose.'))}>Break it</button>
    </div>
  );
}

export function Note() {
  const { state, setState, setDecorations, onClose } = usePanel<NoteState>();
  const saved = (): string => state()?.text ?? '';
  const [text, setText] = createSignal(untrack(saved));
  onClose(() => text() === saved() || confirm('Close without saving?'));
  const change = (next: string): void => {
    setText(next);
    setDecorations({ modified: next !== saved() });
  };
  const save = (): void => {
    setState({ text: text() });
    setDecorations({ modified: false });
  };
  return (
    <div class="panel">
      <textarea aria-label="Note text" value={text()} onInput={(e) => change(e.currentTarget.value)} />
      <button type="button" onClick={save}>Save</button>
    </div>
  );
}

export const create = panel(Counter);
