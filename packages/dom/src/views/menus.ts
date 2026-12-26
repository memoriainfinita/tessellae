// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Menu contents. Commands that change a locked layout stay focusable with
 * `aria-disabled`. «Move…» offers only the targets `targets()` returns and this
 * renderer can paint; going over one paints its drop preview.
 */
import { allows, holderOf, hostAbove, hostChain, maximizedIn, nestedRoot, outerRoot, panelNode, rootOf, rootsOf, type Command, type EdgeSide, type Id, type Movable, type PanelType, type Placeable, type Target } from '@tessellae/core';
import { afterPaint, focusEl } from '../focus.ts';
import { Matcher } from '../keys.ts';
import type { MenuItem } from '../menu/menu.ts';
import { directionOf, edgeDirection, TAB_GROUP_COLORS } from '../messages.ts';
import type { DockView } from '../view.ts';
import { cutOf, separatorStep, type SepWhere } from './cut.ts';
import { kindOf } from './mosaic.ts';
import type { BoardStep } from './board.ts';

let uid = 0;

export class Menus {
  private picker: HTMLElement | null = null;

  private readonly v: DockView;

  constructor(v: DockView) {
    this.v = v;
  }

  /** A disabled item was chosen while the layout is locked (`spec-dom.md`, 3). */
  private readonly locked = (): void => this.v.announcer.say(this.v.messages.rejected('locked'));
  /** A disabled item the presentation refuses. */
  private readonly refused = (): void => this.v.announcer.say(this.v.messages.rejected('presentation'));

  /** A shortcut for a menu item: for assistive technology and as shown (`prd.md`, Teclado). */
  keysOf(id: string): { keys: string | null; keysText: string | null } {
    const map = this.v.dock.shortcuts();
    return {
      keys: Matcher.ariaKeys(map, id, this.v.platform),
      keysText: Matcher.displayKeys(map, id, this.v.platform, this.v.keyLayout, this.v.messages.keyNames),
    };
  }

  /** «Close», «Hide» or the board's «Remove»; off with the reason when a document inside its dock cannot close (`diseno-presentaciones.md`, 10, hueco 53). */
  private closeItem(instance: Id, type: PanelType | undefined, hide: string, separatorBefore = true): MenuItem[] {
    const v = this.v;
    if (!allows(type, 'close')) return [];
    const why = v.cannotClose(instance);
    return [
      {
        label: type?.document ? v.messages.menu.close() : hide,
        ...this.keysOf('panel.close'),
        separatorBefore,
        ...(why === null ? {} : { disabled: true, whyDisabled: () => v.announcer.say(why) }),
        run: () => v.closePanel(instance, true),
      },
    ];
  }

  /** The menu of a panel from outside its header, by `anchor` if given: from the label of the dock it holds, or a button of the app. The one its tab, its accordion header or its widget has (`diseno-presentaciones.md`, 10, hueco 26). */
  openHost(host: Id, at?: { x: number; y: number }, anchor?: HTMLElement): void {
    const v = this.v;
    const h = holderOf(v.layout(), host);
    if (h?.kind === 'stack') {
      const st = v.stacks.get(h.id);
      if (st) this.openEntry(anchor ?? st.header(host), host, at);
      return;
    }
    const g = h ? v.groups.get(h.id) : undefined;
    if (!g) return;
    if (g.widgetHandle) this.openWidget(anchor ?? g.widgetHandle, g.id, at);
    else this.openTab(anchor ?? g.anchorOf(host), host, at);
  }

  openTab(anchor: HTMLElement, instance: Id, at?: { x: number; y: number }): void {
    const v = this.v;
    const m = v.messages.menu;
    const l = v.layout();
    const p = panelNode(l, instance);
    const inst = v.dock.state.doc.instances[instance];
    const type = inst ? v.dock.type(inst.type) : undefined;
    const group = v.groupOfInstance(instance);
    const items: MenuItem[] = [];
    if (group && l.active[group] !== instance)
      items.push({ label: m.activate(), run: () => (v.act({ type: 'panel.activate', instance }), v.focusTab(instance)) });
    if (type?.rename)
      items.push({ label: m.rename(), disabled: v.lockedOut('panel.rename'), whyDisabled: this.locked, ...this.keysOf('panel.rename'), run: () => group && v.groups.get(group)?.startRename(instance) });
    if (allows(type, 'pin'))
      items.push({
        label: p?.pinned ? m.unpin() : m.pin(),
        disabled: v.lockedOut('panel.pin'), whyDisabled: this.locked,
        ...this.keysOf('panel.pin'),
        run: () => (v.act({ type: 'panel.pin', instance, pinned: !p?.pinned }), v.focusTab(instance)),
      });
    items.push(...this.moveItem({ instance }));
    const tg = group ? (l.nodes[group] as { tabGroups?: { id: Id; members: readonly Id[]; collapsed?: boolean }[] }).tabGroups?.find((t) => t.members.includes(instance)) : undefined;
    if (tg && group)
      items.push({
        label: tg.collapsed ? m.expandTabGroup() : m.collapseTabGroup(),
        run: () => v.act({ type: 'tabGroup.collapse', group, tabGroup: tg.id, collapsed: !tg.collapsed }),
      });
    else if (group && !p?.pinned)
      items.push({
        label: m.newTabGroup(),
        disabled: v.lockedOut('tabGroup.create'),
        whyDisabled: this.locked,
        run: () => {
          const n = (l.nodes[group] as { tabGroups?: readonly unknown[] }).tabGroups?.length ?? 0;
          v.act({ type: 'tabGroup.create', group, members: [instance], name: v.messages.newTabGroupName(n + 1), color: TAB_GROUP_COLORS[n % TAB_GROUP_COLORS.length] as string });
          v.focusTab(instance);
        },
      });
    items.push(...this.closeItem(instance, type, m.hide()));
    v.menus.open(anchor, items, at ? { label: v.messages.tabMenu(v.panelName(instance).text), at } : { label: v.messages.tabMenu(v.panelName(instance).text) });
  }

