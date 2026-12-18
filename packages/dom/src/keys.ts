// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Shortcut matching. Letters by `key` without case, and by `code` when not a
 * Latin letter; digits and everything else by `code` (`spec-dom.md`, 11).
 */
import { resolveSequence, type Platform, type ShortcutDefault } from '@tessellae/core';

const MAC_MODS: Readonly<Record<string, string>> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Meta: '⌘' };

/** US characters of the keys matched by `code`, when the browser does not give the layout. */
const US_KEYS: Readonly<Record<string, string>> = {
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';',
  Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/', IntlBackslash: '\\',
};

function keyText(code: string, layout: ReadonlyMap<string, string> | null, names: Readonly<Record<string, string>>): string {
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1] as string;
  const digit = /^Digit([0-9])$/.exec(code);
  if (digit || US_KEYS[code]) {
    const c = layout?.get(code);
    if (c) return c.toUpperCase();
    return digit ? (digit[1] as string) : (US_KEYS[code] as string);
  }
  return names[code] ?? code;
}

/** A key sequence as the user sees it (see `Matcher.displayKeys`); null if it is not one. */
export function sequenceText(
  text: string,
  platform: Platform,
  layout: ReadonlyMap<string, string> | null,
  names: Readonly<Record<string, string>>,
): string | null {
  const r = resolveSequence(text, platform);
  if (!r) return null;
  return r
    .split(' ')
    .map((chord) => {
      const parts = chord.split('+');
      const key = keyText(parts.pop() as string, layout, names);
      if (platform === 'mac') return parts.map((p) => MAC_MODS[p] ?? p).join('') + key;
      return [...parts.map((p) => names[p] ?? p), key].join('+');
    })
    .join(' ');
}

/** Platform from the browser; Mac for the Dock modifier family. */
export function platformOf(win: Window): Platform {
  const nav = win.navigator as Navigator & { userAgentData?: { platform?: string } };
  const p = nav.userAgentData?.platform ?? nav.platform ?? '';
  return /mac|iphone|ipad/i.test(p) ? 'mac' : 'other';
}

/** Canonical chord of a key event, in the core's order: Ctrl, Alt, Shift, Meta, key. */
export function eventChord(e: KeyboardEvent): string | null {
  if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return null;
  let key: string;
  if (/^[a-z]$/i.test(e.key)) key = `Key${e.key.toUpperCase()}`;
  else if (/^Key[A-Z]$/.test(e.code) || /^Digit[0-9]$/.test(e.code)) key = e.code;
  else if (e.key === 'ContextMenu') key = 'ContextMenu';
  else key = e.code || e.key;
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Meta');
  return [...mods, key].join('+');
}

export interface Match {
  readonly id: string;
  readonly scope: ShortcutDefault['scope'];
}

/** Matcher over a shortcut map with two-step sequences; the second step waits for the next key. */
export class Matcher {
  private bySequence = new Map<string, Match>();
  private prefixes = new Set<string>();
  private pending: string | null = null;

  constructor(map: Readonly<Record<string, ShortcutDefault>>, platform: Platform) {
    for (const [id, s] of Object.entries(map)) {
      for (const k of s.keys) {
        const r = resolveSequence(k, platform);
        if (!r) continue;
        if (!this.bySequence.has(r)) this.bySequence.set(r, { id, scope: s.scope });
        const parts = r.split(' ');
        if (parts.length === 2) this.prefixes.add(parts[0] as string);
      }
    }
  }

  /**
   * Feed a chord. Returns the match, `'pending'` when it starts a sequence,
   * or `null`. Escape cancels a pending sequence.
   */
  feed(chord: string): Match | 'pending' | null {
    if (this.pending) {
      const first = this.pending;
      this.pending = null;
      if (chord === 'Escape') return null;
      return this.bySequence.get(`${first} ${chord}`) ?? null;
    }
    const m = this.bySequence.get(chord);
    if (m) return m;
    if (this.prefixes.has(chord)) {
      this.pending = chord;
      return 'pending';
    }
    return null;
  }

  /** Display text of the first chord of a shortcut, for `aria-keyshortcuts`. */
  /**
   * A shortcut as the user sees it. Letters match by `key`, so they show as
   * the letter; digits and punctuation match by `code`, so they show what that
   * key types in the user's layout (`navigator.keyboard`, where the browser has
   * it; US characters otherwise). Mac uses its modifier symbols.
   */
  static displayKeys(
    map: Readonly<Record<string, ShortcutDefault>>,
    id: string,
    platform: Platform,
    layout: ReadonlyMap<string, string> | null,
    names: Readonly<Record<string, string>>,
  ): string | null {
    const k = map[id]?.keys[0];
    if (!k) return null;
    return sequenceText(k, platform, layout, names);
  }

  static ariaKeys(map: Readonly<Record<string, ShortcutDefault>>, id: string, platform: Platform): string | null {
    const k = map[id]?.keys[0];
    if (!k) return null;
    const r = resolveSequence(k, platform);
    if (!r) return null;
    return r
      .replace(/Key([A-Z])/g, '$1')
      .replace(/Digit([0-9])/g, '$1')
      .replace(/Ctrl/g, 'Control');
  }
}
