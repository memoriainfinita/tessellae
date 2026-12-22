// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What the panels of the framework example share: plain TypeScript, no framework.
 * Each panel follows it with its own framework's way of watching a value. No sound.
 */

export interface Track {
  readonly id: string;
  readonly name: string;
  readonly muted: boolean;
  /** 0 to 100. */
  readonly level: number;
}

export interface Session {
  readonly playing: boolean;
  /** Beats per minute, 60 to 200. */
  readonly tempo: number;
  /** The eighth note of the bar now playing, 0 to 7. */
  readonly step: number;
  readonly tracks: readonly Track[];
  /** One row per track, one cell per eighth note. */
  readonly pattern: readonly (readonly boolean[])[];
}

export const STEPS = 8;
export const TEMPO = { min: 60, max: 200 } as const;

const row = (on: readonly number[]): boolean[] => Array.from({ length: STEPS }, (_, i) => on.includes(i));

const fresh = (): Session => ({
  playing: false,
  tempo: 96,
  step: 0,
  tracks: [
    { id: 'drums', name: 'Drums', muted: false, level: 80 },
    { id: 'bass', name: 'Bass', muted: false, level: 70 },
    { id: 'keys', name: 'Keys', muted: false, level: 55 },
    { id: 'voice', name: 'Voice', muted: true, level: 65 },
  ],
  pattern: [row([0, 2, 4, 6]), row([0, 3, 5]), row([2, 6]), row([4])],
});

let now = fresh();
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function set(next: Session): void {
  const was = now;
  now = next;
  if (was.playing !== next.playing || was.tempo !== next.tempo) clock();
  for (const l of listeners) l();
}

/** The step moves on every eighth note while playing. */
function clock(): void {
  clearInterval(timer);
  timer = now.playing ? setInterval(() => set({ ...now, step: (now.step + 1) % STEPS }), 60_000 / now.tempo / 2) : undefined;
}

const track = (id: string, change: (t: Track) => Track): void =>
  set({ ...now, tracks: now.tracks.map((t) => (t.id === id ? change(t) : t)) });

export const studio = {
  get: (): Session => now,
  /** Calls `fn` after every change; returns how to stop. */
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  play: (playing: boolean): void => set({ ...now, playing, step: playing ? now.step : 0 }),
  tempo: (tempo: number): void => {
    if (Number.isFinite(tempo) && tempo >= TEMPO.min && tempo <= TEMPO.max) set({ ...now, tempo: Math.round(tempo) });
  },
  level: (id: string, level: number): void => track(id, (t) => ({ ...t, level })),
  mute: (id: string): void => track(id, (t) => ({ ...t, muted: !t.muted })),
  toggle: (r: number, step: number): void =>
    set({ ...now, pattern: now.pattern.map((cells, i) => (i === r ? cells.map((on, j) => (j === step ? !on : on)) : cells)) }),
  /** A new session each time the example opens; `stop` when it closes. */
  reset(): void {
    clearInterval(timer);
    timer = undefined;
    listeners.clear();
    now = fresh();
  },
  stop(): void {
    clearInterval(timer);
    timer = undefined;
    listeners.clear();
  },
};

/** The beat of the bar, 1 to 4. */
export const beat = (s: Session): number => Math.floor(s.step / 2) + 1;