  openGroup(anchor: HTMLElement, group: Id, last = false): void {
    const v = this.v;
    const m = v.messages.menu;
    const l = v.layout();
    const node = l.nodes[group];
    if (node?.kind !== 'tabs') return;
    const items: MenuItem[] = [];
    const isMax = maximizedIn(l, group) === group;
    // What the presentation refuses stays in the menu, off, saying why (`diseno-presentaciones.md`, 7, hueco 38): that of its own dock, or the main one for focus mode.
    const refused = (type: Command['type']): Pick<MenuItem, 'disabled' | 'whyDisabled'> =>
      !v.dock.permits(type, type === 'group.focusMode' ? undefined : group) ?{ disabled: true, whyDisabled: this.refused } : v.lockedOut(type) ? { disabled: true, whyDisabled: this.locked } : {};
    items.push({
      label: isMax ? m.restore() : m.maximize(),
      ...this.keysOf('group.maximize'),
      ...refused('group.maximize'),
      run: () => v.toggleMaximize(group),
    });
    items.push({ label: m.focusMode(), checked: !!l.focusMode, toggle: true, ...refused('group.focusMode'), run: () => v.act({ type: 'group.focusMode', on: !l.focusMode }) });
    // Out of a dock inside a panel (`diseno-presentaciones.md`, 10, 7).
    if (hostAbove(l, group) !== undefined) items.push({ label: v.messages.nested.outer(), ...this.keysOf('focus.parentDock'), run: () => v.outerOf(group) });
    // A group in an edge: hide it there, and the edge's size without dragging (decisions 8 and B; WCAG 2.5.7).
    const edge = rootsOf(l).find((r) => r.place.type === 'edge' && rootOf(l, group) === r.id);
    if (edge) {
      items.push({
        label: v.messages.edge.hideInEdge(),
        checked: !!node.autoHide,
        toggle: true,
        ...this.keysOf('edge.autoHide'),
        ...refused('edge.autoHide'),
        run: () => {
          v.act({ type: 'edge.autoHide', group, autoHide: !node.autoHide });
          afterPaint(v.activeWin(), () => (node.autoHide ? v.focusGroup(group) : v.edges.focusButton(group)));
        },
      });
      if (!node.autoHide) items.push({ label: v.messages.window.size(), ...refused('edge.size'), submenu: () => v.edges.sizeItems(edge.id, false) });
    }
    items.push({
      label: m.header(),
      ...refused('group.header'),
      submenu: () =>
        (['block-start', 'block-end', 'inline-start', 'inline-end', 'none'] as const).map((pos) => ({
          label: m.headerAt(pos, pos === 'none' ? null : edgeDirection(pos, v.rtl())),
          checked: (node.header ?? 'block-start') === pos,
          run: () => (v.act({ type: 'group.header', group, position: pos }), afterPaint(v.activeWin(), () => v.focusGroup(group))),
        })),
    });
    items.push({
      label: m.singleTab(),
      checked: !!node.singleTab,
      toggle: true,
      ...refused('group.singleTab'),
      run: () => (v.act({ type: 'group.singleTab', group, on: !node.singleTab }), afterPaint(v.activeWin(), () => v.focusGroup(group))),
    });
    items.push({ label: node.locked ? m.unlockGroup() : m.lockGroup(), run: () => v.act({ type: 'group.lock', group, locked: !node.locked }) });
    items.push(...this.moveItem({ group }));
    items.push(...this.gridItems(group));
    items.push({ label: m.openPanel(), separatorBefore: true, submenu: () => this.panelItems(group) });
    items.push({ label: m.undo(), separatorBefore: true, disabled: !v.dock.history.canUndo(), ...this.keysOf('history.undo'), run: () => v.separate.history('undo') });
    items.push({ label: m.redo(), disabled: !v.dock.history.canRedo(), ...this.keysOf('history.redo'), run: () => v.separate.history('redo') });
    // The header of a window's only group is its title bar: its menu is the window's too (`diseno-presentaciones.md`, 5, 2).
    const win = v.floats.titledBy(group);
    const fv = win ? v.floats.views.get(win) : undefined;
    // Likewise in a separate window (`diseno-presentaciones.md`, 6, 3).
    const sep = fv ? null : v.separate.titledBy(group);
    const own = fv ? v.floats.windowItems(fv, false) : sep ? v.separate.windowItems(sep) : [];
    if (own[0]) own[0] = { ...own[0], separatorBefore: true };
    items.push(...own);
    const label = fv ? v.messages.window.menu(fv.name()) : sep ? v.messages.window.menu(v.floats.windowName(sep)) : v.messages.groupMenu();
    v.menus.open(anchor, items, { label, last });
  }

  /**
   * Menu of a board widget (`diseno-presentaciones.md`, 8, 9): a step each way
   * and each size, off with the reason where it cannot; what a tab's menu has
   * that makes sense here; «Remove from board».
   */
  openWidget(anchor: HTMLElement, group: Id, at?: { x: number; y: number }, last = false): void {
    const v = this.v;
    const m = v.messages.menu;
    const b = v.messages.board;
    const l = v.layout();
    const instance = v.groups.get(group)?.activeInstance();
    const inst = instance ? v.dock.state.doc.instances[instance] : undefined;
    const type = inst ? v.dock.type(inst.type) : undefined;
    const name = instance ? v.panelName(instance).text : v.groupName(group);
    const step = (s: BoardStep, label: string, separatorBefore = false): MenuItem => {
      const why = v.board.why(group, s);
      return {
        label,
        keepOpen: true,
        separatorBefore,
        ...(why ? { disabled: true, whyDisabled: () => v.announcer.say(why) } : {}),
        run: () => v.board.step(group, s),
      };
    };
    const items: MenuItem[] = [
      step('left', b.moveTo('left')),
      step('right', b.moveTo('right')),
      step('above', b.moveTo('above')),
      step('below', b.moveTo('below')),
      step('wider', b.wider(), true),
      step('narrower', b.narrower()),
      step('taller', b.taller()),
      step('shorter', b.shorter()),
    ];
    const refused = (t: Command['type']): Pick<MenuItem, 'disabled' | 'whyDisabled'> =>
      !v.dock.permits(t, t === 'group.focusMode' ? undefined : group) ?{ disabled: true, whyDisabled: this.refused } : v.lockedOut(t) ? { disabled: true, whyDisabled: this.locked } : {};
    if (type?.rename && instance)
      items.push({ label: m.rename(), separatorBefore: true, ...refused('panel.rename'), ...this.keysOf('panel.rename'), run: () => v.groups.get(group)?.startRename(instance) });
    const moves = this.moveItem({ group });
    if (moves[0]) moves[0] = { ...moves[0], separatorBefore: !type?.rename };
    items.push(...moves);
    const isMax = maximizedIn(l, group) === group;
    items.push({
      label: isMax ? m.restore() : m.maximize(),
      ...this.keysOf('group.maximize'),
      ...refused('group.maximize'),
      run: () => v.toggleMaximize(group),
    });
    items.push({ label: m.focusMode(), checked: !!l.focusMode, toggle: true, ...refused('group.focusMode'), run: () => v.act({ type: 'group.focusMode', on: !l.focusMode }) });
    if (hostAbove(l, group) !== undefined) items.push({ label: v.messages.nested.outer(), ...this.keysOf('focus.parentDock'), run: () => v.outerOf(group) });
    items.push({ label: b.openPanel(), separatorBefore: true, submenu: () => this.boardPanelItems(group) });
    if (instance) items.push(...this.closeItem(instance, type, b.remove()));
    v.menus.open(anchor, items, at ? { label: v.messages.tabMenu(name), at, last } : { label: v.messages.tabMenu(name), last });
  }

