// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What a separator moves: the child before it in a split, or the column or
 * row before it in a mosaic (`diseno-presentaciones.md`, 9, 11). Keyboard,
 * pointer and menu ask here, so both kinds behave the same.
 */
import { foldedChild, type Axis, type Command, type Id } from '@tessellae/core';
import type { DockView } from '../view.ts';

/** In a split, between `index - 1` and the child after; in a mosaic, after the column or row `index`. */
export type SepWhere = { readonly split: Id; readonly index: number } | { readonly mosaic: Id; readonly axis: Axis; readonly index: number };

type SizeCommand = 'size.grow' | 'size.shrink' | 'size.reset' | 'size.collapse' | 'size.expand';

export interface Cut {
  readonly where: SepWhere;
  /** Names the separator in history keys. */
  readonly key: string;
  readonly axis: Axis;
  /** The node its commands go to. */
  readonly node: Id;
  /** The split or mosaic it is in. */
  readonly box: Id;
  /** Px of the whole axis, 0 when not known. */
  readonly basis: number;
  /** What is before it is collapsed. */
  readonly folded: boolean;
  /** Least px of what is before it. */
  readonly min: number;
  readonly command: (type: SizeCommand, by?: number) => Command;
  readonly equalize: Command;
  /** Px of what is before it, as painted. */
  readonly measure: () => number;
}

export function cutOf(v: DockView, where: SepWhere): Cut | undefined {
  const l = v.layout();
  if ('split' in where) {
    const n = l.nodes[where.split];
    const node = n?.kind === 'split' ? n.children[where.index - 1] : undefined;
    if (n?.kind !== 'split' || node === undefined) return undefined;
    return {
      where,
      key: `${n.id}:${where.index}`,
      axis: n.axis,
      node,
      box: n.id,
      basis: n.basis ?? 0,
      folded: foldedChild(l, node),
      min: v.dock.minSpace(node)[n.axis],
      command: (type, by) => ({ type, node, ...(by === undefined ? {} : { by }) }) as Command,
      equalize: { type: 'size.equalize', split: n.id },
      measure: () => {
        const r = v.nodeEl(node)?.getBoundingClientRect();
        return r ? (n.axis === 'inline' ? r.width : r.height) : 0;
      },
    };
  }
  const { mosaic, axis, index } = where;
  const view = v.dock.mosaic(mosaic);
  // The group that starts the column or the row stands for it.
  const tile = view?.tiles.find((t) => (axis === 'inline' ? t.col : t.row) === index);
  if (!view || !tile || index + 1 >= view[axis].sizes.length) return undefined;
  const node = tile.group;
  return {
    where,
    key: `${mosaic}:${axis}:${index}`,
    axis,
    node,
    box: mosaic,
    basis: view.space?.[axis] ?? 0,
    folded: view[axis].folded.includes(index),
    min: view[axis].limits[index]?.min ?? 0,
    command: (type, by) => ({ type, node, axis, ...(by === undefined ? {} : { by }) }) as Command,
    equalize: { type: 'size.equalize', split: mosaic, axis },
    measure: () => v.mosaics.trackSize(mosaic, axis, index),
  };
}

/** Step of a separator in px: 1/50 of the whole, or 1/10 for the large one; 8 px at least. The menu's Larger and Smaller use the large one. */
export function separatorStep(cut: Pick<Cut, 'basis'>, large: boolean): number {
  return Math.max(8, Math.round(cut.basis / (large ? 10 : 50)));
}
