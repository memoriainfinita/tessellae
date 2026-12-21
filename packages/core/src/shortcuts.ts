// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Key map as data. A chord is `Mod+Mod+Key`, with the key as a
 * `KeyboardEvent.code` name (`KeyM`, `Digit1`, `F6`, `PageDown`, `Enter`).
 * Abstract modifiers: `Dock` (Alt+Shift on Windows and Linux, Ctrl+Shift on
 * Mac) and `Primary` (Ctrl, or Cmd on Mac). A two-step sequence is two chords
 * separated by a space. The DOM layer listens and matches.
 */

/** Which modifier `Dock` stands for, and which chords are reserved. */
export type Platform = 'mac' | 'other';

/** Where a shortcut works: anywhere in the dock, or only on dock controls (never inside panel content). */
export type ShortcutScope = 'dock' | 'controls';

/** The chords of a command and where they work. */
export interface ShortcutDefault {
  readonly keys: readonly string[];
  readonly scope: ShortcutScope;
}

const tabs: Record<string, ShortcutDefault> = {};
for (let i = 1; i <= 9; i++) tabs[`group.tab.${i}`] = { keys: [`Dock+Digit${i}`], scope: 'controls' };

/** Default shortcuts by shortcut id (a command id, or `group.tab.N`). */
export const DEFAULT_SHORTCUTS: Readonly<Record<string, ShortcutDefault>> = {
  'focus.nextGroup': { keys: ['F6', 'Ctrl+F6'], scope: 'dock' },
  'focus.prevGroup': { keys: ['Shift+F6', 'Ctrl+Shift+F6'], scope: 'dock' },
  // No chord of its own: the user gives it one (`diseno-presentaciones.md`, 10, 7).
  'focus.parentDock': { keys: [], scope: 'dock' },
  'panel.move': { keys: ['Dock+KeyM'], scope: 'controls' },
  'panel.pin': { keys: ['Dock+KeyP'], scope: 'controls' },
  'window.float': { keys: ['Dock+KeyF'], scope: 'controls' },
  // No chord of its own: the user gives it one (`diseno-presentaciones.md`, 5, gap 16).
  'window.dock': { keys: [], scope: 'controls' },
  // Separate windows, likewise (`diseno-presentaciones.md`, 6, 7 and hueco 8).
  'window.detach': { keys: [], scope: 'controls' },
  'window.attach': { keys: [], scope: 'controls' },
  'edge.dock': { keys: ['Dock+KeyB'], scope: 'controls' },
  // Edges and sheets: no chord of their own (`diseno-presentaciones.md`, 7, 8 and hueco 43).
  'edge.autoHide': { keys: [], scope: 'controls' },
  'sheet.height': { keys: [], scope: 'controls' },
  // Mosaic, likewise; the first two open their submenu (`diseno-presentaciones.md`, 9, hueco 17).
  'mosaic.columns': { keys: [], scope: 'controls' },
  'mosaic.swap': { keys: [], scope: 'controls' },
  'mosaic.arrange': { keys: [], scope: 'controls' },
  'panels.all':{ keys: [], scope: 'dock' },
  'group.maximize': { keys: ['Dock+Enter'], scope: 'controls' },
  'history.undo': { keys: ['Dock+KeyZ'], scope: 'controls' },
  'history.redo': { keys: ['Dock+KeyY'], scope: 'controls' },
  ...tabs,
  'group.nextTab': { keys: ['Dock+PageDown'], scope: 'controls' },
  'group.prevTab': { keys: ['Dock+PageUp'], scope: 'controls' },
  'panel.close': { keys: ['Delete'], scope: 'controls' },
  'panel.rename': { keys: ['F2'], scope: 'controls' },
  // Layout menu actions: no chord of their own, reachable from anywhere once given one (`diseno-ajustes.md`, M).
  'layout.menu': { keys: [], scope: 'dock' },
  'layout.saveAs': { keys: [], scope: 'dock' },
  'layout.lock': { keys: [], scope: 'dock' },
  'prefs.open': { keys: [], scope: 'dock' },
  'shortcuts.help': { keys: [], scope: 'dock' },
};