  /** «Open panel on the board…»: hidden ones come back in their cell, the rest in the first free spot (`diseno-presentaciones.md`, 8, hueco 13). */
  private boardPanelItems(widget: Id): MenuItem[] {
    const v = this.v;
    const m = v.messages.menu;
    const l = v.layout();
    const within = hostAbove(l, widget);
    const items: MenuItem[] = [];
    for (const [id, inst] of Object.entries(v.dock.state.doc.instances)) {
      const p = panelNode(l, id);
      const name = v.panelName(id).text;
      if (!v.isKnown(id)) {
        items.push({ label: m.unavailable(name), submenu: () => [{ label: m.removeUnknown(name), run: () => v.act({ type: 'panel.removeUnknown', instance: id }) }] });
        continue;
      }
      if (p && !p.hidden) continue;
      items.push({
        label: this.placedName(id),
        run: () => {
          const r = p ? v.act({ type: 'panel.show', instance: id }) : v.act({ type: 'panel.open', panelType: inst.type, instance: id, ...(within === undefined ? {} : { within }) });
          if (r.status === 'applied') afterPaint(v.activeWin(), () => v.focusTab(id));
        },
      });
    }
    return this.withRemoveAll(items);
  }

  /** With two or more unavailable panels, one item removes them all (`diseno-ajustes.md`, P). */
  private withRemoveAll(items: MenuItem[]): MenuItem[] {
    const v = this.v;
    const unknown = Object.keys(v.dock.state.doc.instances).filter((id) => !v.isKnown(id));
    if (unknown.length < 2) return items;
    return [
      ...items,
      {
        label: v.messages.removeUnavailable(unknown.length),
        separatorBefore: true,
        run: () => {
          // One announcement for all: each removal would say its own.
          const [, said] = v.holdSay(() => {
            for (const id of unknown) v.act({ type: 'panel.removeUnknown', instance: id });
          });
          v.announcer.say(said.join(', '));
        },
      },
    ];
  }

  /** Menu of a separator: of a split, or of a column or row of a grid, which says its number (`diseno-presentaciones.md`, 9, hueco 38). */
  openSeparator(anchor: HTMLElement, where: SepWhere, at?: { x: number; y: number }): void {
    const v = this.v;
    const m = v.messages.menu;
    const g = v.messages.mosaic;
    const c = cutOf(v, where);
    if (!c) return;
    const name = v.nodeName(c.node);
    const track = 'mosaic' in where ? kindOf(where.axis) : null;
    const n = where.index + 1;
    // The large keyboard step: a pointer resizes without dragging (WCAG 2.5.7; `prd.md`, Principios).
    const step = separatorStep(c, true);
    const items: MenuItem[] = [
      { label: track ? g.grow(track, n, v.lang) : m.grow(name), keepOpen: true, disabled: v.lockedOut('size.grow'), whyDisabled: this.locked, run: () => v.act(c.command('size.grow', step)) },
      { label: track ? g.shrink(track, n, v.lang) : m.shrink(name), keepOpen: true, disabled: v.lockedOut('size.shrink'), whyDisabled: this.locked, run: () => v.act(c.command('size.shrink', step)) },
      { label: m.resetSize(), separatorBefore: true, disabled: v.lockedOut('size.reset'), whyDisabled: this.locked, run: () => v.act(c.command('size.reset')) },
      { label: track ? g.equalize(track) : m.equalize(), disabled: v.lockedOut('size.equalize'), whyDisabled: this.locked, run: () => v.act(c.equalize) },
      {
        label: c.folded ? m.expand() : m.collapse(),
        disabled: v.lockedOut('size.collapse'), whyDisabled: this.locked,
        run: () => v.act(c.command(c.folded ? 'size.expand' : 'size.collapse')),
      },
    ];
    if ('split' in where && v.dock.arrangeable(where.split)) items.push({ ...this.arrangeItem(where.split, c.node), separatorBefore: true });
    v.menus.open(anchor, items, at ? { label: anchor.getAttribute('aria-label') ?? '', at } : { label: anchor.getAttribute('aria-label') ?? '' });
  }

  /** «Arrange as grid»: focus goes to the active tab of the group it was asked from, as its separator may be gone (hueco 51). */
  private arrangeItem(node: Id, from: Id): MenuItem {
    const v = this.v;
    return {
      label: v.messages.mosaic.arrange(),
      disabled: v.lockedOut('mosaic.arrange'),
      whyDisabled: this.locked,
      ...this.keysOf('mosaic.arrange'),
      run: () => this.arrange(node, from),
    };
  }

  arrange(node: Id, from: Id): void {
    const v = this.v;
    if (v.act({ type: 'mosaic.arrange', node }).status === 'applied') afterPaint(v.activeWin(), () => v.focusFront(from));
  }

  /** What «Arrange as grid» takes from a group: all its root holds (`diseno-presentaciones.md`, 9, 15). Null where it does not fit. */
  arrangeFrom(group: Id): Id | null {
    const l = this.v.layout();
    const r = l.nodes[rootOf(l, group) ?? ''];
    const top = r?.kind === 'root' && r.children.length === 1 ? r.children[0] : undefined;
    return top !== undefined && this.v.dock.arrangeable(top) ? top : null;
  }

  /** «Grid ▸» in the menu of a group of a grid, or «Arrange as grid» outside one; nothing where the presentation has none. */
  private gridItems(group: Id): MenuItem[] {
    const v = this.v;
    const slot = v.mosaics.slot(group);
    if (!slot) {
      const top = this.arrangeFrom(group);
      return top === null ? [] : [this.arrangeItem(top, group)];
    }
    if (!v.dock.permits('mosaic.columns', group)) return [];
    const m = v.messages.mosaic;
    const { mosaic } = slot.view;
    const off = (type: Command['type']): Pick<MenuItem, 'disabled' | 'whyDisabled'> => (v.lockedOut(type) ? { disabled: true, whyDisabled: this.locked } : {});
    return [
      {
        label: m.section(),
        submenu: () => [
          { label: m.columns(), ...off('mosaic.columns'), ...this.keysOf('mosaic.columns'), submenu: () => this.columnItems(mosaic, group) },
          { label: v.messages.menu.equalize(), ...off('size.equalize'), run: () => v.act({ type: 'size.equalize', split: mosaic }) },
          ...this.swapItems(group).map((x, i) => (i === 0 ? { ...x, separatorBefore: true } : x)),
          {
            label: m.split(),
            separatorBefore: true,
            ...off('mosaic.split'),
            run: () => {
              if (v.act({ type: 'mosaic.split', mosaic }).status === 'applied') afterPaint(v.activeWin(), () => v.focusGroup(group));
            },
          },
        ],
      },
    ];
  }

