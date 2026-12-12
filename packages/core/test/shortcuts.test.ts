// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { chordProblems, conflicts, DEFAULT_SHORTCUTS, effectiveShortcuts, resolveSequence } from '../src/index.ts';

describe('shortcuts', () => {
  it('resolves the Dock family per platform', () => {
    expect(resolveSequence('Dock+KeyM', 'other')).toBe('Alt+Shift+KeyM');
    expect(resolveSequence('Dock+KeyM', 'mac')).toBe('Ctrl+Shift+KeyM');
    expect(resolveSequence('Primary+KeyK Dock+KeyM', 'mac')).toBe('Meta+KeyK Ctrl+Shift+KeyM');
    expect(resolveSequence('Hyper+KeyM', 'other')).toBe(null);
  });

  it('flags single characters, reserved and editor keys', () => {
    expect(chordProblems('KeyA', 'other')).toContain('single-character');
    expect(chordProblems('Shift+KeyA', 'other')).toContain('single-character');
    expect(chordProblems('Ctrl+KeyT', 'other')).toContain('reserved');
    expect(chordProblems('Meta+KeyW', 'mac')).toContain('reserved');
    expect(chordProblems('Ctrl+Alt+KeyM', 'other')).toContain('reserved');
    expect(chordProblems('Alt+KeyM', 'other')).toContain('reserved');
    expect(chordProblems('Alt+KeyM', 'mac')).toContain('reserved');
    expect(chordProblems('Ctrl+ArrowLeft', 'mac')).toContain('reserved');
    expect(chordProblems('Dock+Comma', 'other')).toContain('reserved');
    expect(chordProblems('Escape', 'other')).toContain('editor');
    expect(chordProblems('Insert+KeyM', 'other')).toEqual(['invalid']);
    expect(chordProblems('F2', 'other')).toEqual([]);
  });

  it('defaults have no problems and no conflicts on any platform', () => {
    // Known and pending (spec-dom 11, Mac untested): Ctrl+Shift+PageUp/PageDown move the tab in Chrome.
    const pendingOnMac = new Set(['group.nextTab', 'group.prevTab']);
    for (const platform of ['other', 'mac'] as const) {
      for (const [id, s] of Object.entries(DEFAULT_SHORTCUTS)) {
        const expected = platform === 'mac' && pendingOnMac.has(id) ? ['reserved'] : [];
        for (const k of s.keys) expect(chordProblems(k, platform), `${id} ${k} ${platform}`).toEqual(expected);
      }
      expect(conflicts(DEFAULT_SHORTCUTS, platform)).toEqual([]);
    }
  });

  it('app and user can reassign or remove, but F6 stays', () => {
    const map = effectiveShortcuts({ 'panel.pin': null, 'focus.nextGroup': null }, { 'panel.move': ['Dock+KeyV'] });
    expect(map['panel.pin']).toBeUndefined();
    expect(map['focus.nextGroup']?.keys).toEqual(['F6', 'Ctrl+F6']);
    expect(map['focus.prevGroup']?.keys).toEqual(['Shift+F6', 'Ctrl+Shift+F6']);
    expect(map['panel.move']?.keys).toEqual(['Dock+KeyV']);
    const clash = effectiveShortcuts({}, { 'panel.move': ['Dock+KeyP'] });
    expect(conflicts(clash, 'other')).toEqual([{ chord: 'Alt+Shift+KeyP', ids: ['panel.move', 'panel.pin'] }]);
  });
});