/** Shortcuts the app may reassign but not remove. */
export const ALWAYS_ACTIVE: ReadonlySet<string> = new Set(['focus.nextGroup', 'focus.prevGroup']);

const MODS = ['Ctrl', 'Alt', 'Shift', 'Meta'] as const;
type Mod = (typeof MODS)[number];

const KEY = /^(Key[A-Z]|Digit[0-9]|F([1-9]|1[0-9]|2[0-4])|Enter|Escape|Tab|Space|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right)|ContextMenu|CapsLock|Numpad[0-9A-Za-z]+|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash|IntlBackslash)$/;
const PUNCTUATION = /^(Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash|IntlBackslash)$/;

/** A chord resolved for a platform. */
export interface Chord {
  readonly mods: ReadonlySet<Mod>;
  readonly key: string;
}

/** Parse one chord for a platform; `null` if malformed. */
export function parseChord(text: string, platform: Platform): Chord | null {
  const parts = text.split('+').map((p) => p.trim()).filter(Boolean);
  const key = parts.pop();
  if (!key || !KEY.test(key)) return null;
  const mods = new Set<Mod>();
  for (const p of parts) {
    if (p === 'Dock') {
      mods.add(platform === 'mac' ? 'Ctrl' : 'Alt');
      mods.add('Shift');
    } else if (p === 'Primary') mods.add(platform === 'mac' ? 'Meta' : 'Ctrl');
    else if ((MODS as readonly string[]).includes(p)) mods.add(p as Mod);
    else return null;
  }
  return { mods, key };
}

/** Canonical text of a chord: modifiers in a fixed order. */
export function chordText(c: Chord): string {
  return [...MODS.filter((m) => c.mods.has(m)), c.key].join('+');
}

/** Parse a sequence of one or two chords. */
export function parseSequence(text: string, platform: Platform): Chord[] | null {
  const steps = text.trim().split(/\s+/);
  if (steps.length < 1 || steps.length > 2) return null;
  const out: Chord[] = [];
  for (const s of steps) {
    const c = parseChord(s, platform);
    if (!c) return null;
    out.push(c);
  }
  return out;
}

/** Canonical text of a sequence for a platform, or `null` if malformed. */
export function resolveSequence(text: string, platform: Platform): string | null {
  const seq = parseSequence(text, platform);
  return seq ? seq.map(chordText).join(' ') : null;
}

/** Why a chord cannot be used; see `chordProblems`. */
export type ChordProblem = 'invalid' | 'single-character' | 'reserved' | 'editor';

const isCharacter = (key: string): boolean => /^(Key[A-Z]|Digit[0-9]|Space)$/.test(key) || PUNCTUATION.test(key);

/** Why a chord cannot be used: browser or screen-reader reserved, single character, punctuation, or an editor key. */
export function chordProblems(text: string, platform: Platform): ChordProblem[] {
  const seq = parseSequence(text, platform);
  if (!seq) return ['invalid'];
  const out = new Set<ChordProblem>();
  for (const c of seq) {
    const m = c.mods;
    const has = (x: Mod): boolean => m.has(x);
    const only = (...xs: Mod[]): boolean => m.size === xs.length && xs.every(has);
    // WCAG 2.1.4: no single character keys (Shift alone does not count as a modifier).
    if (isCharacter(c.key) && (m.size === 0 || only('Shift'))) out.add('single-character');
    if (PUNCTUATION.test(c.key)) out.add('reserved');
    if (c.key === 'Escape' || c.key === 'Tab') out.add('editor');
    if (c.key === 'Insert' || c.key === 'CapsLock') out.add('reserved');
    const primary: Mod = platform === 'mac' ? 'Meta' : 'Ctrl';
    // Browser: new tab or window, close, reopen, next and previous tab, quit.
    if (has(primary) && !has('Alt') && ['KeyT', 'KeyN', 'KeyW', 'KeyQ'].includes(c.key)) out.add('reserved');
    // Ctrl+Tab and Ctrl+PageUp/PageDown change tab; with Shift, Chrome moves the tab.
    if (has('Ctrl') && (c.key === 'Tab' || c.key === 'PageUp' || c.key === 'PageDown') && !has('Alt')) out.add('reserved');
    if (platform === 'other') {
      // Ctrl+Alt is AltGr on Windows; Alt+letter opens browser menus.
      if (has('Ctrl') && has('Alt')) out.add('reserved');
      if (only('Alt') && /^Key[A-Z]$/.test(c.key)) out.add('reserved');
    } else {
      // Option+letter types characters; Ctrl+arrows is Mission Control; Ctrl+Option is VoiceOver.
      if ((only('Alt') || only('Alt', 'Shift')) && isCharacter(c.key)) out.add('reserved');
      if (has('Ctrl') && c.key.startsWith('Arrow')) out.add('reserved');
      if (has('Ctrl') && has('Alt')) out.add('reserved');
    }
  }
  return [...out];
}