  /** «Automatic», and each number up to the groups there are; the one chosen says how many fit when fewer (hueco 32). */
  private columnItems(mosaic: Id, group: Id): MenuItem[] {
    const v = this.v;
    const m = v.messages.mosaic;
    const n = v.layout().nodes[mosaic];
    const view = v.dock.mosaic(mosaic);
    if (n?.kind !== 'mosaic' || !view) return [];
    const now = view.inline.sizes.length;
    const set = (columns: number | 'auto') => (): void => {
      v.act({ type: 'mosaic.columns', mosaic, columns });
      afterPaint(v.activeWin(), () => v.focusGroup(group));
    };
    const most = Math.max(view.tiles.length, n.columns === 'auto' ? 1 : n.columns);
    return [
      { label: m.automatic(), checked: n.columns === 'auto', run: set('auto') },
      ...Array.from({ length: most }, (_, i) => i + 1).map((k) => ({
        label: m.count(k, n.columns === k ? now : k, v.lang),
        checked: n.columns === k,
        run: set(k),
      })),
    ];
  }

  /** «Move left», «right», «up» and «down»: change places with the group there; the menu stays to repeat (`diseno-presentaciones.md`, 9, 13). */
  private swapItems(group: Id): MenuItem[] {
    const v = this.v;
    return (['left', 'right', 'above', 'below'] as const).map((dir) => {
      const why = v.mosaics.why(group, dir);
      return {
        label: v.messages.mosaic.moveTo(dir),
        keepOpen: true,
        ...(why === null ? {} : { disabled: true, whyDisabled: () => v.mosaics.step(group, dir) }),
        highlight: (on: boolean) => {
          const to = on ? v.mosaics.toward(group, dir) : null;
          const el = to ? v.nodeEl(to) : null;
          v.preview(el ? { el } : null);
        },
        run: () => {
          v.preview(null);
          v.mosaics.step(group, dir);
        },
      };
    });
  }

  /** The submenus of a grid on their own, for a shortcut (hueco 17). False outside a grid, or where it does not change. */
  openGrid(anchor: HTMLElement, group: Id, which: 'columns' | 'move'): boolean {
    const v = this.v;
    const slot = v.mosaics.slot(group);
    if (!slot) return false;
    const type = which === 'columns' ? 'mosaic.columns' : 'mosaic.swap';
    if (!v.dock.permits(type, group)) this.refused();
    else if (v.lockedOut(type)) this.locked();
    else if (which === 'columns') v.menus.open(anchor, this.columnItems(slot.view.mosaic, group), { label: v.messages.mosaic.columns() });
    else v.menus.open(anchor, this.swapItems(group), { label: v.messages.mosaic.section() });
    return true;
  }

  openPanels(anchor: HTMLElement, group: Id): void {
    this.v.menus.open(anchor, this.panelItems(group), { label: this.v.messages.menu.openPanel() });
  }

  openChip(anchor: HTMLButtonElement, group: Id, tabGroup: Id): void {
    const v = this.v;
    const m = v.messages.menu;
    const node = v.layout().nodes[group];
    const tg = node?.kind === 'tabs' ? node.tabGroups?.find((t) => t.id === tabGroup) : undefined;
    if (!tg) return;
    v.menus.open(
      anchor,
      [
        { label: tg.collapsed ? m.expandTabGroup() : m.collapseTabGroup(), run: () => v.act({ type: 'tabGroup.collapse', group, tabGroup, collapsed: !tg.collapsed }) },
        {
          label: m.renameTabGroup(),
          disabled: v.lockedOut('tabGroup.update'),
          whyDisabled: this.locked,
          run: () => v.groups.get(group)?.renameTabGroup(tabGroup),
        },
        {
          label: m.color(),
          disabled: v.lockedOut('tabGroup.update'),
          whyDisabled: this.locked,
          submenu: () =>
            TAB_GROUP_COLORS.map((c) => ({
              label: v.messages.colorName(c),
              checked: tg.color === c,
              run: () => {
                v.act({ type: 'tabGroup.update', group, tabGroup, color: c });
                v.groups.get(group)?.focusChip(tabGroup);
              },
            })),
        },
        { label: m.ungroup(), disabled: v.lockedOut('tabGroup.ungroup'), whyDisabled: this.locked, run: () => v.act({ type: 'tabGroup.ungroup', group, tabGroup }) },
      ],
      { label: tg.name },
    );
  }

  openMove(anchor: HTMLElement, what: Movable): void {
    const [item] = this.moveItem(what);
    if (!item?.submenu) {
      this.v.announcer.say(this.v.messages.rejected('presentation'));
      return;
    }
    this.v.menus.open(anchor, (item.submenu?.() ?? []) as readonly MenuItem[], { label: item.label });
  }

  /** A hidden panel with its place, when it is in a dock inside another: «Track 1, inside Editor» (`diseno-presentaciones.md`, 10, hueco 19). */
  private placedName(instance: Id): string {
    const v = this.v;
    const l = v.layout();
    const name = v.panelName(instance).text;
    const p = panelNode(l, instance);
    const host = p ? hostAbove(l, p.id) : undefined;
    return host === undefined ? name : v.messages.nested.target(name, [v.panelName(host).text]);
  }

