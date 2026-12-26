// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * @tessellae/dom: the framework-free DOM layer of tessellae. Importing it
 * touches neither `window` nor `document`; only `mountDock` needs a browser.
 */
export { mountDock, mounted, onMounted } from './mount.ts';
export type { BoardOptions, DockIcon, Entry, EntryPanel, MountedDock, MountOptions } from './mount.ts';
export { en, directionOf, edgeDirection } from './messages.ts';
export { builtinRenderers } from './render/renderers.ts';
export type { RenderCtx, Renderer } from './render/renderers.ts';
export type { DeepPartial, Direction, Messages, NamedParams } from './messages.ts';
export type { Decorations, DomPanelType, MoveInfo, PanelContext, PanelHandle, TitleOptions } from './types.ts';
export { eventChord, platformOf } from './keys.ts';
export { indexedDbStorage } from './storage/indexeddb.ts';
export type { IndexedDbOptions } from './storage/indexeddb.ts';
export type { ShownPref } from './dialogs/preferences.ts';
