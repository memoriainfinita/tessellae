/** @jsxImportSource @solidjs/web */
// SPDX-License-Identifier: GPL-3.0-or-later
import { panel } from '@tessellae/solid';
import { createSignal, For, onCleanup } from 'solid-js';
import { STEPS, studio } from './studio.ts';

const CELLS = Array.from({ length: STEPS }, (_, i) => i);

function Sequencer() {
  const [s, setS] = createSignal(studio.get());
  onCleanup(studio.subscribe(() => setS(studio.get())));
  return (
    <div class="box">
      <table class="seq">
        <caption class="sr">Pattern: one row per track, one cell per eighth note</caption>
        <tbody>
          <For each={s().tracks}>
            {(t, r) => (
              <tr class={{ 'muted-track': t.muted }}>
                <th scope="row">{t.name}</th>
                <For each={CELLS}>
                  {(i) => (
                    <td class={{ now: s().playing && s().step === i }}>
                      <button
                        type="button"
                        aria-label={`${t.name}, step ${i + 1}`}
                        aria-pressed={s().pattern[r()]?.[i] ? 'true' : 'false'}
                        onClick={() => studio.toggle(r(), i)}
                      />
                    </td>
                  )}
                </For>
              </tr>
            )}
          </For>
        </tbody>
      </table>
      <p class="muted made">Made with Solid</p>
    </div>
  );
}

export const create = panel(Sequencer);