  /**
   * Hidden, unplaced and unknown panels; unknown ones only offer removal
   * (`spec.md`, 2). `group`: what asks for it, a group, an accordion or an
   * empty root; from a nested dock, they open inside it.
   */
  private panelItems(group: Id): MenuItem[] {
    const v = this.v;
    const m = v.messages.menu;
    const l = v.layout();
    const items: MenuItem[] = [];
    const within = hostAbove(l, group);
    const own = within === undefined ? undefined : nestedRoot(l, within)?.id;
    // Hidden in a window, or in a dock inside another: it comes back there.
    const inPlace = (instance: Id): boolean => {
      const node = panelNode(l, instance);
      const r = node ? l.nodes[rootOf(l, node.id) ?? ''] : undefined;
      return r?.kind === 'root' && (r.place.type === 'floating' || r.place.type === 'window' || (r.place.type === 'nested' && r.id !== own));
    };
    const intoTabs = l.nodes[group]?.kind === 'tabs';
    const to: Target | null = intoTabs ? { kind: 'group', group } : group === own ? { kind: 'root', root: group } : null;
    for (const [id, inst] of Object.entries(v.dock.state.doc.instances)) {
      const p = panelNode(l, id);
      const name = v.panelName(id).text;
      if (!v.isKnown(id)) {
        items.push({ label: m.unavailable(name), submenu: () => [{ label: m.removeUnknown(name), run: () => v.act({ type: 'panel.removeUnknown', instance: id }) }] });
        continue;
      }
      if (p && !p.hidden) continue;
      items.push({
        label: this.placedName(id),
        run: () => {
          const why = to ? v.dock.check({ type: 'panel.move', instance: id, to }) : null;
          // Into a nested dock, only what may go there; the rest where it was, or where new ones go.
          const moves = v.dock.permits('panel.move', p?.id ?? group) && v.dock.permits('panel.move', group) && (within === undefined || why === null || why === 'locked');
          let r;
          // Where nothing moves (fixed), a hidden panel comes back in its own place,
          // and one not in the layout is opened, which places it without moving anything.
          // One hidden in a floating window comes back in it, where it was (`diseno-presentaciones.md`, 5, gap 4).
          if (p?.hidden && (p.parent === group || rootOf(l, p.id) === group || !moves || !to || inPlace(id))) r = v.act({ type: 'panel.show', instance: id });
          else if (!p && (!moves || !to)) r = v.act({ type: 'panel.open', panelType: inst.type, instance: id, ...(intoTabs ? { at: { kind: 'group', group } as const } : within === undefined ? {} : { within }) });
          else r = v.act({ type: 'panel.move', instance: id, to: to as Target });
          if (r.status === 'applied') {
            if (v.groupOfInstance(id) && !panelNode(v.layout(), id)?.hidden) v.act({ type: 'panel.activate', instance: id });
            v.focusTab(id);
          }
        },
      });
    }
    return this.withRemoveAll(items);
  }

  /**
   * «Move…», or nothing where the presentation moves nothing (fixed). There,
   * if it may float, «Float» is an item of its own (`diseno-presentaciones.md`, 5, A).
   */
  private moveItem(what: Movable): MenuItem[] {
    const v = this.v;
    const m = v.messages.menu;
    const changing = 'instance' in what ? 'panel.move' : 'group.move';
    if (!v.dock.permits(changing, 'instance' in what ? panelNode(v.layout(), what.instance)?.id : what.group)) {
      if (!v.places.has('floating') || !v.dock.targets(what).some((t) => t.kind === 'float')) return [];
      return [{ label: v.messages.window.float(), disabled: v.lockedOut('window.float'), whyDisabled: this.locked, ...this.keysOf('window.float'), run: () => v.floats.float(what) }];
    }
    return [{
      label: m.move(),
      disabled: v.lockedOut(changing), whyDisabled: this.locked,
      ...('instance' in what ? this.keysOf('panel.move') : {}),
      submenu: () => this.moveTargets(what),
    }];
  }

  /** Menu of a panel in a stack (accordion): as a tab's, with collapse and expand (`diseno-presentaciones.md`, 2). */
  openEntry(anchor: HTMLElement, instance: Id, at?: { x: number; y: number }): void {
    const v = this.v;
    const m = v.messages.menu;
    const st = v.stackOfInstance(instance);
    if (!st) return;
    const inst = v.dock.state.doc.instances[instance];
    const type = inst ? v.dock.type(inst.type) : undefined;
    const node = panelNode(v.layout(), instance);
    const items: MenuItem[] = [];
    const head = st.header(instance);
    if (type?.size?.collapse !== false && node) {
      const open = head.getAttribute('aria-expanded') === 'true';
      items.push({
        label: open ? m.collapse() : m.expand(),
        run: () => {
          v.act({ type: open ? 'size.collapse' : 'size.expand', node: node.id });
          afterPaint(v.activeWin(), () => st.focusHeader(instance));
        },
      });
    }
    if (type?.rename)
      items.push({ label: m.rename(), disabled: v.lockedOut('panel.rename'), whyDisabled: this.locked, ...this.keysOf('panel.rename'), run: () => st.startRename(instance) });
    items.push(...this.moveItem({ instance }));
    items.push(...this.closeItem(instance, type, m.hide(), items.length > 0));
    if (hostAbove(v.layout(), st.id) !== undefined) items.push({ label: v.messages.nested.outer(), ...this.keysOf('focus.parentDock'), separatorBefore: true, run: () => v.outerOf(st.id) });
    // Hidden panels come back from here too, in a layout made only of stacks (`prd.md`, Cerrar y ocultar).
    items.push({ label: m.openPanel(), separatorBefore: true, submenu: () => this.panelItems(st.id) });
    const label = v.messages.tabMenu(v.panelName(instance).text);
    v.menus.open(anchor, items, at ? { label, at } : { label });
  }

  private moveTargets(what: Movable): MenuItem[] {
    const v = this.v;
    const m = v.messages.menu;
    const l = v.layout();
    const all = v.dock.targets(what).filter((t) => this.paintable(t));
    const run = (t: Target) => (): void => {
      if (t.kind === 'edge') {
        v.preview(null);
        this.toEdge(what, t.side, false);
        return;
      }
      // A floating window gets its place and size from the DOM layer, and remembers where it came from.
      if (t.kind === 'float') {
        v.preview(null);
        v.floats.float(what);
        return;
      }
      // A separate window opens within this choice (`diseno-presentaciones.md`, 6, 1).
      if (t.kind === 'window') {
        v.preview(null);
        v.separate.detach(what);
        return;
      }
      const from = v.activeSurface();
      const r = 'instance' in what ? v.act({ type: 'panel.move', instance: what.instance, to: t }) : v.act({ type: 'group.move', group: what.group, to: t });
      v.preview(null);
      if (r.status !== 'applied') return;
      if ('instance' in what) v.act({ type: 'panel.activate', instance: what.instance });
      if ('group' in what && !l.nodes[what.group] && !v.layout().nodes[what.group]) return;
      // Into another window, focus follows it there (`diseno-presentaciones.md`, 6, hueco 16).
      v.separate.followTo(what, from);
    };
    const within = 'instance' in what ? this.orderItems(what.instance, all, run) : [];
    return this.targetItems(what, all, run, within, (t) => () => this.toEdge(what, t.side, true));
  }

