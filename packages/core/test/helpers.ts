// SPDX-License-Identifier: GPL-3.0-or-later
import { build, createDock, type DockOptions, type FactoryLayout, type PanelType, type StorageAdapter } from '../src/index.ts';

/** Deterministic id generator. */
export function seqIds(prefix = 'n'): () => string {
  let n = 0;
  return () => `${prefix}${n++}`;
}

export const TYPES: PanelType[] = [
  { id: 'explorer', name: 'Explorer', single: true, size: { min: 100, default: 240 } },
  { id: 'outline', name: 'Outline', single: true },
  { id: 'terminal', name: 'Terminal', single: true, size: { min: 80 } },
  { id: 'editor', name: 'Editor', document: true, rename: true },
  { id: 'host', name: 'Host', single: true, hostsDock: true },
];

export const DESKTOP: FactoryLayout = {
  id: 'desktop',
  widths: ['medium', 'expanded'],
  main: build.split(
    'inline',
    [1, build.tabs(['explorer', 'outline'], { id: 'side' })],
    [3, build.split('block', [3, build.tabs([], { id: 'docs', role: 'documents' })], [1, build.tabs(['terminal'], { id: 'bottom' })])],
  ),
};

export const MOBILE: FactoryLayout = {
  id: 'mobile',
  widths: ['compact'],
  main: build.tabs(['explorer', 'outline', 'terminal'], { id: 'm' }),
};

export function makeDock(extra: Partial<DockOptions> = {}) {
  return createDock({ types: TYPES, layouts: [DESKTOP, MOBILE], ids: seqIds(), ...extra });
}

/** In-memory storage that records calls. */
export function memoryStorage(initial: unknown = null): StorageAdapter & { saved: unknown[]; backups: { original: unknown; reason: string }[]; value: unknown } {
  const s = {
    value: initial,
    saved: [] as unknown[],
    backups: [] as { original: unknown; reason: string }[],
    async load() {
      return s.value;
    },
    async save(doc: unknown) {
      s.saved.push(doc);
      s.value = JSON.parse(JSON.stringify(doc));
    },
    async backup(original: unknown, reason: string) {
      s.backups.push({ original, reason });
    },
    async persisted() {
      return true;
    },
  };
  return s;
}

/** Wait for queued microtasks (saves). */
export async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}