/** Effective shortcut map: defaults, then the app's changes, then the user's. `null` removes, except always-active ones. */
export function effectiveShortcuts(
  app: Readonly<Record<string, readonly string[] | null>> = {},
  user: Readonly<Record<string, readonly string[] | null>> = {},
): Record<string, ShortcutDefault> {
  const out: Record<string, ShortcutDefault> = {};
  const ids = new Set([...Object.keys(DEFAULT_SHORTCUTS), ...Object.keys(app), ...Object.keys(user)]);
  for (const id of ids) {
    const def = DEFAULT_SHORTCUTS[id];
    const scope = def?.scope ?? 'controls';
    let keys: readonly string[] | null = def?.keys ?? [];
    if (id in app) keys = app[id] ?? null;
    if (id in user) keys = user[id] ?? null;
    if (keys === null || keys.length === 0) {
      if (ALWAYS_ACTIVE.has(id) && def) out[id] = def;
      continue;
    }
    out[id] = { keys, scope };
  }
  return out;
}

/**
 * Every shortcut id the dock knows, with the app's keys before the user's
 * changes: the defaults, then the app's changes. Ids without keys are listed
 * too, for the editor (`diseno-ajustes.md`, M).
 */
export function baseShortcuts(app: Readonly<Record<string, readonly string[] | null>> = {}): Record<string, ShortcutDefault> {
  const out: Record<string, ShortcutDefault> = {};
  for (const id of new Set([...Object.keys(DEFAULT_SHORTCUTS), ...Object.keys(app)])) {
    const def = DEFAULT_SHORTCUTS[id];
    const keys = id in app ? (app[id] ?? []) : (def?.keys ?? []);
    out[id] = { keys: keys.length === 0 && ALWAYS_ACTIVE.has(id) && def ? def.keys : keys, scope: def?.scope ?? 'controls' };
  }
  return out;
}

/**
 * A chord used by more than one shortcut in overlapping scopes. `prefix`: the
 * first id's sequence is the start of the others', so they never run
 * (`diseno-ajustes.md`, W); `chord` is then the shorter one.
 */
export interface Conflict {
  readonly chord: string;
  readonly ids: readonly string[];
  readonly prefix?: boolean;
}

/**
 * Conflicts for a platform: the same resolved sequence, or one that starts
 * with another, where scopes overlap (`dock` overlaps everything).
 */
export function conflicts(map: Readonly<Record<string, ShortcutDefault>>, platform: Platform): Conflict[] {
  const by = new Map<string, { id: string; scope: ShortcutScope }[]>();
  for (const [id, s] of Object.entries(map)) {
    for (const k of s.keys) {
      const r = resolveSequence(k, platform);
      if (!r) continue;
      const list = by.get(r) ?? [];
      list.push({ id, scope: s.scope });
      by.set(r, list);
    }
  }
  const out: Conflict[] = [];
  for (const [chord, list] of by) {
    const ids = [...new Set(list.map((x) => x.id))];
    if (ids.length > 1) out.push({ chord, ids });
  }
  for (const [short, a] of by) {
    const longer = new Set<string>();
    for (const [long, b] of by) if (long.startsWith(`${short} `)) for (const x of b) longer.add(x.id);
    const own = new Set(a.map((x) => x.id));
    const others = [...longer].filter((id) => !own.has(id));
    for (const id of own) if (others.length) out.push({ chord: short, ids: [id, ...others], prefix: true });
  }
  return out;
}
