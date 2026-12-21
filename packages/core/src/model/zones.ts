// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Factory layouts of the zones presentation (`diseno-presentaciones.md`, 2).
 * Up to four side zones around the documents zone; each corner belongs to one
 * of its two neighbouring zones, as the app chooses (Qt's `setCorner`). The
 * result is an ordinary tree of splits in which every stack carries its zone
 * name.
 */
import type { BuildNode } from './build.ts';

/** The sides of the zones presentation. */
export type ZoneSide = 'start' | 'end' | 'top' | 'bottom';

/** A side zone: its size as a fraction of the dock along its axis, and its content. */
export type ZoneSpec = readonly [fraction: number, node: BuildNode];

/** What `build.zones` takes. */
export interface ZonesOptions {
  readonly start?: ZoneSpec;
  readonly end?: ZoneSpec;
  readonly top?: ZoneSpec;
  readonly bottom?: ZoneSpec;
  /** The documents zone; an empty documents stack when omitted. */
  readonly documents?: BuildNode;
  /**
   * Who owns each corner. By default the sides span the full height
   * (`start` and `end` own every corner), as in VS Code.
   */
  readonly corners?: {
    readonly topStart?: 'top' | 'start';
    readonly topEnd?: 'top' | 'end';
    readonly bottomStart?: 'bottom' | 'start';
    readonly bottomEnd?: 'bottom' | 'end';
  };
}

/** Every stack inside gets the zone name. */
function tag(node: BuildNode, zone: string): BuildNode {
  if ('tabs' in node) return { ...node, zone };
  if ('split' in node) return { ...node, children: node.children.map(([w, c]) => [w, tag(c, zone)] as const) };
  return node;
}

const CORNERS: Readonly<Record<ZoneSide, readonly (readonly [key: keyof NonNullable<ZonesOptions['corners']>, other: ZoneSide])[]>> = {
  start: [
    ['topStart', 'top'],
    ['bottomStart', 'bottom'],
  ],
  end: [
    ['topEnd', 'top'],
    ['bottomEnd', 'bottom'],
  ],
  top: [
    ['topStart', 'start'],
    ['topEnd', 'end'],
  ],
  bottom: [
    ['bottomStart', 'start'],
    ['bottomEnd', 'end'],
  ],
};

const DEFAULT_OWNER: Readonly<Record<keyof NonNullable<ZonesOptions['corners']>, ZoneSide>> = {
  topStart: 'start',
  topEnd: 'end',
  bottomStart: 'start',
  bottomEnd: 'end',
};

/**
 * Build the tree: repeatedly peel off a side that spans what is left (it owns
 * both its corners, or its neighbour there is gone), outermost first. Throws
 * when the corners make a pinwheel, which splits cannot draw.
 */
export function zones(o: ZonesOptions): BuildNode {
  const left = new Set<ZoneSide>((['start', 'end', 'top', 'bottom'] as const).filter((s) => o[s]));
  const owner = (k: keyof NonNullable<ZonesOptions['corners']>): ZoneSide => o.corners?.[k] ?? DEFAULT_OWNER[k];
  const spans = (s: ZoneSide): boolean => CORNERS[s].every(([k, other]) => !left.has(other) || owner(k) === s);
  // What is left of the dock along each axis, to turn fractions of the dock into weights at each level.
  const room = { inline: 1, block: 1 };
  const peeled: { side: ZoneSide; spec: ZoneSpec; share: number }[] = [];
  while (left.size) {
    const side = (['bottom', 'top', 'start', 'end'] as const).find((s) => left.has(s) && spans(s));
    if (!side) throw new Error('tessellae: these zone corners make a pinwheel, which splits cannot draw');
    left.delete(side);
    const spec = o[side] as ZoneSpec;
    const axis = side === 'start' || side === 'end' ? 'inline' : 'block';
    const share = Math.min(0.9, Math.max(0.05, spec[0])) / room[axis];
    room[axis] -= spec[0];
    peeled.push({ side, spec, share });
  }
  let node: BuildNode = tag(o.documents ?? { tabs: [], role: 'documents' }, 'documents');
  for (const { side, spec, share } of peeled.reverse()) {
    const axis = side === 'start' || side === 'end' ? 'inline' : 'block';
    const zone = tag(spec[1], side);
    const first = side === 'start' || side === 'top';
    node = {
      split: axis,
      children: first
        ? [
            [share, zone],
            [1 - share, node],
          ]
        : [
            [1 - share, node],
            [share, zone],
          ],
    };
  }
  return node;
}