  /**
   * Dock to an edge, or hide in it, as one history step (decision C). A panel
   * goes there in a group of its own. From a separate window, it goes to the
   * main window's edge, which is said (decision 10).
   */
  toEdge(what: Movable, side: EdgeSide, hide: boolean): void {
    const v = this.v;
    const l = v.layout();
    const fromNode = 'instance' in what ? panelNode(l, what.instance)?.id : what.group;
    const fromWindow = !!fromNode && outerRoot(l, fromNode)?.place.type === 'window';
    const name = 'instance' in what ? v.panelName(what.instance).text : v.groupName(what.group);
    let group: Id | null = null;
    if ('group' in what) {
      if (v.act({ type: 'edge.dock', group: what.group, side, ...(hide ? { autoHide: true } : {}) }).status !== 'applied') return;
      group = what.group;
    } else {
      const merge = `to-edge:${what.instance}:${++uid}`;
      v.dock.history.seal();
      if (v.act({ type: 'panel.move', instance: what.instance, to: { kind: 'edge', side } }, { merge }).status !== 'applied') return;
      group = v.groupOfInstance(what.instance);
      if (hide && group) v.act({ type: 'edge.autoHide', group, autoHide: true }, { merge });
      v.dock.history.seal();
      v.act({ type: 'panel.activate', instance: what.instance });
    }
    if (fromWindow) v.announcer.say(v.messages.edge.inMainEdge(name, edgeDirection(side, v.rtl())));
    const g = group;
    if (!g) return;
    afterPaint(v.activeWin(), () => {
      if (hide) v.edges.focusButton(g);
      else v.focusGroup(g);
    });
  }

  /** Alt+Shift+B: the sides of the edge as a menu, since the command needs one (decision 8). */
  openEdge(anchor: HTMLElement, what: Movable): void {
    const v = this.v;
    const all = v.dock.targets(what).filter((t): t is Extract<Target, { kind: 'edge' }> => t.kind === 'edge' && this.paintable(t));
    if (!all.length) {
      v.announcer.say(v.messages.rejected('presentation'));
      return;
    }
    const items: MenuItem[] = [
      ...all.map((t) => ({ label: v.messages.edge.dockTo(edgeDirection(t.side, v.rtl())), run: () => this.toEdge(what, t.side, false) })),
      ...all.map((t, i) => ({ label: v.messages.edge.hideIn(edgeDirection(t.side, v.rtl())), separatorBefore: i === 0, run: () => this.toEdge(what, t.side, true) })),
    ];
    v.menus.open(anchor, items, { label: v.messages.edge.section() });
  }

  /**
   * «Open here» (`MountedDock.openIn`): the targets of the type the entry
   * gives for the item, as «Move…» lists them; the choice opens it there.
   */
  openHere(anchor: HTMLElement, item: unknown): boolean {
    const v = this.v;
    const entry = v.options.entry;
    const panelType = entry?.typeOf(item) ?? null;
    // Not into a new separate window: opening the item may wait on the app, past the click that may open a window.
    const all = panelType ? v.dock.targets({ panelType }).filter((t) => t.kind !== 'window' && this.paintable(t)) : [];
    if (!entry || !panelType || !all.length) {
      v.announcer.say(v.messages.entryRefused());
      return false;
    }
    const items = this.targetItems({ panelType }, all, (t) => () => {
      v.preview(null);
      void v.openEntry(item, panelType, t.kind === 'float' ? { kind: 'float', rect: v.floats.initialRect(null) } : t);
    });
    v.menus.open(anchor, items, { label: v.messages.menu.openHere() });
    return true;
  }

