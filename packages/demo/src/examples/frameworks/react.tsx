/** @jsxImportSource react */
// SPDX-License-Identifier: GPL-3.0-or-later
import { panel } from '@tessellae/react';
import { useState, useSyncExternalStore } from 'react';
import { beat, STEPS, studio, TEMPO } from './studio.ts';

function Transport() {
  const s = useSyncExternalStore(studio.subscribe, studio.get);
  // What is being typed: it may pass through values out of range ("1" on the way to "150"); only a valid one reaches the session.
  const [draft, setDraft] = useState<string | undefined>();
  return (
    <div className="box">
      <div className="bar-tools">
        <button type="button" onClick={() => studio.play(!s.playing)}>{s.playing ? 'Stop' : 'Play'}</button>
        <label>
          Tempo <input
            type="number"
            min={TEMPO.min}
            max={TEMPO.max}
            value={draft ?? s.tempo}
            onChange={(e) => {
              setDraft(e.currentTarget.value);
              studio.tempo(e.currentTarget.valueAsNumber);
            }}
            onBlur={() => setDraft(undefined)}
          /> BPM
        </label>
      </div>
      <p className="big mono">Beat {beat(s)}</p>
      <p className="muted">Step {s.step + 1} of {STEPS}, {s.playing ? 'playing' : 'stopped'}</p>
      <p className="muted made">Made with React</p>
    </div>
  );
}

export const create = panel(Transport);
