// SPDX-License-Identifier: GPL-3.0-or-later
import type { Prefs } from './model/types.ts';

/** Library defaults; the app may change any of them (the user's choices are saved as differences). */
export const LIBRARY_PREFS: Prefs = {
  shortcuts: {},
  peekOnHover: false,
  peekDelay: 500,
  dimUnfocused: false,
  tabOverflow: 'menu',
  pinnedTabs: 'row',
  resize: 'live',
  closedWindow: 'float',
};

export { effectivePrefs, prefsDiff } from './commands/layout.ts';