  /** Targets as menu items: into a group, beside a node, a zone, a floating window. */
  targetItems(what: Placeable, all: readonly Target[], run: (t: Target) => () => void, within: MenuItem[] = [], hide?: (t: Extract<Target, { kind: 'edge' }>) => () => void): MenuItem[] {
    const v = this.v;
    const m = v.messages.menu;
    const l = v.layout();
    const groupEl = (id: Id): Element | null => {
      const el = v.groups.get(id)?.el ?? v.nodeEl(id);
      // Inside a dock that does not show now, there is nothing to point at.
      return el?.closest('.tsl-nested') && (!el.isConnected || el.closest('[inert]')) ? null : el;
    };
    // A group of a floating or separate window says so, apart from those of the main root (gap 7; `diseno-presentaciones.md`, 6, 7).
    const placeOf = (id: Id): string | undefined => {
      const r = l.nodes[rootOf(l, id) ?? ''];
      return r?.kind === 'root' ? r.place.type : undefined;
    };
    const named = (id: Id, name: string): string => {
      const p = placeOf(id);
      return p === 'floating' ? v.messages.window.inWindow(name) : p === 'window' ? v.messages.separate.inWindow(name) : p === 'sheet' ? v.messages.sheet.inSheet(name) : name;
    };
    /**
     * Names of targets with their place: inside a panel, the nearest host, or
     * all of them when two come out the same; in the main dock, said only when
     * one inside has the same name (`diseno-presentaciones.md`, 10, 16 and hueco 45).
     */
    const nm = v.messages.nested;
    const hostNames = (id: Id): string[] => hostChain(l, id).map((h) => v.panelName(h).text);
    const withPlace = (ids: readonly Id[], name: (id: Id) => string, inside: (id: Id, hosts: readonly string[]) => string = (id, hosts) => nm.target(name(id), hosts)): Map<Id, string> => {
      const out = new Map<Id, string>();
      const deep = ids.filter((id) => hostAbove(l, id) !== undefined);
      const near = deep.map((id) => inside(id, hostNames(id).slice(0, 1)));
      deep.forEach((id, i) => out.set(id, near.filter((x) => x === near[i]).length > 1 ? inside(id, hostNames(id)) : (near[i] as string)));
      const taken = new Set(deep.map(name));
      for (const id of ids) {
        if (out.has(id)) continue;
        const own = name(id);
        out.set(id, placeOf(id) === 'main' && taken.has(own) ? nm.targetInMain(own) : named(id, own));
      }
      return out;
    };
    /** All that a nested dock holds, unless it is one group. */
    const isWhole = (id: Id): boolean => {
      const n = l.nodes[id];
      const up = n ? l.nodes[n.parent ?? ''] : undefined;
      return n?.kind !== 'tabs' && up?.kind === 'root' && up.place.type === 'nested';
    };
    const items: MenuItem[] = [];
    const groups = all.filter((t): t is Extract<Target, { kind: 'group' }> => t.kind === 'group' && t.index === undefined);
    if (groups.length)
      items.push({
        label: m.toGroup(),
        submenu: () => {
          const names = withPlace(groups.map((t) => t.group), (id) => v.groupName(id));
          return groups.map((t) => ({
            label: names.get(t.group) as string,
            highlight: (on: boolean) => v.preview(on && groupEl(t.group) ? { el: groupEl(t.group) as Element } : null),
            run: run(t),
          }));
        },
      });
    const beside = all.filter((t): t is Extract<Target, { kind: 'beside' }> => t.kind === 'beside');
    const nodes = [...new Set(beside.map((t) => t.node))];
    if (nodes.length)
      items.push({
        label: m.beside(),
        submenu: () => {
          const names = withPlace(nodes, (id) => v.nodeName(id), (id, hosts) => (isWhole(id) ? nm.nextToAll(hosts) : nm.target(v.nodeName(id), hosts)));
          return nodes.map((node) => ({
            label: names.get(node) as string,
            submenu: () =>
              beside
                .filter((t) => t.node === node)
                .map((t) => ({
                  label: m.side(directionOf(t.axis, t.side, v.rtl())),
                  highlight: (on: boolean) => {
                    const el = groupEl(node);
                    v.preview(on && el ? { el, side: `${t.axis}-${t.side}` as const } : null);
                  },
                  run: run(t),
                })),
          }));
        },
      });
    // A place of its own in a grid: before each group, and at the end (`diseno-presentaciones.md`, 9, 12).
    const tiles = all.filter((t): t is Extract<Target, { kind: 'tile' }> => t.kind === 'tile');
    const grids = [...new Set(tiles.map((t) => t.mosaic))];
    const gridNames = withPlace(grids, (id) => v.nodeName(id));
    const gridName = (id: Id): string =>
      grids.length > 1 ? v.messages.mosaic.target(gridNames.get(id) as string) : hostAbove(l, id) === undefined ? v.messages.mosaic.target(null) : nm.target(v.messages.mosaic.target(null), hostNames(id).slice(0, 1));
    for (const mosaic of grids) {
      const mine = tiles.filter((t) => t.mosaic === mosaic);
      const places = mine.map((t) => ({ t, at: v.mosaics.beside(mosaic, t.index, what) }));
      const names = places.map(({ at }) => (at?.before ? v.groupName(at.group) || v.nodeName(at.group) : ''));
      items.push({
        label: gridName(mosaic),
        submenu: () =>
          places.map(({ t, at }, i) => ({
            label: at?.before ? m.before(names[i] as string) : m.atEnd(),
            highlight: (on: boolean) => {
              const el = on && at ? groupEl(at.group) : null;
              v.mosaics.reveal(el);
              v.preview(el && at ? { el, side: at.side } : null);
            },
            run: run(t),
          })),
      });
    }
    // An empty nested dock, whole (`diseno-presentaciones.md`, 10, 15).
    const roots = all.filter((t): t is Extract<Target, { kind: 'root' }> => t.kind === 'root');
    const rootNames = withPlace(roots.map((t) => t.root), () => '', (_id, hosts) => nm.whole(hosts));
    for (const t of roots) {
      const bodyEl = (): Element | null => groupEl(t.root);
      items.push({ label: rootNames.get(t.root) as string, highlight: (on: boolean) => v.preview(on && bodyEl() ? { el: bodyEl() as Element } : null), run: run(t) });
    }
    for (const t of all)
      if (t.kind === 'zone') {
        // The preview shows over the zone's region, in its own dock; an empty zone has none painted.
        const host = t.root === undefined ? null : (hostAbove(l, t.root) ?? null);
        const zoneEl = (): Element | null =>
          [...v.main.container.querySelectorAll<HTMLElement>(`[data-tsl-zone="${CSS.escape(t.zone)}"]:not([data-tsl-gone])`)].find((el) => v.hostAround(el) === host && (host === null || !el.closest('[inert]'))) ?? null;
        const zone = m.zone(v.messages.zoneName(t.zone));
        items.push({ label: t.root === undefined ? zone : nm.target(zone, hostNames(t.root).slice(0, 1)), highlight: (on: boolean) => v.preview(on && zoneEl() ? { el: zoneEl() as Element } : null), run: run(t) });
      }
    // «Edge»: dock to each side, and hide in it, where the presentation allows edges (`diseno-presentaciones.md`, 7, decision 8).
    const edges = all.filter((t): t is Extract<Target, { kind: 'edge' }> => t.kind === 'edge');
    if (edges.length)
      items.push({
        label: v.messages.edge.section(),
        submenu: () => [
          ...edges.map((t) => ({ label: v.messages.edge.dockTo(edgeDirection(t.side, v.rtl())), run: run(t) })),
          ...(hide ? edges.map((t, i) => ({ label: v.messages.edge.hideIn(edgeDirection(t.side, v.rtl())), separatorBefore: i === 0, run: hide(t) })) : []),
        ],
      });
    // A new widget on the board, in its first free spot (`diseno-presentaciones.md`, 8, 2).
    const cells = all.filter((t): t is Extract<Target, { kind: 'cell' }> => t.kind === 'cell');
    const inMain = cells.find((t) => hostAbove(l, t.grid) === undefined);
    if (inMain) items.push({ label: v.messages.board.target(), run: run(inMain) });
    const boards = cells.filter((t) => hostAbove(l, t.grid) !== undefined);
    const boardNames = withPlace(boards.map((t) => t.grid), () => v.messages.board.target());
    for (const t of boards) items.push({ label: boardNames.get(t.grid) as string, run: run(t) });
    const sheet = all.find((t) => t.kind === 'sheet');
    if (sheet) items.push({ label: v.messages.sheet.target(), run: run(sheet) });
    const float = all.find((t) => t.kind === 'float');
    if (float) items.push({ label: v.messages.window.floating(), run: run(float) });
    const win = all.find((t) => t.kind === 'window');
    if (win) items.push({ label: v.messages.separate.target(), run: run(win) });
    if (within.length) items.push({ label: m.inGroup(), submenu: () => within });
    return items;
  }

