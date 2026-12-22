/** @jsxImportSource preact */
// SPDX-License-Identifier: GPL-3.0-or-later
import { panel, usePanel } from '@tessellae/preact';

const START = 'Take 3 felt right. Keys a little lower in the chorus; try the voice again tomorrow.';

/** Its text is the panel's own state: it stays when the panel moves, closes and comes back. */
function Notes() {
  const { state, setState } = usePanel<string>();
  return (
    <div class="box">
      <textarea class="code prose notes-text" aria-label="Session notes" value={state ?? START} onInput={(e) => setState(e.currentTarget.value)} />
      <p class="muted made">Made with Preact</p>
    </div>
  );
}

export const create = panel(Notes);
