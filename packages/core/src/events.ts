// SPDX-License-Identifier: GPL-3.0-or-later
import type { CommandType, RejectReason } from './commands/types.ts';
import type { LoadFailure } from './document/load.ts';
import type { Announcement } from './messages.ts';
import type { Id } from './model/types.ts';

/** Events: what is not state. State changes go through `subscribe`. */
export interface DockEvents {
  /** `dock.status` changed: loading ended, or a good import lets saving resume. Not a change of `dock.state`. */
  readonly status: { readonly status: 'loading' | 'ready' | 'failed' };
  /** Loading failed: the original was backed up and the factory layout loaded. */
  readonly loadFailed: { readonly reason: LoadFailure; readonly problems?: readonly string[]; readonly error?: unknown };
  /** Importing a file failed; nothing changed (`diseno-ajustes.md`, T). */
  readonly importFailed: { readonly reason: LoadFailure; readonly problems?: readonly string[]; readonly error?: unknown };
  /** Whether persistent storage was granted (`navigator.storage.persist()`); telling the user is up to the app. */
  readonly persisted: { readonly granted: boolean };
  /** A document's close waits for the panel's answer. */
  readonly closePending: { readonly instance: Id };
  readonly closeResolved: { readonly instance: Id; readonly closed: boolean };
  /**
   * What a command or loading has to say, untranslated: the DOM layer translates
   * and says it. Only part of what the dock says: the DOM layer also speaks by
   * itself (a drag, the board, a nested dock), and `MountOptions.onAnnounce`
   * hears all of it. For an app without the DOM layer, this is all there is.
   */
  readonly announce: Announcement;
  /** A command that opens a window arrived without a user gesture. */
  readonly gestureRequired: { readonly command: CommandType };
  /** Migrating one instance's state failed; it stays unknown. */
  readonly migrationFailed: { readonly instance: Id; readonly type: Id; readonly error: unknown };
  /** What changed is not saved. The dock tries again by itself, and with the next change; this comes once until something changes. */
  readonly saveFailed: { readonly error: unknown };
  readonly rejected: { readonly command: CommandType; readonly reason: RejectReason; readonly detail?: string };
}

/** Names for `dock.events.on`. */
export type DockEventName = keyof DockEvents;

/**
 * An app's function threw: its error is reported as an uncaught one, and the
 * dock goes on with the other functions and with saving.
 */
export function reportThrown(error: unknown): void {
  const g = globalThis as { reportError?: (e: unknown) => void; console?: { error(e: unknown): void } };
  if (g.reportError) g.reportError(error);
  else g.console?.error(error);
}

/** Minimal typed emitter. */
export class Emitter {
  private readonly handlers = new Map<DockEventName, Set<(payload: never) => void>>();

  on<K extends DockEventName>(name: K, fn: (payload: DockEvents[K]) => void): () => void {
    let set = this.handlers.get(name);
    if (!set) {
      set = new Set();
      this.handlers.set(name, set);
    }
    set.add(fn as (payload: never) => void);
    return () => set.delete(fn as (payload: never) => void);
  }

  emit<K extends DockEventName>(name: K, payload: DockEvents[K]): void {
    for (const fn of [...(this.handlers.get(name) ?? [])]) {
      try {
        (fn as (p: DockEvents[K]) => void)(payload);
      } catch (error) {
        reportThrown(error);
      }
    }
  }

  clear(): void {
    this.handlers.clear();
  }
}