  /**
   * «Before X» and «At the end» within the panel's own group. The target index
   * counts every other tab; the labels name only tabs the user sees, one entry
   * per visible result, and add the position when two names are the same.
   */
  private orderItems(instance: Id, all: readonly Target[], run: (t: Target) => () => void): MenuItem[] {
    const v = this.v;
    const m = v.messages.menu;
    const l = v.layout();
    const order = all.filter((t): t is Extract<Target, { kind: 'group' }> => t.kind === 'group' && t.index !== undefined);
    const own = order[0]?.group;
    const g = own ? l.nodes[own] : undefined;
    if (!own || g?.kind !== 'tabs') return [];
    const others = g.children.flatMap((c) => {
      const p = l.nodes[c];
      return p?.kind === 'panel' && p.instance !== instance ? [p.instance] : [];
    });
    const seen = new Set(v.groups.get(own)?.visibleInstances() ?? []);
    const visible = others.filter((x) => seen.has(x));
    // The tab the user now sees after this one: placing it before that one changes nothing visible.
    const nowAt = [...seen].indexOf(instance);
    const nowBefore = nowAt >= 0 ? ([...seen][nowAt + 1] ?? null) : undefined;
    const used = new Set<Id | null>();
    const picks: { before: Id | null; t: Extract<Target, { kind: 'group' }> }[] = [];
    for (const t of order) {
      const before = others.slice(t.index).find((x) => seen.has(x)) ?? null;
      if (before === nowBefore || used.has(before)) continue;
      used.add(before);
      picks.push({ before, t });
    }
    const names = new Map<string, number>();
    for (const x of visible) {
      const n = v.panelName(x).text;
      names.set(n, (names.get(n) ?? 0) + 1);
    }
    return picks.map(({ before, t }) => {
      if (before === null) return { label: m.atEnd(), run: run(t) };
      const name = v.panelName(before).text;
      // The place the user sees now, counting from 1.
      const label = (names.get(name) ?? 0) > 1 ? m.beforeAt(name, [...seen].indexOf(before) + 1) : m.before(name);
      return { label, run: run(t) };
    });
  }

  /** Targets whose result this renderer can paint (`diseno-dom.md`, 3). */
  paintable(t: Target): boolean {
    const v = this.v;
    // In a dock inside a panel: also one not painted yet, as its tab has not been seen (`diseno-presentaciones.md`, 10, 16).
    const node = t.kind === 'group' ? t.group : t.kind === 'beside' ? t.node : t.kind === 'cell' ? t.grid : t.kind === 'tile' ? t.mosaic : t.kind === 'root' ? t.root : undefined;
    const hosts = node === undefined ? [] : hostChain(v.layout(), node);
    if (hosts.length) return hosts.every((h) => v.isKnown(h));
    if (t.kind === 'group' || t.kind === 'beside') {
      const id = t.kind === 'group' ? t.group : t.node;
      // A group hidden in an edge, never peeked, has its button (`diseno-presentaciones.md`, 10, «Construido»).
      return !!v.groups.get(id) || !!v.nodeEl(id)?.isConnected || (t.kind === 'group' && !!v.edges.buttonOf(id));
    }
    if (t.kind === 'zone') return true;
    if (t.kind === 'float') return v.places.has('floating');
    if (t.kind === 'edge') return v.places.has('edge');
    if (t.kind === 'sheet') return v.places.has('sheet');
    if (t.kind === 'window') return v.places.has('window');
    if (t.kind === 'cell') return !!v.board.el(t.grid);
    if (t.kind === 'tile') return !!v.mosaics.el(t.mosaic);
    return false;
  }

  /** «More»: a search box over the group's tabs, recent first (`spec-dom.md`, 3). */
  openPicker(anchor: HTMLElement, group: Id): void {
    const v = this.v;
    this.closePicker(false);
    const gv = v.groups.get(group);
    if (!gv) return;
    const recent = v.recent.get(group) ?? [];
    const order = (ids: Id[]): Id[] => [...ids].sort((a, b) => rank(a) - rank(b));
    const rank = (id: Id): number => {
      const i = recent.indexOf(id);
      return i < 0 ? recent.length + gv.visibleInstances().indexOf(id) : i;
    };
    // In the window of the group it is for (`diseno-presentaciones.md`, 6, 5).
    const doc = anchor.ownerDocument;
    const box = doc.createElement('div');
    box.className = 'tsl-picker';
    box.dataset.tsl = 'picker';
    box.lang = v.lang;
    box.setAttribute('popover', 'manual');
    const input = doc.createElement('input');
    input.className = 'tsl-picker-input';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-label', v.messages.searchPanels());
    input.dir = 'auto';
    const list = doc.createElement('div');
    list.className = 'tsl-picker-list';
    list.setAttribute('role', 'listbox');
    list.id = `tsl-picker-${++uid}`;
    list.setAttribute('aria-label', v.groupName(group));
    input.setAttribute('aria-controls', list.id);
    box.append(input, list);
    let current = 0;
    let shown: Id[] = [];
    const draw = (): void => {
      const q = input.value.trim().toLocaleLowerCase(v.lang);
      shown = order(gv.visibleInstances()).filter((id) => v.panelName(id).text.toLocaleLowerCase(v.lang).includes(q));
      current = Math.min(current, Math.max(0, shown.length - 1));
      list.replaceChildren(
        ...shown.map((id, i) => {
          const o = doc.createElement('div');
          o.className = 'tsl-option';
          o.setAttribute('role', 'option');
          o.id = `${list.id}-${i}`;
          o.dir = 'auto';
          o.textContent = v.panelName(id).text;
          o.setAttribute('aria-selected', String(i === current));
          o.addEventListener('pointerdown', (e) => e.preventDefault());
          o.addEventListener('click', () => choose(id));
          return o;
        }),
      );
      const cur = list.children[current];
      if (cur) input.setAttribute('aria-activedescendant', cur.id);
      else input.removeAttribute('aria-activedescendant');
    };
    const choose = (id: Id): void => {
      this.closePicker(false);
      v.act({ type: 'panel.activate', instance: id });
      gv.noteRecent(id);
      v.focusTab(id);
    };
    input.addEventListener('input', () => {
      current = 0;
      draw();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') current = Math.min(current + 1, shown.length - 1);
      else if (e.key === 'ArrowUp') current = Math.max(current - 1, 0);
      else if (e.key === 'Enter') {
        const id = shown[current];
        if (id) choose(id);
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        this.closePicker(true, anchor);
      } else if (e.key === 'Tab') {
        this.closePicker(false);
        return;
      } else return;
      e.preventDefault();
      draw();
    });
    input.addEventListener('blur', () => afterPaint(v.winOf(box), () => this.picker === box && !box.contains(doc.activeElement) && this.closePicker(false)));
    v.surfaceOf(anchor).container.append(box);
    try {
      box.showPopover();
    } catch {
      // Stays in the dock container.
    }
    const r = anchor.getBoundingClientRect();
    const bw = box.getBoundingClientRect().width;
    const x = v.rtl() ? r.left : r.right - bw;
    Object.assign(box.style, { position: 'fixed', left: `${Math.max(0, Math.round(x))}px`, top: `${Math.round(r.bottom)}px`, margin: '0' });
    this.picker = box;
    draw();
    focusEl(input);
  }

  closePicker(refocus: boolean, back?: HTMLElement): void {
    if (!this.picker) return;
    this.picker.remove();
    this.picker = null;
    if (refocus && back) focusEl(back);
  }
}
