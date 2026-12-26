// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * @tessellae/core: the framework-free, DOM-free core of tessellae. Importing
 * it runs nothing.
 */

export { createDock } from './dock.ts';
export type {
  BeforeClose,
  Change,
  CommandMethods,
  DispatchOptions,
  DispatchResult,
  Dock,
  DockOptions,
  DockStatus,
  Listener,
  LoadOutcome,
  StorageAdapter,
  StoredBackup,
} from './dock.ts';

export type * from './model/types.ts';
export { build, buildLayout } from './model/build.ts';
export type { BuildNode, Built, FactoryLayout, MosaicOptions, PanelRef, TabsOptions } from './model/build.ts';
export type { ZoneSide, ZoneSpec, ZonesOptions } from './model/zones.ts';
export { ancestors, groupOf, levelOf, mainRoot, panelIndex, panelNode, rootOf, rootsOf, tabGroups } from './model/nodes.ts';

export { COMMANDS } from './commands/types.ts';
export type { Command, CommandMeta, CommandOf, CommandType, Outcome, RejectReason } from './commands/types.ts';
export { applyCommand } from './commands/apply.ts';
export { FACTORY_NAME, NAME_TAKEN, nameOwner } from './commands/layout.ts';
export { cmd } from './commands/build.ts';

export { checkDocument, checkLayout } from './checks.ts';
export { cleanup } from './cleanup.ts';
export { constraintOf, distribute, materializeSizes, resizeChild, resolveSizes } from './sizing.ts';
export type { Constraint, Space } from './sizing.ts';

export { activeLayout, checkTarget, EDGE_SIDES, ownTile, placeFits, targets } from './queries/targets.ts';
export type { MoveContext, Movable, Placeable, Target } from './queries/targets.ts';
export { coverOf, isCovered, isKnown, isPassage, neighbor, onScreen, readingOrder, visiblePanels } from './queries/view.ts';
export { dockRoot, holderOf, hostAbove, hostChain, maximizedIn, nestedRoot, outerRoot, panelsInside } from './queries/levels.ts';
export type { OrderedGroup } from './queries/view.ts';
export { foldedChild, foldedIn } from './queries/fold.ts';
export { foldedAt, foldedTile, isFolded, mosaicNow, shownGroups, viewMosaic } from './queries/mosaic.ts';
export type { MosaicView, Tracks } from './queries/mosaic.ts';
export { DEFAULT_MIN_COLUMN, columnCount, nextTile, tilesOf } from './model/mosaic.ts';
export type { Tile } from './model/mosaic.ts';

export { allows, migrateState, tagsShare, textOf, typeVersion } from './registry.ts';
export type { BoardHints, InsertSizing, PanelType, SizeHints, Text, Where } from './registry.ts';
export { widgetSize } from './commands/window.ts';
export { DEFAULT_ROW_HEIGHT, FIT_MIN_ROWS, boardSize, firstFree, fitCells, hiddenWidgets, pairCells, overlaps, readingIndices, type BoardSize } from './model/board.ts';
export { admits, baseAdmits, boardPresentation, fixedPresentation, freePresentation, mobilePresentation, zonesPresentation } from './presentation.ts';
export type { PresentationRules } from './presentation.ts';

export { canRedo, canUndo, emptyHistory, rebase, record, redo, seal, snapshotOf, undo } from './history.ts';
export type { History, Snapshot } from './history.ts';

export { factoryDocument, FORMAT, loadDocument, migrateDocument } from './document/load.ts';
export { exportLayout, fixRules, freeName, importLayouts, layoutName } from './document/transfer.ts';
export type { ExportState, ImportResult } from './document/transfer.ts';
export { mergeDocuments, mergeExternal } from './document/merge.ts';
export type { AppVersioning, LoadFailure, LoadResult } from './document/load.ts';
export { exportPanels, restorePanels } from './document/partial.ts';
export type { ExportOptions, PartialDocument } from './document/partial.ts';

export { effectivePrefs, LIBRARY_PREFS, prefsDiff } from './prefs.ts';
export {
  ALWAYS_ACTIVE,
  baseShortcuts,
  chordProblems,
  chordText,
  conflicts,
  DEFAULT_SHORTCUTS,
  effectiveShortcuts,
  parseChord,
  parseSequence,
  resolveSequence,
} from './shortcuts.ts';
export type { Chord, ChordProblem, Conflict, Platform, ShortcutDefault, ShortcutScope } from './shortcuts.ts';

export { DEFAULT_WIDTHS, widthClassOf } from './env.ts';
export { MOBILE_LAYOUT } from './model/mobile.ts';
export type { Env, WidthClass } from './env.ts';
export { Emitter } from './events.ts';
export type { DockEventName, DockEvents } from './events.ts';
export type { Announcement, CommandParams, MessageKey, MessageParams } from './messages.ts';
