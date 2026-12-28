/*! tessellae 0.3.1 | GPL-3.0-or-later | https://github.com/memoriainfinita/tessellae */
var tessellae = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	// ../core/dist/model/nodes.js
	/** Children of a node; empty for panels. */
	function childrenOf(node) {
		return node.kind === "panel" ? [] : node.children;
	}
	/**
	* Copy-on-write editor over a layout's node table. Unchanged nodes keep their
	* identity, so snapshots share structure.
	*/
	var Draft = class {
		nodes;
		copied = false;
		roots;
		active;
		activeCopied = false;
		base;
		constructor(base) {
			this.base = base;
			this.nodes = base.nodes;
			this.roots = [...base.roots];
			this.active = base.active;
		}
		get(id) {
			return this.nodes[id];
		}
		/** Get a node that must exist. */
		need(id) {
			const n = this.nodes[id];
			if (!n) throw new Error(`tessellae: missing node ${id}`);
			return n;
		}
		has(id) {
			return id in this.nodes;
		}
		set(node) {
			if (!this.copied) {
				this.nodes = { ...this.nodes };
				this.copied = true;
			}
			this.nodes[node.id] = node;
		}
		remove(id) {
			if (!(id in this.nodes)) return;
			if (!this.copied) {
				this.nodes = { ...this.nodes };
				this.copied = true;
			}
			delete this.nodes[id];
			this.roots = this.roots.filter((r) => r !== id);
			if (id in this.active) this.setActive(id, void 0);
		}
		setActive(group, instance) {
			if (this.active[group] === instance) return;
			if (!this.activeCopied) {
				this.active = { ...this.active };
				this.activeCopied = true;
			}
			if (instance === void 0) delete this.active[group];
			else this.active[group] = instance;
		}
		ids() {
			return Object.keys(this.nodes);
		}
		all() {
			return Object.values(this.nodes);
		}
		/** Remove a subtree, nodes included. Does not touch the parent. */
		dropSubtree(id) {
			const n = this.get(id);
			if (!n) return;
			for (const c of childrenOf(n)) this.dropSubtree(c);
			this.remove(id);
		}
		/** Detach a node from its parent, keeping it in the table with a stale parent. */
		detach(id) {
			const n = this.need(id);
			if (n.parent === null) {
				this.roots = this.roots.filter((r) => r !== id);
				return;
			}
			const p = this.need(n.parent);
			const i = p.children.indexOf(id);
			if (i < 0) return;
			this.set(withoutChildAt(p, i));
		}
		/** Insert `child` into `parentId` at `index` (clamped), setting its parent. */
		insert(parentId, child, index, size) {
			const p = this.need(parentId);
			const at = Math.max(0, Math.min(index, p.children.length));
			this.set({
				...child,
				parent: parentId
			});
			this.set(withChildAt(p, at, child.id, size));
		}
		/** Put `next` where `old` is in its parent (or in the roots), keeping its size slot. */
		replace(oldId, next) {
			const old = this.need(oldId);
			if (old.parent === null) {
				const i = this.roots.indexOf(oldId);
				this.roots = [...this.roots];
				if (i >= 0) this.roots[i] = next.id;
				this.set({
					...next,
					parent: null
				});
				return;
			}
			const p = this.need(old.parent);
			const children = p.children.map((c) => c === oldId ? next.id : c);
			this.set({
				...p,
				children
			});
			this.set({
				...next,
				parent: old.parent
			});
		}
		/** The finished layout; returns the base itself when nothing changed. */
		finish(extra) {
			const rootsSame = this.roots.length === this.base.roots.length && this.roots.every((r, i) => r === this.base.roots[i]);
			if (!this.copied && rootsSame && !this.activeCopied && !extra) return this.base;
			return {
				...this.base,
				...extra,
				nodes: this.nodes,
				roots: rootsSame ? this.base.roots : this.roots,
				active: this.active
			};
		}
	};
	function withoutChildAt(p, i) {
		const children = p.children.filter((_, k) => k !== i);
		switch (p.kind) {
			case "split": {
				const sizes = p.sizes.filter((_, k) => k !== i);
				const saved = p.saved?.filter((_, k) => k !== i);
				return saved ? {
					...p,
					children,
					sizes,
					saved
				} : {
					...p,
					children,
					sizes
				};
			}
			case "grid": return {
				...p,
				children,
				cells: p.cells.filter((_, k) => k !== i)
			};
			case "stack": return {
				...p,
				children,
				expanded: p.expanded.filter((_, k) => k !== i)
			};
			default: return {
				...p,
				children
			};
		}
	}
	function withChildAt(p, at, id, size) {
		const children = [
			...p.children.slice(0, at),
			id,
			...p.children.slice(at)
		];
		switch (p.kind) {
			case "split": {
				const s = size ?? evenShare(p);
				const sizes = [
					...p.sizes.slice(0, at),
					s,
					...p.sizes.slice(at)
				];
				const saved = p.saved ? [
					...p.saved.slice(0, at),
					null,
					...p.saved.slice(at)
				] : void 0;
				return saved ? {
					...p,
					children,
					sizes,
					saved
				} : {
					...p,
					children,
					sizes
				};
			}
			case "grid": {
				const cell = {
					col: 0,
					row: p.cells.reduce((m, c) => Math.max(m, c.row + c.rows), 0),
					cols: Math.min(p.columns, 4),
					rows: 2
				};
				return {
					...p,
					children,
					cells: [
						...p.cells.slice(0, at),
						cell,
						...p.cells.slice(at)
					]
				};
			}
			case "stack": return {
				...p,
				children,
				expanded: [
					...p.expanded.slice(0, at),
					true,
					...p.expanded.slice(at)
				]
			};
			default: return {
				...p,
				children
			};
		}
	}
	function evenShare(p) {
		if (p.sizes.length === 0) return p.basis ?? 1;
		return p.sizes.reduce((a, b) => a + b, 0) / p.sizes.length;
	}
	/** Ancestors from the node's parent up to its root. */
	function ancestors(layout, id) {
		const out = [];
		let n = layout.nodes[id];
		while (n && n.parent !== null) {
			out.push(n.parent);
			n = layout.nodes[n.parent];
		}
		return out;
	}
	/** Root id of a node. */
	function rootOf(layout, id) {
		let n = layout.nodes[id];
		let guard = 0;
		while (n && n.parent !== null && guard++ < 1e4) n = layout.nodes[n.parent];
		return n?.kind === "root" ? n.id : void 0;
	}
	const panelIndexCache = /* @__PURE__ */ new WeakMap();
	/** Instance id to panel node id, for one layout. Cached per node table. */
	function panelIndex(layout) {
		let m = panelIndexCache.get(layout.nodes);
		if (!m) {
			m = /* @__PURE__ */ new Map();
			for (const n of Object.values(layout.nodes)) if (n.kind === "panel") m.set(n.instance, n.id);
			panelIndexCache.set(layout.nodes, m);
		}
		return m;
	}
	/** Panel node of an instance in a layout. */
	function panelNode(layout, instance) {
		const id = panelIndex(layout).get(instance);
		const n = id ? layout.nodes[id] : void 0;
		return n?.kind === "panel" ? n : void 0;
	}
	/** Tab group holding an instance. */
	function groupOf(layout, instance) {
		const p = panelNode(layout, instance);
		const g = p ? layout.nodes[p.parent] : void 0;
		return g?.kind === "tabs" ? g : void 0;
	}
	/** All roots of a layout. */
	function rootsOf(layout) {
		return layout.roots.map((r) => layout.nodes[r]).filter((n) => n?.kind === "root");
	}
	/** Depth-first walk of a subtree, parents before children. */
	function walk(layout, from, visit) {
		const n = layout.nodes[from];
		if (!n) return;
		visit(n);
		for (const c of childrenOf(n)) walk(layout, c, visit);
	}
	/** Tab groups of a layout, in document order of the main tree first. */
	function tabGroups(layout) {
		const out = [];
		for (const r of layout.roots) walk(layout, r, (n) => n.kind === "tabs" && out.push(n));
		return out;
	}
	/** The main root. */
	function mainRoot(layout) {
		return rootsOf(layout).find((r) => r.place.type === "main");
	}
	/** Nesting level of a node: 0 in the outer dock, +1 per nested dock. */
	function levelOf(layout, id) {
		let level = 0;
		let root = rootOf(layout, id);
		let guard = 0;
		while (root && guard++ < 100) {
			const r = layout.nodes[root];
			if (r?.kind !== "root" || r.place.type !== "nested") break;
			level++;
			const host = panelNode(layout, r.place.host);
			root = host ? rootOf(layout, host.id) : void 0;
		}
		return level;
	}
	// ../core/dist/queries/levels.js
	/** The nested root a host's panel carries. */
	function nestedRoot(layout, host) {
		return rootsOf(layout).find((r) => r.place.type === "nested" && r.place.host === host);
	}
	/** The root a node is in. */
	function rootNode$1(layout, id) {
		const r = layout.nodes[rootOf(layout, id) ?? ""];
		return r?.kind === "root" ? r : void 0;
	}
	/** Host of the dock a node is in; undefined in the main dock. */
	function hostAbove(layout, id) {
		const r = rootNode$1(layout, id);
		return r?.place.type === "nested" ? r.place.host : void 0;
	}
	/** Instances hosting the docks a node is in, nearest first. Empty in the main dock. */
	function hostChain(layout, id) {
		const out = [];
		let host = hostAbove(layout, id);
		while (host !== void 0 && !out.includes(host)) {
			out.push(host);
			const p = panelNode(layout, host);
			host = p ? hostAbove(layout, p.id) : void 0;
		}
		return out;
	}
	/** The tab group or accordion that holds a placed instance. */
	function holderOf(layout, instance) {
		const p = panelNode(layout, instance);
		const g = p ? layout.nodes[p.parent] : void 0;
		return g?.kind === "tabs" || g?.kind === "stack" ? g : void 0;
	}
	/** The root of the whole a node is in: the main one, or a window, an edge or a sheet of the main dock. */
	function outerRoot(layout, id) {
		const chain = hostChain(layout, id);
		const last = chain[chain.length - 1];
		if (last === void 0) return rootNode$1(layout, id);
		const p = panelNode(layout, last);
		return p ? rootNode$1(layout, p.id) : void 0;
	}
	/**
	* The root that stands for the dock a node is in: its nested root, or the main
	* one, also from the windows, edges and sheets of the main dock.
	*/
	function dockRoot(layout, id) {
		const r = rootNode$1(layout, id);
		return r?.place.type === "nested" ? r : mainRoot(layout);
	}
	/** Same as `dockRoot`, over a draft: the id of the nested root, or undefined in the main dock. */
	function nestedDockIn(d, id) {
		let n = d.get(id);
		let guard = 0;
		while (n && n.parent !== null && guard++ < 1e4) n = d.get(n.parent);
		return n?.kind === "root" && n.place.type === "nested" ? n.id : void 0;
	}
	/** Panels in the dock of a host, at every depth: those of a dock inside come before their own host. */
	function panelsInside(layout, host, seen = /* @__PURE__ */ new Set()) {
		const root = nestedRoot(layout, host);
		if (!root || seen.has(host)) return [];
		seen.add(host);
		const out = [];
		walk(layout, root.id, (n) => {
			if (n.kind !== "panel") return;
			out.push(...panelsInside(layout, n.instance, seen), n);
		});
		return out;
	}
	/** The maximized group of the dock a node is in. */
	function maximizedIn(layout, id) {
		const r = rootNode$1(layout, id);
		return r?.place.type === "nested" ? r.maximized : layout.maximized;
	}
	/** Presentation of a nested dock: what is asked, else fixed inside fixed and free elsewhere; in the mobile view, always mobile. */
	function nestedPresentation(main, wanted) {
		if (main === "mobile") return "mobile";
		if (wanted !== void 0 && wanted !== "mobile") return wanted;
		return main === "fixed" ? "fixed" : "free";
	}
	// ../core/dist/presentation.js
	/** Base matrix: which child kinds each kind admits. */
	const BASE = {
		root: [
			"split",
			"tabs",
			"grid",
			"mosaic",
			"stack",
			"sheet"
		],
		split: [
			"split",
			"tabs",
			"grid",
			"mosaic",
			"stack"
		],
		grid: ["tabs"],
		mosaic: ["tabs", "stack"],
		stack: ["panel"],
		tabs: ["panel"],
		sheet: ["tabs"],
		panel: []
	};
	/** Base admission check. */
	function baseAdmits(parent, child) {
		return BASE[parent].includes(child);
	}
	/** Admission check under a presentation. */
	function admits(p, parent, child) {
		if (!baseAdmits(parent, child)) return false;
		if (!p) return true;
		if (child !== "panel" && child !== "root" && !p.containers.includes(child)) return false;
		return p.admits ? p.admits(parent, child) : true;
	}
	/**
	* Commands that move things within the tree: none in the fixed presentation
	* (`diseno-presentaciones.md`, 2). Floating, edges and windows are gated by
	* their flags, which an app may turn on.
	*/
	const MOVING = /* @__PURE__ */ new Set([
		"panel.move",
		"group.move",
		"grid.move",
		"mosaic.columns",
		"mosaic.swap",
		"mosaic.arrange",
		"mosaic.split"
	]);
	/**
	* Fixed: the app sets the places; the user collapses and resizes. Nothing
	* moves; new panels go into existing stacks. Floating windows and edges only
	* when the app turns them on, in a copy with the same id.
	*/
	const fixedPresentation = {
		id: "fixed",
		containers: [
			"tabs",
			"split",
			"stack",
			"mosaic"
		],
		commands: (type) => !MOVING.has(type),
		filterTargets: (state, _what, ts) => {
			const nodes = state.doc.layouts[state.view.layout]?.nodes;
			const empty = (id) => {
				const n = nodes?.[id];
				return n?.kind === "mosaic" && n.children.length === 0;
			};
			return ts.filter((t) => t.kind !== "beside" && (t.kind !== "tile" || empty(t.mosaic)));
		}
	};
	/**
	* Zones: tab stacks in named zones around the documents zone. Targets are the
	* zones: into a stack, or as a new stack beside one, which takes its zone.
	* An empty zone is offered as a zone, not as its hidden stack.
	*/
	const zonesPresentation = {
		id: "zones",
		containers: ["tabs", "split"],
		filterTargets: (state, _what, ts) => {
			const layout = state.doc.layouts[state.view.layout];
			const zoned = (id) => {
				const n = layout?.nodes[id];
				return n?.kind === "tabs" && n.zone !== void 0 ? n : void 0;
			};
			const shown = (g) => !!g && (g.children.length > 0 || g.role === "documents");
			const inWindow = (id) => {
				const r = layout ? layout.nodes[rootOf(layout, id) ?? ""] : void 0;
				return r?.kind === "root" && r.place.type === "floating";
			};
			return ts.filter((t) => {
				if (t.kind === "beside") return inWindow(t.node) || shown(zoned(t.node));
				if (t.kind === "group") {
					const g = zoned(t.group);
					return !g || shown(g);
				}
				return true;
			});
		}
	};
	/** Commands the mobile view refuses: the panel already fills the screen, and the header is the bottom bar. */
	const MOBILE_REFUSED = /* @__PURE__ */ new Set([
		"group.maximize",
		"group.focusMode",
		"group.header",
		"group.singleTab",
		"size.grow",
		"size.shrink",
		"size.set",
		"size.reset",
		"size.equalize",
		"size.collapse",
		"size.expand"
	]);
	/**
	* Mobile view: the main root is one tab group with the tabs at the bottom;
	* sheets hold one tab group each (`diseno-presentaciones.md`, 7, 1). Floating
	* windows, edges and separate windows only when the app turns them on.
	*/
	const mobilePresentation = {
		id: "mobile",
		containers: ["tabs", "sheet"],
		sheets: true,
		commands: (type) => !MOBILE_REFUSED.has(type),
		filterTargets: (_state, _what, ts) => ts.filter((t) => t.kind !== "beside")
	};
	/**
	* Board: widgets on a grid, one panel each, no tabs (`diseno-presentaciones.md`,
	* 8, 1). Targets on the board are its cells; a widget takes no tabs. Floating
	* windows, edges and separate windows, as in the free tree.
	*/
	const boardPresentation = {
		id: "board",
		containers: ["grid", "tabs"],
		floating: true,
		edges: true,
		windows: true,
		filterTargets: (state, _what, ts) => {
			const layout = state.doc.layouts[state.view.layout];
			const inGrid = (id) => {
				const n = layout?.nodes[id];
				return (n?.parent ? layout?.nodes[n.parent] : void 0)?.kind === "grid";
			};
			return ts.filter((t) => !(t.kind === "group" && inGrid(t.group)));
		}
	};
	/** Free tree of splits and mosaics with tab stacks; allows floating windows, edges and separate windows. */
	const freePresentation = {
		id: "free",
		containers: [
			"tabs",
			"split",
			"mosaic"
		],
		floating: true,
		edges: true,
		windows: true
	};
	// ../core/dist/registry.js
	/** Resolve a `Text`. */
	function textOf(t) {
		return typeof t === "function" ? t() : t;
	}
	/** Version of a type's state. */
	function typeVersion(t) {
		return t.version ?? 1;
	}
	/** Migrate a state from `from` to the type's version. Throws if a step is missing or fails. */
	function migrateState(t, state, from) {
		let s = state;
		for (let v = from; v < typeVersion(t); v++) {
			const step = t.migrations?.[v];
			if (!step) throw new Error(`tessellae: type ${t.id} has no migration from version ${v}`);
			s = step(s);
		}
		return s;
	}
	/** True if two tag lists allow sharing a scope. */
	function tagsShare(a, b) {
		if (!a?.length || !b?.length) return true;
		return a.some((t) => b.includes(t));
	}
	/** Permission check with the default «allowed». */
	function allows(t, p) {
		return t?.permissions?.[p] ?? true;
	}
	// ../core/dist/model/mosaic.js
	/** Least column width for the automatic count, in CSS px, when the mosaic does not say. */
	const DEFAULT_MIN_COLUMN = 240;
	/** The shape cells get closest to when the columns are automatic. */
	const IDEAL = 4 / 3;
	/** Place of each of `groups`, by rows. */
	function tilesOf(groups, columns) {
		return groups.map((group, i) => {
			const col = i % columns;
			return {
				group,
				col,
				row: Math.floor(i / columns),
				cols: i === groups.length - 1 ? columns - col : 1
			};
		});
	}
	/**
	* Least size of each track: the largest of its groups. One over several
	* columns limits none of them alone: it has to fit in all together (hueco 49).
	*/
	function leastOf(tiles, least, axis, tracks) {
		const out = new Array(tracks).fill(0);
		tiles.forEach((t, i) => {
			const want = least[i]?.[axis] ?? 0;
			if (axis === "block") out[t.row] = Math.max(out[t.row] ?? 0, want);
			else if (t.cols === 1) out[t.col] = Math.max(out[t.col] ?? 0, want);
		});
		return out;
	}
	const sum = (xs) => xs.reduce((a, b) => a + b, 0);
	/**
	* How many columns to paint. Equal cells: moving a separator never changes the
	* count. Automatic, of those that fit across and also down, the one with cells
	* closest to 4:3, the larger count when tied; if none fits down, the one that
	* scrolls least. With four groups or more, never one column less than groups:
	* it would leave one alone below. Fixed, as many of them as fit.
	*/
	function columnCount(m, least, space) {
		const n = least.length;
		if (n <= 1) return 1;
		const ids = least.map((_, i) => String(i));
		const minColumn = m.minColumn ?? 240;
		if (!space) return m.columns === "auto" ? Math.ceil(Math.sqrt(n)) : Math.min(m.columns, n);
		const fitsAcross = (c, floor) => {
			const width = space.inline / c;
			return width >= floor && tilesOf(ids, c).every((t, i) => width * t.cols >= (least[i]?.inline ?? 0));
		};
		if (m.columns !== "auto") {
			for (let c = Math.min(m.columns, n); c > 1; c--) if (fitsAcross(c, minColumn / 2)) return c;
			return 1;
		}
		let best;
		for (let c = 1; c <= n; c++) {
			if (c > 1 && (n >= 4 && c === n - 1 || !fitsAcross(c, minColumn))) continue;
			const rows = Math.ceil(n / c);
			const over = Math.max(0, sum(leastOf(tilesOf(ids, c), least, "block", rows)) - space.block);
			const off = Math.abs(Math.log(space.inline / c / (space.block / rows) / IDEAL));
			if (!best || over < best.over - 1e-6 || Math.abs(over - best.over) <= 1e-6 && off <= best.off + 1e-9) best = {
				c,
				over,
				off
			};
		}
		return best?.c ?? 1;
	}
	/** Weights of the first `count` tracks; one without its own has the mean. */
	function weightsOf(stored, count) {
		const mean = stored.length ? sum(stored) / stored.length : 1;
		return Array.from({ length: count }, (_, i) => stored[i] ?? mean);
	}
	/**
	* The stored weights with the ones in use replaced by these sizes, at the same
	* sum: the rest keep their share for when they come back. The collapsed ones
	* keep their own. A weight is never 0: a track of no size counts as one px.
	*/
	function withWeights(stored, sizes, folded = []) {
		const now = weightsOf(stored, sizes.length);
		const open = now.filter((_, i) => !folded.includes(i));
		const floored = sizes.map((x) => Math.max(1, x));
		const after = sum(floored.filter((_, i) => !folded.includes(i)));
		const scale = after > 0 ? sum(open) / after : 0;
		return [...now.map((w, i) => folded.includes(i) || scale === 0 ? w : floored[i] * scale), ...stored.slice(sizes.length)];
	}
	/** True if two lists of weights give the same shares. */
	function sameWeights(a, b) {
		return a.length === b.length && a.every((x, i) => Math.abs(x - (b[i] ?? 0)) <= 1e-9 * Math.max(1, Math.abs(x)));
	}
	/** What is collapsed now: nothing with another number of columns or other groups than when it was. */
	function foldOf(m, columns, groups) {
		const f = m.folded;
		if (!f || f.columns !== columns || f.groups.length !== groups.length || f.groups.some((g, i) => g !== groups[i])) return void 0;
		return f;
	}
	/** A group over the columns and rows collapsed: out of sight when its row, or every column it takes, is. */
	function tileFolded(t, f) {
		if (!f) return false;
		if (f.rows.includes(t.row)) return true;
		for (let c = t.col; c < t.col + t.cols; c++) if (!f.cols.includes(c)) return false;
		return true;
	}
	/** The next tile from one, by cells; a wide one counts in every column it takes, and starts from its first. */
	function nextTile(tiles, from, axis, side, open = () => true) {
		const ok = tiles.filter((t) => t.group !== from.group && open(t));
		const sign = side === "end" ? 1 : -1;
		return (axis === "inline" ? ok.filter((t) => t.row === from.row && (t.col - from.col) * sign > 0) : ok.filter((t) => from.col >= t.col && from.col < t.col + t.cols && (t.row - from.row) * sign > 0)).sort((a, b) => Math.abs(a[axis === "inline" ? "col" : "row"] - from[axis === "inline" ? "col" : "row"]) - Math.abs(b[axis === "inline" ? "col" : "row"] - from[axis === "inline" ? "col" : "row"]))[0];
	}
	/** The tile against the side one comes in from (hueco 34). */
	function entryTile(tiles, axis, side, open) {
		const key = (t) => axis === "inline" ? [side === "end" ? t.col : -(t.col + t.cols), t.row] : [side === "end" ? t.row : -t.row, t.col];
		return tiles.filter(open).sort((a, b) => key(a)[0] - key(b)[0] || key(a)[1] - key(b)[1])[0];
	}
	/** True for a group with panels, every one hidden, from a node lookup. */
	function hiddenGroup(id, get) {
		const g = get(id);
		if (!g?.children?.length || g.role === "documents") return false;
		return g.children.every((p) => get(p)?.hidden === true);
	}
	const isCount = (x) => typeof x === "number" && Number.isInteger(x) && x >= 1;
	const isWeight = (x) => typeof x === "number" && Number.isFinite(x) && x > 0;
	/**
	* A mosaic with what does not fit corrected, not refused (hueco 44): columns,
	* weights, and what is collapsed. `hidden` tells the groups with every panel
	* hidden: adding, removing, moving, hiding or showing one opens everything.
	* The same node when all is well.
	*/
	function normalMosaic(m, hidden) {
		let out = m;
		if (m.columns !== "auto" && !isCount(m.columns)) out = {
			...out,
			columns: "auto"
		};
		if (m.minColumn !== void 0 && !isWeight(m.minColumn)) {
			const { minColumn: _m, ...rest } = out;
			out = rest;
		}
		for (const k of ["cols", "rows"]) {
			const list = m[k];
			if (!Array.isArray(list)) out = {
				...out,
				[k]: []
			};
			else if (!list.every(isWeight)) {
				const good = list.filter(isWeight);
				const mean = good.length ? sum(good) / good.length : 1;
				out = {
					...out,
					[k]: list.map((x) => isWeight(x) ? x : mean)
				};
			}
		}
		if (m.folded !== void 0 && !goodFold(m, hidden)) {
			const { folded: _f, ...rest } = out;
			out = rest;
		}
		return out;
	}
	function goodFold(m, hidden) {
		const f = m.folded;
		if (!f || !isCount(f.columns) || !Array.isArray(f.groups) || !Array.isArray(f.cols) || !Array.isArray(f.rows)) return false;
		if (!f.cols.length && !f.rows.length) return false;
		const groups = f.groups;
		if (!Array.isArray(f.children) || f.children.length !== m.children.length || m.children.some((c, i) => c !== f.children?.[i])) return false;
		if (!groups.length || groups.some((g) => hidden(g) || !m.children.includes(g))) return false;
		const rows = Math.ceil(groups.length / f.columns);
		const inside = (list, tracks) => list.length < tracks && new Set(list).size === list.length && list.every((x) => typeof x === "number" && Number.isInteger(x) && x >= 0 && x < tracks);
		return (f.cols.length === 0 || inside(f.cols, f.columns)) && (f.rows.length === 0 || inside(f.rows, rows));
	}
	// ../core/dist/queries/fold.js
	/** A child of a split collapsed by command: no size, and the one it had remembered. */
	function foldedIn(s, index) {
		return s.saved?.[index] != null && (s.sizes[index] ?? 0) <= 0;
	}
	/** True when a node is collapsed in the split it is in. */
	function foldedChild(layout, id) {
		const p = layout.nodes[layout.nodes[id]?.parent ?? ""];
		return p?.kind === "split" && foldedIn(p, p.children.indexOf(id));
	}
	// ../core/dist/sizing.js
	const NONE$1 = {
		min: 0,
		max: 1e400,
		priority: 0,
		snap: false,
		preferred: void 0,
		visible: false
	};
	/** Constraints of a node along `axis`, from the size hints of the types of its visible panels. */
	function constraintOf(layout, doc, env, id, axis) {
		const n = layout.nodes[id];
		if (!n) return NONE$1;
		if (n.kind === "panel") {
			if (n.hidden) return NONE$1;
			const inst = doc.instances[n.instance];
			const type = inst ? env.types.get(inst.type) : void 0;
			const hints = type?.size;
			let min = hints?.min ?? 0;
			const dock = type?.hostsDock ? nestedRoot(layout, n.instance) : void 0;
			if (dock) min = Math.max(min, constraintOf(layout, doc, env, dock.id, axis).min + (env.around?.get(n.instance)?.[axis] ?? 0));
			return {
				min,
				max: Math.max(min, hints?.max ?? 1e400),
				priority: hints?.priority ?? 0,
				snap: hints?.snap ?? false,
				preferred: hints?.default,
				visible: true
			};
		}
		const all = childrenOf(n).map((c) => ({
			id: c,
			k: constraintOf(layout, doc, env, c, axis)
		})).filter((c) => c.k.visible);
		const kids = all.filter((c) => !foldedChild(layout, c.id)).map((c) => c.k);
		if (kids.length === 0) return all.length > 0 || n.kind === "tabs" && n.role === "documents" ? {
			...NONE$1,
			visible: true
		} : NONE$1;
		const along = n.kind === "split" && n.axis === axis;
		const min = along ? kids.reduce((a, c) => a + c.min, 0) : Math.max(...kids.map((c) => c.min));
		const mosaic = n.kind === "mosaic";
		const maxRaw = mosaic ? 1e400 : along ? kids.reduce((a, c) => a + c.max, 0) : Math.min(...kids.map((c) => c.max));
		const prefs = kids.map((c) => c.preferred).filter((p) => p !== void 0);
		return {
			min,
			max: Math.max(min, maxRaw),
			priority: Math.max(...kids.map((c) => c.priority)),
			snap: !mosaic && kids.some((c) => c.snap),
			preferred: prefs.length ? along ? prefs.reduce((a, b) => a + b, 0) : Math.max(...prefs) : void 0,
			visible: true
		};
	}
	/** Constraints of each child of a split along its axis. One collapsed by command neither gives nor takes space. */
	function splitConstraints(layout, doc, env, s) {
		return s.children.map((c, i) => {
			const k = constraintOf(layout, doc, env, c, s.axis);
			return foldedIn(s, i) ? {
				...k,
				visible: false
			} : k;
		});
	}
	/** A split whose child `index` is no longer marked as collapsed; its sizes do not change. */
	function unmarked(s, index) {
		const { saved, ...rest } = s;
		if (saved?.[index] == null) return s;
		const next = saved.map((x, i) => i === index ? null : x);
		return next.every((x) => x === null) ? rest : {
			...rest,
			saved: next
		};
	}
	/** Open a collapsed child of a split at the size it had, as far as its siblings can give. */
	function expandChild(layout, doc, env, s, index) {
		const prev = s.saved?.[index];
		if (prev == null) return s;
		const open = unmarked(s, index);
		const cons = splitConstraints(layout, doc, env, open);
		const limits = open.basis === null ? cons.map((c) => ({
			...c,
			min: 0,
			max: 1e400
		})) : cons;
		return {
			...open,
			sizes: resizeChild(open.sizes, limits, index, prev - (open.sizes[index] ?? 0))
		};
	}
	function clamp(v, c) {
		return Math.min(c.max, Math.max(c.min, v));
	}
	/**
	* Share a change of available space among children: higher priority absorbs
	* first, within min and max. Hidden children keep size 0. Pure.
	*/
	function distribute(sizes, cons, available) {
		const out = sizes.map((s, i) => cons[i]?.visible === false ? 0 : s);
		let delta = available - out.reduce((a, b) => a + b, 0);
		const priorities = [...new Set(cons.filter((c) => c.visible).map((c) => c.priority))].sort((a, b) => b - a);
		for (const p of priorities) {
			let open = out.map((_, i) => i).filter((i) => cons[i]?.visible && cons[i]?.priority === p);
			let guard = 0;
			while (Math.abs(delta) > 1e-6 && open.length && guard++ < 100) {
				const share = delta / open.length;
				const still = [];
				for (const i of open) {
					const c = cons[i];
					const before = out[i];
					const after = clamp(before + share, c);
					out[i] = after;
					delta -= after - before;
					if (after === before + share) still.push(i);
				}
				open = still;
			}
		}
		if (Math.abs(delta) > 1e-6) {
			const last = out.map((_, i) => i).filter((i) => cons[i]?.visible !== false).pop();
			if (last !== void 0) out[last] = Math.max(0, out[last] + delta);
		}
		return out;
	}
	/**
	* Grow child `index` by `delta` px (negative shrinks), taking from or giving to
	* its siblings: the following ones first, then the preceding ones. Pure.
	*/
	function resizeChild(sizes, cons, index, delta) {
		const out = [...sizes];
		const self = cons[index];
		if (!self || out[index] === void 0) return out;
		let need = clamp(out[index] + delta, self) - out[index];
		const order = [...out.map((_, i) => i).filter((i) => i > index), ...out.map((_, i) => i).filter((i) => i < index).reverse()].filter((i) => cons[i]?.visible !== false);
		let moved = 0;
		for (const i of order) {
			if (Math.abs(need) < 1e-6) break;
			const c = cons[i];
			const before = out[i];
			const floor = Math.max(0, Math.min(before, c.min));
			const ceil = Math.max(before, c.max);
			const after = Math.min(ceil, Math.max(floor, before - need));
			out[i] = after;
			const gave = before - after;
			need -= gave;
			moved += gave;
		}
		out[index] = Math.max(0, out[index] + moved);
		return out;
	}
	/**
	* Effective px sizes of every split under a root for the given space: stored
	* proportions are scaled, measured sizes are redistributed by priority when the
	* space changed. A query: the state does not change.
	*/
	function resolveSizes(layout, doc, env, root, space) {
		const out = /* @__PURE__ */ new Map();
		walkSpaces(layout, doc, env, root, space, (n, _s, px) => {
			if (px) out.set(n.id, px);
		});
		return out;
	}
	/** Visit the nodes under a root with the space each one has; splits come with the px of their children. Groups of a mosaic are not told apart. */
	function walkSpaces(layout, doc, env, root, space, at) {
		const visit = (id, s) => {
			const n = layout.nodes[id];
			if (!n) return;
			if (n.kind === "split") {
				const avail = n.axis === "inline" ? s.inline : s.block;
				const px = sizesFor(n, splitConstraints(layout, doc, env, n), avail);
				at(n, s, px);
				n.children.forEach((c, i) => visit(c, n.axis === "inline" ? {
					...s,
					inline: px[i] ?? 0
				} : {
					...s,
					block: px[i] ?? 0
				}));
				return;
			}
			at(n, s);
			for (const c of childrenOf(n)) visit(c, s);
		};
		visit(root, space);
	}
	/**
	* Measured sizes within their limits first, then shared to fill `available` by
	* priority. Without the first step, a child left under its minimum stayed
	* there while the one with priority took all the space (reported from titulus,
	* 2026-12-25). Pure.
	*/
	function fitSizes(sizes, cons, available) {
		return distribute(sizes.map((s, i) => {
			const c = cons[i];
			return c?.visible ? clamp(s, c) : s;
		}), cons, available);
	}
	function sizesFor(n, cons, avail) {
		const visible = n.sizes.map((s, i) => cons[i]?.visible === false ? 0 : s);
		if (n.basis === null) {
			const total = visible.reduce((a, b) => a + b, 0);
			return distribute(visible.map((s, i) => {
				const c = cons[i];
				const v = total > 0 ? s * avail / total : 0;
				return c?.visible ? clamp(v, c) : v;
			}), cons, avail);
		}
		return fitSizes(visible, cons, avail);
	}
	/**
	* First measurement: turn proportion sizes (`basis: null`) under a root into px
	* for the given space. Outside history; measured splits are left alone.
	*/
	function materializeSizes(layout, doc, env, root, space) {
		const resolved = resolveSizes(layout, doc, env, root, space);
		const d = new Draft(layout);
		const visit = (id, s) => {
			const n = d.get(id);
			if (!n) return;
			if (n.kind === "split") {
				const avail = n.axis === "inline" ? s.inline : s.block;
				const px = resolved.get(id) ?? [...n.sizes];
				if (n.basis === null) {
					const total = n.sizes.reduce((a, b) => a + b, 0);
					const shown = n.children.map((c) => constraintOf(layout, doc, env, c, n.axis).visible);
					const sizes = n.sizes.map((x, i) => shown[i] && px[i] !== void 0 ? px[i] : total > 0 ? x * avail / total : avail / n.sizes.length);
					const saved = n.saved?.map((x) => x === null ? null : total > 0 ? x * avail / total : x);
					d.set(saved ? {
						...n,
						sizes,
						saved,
						basis: avail
					} : {
						...n,
						sizes,
						basis: avail
					});
				}
				n.children.forEach((c, i) => visit(c, n.axis === "inline" ? {
					...s,
					inline: px[i] ?? 0
				} : {
					...s,
					block: px[i] ?? 0
				}));
				return;
			}
			for (const c of childrenOf(n)) visit(c, s);
		};
		visit(root, space);
		return d.finish();
	}
	// ../core/dist/queries/mosaic.js
	function placedShown(layout, doc, env, id) {
		const n = layout.nodes[id];
		if (!n) return false;
		if (n.kind === "panel") {
			const i = doc.instances[n.instance];
			return !n.hidden && !!i && !i.migrationFailed && env.types.has(i.type);
		}
		if (n.kind === "tabs" && n.autoHide) {
			const r = layout.nodes[rootOf(layout, id) ?? ""];
			if (r?.kind === "root" && r.place.type === "edge") return false;
		}
		if (n.kind === "tabs" && n.role === "documents") return true;
		return childrenOf(n).some((c) => placedShown(layout, doc, env, c));
	}
	/** The groups of a mosaic that take a place: the ones with something to show. */
	function shownGroups(layout, doc, env, m) {
		return m.children.filter((c) => placedShown(layout, doc, env, c));
	}
	const finiteMax = (xs) => xs.length ? Math.min(...xs) : 1e400;
	function limitsOf(tiles, cons, mins, axis) {
		return mins.map((min, k) => {
			const own = cons.filter((_, i) => (axis === "inline" ? tiles[i]?.col : tiles[i]?.row) === k);
			const single = cons.filter((_, i) => axis === "inline" ? tiles[i]?.col === k && tiles[i]?.cols === 1 : tiles[i]?.row === k);
			const prefs = own.map((c) => c.preferred).filter((p) => p !== void 0);
			return {
				min,
				max: Math.max(min, finiteMax(single.map((c) => c.max))),
				priority: Math.max(0, ...own.map((c) => c.priority)),
				snap: own.some((c) => c.snap),
				preferred: prefs.length ? Math.max(...prefs) : void 0,
				visible: true
			};
		});
	}
	const total = (xs) => xs.reduce((a, b) => a + b, 0);
	/** `wide`: the last group over several columns, with the least it asks of them together. */
	function tracks(weights, limits, folded, space, wide) {
		const open = limits.map((c, i) => folded.includes(i) ? {
			...c,
			visible: false
		} : c);
		const used = weights.map((w, i) => folded.includes(i) ? 0 : w);
		if (space === void 0) return {
			sizes: used,
			folded,
			limits
		};
		const spanned = wide ? open.map((_, i) => i).filter((i) => i >= wide.from && open[i]?.visible) : [];
		const last = spanned[spanned.length - 1];
		const mins = open.map((c) => c.visible ? c.min : 0);
		const missing = wide && last !== void 0 ? Math.max(0, wide.min - total(spanned.map((i) => mins[i] ?? 0))) : 0;
		const room = Math.max(space, total(mins) + missing);
		const sum = total(used);
		const sizes = distribute(used.map((w, i) => {
			const c = open[i];
			return c.visible && sum > 0 ? Math.min(c.max, Math.max(c.min, w * room / sum)) : 0;
		}), open, room);
		if (!wide || last === void 0) return {
			sizes,
			folded,
			limits
		};
		const short = wide.min - total(spanned.map((i) => sizes[i] ?? 0));
		let out = sizes;
		if (short > 1e-6) {
			const grown = sizes.map((x, i) => i === last ? x + short : x);
			out = distribute(grown, open.map((c, i) => spanned.includes(i) ? {
				...c,
				min: grown[i],
				max: Math.max(c.max, grown[i])
			} : c), room);
		}
		const rest = total(spanned.filter((i) => i !== last).map((i) => out[i] ?? 0));
		return {
			sizes: out,
			folded,
			limits: limits.map((c, i) => {
				const min = i === last ? Math.max(c.min, wide.min - rest) : c.min;
				return min === c.min ? c : {
					...c,
					min,
					max: Math.max(min, c.max)
				};
			})
		};
	}
	/** A mosaic in a space, or by weights when the space is not known. `open`: as if nothing were collapsed. */
	function viewMosaic(layout, doc, env, m, space, open = false) {
		const groups = shownGroups(layout, doc, env, m);
		const inline = groups.map((g) => constraintOf(layout, doc, env, g, "inline"));
		const block = groups.map((g) => constraintOf(layout, doc, env, g, "block"));
		const least = groups.map((_, i) => ({
			inline: inline[i]?.min ?? 0,
			block: block[i]?.min ?? 0
		}));
		const columns = columnCount(m, least, space);
		const tiles = tilesOf(groups, columns);
		const rows = Math.max(1, Math.ceil(groups.length / columns));
		const fold = open ? void 0 : foldOf(m, columns, groups);
		const end = tiles[tiles.length - 1];
		const wide = end && end.cols > 1 ? {
			from: end.col,
			min: least[tiles.length - 1]?.inline ?? 0
		} : void 0;
		return {
			mosaic: m.id,
			space,
			tiles,
			inline: tracks(weightsOf(m.cols, columns), limitsOf(tiles, inline, leastOf(tiles, least, "inline", columns), "inline"), fold?.cols ?? [], space?.inline, wide),
			block: tracks(weightsOf(m.rows, rows), limitsOf(tiles, block, leastOf(tiles, least, "block", rows), "block"), fold?.rows ?? [], space?.block)
		};
	}
	/** A mosaic of the active layout, in its space as measured last. */
	function mosaicNow(state, env, id) {
		const layout = state.doc.layouts[state.view.layout];
		const m = layout?.nodes[id];
		return layout && m?.kind === "mosaic" ? viewMosaic(layout, state.doc, env, m, state.view.spaces[id]) : void 0;
	}
	/** Space of each mosaic under a root, for the root's space. */
	function mosaicSpaces(layout, doc, env, root, space) {
		const out = [];
		walkSpaces(layout, doc, env, root, space, (n, s) => {
			if (n.kind === "mosaic") out.push([n.id, s]);
		});
		return out;
	}
	/** True when a tile of a mosaic is out of sight: its row, or every column it takes, is collapsed. */
	function foldedTile(v, t) {
		return tileFolded(t, {
			cols: v.inline.folded,
			rows: v.block.folded
		});
	}
	/** True when a node is collapsed in its parent: in a split, or in a collapsed column or row of a mosaic. */
	function isFolded(state, env, id) {
		const layout = state.doc.layouts[state.view.layout];
		const p = layout?.nodes[layout.nodes[id]?.parent ?? ""];
		if (!layout || !p) return false;
		if (p.kind !== "mosaic") return foldedChild(layout, id);
		if (!p.folded) return false;
		const v = mosaicNow(state, env, p.id);
		const t = v?.tiles.find((x) => x.group === id);
		return !!v && !!t && foldedTile(v, t);
	}
	/** The nearest collapsed node from `id` up, itself included and through the hosts of the docks it is in: what hides it. Undefined when nothing does. */
	function foldedAt(state, env, id) {
		const layout = state.doc.layouts[state.view.layout];
		let n = layout?.nodes[id];
		let guard = 0;
		while (layout && n && guard++ < 1e3) {
			if (n.kind === "root") {
				n = n.place.type === "nested" ? holderOf(layout, n.place.host) : void 0;
				continue;
			}
			if (isFolded(state, env, n.id)) return n.id;
			n = layout.nodes[n.parent];
		}
	}
	// ../core/dist/queries/targets.js
	/** The sides of the dock where a panel can be kept. */
	const EDGE_SIDES = [
		"inline-start",
		"inline-end",
		"block-start",
		"block-end"
	];
	const AXES = ["inline", "block"];
	const SIDES$1 = ["start", "end"];
	/** Active layout of a state. */
	function activeLayout(state) {
		const l = state.doc.layouts[state.view.layout];
		if (!l) throw new Error(`tessellae: missing active layout ${state.view.layout}`);
		return l;
	}
	/** Instances being moved. */
	function movingInstances(layout, what) {
		if ("instance" in what) return [what.instance];
		const g = layout.nodes[what.group];
		if (g?.kind !== "tabs") return [];
		return g.children.flatMap((c) => {
			const p = layout.nodes[c];
			return p?.kind === "panel" ? [p.instance] : [];
		});
	}
	function typeOf(state, env, instance) {
		const i = state.doc.instances[instance];
		return i ? env.types.get(i.type) : void 0;
	}
	function presentationOfRoot(layout, env, root) {
		const r = root ? layout.nodes[root] : void 0;
		return r?.kind === "root" ? env.presentations.get(r.presentation) : void 0;
	}
	/** The first stack of a zone, in its own dock: the main one, or that of a nested root. */
	function zoneStack(layout, t) {
		return tabGroups(layout).find((g) => g.zone === t.zone && nestedIdOf(layout, g.id) === t.root);
	}
	/** The nested root a node is in, or undefined in the main dock. */
	function nestedIdOf(layout, id) {
		const r = dockRoot(layout, id);
		return r?.place.type === "nested" ? r.id : void 0;
	}
	/** The node a target is at, if it is in the tree already. */
	function targetNode(layout, t) {
		switch (t.kind) {
			case "group": return t.group;
			case "beside": return t.node;
			case "root": return t.root;
			case "cell": return t.grid;
			case "tile": return t.mosaic;
			case "zone": return zoneStack(layout, t)?.id;
			default: return;
		}
	}
	/** True if a dock lets things in and out: its presentation moves panels. */
	function dockMoves(env, root, what) {
		const p = root ? env.presentations.get(root.presentation) : void 0;
		return p?.commands ? p.commands("instance" in what ? "panel.move" : "group.move") : true;
	}
	/** Root and place kind a target lands in. */
	function landing(layout, t) {
		switch (t.kind) {
			case "float": return {
				root: void 0,
				place: "floating"
			};
			case "edge": return {
				root: void 0,
				place: "edge"
			};
			case "window": return {
				root: void 0,
				place: "window"
			};
			case "sheet": return {
				root: void 0,
				place: "sheet"
			};
			default: return landingOfNode(layout, targetNode(layout, t));
		}
	}
	function landingOfNode(layout, id) {
		if (!id) return {
			root: void 0,
			place: "main"
		};
		const root = rootOf(layout, id);
		const r = root ? layout.nodes[root] : void 0;
		if (r?.kind !== "root") return {
			root,
			place: "main"
		};
		const p = r.place.type;
		return {
			root,
			place: p === "main" ? "main" : p
		};
	}
	/** Places a target puts a panel in, to compare with a type's `containers`. */
	function wheres(layout, t) {
		const out = [];
		const l = landing(layout, t);
		if (l.place !== "main") out.push(l.place);
		const g = layout.nodes[targetNode(layout, t) ?? ""];
		if (l.place === "nested" && g) {
			const outer = outerRoot(layout, g.id)?.place.type;
			if (outer !== void 0 && outer !== "main" && outer !== "nested") out.push(outer);
		}
		out.push("tabs");
		if (t.kind === "group" || t.kind === "zone") {
			if (g?.kind === "tabs" && g.role === "documents") out.push("documents");
		}
		const chain = g ? [g.id, ...ancestors(layout, g.id)] : [];
		for (const a of chain) {
			const k = layout.nodes[a]?.kind;
			if (k === "sheet" && !out.includes("sheet")) out.push("sheet");
			if (k === "grid") out.push("grid");
		}
		return out;
	}
	/** True if moving would put a dock host inside its own nested dock. */
	function createsCycle(layout, moving, root) {
		let r = root;
		let guard = 0;
		while (r && guard++ < 100) {
			const node = layout.nodes[r];
			if (node?.kind !== "root" || node.place.type !== "nested") return false;
			if (moving.has(node.place.host)) return true;
			const host = panelNode(layout, node.place.host);
			r = host ? rootOf(layout, host.id) : void 0;
		}
		return false;
	}
	/** Instances already in the group, zone or window a target lands in, for affinity checks. */
	function neighbours(layout, t, landingRoot) {
		const instOf = (gid) => {
			const g = layout.nodes[gid];
			return g?.kind === "tabs" ? g.children.flatMap((c) => {
				const p = layout.nodes[c];
				return p?.kind === "panel" ? [p.instance] : [];
			}) : [];
		};
		const groupId = t.kind === "group" ? t.group : t.kind === "zone" ? zoneStack(layout, t)?.id : void 0;
		const group = groupId ? instOf(groupId) : [];
		let window = [];
		const r = landingRoot ? outerRoot(layout, landingRoot) : void 0;
		if (r && (r.place.type === "floating" || r.place.type === "window")) window = tabGroups(layout).filter((g) => outerRoot(layout, g.id)?.id === r.id).flatMap((g) => instOf(g.id));
		const zoneName = groupId ? layout.nodes[groupId]?.zone : void 0;
		const zone = zoneName !== void 0 && groupId !== void 0 ? tabGroups(layout).filter((g) => g.zone === zoneName && nestedIdOf(layout, g.id) === nestedIdOf(layout, groupId)).flatMap((g) => instOf(g.id)) : [];
		return {
			group,
			window,
			zone
		};
	}
	/**
	* The group that moves as it is, with its id, when something goes to a place
	* of the mosaic it is already in: the group, or that of a panel alone in it.
	*/
	function ownTile(layout, what, mosaic) {
		if ("panelType" in what) return void 0;
		const g = "group" in what ? layout.nodes[what.group] : groupOf(layout, what.instance);
		if (g?.kind !== "tabs" || g.parent !== mosaic) return void 0;
		return "group" in what || g.children.length === 1 ? g.id : void 0;
	}
	/** True if a group put at `index` of its mosaic is seen elsewhere than now. */
	function movesTile(state, env, layout, m, group, index) {
		const rest = m.children.filter((c) => c !== group);
		const next = [
			...rest.slice(0, index),
			group,
			...rest.slice(index)
		];
		const shown = new Set(shownGroups(layout, state.doc, env, m));
		const seen = (ids) => shown.has(group) ? ids.filter((c) => shown.has(c)) : ids;
		const now = seen(m.children);
		return seen(next).some((c, i) => c !== now[i]);
	}
	/** Whether one target is valid for what is moved. */
	function checkTarget(state, env, what, t, options = {}) {
		const layout = activeLayout(state);
		const fresh = "panelType" in what ? env.types.get(what.panelType) ?? null : void 0;
		if (fresh === null) return false;
		const ignoreLock = options.ignoreLock || fresh !== void 0;
		const mosaic = t.kind === "tile" ? layout.nodes[t.mosaic] : void 0;
		const firstTile = mosaic?.kind === "mosaic" && mosaic.children.length === 0;
		if (layout.locked && !(ignoreLock && (t.kind === "group" || t.kind === "zone" || t.kind === "root" || firstTile))) return false;
		if (fresh && t.kind === "group" && layout.nodes[t.group]?.locked) return false;
		const moving = "panelType" in what ? [] : movingInstances(layout, what);
		if (!fresh && moving.length === 0) return false;
		const movingSet = new Set(moving);
		const sourceGroup = "panelType" in what ? void 0 : "group" in what ? what.group : groupOf(layout, what.instance)?.id;
		switch (t.kind) {
			case "group": {
				const g = layout.nodes[t.group];
				if (g?.kind !== "tabs") return false;
				if ("group" in what && t.group === what.group) return false;
				if ("instance" in what && t.group === sourceGroup && !reorders(layout, g, what.instance, t.index)) return false;
				break;
			}
			case "beside": {
				const n = layout.nodes[t.node];
				if (!n || n.kind === "panel" || n.kind === "root") return false;
				if ("group" in what && (t.node === what.group || ancestors(layout, t.node).includes(what.group))) return false;
				if ("instance" in what && t.node === sourceGroup) {
					const g = layout.nodes[t.node];
					if (g?.kind === "tabs" && g.children.length <= 1) return false;
				}
				if (n.kind === "mosaic") {
					const own = ownTile(layout, what, n.id);
					if (!n.children.some((c) => c !== own)) return false;
				}
				break;
			}
			case "tile": {
				if (mosaic?.kind !== "mosaic" || !admits(presentationOfRoot(layout, env, rootOf(layout, t.mosaic)), "mosaic", "tabs")) return false;
				const own = ownTile(layout, what, mosaic.id);
				const others = mosaic.children.length - (own !== void 0 ? 1 : 0);
				if (t.index !== void 0 && (!Number.isInteger(t.index) || t.index < 0 || t.index > others)) return false;
				if (own !== void 0 && !movesTile(state, env, layout, mosaic, own, t.index ?? others)) return false;
				break;
			}
			case "zone": {
				const g = zoneStack(layout, t);
				if (!g) return false;
				if ("group" in what && g.id === what.group) return false;
				if ("instance" in what && g.id === sourceGroup) return false;
				break;
			}
			case "root": {
				const r = layout.nodes[t.root];
				if (r?.kind !== "root" || r.children.length > 0) return false;
				break;
			}
			case "cell": {
				const g = layout.nodes[t.grid];
				if (g?.kind !== "grid" || !admits(presentationOfRoot(layout, env, rootOf(layout, t.grid)), "grid", "tabs")) return false;
				if (sourceGroup !== void 0 && g.children.includes(sourceGroup)) {
					const own = layout.nodes[sourceGroup];
					if ("group" in what || own?.kind === "tabs" && own.children.length <= 1) return false;
				}
				break;
			}
		}
		const land = landing(layout, t);
		const pres = presentationOfRoot(layout, env, land.root ?? mainRoot(layout)?.id);
		if (t.kind === "float" && !pres?.floating) return false;
		if (t.kind === "edge" && !pres?.edges) return false;
		if (t.kind === "window" && !pres?.windows) return false;
		if (t.kind === "sheet" && !pres?.sheets) return false;
		const sourceAt = "panelType" in what ? void 0 : "group" in what ? what.group : panelNode(layout, what.instance)?.id;
		if (sourceAt !== void 0 && !("panelType" in what)) {
			const from = dockRoot(layout, sourceAt);
			const fromRules = presentationOfRoot(layout, env, from?.id);
			if (t.kind === "float" && !fromRules?.floating) return false;
			if (t.kind === "edge" && !fromRules?.edges) return false;
			if (t.kind === "window" && !fromRules?.windows) return false;
			if (t.kind === "sheet" && !fromRules?.sheets) return false;
			const to = land.root !== void 0 ? dockRoot(layout, land.root) : void 0;
			if (to && to.id !== from?.id && !options.ignoreFilter && !(dockMoves(env, from, what) && dockMoves(env, to, what))) return false;
		}
		if (land.root !== void 0 && hostChain(layout, land.root).some((h) => !typeOf(state, env, h))) return false;
		if (t.kind === "sheet" && "group" in what) {
			const r = layout.nodes[rootOf(layout, what.group) ?? ""];
			if (r?.kind === "root" && r.place.type === "sheet") return false;
		}
		if (t.kind === "beside") {
			const n = layout.nodes[t.node];
			const parent = n?.parent ? layout.nodes[n.parent] : void 0;
			if (!(parent?.kind === "split" && parent.axis === t.axis) && !admits(pres, parent?.kind ?? "root", "split")) return false;
			if (!admits(pres, "split", "tabs")) return false;
		}
		if (createsCycle(layout, movingSet, land.root)) return false;
		const places = wheres(layout, t);
		const near = neighbours(layout, t, land.root);
		const subjects = fresh ? [{
			inst: void 0,
			type: fresh
		}] : moving.map((inst) => ({
			inst,
			type: typeOf(state, env, inst)
		}));
		for (const { inst, type } of subjects) {
			if (type?.containers && !places.every((w) => type.containers?.includes(w))) return false;
			if ((t.kind === "float" || t.kind === "window") && !allows(type, "float")) return false;
			if (t.kind === "edge" && !allows(type, "edge")) return false;
			for (const other of near.group) {
				if (movingSet.has(other)) continue;
				if (!tagsShare(type?.tags?.group, typeOf(state, env, other)?.tags?.group)) return false;
			}
			for (const other of near.window) {
				if (movingSet.has(other)) continue;
				if (!tagsShare(type?.tags?.window, typeOf(state, env, other)?.tags?.window)) return false;
			}
			for (const other of near.zone) {
				if (movingSet.has(other)) continue;
				if (!tagsShare(type?.tags?.zone, typeOf(state, env, other)?.tags?.zone)) return false;
			}
			if (inst !== void 0 && type?.canMove && !type.canMove({
				state,
				instance: inst,
				target: t
			})) return false;
		}
		if (near.window.length) {
			const inside = new Set(moving.flatMap((i) => panelsInside(layout, i).map((p) => p.instance)));
			for (const i of inside) for (const other of near.window) {
				if (movingSet.has(other) || inside.has(other)) continue;
				if (!tagsShare(typeOf(state, env, i)?.tags?.window, typeOf(state, env, other)?.tags?.window)) return false;
			}
		}
		if (!options.ignoreFilter && pres?.filterTargets && !pres.filterTargets(state, what, [t]).length) return false;
		return true;
	}
	/**
	* Whether a placed panel is where its type's rules let it be: its containers,
	* floating and edge permissions, and the affinity tags of its group, window
	* and zone. Unknown types and panels not placed always fit. `canMove` is not
	* asked: it judges moves, not places (`diseno-ajustes.md`, R).
	*/
	function placeFits(state, env, instance) {
		const layout = activeLayout(state);
		const g = groupOf(layout, instance);
		const type = typeOf(state, env, instance);
		if (!g || !type) return true;
		const t = {
			kind: "group",
			group: g.id
		};
		const places = wheres(layout, t);
		if (type.containers && !places.every((w) => type.containers?.includes(w))) return false;
		const land = landing(layout, t);
		if ((land.place === "floating" || land.place === "window") && !allows(type, "float")) return false;
		if (land.place === "edge" && !allows(type, "edge")) return false;
		const near = neighbours(layout, t, land.root);
		for (const [scope, list] of [
			["group", near.group],
			["window", near.window],
			["zone", near.zone]
		]) for (const other of list) {
			if (other === instance) continue;
			if (!tagsShare(type.tags?.[scope], typeOf(state, env, other)?.tags?.[scope])) return false;
		}
		return true;
	}
	/**
	* A panel moved within its own group: `index` counts the other tabs. It must
	* change the order and keep pinned tabs first.
	*/
	function reorders(layout, g, instance, index) {
		if (index === void 0) return false;
		const p = panelNode(layout, instance);
		if (!p) return false;
		const rest = g.children.filter((c) => c !== p.id);
		if (index < 0 || index > rest.length || index === g.children.indexOf(p.id)) return false;
		const pinned = rest.filter((c) => layout.nodes[c]?.pinned).length;
		return p.pinned ? index <= pinned : index >= pinned;
	}
	/**
	* Valid targets for what is moved: used by the move menu, the keyboard drag and
	* the drop compass. Pointer drops accept only these.
	*/
	function targets(state, env, what) {
		const layout = activeLayout(state);
		if (layout.locked && !("panelType" in what)) return [];
		const out = [];
		const own = "instance" in what ? groupOf(layout, what.instance)?.id : void 0;
		const reachable = (id) => hostChain(layout, id).every((h) => panelNode(layout, h)?.hidden !== true);
		const groups = tabGroups(layout).filter((g) => reachable(g.id));
		for (const g of groups) {
			if (g.id !== own) out.push({
				kind: "group",
				group: g.id
			});
			else for (let i = 0; i < g.children.length; i++) out.push({
				kind: "group",
				group: g.id,
				index: i
			});
			for (const axis of AXES) for (const side of SIDES$1) out.push({
				kind: "beside",
				node: g.id,
				axis,
				side
			});
		}
		const zones = /* @__PURE__ */ new Set();
		for (const g of groups) {
			if (g.zone === void 0) continue;
			const root = nestedIdOf(layout, g.id);
			const key = `${root ?? ""}|${g.zone}`;
			if (zones.has(key)) continue;
			zones.add(key);
			out.push({
				kind: "zone",
				zone: g.zone,
				...root !== void 0 ? { root } : {}
			});
		}
		for (const r of rootsOf(layout)) {
			if (!reachable(r.id)) continue;
			const top = r.children[0];
			if (top === void 0) {
				if (r.place.type === "main" || r.place.type === "nested") out.push({
					kind: "root",
					root: r.id
				});
				continue;
			}
			if (layout.nodes[top]?.kind === "split" && (r.place.type === "main" || r.place.type === "nested")) for (const axis of AXES) for (const side of SIDES$1) out.push({
				kind: "beside",
				node: top,
				axis,
				side
			});
		}
		for (const n of Object.values(layout.nodes)) if (n.kind === "grid" && reachable(n.id)) out.push({
			kind: "cell",
			grid: n.id
		});
		for (const m of Object.values(layout.nodes)) {
			if (m.kind !== "mosaic" || !reachable(m.id)) continue;
			const self = ownTile(layout, what, m.id);
			const rest = m.children.filter((c) => c !== self);
			const shown = shownGroups(layout, state.doc, env, m);
			rest.forEach((c, index) => shown.includes(c) && out.push({
				kind: "tile",
				mosaic: m.id,
				index
			}));
			out.push({
				kind: "tile",
				mosaic: m.id
			});
			for (const axis of AXES) for (const side of SIDES$1) out.push({
				kind: "beside",
				node: m.id,
				axis,
				side
			});
		}
		out.push({ kind: "float" });
		for (const side of EDGE_SIDES) out.push({
			kind: "edge",
			side
		});
		out.push({ kind: "window" });
		out.push({ kind: "sheet" });
		return out.filter((t) => checkTarget(state, env, what, t));
	}
	// ../core/dist/model/board.js
	/** Least row height of a board, in CSS px, when the grid does not say. */
	const DEFAULT_ROW_HEIGHT = 80;
	/** The size a widget starts with on a board of so many columns. */
	function boardSize(hints, columns) {
		const maxCols = Math.max(1, Math.min(columns, hints?.maxCols ?? columns));
		const minCols = Math.max(1, Math.min(maxCols, hints?.minCols ?? 1));
		const maxRows = Math.max(1, hints?.maxRows ?? Number.POSITIVE_INFINITY);
		const minRows = Math.max(1, Math.min(maxRows, hints?.minRows ?? 1));
		const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
		return {
			cols: clamp(hints?.cols ?? 4, minCols, maxCols),
			rows: clamp(hints?.rows ?? 2, minRows, maxRows),
			minCols,
			minRows,
			maxCols,
			maxRows
		};
	}
	/** Whether two widgets of a board share a cell. */
	function overlaps(a, b) {
		return a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;
	}
	/** Cell indices in reading order: by row, then from start to end, then by index. */
	function readingIndices(cells) {
		return cells.map((_, i) => i).sort((a, b) => {
			const x = cells[a];
			const y = cells[b];
			return x.row - y.row || x.col - y.col || a - b;
		});
	}
	/** A cell inside the board's columns, whole numbers, at least 1 × 1. */
	function clampCell(c, columns) {
		const cols = Math.max(1, Math.min(columns, Math.round(c.cols)));
		const rows = Math.max(1, Math.round(c.rows));
		const col = Math.max(0, Math.min(columns - cols, Math.round(c.col)));
		const row = Math.max(0, Math.round(c.row));
		return col === c.col && row === c.row && cols === c.cols && rows === c.rows ? c : {
			col,
			row,
			cols,
			rows
		};
	}
	/**
	* Place `c` among `placed`: up as far as it can when compacting, then down past
	* anything it overlaps. `kept` (hidden widgets' cells) are never moved into,
	* but a widget already on one stays: only the user puts it there.
	*/
	function fit$1(c, placed, compact, kept) {
		let cur = c;
		if (compact) for (let r = 0; r < cur.row; r++) {
			const up = {
				...cur,
				row: r
			};
			if (!placed.some((p) => overlaps(up, p)) && !kept.some((p) => overlaps(up, p))) {
				cur = up;
				break;
			}
		}
		const at = (x) => placed.find((p) => overlaps(x, p)) ?? (x === c ? void 0 : kept.find((p) => overlaps(x, p)));
		let guard = 0;
		let hit = at(cur);
		while (hit && guard++ < 1e4) {
			cur = {
				...cur,
				row: hit.row + hit.rows
			};
			hit = at(cur);
		}
		return cur;
	}
	/**
	* Cells with nothing overlapping: `first` (if given) stays where it is asked to
	* be and the others, in reading order, go down past what they overlap
	* (mykl, 2026-12-12) or, with `compact`, rise while there is room.
	*/
	function settle(grid, first, hidden = NONE) {
		if (grid.compact === "flow") return flow(grid, first, hidden);
		const cells = grid.cells.map((c) => clampCell(c, grid.columns));
		const placed = [];
		const order = readingIndices(cells).filter((i) => i !== first && !hidden.has(i));
		if (first !== void 0 && cells[first]) placed.push(cells[first]);
		const kept = [...hidden].filter((i) => i !== first && cells[i]).map((i) => cells[i]);
		for (const i of order) {
			const next = fit$1(cells[i], placed, !!grid.compact, kept);
			cells[i] = next;
			placed.push(next);
		}
		return cells.map((c, i) => sameCell$1(c, grid.cells[i]) ? grid.cells[i] : c);
	}
	/**
	* `compact: 'flow'`: each widget rises to the one above it in its columns and
	* never past it, `first` included once the others made room, and hidden widgets
	* hold no room: those below them close up.
	*/
	function flow(grid, first, hidden) {
		let cells = grid.cells.map((c) => clampCell(c, grid.columns));
		const pass = (from, lead) => {
			const next = [...from];
			const done = lead !== void 0 && next[lead] ? [lead] : [];
			for (const i of readingIndices(from)) {
				if (i === lead || hidden.has(i)) continue;
				const c = from[i];
				const above = done.filter((k) => {
					const p = from[k];
					return p.col < c.col + c.cols && c.col < p.col + p.cols && p.row + p.rows <= c.row;
				});
				const bottom = (ks) => ks.reduce((m, k) => Math.max(m, next[k].row + next[k].rows), 0);
				let cur = {
					...c,
					row: bottom(above)
				};
				for (let hits = done.filter((k) => overlaps(cur, next[k])); hits.length; hits = done.filter((k) => overlaps(cur, next[k]))) cur = {
					...cur,
					row: bottom(hits)
				};
				next[i] = cur;
				done.push(i);
			}
			return next;
		};
		if (first !== void 0) cells = pass(cells, first);
		for (let guard = 0; guard < 1e3; guard++) {
			const next = pass(cells);
			const same = next.every((c, i) => sameCell$1(c, cells[i]));
			cells = next;
			if (same) break;
		}
		return cells.map((c, i) => sameCell$1(c, grid.cells[i]) ? grid.cells[i] : c);
	}
	/** Fewest rows a widget fitted to its content is drawn with, unless its cell has fewer. */
	const FIT_MIN_ROWS = 3;
	/**
	* The cells as drawn when some widgets take the height of their content: each
	* in `rows` gets those rows, never more than its cell, and on a compact board
	* the ones below close up. The layout keeps the cells it has.
	*/
	function fitCells(grid, rows, hidden = NONE) {
		const cells = grid.cells.map((c, i) => {
			const want = rows.get(i);
			if (want === void 0 || hidden.has(i)) return c;
			const n = Math.min(c.rows, Math.max(3, Math.ceil(want)));
			return n === c.rows ? c : {
				...c,
				rows: n
			};
		});
		if (cells.every((c, i) => c === grid.cells[i])) return grid.cells;
		return grid.compact ? settle({
			cells,
			columns: grid.columns,
			compact: "flow"
		}, void 0, hidden) : cells;
	}
	/**
	* The cells of a board drawn in two columns, for a page too narrow for all of
	* them: in reading order, a widget wider than half the board takes both, and the
	* others go in pairs, both as tall as the taller; one left alone takes both.
	* The layout keeps the cells it has.
	*/
	function pairCells(grid, hidden = NONE) {
		const out = [...grid.cells];
		const order = readingIndices(grid.cells).filter((i) => !hidden.has(i));
		const wide = (i) => grid.cells[i].cols > grid.columns / 2;
		let row = 0;
		for (let k = 0; k < order.length; k++) {
			const a = order[k];
			const b = order[k + 1];
			const { rows } = grid.cells[a];
			if (b === void 0 || wide(a) || wide(b)) {
				out[a] = {
					col: 0,
					row,
					cols: 2,
					rows
				};
				row += rows;
				continue;
			}
			const tall = Math.max(rows, grid.cells[b].rows);
			out[a] = {
				col: 0,
				row,
				cols: 1,
				rows: tall
			};
			out[b] = {
				col: 1,
				row,
				cols: 1,
				rows: tall
			};
			row += tall;
			k++;
		}
		return out;
	}
	function sameCell$1(a, b) {
		return !!b && a.col === b.col && a.row === b.row && a.cols === b.cols && a.rows === b.rows;
	}
	const NONE = /* @__PURE__ */ new Set();
	/** True if `settle` would change nothing. */
	function settled(grid, hidden = NONE) {
		return settle(grid, void 0, hidden).every((c, i) => c === grid.cells[i]);
	}
	/**
	* Indices of the widgets with every panel hidden, from a node lookup: their
	* cells are remembered and take no room (`diseno-presentaciones.md`, 8, 6).
	*/
	function hiddenWidgets(grid, get) {
		const out = /* @__PURE__ */ new Set();
		grid.children.forEach((id, k) => {
			const g = get(id);
			if (g?.kind !== "tabs" || !g.children?.length) return;
			if (g.children.every((p) => get(p)?.hidden === true)) out.add(k);
		});
		return out;
	}
	/**
	* A layout with every grid's cells settled: on load and from factory layouts,
	* before the checks (`diseno-presentaciones.md`, 8, hueco 23). Same layout if
	* nothing moves.
	*/
	function settleGrids(layout) {
		let nodes;
		for (const [id, n] of Object.entries(layout.nodes)) {
			const g = n;
			if (g.kind !== "grid" || !Array.isArray(g.cells) || !Array.isArray(g.children) || typeof g.columns !== "number") continue;
			const grid = g;
			const hidden = hiddenWidgets(grid, (k) => layout.nodes[k]);
			if (settled(grid, hidden)) continue;
			nodes ??= { ...layout.nodes };
			nodes[id] = {
				...grid,
				cells: settle(grid, void 0, hidden)
			};
		}
		return nodes ? {
			...layout,
			nodes
		} : layout;
	}
	/** First spot where a `cols` × `rows` widget fits, top to bottom and start to end; below everything if none. */
	function firstFree(grid, cols, rows) {
		const w = Math.max(1, Math.min(grid.columns, cols));
		const h = Math.max(1, rows);
		const bottom = grid.cells.reduce((m, c) => Math.max(m, c.row + c.rows), 0);
		for (let row = 0; row <= bottom; row++) for (let col = 0; col + w <= grid.columns; col++) {
			const c = {
				col,
				row,
				cols: w,
				rows: h
			};
			if (!grid.cells.some((x) => overlaps(c, x))) return c;
		}
		return {
			col: 0,
			row: bottom,
			cols: w,
			rows: h
		};
	}
	// ../core/dist/queries/view.js
	/** True if an instance's type is registered and its state migrated. */
	function isKnown(state, env, instance) {
		const i = state.doc.instances[instance];
		return !!i && !i.migrationFailed && env.types.has(i.type);
	}
	/** True if a node has at least one panel that is not hidden and is known. */
	function hasShown(state, env, layout, id) {
		const n = layout.nodes[id];
		if (!n) return false;
		if (n.kind === "panel") return !n.hidden && isKnown(state, env, n.instance);
		if (n.kind === "tabs" && n.role === "documents") return true;
		return childrenOf(n).some((c) => hasShown(state, env, layout, c));
	}
	const coversCache = /* @__PURE__ */ new WeakMap();
	/** A group with the holders of the hosts above it, from the inside out, each with its root. */
	function pathOf(layout, group) {
		const out = [];
		const add = (node) => {
			const root = rootOf(layout, node);
			if (root !== void 0) out.push({
				root,
				node
			});
		};
		add(group);
		for (const host of hostChain(layout, group)) {
			const h = holderOf(layout, host);
			if (h) add(h.id);
		}
		return out;
	}
	/**
	* Each dock has its own maximized group (`diseno-presentaciones.md`, 10, 11).
	* Focus mode works like maximizing the active group in the whole main dock
	* (`spec-dom.md`, 4): its hosts fill their docks too. A group maximized
	* elsewhere in those docks wins over the active one.
	*/
	function covers(state) {
		let c = coversCache.get(state);
		if (c) return c;
		const layout = activeLayout(state);
		const byRoot = /* @__PURE__ */ new Map();
		let over;
		const floating = (root) => {
			const r = layout.nodes[root ?? ""];
			if (r?.kind === "root" && r.place.type === "floating") over = r.id;
		};
		if (layout.maximized !== void 0 && layout.nodes[layout.maximized]) {
			const root = rootOf(layout, layout.maximized);
			if (root !== void 0) byRoot.set(root, layout.maximized);
			floating(root);
		}
		for (const r of rootsOf(layout)) if (r.place.type === "nested" && r.maximized !== void 0 && layout.nodes[r.maximized]) byRoot.set(r.id, r.maximized);
		const hosts = /* @__PURE__ */ new Set();
		const active = state.view.activeGroup;
		if (layout.focusMode && active && layout.nodes[active]?.kind === "tabs") {
			let path = pathOf(layout, active);
			const main = layout.maximized;
			if (main !== void 0 && layout.nodes[main] && !path.some((p) => p.node === main)) path = pathOf(layout, main);
			for (const p of [...path].reverse()) {
				const max = byRoot.get(p.root);
				if (max === void 0 || max === p.node) continue;
				path = pathOf(layout, max);
				break;
			}
			for (const p of path) byRoot.set(p.root, p.node);
			for (const h of hostChain(layout, path[0]?.node ?? active)) hosts.add(h);
			floating(path[path.length - 1]?.root);
		}
		c = {
			byRoot,
			over,
			hosts
		};
		coversCache.set(state, c);
		return c;
	}
	/** The group (in focus mode, also the accordion) that fills a root and covers the rest of it, if any. */
	function coverOf(state, root) {
		return covers(state).byRoot.get(root);
	}
	/** In focus mode, true for a host between the group that fills the dock and the main dock: only its nested dock shows. */
	function isPassage(state, host) {
		return covers(state).hosts.has(host);
	}
	/**
	* True when a node is behind a group that fills a dock: another of its root,
	* or of any dock its host is in; from a floating window, every other root too
	* (`diseno-presentaciones.md`, 5, 9), except separate windows, which are other
	* windows of the system (`diseno-presentaciones.md`, 6, hueco 2).
	*/
	function isCovered(state, id) {
		const layout = activeLayout(state);
		const { byRoot, over, hosts } = covers(state);
		let at = id;
		for (let guard = 0; guard < 1e3; guard++) {
			const root = rootOf(layout, at);
			const r = layout.nodes[root ?? ""];
			if (r?.kind !== "root") return false;
			const cover = byRoot.get(r.id);
			if (at !== r.id && cover !== void 0 && cover !== at) return true;
			if (r.place.type !== "nested") return over !== void 0 && over !== r.id && r.place.type !== "window";
			const host = r.place.host;
			const holder = holderOf(layout, host);
			if (!holder) return false;
			if (hosts.size > 0 && holder.kind === "stack" && byRoot.get(rootOf(layout, holder.id) ?? "") === holder.id && !hosts.has(host)) return true;
			at = holder.id;
		}
		return false;
	}
	/** True when a host's panel is on screen: placed, not hidden, known, the active tab or an open section, in a holder on screen. */
	function hostOnScreen(state, env, host) {
		const layout = activeLayout(state);
		const p = panelNode(layout, host);
		const h = holderOf(layout, host);
		if (!p || p.hidden || !h || !isKnown(state, env, host)) return false;
		if (h.kind === "tabs" ? layout.active[h.id] !== host : !h.expanded[h.children.indexOf(p.id)]) return false;
		return onScreen(state, env, h.id);
	}
	/**
	* True when a container's place is on screen: not covered, not collapsed, not
	* in a closed sheet or an unpeeked edge, and with every host above it on
	* screen. Whether it has something to show is another matter.
	*/
	function onScreen(state, env, id) {
		const layout = activeLayout(state);
		if (!layout.nodes[id] || isCovered(state, id)) return false;
		let n = layout.nodes[id];
		let root;
		for (let guard = 0; n && guard < 1e4; guard++) {
			if (n.kind === "root") {
				root = n;
				break;
			}
			if (n.kind === "sheet" && n.height === "closed") return false;
			if (n.kind === "tabs" && n.autoHide && state.view.peek !== n.id) {
				const r = layout.nodes[rootOf(layout, n.id) ?? ""];
				if (r?.kind === "root" && r.place.type === "edge") return false;
			}
			if (isFolded(state, env, n.id)) return false;
			n = layout.nodes[n.parent];
		}
		if (!root) return false;
		return root.place.type !== "nested" || hostOnScreen(state, env, root.place.host);
	}
	/**
	* The active group after a change: one inside a nested dock whose host went out
	* of sight, closed or got covered passes to the nearest host group still on
	* screen (`diseno-presentaciones.md`, 10, hueco 50). `before`: the state the
	* change started from, for a group that is gone.
	*/
	function settleActive(state, env, before = state) {
		const g = state.view.activeGroup;
		const layout = state.doc.layouts[state.view.layout];
		if (g === null || !layout) return state;
		const here = !!layout.nodes[g];
		const was = before.doc.layouts[before.view.layout];
		const source = here ? layout : was?.id === layout.id && was.nodes[g] ? was : void 0;
		if (!source) return state;
		const chain = hostChain(source, g);
		if (!chain.length || here && hostOnScreen(state, env, chain[0])) return state;
		let last;
		for (const host of chain) {
			const h = holderOf(layout, host) ?? holderOf(source, host);
			if (h?.kind !== "tabs" || layout.nodes[h.id]?.kind !== "tabs") continue;
			last = h.id;
			if (onScreen(state, env, h.id)) break;
		}
		return {
			...state,
			view: {
				...state.view,
				activeGroup: last ?? null
			}
		};
	}
	/**
	* Instances on screen now: placed, not hidden, known, the active tab of their
	* group (or an expanded stack entry, or a grid widget), in a shown root, not
	* behind a maximized group or one in focus mode, not in a closed sheet, an
	* unpeeked edge or a collapsed part of a split. Inside a nested dock, only
	* while its host is one of them.
	*/
	function visiblePanels(state, env) {
		const layout = activeLayout(state);
		const out = /* @__PURE__ */ new Set();
		const visit = (id, root) => {
			const n = layout.nodes[id];
			if (!n) return;
			if (n.kind === "root" && isCovered(state, n.id)) return;
			switch (n.kind) {
				case "tabs": {
					if (isCovered(state, n.id)) return;
					if (root.place.type === "edge" && n.autoHide && state.view.peek !== n.id) return;
					const act = layout.active[n.id];
					if (act === void 0 || !isKnown(state, env, act)) return;
					const p = panelNode(layout, act);
					if (p && !p.hidden) out.add(act);
					return;
				}
				case "stack": {
					if (isCovered(state, n.id)) return;
					const filled = coverOf(state, root.id) === n.id;
					n.children.forEach((c, i) => {
						const p = layout.nodes[c];
						if (p?.kind !== "panel" || filled && !isPassage(state, p.instance)) return;
						if (n.expanded[i] && !p.hidden && isKnown(state, env, p.instance)) out.add(p.instance);
					});
					return;
				}
				case "sheet": if (n.height === "closed") return;
			}
			for (const c of childrenOf(n)) if (!isFolded(state, env, c)) visit(c, root);
		};
		const roots = rootsOf(layout);
		for (const r of roots) if (r.place.type !== "nested") visit(r.id, r);
		const left = new Set(roots.filter((r) => r.place.type === "nested"));
		for (let added = true; added;) {
			added = false;
			for (const r of left) {
				if (r.place.type !== "nested" || !out.has(r.place.host)) continue;
				left.delete(r);
				visit(r.id, r);
				added = true;
			}
		}
		return [...out];
	}
	const ROOT_ORDER$1 = [
		"edge:block-start",
		"edge:inline-start",
		"main",
		"sheet",
		"edge:inline-end",
		"edge:block-end",
		"floating",
		"window"
	];
	function rootRank(r) {
		const p = r.place;
		const key = p.type === "edge" ? `edge:${p.side}` : p.type;
		return [ROOT_ORDER$1.indexOf(key), p.type === "floating" ? p.z : 0];
	}
	/**
	* Tab groups in document order across all roots and levels, skipping groups
	* with nothing shown (the documents zone always counts) and groups behind a
	* maximized one or one in focus mode. The groups of a nested dock follow the
	* group, section or widget of its host, while the host is on screen. F6 walks
	* this list.
	*/
	function readingOrder(state, env) {
		const layout = activeLayout(state);
		const roots = rootsOf(layout);
		const nestedByHost = /* @__PURE__ */ new Map();
		for (const r of roots) if (r.place.type === "nested" && !nestedByHost.has(r.place.host)) nestedByHost.set(r.place.host, r);
		const out = [];
		const entered = /* @__PURE__ */ new Set();
		const into = (host) => {
			const nested = nestedByHost.get(host);
			if (!nested || entered.has(host) || !hostOnScreen(state, env, host)) return;
			entered.add(host);
			visit(nested.id);
		};
		const visit = (id) => {
			const n = layout.nodes[id];
			if (!n) return;
			if (n.kind === "sheet" && n.height === "closed") return;
			if (n.kind === "tabs") {
				if (n.autoHide && state.view.peek !== n.id || isCovered(state, n.id)) return;
				if (hasShown(state, env, layout, n.id)) out.push({
					group: n.id,
					level: levelOf(layout, n.id)
				});
				const act = layout.active[n.id];
				if (act !== void 0) into(act);
				return;
			}
			if (n.kind === "stack") {
				for (const c of n.children) {
					const p = layout.nodes[c];
					if (p?.kind === "panel") into(p.instance);
				}
				return;
			}
			if (n.kind === "grid") for (const k of readingIndices(n.cells)) visit(n.children[k]);
			else for (const c of childrenOf(n)) if (!isFolded(state, env, c)) visit(c);
		};
		const outer = roots.filter((r) => r.place.type !== "nested");
		outer.sort((a, b) => {
			const [ra, za] = rootRank(a);
			const [rb, zb] = rootRank(b);
			return ra - rb || za - zb;
		});
		for (const r of outer) visit(r.id);
		return out;
	}
	function shownChild(state, env, layout, n, from) {
		const kids = childrenOf(n).filter((c) => hasShown(state, env, layout, c) && !isFolded(state, env, c));
		return from === "first" ? kids[0] : kids[kids.length - 1];
	}
	/**
	* Nearest tab group from `group` in a logical direction, computed from the
	* model without measuring: up to the first split on that axis with a shown
	* sibling on that side, then down to the closest group. At the edge of a
	* nested dock it goes on from the group of its host; it never lands inside
	* one (`diseno-presentaciones.md`, 10, 8).
	*/
	function neighbor(state, env, group, axis, side) {
		const layout = activeLayout(state);
		let cur = layout.nodes[group];
		let guard = 0;
		while (cur && guard++ < 1e3) {
			if (cur.kind === "root") {
				if (cur.place.type !== "nested") return null;
				cur = holderOf(layout, cur.place.host);
				continue;
			}
			const parent = layout.nodes[cur.parent];
			if (!parent) return null;
			if (parent.kind === "grid") {
				const near = gridNeighbor(state, env, layout, parent, cur.id, axis, side);
				if (near) return descend(state, env, layout, near, axis, side);
			}
			if (parent.kind === "mosaic") {
				const from = cur.id;
				const v = mosaicNow(state, env, parent.id);
				const t = v?.tiles.find((x) => x.group === from);
				const near = v && t && nextTile(v.tiles, t, axis, side, (x) => !foldedTile(v, x));
				if (near) return descend(state, env, layout, near.group, axis, side);
			}
			if (parent.kind === "split" && parent.axis === axis) {
				const i = parent.children.indexOf(cur.id);
				const step = side === "end" ? 1 : -1;
				for (let k = i + step; k >= 0 && k < parent.children.length; k += step) {
					const sib = parent.children[k];
					if (hasShown(state, env, layout, sib) && !isFolded(state, env, sib)) return descend(state, env, layout, sib, axis, side);
				}
			}
			cur = parent;
		}
		return null;
	}
	/**
	* On a board, by the cells: the closest shown widget on that side that
	* overlaps it on the other axis; ties go to the one nearest the start
	* (`diseno-presentaciones.md`, 8, 5).
	*/
	function gridNeighbor(state, env, layout, grid, from, axis, side) {
		const i = grid.children.indexOf(from);
		const a = grid.cells[i];
		if (!a) return void 0;
		let best;
		grid.children.forEach((id, k) => {
			const b = grid.cells[k];
			if (k === i || !b || !hasShown(state, env, layout, id)) return;
			const inline = axis === "inline";
			const [aStart, aLen, bStart, bLen] = inline ? [
				a.col,
				a.cols,
				b.col,
				b.cols
			] : [
				a.row,
				a.rows,
				b.row,
				b.rows
			];
			const [aCross, aCrossLen, bCross, bCrossLen] = inline ? [
				a.row,
				a.rows,
				b.row,
				b.rows
			] : [
				a.col,
				a.cols,
				b.col,
				b.cols
			];
			if (!(aCross < bCross + bCrossLen && bCross < aCross + aCrossLen)) return;
			const gap = side === "end" ? bStart - (aStart + aLen) : aStart - (bStart + bLen);
			if (gap < 0) return;
			const off = bCross;
			if (!best || gap < best.gap || gap === best.gap && off < best.off) best = {
				id,
				gap,
				off
			};
		});
		return best?.id;
	}
	function descend(state, env, layout, id, axis, side) {
		let n = layout.nodes[id];
		let guard = 0;
		while (n && n.kind !== "tabs" && guard++ < 1e3) {
			const pick = n.kind === "split" && n.axis === axis && side === "start" ? "last" : "first";
			const v = n.kind === "mosaic" ? mosaicNow(state, env, n.id) : void 0;
			const next = v ? entryTile(v.tiles, axis, side, (t) => !foldedTile(v, t))?.group : shownChild(state, env, layout, n, pick);
			n = next ? layout.nodes[next] : void 0;
		}
		return n?.kind === "tabs" ? n.id : null;
	}
	// ../core/dist/checks.js
	/** The last node going up from one; stops at what is missing or repeated. */
	function topOf(layout, id) {
		let at = id;
		for (let guard = 0; guard < 1e4; guard++) {
			const up = layout.nodes[at]?.parent;
			if (up === null || up === void 0) return at;
			at = up;
		}
		return at;
	}
	const within = (layout, id, root) => topOf(layout, id) === root;
	/**
	* Checks that hold in any presentation: no orphans or cycles, each panel once,
	* each node only with the children its kind admits. Returns the problems found.
	*/
	function checkLayout(layout) {
		const problems = [];
		const seen = /* @__PURE__ */ new Set();
		const instances = /* @__PURE__ */ new Set();
		const visit = (id, expectedParent, path) => {
			const n = layout.nodes[id];
			if (!n) {
				problems.push(`missing node ${id}`);
				return;
			}
			if (path.has(id)) {
				problems.push(`cycle at ${id}`);
				return;
			}
			if (seen.has(id)) {
				problems.push(`node ${id} reached twice`);
				return;
			}
			seen.add(id);
			if (n.parent !== expectedParent) problems.push(`node ${id} has parent ${n.parent}, expected ${expectedParent}`);
			if (n.kind === "panel") {
				if (instances.has(n.instance)) problems.push(`instance ${n.instance} placed twice`);
				instances.add(n.instance);
				return;
			}
			if (n.kind === "root" && n.children.length > 1) problems.push(`root ${id} has ${n.children.length} children`);
			if (n.kind === "split") {
				if (n.sizes.length !== n.children.length) problems.push(`split ${id} sizes do not match children`);
				if (n.saved && n.saved.length !== n.children.length) problems.push(`split ${id} saved sizes do not match children`);
				if (n.sizes.some((s) => !Number.isFinite(s) || s < 0)) problems.push(`split ${id} has an invalid size`);
			}
			if (n.kind === "grid" && n.cells.length !== n.children.length) problems.push(`grid ${id} cells do not match children`);
			if (n.kind === "grid") {
				const hidden = hiddenWidgets(n, (k) => layout.nodes[k]);
				n.cells.forEach((a, i) => {
					if (a.col < 0 || a.row < 0 || a.cols < 1 || a.rows < 1 || a.col + a.cols > n.columns) problems.push(`grid ${id} cell ${i} is out of the board`);
					n.cells.slice(i + 1).forEach((b, k) => !hidden.has(i) && !hidden.has(i + k + 1) && overlaps(a, b) && problems.push(`grid ${id} cells ${i} and ${i + k + 1} overlap`));
				});
			}
			if (n.kind === "mosaic" && normalMosaic(n, (g) => hiddenGroup(g, (k) => layout.nodes[k])) !== n) problems.push(`mosaic ${id} has invalid columns, weights or collapsed parts`);
			if (n.kind === "stack" && n.expanded.length !== n.children.length) problems.push(`stack ${id} flags do not match children`);
			const next = new Set(path).add(id);
			for (const c of childrenOf(n)) {
				const child = layout.nodes[c];
				if (child && !baseAdmits(n.kind, child.kind)) problems.push(`${n.kind} ${id} cannot hold ${child.kind} ${c}`);
				if (n.kind === "root" && child && child.kind === "sheet" !== (n.place.type === "sheet")) problems.push(`root ${id} (${n.place.type}) cannot hold ${child.kind} ${c}`);
				visit(c, id, next);
			}
		};
		for (const r of layout.roots) {
			if (layout.nodes[r]?.kind !== "root") problems.push(`root ${r} is not a root node`);
			visit(r, null, /* @__PURE__ */ new Set());
		}
		for (const id of Object.keys(layout.nodes)) if (!seen.has(id)) problems.push(`orphan node ${id}`);
		const docks = /* @__PURE__ */ new Map();
		for (const r of layout.roots) {
			const n = layout.nodes[r];
			if (n?.kind !== "root") continue;
			const main = n.maximized;
			if (main !== void 0 && (n.place.type !== "nested" || layout.nodes[main]?.kind !== "tabs" || !within(layout, main, r))) problems.push(`root ${r} has an invalid maximized group`);
			if (n.place.type !== "nested") continue;
			if (docks.has(n.place.host)) problems.push(`instance ${n.place.host} hosts two docks`);
			else docks.set(n.place.host, r);
			if (!instances.has(n.place.host)) problems.push(`the host ${n.place.host} of root ${r} is not placed`);
		}
		for (const host of docks.keys()) {
			const path = /* @__PURE__ */ new Set();
			for (let at = host; at !== void 0;) {
				if (path.has(at)) {
					problems.push(`the dock of ${host} is inside itself`);
					break;
				}
				path.add(at);
				const p = Object.values(layout.nodes).find((n) => n.kind === "panel" && n.instance === at);
				const root = p ? layout.nodes[topOf(layout, p.id)] : void 0;
				at = root?.kind === "root" && root.place.type === "nested" ? root.place.host : void 0;
			}
		}
		for (const [g, inst] of Object.entries(layout.active)) {
			const grp = layout.nodes[g];
			if (grp?.kind !== "tabs") {
				problems.push(`active entry for non-group ${g}`);
				continue;
			}
			if (!grp.children.some((c) => {
				const p = layout.nodes[c];
				return p?.kind === "panel" && p.instance === inst;
			})) problems.push(`active ${inst} is not in group ${g}`);
		}
		if (!layout.roots.some((r) => {
			const n = layout.nodes[r];
			return n?.kind === "root" && n.place.type === "main";
		})) problems.push("no main root");
		return problems;
	}
	/** Checks for a whole document: every layout, and every placed instance known. */
	function checkDocument(doc) {
		const problems = [];
		for (const [id, layout] of Object.entries(doc.layouts)) {
			if (layout.id !== id) problems.push(`layout key ${id} holds layout ${layout.id}`);
			for (const p of checkLayout(layout)) problems.push(`${id}: ${p}`);
			for (const n of Object.values(layout.nodes)) if (n.kind === "panel" && !Object.hasOwn(doc.instances, n.instance)) problems.push(`${id}: unknown instance ${n.instance}`);
		}
		for (const [w, l] of Object.entries(doc.byWidth)) if (!Object.hasOwn(doc.layouts, l)) problems.push(`width ${w} points to missing layout ${l}`);
		for (const l of doc.order) if (!Object.hasOwn(doc.layouts, l)) problems.push(`order lists missing layout ${l}`);
		if (Object.keys(doc.layouts).length === 0) problems.push("no layouts");
		return problems;
	}
	// ../core/dist/model/closed.js
	/** A root and every node under it. */
	function subtree(layout, root) {
		const out = {};
		const visit = (id) => {
			const n = layout.nodes[id];
			if (!n || id in out) return;
			out[id] = n;
			for (const c of childrenOf(n)) visit(c);
		};
		visit(root);
		return out;
	}
	/** The panels of a closed window, in reading order. */
	function closedInstances(rec) {
		const out = [];
		const visit = (id) => {
			const n = rec.nodes[id];
			if (!n) return;
			if (n.kind === "panel") out.push(n.instance);
			else for (const c of childrenOf(n)) visit(c);
		};
		visit(rec.root);
		return out;
	}
	/** The shape a stored record must have; anything else is dropped at load. */
	function isClosedWindow(x) {
		if (typeof x !== "object" || x === null) return false;
		const r = x;
		if (typeof r.root !== "string" || typeof r.into !== "string" || typeof r.nodes !== "object" || r.nodes === null) return false;
		const nodes = r.nodes;
		for (const [id, n] of Object.entries(nodes)) {
			if (typeof n !== "object" || n === null || n.id !== id) return false;
			const kids = n.children;
			if (kids !== void 0 && (!Array.isArray(kids) || kids.some((k) => typeof k !== "string" || !(k in nodes)))) return false;
		}
		const root = nodes[r.root];
		if (root?.kind !== "root" || root.place.type !== "floating") return false;
		return checkLayout({
			id: "",
			nodes,
			roots: [r.root],
			active: {}
		}).every((p) => p === "no main root");
	}
	/**
	* Whether «Reopen» still applies: its root is not in the layout, and every one
	* of its panels is still in the root it went back to. Moved elsewhere or
	* closed, the user chose another place for it.
	*/
	function closedHolds(layout, rec) {
		if (layout.nodes[rec.root]) return false;
		const insts = closedInstances(rec);
		if (insts.length === 0) return false;
		return insts.every((i) => {
			const p = panelNode(layout, i);
			return !!p && outerRoot(layout, p.id)?.id === rec.into;
		});
	}
	/** The layout without the records that no longer hold. */
	function dropStaleClosed(layout) {
		const closed = layout.closed;
		if (!closed) return layout;
		const kept = closed.filter((r) => closedHolds(layout, r));
		if (kept.length === closed.length) return layout;
		const { closed: _c, ...rest } = layout;
		return kept.length ? {
			...rest,
			closed: kept
		} : rest;
	}
	// ../core/dist/cleanup.js
	/**
	* Pure cleanup run at the end of every command:
	* - empty containers go, except the documents zone and the main and nested roots
	* - a split with one child collapses into it; nested splits on the same axis flatten
	* - floating, window and edge roots without content go; nested roots whose host is gone go
	* - pinned tabs first; tab groups and active tabs kept consistent
	* - closed windows whose panels moved elsewhere or closed are not reopened
	* Presentations may add a pass that only hardens these rules.
	*/
	function cleanup(layout, env) {
		const d = new Draft(layout);
		for (let pass = 0; pass < 50; pass++) {
			const swept = sweepUnreachable(d);
			if (!cleanupPass(d) && !swept) break;
		}
		for (const r of d.roots) {
			const root = d.get(r);
			if (root?.kind !== "root") continue;
			env.presentations.get(root.presentation)?.cleanup?.(d, r);
		}
		syncGroups(d);
		for (const r of d.roots) {
			const root = d.get(r);
			if (root?.kind !== "root" || root.maximized === void 0) continue;
			if (root.place.type === "nested" && d.get(root.maximized)?.kind === "tabs" && nestedDockIn(d, root.maximized) === r) continue;
			const { maximized: _gone, ...rest } = root;
			d.set(rest);
		}
		let maximized = layout.maximized;
		if (maximized !== void 0 && (d.get(maximized)?.kind !== "tabs" || nestedDockIn(d, maximized) !== void 0)) maximized = void 0;
		const out = dropStaleClosed(d.finish());
		if (maximized === layout.maximized) return out;
		const { maximized: _drop, ...rest } = out;
		return maximized === void 0 ? rest : {
			...rest,
			maximized
		};
	}
	function cleanupPass(d) {
		let changed = false;
		for (const id of d.ids()) {
			const n = d.get(id);
			if (!n) continue;
			switch (n.kind) {
				case "root": {
					const place = n.place;
					const t = place.type;
					if (place.type === "nested") {
						const hostPresent = d.all().some((x) => x.kind === "panel" && x.instance === place.host);
						const first = d.roots.find((r) => {
							const x = d.get(r);
							return x?.kind === "root" && x.place.type === "nested" && x.place.host === place.host;
						});
						if (!hostPresent || first !== void 0 && first !== id) {
							d.dropSubtree(id);
							changed = true;
						}
					} else if (t !== "main" && n.children.length === 0) {
						d.remove(id);
						changed = true;
					}
					break;
				}
				case "tabs":
					if (n.children.length === 0 && n.role !== "documents" && !lastOfZone(d, n)) {
						removeFromParent(d, id);
						changed = true;
					}
					break;
				case "grid": {
					const parent = n.parent !== null ? d.get(n.parent) : void 0;
					if (n.children.length === 0 && parent?.kind !== "root") {
						removeFromParent(d, id);
						changed = true;
					} else if (!settled(n, hiddenWidgets(n, (k) => d.get(k)))) {
						d.set({
							...n,
							cells: settle(n, void 0, hiddenWidgets(n, (k) => d.get(k)))
						});
						changed = true;
					}
					break;
				}
				case "mosaic": {
					const parent = n.parent !== null ? d.get(n.parent) : void 0;
					const fixed = normalMosaic(n, (g) => hiddenGroup(g, (k) => d.get(k)));
					if (n.children.length === 0 && !(parent?.kind === "root" && (parent.place.type === "main" || parent.place.type === "nested"))) {
						removeFromParent(d, id);
						changed = true;
					} else if (fixed !== n) {
						d.set(fixed);
						changed = true;
					}
					break;
				}
				case "stack":
				case "sheet":
					if (n.children.length === 0) {
						removeFromParent(d, id);
						changed = true;
					}
					break;
				case "split": if (n.children.length === 0) {
					removeFromParent(d, id);
					changed = true;
				} else if (n.children.length === 1) {
					const only = d.need(n.children[0]);
					d.replace(id, only);
					d.remove(id);
					changed = true;
				} else if (flatten$1(d, n)) changed = true;
			}
		}
		return changed;
	}
	/** The only stack left with its zone name in its dock. */
	function lastOfZone(d, g) {
		if (g.zone === void 0) return false;
		const dock = nestedDockIn(d, g.id);
		return !d.all().some((x) => x.kind === "tabs" && x.id !== g.id && x.zone === g.zone && nestedDockIn(d, x.id) === dock);
	}
	/** Drop nodes no root reaches. */
	function sweepUnreachable(d) {
		const seen = /* @__PURE__ */ new Set();
		const visit = (id) => {
			if (seen.has(id)) return;
			const n = d.get(id);
			if (!n) return;
			seen.add(id);
			for (const c of childrenOf(n)) visit(c);
		};
		for (const r of d.roots) visit(r);
		let changed = false;
		for (const id of d.ids()) if (!seen.has(id)) {
			d.remove(id);
			changed = true;
		}
		return changed;
	}
	function removeFromParent(d, id) {
		d.detach(id);
		d.remove(id);
	}
	/** Splice same-axis child splits into their parent, scaling their sizes into the slot. */
	function flatten$1(d, s) {
		const i = s.children.findIndex((c) => {
			const n = d.get(c);
			return n?.kind === "split" && n.axis === s.axis;
		});
		if (i < 0) return false;
		const inner = d.need(s.children[i]);
		const slot = s.sizes[i] ?? 0;
		const total = inner.sizes.reduce((a, b) => a + b, 0);
		const scaled = inner.sizes.map((x) => total > 0 ? x * slot / total : slot / inner.sizes.length);
		const children = [
			...s.children.slice(0, i),
			...inner.children,
			...s.children.slice(i + 1)
		];
		const sizes = [
			...s.sizes.slice(0, i),
			...scaled,
			...s.sizes.slice(i + 1)
		];
		const next = s.saved ? {
			...s,
			children,
			sizes,
			saved: [
				...s.saved.slice(0, i),
				...inner.children.map(() => null),
				...s.saved.slice(i + 1)
			]
		} : {
			...s,
			children,
			sizes
		};
		d.set(next);
		for (const c of inner.children) d.set({
			...d.need(c),
			parent: s.id
		});
		d.remove(inner.id);
		return true;
	}
	/** Pinned first, tab groups trimmed, active tab valid. */
	function syncGroups(d) {
		for (const n of d.all()) {
			if (n.kind !== "tabs") continue;
			let g = n;
			const panels = g.children.map((c) => d.get(c)).filter((p) => p?.kind === "panel");
			const pinned = panels.filter((p) => p.pinned).map((p) => p.id);
			const rest = panels.filter((p) => !p.pinned).map((p) => p.id);
			const ordered = [...pinned, ...rest];
			if (ordered.some((c, k) => c !== g.children[k])) g = {
				...g,
				children: ordered
			};
			const present = new Set(panels.map((p) => p.instance));
			if (g.tabGroups) {
				const tg = g.tabGroups.map((t) => ({
					...t,
					members: t.members.filter((m) => present.has(m))
				})).filter((t) => t.members.length > 0);
				if (!(tg.length === g.tabGroups.length && tg.every((t, k) => t.members.length === g.tabGroups?.[k]?.members.length))) {
					if (tg.length) g = {
						...g,
						tabGroups: tg
					};
					else {
						const { tabGroups: _t, ...plain } = g;
						g = plain;
					}
				}
			}
			if (g !== n) d.set(g);
			const visible = panels.filter((p) => !p.hidden).map((p) => p.instance);
			const cur = d.active[g.id];
			if (cur === void 0 || !visible.includes(cur)) d.setActive(g.id, visible[0]);
		}
		for (const gid of Object.keys(d.active)) if (d.get(gid)?.kind !== "tabs") d.setActive(gid, void 0);
	}
	// ../core/dist/model/windows.js
	/** Rect of a floating window with no place of its own yet. */
	const DEFAULT_FLOAT = {
		x: 32,
		y: 32,
		width: 480,
		height: 320
	};
	/** The screen part of a separate window's place. */
	function spotOf(p) {
		const spot = {
			...p.rect ? { rect: p.rect } : {},
			...p.screen !== void 0 ? { screen: p.screen } : {},
			...p.onTop ? { onTop: true } : {}
		};
		return Object.keys(spot).length > 0 ? spot : void 0;
	}
	/** Highest floating z plus one. */
	function nextFloatZ(layout) {
		let z = 0;
		for (const r of layout.roots) {
			const n = layout.nodes[r];
			if (n?.kind === "root" && n.place.type === "floating") z = Math.max(z, n.place.z + 1);
		}
		return z;
	}
	/**
	* A separate window as a floating window again, at its floating rect, keeping
	* where it was on the screen and where its content came from
	* (`diseno-presentaciones.md`, 6, A).
	*/
	function floatingFromWindow(p, z, wasWindow, fallback = DEFAULT_FLOAT) {
		const spot = spotOf(p);
		return {
			type: "floating",
			rect: p.floating ?? fallback,
			z,
			...wasWindow ? { wasWindow: true } : {},
			...p.origin ? { origin: p.origin } : {},
			...spot ? { window: spot } : {}
		};
	}
	/** A floating window as a separate window, keeping its floating rect and origin. */
	function windowFromFloating(p, rect) {
		const spot = p.window ?? {};
		const r = rect ?? spot.rect;
		return {
			type: "window",
			...r ? { rect: r } : {},
			...spot.screen !== void 0 ? { screen: spot.screen } : {},
			...spot.onTop ? { onTop: true } : {},
			floating: p.rect,
			...p.origin ? { origin: p.origin } : {}
		};
	}
	/** A new separate window: its content came from `origin`, and it opens at `rect` if given. */
	function newWindowPlace(rect, origin) {
		return {
			type: "window",
			...rect ? { rect } : {},
			...origin ? { origin } : {}
		};
	}
	/**
	* Separate windows of a layout become floating windows that «Reopen» opens
	* again: no window can open without a user gesture (`spec.md`, 3). `keep`
	* names the roots that stay windows.
	*/
	function windowsToFloating$1(layout, keep = () => false) {
		let nodes;
		let z = nextFloatZ(layout);
		for (const r of layout.roots) {
			const n = layout.nodes[r];
			if (n?.kind !== "root" || n.place.type !== "window" || keep(r)) continue;
			nodes ??= { ...layout.nodes };
			nodes[r] = {
				...n,
				place: floatingFromWindow(n.place, z++, true)
			};
		}
		return nodes ? {
			...layout,
			nodes
		} : layout;
	}
	// ../core/dist/model/mobile.js
	/** Id of the factory layout the dock makes for the mobile view. */
	const MOBILE_LAYOUT = "tsl:mobile";
	function refId(r) {
		return typeof r === "string" ? r : r.id;
	}
	function refType(r) {
		return typeof r === "string" ? r : r.type ?? r.id;
	}
	/** Panels of a description in reading order. */
	function collect(b, out) {
		if (!b) return;
		if ("split" in b) for (const [, c] of b.children) collect(c, out);
		else if ("tabs" in b) out.push(...b.tabs);
		else if ("stack" in b) out.push(...b.stack);
		else if ("grid" in b) for (const [, c] of b.grid) collect(c, out);
		else if ("mosaic" in b) for (const c of b.mosaic) collect(c, out);
		else collect(b.sheet, out);
	}
	/** Every panel of a description in one tab group, in reading order; null when there is none. A group that is the whole of it stays as it is. */
	function oneGroup(b, fits = () => true) {
		const refs = [];
		collect(b, refs);
		const tabs = refs.filter(fits);
		if (!tabs.length) return null;
		return b && "tabs" in b ? {
			...b,
			tabs
		} : { tabs };
	}
	/**
	* The mobile layout for the mobile width classes no factory layout claims
	* (`diseno-presentaciones.md`, 7, D): every panel of the default layout of the
	* next width, in reading order, in the tabs of the main root, with the mobile
	* presentation. Edges, floating windows and sheets come in too; nested docks
	* stay in their panel, each as one group (`diseno-presentaciones.md`, 10, 18).
	* Types that never live in tabs stay out (hidden).
	*/
	function mobileFactory(layouts, widths, types, name = "Mobile") {
		const missing = widths.filter((w) => w.mobile && !layouts.some((f) => f.widths?.includes(w.id))).map((w) => w.id);
		if (!missing.length) return void 0;
		const lastMobile = widths.reduce((k, w, i) => w.mobile ? i : k, -1);
		const next = widths.slice(lastMobile + 1).find((w) => !w.mobile);
		const src = (next && layouts.find((f) => f.widths?.includes(next.id))) ?? layouts[0];
		if (!src) return void 0;
		const edges = (side) => (src.edges ?? []).filter((e) => e.side === side).map((e) => e.node);
		const refs = [];
		for (const n of edges("block-start")) collect(n, refs);
		for (const n of edges("inline-start")) collect(n, refs);
		collect(src.main, refs);
		for (const n of edges("inline-end")) collect(n, refs);
		for (const n of edges("block-end")) collect(n, refs);
		for (const f of src.floating ?? []) collect(f.node, refs);
		const seen = /* @__PURE__ */ new Set();
		const fits = (r) => {
			const containers = types.get(refType(r))?.containers;
			return !containers || containers.includes("tabs");
		};
		const tabs = refs.filter((r) => {
			const id = refId(r);
			if (seen.has(id)) return false;
			seen.add(id);
			return fits(r);
		});
		const nested = [];
		const hosts = new Set(tabs.map(refId));
		for (const host of hosts) {
			const n = src.nested?.find((x) => x.host === host);
			if (!n) continue;
			const node = oneGroup(n.node, fits);
			nested.push({
				host,
				node
			});
			if (node && "tabs" in node) for (const r of node.tabs) hosts.add(refId(r));
		}
		return {
			id: MOBILE_LAYOUT,
			version: src.version ?? 1,
			name,
			presentation: "mobile",
			main: tabs.length ? { tabs } : null,
			...nested.length ? { nested } : {},
			widths: missing
		};
	}
	// ../core/dist/model/zones.js
	/** Every stack inside gets the zone name. */
	function tag(node, zone) {
		if ("tabs" in node) return {
			...node,
			zone
		};
		if ("split" in node) return {
			...node,
			children: node.children.map(([w, c]) => [w, tag(c, zone)])
		};
		return node;
	}
	const CORNERS = {
		start: [["topStart", "top"], ["bottomStart", "bottom"]],
		end: [["topEnd", "top"], ["bottomEnd", "bottom"]],
		top: [["topStart", "start"], ["topEnd", "end"]],
		bottom: [["bottomStart", "start"], ["bottomEnd", "end"]]
	};
	const DEFAULT_OWNER = {
		topStart: "start",
		topEnd: "end",
		bottomStart: "start",
		bottomEnd: "end"
	};
	/**
	* Build the tree: repeatedly peel off a side that spans what is left (it owns
	* both its corners, or its neighbour there is gone), outermost first. Throws
	* when the corners make a pinwheel, which splits cannot draw.
	*/
	function zones$1(o) {
		const left = new Set([
			"start",
			"end",
			"top",
			"bottom"
		].filter((s) => o[s]));
		const owner = (k) => o.corners?.[k] ?? DEFAULT_OWNER[k];
		const spans = (s) => CORNERS[s].every(([k, other]) => !left.has(other) || owner(k) === s);
		const room = {
			inline: 1,
			block: 1
		};
		const peeled = [];
		while (left.size) {
			const side = [
				"bottom",
				"top",
				"start",
				"end"
			].find((s) => left.has(s) && spans(s));
			if (!side) throw new Error("tessellae: these zone corners make a pinwheel, which splits cannot draw");
			left.delete(side);
			const spec = o[side];
			const axis = side === "start" || side === "end" ? "inline" : "block";
			const share = Math.min(.9, Math.max(.05, spec[0])) / room[axis];
			room[axis] -= spec[0];
			peeled.push({
				side,
				spec,
				share
			});
		}
		let node = tag(o.documents ?? {
			tabs: [],
			role: "documents"
		}, "documents");
		for (const { side, spec, share } of peeled.reverse()) {
			const axis = side === "start" || side === "end" ? "inline" : "block";
			const zone = tag(spec[1], side);
			node = {
				split: axis,
				children: side === "start" || side === "top" ? [[share, zone], [1 - share, node]] : [[1 - share, node], [share, zone]]
			};
		}
		return node;
	}
	// ../core/dist/model/build.js
	/** Helpers to write factory layouts. */
	const build = {
		split: (axis, ...children) => ({
			split: axis,
			children
		}),
		tabs: (panels, options = {}) => ({
			tabs: panels,
			...options
		}),
		stack: (panels, expanded) => expanded ? {
			stack: panels,
			expanded
		} : { stack: panels },
		grid: (columns, ...cells) => ({
			grid: cells,
			columns
		}),
		/** A board: widgets in cells, one panel each (`diseno-presentaciones.md`, 8, 4). 12 columns when omitted. */
		board: (options, ...widgets) => ({
			grid: widgets.map(([cell, ref]) => [cell, { tabs: [ref] }]),
			columns: options.columns ?? 12,
			...options.rowHeight !== void 0 ? { rowHeight: options.rowHeight } : {},
			...options.compact !== void 0 ? { compact: options.compact } : {}
		}),
		/** A mosaic: groups by rows, in columns and rows common to all (`diseno-presentaciones.md`, 9). */
		mosaic: (options, ...groups) => ({
			...options,
			mosaic: groups
		}),
		sheet: (node, height) => height ? {
			sheet: node,
			height
		} : { sheet: node },
		/** Side zones around the documents zone, by corners (`diseno-presentaciones.md`, 2). */
		zones: (options) => zones$1(options)
	};
	function refOf(r) {
		return typeof r === "string" ? {
			id: r,
			type: r,
			hidden: false,
			pinned: false
		} : {
			id: r.id,
			type: r.type ?? r.id,
			hidden: r.hidden ?? false,
			pinned: r.pinned ?? false
		};
	}
	/**
	* Build the node table of a factory layout. Ids are deterministic (from the
	* position in the description), so «Reset» gives back the same group ids.
	*/
	function buildLayout(def) {
		const nodes = {};
		const active = {};
		const instances = {};
		const roots = [];
		const presentation = def.presentation ?? "free";
		const add = (n) => {
			if (n.id in nodes) throw new Error(`tessellae: duplicate id ${n.id} in factory layout ${def.id}`);
			nodes[n.id] = n;
		};
		const panel = (r, parent) => {
			const ref = refOf(r);
			if (ref.id in instances) throw new Error(`tessellae: instance ${ref.id} placed twice in factory layout ${def.id}`);
			instances[ref.id] = ref.type;
			const id = `p:${ref.id}`;
			add({
				kind: "panel",
				id,
				parent,
				instance: ref.id,
				...ref.hidden ? { hidden: true } : {},
				...ref.pinned ? { pinned: true } : {}
			});
			return id;
		};
		const node = (b, parent, path) => {
			if ("split" in b) {
				const id = `s:${path}`;
				const children = b.children.map(([, c], i) => node(c, id, `${path}.${i}`));
				add({
					kind: "split",
					id,
					parent,
					axis: b.split,
					children,
					sizes: b.children.map(([w]) => w),
					basis: null
				});
				return id;
			}
			if ("tabs" in b) {
				const id = b.id ?? `g:${path}`;
				const children = b.tabs.map((r) => panel(r, id));
				add({
					kind: "tabs",
					id,
					parent,
					children,
					...b.role ? { role: b.role } : {},
					...b.zone ? { zone: b.zone } : {},
					...b.header ? { header: b.header } : {},
					...b.locked ? { locked: true } : {},
					...b.autoHide ? { autoHide: true } : {}
				});
				const visible = b.tabs.map(refOf).filter((r) => !r.hidden);
				const act = b.active ?? visible[0]?.id;
				if (act !== void 0) active[id] = act;
				return id;
			}
			if ("stack" in b) {
				const id = `k:${path}`;
				const children = b.stack.map((r) => panel(r, id));
				add({
					kind: "stack",
					id,
					parent,
					children,
					expanded: b.stack.map((_, i) => b.expanded?.[i] ?? true)
				});
				return id;
			}
			if ("grid" in b) {
				const id = `x:${path}`;
				const children = b.grid.map(([, c], i) => node(c, id, `${path}.${i}`));
				add({
					kind: "grid",
					id,
					parent,
					children,
					columns: b.columns,
					cells: b.grid.map(([cell]) => cell),
					...b.rowHeight !== void 0 ? { rowHeight: b.rowHeight } : {},
					...b.compact !== void 0 ? { compact: b.compact } : {}
				});
				return id;
			}
			if ("mosaic" in b) {
				const id = `m:${path}`;
				const children = b.mosaic.map((c, i) => node(c, id, `${path}.${i}`));
				add({
					kind: "mosaic",
					id,
					parent,
					children,
					columns: b.columns ?? "auto",
					...b.minColumn !== void 0 ? { minColumn: b.minColumn } : {},
					cols: b.cols ?? [],
					rows: b.rows ?? []
				});
				return id;
			}
			const id = `h:${path}`;
			const child = node(b.sheet, id, `${path}.0`);
			add({
				kind: "sheet",
				id,
				parent,
				children: [child],
				height: b.height ?? "peek"
			});
			return id;
		};
		const root = (rid, place, b, path, rules = presentation) => {
			const children = b ? [node(b, rid, path)] : [];
			add({
				kind: "root",
				id: rid,
				parent: null,
				children,
				place,
				presentation: rules
			});
			roots.push(rid);
		};
		root("r:main", { type: "main" }, def.main, "main");
		def.floating?.forEach((f, i) => root(`r:float.${i}`, {
			type: "floating",
			rect: f.rect,
			z: i
		}, f.node, `float.${i}`));
		def.edges?.forEach((e) => root(`r:edge.${e.side}`, {
			type: "edge",
			side: e.side
		}, e.node, `edge.${e.side}`));
		let open = false;
		def.sheets?.forEach((sh, i) => {
			const want = sh.height ?? "closed";
			const height = want !== "closed" && !open ? want : "closed";
			if (height !== "closed") open = true;
			root(`r:sheet.${i}`, { type: "sheet" }, {
				sheet: sh.node,
				height
			}, `sheet.${i}`);
		});
		def.nested?.forEach((n) => root(`r:nested.${n.host}`, {
			type: "nested",
			host: n.host
		}, presentation === "mobile" ? oneGroup(n.node) : n.node, `nested.${n.host}`, nestedPresentation(presentation, n.presentation)));
		return {
			layout: {
				id: def.id,
				origin: {
					factory: def.id,
					version: def.version ?? 1
				},
				nodes,
				roots,
				active
			},
			instances
		};
	}
	// ../core/dist/commands/nested.js
	function mainPresentation$1(d) {
		const m = d.roots.map((r) => d.get(r)).find((n) => n?.kind === "root" && n.place.type === "main");
		return m?.kind === "root" ? m.presentation : "free";
	}
	function hasNested(d, host) {
		return d.all().some((n) => n.kind === "root" && n.place.type === "nested" && n.place.host === host);
	}
	function sourceRoot(from, host) {
		return from.roots.map((r) => from.nodes[r]).find((n) => n?.kind === "root" && n.place.type === "nested" && n.place.host === host);
	}
	/** A node with every id it names changed. */
	function renamed(n, id) {
		const base = {
			id: id(n.id),
			parent: n.parent === null ? null : id(n.parent)
		};
		if (n.kind === "panel") return {
			...n,
			...base
		};
		const children = n.children.map(id);
		if (n.kind === "root") return {
			...n,
			...base,
			children,
			...n.maximized !== void 0 ? { maximized: id(n.maximized) } : {}
		};
		if (n.kind === "mosaic" && n.folded) return {
			...n,
			...base,
			children,
			folded: {
				...n.folded,
				children: n.folded.children.map(id),
				groups: n.folded.groups.map(id)
			}
		};
		return {
			...n,
			...base,
			children
		};
	}
	/**
	* Put a copy of the dock of a host in a draft, the docks of the hosts inside
	* it included. Ids already in use change; panels without a record, or left out,
	* go. Does nothing if the host has its dock there. The cleanup comes later.
	*/
	function graftDock(d, env, doc, from, host, options) {
		const src = sourceRoot(from, host);
		if (!src || hasNested(d, host)) return;
		const main = mainPresentation$1(d);
		const ids = [];
		const collect = (id) => {
			const n = from.nodes[id];
			if (!n) return;
			ids.push(id);
			for (const c of childrenOf(n)) collect(c);
		};
		collect(src.id);
		const names = new Map(ids.map((id) => [id, d.has(id) ? env.ids() : id]));
		const nameOf = (id) => names.get(id) ?? id;
		const now = d.finish();
		const here = {
			...now,
			nodes: { ...now.nodes }
		};
		const at = panelNode(here, host);
		const above = /* @__PURE__ */ new Set([host, ...at ? hostChain(here, at.id) : []]);
		const drop = [];
		const came = [];
		for (const id of ids) {
			const n = from.nodes[id];
			if (n.kind === "panel") {
				const usable = n.instance in doc.instances && (!options.only || options.only.has(n.instance)) && !above.has(n.instance);
				const there = panelNode(here, n.instance);
				if (!usable || there && options.placed === "stay") drop.push(nameOf(id));
				else {
					if (there) {
						d.detach(there.id);
						d.remove(there.id);
					}
					came.push(n.instance);
				}
			}
			d.set(renamed(n, nameOf));
			const act = from.active[id];
			if (n.kind === "tabs" && act !== void 0) d.setActive(nameOf(id), act);
		}
		for (const id of drop) {
			d.detach(id);
			d.remove(id);
		}
		const type = env.types.get(doc.instances[host]?.type ?? "");
		const wanted = src.presentation === "mobile" ? type?.nested?.presentation : src.presentation;
		const rid = nameOf(src.id);
		d.set({
			...d.need(rid),
			presentation: nestedPresentation(main, wanted)
		});
		d.roots = [...d.roots, rid];
		if (main === "mobile") flatten(d, env, doc, rid);
		for (const inst of came) graftDock(d, env, doc, from, inst, options);
	}
	/** In the mobile view a nested dock is one group with every panel, in reading order (`diseno-presentaciones.md`, 10, 18). */
	function flatten(d, env, doc, root) {
		const r = d.need(root);
		const top = d.get(r.children[0] ?? "");
		if (!top || top.kind === "tabs") return;
		const panels = [];
		let first;
		const collect = (id) => {
			const n = d.get(id);
			if (!n) return;
			if (n.kind === "panel") panels.push(n);
			else if (n.kind === "grid") for (const k of readingIndices(n.cells)) collect(n.children[k]);
			else {
				if (n.kind === "tabs" && n.children.length) first ??= n;
				for (const c of childrenOf(n)) collect(c);
			}
		};
		collect(top.id);
		const keep = panels.filter((p) => {
			const where = env.types.get(doc.instances[p.instance]?.type ?? "")?.containers;
			return !where || where.includes("tabs");
		});
		const id = first?.id ?? env.ids();
		const active = first ? d.active[first.id] : void 0;
		d.dropSubtree(top.id);
		const { maximized: _m, ...plain } = r;
		if (!keep.length) {
			d.set({
				...plain,
				children: []
			});
			return;
		}
		d.set({
			...plain,
			children: [id]
		});
		d.set({
			kind: "tabs",
			id,
			parent: root,
			children: keep.map((p) => p.id)
		});
		for (const p of keep) d.set({
			...p,
			parent: id
		});
		d.setActive(id, active);
	}
	/** The starting content a type gives to the dock of one host: its own instances and groups, named after it (`diseno-presentaciones.md`, 10, hueco 48). */
	function ownContent(b, host, env) {
		const own = (id) => `${host}/${id}`;
		const idOf = (id, type) => env.types.get(type)?.single ? type : own(id);
		const ref = (r) => {
			const full = typeof r === "string" ? {
				id: r,
				type: r
			} : {
				...r,
				type: r.type ?? r.id
			};
			return {
				...full,
				id: idOf(full.id, full.type)
			};
		};
		const visit = (n) => {
			if ("split" in n) return {
				...n,
				children: n.children.map(([w, c]) => [w, visit(c)])
			};
			if ("stack" in n) return {
				...n,
				stack: n.stack.map(ref)
			};
			if ("grid" in n) return {
				...n,
				grid: n.grid.map(([cell, c]) => [cell, visit(c)])
			};
			if ("mosaic" in n) return {
				...n,
				mosaic: n.mosaic.map(visit)
			};
			if ("sheet" in n) return {
				...n,
				sheet: visit(n.sheet)
			};
			const act = n.tabs.find((r) => (typeof r === "string" ? r : r.id) === n.active);
			const { active: _a, id: _i, ...rest } = n;
			return {
				...rest,
				tabs: n.tabs.map(ref),
				...n.id !== void 0 ? { id: own(n.id) } : {},
				...act !== void 0 ? { active: ref(act).id } : {}
			};
		};
		return visit(b);
	}
	/** Give a host its dock: the content its type gives, or empty. */
	function createDockOf(state, env, host, type) {
		const layout = activeLayout(state);
		const d = new Draft(layout);
		const built = buildLayout({
			id: layout.id,
			presentation: mainPresentation$1(d),
			main: null,
			nested: [{
				host,
				node: type.nested?.node ? ownContent(type.nested.node, host, env) : null,
				...type.nested?.presentation !== void 0 ? { presentation: type.nested.presentation } : {}
			}]
		});
		const instances = { ...state.doc.instances };
		for (const [id, t] of Object.entries(built.instances)) {
			const known = env.types.get(t);
			instances[id] ??= {
				type: t,
				stateVersion: known ? typeVersion(known) : 1
			};
		}
		const s = {
			...state,
			doc: {
				...state.doc,
				instances
			}
		};
		graftDock(d, env, s.doc, built.layout, host, { placed: "stay" });
		return commit(s, env, d);
	}
	/**
	* Every host placed in the active layout has its dock, whatever way it came in;
	* the dock of a type that no longer hosts one goes, its panels left unplaced
	* (`diseno-presentaciones.md`, 10, huecos 14 y 15).
	*/
	function ensureDocks(state, env) {
		let s = state;
		for (let guard = 0; guard < 1e3; guard++) {
			const layout = activeLayout(s);
			const lost = rootsOf(layout).find((r) => {
				if (r.place.type !== "nested") return false;
				const t = typeOfInstance(s, env, r.place.host);
				return !!t && !t.hostsDock;
			});
			if (lost) {
				const d = new Draft(layout);
				d.dropSubtree(lost.id);
				s = commit(s, env, d);
				continue;
			}
			const docks = new Set(rootsOf(layout).flatMap((r) => r.place.type === "nested" ? [r.place.host] : []));
			let next;
			for (const n of Object.values(layout.nodes)) {
				if (n.kind !== "panel" || docks.has(n.instance)) continue;
				const type = typeOfInstance(s, env, n.instance);
				if (type?.hostsDock) {
					next = {
						host: n.instance,
						type
					};
					break;
				}
			}
			if (!next) break;
			s = createDockOf(s, env, next.host, next.type);
		}
		return s;
	}
	/**
	* What was open in another arrangement and this one lacks, each in its place:
	* a document that was inside a host goes to that host's dock if it is here,
	* and a host that arrives brings a copy of its dock (`diseno-presentaciones.md`,
	* 10, C and hueco 51). With `back`, the hosts opened since stay, documents or
	* not, with their docks as they are.
	*/
	function bringOver(state, env, from, back) {
		let s = state;
		if (back) {
			const bare = rootsOf(from).flatMap((r) => r.place.type === "nested" ? [r.place.host] : []).filter((h) => panelNode(activeLayout(s), h) && !nestedRoot(activeLayout(s), h));
			for (const host of bare) {
				const d = new Draft(activeLayout(s));
				graftDock(d, env, s.doc, from, host, { placed: "stay" });
				s = commit(s, env, d);
			}
		}
		const panels = Object.values(from.nodes).filter((n) => n.kind === "panel").map((p) => ({
			p,
			hosts: hostChain(from, p.id)
		})).sort((a, b) => a.hosts.length - b.hosts.length);
		for (const { p, hosts } of panels) {
			const layout = activeLayout(s);
			if (panelNode(layout, p.instance) || !isKnown(s, env, p.instance)) continue;
			const type = typeOfInstance(s, env, p.instance);
			const lost = back?.lost.has(p.instance);
			if (!type.document && !lost && !(back && type.hostsDock && back.placed !== p.instance)) continue;
			const host = hosts.find((h) => nestedRoot(layout, h));
			const same = layout.nodes[p.parent];
			const target = back && (lost || host !== void 0 || !type.document) && same?.kind === "tabs" && hostChain(layout, same.id)[0] === hosts[0] ? {
				kind: "group",
				group: same.id
			} : (host !== void 0 ? defaultTarget(s, env, p.instance, host) : void 0) ?? defaultTarget(s, env, p.instance, null);
			if (!target) continue;
			const d = new Draft(layout);
			const node = {
				kind: "panel",
				id: env.ids(),
				parent: "",
				instance: p.instance
			};
			d.set(node);
			attach(d, env, node, target, type.insert, type.board);
			if (p.hidden && !type.document) d.set({
				...d.need(node.id),
				hidden: true
			});
			if (type.hostsDock) graftDock(d, env, s.doc, from, p.instance, { placed: "stay" });
			s = commit(s, env, d);
		}
		return s;
	}
	/** A hidden panel shown again in its place; a board widget in its cell, pushing down what is there (`diseno-presentaciones.md`, 8, 6). */
	function unhide(d, p) {
		if (!p.hidden) return;
		const { hidden: _h, ...rest } = p;
		d.set(rest);
		const g = d.need(p.parent);
		const board = g.parent ? d.get(g.parent) : void 0;
		if (board?.kind === "grid") d.set({
			...board,
			cells: settle(board, board.children.indexOf(g.id), hiddenWidgets(board, (k) => d.get(k)))
		});
	}
	/**
	* Bring into view the hosts of the docks a node is in, and what is collapsed
	* around it at every level: each host shown, its tab active or its section
	* open, its sheet open or its edge group peeking (`diseno-presentaciones.md`, 10, 9).
	*/
	function revealHosts(state, env, node) {
		let s = state;
		for (const host of hostChain(activeLayout(s), node)) {
			const layout = activeLayout(s);
			const p = panelNode(layout, host);
			const h = holderOf(layout, host);
			if (!p || !h) continue;
			const d = new Draft(layout);
			unhide(d, p);
			if (h.kind === "tabs") d.setActive(h.id, host);
			else if (!h.expanded[h.children.indexOf(p.id)]) d.set({
				...h,
				expanded: h.children.map((c, i) => c === p.id || !!h.expanded[i])
			});
			const sheet = sheetOf(layout, h.id);
			if (sheet?.height === "closed") openSheet(d, sheet.id, "half");
			if (d.finish() !== layout) s = commit(s, env, d);
			if (h.kind === "tabs" && h.autoHide && edgeRootOf(layout, h.id) && s.view.peek !== h.id) s = {
				...s,
				view: {
					...s.view,
					peek: h.id
				}
			};
		}
		return unfold(s, env, node);
	}
	// ../core/dist/commands/ops.js
	/** Type of an instance, if registered. */
	function typeOfInstance(state, env, instance) {
		const i = state.doc.instances[instance];
		return i ? env.types.get(i.type) : void 0;
	}
	/** State with one layout replaced. */
	function withLayout(state, layout) {
		return {
			...state,
			doc: {
				...state.doc,
				layouts: {
					...state.doc.layouts,
					[layout.id]: layout
				}
			}
		};
	}
	/** Finish a draft of the active layout: cleanup, then put it in the state. */
	function commit(state, env, d, extra) {
		return withLayout(state, cleanup(d.finish(extra), env));
	}
	/** Axis along which groups line up in an edge. */
	function edgeAxis(side) {
		return side.startsWith("inline") ? "block" : "inline";
	}
	function nextZ$1(d) {
		let z = 0;
		for (const r of d.roots) {
			const n = d.get(r);
			if (n?.kind === "root" && n.place.type === "floating") z = Math.max(z, n.place.z + 1);
		}
		return z;
	}
	/** Rect of a new floating window: cascaded from the default, one step per floating window there is. */
	function floatRect(d) {
		const k = d.roots.filter((r) => {
			const n = d.get(r);
			return n?.kind === "root" && n.place.type === "floating";
		}).length;
		return {
			...DEFAULT_FLOAT,
			x: DEFAULT_FLOAT.x + 24 * k,
			y: DEFAULT_FLOAT.y + 24 * k
		};
	}
	function mainPresentation(d) {
		for (const r of d.roots) {
			const n = d.get(r);
			if (n?.kind === "root" && n.place.type === "main") return n.presentation;
		}
		return "free";
	}
	/** Wrap a detached panel in a new tab group (not attached anywhere yet). */
	function makeGroup(d, env, panel) {
		const id = env.ids();
		const g = {
			kind: "tabs",
			id,
			parent: "",
			children: [panel.id]
		};
		d.set(g);
		d.set({
			...panel,
			parent: id
		});
		d.setActive(id, panel.instance);
		return g;
	}
	function addRoot(d, env, place, child) {
		const id = env.ids();
		d.set({
			kind: "root",
			id,
			parent: null,
			children: [child.id],
			place,
			presentation: mainPresentation(d)
		});
		d.set({
			...child,
			parent: id
		});
		d.roots = [...d.roots, id];
		return id;
	}
	/**
	* Attach a detached panel or tab group at a target. Returns the tab group it
	* landed in. The target must have been checked.
	*/
	function attach(d, env, node, t, sizing, board) {
		const asGroup = () => node.kind === "tabs" ? node : makeGroup(d, env, node);
		switch (t.kind) {
			case "cell": {
				const grp = asGroup();
				const g = d.need(t.grid);
				const size = boardSize(board, g.columns);
				const gone = g.compact === "flow" ? hiddenWidgets(g, (k) => d.get(k)) : void 0;
				const free = gone ? {
					...g,
					cells: g.cells.filter((_, i) => !gone.has(i))
				} : g;
				const cell = clampCell(t.cell ?? firstFree(free, size.cols, size.rows), g.columns);
				d.insert(g.id, grp, g.children.length);
				const after = d.need(g.id);
				const cells = [...after.cells];
				cells[cells.length - 1] = cell;
				d.set({
					...after,
					cells: settle({
						...after,
						cells
					}, cells.length - 1, hiddenWidgets(after, (k) => d.get(k)))
				});
				return grp.id;
			}
			case "tile": {
				const grp = asGroup();
				const m = d.need(t.mosaic);
				d.insert(m.id, grp, t.index ?? childrenOf(m).length);
				return grp.id;
			}
			case "zone": {
				const g = d.all().find((n) => n.kind === "tabs" && n.zone === t.zone && nestedDockIn(d, n.id) === t.root);
				if (!g) throw new Error(`tessellae: no zone ${t.zone}`);
				return attach(d, env, node, {
					kind: "group",
					group: g.id
				}, sizing);
			}
			case "group": {
				const g = d.need(t.group);
				const at = t.index ?? g.children.length;
				if (node.kind === "panel") {
					d.insert(g.id, node, at);
					d.setActive(g.id, node.instance);
					return g.id;
				}
				const act = d.active[node.id];
				node.children.forEach((c, k) => d.insert(g.id, d.need(c), at + k));
				d.remove(node.id);
				if (act !== void 0) d.setActive(g.id, act);
				return g.id;
			}
			case "beside": {
				const n = d.need(t.node);
				const zone = n.kind === "tabs" ? n.zone : void 0;
				let grp = asGroup();
				if (zone !== void 0 && grp.zone !== zone) {
					grp = {
						...d.need(grp.id),
						zone
					};
					d.set(grp);
				}
				const parent = n.parent !== null ? d.get(n.parent) : void 0;
				if (parent?.kind === "split" && parent.axis === t.axis) {
					const i = parent.children.indexOf(n.id);
					const at = t.side === "end" ? i + 1 : i;
					const sizes = [...parent.sizes];
					let size;
					if (sizing === "auto" || (sizes[i] ?? 1) <= 0) {
						const big = sizes.indexOf(Math.max(...sizes));
						size = (sizes[big] ?? 1) / 2;
						sizes[big] = (sizes[big] ?? 1) - size;
					} else {
						size = (sizes[i] ?? 1) / 2;
						sizes[i] = (sizes[i] ?? 1) - size;
					}
					d.set({
						...parent,
						sizes
					});
					d.insert(parent.id, grp, at, size);
					if (sizing === "distribute") {
						const p = d.need(parent.id);
						const total = p.sizes.reduce((a, b) => a + b, 0);
						d.set({
							...p,
							sizes: p.sizes.map(() => total / p.sizes.length)
						});
					}
				} else {
					const sid = env.ids();
					const children = t.side === "end" ? [n.id, grp.id] : [grp.id, n.id];
					const split = {
						kind: "split",
						id: sid,
						parent: n.parent ?? "",
						axis: t.axis,
						children,
						sizes: [1, 1],
						basis: null
					};
					d.replace(n.id, split);
					d.set({
						...d.need(n.id),
						parent: sid
					});
					d.set({
						...d.need(grp.id),
						parent: sid
					});
				}
				return grp.id;
			}
			case "float": {
				const grp = asGroup();
				addRoot(d, env, {
					type: "floating",
					rect: t.rect ?? floatRect(d),
					z: nextZ$1(d)
				}, grp);
				return grp.id;
			}
			case "window": {
				const grp = asGroup();
				addRoot(d, env, { type: "window" }, grp);
				return grp.id;
			}
			case "edge": {
				const grp = asGroup();
				const edge = d.roots.map((r) => d.get(r)).find((r) => r?.kind === "root" && r.place.type === "edge" && r.place.side === t.side);
				if (!edge) {
					addRoot(d, env, {
						type: "edge",
						side: t.side
					}, grp);
					return grp.id;
				}
				const top = edge.children[0];
				if (top === void 0) {
					d.insert(edge.id, grp, 0);
					return grp.id;
				}
				const axis = edgeAxis(t.side);
				const c = d.need(top);
				if (c.kind === "split" && c.axis === axis) d.insert(c.id, grp, c.children.length);
				else attach(d, env, grp, {
					kind: "beside",
					node: c.id,
					axis,
					side: "end"
				});
				return grp.id;
			}
			case "root": {
				const grp = asGroup();
				d.insert(t.root, grp, 0);
				return grp.id;
			}
			case "sheet": {
				const grp = asGroup();
				const sheet = {
					kind: "sheet",
					id: env.ids(),
					parent: "",
					children: [grp.id],
					height: "closed"
				};
				d.set(sheet);
				d.set({
					...d.need(grp.id),
					parent: sheet.id
				});
				addRoot(d, env, { type: "sheet" }, sheet);
				openSheet(d, sheet.id, "half");
				return grp.id;
			}
		}
	}
	/** Open one sheet at a height and close the others: one sheet open at a time (`diseno-presentaciones.md`, 7, A). */
	function openSheet(d, sheet, height) {
		for (const n of d.all()) if (n.kind === "sheet" && n.id !== sheet && n.height !== "closed") d.set({
			...n,
			height: "closed"
		});
		const s = d.need(sheet);
		if (s.kind === "sheet" && s.height !== height) d.set({
			...s,
			height
		});
	}
	/** The sheet node a group sits in, if any. */
	function sheetOf(layout, group) {
		let n = layout.nodes[group];
		let guard = 0;
		while (n && n.parent !== null && guard++ < 1e3) {
			n = layout.nodes[n.parent];
			if (n?.kind === "sheet") return n;
		}
	}
	/** Expand every collapsed part that hides a node, also in a locked layout: the user asked to see it. */
	function unfold(state, env, node) {
		let s = state;
		let guard = 0;
		for (let at = foldedAt(s, env, node); at !== void 0 && guard++ < 1e3; at = foldedAt(s, env, node)) {
			const layout = activeLayout(s);
			const p = layout.nodes[layout.nodes[at]?.parent ?? ""];
			if (p?.kind === "mosaic") s = openTile(s, env, p, at);
			else if (p?.kind === "split") {
				const d = new Draft(layout);
				d.set(expandChild(layout, s.doc, env, p, p.children.indexOf(at)));
				s = withLayout(s, d.finish());
			} else break;
		}
		return s;
	}
	/**
	* Bring a group into view: what hides it collapsed expands; an auto-hidden
	* edge group peeks; a closed sheet opens at half height
	* (`diseno-presentaciones.md`, 7, hueco 26); the hosts of the docks it is in show.
	*/
	function reveal$1(state, env, group) {
		let s = revealHosts(state, env, group);
		const layout = activeLayout(s);
		const g = layout.nodes[group];
		if (g?.kind !== "tabs") return s;
		const sh = sheetOf(layout, group);
		if (sh && sh.height === "closed") {
			const d = new Draft(layout);
			openSheet(d, sh.id, "half");
			s = commit(s, env, d);
		}
		if (g.autoHide && edgeRootOf(layout, group) && s.view.peek !== group) s = {
			...s,
			view: {
				...s.view,
				peek: group
			}
		};
		return s;
	}
	/** State whose doc has an instance added (used to check targets before it exists). */
	function withInstance(state, instance, type, version) {
		if (state.doc.instances[instance]) return state;
		return {
			...state,
			doc: {
				...state.doc,
				instances: {
					...state.doc.instances,
					[instance]: {
						type,
						stateVersion: version
					}
				}
			}
		};
	}
	/**
	* In one dock (the main one by default, windows and edges included): the
	* active group, then the others in reading order, skipping locked ones and
	* those `usable` leaves out. One in a mosaic stands for a place of its own at
	* the end, also when it is locked: it is a new group (`diseno-presentaciones.md`, 9, 14 and hueco 25).
	*/
	function groupTargets(state, env, usable = () => true, dock) {
		const layout = activeLayout(state);
		const out = [];
		const here = dock ?? mainRoot(layout)?.id;
		const order = readingOrder(state, env).map((o) => o.group);
		const rest = dock !== void 0 && !order.some((g) => dockRoot(layout, g)?.id === here) ? tabGroups(layout).map((g) => g.id) : order;
		const ids = [...state.view.activeGroup ? [state.view.activeGroup] : [], ...rest].filter((id) => dockRoot(layout, id)?.id === here);
		for (const id of ids) {
			const g = layout.nodes[id];
			if (g?.kind !== "tabs" || !usable(g)) continue;
			if (layout.nodes[g.parent]?.kind === "mosaic") out.push({
				kind: "tile",
				mosaic: g.parent
			});
			if (!g.locked) out.push({
				kind: "group",
				group: g.id
			});
		}
		return out;
	}
	/**
	* Where a new or shown-but-unplaced instance goes by default. The dock of the
	* active group first, then each one outside it up to the main dock; in all of
	* them, the documents zone for documents; then, dock by dock, the active
	* group, the groups in reading order, skipping locked ones, the dock itself if
	* it is empty, and beside everything in it (`diseno-presentaciones.md`, 10, 12).
	* `within`: only in the dock of that host; null: only in the main dock.
	*/
	function defaultTarget(state, env, instance, within) {
		const layout = activeLayout(state);
		const type = typeOfInstance(state, env, instance);
		const what = { instance };
		const opts = { ignoreLock: true };
		const ok = (t) => checkTarget(state, env, what, t, opts);
		const main = mainRoot(layout);
		const docks = [];
		if (within != null) {
			const own = nestedRoot(layout, within);
			if (!own) return void 0;
			docks.push(own);
		} else {
			const active = state.view.activeGroup;
			const hosts = within === void 0 && active !== null ? hostChain(layout, active) : [];
			for (const h of hosts) {
				const r = nestedRoot(layout, h);
				if (r) docks.push(r);
			}
			if (main) docks.push(main);
		}
		const cands = [];
		if (type?.document) for (const dock of docks) {
			const docs = tabGroups(layout).find((g) => g.role === "documents" && dockRoot(layout, g.id)?.id === dock.id);
			if (docs && !docs.locked) cands.push({
				kind: "group",
				group: docs.id
			});
		}
		for (const dock of docks) {
			const top = layout.nodes[dock.children[0] ?? ""];
			if (top?.kind === "grid") cands.push({
				kind: "cell",
				grid: top.id
			});
			if (top?.kind === "mosaic" && top.children.length === 0) cands.push({
				kind: "tile",
				mosaic: top.id
			});
			cands.push(...groupTargets(state, env, void 0, dock.id));
			if (!top) cands.push({
				kind: "root",
				root: dock.id
			});
			else if (!layout.locked) cands.push({
				kind: "beside",
				node: top.id,
				axis: "inline",
				side: "end"
			});
		}
		if (within == null && !layout.locked) cands.push({ kind: "float" });
		return cands.find(ok);
	}
	/**
	* Activating a layout: placed instances stay; document instances not in it go
	* to their default place in the main dock; the rest stay hidden (unplaced).
	* Every host has its dock. `from`: the arrangement before, for what was inside
	* a host (`diseno-presentaciones.md`, 10, huecos 49 y 51).
	*/
	function reconcile(state, env, from, back) {
		let s = from && back ? bringOver(state, env, from, back) : state;
		s = ensureDocks(s, env);
		if (from && !back) s = ensureDocks(bringOver(s, env, from), env);
		for (const [id, inst] of Object.entries(s.doc.instances)) {
			if (panelNode(activeLayout(s), id)) continue;
			const type = env.types.get(inst.type);
			if (!type?.document || inst.migrationFailed) continue;
			const t = defaultTarget(s, env, id, null);
			if (!t) continue;
			const d = new Draft(activeLayout(s));
			const node = {
				kind: "panel",
				id: env.ids(),
				parent: "",
				instance: id
			};
			d.set(node);
			attach(d, env, node, t, type.insert, type.board);
			const placed = commit(s, env, d);
			s = t.kind === "tile" ? shareNew(s, placed, env, t.mosaic, type.insert) : placed;
			if (type.hostsDock) s = ensureDocks(s, env);
		}
		return s;
	}
	/** The edge root a group sits in, if any. */
	function edgeRootOf(layout, group) {
		for (const r of rootsOf(layout)) {
			if (r.place.type !== "edge") continue;
			let n = layout.nodes[group];
			let guard = 0;
			while (n && n.parent !== null && guard++ < 1e3) n = layout.nodes[n.parent];
			if (n?.id === r.id) return r;
		}
	}
	/** Board size hints of what moves: its type's, or those of the first panel of a group (`diseno-presentaciones.md`, 8, 3). */
	function boardHintsOf(state, env, layout, what) {
		if ("instance" in what) return typeOfInstance(state, env, what.instance)?.board;
		const g = layout.nodes[what.group];
		const first = g?.kind === "tabs" ? layout.nodes[g.children[0] ?? ""] : void 0;
		return first?.kind === "panel" ? typeOfInstance(state, env, first.instance)?.board : void 0;
	}
	// ../core/dist/commands/types.js
	const m = (layout, history, whenLocked, gesture = false, always = false) => always ? {
		layout,
		gesture,
		history,
		whenLocked,
		always
	} : {
		layout,
		gesture,
		history,
		whenLocked
	};
	/** Properties of every command type. */
	const COMMANDS = {
		"panel.open": m(true, false, true),
		"panel.show": m(true, true, false),
		"panel.hide": m(true, true, false),
		"panel.close": m(true, false, true),
		"panel.activate": m(false, false, true),
		"panel.rename": m(false, false, true),
		"panel.pin": m(true, true, false),
		"panel.move": m(true, true, false),
		"panel.removeUnknown": m(true, false, true),
		"group.move": m(true, true, false),
		"group.maximize": m(true, true, false),
		"group.focusMode": m(true, true, false),
		"group.lock": m(true, true, false),
		"group.header": m(true, true, false),
		"group.singleTab": m(true, true, false),
		"group.tab": m(false, false, true),
		"group.nextTab": m(false, false, true),
		"group.prevTab": m(false, false, true),
		"tabGroup.create": m(true, true, false),
		"tabGroup.update": m(true, true, false),
		"tabGroup.collapse": m(true, true, false),
		"tabGroup.ungroup": m(true, true, false),
		"size.grow": m(true, true, false),
		"size.shrink": m(true, true, false),
		"size.set": m(true, true, false),
		"size.reset": m(true, true, false),
		"size.equalize": m(true, true, false),
		"size.collapse": m(true, true, false),
		"size.expand": m(true, true, false),
		"window.float": m(true, true, false),
		"window.setRect": m(true, true, false),
		"window.raise": m(false, false, true),
		"window.dock": m(true, true, false),
		"window.detach": m(true, true, false, true),
		"window.attach": m(true, true, true),
		"window.reopen": m(true, true, false, true),
		"window.screen": m(true, true, false),
		"window.onTop": m(true, true, false),
		"edge.dock": m(true, true, false),
		"edge.autoHide": m(true, true, false),
		"edge.size": m(true, true, false),
		"edge.peek": m(false, false, true),
		"sheet.height": m(false, false, true),
		"grid.move": m(true, true, false),
		"grid.resize": m(true, true, false),
		"mosaic.columns": m(true, true, false),
		"mosaic.swap": m(true, true, false),
		"mosaic.arrange": m(true, true, false),
		"mosaic.split": m(true, true, false),
		"focus.group": m(false, false, true),
		"focus.nextGroup": m(false, false, true, false, true),
		"focus.prevGroup": m(false, false, true, false, true),
		"focus.parentDock": m(false, false, true),
		"layout.switch": m(false, false, true),
		"layout.saveAs": m(false, false, true),
		"layout.reset": m(true, true, false),
		"layout.lock": m(false, false, true),
		"layout.rename": m(false, false, true),
		"layout.remove": m(false, false, true),
		"layout.import": m(false, false, true),
		"prefs.set": m(false, false, true),
		"history.undo": m(true, false, false),
		"history.redo": m(true, false, false)
	};
	function reject(reason, detail) {
		return detail === void 0 ? {
			ok: false,
			reason
		} : {
			ok: false,
			reason,
			detail
		};
	}
	// ../core/dist/commands/mosaic.js
	function done$6(state, key, params) {
		return {
			ok: true,
			state,
			announce: {
				key,
				params
			}
		};
	}
	/** Where a group is in a mosaic, for announcements: its row and column, from 1. Nothing when it is not in one. */
	function tileParams(state, env, group) {
		const layout = activeLayout(state);
		const p = layout.nodes[layout.nodes[group]?.parent ?? ""];
		const t = p?.kind === "mosaic" ? mosaicNow(state, env, p.id)?.tiles.find((x) => x.group === group) : void 0;
		return t ? {
			row: t.row + 1,
			column: t.col + 1
		} : {};
	}
	function columns$1(state, env, c) {
		const layout = activeLayout(state);
		const m = layout.nodes[c.mosaic];
		if (m?.kind !== "mosaic") return reject("missing");
		if (c.columns !== "auto" && (!Number.isInteger(c.columns) || c.columns < 1)) return reject("invalid");
		if (m.columns === c.columns) return reject("no-change");
		const d = new Draft(layout);
		d.set({
			...m,
			columns: c.columns
		});
		const s = commit(state, env, d);
		return done$6(s, "mosaic.columns", {
			value: c.columns,
			count: mosaicNow(s, env, m.id)?.inline.sizes.length ?? 1
		});
	}
	/** Swap a group with its neighbour; the others do not move (`diseno-presentaciones.md`, 9, 13). */
	function swap(state, env, c) {
		const layout = activeLayout(state);
		const m = layout.nodes[layout.nodes[c.group]?.parent ?? ""];
		if (m?.kind !== "mosaic") return reject("missing");
		const v = mosaicNow(state, env, m.id);
		const from = v?.tiles.find((t) => t.group === c.group);
		const to = v && from && nextTile(v.tiles, from, c.axis, c.side);
		if (!to) return reject("no-change", "no group on that side");
		const i = m.children.indexOf(c.group);
		const k = m.children.indexOf(to.group);
		for (const [group, index] of [[c.group, k], [to.group, i]]) {
			const g = layout.nodes[group];
			const instances = g?.kind === "tabs" ? movingInstances(layout, { group }) : g ? childrenOf(g).flatMap((p) => {
				const n = layout.nodes[p];
				return n?.kind === "panel" ? [n.instance] : [];
			}) : [];
			const target = {
				kind: "tile",
				mosaic: m.id,
				index
			};
			for (const instance of instances) {
				const type = typeOfInstance(state, env, instance);
				if (type?.canMove && !type.canMove({
					state,
					instance,
					target
				})) return reject("not-allowed");
			}
		}
		const children = [...m.children];
		children[i] = to.group;
		children[k] = c.group;
		const d = new Draft(layout);
		d.set({
			...m,
			children
		});
		const s = commit(state, env, d);
		const active = layout.nodes[c.group]?.kind === "tabs" ? c.group : s.view.activeGroup;
		return done$6({
			...s,
			view: {
				...s.view,
				activeGroup: active
			}
		}, "mosaic.swap", {
			group: c.group,
			...tileParams(s, env, c.group)
		});
	}
	function presentationAt(layout, env, id) {
		const r = layout.nodes[rootOf(layout, id) ?? ""];
		return r?.kind === "root" ? env.presentations.get(r.presentation) : void 0;
	}
	/** What `mosaic.arrange` would put in a mosaic: the groups under a node, in reading order, and the containers that go. */
	function arrangeable(state, env, node) {
		const layout = activeLayout(state);
		const n = layout.nodes[node];
		const parent = layout.nodes[n?.parent ?? ""];
		if (!n || !parent || n.kind === "panel") return reject("missing");
		if (n.kind === "mosaic") return reject("no-change");
		const pres = presentationAt(layout, env, n.id);
		if (!admits(pres, parent.kind, "mosaic")) return reject("presentation");
		const groups = [];
		const inner = [];
		const visit = (id) => {
			const x = layout.nodes[id];
			if (!x) return true;
			if (x.kind === "tabs" || x.kind === "stack") {
				groups.push(id);
				return admits(pres, "mosaic", x.kind);
			}
			if (x.kind !== "split" && x.kind !== "mosaic") return false;
			inner.push(id);
			return x.children.every(visit);
		};
		if (!visit(n.id) || !groups.length) return reject("invalid", "it has parts a grid cannot hold");
		return {
			groups,
			inner
		};
	}
	/** Every group under a node into an automatic mosaic in its place; what was collapsed opens (hueco 46). */
	function arrange(state, env, c) {
		const what = arrangeable(state, env, c.node);
		if ("ok" in what) return what;
		const { groups, inner } = what;
		const layout = activeLayout(state);
		const n = layout.nodes[c.node];
		const d = new Draft(layout);
		const m = {
			kind: "mosaic",
			id: env.ids(),
			parent: n.parent,
			children: groups,
			columns: "auto",
			cols: [],
			rows: []
		};
		d.replace(n.id, m);
		for (const id of inner) d.remove(id);
		for (const g of groups) d.set({
			...d.need(g),
			parent: m.id
		});
		return done$6(commit(state, env, d), "mosaic.arrange", { count: groups.length });
	}
	/** A mosaic into a split by rows, with the columns and sizes it shows. */
	function split(state, env, c) {
		const layout = activeLayout(state);
		const m = layout.nodes[c.mosaic];
		const parent = layout.nodes[m?.parent ?? ""];
		if (m?.kind !== "mosaic" || !parent) return reject("missing");
		if (!m.children.length) return reject("invalid", "the grid is empty");
		const pres = presentationAt(layout, env, m.id);
		if (!admits(pres, parent.kind, "split") || !m.children.every((g) => admits(pres, "split", layout.nodes[g]?.kind ?? "tabs"))) return reject("presentation");
		const space = state.view.spaces[m.id];
		const v = viewMosaic(layout, state.doc, env, m, space, true);
		const at = new Map(v.tiles.map((t) => [t.group, t]));
		const mean = v.inline.sizes.reduce((a, b) => a + b, 0) / Math.max(1, v.inline.sizes.length);
		const rows = v.block.sizes.map(() => []);
		let row = 0;
		for (const id of m.children) {
			const t = at.get(id);
			if (t) row = t.row;
			const size = t ? v.inline.sizes.slice(t.col, t.col + t.cols).reduce((a, b) => a + b, 0) : mean;
			rows[row]?.push({
				id,
				size
			});
		}
		const d = new Draft(layout);
		const box = (axis, parts, basis) => {
			const [only] = parts;
			if (parts.length === 1 && only) return only.id;
			const s = {
				kind: "split",
				id: env.ids(),
				parent: "",
				axis,
				children: parts.map((p) => p.id),
				sizes: parts.map((p) => p.size),
				basis: basis ?? null
			};
			d.set(s);
			for (const p of parts) d.set({
				...d.need(p.id),
				parent: s.id
			});
			return s.id;
		};
		const top = box("block", rows.map((parts, i) => ({
			parts,
			size: v.block.sizes[i] ?? 1
		})).filter((r) => r.parts.length).map((r) => ({
			id: box("inline", r.parts, space?.inline),
			size: r.size
		})), space?.block);
		d.replace(m.id, d.need(top));
		d.remove(m.id);
		return done$6(commit(state, env, d), "mosaic.split", { count: m.children.length });
	}
	const other = (axis) => axis === "inline" ? "block" : "inline";
	const foldKey = (axis) => axis === "inline" ? "cols" : "rows";
	/** The column or row of a group of a mosaic, or undefined when the group is not shown. */
	function trackOf(state, env, m, group, axis) {
		const v = mosaicNow(state, env, m.id);
		const t = v?.tiles.find((x) => x.group === group);
		if (!v || !t) return void 0;
		return {
			m,
			v,
			axis,
			tracks: v[axis],
			index: axis === "inline" ? t.col : t.row
		};
	}
	function params(t, index) {
		const sizes = t.tracks.sizes;
		const total = sizes.reduce((a, b) => a + b, 0);
		return {
			track: t.axis === "inline" ? "column" : "row",
			index: index + 1,
			share: total > 0 ? (sizes[index] ?? 0) / total : 0
		};
	}
	/** The fold with some tracks collapsed, or none when nothing is. */
	function foldWith(t, folded) {
		const rest = t.v[other(t.axis)].folded;
		if (!folded.length && !rest.length) return void 0;
		const along = [...folded].sort((a, b) => a - b);
		return {
			columns: t.v.inline.sizes.length,
			children: t.m.children,
			groups: t.v.tiles.map((x) => x.group),
			cols: t.axis === "inline" ? along : rest,
			rows: t.axis === "block" ? along : rest
		};
	}
	function withFold(m, fold) {
		const { folded: _f, ...rest } = m;
		return fold ? {
			...rest,
			folded: fold
		} : rest;
	}
	/** Put a mosaic in the state and announce the track that changed. */
	function put(state, env, next, axis, index, key) {
		const d = new Draft(activeLayout(state));
		d.set(next);
		const s = commit(state, env, d);
		const v = mosaicNow(s, env, next.id);
		return done$6(s, key, v ? params({
			axis,
			tracks: v[axis]
		}, index) : {});
	}
	/** New sizes for the tracks of an axis; `folded` are the ones still collapsed. */
	function resized(state, env, t, sizes, folded, key) {
		const k = foldKey(t.axis);
		if (folded.length === t.tracks.folded.length && sizes.every((x, i) => Math.abs(x - (t.tracks.sizes[i] ?? 0)) < 1e-6)) return reject("no-change");
		return put(state, env, {
			...withFold(t.m, foldWith(t, folded)),
			[k]: withWeights(t.m[k], sizes, folded)
		}, t.axis, t.index, key);
	}
	/** Constraints with a track open, if it was collapsed. */
	function openLimits(t, folded) {
		return t.tracks.limits.map((c, i) => folded.includes(i) ? {
			...c,
			visible: false
		} : c);
	}
	function growTrack(state, env, t, by, key) {
		if (!t.v.space) return reject("invalid", "not measured yet");
		const closed = t.tracks.folded.includes(t.index);
		if (by <= 0 && closed) return reject("no-change");
		const c = t.tracks.limits[t.index];
		if (by < 0 && c?.snap && c.min > 0 && (t.tracks.sizes[t.index] ?? 0) + by <= c.min / 2 + .5) {
			const r = collapseTrack(state, env, t);
			if (r.ok) return r;
		}
		const folded = t.tracks.folded.filter((i) => i !== t.index);
		return resized(state, env, t, resizeChild(t.tracks.sizes, openLimits(t, folded), t.index, by), folded, key);
	}
	/** The largest default of the types in it; equal parts when none gives one. */
	function resetTrack(state, env, t) {
		if (!t.v.space) return reject("invalid", "not measured yet");
		const folded = t.tracks.folded.filter((i) => i !== t.index);
		const total = t.tracks.sizes.reduce((a, b) => a + b, 0);
		const want = t.tracks.limits[t.index]?.preferred ?? total / (t.tracks.sizes.length - folded.length);
		return resized(state, env, t, resizeChild(t.tracks.sizes, openLimits(t, folded), t.index, want - (t.tracks.sizes[t.index] ?? 0)), folded, "size.reset");
	}
	function collapseTrack(state, env, t) {
		const now = t.tracks.folded;
		if (now.includes(t.index)) return reject("no-change");
		if (now.length + 1 >= t.tracks.sizes.length) return reject("invalid", "the last one open");
		const fold = foldWith(t, [...now, t.index]);
		const layout = activeLayout(state);
		const next = {
			...t.v,
			inline: {
				...t.v.inline,
				folded: fold.cols
			},
			block: {
				...t.v.block,
				folded: fold.rows
			}
		};
		if (t.v.tiles.filter((x) => (t.axis === "inline" ? x.col : x.row) === t.index || foldedTile(next, x) && !foldedTile(t.v, x)).some((x) => childrenOf(layout.nodes[x.group]).some((p) => {
			const n = layout.nodes[p];
			return n?.kind === "panel" && typeOfInstance(state, env, n.instance)?.size?.collapse === false;
		}))) return reject("invalid", "does not collapse");
		return put(state, env, withFold(t.m, fold), t.axis, t.index, "size.collapse");
	}
	function expandTrack(state, env, t) {
		if (!t.tracks.folded.includes(t.index)) return reject("no-change");
		return put(state, env, withFold(t.m, foldWith(t, t.tracks.folded.filter((i) => i !== t.index))), t.axis, t.index, "size.expand");
	}
	/** `size.set` on a mosaic: one size per column or row it has now, px or proportions. */
	function setTracks(state, env, m, axis, sizes) {
		const v = mosaicNow(state, env, m.id);
		if (!v || !axis) return reject("invalid", "a grid needs an axis");
		if (sizes.length !== v[axis].sizes.length || sizes.some((x) => !Number.isFinite(x) || x < 0) || !sizes.some((x) => x > 0)) return reject("invalid");
		const folded = v[axis].folded.filter((i) => !((sizes[i] ?? 0) > 0));
		const k = foldKey(axis);
		const weights = withWeights(m[k], sizes, folded);
		if (folded.length === v[axis].folded.length && sameWeights(weights.slice(0, sizes.length), weightsOf(m[k], sizes.length))) return reject("no-change");
		return put(state, env, {
			...withFold(m, foldWith({
				m,
				v,
				axis
			}, folded)),
			[k]: weights
		}, axis, 0, "size.set");
	}
	/** Equal columns, equal rows, or both without an axis. What is collapsed stays so. */
	function equalTracks(state, env, m, axis) {
		const v = mosaicNow(state, env, m.id);
		if (!v) return reject("missing");
		let next = m;
		for (const a of axis ? [axis] : ["inline", "block"]) {
			const k = foldKey(a);
			const n = v[a].sizes.length;
			const now = weightsOf(m[k], n);
			const mean = now.reduce((x, y) => x + y, 0) / n;
			if (!sameWeights(now, now.map(() => mean))) next = {
				...next,
				[k]: [...now.map(() => mean), ...m[k].slice(n)]
			};
		}
		if (next === m) return reject("no-change");
		const d = new Draft(activeLayout(state));
		d.set(next);
		return done$6(commit(state, env, d), "size.equalize", axis ? { track: axis === "inline" ? "column" : "row" } : {});
	}
	/** Open what hides a group of a mosaic: its row, and its first column when every one it takes is collapsed. */
	function openTile(state, env, m, group) {
		const v = mosaicNow(state, env, m.id);
		const t = v?.tiles.find((x) => x.group === group);
		if (!v || !t || !foldedTile(v, t)) return state;
		const cols = foldedTile({
			...v,
			block: {
				...v.block,
				folded: []
			}
		}, t) ? v.inline.folded.filter((i) => i !== t.col) : v.inline.folded;
		const rows = v.block.folded.filter((i) => i !== t.row);
		const fold = cols.length || rows.length ? {
			...m.folded,
			cols,
			rows
		} : void 0;
		const d = new Draft(activeLayout(state));
		d.set(withFold(m, fold));
		return withLayout(state, d.finish());
	}
	/**
	* Share given to the column or row a new group makes, from the type's `insert`
	* (hueco 25): `distribute` evens the axis, `take` halves the one of the active
	* group, `auto` the largest; without one, its own weight. Nothing changes when
	* the group went into a row with room.
	*/
	function shareNew(before, after, env, mosaic, insert) {
		if (insert !== "distribute" && insert !== "take" && insert !== "auto") return after;
		const was = mosaicNow(before, env, mosaic);
		const layout = activeLayout(after);
		const m = layout.nodes[mosaic];
		const now = m?.kind === "mosaic" ? viewMosaic(layout, after.doc, env, m, before.view.spaces[mosaic]) : void 0;
		if (!was?.tiles.length || m?.kind !== "mosaic" || !now) return after;
		let next = m;
		for (const axis of ["inline", "block"]) {
			const n = now[axis].sizes.length;
			if (n <= was[axis].sizes.length) continue;
			const k = foldKey(axis);
			const w = weightsOf(m[k], n);
			const last = n - 1;
			if (insert === "distribute") {
				const mean = w.reduce((a, b) => a + b, 0) / n;
				w.fill(mean);
			} else {
				const active = was.tiles.find((t) => t.group === before.view.activeGroup);
				const old = w.slice(0, last);
				const from = insert === "take" && active ? axis === "inline" ? active.col : active.row : old.indexOf(Math.max(...old));
				const half = (w[from] ?? 1) / 2;
				w[from] = half;
				w[last] = half;
			}
			next = {
				...next,
				[k]: [...w, ...m[k].slice(n)]
			};
		}
		if (next === m) return after;
		const d = new Draft(layout);
		d.set(next);
		return withLayout(after, d.finish());
	}
	// ../core/dist/commands/group.js
	function done$5(state, key, params) {
		return {
			ok: true,
			state,
			announce: {
				key,
				params
			}
		};
	}
	function groupNode(layout, id) {
		const g = layout.nodes[id];
		return g?.kind === "tabs" ? g : void 0;
	}
	/**
	* Detach a tab group to move it elsewhere. Its zone stays behind: the last
	* stack of a zone leaves an empty one with its name and role, and the
	* documents role passes to another stack of the zone.
	*/
	function detachGroup(d, env, g) {
		if (lastOfZone(d, g)) {
			const keep = {
				kind: "tabs",
				id: env.ids(),
				parent: g.parent,
				children: [],
				zone: g.zone,
				...g.role ? { role: g.role } : {}
			};
			d.replace(g.id, keep);
			const { role: _r, zone: _z, ...plain } = d.need(g.id);
			d.set(plain);
			return;
		}
		d.detach(g.id);
		if (g.zone !== void 0) {
			if (g.role === "documents") {
				const dock = nestedDockIn(d, g.parent);
				const heir = d.all().find((x) => x.kind === "tabs" && x.id !== g.id && x.zone === g.zone && nestedDockIn(d, x.id) === dock);
				if (heir) d.set({
					...heir,
					role: "documents"
				});
			}
			const { role: _r, zone: _z, ...plain } = d.need(g.id);
			d.set(plain);
		}
	}
	function moveGroup(state, env, c) {
		const layout = activeLayout(state);
		const g = groupNode(layout, c.group);
		if (!g) return reject("missing");
		if (!checkTarget(state, env, { group: c.group }, c.to)) return reject("invalid-target");
		const d = new Draft(layout);
		detachGroup(d, env, g);
		const landed = attach(d, env, d.need(g.id), c.to, void 0, boardHintsOf(state, env, layout, { group: g.id }));
		const s = revealHosts(commit(state, env, d), env, landed);
		const zone = c.to.kind === "zone" ? c.to.zone : s.doc.layouts[s.view.layout]?.nodes[landed]?.zone;
		return done$5({
			...s,
			view: {
				...s.view,
				activeGroup: landed
			}
		}, "group.move", {
			group: landed,
			target: c.to.kind,
			...zone !== void 0 ? { zone } : {},
			...c.to.kind === "tile" ? tileParams(s, env, landed) : {}
		});
	}
	function maximize(state, env, c) {
		const layout = activeLayout(state);
		if (c.group !== null && !groupNode(layout, c.group)) return reject("missing");
		const at = layout.nodes[(c.group !== null ? rootOf(layout, c.group) : c.root) ?? ""];
		if (c.group === null && c.root !== void 0 && at?.kind !== "root") return reject("missing");
		const nested = at?.kind === "root" && at.place.type === "nested" ? at : void 0;
		if (((nested ? nested.maximized : layout.maximized) ?? null) === c.group) return reject("no-change");
		let s;
		if (nested) {
			const { maximized: _m, ...rest } = nested;
			const d = new Draft(layout);
			d.set(c.group === null ? rest : {
				...rest,
				maximized: c.group
			});
			s = commit(state, env, d);
		} else if (c.group === null) {
			const { maximized: _m, ...rest } = layout;
			s = commit(state, env, new Draft(rest));
		} else s = commit(state, env, new Draft(layout), { maximized: c.group });
		if (c.group === null) return done$5(s, "group.maximize", { value: false });
		return done$5(revealHosts(s, env, c.group), "group.maximize", {
			group: c.group,
			value: true
		});
	}
	function focusMode(state, env, c) {
		const layout = activeLayout(state);
		if (!!layout.focusMode === c.on) return reject("no-change");
		const s = commit(state, env, new Draft(layout), { focusMode: c.on });
		const active = state.view.activeGroup;
		return done$5(c.on && active ? unfold(s, env, active) : s, "group.focusMode", { value: c.on });
	}
	function editGroup(state, env, id, edit) {
		const layout = activeLayout(state);
		const g = groupNode(layout, id);
		if (!g) return null;
		const next = edit(g);
		if (!next || next === g) return null;
		const d = new Draft(layout);
		d.set(next);
		return commit(state, env, d);
	}
	function lock(state, env, c) {
		const g = groupNode(activeLayout(state), c.group);
		if (!g) return reject("missing");
		if (!!g.locked === c.locked) return reject("no-change");
		const s = editGroup(state, env, c.group, (x) => {
			if (c.locked) return {
				...x,
				locked: true
			};
			const { locked: _l, ...rest } = x;
			return rest;
		});
		return s ? done$5(s, "group.lock", {
			group: c.group,
			value: c.locked
		}) : reject("no-change");
	}
	function header(state, env, c) {
		const g = groupNode(activeLayout(state), c.group);
		if (!g) return reject("missing");
		if ((g.header ?? "block-start") === c.position) return reject("no-change");
		const s = editGroup(state, env, c.group, (x) => ({
			...x,
			header: c.position
		}));
		return s ? done$5(s, "group.header", {
			group: c.group,
			value: c.position
		}) : reject("no-change");
	}
	function singleTab(state, env, c) {
		const g = groupNode(activeLayout(state), c.group);
		if (!g) return reject("missing");
		if (!!g.singleTab === c.on) return reject("no-change");
		const s = editGroup(state, env, c.group, (x) => {
			if (c.on) return {
				...x,
				singleTab: true
			};
			const { singleTab: _s, ...rest } = x;
			return rest;
		});
		return s ? done$5(s, "group.singleTab", {
			group: c.group,
			value: c.on
		}) : reject("no-change");
	}
	/** Tabs a user can reach in a group: placed, not hidden, known. */
	function reachableTabs(state, env, layout, g) {
		return g.children.flatMap((c) => {
			const p = layout.nodes[c];
			return p?.kind === "panel" && !p.hidden && isKnown(state, env, p.instance) ? [p.instance] : [];
		});
	}
	function activateIn(state, env, group, pick, key) {
		const layout = activeLayout(state);
		const g = groupNode(layout, group);
		if (!g) return reject("missing");
		const tabs = reachableTabs(state, env, layout, g);
		if (!tabs.length) return reject("missing");
		const i = pick(tabs, tabs.indexOf(layout.active[g.id] ?? ""));
		const instance = tabs[i];
		if (instance === void 0) return reject("missing");
		const d = new Draft(layout);
		d.setActive(g.id, instance);
		const set = commit(state, env, d);
		const s = hostChain(layout, g.id).length ? revealHosts(set, env, g.id) : set;
		return done$5({
			...s,
			view: {
				...s.view,
				activeGroup: g.id
			}
		}, key, {
			group: g.id,
			instance,
			index: i
		});
	}
	function tab(state, env, c) {
		return activateIn(state, env, c.group, () => c.index, "group.tab");
	}
	function nextTab(state, env, c) {
		return activateIn(state, env, c.group, (t, cur) => (cur + 1) % t.length, "group.nextTab");
	}
	function prevTab(state, env, c) {
		return activateIn(state, env, c.group, (t, cur) => cur <= 0 ? t.length - 1 : cur - 1, "group.prevTab");
	}
	function instancesOf(layout, g) {
		return g.children.flatMap((c) => {
			const p = layout.nodes[c];
			return p?.kind === "panel" ? [p.instance] : [];
		});
	}
	function createTabGroup(state, env, c) {
		const layout = activeLayout(state);
		const g = groupNode(layout, c.group);
		if (!g) return reject("missing");
		const members = instancesOf(layout, g).filter((i) => c.members.includes(i));
		if (!members.length || members.length !== new Set(c.members).size) return reject("invalid", "members must be tabs of the group");
		const id = env.ids();
		const others = (g.tabGroups ?? []).map((t) => ({
			...t,
			members: t.members.filter((m) => !members.includes(m))
		}));
		const panels = g.children.map((ch) => layout.nodes[ch]);
		const firstAt = panels.findIndex((p) => members.includes(p.instance));
		const inGroup = panels.filter((p) => members.includes(p.instance));
		const rest = panels.filter((p) => !members.includes(p.instance));
		const before = rest.filter((p) => panels.indexOf(p) < firstAt);
		const after = rest.filter((p) => panels.indexOf(p) > firstAt);
		const children = [
			...before,
			...inGroup,
			...after
		].map((p) => p.id);
		const tg = {
			id,
			name: c.name,
			color: c.color,
			members
		};
		const d = new Draft(layout);
		d.set({
			...g,
			children,
			tabGroups: [...others, tg]
		});
		return done$5(commit(state, env, d), "tabGroup.create", {
			group: g.id,
			value: id
		});
	}
	function editTabGroup(state, env, group, tg, edit) {
		return editGroup(state, env, group, (g) => {
			const list = g.tabGroups ?? [];
			const i = list.findIndex((t) => t.id === tg);
			const cur = list[i];
			if (!cur) return null;
			const next = edit(cur);
			if (next === cur) return null;
			const tabGroups = next ? list.map((t, k) => k === i ? next : t) : list.filter((_, k) => k !== i);
			if (tabGroups.length) return {
				...g,
				tabGroups
			};
			const { tabGroups: _t, ...plain } = g;
			return plain;
		});
	}
	function updateTabGroup(state, env, c) {
		const s = editTabGroup(state, env, c.group, c.tabGroup, (t) => ({
			...t,
			...c.name !== void 0 ? { name: c.name } : {},
			...c.color !== void 0 ? { color: c.color } : {}
		}));
		return s ? done$5(s, "tabGroup.update", {
			group: c.group,
			value: c.tabGroup
		}) : reject("missing");
	}
	function collapseTabGroup(state, env, c) {
		const s = editTabGroup(state, env, c.group, c.tabGroup, (t) => {
			if (!!t.collapsed === c.collapsed) return t;
			if (c.collapsed) return {
				...t,
				collapsed: true
			};
			const { collapsed: _c, ...rest } = t;
			return rest;
		});
		return s ? done$5(s, "tabGroup.collapse", {
			group: c.group,
			value: c.collapsed
		}) : reject("no-change");
	}
	function ungroup(state, env, c) {
		const s = editTabGroup(state, env, c.group, c.tabGroup, () => null);
		return s ? done$5(s, "tabGroup.ungroup", {
			group: c.group,
			value: c.tabGroup
		}) : reject("missing");
	}
	// ../core/dist/model/settle.js
	/**
	* Without the nested docks that have no host in the layout, nor a second one
	* for the same host: their panels are left unplaced (`diseno-presentaciones.md`, 10, hueco 16).
	*/
	function settleDocks(layout) {
		const l = layout;
		if (!Array.isArray(l.roots)) return layout;
		const nested = l.roots.flatMap((r) => {
			const n = l.nodes[r];
			return n?.kind === "root" && n.place?.type === "nested" ? [{
				id: r,
				host: n.place.host
			}] : [];
		});
		if (!nested.length) return layout;
		const d = new Draft(l);
		for (let changed = true; changed;) {
			changed = false;
			const seen = /* @__PURE__ */ new Set();
			for (const { id, host } of nested) {
				if (!d.has(id)) continue;
				if (d.all().some((n) => n.kind === "panel" && n.instance === host) && !seen.has(host)) {
					seen.add(host);
					continue;
				}
				d.dropSubtree(id);
				changed = true;
			}
		}
		return d.finish();
	}
	/**
	* A layout with its boards settled, its mosaics corrected and one dock per
	* host: on load and from factory layouts, before the checks
	* (`diseno-presentaciones.md`, 8, hueco 23, 9, hueco 44, and 10, hueco 16).
	* Same layout if nothing changes.
	*/
	function settleLayout(layout) {
		const l = settleGrids(settleDocks(layout));
		let nodes;
		for (const [id, n] of Object.entries(l.nodes)) {
			const m = n;
			if (m?.kind !== "mosaic" || !Array.isArray(m.children)) continue;
			const fixed = normalMosaic(m, (g) => hiddenGroup(g, (k) => l.nodes[k]));
			if (fixed === m) continue;
			nodes ??= { ...l.nodes };
			nodes[id] = fixed;
		}
		return nodes ? {
			...l,
			nodes
		} : l;
	}
	// ../core/dist/commands/layout.js
	function done$4(state, key, params) {
		return {
			ok: true,
			state,
			announce: {
				key,
				params
			}
		};
	}
	const same$2 = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
	/**
	* Who already has a name, compared without case and outer spaces
	* (`diseno-ajustes.md`, C): a factory layout, never replaced, or an own one
	* other than `except`.
	*/
	function nameOwner(state, env, name, except) {
		for (const [id, f] of env.factories) if (same$2(textOf(f.name ?? ""), name)) return {
			kind: "factory",
			layout: id
		};
		for (const l of Object.values(state.doc.layouts)) {
			if (l.origin || l.id === except || l.name === void 0) continue;
			if (same$2(l.name, name)) return {
				kind: "own",
				layout: l.id
			};
		}
	}
	/** Details a refused name carries, for the DOM layer to say why. */
	const NAME_TAKEN = "name-taken";
	/** Detail of a refused layout name: it belongs to a factory layout. */
	const FACTORY_NAME = "factory-name";
	/** Add instance records a built layout needs and the table lacks. */
	function ensureInstances(doc, built, env) {
		let instances;
		for (const [id, type] of Object.entries(built.instances)) {
			if (doc.instances[id]) continue;
			instances ??= { ...doc.instances };
			const t = env.types.get(type);
			instances[id] = {
				type,
				stateVersion: t ? typeVersion(t) : 1
			};
		}
		return instances ? {
			...doc,
			instances
		} : doc;
	}
	function focusGroup(state, env, c) {
		const layout = activeLayout(state);
		if (layout.nodes[c.group]?.kind !== "tabs") return reject("missing");
		if (state.view.activeGroup === c.group) return reject("no-change");
		const s = hostChain(layout, c.group).length ? revealHosts(state, env, c.group) : state;
		return done$4({
			...s,
			view: {
				...s.view,
				activeGroup: c.group
			}
		}, "focus.group", { group: c.group });
	}
	/** «Go to outer dock»: to the group of the host, or only to the host when it is in an accordion (`diseno-presentaciones.md`, 10, 7). */
	function parentDock(state, _env) {
		const layout = activeLayout(state);
		const at = state.view.activeGroup;
		const host = at !== null ? hostAbove(layout, at) : void 0;
		const holder = host !== void 0 ? holderOf(layout, host) : void 0;
		if (host === void 0 || !holder) return reject("no-change", "in the main dock");
		return done$4(holder.kind === "tabs" ? {
			...state,
			view: {
				...state.view,
				activeGroup: holder.id
			}
		} : state, "focus.parentDock", {
			instance: host,
			level: levelOf(layout, holder.id),
			...holder.kind === "tabs" ? { group: holder.id } : {}
		});
	}
	function cycleGroup(state, env, step, key) {
		const order = readingOrder(state, env);
		if (!order.length) return reject("missing");
		const cur = order.findIndex((o) => o.group === state.view.activeGroup);
		const next = order[cur < 0 ? step > 0 ? 0 : order.length - 1 : (cur + step + order.length) % order.length];
		return done$4({
			...state,
			view: {
				...state.view,
				activeGroup: next.group
			}
		}, key, {
			group: next.group,
			level: next.level
		});
	}
	function nextGroup(state, env) {
		return cycleGroup(state, env, 1, "focus.nextGroup");
	}
	function prevGroup(state, env) {
		return cycleGroup(state, env, -1, "focus.prevGroup");
	}
	/** Make a layout active for the current width, then place documents it lacks. */
	/**
	* Make a layout the active one. Its separate windows come as floating windows
	* that «Reopen» opens again: a switch is not always a gesture, and one gesture
	* opens one window (`diseno-presentaciones.md`, 6, hueco 1). `keepWindows`
	* keeps them, for a copy of the layout whose windows are open now. `from`: the
	* layout shown until now, for what was open inside a host.
	*/
	function activate$1(state, env, layout, keepWindows = false, from = state.doc.layouts[state.view.layout]) {
		const l = state.doc.layouts[layout];
		const arriving = l && !keepWindows ? windowsToFloating$1(l) : l;
		const layouts = arriving && arriving !== l ? {
			...state.doc.layouts,
			[layout]: arriving
		} : state.doc.layouts;
		return reconcile({
			doc: {
				...state.doc,
				layouts,
				byWidth: {
					...state.doc.byWidth,
					[state.view.widthClass]: layout
				}
			},
			view: {
				...state.view,
				layout,
				activeGroup: null,
				peek: null,
				spaces: {}
			}
		}, env, from);
	}
	function switchLayout(state, env, c) {
		if (!state.doc.layouts[c.layout]) return reject("missing");
		if (state.view.layout === c.layout) return reject("no-change");
		return done$4(activate$1(state, env, c.layout), "layout.switch", { layout: c.layout });
	}
	function saveAs(state, env, c) {
		const name = c.name.trim();
		if (!name) return reject("invalid", "empty name");
		const cur = activeLayout(state);
		if (c.replace !== void 0) {
			const old = state.doc.layouts[c.replace];
			if (!old) return reject("missing");
			if (old.origin) return reject("not-allowed", "factory layouts are not replaced");
		}
		const owner = nameOwner(state, env, name, c.replace);
		if (owner) return reject("invalid", owner.kind === "factory" ? FACTORY_NAME : NAME_TAKEN);
		const id = c.replace ?? env.ids();
		const { origin: _o, touched: _t, locked: _l, ...rest } = cur;
		const copy = {
			...rest,
			id,
			name
		};
		return done$4(activate$1({
			...state,
			doc: {
				...state.doc,
				layouts: {
					...state.doc.layouts,
					[id]: copy
				},
				order: state.doc.order.includes(id) ? state.doc.order : [...state.doc.order, id]
			}
		}, env, id, true), "layout.saveAs", {
			layout: id,
			value: name
		});
	}
	function reset$1(state, env) {
		const cur = activeLayout(state);
		if (!cur.origin) return reject("invalid", "own layouts have no factory layout");
		const def = env.factories.get(cur.origin.factory);
		if (!def) return reject("missing", `factory layout ${cur.origin.factory}`);
		const built = buildLayout(def);
		const fresh = settleLayout(windowsToFloating$1({
			...built.layout,
			id: cur.id
		}));
		const doc = ensureInstances(state.doc, built, env);
		return done$4(reconcile({
			...state,
			doc: {
				...doc,
				layouts: {
					...doc.layouts,
					[cur.id]: fresh
				}
			}
		}, env, cur, { lost: /* @__PURE__ */ new Set() }), "layout.reset", { layout: cur.id });
	}
	function lockLayout(state, _env, c) {
		const cur = activeLayout(state);
		if (!!cur.locked === c.locked) return reject("no-change");
		const { locked: _l, ...rest } = cur;
		const next = c.locked ? {
			...rest,
			locked: true
		} : rest;
		return done$4({
			...state,
			doc: {
				...state.doc,
				layouts: {
					...state.doc.layouts,
					[cur.id]: next
				}
			}
		}, "layout.lock", {
			layout: cur.id,
			value: c.locked
		});
	}
	function renameLayout(state, env, c) {
		const l = state.doc.layouts[c.layout];
		if (!l) return reject("missing");
		if (l.origin) return reject("not-allowed", "only own layouts are renamed");
		const name = c.name.trim();
		if (!name) return reject("invalid", "empty name");
		if (l.name === name) return reject("no-change");
		const owner = nameOwner(state, env, name, l.id);
		if (owner) return reject("invalid", owner.kind === "factory" ? FACTORY_NAME : NAME_TAKEN);
		return done$4({
			...state,
			doc: {
				...state.doc,
				layouts: {
					...state.doc.layouts,
					[l.id]: {
						...l,
						name
					}
				}
			}
		}, "layout.rename", {
			layout: l.id,
			value: name
		});
	}
	/** Default layout of a width class: the factory layout the app marks for it, else the first in order. */
	function defaultLayoutFor(doc, env, width, except) {
		for (const [id, def] of env.factories) if (id !== except && def.widths?.includes(width) && doc.layouts[id]) return id;
		return doc.order.find((id) => id !== except && doc.layouts[id]);
	}
	function removeLayout(state, env, c) {
		const l = state.doc.layouts[c.layout];
		if (!l) return reject("missing");
		if (l.origin) return reject("not-allowed", "only own layouts are removed");
		const { [l.id]: _gone, ...layouts } = state.doc.layouts;
		const order = state.doc.order.filter((x) => x !== l.id);
		let doc = {
			...state.doc,
			layouts,
			order
		};
		const byWidth = {};
		for (const [w, id] of Object.entries(state.doc.byWidth)) {
			const repl = id === l.id ? defaultLayoutFor(doc, env, w) : id;
			if (repl) byWidth[w] = repl;
		}
		doc = {
			...doc,
			byWidth
		};
		if (!Object.keys(layouts).length) return reject("invalid", "the last layout cannot be removed");
		let s = {
			...state,
			doc
		};
		if (state.view.layout === l.id) {
			const next = byWidth[state.view.widthClass] ?? order[0];
			if (!next) return reject("invalid");
			s = activate$1(s, env, next, false, l);
		}
		return done$4(s, "layout.remove", {
			layout: l.id,
			value: l.name ?? ""
		});
	}
	/** Differences of preferences from the defaults. */
	function prefsDiff(prefs, defaults) {
		const out = {};
		for (const k of Object.keys(prefs)) if (k === "shortcuts") {
			const sc = {};
			const empty = (x) => !x || x.length === 0;
			for (const [id, chords] of Object.entries(prefs.shortcuts)) {
				const def = defaults.shortcuts[id];
				if (!(empty(chords) && empty(def) || !!chords && !!def && chords.length === def.length && chords.every((x, i) => x === def[i]))) sc[id] = chords;
			}
			if (Object.keys(sc).length) out.shortcuts = sc;
		} else if (prefs[k] !== defaults[k]) out[k] = prefs[k];
		return out;
	}
	/** Effective preferences: defaults with the saved differences. */
	function effectivePrefs(doc, defaults) {
		return {
			...defaults,
			...doc.prefs,
			shortcuts: {
				...defaults.shortcuts,
				...doc.prefs.shortcuts
			}
		};
	}
	function setPrefs(state, env, c) {
		const cur = effectivePrefs(state.doc, env.prefDefaults);
		const prefs = prefsDiff({
			...cur,
			...c.prefs,
			shortcuts: {
				...cur.shortcuts,
				...c.prefs.shortcuts
			}
		}, env.prefDefaults);
		if (JSON.stringify(prefs) === JSON.stringify(state.doc.prefs)) return reject("no-change");
		return done$4({
			...state,
			doc: {
				...state.doc,
				prefs
			}
		}, "prefs.set", { value: Object.keys(c.prefs).join(",") });
	}
	// ../core/dist/commands/panel.js
	function done$3(state, key, params) {
		return {
			ok: true,
			state,
			announce: {
				key,
				params
			}
		};
	}
	/** Place an instance that is not in the active layout at a target (or its default, in the dock of `within` if given). */
	function placeNew(state, env, instance, at, within) {
		const type = typeOfInstance(state, env, instance);
		const layout = activeLayout(state);
		if (!at && within !== void 0 && !nestedRoot(layout, within)) return reject("missing", `no dock inside ${within}`);
		const target = at ?? defaultTarget(state, env, instance, within);
		if (!target) return reject("invalid-target", "no place for the panel");
		if (at) {
			if (at.kind === "group" && layout.nodes[at.group]?.locked) return reject("locked-group");
			if (!checkTarget(state, env, { instance }, at, { ignoreLock: true })) return reject("invalid-target");
		}
		const d = new Draft(layout);
		const node = {
			kind: "panel",
			id: env.ids(),
			parent: "",
			instance
		};
		d.set(node);
		const group = attach(d, env, node, target, type?.insert, type?.board);
		if (type?.insert === "hidden") d.set({
			...d.need(node.id),
			hidden: true
		});
		const committed = commit(state, env, d);
		const shared = target.kind === "tile" ? shareNew(state, committed, env, target.mosaic, type?.insert) : committed;
		const placed = type?.hostsDock ? ensureDocks(shared, env) : shared;
		const s = type?.insert === "hidden" ? placed : revealHosts(placed, env, group);
		return done$3({
			...s,
			view: {
				...s.view,
				activeGroup: group
			}
		}, "panel.open", {
			instance,
			group,
			target: target.kind,
			...target.kind === "tile" ? tileParams(s, env, group) : {}
		});
	}
	function open(state, env, c) {
		const type = env.types.get(c.panelType);
		if (!type) return reject("unknown-type", c.panelType);
		const instance = c.instance ?? (type.single ? type.id : env.ids());
		const existing = state.doc.instances[instance];
		if (existing) {
			if (existing.type !== type.id) return reject("invalid", `instance ${instance} has another type`);
			return show$1(state, env, {
				type: "panel.show",
				instance
			}, c.at, c.within);
		}
		const record = {
			type: type.id,
			stateVersion: typeVersion(type),
			...c.state !== void 0 ? { state: c.state } : {},
			...c.title !== void 0 ? { title: c.title } : {}
		};
		const s0 = withInstance(state, instance, type.id, typeVersion(type));
		return placeNew({
			...s0,
			doc: {
				...s0.doc,
				instances: {
					...s0.doc.instances,
					[instance]: record
				}
			}
		}, env, instance, c.at, c.within);
	}
	function show$1(state, env, c, at, within) {
		if (!state.doc.instances[c.instance]) return reject("missing");
		if (!isKnown(state, env, c.instance)) return reject("unknown-type");
		const layout = activeLayout(state);
		const p = panelNode(layout, c.instance);
		if (!p) {
			const r = placeNew(state, env, c.instance, at, within);
			return r.ok ? done$3(r.state, "panel.show", r.announce.params) : r;
		}
		if (hostChain(layout, p.id).some((h) => !isKnown(state, env, h))) {
			const out = new Draft(layout);
			out.detach(p.id);
			out.remove(p.id);
			const r = placeNew(commit(state, env, out), env, c.instance, void 0);
			return r.ok ? done$3(r.state, "panel.show", r.announce.params) : r;
		}
		const d = new Draft(layout);
		unhide(d, p);
		const g = d.need(p.parent);
		if (g.kind === "tabs") d.setActive(g.id, c.instance);
		const s = reveal$1(commit(state, env, d), env, p.parent);
		if (!(s !== state || p.hidden) && layout.active[p.parent] === c.instance) return done$3(s, "panel.show", {
			instance: c.instance,
			group: p.parent
		});
		return done$3({
			...s,
			view: {
				...s.view,
				activeGroup: g.kind === "tabs" ? g.id : s.view.activeGroup
			}
		}, "panel.show", {
			instance: c.instance,
			group: p.parent
		});
	}
	function hide(state, env, c) {
		const layout = activeLayout(state);
		const p = panelNode(layout, c.instance);
		if (!p) return reject("missing");
		if (p.hidden) return reject("no-change");
		const d = new Draft(layout);
		d.set({
			...p,
			hidden: true
		});
		return done$3(commit(state, env, d), "panel.hide", {
			instance: c.instance,
			group: p.parent
		});
	}
	/** Remove an instance from the table and from every layout. */
	function removeInstance(state, env, instance) {
		const layouts = {};
		for (const [id, l] of Object.entries(state.doc.layouts)) {
			const p = panelNode(l, instance);
			if (!p) {
				layouts[id] = l;
				continue;
			}
			const d = new Draft(l);
			d.detach(p.id);
			d.remove(p.id);
			layouts[id] = cleanup(d.finish(), env);
		}
		const { [instance]: _gone, ...instances } = state.doc.instances;
		return {
			...state,
			doc: {
				...state.doc,
				instances,
				layouts
			}
		};
	}
	/**
	* The documents that go when an instance closes, in the order they are asked:
	* those in its dock, from the inside out, and itself last. None when closing
	* it only hides it (`diseno-presentaciones.md`, 10, 13).
	*/
	function closesWith(state, env, instance) {
		if (!typeOfInstance(state, env, instance)?.document) return [];
		return [...panelsInside(activeLayout(state), instance).map((p) => p.instance).filter((i) => typeOfInstance(state, env, i)?.document), instance];
	}
	/** The document that keeps an instance from closing: itself, or one in its dock, whose type forbids it. */
	function closeBlocker(state, env, instance) {
		if (!allows(typeOfInstance(state, env, instance), "close")) return instance;
		return closesWith(state, env, instance).find((i) => !allows(typeOfInstance(state, env, i), "close"));
	}
	/** Close: documents are removed for real, with those in their dock; other panels are hidden. The async veto runs in the dock. */
	function close(state, env, c) {
		const inst = state.doc.instances[c.instance];
		if (!inst) return reject("missing");
		const type = env.types.get(inst.type);
		const blocker = closeBlocker(state, env, c.instance);
		if (blocker !== void 0) return blocker === c.instance ? reject("not-allowed") : reject("not-allowed", `${blocker} cannot close`);
		if (!type?.document) {
			const r = hide(state, env, {
				type: "panel.hide",
				instance: c.instance
			});
			return r.ok ? done$3(r.state, "panel.close", {
				instance: c.instance,
				value: false
			}) : r;
		}
		const layout = activeLayout(state);
		const group = groupOf(layout, c.instance)?.id;
		const going = closesWith(state, env, c.instance);
		const gone = new Set(going);
		const hidden = panelsInside(layout, c.instance).filter((p) => !gone.has(p.instance) && !p.hidden && isKnown(state, env, p.instance)).length;
		let s = state;
		for (const i of going) s = removeInstance(s, env, i);
		return done$3(s, "panel.close", {
			instance: c.instance,
			...group ? { group } : {},
			value: true,
			...going.length > 1 ? { documents: going.length - 1 } : {},
			...hidden > 0 ? { hidden } : {}
		});
	}
	function activate(state, env, c) {
		const layout = activeLayout(state);
		const p = panelNode(layout, c.instance);
		if (!p || p.hidden) return reject("missing");
		const g = layout.nodes[p.parent];
		if (g?.kind !== "tabs") return reject("invalid");
		const d = new Draft(layout);
		d.setActive(g.id, c.instance);
		const s = reveal$1(commit(state, env, d), env, g.id);
		return done$3({
			...s,
			view: {
				...s.view,
				activeGroup: g.id
			}
		}, "panel.activate", {
			instance: c.instance,
			group: g.id
		});
	}
	function rename(state, env, c) {
		const inst = state.doc.instances[c.instance];
		if (!inst) return reject("missing");
		if (!env.types.get(inst.type)?.rename) return reject("not-allowed");
		const title = c.title?.trim();
		const { title: _t, ...rest } = inst;
		const next = title ? {
			...rest,
			title
		} : rest;
		return done$3({
			...state,
			doc: {
				...state.doc,
				instances: {
					...state.doc.instances,
					[c.instance]: next
				}
			}
		}, "panel.rename", {
			instance: c.instance,
			value: title ?? ""
		});
	}
	function pin(state, env, c) {
		const layout = activeLayout(state);
		const p = panelNode(layout, c.instance);
		if (!p) return reject("missing");
		if (!allows(typeOfInstance(state, env, c.instance), "pin")) return reject("not-allowed");
		if (!!p.pinned === c.pinned) return reject("no-change");
		const d = new Draft(layout);
		if (c.pinned) d.set({
			...p,
			pinned: true
		});
		else {
			const { pinned: _p, ...rest } = p;
			d.set(rest);
		}
		return done$3(commit(state, env, d), "panel.pin", {
			instance: c.instance,
			group: p.parent,
			value: c.pinned
		});
	}
	function move(state, env, c) {
		if (!state.doc.instances[c.instance]) return reject("missing");
		const layout = activeLayout(state);
		const p = panelNode(layout, c.instance);
		if (!p) {
			const r = placeNew(state, env, c.instance, c.to);
			return r.ok ? done$3(r.state, "panel.move", r.announce.params) : r;
		}
		if (!checkTarget(state, env, { instance: c.instance }, c.to)) return reject("invalid-target");
		const own = c.to.kind === "tile" && !p.hidden ? ownTile(layout, { instance: c.instance }, c.to.mosaic) : void 0;
		if (own !== void 0) {
			const r = moveGroup(state, env, {
				type: "group.move",
				group: own,
				to: c.to
			});
			return r.ok ? done$3(r.state, "panel.move", {
				...r.announce.params,
				instance: c.instance
			}) : r;
		}
		const d = new Draft(layout);
		d.detach(p.id);
		const { hidden: _h, ...shown } = d.need(p.id);
		d.set(shown);
		const moved = typeOfInstance(state, env, c.instance);
		const group = attach(d, env, shown, c.to, moved?.insert, moved?.board);
		const committed = commit(state, env, d);
		const s = revealHosts(c.to.kind === "tile" ? shareNew(state, committed, env, c.to.mosaic, moved?.insert) : committed, env, group);
		const zone = s.doc.layouts[s.view.layout]?.nodes[group]?.zone;
		return done$3({
			...s,
			view: {
				...s.view,
				activeGroup: group
			}
		}, "panel.move", {
			instance: c.instance,
			group,
			target: c.to.kind,
			...c.to.kind === "zone" ? { zone: c.to.zone } : zone !== void 0 && c.to.kind === "beside" ? { zone } : {},
			...c.to.kind === "group" && c.to.index !== void 0 ? { index: c.to.index } : {},
			...c.to.kind === "tile" ? tileParams(s, env, group) : {}
		});
	}
	function removeUnknown(state, env, c) {
		if (!state.doc.instances[c.instance]) return reject("missing");
		if (isKnown(state, env, c.instance)) return reject("not-allowed", "the panel type is registered");
		return done$3(removeInstance(state, env, c.instance), "panel.removeUnknown", { instance: c.instance });
	}
	// ../core/dist/commands/window.js
	function done$2(state, key, params) {
		return {
			ok: true,
			state,
			announce: {
				key,
				params
			}
		};
	}
	function rootNode(layout, id) {
		const r = layout.nodes[id];
		return r?.kind === "root" ? r : void 0;
	}
	function nextZ(layout) {
		let z = 0;
		for (const r of layout.roots) {
			const n = layout.nodes[r];
			if (n?.kind === "root" && n.place.type === "floating") z = Math.max(z, n.place.z + 1);
		}
		return z;
	}
	/** Move a panel or a group to a target (the shared path of float, detach and dock). */
	function moveTo(state, env, what, t, key) {
		if (!checkTarget(state, env, what, t)) return reject("invalid-target");
		const layout = activeLayout(state);
		const d = new Draft(layout);
		let node;
		let insert;
		const board = boardHintsOf(state, env, layout, what);
		if ("instance" in what) {
			const p = panelNode(layout, what.instance);
			if (!p) return reject("missing");
			d.detach(p.id);
			const { hidden: _h, ...shown } = p;
			node = shown;
			d.set(node);
			insert = typeOfInstance(state, env, what.instance)?.insert;
		} else {
			const g = layout.nodes[what.group];
			if (g?.kind !== "tabs") return reject("missing");
			detachGroup(d, env, g);
			node = d.need(g.id);
		}
		const group = attach(d, env, node, t, insert, board);
		const s = commit(state, env, d);
		return done$2({
			...s,
			view: {
				...s.view,
				activeGroup: group
			}
		}, key, {
			group,
			target: t.kind
		});
	}
	/** Where something comes from, for «Dock» to put it back (`diseno-presentaciones.md`, 5, A). */
	function originOf(layout, what) {
		let g;
		if ("instance" in what) {
			const p = panelNode(layout, what.instance);
			if (!p) return void 0;
			const parent = layout.nodes[p.parent];
			if (parent?.kind === "stack") return {
				kind: "stack",
				stack: parent.id,
				index: parent.children.indexOf(p.id)
			};
			if (parent?.kind === "tabs" && parent.children.length > 1) return {
				kind: "group",
				group: parent.id,
				index: parent.children.indexOf(p.id)
			};
			g = parent;
		} else g = layout.nodes[what.group];
		if (g?.kind !== "tabs") return void 0;
		if (g.zone !== void 0) {
			const dock = dockRoot(layout, g.id);
			return {
				kind: "zone",
				zone: g.zone,
				...dock?.place.type === "nested" ? { root: dock.id } : {}
			};
		}
		const parent = g.parent !== null ? layout.nodes[g.parent] : void 0;
		if (parent?.kind === "split") {
			const i = parent.children.indexOf(g.id);
			const next = parent.children[i + 1];
			const prev = parent.children[i - 1];
			const total = parent.sizes.reduce((a, b) => a + b, 0);
			const share = total > 0 ? { share: (parent.sizes[i] ?? 0) / total } : {};
			if (next !== void 0) return {
				kind: "beside",
				node: next,
				axis: parent.axis,
				side: "start",
				...share
			};
			if (prev !== void 0) return {
				kind: "beside",
				node: prev,
				axis: parent.axis,
				side: "end",
				...share
			};
		}
		if (parent?.kind === "grid") return {
			kind: "cell",
			grid: parent.id,
			cell: parent.cells[parent.children.indexOf(g.id)]
		};
		if (parent?.kind === "mosaic") {
			const i = parent.children.indexOf(g.id);
			const next = parent.children[i + 1];
			const prev = parent.children[i - 1];
			const near = next !== void 0 ? {
				group: next,
				side: "start"
			} : prev !== void 0 ? {
				group: prev,
				side: "end"
			} : void 0;
			return {
				kind: "tile",
				mosaic: parent.id,
				index: i,
				...near ? { near } : {}
			};
		}
		if (parent?.kind === "root") return {
			kind: "root",
			root: parent.id
		};
	}
	/**
	* The target an origin stands for now. «Beside» a group that is in a mosaic
	* since is a place before or after it; a place in a mosaic that is gone, beside
	* the group that was next to it (`diseno-presentaciones.md`, 9, hueco 46).
	*/
	function originTarget(layout, o) {
		if (o.kind === "tile") {
			const m = layout.nodes[o.mosaic];
			if (m?.kind === "mosaic") return {
				kind: "tile",
				mosaic: m.id,
				index: Math.min(o.index, m.children.length)
			};
			return o.near ? originTarget(layout, {
				kind: "beside",
				node: o.near.group,
				axis: "inline",
				side: o.near.side
			}) : void 0;
		}
		if (o.kind === "beside") {
			const m = layout.nodes[layout.nodes[o.node]?.parent ?? ""];
			if (m?.kind === "mosaic") return {
				kind: "tile",
				mosaic: m.id,
				index: m.children.indexOf(o.node) + (o.side === "end" ? 1 : 0)
			};
			const { share: _share, ...target } = o;
			return target;
		}
		return o;
	}
	function float(state, env, c) {
		const origin = originOf(activeLayout(state), c.what);
		const r = moveTo(state, env, c.what, c.rect ? {
			kind: "float",
			rect: c.rect
		} : { kind: "float" }, "window.float");
		if (!r.ok || !origin) return r;
		const l2 = activeLayout(r.state);
		const group = r.state.view.activeGroup;
		const root = group ? l2.nodes[rootOf(l2, group) ?? ""] : void 0;
		if (root?.kind !== "root" || root.place.type !== "floating") return r;
		const d = new Draft(l2);
		d.set({
			...root,
			place: {
				...root.place,
				origin
			}
		});
		return {
			...r,
			state: commit(r.state, env, d)
		};
	}
	/** The window's tab groups, in reading order. */
	function groupsIn(layout, root) {
		return tabGroups(layout).filter((g) => rootOf(layout, g.id) === root);
	}
	/** Where a group goes when its origin is gone: as new panels would, never back into the same window. */
	function fallbackTarget(state, env, group, root) {
		const layout = activeLayout(state);
		const g = layout.nodes[group];
		if (g?.kind !== "tabs") return void 0;
		const what = { group };
		const elsewhere = (id) => outerRoot(layout, id)?.id !== root;
		const usable = (x) => !x.locked && elsewhere(x.id);
		const cands = [];
		const docsOnly = g.children.every((c) => {
			const p = layout.nodes[c];
			return p?.kind === "panel" && !!typeOfInstance(state, env, p.instance)?.document;
		});
		const docs = tabGroups(layout).find((x) => x.role === "documents" && hostAbove(layout, x.id) === void 0);
		if (docsOnly && docs && usable(docs)) cands.push({
			kind: "group",
			group: docs.id
		});
		cands.push(...groupTargets(state, env, (x) => elsewhere(x.id)));
		const main = mainRoot(layout);
		const empty = layout.nodes[main?.children[0] ?? ""];
		if (empty?.kind === "mosaic" && empty.children.length === 0) cands.unshift({
			kind: "tile",
			mosaic: empty.id
		});
		if (main && main.children.length === 0) cands.push({
			kind: "root",
			root: main.id
		});
		const top = main?.children[0];
		if (top !== void 0) cands.push({
			kind: "beside",
			node: top,
			axis: "inline",
			side: "end"
		});
		return cands.find((t) => checkTarget(state, env, what, t));
	}
	/**
	* The split a group docked into: the group at the share it had, as far as its
	* siblings can give, and no child under its minimum once measured. Halving the
	* neighbour left it under its minimum (reported from titulus, 2026-12-25).
	*/
	function settleDocked(state, env, group, share) {
		const l = activeLayout(state);
		const parent = l.nodes[l.nodes[group]?.parent ?? ""];
		if (parent?.kind !== "split") return state;
		const i = parent.children.indexOf(group);
		const cons = splitConstraints(l, state.doc, env, parent);
		let sizes;
		if (parent.basis === null) {
			const free = cons.map((c) => ({
				...c,
				min: 0,
				max: 1e400
			}));
			sizes = [...parent.sizes];
			if (share !== void 0) sizes = resizeChild(sizes, free, i, share * sizes.reduce((a, b) => a + b, 0) - (sizes[i] ?? 0));
		} else {
			sizes = fitSizes(parent.sizes, cons, parent.basis);
			if (share !== void 0) sizes = resizeChild(sizes, cons, i, share * parent.basis - (sizes[i] ?? 0));
		}
		const d = new Draft(l);
		d.set({
			...parent,
			sizes
		});
		return commit(state, env, d);
	}
	/** «Dock»: the window's content back where it came from (`diseno-presentaciones.md`, 5, A). */
	function dockBack(state, env, c) {
		const layout = activeLayout(state);
		const r = rootNode(layout, c.root);
		if (!r || r.place.type !== "floating") return reject("missing");
		const groups = groupsIn(layout, r.id);
		if (groups.length === 0) return reject("missing");
		const origin = r.place.origin;
		const stack = origin?.kind === "stack" ? layout.nodes[origin.stack] : void 0;
		if (origin?.kind === "stack" && stack?.kind === "stack") {
			const d = new Draft(layout);
			let at = origin.index;
			let first;
			for (const g of groups) for (const c of g.children) {
				const p = d.need(c);
				if (p.kind !== "panel") continue;
				first ??= p.instance;
				d.detach(p.id);
				d.insert(stack.id, p, at++);
			}
			return done$2(revealHosts(commit(state, env, d), env, stack.id), "window.dock", {
				root: r.id,
				...first !== void 0 ? { instance: first } : {},
				target: "group"
			});
		}
		const fromOrigin = origin === void 0 || origin.kind === "stack" ? void 0 : originTarget(layout, origin);
		let s = state;
		let landed;
		let kind;
		for (const g of groups) {
			let t = landed ? {
				kind: "group",
				group: landed
			} : fromOrigin;
			if (!t || !checkTarget(s, env, { group: g.id }, t, { ignoreFilter: !landed })) t = fallbackTarget(s, env, g.id, r.id);
			if (!t) return reject("invalid-target");
			const l = activeLayout(s);
			const d = new Draft(l);
			d.detach(g.id);
			const at = attach(d, env, d.need(g.id), t, void 0, boardHintsOf(s, env, l, { group: g.id }));
			s = commit(s, env, d);
			if (!landed && t.kind === "beside") s = settleDocked(s, env, at, t === fromOrigin && origin?.kind === "beside" ? origin.share : void 0);
			landed ??= at;
			kind ??= t.kind;
		}
		if (landed !== void 0 && hostAbove(activeLayout(s), landed) !== void 0) s = revealHosts(s, env, landed);
		return done$2({
			...s,
			view: {
				...s.view,
				activeGroup: landed ?? null
			}
		}, "window.dock", {
			root: r.id,
			...landed ? { group: landed } : {},
			...kind ? { target: kind } : {}
		});
	}
	function setRect(state, env, c) {
		const layout = activeLayout(state);
		const r = rootNode(layout, c.root);
		if (!r || r.place.type !== "floating" && r.place.type !== "window") return reject("missing");
		const d = new Draft(layout);
		d.set({
			...r,
			place: {
				...r.place,
				rect: c.rect
			}
		});
		return done$2(commit(state, env, d), "window.setRect", { root: c.root });
	}
	function raise(state, env, c) {
		const layout = activeLayout(state);
		const r = rootNode(layout, c.root);
		if (!r || r.place.type !== "floating") return reject("missing");
		const z = nextZ(layout);
		if (r.place.z === z - 1) return reject("no-change");
		const d = new Draft(layout);
		d.set({
			...r,
			place: {
				...r.place,
				z
			}
		});
		return done$2(commit(state, env, d), "window.raise", { root: c.root });
	}
	function detach(state, env, c) {
		const layout = activeLayout(state);
		if (!("root" in c.what)) {
			const origin = originOf(layout, c.what);
			const r = moveTo(state, env, c.what, { kind: "window" }, "window.detach");
			if (!r.ok) return r;
			const l2 = activeLayout(r.state);
			const group = r.state.view.activeGroup;
			const root = group ? l2.nodes[rootOf(l2, group) ?? ""] : void 0;
			if (root?.kind !== "root" || root.place.type !== "window") return r;
			const d = new Draft(l2);
			d.set({
				...root,
				place: newWindowPlace(c.rect, origin)
			});
			return {
				...r,
				state: commit(r.state, env, d),
				announce: {
					...r.announce,
					params: {
						...r.announce.params,
						root: root.id
					}
				}
			};
		}
		const r = rootNode(layout, c.what.root);
		if (!r || r.place.type !== "floating") return reject("invalid", "only a floating window can be detached as a whole");
		const main = layout.roots.map((x) => layout.nodes[x]).find((x) => x?.kind === "root" && x.place.type === "main");
		if (!main || !env.presentations.get(main.presentation)?.windows) return reject("presentation");
		for (const g of groupsIn(layout, r.id)) for (const ch of g.children) {
			const p = layout.nodes[ch];
			if (p?.kind === "panel" && !allows(typeOfInstance(state, env, p.instance), "float")) return reject("not-allowed");
		}
		const d = new Draft(layout);
		d.set({
			...r,
			place: windowFromFloating(r.place, c.rect)
		});
		return done$2(commit(state, env, d), "window.detach", { root: r.id });
	}
	/**
	* Back to the main window as a floating window, at its floating rect, keeping
	* where it was on the screen. Allowed while locked: closing a window from the
	* system cannot be refused (`diseno-presentaciones.md`, 6, C).
	*/
	function attachBack(state, env, c) {
		const layout = activeLayout(state);
		const r = rootNode(layout, c.root);
		if (!r || r.place.type !== "window") return reject("missing");
		const d = new Draft(layout);
		d.set({
			...r,
			place: floatingFromWindow(r.place, nextZ(layout), false, floatRect(d))
		});
		const floated = commit(state, env, d);
		if (c.back === "place" && !layout.locked) {
			const back = dockBack(floated, env, {
				type: "window.dock",
				root: r.id
			});
			if (back.ok) return back;
		}
		return done$2(floated, "window.attach", { root: r.id });
	}
	/**
	* «Reopen»: a floating window that was a separate window, open as one again
	* where it was; or one put back in its place, whose panels leave it for a
	* window as it was.
	*/
	function reopen(state, env, c) {
		const layout = activeLayout(state);
		const r = rootNode(layout, c.root);
		if (!r) {
			const rec = layout.closed?.find((x) => x.root === c.root);
			return rec && closedHolds(layout, rec) ? reopenClosed(state, env, rec, c.rect) : reject("missing");
		}
		if (r.place.type !== "floating" || !r.place.wasWindow) return reject("missing");
		const d = new Draft(layout);
		d.set({
			...r,
			place: windowFromFloating(r.place, c.rect)
		});
		return done$2(commit(state, env, d), "window.reopen", { root: r.id });
	}
	/**
	* A closed window's panels out of where they are, into its window as it was:
	* its splits and groups, at its place on the screen. Where they were now is
	* kept, for closing it to bring them back there.
	*/
	function reopenClosed(state, env, rec, rect) {
		const layout = activeLayout(state);
		const root = rec.nodes[rec.root];
		if (root?.kind !== "root" || root.place.type !== "floating") return reject("missing");
		const insts = closedInstances(rec);
		const first = insts[0];
		const now = groupOf(layout, first);
		const origin = originOf(layout, !!now && now.children.length === insts.length && now.children.every((ch) => {
			const p = layout.nodes[ch];
			return p?.kind === "panel" && insts.includes(p.instance);
		}) && now ? { group: now.id } : { instance: first });
		const d = new Draft(layout);
		for (const i of insts) {
			const p = panelNode(layout, i);
			if (!p) return reject("missing");
			d.detach(p.id);
			d.remove(p.id);
		}
		const map = /* @__PURE__ */ new Map();
		for (const id of Object.keys(rec.nodes)) map.set(id, d.has(id) ? env.ids() : id);
		const to = (id) => map.get(id) ?? id;
		for (const n of Object.values(rec.nodes)) {
			const moved = {
				...n,
				id: to(n.id),
				parent: n.parent === null ? null : to(n.parent)
			};
			d.set("children" in moved ? {
				...moved,
				children: moved.children.map(to)
			} : moved);
		}
		const { origin: _o, ...floating } = root.place;
		const place = windowFromFloating(floating, rect);
		const id = to(rec.root);
		d.set({
			...root,
			id,
			parent: null,
			children: root.children.map(to),
			place: origin ? {
				...place,
				origin
			} : place
		});
		d.roots = [...d.roots, id];
		for (const n of Object.values(rec.nodes)) {
			if (n.kind !== "tabs") continue;
			const shown = n.children.map((ch) => rec.nodes[ch]).find((p) => p?.kind === "panel" && !p.hidden);
			if (shown) d.setActive(to(n.id), shown.instance);
		}
		return done$2(commit(state, env, d), "window.reopen", { root: id });
	}
	/**
	* Separate windows that came back floating because they could not stay open,
	* back in their place instead, kept for «Reopen» (`closedWindow: 'place'`,
	* reported from titulus, 2026-12-25). Not while the layout is locked; one that
	* finds no place stays floating. Neither a step of its own nor said: it stands
	* where coming back floating stood.
	*/
	function placeClosed(state, env, roots) {
		if (activeLayout(state).locked) return state;
		let s = state;
		for (const id of roots) {
			const before = activeLayout(s);
			const r = rootNode(before, id);
			if (!r || r.place.type !== "floating" || !r.place.wasWindow) continue;
			const nodes = subtree(before, id);
			const out = dockBack(s, env, {
				type: "window.dock",
				root: id
			});
			if (!out.ok) continue;
			const after = activeLayout(out.state);
			const rec0 = {
				root: id,
				nodes,
				into: ""
			};
			const p = panelNode(after, closedInstances(rec0)[0] ?? "");
			const into = p ? outerRoot(after, p.id)?.id : void 0;
			if (into === void 0) {
				s = {
					...out.state,
					view: {
						...out.state.view,
						activeGroup: s.view.activeGroup
					}
				};
				continue;
			}
			const closed = [...(after.closed ?? []).filter((x) => x.root !== id), {
				...rec0,
				into
			}];
			s = withLayout({
				...out.state,
				view: {
					...out.state.view,
					activeGroup: s.view.activeGroup
				}
			}, {
				...after,
				closed
			});
		}
		return s;
	}
	function screen(state, env, c) {
		const layout = activeLayout(state);
		const r = rootNode(layout, c.root);
		if (!r || r.place.type !== "window") return reject("missing");
		const { screen: _s, ...place } = r.place;
		const d = new Draft(layout);
		d.set({
			...r,
			place: c.screen === null ? place : {
				...place,
				screen: c.screen
			}
		});
		return done$2(commit(state, env, d), "window.screen", {
			root: r.id,
			value: c.screen ?? ""
		});
	}
	function onTop(state, env, c) {
		const layout = activeLayout(state);
		const r = rootNode(layout, c.root);
		if (!r || r.place.type !== "window") return reject("missing");
		if (!!r.place.onTop === c.onTop) return reject("no-change");
		const { onTop: _o, ...place } = r.place;
		const d = new Draft(layout);
		d.set({
			...r,
			place: c.onTop ? {
				...place,
				onTop: true
			} : place
		});
		return done$2(commit(state, env, d), "window.onTop", {
			root: r.id,
			value: c.onTop
		});
	}
	function dockEdge(state, env, c) {
		if (activeLayout(state).nodes[c.group]?.kind !== "tabs") return reject("missing");
		const r = moveTo(state, env, { group: c.group }, {
			kind: "edge",
			side: c.side
		}, "edge.dock");
		if (!r.ok) return r;
		const hide = !!c.autoHide;
		const l2 = activeLayout(r.state);
		const g2 = l2.nodes[c.group];
		let s = r.state;
		if (g2?.kind === "tabs" && !!g2.autoHide !== hide) {
			const d = new Draft(l2);
			if (hide) d.set({
				...g2,
				autoHide: true
			});
			else {
				const { autoHide: _a, ...rest } = g2;
				d.set(rest);
			}
			s = commit(r.state, env, d);
		}
		if (s.view.peek === c.group && !hide) s = {
			...s,
			view: {
				...s.view,
				peek: null
			}
		};
		return done$2(s, "edge.dock", {
			group: c.group,
			value: c.side
		});
	}
	/** Thickness of a docked edge, never below what its content needs (`diseno-presentaciones.md`, 7, B and hueco 25). */
	function edgeSize(state, env, c) {
		const layout = activeLayout(state);
		const r = rootNode(layout, c.root);
		if (r?.place.type !== "edge") return reject("missing");
		if (!Number.isFinite(c.size) || c.size <= 0) return reject("invalid");
		const top = r.children[0];
		const axis = edgeAxis(r.place.side) === "inline" ? "block" : "inline";
		const min = top !== void 0 ? constraintOf(layout, state.doc, env, top, axis).min : 0;
		const size = Math.round(Math.max(min, c.size));
		if (r.place.size === size) return reject("no-change");
		const d = new Draft(layout);
		d.set({
			...r,
			place: {
				...r.place,
				size
			}
		});
		return done$2(commit(state, env, d), "edge.size", {
			root: r.id,
			value: size
		});
	}
	function autoHide(state, env, c) {
		const layout = activeLayout(state);
		const g = layout.nodes[c.group];
		if (g?.kind !== "tabs") return reject("missing");
		if (!edgeRootOf(layout, c.group)) return reject("invalid", "the group is not in an edge");
		if (!!g.autoHide === c.autoHide) return reject("no-change");
		const d = new Draft(layout);
		if (c.autoHide) d.set({
			...g,
			autoHide: true
		});
		else {
			const { autoHide: _a, ...rest } = g;
			d.set(rest);
		}
		const s = commit(state, env, d);
		const view = !c.autoHide && s.view.peek === c.group ? {
			...s.view,
			peek: null
		} : s.view;
		return done$2({
			...s,
			view
		}, "edge.autoHide", {
			group: c.group,
			value: c.autoHide
		});
	}
	function peek(state, _env, c) {
		if (state.view.peek === c.group) return reject("no-change");
		if (c.group !== null) {
			const layout = activeLayout(state);
			const g = layout.nodes[c.group];
			if (g?.kind !== "tabs" || !g.autoHide || !edgeRootOf(layout, c.group)) return reject("invalid", "only auto-hidden edge groups peek");
		}
		return done$2({
			...state,
			view: {
				...state.view,
				peek: c.group
			}
		}, "edge.peek", c.group ? {
			group: c.group,
			value: true
		} : { value: false });
	}
	function sheetHeight(state, env, c) {
		const layout = activeLayout(state);
		const s = layout.nodes[c.sheet];
		if (s?.kind !== "sheet") return reject("missing");
		if (s.height === c.height) return reject("no-change");
		const d = new Draft(layout);
		if (c.height === "closed") d.set({
			...s,
			height: "closed"
		});
		else openSheet(d, s.id, c.height);
		const group = s.children[0];
		return done$2(commit(state, env, d), "sheet.height", {
			value: c.height,
			...group !== void 0 ? { group } : {}
		});
	}
	function gridSlot(layout, node) {
		const n = layout.nodes[node];
		const g = n?.parent ? layout.nodes[n.parent] : void 0;
		return g?.kind === "grid" ? {
			grid: g,
			index: g.children.indexOf(node)
		} : void 0;
	}
	/** Size limits of a widget: those of the type of its panel (`diseno-presentaciones.md`, 8, 3). */
	function widgetSize(state, env, layout, widget, columns) {
		const g = layout.nodes[widget];
		const first = g?.kind === "tabs" ? layout.nodes[g.children[0] ?? ""] : void 0;
		return boardSize((first?.kind === "panel" ? typeOfInstance(state, env, first.instance) : void 0)?.board, columns);
	}
	/** Put one widget's cell where asked; what it overlaps goes down (mykl, 2026-12-12). */
	function placed(state, env, layout, slot, cell) {
		const cells = [...slot.grid.cells];
		cells[slot.index] = cell;
		const d = new Draft(layout);
		d.set({
			...slot.grid,
			cells: settle({
				...slot.grid,
				cells
			}, slot.index, hiddenWidgets(slot.grid, (k) => layout.nodes[k]))
		});
		return commit(state, env, d);
	}
	function gridMove(state, env, c) {
		const layout = activeLayout(state);
		const slot = gridSlot(layout, c.node);
		if (!slot) return reject("missing");
		const cur = slot.grid.cells[slot.index];
		const col = Math.max(0, Math.min(Math.round(c.col), slot.grid.columns - cur.cols));
		const row = Math.max(0, Math.round(c.row));
		if (col === cur.col && row === cur.row) return reject("no-change", "edge");
		return done$2(placed(state, env, layout, slot, {
			...cur,
			col,
			row
		}), "grid.move", {
			group: c.node,
			value: `${col},${row}`
		});
	}
	function gridResize(state, env, c) {
		const layout = activeLayout(state);
		const slot = gridSlot(layout, c.node);
		if (!slot) return reject("missing");
		const cur = slot.grid.cells[slot.index];
		const lim = widgetSize(state, env, layout, c.node, slot.grid.columns);
		const cols = Math.max(lim.minCols, Math.min(Math.round(c.cols), lim.maxCols, slot.grid.columns - cur.col));
		const rows = Math.max(lim.minRows, Math.min(Math.round(c.rows), lim.maxRows));
		if (cols === cur.cols && rows === cur.rows) return reject("no-change", "limit");
		return done$2(placed(state, env, layout, slot, {
			...cur,
			cols,
			rows
		}), "grid.resize", {
			group: c.node,
			value: `${cols}x${rows}`
		});
	}
	// ../core/dist/commands/size.js
	function done$1(state, key, params) {
		return {
			ok: true,
			state,
			announce: {
				key,
				params
			}
		};
	}
	/** The nearest node, from `id` up, whose parent is a split; with that split and the index. */
	function splitSlot(layout, id) {
		let n = layout.nodes[id];
		let guard = 0;
		while (n && n.parent !== null && guard++ < 1e3) {
			const p = layout.nodes[n.parent];
			if (p?.kind === "split") return {
				split: p,
				index: p.children.indexOf(n.id)
			};
			n = p;
		}
	}
	/** The column or row of the mosaic a node is in, unless a split is nearer; null when its group takes no place now. */
	function trackSlot(state, env, id, axis = "inline") {
		const layout = activeLayout(state);
		let n = layout.nodes[id];
		let guard = 0;
		while (n && n.parent !== null && guard++ < 1e3) {
			const p = layout.nodes[n.parent];
			if (p?.kind === "split") return void 0;
			if (p?.kind === "mosaic") return trackOf(state, env, p, n.id, axis) ?? null;
			n = p;
		}
	}
	function sameSizes(a, b) {
		return a.length === b.length && a.every((x, i) => Math.abs(x - (b[i] ?? 0)) < 1e-6);
	}
	function setSizes(state, env, split, sizes, key, node, extra = {}) {
		const now = activeLayout(state).nodes[split.id];
		if (now?.kind === "split" && now.saved === split.saved && sameSizes(now.sizes, sizes) && !Object.keys(extra).length) return reject("no-change");
		const d = new Draft(activeLayout(state));
		d.set({
			...split,
			...extra,
			sizes
		});
		return done$1(commit(state, env, d), key, { value: Math.round(sizes[split.children.indexOf(node)] ?? 0) });
	}
	/** An edge root: its thickness changes (`diseno-presentaciones.md`, 7, B). */
	function edgeRoot(layout, id) {
		const n = layout.nodes[id];
		return n?.kind === "root" && n.place.type === "edge" ? n : void 0;
	}
	function setEdge(state, env, r, size, key) {
		if (r.place.type !== "edge") return reject("invalid");
		if (size === void 0) {
			if (r.place.size === void 0) return reject("no-change");
			const { size: _s, ...place } = r.place;
			const d = new Draft(activeLayout(state));
			d.set({
				...r,
				place
			});
			return done$1(commit(state, env, d), key, { root: r.id });
		}
		const r2 = edgeSize(state, env, {
			type: "edge.size",
			root: r.id,
			size
		});
		return r2.ok ? done$1(r2.state, key, {
			root: r.id,
			value: r2.announce.params.value ?? size
		}) : r2;
	}
	function grow(state, env, node, by, axis, key) {
		const layout = activeLayout(state);
		const track = trackSlot(state, env, node, axis);
		if (track !== void 0) return track ? growTrack(state, env, track, by, key) : reject("invalid", "not shown");
		const er = edgeRoot(layout, node);
		if (er?.place.type === "edge") {
			if (er.place.size === void 0) return reject("invalid", "edge not sized yet");
			return setEdge(state, env, er, er.place.size + by, key);
		}
		const slot = splitSlot(layout, node);
		if (!slot) return reject("invalid", "not inside a split");
		const { index } = slot;
		const self = slot.split.children[index];
		if (by <= 0 && foldedIn(slot.split, index)) return reject("no-change");
		const split = unmarked(slot.split, index);
		const cons = splitConstraints(layout, state.doc, env, split);
		const c = cons[index];
		if (by < 0 && split.basis !== null && c?.snap && c.min > 0 && (split.sizes[index] ?? 0) + by <= c.min / 2) {
			const r = collapse(state, env, {
				type: "size.collapse",
				node: self
			});
			if (r.ok) return r;
		}
		return setSizes(state, env, split, resizeChild(split.sizes, cons, index, by), key, self);
	}
	function growNode(state, env, c) {
		return grow(state, env, c.node, Math.abs(c.by), c.axis, "size.grow");
	}
	function shrinkNode(state, env, c) {
		return grow(state, env, c.node, -Math.abs(c.by), c.axis, "size.shrink");
	}
	function set(state, env, c) {
		const s = activeLayout(state).nodes[c.split];
		if (s?.kind === "mosaic") return setTracks(state, env, s, c.axis, c.sizes);
		if (s?.kind !== "split") return reject("missing");
		if (c.sizes.length !== s.children.length || c.sizes.some((x) => !Number.isFinite(x) || x < 0)) return reject("invalid");
		const total = c.sizes.reduce((a, b) => a + b, 0);
		return setSizes(state, env, c.sizes.reduce((x, size, i) => size > 0 ? unmarked(x, i) : x, s), [...c.sizes], "size.set", s.children[0], { basis: total });
	}
	function reset(state, env, c) {
		const layout = activeLayout(state);
		const er = edgeRoot(layout, c.node);
		if (er) return setEdge(state, env, er, void 0, "size.reset");
		const track = trackSlot(state, env, c.node, c.axis);
		if (track !== void 0) return track ? resetTrack(state, env, track) : reject("invalid", "not shown");
		const slot = splitSlot(layout, c.node);
		if (!slot) return reject("invalid", "not inside a split");
		const { index } = slot;
		const split = unmarked(slot.split, index);
		const cons = splitConstraints(layout, state.doc, env, split);
		const total = split.sizes.reduce((a, b) => a + b, 0);
		const preferred = cons[index]?.preferred ?? total / split.sizes.length;
		return setSizes(state, env, split, resizeChild(split.sizes, cons, index, preferred - (split.sizes[index] ?? 0)), "size.reset", split.children[index]);
	}
	function equalize(state, env, c) {
		const s = activeLayout(state).nodes[c.split];
		if (s?.kind === "mosaic") return equalTracks(state, env, s, c.axis);
		if (s?.kind !== "split") return reject("missing");
		const total = s.sizes.reduce((a, b) => a + b, 0);
		const open = s.sizes.filter((_, i) => !foldedIn(s, i)).length;
		return setSizes(state, env, s, s.sizes.map((_, i) => foldedIn(s, i) ? 0 : total / open), "size.equalize", s.children[0]);
	}
	function stackSlot(layout, id) {
		const n = layout.nodes[id];
		const p = n?.parent ? layout.nodes[n.parent] : void 0;
		return p?.kind === "stack" ? {
			stack: p,
			index: p.children.indexOf(id)
		} : void 0;
	}
	/** False when a panel inside says it never collapses (`size.collapse: false` of its type). */
	function collapsible(state, env, node) {
		const layout = activeLayout(state);
		const walk = (id) => {
			const n = layout.nodes[id];
			if (!n) return true;
			if (n.kind === "panel") {
				const inst = state.doc.instances[n.instance];
				return env.types.get(inst?.type ?? "")?.size?.collapse !== false;
			}
			return "children" in n ? n.children.every(walk) : true;
		};
		return walk(node);
	}
	function setExpanded(state, env, slot, on, key) {
		if (slot.stack.expanded[slot.index] === on) return reject("no-change");
		const d = new Draft(activeLayout(state));
		d.set({
			...slot.stack,
			expanded: slot.stack.expanded.map((x, i) => i === slot.index ? on : x)
		});
		return done$1(commit(state, env, d), key, { value: on });
	}
	/** Collapse a view: in a stack, fold it; in a split, size 0 remembering the size. */
	function collapse(state, env, c) {
		const layout = activeLayout(state);
		if (!collapsible(state, env, c.node)) return reject("invalid", "does not collapse");
		const st = stackSlot(layout, c.node);
		if (st) return setExpanded(state, env, st, false, "size.collapse");
		const track = trackSlot(state, env, c.node, c.axis);
		if (track !== void 0) return track ? collapseTrack(state, env, track) : reject("invalid", "not shown");
		const slot = splitSlot(layout, c.node);
		if (!slot) return reject("invalid", "not inside a split");
		const { split, index } = slot;
		if (foldedIn(split, index)) return reject("no-change");
		const cur = split.sizes[index] ?? 0;
		const sizes = [...split.sizes];
		sizes[index] = 0;
		const open = sizes.map((_, i) => i).filter((i) => i !== index && !foldedIn(split, i));
		const neighbour = open.find((i) => i > index) ?? open[open.length - 1];
		if (neighbour === void 0) return reject("invalid", "the last one open");
		sizes[neighbour] = (sizes[neighbour] ?? 0) + cur;
		const saved = (split.saved ?? split.children.map(() => null)).map((x, i) => i === index ? cur : x);
		return setSizes(state, env, split, sizes, "size.collapse", split.children[index], { saved });
	}
	function expand(state, env, c) {
		const layout = activeLayout(state);
		const st = stackSlot(layout, c.node);
		if (st) return setExpanded(state, env, st, true, "size.expand");
		const track = trackSlot(state, env, c.node, c.axis);
		if (track !== void 0) return track ? expandTrack(state, env, track) : reject("invalid", "not shown");
		const slot = splitSlot(layout, c.node);
		if (!slot) return reject("invalid", "not inside a split");
		const { split, index } = slot;
		if (split.saved?.[index] == null) return reject("no-change");
		const open = expandChild(layout, state.doc, env, split, index);
		return setSizes(state, env, open, [...open.sizes], "size.expand", split.children[index]);
	}
	// ../core/dist/commands/apply.js
	const REDUCERS = {
		"panel.open": open,
		"panel.show": (s, e, c) => show$1(s, e, c),
		"panel.hide": hide,
		"panel.close": close,
		"panel.activate": activate,
		"panel.rename": rename,
		"panel.pin": pin,
		"panel.move": move,
		"panel.removeUnknown": removeUnknown,
		"group.move": moveGroup,
		"group.maximize": maximize,
		"group.focusMode": focusMode,
		"group.lock": lock,
		"group.header": header,
		"group.singleTab": singleTab,
		"group.tab": tab,
		"group.nextTab": nextTab,
		"group.prevTab": prevTab,
		"tabGroup.create": createTabGroup,
		"tabGroup.update": updateTabGroup,
		"tabGroup.collapse": collapseTabGroup,
		"tabGroup.ungroup": ungroup,
		"size.grow": growNode,
		"size.shrink": shrinkNode,
		"size.set": set,
		"size.reset": reset,
		"size.equalize": equalize,
		"size.collapse": collapse,
		"size.expand": expand,
		"window.float": float,
		"window.setRect": setRect,
		"window.raise": raise,
		"window.dock": dockBack,
		"window.detach": detach,
		"window.attach": attachBack,
		"window.reopen": reopen,
		"window.screen": screen,
		"window.onTop": onTop,
		"edge.dock": dockEdge,
		"edge.autoHide": autoHide,
		"edge.size": edgeSize,
		"edge.peek": peek,
		"sheet.height": sheetHeight,
		"grid.move": gridMove,
		"grid.resize": gridResize,
		"mosaic.columns": columns$1,
		"mosaic.swap": swap,
		"mosaic.arrange": arrange,
		"mosaic.split": split,
		"focus.group": focusGroup,
		"focus.nextGroup": (s, e) => nextGroup(s, e),
		"focus.prevGroup": (s, e) => prevGroup(s, e),
		"focus.parentDock": (s, e) => parentDock(s, e),
		"layout.switch": switchLayout,
		"layout.saveAs": saveAs,
		"layout.reset": (s, e) => reset$1(s, e),
		"layout.lock": lockLayout,
		"layout.rename": renameLayout,
		"layout.remove": removeLayout,
		"prefs.set": setPrefs
	};
	/** Layout commands that do not count as the user reshaping a factory copy. */
	const UNTOUCHING = /* @__PURE__ */ new Set([
		"layout.reset",
		"panel.open",
		"panel.close",
		"panel.removeUnknown"
	]);
	/**
	* Commands a board widget refuses: its header is fixed and it has no tabs
	* (`diseno-presentaciones.md`, 8, 1 and hueco 20). Only for a group in a grid,
	* so a floating window off a board keeps them.
	*/
	const WIDGET_REFUSED = /* @__PURE__ */ new Set([
		"group.header",
		"group.singleTab",
		"group.lock",
		"group.tab",
		"group.nextTab",
		"group.prevTab",
		"panel.pin",
		"tabGroup.create",
		"tabGroup.update",
		"tabGroup.collapse",
		"tabGroup.ungroup"
	]);
	function widgetRefuses(layout, c) {
		if (!WIDGET_REFUSED.has(c.type)) return false;
		const g = "group" in c && typeof c.group === "string" ? layout.nodes[c.group] : "instance" in c && typeof c.instance === "string" ? groupOf(layout, c.instance) : void 0;
		return (g?.kind === "tabs" && g.parent ? layout.nodes[g.parent] : void 0)?.kind === "grid";
	}
	/** True if the presentation of the dock a node is in allows a command type; the main dock without a node. */
	function presentationAllows(state, env, type, node) {
		const layout = activeLayout(state);
		const root = node !== void 0 && layout.nodes[node] ? dockRoot(layout, node) : mainRoot(layout);
		const p = root ? env.presentations.get(root.presentation) : void 0;
		return p?.commands ? p.commands(type) : true;
	}
	/** The nodes a command touches: each one answers to its own dock (`diseno-presentaciones.md`, 10, 4). */
	function touched(layout, c) {
		const out = [];
		const movable = (w) => {
			out.push(w.group, w.root, w.instance !== void 0 ? panelNode(layout, w.instance)?.id : void 0);
		};
		const f = c;
		for (const k of [
			"group",
			"node",
			"split",
			"mosaic",
			"root",
			"sheet"
		]) if (typeof f[k] === "string") out.push(f[k]);
		if ("instance" in c) movable({ ...c.instance !== void 0 ? { instance: c.instance } : {} });
		if ("what" in c) movable(c.what);
		if ("to" in c) out.push(targetNode(layout, c.to));
		if (c.type === "panel.open") {
			if (c.at) out.push(targetNode(layout, c.at));
			else if (c.within !== void 0) out.push(nestedRoot(layout, c.within)?.id);
		}
		return out.filter((x) => x !== void 0 && !!layout.nodes[x]);
	}
	function allowedHere(state, env, c) {
		const at = touched(activeLayout(state), c);
		return at.length ? at.every((n) => presentationAllows(state, env, c.type, n)) : presentationAllows(state, env, c.type);
	}
	/**
	* True for `window.setRect` on a separate window: the system moves it, so it
	* is kept but stays outside the history and the lock, and does not count as
	* reshaping a factory copy (`diseno-presentaciones.md`, 6, B).
	*/
	function screenOnly(layout, c) {
		if (c.type !== "window.setRect") return false;
		const r = layout.nodes[c.root];
		return r?.kind === "root" && r.place.type === "window";
	}
	/** Numbers a command may carry without limit: how much to grow, or a place past the last one. */
	const UNBOUNDED = /* @__PURE__ */ new Set(["by", "index"]);
	/** True if a command carries a number that is not one, or an endless one where it would be kept. A panel's own state is its app's. */
	function badNumber(v, key = "") {
		if (typeof v === "number") return Number.isNaN(v) || !Number.isFinite(v) && !UNBOUNDED.has(key);
		if (typeof v !== "object" || v === null) return false;
		return Object.entries(v).some(([k, x]) => k !== "state" && badNumber(x, Array.isArray(v) ? key : k));
	}
	/**
	* Apply one command purely: checks the lock, the gesture and the presentation,
	* runs its reducer (which ends with the cleanup) and marks a touched factory
	* copy. History and import are handled by the dock.
	*/
	function applyCommand(state, env, c, options = {}) {
		const meta = COMMANDS[c.type];
		if (c.type === "history.undo" || c.type === "history.redo" || c.type === "layout.import") return reject("invalid", `${c.type} is handled by the dock`);
		if (badNumber(c)) return reject("invalid", "not a number");
		const before = activeLayout(state);
		const screen = screenOnly(before, c);
		if (before.locked && meta.layout && !meta.whenLocked && !screen) return reject("locked");
		if (meta.gesture && !options.gesture) return reject("gesture");
		if (!allowedHere(state, env, c)) return reject("presentation");
		if (widgetRefuses(before, c)) return reject("presentation", "widget");
		const raw = (0, REDUCERS[c.type])(state, env, c);
		const out = raw.ok ? {
			...raw,
			state: settleActive(raw.state, env, state)
		} : raw;
		if (!out.ok || !meta.layout || UNTOUCHING.has(c.type) || screen) return out;
		const after = out.state.doc.layouts[before.id];
		if (after && after !== before && after.origin && !after.touched && after.nodes !== before.nodes) {
			const touched = {
				...after,
				touched: true
			};
			return {
				...out,
				state: {
					...out.state,
					doc: {
						...out.state.doc,
						layouts: {
							...out.state.doc.layouts,
							[before.id]: touched
						}
					}
				}
			};
		}
		return out;
	}
	// ../core/dist/commands/build.js
	function make(type) {
		return ((args) => ({
			...args,
			type
		}));
	}
	/** Builders of every command, grouped by namespace: `cmd.panel.move({ instance, to })`. */
	const cmd = {
		panel: {
			open: make("panel.open"),
			show: make("panel.show"),
			hide: make("panel.hide"),
			close: make("panel.close"),
			activate: make("panel.activate"),
			rename: make("panel.rename"),
			pin: make("panel.pin"),
			move: make("panel.move"),
			removeUnknown: make("panel.removeUnknown")
		},
		group: {
			move: make("group.move"),
			maximize: make("group.maximize"),
			focusMode: make("group.focusMode"),
			lock: make("group.lock"),
			header: make("group.header"),
			singleTab: make("group.singleTab"),
			tab: make("group.tab"),
			nextTab: make("group.nextTab"),
			prevTab: make("group.prevTab")
		},
		tabGroup: {
			create: make("tabGroup.create"),
			update: make("tabGroup.update"),
			collapse: make("tabGroup.collapse"),
			ungroup: make("tabGroup.ungroup")
		},
		size: {
			grow: make("size.grow"),
			shrink: make("size.shrink"),
			set: make("size.set"),
			reset: make("size.reset"),
			equalize: make("size.equalize"),
			collapse: make("size.collapse"),
			expand: make("size.expand")
		},
		window: {
			float: make("window.float"),
			setRect: make("window.setRect"),
			raise: make("window.raise"),
			dock: make("window.dock"),
			detach: make("window.detach"),
			attach: make("window.attach"),
			reopen: make("window.reopen"),
			screen: make("window.screen"),
			onTop: make("window.onTop")
		},
		edge: {
			dock: make("edge.dock"),
			autoHide: make("edge.autoHide"),
			size: make("edge.size"),
			peek: make("edge.peek")
		},
		sheet: { height: make("sheet.height") },
		grid: {
			move: make("grid.move"),
			resize: make("grid.resize")
		},
		mosaic: {
			columns: make("mosaic.columns"),
			swap: make("mosaic.swap"),
			arrange: make("mosaic.arrange"),
			split: make("mosaic.split")
		},
		focus: {
			group: make("focus.group"),
			nextGroup: make("focus.nextGroup"),
			prevGroup: make("focus.prevGroup"),
			parentDock: make("focus.parentDock")
		},
		layout: {
			switch: make("layout.switch"),
			saveAs: make("layout.saveAs"),
			reset: make("layout.reset"),
			lock: make("layout.lock"),
			rename: make("layout.rename"),
			remove: make("layout.remove"),
			import: make("layout.import")
		},
		prefs: { set: make("prefs.set") },
		history: {
			undo: make("history.undo"),
			redo: make("history.redo")
		}
	};
	// ../core/dist/prefs.js
	/** Library defaults; the app may change any of them (the user's choices are saved as differences). */
	const LIBRARY_PREFS = {
		shortcuts: {},
		peekOnHover: false,
		peekDelay: 500,
		dimUnfocused: false,
		tabOverflow: "menu",
		pinnedTabs: "row",
		resize: "live",
		closedWindow: "float"
	};
	// ../core/dist/document/shape.js
	const isRecord$1 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
	const isString = (v) => typeof v === "string";
	const isBoolean = (v) => typeof v === "boolean";
	const isNumber = (v) => typeof v === "number" && Number.isFinite(v);
	const isStrings = (v) => Array.isArray(v) && v.every(isString);
	const isRect = (v) => isRecord$1(v) && [
		"x",
		"y",
		"width",
		"height"
	].every((k) => isNumber(v[k]));
	const isCell = (v) => isRecord$1(v) && [
		"col",
		"row",
		"cols",
		"rows"
	].every((k) => isNumber(v[k]));
	const oneOf = (...xs) => (v) => xs.includes(v);
	const EDGES$1 = [
		"inline-start",
		"inline-end",
		"block-start",
		"block-end"
	];
	/** Fields a node of each kind must have, and those it may have: without one of these it still works. */
	const NODES = {
		root: {
			must: {
				children: isStrings,
				place: isRecord$1,
				presentation: isString
			},
			may: { maximized: isString }
		},
		panel: {
			must: { instance: isString },
			may: {
				hidden: isBoolean,
				pinned: isBoolean
			}
		},
		tabs: {
			must: { children: isStrings },
			may: {
				role: oneOf("documents"),
				zone: isString,
				locked: isBoolean,
				header: oneOf(...EDGES$1, "none"),
				singleTab: isBoolean,
				autoHide: isBoolean,
				tabGroups: (v) => Array.isArray(v) && v.every((g) => isRecord$1(g) && isString(g.id) && isString(g.name) && isString(g.color) && isStrings(g.members))
			}
		},
		split: {
			must: {
				children: isStrings,
				axis: oneOf("inline", "block"),
				sizes: Array.isArray,
				basis: (v) => v === null || isNumber(v)
			},
			may: { saved: (v) => Array.isArray(v) && v.every((x) => x === null || isNumber(x)) }
		},
		grid: {
			must: {
				children: isStrings,
				columns: (v) => isNumber(v) && v >= 1,
				cells: (v) => Array.isArray(v) && v.every(isCell)
			},
			may: {
				rowHeight: isNumber,
				compact: (v) => isBoolean(v) || v === "flow"
			}
		},
		mosaic: { must: { children: isStrings } },
		stack: { must: {
			children: isStrings,
			expanded: (v) => Array.isArray(v) && v.every(isBoolean)
		} },
		sheet: { must: {
			children: isStrings,
			height: oneOf("closed", "peek", "half", "full")
		} }
	};
	const ORIGINS = {
		group: {
			group: isString,
			index: isNumber
		},
		beside: {
			node: isString,
			axis: oneOf("inline", "block"),
			side: oneOf("start", "end")
		},
		zone: { zone: isString },
		root: { root: isString },
		stack: {
			stack: isString,
			index: isNumber
		},
		cell: {
			grid: isString,
			cell: isCell
		},
		tile: {
			mosaic: isString,
			index: isNumber
		}
	};
	const fits = (v, tests) => Object.entries(tests).every(([k, test]) => test(v[k]));
	function isOrigin(v) {
		if (!isRecord$1(v) || !isString(v.kind) || !Object.hasOwn(ORIGINS, v.kind)) return false;
		if (v.near !== void 0 && !(isRecord$1(v.near) && isString(v.near.group) && oneOf("start", "end")(v.near.side))) return false;
		if (v.share !== void 0 && !isNumber(v.share)) return false;
		return fits(v, ORIGINS[v.kind]);
	}
	function placeProblem(p) {
		if (p.type === "main" || p.type === "sheet" || p.type === "window") return void 0;
		if (p.type === "floating") return isRect(p.rect) && isNumber(p.z) ? void 0 : "rect or order";
		if (p.type === "edge") return EDGES$1.includes(p.side) && (p.size === void 0 || isNumber(p.size)) ? void 0 : "side or size";
		if (p.type === "nested") return isString(p.host) ? void 0 : "host";
		return "type";
	}
	/** What is wrong in the shape of a document; empty when every field holds what it should. */
	function shapeProblems(doc) {
		const problems = [];
		for (const [id, i] of Object.entries(doc.instances)) if (!isRecord$1(i) || !isString(i.type) || !isNumber(i.stateVersion)) problems.push(`instance ${id} is not a record of one`);
		for (const [id, l] of Object.entries(doc.layouts)) {
			if (!isRecord$1(l) || !isRecord$1(l.nodes) || !isStrings(l.roots) || !isRecord$1(l.active) || !Object.values(l.active).every(isString)) {
				problems.push(`layout ${id} is not a layout`);
				continue;
			}
			if (l.origin !== void 0 && !(isRecord$1(l.origin) && isString(l.origin.factory) && isNumber(l.origin.version))) problems.push(`layout ${id} has an invalid origin`);
			for (const [key, n] of Object.entries(l.nodes)) {
				const kind = isRecord$1(n) && isString(n.kind) && Object.hasOwn(NODES, n.kind) ? NODES[n.kind] : void 0;
				if (!isRecord$1(n) || !kind || n.id !== key || !(n.parent === null || isString(n.parent))) {
					problems.push(`${id}: node ${key} is not a node`);
					continue;
				}
				for (const [k, test] of Object.entries(kind.must)) if (!test(n[k])) problems.push(`${id}: ${String(n.kind)} ${key} has an invalid ${k}`);
				const wrong = n.kind === "root" && isRecord$1(n.place) ? placeProblem(n.place) : void 0;
				if (wrong) problems.push(`${id}: root ${key} has an invalid place (${wrong})`);
			}
		}
		return problems;
	}
	/** A record without the optional fields that do not hold what they should. */
	function mendFields(r, may) {
		const bad = Object.keys(may).filter((k) => r[k] !== void 0 && !may[k](r[k]));
		return bad.length ? Object.fromEntries(Object.entries(r).filter(([k]) => !bad.includes(k))) : r;
	}
	/** A place without what cannot be used in it: a rect that is not one, an origin that says nothing. */
	function mendPlace(p) {
		let out = p;
		const drop = (k) => {
			const { [k]: _gone, ...rest } = out;
			out = rest;
		};
		if (p.origin !== void 0 && !isOrigin(p.origin)) drop("origin");
		if (p.type === "floating") {
			if (!isRect(p.rect)) out = {
				...out,
				rect: DEFAULT_FLOAT
			};
			if (!isNumber(p.z)) out = {
				...out,
				z: 0
			};
			if (p.window !== void 0) {
				if (!isRecord$1(p.window)) drop("window");
				else if (p.window.rect !== void 0 && !isRect(p.window.rect)) {
					const { rect: _r, ...rest } = p.window;
					out = {
						...out,
						window: rest
					};
				}
			}
		}
		if (p.type === "window") {
			for (const k of ["rect", "floating"]) if (p[k] !== void 0 && !isRect(p[k])) drop(k);
		}
		if (p.type === "edge" && p.size !== void 0 && !isNumber(p.size)) drop("size");
		return out;
	}
	const PREFS = {
		shortcuts: isRecord$1,
		peekOnHover: isBoolean,
		peekDelay: isNumber,
		dimUnfocused: isBoolean,
		tabOverflow: oneOf("menu", "wrap", "scroll"),
		pinnedTabs: oneOf("row", "inline"),
		resize: oneOf("live", "release"),
		closedWindow: oneOf("float", "place")
	};
	/** The preferences that hold what they should: one that does not goes back to its default. */
	function mendPrefs(prefs) {
		const out = {};
		for (const [k, v] of Object.entries(prefs)) {
			if (Object.hasOwn(PREFS, k) && !PREFS[k](v)) continue;
			out[k] = k === "shortcuts" ? Object.fromEntries(Object.entries(v).filter(([, keys]) => keys === null || isStrings(keys))) : v;
		}
		return Object.keys(out).length === Object.keys(prefs).length && Object.entries(out).every(([k, v]) => v === prefs[k] || k === "shortcuts" && Object.keys(v).length === Object.keys(prefs[k]).length) ? prefs : out;
	}
	/**
	* A document without the damage that has an answer of its own: a preference
	* or an optional field that is not one is dropped, and a window whose rect is
	* not one opens where new ones do. The rest is for `shapeProblems`.
	*/
	function mendDocument(doc) {
		const instances = { ...doc.instances };
		for (const [id, i] of Object.entries(instances)) if (isRecord$1(i)) instances[id] = mendFields(i, { title: isString });
		const layouts = { ...doc.layouts };
		for (const [id, l] of Object.entries(layouts)) {
			if (!isRecord$1(l) || !isRecord$1(l.nodes)) continue;
			const nodes = { ...l.nodes };
			for (const [key, n] of Object.entries(nodes)) {
				if (!isRecord$1(n) || !isString(n.kind) || !Object.hasOwn(NODES, n.kind)) continue;
				const node = mendFields(n, NODES[n.kind].may ?? {});
				const place = n.kind === "root" && isRecord$1(n.place) ? mendPlace(n.place) : n.place;
				nodes[key] = place === n.place ? node : {
					...node,
					place
				};
			}
			layouts[id] = {
				...mendFields(l, {
					name: isString,
					maximized: isString
				}),
				nodes
			};
		}
		return {
			...doc,
			instances,
			layouts,
			prefs: mendPrefs(doc.prefs)
		};
	}
	// ../core/dist/document/load.js
	/** Current dock format version. */
	const FORMAT = 1;
	/** Dock format migrations: key `n` migrates a raw document from format `n` to `n + 1`. */
	const FORMAT_MIGRATIONS = {};
	function isRecord(v) {
		return typeof v === "object" && v !== null && !Array.isArray(v);
	}
	/** The document made of the app's factory layouts. */
	function factoryDocument(app, env) {
		let doc = {
			format: 1,
			appVersion: app.appVersion ?? 1,
			instances: {},
			layouts: {},
			order: [],
			byWidth: {},
			prefs: {}
		};
		for (const def of env.factories.values()) {
			const built = buildLayout(def);
			doc = ensureInstances(doc, built, env);
			doc = {
				...doc,
				layouts: {
					...doc.layouts,
					[def.id]: settleLayout(built.layout)
				},
				order: [...doc.order, def.id]
			};
		}
		return fillWidths(doc, env);
	}
	function fillWidths(doc, env) {
		const byWidth = { ...doc.byWidth };
		let changed = false;
		for (const w of env.widths) {
			if (byWidth[w.id] && doc.layouts[byWidth[w.id]]) continue;
			const id = defaultLayoutFor(doc, env, w.id);
			if (id) {
				byWidth[w.id] = id;
				changed = true;
			}
		}
		return changed ? {
			...doc,
			byWidth
		} : doc;
	}
	/** Closed windows kept for «Reopen» that are not records of one: dropped. */
	function closedRecords(l) {
		if (l.closed === void 0) return l;
		const kept = Array.isArray(l.closed) ? l.closed.filter(isClosedWindow) : [];
		if (kept.length === l.closed.length) return l;
		const { closed: _c, ...rest } = l;
		return kept.length ? {
			...rest,
			closed: kept
		} : rest;
	}
	/** After a reload, separate windows come back as floating windows that can be reopened. */
	function windowsToFloating(doc) {
		let layouts;
		for (const [id, l] of Object.entries(doc.layouts)) {
			const next = windowsToFloating$1(closedRecords(l));
			if (next !== l) {
				layouts ??= { ...doc.layouts };
				layouts[id] = next;
			}
		}
		return layouts ? {
			...doc,
			layouts
		} : doc;
	}
	/**
	* Factory layouts the document lacks are added; untouched copies of an older
	* factory version are replaced by the new one; touched copies are kept.
	*/
	function syncFactories(doc, env) {
		let d = doc;
		for (const def of env.factories.values()) {
			const version = def.version ?? 1;
			const cur = d.layouts[def.id];
			if (cur && (cur.touched || (cur.origin?.version ?? version) >= version)) continue;
			const built = buildLayout(def);
			d = ensureInstances(d, built, env);
			const fresh = settleLayout(cur?.locked ? {
				...built.layout,
				locked: true
			} : built.layout);
			d = {
				...d,
				layouts: {
					...d.layouts,
					[def.id]: fresh
				},
				order: d.order.includes(def.id) ? d.order : [...d.order, def.id]
			};
		}
		return d;
	}
	/**
	* Load a saved document: shape check, dock format chain, app chain, checks,
	* then factory sync and widths. Instance states migrate later, when their type
	* registers. Never migrates backwards.
	*/
	function loadDocument(raw, app, env) {
		const r = migrateDocument(raw, app);
		if (!r.ok) return r;
		try {
			return {
				ok: true,
				doc: fillWidths(syncFactories(windowsToFloating(r.doc), env), env)
			};
		} catch (error) {
			return {
				ok: false,
				reason: "checks",
				error
			};
		}
	}
	/**
	* The shape check, both migration chains and the checks, without what loading
	* adds (factory layouts, widths): what an imported file goes through
	* (`diseno-ajustes.md`, A).
	*/
	function migrateDocument(raw, app) {
		if (!isRecord(raw) || typeof raw.format !== "number" || !isRecord(raw.layouts) || !isRecord(raw.instances)) return {
			ok: false,
			reason: "invalid"
		};
		if (raw.format > 1) return {
			ok: false,
			reason: "newer"
		};
		let r = raw;
		try {
			for (let v = raw.format; v < 1; v++) {
				const step = FORMAT_MIGRATIONS[v];
				if (!step) return {
					ok: false,
					reason: "migration",
					error: /* @__PURE__ */ new Error(`no dock format migration from ${v}`)
				};
				r = step(r);
			}
		} catch (error) {
			return {
				ok: false,
				reason: "migration",
				error
			};
		}
		let doc = {
			format: 1,
			appVersion: typeof r.appVersion === "number" ? r.appVersion : 1,
			instances: r.instances,
			layouts: r.layouts,
			order: Array.isArray(r.order) ? r.order : Object.keys(r.layouts),
			byWidth: isRecord(r.byWidth) ? r.byWidth : {},
			prefs: isRecord(r.prefs) ? r.prefs : {}
		};
		const target = app.appVersion ?? 1;
		if (doc.appVersion > target) return {
			ok: false,
			reason: "newer"
		};
		try {
			for (let v = doc.appVersion; v < target; v++) {
				const step = app.migrations?.[v];
				if (!step) return {
					ok: false,
					reason: "migration",
					error: /* @__PURE__ */ new Error(`no app migration from ${v}`)
				};
				doc = {
					...step(doc),
					appVersion: v + 1
				};
			}
		} catch (error) {
			return {
				ok: false,
				reason: "migration",
				error
			};
		}
		let problems;
		try {
			doc = mendDocument(doc);
			problems = shapeProblems(doc);
			if (problems.length) return {
				ok: false,
				reason: "checks",
				problems
			};
			doc = {
				...doc,
				layouts: Object.fromEntries(Object.entries(doc.layouts).map(([k, l]) => [k, isRecord(l) && isRecord(l.nodes) ? settleLayout(l) : l]))
			};
			problems = checkDocument(doc);
		} catch (error) {
			return {
				ok: false,
				reason: "checks",
				error
			};
		}
		if (problems.length) return {
			ok: false,
			reason: "checks",
			problems
		};
		return {
			ok: true,
			doc
		};
	}
	// ../core/dist/document/partial.js
	/** Save some panels with their places in the active layout; a host, with its dock. */
	function exportPanels(state, instances, options = {}) {
		const layout = activeLayout(state);
		const ids = new Set(instances);
		if (options.inside !== "listed") for (const id of instances) for (const p of panelsInside(layout, id)) ids.add(p.instance);
		const recs = {};
		const places = {};
		const nodes = {};
		const roots = [];
		const active = {};
		for (const id of ids) {
			const rec = state.doc.instances[id];
			if (!rec) continue;
			recs[id] = rec;
			const g = groupOf(layout, id);
			places[id] = {
				group: g?.id ?? null,
				ancestors: g ? ancestors(layout, g.id) : []
			};
			const dock = nestedRoot(layout, id);
			if (!dock) continue;
			roots.push(dock.id);
			walk(layout, dock.id, (n) => {
				nodes[n.id] = n;
				const act = layout.active[n.id];
				if (act !== void 0) active[n.id] = act;
			});
		}
		return {
			format: 1,
			instances: recs,
			places,
			...roots.length ? { docks: {
				nodes,
				roots,
				active
			} } : {}
		};
	}
	/**
	* Where a saved place lands now: its group if it still exists; else the
	* nearest ancestor left (a new group inside it); else where new panels go.
	* The tree is never rebuilt to make room.
	*/
	function placeTarget(state, env, instance, place) {
		const layout = activeLayout(state);
		if (place?.group && layout.nodes[place.group]?.kind === "tabs") return {
			kind: "group",
			group: place.group
		};
		for (const a of place?.ancestors ?? []) {
			const n = layout.nodes[a];
			if (!n) continue;
			if (n.kind === "tabs") return {
				kind: "group",
				group: a
			};
			if (n.kind === "split") {
				const last = n.children[n.children.length - 1];
				if (last !== void 0) return {
					kind: "beside",
					node: last,
					axis: n.axis,
					side: "end"
				};
			}
			if (n.kind === "mosaic") return {
				kind: "tile",
				mosaic: a
			};
			if (n.kind === "root") {
				const top = n.children[0];
				if (top === void 0) return {
					kind: "root",
					root: a
				};
				return {
					kind: "beside",
					node: top,
					axis: "inline",
					side: "end"
				};
			}
		}
		return defaultTarget(state, env, instance);
	}
	/** Put the saved panels in order: a host before what its dock holds. */
	function outerFirst(partial) {
		const ids = Object.keys(partial.instances);
		const docks = partial.docks;
		if (!docks) return ids;
		const holder = /* @__PURE__ */ new Map();
		for (const r of docks.roots) {
			const root = docks.nodes[r];
			if (root?.kind !== "root" || root.place.type !== "nested") continue;
			const host = root.place.host;
			const visit = (id) => {
				const n = docks.nodes[id];
				if (n?.kind === "panel") holder.set(n.instance, host);
				else for (const c of n?.children ?? []) visit(c);
			};
			visit(r);
		}
		const depth = (id) => {
			let k = 0;
			for (let at = holder.get(id); at !== void 0 && k < 100; at = holder.get(at)) k++;
			return k;
		};
		return [...ids].sort((a, b) => depth(a) - depth(b));
	}
	/**
	* Restore saved panels; returns the state and where each one went, for the
	* announcement. A host that is not placed brings its dock whole, with the
	* panels of it that are somewhere else now; one that is placed keeps the dock
	* it has, and what was inside follows the usual rule.
	*/
	function restorePanels(state, env, partial) {
		let s = {
			...state,
			doc: {
				...state.doc,
				instances: {
					...state.doc.instances,
					...partial.instances
				}
			}
		};
		const placed = [];
		const came = /* @__PURE__ */ new Set();
		for (const id of outerFirst(partial)) {
			if (came.has(id)) {
				placed.push({
					instance: id,
					group: holderOf(activeLayout(s), id)?.id ?? null
				});
				continue;
			}
			const type = env.types.get(partial.instances[id]?.type ?? "");
			const layout = activeLayout(s);
			const existing = panelNode(layout, id);
			let without = s;
			if (existing) {
				const d0 = new Draft(layout);
				d0.detach(existing.id);
				d0.remove(existing.id);
				without = commit(s, env, d0);
			}
			let t = placeTarget(without, env, id, partial.places[id]);
			const at = t ? targetNode(layout, t) : void 0;
			if (at !== void 0 && layout.nodes[at] && hostChain(layout, at).includes(id)) t = defaultTarget(without, env, id);
			if (!t) {
				s = without;
				placed.push({
					instance: id,
					group: null
				});
				continue;
			}
			const carries = !!existing && !!nestedRoot(layout, id);
			const d = new Draft(carries ? layout : activeLayout(without));
			if (carries && existing) {
				d.detach(existing.id);
				d.remove(existing.id);
			}
			const node = {
				kind: "panel",
				id: env.ids(),
				parent: "",
				instance: id
			};
			d.set(node);
			const group = attach(d, env, node, t, type?.insert, type?.board);
			if (!existing && partial.docks) {
				const before = new Set(panelsInside(activeLayout(s), id).map((p) => p.instance));
				graftDock(d, env, s.doc, partial.docks, id, {
					placed: "come",
					only: new Set(Object.keys(partial.instances))
				});
				s = commit(s, env, d);
				for (const p of panelsInside(activeLayout(s), id)) if (!before.has(p.instance)) came.add(p.instance);
			} else s = commit(carries ? s : without, env, d);
			placed.push({
				instance: id,
				group
			});
		}
		return {
			state: settleActive(ensureDocks(s, env), env, state),
			placed
		};
	}
	// ../core/dist/document/transfer.js
	/**
	* Layouts as files (`diseno-ajustes.md`, A and S): a file holds the active
	* layout with the dock document's shape; importing adds its layouts as own
	* ones, leaving everything else as it is.
	*/
	function isDocument(env, rec) {
		return !!rec && !!env.types.get(rec.type)?.document;
	}
	/** Remove the panel nodes of some instances from a layout, and what that leaves empty. */
	function withoutPanels(layout, env, drop) {
		const d = new Draft(layout);
		let any = false;
		for (const n of Object.values(layout.nodes)) {
			if (n.kind !== "panel" || !drop(n.instance)) continue;
			d.detach(n.id);
			d.remove(n.id);
			any = true;
		}
		return any ? cleanup(d.finish(), env) : layout;
	}
	/**
	* The active layout as a file: the document's shape with that layout only,
	* without lock or touched mark, and the records of the panels it places,
	* documents left out. An own layout carries its name; a factory copy, its
	* origin, so the importing app names it.
	*/
	function exportLayout(state, env, exportState) {
		const kept = withoutPanels(activeLayout(state), env, (i) => isDocument(env, state.doc.instances[i]));
		const instances = {};
		for (const n of Object.values(kept.nodes)) {
			if (n.kind !== "panel") continue;
			const rec = state.doc.instances[n.instance];
			if (!rec) continue;
			if (exportState && rec.state !== void 0) {
				const s = exportState(n.instance, rec.type, rec.state);
				const { state: _s, ...rest } = rec;
				instances[n.instance] = s === void 0 ? rest : {
					...rest,
					state: s
				};
			} else instances[n.instance] = rec;
		}
		const { touched: _t, locked: _l, closed: _c, ...layout } = kept;
		return {
			format: 1,
			appVersion: state.doc.appVersion,
			instances,
			layouts: { [layout.id]: layout },
			order: [layout.id],
			byWidth: {},
			prefs: {}
		};
	}
	/** A name not used by any layout, compared without case and outer spaces: «Live show (2)». */
	function freeName(state, env, name) {
		const used = new Set(Object.keys(state.doc.layouts).map((id) => layoutName(state, env, id)?.trim().toLowerCase()));
		const base = name.trim();
		if (!used.has(base.toLowerCase())) return base;
		for (let k = 2;; k++) {
			const n = `${base} (${k})`;
			if (!used.has(n.toLowerCase())) return n;
		}
	}
	/** Shown name of a layout: its own, or its factory's. */
	function layoutName(state, env, id) {
		const l = state.doc.layouts[id];
		if (l?.name) return l.name;
		const f = env.factories.get(l?.origin?.factory ?? id);
		return f?.name === void 0 ? void 0 : textOf(f.name);
	}
	/**
	* Panels of the active layout that their type's rules do not allow where they
	* are go where new panels go (`diseno-ajustes.md`, R). Returns where each went.
	*/
	function fixRules(state, env) {
		let s = state;
		const moved = [];
		for (const n of Object.values(activeLayout(state).nodes)) {
			if (n.kind !== "panel" || placeFits(s, env, n.instance)) continue;
			const layout = activeLayout(s);
			const node = panelNode(layout, n.instance);
			if (!node) continue;
			const d0 = new Draft(layout);
			d0.detach(node.id);
			d0.remove(node.id);
			const without = commit(s, env, d0);
			const t = defaultTarget(without, env, n.instance, null);
			if (!t) {
				s = without;
				moved.push({
					instance: n.instance,
					group: null
				});
				continue;
			}
			const d = new Draft(activeLayout(without));
			const type = env.types.get(s.doc.instances[n.instance]?.type ?? "");
			const fresh = {
				kind: "panel",
				id: env.ids(),
				parent: "",
				instance: n.instance
			};
			d.set(fresh);
			const group = attach(d, env, fresh, t, type?.insert, type?.board);
			s = commit(without, env, d);
			moved.push({
				instance: n.instance,
				group
			});
		}
		return {
			state: s,
			moved
		};
	}
	/** Rename the instances a layout names, everywhere it names them. */
	function renameInstances(layout, map) {
		if (!map.size) return layout;
		const to = (id) => map.get(id) ?? id;
		const nodes = {};
		for (const [id, n] of Object.entries(layout.nodes)) if (n.kind === "panel") nodes[id] = {
			...n,
			instance: to(n.instance)
		};
		else if (n.kind === "root" && n.place.type === "nested") nodes[id] = {
			...n,
			place: {
				...n.place,
				host: to(n.place.host)
			}
		};
		else nodes[id] = n;
		const active = {};
		for (const [g, i] of Object.entries(layout.active)) active[g] = to(i);
		return {
			...layout,
			nodes,
			active
		};
	}
	/**
	* Import a file: it goes through both migration chains and the checks; each of
	* its layouts comes in as an own one, with a free name, without the file's
	* documents and with instance ids that clash renamed. The first one becomes
	* active; the result is checked as a whole. `fallbackName` names a layout
	* that has none and whose factory layout the app does not have.
	*/
	function importLayouts(state, env, app, raw, fallbackName) {
		const r = migrateDocument(raw, app);
		if (!r.ok) return r;
		const file = r.doc;
		const ids = file.order.filter((id) => file.layouts[id]);
		if (!ids.length) return {
			ok: false,
			reason: "invalid"
		};
		for (const id of ids) {
			const l = file.layouts[id];
			for (const n of Object.values(l.nodes)) if (n.kind === "root" && !env.presentations.has(n.presentation)) return {
				ok: false,
				reason: "presentation"
			};
		}
		let s = state;
		const added = [];
		for (const id of ids) {
			const src = file.layouts[id];
			const kept = withoutPanels(src, env, (i) => isDocument(env, file.instances[i]));
			const map = /* @__PURE__ */ new Map();
			const instances = { ...s.doc.instances };
			for (const n of Object.values(kept.nodes)) {
				if (n.kind !== "panel") continue;
				const rec = file.instances[n.instance];
				if (!rec || map.has(n.instance)) continue;
				if (env.types.get(rec.type)?.single) {
					if (!instances[n.instance]) instances[n.instance] = rec;
					continue;
				}
				if (instances[n.instance]) {
					const fresh = env.ids();
					map.set(n.instance, fresh);
					instances[fresh] = rec;
				} else instances[n.instance] = rec;
			}
			const newId = env.ids();
			const base = src.name ?? (src.origin ? layoutName(s, env, src.origin.factory) : void 0) ?? fallbackName;
			const { origin: _o, touched: _t, locked: _l, closed: _c, ...rest } = renameInstances(kept, map);
			const layout = settleLayout({
				...rest,
				id: newId,
				name: freeName(s, env, base)
			});
			s = {
				...s,
				doc: {
					...s.doc,
					instances,
					layouts: {
						...s.doc.layouts,
						[newId]: layout
					},
					order: [...s.doc.order, newId]
				}
			};
			added.push(newId);
		}
		const problems = checkDocument(s.doc);
		if (problems.length) return {
			ok: false,
			reason: "checks",
			problems
		};
		const first = added[0];
		const fixed = fixRules(activate$1(s, env, first), env);
		return {
			ok: true,
			state: fixed.state,
			layouts: added,
			moved: fixed.moved
		};
	}
	// ../core/dist/document/merge.js
	const same$1 = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
	/** Per key: the side that changed it since `base`; mine if both did. Absent means removed. */
	function pick(base, mine, theirs) {
		const out = {};
		for (const k of /* @__PURE__ */ new Set([
			...Object.keys(mine),
			...Object.keys(theirs),
			...Object.keys(base ?? {})
		])) {
			const v = base !== void 0 && !same$1(mine[k], base[k]) ? mine[k] : theirs[k];
			if (v !== void 0) out[k] = v;
		}
		return out;
	}
	/** Join what this tab changed with what another one saved since `base`, the last document both had. The layout on screen stays as it is here. */
	function mergeDocuments(base, mine, theirs, shown, widthClass) {
		const cur = mine.layouts[shown];
		const layouts = pick(base?.layouts, mine.layouts, theirs.layouts);
		if (cur) layouts[shown] = cur;
		const order = (base !== void 0 && !same$1(mine.order, base.order) ? mine.order : theirs.order).filter((id) => layouts[id]);
		for (const id of [...mine.order, ...theirs.order]) if (layouts[id] && !order.includes(id)) order.push(id);
		const instances = pick(base?.instances, mine.instances, theirs.instances);
		for (const l of Object.values(layouts)) for (const n of Object.values(l.nodes)) {
			if (n.kind !== "panel" || instances[n.instance]) continue;
			const i = mine.instances[n.instance] ?? theirs.instances[n.instance];
			if (i) instances[n.instance] = i;
		}
		for (const n of Object.values(cur?.nodes ?? {})) if (n.kind === "panel" && mine.instances[n.instance]) instances[n.instance] = mine.instances[n.instance];
		const byWidth = {};
		for (const [w, id] of Object.entries(pick(base?.byWidth, mine.byWidth, theirs.byWidth))) if (layouts[id]) byWidth[w] = id;
		if (cur) byWidth[widthClass] = shown;
		const prefs = pick(base?.prefs, mine.prefs, theirs.prefs);
		return {
			...mine,
			layouts,
			order,
			byWidth,
			prefs,
			instances
		};
	}
	/** The other tab's document taken into this tab's state; the same state if nothing changes. */
	function mergeExternal(state, other, base) {
		const doc = mergeDocuments(base, state.doc, other, state.view.layout, state.view.widthClass);
		if (same$1(doc, state.doc)) return state;
		return {
			...state,
			doc
		};
	}
	// ../core/dist/env.js
	/** Material 3 window size classes, measured on the dock's container. */
	const DEFAULT_WIDTHS = [
		{
			id: "compact",
			max: 599,
			mobile: true
		},
		{
			id: "medium",
			max: 839
		},
		{ id: "expanded" }
	];
	/** Width class for a width in CSS px. */
	function widthClassOf(widths, width) {
		for (const w of widths) if (w.max === void 0 || width <= w.max) return w.id;
		return widths[widths.length - 1]?.id ?? "expanded";
	}
	// ../core/dist/events.js
	/**
	* An app's function threw: its error is reported as an uncaught one, and the
	* dock goes on with the other functions and with saving.
	*/
	function reportThrown(error) {
		const g = globalThis;
		if (g.reportError) g.reportError(error);
		else g.console?.error(error);
	}
	/** Minimal typed emitter. */
	var Emitter = class {
		handlers = /* @__PURE__ */ new Map();
		on(name, fn) {
			let set = this.handlers.get(name);
			if (!set) {
				set = /* @__PURE__ */ new Set();
				this.handlers.set(name, set);
			}
			set.add(fn);
			return () => set.delete(fn);
		}
		emit(name, payload) {
			for (const fn of [...this.handlers.get(name) ?? []]) try {
				fn(payload);
			} catch (error) {
				reportThrown(error);
			}
		}
		clear() {
			this.handlers.clear();
		}
	};
	// ../core/dist/history.js
	/** A history with nothing in it, that keeps up to `limit` steps of each layout. */
	function emptyHistory(limit) {
		return {
			stacks: {},
			open: null,
			limit
		};
	}
	/** What the history keeps of a layout. */
	function snapshotOf(l) {
		return {
			nodes: l.nodes,
			roots: l.roots,
			...l.maximized !== void 0 ? { maximized: l.maximized } : {},
			...l.focusMode ? { focusMode: true } : {},
			...l.closed?.length ? { closed: l.closed } : {},
			...l.touched ? { touched: true } : {}
		};
	}
	function stacksOf(h, layout) {
		return h.stacks[layout] ?? {
			past: [],
			future: []
		};
	}
	/**
	* Record a step before applying a history command. With a merge key equal to
	* the open one, the step joins it (one step per gesture). `placed`: the
	* instance the command placed, if it was not in the layout.
	*/
	function record(h, before, command, merge, placed) {
		if (merge !== void 0 && h.open?.merge === merge && h.open.layout === before.id) return h;
		const past = [...stacksOf(h, before.id).past, {
			snap: snapshotOf(before),
			command,
			...placed !== void 0 ? { placed } : {}
		}];
		const trimmed = past.length > h.limit ? past.slice(past.length - h.limit) : past;
		return {
			...h,
			stacks: {
				...h.stacks,
				[before.id]: {
					past: trimmed,
					future: []
				}
			},
			open: merge !== void 0 ? {
				merge,
				layout: before.id
			} : null
		};
	}
	/**
	* Close the open step: the next command starts a new one. Given the current
	* layout, a step that ended where it began (a resize dragged and put back,
	* or cancelled with Escape) is dropped (`diseno-arrastre.md`, 1).
	*/
	function seal(h, current) {
		if (!h.open) return h;
		const closed = {
			...h,
			open: null
		};
		if (!current || current.id !== h.open.layout) return closed;
		const st = stacksOf(h, current.id);
		const top = st.past[st.past.length - 1];
		const shape = (s) => JSON.stringify({
			...s,
			touched: void 0
		});
		if (!top || shape(top.snap) !== shape(snapshotOf(current))) return closed;
		return {
			...closed,
			stacks: {
				...h.stacks,
				[current.id]: {
					...st,
					past: st.past.slice(0, -1)
				}
			}
		};
	}
	/** Whether a layout has a step to undo. */
	function canUndo(h, layout) {
		return stacksOf(h, layout).past.length > 0;
	}
	/** Whether a layout has a step to redo. */
	function canRedo(h, layout) {
		return stacksOf(h, layout).future.length > 0;
	}
	/**
	* Restore a snapshot onto the current state: leaves whose instance is gone are
	* dropped; separate windows become floating (one may stay a window within a
	* gesture); current active tabs are kept where they still apply; documents now
	* open and absent from the snapshot are placed; the rest stay unplaced.
	* Nested docks: a host opened since stays with its dock as it is; a document
	* opened since inside a host goes back to that dock; a panel saved inside a
	* host that has closed stays where it is (`diseno-presentaciones.md`, 10, hueco 49).
	* `placed`: what the step undone had placed, which goes.
	*/
	function rebase(state, env, snap, gesture, placed) {
		const cur = activeLayout(state);
		const { maximized: _m, focusMode: _f, closed: _c, touched: _t, ...keep } = cur;
		const base = {
			...keep,
			...snap,
			active: cur.active
		};
		const d = new Draft(base);
		for (const n of d.all()) if (n.kind === "panel" && !(n.instance in state.doc.instances)) {
			d.detach(n.id);
			d.remove(n.id);
		}
		const opening = newWindow(cur, snap, gesture);
		let z = nextFloatZ(base);
		for (const r of [...d.roots]) {
			const n = d.get(r);
			if (n?.kind !== "root" || n.place.type !== "window") continue;
			const now = cur.nodes[r];
			if (now?.kind === "root" && now.place.type === "window") {
				const { rect: _r, screen: _s, onTop: _o, ...base } = n.place;
				d.set({
					...n,
					place: {
						...base,
						...spotOf(now.place)
					}
				});
				continue;
			}
			if (r === opening) continue;
			const next = {
				...n,
				place: floatingFromWindow(n.place, z++, true)
			};
			d.set(next);
		}
		const restored = cleanup(d.finish(), env);
		const lost = /* @__PURE__ */ new Set();
		for (const n of Object.values(snap.nodes)) if (n.kind === "panel" && n.instance in state.doc.instances && !panelNode(restored, n.instance)) lost.add(n.instance);
		const s = reconcile(withLayout(state, restored), env, cur, {
			lost,
			...placed !== void 0 ? { placed } : {}
		});
		const done = activeLayout(s);
		const tabs = new Draft(done);
		for (const [g, inst] of Object.entries(cur.active)) {
			const p = panelNode(done, inst);
			if (p && p.parent === g && !p.hidden) tabs.setActive(g, inst);
		}
		const front = tabs.finish();
		return settleActive(front === done ? s : withLayout(s, front), env, state);
	}
	/**
	* The separate window a snapshot would open, or undefined: the first window of
	* the snapshot that is not open now, and only within a gesture (one gesture
	* opens one window). Windows open now stay open.
	*/
	function newWindow(cur, snap, gesture) {
		if (!gesture) return void 0;
		for (const r of snap.roots) {
			const n = snap.nodes[r];
			if (n?.kind !== "root" || n.place.type !== "window") continue;
			const now = cur.nodes[r];
			if (now?.kind === "root" && now.place.type === "window") continue;
			return r;
		}
	}
	/**
	* The root an undo (or redo) within a gesture would turn into a separate
	* window, or null: the DOM layer opens that window before dispatching
	* (`diseno-presentaciones.md`, 6, D).
	*/
	function pendingWindow(h, state, dir) {
		const cur = activeLayout(state);
		const st = stacksOf(h, cur.id);
		const entry = dir === "undo" ? st.past[st.past.length - 1] : st.future[st.future.length - 1];
		if (!entry) return null;
		return newWindow(cur, entry.snap, true) ?? null;
	}
	/** Undo one step of the active layout. */
	function undo(h, state, env, gesture) {
		const cur = activeLayout(state);
		const st = stacksOf(h, cur.id);
		const entry = st.past[st.past.length - 1];
		if (!entry) return null;
		const stacks = {
			past: st.past.slice(0, -1),
			future: [...st.future, {
				...entry,
				snap: snapshotOf(cur)
			}]
		};
		return {
			history: {
				...h,
				open: null,
				stacks: {
					...h.stacks,
					[cur.id]: stacks
				}
			},
			state: rebase(state, env, entry.snap, gesture, entry.placed),
			command: entry.command
		};
	}
	/** Redo one step of the active layout. */
	function redo(h, state, env, gesture) {
		const cur = activeLayout(state);
		const st = stacksOf(h, cur.id);
		const entry = st.future[st.future.length - 1];
		if (!entry) return null;
		const stacks = {
			past: [...st.past, {
				...entry,
				snap: snapshotOf(cur)
			}],
			future: st.future.slice(0, -1)
		};
		return {
			history: {
				...h,
				open: null,
				stacks: {
					...h.stacks,
					[cur.id]: stacks
				}
			},
			state: rebase(state, env, entry.snap, gesture),
			command: entry.command
		};
	}
	// ../core/dist/shortcuts.js
	/**
	* Key map as data. A chord is `Mod+Mod+Key`, with the key as a
	* `KeyboardEvent.code` name (`KeyM`, `Digit1`, `F6`, `PageDown`, `Enter`).
	* Abstract modifiers: `Dock` (Alt+Shift on Windows and Linux, Ctrl+Shift on
	* Mac) and `Primary` (Ctrl, or Cmd on Mac). A two-step sequence is two chords
	* separated by a space. The DOM layer listens and matches.
	*/
	const tabs = {};
	for (let i = 1; i <= 9; i++) tabs[`group.tab.${i}`] = {
		keys: [`Dock+Digit${i}`],
		scope: "controls"
	};
	/** Default shortcuts by shortcut id (a command id, or `group.tab.N`). */
	const DEFAULT_SHORTCUTS = {
		"focus.nextGroup": {
			keys: ["F6", "Ctrl+F6"],
			scope: "dock"
		},
		"focus.prevGroup": {
			keys: ["Shift+F6", "Ctrl+Shift+F6"],
			scope: "dock"
		},
		"focus.parentDock": {
			keys: [],
			scope: "dock"
		},
		"panel.move": {
			keys: ["Dock+KeyM"],
			scope: "controls"
		},
		"panel.pin": {
			keys: ["Dock+KeyP"],
			scope: "controls"
		},
		"window.float": {
			keys: ["Dock+KeyF"],
			scope: "controls"
		},
		"window.dock": {
			keys: [],
			scope: "controls"
		},
		"window.detach": {
			keys: [],
			scope: "controls"
		},
		"window.attach": {
			keys: [],
			scope: "controls"
		},
		"edge.dock": {
			keys: ["Dock+KeyB"],
			scope: "controls"
		},
		"edge.autoHide": {
			keys: [],
			scope: "controls"
		},
		"sheet.height": {
			keys: [],
			scope: "controls"
		},
		"mosaic.columns": {
			keys: [],
			scope: "controls"
		},
		"mosaic.swap": {
			keys: [],
			scope: "controls"
		},
		"mosaic.arrange": {
			keys: [],
			scope: "controls"
		},
		"panels.all": {
			keys: [],
			scope: "dock"
		},
		"group.maximize": {
			keys: ["Dock+Enter"],
			scope: "controls"
		},
		"history.undo": {
			keys: ["Dock+KeyZ"],
			scope: "controls"
		},
		"history.redo": {
			keys: ["Dock+KeyY"],
			scope: "controls"
		},
		...tabs,
		"group.nextTab": {
			keys: ["Dock+PageDown"],
			scope: "controls"
		},
		"group.prevTab": {
			keys: ["Dock+PageUp"],
			scope: "controls"
		},
		"panel.close": {
			keys: ["Delete"],
			scope: "controls"
		},
		"panel.rename": {
			keys: ["F2"],
			scope: "controls"
		},
		"layout.menu": {
			keys: [],
			scope: "dock"
		},
		"layout.saveAs": {
			keys: [],
			scope: "dock"
		},
		"layout.lock": {
			keys: [],
			scope: "dock"
		},
		"prefs.open": {
			keys: [],
			scope: "dock"
		},
		"shortcuts.help": {
			keys: [],
			scope: "dock"
		}
	};
	/** Shortcuts the app may reassign but not remove. */
	const ALWAYS_ACTIVE = /* @__PURE__ */ new Set(["focus.nextGroup", "focus.prevGroup"]);
	const MODS = [
		"Ctrl",
		"Alt",
		"Shift",
		"Meta"
	];
	const KEY = /^(Key[A-Z]|Digit[0-9]|F([1-9]|1[0-9]|2[0-4])|Enter|Escape|Tab|Space|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right)|ContextMenu|CapsLock|Numpad[0-9A-Za-z]+|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash|IntlBackslash)$/;
	const PUNCTUATION = /^(Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash|IntlBackslash)$/;
	/** Parse one chord for a platform; `null` if malformed. */
	function parseChord(text, platform) {
		const parts = text.split("+").map((p) => p.trim()).filter(Boolean);
		const key = parts.pop();
		if (!key || !KEY.test(key)) return null;
		const mods = /* @__PURE__ */ new Set();
		for (const p of parts) if (p === "Dock") {
			mods.add(platform === "mac" ? "Ctrl" : "Alt");
			mods.add("Shift");
		} else if (p === "Primary") mods.add(platform === "mac" ? "Meta" : "Ctrl");
		else if (MODS.includes(p)) mods.add(p);
		else return null;
		return {
			mods,
			key
		};
	}
	/** Canonical text of a chord: modifiers in a fixed order. */
	function chordText(c) {
		return [...MODS.filter((m) => c.mods.has(m)), c.key].join("+");
	}
	/** Parse a sequence of one or two chords. */
	function parseSequence(text, platform) {
		const steps = text.trim().split(/\s+/);
		if (steps.length < 1 || steps.length > 2) return null;
		const out = [];
		for (const s of steps) {
			const c = parseChord(s, platform);
			if (!c) return null;
			out.push(c);
		}
		return out;
	}
	/** Canonical text of a sequence for a platform, or `null` if malformed. */
	function resolveSequence(text, platform) {
		const seq = parseSequence(text, platform);
		return seq ? seq.map(chordText).join(" ") : null;
	}
	const isCharacter = (key) => /^(Key[A-Z]|Digit[0-9]|Space)$/.test(key) || PUNCTUATION.test(key);
	/** Why a chord cannot be used: browser or screen-reader reserved, single character, punctuation, or an editor key. */
	function chordProblems(text, platform) {
		const seq = parseSequence(text, platform);
		if (!seq) return ["invalid"];
		const out = /* @__PURE__ */ new Set();
		for (const c of seq) {
			const m = c.mods;
			const has = (x) => m.has(x);
			const only = (...xs) => m.size === xs.length && xs.every(has);
			if (isCharacter(c.key) && (m.size === 0 || only("Shift"))) out.add("single-character");
			if (PUNCTUATION.test(c.key)) out.add("reserved");
			if (c.key === "Escape" || c.key === "Tab") out.add("editor");
			if (c.key === "Insert" || c.key === "CapsLock") out.add("reserved");
			if (has(platform === "mac" ? "Meta" : "Ctrl") && !has("Alt") && [
				"KeyT",
				"KeyN",
				"KeyW",
				"KeyQ"
			].includes(c.key)) out.add("reserved");
			if (has("Ctrl") && (c.key === "Tab" || c.key === "PageUp" || c.key === "PageDown") && !has("Alt")) out.add("reserved");
			if (platform === "other") {
				if (has("Ctrl") && has("Alt")) out.add("reserved");
				if (only("Alt") && /^Key[A-Z]$/.test(c.key)) out.add("reserved");
			} else {
				if ((only("Alt") || only("Alt", "Shift")) && isCharacter(c.key)) out.add("reserved");
				if (has("Ctrl") && c.key.startsWith("Arrow")) out.add("reserved");
				if (has("Ctrl") && has("Alt")) out.add("reserved");
			}
		}
		return [...out];
	}
	/** Effective shortcut map: defaults, then the app's changes, then the user's. `null` removes, except always-active ones. */
	function effectiveShortcuts(app = {}, user = {}) {
		const out = {};
		const ids = /* @__PURE__ */ new Set([
			...Object.keys(DEFAULT_SHORTCUTS),
			...Object.keys(app),
			...Object.keys(user)
		]);
		for (const id of ids) {
			const def = DEFAULT_SHORTCUTS[id];
			const scope = def?.scope ?? "controls";
			let keys = def?.keys ?? [];
			if (id in app) keys = app[id] ?? null;
			if (id in user) keys = user[id] ?? null;
			if (keys === null || keys.length === 0) {
				if (ALWAYS_ACTIVE.has(id) && def) out[id] = def;
				continue;
			}
			out[id] = {
				keys,
				scope
			};
		}
		return out;
	}
	/**
	* Every shortcut id the dock knows, with the app's keys before the user's
	* changes: the defaults, then the app's changes. Ids without keys are listed
	* too, for the editor (`diseno-ajustes.md`, M).
	*/
	function baseShortcuts(app = {}) {
		const out = {};
		for (const id of /* @__PURE__ */ new Set([...Object.keys(DEFAULT_SHORTCUTS), ...Object.keys(app)])) {
			const def = DEFAULT_SHORTCUTS[id];
			const keys = id in app ? app[id] ?? [] : def?.keys ?? [];
			out[id] = {
				keys: keys.length === 0 && ALWAYS_ACTIVE.has(id) && def ? def.keys : keys,
				scope: def?.scope ?? "controls"
			};
		}
		return out;
	}
	/**
	* Conflicts for a platform: the same resolved sequence, or one that starts
	* with another, where scopes overlap (`dock` overlaps everything).
	*/
	function conflicts(map, platform) {
		const by = /* @__PURE__ */ new Map();
		for (const [id, s] of Object.entries(map)) for (const k of s.keys) {
			const r = resolveSequence(k, platform);
			if (!r) continue;
			const list = by.get(r) ?? [];
			list.push({
				id,
				scope: s.scope
			});
			by.set(r, list);
		}
		const out = [];
		for (const [chord, list] of by) {
			const ids = [...new Set(list.map((x) => x.id))];
			if (ids.length > 1) out.push({
				chord,
				ids
			});
		}
		for (const [short, a] of by) {
			const longer = /* @__PURE__ */ new Set();
			for (const [long, b] of by) if (long.startsWith(`${short} `)) for (const x of b) longer.add(x.id);
			const own = new Set(a.map((x) => x.id));
			const others = [...longer].filter((id) => !own.has(id));
			for (const id of own) if (others.length) out.push({
				chord: short,
				ids: [id, ...others],
				prefix: true
			});
		}
		return out;
	}
	// ../core/dist/dock.js
	/** Waits before trying a failed save again, in ms. After them, it waits for the next change. */
	const RETRY_AFTER = [
		1e3,
		5e3,
		3e4
	];
	/** Call later, where there are timers; returns what stops it. In Node it does not keep the process alive. */
	function later(ms, fn) {
		const g = globalThis;
		const t = g.setTimeout?.(fn, ms);
		t?.unref?.();
		return t === void 0 ? void 0 : () => g.clearTimeout?.(t);
	}
	function defaultIds() {
		const c = globalThis.crypto;
		let n = 0;
		const prefix = Math.random().toString(36).slice(2, 8);
		return () => c?.randomUUID?.() ?? `${prefix}-${(n++).toString(36)}`;
	}
	/**
	* Prototype of every dock. With a tag and a prototype of its own, what makes
	* plain objects reactive (Vue's `reactive`, Svelte's `$state`, Solid's stores)
	* leaves a dock as it is instead of wrapping it in a `Proxy`, which would be
	* another object (`diseno-adaptadores.md`, hueco 3).
	*/
	const DOCK_PROTOTYPE = Object.freeze(Object.create(Object.prototype, { [Symbol.toStringTag]: { value: "Dock" } }));
	/** True when every space is as before, but for half a px. */
	function sameSpaces(before, now) {
		return Object.keys(before).length === now.length && now.every(([id, s]) => {
			const b = before[id];
			return !!b && Math.abs(b.inline - s.inline) < .5 && Math.abs(b.block - s.block) < .5;
		});
	}
	/** Create a dock. Works without a DOM; the DOM layer mounts it. */
	function createDock(options) {
		const types = /* @__PURE__ */ new Map();
		for (const t of options.types ?? []) {
			if (types.has(t.id)) throw new Error(`tessellae: type ${t.id} registered twice`);
			types.set(t.id, t);
		}
		const presentations = new Map([
			freePresentation,
			fixedPresentation,
			zonesPresentation,
			mobilePresentation,
			boardPresentation
		].map((p) => [p.id, p]));
		for (const p of options.presentations ?? []) presentations.set(p.id, p);
		const factories = /* @__PURE__ */ new Map();
		for (const f of options.layouts) {
			if (factories.has(f.id)) throw new Error(`tessellae: factory layout ${f.id} given twice`);
			factories.set(f.id, f);
		}
		if (!factories.size) throw new Error("tessellae: at least one factory layout is needed");
		const widths = options.widths ?? DEFAULT_WIDTHS;
		const mobile = mobileFactory(options.layouts, widths, types, options.mobileName);
		if (mobile) factories.set(mobile.id, mobile);
		const around = /* @__PURE__ */ new Map();
		const env = {
			types,
			presentations,
			factories,
			prefDefaults: {
				...LIBRARY_PREFS,
				...options.prefs,
				shortcuts: Object.fromEntries(Object.entries(baseShortcuts(options.shortcuts)).map(([id, s]) => [id, s.keys]))
			},
			widths,
			ids: options.ids ?? defaultIds(),
			around
		};
		const app = {
			...options.appVersion !== void 0 ? { appVersion: options.appVersion } : {},
			...options.migrations ? { migrations: options.migrations } : {}
		};
		const events = new Emitter();
		const listeners = /* @__PURE__ */ new Set();
		let history = emptyHistory(options.historyLimit ?? 100);
		let beforeClose = null;
		const rootSpaces = /* @__PURE__ */ new Map();
		const spaceKey = (layout, root) => `${layout}\u0000${root}`;
		let status = options.storage ? "loading" : "ready";
		const setStatus = (next) => {
			if (status === next) return;
			status = next;
			events.emit("status", { status });
		};
		let disposed = false;
		let lastViewport = options.width !== void 0 ? { width: options.width } : void 0;
		const viewFor = (doc, width) => {
			const widthClass = width !== void 0 ? widthClassOf(env.widths, width) : env.widths[env.widths.length - 1]?.id ?? "expanded";
			return {
				layout: doc.byWidth[widthClass] ?? defaultLayoutFor(doc, env, widthClass) ?? doc.order[0] ?? "",
				widthClass,
				activeGroup: null,
				peek: null,
				spaces: {}
			};
		};
		const migrateType = (s, t) => {
			let instances;
			for (const [id, inst] of Object.entries(s.doc.instances)) {
				if (inst.type !== t.id) continue;
				if (inst.stateVersion >= typeVersion(t) && !inst.migrationFailed) continue;
				instances ??= { ...s.doc.instances };
				try {
					const state = inst.state === void 0 ? void 0 : migrateState(t, inst.state, inst.stateVersion);
					const { migrationFailed: _f, state: _s, ...rest } = inst;
					instances[id] = {
						...rest,
						stateVersion: typeVersion(t),
						...state !== void 0 ? { state } : {}
					};
				} catch (error) {
					instances[id] = {
						...inst,
						migrationFailed: true
					};
					events.emit("migrationFailed", {
						instance: id,
						type: t.id,
						error
					});
				}
			}
			return instances ? {
				...s,
				doc: {
					...s.doc,
					instances
				}
			} : s;
		};
		const fromDoc = (doc) => {
			let s = {
				doc,
				view: viewFor(doc, lastViewport?.width)
			};
			for (const t of types.values()) s = migrateType(s, t);
			return reconcile(s, env);
		};
		let state = fromDoc(factoryDocument(app, env));
		let saveQueued = false;
		let dirty = false;
		let busy = false;
		let outside = false;
		let failures = 0;
		let stopRetry;
		const canSave = () => dirty && status === "ready" && !!options.storage && (disposed || !history.open);
		const scheduleSave = () => {
			dirty = true;
			failures = 0;
			if (saveQueued || disposed || !canSave()) return;
			saveQueued = true;
			Promise.resolve().then(() => {
				saveQueued = false;
				return work();
			});
		};
		/** Save, and take in what another tab wrote, until nothing is left. What changes meanwhile goes in the next round. */
		const work = async () => {
			if (busy) return;
			busy = true;
			try {
				for (;;) if (outside && !disposed) {
					outside = false;
					await readOutside();
				} else if (!canSave() || !await saveNow()) break;
			} finally {
				busy = false;
			}
		};
		/** False if it failed: what changed is still to be saved, and is tried again a few times. */
		const saveNow = async () => {
			const storage = options.storage;
			stopRetry?.();
			dirty = false;
			const sent = state.doc;
			try {
				if (!storage.update) {
					await storage.save(sent);
					synced = sent;
				} else {
					let written = sent;
					const before = synced;
					const shown = state.view.layout;
					const width = state.view.widthClass;
					await storage.update((stored) => {
						const r = stored === null || stored === void 0 ? null : loadDocument(stored, app, env);
						written = r?.ok ? mergeDocuments(before, sent, r.doc, shown, width) : sent;
						return written;
					});
					synced = written;
					if (written !== sent && !disposed) takeIn(written, sent);
				}
				failures = 0;
				return true;
			} catch (error) {
				dirty = true;
				const wait = RETRY_AFTER[failures++];
				if (failures === 1) events.emit("saveFailed", { error });
				if (wait !== void 0 && !disposed) stopRetry = later(wait, () => void work());
				return false;
			}
		};
		/** The document last read from or written to storage: the base of each merge. */
		let synced;
		/** Take a stored document into the state, against `base` (`diseno-ajustes.md`, H2). */
		const takeIn = (theirs, base) => {
			const shown = state.view.layout;
			orphan = theirs.layouts[shown] ? void 0 : base?.layouts[shown] ? shown : orphan;
			const merged = mergeExternal(state, theirs, base);
			if (merged === state) return;
			let s = merged;
			for (const t of types.values()) s = migrateType(s, t);
			setState(s, {
				type: "system",
				reason: "external"
			}, false);
		};
		let stopWatching;
		/** The shown layout another tab removed: kept while shown, gone once this tab switches away. */
		let orphan;
		const takeExternal = () => {
			outside = true;
			work();
		};
		const readOutside = async () => {
			if (!options.storage || status !== "ready") return;
			let raw;
			try {
				raw = await options.storage.load();
			} catch {
				return;
			}
			const r = raw === null || raw === void 0 ? null : loadDocument(raw, app, env);
			if (!r?.ok || disposed) return;
			const base = synced;
			synced = r.doc;
			try {
				takeIn(r.doc, base);
			} catch (error) {
				reportThrown(error);
			}
		};
		let persistAsked = false;
		const askPersist = async () => {
			persistAsked = true;
			const st = options.storage;
			if (!st?.persist) return false;
			let granted = false;
			try {
				granted = await st.persisted?.() ? true : await st.persist();
			} catch {
				granted = false;
			}
			events.emit("persisted", { granted });
			return granted;
		};
		const setState = (arriving, change, save = true) => {
			const prev = state;
			let incoming = arriving;
			if (orphan !== void 0 && incoming.view.layout !== orphan) {
				const { [orphan]: _gone, ...layouts } = incoming.doc.layouts;
				const gone = orphan;
				orphan = void 0;
				const byWidth = Object.fromEntries(Object.entries(incoming.doc.byWidth).filter(([, id]) => id !== gone));
				incoming = {
					...incoming,
					doc: {
						...incoming.doc,
						layouts,
						byWidth,
						order: incoming.doc.order.filter((id) => id !== gone)
					}
				};
			}
			if (!("reason" in change && change.reason === "external") && effectivePrefs(incoming.doc, env.prefDefaults).closedWindow === "place") {
				const was = change.type === "system" && "reason" in change && change.reason === "load" || incoming.view.layout !== prev.view.layout ? void 0 : activeLayout(prev);
				const roots = rootsOf(activeLayout(incoming)).filter((r) => r.place.type === "floating" && r.place.wasWindow).filter((r) => {
					const old = was?.nodes[r.id];
					return !(old?.kind === "root" && old.place.type === "floating" && old.place.wasWindow);
				}).map((r) => r.id);
				if (roots.length) incoming = placeClosed(incoming, env, roots);
			}
			let moved = [];
			if (incoming.view.layout !== prev.view.layout || "reason" in change && change.reason === "load") ({state: incoming, moved} = fixRules(incoming, env));
			const next = materializeAll(settleActive(incoming, env, prev), lastViewport);
			if (next === prev) return;
			state = next;
			for (const l of [...listeners]) try {
				l(next, prev, change);
			} catch (error) {
				reportThrown(error);
			}
			for (const m of moved) events.emit("announce", {
				key: "restore.placed",
				params: m
			});
			if (save && (next.doc !== prev.doc || moved.length)) scheduleSave();
		};
		const ready = options.storage ? (async () => {
			const storage = options.storage;
			let raw;
			try {
				raw = await storage.load();
			} catch (error) {
				setStatus("failed");
				events.emit("loadFailed", {
					reason: "invalid",
					error
				});
				events.emit("announce", {
					key: "load.failed",
					params: { reason: "invalid" }
				});
				if (lastViewport) applyViewport(lastViewport);
				return {
					ok: false,
					reason: "invalid"
				};
			}
			let outcome = { ok: true };
			let held = false;
			if (raw !== null && raw !== void 0) {
				let r = loadDocument(raw, app, env);
				if (r.ok) try {
					setState(fromDoc(r.doc), {
						type: "system",
						reason: "load"
					}, false);
					synced = r.doc;
				} catch (error) {
					r = {
						ok: false,
						reason: "checks",
						error
					};
				}
				if (!r.ok) {
					try {
						await storage.backup(raw, r.reason);
					} catch (error) {
						held = true;
						events.emit("saveFailed", { error });
					}
					events.emit("loadFailed", {
						reason: r.reason,
						...r.problems ? { problems: r.problems } : {},
						...r.error !== void 0 ? { error: r.error } : {}
					});
					events.emit("announce", {
						key: "load.failed",
						params: { reason: r.reason }
					});
					outcome = {
						ok: false,
						reason: r.reason
					};
				}
			}
			setStatus(held ? "failed" : "ready");
			synced ??= state.doc;
			if (lastViewport) applyViewport(lastViewport);
			if (storage.watch && !disposed) stopWatching = storage.watch(takeExternal);
			if (storage.persisted) storage.persisted().then((granted) => events.emit("persisted", { granted }), () => events.emit("persisted", { granted: false }));
			return outcome;
		})() : Promise.resolve({ ok: true });
		const announce = (a) => events.emit("announce", a);
		const rejected = (c, reason, detail) => {
			events.emit("rejected", {
				command: c.type,
				reason,
				...detail !== void 0 ? { detail } : {}
			});
			if (reason === "gesture") events.emit("gestureRequired", { command: c.type });
			return detail === void 0 ? {
				status: "rejected",
				reason
			} : {
				status: "rejected",
				reason,
				detail
			};
		};
		const shapeChanged = (a, b) => !!a && !!b && (a.nodes !== b.nodes || a.roots !== b.roots || a.maximized !== b.maximized || a.focusMode !== b.focusMode);
		/** End the open gesture; what it changed can be saved now. */
		const seal$1 = () => {
			const wasOpen = !!history.open;
			history = seal(history, activeLayout(state));
			if (wasOpen && dirty) scheduleSave();
		};
		const run = (c, opts) => {
			const meta = COMMANDS[c.type];
			if (opts.merge === void 0 || opts.merge !== history.open?.merge) seal$1();
			if (c.type === "history.undo" || c.type === "history.redo") {
				if (activeLayout(state).locked) return rejected(c, "locked");
				const r = (c.type === "history.undo" ? undo : redo)(history, state, env, !!opts.gesture);
				if (!r) return rejected(c, "no-change");
				history = r.history;
				const a = c.type === "history.undo" ? {
					key: "history.undone",
					params: { command: r.command }
				} : {
					key: "history.redone",
					params: { command: r.command }
				};
				setState(r.state, c);
				announce(a);
				return {
					status: "applied",
					state,
					announce: a
				};
			}
			if (c.type === "layout.import") {
				let r;
				let s = state;
				try {
					r = importLayouts(state, env, app, c.document, c.name ?? "Imported layout");
					if (r.ok) {
						s = r.state;
						for (const t of types.values()) s = migrateType(s, t);
					}
				} catch (error) {
					r = {
						ok: false,
						reason: "checks",
						error
					};
				}
				if (!r.ok) {
					events.emit("importFailed", {
						reason: r.reason,
						...r.problems ? { problems: r.problems } : {},
						...r.error !== void 0 ? { error: r.error } : {}
					});
					return rejected(c, "invalid", r.reason);
				}
				if (status === "failed") setStatus("ready");
				const first = r.layouts[0];
				const a = {
					key: "layout.import",
					params: {
						layout: first,
						value: s.doc.layouts[first]?.name ?? ""
					}
				};
				setState(s, c);
				announce(a);
				for (const m of r.moved) announce({
					key: "restore.placed",
					params: m
				});
				if (!persistAsked) askPersist();
				return {
					status: "applied",
					state,
					announce: a
				};
			}
			const prev = state;
			const out = applyCommand(prev, env, c, opts.gesture ? { gesture: true } : {});
			if (!out.ok) return rejected(c, out.reason, out.detail);
			const next = meta.layout ? materializeAll(out.state, lastViewport) : out.state;
			if (meta.history && !screenOnly(activeLayout(prev), c)) {
				const before = activeLayout(prev);
				const after = next.doc.layouts[before.id];
				const own = "instance" in c ? c.instance : void 0;
				const placed = own !== void 0 && !panelNode(before, own) && after && panelNode(after, own) ? own : void 0;
				if (shapeChanged(before, after)) history = record(history, before, c.type, opts.merge, placed);
			}
			setState(next, c);
			announce(out.announce);
			if (c.type === "layout.saveAs" && !persistAsked) askPersist();
			return {
				status: "applied",
				state,
				announce: out.announce
			};
		};
		/** Closes waiting for the app's answer: another close of the same instance gets the same answer (`spec-dom.md`, 9). */
		const closing = /* @__PURE__ */ new Map();
		/**
		* Asks for the documents in its dock, from the inside out, and for it last;
		* one «no» stops everything, and nothing closes until every one said yes
		* (`diseno-presentaciones.md`, 10, 13 and hueco 54).
		*/
		const closeDocument = (c, opts) => {
			const waiting = closing.get(c.instance);
			if (waiting) return {
				status: "pending",
				result: waiting
			};
			const blocked = closeBlocker(state, env, c.instance);
			if (blocked !== void 0 && blocked !== c.instance) return rejected(c, "not-allowed", `${blocked} cannot close`);
			const asked = /* @__PURE__ */ new Set();
			const next = () => closesWith(state, env, c.instance).find((i) => !asked.has(i));
			let result;
			const ask = (i) => {
				asked.add(i);
				const own = closing.get(i);
				if (own && own !== result) return own.then((r) => r.status === "applied");
				return beforeClose ? beforeClose(i) : true;
			};
			let pending;
			for (let i = next(); i !== void 0; i = next()) {
				const answer = ask(i);
				if (answer === false) return rejected(c, "intercepted");
				if (answer !== true) {
					pending = answer;
					break;
				}
			}
			if (!pending) return run(c, opts);
			const first = pending;
			const mine = new Set(closesWith(state, env, c.instance).filter((i) => !closing.has(i)));
			events.emit("closePending", { instance: c.instance });
			const all = async () => {
				if (!await first) return false;
				for (let i = next(); i !== void 0; i = next()) if (!await ask(i)) return false;
				return true;
			};
			const answered = all().catch(() => false).then((ok) => {
				for (const i of mine) if (closing.get(i) === answered) closing.delete(i);
				events.emit("closeResolved", {
					instance: c.instance,
					closed: ok
				});
				if (!ok) return rejected(c, "intercepted");
				if (!state.doc.instances[c.instance]) return rejected(c, "missing");
				return run(c, opts);
			});
			result = answered;
			for (const i of mine) closing.set(i, answered);
			return {
				status: "pending",
				result: answered
			};
		};
		function applyViewport(v) {
			let s = state;
			const widthClass = widthClassOf(env.widths, v.width);
			if (widthClass !== s.view.widthClass) {
				const layout = s.doc.byWidth[widthClass] ?? defaultLayoutFor(s.doc, env, widthClass);
				s = {
					...s,
					view: {
						...s.view,
						widthClass
					}
				};
				if (layout && layout !== s.view.layout) {
					s = activate$1(s, env, layout);
					announce({
						key: "layout.byWidth",
						params: {
							layout,
							width: widthClass
						}
					});
				}
			}
			setState(materializeAll(s, v), {
				type: "system",
				reason: "viewport"
			});
		}
		/**
		* Turn proportion sizes into px wherever the space is known: the main root
		* (viewport), floating and window roots (their rect), and edge and nested
		* roots the DOM layer measured. The space of each mosaic goes to the view.
		*/
		function materializeAll(s, v) {
			const l = s.doc.layouts[s.view.layout];
			if (!l) return s;
			let next = l;
			const mosaics = Object.values(l.nodes).some((n) => n.kind === "mosaic");
			const found = [];
			const roots = rootsOf(l);
			const edged = roots.some((r) => r.place.type === "edge");
			for (const r of roots) {
				let space;
				const measured = rootSpaces.get(spaceKey(l.id, r.id));
				if (r.place.type === "main") space = measured ?? (!edged && v?.height !== void 0 ? {
					inline: v.width,
					block: v.height
				} : void 0);
				else if (r.place.type === "floating" || r.place.type === "window" && r.place.rect) {
					const rect = r.place.rect;
					space = {
						inline: rect.width,
						block: rect.height
					};
				} else space = measured;
				if (space) next = materializeSizes(next, s.doc, env, r.id, space);
				const box = measured ?? space;
				if (mosaics && box) found.push(...mosaicSpaces(next, s.doc, env, r.id, box));
			}
			const spaces = sameSpaces(s.view.spaces, found) ? s.view.spaces : Object.fromEntries(found);
			if (next === l && spaces === s.view.spaces) return s;
			return {
				doc: next === l ? s.doc : {
					...s.doc,
					layouts: {
						...s.doc.layouts,
						[l.id]: next
					}
				},
				view: spaces === s.view.spaces ? s.view : {
					...s.view,
					spaces
				}
			};
		}
		const dock = {
			commands: Object.fromEntries(Object.entries(cmd).map(([ns, makers]) => [ns, Object.fromEntries(Object.entries(makers).map(([name, make]) => [name, (args, opts) => dock.dispatch(make(args), opts)]))])),
			setInstanceState(instance, next) {
				const inst = state.doc.instances[instance];
				if (!inst) return false;
				if (inst.state === next) return true;
				const { state: _old, ...rest } = inst;
				const updated = next === void 0 ? rest : {
					...rest,
					state: next
				};
				setState({
					...state,
					doc: {
						...state.doc,
						instances: {
							...state.doc.instances,
							[instance]: updated
						}
					}
				}, {
					type: "system",
					reason: "instance-state"
				});
				return true;
			},
			get state() {
				return state;
			},
			get status() {
				return status;
			},
			ready,
			events,
			history: {
				seal: seal$1,
				canUndo: () => canUndo(history, state.view.layout),
				canRedo: () => canRedo(history, state.view.layout)
			},
			dispatch(c, opts = {}) {
				if (disposed) return {
					status: "rejected",
					reason: "invalid",
					detail: "disposed"
				};
				if (status === "loading") return rejected(c, "loading");
				if (options.intercept && !options.intercept(c, state)) return rejected(c, "intercepted");
				if (c.type === "panel.close") {
					const inst = state.doc.instances[c.instance];
					if (inst && types.get(inst.type)?.document) return closeDocument(c, opts);
				}
				return run(c, opts);
			},
			subscribe(l) {
				listeners.add(l);
				return () => listeners.delete(l);
			},
			registerType(t) {
				if (types.has(t.id)) throw new Error(`tessellae: type ${t.id} registered twice`);
				types.set(t.id, t);
				setState(reconcile(migrateType(state, t), env), {
					type: "system",
					reason: "register"
				});
				return () => {
					if (types.get(t.id) !== t) return;
					types.delete(t.id);
					setState({ ...state }, {
						type: "system",
						reason: "unregister"
					}, false);
				};
			},
			type: (id) => types.get(id),
			setViewport(v) {
				if (!(v.width > 0)) return;
				lastViewport = v.height !== void 0 ? {
					width: v.width,
					height: v.height
				} : { width: v.width };
				if (status === "loading") return;
				applyViewport(lastViewport);
			},
			measure(root, space, kept) {
				rootSpaces.set(spaceKey(state.view.layout, root), space);
				const r = activeLayout(state).nodes[root];
				if (kept && r?.kind === "root" && r.place.type === "nested") around.set(r.place.host, kept);
				if (status !== "loading") setState(state, {
					type: "system",
					reason: "viewport"
				}, true);
			},
			setBeforeClose(fn) {
				beforeClose = fn;
			},
			targets: (what) => targets(state, env, what),
			checkTarget: (what, t) => checkTarget(state, env, what, t),
			permits: (type, node) => presentationAllows(state, env, type, node),
			hostOf: (instance) => {
				const l = activeLayout(state);
				const p = panelNode(l, instance);
				return (p && hostAbove(l, p.id)) ?? null;
			},
			nestedIn: (host) => nestedRoot(activeLayout(state), host)?.id ?? null,
			closesWith: (instance) => closesWith(state, env, instance),
			closeBlocker: (instance) => closeBlocker(state, env, instance) ?? null,
			visiblePanels: () => visiblePanels(state, env),
			readingOrder: () => readingOrder(state, env),
			neighbor: (group, axis, side) => neighbor(state, env, group, axis, side),
			boardLimits: (widget) => {
				const l = activeLayout(state);
				const n = l.nodes[widget];
				const g = n?.parent ? l.nodes[n.parent] : void 0;
				return g?.kind === "grid" ? widgetSize(state, env, l, widget, g.columns) : null;
			},
			sizes: (root, space) => resolveSizes(activeLayout(state), state.doc, env, root, space),
			mosaics: (root, space) => {
				const l = activeLayout(state);
				return new Map(mosaicSpaces(l, state.doc, env, root, space).map(([id, s]) => [id, viewMosaic(l, state.doc, env, l.nodes[id], s)]));
			},
			mosaic: (id) => mosaicNow(state, env, id) ?? null,
			arrangeable: (node) => presentationAllows(state, env, "mosaic.arrange", node) && !("ok" in arrangeable(state, env, node)),
			foldedAt: (node) => foldedAt(state, env, node) ?? null,
			minSpace: (node) => {
				const l = activeLayout(state);
				return {
					inline: constraintOf(l, state.doc, env, node, "inline").min,
					block: constraintOf(l, state.doc, env, node, "block").min
				};
			},
			check: (c, opts = {}) => {
				if (disposed) return "invalid";
				if (status === "loading") return "loading";
				if (c.type === "layout.import") return null;
				if (c.type === "history.undo" || c.type === "history.redo") {
					if (activeLayout(state).locked) return "locked";
					return (c.type === "history.undo" ? canUndo : canRedo)(history, state.view.layout) ? null : "no-change";
				}
				const out = applyCommand(state, env, c, opts.gesture ? { gesture: true } : {});
				return out.ok ? null : out.reason;
			},
			historyWindow: (dir) => pendingWindow(history, state, dir),
			closeWindows(roots) {
				const l = activeLayout(state);
				const only = roots ? new Set(roots) : null;
				const next = windowsToFloating$1(l, (id) => !!only && !only.has(id));
				if (next === l) return;
				setState({
					...state,
					doc: {
						...state.doc,
						layouts: {
							...state.doc.layouts,
							[l.id]: next
						}
					}
				}, {
					type: "system",
					reason: "windows"
				});
			},
			prefs: () => effectivePrefs(state.doc, env.prefDefaults),
			defaultPrefs: () => env.prefDefaults,
			widths: () => env.widths,
			layoutName: (id) => layoutName(state, env, id),
			shortcuts: () => effectiveShortcuts(options.shortcuts, state.doc.prefs.shortcuts),
			defaultShortcuts: () => baseShortcuts(options.shortcuts),
			reopenable: () => {
				const l = activeLayout(state);
				return [...rootsOf(l).filter((r) => r.place.type === "floating" && r.place.wasWindow).map((r) => r.id), ...(l.closed ?? []).filter((x) => closedHolds(l, x)).map((x) => x.root)];
			},
			reopenSpot: (root) => {
				const l = activeLayout(state);
				const n = l.nodes[root];
				if (n?.kind === "root") return n.place.type === "floating" && n.place.wasWindow ? n.place.window ?? {} : null;
				const rec = l.closed?.find((x) => x.root === root);
				const r = rec && closedHolds(l, rec) ? rec.nodes[rec.root] : void 0;
				return r?.kind === "root" && r.place.type === "floating" ? r.place.window ?? {} : null;
			},
			exportDocument: () => state.doc,
			exportLayout: (exportState) => exportLayout(state, env, exportState),
			requestPersistence: () => askPersist(),
			backups: async () => options.storage?.backups ? options.storage.backups() : [],
			markBackupSeen: async (id) => {
				await options.storage?.markSeen?.(id);
			},
			exportPanels: (ids, opts) => exportPanels(state, ids, opts),
			restorePanels(partial) {
				const r = restorePanels(state, env, partial);
				setState(r.state, {
					type: "system",
					reason: "restore"
				});
				for (const p of r.placed) announce({
					key: "restore.placed",
					params: p
				});
				return r.placed;
			},
			dispose() {
				if (disposed) return;
				disposed = true;
				stopWatching?.();
				stopRetry?.();
				listeners.clear();
				events.clear();
				work();
			}
		};
		return Object.setPrototypeOf(dock, DOCK_PROTOTYPE);
	}
	// ../dom/dist/announce.js
	/**
	* Announcements: `ariaNotify()` where it exists, a hidden `status` region
	* otherwise. Several in the same microtask become one, because a screen
	* reader may read only the last one.
	*/
	var Announcer = class {
		region;
		queue = [];
		scheduled = false;
		target;
		heard;
		/** `heard` gets each text as it goes out, several joined in one (`MountOptions.onAnnounce`). */
		constructor(target, heard) {
			this.target = target;
			this.heard = heard;
			const doc = target.ownerDocument;
			this.region = doc.createElement("div");
			this.region.className = "tsl-live";
			this.region.setAttribute("role", "status");
			this.region.setAttribute("aria-live", "polite");
			this.region.setAttribute("aria-atomic", "true");
			this.region.dataset.tsl = "live";
		}
		/** Queue a text; empty texts are ignored. */
		say(text) {
			if (!text) return;
			this.queue.push(text);
			if (this.scheduled) return;
			this.scheduled = true;
			queueMicrotask(() => this.flush());
		}
		/** Last text sent, for tests. */
		last = "";
		flush() {
			this.scheduled = false;
			const text = [...new Set(this.queue)].join(". ");
			this.queue = [];
			if (!text) return;
			this.last = text;
			this.heard?.(text);
			if (typeof this.target.ariaNotify === "function") {
				this.target.ariaNotify(text);
				return;
			}
			this.region.textContent = "";
			const view = this.region.ownerDocument.defaultView;
			const set = () => {
				this.region.textContent = text;
			};
			if (view) view.requestAnimationFrame(set);
			else set();
		}
	};
	// ../dom/dist/focus.js
	/** Run after a painted frame: two animation frames (`pruebas.md`, 7). */
	function afterPaint(win, fn) {
		win.requestAnimationFrame(() => win.requestAnimationFrame(fn));
	}
	/**
	* Move focus; never to `body`. The dock's own elements take focus without
	* scrolling (a tab is revealed by scrolling its list only), so `focus()` never
	* scrolls a group's hidden overflow. Inside a panel's host the browser scrolls
	* as usual: the app's content is the app's.
	*/
	function focusEl(el) {
		if (!el || !el.focus) return false;
		el.focus({ preventScroll: !el.closest(".tsl-host") });
		return el.ownerDocument.activeElement === el;
	}
	/** Focusable descendants in tab order, visible ones only. */
	function focusables(root) {
		return [...root.querySelectorAll("a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),iframe,[tabindex],[contenteditable=\"true\"]")].filter((el) => el.tabIndex >= 0 && !el.closest("[inert]"));
	}
	// ../dom/dist/keys.js
	/**
	* Shortcut matching. Letters by `key` without case, and by `code` when not a
	* Latin letter; digits and everything else by `code` (`spec-dom.md`, 11).
	*/
	const MAC_MODS = {
		Ctrl: "⌃",
		Alt: "⌥",
		Shift: "⇧",
		Meta: "⌘"
	};
	/** US characters of the keys matched by `code`, when the browser does not give the layout. */
	const US_KEYS = {
		Minus: "-",
		Equal: "=",
		BracketLeft: "[",
		BracketRight: "]",
		Backslash: "\\",
		Semicolon: ";",
		Quote: "'",
		Backquote: "`",
		Comma: ",",
		Period: ".",
		Slash: "/",
		IntlBackslash: "\\"
	};
	function keyText(code, layout, names) {
		const letter = /^Key([A-Z])$/.exec(code);
		if (letter) return letter[1];
		const digit = /^Digit([0-9])$/.exec(code);
		if (digit || US_KEYS[code]) {
			const c = layout?.get(code);
			if (c) return c.toUpperCase();
			return digit ? digit[1] : US_KEYS[code];
		}
		return names[code] ?? code;
	}
	/** A key sequence as the user sees it (see `Matcher.displayKeys`); null if it is not one. */
	function sequenceText(text, platform, layout, names) {
		const r = resolveSequence(text, platform);
		if (!r) return null;
		return r.split(" ").map((chord) => {
			const parts = chord.split("+");
			const key = keyText(parts.pop(), layout, names);
			if (platform === "mac") return parts.map((p) => MAC_MODS[p] ?? p).join("") + key;
			return [...parts.map((p) => names[p] ?? p), key].join("+");
		}).join(" ");
	}
	/** Platform from the browser; Mac for the Dock modifier family. */
	function platformOf(win) {
		const nav = win.navigator;
		const p = nav.userAgentData?.platform ?? nav.platform ?? "";
		return /mac|iphone|ipad/i.test(p) ? "mac" : "other";
	}
	/** Canonical chord of a key event, in the core's order: Ctrl, Alt, Shift, Meta, key. */
	function eventChord(e) {
		if ([
			"Control",
			"Alt",
			"Shift",
			"Meta",
			"AltGraph"
		].includes(e.key)) return null;
		let key;
		if (/^[a-z]$/i.test(e.key)) key = `Key${e.key.toUpperCase()}`;
		else if (/^Key[A-Z]$/.test(e.code) || /^Digit[0-9]$/.test(e.code)) key = e.code;
		else if (e.key === "ContextMenu") key = "ContextMenu";
		else key = e.code || e.key;
		const mods = [];
		if (e.ctrlKey) mods.push("Ctrl");
		if (e.altKey) mods.push("Alt");
		if (e.shiftKey) mods.push("Shift");
		if (e.metaKey) mods.push("Meta");
		return [...mods, key].join("+");
	}
	/** Matcher over a shortcut map with two-step sequences; the second step waits for the next key. */
	var Matcher = class {
		bySequence = /* @__PURE__ */ new Map();
		prefixes = /* @__PURE__ */ new Set();
		pending = null;
		constructor(map, platform) {
			for (const [id, s] of Object.entries(map)) for (const k of s.keys) {
				const r = resolveSequence(k, platform);
				if (!r) continue;
				if (!this.bySequence.has(r)) this.bySequence.set(r, {
					id,
					scope: s.scope
				});
				const parts = r.split(" ");
				if (parts.length === 2) this.prefixes.add(parts[0]);
			}
		}
		/**
		* Feed a chord. Returns the match, `'pending'` when it starts a sequence,
		* or `null`. Escape cancels a pending sequence.
		*/
		feed(chord) {
			if (this.pending) {
				const first = this.pending;
				this.pending = null;
				if (chord === "Escape") return null;
				return this.bySequence.get(`${first} ${chord}`) ?? null;
			}
			const m = this.bySequence.get(chord);
			if (m) return m;
			if (this.prefixes.has(chord)) {
				this.pending = chord;
				return "pending";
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
		static displayKeys(map, id, platform, layout, names) {
			const k = map[id]?.keys[0];
			if (!k) return null;
			return sequenceText(k, platform, layout, names);
		}
		static ariaKeys(map, id, platform) {
			const k = map[id]?.keys[0];
			if (!k) return null;
			const r = resolveSequence(k, platform);
			if (!r) return null;
			return r.replace(/Key([A-Z])/g, "$1").replace(/Digit([0-9])/g, "$1").replace(/Ctrl/g, "Control");
		}
	};
	// ../dom/dist/menu/menu.js
	/**
	* Menus with the APG menu pattern, in a popover (top layer) placed with
	* script. Enter, Space and arrows open; Escape closes and gives focus back;
	* Tab closes and leaves; disabled items stay focusable.
	*/
	let counter$5 = 0;
	var MenuHost = class {
		stack = [];
		returnTo = null;
		onDocPointer = (e) => {
			if (!this.stack.some((o) => o.el.contains(e.target))) this.close(false);
		};
		/** Where the open menu lives: the dock's container in the opener's document. */
		container;
		containerFor;
		isRtl;
		lang;
		button = null;
		/** `container`: the dock's, or, with several windows, the dock's container in a given document. */
		constructor(container, isRtl, lang) {
			this.containerFor = typeof container === "function" ? container : () => container;
			this.container = typeof container === "function" ? null : container;
			this.isRtl = isRtl;
			this.lang = lang;
		}
		/** The container of the menu open now, or of the first one. */
		box() {
			this.container ??= this.containerFor(document);
			return this.container;
		}
		get isOpen() {
			return this.stack.length > 0;
		}
		/** The document of the open menu, if one is open: what it says goes there. */
		get openDoc() {
			return this.stack.length > 0 ? this.box().ownerDocument : null;
		}
		/** Open a menu next to `anchor`; focus goes to the first item (or the last with `last`). */
		open(anchor, items, options = { label: "" }) {
			this.close(false);
			this.container = anchor.closest("dialog[open]") ?? this.containerFor(anchor.ownerDocument);
			this.returnTo = anchor;
			if (anchor.getAttribute("aria-haspopup") === "menu") {
				anchor.setAttribute("aria-expanded", "true");
				this.button = anchor;
			}
			anchor.ownerDocument.addEventListener("pointerdown", this.onDocPointer, true);
			this.push(anchor, items, options.label, null, options.last ?? false, options.at, options.note);
		}
		/** Close every level; focus goes back to the opener unless `refocus` is false. */
		close(refocus = true) {
			if (!this.stack.length) return;
			for (const o of this.stack.reverse()) {
				o.items[o.current]?.highlight?.(false);
				o.el.remove();
			}
			this.stack = [];
			const button = this.button;
			this.button = null;
			this.box().ownerDocument.removeEventListener("pointerdown", this.onDocPointer, true);
			const back = this.returnTo;
			this.returnTo = null;
			const collapse = () => button?.setAttribute("aria-expanded", "false");
			if (refocus && back?.isConnected) {
				const win = back.ownerDocument.defaultView;
				if (win) afterPaint(win, () => {
					focusEl(back);
					collapse();
				});
				else {
					focusEl(back);
					collapse();
				}
			} else collapse();
		}
		push(opener, items, label, parent, last, at, note) {
			const doc = this.box().ownerDocument;
			const el = doc.createElement("div");
			el.className = "tsl-menu";
			el.setAttribute("role", "menu");
			el.id = `tsl-menu-${++counter$5}`;
			if (label) el.setAttribute("aria-label", label);
			el.dataset.tsl = "menu";
			el.lang = this.lang();
			el.setAttribute("popover", "manual");
			el.dir = this.isRtl() ? "rtl" : "ltr";
			const buttons = [];
			let box = el;
			let boxGroup;
			items.forEach((item, i) => {
				if (item.separatorBefore && i > 0) {
					const sep = doc.createElement("div");
					sep.setAttribute("role", "separator");
					sep.className = "tsl-menu-sep";
					el.append(sep);
					box = el;
					boxGroup = void 0;
				}
				if (item.group !== boxGroup) {
					boxGroup = item.group;
					box = el;
					if (item.group !== void 0) {
						box = doc.createElement("div");
						box.setAttribute("role", "group");
						box.className = "tsl-menu-group";
						box.setAttribute("aria-label", item.group);
						const head = doc.createElement("div");
						head.className = "tsl-menu-heading";
						head.setAttribute("aria-hidden", "true");
						head.textContent = item.group;
						box.append(head);
						el.append(box);
					}
				}
				const b = doc.createElement("div");
				b.className = "tsl-menuitem";
				b.tabIndex = -1;
				b.setAttribute("role", item.checked === void 0 ? "menuitem" : item.toggle ? "menuitemcheckbox" : "menuitemradio");
				if (item.checked !== void 0) b.setAttribute("aria-checked", String(item.checked));
				if (item.disabled) b.setAttribute("aria-disabled", "true");
				if (item.submenu) {
					b.setAttribute("aria-haspopup", "menu");
					b.setAttribute("aria-expanded", "false");
				}
				if (item.keys) b.setAttribute("aria-keyshortcuts", item.keys);
				const text = doc.createElement("span");
				text.textContent = item.label;
				text.dir = "auto";
				b.append(text);
				if (item.keysText) {
					const k = doc.createElement("span");
					k.className = "tsl-menu-keys";
					k.setAttribute("aria-hidden", "true");
					k.dir = "ltr";
					k.textContent = item.keysText;
					b.append(k);
				}
				b.addEventListener("click", () => this.activate(open, i));
				b.addEventListener("pointermove", () => {
					if (open.current !== i) this.focusItem(open, i);
				});
				b.addEventListener("focus", () => {
					open.current = i;
				});
				box.append(b);
				buttons.push(b);
			});
			if (note) {
				const n = doc.createElement("div");
				n.className = "tsl-menu-note";
				n.id = `${el.id}-note`;
				n.textContent = note;
				el.append(n);
				el.setAttribute("aria-describedby", n.id);
			}
			const open = {
				el,
				items,
				buttons,
				parent,
				opener,
				current: -1
			};
			el.addEventListener("keydown", (e) => this.onKey(e, open));
			this.box().append(el);
			try {
				el.showPopover();
			} catch {}
			this.place(el, opener, parent !== null, at);
			this.stack.push(open);
			if (items.length) this.focusItem(open, last ? items.length - 1 : 0);
		}
		place(el, opener, sub, at) {
			const win = el.ownerDocument.defaultView;
			if (!win) return;
			const r = opener.getBoundingClientRect();
			const m = el.getBoundingClientRect();
			const rtl = this.isRtl();
			let x;
			let y;
			if (at) {
				x = rtl ? at.x - m.width : at.x;
				y = at.y;
			} else if (sub) {
				x = rtl ? r.left - m.width : r.right;
				y = r.top;
			} else {
				x = rtl ? r.right - m.width : r.left;
				y = r.bottom;
			}
			x = Math.max(0, Math.min(x, win.innerWidth - m.width));
			if (y + m.height > win.innerHeight) y = Math.max(0, (sub || at ? y : r.top) - m.height);
			el.style.position = "fixed";
			el.style.left = `${Math.round(x)}px`;
			el.style.top = `${Math.round(y)}px`;
			el.style.margin = "0";
		}
		focusItem(o, i) {
			if (o.current === i) return;
			o.items[o.current]?.highlight?.(false);
			o.current = i;
			focusEl(o.buttons[i]);
			o.items[i]?.highlight?.(true);
		}
		activate(o, i, viaKey = false) {
			const item = o.items[i];
			if (!item) return;
			if (item.disabled) {
				item.whyDisabled?.();
				return;
			}
			if (item.submenu) {
				this.openSub(o, i);
				return;
			}
			if (item.keepOpen) {
				item.run?.();
				return;
			}
			item.highlight?.(false);
			const back = this.returnTo;
			const button = this.button;
			this.button = null;
			this.close(false);
			item.run?.();
			const doc = this.box().ownerDocument;
			const win = doc.defaultView;
			const settle = () => {
				const a = doc.activeElement;
				if ((!a || a === doc.body || !a.isConnected) && back?.isConnected) focusEl(back);
				button?.setAttribute("aria-expanded", "false");
			};
			if (win) afterPaint(win, settle);
			else settle();
		}
		openSub(o, i) {
			const item = o.items[i];
			if (!item?.submenu) return;
			while (this.stack[this.stack.length - 1] !== o) this.popOne();
			const b = o.buttons[i];
			b.setAttribute("aria-expanded", "true");
			const items = item.submenu();
			if (!(items instanceof Promise)) {
				this.push(b, items, item.label, o, false);
				return;
			}
			b.setAttribute("aria-busy", "true");
			items.then((list) => {
				b.removeAttribute("aria-busy");
				if (this.stack[this.stack.length - 1] === o && b.isConnected) this.push(b, list, item.label, o, false);
			}, () => {
				b.removeAttribute("aria-busy");
				b.setAttribute("aria-expanded", "false");
			});
		}
		popOne() {
			const top = this.stack.pop();
			if (!top) return;
			top.items[top.current]?.highlight?.(false);
			top.el.remove();
			top.opener.setAttribute("aria-expanded", "false");
		}
		onKey(e, o) {
			const n = o.items.length;
			const rtl = this.isRtl();
			const into = rtl ? "ArrowLeft" : "ArrowRight";
			const out = rtl ? "ArrowRight" : "ArrowLeft";
			let handled = true;
			switch (e.key) {
				case "ArrowDown":
					this.focusItem(o, (o.current + 1) % n);
					break;
				case "ArrowUp":
					this.focusItem(o, (o.current - 1 + n) % n);
					break;
				case "Home":
					this.focusItem(o, 0);
					break;
				case "End":
					this.focusItem(o, n - 1);
					break;
				case "Enter":
				case " ":
					this.activate(o, o.current, true);
					break;
				case into:
					if (o.items[o.current]?.submenu) this.openSub(o, o.current);
					break;
				case out:
				case "Escape":
					if (o.parent) {
						this.popOne();
						focusEl(o.opener);
						if (o.parent) o.parent.current = o.parent.buttons.indexOf(o.opener);
						o.parent?.items[o.parent.current]?.highlight?.(true);
					} else if (e.key === "Escape") this.close(true);
					else handled = false;
					break;
				case "Tab":
					this.close(false);
					handled = false;
					break;
				default: if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
					const ch = e.key.toLocaleLowerCase();
					for (let k = 1; k <= n; k++) {
						const j = (o.current + k) % n;
						if (o.items[j]?.label.toLocaleLowerCase().startsWith(ch)) {
							this.focusItem(o, j);
							break;
						}
					}
				} else handled = false;
			}
			if (handled) {
				e.preventDefault();
				e.stopPropagation();
			}
		}
	};
	// ../dom/dist/messages.js
	const EDGE_WORD = {
		left: "Left",
		right: "Right",
		above: "Top",
		below: "Bottom"
	};
	const SHEET_HEIGHT = {
		peek: "Peek",
		half: "Half",
		full: "Full"
	};
	const sideWord = {
		left: "left",
		right: "right",
		above: "above",
		below: "below"
	};
	const MOVE_WORD = {
		left: "left",
		right: "right",
		above: "up",
		below: "down"
	};
	/** «row 1, column 2», for what went to a place of a grid. */
	const place$2 = (p) => p.row !== void 0 && p.column !== void 0 ? `row ${num$1(p.row)}, column ${num$1(p.column)}` : "";
	const TRACK$1 = {
		column: "Column",
		row: "Row"
	};
	const tracked$1 = (p, what, plain) => p.track && p.index !== void 0 ? `${TRACK$1[p.track]} ${num$1(p.index)} ${what}` : plain;
	/** «, inside Editor» after what went to a nested dock (`diseno-presentaciones.md`, 10, hueco 33). */
	const inDock$1 = (p, text) => p.dock ? `${text}, ${p.dock}` : text;
	const counted$1 = (n, one, other) => `${num$1(n)} ${plural(n) === "one" ? one : other}`;
	const ANNOUNCE$1 = {
		"panel.open": (p) => place$2(p) ? `${p.panel} opened, ${place$2(p)}` : `${p.panel} opened`,
		"panel.show": (p) => `${p.panel} shown`,
		"panel.hide": (p) => `${p.panel} hidden`,
		"panel.close": (p) => [
			`${p.panel} closed`,
			...p.documents ? [`${counted$1(p.documents, "document", "documents")} closed`] : [],
			...p.hidden ? [`${counted$1(p.hidden, "panel", "panels")} hidden`] : []
		].join(", "),
		"panel.rename": (p) => `Renamed to ${p.panel}`,
		"panel.pin": (p) => p.value ? `${p.panel} pinned` : `${p.panel} unpinned`,
		"panel.move": (p) => inDock$1(p, place$2(p) ? `${p.panel}, ${place$2(p)}` : p.zone ? `${p.panel} moved to ${p.zone}` : p.group ? `${p.panel} moved to ${p.group}` : `${p.panel} moved`),
		"panel.removeUnknown": (p) => `${p.panel} removed`,
		"group.move": (p) => inDock$1(p, place$2(p) ? `${p.group}, ${place$2(p)}` : p.zone ? `Group moved to ${p.zone}` : `Group moved`),
		"group.maximize": (p) => p.group ? `${p.group} maximized` : "Restored",
		"group.focusMode": (p) => p.value ? "Focus mode on" : "Focus mode off",
		"group.lock": (p) => p.value ? "Group locked" : "Group unlocked",
		"group.header": () => "Header moved",
		"window.float": (p) => p.group ? `${p.group} in a floating window` : "In a floating window",
		"window.dock": (p) => p.group ? `Docked in ${p.group}` : p.panel ? `${p.panel} docked` : "Docked",
		"window.detach": (p) => `${p.window ?? p.panel ?? ""} in a separate window`,
		"window.attach": (p) => `${p.window ?? ""} back in the main window`,
		"window.reopen": (p) => `${p.window ?? ""} in a separate window`,
		"window.screen": (p) => p.value ? `Moved to ${p.value}` : "Moved to the main screen",
		"window.onTop": (p) => p.value ? "Always on top" : "No longer always on top",
		"group.singleTab": (p) => p.value ? "Showing only the active tab" : "Showing all tabs",
		"tabGroup.create": () => "Tab group created",
		"tabGroup.collapse": (p) => p.value ? "Tab group collapsed" : "Tab group expanded",
		"tabGroup.ungroup": () => "Tabs ungrouped",
		"size.reset": () => "Default size",
		"edge.dock": (p) => p.edge ? `${p.group} in the ${EDGE_WORD[p.edge].toLowerCase()} edge` : "",
		"edge.autoHide": (p) => p.value ? `${p.group} hidden in the edge` : `${p.group} docked`,
		"edge.size": (p) => `Edge ${p.value} pixels`,
		"sheet.height": () => "",
		"grid.move": () => "",
		"grid.resize": () => "",
		"size.equalize": () => "Sizes equalized",
		"size.collapse": (p) => tracked$1(p, "collapsed", "Collapsed"),
		"size.expand": (p) => tracked$1(p, "expanded", "Expanded"),
		"mosaic.columns": (p) => {
			const now = p.count ?? 1;
			if (p.value === "auto") return `Automatic columns, ${num$1(now)} now`;
			if (typeof p.value === "number" && p.value > now) return `${columnsText(p.value)}, ${num$1(now)} ${now === 1 ? "fits" : "fit"} now`;
			return `Grid with ${columnsText(now)}`;
		},
		"mosaic.swap": (p) => `${p.group}, ${place$2(p)}`,
		"mosaic.arrange": (p) => `${num$1(p.count ?? 0)} ${plural(p.count ?? 0) === "one" ? "group" : "groups"} in a grid`,
		"mosaic.split": () => "Grid changed to splits",
		"focus.nextGroup": (p) => p.dock ?? "",
		"focus.prevGroup": (p) => p.dock ?? "",
		"focus.parentDock": (p) => p.dock ?? "",
		"layout.switch": (p) => `Layout ${p.layout}`,
		"layout.reset": () => "Layout reset",
		"layout.lock": (p) => p.value ? "Layout locked" : "Layout unlocked",
		"layout.import": (p) => p.value ? `Layout imported as ${p.value}` : "Layout imported",
		"layout.saveAs": (p) => `Layout saved as ${p.value}`,
		"layout.rename": (p) => `Layout renamed to ${p.value}`,
		"layout.remove": (p) => `Layout ${p.value} deleted`,
		"prefs.set": () => "",
		"history.undone": (p) => `Undone: ${p.command}`,
		"history.redone": (p) => `Redone: ${p.command}`,
		"restore.placed": (p) => p.group ? `${p.panel} restored in ${p.group}` : `${p.panel} restored`,
		"load.failed": () => "The saved layout could not be loaded; the default layout is in use",
		"layout.byWidth": (p) => `Layout ${p.layout}`
	};
	/** Every command, so a new one fails to compile until it has a name. */
	const COMMAND_NAMES = {
		"panel.open": "open panel",
		"panel.show": "show panel",
		"panel.hide": "hide panel",
		"panel.close": "close panel",
		"panel.activate": "switch tab",
		"panel.rename": "rename",
		"panel.pin": "pin",
		"panel.move": "move panel",
		"panel.removeUnknown": "remove unknown panel",
		"group.move": "move group",
		"group.maximize": "maximize",
		"group.focusMode": "focus mode",
		"group.lock": "lock group",
		"group.header": "tabs position",
		"group.singleTab": "only the active tab",
		"group.tab": "switch tab",
		"group.nextTab": "next tab",
		"group.prevTab": "previous tab",
		"tabGroup.create": "new tab group",
		"tabGroup.update": "change tab group",
		"tabGroup.collapse": "collapse tab group",
		"tabGroup.ungroup": "ungroup",
		"size.grow": "resize",
		"size.shrink": "resize",
		"size.set": "resize",
		"size.reset": "default size",
		"size.equalize": "equal sizes",
		"size.collapse": "collapse",
		"size.expand": "expand",
		"window.float": "float",
		"window.setRect": "move window",
		"window.raise": "bring window to front",
		"window.dock": "dock window",
		"window.detach": "open in new window",
		"window.attach": "bring window back",
		"window.reopen": "reopen windows",
		"window.screen": "move to screen",
		"window.onTop": "always on top",
		"edge.dock": "dock to edge",
		"edge.autoHide": "auto hide",
		"edge.size": "edge size",
		"edge.peek": "peek",
		"sheet.height": "sheet height",
		"grid.move": "move widget",
		"grid.resize": "resize widget",
		"mosaic.columns": "grid columns",
		"mosaic.swap": "move in the grid",
		"mosaic.arrange": "arrange as grid",
		"mosaic.split": "change grid to splits",
		"focus.group": "focus group",
		"focus.nextGroup": "next group",
		"focus.prevGroup": "previous group",
		"focus.parentDock": "go to outer dock",
		"layout.switch": "switch layout",
		"layout.saveAs": "save layout",
		"layout.reset": "reset layout",
		"layout.lock": "lock layout",
		"layout.rename": "rename layout",
		"layout.remove": "delete layout",
		"layout.import": "import layout",
		"prefs.set": "preferences",
		"history.undo": "undo",
		"history.redo": "redo"
	};
	/** Colour tokens offered for tab groups; `--tsl-group-<token>` gives each its colour. */
	const TAB_GROUP_COLORS = [
		"blue",
		"red",
		"yellow",
		"green",
		"pink",
		"purple",
		"cyan",
		"grey"
	];
	const REJECTED$1 = {
		locked: "The layout is locked",
		"locked-group": "The group is locked",
		loading: "The layout is still loading",
		"invalid-target": "It cannot go there",
		"not-allowed": "Not allowed for this panel",
		gesture: "This needs a click or a key press",
		intercepted: "The app did not allow it",
		presentation: "Not available in this layout"
	};
	const ZONE_NAMES = {
		start: "Start zone",
		end: "End zone",
		top: "Top zone",
		bottom: "Bottom zone",
		documents: "Documents"
	};
	/** Numbers and plural forms of the English catalog, with `Intl` as the PRD asks (`prd.md`, Anuncios e idiomas). */
	const enNumber = new Intl.NumberFormat("en");
	const enPlural = new Intl.PluralRules("en");
	const num$1 = (n) => enNumber.format(n);
	const plural = (n) => enPlural.select(n);
	/** «Inside Track 1, inside Editor». */
	const insideAll$1 = (hosts) => hosts.map((h, i) => `${i === 0 ? "Inside" : "inside"} ${h}`).join(", ");
	const columnsText = (n) => `${num$1(n)} ${plural(n) === "one" ? "column" : "columns"}`;
	/** Names of the shortcuts, as the editor and the help list show them. */
	const SHORTCUT_NAMES = {
		"focus.nextGroup": "Focus next group",
		"focus.prevGroup": "Focus previous group",
		"focus.parentDock": "Go to outer dock",
		"panel.move": "Move panel…",
		"panel.pin": "Pin tab",
		"panel.close": "Close tab",
		"panel.rename": "Rename tab",
		"window.float": "Float",
		"window.dock": "Dock window",
		"window.detach": "Open in new window",
		"window.attach": "Bring window back",
		"edge.dock": "Dock to edge…",
		"edge.autoHide": "Auto hide",
		"sheet.height": "Sheet height",
		"mosaic.columns": "Grid columns…",
		"mosaic.swap": "Move in the grid…",
		"mosaic.arrange": "Arrange as grid",
		"panels.all": "All panels…",
		"group.maximize": "Maximize group",
		"group.nextTab": "Next tab",
		"group.prevTab": "Previous tab",
		"history.undo": "Undo layout change",
		"history.redo": "Redo layout change",
		"layout.menu": "Open Layout menu",
		"layout.saveAs": "Save layout as…",
		"layout.lock": "Lock layout",
		"prefs.open": "Layout preferences…",
		"shortcuts.help": "Shortcut help"
	};
	const SHORTCUT_GROUPS$1 = {
		groups: "Groups",
		tabs: "Tabs and separators",
		windows: "Windows and edges",
		layout: "Layout",
		app: "App"
	};
	/** Keys the help list shows that cannot be changed. */
	const FIXED_KEYS = {
		menu: "Open menu",
		tabs: "Next or previous tab",
		resize: "Resize with focus on a separator",
		collapse: "Collapse or expand",
		extremes: "Smallest or largest",
		close: "Close a menu or window"
	};
	/** English catalog, the default. */
	const en = {
		announce: (key, p) => ANNOUNCE$1[key]?.(p) ?? "",
		rejected: (reason) => REJECTED$1[reason] ?? "",
		entryRefused: () => "Cannot open that here",
		commandName: (type) => COMMAND_NAMES[type],
		newTabGroupName: (n) => `Group ${n}`,
		colorName: (token) => token.charAt(0).toUpperCase() + token.slice(1),
		loading: () => "Loading layout",
		groupLabel: (names, more) => more > 0 ? `${names.join(", ")} and ${more} more` : names.join(", "),
		emptyGroupLabel: (documents) => documents ? "Empty documents area" : "Empty group",
		pinnedLabel: () => "Pinned",
		zoneName: (zone) => ZONE_NAMES[zone] ?? zone,
		tabGroupToggle: (name, count) => `${name}, ${num$1(count)} ${plural(count) === "one" ? "tab" : "tabs"}`,
		modified: () => "modified",
		more: (count) => `${num$1(count)} more`,
		searchPanels: () => "Search tabs",
		groupMenu: () => "Group menu",
		tabMenu: (panel) => `${panel} menu`,
		separatorLabel: (start, end) => `Resize ${start} and ${end}`,
		separatorMenu: (start, end) => `Size options for ${start} and ${end}`,
		separatorValue: (start, percent) => `${start} ${percent}`,
		closeTab: (panel) => `Close ${panel}`,
		renameField: (panel) => `New name for ${panel}`,
		menu: {
			activate: () => "Show",
			close: () => "Close",
			hide: () => "Hide",
			rename: () => "Rename…",
			pin: () => "Pin",
			unpin: () => "Unpin",
			move: () => "Move…",
			toGroup: () => "To group",
			beside: () => "Beside",
			zone: (name) => `To ${name}`,
			side: (d) => sideWord[d],
			maximize: () => "Maximize group",
			restore: () => "Restore group",
			focusMode: () => "Focus mode",
			header: () => "Tabs position",
			headerAt: (p, d) => p === "none" ? "No tabs" : d === "above" ? "Top" : d === "below" ? "Bottom" : d === "left" ? "Left" : "Right",
			lockGroup: () => "Lock group",
			unlockGroup: () => "Unlock group",
			openPanel: () => "Open panel",
			unavailable: (panel) => `${panel} (not available)`,
			removeUnknown: (panel) => `Remove ${panel}`,
			resetSize: () => "Default size",
			equalize: () => "Equal sizes",
			grow: (panel) => `Make ${panel} larger`,
			shrink: (panel) => `Make ${panel} smaller`,
			singleTab: () => "Show only the active tab",
			inGroup: () => "In this group",
			before: (panel) => `Before ${panel}`,
			beforeAt: (panel, position) => `Before ${panel}, tab ${num$1(position)}`,
			atEnd: () => "At the end",
			openHere: () => "Open here",
			collapse: () => "Collapse",
			expand: () => "Expand",
			undo: () => "Undo layout change",
			redo: () => "Redo layout change",
			ungroup: () => "Ungroup",
			collapseTabGroup: () => "Collapse group",
			expandTabGroup: () => "Expand group",
			newTabGroup: () => "Add to new tab group",
			renameTabGroup: () => "Rename group…",
			color: () => "Colour"
		},
		empty: {
			title: () => "No panels here",
			open: () => "Open panel…"
		},
		window: {
			region: () => "Floating window",
			handle: (name) => `Move ${name} window`,
			handleKeys: () => "Arrow keys move it, Shift with arrow keys resizes it, Enter chooses a position",
			dock: (name) => `Dock ${name}`,
			maximize: (name) => `Maximize ${name}`,
			restore: (name) => `Restore ${name}`,
			menu: (name) => `${name} window menu`,
			close: (name) => `Close ${name} window`,
			resize: (name) => `Resize ${name} window`,
			float: () => "Float",
			floating: () => "Floating window",
			position: () => "Position",
			size: () => "Size",
			smaller: () => "Smaller",
			larger: () => "Larger",
			defaultSize: () => "Default size",
			dockItem: () => "Dock",
			dockTo: () => "Dock to",
			closeWindow: () => "Close window",
			place: (block, inline) => {
				if (block === "middle" && inline === "center") return "Centre";
				const b = block === "top" ? "Top" : block === "bottom" ? "Bottom" : "";
				const i = inline === "left" ? "left" : inline === "right" ? "right" : "";
				return b && i ? `${b} ${i}` : b || i.charAt(0).toUpperCase() + i.slice(1);
			},
			inWindow: (group) => `${group}, in a floating window`,
			aligned: (other) => other === null ? "Aligned with the dock" : `Aligned with ${other}`,
			atEdge: () => "At the edge of the dock",
			moved: (name, aligned) => {
				const names = aligned.map((a) => a === null ? "the dock" : a);
				return names.length ? `${name} window moved, aligned with ${names.join(" and ")}` : `${name} window moved`;
			},
			placed: (name, place) => `${name} window: ${place}`,
			sized: (name, width, height) => `${name} window ${width} by ${height} pixels`
		},
		separate: {
			region: () => "Separate window",
			title: (name, page) => page ? `${name} — ${page}` : name,
			back: () => "Back to main window",
			target: () => "Separate window",
			openInNew: () => "Open in new window",
			moveToScreen: () => "Move to screen",
			screen: (label, index, main) => `${label || `Screen ${index}`}${main ? " (main)" : ""}`,
			onTop: () => "Always on top",
			inWindow: (group) => `${group}, in a separate window`,
			notAvailable: () => "Not available in this browser",
			notAllowed: () => "Not allowed by the browser",
			oneScreen: () => "Only one screen",
			otherOnTop: () => "Another window is always on top",
			whileOnTop: () => "Not possible while always on top",
			reopen: (count, lang) => new Intl.PluralRules(lang).select(count) === "one" ? "Reopen 1 window" : `Reopen ${count} windows`,
			reopenOffer: (count, lang) => new Intl.PluralRules(lang).select(count) === "one" ? "1 separate window was closed; it can be reopened" : `${count} separate windows were closed; they can be reopened`,
			dismiss: () => "Dismiss",
			blocked: () => "The browser blocked the new window",
			notOnTop: (name) => `${name} opened as a normal window, not always on top`,
			floatedInMain: (name) => `${name} floating in the main window`,
			movedToMain: (name) => `${name} moved to the main window`,
			movedToWindow: (name) => `${name} moved to a separate window`
		},
		failure: {
			title: (panel) => `${panel} could not be opened`,
			detail: (error) => error,
			missing: (type) => `No component for panels of type “${type}”`,
			retry: () => "Try again",
			close: () => "Close"
		},
		edge: {
			region: (dir) => `${EDGE_WORD[dir]} edge`,
			section: () => "Edge",
			dockTo: (dir) => `Dock to the ${EDGE_WORD[dir].toLowerCase()} edge`,
			hideIn: (dir) => `Hide in the ${EDGE_WORD[dir].toLowerCase()} edge`,
			hideInEdge: () => "Hide in the edge",
			keep: (name) => `Keep ${name} docked`,
			hide: (name) => `Hide ${name}`,
			separator: (dir) => `Size of the ${EDGE_WORD[dir].toLowerCase()} edge`,
			pixels: (n, lang) => `${new Intl.NumberFormat(lang).format(n)} pixels`,
			larger: () => "Larger",
			smaller: () => "Smaller",
			inMainEdge: (name, dir) => `${name} in the ${EDGE_WORD[dir].toLowerCase()} edge of the main window`
		},
		sheet: {
			heightName: (h) => SHEET_HEIGHT[h],
			handle: (h) => `Sheet height: ${SHEET_HEIGHT[h].toLowerCase()}`,
			close: (name) => `Close ${name}`,
			opened: (name, h) => `${name} sheet, ${SHEET_HEIGHT[h].toLowerCase()} height`,
			closed: (name) => `${name} sheet closed`,
			target: () => "New sheet",
			inSheet: (group) => `${group}, in a sheet`
		},
		mobile: {
			more: (count, lang) => `More (${new Intl.NumberFormat(lang).format(count)})`,
			allPanels: () => "All panels",
			recent: () => "Recent",
			hidden: () => "Hidden",
			inSheet: () => "In a sheet",
			layoutName: () => "Mobile"
		},
		board: {
			handle: (name) => `Move ${name}`,
			position: (col, row, cols, rows, lang) => {
				const n = new Intl.NumberFormat(lang);
				return `column ${n.format(col)}, row ${n.format(row)}, ${n.format(cols)} by ${n.format(rows)}`;
			},
			placed: (name, position) => `${name}, ${position}`,
			movedDown: (names, lang) => `${new Intl.ListFormat(lang, { type: "conjunction" }).format(names)} moved down`,
			moving: (name) => `Moving ${name}: arrow keys move it, Shift and arrow keys change its size, Escape puts it back`,
			back: (name) => `${name} back where it was`,
			atEdge: (name, dir) => `${name} is at the ${EDGE_WORD[dir].toLowerCase()} edge`,
			atLimit: (name) => `${name} cannot change size that way`,
			moveTo: (dir) => `Move ${sideWord[dir] === "above" ? "up" : sideWord[dir] === "below" ? "down" : sideWord[dir]}`,
			wider: () => "Wider",
			narrower: () => "Narrower",
			taller: () => "Taller",
			shorter: () => "Shorter",
			remove: () => "Remove from board",
			openPanel: () => "Open panel on the board…",
			target: () => "To the board",
			inBoard: (name) => `${name}, on the board`,
			noTabs: () => "A widget has no tabs",
			helpTitle: () => "Board",
			helpMove: () => "Move a widget: press its handle, then arrow keys",
			helpResize: () => "Change its size: Shift and arrow keys",
			helpBack: () => "Put it back: Escape"
		},
		mosaic: {
			name: (names, more) => `Grid with ${more > 0 ? `${names.join(", ")} and ${num$1(more)} more` : new Intl.ListFormat("en", { type: "conjunction" }).format(names)}`,
			separator: (track, n, before, after, lang) => {
				const f = new Intl.NumberFormat(lang);
				return `Resize ${track} ${f.format(n)}, ${before}, and ${track} ${f.format(n + 1)}, ${after}`;
			},
			separatorMenu: (track, n, lang) => {
				const f = new Intl.NumberFormat(lang);
				return `Size options for ${track} ${f.format(n)} and ${track} ${f.format(n + 1)}`;
			},
			value: (track, n, percent, lang) => `${TRACK$1[track]} ${new Intl.NumberFormat(lang).format(n)} ${percent}`,
			grow: (track, n, lang) => `Make ${track} ${new Intl.NumberFormat(lang).format(n)} larger`,
			shrink: (track, n, lang) => `Make ${track} ${new Intl.NumberFormat(lang).format(n)} smaller`,
			equalize: (track) => track === "column" ? "Equal columns" : "Equal rows",
			section: () => "Grid",
			columns: () => "Columns",
			automatic: () => "Automatic",
			count: (n, now, lang) => now < n ? `${columnsText(n)}, ${new Intl.NumberFormat(lang).format(now)} ${now === 1 ? "fits" : "fit"} now` : columnsText(n),
			moveTo: (dir) => `Move ${MOVE_WORD[dir]}`,
			arrange: () => "Arrange as grid",
			split: () => "Change grid to splits",
			atEdge: (name, dir) => `${name} has no group ${dir === "left" || dir === "right" ? `to its ${dir}` : dir}`,
			target: (name) => name === null ? "In the grid" : `In: ${name}`
		},
		nested: {
			label: (host) => `Inside ${host}`,
			region: (host) => `${host} layout`,
			inside: (host, level) => level > 1 ? `inside ${host}, level ${num$1(level)}` : `inside ${host}`,
			main: () => "in the main dock",
			target: (name, hosts) => [name, ...hosts.map((h) => `inside ${h}`)].join(", "),
			targetInMain: (name) => `${name}, in the main dock`,
			nextToAll: (hosts) => `${insideAll$1(hosts)}, next to everything`,
			whole: (hosts) => insideAll$1(hosts),
			outer: () => "Go to outer dock",
			cannotClose: (panel) => `${panel}, inside it, cannot be closed`
		},
		layouts: {
			button: () => "Layout",
			locked: () => "Locked",
			factory: () => "Factory",
			mine: () => "My layouts",
			widthNote: () => "Applies at this window width",
			saveAs: () => "Save as…",
			manage: () => "My layouts…",
			lock: () => "Lock layout",
			reset: () => "Reset layout",
			undo: () => "Undo layout change",
			redo: () => "Redo layout change",
			export: () => "Export to file…",
			import: () => "Import from file…",
			preferences: () => "Preferences…",
			shortcuts: () => "Keyboard shortcuts…",
			lockedNote: () => "Layout is locked. Unlock it from the Layout menu.",
			close: (title) => `Close ${title}`,
			cancel: () => "Cancel",
			save: () => "Save",
			done: () => "Done",
			saveAsTitle: () => "Save layout as",
			name: () => "Name",
			emptyName: () => "Enter a name",
			exists: (name) => `A layout named ${name} already exists.`,
			replace: () => "Replace it",
			factoryName: (name) => `A factory layout is named ${name}. Choose another name.`,
			manageTitle: () => "My layouts",
			inUse: () => "in use",
			rename: () => "Rename",
			renameLabel: (name) => `Rename ${name}`,
			newName: (name) => `New name for ${name}`,
			remove: () => "Delete",
			removeLabel: (name) => `Delete ${name}`,
			removeConfirm: (name) => `Delete ${name}?`,
			cannotUndo: () => "This can't be undone.",
			none: () => "No layouts of your own yet. Use Save as… to make one.",
			imported: () => "Imported layout",
			loadFailed: () => "Your saved layout couldn't be opened, so the factory layout is showing. The saved one has been kept.",
			notSaving: () => "Changes aren't being saved.",
			exportBackup: () => "Export saved layout…",
			dismiss: () => "Dismiss",
			importFailed: (reason) => reason === "newer" ? "This layout was made with a newer version" : reason === "presentation" ? "This layout uses a presentation this app doesn't have" : "This file isn't a layout"
		},
		prefs: {
			title: () => "Layout preferences",
			panels: () => "Panels",
			peek: () => "Show edge panels on hover",
			delay: () => "Delay",
			delayLabel: () => "Delay in seconds",
			seconds: () => "s",
			dim: () => "Dim unfocused groups",
			overflow: () => "When tabs don't fit",
			overflowMenu: () => "“More” menu",
			overflowWrap: () => "Several rows",
			overflowScroll: () => "Scroll",
			pinned: () => "Pinned tabs",
			pinnedRow: () => "In their own row",
			pinnedInline: () => "In the same row",
			resizing: () => "Resizing",
			resizeLive: () => "Live, while dragging",
			resizeRelease: () => "On release",
			closedWindow: () => "When a separate window closes",
			closedFloat: () => "Float in the page",
			closedPlace: () => "Go back to its place",
			reset: () => "Reset preferences"
		},
		shortcuts: {
			title: () => "Keyboard shortcuts",
			helpTitle: () => "Shortcut help",
			edit: () => "Edit shortcuts…",
			find: () => "Find command",
			count: (n) => `${num$1(n)} ${plural(n) === "one" ? "command" : "commands"}`,
			command: () => "Command",
			shortcut: () => "Shortcut",
			actions: () => "Actions",
			change: () => "Change",
			changeLabel: (command) => `Change shortcut for ${command}`,
			moreLabel: (command) => `More options for ${command}`,
			remove: () => "Remove",
			resetOne: () => "Reset to default",
			secondKey: () => "Add second key",
			alwaysOn: () => "Always on",
			notSet: () => "Not set",
			press: () => "Press keys…",
			pressSecond: (first) => `${first}, then…`,
			problem: (p) => p === "reserved" ? "Reserved by the browser. Try another." : p === "single-character" ? "A single key types text. Add Ctrl, Alt or Shift." : p === "editor" ? "Used for editing text. Try another." : "This key cannot be a shortcut. Try another.",
			usedBy: (command) => `Already used by ${command}.`,
			useFor: (command) => `Use for ${command}`,
			startsWith: (command) => `Starts with the shortcut of ${command}.`,
			useAnyway: () => "Use anyway",
			resetAll: () => "Reset all",
			name: (id) => {
				const tab = /^group\.tab\.(\d)$/.exec(id);
				return tab ? `Go to tab ${tab[1]}` : SHORTCUT_NAMES[id] ?? "";
			},
			group: (g) => SHORTCUT_GROUPS$1[g] ?? g,
			fixed: (id) => FIXED_KEYS[id] ?? "",
			arrows: () => "Arrow keys"
		},
		removeUnavailable: (count) => `Remove ${num$1(count)} unavailable ${plural(count) === "one" ? "panel" : "panels"}`,
		unknownPanel: () => "Unknown panel",
		percent: (value, lang) => new Intl.NumberFormat(lang, {
			style: "percent",
			maximumFractionDigits: 0
		}).format(value),
		keyNames: {
			Ctrl: "Ctrl",
			Alt: "Alt",
			Shift: "Shift",
			Meta: "Meta",
			PageUp: "Page Up",
			PageDown: "Page Down",
			ArrowUp: "↑",
			ArrowDown: "↓",
			ArrowLeft: "←",
			ArrowRight: "→",
			Delete: "Del",
			Escape: "Esc",
			Enter: "Enter",
			Space: "Space",
			ContextMenu: "Menu",
			Home: "Home",
			End: "End"
		}
	};
	/** Merge the app's replacements over a catalog. */
	function withMessages(base, over) {
		if (!over) return base;
		return {
			...base,
			...over,
			menu: {
				...base.menu,
				...over.menu
			},
			empty: {
				...base.empty,
				...over.empty
			},
			window: {
				...base.window,
				...over.window
			},
			separate: {
				...base.separate,
				...over.separate
			},
			failure: {
				...base.failure,
				...over.failure
			},
			edge: {
				...base.edge,
				...over.edge
			},
			sheet: {
				...base.sheet,
				...over.sheet
			},
			mobile: {
				...base.mobile,
				...over.mobile
			},
			board: {
				...base.board,
				...over.board
			},
			mosaic: {
				...base.mosaic,
				...over.mosaic
			},
			nested: {
				...base.nested,
				...over.nested
			},
			layouts: {
				...base.layouts,
				...over.layouts
			},
			prefs: {
				...base.prefs,
				...over.prefs
			},
			shortcuts: {
				...base.shortcuts,
				...over.shortcuts
			},
			keyNames: {
				...base.keyNames,
				...over.keyNames
			}
		};
	}
	/** Physical direction of a logical side for a text direction. */
	function directionOf(axis, side, rtl) {
		if (axis === "block") return side === "start" ? "above" : "below";
		return side === "start" !== rtl ? "left" : "right";
	}
	/** Physical direction of an edge side. */
	function edgeDirection(e, rtl) {
		const [axis, side] = e.split("-");
		return directionOf(axis, side, rtl);
	}
	// ../dom/dist/views/hosts.js
	/**
	* One host per instance: the `tabpanel` belongs to the dock and holds the
	* app's host node. Content is created the first time it is shown and stays
	* mounted; if `create` throws or rejects, or the content calls `fail` later,
	* the failure panel shows. A panel
	* that holds a dock has both: the app's node first, with its natural height,
	* then the frame of the dock (`views/nested.ts`; `diseno-presentaciones.md`, 10, 1).
	*/
	/** A type with neither `create` nor content: a message of the dock's own, translated. */
	var MissingContent = class extends Error {
		type;
		constructor(type) {
			super(`tessellae: no component for panels of type "${type}"`);
			this.type = type;
		}
	};
	let uid$7 = 0;
	var Hosts = class {
		recs = /* @__PURE__ */ new Map();
		ctx;
		constructor(ctx) {
			this.ctx = ctx;
		}
		get(instance) {
			let r = this.recs.get(instance);
			if (r) return r;
			const doc = this.ctx.doc;
			const panel = doc.createElement("div");
			panel.className = "tsl-tabpanel";
			panel.id = `tsl-panel-${++uid$7}`;
			panel.setAttribute("role", "tabpanel");
			panel.dataset.tsl = "panel";
			panel.dataset.tslInstance = instance;
			const host = newHost(doc);
			panel.append(host);
			r = {
				instance,
				panel,
				host,
				created: false,
				creating: false,
				handle: null,
				abort: new AbortController(),
				title: null,
				titleLang: null,
				icon: null,
				deco: {},
				failure: null,
				shown: false,
				missing: false,
				retrying: false,
				focused: false,
				watcher: null
			};
			const rec = r;
			const inContent = (t) => !!t && rec.host.contains(t);
			panel.addEventListener("focusin", (e) => {
				rec.focused = inContent(e.target);
			});
			panel.addEventListener("focusout", (e) => {
				const t = e.target;
				if (e.relatedTarget) rec.focused = inContent(e.relatedTarget);
				else queueMicrotask(() => {
					if (t.isConnected) rec.focused = false;
				});
			});
			this.recs.set(instance, r);
			return r;
		}
		/** Mark shown or hidden; creates the content the first time it is shown. */
		setShown(r, shown) {
			if (shown && !r.created && !r.creating && !r.failure) {
				if (this.ctx.separate.holds(r.instance)) {
					r.creating = true;
					queueMicrotask(() => {
						r.creating = false;
						if (r.shown && !r.created && !r.failure && this.recs.get(r.instance) === r) this.create(r);
					});
				} else this.create(r);
			}
			if (r.shown === shown) return;
			r.shown = shown;
			this.watch(r);
			if (r.created) this.call(r, () => r.handle?.visible?.(shown));
		}
		/** Tell the panels inside `el` that a move will reload or reloaded their iframes. */
		notifyMove(el, phase, info) {
			for (const r of this.recs.values()) {
				if (!r.created || !el.contains(r.panel)) continue;
				this.call(r, () => phase === "before" ? r.handle?.beforeMove?.(info) : r.handle?.afterMove?.(info));
			}
		}
		/** Ask a document whether it may close. */
		/** Synchronous unless the panel's `close` answers with a promise: only then is the close pending. */
		askClose(instance) {
			const r = this.recs.get(instance);
			if (!r?.handle?.close) return true;
			const fail = (error) => {
				this.ctx.report(error);
				return false;
			};
			try {
				const answer = r.handle.close();
				return typeof answer === "boolean" ? answer : Promise.resolve(answer).catch(fail);
			} catch (error) {
				return fail(error);
			}
		}
		/** The panels from the inside out: those in a nested dock come before the one that holds it. */
		inward() {
			const depth = (r) => {
				let n = 0;
				for (let el = r.panel.parentElement?.closest(".tsl-tabpanel"); el; el = el.parentElement?.closest(".tsl-tabpanel")) n++;
				return n;
			};
			return [...this.recs].map((e) => ({
				e,
				d: depth(e[1])
			})).sort((a, b) => b.d - a.d).map((x) => x.e);
		}
		/** The type has content of its own. False for a panel that only holds a dock. */
		hasOwn(instance) {
			return !!this.creator(instance);
		}
		/** What makes the content of an instance: its type's `create`, or what the app gives for that type. */
		creator(instance) {
			const inst = this.ctx.dock.state.doc.instances[instance];
			const type = inst ? this.ctx.dock.type(inst.type) : void 0;
			if (!type) return null;
			return type.create ?? this.ctx.options.content?.(type) ?? null;
		}
		/** The app may give more content now: panels that were missing theirs get it (`diseno-adaptadores.md`, hueco 7). */
		refresh() {
			for (const r of [...this.recs.values()]) {
				if (!r.missing || !this.creator(r.instance)) continue;
				r.missing = false;
				r.created = false;
				this.clearFailure(r);
				this.ctx.invalidate();
				if (r.shown) this.create(r);
			}
		}
		/**
		* Whether the panel itself takes focus follows what is in it, and the app
		* paints when it wants: it is looked at again after each batch of changes
		* (`diseno-adaptadores.md`, hueco 6). Only while shown.
		*/
		watch(r) {
			r.watcher?.disconnect();
			r.watcher = null;
			const win = this.ctx.win;
			if (!r.shown || typeof win.MutationObserver !== "function") return;
			let timer = 0;
			r.watcher = new win.MutationObserver(() => {
				if (timer) return;
				timer = win.setTimeout(() => {
					timer = 0;
					if (r.shown && this.recs.get(r.instance) === r) this.ctx.tabpanelFocusable(r);
				}, 50);
			});
			r.watcher.observe(r.host, {
				childList: true,
				subtree: true,
				attributes: true,
				attributeFilter: [
					"tabindex",
					"disabled",
					"contenteditable",
					"href"
				]
			});
		}
		/** The instance is gone. */
		remove(instance) {
			const r = this.recs.get(instance);
			if (!r) return;
			this.recs.delete(instance);
			r.watcher?.disconnect();
			r.abort.abort();
			if (r.created) this.call(r, () => r.handle?.dispose?.());
			r.panel.remove();
		}
		dispose() {
			for (const [id] of this.inward()) this.remove(id);
		}
		call(r, fn) {
			try {
				fn();
			} catch (error) {
				this.ctx.report(error);
			}
		}
		async create(r) {
			const inst = this.ctx.dock.state.doc.instances[r.instance];
			const type = inst ? this.ctx.dock.type(inst.type) : void 0;
			if (!inst || !type) return;
			const ctx = this.ctx;
			const create = this.creator(r.instance);
			r.missing = !create && !!ctx.options.content;
			r.creating = true;
			this.clearFailure(r);
			r.host.hidden = false;
			if (r.abort.signal.aborted) r.abort = new AbortController();
			const { signal } = r.abort;
			try {
				if (r.missing && !type.hostsDock) throw new MissingContent(type.id);
				const result = await create?.({
					host: r.host,
					instance: r.instance,
					state: inst.state,
					setState: (state) => ctx.dock.setInstanceState(r.instance, state),
					setTitle: (title, options) => {
						r.title = title;
						r.titleLang = options?.lang ?? null;
						ctx.invalidate();
					},
					setIcon: (icon) => {
						r.icon = icon;
						ctx.invalidate();
					},
					setDecorations: (deco) => {
						r.deco = {
							...r.deco,
							...deco
						};
						ctx.invalidate();
					},
					signal,
					fail: (error) => {
						if (!signal.aborted) this.fail(r, error);
					},
					dock: ctx.dock
				});
				if (signal.aborted) {
					if (result) this.call(r, () => result.dispose?.());
					return;
				}
				r.handle = result ?? null;
				r.created = true;
				r.creating = false;
				r.retrying = false;
				if (r.shown) ctx.tabpanelFocusable(r);
				else this.call(r, () => r.handle?.visible?.(false));
			} catch (error) {
				if (!signal.aborted) this.fail(r, error);
			}
		}
		/**
		* The content cannot go on, while being made or later: it is told to stop,
		* and the failure panel takes its place until «Try again».
		*/
		fail(r, error) {
			if (this.recs.get(r.instance) !== r) return;
			const active = r.panel.ownerDocument.activeElement;
			const hadFocus = active === r.panel || r.host.contains(active) || r.focused && (!active || active === r.panel.ownerDocument.body);
			r.focused = false;
			const { handle } = r;
			const wasRetry = r.retrying;
			r.handle = null;
			r.created = false;
			r.creating = false;
			r.retrying = false;
			r.abort.abort();
			if (handle) this.call(r, () => handle.dispose?.());
			const fresh = newHost(this.ctx.doc);
			r.host.replaceWith(fresh);
			r.host = fresh;
			this.watch(r);
			this.showFailure(r, error);
			if (hadFocus) focusEl(r.failure);
			else if (r.shown && !wasRetry) this.ctx.announcer.say(this.ctx.messages.failure.title(this.ctx.panelName(r.instance).text));
		}
		clearFailure(r) {
			if (!r.failure) return;
			r.failure.remove();
			r.failure = null;
			r.deco = {
				...r.deco,
				warning: null
			};
			this.ctx.invalidate();
		}
		/** Language or texts changed: refill the failure panels. */
		retext() {
			for (const r of this.recs.values()) if (r.failure) this.fillFailure(r);
		}
		fillFailure(r) {
			const box = r.failure;
			if (!box) return;
			box.lang = this.ctx.lang;
			const m = this.ctx.messages;
			const name = this.ctx.panelName(r.instance).text;
			const error = this.failureError.get(r);
			r.deco = {
				...r.deco,
				warning: m.failure.title(name)
			};
			const set = (sel, text) => {
				const el = box.querySelector(sel);
				if (el) el.textContent = text;
			};
			set(".tsl-failure-title", m.failure.title(name));
			set(".tsl-failure-detail", error instanceof MissingContent ? m.failure.missing(error.type) : m.failure.detail(error instanceof Error ? error.message : String(error)));
			set("[data-tsl=\"retry\"]", m.failure.retry());
			set("[data-tsl=\"failure-close\"]", m.failure.close());
		}
		failureError = /* @__PURE__ */ new WeakMap();
		showFailure(r, error) {
			const doc = this.ctx.doc;
			this.failureError.set(r, error);
			r.host.hidden = true;
			const box = doc.createElement("div");
			box.className = "tsl-failure";
			box.setAttribute("role", "group");
			box.tabIndex = 0;
			box.dataset.tsl = "failure";
			const title = doc.createElement("p");
			title.className = "tsl-failure-title";
			title.id = `tsl-fail-${++uid$7}`;
			box.setAttribute("aria-labelledby", title.id);
			const detail = doc.createElement("p");
			detail.className = "tsl-failure-detail";
			const retry = doc.createElement("button");
			retry.type = "button";
			retry.dataset.tsl = "retry";
			retry.addEventListener("click", () => {
				r.retrying = true;
				ctxFocusAfter(r);
				this.create(r);
			});
			const close = doc.createElement("button");
			close.type = "button";
			close.dataset.tsl = "failure-close";
			close.addEventListener("click", () => this.ctx.closePanel(r.instance, true));
			box.append(title, detail, retry, close);
			r.failure = box;
			this.fillFailure(r);
			r.host.after(box);
			this.ctx.invalidate();
			this.ctx.report(error);
		}
	};
	/** After a retry, keep focus inside the panel instead of losing it with the failure box; on the new one if it failed again. */
	function ctxFocusAfter(r) {
		const doc = r.panel.ownerDocument;
		const win = doc.defaultView;
		if (!win) return;
		win.requestAnimationFrame(() => {
			const a = doc.activeElement;
			if (!a || a === doc.body || !a.isConnected) (r.failure ?? r.panel).focus();
		});
	}
	function newHost(doc) {
		const host = doc.createElement("div");
		host.className = "tsl-host";
		host.dataset.tsl = "host";
		return host;
	}
	/** Text of an app title. */
	function titleText(t) {
		return t === null ? null : textOf(t);
	}
	// ../dom/dist/views/cut.js
	/**
	* What a separator moves: the child before it in a split, or the column or
	* row before it in a mosaic (`diseno-presentaciones.md`, 9, 11). Keyboard,
	* pointer and menu ask here, so both kinds behave the same.
	*/
	function cutOf(v, where) {
		const l = v.layout();
		if ("split" in where) {
			const n = l.nodes[where.split];
			const node = n?.kind === "split" ? n.children[where.index - 1] : void 0;
			if (n?.kind !== "split" || node === void 0) return void 0;
			return {
				where,
				key: `${n.id}:${where.index}`,
				axis: n.axis,
				node,
				box: n.id,
				basis: n.basis ?? 0,
				folded: foldedChild(l, node),
				min: v.dock.minSpace(node)[n.axis],
				command: (type, by) => ({
					type,
					node,
					...by === void 0 ? {} : { by }
				}),
				equalize: {
					type: "size.equalize",
					split: n.id
				},
				measure: () => {
					const r = v.nodeEl(node)?.getBoundingClientRect();
					return r ? n.axis === "inline" ? r.width : r.height : 0;
				}
			};
		}
		const { mosaic, axis, index } = where;
		const view = v.dock.mosaic(mosaic);
		const tile = view?.tiles.find((t) => (axis === "inline" ? t.col : t.row) === index);
		if (!view || !tile || index + 1 >= view[axis].sizes.length) return void 0;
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
			command: (type, by) => ({
				type,
				node,
				axis,
				...by === void 0 ? {} : { by }
			}),
			equalize: {
				type: "size.equalize",
				split: mosaic,
				axis
			},
			measure: () => v.mosaics.trackSize(mosaic, axis, index)
		};
	}
	/** Step of a separator in px: 1/50 of the whole, or 1/10 for the large one; 8 px at least. The menu's Larger and Smaller use the large one. */
	function separatorStep(cut, large) {
		return Math.max(8, Math.round(cut.basis / (large ? 10 : 50)));
	}
	// ../dom/dist/render/reconcile.js
	/**
	* One element per node id, kept across renders and moved as little as
	* possible: `moveBefore()` keeps iframes, focus and media state; without it,
	* `insertBefore` reloads, so panels hear `beforeMove` and `afterMove`
	* (`spec-dom.md`, 1). Children no longer placed wait in the parking.
	*/
	var Reconciler = class {
		parking;
		/** Whether the browser has `moveBefore()`. */
		moveBefore;
		els = /* @__PURE__ */ new Map();
		doc;
		moves;
		inserting = 0;
		/** Called after each insertion: what waited for `busy` may go on. */
		onInserted = () => {};
		/**
		* Inside an insertion. Chromium sends the blur of what is moved from inside
		* it, and an app may render then: a field that saves when left, with zone.js
		* running the microtasks as the event ends. The node cannot move twice at once.
		*/
		get busy() {
			return this.inserting > 0;
		}
		constructor(doc, moves) {
			this.doc = doc;
			this.moves = moves;
			const win = doc.defaultView;
			this.moveBefore = !!win && typeof win.Element.prototype.moveBefore === "function";
			this.parking = doc.createElement("div");
			this.parking.className = "tsl-parking";
			this.parking.setAttribute("inert", "");
			this.parking.dataset.tsl = "parking";
		}
		/**
		* Move an element into place, keeping state with `moveBefore()` when
		* possible. `moveBefore()` needs both ends in the document: into a parent
		* made in this pass (a new group, a new window), the move waits for the end
		* of the pass, when it is attached. Returns false when it waits.
		*/
		place(parent, el, before) {
			if (el.parentNode === parent && el.nextSibling === before) return true;
			const wasConnected = el.isConnected;
			if (wasConnected && !parent.isConnected && this.pass) return false;
			if (wasConnected && this.moveBefore && el.ownerDocument === parent.ownerDocument) try {
				parent.moveBefore(el, before);
				return true;
			} catch {}
			const from = el.ownerDocument;
			const active = wasConnected && el.contains(from.activeElement) ? from.activeElement : null;
			const toWindow = from !== parent.ownerDocument;
			if (wasConnected) this.moves.notifyMove(el, "before", { toWindow });
			this.inserting++;
			try {
				parent.insertBefore(el, before);
			} finally {
				this.inserting--;
			}
			if (!this.inserting) this.onInserted();
			if (wasConnected) this.moves.notifyMove(el, "after", { toWindow });
			if (active?.isConnected) focusEl(active);
			return true;
		}
		/**
		* Start a render pass: extra children are parked only at `end()`, and only
		* if no parent took them meanwhile, so an element moving between parents
		* moves once (one `beforeMove`/`afterMove` pair without `moveBefore()`).
		*/
		begin() {
			this.pass = {
				pending: /* @__PURE__ */ new Set(),
				kept: /* @__PURE__ */ new Set(),
				waiting: []
			};
		}
		/** End the pass: the moves that waited for their parent, then park what was left over and placed nowhere. */
		end() {
			const p = this.pass;
			this.pass = null;
			if (!p) return;
			for (const [parent, list, park, still] of p.waiting) if (still) this.setStable(parent, list, still);
			else this.setChildren(parent, list, park);
			for (const el of p.pending) if (!p.kept.has(el) && el.parentNode !== this.parking) this.place(this.parking, el, null);
		}
		pass = null;
		/**
		* Make `parent`'s children exactly `list`, moving as little as possible.
		* Extra children go to the parking (`park`), where panels inside them stay
		* mounted until the render moves them or removes what is stale. Within a
		* pass, they stay at the end of `parent` until `end()`.
		*/
		setChildren(parent, list, park = true) {
			const p = this.pass;
			let waits = false;
			for (let i = 0; i < list.length; i++) {
				const el = list[i];
				p?.kept.add(el);
				const at = waits ? null : parent.children[i] ?? null;
				if (at !== el && !this.place(parent, el, at)) waits = true;
			}
			if (waits) p?.waiting.push([
				parent,
				list,
				park
			]);
			if (park && p) {
				for (let i = list.length; i < parent.children.length; i++) p.pending.add(parent.children[i]);
				return;
			}
			while (parent.children.length > list.length) {
				const extra = parent.children[list.length];
				if (park) this.place(this.parking, extra, null);
				else extra.remove();
			}
		}
		/**
		* As `setChildren`, but the elements `still` names move only when their own
		* order changed, and then the fewest of them: the rest move around them.
		* Without `moveBefore()`, a moved group reloads its iframes
		* (`diseno-presentaciones.md`, 9, huecos 1 and 30).
		*/
		setStable(parent, list, still) {
			const p = this.pass;
			const wanted = new Set(list);
			const fixed = unmoved([...parent.children].filter((e) => wanted.has(e) && still(e)), list.filter((e) => e.parentNode === parent && still(e)));
			let waits = false;
			let next = null;
			for (let i = list.length - 1; i >= 0; i--) {
				const el = list[i];
				p?.kept.add(el);
				if (!fixed.has(el) && !this.place(parent, el, waits ? null : next)) waits = true;
				next = el;
			}
			if (waits) p?.waiting.push([
				parent,
				list,
				true,
				still
			]);
			const extra = [...parent.children].filter((e) => !wanted.has(e));
			for (const e of extra) if (p) p.pending.add(e);
			else this.place(this.parking, e, null);
		}
		/** The element for a key, made the first time. */
		el(key, make) {
			let e = this.els.get(key);
			if (!e) {
				e = make();
				this.els.set(key, e);
			}
			return e;
		}
		/** The element kept for a key, if any. */
		get(key) {
			return this.els.get(key);
		}
		/** Register an element made elsewhere (a group view's). */
		set(key, el) {
			this.els.set(key, el);
		}
		make(tag, cls, node) {
			const el = this.doc.createElement(tag);
			el.className = cls;
			el.dataset.tslNode = node;
			return el;
		}
		/** Remove the elements this render did not reach. */
		sweep(seen, onStale) {
			for (const [key, el] of this.els) {
				if (seen.has(key)) continue;
				this.els.delete(key);
				onStale(key);
				el.remove();
			}
		}
	};
	/**
	* The elements that can stay while `now` becomes `next` (the same ones in
	* another order): all but two that changed places, or else the longest run
	* already in order.
	*/
	function unmoved(now, next) {
		const off = next.filter((e, i) => e !== now[i]);
		if (off.length === 2) {
			const [a, b] = off.map((e) => next.indexOf(e));
			return new Set(next.filter((e) => e !== off[0] && (b - a === 1 || e !== off[1])));
		}
		const at = next.map((e) => now.indexOf(e));
		const best = at.map(() => 1);
		const from = at.map(() => -1);
		at.forEach((x, i) => {
			for (let k = 0; k < i; k++) if (at[k] < x && best[k] + 1 > best[i]) [best[i], from[i]] = [best[k] + 1, k];
		});
		const out = /* @__PURE__ */ new Set();
		for (let i = best.indexOf(Math.max(...best, 0)); i >= 0; i = from[i]) out.add(next[i]);
		return out;
	}
	/**
	* Set an element's text only when it changes. Rewriting it replaces the text
	* node, and WebKit drops the click whose press landed on the old one: a tab
	* repainted on focus would not activate (2026-12-12).
	*/
	function setText(el, text) {
		if (el.textContent !== text) el.textContent = text;
	}
	// ../dom/dist/views/empty.js
	/**
	* Fill or refresh an empty state (`el`: a focusable `role="group"`). Returns the cleanup of the app's own empty
	* state when it was put in this call; `active` says one is already there.
	*/
	function paintEmpty(v, el, owner, active) {
		el.lang = v.lang;
		el.setAttribute("aria-label", v.messages.empty.title());
		const custom = v.options.empty;
		if (custom && !ownShown.has(el)) {
			if (active || el.hasChildNodes()) return void 0;
			const useOwn = () => {
				el.replaceChildren();
				ownShown.add(el);
				fillOwn(v, el, owner);
			};
			let undo;
			try {
				undo = custom(owner, el, useOwn);
			} catch (error) {
				useOwn();
				v.report(error);
			}
			return () => {
				ownShown.delete(el);
				try {
					undo?.();
				} catch (error) {
					v.report(error);
				}
				if (!undo || el.querySelector(".tsl-empty-open")) el.replaceChildren();
			};
		}
		fillOwn(v, el, owner);
	}
	/** Empty states where the app's own failed and the dock's shows (`diseno-adaptadores.md`, hueco 8). */
	const ownShown = /* @__PURE__ */ new WeakSet();
	function fillOwn(v, el, owner) {
		if (!el.hasChildNodes()) {
			const p = v.doc.createElement("p");
			p.className = "tsl-empty-title";
			const b = v.doc.createElement("button");
			b.type = "button";
			b.className = "tsl-empty-open";
			b.dataset.tsl = "empty-open";
			b.setAttribute("aria-haspopup", "menu");
			b.addEventListener("click", () => v.menuBuilders.openPanels(b, owner));
			el.append(p, b);
		}
		setText(el.querySelector(".tsl-empty-title"), v.messages.empty.title());
		setText(el.querySelector(".tsl-empty-open"), v.messages.empty.open());
	}
	function gesture(el, h, opts = {}) {
		const doc = el.ownerDocument;
		const win = doc.defaultView;
		let active = null;
		const swallowClick = () => {
			const stop = (e) => {
				e.stopPropagation();
				e.preventDefault();
			};
			win.addEventListener("click", stop, {
				capture: true,
				once: true
			});
			win.setTimeout(() => win.removeEventListener("click", stop, { capture: true }), 0);
		};
		const stopListening = () => {
			doc.removeEventListener("pointermove", onMove);
			doc.removeEventListener("pointerup", onUp);
			doc.removeEventListener("pointercancel", onCancel);
			el.removeEventListener("lostpointercapture", onLost);
			win.removeEventListener("keydown", onKey, true);
		};
		const finish = (e, cancelled) => {
			const a = active;
			active = null;
			stopListening();
			if (a && el.hasPointerCapture?.(a.id)) el.releasePointerCapture(a.id);
			if (a?.dragging) {
				h.end(e, cancelled);
				swallowClick();
			}
		};
		const begin = (e) => {
			if (!active) return;
			if (h.start(e, active.pressed) === false) {
				finish(null, true);
				return;
			}
			active.dragging = true;
			try {
				el.setPointerCapture(active.id);
			} catch {}
			h.move(e);
		};
		const onDown = (e) => {
			if (active || !e.isPrimary || e.button !== 0) return;
			if (opts.ignore && e.target.closest(opts.ignore)) return;
			active = {
				id: e.pointerId,
				x: e.clientX,
				y: e.clientY,
				lastX: e.clientX,
				lastY: e.clientY,
				t: e.timeStamp,
				type: e.pointerType,
				dragging: false,
				panning: false,
				pressed: e.target
			};
			doc.addEventListener("pointermove", onMove);
			doc.addEventListener("pointerup", onUp);
			doc.addEventListener("pointercancel", onCancel);
			el.addEventListener("lostpointercapture", onLost);
			win.addEventListener("keydown", onKey, true);
			if (opts.immediate) begin(e);
		};
		const onMove = (e) => {
			const a = active;
			if (!a || e.pointerId !== a.id) return;
			if (a.dragging) {
				h.move(e);
				return;
			}
			const dist = Math.hypot(e.clientX - a.x, e.clientY - a.y);
			if (a.type === "touch" && !opts.noHold) {
				if (!(e.timeStamp - a.t >= 350) || a.panning) {
					if (dist >= 8 || a.panning) {
						a.panning = true;
						h.pan?.(e.clientX - a.lastX, e.clientY - a.lastY);
					}
				} else if (dist >= 8) begin(e);
			} else if (dist >= (a.type === "touch" ? 8 : 4)) begin(e);
			a.lastX = e.clientX;
			a.lastY = e.clientY;
		};
		const onUp = (e) => {
			if (active && e.pointerId === active.id) finish(e, false);
		};
		const onCancel = (e) => {
			if (active && e.pointerId === active.id) finish(e, true);
		};
		const onLost = (e) => {
			if (active?.dragging && e.pointerId === active.id && e.target === el) finish(e, true);
		};
		const onKey = (e) => {
			if (e.key !== "Escape" || !active?.dragging) return;
			e.preventDefault();
			e.stopPropagation();
			finish(null, true);
		};
		el.addEventListener("pointerdown", onDown);
		return () => {
			el.removeEventListener("pointerdown", onDown);
			if (active) finish(null, true);
		};
	}
	// ../dom/dist/views/group.js
	/**
	* A tab group with the APG tabs pattern: manual activation (arrows move
	* focus, Enter or Space activate), roving tabindex, pinned tabs in their own
	* named list, header on any side or none, overflow as menu, wrap or scroll.
	*/
	let uid$6 = 0;
	/** Least width of a tab in the mobile bar (`diseno-presentaciones.md`, 7, decision 2). */
	const BAR_SLOT = 72;
	var GroupView = class {
		el;
		header;
		pinned;
		chips;
		list;
		more;
		actions;
		menuBtn;
		panels;
		empty;
		/** Slots for a floating window's controls when this header is its title bar (`diseno-presentaciones.md`, 5, 2). */
		winLead;
		winEnd;
		winLast;
		/** What the press in the header is dragging: a tab or the group, its window, or a board widget. */
		dragKind = "move";
		/** A board widget's header: handle, name and corner (`diseno-presentaciones.md`, 8, 7 and 8). */
		wHandle = null;
		wName = null;
		wExtra = null;
		wResize = null;
		wCleanups = [];
		tabs = /* @__PURE__ */ new Map();
		chipEls = /* @__PURE__ */ new Map();
		renaming = null;
		node = null;
		visible = [];
		inlinePinned = false;
		emptyCleanup = void 0;
		actionsCleanup = void 0;
		overflowCheck = 0;
		ro;
		/** The window whose observer watches the tab list: the one it is painted in (`diseno-presentaciones.md`, 6, 5). */
		roWin;
		dragCleanup;
		v;
		id;
		constructor(v, id) {
			this.v = v;
			this.id = id;
			const doc = v.doc;
			const mk = (tag, cls, tsl) => {
				const e = doc.createElement(tag);
				e.className = cls;
				e.dataset.tsl = tsl;
				return e;
			};
			this.el = v.make("div", "tsl-group", id);
			this.el.dataset.tsl = "group";
			this.header = mk("div", "tsl-header", "header");
			this.pinned = mk("div", "tsl-tablist tsl-pinned", "pinned");
			this.pinned.setAttribute("role", "tablist");
			this.pinned.dataset.tslControl = "";
			this.chips = mk("div", "tsl-chips", "chips");
			this.list = mk("div", "tsl-tablist", "tablist");
			this.list.setAttribute("role", "tablist");
			this.list.dataset.tslControl = "";
			this.pinned.tabIndex = -1;
			this.list.tabIndex = -1;
			this.more = mk("button", "tsl-more", "more");
			this.more.type = "button";
			this.more.hidden = true;
			this.more.dataset.tslControl = "";
			this.more.setAttribute("aria-haspopup", "listbox");
			this.actions = mk("div", "tsl-actions", "actions");
			this.menuBtn = mk("button", "tsl-groupmenu", "group-menu");
			this.menuBtn.type = "button";
			this.menuBtn.dataset.tslControl = "";
			this.menuBtn.setAttribute("aria-haspopup", "menu");
			this.menuBtn.setAttribute("aria-expanded", "false");
			v.icon(this.menuBtn, "groupMenu", "⋯");
			this.panels = mk("div", "tsl-panels", "panels");
			this.empty = mk("div", "tsl-empty", "empty");
			this.empty.setAttribute("role", "group");
			this.empty.tabIndex = 0;
			this.winLead = mk("div", "tsl-winslot", "window-lead");
			this.winEnd = mk("div", "tsl-winslot", "window-end");
			this.winLast = mk("div", "tsl-winslot", "window-last");
			this.header.append(this.winLead, this.pinned, this.chips, this.list, this.more, this.actions, this.winEnd, this.menuBtn, this.winLast);
			this.el.append(this.header, this.panels);
			for (const l of [this.pinned, this.list]) l.addEventListener("keydown", (e) => this.onListKey(e, l));
			this.menuBtn.addEventListener("click", () => this.wHandle?.isConnected ? this.v.menuBuilders.openWidget(this.menuBtn, id) : this.v.menuBuilders.openGroup(this.menuBtn, id));
			this.menuBtn.addEventListener("keydown", (e) => {
				if (e.key === "ArrowDown" || e.key === "ArrowUp") {
					e.preventDefault();
					if (this.wHandle?.isConnected) this.v.menuBuilders.openWidget(this.menuBtn, id, void 0, e.key === "ArrowUp");
					else this.v.menuBuilders.openGroup(this.menuBtn, id, e.key === "ArrowUp");
				}
			});
			this.header.addEventListener("contextmenu", (e) => {
				if (!this.wHandle?.isConnected || e.target.closest("input")) return;
				e.preventDefault();
				if (v.menus.isOpen) return;
				v.menuBuilders.openWidget(this.wHandle, id, e.button === 2 || e.clientX || e.clientY ? {
					x: e.clientX,
					y: e.clientY
				} : void 0);
			});
			this.header.addEventListener("auxclick", (e) => {
				if (e.button !== 1 || !this.wHandle?.isConnected) return;
				e.preventDefault();
				const act = this.activeInstance();
				if (act) v.closePanel(act, true);
			});
			this.more.addEventListener("click", () => this.el.hasAttribute("data-tsl-bar") ? this.v.mobile.openAll(this.more) : this.v.menuBuilders.openPicker(this.more, id));
			this.dragCleanup = gesture(this.header, {
				start: (e, pressed) => {
					if (this.wHandle?.isConnected) {
						if (pressed.closest("button, [role=\"button\"], input")) return false;
						this.dragKind = "board";
						return v.board.start(id, "move", e);
					}
					const win = v.floats.titledBy(id);
					if (win && !pressed.closest("[role=\"tab\"], button, [role=\"button\"], input")) {
						this.dragKind = "window";
						return v.windowDrag.startMove(win, e);
					}
					this.dragKind = "move";
					const what = this.dragSource(pressed);
					return what ? v.moveDrag.start(what, e) : false;
				},
				move: (e) => this.dragKind === "board" ? v.board.move(e) : this.dragKind === "window" ? v.windowDrag.move(e) : v.moveDrag.move(e),
				end: (e, cancelled) => this.dragKind === "board" ? v.board.end(e, cancelled) : this.dragKind === "window" ? v.windowDrag.end(e, cancelled) : v.moveDrag.end(cancelled, e),
				pan: (dx, dy) => {
					if (this.list.getAttribute("aria-orientation") === "vertical") this.list.scrollTop -= dy;
					else this.list.scrollLeft -= dx;
				}
			}, { ignore: ".tsl-close, input, .tsl-more, .tsl-chip, .tsl-actions, .tsl-winslot, .tsl-widget-handle" });
			this.header.addEventListener("dblclick", (e) => {
				if (!v.floats.titledBy(id) || e.target.closest("[role=\"tab\"], button, input, .tsl-winslot")) return;
				v.floats.toggleMaximize(id);
			});
			this.roWin = v.win;
			this.ro = new v.win.ResizeObserver(() => this.scheduleOverflow());
			this.ro.observe(this.list);
			this.actionsCleanup = v.fillSlot(v.options.headerActions, id, this.actions);
		}
		/**
		* Moved to another window: its observer and frames come from that window,
		* or they would wait on a window that may be minimized (`diseno-presentaciones.md`, 6, 5).
		*/
		rewatch() {
			const win = this.v.winOf(this.el);
			if (win === this.roWin) return;
			this.ro.disconnect();
			this.roWin = win;
			this.ro = new win.ResizeObserver(() => this.scheduleOverflow());
			this.ro.observe(this.list);
			this.overflowCheck = 0;
			this.scheduleOverflow();
		}
		update(node, l, s, covered, isMax, placed, concealed = false) {
			this.node = node;
			const v = this.v;
			const m = v.messages;
			const header = v.board.isWidget(node.id) ? "block-start" : v.mobile.forcedHeader(node.id) ?? node.header ?? "block-start";
			const bar = v.mobile.isBar(node.id);
			this.el.toggleAttribute("data-tsl-bar", bar);
			this.el.dataset.header = header;
			this.header.lang = v.lang;
			this.empty.lang = v.lang;
			this.el.toggleAttribute("inert", covered);
			this.el.toggleAttribute("data-tsl-covered", covered);
			this.el.toggleAttribute("data-tsl-max", isMax);
			this.el.toggleAttribute("data-tsl-active", s.view.activeGroup === node.id);
			const within = (s.view.activeGroup !== null && s.view.activeGroup !== node.id ? hostChain(l, s.view.activeGroup) : []).some((h) => node.children.some((c) => l.nodes[c]?.instance === h));
			this.el.toggleAttribute("data-tsl-within", within);
			this.el.toggleAttribute("data-tsl-dim", v.dock.prefs().dimUnfocused && s.view.activeGroup !== node.id && !within);
			this.el.dataset.overflow = v.dock.prefs().tabOverflow;
			if (node.zone !== void 0) this.el.dataset.tslZone = node.zone;
			else delete this.el.dataset.tslZone;
			const vertical = header === "inline-start" || header === "inline-end";
			for (const list of [this.pinned, this.list]) if (vertical) list.setAttribute("aria-orientation", "vertical");
			else list.removeAttribute("aria-orientation");
			this.header.hidden = false;
			this.el.toggleAttribute("data-tsl-noheader", header === "none");
			const panels = node.children.map((c) => l.nodes[c]).filter((n) => n?.kind === "panel");
			this.visible = panels.filter((p) => !p.hidden && v.isKnown(p.instance));
			const active = l.active[node.id];
			const shownActive = this.visible.some((p) => p.instance === active) ? active : this.visible[0]?.instance;
			this.el.toggleAttribute("data-tsl-passage", shownActive !== void 0 && isPassage(s, shownActive));
			const single = !!node.singleTab;
			const inline = single || bar || v.dock.prefs().pinnedTabs === "inline";
			this.el.toggleAttribute("data-tsl-single", single);
			const groupsByMember = /* @__PURE__ */ new Map();
			for (const tg of node.tabGroups ?? []) for (const mbr of tg.members) groupsByMember.set(mbr, tg);
			const pinnedTabs = inline ? [] : this.visible.filter((p) => p.pinned);
			const mainTabs = single ? this.visible.filter((p) => p.instance === shownActive) : this.visible.filter((p) => (inline || !p.pinned) && (bar || !(groupsByMember.get(p.instance)?.collapsed && p.instance !== shownActive)));
			this.inlinePinned = inline;
			this.pinned.hidden = pinnedTabs.length === 0;
			this.list.hidden = mainTabs.length === 0;
			this.pinned.setAttribute("aria-label", m.pinnedLabel());
			this.list.setAttribute("aria-label", v.groupName(node.id));
			this.syncTabs(this.pinned, pinnedTabs, shownActive, "pinned", groupsByMember);
			this.syncTabs(this.list, mainTabs, shownActive, "main", groupsByMember);
			this.syncChips(node);
			for (const [inst, tab] of this.tabs) if (!this.visible.some((p) => p.instance === inst)) {
				tab.remove();
				this.tabs.delete(inst);
			}
			const panelEls = [];
			for (const p of panels) {
				const known = v.isKnown(p.instance);
				const existing = v.hosts.recs.get(p.instance);
				if (!known && !existing) continue;
				if (p.hidden && !existing) continue;
				const rec = v.hosts.get(p.instance);
				placed.add(p.instance);
				const on = known && !p.hidden && p.instance === shownActive;
				rec.panel.classList.toggle("tsl-inactive", !on);
				rec.panel.toggleAttribute("inert", !on);
				const tab = this.tabs.get(p.instance);
				rec.panel.setAttribute("role", "tabpanel");
				if (tab) rec.panel.setAttribute("aria-labelledby", tab.id);
				v.hosts.setShown(rec, on && !covered && !concealed);
				if (on) v.tabpanelFocusable(rec);
				panelEls.push(rec.panel);
			}
			if (!this.visible.length) panelEls.push(this.renderEmpty());
			else if (this.emptyCleanup) {
				this.emptyCleanup();
				this.emptyCleanup = void 0;
			}
			v.setChildren(this.panels, panelEls, true);
			this.menuBtn.setAttribute("aria-label", m.groupMenu());
			this.menuBtn.dataset.tslTip = m.groupMenu();
			this.menuBtn.setAttribute("aria-disabled", "false");
			if (v.board.isWidget(node.id)) this.paintWidget(shownActive);
			else this.unpaintWidget();
			this.scheduleOverflow();
		}
		/** The instance shown in the group, if any. */
		activeInstance() {
			const active = this.node ? this.v.layout().active[this.node.id] : void 0;
			return this.visible.some((p) => p.instance === active) ? active : this.visible[0]?.instance;
		}
		/** The handle of a board widget, when this group is one. */
		get widgetHandle() {
			return this.wHandle?.isConnected ? this.wHandle : null;
		}
		/**
		* A board widget: no tabs; its header is the handle, the name, the app's
		* actions and the menu; the group is named by the name (`diseno-presentaciones.md`, 8, 7).
		*/
		paintWidget(active) {
			const v = this.v;
			const m = v.messages;
			if (!this.wHandle) this.makeWidget();
			const handle = this.wHandle;
			const nameEl = this.wName;
			const extra = this.wExtra;
			const resize = this.wResize;
			if (handle.parentElement !== this.header) this.header.insertBefore(handle, this.pinned);
			const wrap = nameEl.parentElement;
			if (wrap.parentElement !== this.header) this.header.insertBefore(wrap, this.pinned);
			if (resize.parentElement !== this.el) this.el.append(resize);
			for (const x of [
				this.pinned,
				this.list,
				this.chips,
				this.more
			]) x.hidden = true;
			const name = active ? v.panelName(active) : {
				text: v.groupName(this.id),
				lang: null
			};
			setText(nameEl, name.text);
			if (name.lang) nameEl.lang = name.lang;
			else nameEl.removeAttribute("lang");
			const rec = active ? v.hosts.recs.get(active) : void 0;
			const notes = [];
			if (rec?.deco.modified) notes.push(m.modified());
			if (rec?.deco.warning) notes.push(rec.deco.warning);
			setText(extra, notes.length ? `, ${notes.join(", ")}` : "");
			wrap.toggleAttribute("data-tsl-modified", !!rec?.deco.modified);
			wrap.toggleAttribute("data-tsl-warning", !!rec?.deco.warning);
			wrap.dataset.tslTip = name.text;
			wrap.dataset.tslTipCut = "";
			handle.setAttribute("aria-label", m.board.handle(name.text));
			handle.dataset.tslTip = m.board.handle(name.text);
			handle.setAttribute("aria-pressed", String(v.board.isMoving(this.id)));
			handle.setAttribute("aria-description", v.board.position(this.id));
			if (active) handle.dataset.tslInstance = active;
			this.el.setAttribute("role", "group");
			this.el.setAttribute("aria-labelledby", wrap.id);
			this.el.dataset.tslWidget = "";
			this.menuBtn.setAttribute("aria-label", m.tabMenu(name.text));
			this.menuBtn.dataset.tslTip = m.tabMenu(name.text);
			for (const p of this.visible) {
				const pr = v.hosts.recs.get(p.instance);
				pr?.panel.removeAttribute("role");
				pr?.panel.removeAttribute("aria-labelledby");
			}
		}
		unpaintWidget() {
			if (!this.wHandle?.isConnected) return;
			this.wHandle.remove();
			this.wName?.parentElement?.remove();
			this.wResize?.remove();
			this.el.removeAttribute("role");
			this.el.removeAttribute("aria-labelledby");
			delete this.el.dataset.tslWidget;
		}
		makeWidget() {
			const v = this.v;
			const doc = v.doc;
			const id = this.id;
			const handle = doc.createElement("button");
			handle.type = "button";
			handle.className = "tsl-widget-handle";
			handle.dataset.tsl = "widget-handle";
			handle.dataset.tslControl = "";
			v.icon(handle, "move", "⠿");
			handle.addEventListener("click", () => v.board.toggle(id));
			handle.addEventListener("keydown", (e) => {
				const act = this.activeInstance();
				if (e.key === "F2" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && act) {
					if (this.startRename(act)) e.preventDefault();
					return;
				}
				if (e.key === "F10" && e.shiftKey || e.key === "ContextMenu") {
					e.preventDefault();
					v.menuBuilders.openWidget(handle, id);
					return;
				}
				v.board.onHandleKey(e, id);
			});
			handle.addEventListener("focusout", () => v.board.onHandleBlur(id));
			this.wCleanups.push(gesture(handle, {
				start: (e) => v.board.start(id, "move", e),
				move: (e) => v.board.move(e),
				end: (e, c) => v.board.end(e, c)
			}, { noHold: true }));
			const wrap = doc.createElement("span");
			wrap.className = "tsl-widget-title";
			wrap.id = `tsl-widget-${++uid$6}`;
			const name = doc.createElement("span");
			name.className = "tsl-widget-name";
			name.dir = "auto";
			const extra = doc.createElement("span");
			extra.className = "tsl-extra tsl-visually-hidden";
			wrap.append(name, extra);
			const resize = doc.createElement("div");
			resize.className = "tsl-widget-resize";
			resize.dataset.tsl = "widget-resize";
			resize.setAttribute("aria-hidden", "true");
			v.icon(resize, "resize", "");
			this.wCleanups.push(gesture(resize, {
				start: (e) => v.board.start(id, "resize", e),
				move: (e) => v.board.move(e),
				end: (e, c) => v.board.end(e, c)
			}, { immediate: true }));
			this.wHandle = handle;
			this.wName = name;
			this.wExtra = extra;
			this.wResize = resize;
		}
		syncTabs(list, items, active, kind, groups) {
			const v = this.v;
			const els = [];
			const roving = items.some((p) => p.instance === active) ? active : items[0]?.instance;
			for (const p of items) {
				const tab = this.tab(p.instance);
				const rec = v.hosts.get(p.instance);
				const name = v.panelName(p.instance);
				const label = tab.querySelector(".tsl-name");
				setText(label, name.text);
				if (name.lang) label.lang = name.lang;
				else label.removeAttribute("lang");
				const extra = tab.querySelector(".tsl-extra");
				const notes = [];
				if (p.pinned && this.inlinePinned) notes.push(v.messages.pinnedLabel());
				if (rec.deco.modified) notes.push(v.messages.modified());
				if (rec.deco.warning) notes.push(rec.deco.warning);
				const tg = groups.get(p.instance);
				if (tg) notes.push(tg.name);
				setText(extra, notes.length ? `, ${notes.join(", ")}` : "");
				tab.toggleAttribute("data-tsl-modified", !!rec.deco.modified);
				tab.toggleAttribute("data-tsl-warning", !!rec.deco.warning);
				if (tg) tab.style.setProperty("--tsl-tabgroup-color", `var(--tsl-group-${tg.color}, ${tg.color})`);
				else tab.style.removeProperty("--tsl-tabgroup-color");
				const icon = tab.querySelector(".tsl-icon");
				const iconFn = rec.icon ? v.options.icons?.[rec.icon] : void 0;
				const iconKey = iconFn ? rec.icon ?? "" : "";
				if (icon.dataset.tslIcon !== iconKey) {
					icon.replaceChildren(...iconFn ? [iconFn()] : []);
					icon.dataset.tslIcon = iconKey;
				}
				icon.hidden = !iconFn;
				tab.setAttribute("aria-selected", String(p.instance === active));
				tab.setAttribute("aria-controls", rec.panel.id);
				tab.tabIndex = p.instance === roving ? 0 : -1;
				tab.dataset.tslTip = name.text;
				tab.dataset.tslTipCut = "";
				tab.dataset.tslList = kind;
				if (!this.el.hasAttribute("data-tsl-bar")) tab.hidden = false;
				tab.toggleAttribute("data-tsl-pinned", !!p.pinned);
				const place = this.visible.indexOf(p);
				const keys = place >= 0 && place < 9 ? Matcher.ariaKeys(v.dock.shortcuts(), `group.tab.${place + 1}`, v.platform) : null;
				if (keys) tab.setAttribute("aria-keyshortcuts", keys);
				else tab.removeAttribute("aria-keyshortcuts");
				const inst = v.dock.state.doc.instances[p.instance];
				const type = inst ? v.dock.type(inst.type) : void 0;
				const close = tab.querySelector(".tsl-close");
				close.hidden = !allows(type, "close");
				close.dataset.tslTip = v.messages.closeTab(name.text);
				els.push(tab);
			}
			v.setChildren(list, els, false);
		}
		syncChips(node) {
			const v = this.v;
			const els = [];
			for (const tg of node.tabGroups ?? []) {
				let chip = this.chipEls.get(tg.id);
				if (!chip) {
					chip = v.doc.createElement("button");
					chip.type = "button";
					chip.className = "tsl-chip";
					chip.dataset.tsl = "chip";
					chip.dataset.tslControl = "";
					const id = tg.id;
					chip.addEventListener("click", () => {
						const cur = this.node?.tabGroups?.find((t) => t.id === id);
						if (cur) v.act({
							type: "tabGroup.collapse",
							group: this.id,
							tabGroup: id,
							collapsed: !cur.collapsed
						});
					});
					chip.addEventListener("contextmenu", (e) => {
						e.preventDefault();
						if (!v.menus.isOpen) v.menuBuilders.openChip(chip, this.id, id);
					});
					chip.addEventListener("keydown", (e) => {
						if (e.key === "F10" && e.shiftKey || e.key === "ContextMenu") {
							e.preventDefault();
							v.menuBuilders.openChip(chip, this.id, id);
						}
					});
					this.chipEls.set(tg.id, chip);
				}
				setText(chip, v.messages.tabGroupToggle(tg.name, tg.members.length));
				chip.setAttribute("aria-expanded", String(!tg.collapsed));
				chip.style.setProperty("--tsl-tabgroup-color", `var(--tsl-group-${tg.color}, ${tg.color})`);
				chip.dataset.tslTabgroup = tg.id;
				els.push(chip);
			}
			for (const [id, chip] of this.chipEls) if (!els.includes(chip)) this.chipEls.delete(id);
			this.chips.hidden = els.length === 0;
			v.setChildren(this.chips, els, false);
		}
		tab(instance) {
			let t = this.tabs.get(instance);
			if (t) return t;
			const v = this.v;
			const doc = v.doc;
			t = doc.createElement("div");
			t.className = "tsl-tab";
			t.id = `tsl-tab-${++uid$6}`;
			t.setAttribute("role", "tab");
			t.dataset.tsl = "tab";
			t.dataset.tslInstance = instance;
			t.dataset.tslControl = "";
			const icon = doc.createElement("span");
			icon.className = "tsl-icon";
			icon.setAttribute("aria-hidden", "true");
			const name = doc.createElement("span");
			name.className = "tsl-name";
			name.dir = "auto";
			name.id = `${t.id}-name`;
			const extra = doc.createElement("span");
			extra.className = "tsl-extra tsl-visually-hidden";
			const mark = doc.createElement("span");
			mark.className = "tsl-mark";
			mark.setAttribute("aria-hidden", "true");
			const close = doc.createElement("span");
			close.className = "tsl-close";
			close.setAttribute("aria-hidden", "true");
			close.dataset.tsl = "close";
			v.icon(close, "close", "×");
			close.addEventListener("click", (e) => {
				e.stopPropagation();
				v.closePanel(instance, true);
			});
			t.append(icon, name, extra, mark, close);
			t.addEventListener("click", () => {
				v.act({
					type: "panel.activate",
					instance
				});
				this.noteRecent(instance);
				v.focusTab(instance);
			});
			t.addEventListener("auxclick", (e) => {
				if (e.button === 1) {
					e.preventDefault();
					v.closePanel(instance, true);
				}
			});
			t.addEventListener("mousedown", (e) => {
				if (e.button === 1) e.preventDefault();
			});
			t.addEventListener("contextmenu", (e) => {
				e.preventDefault();
				if (v.menus.isOpen) return;
				const at = e.button === 2 || e.clientX || e.clientY ? {
					x: e.clientX,
					y: e.clientY
				} : void 0;
				v.menuBuilders.openTab(t, instance, at);
			});
			this.tabs.set(instance, t);
			return t;
		}
		/**
		* What a press in the header drags: the tab under it; the group from the
		* empty part of the header, or from its menu button when it has no header
		* (`diseno-arrastre.md`, 2).
		*/
		dragSource(pressed) {
			const tab = pressed.closest("[role=\"tab\"]");
			if (tab && this.header.contains(tab)) return { instance: tab.dataset.tslInstance };
			if (pressed.closest(".tsl-groupmenu")) return this.el.hasAttribute("data-tsl-noheader") ? { group: this.id } : null;
			if (pressed.closest("button, [role=\"button\"]")) return null;
			return { group: this.id };
		}
		/** Put a floating window's controls in this header, or take them out with empty lists. */
		setWindow(lead, end, last) {
			this.v.setChildren(this.winLead, lead, false);
			this.v.setChildren(this.winEnd, end, false);
			this.v.setChildren(this.winLast, last, false);
			this.el.toggleAttribute("data-tsl-titlebar", lead.length > 0);
		}
		/** The header, for measuring. */
		get headerEl() {
			return this.header;
		}
		noteRecent(instance) {
			const r = (this.v.recent.get(this.id) ?? []).filter((x) => x !== instance);
			r.unshift(instance);
			this.v.recent.set(this.id, r);
		}
		onListKey(e, list) {
			const t = e.target;
			if (t.getAttribute("role") !== "tab") return;
			const tabs = [...list.querySelectorAll("[role=\"tab\"]:not([hidden])")];
			const i = tabs.indexOf(t);
			const vertical = list.getAttribute("aria-orientation") === "vertical";
			const rtl = this.v.rtl();
			const next = vertical ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
			const prev = vertical ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";
			let to = -1;
			if (e.key === next) to = (i + 1) % tabs.length;
			else if (e.key === prev) to = (i - 1 + tabs.length) % tabs.length;
			else if (e.key === "Home") to = 0;
			else if (e.key === "End") to = tabs.length - 1;
			else if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				const inst = t.dataset.tslInstance;
				this.v.act({
					type: "panel.activate",
					instance: inst
				});
				this.noteRecent(inst);
				this.v.focusTab(inst);
				return;
			} else if (e.key === "F10" && e.shiftKey || e.key === "ContextMenu") {
				e.preventDefault();
				this.v.menuBuilders.openTab(t, t.dataset.tslInstance);
				return;
			} else return;
			e.preventDefault();
			const target = tabs[to];
			if (!target) return;
			for (const x of tabs) x.tabIndex = x === target ? 0 : -1;
			focusEl(target);
			reveal(list, target);
		}
		/** F6 from the pinned list goes to the main list first, and back with Shift+F6 (`spec-dom.md`, 3). */
		hopLists(from, forward) {
			if (this.pinned.hidden || !this.list.querySelector("[role=\"tab\"]")) return false;
			const inPinned = this.pinned.contains(from);
			const inMain = this.list.contains(from);
			if (forward && inPinned) return focusEl(this.rovingIn(this.list));
			if (!forward && inMain) return focusEl(this.rovingIn(this.pinned));
			return false;
		}
		rovingIn(list) {
			return list.querySelector("[role=\"tab\"][tabindex=\"0\"]") ?? list.querySelector("[role=\"tab\"]");
		}
		/** Where focus lands when entering the group: its active tab, or the empty state, or the group menu. */
		focusEntry() {
			if (this.widgetHandle && focusEl(this.widgetHandle)) return;
			const sel = this.header.querySelector("[role=\"tab\"][aria-selected=\"true\"]");
			if (sel && !this.el.hasAttribute("data-tsl-noheader") && focusEl(sel)) return;
			if (!this.visible.length && focusEl(this.empty)) return;
			if (this.el.hasAttribute("data-tsl-noheader")) {
				const act = this.node ? this.v.layout().active[this.node.id] : void 0;
				const rec = act ? this.v.hosts.recs.get(act) : void 0;
				if (rec && focusEl(rec.panel)) return;
			}
			focusEl(this.menuBtn);
		}
		/** Where the menu of a panel opens: its tab, or the menu button when there is no header. */
		anchorOf(instance) {
			const tab = this.tabs.get(instance);
			return tab?.isConnected && !this.el.hasAttribute("data-tsl-noheader") ? tab : this.menuBtn;
		}
		focusTab(instance) {
			if (this.widgetHandle) {
				focusEl(this.widgetHandle);
				return;
			}
			const t = this.tabs.get(instance);
			if (!t) return;
			const list = t.parentElement;
			if (list) for (const x of list.querySelectorAll("[role=\"tab\"]")) x.tabIndex = x === t ? 0 : -1;
			focusEl(t);
			if (list) reveal(list, t);
		}
		/** F2: a text field over the tab, outside the tab list. */
		startRename(instance) {
			const v = this.v;
			const inst = v.dock.state.doc.instances[instance];
			const type = inst ? v.dock.type(inst.type) : void 0;
			const tab = this.tabs.get(instance);
			const widget = this.widgetHandle ? this.wName?.parentElement ?? null : null;
			if (!type?.rename || !tab && !widget) return false;
			if (v.lockedOut("panel.rename")) {
				v.announcer.say(v.messages.rejected("locked"));
				return true;
			}
			this.renaming?.remove();
			const input = v.doc.createElement("input");
			input.lang = v.lang;
			input.className = "tsl-rename";
			input.dataset.tsl = "rename";
			input.dir = "auto";
			const name = v.panelName(instance).text;
			input.value = name;
			input.setAttribute("aria-label", v.messages.renameField(name));
			const hr = this.header.getBoundingClientRect();
			const tr = (widget ?? tab).getBoundingClientRect();
			Object.assign(input.style, {
				position: "absolute",
				left: `${tr.left - hr.left}px`,
				top: `${tr.top - hr.top}px`,
				width: `${Math.max(tr.width, 80)}px`,
				height: `${tr.height}px`
			});
			let done = false;
			const finish = (commit) => {
				if (done) return;
				done = true;
				const value = input.value.trim();
				input.remove();
				this.renaming = null;
				if (commit && value !== name) v.act({
					type: "panel.rename",
					instance,
					title: value || null
				});
				v.focusTab(instance);
			};
			input.addEventListener("keydown", (e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					finish(true);
				} else if (e.key === "Escape") {
					e.preventDefault();
					e.stopPropagation();
					finish(false);
				}
			});
			input.addEventListener("blur", () => finish(true));
			this.header.append(input);
			this.renaming = input;
			input.focus();
			input.select();
			return true;
		}
		focusChip(tabGroup) {
			this.v.flush();
			focusEl(this.chipEls.get(tabGroup));
		}
		/** «Rename group…»: a text field over the chip. */
		renameTabGroup(tabGroup) {
			const v = this.v;
			const chip = this.chipEls.get(tabGroup);
			const tg = this.node?.tabGroups?.find((t) => t.id === tabGroup);
			if (!chip || !tg) return;
			this.renaming?.remove();
			const input = v.doc.createElement("input");
			input.lang = v.lang;
			input.className = "tsl-rename";
			input.dataset.tsl = "rename";
			input.dir = "auto";
			input.value = tg.name;
			input.setAttribute("aria-label", v.messages.menu.renameTabGroup());
			const hr = this.header.getBoundingClientRect();
			const cr = chip.getBoundingClientRect();
			Object.assign(input.style, {
				position: "absolute",
				left: `${cr.left - hr.left}px`,
				top: `${cr.top - hr.top}px`,
				width: `${Math.max(cr.width, 80)}px`,
				height: `${cr.height}px`
			});
			let done = false;
			const finish = (commit) => {
				if (done) return;
				done = true;
				const value = input.value.trim();
				input.remove();
				this.renaming = null;
				if (commit && value && value !== tg.name) v.act({
					type: "tabGroup.update",
					group: this.id,
					tabGroup,
					name: value
				});
				this.focusChip(tabGroup);
			};
			input.addEventListener("keydown", (e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					finish(true);
				} else if (e.key === "Escape") {
					e.preventDefault();
					e.stopPropagation();
					finish(false);
				}
			});
			input.addEventListener("blur", () => finish(true));
			this.header.append(input);
			this.renaming = input;
			input.focus();
			input.select();
		}
		renderEmpty() {
			const cleanup = paintEmpty(this.v, this.empty, this.id, !!this.emptyCleanup);
			if (cleanup) this.emptyCleanup = cleanup;
			return this.empty;
		}
		scheduleOverflow() {
			if (this.overflowCheck) return;
			this.overflowCheck = this.v.winOf(this.el).requestAnimationFrame(() => {
				this.overflowCheck = 0;
				this.checkOverflow();
			});
		}
		/**
		* The mobile bar: as many tabs as fit at 72 px each, and one slot more for
		* «More (N)»; the active one always shows, in the last slot if it is further
		* on. N counts the tabs left out and the panels in sheets or hidden
		* (`diseno-presentaciones.md`, 7, decisions 2 and 3).
		*/
		fitBar() {
			const v = this.v;
			const tabs = [...this.list.querySelectorAll("[role=\"tab\"]")];
			const outside = v.mobile.outsideCount();
			const width = this.header.clientWidth;
			const slots = Math.max(1, Math.floor(width / BAR_SLOT));
			const fit = tabs.length > slots || outside > 0 ? Math.max(1, slots - 1) : tabs.length;
			const act = tabs.findIndex((t) => t.getAttribute("aria-selected") === "true");
			const shown = new Set(tabs.slice(0, fit));
			if (act >= fit) {
				shown.delete(tabs[fit - 1]);
				shown.add(tabs[act]);
			}
			this.overflowed = [];
			for (const t of tabs) {
				t.hidden = !shown.has(t);
				if (t.hidden) this.overflowed.push(t.dataset.tslInstance);
			}
			if (!tabs.some((t) => !t.hidden && t.tabIndex === 0)) {
				const sel = tabs.find((t) => !t.hidden && t.getAttribute("aria-selected") === "true") ?? tabs.find((t) => !t.hidden);
				if (sel) sel.tabIndex = 0;
			}
			for (const t of tabs) if (t.hidden) t.tabIndex = -1;
			const n = this.overflowed.length + outside;
			this.more.hidden = n === 0;
			let icon = this.more.querySelector(":scope > .tsl-more-icon");
			let text = this.more.querySelector(":scope > .tsl-more-text");
			if (!icon || !text) {
				icon = v.doc.createElement("span");
				icon.className = "tsl-more-icon";
				text = v.doc.createElement("span");
				text.className = "tsl-more-text";
				this.more.replaceChildren(icon, text);
			}
			v.icon(icon, "more", "");
			setText(text, v.messages.mobile.more(n, v.lang));
			this.more.setAttribute("aria-haspopup", "dialog");
			this.more.dataset.tslTip = v.messages.mobile.allPanels();
			this.more.setAttribute("aria-description", v.messages.mobile.allPanels());
		}
		/** Tabs of the mobile bar left out for lack of room. */
		overflowed = [];
		/** Put the app's header actions in another row (the mobile top bar, a sheet's title row), for this render (hueco 28). */
		placeActions(slot) {
			this.actionsSlot = slot;
			if (this.actions.parentElement !== slot) slot.append(this.actions);
		}
		/** After the pass: actions nobody claimed go back to the header. */
		settleActions() {
			if (!this.actionsSlot && this.actions.parentElement !== this.header) this.header.insertBefore(this.actions, this.winEnd);
			this.actionsSlot = null;
		}
		actionsSlot = null;
		checkOverflow() {
			if (this.el.hasAttribute("data-tsl-bar")) {
				this.fitBar();
				return;
			}
			this.more.setAttribute("aria-haspopup", "listbox");
			if (this.more.querySelector(":scope > .tsl-more-text")) this.more.replaceChildren();
			const mode = this.el.dataset.overflow;
			const vertical = this.list.getAttribute("aria-orientation") === "vertical";
			const single = this.el.hasAttribute("data-tsl-single");
			const over = single ? this.visible.length > 1 : mode !== "wrap" && (vertical ? this.list.scrollHeight > this.list.clientHeight + 1 : this.list.scrollWidth > this.list.clientWidth + 1);
			this.more.hidden = !over;
			const focusedTab = this.list.querySelector("[role=\"tab\"][tabindex=\"0\"]");
			if (focusedTab) reveal(this.list, focusedTab);
			if (over) {
				const box = this.list.getBoundingClientRect();
				const n = single ? this.visible.length - 1 : [...this.list.querySelectorAll("[role=\"tab\"]")].filter((t) => {
					const r = t.getBoundingClientRect();
					if (t.hidden || r.width === 0 && r.height === 0) return false;
					return vertical ? r.top < box.top - 1 || r.bottom > box.bottom + 1 : r.left < box.left - 1 || r.right > box.right + 1;
				}).length;
				setText(this.more, this.v.messages.more(n));
				this.more.dataset.tslTip = this.v.messages.searchPanels();
				this.more.setAttribute("aria-description", this.v.messages.searchPanels());
			}
		}
		/** Side words for the header position menu. */
		headerDirection(pos) {
			const [axis, side] = pos.split("-");
			return directionOf(axis, side, this.v.rtl());
		}
		visibleInstances() {
			return this.visible.map((p) => p.instance);
		}
		dispose() {
			this.dragCleanup();
			this.ro.disconnect();
			if (this.overflowCheck) this.v.winOf(this.el).cancelAnimationFrame(this.overflowCheck);
			this.emptyCleanup?.();
			this.actionsCleanup?.();
			for (const c of this.wCleanups) c();
			this.renaming?.remove();
		}
	};
	/** Scroll only the tab list so the tab is whole; `scrollIntoView` would also scroll the dock's hidden overflow. */
	function reveal(list, tab) {
		const l = list.getBoundingClientRect();
		const t = tab.getBoundingClientRect();
		if (list.getAttribute("aria-orientation") === "vertical") {
			if (t.top < l.top) list.scrollTop -= l.top - t.top;
			else if (t.bottom > l.bottom) list.scrollTop += t.bottom - l.bottom;
			return;
		}
		if (t.left < l.left) list.scrollLeft -= l.left - t.left;
		else if (t.right > l.right) list.scrollLeft += t.right - l.right;
	}
	// ../dom/dist/views/stack.js
	/**
	* A stack of panels shown one under another, with the APG accordion pattern
	* (`diseno-presentaciones.md`, 2): each header is a heading holding a button
	* with `aria-expanded`; Enter or Space toggles, arrows, Home and End move
	* between headers. A panel whose type never collapses has a plain header.
	* Collapsed is hidden: its content is created the first time it opens and
	* stays mounted.
	*/
	let uid$5 = 0;
	var StackView = class {
		el;
		entries = /* @__PURE__ */ new Map();
		renaming = null;
		order = [];
		v;
		id;
		constructor(v, id) {
			this.v = v;
			this.id = id;
			this.el = v.make("div", "tsl-stack", id);
			this.el.dataset.tsl = "stack";
		}
		/** Never collapses: its type says `size.collapse: false`. */
		fixedOpen(instance) {
			const inst = this.v.dock.state.doc.instances[instance];
			return (inst ? this.v.dock.type(inst.type) : void 0)?.size?.collapse === false;
		}
		/**
		* Level of its headings: the one the app chose at mount (`stackHeadingLevel`),
		* as in the design canvas, and one more for each accordion it is inside of
		* (`diseno-presentaciones.md`, 10, hueco 5).
		*/
		headingLevel(l) {
			const around = hostChain(l, this.id).filter((h) => holderOf(l, h)?.kind === "stack").length;
			return Math.min(6, Math.max(1, Math.round(this.v.options.stackHeadingLevel ?? 3)) + around);
		}
		/** Another level, as it went into a nested dock or out of it: a new heading around the same button. */
		relevel(e, level) {
			if (e.head.tagName === `H${level}`) return;
			const a = e.head.ownerDocument.activeElement;
			const focus = a && e.head.contains(a) ? a : null;
			const head = e.head.ownerDocument.createElement(`h${level}`);
			head.className = e.head.className;
			head.append(...e.head.childNodes);
			e.head.replaceWith(head);
			e.head = head;
			focusEl(focus);
		}
		update(node, l, s, covered, placed, concealed = false) {
			const v = this.v;
			this.el.toggleAttribute("inert", covered);
			const level = this.headingLevel(l);
			const through = node.children.some((c) => isPassage(s, l.nodes[c]?.instance ?? ""));
			this.el.toggleAttribute("data-tsl-passage", through);
			const els = [];
			const order = [];
			node.children.forEach((c, i) => {
				const p = l.nodes[c];
				if (p?.kind !== "panel" || p.hidden || !v.isKnown(p.instance)) return;
				const e = this.entry(p, level);
				e.node = p.id;
				this.relevel(e, level);
				const passage = through && isPassage(s, p.instance);
				e.el.toggleAttribute("data-tsl-passage", passage);
				order.push(p.instance);
				const rec = v.hosts.get(p.instance);
				placed.add(p.instance);
				const fixed = this.fixedOpen(p.instance);
				const open = fixed || node.expanded[i] !== false;
				const name = v.panelName(p.instance);
				e.head.lang = v.lang;
				setText(e.name, name.text);
				if (name.lang) e.name.lang = name.lang;
				else e.name.removeAttribute("lang");
				const notes = [];
				if (rec.deco.modified) notes.push(v.messages.modified());
				if (rec.deco.warning) notes.push(rec.deco.warning);
				if (rec.failure) notes.push(v.messages.failure.title(name.text));
				setText(e.extra, notes.length ? `, ${notes.join(", ")}` : "");
				e.el.toggleAttribute("data-tsl-warning", !!rec.deco.warning || !!rec.failure);
				e.el.toggleAttribute("data-tsl-modified", !!rec.deco.modified);
				e.el.toggleAttribute("data-tsl-expanded", open);
				e.el.toggleAttribute("data-tsl-fixed", fixed);
				e.toggle.hidden = fixed;
				e.title.hidden = !fixed;
				const holder = fixed ? e.title : e.toggle;
				if (e.name.parentElement !== holder) holder.append(e.name, e.extra);
				e.toggle.setAttribute("aria-expanded", String(open));
				e.toggle.setAttribute("aria-controls", rec.panel.id);
				e.toggle.dataset.tslTip = name.text;
				e.toggle.dataset.tslTipCut = "";
				const label = v.messages.tabMenu(name.text);
				e.menuBtn.setAttribute("aria-label", label);
				e.menuBtn.dataset.tslTip = label;
				rec.panel.setAttribute("role", "group");
				rec.panel.setAttribute("aria-labelledby", (fixed ? e.title : e.toggle).id);
				if (!open && rec.panel.contains(rec.panel.ownerDocument.activeElement)) focusEl(e.toggle);
				rec.panel.classList.toggle("tsl-inactive", !open);
				rec.panel.toggleAttribute("inert", !open);
				v.hosts.setShown(rec, open && !covered && !concealed && (!through || passage));
				if (open) v.tabpanelFocusable(rec);
				v.setChildren(e.el, [e.head.parentElement, rec.panel], true);
				els.push(e.el);
			});
			for (const [inst, e] of this.entries) if (!order.includes(inst)) {
				e.cleanup?.();
				e.el.remove();
				this.entries.delete(inst);
			}
			this.order = order;
			v.setChildren(this.el, els, false);
		}
		entry(p, level) {
			const found = this.entries.get(p.instance);
			if (found) return found;
			const v = this.v;
			const doc = v.doc;
			const instance = p.instance;
			const el = doc.createElement("div");
			el.className = "tsl-entry";
			el.dataset.tsl = "entry";
			el.dataset.tslInstance = instance;
			const bar = doc.createElement("div");
			bar.className = "tsl-entry-bar";
			bar.dataset.tsl = "entry-bar";
			const head = doc.createElement(`h${level}`);
			head.className = "tsl-entry-head";
			const toggle = doc.createElement("button");
			toggle.type = "button";
			toggle.className = "tsl-entry-toggle";
			toggle.id = `tsl-entry-${++uid$5}`;
			toggle.dataset.tsl = "entry-toggle";
			toggle.dataset.tslControl = "";
			toggle.dataset.tslInstance = instance;
			const chevron = doc.createElement("span");
			chevron.className = "tsl-chevron";
			v.icon(chevron, "chevron", "›");
			toggle.append(chevron);
			const title = doc.createElement("span");
			title.className = "tsl-entry-title";
			title.id = `tsl-entry-${++uid$5}`;
			title.dataset.tsl = "entry-title";
			const name = doc.createElement("span");
			name.className = "tsl-name";
			name.id = `tsl-entry-${++uid$5}`;
			name.dir = "auto";
			const extra = doc.createElement("span");
			extra.className = "tsl-extra tsl-visually-hidden";
			head.append(toggle, title);
			const actions = doc.createElement("div");
			actions.className = "tsl-actions";
			actions.dataset.tsl = "actions";
			const menuBtn = doc.createElement("button");
			menuBtn.type = "button";
			menuBtn.className = "tsl-entry-menu";
			menuBtn.dataset.tsl = "entry-menu";
			menuBtn.dataset.tslControl = "";
			menuBtn.setAttribute("aria-haspopup", "menu");
			menuBtn.setAttribute("aria-expanded", "false");
			v.icon(menuBtn, "groupMenu", "⋯");
			bar.append(head, actions, menuBtn);
			el.append(bar);
			toggle.addEventListener("click", () => this.toggle(instance));
			toggle.addEventListener("keydown", (e) => this.onKey(e, instance));
			menuBtn.addEventListener("click", () => v.menuBuilders.openEntry(menuBtn, instance));
			bar.addEventListener("contextmenu", (e) => {
				if (e.target.closest(".tsl-actions")) return;
				e.preventDefault();
				if (v.menus.isOpen) return;
				const at = e.button === 2 || e.clientX || e.clientY ? {
					x: e.clientX,
					y: e.clientY
				} : void 0;
				v.menuBuilders.openEntry(this.header(instance), instance, at);
			});
			const e = {
				el,
				head,
				toggle,
				title,
				name,
				extra,
				actions,
				menuBtn,
				cleanup: v.fillSlot(v.options.entryActions, instance, actions),
				node: p.id
			};
			this.entries.set(instance, e);
			return e;
		}
		/** Expand or collapse a panel. */
		toggle(instance) {
			const e = this.entries.get(instance);
			if (!e || this.fixedOpen(instance)) return;
			const open = e.toggle.getAttribute("aria-expanded") === "true";
			this.v.act({
				type: open ? "size.collapse" : "size.expand",
				node: e.node
			});
		}
		/** Arrows, Home and End between the headers (APG accordion); Shift F10 and the menu key open its menu. */
		onKey(e, instance) {
			const heads = this.order.map((i) => this.entries.get(i)?.toggle).filter((b) => !!b && !b.hidden);
			const at = heads.findIndex((b) => b.dataset.tslInstance === instance);
			let to;
			if (e.key === "ArrowDown") to = heads[(at + 1) % heads.length];
			else if (e.key === "ArrowUp") to = heads[(at - 1 + heads.length) % heads.length];
			else if (e.key === "Home") to = heads[0];
			else if (e.key === "End") to = heads[heads.length - 1];
			else if (e.key === "F10" && e.shiftKey || e.key === "ContextMenu") {
				e.preventDefault();
				e.stopPropagation();
				this.v.menuBuilders.openEntry(e.currentTarget, instance);
				return;
			} else return;
			e.preventDefault();
			e.stopPropagation();
			focusEl(to ?? null);
		}
		/** The focusable header of a panel: its toggle, or its menu button when it never collapses. */
		header(instance) {
			const e = this.entries.get(instance);
			if (!e) return this.el;
			return e.toggle.hidden ? e.menuBtn : e.toggle;
		}
		focusHeader(instance) {
			return focusEl(this.header(instance));
		}
		/** Instances shown, in order. */
		instances() {
			return this.order;
		}
		/** Open panels, in order: F6 stops at each (`diseno-presentaciones.md`, 2). */
		openInstances() {
			return this.order.filter((i) => this.entries.get(i)?.el.hasAttribute("data-tsl-expanded"));
		}
		/** F2: a text field over the name, outside the heading. */
		startRename(instance) {
			const v = this.v;
			const inst = v.dock.state.doc.instances[instance];
			const type = inst ? v.dock.type(inst.type) : void 0;
			const e = this.entries.get(instance);
			if (!type?.rename || !e) return false;
			if (v.lockedOut("panel.rename")) {
				v.announcer.say(v.messages.rejected("locked"));
				return true;
			}
			this.renaming?.remove();
			const input = v.doc.createElement("input");
			input.lang = v.lang;
			input.className = "tsl-rename";
			input.dataset.tsl = "rename";
			input.dir = "auto";
			const name = v.panelName(instance).text;
			input.value = name;
			input.setAttribute("aria-label", v.messages.renameField(name));
			let done = false;
			const finish = (commit) => {
				if (done) return;
				done = true;
				const value = input.value.trim();
				input.remove();
				this.renaming = null;
				if (commit && value !== name) v.act({
					type: "panel.rename",
					instance,
					title: value || null
				});
				v.flush();
				this.focusHeader(instance);
			};
			input.addEventListener("keydown", (ev) => {
				if (ev.key === "Enter") {
					ev.preventDefault();
					finish(true);
				} else if (ev.key === "Escape") {
					ev.preventDefault();
					ev.stopPropagation();
					finish(false);
				}
			});
			input.addEventListener("blur", () => finish(true));
			e.head.parentElement.append(input);
			this.renaming = input;
			input.focus();
			input.select();
			return true;
		}
		/** May the user close or hide it from here. */
		closable(instance) {
			const inst = this.v.dock.state.doc.instances[instance];
			return allows(inst ? this.v.dock.type(inst.type) : void 0, "close");
		}
		dispose() {
			for (const e of this.entries.values()) e.cleanup?.();
			this.entries.clear();
		}
	};
	// ../dom/dist/views/separator-drag.js
	const pos = (e, axis) => axis === "inline" ? e.clientX : e.clientY;
	function separatorDrag(v, el, where) {
		let d = null;
		let n = 0;
		const resizeTo = (p, want, merge) => {
			v.flush();
			const c = cutOf(v, p.where);
			if (!c) return;
			const diff = Math.round(want - c.measure());
			if (!diff) return;
			if (c.folded && want <= c.min / 2) return;
			v.dock.dispatch(c.command(diff > 0 ? "size.grow" : "size.shrink", Math.abs(diff)), merge ? {
				merge,
				gesture: true
			} : { gesture: true });
		};
		const placeLine = (p, at) => {
			if (!p.line) return;
			const c = v.surfaceOf(el).container.getBoundingClientRect();
			const x = Math.min(p.max, Math.max(p.min, at));
			if (p.axis === "inline") p.line.style.left = `${x - c.left}px`;
			else p.line.style.top = `${x - c.top}px`;
		};
		const begin = (e, c, live) => {
			const { axis } = c;
			const box = v.nodeEl(c.box)?.getBoundingClientRect();
			let line = null;
			if (!live) {
				line = v.layer("tsl-resize-line", el);
				line.dataset.axis = axis;
				const r = "split" in c.where ? el.getBoundingClientRect() : box ?? el.getBoundingClientRect();
				const o = v.surfaceOf(el).container.getBoundingClientRect();
				Object.assign(line.style, axis === "inline" ? {
					top: `${r.top - o.top}px`,
					height: `${r.height}px`
				} : {
					left: `${r.left - o.left}px`,
					width: `${r.width}px`
				});
			}
			const part = {
				where: c.where,
				axis,
				sign: axis === "inline" && v.rtl() ? -1 : 1,
				origin: pos(e, axis),
				from: c.measure(),
				folded: c.folded,
				line,
				min: box ? axis === "inline" ? box.left : box.top : -1e400,
				max: box ? axis === "inline" ? box.right : box.bottom : 1e400,
				last: pos(e, axis)
			};
			placeLine(part, part.origin);
			return part;
		};
		const wanted = (p) => p.from + (p.last - p.origin) * p.sign;
		return gesture(el, {
			start(e) {
				v.flush();
				const cuts = where().flatMap((w) => cutOf(v, w) ?? []);
				if (!cuts.length) return false;
				if (v.lockedOut("size.grow")) {
					v.announcer.say(v.messages.rejected("locked"));
					return false;
				}
				const live = v.dock.prefs().resize !== "release";
				v.dragging(true);
				v.dock.history.seal();
				d = {
					parts: cuts.map((c) => begin(e, c, live)),
					live,
					key: `sep-drag:${cuts.map((c) => c.key).join("+")}:${++n}`,
					nodes: v.layout().nodes,
					frame: 0
				};
				return true;
			},
			move(e) {
				if (!d) return;
				for (const p of d.parts) p.last = pos(e, p.axis);
				if (!d.live) {
					for (const p of d.parts) placeLine(p, p.last);
					return;
				}
				if (d.frame) return;
				d.frame = v.winOf(el).requestAnimationFrame(() => {
					if (!d) return;
					d.frame = 0;
					for (const p of d.parts) resizeTo(p, wanted(p), d.key);
				});
			},
			end(_e, cancelled) {
				const x = d;
				if (!x) return;
				d = null;
				if (x.frame) v.winOf(el).cancelAnimationFrame(x.frame);
				for (const p of x.parts) p.line?.remove();
				v.dragging(false);
				if (!x.live) {
					if (!cancelled) for (const p of x.parts) resizeTo(p, wanted(p), x.parts.length > 1 ? x.key : void 0);
				} else if (!cancelled) for (const p of x.parts) resizeTo(p, wanted(p), x.key);
				else if ("mosaic" in x.parts[0].where) {
					v.dock.history.seal();
					if (JSON.stringify(v.layout().nodes) !== JSON.stringify(x.nodes)) v.dock.dispatch({ type: "history.undo" });
				} else for (const p of x.parts) {
					const c = cutOf(v, p.where);
					if (c && p.folded) v.dock.dispatch(c.command("size.collapse"), {
						merge: x.key,
						gesture: true
					});
					else resizeTo(p, p.from, x.key);
				}
				v.dock.history.seal();
			}
		}, { immediate: true });
	}
	// ../dom/dist/views/separator.js
	const states = /* @__PURE__ */ new WeakMap();
	/** The separator an element is, or whose menu button it is, as painted last. */
	function separatorAt(el) {
		const sep = buttons.get(el)?.sep ?? el;
		return states.get(sep);
	}
	/** An element's id, made from its node when it has none. */
	function idOf(el) {
		if (!el.id) el.id = `tsl-node-${(el.dataset.tslNode ?? "").replace(/[^\w-]/g, "_")}`;
		return el.id;
	}
	function paintSeparator(v, el, where, t) {
		const first = !states.has(el);
		states.set(el, {
			where,
			node: t.node
		});
		if (first) setup(v, el);
		el.setAttribute("role", "slider");
		el.tabIndex = 0;
		el.dataset.tsl = "separator";
		el.dataset.axis = t.axis;
		el.lang = v.lang;
		el.dataset.tslControl = "";
		el.setAttribute("aria-orientation", t.axis === "inline" ? "horizontal" : "vertical");
		el.setAttribute("aria-valuemin", "0");
		el.setAttribute("aria-valuemax", "100");
		el.setAttribute("aria-valuenow", String(Math.round(t.share * 100)));
		el.setAttribute("aria-valuetext", t.value);
		el.setAttribute("aria-label", t.label);
		const ids = t.controls.flatMap((c) => c ? [idOf(c)] : []);
		if (ids.length) el.setAttribute("aria-controls", ids.join(" "));
		else el.removeAttribute("aria-controls");
		if (!v.lockedOut("size.grow")) el.removeAttribute("aria-disabled");
		else el.setAttribute("aria-disabled", "true");
	}
	/**
	* `index - 1` is the child before the separator; `endIndex` the child after,
	* the same as `index` unless children with nothing to show lie between.
	*/
	function renderSeparator(v, el, n, index, px, endIndex = index) {
		const start = n.children[index - 1];
		const total = px.reduce((a, b) => a + b, 0);
		const share = total > 0 ? (px[index - 1] ?? 0) / total : 0;
		const name = v.nodeName(start);
		paintSeparator(v, el, {
			split: n.id,
			index
		}, {
			axis: n.axis,
			node: start,
			share,
			label: v.messages.separatorLabel(name, v.nodeName(n.children[endIndex])),
			value: v.messages.separatorValue(name, v.messages.percent(share, v.lang)),
			controls: [v.nodeEl(start)]
		});
	}
	/**
	* The menu button that shows while its separator has focus (`spec-dom.md`, 3),
	* a sibling because a separator's children are presentational. It sits over
	* the line; Tab from the separator reaches it. `along`: the part of the line
	* it stands in the middle of; the whole line without it.
	*/
	function paintSeparatorButton(v, btn, sep, where, axis, label, along = null) {
		const b = btn;
		if (!b.type || b.type !== "button") b.type = "button";
		b.dataset.tsl = "separator-menu";
		b.lang = v.lang;
		b.dataset.tslControl = "";
		b.setAttribute("aria-haspopup", "menu");
		if (!b.hasAttribute("aria-expanded")) b.setAttribute("aria-expanded", "false");
		b.setAttribute("aria-label", label);
		b.dataset.tslTip = label;
		v.icon(b, "separatorMenu", "⋯");
		b.dataset.axis = axis;
		const was = buttons.get(b);
		if (was && b.hasAttribute("data-tsl-shown")) queueMicrotask(was.place);
		if (was) buttons.set(b, {
			...was,
			sep,
			where,
			along
		});
		else {
			const place = () => {
				const part = buttons.get(b)?.along;
				if (b.dataset.axis === "inline") {
					b.style.left = `${sep.offsetLeft + sep.offsetWidth / 2}px`;
					b.style.top = part ? `${part.offsetTop + part.offsetHeight / 2}px` : "";
				} else {
					b.style.top = `${sep.offsetTop + sep.offsetHeight / 2}px`;
					b.style.left = part ? `${part.offsetLeft + part.offsetWidth / 2}px` : "";
				}
			};
			buttons.set(b, {
				sep,
				where,
				along,
				place
			});
			const show = () => {
				place();
				b.toggleAttribute("data-tsl-shown", true);
			};
			const leave = (e) => {
				const to = e.relatedTarget;
				if (to !== sep && to !== b) b.removeAttribute("data-tsl-shown");
			};
			sep.addEventListener("focus", show);
			b.addEventListener("focus", show);
			sep.addEventListener("focusout", leave);
			b.addEventListener("focusout", leave);
			b.addEventListener("mousedown", (e) => {
				if (e.button !== 0) return;
				e.preventDefault();
				focusEl(b);
			});
			b.addEventListener("click", () => {
				const s = buttons.get(b);
				if (s) v.menuBuilders.openSeparator(b, s.where);
			});
		}
	}
	function renderSeparatorButton(v, btn, sep, n, index, endIndex = index) {
		const label = v.messages.separatorMenu(v.nodeName(n.children[index - 1]), v.nodeName(n.children[endIndex]));
		paintSeparatorButton(v, btn, sep, {
			split: n.id,
			index
		}, n.axis, label);
	}
	const buttons = /* @__PURE__ */ new WeakMap();
	function setup(v, el) {
		const cut = () => {
			const s = states.get(el);
			return s && cutOf(v, s.where);
		};
		el.addEventListener("keydown", (e) => {
			const c = cut();
			if (!c) return;
			const merge = `sep:${c.key}`;
			const step = separatorStep(c, e.shiftKey);
			const rtl = v.rtl();
			const grow = c.axis === "inline" ? rtl ? "ArrowLeft" : "ArrowRight" : "ArrowDown";
			const shrink = c.axis === "inline" ? rtl ? "ArrowRight" : "ArrowLeft" : "ArrowUp";
			let handled = true;
			if (e.key === grow) v.act(c.command("size.grow", step), { merge });
			else if (e.key === shrink) v.act(c.command("size.shrink", step), { merge });
			else if (e.key === "Home") v.act(c.command("size.shrink", c.basis || 1e6), { merge });
			else if (e.key === "End") v.act(c.command("size.grow", c.basis || 1e6), { merge });
			else if (e.key === "Enter") v.act(c.command(c.folded ? "size.expand" : "size.collapse"));
			else if (e.key === "F10" && e.shiftKey || e.key === "ContextMenu") v.menuBuilders.openSeparator(el, c.where);
			else handled = false;
			if (handled) {
				e.preventDefault();
				e.stopPropagation();
			}
		});
		el.addEventListener("focusout", () => v.dock.history.seal());
		separatorDrag(v, el, () => {
			const s = states.get(el);
			return s ? [s.where] : [];
		});
		el.addEventListener("dblclick", () => {
			const c = cut();
			if (c) v.act(c.command("size.reset"));
		});
		el.addEventListener("contextmenu", (e) => {
			e.preventDefault();
			const s = states.get(el);
			if (s && !v.menus.isOpen) v.menuBuilders.openSeparator(el, s.where, {
				x: e.clientX,
				y: e.clientY
			});
		});
	}
	// ../dom/dist/views/strip.js
	const actions = /* @__PURE__ */ new WeakMap();
	/**
	* Write a text of the dock made with names of the app, each name in its own
	* `<span dir="auto" lang>` (WCAG 3.1.2): the message function gets marks in
	* place of the names, which are then replaced. Returns the whole text.
	*
	* `cut`: a text that may not fit. Each name and each run of the message is a
	* part of its own, cut at its own end, so a name whose direction is not the
	* line's keeps its start in sight, and words after a name stay. Parts are
	* boxes, and boxes put spaces in an accessible name: with `said`, the parts
	* are hidden from readers and a copy out of sight gives the name.
	*/
	function writeNames(el, label, say, cut) {
		const whole = say(label.names.map((n) => n.text), label.more);
		const sig = JSON.stringify([
			whole,
			label.names.map((n) => n.lang),
			cut?.said ?? null
		]);
		if (el.dataset.tslNames === sig) return whole;
		el.dataset.tslNames = sig;
		const doc = el.ownerDocument;
		const marks = label.names.map((_, i) => String.fromCharCode(57344 + i));
		const pattern = say(marks, label.more);
		const write = (part) => {
			const nodes = [];
			let run = "";
			const flush = () => {
				if (run) {
					if (part) {
						const span = doc.createElement("span");
						span.textContent = run;
						nodes.push(span);
					} else nodes.push(doc.createTextNode(run));
				}
				run = "";
			};
			for (const ch of pattern) {
				const name = label.names[marks.indexOf(ch)];
				if (!name) {
					run += ch;
					continue;
				}
				flush();
				const span = doc.createElement("span");
				span.dir = "auto";
				if (name.lang) span.lang = name.lang;
				span.textContent = name.text;
				nodes.push(span);
			}
			flush();
			if (part) for (const n of nodes) {
				const s = n;
				s.classList.add("tsl-part");
				if (cut?.said) s.setAttribute("aria-hidden", "true");
			}
			return nodes;
		};
		if (!cut) {
			el.classList.remove("tsl-names");
			el.replaceChildren(...write(false));
			return whole;
		}
		el.classList.add("tsl-names");
		const nodes = write(true);
		if (cut.said) {
			const copy = doc.createElement("span");
			copy.className = "tsl-visually-hidden";
			copy.append(...write(false));
			nodes.push(copy);
		}
		el.replaceChildren(...nodes);
		return whole;
	}
	function renderStrip(p, spec) {
		const { v, r } = p;
		p.seen.add(spec.key);
		const b = r.el(spec.key, () => {
			const btn = r.make("button", "tsl-strip", spec.key);
			btn.type = "button";
			btn.dataset.tsl = "strip";
			btn.dataset.tslControl = "";
			const label = v.doc.createElement("span");
			label.className = "tsl-strip-name";
			btn.append(label);
			btn.addEventListener("click", () => actions.get(btn)?.());
			return btn;
		});
		actions.set(b, spec.expand);
		b.dataset.axis = spec.axis;
		b.lang = v.lang;
		const label = b.querySelector(".tsl-strip-name");
		b.dataset.tslTip = writeNames(label, spec.label, (names, more) => names.length ? v.messages.groupLabel(names, more) : spec.fallback, { said: true });
		b.dataset.tslTipCut = "";
		b.setAttribute("aria-expanded", "false");
		const ids = [];
		const hides = [];
		for (const node of spec.nodes) {
			const el = v.nodeEl(node);
			if (!el) continue;
			if (!el.id) el.id = `tsl-node-${node.replace(/[^\w-]/g, "_")}`;
			ids.push(el.id);
			hides.push(el);
		}
		if (ids.length) b.setAttribute("aria-controls", ids.join(" "));
		else b.removeAttribute("aria-controls");
		v.folds.set(spec.key, {
			el: b,
			hides
		});
		return b;
	}
	/** Focus that was inside what has just collapsed goes to its strip (WCAG 2.4.11). */
	function keepFocusOut(folds) {
		for (const f of folds.values()) {
			const a = f.el.ownerDocument.activeElement;
			if (a && f.hides.some((h) => h.contains(a))) focusEl(f.el);
		}
	}
	// ../dom/dist/render/tree.js
	/**
	* Paint the layout tree of the roots this renderer knows (the main root) with
	* sizes computed from the top by the core (`diseno-dom.md`, 3). Each node goes
	* through the renderer of the root's presentation, which uses the built-in
	* views here (`render/renderers.ts`). Nodes no view paints get a named
	* placeholder.
	*/
	/** A group hidden in an edge: painted in its peek, not in the edge's docked tree. */
	function hiddenInEdge(l, id) {
		const n = l.nodes[id];
		if (n?.kind !== "tabs" || !n.autoHide) return false;
		const r = l.nodes[rootOf(l, id) ?? ""];
		return r?.kind === "root" && r.place.type === "edge";
	}
	/** Paint a node through the presentation's renderer. */
	function renderNode(p, id) {
		const ctx = {
			layout: p.l,
			state: p.s,
			messages: p.v.messages,
			node: (n) => builtin(p, n),
			region: (el, name) => {
				if (name === null) return;
				el.setAttribute("role", "region");
				el.setAttribute("aria-labelledby", p.v.regionLabel(el.dataset.tslNode ?? id, name));
				el.dataset.tslRegion = "";
				p.regions.add(el);
			}
		};
		const root = p.l.nodes[rootOf(p.l, id) ?? ""];
		return (root?.kind === "root" && root.place.type === "nested" ? p.v.rendererOf(root.presentation) : p.renderer).paint(ctx, id);
	}
	/** Painted: it holds a panel the user sees, or it is the documents stack, which shows its empty state. */
	function shownNode(v, l, id) {
		const n = l.nodes[id];
		if (!n) return false;
		if (n.kind === "panel") return !n.hidden && v.isKnown(n.instance);
		if (n.kind === "tabs" && n.role === "documents") return true;
		if (hiddenInEdge(l, id)) return false;
		return "children" in n && n.children.some((c) => shownNode(v, l, c));
	}
	/** Cleanups of the app's own empty state in a root. */
	const emptyCleanups = /* @__PURE__ */ new WeakMap();
	function dockEmpty(p, key, root) {
		const { v, r } = p;
		p.seen.add(key);
		const el = r.el(key, () => {
			const e = v.doc.createElement("div");
			e.className = "tsl-empty tsl-dock-empty";
			e.dataset.tsl = "dock-empty";
			e.setAttribute("role", "group");
			e.tabIndex = 0;
			return e;
		});
		const cleanup = paintEmpty(v, el, root, emptyCleanups.has(el));
		if (cleanup) emptyCleanups.set(el, () => {
			emptyCleanups.delete(el);
			cleanup();
		});
		return el;
	}
	function builtin(p, id) {
		const { v, r, l, s } = p;
		const n = l.nodes[id];
		p.seen.add(id);
		switch (n.kind) {
			case "root": {
				const el = r.el(id, () => r.make("div", "tsl-root", id));
				el.toggleAttribute("data-tsl-maximized", coverOf(s, n.id) !== void 0);
				const kids = n.children.map((c) => renderNode(p, c));
				const nothing = (mainRoot(l)?.id === n.id || n.place.type === "window" || n.place.type === "nested") && !n.children.some((c) => shownNode(v, l, c));
				el.toggleAttribute("data-tsl-empty", nothing);
				const key = `${id}:empty`;
				if (nothing) kids.push(dockEmpty(p, key, id));
				else emptyCleanups.get(r.get(key))?.();
				r.setChildren(el, kids);
				return el;
			}
			case "split": return renderSplit(p, n);
			case "tabs": {
				let g = v.groups.get(id);
				if (!g) {
					g = new GroupView(v, id);
					v.groups.set(id, g);
					r.set(id, g.el);
				}
				g.update(n, l, s, isCovered(s, id), coverOf(s, rootOf(l, id) ?? "") === id, p.placed, p.concealed.has(id) || v.dock.foldedAt(id) !== null);
				return g.el;
			}
			case "stack": {
				let st = v.stacks.get(id);
				if (!st) {
					st = new StackView(v, id);
					v.stacks.set(id, st);
					r.set(id, st.el);
				}
				st.update(n, l, s, isCovered(s, id), p.placed, p.concealed.has(id) || v.dock.foldedAt(id) !== null);
				return st.el;
			}
			case "grid": return v.board.paint(p, n);
			case "mosaic": return v.mosaics.paint(p, n);
			default: return r.el(id, () => r.make("div", "tsl-unsupported", id));
		}
	}
	/**
	* A split. A child with nothing to show (an empty zone, a stack of hidden
	* panels) takes no space and has no separator. A child collapsed by command
	* leaves a strip that expands it: vertical across an inline split, a bar with
	* its name across a block split (`diseno-presentaciones.md`, 2).
	*/
	function renderSplit(p, n) {
		const { v, r, l } = p;
		const el = r.el(n.id, () => r.make("div", "tsl-split", n.id));
		el.dataset.axis = n.axis;
		el.toggleAttribute("data-tsl-still", coverOf(p.s, rootOf(l, n.id) ?? "") !== void 0);
		const px = p.sizes.get(n.id) ?? n.sizes;
		const list = [];
		let prev = -1;
		n.children.forEach((c, i) => {
			if (hiddenInEdge(l, c)) return;
			const child = renderNode(p, c);
			const shown = shownNode(v, l, c);
			child.toggleAttribute("data-tsl-gone", !shown);
			if (!shown) {
				child.style.flex = "0 0 0px";
				child.removeAttribute("data-tsl-collapsed");
				list.push(child);
				return;
			}
			if (prev >= 0) {
				const key = `${n.id}|${i}`;
				p.seen.add(key);
				const sep = r.el(key, () => r.make("div", "tsl-separator", key));
				renderSeparator(v, sep, n, prev + 1, px, i);
				const menuKey = `${key}|menu`;
				p.seen.add(menuKey);
				const btn = r.el(menuKey, () => r.make("button", "tsl-sep-menu", menuKey));
				renderSeparatorButton(v, btn, sep, n, prev + 1, i);
				list.push(sep, btn);
			}
			prev = i;
			const size = px[i] ?? 0;
			child.style.flex = `${size} 1 0px`;
			child.toggleAttribute("data-tsl-collapsed", size <= 0);
			if (foldedIn(n, i)) list.push(renderStrip(p, {
				key: `${c}|strip`,
				axis: n.axis,
				label: v.nodeNames(c),
				fallback: v.nodeName(c),
				nodes: [c],
				expand: () => {
					if (v.act({
						type: "size.expand",
						node: c
					}).status === "applied") v.focusNode(c);
				}
			}));
			list.push(child);
		});
		r.setChildren(el, list);
		return el;
	}
	// ../dom/dist/views/mosaic.js
	/**
	* The mosaic, «Grid» for the user (`diseno-presentaciones.md`, 9): groups in
	* columns and rows common to all, on a CSS grid whose tracks alternate with
	* the lines of the separators. The core says how many columns, where each
	* group goes and how large everything is; here it is painted, with a separator
	* per cut, a cross where two meet and a strip for what is collapsed. A change
	* of columns moves no group in the DOM, only its cell.
	*/
	const kindOf = (axis) => axis === "inline" ? "column" : "row";
	/** First grid line of a track: the odd ones are columns or rows, the even ones separators. */
	const line = (index) => 2 * index + 1;
	/** First grid line of the separator after a track. */
	const cutLine = (index) => 2 * index + 2;
	/** What scrolls to show a group: a grid, a nested dock, and the panel that holds one (`diseno-presentaciones.md`, 10, 17). */
	const SCROLLERS = ".tsl-mosaic, .tsl-nested-body, .tsl-tabpanel[data-tsl-hosting]";
	var Mosaics = class {
		v;
		els = /* @__PURE__ */ new Map();
		crosses = /* @__PURE__ */ new WeakMap();
		/** Scroll kept while a group is maximized over it (hueco 42). */
		kept = /* @__PURE__ */ new Map();
		/** Columns and order as painted last: a change keeps the active group in view. */
		shapes = /* @__PURE__ */ new Map();
		changed = [];
		constructor(v) {
			this.v = v;
		}
		/** The element of a mosaic, once painted. */
		el(mosaic) {
			const el = this.els.get(mosaic);
			return el?.isConnected ? el : void 0;
		}
		/** The mosaic a group is in, as it is now, with its cell; null when it is in none or is not shown. */
		slot(group) {
			const l = this.v.layout();
			const m = l.nodes[l.nodes[group]?.parent ?? ""];
			const view = m?.kind === "mosaic" ? this.v.dock.mosaic(m.id) : null;
			const tile = view?.tiles.find((t) => t.group === group);
			return view && tile ? {
				view,
				tile
			} : null;
		}
		paint(p, n) {
			const { v, r, l, s } = p;
			p.seen.add(n.id);
			const el = r.el(n.id, () => {
				const e = r.make("div", "tsl-mosaic", n.id);
				e.dataset.tsl = "mosaic";
				e.tabIndex = -1;
				return e;
			});
			this.els.set(n.id, el);
			const view = v.dock.mosaic(n.id);
			const cols = view.inline.sizes.length;
			const rows = view.block.sizes.length;
			const tall = view.space !== void 0 && view.block.sizes.reduce((a, b) => a + b, 0) > view.space.block + .5;
			el.style.gridTemplateColumns = template(view.inline, false);
			el.style.gridTemplateRows = template(view.block, tall);
			this.still(n.id, el, coverOf(s, rootOf(l, n.id) ?? "") !== void 0);
			const shape = `${cols}:${view.tiles.map((t) => t.group).join(" ")}`;
			if (this.shapes.has(n.id) && this.shapes.get(n.id) !== shape) this.changed.push(n.id);
			this.shapes.set(n.id, shape);
			const at = new Map(view.tiles.map((t) => [t.group, t]));
			const end = view.tiles[view.tiles.length - 1];
			const kids = [];
			const groups = /* @__PURE__ */ new Set();
			const cells = n.children.map((id) => [id, renderNode(p, id)]);
			for (const [id, cell] of cells) {
				groups.add(cell);
				const t = at.get(id);
				cell.toggleAttribute("data-tsl-gone", !t);
				if (!t) {
					cell.removeAttribute("data-tsl-collapsed");
					kids.push(cell);
					continue;
				}
				cell.style.setProperty("--tsl-col", `${line(t.col)} / ${cutLine(t.col + t.cols - 1)}`);
				cell.style.setProperty("--tsl-row", String(line(t.row)));
				cell.toggleAttribute("data-tsl-collapsed", foldedTile(view, t));
				if (t.col === 0 && t.row > 0) kids.push(...this.separator(p, view, "block", t.row - 1, rows));
				if (t.col === 0 && view.block.folded.includes(t.row)) kids.push(this.strip(p, view, "block", t.row, "1 / -1"));
				if (t.row === 0 && view.inline.folded.includes(t.col)) {
					const over = end && end.cols > 1 && end.col <= t.col && !foldedTile(view, end);
					kids.push(this.strip(p, view, "inline", t.col, `1 / ${over ? cutLine(rows - 2) : cutLine(rows - 1)}`));
				}
				kids.push(cell);
				if (t.row === 0 && t.col < cols - 1) kids.push(...this.separator(p, view, "inline", t.col, rows, end));
			}
			for (let c = 0; c < cols - 1; c++) for (let w = 0; w < rows - 1; w++) kids.push(this.cross(p, n.id, c, w));
			r.setStable(el, kids, (x) => groups.has(x));
			return el;
		}
		/** The separator after a column or a row, and its menu button. */
		separator(p, view, axis, index, rows, end) {
			const { v, r } = p;
			const key = sepKey(view.mosaic, axis, index);
			p.seen.add(key);
			const el = r.el(key, () => r.make("div", "tsl-separator", key));
			const kind = kindOf(axis);
			el.dataset.tslTrack = kind;
			if (axis === "inline") {
				const whole = !end || end.cols === 1 || index < end.col;
				el.style.gridColumn = String(cutLine(index));
				el.style.gridRow = `1 / ${cutLine(whole ? rows - 1 : rows - 2)}`;
			} else {
				el.style.gridColumn = "1 / -1";
				el.style.gridRow = String(cutLine(index));
			}
			const { sizes, folded } = view[axis];
			el.toggleAttribute("data-tsl-beside-strip", folded.includes(index) || folded.includes(index + 1));
			const total = sizes.reduce((a, b) => a + b, 0);
			const share = total > 0 ? (sizes[index] ?? 0) / total : 0;
			const m = v.messages.mosaic;
			const where = {
				mosaic: view.mosaic,
				axis,
				index
			};
			paintSeparator(v, el, where, {
				axis,
				node: groupsOf(view, axis, index)[0],
				share,
				label: m.separator(kind, index + 1, this.trackName(view, axis, index), this.trackName(view, axis, index + 1), v.lang),
				value: m.value(kind, index + 1, v.messages.percent(share, v.lang), v.lang),
				controls: groupsOf(view, axis, index).map((g) => v.nodeEl(g))
			});
			const menuKey = `${key}|menu`;
			p.seen.add(menuKey);
			const btn = r.el(menuKey, () => r.make("button", "tsl-sep-menu", menuKey));
			const cross = axis === "inline" ? "block" : "inline";
			const first = view[cross].sizes.findIndex((_, i) => !view[cross].folded.includes(i));
			const along = view.tiles.find((t) => t.cols === 1 && (axis === "inline" ? t.row : t.col) === first) ?? view.tiles.find((t) => (axis === "inline" ? t.row : t.col) === first);
			paintSeparatorButton(v, btn, el, where, axis, m.separatorMenu(kind, index + 1, v.lang), along ? v.nodeEl(along.group) : null);
			return [el, btn];
		}
		strip(p, view, axis, index, across) {
			const { v } = p;
			const nodes = groupsOf(view, axis, index);
			const node = nodes[0];
			const b = renderStrip(p, {
				key: stripKey(view.mosaic, axis, index),
				axis,
				label: this.trackNames(view, axis, index),
				fallback: v.nodeName(node),
				nodes,
				expand: () => {
					if (v.act({
						type: "size.expand",
						node,
						axis
					}).status === "applied") v.focusNode(node);
				}
			});
			b.dataset.tslTrack = kindOf(axis);
			b.style.gridColumn = axis === "inline" ? String(line(index)) : across;
			b.style.gridRow = axis === "inline" ? across : String(line(index));
			return b;
		}
		/** Where a column cut and a row cut meet: pointer only; its alternative is the two separators (decision C). */
		cross(p, mosaic, col, row) {
			const { v, r } = p;
			const key = `${mosaic}|cross|${col}|${row}`;
			p.seen.add(key);
			const el = r.el(key, () => {
				const e = r.make("div", "tsl-mosaic-cross", key);
				e.dataset.tsl = "mosaic-cross";
				e.setAttribute("aria-hidden", "true");
				const mark = v.doc.createElement("span");
				mark.className = "tsl-mosaic-cross-mark";
				e.append(mark);
				separatorDrag(v, e, () => {
					const x = this.crosses.get(e);
					return x ? [{
						mosaic: x.mosaic,
						axis: "inline",
						index: x.col
					}, {
						mosaic: x.mosaic,
						axis: "block",
						index: x.row
					}] : [];
				});
				return e;
			});
			v.icon(el.firstElementChild, "cross", "");
			this.crosses.set(el, {
				mosaic,
				col,
				row
			});
			el.style.gridColumn = String(cutLine(col));
			el.style.gridRow = String(cutLine(row));
			return el;
		}
		/** The first panel of a column or row, and how many more there are. */
		trackNames(view, axis, index) {
			const all = groupsOf(view, axis, index).flatMap((g) => this.v.panelsOf(g));
			return {
				names: all.slice(0, 1).map((i) => this.v.panelName(i)),
				more: Math.max(0, all.length - 1)
			};
		}
		trackName(view, axis, index) {
			const { names, more } = this.trackNames(view, axis, index);
			if (names[0]) return this.v.messages.groupLabel([names[0].text], more);
			const g = groupsOf(view, axis, index)[0];
			return g ? this.v.nodeName(g) : "";
		}
		/** Px of a column or row as painted; 0 when collapsed. */
		trackSize(mosaic, axis, index) {
			const el = this.el(mosaic);
			if (!el || this.v.dock.mosaic(mosaic)?.[axis].folded.includes(index)) return 0;
			const cs = this.v.winOf(el).getComputedStyle(el);
			return (axis === "inline" ? cs.gridTemplateColumns : cs.gridTemplateRows).split(/\s+/).map(parseFloat)[2 * index] || 0;
		}
		/** Why a group cannot go one place that way, or null. */
		why(group, dir) {
			const v = this.v;
			if (v.lockedOut("mosaic.swap")) return v.messages.rejected("locked");
			const reason = v.dock.check(this.swap(group, dir), { gesture: true });
			if (reason === "no-change") return v.messages.mosaic.atEdge(v.groupName(group), dir);
			return reason ? v.messages.rejected(reason) : null;
		}
		/** One place that way, changing with the group there. */
		step(group, dir) {
			const why = this.why(group, dir);
			if (why !== null) this.v.announcer.say(why);
			else this.v.act(this.swap(group, dir));
		}
		swap(group, dir) {
			const inline = dir === "left" || dir === "right";
			const end = inline ? dir === "right" !== this.v.rtl() : dir === "below";
			return {
				type: "mosaic.swap",
				group,
				axis: inline ? "inline" : "block",
				side: end ? "end" : "start"
			};
		}
		/** The group a step that way would change with. */
		toward(group, dir) {
			const s = this.slot(group);
			const { axis, side } = this.swap(group, dir);
			return (s && nextTile(s.view.tiles, s.tile, axis, side)?.group) ?? null;
		}
		/** The shown groups of a mosaic besides the one that moves, in order; with the index each has among all the others. */
		others(mosaic, what) {
			const l = this.v.layout();
			const m = l.nodes[mosaic];
			if (m?.kind !== "mosaic") return [];
			const own = ownTile(l, what, mosaic);
			const shown = new Set(this.v.dock.mosaic(mosaic)?.tiles.map((t) => t.group));
			return m.children.filter((c) => c !== own).flatMap((group, index) => shown.has(group) ? [{
				group,
				index
			}] : []);
		}
		/** The side of a cell that stands for before or after it: up and down with one column (`diseno-presentaciones.md`, 9, 12). */
		axisOf(mosaic) {
			return (this.v.dock.mosaic(mosaic)?.inline.sizes.length ?? 1) > 1 ? "inline" : "block";
		}
		/** Where a place of a mosaic is seen: before a group, or after the last one. Null in an empty one. */
		beside(mosaic, index, what) {
			const rest = this.others(mosaic, what);
			const axis = this.axisOf(mosaic);
			const at = index === void 0 ? void 0 : rest.find((x) => x.index >= index);
			if (at) return {
				group: at.group,
				before: true,
				side: `${axis}-start`
			};
			const last = rest[rest.length - 1];
			return last ? {
				group: last.group,
				before: false,
				side: `${axis}-end`
			} : null;
		}
		/** The places at the two sides of a cell, for the compass. */
		sides(group, what) {
			const s = this.slot(group);
			if (!s) return [];
			const { mosaic } = s.view;
			const rest = this.others(mosaic, what);
			const k = rest.findIndex((x) => x.group === group);
			if (k < 0) return [];
			const axis = this.axisOf(mosaic);
			const next = rest[k + 1];
			return [{
				axis,
				side: "start",
				target: {
					kind: "tile",
					mosaic,
					index: rest[k].index
				}
			}, {
				axis,
				side: "end",
				target: next ? {
					kind: "tile",
					mosaic,
					index: next.index
				} : {
					kind: "tile",
					mosaic
				}
			}];
		}
		/** Stops of F6 in a mosaic: its groups, and one per collapsed column or row (hueco 35). */
		stops(m) {
			const v = this.v;
			const view = v.dock.mosaic(m.id);
			const out = [];
			if (!view) return out;
			const covered = isCovered(v.dock.state, m.id);
			const said = /* @__PURE__ */ new Set();
			const fold = (axis, index) => {
				const key = stripKey(m.id, axis, index);
				if (said.has(key) || covered || !v.folds.has(key)) return;
				said.add(key);
				out.push({ fold: key });
			};
			for (const t of view.tiles) {
				if (t.col === 0 && view.block.folded.includes(t.row)) fold("block", t.row);
				if (t.row === 0 && view.inline.folded.includes(t.col)) fold("inline", t.col);
				if (!foldedTile(view, t)) out.push({ group: t.group });
			}
			return out;
		}
		/** What to go back to if this render takes away the focused element (huecos 1 and 51). */
		hint(a) {
			const v = this.v;
			const sep = a ? separatorAt(a) : void 0;
			if (sep) {
				const { where, node } = sep;
				return "split" in where ? { node } : {
					mosaic: {
						id: where.mosaic,
						axis: where.axis,
						index: where.index
					},
					node
				};
			}
			const fold = a ? [...v.folds.values()].find((f) => f.el === a) : void 0;
			return fold ? { node: fold.hides[0]?.dataset.tslNode ?? null } : null;
		}
		/** Focus after its element went: the separator before, or the active tab of the group it belonged to. False when there is neither. */
		recover(h) {
			const v = this.v;
			const l = v.layout();
			if (h.mosaic && l.nodes[h.mosaic.id]) {
				const { id, axis, index } = h.mosaic;
				for (let i = index; i >= 0; i--) {
					const el = v.nodeEl(sepKey(id, axis, i));
					if (el?.isConnected && focusEl(el)) return true;
				}
				const first = v.dock.mosaic(id)?.tiles[0]?.group;
				return first !== void 0 && v.focusFront(first);
			}
			return h.node !== null && v.focusFront(h.node);
		}
		/** Scroll as little as needed, from the inside out, every mosaic and nested dock something is in, to show it. */
		reveal(target) {
			if (!target) return;
			for (let box = target.parentElement?.closest(SCROLLERS); box; box = box.parentElement?.closest(SCROLLERS)) {
				if (box.hasAttribute("data-tsl-still")) continue;
				const b = box.getBoundingClientRect();
				const t = target.getBoundingClientRect();
				const top = b.top + box.clientTop;
				const bottom = top + box.clientHeight;
				if (t.top < top || t.height > box.clientHeight) box.scrollTop += t.top - top;
				else if (t.bottom > bottom) box.scrollTop += t.bottom - bottom;
				if (box.matches(".tsl-mosaic")) continue;
				const left = b.left + box.clientLeft;
				const right = left + box.clientWidth;
				if (t.width > box.clientWidth) box.scrollLeft += this.v.rtl() ? t.right - right : t.left - left;
				else if (t.left < left) box.scrollLeft += t.left - left;
				else if (t.right > right) box.scrollLeft += t.right - right;
			}
		}
		/** While a group covers it, it stays at its start and does not scroll; back where it was afterwards (hueco 42). */
		still(id, el, on) {
			if (on === el.hasAttribute("data-tsl-still")) return;
			if (on) {
				this.kept.set(id, {
					top: el.scrollTop,
					left: el.scrollLeft
				});
				el.scrollTop = 0;
				el.scrollLeft = 0;
			}
			el.toggleAttribute("data-tsl-still", on);
		}
		/** After the pass: scroll put back, and the active group kept in view when the cells changed. */
		finish() {
			const v = this.v;
			for (const [id, at] of [...this.kept]) {
				const el = this.els.get(id);
				if (el?.hasAttribute("data-tsl-still")) continue;
				this.kept.delete(id);
				if (el) el.scrollTo({
					top: at.top,
					left: at.left,
					behavior: "instant"
				});
			}
			for (const id of this.changed) {
				const active = v.dock.state.view.activeGroup;
				if (active && v.layout().nodes[active]?.parent === id) this.reveal(v.nodeEl(active));
			}
			this.changed = [];
			for (const [id, el] of this.els) {
				if (el.isConnected) continue;
				this.els.delete(id);
				this.shapes.delete(id);
				this.kept.delete(id);
			}
		}
	};
	const sepKey = (mosaic, axis, index) => `${mosaic}|${axis}|${index}`;
	const stripKey = (mosaic, axis, index) => `${mosaic}|${axis}|${index}|strip`;
	/** The groups that start in a column, or are in a row. */
	function groupsOf(view, axis, index) {
		return view.tiles.filter((t) => (axis === "inline" ? t.col : t.row) === index).map((t) => t.group);
	}
	/** Tracks of the CSS grid, with a line of 1 px between them. `floor`: none under its least size. */
	function template(t, floor) {
		const total = t.sizes.reduce((a, b) => a + b, 0) || 1;
		return t.sizes.map((x, i) => {
			if (t.folded.includes(i)) return "var(--tsl-strip-size, 32px)";
			const share = Math.max(.001, x / total * 1e3);
			return `minmax(${floor ? Math.round(t.limits[i]?.min ?? 0) : 0}px, ${share}fr)`;
		}).join(" 1px ");
	}
	// ../dom/dist/views/menus.js
	/**
	* Menu contents. Commands that change a locked layout stay focusable with
	* `aria-disabled`. «Move…» offers only the targets `targets()` returns and this
	* renderer can paint; going over one paints its drop preview.
	*/
	let uid$4 = 0;
	var Menus = class {
		picker = null;
		v;
		constructor(v) {
			this.v = v;
		}
		/** A disabled item was chosen while the layout is locked (`spec-dom.md`, 3). */
		locked = () => this.v.announcer.say(this.v.messages.rejected("locked"));
		/** A disabled item the presentation refuses. */
		refused = () => this.v.announcer.say(this.v.messages.rejected("presentation"));
		/** A shortcut for a menu item: for assistive technology and as shown (`prd.md`, Teclado). */
		keysOf(id) {
			const map = this.v.dock.shortcuts();
			return {
				keys: Matcher.ariaKeys(map, id, this.v.platform),
				keysText: Matcher.displayKeys(map, id, this.v.platform, this.v.keyLayout, this.v.messages.keyNames)
			};
		}
		/** «Close», «Hide» or the board's «Remove»; off with the reason when a document inside its dock cannot close (`diseno-presentaciones.md`, 10, hueco 53). */
		closeItem(instance, type, hide, separatorBefore = true) {
			const v = this.v;
			if (!allows(type, "close")) return [];
			const why = v.cannotClose(instance);
			return [{
				label: type?.document ? v.messages.menu.close() : hide,
				...this.keysOf("panel.close"),
				separatorBefore,
				...why === null ? {} : {
					disabled: true,
					whyDisabled: () => v.announcer.say(why)
				},
				run: () => v.closePanel(instance, true)
			}];
		}
		/** The menu of a panel from outside its header, by `anchor` if given: from the label of the dock it holds, or a button of the app. The one its tab, its accordion header or its widget has (`diseno-presentaciones.md`, 10, hueco 26). */
		openHost(host, at, anchor) {
			const v = this.v;
			const h = holderOf(v.layout(), host);
			if (h?.kind === "stack") {
				const st = v.stacks.get(h.id);
				if (st) this.openEntry(anchor ?? st.header(host), host, at);
				return;
			}
			const g = h ? v.groups.get(h.id) : void 0;
			if (!g) return;
			if (g.widgetHandle) this.openWidget(anchor ?? g.widgetHandle, g.id, at);
			else this.openTab(anchor ?? g.anchorOf(host), host, at);
		}
		openTab(anchor, instance, at) {
			const v = this.v;
			const m = v.messages.menu;
			const l = v.layout();
			const p = panelNode(l, instance);
			const inst = v.dock.state.doc.instances[instance];
			const type = inst ? v.dock.type(inst.type) : void 0;
			const group = v.groupOfInstance(instance);
			const items = [];
			if (group && l.active[group] !== instance) items.push({
				label: m.activate(),
				run: () => (v.act({
					type: "panel.activate",
					instance
				}), v.focusTab(instance))
			});
			if (type?.rename) items.push({
				label: m.rename(),
				disabled: v.lockedOut("panel.rename"),
				whyDisabled: this.locked,
				...this.keysOf("panel.rename"),
				run: () => group && v.groups.get(group)?.startRename(instance)
			});
			if (allows(type, "pin")) items.push({
				label: p?.pinned ? m.unpin() : m.pin(),
				disabled: v.lockedOut("panel.pin"),
				whyDisabled: this.locked,
				...this.keysOf("panel.pin"),
				run: () => (v.act({
					type: "panel.pin",
					instance,
					pinned: !p?.pinned
				}), v.focusTab(instance))
			});
			items.push(...this.moveItem({ instance }));
			const tg = group ? l.nodes[group].tabGroups?.find((t) => t.members.includes(instance)) : void 0;
			if (tg && group) items.push({
				label: tg.collapsed ? m.expandTabGroup() : m.collapseTabGroup(),
				run: () => v.act({
					type: "tabGroup.collapse",
					group,
					tabGroup: tg.id,
					collapsed: !tg.collapsed
				})
			});
			else if (group && !p?.pinned) items.push({
				label: m.newTabGroup(),
				disabled: v.lockedOut("tabGroup.create"),
				whyDisabled: this.locked,
				run: () => {
					const n = l.nodes[group].tabGroups?.length ?? 0;
					v.act({
						type: "tabGroup.create",
						group,
						members: [instance],
						name: v.messages.newTabGroupName(n + 1),
						color: TAB_GROUP_COLORS[n % TAB_GROUP_COLORS.length]
					});
					v.focusTab(instance);
				}
			});
			items.push(...this.closeItem(instance, type, m.hide()));
			v.menus.open(anchor, items, at ? {
				label: v.messages.tabMenu(v.panelName(instance).text),
				at
			} : { label: v.messages.tabMenu(v.panelName(instance).text) });
		}
		openGroup(anchor, group, last = false) {
			const v = this.v;
			const m = v.messages.menu;
			const l = v.layout();
			const node = l.nodes[group];
			if (node?.kind !== "tabs") return;
			const items = [];
			const isMax = maximizedIn(l, group) === group;
			const refused = (type) => !v.dock.permits(type, type === "group.focusMode" ? void 0 : group) ? {
				disabled: true,
				whyDisabled: this.refused
			} : v.lockedOut(type) ? {
				disabled: true,
				whyDisabled: this.locked
			} : {};
			items.push({
				label: isMax ? m.restore() : m.maximize(),
				...this.keysOf("group.maximize"),
				...refused("group.maximize"),
				run: () => v.toggleMaximize(group)
			});
			items.push({
				label: m.focusMode(),
				checked: !!l.focusMode,
				toggle: true,
				...refused("group.focusMode"),
				run: () => v.act({
					type: "group.focusMode",
					on: !l.focusMode
				})
			});
			if (hostAbove(l, group) !== void 0) items.push({
				label: v.messages.nested.outer(),
				...this.keysOf("focus.parentDock"),
				run: () => v.outerOf(group)
			});
			const edge = rootsOf(l).find((r) => r.place.type === "edge" && rootOf(l, group) === r.id);
			if (edge) {
				items.push({
					label: v.messages.edge.hideInEdge(),
					checked: !!node.autoHide,
					toggle: true,
					...this.keysOf("edge.autoHide"),
					...refused("edge.autoHide"),
					run: () => {
						v.act({
							type: "edge.autoHide",
							group,
							autoHide: !node.autoHide
						});
						afterPaint(v.activeWin(), () => node.autoHide ? v.focusGroup(group) : v.edges.focusButton(group));
					}
				});
				if (!node.autoHide) items.push({
					label: v.messages.window.size(),
					...refused("edge.size"),
					submenu: () => v.edges.sizeItems(edge.id, false)
				});
			}
			items.push({
				label: m.header(),
				...refused("group.header"),
				submenu: () => [
					"block-start",
					"block-end",
					"inline-start",
					"inline-end",
					"none"
				].map((pos) => ({
					label: m.headerAt(pos, pos === "none" ? null : edgeDirection(pos, v.rtl())),
					checked: (node.header ?? "block-start") === pos,
					run: () => (v.act({
						type: "group.header",
						group,
						position: pos
					}), afterPaint(v.activeWin(), () => v.focusGroup(group)))
				}))
			});
			items.push({
				label: m.singleTab(),
				checked: !!node.singleTab,
				toggle: true,
				...refused("group.singleTab"),
				run: () => (v.act({
					type: "group.singleTab",
					group,
					on: !node.singleTab
				}), afterPaint(v.activeWin(), () => v.focusGroup(group)))
			});
			items.push({
				label: node.locked ? m.unlockGroup() : m.lockGroup(),
				run: () => v.act({
					type: "group.lock",
					group,
					locked: !node.locked
				})
			});
			items.push(...this.moveItem({ group }));
			items.push(...this.gridItems(group));
			items.push({
				label: m.openPanel(),
				separatorBefore: true,
				submenu: () => this.panelItems(group)
			});
			items.push({
				label: m.undo(),
				separatorBefore: true,
				disabled: !v.dock.history.canUndo(),
				...this.keysOf("history.undo"),
				run: () => v.separate.history("undo")
			});
			items.push({
				label: m.redo(),
				disabled: !v.dock.history.canRedo(),
				...this.keysOf("history.redo"),
				run: () => v.separate.history("redo")
			});
			const win = v.floats.titledBy(group);
			const fv = win ? v.floats.views.get(win) : void 0;
			const sep = fv ? null : v.separate.titledBy(group);
			const own = fv ? v.floats.windowItems(fv, false) : sep ? v.separate.windowItems(sep) : [];
			if (own[0]) own[0] = {
				...own[0],
				separatorBefore: true
			};
			items.push(...own);
			const label = fv ? v.messages.window.menu(fv.name()) : sep ? v.messages.window.menu(v.floats.windowName(sep)) : v.messages.groupMenu();
			v.menus.open(anchor, items, {
				label,
				last
			});
		}
		/**
		* Menu of a board widget (`diseno-presentaciones.md`, 8, 9): a step each way
		* and each size, off with the reason where it cannot; what a tab's menu has
		* that makes sense here; «Remove from board».
		*/
		openWidget(anchor, group, at, last = false) {
			const v = this.v;
			const m = v.messages.menu;
			const b = v.messages.board;
			const l = v.layout();
			const instance = v.groups.get(group)?.activeInstance();
			const inst = instance ? v.dock.state.doc.instances[instance] : void 0;
			const type = inst ? v.dock.type(inst.type) : void 0;
			const name = instance ? v.panelName(instance).text : v.groupName(group);
			const step = (s, label, separatorBefore = false) => {
				const why = v.board.why(group, s);
				return {
					label,
					keepOpen: true,
					separatorBefore,
					...why ? {
						disabled: true,
						whyDisabled: () => v.announcer.say(why)
					} : {},
					run: () => v.board.step(group, s)
				};
			};
			const items = [
				step("left", b.moveTo("left")),
				step("right", b.moveTo("right")),
				step("above", b.moveTo("above")),
				step("below", b.moveTo("below")),
				step("wider", b.wider(), true),
				step("narrower", b.narrower()),
				step("taller", b.taller()),
				step("shorter", b.shorter())
			];
			const refused = (t) => !v.dock.permits(t, t === "group.focusMode" ? void 0 : group) ? {
				disabled: true,
				whyDisabled: this.refused
			} : v.lockedOut(t) ? {
				disabled: true,
				whyDisabled: this.locked
			} : {};
			if (type?.rename && instance) items.push({
				label: m.rename(),
				separatorBefore: true,
				...refused("panel.rename"),
				...this.keysOf("panel.rename"),
				run: () => v.groups.get(group)?.startRename(instance)
			});
			const moves = this.moveItem({ group });
			if (moves[0]) moves[0] = {
				...moves[0],
				separatorBefore: !type?.rename
			};
			items.push(...moves);
			const isMax = maximizedIn(l, group) === group;
			items.push({
				label: isMax ? m.restore() : m.maximize(),
				...this.keysOf("group.maximize"),
				...refused("group.maximize"),
				run: () => v.toggleMaximize(group)
			});
			items.push({
				label: m.focusMode(),
				checked: !!l.focusMode,
				toggle: true,
				...refused("group.focusMode"),
				run: () => v.act({
					type: "group.focusMode",
					on: !l.focusMode
				})
			});
			if (hostAbove(l, group) !== void 0) items.push({
				label: v.messages.nested.outer(),
				...this.keysOf("focus.parentDock"),
				run: () => v.outerOf(group)
			});
			items.push({
				label: b.openPanel(),
				separatorBefore: true,
				submenu: () => this.boardPanelItems(group)
			});
			if (instance) items.push(...this.closeItem(instance, type, b.remove()));
			v.menus.open(anchor, items, at ? {
				label: v.messages.tabMenu(name),
				at,
				last
			} : {
				label: v.messages.tabMenu(name),
				last
			});
		}
		/** «Open panel on the board…»: hidden ones come back in their cell, the rest in the first free spot (`diseno-presentaciones.md`, 8, hueco 13). */
		boardPanelItems(widget) {
			const v = this.v;
			const m = v.messages.menu;
			const l = v.layout();
			const within = hostAbove(l, widget);
			const items = [];
			for (const [id, inst] of Object.entries(v.dock.state.doc.instances)) {
				const p = panelNode(l, id);
				const name = v.panelName(id).text;
				if (!v.isKnown(id)) {
					items.push({
						label: m.unavailable(name),
						submenu: () => [{
							label: m.removeUnknown(name),
							run: () => v.act({
								type: "panel.removeUnknown",
								instance: id
							})
						}]
					});
					continue;
				}
				if (p && !p.hidden) continue;
				items.push({
					label: this.placedName(id),
					run: () => {
						if ((p ? v.act({
							type: "panel.show",
							instance: id
						}) : v.act({
							type: "panel.open",
							panelType: inst.type,
							instance: id,
							...within === void 0 ? {} : { within }
						})).status === "applied") afterPaint(v.activeWin(), () => v.focusTab(id));
					}
				});
			}
			return this.withRemoveAll(items);
		}
		/** With two or more unavailable panels, one item removes them all (`diseno-ajustes.md`, P). */
		withRemoveAll(items) {
			const v = this.v;
			const unknown = Object.keys(v.dock.state.doc.instances).filter((id) => !v.isKnown(id));
			if (unknown.length < 2) return items;
			return [...items, {
				label: v.messages.removeUnavailable(unknown.length),
				separatorBefore: true,
				run: () => {
					const [, said] = v.holdSay(() => {
						for (const id of unknown) v.act({
							type: "panel.removeUnknown",
							instance: id
						});
					});
					v.announcer.say(said.join(", "));
				}
			}];
		}
		/** Menu of a separator: of a split, or of a column or row of a grid, which says its number (`diseno-presentaciones.md`, 9, hueco 38). */
		openSeparator(anchor, where, at) {
			const v = this.v;
			const m = v.messages.menu;
			const g = v.messages.mosaic;
			const c = cutOf(v, where);
			if (!c) return;
			const name = v.nodeName(c.node);
			const track = "mosaic" in where ? kindOf(where.axis) : null;
			const n = where.index + 1;
			const step = separatorStep(c, true);
			const items = [
				{
					label: track ? g.grow(track, n, v.lang) : m.grow(name),
					keepOpen: true,
					disabled: v.lockedOut("size.grow"),
					whyDisabled: this.locked,
					run: () => v.act(c.command("size.grow", step))
				},
				{
					label: track ? g.shrink(track, n, v.lang) : m.shrink(name),
					keepOpen: true,
					disabled: v.lockedOut("size.shrink"),
					whyDisabled: this.locked,
					run: () => v.act(c.command("size.shrink", step))
				},
				{
					label: m.resetSize(),
					separatorBefore: true,
					disabled: v.lockedOut("size.reset"),
					whyDisabled: this.locked,
					run: () => v.act(c.command("size.reset"))
				},
				{
					label: track ? g.equalize(track) : m.equalize(),
					disabled: v.lockedOut("size.equalize"),
					whyDisabled: this.locked,
					run: () => v.act(c.equalize)
				},
				{
					label: c.folded ? m.expand() : m.collapse(),
					disabled: v.lockedOut("size.collapse"),
					whyDisabled: this.locked,
					run: () => v.act(c.command(c.folded ? "size.expand" : "size.collapse"))
				}
			];
			if ("split" in where && v.dock.arrangeable(where.split)) items.push({
				...this.arrangeItem(where.split, c.node),
				separatorBefore: true
			});
			v.menus.open(anchor, items, at ? {
				label: anchor.getAttribute("aria-label") ?? "",
				at
			} : { label: anchor.getAttribute("aria-label") ?? "" });
		}
		/** «Arrange as grid»: focus goes to the active tab of the group it was asked from, as its separator may be gone (hueco 51). */
		arrangeItem(node, from) {
			const v = this.v;
			return {
				label: v.messages.mosaic.arrange(),
				disabled: v.lockedOut("mosaic.arrange"),
				whyDisabled: this.locked,
				...this.keysOf("mosaic.arrange"),
				run: () => this.arrange(node, from)
			};
		}
		arrange(node, from) {
			const v = this.v;
			if (v.act({
				type: "mosaic.arrange",
				node
			}).status === "applied") afterPaint(v.activeWin(), () => v.focusFront(from));
		}
		/** What «Arrange as grid» takes from a group: all its root holds (`diseno-presentaciones.md`, 9, 15). Null where it does not fit. */
		arrangeFrom(group) {
			const l = this.v.layout();
			const r = l.nodes[rootOf(l, group) ?? ""];
			const top = r?.kind === "root" && r.children.length === 1 ? r.children[0] : void 0;
			return top !== void 0 && this.v.dock.arrangeable(top) ? top : null;
		}
		/** «Grid ▸» in the menu of a group of a grid, or «Arrange as grid» outside one; nothing where the presentation has none. */
		gridItems(group) {
			const v = this.v;
			const slot = v.mosaics.slot(group);
			if (!slot) {
				const top = this.arrangeFrom(group);
				return top === null ? [] : [this.arrangeItem(top, group)];
			}
			if (!v.dock.permits("mosaic.columns", group)) return [];
			const m = v.messages.mosaic;
			const { mosaic } = slot.view;
			const off = (type) => v.lockedOut(type) ? {
				disabled: true,
				whyDisabled: this.locked
			} : {};
			return [{
				label: m.section(),
				submenu: () => [
					{
						label: m.columns(),
						...off("mosaic.columns"),
						...this.keysOf("mosaic.columns"),
						submenu: () => this.columnItems(mosaic, group)
					},
					{
						label: v.messages.menu.equalize(),
						...off("size.equalize"),
						run: () => v.act({
							type: "size.equalize",
							split: mosaic
						})
					},
					...this.swapItems(group).map((x, i) => i === 0 ? {
						...x,
						separatorBefore: true
					} : x),
					{
						label: m.split(),
						separatorBefore: true,
						...off("mosaic.split"),
						run: () => {
							if (v.act({
								type: "mosaic.split",
								mosaic
							}).status === "applied") afterPaint(v.activeWin(), () => v.focusGroup(group));
						}
					}
				]
			}];
		}
		/** «Automatic», and each number up to the groups there are; the one chosen says how many fit when fewer (hueco 32). */
		columnItems(mosaic, group) {
			const v = this.v;
			const m = v.messages.mosaic;
			const n = v.layout().nodes[mosaic];
			const view = v.dock.mosaic(mosaic);
			if (n?.kind !== "mosaic" || !view) return [];
			const now = view.inline.sizes.length;
			const set = (columns) => () => {
				v.act({
					type: "mosaic.columns",
					mosaic,
					columns
				});
				afterPaint(v.activeWin(), () => v.focusGroup(group));
			};
			const most = Math.max(view.tiles.length, n.columns === "auto" ? 1 : n.columns);
			return [{
				label: m.automatic(),
				checked: n.columns === "auto",
				run: set("auto")
			}, ...Array.from({ length: most }, (_, i) => i + 1).map((k) => ({
				label: m.count(k, n.columns === k ? now : k, v.lang),
				checked: n.columns === k,
				run: set(k)
			}))];
		}
		/** «Move left», «right», «up» and «down»: change places with the group there; the menu stays to repeat (`diseno-presentaciones.md`, 9, 13). */
		swapItems(group) {
			const v = this.v;
			return [
				"left",
				"right",
				"above",
				"below"
			].map((dir) => {
				const why = v.mosaics.why(group, dir);
				return {
					label: v.messages.mosaic.moveTo(dir),
					keepOpen: true,
					...why === null ? {} : {
						disabled: true,
						whyDisabled: () => v.mosaics.step(group, dir)
					},
					highlight: (on) => {
						const to = on ? v.mosaics.toward(group, dir) : null;
						const el = to ? v.nodeEl(to) : null;
						v.preview(el ? { el } : null);
					},
					run: () => {
						v.preview(null);
						v.mosaics.step(group, dir);
					}
				};
			});
		}
		/** The submenus of a grid on their own, for a shortcut (hueco 17). False outside a grid, or where it does not change. */
		openGrid(anchor, group, which) {
			const v = this.v;
			const slot = v.mosaics.slot(group);
			if (!slot) return false;
			const type = which === "columns" ? "mosaic.columns" : "mosaic.swap";
			if (!v.dock.permits(type, group)) this.refused();
			else if (v.lockedOut(type)) this.locked();
			else if (which === "columns") v.menus.open(anchor, this.columnItems(slot.view.mosaic, group), { label: v.messages.mosaic.columns() });
			else v.menus.open(anchor, this.swapItems(group), { label: v.messages.mosaic.section() });
			return true;
		}
		openPanels(anchor, group) {
			this.v.menus.open(anchor, this.panelItems(group), { label: this.v.messages.menu.openPanel() });
		}
		openChip(anchor, group, tabGroup) {
			const v = this.v;
			const m = v.messages.menu;
			const node = v.layout().nodes[group];
			const tg = node?.kind === "tabs" ? node.tabGroups?.find((t) => t.id === tabGroup) : void 0;
			if (!tg) return;
			v.menus.open(anchor, [
				{
					label: tg.collapsed ? m.expandTabGroup() : m.collapseTabGroup(),
					run: () => v.act({
						type: "tabGroup.collapse",
						group,
						tabGroup,
						collapsed: !tg.collapsed
					})
				},
				{
					label: m.renameTabGroup(),
					disabled: v.lockedOut("tabGroup.update"),
					whyDisabled: this.locked,
					run: () => v.groups.get(group)?.renameTabGroup(tabGroup)
				},
				{
					label: m.color(),
					disabled: v.lockedOut("tabGroup.update"),
					whyDisabled: this.locked,
					submenu: () => TAB_GROUP_COLORS.map((c) => ({
						label: v.messages.colorName(c),
						checked: tg.color === c,
						run: () => {
							v.act({
								type: "tabGroup.update",
								group,
								tabGroup,
								color: c
							});
							v.groups.get(group)?.focusChip(tabGroup);
						}
					}))
				},
				{
					label: m.ungroup(),
					disabled: v.lockedOut("tabGroup.ungroup"),
					whyDisabled: this.locked,
					run: () => v.act({
						type: "tabGroup.ungroup",
						group,
						tabGroup
					})
				}
			], { label: tg.name });
		}
		openMove(anchor, what) {
			const [item] = this.moveItem(what);
			if (!item?.submenu) {
				this.v.announcer.say(this.v.messages.rejected("presentation"));
				return;
			}
			this.v.menus.open(anchor, item.submenu?.() ?? [], { label: item.label });
		}
		/** A hidden panel with its place, when it is in a dock inside another: «Track 1, inside Editor» (`diseno-presentaciones.md`, 10, hueco 19). */
		placedName(instance) {
			const v = this.v;
			const l = v.layout();
			const name = v.panelName(instance).text;
			const p = panelNode(l, instance);
			const host = p ? hostAbove(l, p.id) : void 0;
			return host === void 0 ? name : v.messages.nested.target(name, [v.panelName(host).text]);
		}
		/**
		* Hidden, unplaced and unknown panels; unknown ones only offer removal
		* (`spec.md`, 2). `group`: what asks for it, a group, an accordion or an
		* empty root; from a nested dock, they open inside it.
		*/
		panelItems(group) {
			const v = this.v;
			const m = v.messages.menu;
			const l = v.layout();
			const items = [];
			const within = hostAbove(l, group);
			const own = within === void 0 ? void 0 : nestedRoot(l, within)?.id;
			const inPlace = (instance) => {
				const node = panelNode(l, instance);
				const r = node ? l.nodes[rootOf(l, node.id) ?? ""] : void 0;
				return r?.kind === "root" && (r.place.type === "floating" || r.place.type === "window" || r.place.type === "nested" && r.id !== own);
			};
			const intoTabs = l.nodes[group]?.kind === "tabs";
			const to = intoTabs ? {
				kind: "group",
				group
			} : group === own ? {
				kind: "root",
				root: group
			} : null;
			for (const [id, inst] of Object.entries(v.dock.state.doc.instances)) {
				const p = panelNode(l, id);
				const name = v.panelName(id).text;
				if (!v.isKnown(id)) {
					items.push({
						label: m.unavailable(name),
						submenu: () => [{
							label: m.removeUnknown(name),
							run: () => v.act({
								type: "panel.removeUnknown",
								instance: id
							})
						}]
					});
					continue;
				}
				if (p && !p.hidden) continue;
				items.push({
					label: this.placedName(id),
					run: () => {
						const why = to ? v.dock.check({
							type: "panel.move",
							instance: id,
							to
						}) : null;
						const moves = v.dock.permits("panel.move", p?.id ?? group) && v.dock.permits("panel.move", group) && (within === void 0 || why === null || why === "locked");
						let r;
						if (p?.hidden && (p.parent === group || rootOf(l, p.id) === group || !moves || !to || inPlace(id))) r = v.act({
							type: "panel.show",
							instance: id
						});
						else if (!p && (!moves || !to)) r = v.act({
							type: "panel.open",
							panelType: inst.type,
							instance: id,
							...intoTabs ? { at: {
								kind: "group",
								group
							} } : within === void 0 ? {} : { within }
						});
						else r = v.act({
							type: "panel.move",
							instance: id,
							to
						});
						if (r.status === "applied") {
							if (v.groupOfInstance(id) && !panelNode(v.layout(), id)?.hidden) v.act({
								type: "panel.activate",
								instance: id
							});
							v.focusTab(id);
						}
					}
				});
			}
			return this.withRemoveAll(items);
		}
		/**
		* «Move…», or nothing where the presentation moves nothing (fixed). There,
		* if it may float, «Float» is an item of its own (`diseno-presentaciones.md`, 5, A).
		*/
		moveItem(what) {
			const v = this.v;
			const m = v.messages.menu;
			const changing = "instance" in what ? "panel.move" : "group.move";
			if (!v.dock.permits(changing, "instance" in what ? panelNode(v.layout(), what.instance)?.id : what.group)) {
				if (!v.places.has("floating") || !v.dock.targets(what).some((t) => t.kind === "float")) return [];
				return [{
					label: v.messages.window.float(),
					disabled: v.lockedOut("window.float"),
					whyDisabled: this.locked,
					...this.keysOf("window.float"),
					run: () => v.floats.float(what)
				}];
			}
			return [{
				label: m.move(),
				disabled: v.lockedOut(changing),
				whyDisabled: this.locked,
				..."instance" in what ? this.keysOf("panel.move") : {},
				submenu: () => this.moveTargets(what)
			}];
		}
		/** Menu of a panel in a stack (accordion): as a tab's, with collapse and expand (`diseno-presentaciones.md`, 2). */
		openEntry(anchor, instance, at) {
			const v = this.v;
			const m = v.messages.menu;
			const st = v.stackOfInstance(instance);
			if (!st) return;
			const inst = v.dock.state.doc.instances[instance];
			const type = inst ? v.dock.type(inst.type) : void 0;
			const node = panelNode(v.layout(), instance);
			const items = [];
			const head = st.header(instance);
			if (type?.size?.collapse !== false && node) {
				const open = head.getAttribute("aria-expanded") === "true";
				items.push({
					label: open ? m.collapse() : m.expand(),
					run: () => {
						v.act({
							type: open ? "size.collapse" : "size.expand",
							node: node.id
						});
						afterPaint(v.activeWin(), () => st.focusHeader(instance));
					}
				});
			}
			if (type?.rename) items.push({
				label: m.rename(),
				disabled: v.lockedOut("panel.rename"),
				whyDisabled: this.locked,
				...this.keysOf("panel.rename"),
				run: () => st.startRename(instance)
			});
			items.push(...this.moveItem({ instance }));
			items.push(...this.closeItem(instance, type, m.hide(), items.length > 0));
			if (hostAbove(v.layout(), st.id) !== void 0) items.push({
				label: v.messages.nested.outer(),
				...this.keysOf("focus.parentDock"),
				separatorBefore: true,
				run: () => v.outerOf(st.id)
			});
			items.push({
				label: m.openPanel(),
				separatorBefore: true,
				submenu: () => this.panelItems(st.id)
			});
			const label = v.messages.tabMenu(v.panelName(instance).text);
			v.menus.open(anchor, items, at ? {
				label,
				at
			} : { label });
		}
		moveTargets(what) {
			const v = this.v;
			v.messages.menu;
			const l = v.layout();
			const all = v.dock.targets(what).filter((t) => this.paintable(t));
			const run = (t) => () => {
				if (t.kind === "edge") {
					v.preview(null);
					this.toEdge(what, t.side, false);
					return;
				}
				if (t.kind === "float") {
					v.preview(null);
					v.floats.float(what);
					return;
				}
				if (t.kind === "window") {
					v.preview(null);
					v.separate.detach(what);
					return;
				}
				const from = v.activeSurface();
				const r = "instance" in what ? v.act({
					type: "panel.move",
					instance: what.instance,
					to: t
				}) : v.act({
					type: "group.move",
					group: what.group,
					to: t
				});
				v.preview(null);
				if (r.status !== "applied") return;
				if ("instance" in what) v.act({
					type: "panel.activate",
					instance: what.instance
				});
				if ("group" in what && !l.nodes[what.group] && !v.layout().nodes[what.group]) return;
				v.separate.followTo(what, from);
			};
			const within = "instance" in what ? this.orderItems(what.instance, all, run) : [];
			return this.targetItems(what, all, run, within, (t) => () => this.toEdge(what, t.side, true));
		}
		/**
		* Dock to an edge, or hide in it, as one history step (decision C). A panel
		* goes there in a group of its own. From a separate window, it goes to the
		* main window's edge, which is said (decision 10).
		*/
		toEdge(what, side, hide) {
			const v = this.v;
			const l = v.layout();
			const fromNode = "instance" in what ? panelNode(l, what.instance)?.id : what.group;
			const fromWindow = !!fromNode && outerRoot(l, fromNode)?.place.type === "window";
			const name = "instance" in what ? v.panelName(what.instance).text : v.groupName(what.group);
			let group = null;
			if ("group" in what) {
				if (v.act({
					type: "edge.dock",
					group: what.group,
					side,
					...hide ? { autoHide: true } : {}
				}).status !== "applied") return;
				group = what.group;
			} else {
				const merge = `to-edge:${what.instance}:${++uid$4}`;
				v.dock.history.seal();
				if (v.act({
					type: "panel.move",
					instance: what.instance,
					to: {
						kind: "edge",
						side
					}
				}, { merge }).status !== "applied") return;
				group = v.groupOfInstance(what.instance);
				if (hide && group) v.act({
					type: "edge.autoHide",
					group,
					autoHide: true
				}, { merge });
				v.dock.history.seal();
				v.act({
					type: "panel.activate",
					instance: what.instance
				});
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
		openEdge(anchor, what) {
			const v = this.v;
			const all = v.dock.targets(what).filter((t) => t.kind === "edge" && this.paintable(t));
			if (!all.length) {
				v.announcer.say(v.messages.rejected("presentation"));
				return;
			}
			const items = [...all.map((t) => ({
				label: v.messages.edge.dockTo(edgeDirection(t.side, v.rtl())),
				run: () => this.toEdge(what, t.side, false)
			})), ...all.map((t, i) => ({
				label: v.messages.edge.hideIn(edgeDirection(t.side, v.rtl())),
				separatorBefore: i === 0,
				run: () => this.toEdge(what, t.side, true)
			}))];
			v.menus.open(anchor, items, { label: v.messages.edge.section() });
		}
		/**
		* «Open here» (`MountedDock.openIn`): the targets of the type the entry
		* gives for the item, as «Move…» lists them; the choice opens it there.
		*/
		openHere(anchor, item) {
			const v = this.v;
			const entry = v.options.entry;
			const panelType = entry?.typeOf(item) ?? null;
			const all = panelType ? v.dock.targets({ panelType }).filter((t) => t.kind !== "window" && this.paintable(t)) : [];
			if (!entry || !panelType || !all.length) {
				v.announcer.say(v.messages.entryRefused());
				return false;
			}
			const items = this.targetItems({ panelType }, all, (t) => () => {
				v.preview(null);
				v.openEntry(item, panelType, t.kind === "float" ? {
					kind: "float",
					rect: v.floats.initialRect(null)
				} : t);
			});
			v.menus.open(anchor, items, { label: v.messages.menu.openHere() });
			return true;
		}
		/** Targets as menu items: into a group, beside a node, a zone, a floating window. */
		targetItems(what, all, run, within = [], hide) {
			const v = this.v;
			const m = v.messages.menu;
			const l = v.layout();
			const groupEl = (id) => {
				const el = v.groups.get(id)?.el ?? v.nodeEl(id);
				return el?.closest(".tsl-nested") && (!el.isConnected || el.closest("[inert]")) ? null : el;
			};
			const placeOf = (id) => {
				const r = l.nodes[rootOf(l, id) ?? ""];
				return r?.kind === "root" ? r.place.type : void 0;
			};
			const named = (id, name) => {
				const p = placeOf(id);
				return p === "floating" ? v.messages.window.inWindow(name) : p === "window" ? v.messages.separate.inWindow(name) : p === "sheet" ? v.messages.sheet.inSheet(name) : name;
			};
			/**
			* Names of targets with their place: inside a panel, the nearest host, or
			* all of them when two come out the same; in the main dock, said only when
			* one inside has the same name (`diseno-presentaciones.md`, 10, 16 and hueco 45).
			*/
			const nm = v.messages.nested;
			const hostNames = (id) => hostChain(l, id).map((h) => v.panelName(h).text);
			const withPlace = (ids, name, inside = (id, hosts) => nm.target(name(id), hosts)) => {
				const out = /* @__PURE__ */ new Map();
				const deep = ids.filter((id) => hostAbove(l, id) !== void 0);
				const near = deep.map((id) => inside(id, hostNames(id).slice(0, 1)));
				deep.forEach((id, i) => out.set(id, near.filter((x) => x === near[i]).length > 1 ? inside(id, hostNames(id)) : near[i]));
				const taken = new Set(deep.map(name));
				for (const id of ids) {
					if (out.has(id)) continue;
					const own = name(id);
					out.set(id, placeOf(id) === "main" && taken.has(own) ? nm.targetInMain(own) : named(id, own));
				}
				return out;
			};
			/** All that a nested dock holds, unless it is one group. */
			const isWhole = (id) => {
				const n = l.nodes[id];
				const up = n ? l.nodes[n.parent ?? ""] : void 0;
				return n?.kind !== "tabs" && up?.kind === "root" && up.place.type === "nested";
			};
			const items = [];
			const groups = all.filter((t) => t.kind === "group" && t.index === void 0);
			if (groups.length) items.push({
				label: m.toGroup(),
				submenu: () => {
					const names = withPlace(groups.map((t) => t.group), (id) => v.groupName(id));
					return groups.map((t) => ({
						label: names.get(t.group),
						highlight: (on) => v.preview(on && groupEl(t.group) ? { el: groupEl(t.group) } : null),
						run: run(t)
					}));
				}
			});
			const beside = all.filter((t) => t.kind === "beside");
			const nodes = [...new Set(beside.map((t) => t.node))];
			if (nodes.length) items.push({
				label: m.beside(),
				submenu: () => {
					const names = withPlace(nodes, (id) => v.nodeName(id), (id, hosts) => isWhole(id) ? nm.nextToAll(hosts) : nm.target(v.nodeName(id), hosts));
					return nodes.map((node) => ({
						label: names.get(node),
						submenu: () => beside.filter((t) => t.node === node).map((t) => ({
							label: m.side(directionOf(t.axis, t.side, v.rtl())),
							highlight: (on) => {
								const el = groupEl(node);
								v.preview(on && el ? {
									el,
									side: `${t.axis}-${t.side}`
								} : null);
							},
							run: run(t)
						}))
					}));
				}
			});
			const tiles = all.filter((t) => t.kind === "tile");
			const grids = [...new Set(tiles.map((t) => t.mosaic))];
			const gridNames = withPlace(grids, (id) => v.nodeName(id));
			const gridName = (id) => grids.length > 1 ? v.messages.mosaic.target(gridNames.get(id)) : hostAbove(l, id) === void 0 ? v.messages.mosaic.target(null) : nm.target(v.messages.mosaic.target(null), hostNames(id).slice(0, 1));
			for (const mosaic of grids) {
				const places = tiles.filter((t) => t.mosaic === mosaic).map((t) => ({
					t,
					at: v.mosaics.beside(mosaic, t.index, what)
				}));
				const names = places.map(({ at }) => at?.before ? v.groupName(at.group) || v.nodeName(at.group) : "");
				items.push({
					label: gridName(mosaic),
					submenu: () => places.map(({ t, at }, i) => ({
						label: at?.before ? m.before(names[i]) : m.atEnd(),
						highlight: (on) => {
							const el = on && at ? groupEl(at.group) : null;
							v.mosaics.reveal(el);
							v.preview(el && at ? {
								el,
								side: at.side
							} : null);
						},
						run: run(t)
					}))
				});
			}
			const roots = all.filter((t) => t.kind === "root");
			const rootNames = withPlace(roots.map((t) => t.root), () => "", (_id, hosts) => nm.whole(hosts));
			for (const t of roots) {
				const bodyEl = () => groupEl(t.root);
				items.push({
					label: rootNames.get(t.root),
					highlight: (on) => v.preview(on && bodyEl() ? { el: bodyEl() } : null),
					run: run(t)
				});
			}
			for (const t of all) if (t.kind === "zone") {
				const host = t.root === void 0 ? null : hostAbove(l, t.root) ?? null;
				const zoneEl = () => [...v.main.container.querySelectorAll(`[data-tsl-zone="${CSS.escape(t.zone)}"]:not([data-tsl-gone])`)].find((el) => v.hostAround(el) === host && (host === null || !el.closest("[inert]"))) ?? null;
				const zone = m.zone(v.messages.zoneName(t.zone));
				items.push({
					label: t.root === void 0 ? zone : nm.target(zone, hostNames(t.root).slice(0, 1)),
					highlight: (on) => v.preview(on && zoneEl() ? { el: zoneEl() } : null),
					run: run(t)
				});
			}
			const edges = all.filter((t) => t.kind === "edge");
			if (edges.length) items.push({
				label: v.messages.edge.section(),
				submenu: () => [...edges.map((t) => ({
					label: v.messages.edge.dockTo(edgeDirection(t.side, v.rtl())),
					run: run(t)
				})), ...hide ? edges.map((t, i) => ({
					label: v.messages.edge.hideIn(edgeDirection(t.side, v.rtl())),
					separatorBefore: i === 0,
					run: hide(t)
				})) : []]
			});
			const cells = all.filter((t) => t.kind === "cell");
			const inMain = cells.find((t) => hostAbove(l, t.grid) === void 0);
			if (inMain) items.push({
				label: v.messages.board.target(),
				run: run(inMain)
			});
			const boards = cells.filter((t) => hostAbove(l, t.grid) !== void 0);
			const boardNames = withPlace(boards.map((t) => t.grid), () => v.messages.board.target());
			for (const t of boards) items.push({
				label: boardNames.get(t.grid),
				run: run(t)
			});
			const sheet = all.find((t) => t.kind === "sheet");
			if (sheet) items.push({
				label: v.messages.sheet.target(),
				run: run(sheet)
			});
			const float = all.find((t) => t.kind === "float");
			if (float) items.push({
				label: v.messages.window.floating(),
				run: run(float)
			});
			const win = all.find((t) => t.kind === "window");
			if (win) items.push({
				label: v.messages.separate.target(),
				run: run(win)
			});
			if (within.length) items.push({
				label: m.inGroup(),
				submenu: () => within
			});
			return items;
		}
		/**
		* «Before X» and «At the end» within the panel's own group. The target index
		* counts every other tab; the labels name only tabs the user sees, one entry
		* per visible result, and add the position when two names are the same.
		*/
		orderItems(instance, all, run) {
			const v = this.v;
			const m = v.messages.menu;
			const l = v.layout();
			const order = all.filter((t) => t.kind === "group" && t.index !== void 0);
			const own = order[0]?.group;
			const g = own ? l.nodes[own] : void 0;
			if (!own || g?.kind !== "tabs") return [];
			const others = g.children.flatMap((c) => {
				const p = l.nodes[c];
				return p?.kind === "panel" && p.instance !== instance ? [p.instance] : [];
			});
			const seen = new Set(v.groups.get(own)?.visibleInstances() ?? []);
			const visible = others.filter((x) => seen.has(x));
			const nowAt = [...seen].indexOf(instance);
			const nowBefore = nowAt >= 0 ? [...seen][nowAt + 1] ?? null : void 0;
			const used = /* @__PURE__ */ new Set();
			const picks = [];
			for (const t of order) {
				const before = others.slice(t.index).find((x) => seen.has(x)) ?? null;
				if (before === nowBefore || used.has(before)) continue;
				used.add(before);
				picks.push({
					before,
					t
				});
			}
			const names = /* @__PURE__ */ new Map();
			for (const x of visible) {
				const n = v.panelName(x).text;
				names.set(n, (names.get(n) ?? 0) + 1);
			}
			return picks.map(({ before, t }) => {
				if (before === null) return {
					label: m.atEnd(),
					run: run(t)
				};
				const name = v.panelName(before).text;
				return {
					label: (names.get(name) ?? 0) > 1 ? m.beforeAt(name, [...seen].indexOf(before) + 1) : m.before(name),
					run: run(t)
				};
			});
		}
		/** Targets whose result this renderer can paint (`diseno-dom.md`, 3). */
		paintable(t) {
			const v = this.v;
			const node = t.kind === "group" ? t.group : t.kind === "beside" ? t.node : t.kind === "cell" ? t.grid : t.kind === "tile" ? t.mosaic : t.kind === "root" ? t.root : void 0;
			const hosts = node === void 0 ? [] : hostChain(v.layout(), node);
			if (hosts.length) return hosts.every((h) => v.isKnown(h));
			if (t.kind === "group" || t.kind === "beside") {
				const id = t.kind === "group" ? t.group : t.node;
				return !!v.groups.get(id) || !!v.nodeEl(id)?.isConnected || t.kind === "group" && !!v.edges.buttonOf(id);
			}
			if (t.kind === "zone") return true;
			if (t.kind === "float") return v.places.has("floating");
			if (t.kind === "edge") return v.places.has("edge");
			if (t.kind === "sheet") return v.places.has("sheet");
			if (t.kind === "window") return v.places.has("window");
			if (t.kind === "cell") return !!v.board.el(t.grid);
			if (t.kind === "tile") return !!v.mosaics.el(t.mosaic);
			return false;
		}
		/** «More»: a search box over the group's tabs, recent first (`spec-dom.md`, 3). */
		openPicker(anchor, group) {
			const v = this.v;
			this.closePicker(false);
			const gv = v.groups.get(group);
			if (!gv) return;
			const recent = v.recent.get(group) ?? [];
			const order = (ids) => [...ids].sort((a, b) => rank(a) - rank(b));
			const rank = (id) => {
				const i = recent.indexOf(id);
				return i < 0 ? recent.length + gv.visibleInstances().indexOf(id) : i;
			};
			const doc = anchor.ownerDocument;
			const box = doc.createElement("div");
			box.className = "tsl-picker";
			box.dataset.tsl = "picker";
			box.lang = v.lang;
			box.setAttribute("popover", "manual");
			const input = doc.createElement("input");
			input.className = "tsl-picker-input";
			input.setAttribute("role", "combobox");
			input.setAttribute("aria-expanded", "true");
			input.setAttribute("aria-autocomplete", "list");
			input.setAttribute("aria-label", v.messages.searchPanels());
			input.dir = "auto";
			const list = doc.createElement("div");
			list.className = "tsl-picker-list";
			list.setAttribute("role", "listbox");
			list.id = `tsl-picker-${++uid$4}`;
			list.setAttribute("aria-label", v.groupName(group));
			input.setAttribute("aria-controls", list.id);
			box.append(input, list);
			let current = 0;
			let shown = [];
			const draw = () => {
				const q = input.value.trim().toLocaleLowerCase(v.lang);
				shown = order(gv.visibleInstances()).filter((id) => v.panelName(id).text.toLocaleLowerCase(v.lang).includes(q));
				current = Math.min(current, Math.max(0, shown.length - 1));
				list.replaceChildren(...shown.map((id, i) => {
					const o = doc.createElement("div");
					o.className = "tsl-option";
					o.setAttribute("role", "option");
					o.id = `${list.id}-${i}`;
					o.dir = "auto";
					o.textContent = v.panelName(id).text;
					o.setAttribute("aria-selected", String(i === current));
					o.addEventListener("pointerdown", (e) => e.preventDefault());
					o.addEventListener("click", () => choose(id));
					return o;
				}));
				const cur = list.children[current];
				if (cur) input.setAttribute("aria-activedescendant", cur.id);
				else input.removeAttribute("aria-activedescendant");
			};
			const choose = (id) => {
				this.closePicker(false);
				v.act({
					type: "panel.activate",
					instance: id
				});
				gv.noteRecent(id);
				v.focusTab(id);
			};
			input.addEventListener("input", () => {
				current = 0;
				draw();
			});
			input.addEventListener("keydown", (e) => {
				if (e.key === "ArrowDown") current = Math.min(current + 1, shown.length - 1);
				else if (e.key === "ArrowUp") current = Math.max(current - 1, 0);
				else if (e.key === "Enter") {
					const id = shown[current];
					if (id) choose(id);
				} else if (e.key === "Escape") {
					e.stopPropagation();
					this.closePicker(true, anchor);
				} else if (e.key === "Tab") {
					this.closePicker(false);
					return;
				} else return;
				e.preventDefault();
				draw();
			});
			input.addEventListener("blur", () => afterPaint(v.winOf(box), () => this.picker === box && !box.contains(doc.activeElement) && this.closePicker(false)));
			v.surfaceOf(anchor).container.append(box);
			try {
				box.showPopover();
			} catch {}
			const r = anchor.getBoundingClientRect();
			const bw = box.getBoundingClientRect().width;
			const x = v.rtl() ? r.left : r.right - bw;
			Object.assign(box.style, {
				position: "fixed",
				left: `${Math.max(0, Math.round(x))}px`,
				top: `${Math.round(r.bottom)}px`,
				margin: "0"
			});
			this.picker = box;
			draw();
			focusEl(input);
		}
		closePicker(refocus, back) {
			if (!this.picker) return;
			this.picker.remove();
			this.picker = null;
			if (refocus && back) focusEl(back);
		}
	};
	// ../dom/dist/measure.js
	/** Observe the container; `onSize` runs after the core has the new size. Returns the cleanup. */
	function measure(dock, container, onSize) {
		const win = container.ownerDocument.defaultView;
		if (!win) return () => {};
		const ro = new win.ResizeObserver((entries) => {
			const box = entries[entries.length - 1]?.contentBoxSize?.[0];
			if (!box || !(box.inlineSize > 0)) return;
			dock.setViewport({
				width: box.inlineSize,
				height: box.blockSize
			});
			onSize({
				inline: box.inlineSize,
				block: box.blockSize
			});
		});
		ro.observe(container);
		return () => ro.disconnect();
	}
	// ../dom/dist/print.js
	function setupPrint(v, s = v.main) {
		const inHere = (el) => el.ownerDocument === s.doc;
		const before = () => {
			const visible = v.dock.visiblePanels();
			const chosen = v.options.print ? v.options.print(visible) : visible;
			const set = new Set(chosen);
			for (const [id, rec] of v.hosts.recs) if (inHere(rec.panel)) rec.panel.toggleAttribute("data-tsl-print", set.has(id));
			s.container.toggleAttribute("data-tsl-printing", true);
		};
		const after = () => {
			for (const rec of v.hosts.recs.values()) if (inHere(rec.panel)) rec.panel.removeAttribute("data-tsl-print");
			s.container.removeAttribute("data-tsl-printing");
		};
		s.win.addEventListener("beforeprint", before);
		s.win.addEventListener("afterprint", after);
		return () => {
			s.win.removeEventListener("beforeprint", before);
			s.win.removeEventListener("afterprint", after);
		};
	}
	// ../dom/dist/render/renderers.js
	const plain = (id) => ({
		id,
		paint: (ctx, node) => ctx.node(node)
	});
	/** The zone every stack under a node shares, or undefined. */
	function zoneOf(l, id) {
		const n = l.nodes[id];
		if (!n) return void 0;
		if (n.kind === "tabs") return n.zone;
		if (!("children" in n) || n.children.length === 0) return void 0;
		const zones = new Set(n.children.map((c) => zoneOf(l, c)));
		return zones.size === 1 ? [...zones][0] : void 0;
	}
	/** The built-in renderers: `free`, `fixed` and `zones`. */
	const builtinRenderers = [
		plain("free"),
		plain("fixed"),
		{
			id: "zones",
			paint(ctx, id) {
				const el = ctx.node(id);
				const l = ctx.layout;
				const zone = zoneOf(l, id);
				const parent = l.nodes[id]?.parent;
				const top = zone !== void 0 && (parent == null || l.nodes[parent]?.kind === "root" || zoneOf(l, parent) !== zone);
				const shown = l.nodes[id]?.kind !== "tabs" || l.nodes[id].children.length > 0 || l.nodes[id].role === "documents";
				ctx.region(el, top && shown ? ctx.messages.zoneName(zone) : null);
				return el;
			}
		}
	];
	// ../dom/dist/tooltip.js
	/**
	* Tooltips for icon-only buttons and cut names, following WCAG 1.4.13
	* (`spec-dom.md`, 3): they also show on keyboard focus, never cover their
	* element, the pointer can move onto them, they stay until the pointer or
	* focus leaves, and Escape dismisses them without moving anything.
	*
	* Elements opt in with `data-tsl-tip` (the text). With `data-tsl-tip-cut`
	* the tip shows only while the element's `.tsl-name` is cut short. The tip
	* repeats what the accessible name or description already says, so it is
	* hidden from assistive technology.
	*/
	const HOVER_DELAY = 500;
	const LEAVE_GRACE = 150;
	const GAP = 4;
	var Tooltip = class {
		el;
		win;
		target = null;
		showTimer = 0;
		hideTimer = 0;
		cleanups = [];
		constructor(container) {
			const doc = container.ownerDocument;
			const win = doc.defaultView;
			if (!win) throw new Error("tessellae: the container has no window");
			this.win = win;
			this.el = doc.createElement("div");
			this.el.className = "tsl-tooltip";
			this.el.dataset.tsl = "tooltip";
			this.el.setAttribute("role", "tooltip");
			this.el.setAttribute("aria-hidden", "true");
			this.el.setAttribute("popover", "manual");
			container.append(this.el);
			const on = (t, type, fn, capture = false) => {
				t.addEventListener(type, fn, capture);
				this.cleanups.push(() => t.removeEventListener(type, fn, capture));
			};
			on(container, "pointerover", (e) => {
				const t = this.tipOf(e.target);
				if (t === this.target) return this.cancelHide();
				if (t) this.schedule(t);
			});
			on(container, "pointerout", (e) => {
				const to = e.relatedTarget;
				if (this.target && to && (this.target.contains(to) || this.el.contains(to))) return;
				this.cancelShow();
				if (this.target) this.scheduleHide();
			});
			on(this.el, "pointerenter", () => this.cancelHide());
			on(this.el, "pointerleave", () => this.scheduleHide());
			on(container, "focusin", (e) => {
				const t = this.tipOf(e.target);
				if (t && t.matches(":focus-visible")) this.show(t);
				else if (this.target && !this.target.matches(":hover")) this.hide();
			});
			on(container, "focusout", (e) => {
				if (this.target && isNode(e.target) && this.target.contains(e.target) && !this.target.matches(":hover")) this.hide();
			});
			on(doc, "keydown", (e) => {
				if (e.key !== "Escape" || !this.target) return;
				const own = this.target.contains(doc.activeElement);
				this.hide();
				if (own) {
					e.preventDefault();
					e.stopPropagation();
				}
			}, true);
			on(doc, "pointerdown", () => this.hide(), true);
		}
		get visible() {
			return this.target !== null;
		}
		tipOf(node) {
			if (!isNode(node) || node.nodeType !== 1) return null;
			const t = node.closest("[data-tsl-tip]");
			if (!t || !t.dataset.tslTip) return null;
			if (t.dataset.tslTipCut !== void 0) {
				const parts = [...t.querySelectorAll(".tsl-part")];
				if (!parts.length) parts.push(t.querySelector(".tsl-name") ?? t);
				if (!parts.some((x) => this.isCut(x))) return null;
			}
			return t;
		}
		isCut(el) {
			return (el.ownerDocument.defaultView ?? this.win).getComputedStyle(el).writingMode !== "horizontal-tb" ? el.scrollHeight > el.clientHeight + 1 : el.scrollWidth > el.clientWidth + 1;
		}
		schedule(t) {
			this.cancelShow();
			this.cancelHide();
			if (this.target) return this.show(t);
			this.showTimer = this.win.setTimeout(() => this.show(t), HOVER_DELAY);
		}
		show(t) {
			this.cancelShow();
			this.cancelHide();
			if (!t.isConnected || !this.el.isConnected) return this.hide();
			this.target = t;
			this.el.textContent = t.dataset.tslTip ?? "";
			this.el.dir = "auto";
			const lang = t.closest("[lang]")?.lang;
			if (lang) this.el.lang = lang;
			if (!this.el.matches(":popover-open")) this.el.showPopover();
			this.place(t);
		}
		/** Below the element, or above when there is no room; never over it. */
		place(t) {
			const r = t.getBoundingClientRect();
			const tip = this.el.getBoundingClientRect();
			const vw = this.win.innerWidth;
			const vh = this.win.innerHeight;
			let top = r.bottom + GAP;
			if (top + tip.height > vh && r.top - GAP - tip.height >= 0) top = r.top - GAP - tip.height;
			let left = r.left + r.width / 2 - tip.width / 2;
			left = Math.max(GAP, Math.min(left, vw - tip.width - GAP));
			this.el.style.left = `${left}px`;
			this.el.style.top = `${top}px`;
		}
		hide() {
			this.cancelShow();
			this.cancelHide();
			if (!this.target) return;
			this.target = null;
			if (this.el.matches(":popover-open")) this.el.hidePopover();
		}
		scheduleHide() {
			this.cancelHide();
			this.hideTimer = this.win.setTimeout(() => this.hide(), LEAVE_GRACE);
		}
		cancelShow() {
			if (this.showTimer) this.win.clearTimeout(this.showTimer);
			this.showTimer = 0;
		}
		cancelHide() {
			if (this.hideTimer) this.win.clearTimeout(this.hideTimer);
			this.hideTimer = 0;
		}
		dispose() {
			this.hide();
			for (const c of this.cleanups) c();
			this.el.remove();
		}
	};
	/** A node of any window: `instanceof Node` fails across windows (`spec-dom.md`, 9). */
	function isNode(x) {
		return !!x && typeof x === "object" && typeof x.nodeType === "number";
	}
	// ../dom/dist/drag/autoscroll.js
	/** Distance from the edge at which it starts, px; at most a quarter of the height. */
	const ZONE = 40;
	/** Px per frame at the edge itself. */
	const SPEED = 14;
	var AutoScroll = class {
		frame = 0;
		win = null;
		at = null;
		box = null;
		moved;
		/** `moved`: after each scroll, with the pointer where it was: what is under it changed. */
		constructor(moved) {
			this.moved = moved;
		}
		/** The pointer moved: the box that may scroll under it, or null. */
		over(box, at) {
			this.at = at;
			this.box = box;
			if (!this.speed()) this.stop();
			else if (!this.frame) this.next();
		}
		stop() {
			if (this.frame) this.win?.cancelAnimationFrame(this.frame);
			this.frame = 0;
		}
		next() {
			this.win = this.box?.ownerDocument.defaultView ?? null;
			this.frame = this.win?.requestAnimationFrame(() => this.step()) ?? 0;
		}
		step() {
			this.frame = 0;
			const { box, at } = this;
			const by = this.speed();
			if (!box || !at || !by) return;
			const was = box.scrollTop;
			box.scrollTop += by;
			if (box.scrollTop === was) return;
			this.moved(at);
			if (!this.frame && this.speed()) this.next();
		}
		speed() {
			const { box, at } = this;
			if (!box || !at || box.scrollHeight <= box.clientHeight) return 0;
			const r = box.getBoundingClientRect();
			if (at.clientX < r.left || at.clientX > r.right || at.clientY < r.top || at.clientY > r.bottom) return 0;
			const zone = Math.min(ZONE, r.height / 4);
			const up = at.clientY - r.top;
			const down = r.bottom - at.clientY;
			const part = up < zone ? -(1 - up / zone) : down < zone ? 1 - down / zone : 0;
			return part === 0 ? 0 : Math.sign(part) * Math.max(1, Math.round(Math.abs(part) * SPEED));
		}
	};
	// ../dom/dist/drag/move.js
	/**
	* Dragging a tab or a whole group with the pointer (`diseno-arrastre.md`).
	* Only the core's targets: a compass over the group under the pointer (inside
	* and its four sides) and on the edges of the layout, drawn with the valid
	* ones only; over a tab strip, insertion at that place with a line. A copy
	* follows the pointer. The drop is the same command as «Move…», announced
	* the same way. Escape cancels.
	*/
	const SIDES = [
		"block-start",
		"inline-end",
		"block-end",
		"inline-start"
	];
	const CELL = 36;
	/** Thickness of the drop strips of the edges. */
	const BAND = 8;
	var MoveDrag = class {
		v;
		what = null;
		targets = [];
		ghost = null;
		compass = null;
		edges = null;
		line = null;
		over = null;
		edgeRoot = null;
		/** The docks under the pointer, from the outermost in: the last one rules (`diseno-presentaciones.md`, 10, 15). */
		docks = [];
		/** The dock its edges are drawn for. */
		edgeDock;
		edgeSpots = [];
		groupSpots = [];
		/** The buttons of groups hidden in the edges: a drop there goes into the group, without peeking it, whose top layer would cover the compass and the copy. */
		buttonSpots = [];
		chosen = null;
		/** The window the drag happens in: pointer events do not cross windows (`diseno-presentaciones.md`, 6, 6). */
		surf;
		scroll;
		constructor(v) {
			this.v = v;
			this.surf = v.main;
			this.scroll = new AutoScroll((at) => {
				if (!this.what) return;
				this.over = null;
				this.drawCompass(null);
				this.edgeRoot = null;
				this.edges?.remove();
				this.edges = null;
				this.move(at);
			});
		}
		/** What scrolls under a point, the innermost first: a board or grid, or a nested dock that does not fit. */
		boxAt(x, y) {
			const v = this.v;
			const l = v.layout();
			const root = this.rootAt(x, y);
			const docks = [...this.docks].reverse();
			for (const dock of [...docks, void 0]) {
				for (const n of Object.values(l.nodes)) {
					const el = n.kind === "mosaic" ? v.mosaics.el(n.id) : n.kind === "grid" ? v.board.el(n.id) : void 0;
					if (!el || el.ownerDocument !== this.surf.doc || !this.isIn(n.id, root, dock)) continue;
					const r = el.getBoundingClientRect();
					if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
					if (dock === void 0 || el.scrollHeight > el.clientHeight) return el;
				}
				const body = dock === void 0 ? null : v.nested.bodyEl(dock);
				if (body && body.scrollHeight > body.clientHeight) return body;
			}
			return null;
		}
		/** The node is in the dock of that host, or in that root itself without one. */
		isIn(node, root, dock) {
			const l = this.v.layout();
			return hostAbove(l, node) === dock && (root === null || outerRoot(l, node)?.id === root);
		}
		/** Instances being moved: their own docks are no target. */
		moving() {
			const l = this.v.layout();
			const what = this.what;
			if (!what || "panelType" in what) return /* @__PURE__ */ new Set();
			if ("instance" in what) return /* @__PURE__ */ new Set([what.instance]);
			const g = l.nodes[what.group];
			const out = /* @__PURE__ */ new Set();
			if (g?.kind === "tabs") for (const c of g.children) {
				const p = l.nodes[c];
				if (p?.kind === "panel") out.add(p.instance);
			}
			return out;
		}
		/** The root under a point in the drag's window: the separate window's, or the front floating one or the main. */
		rootAt(x, y) {
			return this.surf.root ?? this.v.floats.rootAt(x, y);
		}
		get active() {
			return this.what !== null;
		}
		/**
		* Start showing targets for `what`. A panel type not open yet comes from
		* outside (native drop): the browser draws its own copy, so none here.
		*/
		start(what, at) {
			const v = this.v;
			const fresh = "panelType" in what;
			if (!fresh && v.lockedOut("instance" in what ? "panel.move" : "group.move")) {
				const from = at.target;
				v.lockedRefusal({
					x: at.clientX,
					y: at.clientY
				}, from?.ownerDocument ?? v.doc);
				return false;
			}
			const node = fresh ? void 0 : "instance" in what ? panelNode(v.layout(), what.instance)?.id : what.group;
			if (!fresh && !v.dock.permits("instance" in what ? "panel.move" : "group.move", node)) return false;
			let targets = v.dock.targets(what).filter((t) => v.menuBuilders.paintable(t));
			if (v.mobile.active && !fresh) {
				const own = "instance" in what ? v.groupOfInstance(what.instance) : null;
				targets = own ? targets.filter((t) => t.kind === "group" && t.group === own) : [];
			}
			if (!targets.length) return false;
			if (v.menus.isOpen) v.menus.close(false);
			const from = at.target;
			this.surf = v.surfaceOf(from && typeof from.nodeType === "number" ? from : null);
			this.what = what;
			this.targets = targets;
			v.dragging(true);
			this.ghost = fresh ? null : this.makeGhost(what);
			this.move(at);
			return true;
		}
		move(at) {
			if (!this.what) return;
			const v = this.v;
			const c = this.surf.container.getBoundingClientRect();
			if (this.ghost) Object.assign(this.ghost.style, {
				left: `${at.clientX - c.left + 12}px`,
				top: `${at.clientY - c.top + 12}px`
			});
			const root = this.rootAt(at.clientX, at.clientY);
			this.docks = v.nested.under(at.clientX, at.clientY, this.surf.doc, root, this.moving());
			const dock = this.docks[this.docks.length - 1];
			if (!this.edges || root !== this.edgeRoot || dock !== this.edgeDock) {
				this.edgeRoot = root;
				this.edgeDock = dock;
				this.drawEdges(root, dock);
			}
			const g = this.groupAt(at.clientX, at.clientY);
			if (g !== this.over) {
				this.over = g;
				this.drawCompass(g);
			}
			this.choose(at.clientX, at.clientY);
			this.scroll.over(this.boxAt(at.clientX, at.clientY), at);
		}
		/** The target under the pointer now, if any. */
		get target() {
			return this.chosen?.target ?? null;
		}
		/** Stop and clear; returns where it would land, or null when cancelled or over nothing. */
		stop(cancelled) {
			const t = cancelled ? null : this.target;
			this.cleanup();
			return t;
		}
		/**
		* End of a tab or group drag: the same command as «Move…». With Shift held
		* at the drop, it floats there instead (`diseno-presentaciones.md`, 5, 14).
		*/
		end(cancelled, e) {
			const v = this.v;
			const what = this.what;
			const canFloat = this.targets.some((t) => t.kind === "float");
			if (!cancelled && e?.shiftKey && what && !("panelType" in what) && canFloat) {
				this.cleanup();
				v.floats.float(what, {
					x: e.clientX,
					y: e.clientY
				}, true);
				return;
			}
			const to = this.stop(cancelled);
			if (!to || !what || "panelType" in what) return;
			if (("instance" in what ? v.act({
				type: "panel.move",
				instance: what.instance,
				to
			}, { gesture: true }) : v.act({
				type: "group.move",
				group: what.group,
				to
			}, { gesture: true })).status !== "applied") return;
			const hidden = to.kind === "group" && v.dock.state.view.peek !== to.group ? v.edges.buttonOf(to.group) : null;
			if ("instance" in what) {
				v.act({
					type: "panel.activate",
					instance: what.instance
				});
				afterPaint(v.activeWin(), () => hidden ? v.edges.focusButton(to.kind === "group" ? to.group : "") : v.focusTab(what.instance));
			} else afterPaint(v.activeWin(), () => v.focusGroup(what.group));
		}
		cleanup() {
			const v = this.v;
			for (const el of [
				this.ghost,
				this.compass,
				this.edges,
				this.line
			]) el?.remove();
			this.ghost = this.compass = this.edges = this.line = null;
			this.scroll.stop();
			this.what = null;
			this.targets = [];
			this.edgeSpots = [];
			this.groupSpots = [];
			for (const s of this.buttonSpots) s.cell?.removeAttribute("data-on");
			this.buttonSpots = [];
			this.chosen = null;
			this.over = null;
			this.edgeRoot = null;
			this.edgeDock = void 0;
			this.docks = [];
			v.preview(null);
			v.dragging(false);
			v.board.endDrops();
		}
		/** The copy that follows the pointer: the tab, or the group with its name and tabs; marked with a border. */
		makeGhost(what) {
			const v = this.v;
			const el = v.layer("tsl-ghost", this.surf.container);
			el.lang = v.lang;
			if ("instance" in what) {
				el.textContent = v.panelName(what.instance).text;
				return el;
			}
			const title = v.doc.createElement("strong");
			title.textContent = v.groupName(what.group);
			const list = v.doc.createElement("span");
			list.textContent = (v.groups.get(what.group)?.visibleInstances() ?? []).map((i) => v.panelName(i).text).join(", ");
			el.append(title, list);
			return el;
		}
		/** The group under the pointer: in the front window there, else in the main root; of the innermost dock there. */
		groupAt(x, y) {
			const v = this.v;
			const root = this.rootAt(x, y);
			const dock = this.docks[this.docks.length - 1];
			const l = v.layout();
			const roots = root !== null && root === mainRoot(l)?.id ? [root, ...rootsOf(l).flatMap((r) => r.place.type === "edge" ? [r.id] : [])] : [root];
			for (const [id, g] of v.groups) {
				if (!g.el.isConnected || g.el.hasAttribute("inert") || g.el.ownerDocument !== this.surf.doc) continue;
				if (!roots.some((r) => this.isIn(id, r, dock))) continue;
				const r = g.el.getBoundingClientRect();
				if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return id;
			}
			return null;
		}
		has(t) {
			return this.targets.find((x) => JSON.stringify(x) === JSON.stringify(t));
		}
		/** Compass over a group: inside and its four sides, the valid ones only. */
		drawCompass(group) {
			const v = this.v;
			this.compass?.remove();
			this.compass = null;
			this.groupSpots = [];
			if (!group) return;
			const gel = v.groups.get(group)?.el;
			if (!gel) return;
			const r = gel.getBoundingClientRect();
			const c = this.surf.container.getBoundingClientRect();
			const box = v.layer("tsl-compass", this.surf.container);
			this.compass = box;
			const cx = r.left + r.width / 2;
			const cy = r.top + r.height / 2;
			const add = (t, dx, dy, side) => {
				const b = v.doc.createElement("span");
				b.className = "tsl-compass-cell";
				if (side) b.dataset.side = side;
				else b.dataset.side = "center";
				Object.assign(b.style, {
					left: `${cx - c.left + dx - CELL / 2}px`,
					top: `${cy - c.top + dy - CELL / 2}px`,
					width: `${CELL}px`,
					height: `${CELL}px`
				});
				box.append(b);
				this.groupSpots.push({
					rect: new DOMRect(cx + dx - CELL / 2, cy + dy - CELL / 2, CELL, CELL),
					target: t,
					el: gel,
					cell: b,
					...side ? { side } : {}
				});
			};
			const inside = this.has({
				kind: "group",
				group
			});
			if (inside) add(inside, 0, 0);
			const rtl = v.rtl();
			const tiles = this.what ? v.mosaics.sides(group, this.what) : [];
			for (const side of SIDES) {
				const [axis, s] = side.split("-");
				const tile = tiles.find((x) => x.axis === axis && x.side === s)?.target;
				const t = this.has({
					kind: "beside",
					node: group,
					axis,
					side: s
				}) ?? (tile && this.has(tile));
				if (!t) continue;
				add(t, axis === "inline" ? s === "end" !== rtl ? 40 : -40 : 0, axis === "block" ? s === "end" ? 40 : -40 : 0, side);
			}
			this.stripSpots(group);
		}
		/** Over a tab strip: insertion at that place. */
		stripSpots(group) {
			const v = this.v;
			const gel = v.groups.get(group)?.el;
			const list = v.groups.get(group)?.headerEl.querySelector(".tsl-tablist:not(.tsl-pinned):not([hidden])");
			if (!gel || !list || gel.hasAttribute("data-tsl-single")) return;
			if (!this.targets.some((t) => t.kind === "group" && t.group === group)) return;
			this.groupSpots.push({
				rect: list.getBoundingClientRect(),
				target: {
					kind: "group",
					group
				},
				el: list,
				strip: true
			});
		}
		/** Compass on the edges of the root or nested dock under the pointer, where it offers sides of its whole layout. */
		drawEdges(root, dock) {
			const v = this.v;
			this.edges?.remove();
			this.edgeSpots = [];
			const box = v.layer("tsl-compass tsl-compass-edges", this.surf.container);
			this.edges = box;
			const c = this.surf.container.getBoundingClientRect();
			const rtl = v.rtl();
			const l = v.layout();
			const body = dock === void 0 ? null : v.nested.bodyEl(dock);
			const whole = dock === void 0 ? void 0 : this.has({
				kind: "root",
				root: nestedRoot(l, dock)?.id ?? ""
			});
			if (body && whole) this.edgeSpots.push({
				rect: body.getBoundingClientRect(),
				target: whole,
				el: body
			});
			const seen = body?.getBoundingClientRect();
			for (const t of this.targets) {
				if (t.kind !== "beside" || v.groups.has(t.node)) continue;
				if (!this.isIn(t.node, root, dock)) continue;
				if (l.nodes[t.node]?.kind === "mosaic" && l.nodes[l.nodes[t.node]?.parent ?? ""]?.kind !== "root") continue;
				const el = v.nodeEl(t.node);
				if (!el) continue;
				const r = seen ?? el.getBoundingClientRect();
				const physicalRight = t.side === "end" !== rtl;
				const x = t.axis === "inline" ? physicalRight ? r.right - CELL - 4 : r.left + 4 : r.left + r.width / 2 - CELL / 2;
				const y = t.axis === "block" ? t.side === "end" ? r.bottom - CELL - 4 : r.top + 4 : r.top + r.height / 2 - CELL / 2;
				const side = `${t.axis}-${t.side}`;
				const b = v.doc.createElement("span");
				b.className = "tsl-compass-cell";
				b.dataset.side = side;
				b.dataset.edge = "";
				Object.assign(b.style, {
					left: `${x - c.left}px`,
					top: `${y - c.top}px`,
					width: `${CELL}px`,
					height: `${CELL}px`
				});
				box.append(b);
				this.edgeSpots.push({
					rect: new DOMRect(x, y, CELL, CELL),
					target: t,
					el,
					side,
					cell: b
				});
			}
			const frame = this.surf === v.main ? v.edges.frame : null;
			if (!frame?.isConnected) return;
			const f = frame.getBoundingClientRect();
			for (const t of this.targets) {
				if (t.kind !== "edge") continue;
				const dir = edgeDirection(t.side, rtl);
				const rect = dir === "left" ? new DOMRect(f.left, f.top, BAND, f.height) : dir === "right" ? new DOMRect(f.right - BAND, f.top, BAND, f.height) : dir === "above" ? new DOMRect(f.left, f.top, f.width, BAND) : new DOMRect(f.left, f.bottom - BAND, f.width, BAND);
				const b = v.doc.createElement("span");
				b.className = "tsl-edge-drop";
				b.dataset.side = t.side;
				Object.assign(b.style, {
					left: `${rect.left - c.left}px`,
					top: `${rect.top - c.top}px`,
					width: `${rect.width}px`,
					height: `${rect.height}px`
				});
				box.append(b);
				this.edgeSpots.push({
					rect,
					target: t,
					el: b,
					cell: b
				});
			}
		}
		choose(x, y) {
			const v = this.v;
			const inRect = (r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
			this.buttonSpots = v.edges.buttonsIn(this.surf.doc).flatMap(([g, b]) => {
				const t = this.has({
					kind: "group",
					group: g
				});
				return t ? [{
					rect: b.getBoundingClientRect(),
					target: t,
					el: b,
					cell: b
				}] : [];
			});
			const all = [
				...this.buttonSpots,
				...this.groupSpots,
				...this.edgeSpots
			];
			const cell = all.find((s) => !s.strip && inRect(s.rect));
			const strip = cell ? void 0 : all.find((s) => s.strip && inRect(s.rect));
			let spot = cell ?? null;
			if (strip?.target.kind === "group") spot = this.insertion(strip.target.group, strip.el, x, y);
			if (!spot) spot = this.boardSpot(x, y);
			else v.board.hideDrops();
			for (const s of all) s.cell?.toggleAttribute("data-on", s === spot);
			this.chosen = spot;
			if (!spot) {
				v.preview(null);
				this.showLine(null);
				return;
			}
			if (spot.strip) {
				v.preview(null);
				return;
			}
			this.showLine(null);
			v.preview(spot.side ? {
				el: spot.el,
				side: spot.side
			} : { el: spot.el });
		}
		/** A board under the pointer that takes a new widget: its cell there, shown as the drop spot. */
		boardSpot(x, y) {
			const v = this.v;
			const what = this.what;
			if (!what) return null;
			for (const t of this.targets) {
				if (t.kind !== "cell" || hostAbove(v.layout(), t.grid) !== this.docks[this.docks.length - 1]) continue;
				const board = v.board.el(t.grid);
				if (!board || board.ownerDocument !== this.surf.doc) continue;
				const cell = v.board.dropCell(t.grid, what, {
					clientX: x,
					clientY: y
				});
				if (!cell) continue;
				this.showLine(null);
				return {
					rect: board.getBoundingClientRect(),
					target: {
						kind: "cell",
						grid: t.grid,
						cell
					},
					el: board,
					strip: true
				};
			}
			v.board.hideDrops();
			return null;
		}
		/**
		* Where a tab lands in a strip. In its own group the index counts the other
		* tabs, as the core's reorder targets do; in another group it is a place in
		* the group's tabs, validated by the core (`diseno-arrastre.md`, 2).
		*/
		insertion(group, list, x, y) {
			const v = this.v;
			const what = this.what;
			if (!what) return null;
			const l = v.layout();
			const node = l.nodes[group];
			if (node?.kind !== "tabs") return null;
			const vertical = list.getAttribute("aria-orientation") === "vertical";
			const rtl = v.rtl();
			const moving = "instance" in what ? what.instance : null;
			const tabs = [...list.querySelectorAll("[role=\"tab\"]")].filter((t) => t.dataset.tslInstance !== moving);
			let before = null;
			for (const t of tabs) {
				const r = t.getBoundingClientRect();
				const mid = vertical ? r.top + r.height / 2 : r.left + r.width / 2;
				const p = vertical ? y : x;
				if (vertical || !rtl ? p < mid : p > mid) {
					before = t;
					break;
				}
			}
			const order = node.children.flatMap((c) => {
				const p = l.nodes[c];
				return p?.kind === "panel" && p.instance !== moving ? [p.instance] : [];
			});
			const index = before ? order.indexOf(before.dataset.tslInstance) : order.length;
			if (index < 0) return null;
			const t = {
				kind: "group",
				group,
				index
			};
			if (!(moving && panelNode(l, moving)?.parent === group ? !!this.has(t) : !!this.has({
				kind: "group",
				group
			}) && v.dock.checkTarget(what, t))) {
				this.showLine(null);
				return null;
			}
			this.showLine({
				list,
				before,
				vertical,
				rtl,
				last: tabs[tabs.length - 1] ?? null
			});
			return {
				rect: list.getBoundingClientRect(),
				target: t,
				el: list,
				strip: true
			};
		}
		/** The line that marks where the tab will land (`prd.md`, Pestañas). */
		showLine(at) {
			const v = this.v;
			if (!at) {
				this.line?.remove();
				this.line = null;
				return;
			}
			this.line ??= v.layer("tsl-insert", this.surf.container);
			const c = this.surf.container.getBoundingClientRect();
			const lr = at.list.getBoundingClientRect();
			const rr = (at.before ?? at.last)?.getBoundingClientRect() ?? lr;
			this.line.dataset.axis = at.vertical ? "block" : "inline";
			if (at.vertical) {
				const yy = at.before ? rr.top : rr.bottom;
				Object.assign(this.line.style, {
					left: `${lr.left - c.left}px`,
					width: `${lr.width}px`,
					top: `${yy - c.top - 1}px`,
					height: ""
				});
			} else {
				const startEdge = at.rtl ? rr.right : rr.left;
				const endEdge = at.rtl ? rr.left : rr.right;
				const xx = at.before ? startEdge : endEdge;
				Object.assign(this.line.style, {
					top: `${rr.top - c.top}px`,
					height: `${rr.height}px`,
					left: `${xx - c.left - 1}px`,
					width: ""
				});
			}
		}
	};
	/** Offset of each new window from the one before. */
	const CASCADE = 24;
	/** Never smaller than this, whatever the content asks. */
	const FLOOR = {
		inline: 120,
		block: 64
	};
	const EDGES = [
		{
			inline: 0,
			block: -1
		},
		{
			inline: 0,
			block: 1
		},
		{
			inline: -1,
			block: 0
		},
		{
			inline: 1,
			block: 0
		},
		{
			inline: -1,
			block: -1
		},
		{
			inline: 1,
			block: -1
		},
		{
			inline: -1,
			block: 1
		},
		{
			inline: 1,
			block: 1
		}
	];
	const edgeName = (e) => [e.block ? e.block < 0 ? "block-start" : "block-end" : "", e.inline ? e.inline < 0 ? "inline-start" : "inline-end" : ""].filter(Boolean).join(" ");
	const sameRect = (a, b) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
	/** Keep a rect inside the dock: smaller if it does not fit, then moved in (`spec-dom.md`, 9). */
	function clampRect(r, space) {
		const width = Math.max(1, Math.min(r.width, space.inline));
		const height = Math.max(1, Math.min(r.height, space.block));
		const x = Math.min(Math.max(0, r.x), Math.max(0, space.inline - width));
		const y = Math.min(Math.max(0, r.y), Math.max(0, space.block - height));
		return {
			x: Math.round(x),
			y: Math.round(y),
			width: Math.round(width),
			height: Math.round(height)
		};
	}
	var FloatView = class {
		el;
		bar;
		handle;
		title;
		dockBtn;
		maxBtn;
		menuBtn;
		closeBtn;
		body;
		corner;
		ro;
		cleanups = [];
		/** Rect painted now, logical px. */
		painted = {
			x: 0,
			y: 0,
			width: 0,
			height: 0
		};
		/** While a pointer moves or resizes it: the rect to paint instead of the saved one. */
		override = null;
		/** Its only group, when that group's header is the title bar. */
		titled = null;
		/** Its only group, if it has one. */
		single = null;
		z = 0;
		maximized = false;
		bodySpace = null;
		/** The layout its space was told in: the core keeps each layout's measurements apart. */
		toldIn = null;
		paintedIn = null;
		v;
		id;
		constructor(v, id, key) {
			this.v = v;
			this.id = id;
			const doc = v.doc;
			const mk = (tag, cls, tsl) => {
				const e = doc.createElement(tag);
				e.className = cls;
				e.dataset.tsl = tsl;
				return e;
			};
			const button = (cls, tsl, icon, fallback) => {
				const b = mk("button", `tsl-winbtn ${cls}`, tsl);
				b.type = "button";
				b.dataset.tslControl = "";
				b.dataset.tslWindow = id;
				v.icon(b, icon, fallback);
				return b;
			};
			this.el = v.make("section", "tsl-float", key);
			this.el.dataset.tsl = "float";
			this.el.dataset.tslWindow = id;
			this.bar = mk("div", "tsl-titlebar", "titlebar");
			this.handle = button("tsl-float-handle", "float-handle", "move", "✥");
			this.title = mk("span", "tsl-float-title", "float-title");
			this.dockBtn = button("tsl-float-dock", "float-dock", "dock", "⤓");
			this.maxBtn = button("tsl-float-max", "float-max", "maximize", "□");
			this.menuBtn = button("tsl-float-menu", "float-menu", "groupMenu", "⋯");
			this.menuBtn.setAttribute("aria-haspopup", "menu");
			this.menuBtn.setAttribute("aria-expanded", "false");
			this.closeBtn = button("tsl-float-close", "float-close", "close", "×");
			this.body = mk("div", "tsl-float-body", "float-body");
			this.corner = mk("div", "tsl-float-corner", "float-resize");
			this.corner.setAttribute("aria-hidden", "true");
			v.icon(this.corner, "resize", "◢");
			this.el.append(this.bar, this.body);
			for (const e of EDGES) {
				const g = mk("div", "tsl-float-grip", "float-grip");
				g.setAttribute("aria-hidden", "true");
				g.dataset.edge = edgeName(e);
				this.el.append(g);
				this.cleanups.push(this.resizer(g, e));
			}
			this.el.append(this.corner);
			this.cleanups.push(this.resizer(this.corner, {
				inline: 1,
				block: 1
			}));
			const f = v.floats;
			this.handle.addEventListener("keydown", (e) => f.onHandleKey(this, e));
			this.handle.addEventListener("focusout", () => v.dock.history.seal());
			this.handle.addEventListener("click", () => f.openPosition(this));
			this.dockBtn.addEventListener("click", () => f.dock(id));
			this.maxBtn.addEventListener("click", () => this.single && f.toggleMaximize(this.single));
			this.menuBtn.addEventListener("click", () => f.openMenu(this, this.menuBtn));
			this.menuBtn.addEventListener("keydown", (e) => {
				if (e.key === "ArrowDown" || e.key === "ArrowUp") {
					e.preventDefault();
					f.openMenu(this, this.menuBtn, e.key === "ArrowUp");
				}
			});
			this.closeBtn.addEventListener("click", () => f.closeWindow(id));
			this.cleanups.push(gesture(this.handle, {
				start: (e) => v.windowDrag.startMove(id, e),
				move: (e) => v.windowDrag.move(e),
				end: (e, c) => v.windowDrag.end(e, c)
			}, { immediate: true }), gesture(this.bar, {
				start: (e) => v.windowDrag.startMove(id, e),
				move: (e) => v.windowDrag.move(e),
				end: (e, c) => v.windowDrag.end(e, c)
			}, { ignore: "button" }));
			this.bar.addEventListener("dblclick", (e) => {
				if (!e.target.closest("button") && this.single) f.toggleMaximize(this.single);
			});
			this.el.addEventListener("pointerdown", () => f.raise(id), true);
			this.el.addEventListener("focusin", () => f.raise(id));
			this.ro = new v.win.ResizeObserver(() => {
				const r = this.body.getBoundingClientRect();
				const s = {
					inline: Math.round(r.width),
					block: Math.round(r.height)
				};
				const layout = v.layout().id;
				if (!this.bodySpace || s.inline !== this.bodySpace.inline || s.block !== this.bodySpace.block || this.toldIn !== layout) {
					this.bodySpace = s;
					this.toldIn = layout;
					if (s.inline > 0 && s.block > 0) v.dock.measure(id, s);
					v.invalidate();
				}
			});
			this.ro.observe(this.body);
		}
		resizer(el, edge) {
			const v = this.v;
			return gesture(el, {
				start: (e) => v.windowDrag.startResize(this.id, edge, e),
				move: (e) => v.windowDrag.move(e),
				end: (e, c) => v.windowDrag.end(e, c)
			}, { immediate: true });
		}
		/** The space inside, for the sizes of its splits: measured, or estimated before the first measure. */
		innerSpace() {
			if (this.bodySpace && this.bodySpace.inline > 0) return this.bodySpace;
			const bar = this.bar.hidden ? 0 : this.bar.offsetHeight || 32;
			return {
				inline: Math.max(0, this.painted.width - 2),
				block: Math.max(0, this.painted.height - 2 - bar)
			};
		}
		/** Space taken by its frame and title bars, around its panels: for its least size. */
		chrome() {
			const el = this.el.getBoundingClientRect();
			const body = this.body.getBoundingClientRect();
			let header = 0;
			for (const h of this.body.querySelectorAll(".tsl-group > .tsl-header")) if (!h.closest(".tsl-nested")) header = Math.max(header, h.getBoundingClientRect().height);
			return {
				inline: Math.round(el.width - body.width),
				block: Math.round(el.height - body.height + header)
			};
		}
		/** Place it on screen: logical insets, so it mirrors by itself right to left. */
		place(r) {
			this.painted = r;
			const s = this.el.style;
			if (this.maximized) {
				for (const p of [
					"insetInlineStart",
					"insetBlockStart",
					"inlineSize",
					"blockSize"
				]) s[p] = "";
				return;
			}
			s.insetInlineStart = `${r.x}px`;
			s.insetBlockStart = `${r.y}px`;
			s.inlineSize = `${r.width}px`;
			s.blockSize = `${r.height}px`;
		}
		/** Name of the window: its visible panels, as a group's. */
		name() {
			return this.v.floats.windowName(this.id);
		}
		/** Paint it: frame, rect, title bar or the controls in its group's header, and its tree. */
		paint(p, root, space, covered) {
			const v = this.v;
			const m = v.messages.window;
			const l = p.l;
			if (l.id !== this.paintedIn) {
				this.paintedIn = l.id;
				this.ro.unobserve(this.body);
				this.ro.observe(this.body);
			}
			const place = root.place;
			this.z = place.z;
			const top = l.nodes[root.children[0] ?? ""];
			this.single = root.children.length === 1 && top?.kind === "tabs" ? top.id : null;
			const headerOnTop = !!this.single && (top.header ?? "block-start") === "block-start";
			this.titled = headerOnTop ? this.single : null;
			this.maximized = coverOf(p.s, root.id) !== void 0;
			this.el.toggleAttribute("data-tsl-maximized", this.maximized);
			this.el.toggleAttribute("data-tsl-covered", covered);
			this.el.toggleAttribute("inert", covered);
			this.el.style.zIndex = String(this.maximized ? 1e5 : place.z + 1);
			this.el.toggleAttribute("data-tsl-front", v.floats.isFront(root.id));
			this.place(this.maximized ? {
				x: 0,
				y: 0,
				width: space.inline,
				height: space.block
			} : this.override ?? clampRect(place.rect, space));
			const sizes = p.sizes;
			for (const [k, val] of v.dock.sizes(root.id, this.innerSpace())) sizes.set(k, val);
			const tree = renderNode(p, root.id);
			v.setChildren(this.body, [tree]);
			this.bar.lang = v.lang;
			const name = v.floats.writeTitle(this.title, this.id);
			this.title.dataset.tslTip = name;
			this.title.dataset.tslTipCut = "";
			const label = (b, text) => {
				b.setAttribute("aria-label", text);
				b.dataset.tslTip = text;
				b.lang = v.lang;
			};
			label(this.handle, m.handle(name));
			this.handle.setAttribute("aria-describedby", v.regionLabel(`${root.id}|keys`, m.handleKeys()));
			p.labels.add(this.handle.getAttribute("aria-describedby"));
			this.handle.setAttribute("aria-disabled", String(v.lockedOut("window.setRect")));
			label(this.dockBtn, m.dock(name));
			const why = v.dock.check({
				type: "window.dock",
				root: root.id
			});
			this.dockBtn.setAttribute("aria-disabled", String(why !== null));
			const isMax = !!this.single && l.maximized === this.single;
			label(this.maxBtn, isMax ? m.restore(name) : m.maximize(name));
			v.icon(this.maxBtn, isMax ? "restore" : "maximize", isMax ? "❐" : "□");
			label(this.menuBtn, m.menu(name));
			label(this.closeBtn, m.close(name));
			this.closeBtn.setAttribute("aria-disabled", String(!!l.locked));
			this.corner.dataset.tslTip = m.resize(name);
			const lone = !!this.titled && (v.groups.get(this.titled)?.visibleInstances().length ?? 0) === 1;
			this.bar.hidden = !!this.titled;
			if (this.titled) {
				v.floats.claim(this.titled, [this.handle], lone ? [this.dockBtn, this.maxBtn] : [], lone ? [this.closeBtn] : []);
				v.setChildren(this.bar, [], false);
			} else {
				const list = [
					this.handle,
					this.title,
					this.dockBtn
				];
				if (this.single) list.push(this.maxBtn);
				list.push(this.menuBtn, this.closeBtn);
				v.setChildren(this.bar, list, false);
			}
			p.regions.add(this.el);
			this.el.setAttribute("role", "region");
			this.el.dataset.tslRegion = "";
			this.el.setAttribute("aria-labelledby", [v.regionLabel(root.id, m.region()), ...v.floats.nameIds(this.el, root.id)].join(" "));
			return this.el;
		}
		dispose() {
			for (const c of this.cleanups.splice(0)) c();
			this.ro.disconnect();
		}
	};
	/** The floating windows of the dock, and what acts on them. */
	var Floats = class {
		views = /* @__PURE__ */ new Map();
		claims = /* @__PURE__ */ new Map();
		/** The last group focused in the main root, for focus after a window closes (decision 13). */
		lastMain = null;
		v;
		constructor(v) {
			this.v = v;
		}
		/** Paint the floating roots of the layout, in a stable order. */
		paint(p, l, space, shown, covered) {
			const v = this.v;
			const out = [];
			for (const root of rootsOf(l)) {
				if (root.place.type !== "floating") continue;
				if (!shown(root.id)) continue;
				const key = `${root.id}|float`;
				p.seen.add(key);
				let fv = this.views.get(root.id);
				if (!fv) {
					fv = new FloatView(v, root.id, key);
					this.views.set(root.id, fv);
					p.r.set(key, fv.el);
				}
				out.push(fv.paint(p, root, space, covered(root.id)));
			}
			return out;
		}
		/** After the pass: each group gets the window controls claimed for it, or none. */
		finish() {
			for (const [id, g] of this.v.groups) {
				const c = this.claims.get(id);
				g.setWindow(c?.[0] ?? [], c?.[1] ?? [], c?.[2] ?? []);
			}
			this.claims = /* @__PURE__ */ new Map();
		}
		claim(group, lead, end, last) {
			this.claims.set(group, [
				lead,
				end,
				last
			]);
		}
		/** Remove the views of windows no longer painted. */
		sweep(key) {
			const id = key.endsWith("|float") ? key.slice(0, -6) : null;
			const fv = id ? this.views.get(id) : void 0;
			if (!fv || !id) return;
			fv.dispose();
			this.views.delete(id);
		}
		/** The window whose title bar is this group's header, if any. */
		titledBy(group) {
			for (const [id, fv] of this.views) if (fv.titled === group && fv.el.isConnected) return id;
			return null;
		}
		/** The window a group is in, also from a dock inside one of its panels. */
		windowOf(group) {
			const root = outerRoot(this.v.layout(), group)?.id;
			return root ? this.views.get(root) : void 0;
		}
		isFront(root) {
			const l = this.v.layout();
			let max = -1e400;
			for (const r of rootsOf(l)) if (r.place.type === "floating") max = Math.max(max, r.place.z);
			const r = l.nodes[root];
			return r?.kind === "root" && r.place.type === "floating" && r.place.z === max;
		}
		/** The root under a point: the front window there, or the main root. */
		rootAt(x, y) {
			let best = null;
			for (const fv of this.views.values()) {
				if (!fv.el.isConnected || fv.el.hasAttribute("inert")) continue;
				const r = fv.el.getBoundingClientRect();
				if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
				const z = fv.maximized ? 1e400 : fv.z;
				if (!best || z > (best.maximized ? 1e400 : best.z)) best = fv;
			}
			return best?.id ?? mainRoot(this.v.layout())?.id ?? null;
		}
		windowName(root) {
			const { names, more } = this.windowNames(root);
			return this.v.messages.groupLabel(names.map((x) => x.text), more);
		}
		/** The names in a window's title, each with its language, and how many more. */
		windowNames(root) {
			const v = this.v;
			const l = v.layout();
			const names = [];
			const visit = (id) => {
				const n = l.nodes[id];
				if (!n) return;
				if (n.kind === "panel") {
					if (!n.hidden && v.isKnown(n.instance)) names.push(v.panelName(n.instance));
					return;
				}
				if ("children" in n) for (const c of n.children) visit(c);
			};
			visit(root);
			return {
				names: names.slice(0, 3),
				more: Math.max(0, names.length - 3)
			};
		}
		/** Write a window's title: each name in its own language, cut at its own end. Returns the whole text. */
		writeTitle(el, root) {
			return writeNames(el, this.windowNames(root), (names, more) => this.v.messages.groupLabel(names, more), { said: true });
		}
		/** The last group focused in the main root. Read it before closing anything: what closes may move focus on its way. */
		get lastMainGroup() {
			return this.lastMain;
		}
		/** Where focus goes back to: that group or, from a dock inside that no longer shows, the nearest one around it that does. */
		backTo(g) {
			const l = this.v.layout();
			if (!g || !l.nodes[g]) return null;
			const chain = hostChain(l, g);
			if (!chain.length) return g;
			const shown = new Set(this.v.dock.readingOrder().map((o) => o.group));
			if (shown.has(g)) return g;
			return chain.map((h) => holderOf(l, h)?.id).find((h) => h !== void 0 && shown.has(h)) ?? null;
		}
		noteFocus(group) {
			const l = this.v.layout();
			if (outerRoot(l, group)?.id === mainRoot(l)?.id) this.lastMain = group;
		}
		raise(root) {
			if (this.isFront(root)) return;
			this.v.dock.dispatch({
				type: "window.raise",
				root
			});
		}
		/** The logical rect of an element in the dock's area. */
		logical(r) {
			const box = this.v.areaBox();
			return {
				x: this.v.rtl() ? box.right - r.right : r.left - box.left,
				y: r.top - box.top,
				width: r.width,
				height: r.height
			};
		}
		/** The least size of a window around its content: its types' minimums, its frame and headers (decision 6). */
		minSize(root) {
			const v = this.v;
			const fv = this.views.get(root);
			const min = v.dock.minSpace(root);
			const chrome = fv?.el.isConnected ? fv.chrome() : {
				inline: 2,
				block: 40
			};
			return {
				inline: Math.max(FLOOR.inline, min.inline + chrome.inline),
				block: Math.max(FLOOR.block, min.block + chrome.block)
			};
		}
		/** Default size of a new window, or of «Default size»: 480 × 320, at least what its content asks (decision 11). */
		defaultSize(node, root) {
			const v = this.v;
			const space = v.areaSpace();
			const min = root ? this.minSize(root) : node ? v.dock.minSpace(node) : {
				inline: 0,
				block: 0
			};
			const extra = root ? {
				inline: 0,
				block: 0
			} : {
				inline: 2,
				block: 40
			};
			return {
				inline: Math.min(space.inline, Math.max(480, min.inline + extra.inline)),
				block: Math.min(space.block, Math.max(320, min.block + extra.block))
			};
		}
		/**
		* Where a new window goes when nothing says (decision 11): centred, 24 px on
		* for each window already there; to the freest corner if it would cover the
		* group it comes from. At a point: its title bar under the pointer.
		*/
		initialRect(what, at) {
			const v = this.v;
			const l = v.layout();
			const space = v.areaSpace();
			const node = what ? "group" in what ? what.group : panelNode(l, what.instance)?.id ?? null : null;
			const size = this.defaultSize(node);
			const w = size.inline;
			const h = size.block;
			if (at) {
				const p = this.logical(new DOMRect(at.x, at.y, 0, 0));
				return clampRect({
					x: p.x - 24,
					y: p.y - 12,
					width: w,
					height: h
				}, space);
			}
			const n = rootsOf(l).filter((r) => r.place.type === "floating").length;
			const centred = clampRect({
				x: (space.inline - w) / 2 + n * CASCADE,
				y: (space.block - h) / 2 + n * CASCADE,
				width: w,
				height: h
			}, space);
			const source = what ? "group" in what ? what.group : v.groupOfInstance(what.instance) : null;
			const el = source ? v.nodeEl(source) : null;
			if (!el?.isConnected || el.ownerDocument !== v.doc) return centred;
			const src = this.logical(el.getBoundingClientRect());
			const overlap = (r) => Math.max(0, Math.min(r.x + r.width, src.x + src.width) - Math.max(r.x, src.x)) * Math.max(0, Math.min(r.y + r.height, src.y + src.height) - Math.max(r.y, src.y));
			if (overlap(centred) === 0) return centred;
			return [
				{
					x: 0,
					y: 0
				},
				{
					x: space.inline - w,
					y: 0
				},
				{
					x: 0,
					y: space.block - h
				},
				{
					x: space.inline - w,
					y: space.block - h
				}
			].map((c) => clampRect({
				...c,
				width: w,
				height: h
			}, space)).reduce((a, b) => overlap(b) < overlap(a) ? b : a, centred);
		}
		/** Float a tab or a group, at a point or where decision 11 says; focus follows it. */
		float(what, at, fromGesture = false) {
			const v = this.v;
			const rect = this.initialRect(what, at);
			const why = v.dock.check({
				type: "window.float",
				what,
				rect
			});
			if (why !== null || !v.places.has("floating")) {
				const typeSaysNo = "instance" in what && !allows(v.dock.type(v.dock.state.doc.instances[what.instance]?.type ?? ""), "float");
				const reason = why === "invalid-target" || why === null ? typeSaysNo ? "not-allowed" : "presentation" : why;
				v.announcer.say(v.messages.rejected(reason));
				return false;
			}
			const from = v.surfaceOf(v.nodeEl(("group" in what ? what.group : v.groupOfInstance(what.instance)) ?? ""));
			if (v.act({
				type: "window.float",
				what,
				rect
			}, fromGesture ? { gesture: true } : void 0).status !== "applied") return false;
			if (from.root !== null) {
				if ("instance" in what) v.act({
					type: "panel.activate",
					instance: what.instance
				});
				v.separate.followTo(what, from, v.messages.separate.floatedInMain(v.separate.nameOf(what)));
				return true;
			}
			if ("instance" in what) {
				v.act({
					type: "panel.activate",
					instance: what.instance
				});
				afterPaint(v.activeWin(), () => v.focusTab(what.instance));
			} else afterPaint(v.activeWin(), () => v.focusGroup(what.group));
			return true;
		}
		/** «Dock»: back where it came from (decision 8); disabled ones say why. */
		dock(root) {
			const v = this.v;
			const why = v.dock.check({
				type: "window.dock",
				root
			});
			if (why !== null) {
				v.announcer.say(v.messages.rejected(why));
				return;
			}
			const r = v.act({
				type: "window.dock",
				root
			});
			if (r.status !== "applied") return;
			const g = r.state.view.activeGroup;
			afterPaint(v.activeWin(), () => g ? v.focusGroup(g) : v.focusFirst());
		}
		/** «Dock to ▸»: the first group goes to the target; the others join the group it landed in, one history step. */
		dockTo(root, t) {
			const v = this.v;
			const first = this.groupsIn(root)[0];
			const key = `dock-to:${root}`;
			let landing;
			if (first) {
				const firstPanel = this.instancesOf(first)[0];
				if (v.act({
					type: "group.move",
					group: first,
					to: t
				}, { merge: key }).status !== "applied") return;
				landing = (firstPanel ? v.groupOfInstance(firstPanel) : null) ?? (v.layout().nodes[first] ? first : null);
			} else {
				const lead = this.panelsIn(root)[0];
				if (!lead) return;
				if (v.act({
					type: "panel.move",
					instance: lead,
					to: t
				}, { merge: key }).status !== "applied") return;
				landing = v.groupOfInstance(lead);
			}
			if (landing) for (const instance of this.panelsIn(root)) v.act({
				type: "panel.move",
				instance,
				to: {
					kind: "group",
					group: landing
				}
			}, { merge: key });
			v.dock.history.seal();
			v.preview(null);
			if (landing) afterPaint(v.activeWin(), () => v.focusGroup(landing));
		}
		toggleMaximize(group) {
			this.v.toggleMaximize(group);
		}
		/** «Close window»: each panel closes or hides as from its tab, documents asking first (decision 16). */
		closeWindow(root) {
			const v = this.v;
			if (v.layout().locked) {
				v.announcer.say(v.messages.rejected("locked"));
				return;
			}
			const last = this.lastMainGroup;
			for (const instance of this.panelsIn(root)) v.closePanel(instance, true);
			afterPaint(v.activeWin(), () => {
				if (this.views.get(root)?.el.isConnected) return;
				const back = this.backTo(last);
				if (back) v.focusGroup(back);
				else v.focusFirst();
			});
		}
		/** Move or resize from the keyboard, with the arrow keys on the handle (decision 3). */
		onHandleKey(fv, e) {
			const v = this.v;
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				this.openPosition(fv);
				return;
			}
			if (e.key === "F10" && e.shiftKey || e.key === "ContextMenu") {
				e.preventDefault();
				this.openMenu(fv, fv.handle);
				return;
			}
			if (![
				"ArrowLeft",
				"ArrowRight",
				"ArrowUp",
				"ArrowDown"
			].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
			e.preventDefault();
			e.stopPropagation();
			if (v.lockedOut("window.setRect")) {
				v.announcer.say(v.messages.rejected("locked"));
				return;
			}
			const rtl = v.rtl();
			const endKey = rtl ? "ArrowLeft" : "ArrowRight";
			const startKey = rtl ? "ArrowRight" : "ArrowLeft";
			const di = e.key === endKey ? 10 : e.key === startKey ? -10 : 0;
			const db = e.key === "ArrowDown" ? 10 : e.key === "ArrowUp" ? -10 : 0;
			const space = v.areaSpace();
			const from = fv.painted;
			let next;
			if (e.shiftKey) {
				const min = this.minSize(fv.id);
				const width = Math.min(space.inline - from.x, Math.max(min.inline, from.width + di));
				const height = Math.min(space.block - from.y, Math.max(min.block, from.height + db));
				next = {
					...from,
					width,
					height
				};
			} else next = clampRect({
				...from,
				x: from.x + di,
				y: from.y + db
			}, space);
			if (sameRect(next, from)) {
				v.announcer.say(v.messages.window.atEdge());
				return;
			}
			v.act({
				type: "window.setRect",
				root: fv.id,
				rect: next
			}, { merge: `window-key:${fv.id}` });
		}
		/** The nine named places of «Position» (decision 7). */
		positions(fv) {
			const v = this.v;
			const m = v.messages.window;
			const out = [];
			for (const b of [
				"top",
				"middle",
				"bottom"
			]) for (const i of [
				"left",
				"center",
				"right"
			]) out.push({
				label: m.place(b, i),
				disabled: v.lockedOut("window.setRect"),
				whyDisabled: () => v.announcer.say(v.messages.rejected("locked")),
				run: () => {
					const space = v.areaSpace();
					const { width: w, height: h } = fv.painted;
					const left = i === "left" ? 0 : i === "right" ? space.inline - w : (space.inline - w) / 2;
					const x = v.rtl() ? space.inline - w - left : left;
					const y = b === "top" ? 0 : b === "bottom" ? space.block - h : (space.block - h) / 2;
					this.setRect(fv, clampRect({
						x,
						y,
						width: w,
						height: h
					}, space), m.placed(fv.name(), m.place(b, i)));
				}
			});
			return out;
		}
		sizes(fv) {
			const v = this.v;
			const m = v.messages.window;
			const locked = {
				disabled: v.lockedOut("window.setRect"),
				whyDisabled: () => v.announcer.say(v.messages.rejected("locked"))
			};
			const resize = (w, h) => {
				const space = v.areaSpace();
				const min = this.minSize(fv.id);
				const from = fv.painted;
				const width = Math.round(Math.min(space.inline, Math.max(min.inline, w)));
				const height = Math.round(Math.min(space.block, Math.max(min.block, h)));
				const r = clampRect({
					x: from.x + (from.width - width) / 2,
					y: from.y + (from.height - height) / 2,
					width,
					height
				}, space);
				const n = new Intl.NumberFormat(v.lang);
				this.setRect(fv, r, m.sized(fv.name(), n.format(r.width), n.format(r.height)));
			};
			return [
				{
					label: m.smaller(),
					keepOpen: true,
					...locked,
					run: () => resize(fv.painted.width * .8, fv.painted.height * .8)
				},
				{
					label: m.larger(),
					keepOpen: true,
					...locked,
					run: () => resize(fv.painted.width * 1.25, fv.painted.height * 1.25)
				},
				{
					label: m.defaultSize(),
					...locked,
					run: () => {
						const s = this.defaultSize(null, fv.id);
						resize(s.inline, s.block);
					}
				}
			];
		}
		setRect(fv, rect, say) {
			const v = this.v;
			if (sameRect(rect, fv.painted)) {
				v.announcer.say(say);
				return;
			}
			if (v.act({
				type: "window.setRect",
				root: fv.id,
				rect
			}).status === "applied") v.announcer.say(say);
		}
		openPosition(fv) {
			const v = this.v;
			v.menus.open(fv.handle, this.positions(fv), { label: v.messages.window.position() });
		}
		/** The window's own items: Position, Size, Dock, Dock to, Maximize when it has one group, Close window. */
		windowItems(fv, withMaximize) {
			const v = this.v;
			const m = v.messages.window;
			const items = [{
				label: m.position(),
				submenu: () => this.positions(fv)
			}, {
				label: m.size(),
				submenu: () => this.sizes(fv)
			}];
			const why = v.dock.check({
				type: "window.dock",
				root: fv.id
			});
			items.push({
				label: m.dockItem(),
				disabled: why !== null,
				whyDisabled: () => why && v.announcer.say(v.messages.rejected(why)),
				run: () => this.dock(fv.id)
			});
			const first = this.groupsIn(fv.id)[0];
			const lead = first ? void 0 : this.panelsIn(fv.id)[0];
			const what = first ? { group: first } : lead ? { instance: lead } : null;
			const kind = first ? "group.move" : "panel.move";
			const node = first ?? (lead ? panelNode(v.layout(), lead)?.id : void 0);
			if (what && node && v.dock.permits(kind, node)) {
				const l = v.layout();
				const all = v.dock.targets(what).filter((t) => t.kind !== "float" && v.menuBuilders.paintable(t) && !this.inRoot(l, t, fv.id));
				if (all.length) items.push({
					label: m.dockTo(),
					disabled: v.lockedOut(kind),
					whyDisabled: () => v.announcer.say(v.messages.rejected("locked")),
					submenu: () => v.menuBuilders.targetItems(what, all, (t) => () => this.dockTo(fv.id, t))
				});
			}
			if (v.places.has("window")) {
				const whyNot = v.dock.check({
					type: "window.detach",
					what: { root: fv.id }
				}, { gesture: true });
				items.push({
					label: v.messages.separate.openInNew(),
					disabled: whyNot !== null,
					whyDisabled: () => whyNot && v.announcer.say(v.messages.rejected(whyNot)),
					...v.menuBuilders.keysOf("window.detach"),
					run: () => v.separate.detach({ root: fv.id })
				});
			}
			if (withMaximize && fv.single) {
				const isMax = v.layout().maximized === fv.single;
				const single = fv.single;
				items.push({
					label: isMax ? v.messages.menu.restore() : v.messages.menu.maximize(),
					run: () => this.toggleMaximize(single)
				});
			}
			items.push({
				label: m.closeWindow(),
				separatorBefore: true,
				disabled: !!v.layout().locked,
				whyDisabled: () => v.announcer.say(v.messages.rejected("locked")),
				run: () => this.closeWindow(fv.id)
			});
			return items;
		}
		openMenu(fv, anchor, last = false) {
			const v = this.v;
			v.menus.open(anchor, this.windowItems(fv, true), {
				label: v.messages.window.menu(fv.name()),
				last
			});
		}
		inRoot(l, t, root) {
			const id = t.kind === "group" ? t.group : t.kind === "beside" ? t.node : t.kind === "root" ? t.root : t.kind === "tile" ? t.mosaic : t.kind === "cell" ? t.grid : t.kind === "zone" ? t.root ?? null : null;
			return id !== null && outerRoot(l, id)?.id === root;
		}
		groupsIn(root) {
			const l = this.v.layout();
			const out = [];
			const visit = (id) => {
				const n = l.nodes[id];
				if (!n) return;
				if (n.kind === "tabs") out.push(id);
				else if ("children" in n) for (const c of n.children) visit(c);
			};
			visit(root);
			return out;
		}
		/** The visible panels of a window, in order: in its groups and in its accordions alike. */
		panelsIn(root) {
			const l = this.v.layout();
			const out = [];
			const visit = (id) => {
				const n = l.nodes[id];
				if (n?.kind === "panel") {
					if (!n.hidden) out.push(n.instance);
				} else if (n && "children" in n) for (const c of n.children) visit(c);
			};
			visit(root);
			return out;
		}
		/** Ids of the visible names of a window's first three panels, on their tabs or accordion headers, for the window's name (gap 6). */
		nameIds(el, root) {
			return this.panelsIn(root).flatMap((i) => {
				const at = CSS.escape(i);
				const n = el.querySelector(`[role="tab"][data-tsl-instance="${at}"] .tsl-name, [data-tsl="entry"][data-tsl-instance="${at}"] > .tsl-entry-bar .tsl-name`);
				return n ? [n.id] : [];
			}).slice(0, 3);
		}
		instancesOf(group) {
			const l = this.v.layout();
			const g = l.nodes[group];
			if (g?.kind !== "tabs") return [];
			return g.children.flatMap((c) => {
				const p = l.nodes[c];
				return p?.kind === "panel" && !p.hidden ? [p.instance] : [];
			});
		}
		/** Focus the handle of a window, if painted. */
		focusHandle(root) {
			return focusEl(this.views.get(root)?.handle ?? null);
		}
		dispose() {
			for (const fv of this.views.values()) fv.dispose();
			this.views.clear();
		}
	};
	var WindowDrag = class {
		d = null;
		v;
		constructor(v) {
			this.v = v;
		}
		get active() {
			return this.d !== null;
		}
		startMove(root, e) {
			return this.start(root, null, e);
		}
		startResize(root, edge, e) {
			return this.start(root, edge, e);
		}
		start(root, edge, e) {
			const v = this.v;
			const fv = v.floats.views.get(root);
			if (!fv || fv.maximized) return false;
			if (v.lockedOut("window.setRect")) {
				v.lockedRefusal({
					x: e.clientX,
					y: e.clientY
				}, e.target?.ownerDocument ?? v.doc);
				return false;
			}
			if (v.menus.isOpen) v.menus.close(false);
			v.floats.raise(root);
			const p = this.point(e);
			const space = v.areaSpace();
			const lines = {
				inline: [{
					at: 0,
					of: null
				}, {
					at: space.inline,
					of: null
				}],
				block: [{
					at: 0,
					of: null
				}, {
					at: space.block,
					of: null
				}]
			};
			for (const o of v.floats.views.values()) {
				if (o === fv || !o.el.isConnected || o.el.hasAttribute("inert")) continue;
				const r = o.painted;
				const name = o.name();
				lines.inline.push({
					at: r.x,
					of: name
				}, {
					at: r.x + r.width,
					of: name
				});
				lines.block.push({
					at: r.y,
					of: name
				}, {
					at: r.y + r.height,
					of: name
				});
			}
			this.d = {
				fv,
				edge,
				from: fv.painted,
				x0: p.x,
				y0: p.y,
				min: v.floats.minSize(root),
				lines,
				rect: fv.painted,
				aligned: [],
				guides: [],
				frame: 0,
				last: null
			};
			v.dragging(true);
			v.container.toggleAttribute("data-tsl-window-drag", true);
			return true;
		}
		/** Pointer position in the dock's logical coordinates. */
		point(e) {
			const r = this.v.floats.logical(new DOMRect(e.clientX, e.clientY, 0, 0));
			return {
				x: r.x,
				y: r.y
			};
		}
		move(e) {
			const d = this.d;
			if (!d) return;
			d.last = e;
			if (d.frame) return;
			d.frame = this.v.win.requestAnimationFrame(() => {
				d.frame = 0;
				if (this.d === d && d.last) this.apply(d, d.last);
			});
		}
		apply(d, e) {
			const v = this.v;
			const p = this.point(e);
			const dx = p.x - d.x0;
			const dy = p.y - d.y0;
			const space = v.areaSpace();
			const free = e.ctrlKey || e.metaKey;
			const f = d.from;
			let r;
			const aligned = [];
			const guides = [];
			const snap = (axis, edges) => {
				if (free) return 0;
				let best = null;
				for (const at of edges) for (const line of d.lines[axis]) {
					const diff = line.at - at;
					if (Math.abs(diff) <= 8 && (!best || Math.abs(diff) < Math.abs(best.d))) best = {
						d: diff,
						line
					};
				}
				if (!best) return 0;
				guides.push({
					axis,
					at: best.line.at,
					of: best.line.of
				});
				if (!aligned.includes(best.line.of)) aligned.push(best.line.of);
				return best.d;
			};
			if (!d.edge) {
				let x = f.x + dx;
				let y = f.y + dy;
				x += snap("inline", [x, x + f.width]);
				y += snap("block", [y, y + f.height]);
				r = clampRect({
					...f,
					x,
					y
				}, space);
			} else {
				const ed = d.edge;
				let x0 = f.x;
				let x1 = f.x + f.width;
				let y0 = f.y;
				let y1 = f.y + f.height;
				if (ed.inline < 0) {
					x0 = Math.max(0, x0 + dx);
					x0 = Math.max(0, Math.min(x0 + snap("inline", [x0]), x1 - d.min.inline));
				}
				if (ed.inline > 0) {
					x1 = Math.min(space.inline, x1 + dx);
					x1 = Math.min(space.inline, Math.max(x1 + snap("inline", [x1]), x0 + d.min.inline));
				}
				if (ed.block < 0) {
					y0 = Math.max(0, y0 + dy);
					y0 = Math.max(0, Math.min(y0 + snap("block", [y0]), y1 - d.min.block));
				}
				if (ed.block > 0) {
					y1 = Math.min(space.block, y1 + dy);
					y1 = Math.min(space.block, Math.max(y1 + snap("block", [y1]), y0 + d.min.block));
				}
				r = {
					x: Math.round(x0),
					y: Math.round(y0),
					width: Math.round(x1 - x0),
					height: Math.round(y1 - y0)
				};
			}
			d.rect = r;
			d.aligned = aligned;
			d.fv.override = r;
			d.fv.place(r);
			if (d.edge) v.invalidate();
			this.drawGuides(d, guides);
		}
		/** Dashed lines across the dock where an edge snapped, with what it lines up with. Decorative. */
		drawGuides(d, list) {
			const v = this.v;
			for (const g of d.guides) g.remove();
			d.guides = [];
			const box = v.areaBox();
			const c = v.container.getBoundingClientRect();
			const rtl = v.rtl();
			for (const g of list) {
				const el = v.layer("tsl-guide");
				el.dataset.axis = g.axis;
				el.dataset.tsl = "guide";
				const label = v.doc.createElement("span");
				label.className = "tsl-guide-label";
				label.lang = v.lang;
				label.textContent = v.messages.window.aligned(g.of);
				el.append(label);
				if (g.axis === "inline") {
					const px = rtl ? box.right - g.at : box.left + g.at;
					Object.assign(el.style, {
						left: `${px - c.left}px`,
						top: `${box.top - c.top}px`,
						height: `${box.height}px`
					});
				} else Object.assign(el.style, {
					top: `${box.top + g.at - c.top}px`,
					left: `${box.left - c.left}px`,
					width: `${box.width}px`
				});
				d.guides.push(el);
			}
		}
		end(e, cancelled) {
			const d = this.d;
			if (!d) return;
			const v = this.v;
			if (d.frame) v.win.cancelAnimationFrame(d.frame);
			if (!cancelled && e) this.apply(d, e);
			for (const g of d.guides) g.remove();
			this.d = null;
			d.fv.override = null;
			v.dragging(false);
			v.container.removeAttribute("data-tsl-window-drag");
			if (cancelled || sameRect(d.rect, d.from)) {
				v.invalidate();
				return;
			}
			if (v.act({
				type: "window.setRect",
				root: d.fv.id,
				rect: d.rect
			}, { gesture: true }).status === "applied" && !d.edge) v.announcer.say(v.messages.window.moved(d.fv.name(), d.aligned));
			v.invalidate();
		}
	};
	// ../dom/dist/drag/entry.js
	function nativeEntry(v, el) {
		/** Enter and leave pair up over the dock's elements; at zero the drag has left. */
		let depth = 0;
		let type = null;
		let active = false;
		const stop = () => {
			depth = 0;
			type = null;
			if (active) v.moveDrag.stop(true);
			active = false;
		};
		const own = (e) => !!v.options.entry && !!e.dataTransfer;
		const onEnter = (e) => {
			if (!own(e)) return;
			depth++;
			if (depth === 1) {
				type = v.options.entry?.typeOf(e.dataTransfer) ?? null;
				active = type !== null && !v.moveDrag.active && v.moveDrag.start({ panelType: type }, e);
			}
			if (active) e.preventDefault();
		};
		const onOver = (e) => {
			if (!active || !e.dataTransfer) return;
			v.moveDrag.move(e);
			if (v.moveDrag.target) {
				e.preventDefault();
				e.dataTransfer.dropEffect = "copy";
			} else e.dataTransfer.dropEffect = "none";
		};
		const onLeave = (e) => {
			if (!own(e) || depth === 0) return;
			depth--;
			if (depth === 0) stop();
		};
		const onDrop = (e) => {
			if (!active || !type || !e.dataTransfer) {
				stop();
				return;
			}
			e.preventDefault();
			const t = v.moveDrag.stop(false);
			const panelType = type;
			active = false;
			stop();
			if (t) v.openEntry(e.dataTransfer, panelType, t);
		};
		const doc = el.ownerDocument;
		let pageDepth = 0;
		const arm = (on) => {
			if (el.hasAttribute("data-tsl-armed") !== on) el.toggleAttribute("data-tsl-armed", on);
		};
		const onPageEnter = (e) => {
			pageDepth++;
			if (pageDepth === 1 || !el.hasAttribute("data-tsl-armed")) {
				const t = e.target;
				if ((!t || typeof t.nodeType !== "number" || !el.contains(t)) && own(e) && v.options.entry?.typeOf(e.dataTransfer) != null) arm(true);
			}
		};
		const onPageLeave = () => {
			pageDepth = Math.max(0, pageDepth - 1);
			if (pageDepth === 0) arm(false);
		};
		const onPageEnd = () => {
			pageDepth = 0;
			arm(false);
		};
		const onPagePointer = () => {
			if (el.hasAttribute("data-tsl-armed")) onPageEnd();
		};
		el.addEventListener("dragenter", onEnter);
		el.addEventListener("dragover", onOver);
		el.addEventListener("dragleave", onLeave);
		el.addEventListener("drop", onDrop);
		doc.addEventListener("dragenter", onPageEnter, true);
		doc.addEventListener("dragleave", onPageLeave, true);
		doc.addEventListener("drop", onPageEnd, true);
		doc.addEventListener("dragend", onPageEnd, true);
		doc.addEventListener("pointermove", onPagePointer, true);
		return () => {
			stop();
			onPageEnd();
			doc.removeEventListener("dragenter", onPageEnter, true);
			doc.removeEventListener("dragleave", onPageLeave, true);
			doc.removeEventListener("drop", onPageEnd, true);
			doc.removeEventListener("dragend", onPageEnd, true);
			doc.removeEventListener("pointermove", onPagePointer, true);
			el.removeEventListener("dragenter", onEnter);
			el.removeEventListener("dragover", onOver);
			el.removeEventListener("dragleave", onLeave);
			el.removeEventListener("drop", onDrop);
		};
	}
	// ../dom/dist/views/edge.js
	/**
	* Panels in the edges (`diseno-presentaciones.md`, 7, decisions 6 to 10).
	* A frame holds the main root and four areas around it, always painted, so
	* the main root never moves when an edge comes or goes (hueco 30). An area
	* shows its docked groups with a separator toward the centre, and a strip
	* (`toolbar`) with a button per group hidden in the edge. A hidden group
	* peeks in a `<dialog popover="manual">` with its own `CloseWatcher` (decision E),
	* placed in the DOM right after its button (hueco 31).
	*/
	/** Reading order of the edges around the main root (`queries/view.ts`, `ROOT_ORDER`). */
	const SIDES_BEFORE = ["block-start", "inline-start"];
	const SIDES_AFTER = ["inline-end", "block-end"];
	/** Axis of an edge's thickness. */
	const thickness = (side) => side.startsWith("inline") ? "inline" : "block";
	/** What outside clicks and focus leaving do not count: what came out of the peek (decision E). */
	const CAME_OUT$1 = ".tsl-menu, .tsl-tooltip, .tsl-picker, .tsl-rename";
	let uid$3 = 0;
	/** A `CloseWatcher` of a window, where the browser has one. */
	function closeWatcher(win) {
		const W = win.CloseWatcher;
		if (!W) return null;
		try {
			return new W();
		} catch {
			return null;
		}
	}
	/**
	* Show a `<dialog popover>` leaving focus where it is: a dialog shown as a
	* popover runs the dialog focusing steps, which would take focus into it.
	* The peek keeps focus on its button (decision 7); the sheet moves it to its
	* handle itself (decision 5). Returns whether it is shown.
	*/
	function showWithoutFocus(d) {
		const doc = d.ownerDocument;
		const had = doc.activeElement;
		const wasInert = d.inert;
		d.inert = true;
		try {
			d.showPopover();
		} catch {} finally {
			d.inert = wasInert;
		}
		if (had && had !== doc.activeElement && had.isConnected && had !== doc.body) had.focus({ preventScroll: true });
		return d.matches(":popover-open");
	}
	var Edges = class {
		v;
		/** Spaces measured for the main root and the docked edge roots, given to the core (hueco 25). */
		spaces = /* @__PURE__ */ new Map();
		/** What the core was told, for the layout it was told in: each layout keeps its own measurements. */
		reported = /* @__PURE__ */ new Map();
		reportedFor = null;
		observed = /* @__PURE__ */ new Map();
		ro = null;
		/** Hidden groups peeked at least once: painted since, in their closed dialog (huecos 29 and 30). */
		shownOnce = /* @__PURE__ */ new Set();
		buttons = /* @__PURE__ */ new Map();
		dialogs = /* @__PURE__ */ new Map();
		sizes = /* @__PURE__ */ new Map();
		watcher = null;
		watchFor = null;
		/** The peek opened by the pointer resting on its button, and its timers. */
		hover = null;
		pressing = false;
		/** Focus is going back to a button because its peek closed. */
		returning = false;
		docListening = null;
		/** Strips painted in this render, by side, for F6. */
		strips = /* @__PURE__ */ new Map();
		frameEl = null;
		constructor(v) {
			this.v = v;
		}
		/** The measured space of a root, if any. */
		spaceOf(root) {
			return this.spaces.get(root);
		}
		/** The frame: `lead` before the edges (the mobile top bar), `afterMain` after the main root (open sheets). */
		paint(p, main, lead, afterMain) {
			const { v, r, l } = p;
			this.strips.clear();
			p.seen.add("tsl:frame");
			const frame = r.el("tsl:frame", () => {
				const e = v.doc.createElement("div");
				e.className = "tsl-frame";
				e.dataset.tsl = "frame";
				return e;
			});
			this.frameEl = frame;
			const roots = /* @__PURE__ */ new Map();
			for (const root of rootsOf(l)) if (root.place.type === "edge") roots.set(root.place.side, root);
			const area = (side) => this.area(p, side, roots.get(side));
			const kids = [
				...lead,
				...SIDES_BEFORE.map(area),
				...main ? [main] : [],
				...afterMain,
				...SIDES_AFTER.map(area)
			];
			r.setChildren(frame, kids);
			const mr = mainRoot(l);
			if (main && mr) this.observe(main, mr.id);
			if (l.id !== this.reportedFor) {
				this.reportedFor = l.id;
				this.reported.clear();
				for (const el of this.observed.keys()) {
					this.ro?.unobserve(el);
					this.ro?.observe(el);
				}
			}
			return frame;
		}
		/** After the pass: open and close the dialogs to match `view.peek`, and place the open one. */
		finish() {
			const peek = this.v.dock.state.view.peek;
			for (const [g, d] of this.dialogs) {
				if (!d.isConnected) {
					this.dialogs.delete(g);
					continue;
				}
				const want = peek === g;
				const open = d.matches(":popover-open");
				if (want && !open) showWithoutFocus(d);
				else if (!want && open) d.hidePopover();
				if (want) this.place(g, d);
			}
			for (const [g, b] of this.buttons) if (!b.isConnected) this.buttons.delete(g);
			if (peek && this.dialogs.has(peek)) {
				if (this.watchFor !== peek) this.watch(peek);
				this.listenDoc(this.dialogs.get(peek)?.ownerDocument ?? null);
			} else {
				this.unwatch();
				this.listenDoc(null);
			}
			for (const [el, id] of this.observed) {
				if (el.isConnected) continue;
				this.ro?.unobserve(el);
				this.observed.delete(el);
				if (![...this.observed.values()].includes(id)) {
					this.spaces.delete(id);
					this.reported.delete(id);
				}
			}
		}
		area(p, side, root) {
			const { v, r, l } = p;
			const key = `edge:${side}`;
			p.seen.add(key);
			const el = r.el(key, () => {
				const e = r.make("div", "tsl-edge", key);
				e.dataset.tsl = "edge";
				e.dataset.side = side;
				return e;
			});
			const dir = edgeDirection(side, v.rtl());
			const hidden = root ? this.hiddenGroups(p, root.id) : [];
			const docked = !!root && shownNode(v, l, root.id);
			const strip = hidden.length ? this.strip(p, side, hidden, dir) : null;
			const body = docked && root ? this.body(p, root, side) : null;
			const sep = docked && root ? this.separator(p, root, side, dir) : null;
			const list = (side.endsWith("start") ? [
				strip,
				body,
				sep
			] : [
				sep,
				body,
				strip
			]).filter((x) => !!x);
			r.setChildren(el, list);
			el.toggleAttribute("data-tsl-empty", list.length === 0);
			if (docked) {
				el.setAttribute("role", "region");
				el.setAttribute("aria-labelledby", v.regionLabel(key, v.messages.edge.region(dir)));
				el.dataset.tslRegion = "";
				p.regions.add(el);
			}
			return el;
		}
		/** Groups hidden in an edge that have something to show (hueco 27). */
		hiddenGroups(p, root) {
			const { v, l } = p;
			const out = [];
			const visit = (id) => {
				const n = l.nodes[id];
				if (!n) return;
				if (n.kind === "tabs") {
					if (n.autoHide && n.children.some((c) => shownNode(v, l, c))) out.push(id);
					return;
				}
				if ("children" in n) for (const c of n.children) visit(c);
			};
			visit(root);
			return out;
		}
		/** Thickness of a docked edge: its size, or a quarter of the dock; never leaving the main root under its minimum (hueco 25). */
		thickness(l, root, side) {
			const v = this.v;
			const ax = thickness(side);
			const space = v.areaSpace();
			const full = ax === "inline" ? space.inline : space.block;
			const top = root.children[0];
			const min = top !== void 0 ? v.dock.minSpace(top)[ax] : 0;
			const main = mainRoot(l);
			const mainMin = main ? v.dock.minSpace(main.id)[ax] : 0;
			let other = 0;
			for (const o of rootsOf(l)) {
				if (o.id === root.id || o.place.type !== "edge" || thickness(o.place.side) !== ax) continue;
				if (shownNode(v, l, o.id)) other += this.sizes.get(o.id) ?? o.place.size ?? Math.round(full / 4);
			}
			const max = Math.max(0, Math.floor(full - mainMin - other));
			const want = root.place.type === "edge" && root.place.size !== void 0 ? root.place.size : Math.max(min, Math.round(full / 4));
			return {
				size: Math.min(want, max),
				min: Math.min(min, max),
				max
			};
		}
		body(p, root, side) {
			const { r, l } = p;
			p.seen.add(root.id);
			const el = r.el(root.id, () => r.make("div", "tsl-root tsl-edge-root", root.id));
			const top = root.children[0];
			r.setChildren(el, top !== void 0 && !hiddenInEdge(l, top) ? [renderNode(p, top)] : []);
			const t = this.thickness(l, root, side);
			this.sizes.set(root.id, t.size);
			el.style.flex = `0 0 ${t.size}px`;
			this.observe(el, root.id);
			return el;
		}
		observe(el, id) {
			if (this.observed.get(el) === id) return;
			const v = this.v;
			if (!this.ro) this.ro = new v.win.ResizeObserver((entries) => {
				for (const e of entries) {
					const rid = this.observed.get(e.target);
					const box = e.contentBoxSize?.[0];
					if (!rid || !box) continue;
					const was = this.reported.get(rid);
					const now = {
						inline: box.inlineSize,
						block: box.blockSize
					};
					if (was && Math.abs(was.inline - now.inline) < .5 && Math.abs(was.block - now.block) < .5) continue;
					this.spaces.set(rid, now);
					this.reported.set(rid, now);
					v.dock.measure(rid, now);
					v.invalidate();
				}
			});
			this.observed.set(el, id);
			this.ro.observe(el);
		}
		separator(p, root, side, dir) {
			const { v, r, l } = p;
			const key = `${root.id}|sep`;
			p.seen.add(key);
			let fresh = false;
			const el = r.el(key, () => {
				fresh = true;
				return r.make("div", "tsl-separator tsl-edge-sep", key);
			});
			const t = this.thickness(l, root, side);
			el.setAttribute("role", "slider");
			el.tabIndex = 0;
			el.dataset.tsl = "edge-separator";
			el.dataset.side = side;
			el.dataset.tslControl = "";
			el.lang = v.lang;
			el.setAttribute("aria-orientation", thickness(side) === "inline" ? "horizontal" : "vertical");
			el.setAttribute("aria-valuemin", String(Math.round(t.min)));
			el.setAttribute("aria-valuemax", String(Math.round(t.max)));
			el.setAttribute("aria-valuenow", String(Math.round(t.size)));
			el.setAttribute("aria-valuetext", v.messages.edge.pixels(Math.round(t.size), v.lang));
			el.setAttribute("aria-label", v.messages.edge.separator(dir));
			const body = r.get(root.id);
			if (body) {
				if (!body.id) body.id = `tsl-node-${root.id.replace(/[^\w-]/g, "_")}`;
				el.setAttribute("aria-controls", body.id);
			}
			if (v.lockedOut("edge.size")) el.setAttribute("aria-disabled", "true");
			else el.removeAttribute("aria-disabled");
			if (fresh) this.setupSeparator(el, root.id);
			return el;
		}
		rootOfSep(el) {
			const id = el.dataset.tslNode?.replace(/\|sep$/, "");
			const n = id ? this.v.layout().nodes[id] : void 0;
			return n?.kind === "root" && n.place.type === "edge" ? {
				root: n,
				side: n.place.side
			} : null;
		}
		/** Larger, smaller and the reset, as a menu: size without dragging (WCAG 2.5.7). */
		sizeItems(root, keepOpen) {
			const v = this.v;
			const m = v.messages;
			const n = v.layout().nodes[root];
			if (n?.kind !== "root" || n.place.type !== "edge") return [];
			const side = n.place.side;
			const step = this.step(side, true);
			const off = v.lockedOut("edge.size");
			const locked = () => v.announcer.say(m.rejected("locked"));
			return [
				{
					label: m.edge.larger(),
					keepOpen,
					disabled: off,
					whyDisabled: locked,
					run: () => this.resize(root, (this.sizes.get(root) ?? 0) + step)
				},
				{
					label: m.edge.smaller(),
					keepOpen,
					disabled: off,
					whyDisabled: locked,
					run: () => this.resize(root, (this.sizes.get(root) ?? 0) - step)
				},
				{
					label: m.menu.resetSize(),
					disabled: v.lockedOut("size.reset"),
					whyDisabled: locked,
					run: () => v.act({
						type: "size.reset",
						node: root
					})
				}
			];
		}
		step(side, large) {
			const s = this.v.areaSpace();
			const full = thickness(side) === "inline" ? s.inline : s.block;
			return Math.max(8, Math.round(full / (large ? 10 : 50)));
		}
		/** Set the thickness in px, within what the main root leaves (hueco 25); the core keeps the edge's own minimum. */
		resize(root, want, opts) {
			const v = this.v;
			const n = v.layout().nodes[root];
			if (n?.kind !== "root" || n.place.type !== "edge") return;
			const t = this.thickness(v.layout(), n, n.place.side);
			const size = Math.round(Math.max(1, Math.min(want, t.max)));
			if (opts?.gesture) v.dock.dispatch({
				type: "edge.size",
				root,
				size
			}, opts);
			else v.act({
				type: "edge.size",
				root,
				size
			}, opts);
		}
		/** Fold the edge: its docked groups hide in it (hueco 22), as one step. */
		hideAll(root) {
			const v = this.v;
			const l = v.layout();
			const groups = [];
			const visit = (id) => {
				const n = l.nodes[id];
				if (n?.kind === "tabs") {
					if (!n.autoHide) groups.push(id);
				} else if (n && "children" in n) for (const c of n.children) visit(c);
			};
			visit(root);
			const merge = `edge-hide:${root}:${++uid$3}`;
			v.dock.history.seal();
			for (const g of groups) v.act({
				type: "edge.autoHide",
				group: g,
				autoHide: true
			}, { merge });
			v.dock.history.seal();
			const first = groups[0];
			if (first) afterPaint(v.activeWin(), () => focusEl(this.buttons.get(first)));
		}
		openSepMenu(el, root, at) {
			const v = this.v;
			const items = [...this.sizeItems(root, true), {
				label: v.messages.edge.hideInEdge(),
				separatorBefore: true,
				disabled: v.lockedOut("edge.autoHide"),
				whyDisabled: () => v.announcer.say(v.messages.rejected("locked")),
				run: () => this.hideAll(root)
			}];
			const label = el.getAttribute("aria-label") ?? "";
			v.menus.open(el, items, at ? {
				label,
				at
			} : { label });
		}
		setupSeparator(el, rootKey) {
			const v = this.v;
			el.addEventListener("keydown", (e) => {
				const w = this.rootOfSep(el);
				if (!w) return;
				const { root, side } = w;
				const ax = thickness(side);
				const rtl = v.rtl();
				const startSide = side.endsWith("start");
				const grow = ax === "inline" ? startSide !== rtl ? "ArrowRight" : "ArrowLeft" : startSide ? "ArrowDown" : "ArrowUp";
				const shrink = ax === "inline" ? startSide !== rtl ? "ArrowLeft" : "ArrowRight" : startSide ? "ArrowUp" : "ArrowDown";
				const now = this.sizes.get(root.id) ?? 0;
				const merge = `edge-key:${root.id}`;
				const t = this.thickness(v.layout(), root, side);
				let handled = true;
				if (e.key === grow) this.resize(root.id, now + this.step(side, e.shiftKey), { merge });
				else if (e.key === shrink) this.resize(root.id, now - this.step(side, e.shiftKey), { merge });
				else if (e.key === "Home") this.resize(root.id, t.min, { merge });
				else if (e.key === "End") this.resize(root.id, t.max, { merge });
				else if (e.key === "Enter") this.hideAll(root.id);
				else if (e.key === "F10" && e.shiftKey || e.key === "ContextMenu") this.openSepMenu(el, root.id);
				else handled = false;
				if (handled) {
					e.preventDefault();
					e.stopPropagation();
				}
			});
			el.addEventListener("focusout", () => v.dock.history.seal());
			el.addEventListener("dblclick", () => {
				const w = this.rootOfSep(el);
				if (w) v.act({
					type: "size.reset",
					node: w.root.id
				});
			});
			el.addEventListener("contextmenu", (e) => {
				e.preventDefault();
				const w = this.rootOfSep(el);
				if (w && !v.menus.isOpen) this.openSepMenu(el, w.root.id, {
					x: e.clientX,
					y: e.clientY
				});
			});
			let d = null;
			const pos = (e, side) => thickness(side) === "inline" ? e.clientX : e.clientY;
			const placeLine = () => {
				if (!d?.line) return;
				const c = v.surfaceOf(el).container.getBoundingClientRect();
				if (thickness(d.side) === "inline") d.line.style.left = `${d.last - c.left}px`;
				else d.line.style.top = `${d.last - c.top}px`;
			};
			gesture(el, {
				start: (e) => {
					const w = this.rootOfSep(el);
					if (!w) return false;
					if (v.lockedOut("edge.size")) {
						v.lockedRefusal({
							x: e.clientX,
							y: e.clientY
						}, el.ownerDocument);
						return false;
					}
					const ax = thickness(w.side);
					const sign = (w.side.endsWith("start") ? 1 : -1) * (ax === "inline" && v.rtl() ? -1 : 1);
					const live = v.dock.prefs().resize !== "release";
					let line = null;
					if (!live) {
						line = v.layer("tsl-resize-line", el);
						line.dataset.axis = ax;
						const sr = el.getBoundingClientRect();
						const c = v.surfaceOf(el).container.getBoundingClientRect();
						Object.assign(line.style, ax === "inline" ? {
							top: `${sr.top - c.top}px`,
							height: `${sr.height}px`
						} : {
							left: `${sr.left - c.left}px`,
							width: `${sr.width}px`
						});
					}
					v.dragging(true);
					v.dock.history.seal();
					d = {
						root: w.root.id,
						side: w.side,
						origin: pos(e, w.side),
						from: this.sizes.get(w.root.id) ?? 0,
						last: pos(e, w.side),
						sign,
						live,
						key: `edge-drag:${w.root.id}:${++uid$3}`,
						line,
						frame: 0
					};
					placeLine();
					return true;
				},
				move: (e) => {
					if (!d) return;
					d.last = pos(e, d.side);
					if (!d.live) {
						placeLine();
						return;
					}
					if (d.frame) return;
					d.frame = v.winOf(el).requestAnimationFrame(() => {
						if (!d) return;
						d.frame = 0;
						this.resize(d.root, d.from + (d.last - d.origin) * d.sign, {
							merge: d.key,
							gesture: true
						});
					});
				},
				end: (_e, cancelled) => {
					const x = d;
					if (!x) return;
					d = null;
					if (x.frame) v.winOf(el).cancelAnimationFrame(x.frame);
					x.line?.remove();
					v.dragging(false);
					const want = cancelled ? x.from : x.from + (x.last - x.origin) * x.sign;
					if (x.live || !cancelled) this.resize(x.root, want, x.live ? {
						merge: x.key,
						gesture: true
					} : { gesture: true });
					v.dock.history.seal();
				}
			}, { immediate: true });
		}
		strip(p, side, groups, dir) {
			const { v, r, s } = p;
			const key = `edge:${side}|strip`;
			p.seen.add(key);
			let fresh = false;
			const el = r.el(key, () => {
				fresh = true;
				const e = r.make("div", "tsl-edge-strip", key);
				e.setAttribute("role", "toolbar");
				e.dataset.tsl = "edge-strip";
				e.dataset.side = side;
				return e;
			});
			el.lang = v.lang;
			el.setAttribute("aria-label", v.messages.edge.region(dir));
			if (thickness(side) === "inline") el.setAttribute("aria-orientation", "vertical");
			else el.removeAttribute("aria-orientation");
			const kids = [];
			const peek = s.view.peek;
			const roving = groups.includes(peek ?? "") ? peek : groups.find((g) => this.buttons.get(g)?.tabIndex === 0) ?? groups[0];
			for (const g of groups) {
				const b = this.button(p, g, side);
				b.tabIndex = g === roving ? 0 : -1;
				kids.push(b);
				if (this.shownOnce.has(g) || peek === g) {
					this.shownOnce.add(g);
					const d = this.dialog(p, g);
					b.setAttribute("aria-controls", d.id);
					kids.push(d);
				} else b.removeAttribute("aria-controls");
			}
			r.setChildren(el, kids);
			if (fresh) el.addEventListener("keydown", (e) => this.onStripKey(e, el));
			this.strips.set(side, el);
			return el;
		}
		onStripKey(e, strip) {
			const t = e.target;
			if (!t.matches(".tsl-edge-btn")) return;
			const vertical = strip.getAttribute("aria-orientation") === "vertical";
			const rtl = this.v.rtl();
			const next = vertical ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
			const prev = vertical ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";
			const btns = [...strip.querySelectorAll(":scope > .tsl-edge-btn")];
			const i = btns.indexOf(t);
			let to = -1;
			if (e.key === next) to = (i + 1) % btns.length;
			else if (e.key === prev) to = (i - 1 + btns.length) % btns.length;
			else if (e.key === "Home") to = 0;
			else if (e.key === "End") to = btns.length - 1;
			else return;
			e.preventDefault();
			const b = btns[to];
			if (!b) return;
			for (const x of btns) x.tabIndex = x === b ? 0 : -1;
			focusEl(b);
		}
		/** Its visible text is its name (hueco 12): the active panel, and how many more. */
		/** The button's text: the active panel's name, how many more, or the group's own name. */
		buttonName(g) {
			const v = this.v;
			const l = v.layout();
			const visible = (l.nodes[g]?.children ?? []).map((c) => l.nodes[c]).filter((x) => x?.kind === "panel" && !x.hidden && v.isKnown(x.instance));
			const act = l.active[g];
			const first = visible.find((x) => x.instance === act) ?? visible[0];
			const group = v.groupName(g);
			const label = {
				names: first ? [v.panelName(first.instance)] : [],
				more: Math.max(0, visible.length - 1)
			};
			const say = (names, more) => !names[0] ? group : more ? v.messages.groupLabel(names, more) : names[0];
			return {
				label,
				say,
				text: say(label.names.map((x) => x.text), label.more)
			};
		}
		button(p, g, side) {
			const { v, r, s } = p;
			const key = `${g}|edge-button`;
			p.seen.add(key);
			let fresh = false;
			const b = r.el(key, () => {
				fresh = true;
				const e = r.make("button", "tsl-edge-btn", key);
				e.type = "button";
				e.dataset.tsl = "edge-button";
				e.dataset.tslControl = "";
				const span = v.doc.createElement("span");
				span.className = "tsl-edge-name";
				e.append(span);
				return e;
			});
			b.dataset.tslGroup = g;
			b.dataset.side = side;
			const name = this.buttonName(g);
			b.lang = v.lang;
			b.dataset.tslTip = writeNames(b.firstElementChild, name.label, name.say, { said: true });
			b.dataset.tslTipCut = "";
			b.setAttribute("aria-expanded", String(s.view.peek === g));
			const l = p.l;
			const node = l.nodes[g];
			const modified = node?.kind === "tabs" && node.children.some((c) => {
				const pn = l.nodes[c];
				return pn?.kind === "panel" && !pn.hidden && v.hosts.recs.get(pn.instance)?.deco.modified;
			});
			if (modified) b.setAttribute("aria-description", v.messages.modified());
			else b.removeAttribute("aria-description");
			b.toggleAttribute("data-tsl-modified", !!modified);
			this.buttons.set(g, b);
			if (fresh) this.setupButton(b, g);
			return b;
		}
		setupButton(b, g) {
			const v = this.v;
			b.addEventListener("pointerdown", () => {
				this.pressing = true;
				v.winOf(b).setTimeout(() => this.pressing = false, 0);
			});
			b.addEventListener("focus", () => {
				if (this.pressing || this.returning) return;
				if (v.dock.state.view.peek !== g) this.open(g, false);
			});
			b.addEventListener("click", () => {
				this.pressing = false;
				if (v.dock.state.view.peek === g && !this.hover?.byHover) this.close(g, true);
				else this.open(g, false);
				if (this.hover?.group === g) this.hover.byHover = false;
			});
			b.addEventListener("keydown", (e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					if (v.dock.state.view.peek !== g) this.open(g, false);
					afterPaint(v.activeWin(), () => v.focusGroup(g));
				} else if (e.key === "F10" && e.shiftKey || e.key === "ContextMenu") {
					e.preventDefault();
					v.menuBuilders.openGroup(b, g);
				}
			});
			b.addEventListener("contextmenu", (e) => {
				e.preventDefault();
				if (!v.menus.isOpen) v.menuBuilders.openGroup(b, g);
			});
			b.addEventListener("focusout", () => this.leftLater(g));
			b.addEventListener("pointerenter", () => this.hoverIn(g));
			b.addEventListener("pointerleave", () => this.hoverOut(g));
			gesture(b, {
				start: (e) => v.moveDrag.start({ group: g }, e),
				move: (e) => v.moveDrag.move(e),
				end: (e, cancelled) => v.moveDrag.end(cancelled, e)
			});
		}
		dialog(p, g) {
			const { v, r, s } = p;
			const key = `${g}|peek`;
			p.seen.add(key);
			let fresh = false;
			const d = r.el(key, () => {
				fresh = true;
				const e = r.make("dialog", "tsl-peek", key);
				e.setAttribute("popover", "manual");
				e.dataset.tsl = "peek";
				e.id = `tsl-peek-${++uid$3}`;
				return e;
			});
			d.lang = v.lang;
			const name = v.groupName(g);
			d.setAttribute("aria-labelledby", v.regionLabel(key, name));
			if (s.view.peek !== g) p.concealed.add(g);
			r.setChildren(d, [renderNode(p, g)]);
			const panelName = this.buttonName(g).text;
			const keep = this.peekButton(p, `${g}|keep`, "keep", "⇥", v.messages.edge.keep(panelName), () => {
				v.act({
					type: "edge.autoHide",
					group: g,
					autoHide: false
				});
				afterPaint(v.activeWin(), () => v.focusGroup(g));
			});
			const hide = this.peekButton(p, `${g}|hide`, "hide", "–", v.messages.edge.hide(panelName), () => this.close(g, true));
			v.floats.claim(g, [], [keep, hide], []);
			this.dialogs.set(g, d);
			if (fresh) {
				d.addEventListener("focusout", () => this.leftLater(g));
				d.addEventListener("pointerenter", () => this.hoverIn(g, true));
				d.addEventListener("pointerleave", () => this.hoverOut(g));
			}
			return d;
		}
		peekButton(p, key, icon, fallback, label, run) {
			const { v, r } = p;
			p.seen.add(key);
			const b = r.el(key, () => {
				const e = r.make("button", `tsl-winbtn tsl-peek-${icon}`, key);
				e.type = "button";
				e.dataset.tsl = `peek-${icon}`;
				e.addEventListener("click", () => e.run?.());
				return e;
			});
			b.run = run;
			v.icon(b, icon, fallback);
			b.setAttribute("aria-label", label);
			b.dataset.tslTip = label;
			b.lang = v.lang;
			return b;
		}
		/** Place the open peek against its strip, over the main root, as thick as the docked edge would be (decision B). */
		place(g, d) {
			const v = this.v;
			const b = this.buttons.get(g);
			const strip = b?.parentElement;
			const side = b?.dataset.side;
			if (!strip || !side) return;
			const l = v.layout();
			const root = rootsOf(l).find((x) => x.place.type === "edge" && x.place.side === side);
			if (!root) return;
			const size = this.thickness(l, root, side).size || this.step(side, true) * 2;
			const sr = strip.getBoundingClientRect();
			const dir = edgeDirection(side, v.rtl());
			const st = {
				position: "fixed",
				margin: "0",
				inset: "auto"
			};
			if (dir === "left" || dir === "right") Object.assign(st, {
				top: `${sr.top}px`,
				height: `${sr.height}px`,
				width: `${size}px`,
				left: `${dir === "left" ? sr.right : sr.left - size}px`
			});
			else Object.assign(st, {
				left: `${sr.left}px`,
				width: `${sr.width}px`,
				height: `${size}px`,
				top: `${dir === "above" ? sr.bottom : sr.top - size}px`
			});
			Object.assign(d.style, st);
		}
		/** Peek a hidden group. Made here, inside the user's click or key press, its `CloseWatcher` takes the next Escape or back (hueco 15). */
		open(g, byHover) {
			const v = this.v;
			this.shownOnce.add(g);
			if (v.dock.state.view.peek !== g) v.act({
				type: "edge.peek",
				group: g
			});
			if (!byHover) this.watch(g);
			if (this.hover && this.hover.group === g) this.hover.byHover = byHover;
			v.flush();
		}
		/** Close the peek; focus back on its button when asked. */
		close(g, refocus) {
			const v = this.v;
			if (v.dock.state.view.peek !== g) return;
			const r = v.act({
				type: "edge.peek",
				group: null
			});
			if (r.status === "rejected" && r.reason !== "no-change") return;
			this.unwatch();
			v.flush();
			if (refocus) this.backToButton(g);
		}
		/** Focus back on the button of a peek that just closed: coming back does not open it again. */
		backToButton(g) {
			this.returning = true;
			try {
				focusEl(this.buttons.get(g));
			} finally {
				this.returning = false;
			}
		}
		watch(g) {
			this.unwatch();
			const v = this.v;
			const w = closeWatcher(v.winOf(this.dialogs.get(g) ?? this.buttons.get(g) ?? v.container));
			if (!w) return;
			this.watcher = w;
			this.watchFor = g;
			w.oncancel = (e) => {
				if (e.cancelable && v.dock.check({
					type: "edge.peek",
					group: null
				})) e.preventDefault();
			};
			w.onclose = () => {
				if (this.watcher !== w) return;
				this.watcher = null;
				this.watchFor = null;
				if (v.dock.state.view.peek !== g) return;
				const back = this.dialogs.get(g)?.contains(this.dialogs.get(g)?.ownerDocument.activeElement ?? null) || this.buttons.get(g) === this.buttons.get(g)?.ownerDocument.activeElement;
				const r = v.act({
					type: "edge.peek",
					group: null
				});
				if (r.status === "rejected" && r.reason !== "no-change") this.watch(g);
				else if (back) {
					v.flush();
					this.backToButton(g);
				}
			};
		}
		unwatch() {
			const w = this.watcher;
			this.watcher = null;
			this.watchFor = null;
			w?.destroy();
		}
		/** Outside clicks close the peek; what came out of it (menus, tooltips) is not outside (decision E). */
		onDocPointer = (e) => {
			const g = this.v.dock.state.view.peek;
			if (!g) return;
			const t = e.target;
			if (!t || this.dialogs.get(g)?.contains(t) || this.buttons.get(g)?.contains(t) || t.closest?.(CAME_OUT$1)) return;
			this.close(g, false);
		};
		/**
		* Escape by keyboard closes the peek wherever focus is in its document,
		* unless something under it took the key (a menu); focus goes back to its
		* button if it was in the peek. A watcher made without a user's gesture may
		* not get Escape (hueco 15), and without `CloseWatcher` this is all there is
		* (hueco 46). The watcher stays for the back gesture.
		*/
		onDocKey = (e) => {
			const g = this.v.dock.state.view.peek;
			if (e.key !== "Escape" || e.defaultPrevented || !g || this.v.menus.isOpen) return;
			const a = e.target?.ownerDocument?.activeElement ?? null;
			const inside = !!a && (this.dialogs.get(g)?.contains(a) || this.buttons.get(g) === a);
			e.preventDefault();
			this.close(g, inside);
		};
		listenDoc(doc) {
			if (this.docListening === doc) return;
			this.docListening?.removeEventListener("pointerdown", this.onDocPointer, true);
			this.docListening?.removeEventListener("keydown", this.onDocKey);
			this.docListening = doc;
			doc?.addEventListener("pointerdown", this.onDocPointer, true);
			doc?.addEventListener("keydown", this.onDocKey);
		}
		/** Focus left the button or the panel: it closes, unless it went into the other, a menu out of it, or another button of the strip. */
		leftLater(g) {
			const v = this.v;
			const b = this.buttons.get(g);
			if (!b) return;
			afterPaint(v.winOf(b), () => {
				if (v.dock.state.view.peek !== g) return;
				const a = b.ownerDocument.activeElement;
				if (!a || a === b.ownerDocument.body) return;
				if (a === b || this.dialogs.get(g)?.contains(a) || a.closest(CAME_OUT$1) || v.menus.isOpen) return;
				if (a.matches(".tsl-edge-btn")) return;
				if (this.hover?.group === g && this.hover.byHover) return;
				this.close(g, false);
			});
		}
		hoverIn(g, fromPanel = false) {
			const v = this.v;
			const h = this.hover;
			if (h && h.group === g) {
				v.win.clearTimeout(h.close);
				h.close = 0;
				return;
			}
			if (fromPanel || !v.dock.prefs().peekOnHover) return;
			if (h) {
				v.win.clearTimeout(h.open);
				v.win.clearTimeout(h.close);
			}
			const open = v.win.setTimeout(() => {
				if (v.dock.state.view.peek !== g) this.open(g, true);
			}, v.dock.prefs().peekDelay);
			this.hover = {
				group: g,
				open,
				close: 0,
				byHover: true
			};
		}
		hoverOut(g) {
			const v = this.v;
			const h = this.hover;
			if (!h || h.group !== g) return;
			v.win.clearTimeout(h.open);
			if (!h.byHover) {
				this.hover = null;
				return;
			}
			h.close = v.win.setTimeout(() => {
				if (this.hover !== h) return;
				this.hover = null;
				const a = this.buttons.get(g)?.ownerDocument.activeElement;
				if (a && (this.dialogs.get(g)?.contains(a) || v.menus.isOpen)) return;
				this.close(g, false);
			}, 300);
		}
		/** F6 to a strip: its roving button, which peeks its group (hueco 5). */
		focusStrip(side) {
			const strip = this.strips.get(side);
			return focusEl(strip?.querySelector(":scope > .tsl-edge-btn[tabindex=\"0\"]") ?? strip?.querySelector(":scope > .tsl-edge-btn"));
		}
		/** The button of a hidden group on a strip, if painted: a drop there goes into its group. */
		buttonOf(g) {
			const b = this.buttons.get(g);
			return b?.isConnected ? b : null;
		}
		/** The buttons painted in a document, by group, for dropping on them. */
		buttonsIn(doc) {
			return [...this.buttons].filter(([, b]) => b.isConnected && b.ownerDocument === doc);
		}
		/** The strip with a button for a group, for focus after hiding. */
		focusButton(g) {
			this.v.flush();
			return focusEl(this.buttons.get(g));
		}
		get frame() {
			return this.frameEl;
		}
		dispose() {
			this.unwatch();
			this.listenDoc(null);
			this.ro?.disconnect();
			if (this.hover) {
				this.v.win.clearTimeout(this.hover.open);
				this.v.win.clearTimeout(this.hover.close);
			}
		}
	};
	// ../dom/dist/views/mobile.js
	/**
	* The mobile view (`diseno-presentaciones.md`, 7, decisions 2 and 3), painted
	* for a main root with the `mobile` presentation: a top bar with the active
	* panel's title (`h2`) and its tab menu, one panel on screen, the tab bar
	* below (the main group's header at `block-end`), and «More (N)», which opens
	* the dock's own «All panels» sheet.
	*/
	/** What clicks outside «All panels» do not count: what came out of it. */
	const CAME_OUT = ".tsl-menu, .tsl-tooltip";
	let uid$2 = 0;
	var MobileView = class {
		v;
		on = false;
		mainGroup = null;
		top = null;
		all = null;
		constructor(v) {
			this.v = v;
		}
		/** At the start of a render: is the main root painted as a phone, and which group is its bar. */
		begin(l) {
			const main = mainRoot(l);
			this.on = main?.presentation === "mobile";
			const top = main?.children[0];
			this.mainGroup = this.on && top !== void 0 && l.nodes[top]?.kind === "tabs" ? top : null;
			if (!this.on) this.closeAll(false);
			return this.on;
		}
		get active() {
			return this.on;
		}
		isBar(group) {
			return this.on && group === this.mainGroup;
		}
		/** Where the mobile view puts a group's header: the bar below, or on top in a sheet (hueco 38). */
		forcedHeader(group) {
			if (!this.on) return null;
			if (group === this.mainGroup) return "block-end";
			const l = this.v.layout();
			const r = l.nodes[rootOf(l, group) ?? ""];
			return r?.kind === "root" && (r.place.type === "sheet" || r.place.type === "nested") ? "block-start" : null;
		}
		/** The tab bar, for the sheets' space. */
		barEl() {
			return this.mainGroup ? this.v.groups.get(this.mainGroup)?.headerEl ?? null : null;
		}
		/**
		* The panels «All panels» lists besides the bar's left-out tabs: those in
		* sheets and the hidden ones (decision 3). Those placed in a dock inside a
		* panel are in its own tabs, not here (`diseno-presentaciones.md`, 10, 18).
		*/
		outside() {
			const v = this.v;
			const l = v.layout();
			const recent = new Set([...v.recent.values()].flat());
			const out = [];
			for (const id of Object.keys(v.dock.state.doc.instances)) {
				if (!v.isKnown(id)) continue;
				const p = panelNode(l, id);
				const r = p ? l.nodes[rootOf(l, p.id) ?? ""] : void 0;
				const inSheet = r?.kind === "root" && r.place.type === "sheet";
				if (!p || p.hidden) out.push({
					instance: id,
					hidden: true,
					inSheet,
					recent: recent.has(id)
				});
				else if (inSheet) out.push({
					instance: id,
					hidden: false,
					inSheet,
					recent: recent.has(id)
				});
			}
			return out;
		}
		outsideCount() {
			return this.on ? this.outside().length : 0;
		}
		/** The top bar, painted after the main root so its group's actions can move in (hueco 28). */
		topBar(p) {
			const { v, r, l } = p;
			const key = "tsl:mobile-top";
			p.seen.add(key);
			const el = r.el(key, () => {
				const e = v.doc.createElement("div");
				e.className = "tsl-mobile-top";
				e.dataset.tsl = "mobile-top";
				const h = v.doc.createElement("h2");
				h.className = "tsl-mobile-title";
				const name = v.doc.createElement("span");
				name.dir = "auto";
				h.append(name);
				const actions = v.doc.createElement("div");
				actions.className = "tsl-mobile-actions";
				const menu = v.doc.createElement("button");
				menu.type = "button";
				menu.className = "tsl-mobile-menu";
				menu.dataset.tsl = "mobile-menu";
				menu.dataset.tslControl = "";
				menu.setAttribute("aria-haspopup", "menu");
				menu.setAttribute("aria-expanded", "false");
				menu.addEventListener("click", () => {
					const act = this.mainGroup ? v.layout().active[this.mainGroup] : void 0;
					if (act) v.menuBuilders.openTab(menu, act);
				});
				e.append(h, actions, menu);
				return e;
			});
			this.top = el;
			el.lang = v.lang;
			const [h, actions, menu] = [...el.children];
			const nameEl = h.firstElementChild;
			const act = this.mainGroup ? l.active[this.mainGroup] : void 0;
			const shown = act && !panelNode(l, act)?.hidden && v.isKnown(act) ? act : void 0;
			const name = shown ? v.panelName(shown) : null;
			if (nameEl.textContent !== (name?.text ?? "")) nameEl.textContent = name?.text ?? "";
			if (name?.lang) nameEl.lang = name.lang;
			menu.hidden = !shown;
			const label = name ? v.messages.tabMenu(name.text) : "";
			menu.setAttribute("aria-label", label);
			menu.dataset.tslTip = label;
			v.icon(menu, "groupMenu", "⋯");
			if (this.mainGroup) v.groups.get(this.mainGroup)?.placeActions(actions);
			return el;
		}
		/**
		* An open sheet covers the bottom of the main panel: with peek and half, the
		* panel shrinks to what is left (WCAG 2.4.11); with full, only it is inert,
		* and both bars stay in use (decision 4).
		*/
		cover(px, full) {
			const v = this.v;
			const main = v.edges.frame?.querySelector(":scope > .tsl-root");
			if (!main) return;
			if (this.on && px > 0) main.style.setProperty("--tsl-sheet-cover", `${Math.round(px)}px`);
			else main.style.removeProperty("--tsl-sheet-cover");
			const panels = this.mainGroup ? v.groups.get(this.mainGroup)?.el.querySelector(":scope > .tsl-panels") : null;
			if (panels) panels.inert = this.on && full;
		}
		/** Focus the main root's active tab: where focus goes when what had it is gone (decision 5). */
		focusMain() {
			const v = this.v;
			if (this.mainGroup && v.layout().nodes[this.mainGroup]) {
				v.flush();
				v.focusActive(this.mainGroup);
				const a = v.doc.activeElement;
				if (a && a !== v.doc.body) return;
			}
			v.focusFirst();
		}
		/**
		* «All panels»: a sheet of the dock with a search box and a `listbox` of the
		* panels not in the bar, marked «Recent» and «Hidden». It goes over the open
		* sheet without changing its height (decision 3).
		*/
		openAll(anchor) {
			const v = this.v;
			this.closeAll(false);
			const doc = anchor.ownerDocument;
			const m = v.messages;
			const dialog = doc.createElement("dialog");
			dialog.className = "tsl-sheet tsl-all";
			dialog.dataset.tsl = "all-panels";
			dialog.dataset.height = "full";
			dialog.toggleAttribute("data-tsl-still", true);
			dialog.setAttribute("popover", "manual");
			dialog.lang = v.lang;
			const title = doc.createElement("div");
			title.className = "tsl-sheet-title";
			const h = doc.createElement("h2");
			h.className = "tsl-sheet-name";
			h.id = `tsl-all-${++uid$2}`;
			h.textContent = m.mobile.allPanels();
			const close = doc.createElement("button");
			close.type = "button";
			close.className = "tsl-sheet-close";
			close.dataset.tsl = "all-close";
			close.setAttribute("aria-label", m.sheet.close(m.mobile.allPanels()));
			close.dataset.tslTip = m.sheet.close(m.mobile.allPanels());
			v.icon(close, "close", "×");
			title.append(h, close);
			dialog.setAttribute("aria-labelledby", h.id);
			const input = doc.createElement("input");
			input.className = "tsl-picker-input tsl-all-search";
			input.setAttribute("role", "combobox");
			input.setAttribute("aria-expanded", "true");
			input.setAttribute("aria-autocomplete", "list");
			input.setAttribute("aria-label", m.searchPanels());
			input.dir = "auto";
			const list = doc.createElement("div");
			list.className = "tsl-picker-list tsl-all-list";
			list.setAttribute("role", "listbox");
			list.id = `tsl-all-list-${uid$2}`;
			list.setAttribute("aria-label", m.mobile.allPanels());
			input.setAttribute("aria-controls", list.id);
			dialog.append(title, input, list);
			const left = this.mainGroup ? v.groups.get(this.mainGroup)?.overflowed ?? [] : [];
			const recent = new Set([...v.recent.values()].flat());
			const entries = [...left.map((instance) => ({
				instance,
				hidden: false,
				inSheet: false,
				recent: recent.has(instance)
			})), ...this.outside()];
			entries.sort((a, b) => Number(b.recent) - Number(a.recent));
			let current = 0;
			let shown = [];
			const draw = () => {
				const q = input.value.trim().toLocaleLowerCase(v.lang);
				shown = entries.filter((e) => v.panelName(e.instance).text.toLocaleLowerCase(v.lang).includes(q));
				current = Math.min(current, Math.max(0, shown.length - 1));
				list.replaceChildren(...shown.map((e, i) => {
					const o = doc.createElement("div");
					o.className = "tsl-option";
					o.setAttribute("role", "option");
					o.id = `${list.id}-${i}`;
					o.setAttribute("aria-selected", String(i === current));
					const name = v.panelName(e.instance);
					const n = doc.createElement("span");
					n.dir = "auto";
					if (name.lang) n.lang = name.lang;
					n.textContent = name.text;
					o.append(n);
					const marks = [e.recent ? m.mobile.recent() : "", e.hidden ? m.mobile.hidden() : e.inSheet ? m.mobile.inSheet() : ""].filter(Boolean);
					for (const mark of marks) {
						const s = doc.createElement("span");
						s.className = "tsl-all-mark";
						s.textContent = `, ${mark}`;
						o.append(s);
					}
					o.addEventListener("pointerdown", (ev) => ev.preventDefault());
					o.addEventListener("click", () => choose(e));
					return o;
				}));
				const cur = list.children[current];
				if (cur) input.setAttribute("aria-activedescendant", cur.id);
				else input.removeAttribute("aria-activedescendant");
			};
			const choose = (e) => {
				this.closeAll(true);
				if (v.act(e.hidden ? {
					type: "panel.show",
					instance: e.instance
				} : {
					type: "panel.activate",
					instance: e.instance
				}).status !== "applied") return;
				if (e.hidden) v.act({
					type: "panel.activate",
					instance: e.instance
				});
				v.flush();
				const g = v.groupOfInstance(e.instance);
				if (g && (g === this.mainGroup || hostAbove(v.layout(), g) !== void 0)) v.focusTab(e.instance);
			};
			input.addEventListener("input", () => {
				current = 0;
				draw();
			});
			input.addEventListener("keydown", (e) => {
				if (e.key === "ArrowDown") current = Math.min(current + 1, shown.length - 1);
				else if (e.key === "ArrowUp") current = Math.max(current - 1, 0);
				else if (e.key === "Enter") {
					const x = shown[current];
					if (x) choose(x);
				} else return;
				e.preventDefault();
				draw();
			});
			close.addEventListener("click", () => this.closeAll(true));
			dialog.addEventListener("keydown", (e) => {
				if (e.key === "Escape" && !this.all?.watcher && !e.defaultPrevented) {
					e.preventDefault();
					this.closeAll(true);
				}
			});
			const onDoc = (e) => {
				const t = e.target;
				if (!t || dialog.contains(t) || t === anchor || anchor.contains(t) || t.closest?.(CAME_OUT)) return;
				this.closeAll(false);
			};
			doc.addEventListener("pointerdown", onDoc, true);
			v.surfaceOf(anchor).container.append(dialog);
			showWithoutFocus(dialog);
			const s = this.space();
			Object.assign(dialog.style, {
				position: "fixed",
				margin: "0",
				inset: "auto",
				left: `${s.left}px`,
				width: `${s.width}px`,
				top: `${s.top}px`,
				height: `${Math.max(0, s.bottom - s.top)}px`
			});
			const watcher = closeWatcher(v.winOf(anchor));
			if (watcher) watcher.onclose = () => this.all?.watcher === watcher && this.closeAll(true);
			this.all = {
				dialog,
				anchor,
				watcher,
				off: () => doc.removeEventListener("pointerdown", onDoc, true)
			};
			anchor.setAttribute("aria-expanded", "true");
			draw();
			focusEl(input);
		}
		space() {
			const v = this.v;
			const f = (v.edges.frame ?? v.container).getBoundingClientRect();
			const top = this.top?.isConnected ? this.top.getBoundingClientRect().bottom : f.top;
			const bar = this.barEl();
			return {
				top,
				bottom: bar ? bar.getBoundingClientRect().top : f.bottom,
				left: f.left,
				width: f.width
			};
		}
		/** Close «All panels»; focus back on «More» when asked. */
		closeAll(refocus) {
			const a = this.all;
			if (!a) return;
			this.all = null;
			a.off();
			const w = a.watcher;
			a.watcher = null;
			w?.destroy();
			a.dialog.remove();
			a.anchor.setAttribute("aria-expanded", "false");
			if (refocus) {
				if (a.anchor.isConnected && !a.anchor.hidden) focusEl(a.anchor);
				else afterPaint(this.v.activeWin(), () => this.focusMain());
			}
		}
		get allOpen() {
			return !!this.all;
		}
		dispose() {
			this.closeAll(false);
		}
	};
	// ../dom/dist/views/sheet.js
	/**
	* Mobile sheets (`diseno-presentaciones.md`, 7, decisions A, 4 and 5). Each
	* sheet root is a `<dialog popover="manual">` with its own `CloseWatcher`
	* (decision E), above the tab bar: a handle that is a button with the height
	* in its name, a title row with the active panel's name and a close button,
	* and its group. Closing is `sheet.height` to `closed`; the panels stay. The
	* dialog stays where it is and only its popover changes, so hosts never move
	* when it opens or closes (hueco 30).
	*/
	const HEIGHTS = [
		"full",
		"half",
		"peek"
	];
	let uid$1 = 0;
	var Sheets = class {
		v;
		els = /* @__PURE__ */ new Map();
		/** Sheets opened at least once: painted since (huecos 29 and 30). */
		shownOnce = /* @__PURE__ */ new Set();
		/** Heights at the last render, to focus and announce what changed (decision 5). */
		heights = /* @__PURE__ */ new Map();
		/** What opened each open sheet: focus goes back there (decision 5). */
		openers = /* @__PURE__ */ new Map();
		watcher = null;
		watchFor = null;
		/** The sheet whose handle is being dragged: its height follows the pointer. */
		dragging = null;
		constructor(v) {
			this.v = v;
		}
		/** Sheet roots of the layout, as dialogs to place in the frame after the main root. */
		paint(p, l) {
			const out = [];
			for (const root of rootsOf(l)) {
				if (root.place.type !== "sheet") continue;
				const sheet = l.nodes[root.children[0] ?? ""];
				if (sheet?.kind !== "sheet") continue;
				out.push(this.sheet(p, root, sheet));
			}
			return out;
		}
		/** The sheet node of a root, and the group inside. */
		groupOf(l, sheet) {
			const g = sheet.children[0];
			return g !== void 0 && l.nodes[g]?.kind === "tabs" ? g : void 0;
		}
		sheet(p, root, sheet) {
			const { v, r, l } = p;
			const key = `${root.id}|sheet`;
			p.seen.add(key);
			p.seen.add(root.id);
			p.seen.add(sheet.id);
			let e = this.els.get(sheet.id);
			const d = r.el(key, () => {
				e = this.make(p, sheet.id);
				return e.dialog;
			});
			if (!e || e.dialog !== d) e = this.make(p, sheet.id, d);
			this.els.set(sheet.id, e);
			const group = this.groupOf(l, sheet);
			const open = sheet.height !== "closed";
			if (open) this.shownOnce.add(sheet.id);
			d.lang = v.lang;
			d.dataset.height = sheet.height;
			d.dataset.tslNode = sheet.id;
			const act = group ? l.active[group] : void 0;
			const name = act ? v.panelName(act) : {
				text: group ? v.groupName(group) : "",
				lang: v.lang
			};
			if (e.name.textContent !== name.text) e.name.textContent = name.text;
			if (name.lang) e.name.lang = name.lang;
			e.title.id ||= `tsl-sheet-title-${++uid$1}`;
			d.setAttribute("aria-labelledby", e.title.id);
			const h = open ? sheet.height : "half";
			e.handle.setAttribute("aria-label", v.messages.sheet.handle(h));
			e.handle.dataset.tslTip = v.messages.sheet.handle(h);
			e.handle.lang = v.lang;
			e.close.setAttribute("aria-label", v.messages.sheet.close(name.text));
			e.close.dataset.tslTip = v.messages.sheet.close(name.text);
			e.close.lang = v.lang;
			const actLabel = act ? v.messages.tabMenu(name.text) : "";
			e.menu.hidden = !act;
			e.menu.setAttribute("aria-label", actLabel);
			e.menu.dataset.tslTip = actLabel;
			e.menu.lang = v.lang;
			v.icon(e.menu, "groupMenu", "⋯");
			v.icon(e.handle, "sheetHandle", "");
			v.icon(e.close, "close", "×");
			const kids = [e.handle, e.row];
			if (group && (this.shownOnce.has(sheet.id) || open)) {
				if (!open || sheet.height === "peek") p.concealed.add(group);
				kids.push(renderNode(p, group));
				v.groups.get(group)?.placeActions(e.actions);
			}
			r.setChildren(d, kids);
			return d;
		}
		make(p, sheet, existing) {
			const { v } = p;
			const doc = v.doc;
			const dialog = existing ?? p.r.make("dialog", "tsl-sheet", sheet);
			if (!existing) {
				dialog.setAttribute("popover", "manual");
				dialog.dataset.tsl = "sheet";
			}
			const handle = doc.createElement("button");
			handle.type = "button";
			handle.className = "tsl-sheet-handle";
			handle.dataset.tsl = "sheet-handle";
			handle.dataset.tslControl = "";
			handle.setAttribute("aria-haspopup", "menu");
			handle.setAttribute("aria-expanded", "false");
			const title = doc.createElement("div");
			title.className = "tsl-sheet-title";
			title.dataset.tsl = "sheet-title";
			const heading = doc.createElement("h2");
			heading.className = "tsl-sheet-name";
			const name = doc.createElement("span");
			name.dir = "auto";
			heading.append(name);
			const actions = doc.createElement("div");
			actions.className = "tsl-sheet-actions";
			const close = doc.createElement("button");
			close.type = "button";
			close.className = "tsl-sheet-close";
			close.dataset.tsl = "sheet-close";
			const menu = doc.createElement("button");
			menu.type = "button";
			menu.className = "tsl-sheet-close tsl-sheet-menu";
			menu.dataset.tsl = "sheet-menu";
			menu.dataset.tslControl = "";
			menu.setAttribute("aria-haspopup", "menu");
			menu.setAttribute("aria-expanded", "false");
			menu.addEventListener("click", () => {
				const n = v.layout().nodes[sheet];
				const g = n?.kind === "sheet" ? n.children[0] : void 0;
				const act = g ? v.layout().active[g] : void 0;
				if (act) v.menuBuilders.openTab(menu, act);
			});
			title.append(heading, actions, menu, close);
			heading.id = `tsl-sheet-title-${++uid$1}`;
			const els = {
				dialog,
				handle,
				title: heading,
				row: title,
				name,
				actions,
				close,
				menu
			};
			close.addEventListener("click", () => this.setHeight(sheet, "closed"));
			handle.addEventListener("click", () => this.openMenu(sheet, handle));
			handle.addEventListener("keydown", (e) => {
				if (e.key === "ArrowUp" || e.key === "ArrowDown") {
					e.preventDefault();
					this.openMenu(sheet, handle);
				}
			});
			this.dragHandle(handle, sheet);
			return els;
		}
		/** «Full», «Half», «Peek» as `menuitemradio`: the height without dragging (WCAG 2.5.7). */
		openMenu(sheet, handle) {
			const v = this.v;
			const n = v.layout().nodes[sheet];
			if (n?.kind !== "sheet") return;
			const items = HEIGHTS.map((h) => ({
				label: v.messages.sheet.heightName(h),
				checked: n.height === h,
				run: () => this.setHeight(sheet, h)
			}));
			v.menus.open(handle, items, { label: handle.getAttribute("aria-label") ?? "" });
		}
		/** Set a height; closing gives focus back as decision 5 says. */
		setHeight(sheet, height) {
			const v = this.v;
			const r = v.act({
				type: "sheet.height",
				sheet,
				height
			});
			v.flush();
			return r.status === "applied";
		}
		/** Space between the top bar and the tab bar, in client px (decision 4). */
		space() {
			const v = this.v;
			const frame = v.edges.frame;
			const f = frame?.getBoundingClientRect() ?? v.container.getBoundingClientRect();
			const top = frame?.querySelector(":scope > [data-tsl=\"mobile-top\"]")?.getBoundingClientRect().bottom ?? f.top;
			const bar = v.mobile.barEl();
			const bottom = bar && !bar.hidden ? bar.getBoundingClientRect().top : f.bottom;
			const main = frame?.querySelector(":scope > .tsl-root")?.getBoundingClientRect() ?? f;
			return {
				top,
				bottom,
				left: main.left,
				width: main.width
			};
		}
		/** Height in px of an open sheet: the handle and title for peek, half or all of the space (decision 4). */
		px(e, h) {
			const s = this.space();
			const avail = Math.max(0, s.bottom - s.top);
			if (h === "full") return avail;
			if (h === "half") return Math.round(avail / 2);
			return Math.min(avail, Math.ceil(e.handle.getBoundingClientRect().height + e.row.getBoundingClientRect().height + 2));
		}
		place(e, height) {
			const s = this.space();
			Object.assign(e.dialog.style, {
				position: "fixed",
				margin: "0",
				inset: "auto",
				maxWidth: "none",
				maxHeight: "none",
				left: `${s.left}px`,
				width: `${s.width}px`,
				top: `${s.bottom - height}px`,
				height: `${height}px`
			});
		}
		/** After the pass: show and place the open sheet, close the others, move focus and say what changed. */
		finish() {
			const v = this.v;
			const l = v.layout();
			let cover = 0;
			let full = false;
			for (const [id, e] of this.els) {
				const n = l.nodes[id];
				if (!e.dialog.isConnected || n?.kind !== "sheet") {
					this.els.delete(id);
					this.heights.delete(id);
					if (this.watchFor === id) this.unwatch();
					continue;
				}
				const was = this.heights.get(id) ?? "closed";
				const now = n.height;
				this.heights.set(id, now);
				const isOpen = e.dialog.matches(":popover-open");
				if (now !== "closed") {
					if (!isOpen) {
						const a = e.dialog.ownerDocument.activeElement;
						if (a && a !== e.dialog.ownerDocument.body && !e.dialog.contains(a)) this.openers.set(id, a);
						e.dialog.toggleAttribute("data-tsl-still", true);
						showWithoutFocus(e.dialog);
						afterPaint(v.winOf(e.dialog), () => e.dialog.removeAttribute("data-tsl-still"));
					}
					if (this.dragging !== id) this.place(e, this.px(e, now));
					if (now === "full") full = true;
					else cover = Math.max(cover, this.px(e, now));
					if (this.watchFor !== id) this.watch(id);
				} else if (isOpen) {
					e.dialog.hidePopover();
					if (this.watchFor === id) this.unwatch();
				}
				if (was === now) continue;
				const name = e.name.textContent ?? "";
				if (was === "closed" && now !== "closed") {
					focusEl(e.handle);
					afterPaint(v.winOf(e.dialog), () => v.announcer.say(v.messages.sheet.opened(name, now)));
				} else if (now === "closed") {
					this.giveBack(id, e);
					afterPaint(v.winOf(e.dialog), () => v.announcer.say(v.messages.sheet.closed(name)));
				} else afterPaint(v.winOf(e.dialog), () => v.announcer.say(v.messages.sheet.handle(now)));
			}
			v.mobile.cover(cover, full);
			const open = this.openSheet();
			this.listenKeys(open ? this.els.get(open)?.dialog.ownerDocument ?? null : null);
		}
		/** Focus back to what opened it; if it is gone, to the main root's active tab; never to `body` (decision 5). */
		giveBack(id, e) {
			const v = this.v;
			const doc = e.dialog.ownerDocument;
			const a = doc.activeElement;
			const had = !a || a === doc.body || e.dialog.contains(a);
			const opener = this.openers.get(id);
			this.openers.delete(id);
			if (!had) return;
			if (opener?.isConnected && !e.dialog.contains(opener) && !opener.closest("[inert]") && focusEl(opener)) return;
			v.mobile.focusMain();
		}
		watch(id) {
			this.unwatch();
			const v = this.v;
			const e = this.els.get(id);
			const w = closeWatcher(v.winOf(e?.dialog ?? v.container));
			if (!w) return;
			this.watcher = w;
			this.watchFor = id;
			w.oncancel = (ev) => {
				if (ev.cancelable && v.dock.check({
					type: "sheet.height",
					sheet: id,
					height: "closed"
				})) ev.preventDefault();
			};
			w.onclose = () => {
				if (this.watcher !== w) return;
				this.watcher = null;
				this.watchFor = null;
				const n = v.layout().nodes[id];
				if (n?.kind !== "sheet" || n.height === "closed") return;
				if (!this.setHeight(id, "closed")) this.watch(id);
			};
		}
		unwatch() {
			const w = this.watcher;
			this.watcher = null;
			this.watchFor = null;
			w?.destroy();
		}
		/**
		* Dragging the handle: the height follows the pointer and settles on the
		* nearest height; below peek, it closes. It starts after 4 px with a mouse
		* or pen and 8 with a finger, without the hold (hueco 37). A press without
		* moving is a click: it opens the menu.
		*/
		dragHandle(handle, sheet) {
			const v = this.v;
			let d = null;
			gesture(handle, {
				start: (e) => {
					const n = v.layout().nodes[sheet];
					const els = this.els.get(sheet);
					if (n?.kind !== "sheet" || n.height === "closed" || !els) return false;
					d = {
						y0: e.clientY,
						h0: els.dialog.getBoundingClientRect().height,
						last: e.clientY,
						moved: false,
						slop: e.pointerType === "touch" ? 8 : 4
					};
					return true;
				},
				move: (e) => {
					const els = this.els.get(sheet);
					if (!d || !els) return;
					d.last = e.clientY;
					if (!d.moved && Math.abs(d.last - d.y0) < d.slop) return;
					d.moved = true;
					this.dragging = sheet;
					const s = this.space();
					const h = Math.max(0, Math.min(s.bottom - s.top, d.h0 + (d.y0 - d.last)));
					els.dialog.toggleAttribute("data-tsl-still", true);
					this.place(els, h);
				},
				end: (_e, cancelled) => {
					const x = d;
					d = null;
					this.dragging = null;
					this.els.get(sheet)?.dialog.removeAttribute("data-tsl-still");
					const els = this.els.get(sheet);
					if (!x || !els) return;
					if (!x.moved) {
						if (!cancelled) this.openMenu(sheet, handle);
						return;
					}
					const n = v.layout().nodes[sheet];
					if (cancelled || n?.kind !== "sheet") {
						v.invalidate();
						return;
					}
					const h = x.h0 + (x.y0 - x.last);
					const options = HEIGHTS.map((k) => [k, this.px(els, k)]);
					const peek = this.px(els, "peek");
					let best = "closed";
					if (h >= peek / 2) {
						let gap = 1e400;
						for (const [k, px] of options) if (Math.abs(px - h) < gap) {
							gap = Math.abs(px - h);
							best = k;
						}
					}
					if (best === n.height) v.invalidate();
					else this.setHeight(sheet, best);
					if (best !== "closed") focusEl(handle);
				}
			}, { immediate: true });
		}
		/** The open sheet's handle, if any. */
		openSheet() {
			const l = this.v.layout();
			for (const [id] of this.els) {
				const n = l.nodes[id];
				if (n?.kind === "sheet" && n.height !== "closed") return id;
			}
			return null;
		}
		/**
		* Escape by keyboard closes the open sheet, wherever focus is in its
		* document, unless something under it took the key (a menu). A watcher made
		* without a user's gesture may not get Escape (hueco 15); with none, this is
		* all there is (hueco 46). The watcher stays for the back gesture.
		*/
		onKey = (e) => {
			if (e.key !== "Escape" || e.defaultPrevented || this.v.menus.isOpen || this.v.mobile.allOpen) return;
			const open = this.openSheet();
			if (!open) return;
			e.preventDefault();
			this.setHeight(open, "closed");
		};
		keysDoc = null;
		listenKeys(doc) {
			if (this.keysDoc === doc) return;
			this.keysDoc?.removeEventListener("keydown", this.onKey);
			this.keysDoc = doc;
			doc?.addEventListener("keydown", this.onKey);
		}
		dispose() {
			this.unwatch();
			this.listenKeys(null);
		}
	};
	// ../dom/dist/views/board.js
	/**
	* The board (`diseno-presentaciones.md`, 8): widgets on a CSS grid, one panel
	* each, in the DOM in reading order. A widget moves and changes size one cell
	* at a time from its handle (move mode) or its menu, and with the pointer by
	* its handle, its header or its corner. Each step is said with its position;
	* those pushed down are named.
	*/
	/** Below this many CSS px per column, widgets go one under another (`diseno-presentaciones.md`, 8, 11). */
	const NARROW_COLUMN = 40;
	let uid = 0;
	var Board = class {
		v;
		/** The widget in move mode, and the history key of its steps. */
		moving = null;
		drag = null;
		observers = /* @__PURE__ */ new Map();
		drops = /* @__PURE__ */ new Map();
		boards = /* @__PURE__ */ new Map();
		/** How each board is drawn now, by its width. */
		arranged = /* @__PURE__ */ new Map();
		/** Rows the content of each fitted widget needs, by widget (`BoardHints.fit`). */
		needs = /* @__PURE__ */ new Map();
		/** Who looks at the content of each fitted widget. */
		fits = /* @__PURE__ */ new Map();
		fitOn = true;
		/** While something is dragged over a board, it is drawn with the cells it has. */
		fitHeld = false;
		fitTimer;
		/** Out of view cells come into view near the edge (`diseno-presentaciones.md`, 9, fault 4). */
		scroll = new AutoScroll((at) => this.move(at));
		constructor(v) {
			this.v = v;
		}
		/** The board element of a grid, once painted. */
		el(grid) {
			const el = this.boards.get(grid);
			return el?.isConnected ? el : void 0;
		}
		/** The grid a widget sits in, with its cell. */
		slot(group) {
			const l = this.v.layout();
			const n = l.nodes[group];
			const g = n?.parent ? l.nodes[n.parent] : void 0;
			if (g?.kind !== "grid") return null;
			const index = g.children.indexOf(group);
			const cell = g.cells[index];
			return cell ? {
				grid: g,
				index,
				cell
			} : null;
		}
		isWidget(group) {
			return this.slot(group) !== null;
		}
		isMoving(group) {
			return this.moving?.group === group;
		}
		/** A grid: widgets in reading order, each placed by its cell, and the drop spot. */
		paint(p, n) {
			const { v, r, l } = p;
			p.seen.add(n.id);
			const el = r.el(n.id, () => {
				const e = r.make("div", "tsl-board", n.id);
				e.dataset.tsl = "board";
				return e;
			});
			this.boards.set(n.id, el);
			this.watch(n.id, el);
			const how = this.arranged.get(n.id) ?? null;
			el.toggleAttribute("data-tsl-stacked", how === "stack");
			el.toggleAttribute("data-tsl-paired", how === "pair");
			el.style.setProperty("--tsl-columns", String(how === "pair" ? 2 : n.columns));
			this.watchFits(n);
			const cells = this.drawn(n);
			el.style.setProperty("--tsl-row-height", `${n.rowHeight ?? 80}px`);
			const kids = [];
			for (const k of readingIndices(n.cells)) {
				const id = n.children[k];
				const cell = cells[k];
				const w = renderNode(p, id);
				place$1(w, cell);
				w.toggleAttribute("data-tsl-gone", !shownNode(v, l, id));
				kids.push(w);
			}
			const dropKey = `${n.id}:drop`;
			p.seen.add(dropKey);
			const drop = r.el(dropKey, () => {
				const d = r.make("div", "tsl-board-drop", dropKey);
				d.dataset.tsl = "board-drop";
				d.setAttribute("aria-hidden", "true");
				d.hidden = true;
				return d;
			});
			this.drops.set(n.id, drop);
			kids.push(drop);
			r.setChildren(el, kids);
			return el;
		}
		/** Narrow boards stack their widgets (hueco 11), or draw them in two columns first when the app asks for it. */
		watch(grid, el) {
			if (this.observers.has(grid)) return;
			const ro = new (this.v.winOf(el)).ResizeObserver(() => {
				const n = this.v.layout().nodes[grid];
				const width = el.offsetWidth;
				if (n?.kind !== "grid" || width === 0) return;
				const { stackBelow, twoColumnsBelow } = this.v.options.board ?? {};
				const how = (stackBelow !== void 0 ? width < stackBelow : el.clientWidth / n.columns < NARROW_COLUMN) ? "stack" : twoColumnsBelow !== void 0 && width < twoColumnsBelow ? "pair" : null;
				if (how === (this.arranged.get(grid) ?? null)) return;
				if (this.moving) this.release();
				this.arranged.set(grid, how);
				this.v.invalidate();
			});
			ro.observe(el);
			this.observers.set(grid, ro);
		}
		/** The board is drawn another way than its cells, too narrow for them: nothing moves by hand. */
		stacked(group) {
			const s = this.slot(group);
			return !!s && (this.arranged.get(s.grid.id) ?? null) !== null;
		}
		/** The cells as drawn: those of the layout, in two columns, or closed up over the widgets fitted to their content. */
		drawn(n) {
			const hidden = hiddenWidgets(n, (k) => this.v.layout().nodes[k]);
			if (this.arranged.get(n.id) === "pair") return pairCells(n, hidden);
			if (!this.fitOn || this.fitHeld) return n.cells;
			const rows = /* @__PURE__ */ new Map();
			n.children.forEach((id, k) => {
				const want = this.needs.get(id);
				if (want !== void 0 && this.fits.has(id)) rows.set(k, want);
			});
			return rows.size ? fitCells(n, rows, hidden) : n.cells;
		}
		/** The instance in a widget, when its type is drawn as tall as its content. */
		fitted(widget) {
			const l = this.v.layout();
			const g = l.nodes[widget];
			const p = g?.kind === "tabs" ? l.nodes[g.children[0] ?? ""] : void 0;
			if (p?.kind !== "panel") return void 0;
			const type = this.v.dock.state.doc.instances[p.instance]?.type;
			return type !== void 0 && this.v.dock.type(type)?.board?.fit ? p.instance : void 0;
		}
		/** Measure the fitted widgets again when what is in them changes. */
		watchFits(n) {
			const now = /* @__PURE__ */ new Set();
			for (const id of n.children) {
				const instance = this.fitted(id);
				if (instance === void 0) continue;
				now.add(id);
				const { panel } = this.v.hosts.get(instance);
				if (this.fits.get(id)?.panel === panel) continue;
				this.fits.get(id)?.stop();
				const win = this.v.winOf(panel);
				const changed = () => this.scheduleFit();
				const mo = new win.MutationObserver(changed);
				mo.observe(panel, {
					childList: true,
					subtree: true,
					characterData: true,
					attributes: true,
					attributeFilter: [
						"class",
						"hidden",
						"style",
						"open"
					]
				});
				const ro = new win.ResizeObserver(changed);
				ro.observe(panel);
				this.fits.set(id, {
					panel,
					stop: () => (mo.disconnect(), ro.disconnect())
				});
			}
			for (const [id, f] of this.fits) {
				if (now.has(id) || this.slot(id) && this.slot(id)?.grid.id !== n.id) continue;
				f.stop();
				this.fits.delete(id);
				this.needs.delete(id);
			}
		}
		scheduleFit() {
			if (this.fitTimer !== void 0) return;
			this.fitTimer = setTimeout(() => {
				this.fitTimer = void 0;
				this.measureFits();
			});
		}
		/** Rows each fitted widget needs for its header and all its content; drawn again when that moves something. */
		measureFits() {
			if (this.fitHeld) return;
			let changed = false;
			for (const id of this.fits.keys()) {
				const s = this.slot(id);
				const instance = this.fitted(id);
				const board = s && this.el(s.grid.id);
				const group = this.v.nodeEl(id);
				if (!board || !group || instance === void 0) continue;
				const rec = this.v.hosts.get(instance);
				if (!rec.created || rec.panel.offsetHeight === 0) continue;
				const cs = board.ownerDocument.defaultView?.getComputedStyle(board);
				const gap = parseFloat(cs?.rowGap ?? "0") || 0;
				const want = (group.offsetHeight - rec.panel.offsetHeight + contentHeight(rec) + gap) / (this.rowHeight(board, s.grid) + gap);
				const rows = Math.ceil(want - .02);
				if (this.needs.get(id) === rows) continue;
				this.needs.set(id, rows);
				changed = true;
			}
			if (changed) this.v.invalidate();
		}
		/** Fit widgets to their content, or draw every one with the rows of its cell (a presentation, a phone). */
		setFit(on) {
			if (this.fitOn === on) return;
			this.fitOn = on;
			this.v.invalidate();
		}
		/**
		* Draw a board with the cells it has, while something is dragged over it: the
		* cells under the pointer are then those of the layout. `keep` stays where it is seen.
		*/
		hold(grid, keep) {
			if (this.fitHeld) return;
			this.fitHeld = true;
			const n = this.v.layout().nodes[grid];
			const board = this.el(grid);
			if (!this.fitOn || !board || n?.kind !== "grid" || !this.fits.size) return;
			const el = keep !== void 0 ? this.v.nodeEl(keep) : null;
			const was = el?.getBoundingClientRect().top ?? 0;
			this.v.invalidate();
			this.v.flush();
			if (el) board.scrollTop += el.getBoundingClientRect().top - was;
		}
		letGo() {
			if (!this.fitHeld) return;
			this.fitHeld = false;
			this.scheduleFit();
			this.v.invalidate();
		}
		/** Least row height as drawn: the app's style sheet may change the one of the layout. */
		rowHeight(board, n) {
			const auto = /[\d.]+(?=px)/.exec(board.ownerDocument.defaultView?.getComputedStyle(board).gridAutoRows ?? "");
			return auto ? parseFloat(auto[0]) : n.rowHeight ?? 80;
		}
		/** «column 5, row 2, 4 by 1», counted from 1. */
		position(group) {
			const s = this.slot(group);
			if (!s) return "";
			const c = s.cell;
			return this.v.messages.board.position(c.col + 1, c.row + 1, c.cols, c.rows, this.v.lang);
		}
		name(group) {
			return this.v.groupName(group);
		}
		/** Why a step cannot be taken now, or null (the menu greys it out; hueco 18). */
		why(group, step) {
			const v = this.v;
			const s = this.slot(group);
			if (!s) return null;
			const resize = step === "wider" || step === "narrower" || step === "taller" || step === "shorter";
			if (v.lockedOut(resize ? "grid.resize" : "grid.move")) return v.messages.rejected("locked");
			if (this.stacked(group)) return v.messages.rejected("presentation");
			const c = s.cell;
			const name = this.name(group);
			if (!resize) {
				const dir = step;
				const [dc, dr] = this.delta(dir);
				if (dc < 0 && c.col === 0 || dc > 0 && c.col + c.cols >= s.grid.columns || dr < 0 && c.row === 0) return v.messages.board.atEdge(name, dir);
				return null;
			}
			const lim = v.dock.boardLimits(group);
			if (!lim) return null;
			if (step === "wider" && (c.cols >= lim.maxCols || c.col + c.cols >= s.grid.columns)) return v.messages.board.atLimit(name);
			if (step === "narrower" && c.cols <= lim.minCols) return v.messages.board.atLimit(name);
			if (step === "taller" && c.rows >= lim.maxRows) return v.messages.board.atLimit(name);
			if (step === "shorter" && c.rows <= lim.minRows) return v.messages.board.atLimit(name);
			return null;
		}
		/** Physical direction to cells: right is the inline end in left to right. */
		delta(dir) {
			const rtl = this.v.rtl();
			if (dir === "above") return [0, -1];
			if (dir === "below") return [0, 1];
			return [dir === "right" !== rtl ? 1 : -1, 0];
		}
		/**
		* One step: a cell, or a cell of size from the end. Said with the new
		* position and who went down; when it cannot, why.
		*/
		step(group, step, merge) {
			const v = this.v;
			const s = this.slot(group);
			if (!s) return false;
			const reason = this.why(group, step);
			if (reason) {
				v.announcer.say(reason);
				return false;
			}
			const c = s.cell;
			let cmd;
			if (step === "wider" || step === "narrower" || step === "taller" || step === "shorter") {
				const dc = step === "wider" ? 1 : step === "narrower" ? -1 : 0;
				const dr = step === "taller" ? 1 : step === "shorter" ? -1 : 0;
				cmd = {
					type: "grid.resize",
					node: group,
					cols: c.cols + dc,
					rows: c.rows + dr
				};
			} else {
				const [dc, dr] = this.delta(step);
				cmd = {
					type: "grid.move",
					node: group,
					col: c.col + dc,
					row: c.row + dr
				};
			}
			return this.apply(group, cmd, merge ? { merge } : {});
		}
		/** Dispatch a board command and say what happened. */
		apply(group, cmd, opts) {
			const v = this.v;
			const before = this.slot(group);
			const r = v.dock.dispatch(cmd, opts);
			if (r.status !== "applied") {
				if (r.status === "rejected") {
					if (r.detail === "edge" || r.detail === "limit") v.announcer.say(v.messages.board.atLimit(this.name(group)));
					else if (r.reason !== "no-change") v.announcer.say(v.messages.rejected(r.reason));
				}
				return false;
			}
			this.say(group, before?.grid);
			v.flush();
			(v.groups.get(group)?.widgetHandle)?.scrollIntoView({
				block: "nearest",
				inline: "nearest"
			});
			return true;
		}
		/** The position, and the widgets pushed down (`diseno-presentaciones.md`, 8, 8). */
		say(group, before) {
			const v = this.v;
			const after = this.slot(group);
			if (!after) return;
			const down = [];
			if (before) after.grid.children.forEach((id, k) => {
				if (id === group) return;
				const was = before.cells[before.children.indexOf(id)];
				const now = after.grid.cells[k];
				if (was && now && now.row > was.row && shownNode(v, v.layout(), id)) down.push(this.name(id));
			});
			const text = v.messages.board.placed(this.name(group), this.position(group));
			v.announcer.say(down.length ? `${text}, ${v.messages.board.movedDown(down, v.lang)}` : text);
		}
		/** The handle pressed or released (`diseno-presentaciones.md`, 8, 8). */
		toggle(group) {
			const v = this.v;
			if (this.moving?.group === group) {
				this.release();
				return;
			}
			if (this.moving) this.release();
			if (v.lockedOut("grid.move")) {
				v.announcer.say(v.messages.rejected("locked"));
				return;
			}
			if (this.stacked(group)) {
				v.announcer.say(v.messages.rejected("presentation"));
				return;
			}
			v.dock.history.seal();
			this.moving = {
				group,
				merge: `board:${group}:${++uid}`,
				steps: 0
			};
			this.pressed(group, true);
			v.announcer.say(v.messages.board.moving(this.name(group)));
		}
		/** Release the handle, keeping what was done. */
		release() {
			const m = this.moving;
			if (!m) return;
			this.moving = null;
			this.v.dock.history.seal();
			this.pressed(m.group, false);
		}
		/** Escape: back where it was, with those that went down (the batch undone), and the handle released. */
		cancel() {
			const v = this.v;
			const m = this.moving;
			if (!m) return;
			this.moving = null;
			v.dock.history.seal();
			if (m.steps > 0) v.dock.dispatch({ type: "history.undo" });
			this.pressed(m.group, false);
			v.announcer.say(v.messages.board.back(this.name(m.group)));
		}
		pressed(group, on) {
			(this.v.groups.get(group)?.widgetHandle)?.setAttribute("aria-pressed", String(on));
		}
		/** Keys on the handle. Enter and Space press it through its click. */
		onHandleKey(e, group) {
			const m = this.moving;
			if (e.key === "Escape" && m?.group === group) {
				e.preventDefault();
				e.stopPropagation();
				this.cancel();
				return;
			}
			if (m?.group !== group) return;
			const dir = e.key === "ArrowLeft" ? "left" : e.key === "ArrowRight" ? "right" : e.key === "ArrowUp" ? "above" : e.key === "ArrowDown" ? "below" : null;
			if (!dir || e.altKey || e.ctrlKey || e.metaKey) return;
			e.preventDefault();
			let step = dir;
			if (e.shiftKey) {
				const [dc, dr] = this.delta(dir);
				step = dc > 0 ? "wider" : dc < 0 ? "narrower" : dr > 0 ? "taller" : "shorter";
			}
			if (this.step(group, step, m.merge)) m.steps++;
		}
		/** The handle lost focus: released, keeping what was done. */
		onHandleBlur(group) {
			if (this.moving?.group === group) this.release();
		}
		metrics(board, columns) {
			const cs = board.ownerDocument.defaultView?.getComputedStyle(board);
			const rect = board.getBoundingClientRect();
			const padL = parseFloat(cs?.paddingLeft ?? "0") || 0;
			const padR = parseFloat(cs?.paddingRight ?? "0") || 0;
			const padT = parseFloat(cs?.paddingTop ?? "0") || 0;
			const colGap = parseFloat(cs?.columnGap ?? "0") || 0;
			const rowGap = parseFloat(cs?.rowGap ?? "0") || 0;
			const left = rect.left + board.clientLeft + padL;
			const right = rect.left + board.clientLeft + board.clientWidth - padR;
			const width = right - left;
			const tracks = (cs?.gridTemplateRows ?? "").split(/\s+/).map(parseFloat).filter((x) => Number.isFinite(x));
			const top = rect.top + board.clientTop + padT - board.scrollTop;
			const rowTops = [];
			let y = top;
			for (const t of tracks) {
				rowTops.push(y);
				y += t + rowGap;
			}
			const n = this.v.layout().nodes[board.dataset.tslNode ?? ""];
			const rh = n?.kind === "grid" ? this.rowHeight(board, n) : 80;
			return {
				left,
				right,
				top,
				colStep: (width + colGap) / columns,
				rowTops,
				rowStep: rh + rowGap,
				rtl: this.v.rtl(),
				columns
			};
		}
		colAt(m, x) {
			const off = m.rtl ? m.right - x : x - m.left;
			return Math.floor(off / m.colStep);
		}
		rowAt(m, y) {
			if (y < m.top) return -1;
			for (let i = m.rowTops.length - 1; i >= 0; i--) if (y >= m.rowTops[i]) {
				const last = m.rowTops.length - 1;
				if (i < last) return i;
				const base = m.rowTops[last];
				return last + Math.floor((y - base) / m.rowStep);
			}
			return Math.floor((y - m.top) / m.rowStep);
		}
		/** A press on a widget's handle, header or corner starts dragging it. */
		start(group, mode, e) {
			const v = this.v;
			const s = this.slot(group);
			if (!s) return false;
			const board = this.el(s.grid.id);
			if (!board) return false;
			if (v.lockedOut(mode === "move" ? "grid.move" : "grid.resize")) {
				v.lockedRefusal({
					x: e.clientX,
					y: e.clientY
				}, board.ownerDocument);
				return false;
			}
			if (this.stacked(group)) return false;
			if (v.menus.isOpen) v.menus.close(false);
			this.release();
			this.hold(s.grid.id, group);
			const m = this.metrics(board, s.grid.columns);
			const live = mode === "resize" && v.dock.prefs().resize !== "release";
			this.drag = {
				group,
				grid: s.grid.id,
				mode,
				from: s.cell,
				cell: s.cell,
				grabCol: this.colAt(m, e.clientX) - s.cell.col,
				grabRow: this.rowAt(m, e.clientY) - s.cell.row,
				merge: `board-drag:${group}:${++uid}`,
				live,
				ghost: null,
				handed: false,
				applied: false
			};
			v.dock.history.seal();
			v.dragging(true);
			if (mode === "move") {
				const ghost = v.layer("tsl-ghost", board);
				ghost.lang = v.lang;
				const title = v.doc.createElement("strong");
				title.textContent = this.name(group);
				ghost.append(title);
				this.drag.ghost = ghost;
			}
			this.move(e);
			return true;
		}
		move(e) {
			const d = this.drag;
			if (!d) return;
			const v = this.v;
			if (d.handed) {
				v.moveDrag.move(e);
				return;
			}
			const board = this.el(d.grid);
			const n = v.layout().nodes[d.grid];
			if (!board || n?.kind !== "grid") return;
			if (d.ghost) {
				const c = v.surfaceOf(board).container.getBoundingClientRect();
				Object.assign(d.ghost.style, {
					left: `${e.clientX - c.left + 12}px`,
					top: `${e.clientY - c.top + 12}px`
				});
			}
			const br = board.getBoundingClientRect();
			if ((e.clientX < br.left - 24 || e.clientX > br.right + 24 || e.clientY < br.top - 24 || e.clientY > br.bottom + 24) && d.mode === "move") {
				this.hideDrop(d.grid);
				d.ghost?.remove();
				d.ghost = null;
				d.handed = v.moveDrag.start({ group: d.group }, e);
				if (d.handed) {
					this.scroll.stop();
					return;
				}
			}
			this.scroll.over(board, e);
			const m = this.metrics(board, n.columns);
			let cell;
			if (d.mode === "move") {
				const col = Math.max(0, Math.min(n.columns - d.from.cols, this.colAt(m, e.clientX) - d.grabCol));
				const row = Math.max(0, this.rowAt(m, e.clientY) - d.grabRow);
				cell = {
					...d.from,
					col,
					row
				};
			} else {
				const lim = v.dock.boardLimits(d.group) ?? boardSize(void 0, n.columns);
				const cols = Math.max(lim.minCols, Math.min(lim.maxCols, n.columns - d.from.col, this.colAt(m, e.clientX) - d.from.col + 1));
				const rows = Math.max(lim.minRows, Math.min(lim.maxRows, this.rowAt(m, e.clientY) - d.from.row + 1));
				cell = {
					...d.from,
					cols,
					rows
				};
			}
			if (sameCell(cell, d.cell) && (d.applied || !d.live || sameCell(cell, d.from))) {
				if (!d.live) this.showDrop(d.grid, cell);
				return;
			}
			d.cell = cell;
			if (d.live) {
				if (v.dock.dispatch({
					type: "grid.resize",
					node: d.group,
					cols: cell.cols,
					rows: cell.rows
				}, {
					merge: d.merge,
					gesture: true
				}).status === "applied") d.applied = true;
				return;
			}
			this.showDrop(d.grid, cell);
		}
		end(e, cancelled) {
			const d = this.drag;
			if (!d) return;
			const v = this.v;
			this.drag = null;
			this.scroll.stop();
			this.letGo();
			if (d.handed) {
				v.moveDrag.end(cancelled, e);
				return;
			}
			d.ghost?.remove();
			this.hideDrop(d.grid);
			v.dragging(false);
			if (cancelled) {
				if (d.live && d.applied) {
					v.dock.history.seal();
					v.dock.dispatch({ type: "history.undo" });
				}
				return;
			}
			if (d.live) {
				v.dock.history.seal();
				if (d.applied) this.say(d.group, void 0);
			} else if (!sameCell(d.cell, d.from)) {
				const cmd = d.mode === "move" ? {
					type: "grid.move",
					node: d.group,
					col: d.cell.col,
					row: d.cell.row
				} : {
					type: "grid.resize",
					node: d.group,
					cols: d.cell.cols,
					rows: d.cell.rows
				};
				this.apply(d.group, cmd, { gesture: true });
			}
			afterPaint(v.activeWin(), () => focusEl(v.groups.get(d.group)?.widgetHandle));
		}
		get dragging() {
			return this.drag !== null;
		}
		showDrop(grid, cell) {
			const drop = this.drops.get(grid);
			if (!drop) return;
			place$1(drop, cell);
			drop.hidden = false;
		}
		hideDrop(grid) {
			const drop = this.drops.get(grid);
			if (drop) drop.hidden = true;
		}
		/**
		* A tab or a panel from outside dragged over a board: the cell under the
		* pointer at the size of its type, shown as the drop spot (`diseno-presentaciones.md`, 8, 10).
		*/
		dropCell(grid, what, at) {
			const v = this.v;
			const board = this.el(grid);
			const n = v.layout().nodes[grid];
			if (!board || n?.kind !== "grid") return null;
			const r = board.getBoundingClientRect();
			if (at.clientX < r.left || at.clientX > r.right || at.clientY < r.top || at.clientY > r.bottom) return null;
			const typeId = "panelType" in what ? what.panelType : "instance" in what ? v.dock.state.doc.instances[what.instance]?.type : (() => {
				const g = v.layout().nodes[what.group];
				const first = g?.kind === "tabs" ? v.layout().nodes[g.children[0] ?? ""] : void 0;
				return first?.kind === "panel" ? v.dock.state.doc.instances[first.instance]?.type : void 0;
			})();
			this.hold(grid);
			const size = boardSize(typeId ? v.dock.type(typeId)?.board : void 0, n.columns);
			const m = this.metrics(board, n.columns);
			const cell = {
				col: Math.max(0, Math.min(n.columns - size.cols, this.colAt(m, at.clientX))),
				row: Math.max(0, this.rowAt(m, at.clientY)),
				cols: size.cols,
				rows: size.rows
			};
			this.showDrop(grid, cell);
			return cell;
		}
		/** Every board's drop spot hidden. */
		hideDrops() {
			for (const d of this.drops.values()) d.hidden = true;
		}
		/** A drag of something from outside the board is over. */
		endDrops() {
			this.hideDrops();
			if (!this.drag) this.letGo();
		}
		/** The widget to focus after one goes: the next in reading order, or the one before (hueco 16). */
		neighbours(group) {
			const s = this.slot(group);
			if (!s) return [];
			const order = readingIndices(s.grid.cells).map((k) => s.grid.children[k]);
			const i = order.indexOf(group);
			return [...order.slice(i + 1), ...order.slice(0, i).reverse()];
		}
		dispose() {
			if (this.fitTimer !== void 0) clearTimeout(this.fitTimer);
			for (const f of this.fits.values()) f.stop();
			this.fits.clear();
			for (const ro of this.observers.values()) ro.disconnect();
			this.observers.clear();
			this.drag = null;
			this.moving = null;
		}
	};
	/** The height the content of a panel needs: what the panel says, or that of what is in its host. */
	function contentHeight(rec) {
		const own = rec.handle?.contentHeight?.();
		if (own !== void 0) return own;
		const range = rec.host.ownerDocument.createRange();
		range.selectNodeContents(rec.host);
		const cs = rec.host.ownerDocument.defaultView?.getComputedStyle(rec.host);
		return range.getBoundingClientRect().height + (parseFloat(cs?.paddingTop ?? "0") || 0) + (parseFloat(cs?.paddingBottom ?? "0") || 0);
	}
	function place$1(el, c) {
		el.style.setProperty("--tsl-col", String(c.col + 1));
		el.style.setProperty("--tsl-row", String(c.row + 1));
		el.style.setProperty("--tsl-cols", String(c.cols));
		el.style.setProperty("--tsl-rows", String(c.rows));
	}
	function sameCell(a, b) {
		return a.col === b.col && a.row === b.row && a.cols === b.cols && a.rows === b.rows;
	}
	// ../dom/dist/views/nested.js
	/**
	* Nested docks (`diseno-presentaciones.md`, 10): inside the panel of an
	* instance whose type has `hostsDock`, after the app's own content, a frame
	* with a label and the tree of its nested root. The frame stays in its panel,
	* so moving the host moves its dock whole, in one move.
	*/
	/** Space for the sizes before the first measure: only its proportions matter, and the measure comes before it is seen. */
	const GUESS = {
		inline: 480,
		block: 320
	};
	const same = (a, b) => a?.inline === b?.inline && a?.block === b?.block;
	const keyOf = (host) => `${host}|nested`;
	var Nested = class {
		v;
		frames = /* @__PURE__ */ new Map();
		disposed = false;
		constructor(v) {
			this.v = v;
		}
		/** The frame of a host's dock, once painted. */
		frameEl(host) {
			return this.frames.get(host)?.el ?? null;
		}
		/** The label of a host's dock, once painted. */
		labelEl(host) {
			return this.frames.get(host)?.label ?? null;
		}
		/**
		* Paint every nested dock, the outermost first: after the roots around them,
		* whose groups say which hosts show. One is painted the first time its host
		* shows, and then stays painted where it is, out of sight or not: its panels
		* are told, and neither move nor reload.
		*/
		paint(p) {
			const { v, r, l } = p;
			const roots = rootsOf(l).flatMap((root) => root.place.type === "nested" ? [{
				root,
				host: root.place.host,
				level: hostChain(l, root.id).length
			}] : []).sort((a, b) => a.level - b.level);
			const painted = /* @__PURE__ */ new Set();
			for (const { root, host, level } of roots) {
				const rec = v.hosts.recs.get(host);
				if (!rec || !v.isKnown(host)) continue;
				const shown = p.placed.has(host) && rec.shown;
				if (!shown && !r.get(keyOf(host))) continue;
				painted.add(rec);
				this.paintOne(p, rec, root, level, shown);
			}
			for (const rec of v.hosts.recs.values()) {
				if (painted.has(rec) || !rec.panel.hasAttribute("data-tsl-hosting")) continue;
				rec.panel.removeAttribute("data-tsl-hosting");
				rec.host.hidden = !!rec.failure;
			}
		}
		paintOne(p, rec, root, level, shown) {
			const { v, l } = p;
			const host = rec.instance;
			const key = keyOf(host);
			p.seen.add(key);
			const f = this.frame(p, host, key);
			rec.panel.setAttribute("data-tsl-hosting", "");
			rec.host.hidden = !v.hosts.hasOwn(host) || !!rec.failure;
			if (f.el.parentNode !== rec.panel) v.place(rec.panel, f.el, null);
			const m = v.messages.nested;
			const name = v.panelName(host);
			f.el.dataset.tslLevel = String(level);
			const region = v.regionSpan(key);
			writeNames(region, {
				names: [name],
				more: 0
			}, (n) => m.region(n[0]));
			f.el.setAttribute("role", "region");
			f.el.setAttribute("aria-labelledby", region.id);
			f.el.dataset.tslRegion = "";
			p.regions.add(f.el);
			f.label.lang = v.lang;
			f.label.dataset.tslTip = writeNames(f.name, {
				names: [name],
				more: 0
			}, (n) => m.label(n[0]), { said: false });
			if (!shown) for (const id of groupsUnder(l, root.id)) p.concealed.add(id);
			const min = v.dock.minSpace(root.id);
			const box = shown && f.body.isConnected ? {
				inline: f.body.clientWidth,
				block: f.body.clientHeight
			} : null;
			const seen = box && box.inline > 0 && box.block > 0 ? box : null;
			const base = seen ?? f.space ?? GUESS;
			const space = {
				inline: Math.max(base.inline, min.inline),
				block: Math.max(base.block, min.block)
			};
			const sizes = p.sizes;
			for (const [k, x] of v.dock.sizes(root.id, space)) sizes.set(k, x);
			const tree = renderNode(p, root.id);
			tree.style.minInlineSize = `${Math.round(min.inline)}px`;
			tree.style.minBlockSize = `${Math.round(min.block)}px`;
			v.setChildren(f.body, [tree]);
			if (seen) this.tell(f, rec, root.id, space, seen);
		}
		/** Give the core the space inside and around, after this render, which it may repeat. */
		tell(f, rec, root, space, seen) {
			const { panel } = rec;
			const around = {
				inline: Math.max(0, panel.scrollWidth - seen.inline),
				block: Math.max(0, panel.scrollHeight - seen.block)
			};
			const v = this.v;
			const layout = v.layout().id;
			if (f.layout === layout && same(f.space, space) && same(f.around, around)) return;
			f.space = space;
			f.around = around;
			f.layout = layout;
			queueMicrotask(() => {
				if (!this.disposed && v.layout().nodes[root]) v.dock.measure(root, space, around);
			});
		}
		frame(p, host, key) {
			const { v, r } = p;
			let f = this.frames.get(host);
			if (f && r.get(key) === f.el) return f;
			const doc = v.doc;
			const el = r.el(key, () => r.make("div", "tsl-nested", key));
			el.dataset.tsl = "nested";
			el.dataset.tslHost = host;
			const label = doc.createElement("div");
			label.className = "tsl-nested-label";
			label.dataset.tsl = "nested-label";
			label.setAttribute("aria-hidden", "true");
			label.dataset.tslTipCut = "";
			const name = doc.createElement("span");
			name.className = "tsl-name";
			label.append(name);
			const body = doc.createElement("div");
			body.className = "tsl-nested-body";
			body.dataset.tsl = "nested-body";
			body.tabIndex = -1;
			el.append(label, body);
			label.addEventListener("contextmenu", (e) => {
				e.preventDefault();
				if (!v.menus.isOpen) v.menuBuilders.openHost(host, e.button === 2 || e.clientX || e.clientY ? {
					x: e.clientX,
					y: e.clientY
				} : void 0);
			});
			f?.ro.disconnect();
			f = {
				el,
				label,
				name,
				body,
				ro: this.observe(v.win, body, host),
				win: v.win,
				space: null,
				around: null,
				layout: null
			};
			this.frames.set(host, f);
			return f;
		}
		observe(win, body, host) {
			const ro = new win.ResizeObserver(() => {
				if (!this.frames.get(host) || !this.v.hosts.recs.get(host)?.shown || body.clientWidth === 0 || body.clientHeight === 0) return;
				this.v.invalidate();
			});
			ro.observe(body);
			return ro;
		}
		/** After the pass: observers from the window each dock is in now, and the frames that went. */
		finish(seen) {
			const v = this.v;
			for (const [host, f] of this.frames) {
				if (!seen.has(keyOf(host))) {
					f.ro.disconnect();
					this.frames.delete(host);
					continue;
				}
				const win = v.winOf(f.el);
				if (win === f.win) continue;
				f.ro.disconnect();
				f.win = win;
				f.ro = this.observe(win, f.body, host);
			}
		}
		/** The box a host's dock is painted in, once painted. */
		bodyEl(host) {
			return this.frames.get(host)?.body ?? null;
		}
		/**
		* The hosts of the docks under a point of an outer root, from the outermost
		* in. Its frame and its label belong to the host's group, not to the dock
		* (`diseno-presentaciones.md`, 10, 15). It stops at the first one of `not`:
		* what is dragged does not go into its own dock.
		*/
		under(x, y, doc, root, not) {
			const l = this.v.layout();
			const out = [];
			for (let above;;) {
				const next = [...this.frames].find(([host, f]) => {
					const r = nestedRoot(l, host);
					const at = panelNode(l, host);
					if (!r || !at || not.has(host) || hostAbove(l, at.id) !== above) return false;
					if (above === void 0 && root !== null && outerRoot(l, r.id)?.id !== root) return false;
					return f.body.ownerDocument === doc && !!this.v.hosts.recs.get(host)?.shown && !f.body.closest("[inert]") && inside(f.body, x, y);
				});
				if (!next) return out;
				above = next[0];
				out.push(above);
			}
		}
		dispose() {
			this.disposed = true;
			for (const f of this.frames.values()) f.ro.disconnect();
			this.frames.clear();
		}
	};
	/** Every group and accordion of a root. */
	function groupsUnder(l, root) {
		const out = [];
		const visit = (id) => {
			const n = l.nodes[id];
			if (!n) return;
			if (n.kind === "tabs" || n.kind === "stack") out.push(id);
			else if ("children" in n) for (const c of n.children) visit(c);
		};
		visit(root);
		return out;
	}
	function inside(el, x, y) {
		const r = el.getBoundingClientRect();
		return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
	}
	// ../dom/dist/views/separate.js
	/**
	* Separate windows (`diseno-presentaciones.md`, 6): each `window` root is
	* painted in a window of the system, opened with `window.open` within the
	* user's click or key, or in the browser's always-on-top window (Document
	* Picture-in-Picture). Panels are adopted into its document and come back to
	* the main one when it closes. One rule ties the state's window roots to the
	* open windows (hueco 11): a root without its window becomes a floating
	* window to reopen, and a window without its root closes.
	*/
	/** Inherited text properties copied from the dock's container to the window's (decision 2). */
	const TEXT_PROPS = [
		"font-family",
		"font-size",
		"font-weight",
		"font-style",
		"line-height",
		"letter-spacing",
		"color",
		"color-scheme"
	];
	/** One open separate window. */
	var SepWin = class {
		root;
		win;
		/** In the browser's always-on-top window. */
		onTop;
		surface;
		el;
		bar;
		title;
		backBtn;
		menuBtn;
		body;
		cleanups = [];
		/** Its only group, when that group's header is the title bar. */
		titled = null;
		/** The space of its tree, as told to the core last. */
		space = null;
		/** The layout it was told in: the core keeps each layout's measurements apart. */
		spaceLayout = null;
		/** Closed by the dock: its `pagehide` brings nothing back. */
		closing = false;
		/** Timer that reads its place on the screen after a resize. */
		spotTimer = 0;
		constructor(root, win, onTop, surface, parts) {
			this.root = root;
			this.win = win;
			this.onTop = onTop;
			this.surface = surface;
			this.el = parts.el;
			this.bar = parts.bar;
			this.title = parts.title;
			this.backBtn = parts.backBtn;
			this.menuBtn = parts.menuBtn;
			this.body = parts.body;
		}
	};
	var SeparateWindows = class {
		v;
		open = /* @__PURE__ */ new Map();
		/** Windows opened within a gesture, waiting for their root's first paint. */
		pending = /* @__PURE__ */ new Map();
		/** Windows whose root left the state in this render: closed once the render is done. */
		leaving = [];
		/** The main page is closing or going to the back-forward cache (decision 11). */
		mainClosing = false;
		disposed = false;
		/** Reopenable windows the user dismissed from the bar, until the next load. */
		dismissed = /* @__PURE__ */ new Set();
		bar = null;
		barCount = 0;
		/** «Move to screen» was refused by the browser. */
		screensDenied = false;
		observer = null;
		syncQueued = false;
		cleanups = [];
		constructor(v) {
			this.v = v;
			const onHide = () => this.onMainHide();
			const onShow = (e) => {
				if (!e.persisted) return;
				this.mainClosing = false;
				this.v.dock.closeWindows();
			};
			v.win.addEventListener("pagehide", onHide);
			v.win.addEventListener("pageshow", onShow);
			this.cleanups.push(() => {
				v.win.removeEventListener("pagehide", onHide);
				v.win.removeEventListener("pageshow", onShow);
			});
		}
		/** The surfaces of the open windows. */
		surfaces() {
			const out = [];
			for (const sw of this.open.values()) if (!sw.closing) out.push(sw.surface);
			return out;
		}
		/** The parking of a window root's window, for its hidden panels (decision 4); null for other roots. */
		parkingFor(root) {
			const sw = root ? this.open.get(root) : void 0;
			return sw && !sw.closing ? sw.surface.parking : null;
		}
		/** The panel is in a separate window's root, also from a dock inside one of its panels. */
		holds(instance) {
			const l = this.v.layout();
			const node = panelNode(l, instance);
			return !!node && outerRoot(l, node.id)?.place.type === "window";
		}
		/** The window whose title bar is this group's header. */
		titledBy(group) {
			for (const sw of this.open.values()) if (sw.titled === group && !sw.closing) return sw.root;
			return null;
		}
		/** The name of a tab or a group, for announcements. */
		nameOf(what) {
			const v = this.v;
			if ("instance" in what) return v.panelName(what.instance).text;
			return v.groupName(what.group);
		}
		pip() {
			const v = this.v;
			const api = v.win.documentPictureInPicture;
			let top = false;
			try {
				top = v.win.top === v.win;
			} catch {
				top = false;
			}
			return api && top ? api : null;
		}
		anyOnTop(except) {
			for (const sw of this.open.values()) if (sw.onTop && sw.root !== except && !sw.closing) return true;
			return !!this.pip()?.window && ![...this.open.values()].some((sw) => sw.onTop && sw.root === except);
		}
		/**
		* Open a window of the system now, within the user's gesture (decision 1).
		* `rect`: inner size and screen position. Null when the browser blocks it.
		*/
		openWindow(rect, name) {
			const v = this.v;
			const r = rect ?? this.defaultRect();
			const features = `popup,width=${Math.round(r.width)},height=${Math.round(r.height)},left=${Math.round(r.x)},top=${Math.round(r.y)}`;
			const tryOpen = (n) => {
				try {
					return v.win.open("", n, features);
				} catch {
					return null;
				}
			};
			let w = tryOpen(name);
			if (!w) return null;
			try {
				w.document.body;
			} catch {
				w.close();
				w = tryOpen("");
			}
			return w;
		}
		/** A window's default place: centred over the main window, the size of a floating window. */
		defaultRect() {
			const w = this.v.win;
			const width = 480;
			const height = 320;
			return {
				x: w.screenX + Math.max(0, (w.outerWidth - width) / 2),
				y: w.screenY + Math.max(0, (w.outerHeight - height) / 2),
				width,
				height
			};
		}
		/** The place on the screen of what leaves: over where it is, at least its least size (decision 1). */
		screenRectOf(what) {
			const v = this.v;
			const l = v.layout();
			let node;
			if ("root" in what) node = what.root;
			else if ("group" in what) node = what.group;
			else node = v.groupOfInstance(what.instance);
			const el = "root" in what ? v.floats.views.get(what.root)?.el ?? null : node ? v.nodeEl(node) : null;
			if (!el?.isConnected) return this.defaultRect();
			const win = v.winOf(el);
			const r = el.getBoundingClientRect();
			const min = node && l.nodes[node] ? v.dock.minSpace(node) : {
				inline: 0,
				block: 0
			};
			const side = Math.max(0, (win.outerWidth - win.innerWidth) / 2);
			const top = Math.max(0, win.outerHeight - win.innerHeight - side);
			return {
				x: win.screenX + side + r.left,
				y: win.screenY + top + r.top,
				width: Math.max(r.width, min.inline, 200),
				height: Math.max(r.height, min.block, 120)
			};
		}
		/**
		* «Separate window» and «Open in new window» (decision 7): check, open the
		* window within this gesture, then the command; a rejected command closes
		* it again (decision 1).
		*/
		detach(what) {
			const v = this.v;
			const why = v.places.has("window") ? v.dock.check({
				type: "window.detach",
				what
			}, { gesture: true }) : "presentation";
			if (why !== null) {
				v.announcer.say(v.messages.rejected(why));
				return false;
			}
			const from = v.activeSurface();
			const rect = this.screenRectOf(what);
			const win = this.openWindow(rect, "root" in what ? `tsl-${what.root}` : "");
			if (!win) {
				v.announcer.say(v.messages.separate.blocked());
				return false;
			}
			const [r, said] = v.holdSay(() => v.act({
				type: "window.detach",
				what,
				rect
			}, { gesture: true }));
			const root = r.status === "applied" ? r.announce.params.root : void 0;
			if (!root) {
				win.close();
				for (const t of said) from.announcer.say(t);
				return false;
			}
			try {
				win.name = `tsl-${root}`;
			} catch {}
			this.pending.set(root, {
				win,
				onTop: false
			});
			this.arrive(root, said, "instance" in what ? what.instance : null);
			return true;
		}
		/** After a window opened: paint it, focus its active tab and say it there (decision 8). */
		arrive(root, said, instance) {
			const v = this.v;
			v.flush();
			const sw = this.open.get(root);
			if (!sw) {
				for (const t of said) v.announcer.say(t);
				return;
			}
			try {
				sw.win.focus();
			} catch {}
			if (instance && v.groupOfInstance(instance)) v.focusTab(instance);
			else v.focusFirst(sw.surface);
			for (const t of said) sw.surface.announcer.say(t);
		}
		/**
		* «Reopen»: a window that could not stay open, floating or put back in its
		* place, opens again where it was on the screen (decisions 12, 15).
		*/
		reopen(root) {
			const v = this.v;
			const spot = v.dock.reopenSpot(root);
			if (spot === null) return;
			const rect = spot?.rect ?? this.screenRectOf({ root });
			const why = v.dock.check({
				type: "window.reopen",
				root,
				rect
			}, { gesture: true });
			if (why !== null) {
				v.announcer.say(v.messages.rejected(why));
				return;
			}
			const pip = spot?.onTop ? this.pip() : null;
			if (pip && !this.anyOnTop()) {
				pip.requestWindow({
					width: rect.width,
					height: rect.height
				}).then((win) => {
					const [res, said] = v.holdSay(() => v.act({
						type: "window.reopen",
						root,
						rect
					}, { gesture: true }));
					if (res.status !== "applied") {
						win.close();
						return;
					}
					this.pending.set(root, {
						win,
						onTop: true
					});
					this.arrive(root, said, null);
				}, () => v.announcer.say(v.messages.separate.blocked()));
				return;
			}
			const win = this.openWindow(rect, `tsl-${root}`);
			if (!win) {
				v.announcer.say(v.messages.separate.blocked());
				return;
			}
			const [res, said] = v.holdSay(() => v.act({
				type: "window.reopen",
				root,
				rect
			}, { gesture: true }));
			if (res.status !== "applied") {
				win.close();
				return;
			}
			this.pending.set(root, {
				win,
				onTop: false
			});
			const notOnTop = !!spot?.onTop;
			if (notOnTop) v.dock.dispatch({
				type: "window.onTop",
				root,
				onTop: false
			});
			this.arrive(root, notOnTop ? [...said, v.messages.separate.notOnTop(v.floats.windowName(root))] : said, null);
		}
		/**
		* Undo and redo: a step that leaves a separate window opens it first,
		* within this gesture (decision 13). Blocked, the step applies without the
		* gesture and every window comes back as a floating window to reopen.
		*/
		history(dir) {
			const v = this.v;
			v.board.release();
			const type = dir === "undo" ? "history.undo" : "history.redo";
			const root = v.places.has("window") ? v.dock.historyWindow(dir) : null;
			if (!root) {
				v.act({ type });
				return { opened: false };
			}
			const win = this.openWindow(null, `tsl-${root}`);
			if (!win) {
				v.announcer.say(v.messages.separate.blocked());
				v.act({ type });
				return { opened: false };
			}
			const [r, said] = v.holdSay(() => v.act({ type }, { gesture: true }));
			const node = v.layout().nodes[root];
			if (r.status !== "applied" || node?.kind !== "root" || node.place.type !== "window") {
				win.close();
				for (const t of said) v.announcer.say(t);
				return { opened: false };
			}
			const rect = node.place.rect;
			if (rect) try {
				win.moveTo(rect.x, rect.y);
				win.resizeTo(rect.width + (win.outerWidth - win.innerWidth), rect.height + (win.outerHeight - win.innerHeight));
			} catch {}
			this.pending.set(root, {
				win,
				onTop: false
			});
			this.arrive(root, said, null);
			return { opened: true };
		}
		/** Build the window's document and its surface (decision 2). */
		adopt(root, win, onTop) {
			const v = this.v;
			const doc = win.document;
			doc.documentElement.replaceChildren(doc.createElement("head"), doc.createElement("body"));
			const meta = doc.createElement("meta");
			meta.name = "viewport";
			meta.content = "width=device-width, initial-scale=1";
			doc.head.append(meta);
			doc.body.style.margin = "0";
			const container = doc.createElement("div");
			container.className = v.container.className;
			container.classList.add("tsl-dock");
			container.dataset.tsl = "dock";
			container.dataset.tslSeparate = "";
			const rootBox = doc.createElement("div");
			rootBox.className = "tsl-roots";
			const overlay = doc.createElement("div");
			overlay.className = "tsl-preview";
			overlay.hidden = true;
			overlay.dataset.tsl = "preview";
			const parking = doc.createElement("div");
			parking.className = "tsl-parking";
			parking.setAttribute("inert", "");
			parking.dataset.tsl = "parking";
			const announcer = new Announcer(container, v.heard);
			announcer.region.lang = v.lang;
			const mk = (tag, cls, tsl) => {
				const e = doc.createElement(tag);
				e.className = cls;
				e.dataset.tsl = tsl;
				return e;
			};
			const el = mk("section", "tsl-sep", "window");
			el.dataset.tslWindow = root;
			const bar = mk("div", "tsl-titlebar", "titlebar");
			const title = mk("span", "tsl-float-title", "window-title");
			const backBtn = mk("button", "tsl-winbtn tsl-sep-back", "window-back");
			backBtn.type = "button";
			backBtn.dataset.tslControl = "";
			backBtn.dataset.tslWindow = root;
			const menuBtn = mk("button", "tsl-winbtn tsl-float-menu", "window-menu");
			menuBtn.type = "button";
			menuBtn.dataset.tslControl = "";
			menuBtn.dataset.tslWindow = root;
			menuBtn.setAttribute("aria-haspopup", "menu");
			menuBtn.setAttribute("aria-expanded", "false");
			v.icon(menuBtn, "groupMenu", "⋯");
			const body = mk("div", "tsl-sep-body", "window-body");
			el.append(bar, body);
			rootBox.append(el);
			container.append(rootBox, parking, overlay, announcer.region);
			doc.body.append(container);
			const surface = {
				doc,
				win,
				container,
				rootBox,
				overlay,
				parking,
				announcer,
				root
			};
			const sw = new SepWin(root, win, onTop, surface, {
				el,
				bar,
				title,
				backBtn,
				menuBtn,
				body
			});
			this.copyDocument(sw);
			backBtn.addEventListener("click", () => this.back(root));
			menuBtn.addEventListener("click", () => this.openMenu(sw, menuBtn));
			menuBtn.addEventListener("keydown", (e) => {
				if (e.key === "ArrowDown" || e.key === "ArrowUp") {
					e.preventDefault();
					this.openMenu(sw, menuBtn, e.key === "ArrowUp");
				}
			});
			const tooltip = new Tooltip(container);
			const onHide = () => this.onWindowHide(sw);
			const onResize = () => {
				v.invalidate();
				if (sw.spotTimer) win.clearTimeout(sw.spotTimer);
				sw.spotTimer = win.setTimeout(() => {
					sw.spotTimer = 0;
					this.readSpot(sw);
				}, 300);
			};
			const onBlur = () => this.readSpot(sw);
			win.addEventListener("pagehide", onHide);
			win.addEventListener("resize", onResize);
			win.addEventListener("blur", onBlur);
			sw.cleanups.push(v.listen(surface), nativeEntry(v, container), setupPrint(v, surface), () => tooltip.dispose(), () => {
				win.removeEventListener("pagehide", onHide);
				win.removeEventListener("resize", onResize);
				win.removeEventListener("blur", onBlur);
				if (sw.spotTimer) win.clearTimeout(sw.spotTimer);
			});
			try {
				const undo = v.options.windowSetup?.(win);
				if (undo) sw.cleanups.push(undo);
			} catch (error) {
				v.report(error);
			}
			this.open.set(root, sw);
			this.watchStyles();
			return sw;
		}
		/** Language, direction, `<html>` attributes, style sheets and theme of the main page (decision 2). */
		copyDocument(sw) {
			const v = this.v;
			const doc = sw.surface.doc;
			const html = doc.documentElement;
			const from = v.doc.documentElement;
			for (const a of [...html.attributes]) if (a.name === "class" || a.name === "style" || a.name.startsWith("data-")) html.removeAttribute(a.name);
			for (const a of [...from.attributes]) if (a.name === "class" || a.name === "style" || a.name.startsWith("data-")) html.setAttribute(a.name, a.value);
			html.lang = v.lang;
			html.dir = v.rtl() ? "rtl" : "ltr";
			sw.surface.container.className = v.container.className;
			sw.surface.container.classList.add("tsl-dock");
			const names = copyStyles(v.doc, doc, sw.win);
			copyTheme(v.container, sw.surface.container, names);
		}
		/** Copy the page's styles to every window again (`MountedDock.syncWindowStyles`). */
		syncStyles() {
			for (const sw of this.open.values()) if (!sw.closing) this.copyDocument(sw);
		}
		/** While windows are open, a change of theme or a new sheet reaches them too. */
		watchStyles() {
			const v = this.v;
			if (this.observer || typeof v.win.MutationObserver !== "function") return;
			this.observer = new v.win.MutationObserver(() => {
				if (this.syncQueued) return;
				this.syncQueued = true;
				queueMicrotask(() => {
					this.syncQueued = false;
					this.syncStyles();
				});
			});
			const attrs = {
				attributes: true,
				attributeFilter: [
					"class",
					"style",
					"lang",
					"dir"
				]
			};
			this.observer.observe(v.doc.documentElement, { attributes: true });
			this.observer.observe(v.doc.head, {
				childList: true,
				subtree: true,
				characterData: true,
				attributes: true
			});
			if (v.doc.body) this.observer.observe(v.doc.body, attrs);
			this.observer.observe(v.container, attrs);
		}
		/**
		* Paint each window root in its window, and apply the rule of hueco 11:
		* a root without its window becomes a floating window to reopen; a window
		* without its root closes once the render is done (`finish`).
		*/
		paint(p, l) {
			const v = this.v;
			const want = rootsOf(l).filter((r) => r.place.type === "window");
			const ids = new Set(want.map((r) => r.id));
			const lost = [];
			for (const r of want) {
				let sw = this.open.get(r.id);
				if (sw?.closing) sw = void 0;
				if (!sw) {
					const w = this.pending.get(r.id);
					if (w) {
						this.pending.delete(r.id);
						if (!w.win.closed) sw = this.adopt(r.id, w.win, w.onTop);
					}
				}
				if (!sw) {
					lost.push(r.id);
					continue;
				}
				this.paintOne(p, sw, r);
			}
			for (const [id, sw] of this.open) if (!ids.has(id) && !sw.closing) this.leaving.push(sw);
			for (const [id, w] of [...this.pending]) {
				if (ids.has(id)) continue;
				w.win.close();
				this.pending.delete(id);
			}
			if (lost.length && !this.mainClosing && !this.disposed) queueMicrotask(() => !this.disposed && v.dock.closeWindows(lost));
			this.paintBar();
		}
		paintOne(p, sw, r) {
			const v = this.v;
			const l = p.l;
			const m = v.messages.separate;
			const top = l.nodes[r.children[0] ?? ""];
			const single = r.children.length === 1 && top?.kind === "tabs" ? top.id : null;
			sw.titled = single && (top.header ?? "block-start") === "block-start" ? single : null;
			const min = v.dock.minSpace(r.id);
			sw.body.style.minInlineSize = `${Math.round(min.inline)}px`;
			sw.body.style.minBlockSize = `${Math.round(min.block)}px`;
			const barH = sw.titled ? 0 : sw.bar.offsetHeight || 32;
			const measured = sw.body.getBoundingClientRect();
			const space = {
				inline: Math.max(min.inline, measured.width > 0 ? measured.width : sw.win.innerWidth),
				block: Math.max(min.block, measured.height > 0 ? measured.height : sw.win.innerHeight - barH)
			};
			const sizes = p.sizes;
			for (const [k, val] of v.dock.sizes(r.id, space)) sizes.set(k, val);
			const was = sw.space;
			if (!was || was.inline !== space.inline || was.block !== space.block || sw.spaceLayout !== l.id) {
				sw.space = space;
				sw.spaceLayout = l.id;
				queueMicrotask(() => !this.disposed && v.dock.measure(r.id, space));
			}
			const tree = renderNode(p, r.id);
			v.setChildren(sw.body, [tree]);
			sw.bar.lang = v.lang;
			const name = v.floats.writeTitle(sw.title, r.id);
			sw.title.dataset.tslTip = name;
			sw.title.dataset.tslTipCut = "";
			sw.backBtn.textContent = m.back();
			sw.backBtn.lang = v.lang;
			sw.menuBtn.setAttribute("aria-label", v.messages.window.menu(name));
			sw.menuBtn.dataset.tslTip = v.messages.window.menu(name);
			sw.menuBtn.lang = v.lang;
			sw.bar.hidden = !!sw.titled;
			if (sw.titled) {
				v.floats.claim(sw.titled, [], [sw.backBtn], []);
				v.setChildren(sw.bar, [], false);
			} else v.setChildren(sw.bar, [
				sw.title,
				sw.backBtn,
				sw.menuBtn
			], false);
			p.regions.add(sw.el);
			sw.el.setAttribute("role", "region");
			sw.el.dataset.tslRegion = "";
			sw.el.setAttribute("aria-labelledby", [v.regionLabel(`${r.id}|sep`, m.region()), ...v.floats.nameIds(sw.el, r.id)].join(" "));
			const html = sw.surface.doc.documentElement;
			if (html.lang !== v.lang) html.lang = v.lang;
			const dir = v.rtl() ? "rtl" : "ltr";
			if (html.dir !== dir) html.dir = dir;
			sw.surface.announcer.region.lang = v.lang;
			const docTitle = m.title(name, v.doc.title);
			if (sw.surface.doc.title !== docTitle) sw.surface.doc.title = docTitle;
			sw.surface.container.dataset.tslLocked = l.locked ? "true" : "false";
		}
		/** After the render: windows whose root left close, their panels kept in the main window. */
		finish() {
			const v = this.v;
			const leaving = this.leaving;
			this.leaving = [];
			for (const sw of leaving) {
				const hadFocus = sw.surface.doc.hasFocus() || v.activeSurface() === sw.surface;
				this.readSpot(sw);
				this.drop(sw, true);
				if (!hadFocus) continue;
				try {
					v.win.focus();
				} catch {}
				const g = v.dock.state.view.activeGroup;
				const el = g ? v.groups.get(g)?.el : void 0;
				if (g && el?.isConnected) v.focusGroup(g);
				else v.focusFirst();
			}
		}
		/**
		* Stop showing a window: its panels go back to the main window's parking
		* at once, before its document goes (decision 9), then it closes.
		*/
		drop(sw, close) {
			const v = this.v;
			sw.closing = true;
			for (const rec of v.hosts.recs.values()) if (rec.panel.ownerDocument === sw.surface.doc && !rec.panel.parentElement?.closest(".tsl-tabpanel")) v.parkInMain(rec.panel);
			for (const c of sw.cleanups.splice(0)) c();
			if (this.open.get(sw.root) === sw) this.open.delete(sw.root);
			if (close && !sw.win.closed) sw.win.close();
			if (this.open.size === 0) {
				this.observer?.disconnect();
				this.observer = null;
			}
		}
		/** The window's place on the screen, saved outside the history (point B; hueco 15). */
		readSpot(sw) {
			const v = this.v;
			if (sw.closing || sw.win.closed) return;
			const node = v.layout().nodes[sw.root];
			if (node?.kind !== "root" || node.place.type !== "window") return;
			const w = sw.win;
			const rect = {
				x: w.screenX,
				y: w.screenY,
				width: w.innerWidth,
				height: w.innerHeight
			};
			if (!(rect.width > 0) || !(rect.height > 0)) return;
			const old = node.place.rect;
			if (old && old.x === rect.x && old.y === rect.y && old.width === rect.width && old.height === rect.height) return;
			v.dock.dispatch({
				type: "window.setRect",
				root: sw.root,
				rect
			});
		}
		/** «Back to main window»: floating where it was, the window closes, focus on its panel's tab (decision 9). */
		back(root) {
			const v = this.v;
			const sw = this.open.get(root);
			if (sw) this.readSpot(sw);
			const first = v.floats.groupsIn(root)[0];
			const tab = first ? v.layout().active[first] ?? v.floats.instancesOf(first)[0] : v.floats.panelsIn(root)[0];
			if (v.act({
				type: "window.attach",
				root,
				back: v.dock.prefs().closedWindow
			}).status !== "applied") return;
			v.flush();
			this.toMain(tab ?? null);
		}
		/** Bring the main window to the front and focus a tab there; else its active group. */
		toMain(instance) {
			const v = this.v;
			try {
				v.win.focus();
			} catch {}
			if (instance && v.groupOfInstance(instance)) v.focusTab(instance);
			else {
				const g = v.dock.state.view.activeGroup;
				if (g && v.groups.get(g)?.el.ownerDocument === v.doc) v.focusGroup(g);
				else v.focusFirst();
			}
		}
		/** The window closed by the system, or reloaded: as «Back to main window» (decision 9). */
		onWindowHide(sw) {
			const v = this.v;
			if (sw.closing || this.mainClosing || this.disposed) return;
			this.readSpot(sw);
			const first = v.floats.groupsIn(sw.root)[0];
			const tab = first ? v.floats.instancesOf(first)[0] : v.floats.panelsIn(sw.root)[0];
			this.drop(sw, false);
			v.dock.dispatch({
				type: "window.attach",
				root: sw.root,
				back: v.dock.prefs().closedWindow
			});
			v.flush();
			v.win.setTimeout(() => {
				if (!sw.win.closed) sw.win.close();
			}, 0);
			this.toMain(tab ?? null);
		}
		/** The main page closes: its windows close with it, kept as windows in what is saved (decision 11). */
		onMainHide() {
			this.mainClosing = true;
			for (const sw of [...this.open.values()]) {
				this.readSpot(sw);
				this.drop(sw, true);
			}
			for (const w of this.pending.values()) w.win.close();
			this.pending.clear();
		}
		/**
		* «Close window» (decision 10): each panel closes or hides as from its tab,
		* documents asking first; then it comes back as a hidden floating window
		* and the window closes. A document kept open keeps the window.
		*/
		closeWindow(root) {
			const v = this.v;
			if (v.layout().locked) {
				v.announcer.say(v.messages.rejected("locked"));
				return;
			}
			const last = v.floats.lastMainGroup;
			const asks = [];
			for (const instance of v.floats.panelsIn(root)) {
				const r = v.act({
					type: "panel.close",
					instance
				});
				if (r.status === "pending") asks.push(r.result);
			}
			const then = () => {
				const node = v.layout().nodes[root];
				if (node?.kind !== "root" || node.place.type !== "window") return;
				if (v.floats.panelsIn(root).length > 0) return;
				const sw = this.open.get(root);
				if (sw) this.readSpot(sw);
				v.dock.dispatch({
					type: "window.attach",
					root
				});
				v.flush();
				try {
					v.win.focus();
				} catch {}
				const back = v.floats.backTo(last);
				if (back) v.focusGroup(back);
				else v.focusFirst();
			};
			if (asks.length) Promise.allSettled(asks).then(then);
			else then();
		}
		/**
		* Into another window by «Move…» or «Float»: focus goes there; if that
		* window does not come to the front, the one it left says where it went
		* (hueco 16).
		*/
		followTo(what, from, text) {
			const v = this.v;
			v.flush();
			const group = "group" in what ? what.group : v.groupOfInstance(what.instance);
			const el = group ? v.nodeEl(group) : null;
			const to = v.surfaceOf(el);
			if (to !== from) try {
				to.win.focus();
			} catch {}
			if ("instance" in what) v.focusTab(what.instance);
			else if (group) v.focusGroup(group);
			if (to === from) return;
			const m = v.messages.separate;
			const name = this.nameOf(what);
			const msg = text ?? (to.root === null ? m.movedToMain(name) : m.movedToWindow(name));
			from.win.setTimeout(() => {
				if (!to.doc.hasFocus()) from.announcer.say(msg);
			}, 200);
		}
		/** The window's items: Back, Move to screen, Always on top, Close window (lienzo). */
		windowItems(root) {
			const v = this.v;
			const sw = this.open.get(root);
			const items = [{
				label: v.messages.separate.back(),
				...v.menuBuilders.keysOf("window.attach"),
				run: () => this.back(root)
			}];
			if (sw) items.push(this.screenItem(sw), this.onTopItem(sw));
			items.push({
				label: v.messages.window.closeWindow(),
				separatorBefore: true,
				disabled: !!v.layout().locked,
				whyDisabled: () => v.announcer.say(v.messages.rejected("locked")),
				run: () => this.closeWindow(root)
			});
			return items;
		}
		openMenu(sw, anchor, last = false) {
			const v = this.v;
			v.menus.open(anchor, this.windowItems(sw.root), {
				label: v.messages.window.menu(v.floats.windowName(sw.root)),
				last
			});
		}
		/** «Move to screen ▸» (decision 14): asks the browser in the menu's window, the first time. */
		screenItem(sw) {
			const v = this.v;
			const m = v.messages.separate;
			const off = (why) => ({
				label: m.moveToScreen(),
				disabled: true,
				whyDisabled: () => v.announcer.say(why)
			});
			const w = sw.win;
			if (sw.onTop) return off(m.whileOnTop());
			if (typeof w.getScreenDetails !== "function") return off(m.notAvailable());
			if (this.screensDenied) return off(m.notAllowed());
			if (w.screen.isExtended === false) return off(m.oneScreen());
			if (v.lockedOut("window.screen")) return {
				label: m.moveToScreen(),
				disabled: true,
				whyDisabled: () => v.announcer.say(v.messages.rejected("locked"))
			};
			return {
				label: m.moveToScreen(),
				submenu: async () => {
					let d;
					try {
						d = await w.getScreenDetails();
					} catch (error) {
						this.screensDenied = true;
						v.announcer.say(m.notAllowed());
						throw error;
					}
					if (d.screens.length < 2) {
						v.announcer.say(m.oneScreen());
						throw new Error("one screen");
					}
					const main = v.win;
					const cx = main.screenX + main.outerWidth / 2;
					const cy = main.screenY + main.outerHeight / 2;
					const isMain = (s) => cx >= s.left && cx < s.left + s.width && cy >= s.top && cy < s.top + s.height;
					return d.screens.map((s, i) => ({
						label: m.screen(s.label || null, i + 1, isMain(s)),
						checked: s === d.currentScreen,
						run: () => this.toScreen(sw, s, d.currentScreen)
					}));
				}
			};
		}
		/** To the same place, relative, on another screen; its label saved (decision 14). */
		toScreen(sw, to, from) {
			const v = this.v;
			const w = sw.win;
			const rx = from.availWidth > 0 ? (w.screenX - from.availLeft) / from.availWidth : 0;
			const ry = from.availHeight > 0 ? (w.screenY - from.availTop) / from.availHeight : 0;
			try {
				w.moveTo(Math.round(to.availLeft + rx * to.availWidth), Math.round(to.availTop + ry * to.availHeight));
			} catch {}
			v.act({
				type: "window.screen",
				root: sw.root,
				screen: to.label || null
			});
			w.setTimeout(() => this.readSpot(sw), 100);
		}
		/** «Always on top» (decision 15): the content moves between a normal window and the always-on-top one. */
		onTopItem(sw) {
			const v = this.v;
			const m = v.messages.separate;
			const label = m.onTop();
			if (!this.pip()) return {
				label,
				toggle: true,
				checked: sw.onTop,
				disabled: true,
				whyDisabled: () => v.announcer.say(m.notAvailable())
			};
			if (!sw.onTop && this.anyOnTop(sw.root)) return {
				label,
				toggle: true,
				checked: false,
				disabled: true,
				whyDisabled: () => v.announcer.say(m.otherOnTop())
			};
			if (v.lockedOut("window.onTop")) return {
				label,
				toggle: true,
				checked: sw.onTop,
				disabled: true,
				whyDisabled: () => v.announcer.say(v.messages.rejected("locked"))
			};
			return {
				label,
				toggle: true,
				checked: sw.onTop,
				run: () => this.setOnTop(sw, !sw.onTop)
			};
		}
		setOnTop(sw, on) {
			const v = this.v;
			const root = sw.root;
			const width = sw.win.innerWidth;
			const height = sw.win.innerHeight;
			const swap = (win) => {
				if (sw.closing) {
					win.close();
					return;
				}
				sw.closing = true;
				this.open.delete(root);
				this.pending.set(root, {
					win,
					onTop: on
				});
				const [, said] = v.holdSay(() => v.act({
					type: "window.onTop",
					root,
					onTop: on
				}));
				v.flush();
				this.drop(sw, true);
				this.arrive(root, said, null);
			};
			if (on) {
				const pip = this.pip();
				if (!pip) return;
				pip.requestWindow({
					width,
					height
				}).then((win) => swap(win), () => v.announcer.say(v.messages.separate.blocked()));
				return;
			}
			const rect = {
				x: sw.win.screenX,
				y: sw.win.screenY,
				width,
				height
			};
			const win = this.openWindow(rect, `tsl-${root}-n`);
			if (!win) {
				v.announcer.say(v.messages.separate.blocked());
				return;
			}
			try {
				win.name = `tsl-${root}`;
			} catch {}
			swap(win);
		}
		paintBar() {
			const v = this.v;
			const m = v.messages.separate;
			const ids = v.places.has("window") ? v.dock.reopenable().filter((id) => !this.dismissed.has(id)) : [];
			if (!ids.length) {
				if (this.bar) this.bar.el.hidden = true;
				this.barCount = 0;
				return;
			}
			const bar = this.bar ??= this.makeBar();
			bar.el.hidden = false;
			bar.el.lang = v.lang;
			const n = ids.length;
			const offer = m.reopenOffer(n, v.lang);
			if (bar.text.textContent !== offer) bar.text.textContent = offer;
			const label = m.reopen(n, v.lang);
			if (bar.reopen.textContent !== label) bar.reopen.textContent = label;
			if (bar.dismiss.textContent !== m.dismiss()) bar.dismiss.textContent = m.dismiss();
			bar.reopen.setAttribute("aria-disabled", String(v.lockedOut("window.reopen")));
			if (this.barCount === 0) v.main.announcer.say(offer);
			this.barCount = n;
		}
		makeBar() {
			const v = this.v;
			const doc = v.doc;
			const el = doc.createElement("div");
			el.className = "tsl-reopen";
			el.dataset.tsl = "reopen";
			el.setAttribute("role", "group");
			const text = doc.createElement("span");
			text.className = "tsl-reopen-text";
			text.id = `tsl-reopen-${Math.random().toString(36).slice(2)}`;
			el.setAttribute("aria-labelledby", text.id);
			const reopen = doc.createElement("button");
			reopen.type = "button";
			reopen.dataset.tsl = "reopen-next";
			const dismiss = doc.createElement("button");
			dismiss.type = "button";
			dismiss.dataset.tsl = "reopen-dismiss";
			el.append(text, reopen, dismiss);
			reopen.addEventListener("click", () => {
				if (v.lockedOut("window.reopen")) {
					v.announcer.say(v.messages.rejected("locked"));
					return;
				}
				const next = v.dock.reopenable().find((id) => !this.dismissed.has(id));
				if (next) this.reopen(next);
			});
			dismiss.addEventListener("click", () => {
				for (const id of v.dock.reopenable()) this.dismissed.add(id);
				v.invalidate();
				v.flush();
				v.focusFirst();
			});
			v.container.insertBefore(el, v.main.rootBox);
			return {
				el,
				text,
				reopen,
				dismiss
			};
		}
		/** The dock's language changed: each window's texts come with the next render (hueco 6). */
		retext() {
			for (const sw of this.open.values()) sw.surface.announcer.region.lang = this.v.lang;
		}
		dispose() {
			this.disposed = true;
			for (const sw of [...this.open.values()]) this.drop(sw, true);
			for (const w of this.pending.values()) w.win.close();
			this.pending.clear();
			this.observer?.disconnect();
			this.observer = null;
			this.bar?.el.remove();
			for (const c of this.cleanups.splice(0)) c();
		}
	};
	/** Absolute `url()`s, so fonts and images resolve against their sheet, not `about:blank` (decision 2). */
	function absoluteUrls(css, base) {
		return css.replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/g, (whole, q, u) => {
			if (!u || /^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(u)) return whole;
			try {
				return `url(${q || "\""}${new URL(u, base).href}${q || "\""})`;
			} catch {
				return whole;
			}
		});
	}
	/**
	* The page's style sheets in the window (decision 2): same-origin ones rebuilt
	* as constructed sheets from their rules, `@import`s unfolded, each with the
	* address of its sheet as base; other-origin ones as `<link>` with their nonce.
	*/
	function copyStyles(from, to, win) {
		const props = /* @__PURE__ */ new Set();
		const made = [];
		const links = [];
		const build = (text, base, media) => {
			if (!text) return;
			let s;
			try {
				s = new win.CSSStyleSheet({
					baseURL: base,
					media
				});
			} catch {
				s = new win.CSSStyleSheet({ media });
			}
			try {
				s.replaceSync(text);
				made.push(s);
			} catch {}
		};
		const link = (href, media, owner) => {
			const l = to.createElement("link");
			l.rel = "stylesheet";
			l.href = href;
			if (media) l.media = media;
			const o = owner;
			if (o?.nonce) l.nonce = o.nonce;
			if (o?.crossOrigin) l.crossOrigin = o.crossOrigin;
			l.dataset.tslCopied = "";
			links.push(l);
		};
		const unfold = (sheet, base, media) => {
			let rules;
			try {
				rules = sheet.cssRules;
			} catch {
				if (sheet.href) link(sheet.href, media, sheet.ownerNode);
				return;
			}
			let text = "";
			for (const rule of rules) {
				if ("styleSheet" in rule && "href" in rule) {
					const ir = rule;
					build(text, base, media);
					text = "";
					const inner = ir.media.mediaText;
					if (ir.styleSheet) unfold(ir.styleSheet, ir.styleSheet.href ?? new URL(ir.href, base).href, inner || media);
					continue;
				}
				text += `${absoluteUrls(rule.cssText, base)}\n`;
				for (const p of rule.cssText.match(/--[\w-]+(?=\s*:)/g) ?? []) props.add(p);
			}
			build(text, base, media);
		};
		for (const sheet of from.styleSheets) {
			if (sheet.disabled) continue;
			unfold(sheet, sheet.href ?? from.baseURI, sheet.media.mediaText);
		}
		for (const sheet of from.adoptedStyleSheets ?? []) unfold(sheet, from.baseURI, sheet.media.mediaText);
		for (const old of to.head.querySelectorAll("link[data-tsl-copied]")) old.remove();
		to.head.append(...links);
		to.adoptedStyleSheets = made;
		return props;
	}
	/** Theme values the app sets above the dock (decision 2): custom properties and inherited text, computed at the container. */
	function copyTheme(from, to, known) {
		const win = from.ownerDocument.defaultView;
		if (!win) return;
		const cs = win.getComputedStyle(from);
		const names = new Set(known);
		for (let el = from; el; el = el.parentElement) for (let i = 0; i < el.style.length; i++) if (el.style.item(i).startsWith("--")) names.add(el.style.item(i));
		for (let i = 0; i < cs.length; i++) {
			const n = cs.item(i);
			if (n.startsWith("--")) names.add(n);
		}
		for (const n of names) to.style.setProperty(n, cs.getPropertyValue(n));
		for (const p of TEXT_PROPS) to.style.setProperty(p, cs.getPropertyValue(p));
	}
	// ../dom/dist/dialogs/dialog.js
	/**
	* The dock's own windows (`diseno-ajustes.md`, D, Q, X and Y): a modal
	* `<dialog>` in the dock's container of the window it was asked from, so it
	* opens there and takes the dock's styles. `showModal()` keeps focus inside;
	* Escape closes it (the browser's `cancel`, also the Android back button where
	* the browser sends it), and focus goes back to what opened it. While one is
	* open the dock's shortcuts, F6 too, do nothing.
	*/
	let counter$4 = 0;
	function openDialog(host, opener, opts, build) {
		const doc = opener?.ownerDocument ?? host.containerOf(document).ownerDocument;
		const container = host.containerOf(doc);
		const win = doc.defaultView;
		const id = `tsl-dialog-${++counter$4}`;
		const el = doc.createElement("dialog");
		el.className = "tsl-dialog";
		el.dataset.tsl = opts.name;
		el.lang = host.lang;
		el.dir = host.rtl() ? "rtl" : "ltr";
		if (opts.role === "alertdialog") el.setAttribute("role", "alertdialog");
		el.setAttribute("aria-labelledby", `${id}-title`);
		const make = (tag, cls, text) => {
			const e = doc.createElement(tag);
			if (cls) e.className = cls;
			if (text !== void 0) e.textContent = text;
			return e;
		};
		const head = make("div", "tsl-dialog-head");
		const h = make("h2", "tsl-dialog-title", opts.title);
		h.id = `${id}-title`;
		head.append(h);
		const body = make("div", "tsl-dialog-body");
		const footer = make("div", "tsl-dialog-foot");
		let closed = false;
		const close = () => {
			if (closed) return;
			closed = true;
			el.close();
			el.remove();
			host.dialogOpened(false);
			opts.onClose?.();
			if (opener?.isConnected) {
				if (win) afterPaint(win, () => focusEl(opener));
				else focusEl(opener);
			}
		};
		if (!opts.noClose) {
			const x = make("button", "tsl-dialog-close");
			x.type = "button";
			x.setAttribute("aria-label", opts.closeLabel);
			x.dataset.tslTip = opts.closeLabel;
			host.closeIcon(x);
			x.addEventListener("click", close);
			head.append(x);
		}
		el.append(head, body, footer);
		el.addEventListener("cancel", (e) => {
			e.preventDefault();
			close();
		});
		const button = (text, run, o = {}) => {
			const b = make("button", o.primary ? "tsl-button tsl-button-primary" : "tsl-button", text);
			b.type = "button";
			if (o.label) b.setAttribute("aria-label", o.label);
			b.addEventListener("click", run);
			return b;
		};
		const dialog = {
			el,
			body,
			footer,
			doc,
			make,
			button,
			close,
			get closed() {
				return closed;
			}
		};
		build(dialog);
		if (!footer.childElementCount) footer.remove();
		if (!body.childElementCount) body.remove();
		container.append(el);
		host.dialogOpened(true);
		el.showModal();
		focusEl(opts.initial?.() ?? focusables(body)[0] ?? focusables(el)[0]);
		return dialog;
	}
	// ../dom/dist/dialogs/confirm.js
	/**
	* A question with Cancel and one action (`diseno-ajustes.md`, F, M and W):
	* an `alertdialog`, focus on Cancel, so a stray Enter does nothing it cannot
	* take back.
	*/
	function confirmDialog(host, opener, o) {
		let cancelButton = null;
		let chosen = false;
		openDialog(host, opener, {
			title: o.title,
			closeLabel: o.cancel,
			role: "alertdialog",
			name: o.name,
			noClose: true,
			initial: () => cancelButton,
			onClose: () => {
				if (!chosen) o.onCancel?.();
			}
		}, (d) => {
			if (o.text) {
				const p = d.make("p", "tsl-dialog-text", o.text);
				p.id = `${d.el.getAttribute("aria-labelledby")}-text`;
				d.el.setAttribute("aria-describedby", p.id);
				d.body.append(p);
			}
			cancelButton = d.button(o.cancel, () => d.close());
			const ok = d.button(o.ok, () => {
				chosen = true;
				d.close();
				o.onOk();
			}, { primary: true });
			d.footer.append(cancelButton, ok);
		});
	}
	// ../dom/dist/dialogs/save-as.js
	/**
	* «Save layout as» (`diseno-ajustes.md`, C and AB): the field starts empty
	* with focus. A name already taken by an own layout is said beside the field
	* and the button becomes «Replace it», which keeps that layout's id; a factory
	* layout's name is refused. An empty name is said beside the field; the
	* button is never disabled.
	*/
	let counter$3 = 0;
	function saveAsDialog(v, opener) {
		const m = v.messages.layouts;
		const id = `tsl-saveas-${++counter$3}`;
		openDialog(v, opener, {
			title: m.saveAsTitle(),
			closeLabel: m.close(m.saveAsTitle()),
			name: "save-as"
		}, (d) => {
			const label = d.make("label", "tsl-field-label", m.name());
			label.htmlFor = `${id}-name`;
			const input = d.make("input", "tsl-input");
			input.id = `${id}-name`;
			input.type = "text";
			input.dir = "auto";
			input.autocomplete = "off";
			input.spellcheck = false;
			input.setAttribute("aria-describedby", `${id}-msg`);
			const msg = d.make("p", "tsl-field-msg");
			msg.id = `${id}-msg`;
			msg.setAttribute("aria-live", "polite");
			const field = d.make("div", "tsl-field");
			field.append(label, input, msg);
			d.body.append(field);
			let replace;
			const setMsg = (text, warn) => {
				msg.textContent = text;
				msg.dataset.tslWarn = warn ? "true" : "false";
				if (warn) input.setAttribute("aria-invalid", "true");
				else input.removeAttribute("aria-invalid");
			};
			const check = () => {
				const name = input.value.trim();
				replace = void 0;
				save.textContent = m.save();
				if (!name) return setMsg("", false);
				const owner = shownOwner(v, name);
				if (owner?.factory) return setMsg(m.factoryName(owner.name), true);
				if (owner) {
					replace = owner.id;
					save.textContent = m.replace();
					return setMsg(m.exists(owner.name), true);
				}
				setMsg("", false);
			};
			const submit = () => {
				const name = input.value.trim();
				if (!name) {
					setMsg(m.emptyName(), true);
					input.focus();
					return;
				}
				check();
				if (shownOwner(v, name)?.factory) {
					input.focus();
					return;
				}
				const r = v.act({
					type: "layout.saveAs",
					name,
					...replace !== void 0 ? { replace } : {}
				});
				if (r.status === "applied") d.close();
				else if (r.status === "rejected" && (r.detail === "factory-name" || r.detail === "name-taken")) {
					check();
					input.focus();
				}
			};
			const cancel = d.button(m.cancel(), () => d.close());
			const save = d.button(m.save(), submit, { primary: true });
			input.addEventListener("input", check);
			input.addEventListener("keydown", (e) => {
				if (e.key === "Enter" && !e.isComposing) {
					e.preventDefault();
					submit();
				}
			});
			d.footer.append(cancel, save);
		});
	}
	/**
	* The layout that has this name as shown, without case or outer spaces: the
	* names the user sees, the mobile one from the catalog included. The core
	* refuses the same names again (`commands/layout.ts`, `nameOwner`).
	*/
	function shownOwner(v, name, except) {
		const key = name.trim().toLowerCase();
		let own;
		for (const id of v.dock.state.doc.order) {
			const l = v.dock.state.doc.layouts[id];
			if (!l || id === except) continue;
			const shown = v.layoutLabel(id);
			if (shown.trim().toLowerCase() !== key) continue;
			if (l.origin) return {
				id,
				name: shown,
				factory: true
			};
			own ??= {
				id,
				name: shown,
				factory: false
			};
		}
		return own;
	}
	// ../dom/dist/dialogs/my-layouts.js
	let counter$2 = 0;
	function myLayoutsDialog(v, opener) {
		const m = v.messages.layouts;
		const uid = `tsl-mine-${++counter$2}`;
		let stop;
		openDialog(v, opener, {
			title: m.manageTitle(),
			closeLabel: m.close(m.manageTitle()),
			name: "my-layouts",
			onClose: () => stop?.()
		}, (d) => {
			const list = d.make("ul", "tsl-layout-list");
			list.setAttribute("aria-labelledby", `${d.el.getAttribute("aria-labelledby")}`);
			const empty = d.make("p", "tsl-dialog-text", m.none());
			d.body.append(list, empty);
			let editing = null;
			const own = () => v.dock.state.doc.order.filter((id) => {
				const l = v.dock.state.doc.layouts[id];
				return !!l && !l.origin;
			});
			const render = (focus) => {
				const ids = own();
				empty.hidden = ids.length > 0;
				list.hidden = ids.length === 0;
				list.replaceChildren(...ids.map((id) => row(d, id)));
				if (focus === "first") focusEl(list.querySelector("button") ?? d.footer.querySelector("button"));
				else if (focus) focusEl(list.querySelector(`[data-tsl-layout="${CSS.escape(focus.id)}"] [data-tsl-do="${focus.what}"]`));
			};
			const row = (dd, id) => {
				const name = v.layoutLabel(id);
				const li = dd.make("li", "tsl-layout-row");
				li.dataset.tslLayout = id;
				if (editing === id) {
					const input = dd.make("input", "tsl-input");
					input.type = "text";
					input.dir = "auto";
					input.value = name;
					input.dataset.tslDo = "input";
					input.setAttribute("aria-label", m.newName(name));
					const msgId = `${uid}-${id}-msg`;
					input.setAttribute("aria-describedby", msgId);
					const msg = dd.make("p", "tsl-field-msg");
					msg.id = msgId;
					msg.setAttribute("aria-live", "polite");
					const cancel = () => {
						editing = null;
						render({
							id,
							what: "rename"
						});
					};
					const save = () => {
						const next = input.value.trim();
						if (!next) {
							msg.textContent = m.emptyName();
							input.setAttribute("aria-invalid", "true");
							return;
						}
						const owner = shownOwner(v, next, id);
						if (owner) {
							msg.textContent = owner.factory ? m.factoryName(owner.name) : m.exists(owner.name);
							input.setAttribute("aria-invalid", "true");
							return;
						}
						if (next !== name) {
							const r = v.act({
								type: "layout.rename",
								layout: id,
								name: next
							});
							if (r.status === "pending" || r.status === "rejected" && r.reason !== "no-change") return;
						}
						editing = null;
						render({
							id,
							what: "rename"
						});
					};
					input.addEventListener("keydown", (e) => {
						if (e.isComposing) return;
						if (e.key === "Enter") {
							e.preventDefault();
							save();
						} else if (e.key === "Escape") {
							e.preventDefault();
							e.stopPropagation();
							cancel();
						}
					});
					li.append(input, dd.button(m.save(), save, { primary: true }), dd.button(m.cancel(), cancel), msg);
					return li;
				}
				const text = dd.make("span", "tsl-layout-name", name);
				text.dir = "auto";
				li.append(text);
				if (v.dock.state.view.layout === id) li.append(dd.make("span", "tsl-layout-inuse", `· ${m.inUse()}`));
				const rename = dd.button(m.rename(), () => {
					editing = id;
					render({
						id,
						what: "input"
					});
					list.querySelector("[data-tsl-do=\"input\"]")?.select();
				}, { label: m.renameLabel(name) });
				rename.dataset.tslDo = "rename";
				const remove = dd.button(m.remove(), () => {
					confirmDialog(v, remove, {
						title: m.removeConfirm(name),
						text: m.cannotUndo(),
						ok: m.remove(),
						cancel: m.cancel(),
						name: "confirm-remove",
						onOk: () => {
							const at = own().indexOf(id);
							if (v.act({
								type: "layout.remove",
								layout: id
							}).status !== "applied") return;
							const after = own();
							const next = after[Math.min(at, after.length - 1)];
							render(next !== void 0 ? {
								id: next,
								what: "remove"
							} : "first");
						}
					});
				}, { label: m.removeLabel(name) });
				remove.dataset.tslDo = "remove";
				const actions = dd.make("span", "tsl-layout-actions");
				actions.append(rename, remove);
				li.append(actions);
				return li;
			};
			d.footer.append(d.button(m.done(), () => d.close(), { primary: true }));
			render();
			stop = v.dock.subscribe((now, before) => {
				if (now.doc.layouts !== before.doc.layouts || now.doc.order !== before.doc.order || now.view.layout !== before.view.layout) {
					if (editing === null) render();
				}
			});
		});
	}
	// ../dom/dist/dialogs/preferences.js
	const MAX_DELAY_S = 5;
	let counter$1 = 0;
	function preferencesDialog(v, opener, openShortcuts) {
		const m = v.messages.prefs;
		const l = v.messages.layouts;
		const hidden = new Set(v.options.hiddenPrefs ?? []);
		const uid = `tsl-prefs-${++counter$1}`;
		let stop;
		openDialog(v, opener, {
			title: m.title(),
			closeLabel: l.close(m.title()),
			name: "preferences",
			onClose: () => stop?.()
		}, (d) => {
			const set = (prefs) => {
				v.act({
					type: "prefs.set",
					prefs
				});
			};
			const refresh = [];
			const fieldset = (legend) => {
				const f = d.make("fieldset", "tsl-fieldset");
				f.append(d.make("legend", "", legend));
				return f;
			};
			const checkbox = (key, text) => {
				const label = d.make("label", "tsl-check");
				const input = d.make("input");
				input.type = "checkbox";
				input.addEventListener("change", () => set({ [key]: input.checked }));
				refresh.push(() => {
					input.checked = v.dock.prefs()[key];
				});
				label.append(input, d.doc.createTextNode(text));
				return label;
			};
			const radios = (f, key, options) => {
				for (const [value, text] of options) {
					const label = d.make("label", "tsl-check");
					const input = d.make("input");
					input.type = "radio";
					input.name = `${uid}-${key}`;
					input.value = String(value);
					input.addEventListener("change", () => input.checked && set({ [key]: value }));
					refresh.push(() => {
						input.checked = v.dock.prefs()[key] === value;
					});
					label.append(input, d.doc.createTextNode(text));
					f.append(label);
				}
			};
			const panels = fieldset(m.panels());
			if (!hidden.has("peekOnHover")) {
				panels.append(checkbox("peekOnHover", m.peek()));
				const delay = d.make("div", "tsl-check tsl-indent");
				const label = d.make("label", "", m.delay());
				const input = d.make("input", "tsl-input tsl-number");
				input.type = "number";
				input.min = "0";
				input.max = String(MAX_DELAY_S);
				input.step = "0.1";
				input.lang = v.lang;
				input.id = `${uid}-delay`;
				label.htmlFor = input.id;
				input.setAttribute("aria-label", m.delayLabel());
				const unit = d.make("span", "", m.seconds());
				unit.setAttribute("aria-hidden", "true");
				input.addEventListener("change", () => {
					const s = Number(input.value);
					if (input.validity.badInput || input.value.trim() === "" || !Number.isFinite(s)) {
						input.value = String(v.dock.prefs().peekDelay / 1e3);
						return;
					}
					const ms = Math.round(Math.min(MAX_DELAY_S, Math.max(0, s)) * 10) * 100;
					set({ peekDelay: ms });
				});
				refresh.push(() => {
					const p = v.dock.prefs();
					input.value = String(p.peekDelay / 1e3);
					input.disabled = !p.peekOnHover;
				});
				delay.append(label, input, unit);
				panels.append(delay);
			}
			if (!hidden.has("dimUnfocused")) panels.append(checkbox("dimUnfocused", m.dim()));
			const overflow = fieldset(m.overflow());
			if (!hidden.has("tabOverflow")) radios(overflow, "tabOverflow", [
				["menu", m.overflowMenu()],
				["wrap", m.overflowWrap()],
				["scroll", m.overflowScroll()]
			]);
			const pinned = fieldset(m.pinned());
			if (!hidden.has("pinnedTabs")) radios(pinned, "pinnedTabs", [["row", m.pinnedRow()], ["inline", m.pinnedInline()]]);
			const resizing = fieldset(m.resizing());
			if (!hidden.has("resize")) radios(resizing, "resize", [["live", m.resizeLive()], ["release", m.resizeRelease()]]);
			const closing = fieldset(m.closedWindow());
			if (!hidden.has("closedWindow") && v.places.has("window")) radios(closing, "closedWindow", [["float", m.closedFloat()], ["place", m.closedPlace()]]);
			for (const f of [
				panels,
				overflow,
				pinned,
				resizing,
				closing
			]) if (f.querySelector("input")) d.body.append(f);
			const shortcuts = d.button(l.shortcuts(), () => openShortcuts(shortcuts));
			const reset = d.button(m.reset(), () => resetAll(v, hidden));
			const gap = d.make("span", "tsl-dialog-gap");
			d.footer.append(shortcuts, gap, reset, d.button(l.done(), () => d.close(), { primary: true }));
			const sync = () => refresh.forEach((f) => f());
			sync();
			stop = v.dock.subscribe((now, before) => {
				if (now.doc.prefs !== before.doc.prefs) sync();
			});
		});
	}
	/** The shown preferences back to the app's values; the hidden ones and the shortcuts stay. */
	function resetAll(v, hidden) {
		const def = v.dock.defaultPrefs();
		const prefs = {};
		for (const k of [
			"peekOnHover",
			"peekDelay",
			"dimUnfocused",
			"tabOverflow",
			"pinnedTabs",
			"resize",
			"closedWindow"
		]) {
			const shownAs = k === "peekDelay" ? "peekOnHover" : k;
			if (!hidden.has(shownAs)) prefs[k] = def[k];
		}
		v.act({
			type: "prefs.set",
			prefs
		});
	}
	// ../dom/dist/dialogs/shortcuts.js
	/**
	* The shortcut editor and the help list (`diseno-ajustes.md`, M, N, W and X).
	* The editor lists every id of the map, by group, with search by name and by
	* chord. «Change» records keys in place: the dock's shortcuts do nothing
	* meanwhile, Escape cancels, and a second chord is added only on request
	* («Add second key»), never by waiting. A chord another command uses, or one
	* that starts with another's, is asked about. Each change is one
	* `prefs.set`. The help list is the same, read only, with the fixed keys.
	*/
	/** Group of a shortcut id, in the order the lists show them. */
	const GROUP_ORDER = [
		"groups",
		"tabs",
		"windows",
		"layout",
		"app"
	];
	function groupOf$1(id) {
		if (/^group\.tab\.\d$/.test(id) || id.startsWith("panel.") || id === "group.nextTab" || id === "group.prevTab") return "tabs";
		if (id.startsWith("focus.") || id === "group.maximize" || id === "panels.all") return "groups";
		if (id.startsWith("window.") || id.startsWith("edge.") || id.startsWith("sheet.") || id.startsWith("mosaic.")) return "windows";
		if (id.startsWith("history.") || id.startsWith("layout.") || id === "prefs.open" || id === "shortcuts.help") return "layout";
		return "app";
	}
	/** Keys that do not change, for the help list: id of the text, and the keys as shown. */
	const FIXED$1 = [
		{
			id: "menu",
			group: "groups",
			keys: ["Shift+F10", "ContextMenu"]
		},
		{
			id: "tabs",
			group: "tabs",
			keys: "arrows"
		},
		{
			id: "resize",
			group: "tabs",
			keys: "arrows"
		},
		{
			id: "collapse",
			group: "tabs",
			keys: ["Enter"]
		},
		{
			id: "extremes",
			group: "tabs",
			keys: ["Home", "End"]
		},
		{
			id: "close",
			group: "groups",
			keys: ["Escape"]
		}
	];
	const role = (el, r) => {
		el.setAttribute("role", r);
		return el;
	};
	const naming = (v) => (id) => v.messages.shortcuts.name(id) || id;
	const show = (v, seq) => sequenceText(seq, v.platform, v.keyLayout, v.messages.keyNames) ?? seq;
	/** Ids in list order: by group, then as the map has them. */
	function ordered(map) {
		const ids = Object.keys(map);
		return GROUP_ORDER.flatMap((g) => ids.filter((id) => groupOf$1(id) === g));
	}
	let counter = 0;
	function shortcutHelp(v, opener) {
		const s = v.messages.shortcuts;
		const l = v.messages.layouts;
		openDialog(v, opener, {
			title: s.helpTitle(),
			closeLabel: l.close(s.helpTitle()),
			name: "shortcut-help"
		}, (d) => {
			const map = v.dock.shortcuts();
			const name = naming(v);
			for (const g of GROUP_ORDER) {
				const rows = [];
				for (const id of ordered(map)) if (groupOf$1(id) === g && map[id]?.keys.length) rows.push([name(id), map[id].keys.map((k) => show(v, k)).join(", ")]);
				for (const f of FIXED$1) if (f.group === g) rows.push([s.fixed(f.id), f.keys === "arrows" ? s.arrows() : f.keys.map((k) => show(v, k)).join(", ")]);
				if (!rows.length) continue;
				const h = d.make("h3", "tsl-dialog-section", s.group(g));
				const dl = d.make("dl", "tsl-keys-list");
				for (const [n, k] of rows) {
					const dt = d.make("dt", "", n);
					const dd = d.make("dd", "", k);
					dd.dir = "ltr";
					dl.append(dt, dd);
				}
				d.body.append(h, dl);
			}
			d.body.tabIndex = 0;
			d.body.setAttribute("role", "region");
			d.body.setAttribute("aria-labelledby", d.el.getAttribute("aria-labelledby") ?? "");
			const edit = d.button(s.edit(), () => {
				d.close();
				shortcutEditor(v, opener);
			});
			d.footer.append(edit, d.make("span", "tsl-dialog-gap"), d.button(l.done(), () => d.close(), { primary: true }));
		});
	}
	function shortcutEditor(v, opener) {
		const s = v.messages.shortcuts;
		const l = v.messages.layouts;
		const uid = `tsl-keys-${++counter}`;
		let stop;
		openDialog(v, opener, {
			title: s.title(),
			closeLabel: l.close(s.title()),
			name: "shortcut-editor",
			onClose: () => stop?.()
		}, (d) => {
			const name = naming(v);
			const searchLabel = d.make("label", "tsl-field-label", s.find());
			const search = d.make("input", "tsl-input");
			search.type = "search";
			search.id = `${uid}-find`;
			searchLabel.htmlFor = search.id;
			const count = d.make("p", "tsl-field-msg");
			count.setAttribute("role", "status");
			const table = role(d.make("table", "tsl-keys-table"), "table");
			const head = role(d.make("thead"), "rowgroup");
			const hr = role(d.make("tr"), "row");
			const thName = role(d.make("th", "", s.command()), "columnheader");
			thName.scope = "col";
			const thKeys = role(d.make("th", "", s.shortcut()), "columnheader");
			thKeys.scope = "col";
			const thDo = role(d.make("th"), "columnheader");
			thDo.scope = "col";
			thDo.append(d.make("span", "tsl-visually-hidden", s.actions()));
			hr.append(thName, thKeys, thDo);
			head.append(hr);
			table.append(head);
			const field = d.make("div", "tsl-field");
			field.append(searchLabel, search, count);
			d.body.append(field, table);
			/** Id being recorded, the chords so far, and what the row says. */
			let capture = null;
			const userMap = () => ({ ...v.dock.state.doc.prefs.shortcuts ?? {} });
			const setKeys = (changes) => {
				v.act({
					type: "prefs.set",
					prefs: { shortcuts: changes }
				});
			};
			const render = (focus) => {
				const map = v.dock.shortcuts();
				const all = {
					...v.dock.defaultShortcuts(),
					...map
				};
				const q = search.value.trim().toLowerCase();
				for (const b of table.querySelectorAll("tbody")) b.remove();
				let shown = 0;
				for (const g of GROUP_ORDER) {
					const ids = ordered(all).filter((id) => groupOf$1(id) === g);
					const rows = [];
					for (const id of ids) {
						const texts = (map[id]?.keys ?? []).map((k) => show(v, k));
						if (q && !name(id).toLowerCase().includes(q) && !texts.some((t) => t.toLowerCase().includes(q))) continue;
						rows.push(row(d, id, texts));
					}
					if (!rows.length) continue;
					shown += rows.length;
					const body = role(d.make("tbody"), "rowgroup");
					const gr = role(d.make("tr", "tsl-keys-group"), "row");
					const gh = role(d.make("th", "", s.group(g)), "rowheader");
					gh.scope = "rowgroup";
					gh.colSpan = 3;
					gr.append(gh);
					body.append(gr, ...rows);
					table.append(body);
				}
				count.textContent = s.count(shown);
				if (focus) focusEl(table.querySelector(`[data-tsl-shortcut="${CSS.escape(focus.id)}"] [data-tsl-do="${focus.what}"]`));
			};
			const row = (dd, id, texts) => {
				const tr = role(dd.make("tr"), "row");
				tr.dataset.tslShortcut = id;
				const n = name(id);
				const th = role(dd.make("th", "", n), "rowheader");
				th.scope = "row";
				const keysCell = role(dd.make("td", "tsl-keys-cell"), "cell");
				const doCell = role(dd.make("td", "tsl-keys-do"), "cell");
				const always = ALWAYS_ACTIVE.has(id);
				if (capture?.id === id) {
					const rec = dd.make("div", "tsl-capture");
					rec.tabIndex = 0;
					rec.dataset.tslDo = "capture";
					rec.setAttribute("role", "textbox");
					rec.setAttribute("aria-label", s.changeLabel(n));
					rec.setAttribute("aria-describedby", `${uid}-${id}-cap`);
					const chordsText = capture.chords.map((c) => show(v, c)).join(" ");
					rec.textContent = capture.chords.length === 0 ? s.press() : capture.chords.length === 1 && capture.msg === "second" ? s.pressSecond(chordsText) : chordsText;
					const msg = dd.make("p", "tsl-field-msg");
					msg.id = `${uid}-${id}-cap`;
					msg.setAttribute("aria-live", "polite");
					msg.textContent = capture.msg === "second" ? "" : capture.msg;
					rec.addEventListener("keydown", (e) => onCaptureKey(e, id));
					keysCell.append(rec, msg);
					const cancel = dd.button(l.cancel(), () => endCapture(id));
					if (capture.chords.length > 0 && capture.msg !== "second") {
						const save = dd.button(l.save(), () => commit(id), { primary: true });
						save.dataset.tslDo = "save";
						doCell.append(save);
						if (capture.chords.length === 1) {
							const second = dd.button(s.secondKey(), () => {
								if (!capture) return;
								capture = {
									...capture,
									msg: "second"
								};
								render({
									id,
									what: "capture"
								});
							});
							doCell.append(second);
						}
					}
					doCell.append(cancel);
				} else {
					keysCell.textContent = texts.length ? texts.join(", ") : s.notSet();
					keysCell.dir = texts.length ? "ltr" : "";
					if (always) keysCell.append(dd.make("span", "tsl-badge", s.alwaysOn()));
					const change = dd.button(s.change(), () => startCapture(id), { label: s.changeLabel(n) });
					change.dataset.tslDo = "change";
					const more = dd.button("⋯", () => openRowMenu(more, id), { label: s.moreLabel(n) });
					more.dataset.tslDo = "more";
					more.dataset.tslTip = s.moreLabel(n);
					more.setAttribute("aria-haspopup", "menu");
					more.setAttribute("aria-expanded", "false");
					more.classList.add("tsl-icon-button");
					doCell.append(change, more);
				}
				tr.append(th, keysCell, doCell);
				return tr;
			};
			const openRowMenu = (anchor, id) => {
				const base = v.dock.defaultShortcuts()[id]?.keys ?? [];
				const cur = v.dock.shortcuts()[id]?.keys ?? [];
				const same = base.length === cur.length && base.every((k, i) => k === cur[i]);
				const items = [];
				if (!ALWAYS_ACTIVE.has(id)) items.push({
					label: s.remove(),
					disabled: cur.length === 0,
					run: () => (setKeys({ [id]: null }), render({
						id,
						what: "more"
					}))
				});
				items.push({
					label: s.resetOne(),
					disabled: same,
					run: () => (setKeys({ [id]: base }), render({
						id,
						what: "more"
					}))
				});
				v.menus.open(anchor, items, { label: s.moreLabel(name(id)) });
			};
			const startCapture = (id) => {
				capture = {
					id,
					chords: [],
					msg: ""
				};
				render({
					id,
					what: "capture"
				});
			};
			const endCapture = (id) => {
				capture = null;
				render({
					id,
					what: "change"
				});
			};
			const onCaptureKey = (e, id) => {
				if (!capture) return;
				if (e.key === "Tab") return;
				e.preventDefault();
				e.stopPropagation();
				if (e.key === "Escape") return endCapture(id);
				const chord = eventChord(e);
				if (!chord) return;
				const waitingSecond = capture.msg === "second";
				const chords = waitingSecond ? [...capture.chords, chord] : [chord];
				const problems = chordProblems(chords.join(" "), v.platform);
				const relevant = waitingSecond ? problems.filter((p) => p !== "single-character") : problems;
				if (relevant.length) {
					capture = {
						id,
						chords: waitingSecond ? capture.chords : [],
						msg: s.problem(relevant[0])
					};
					render({
						id,
						what: "capture"
					});
					return;
				}
				capture = {
					id,
					chords,
					msg: ""
				};
				render({
					id,
					what: "capture"
				});
			};
			const commit = (id) => {
				if (!capture || capture.chords.length === 0) return;
				const seq = capture.chords.join(" ");
				const map = v.dock.shortcuts();
				const mine = conflicts({
					...map,
					[id]: {
						keys: [seq],
						scope: map[id]?.scope ?? v.dock.defaultShortcuts()[id]?.scope ?? "controls"
					}
				}, v.platform).filter((c) => c.ids.includes(id));
				const exact = mine.find((c) => !c.prefix);
				const prefix = mine.find((c) => c.prefix);
				const apply = (also = {}) => {
					capture = null;
					setKeys({
						...also,
						[id]: [seq]
					});
					render({
						id,
						what: "change"
					});
				};
				const opener = table.querySelector(`[data-tsl-shortcut="${CSS.escape(id)}"] [data-tsl-do="save"]`);
				if (exact) {
					const other = exact.ids.find((x) => x !== id);
					confirmDialog(v, opener, {
						title: s.usedBy(name(other)),
						ok: s.useFor(name(id)),
						cancel: l.cancel(),
						name: "confirm-shortcut",
						onOk: () => {
							const taken = resolveSequence(seq, v.platform);
							apply({ [other]: (map[other]?.keys ?? []).filter((k) => resolveSequence(k, v.platform) !== taken) });
						}
					});
					return;
				}
				if (prefix) {
					const other = prefix.ids.find((x) => x !== id);
					const mine = resolveSequence(seq, v.platform);
					const clash = (k) => {
						const theirs = resolveSequence(k, v.platform);
						return mine !== null && theirs !== null && (mine.startsWith(`${theirs} `) || theirs.startsWith(`${mine} `));
					};
					confirmDialog(v, opener, {
						title: s.startsWith(name(other)),
						ok: s.useAnyway(),
						cancel: l.cancel(),
						name: "confirm-shortcut",
						onOk: () => apply({ [other]: (map[other]?.keys ?? []).filter((k) => !clash(k)) })
					});
					return;
				}
				apply();
			};
			search.addEventListener("input", () => render());
			const resetAll = d.button(s.resetAll(), () => {
				const changes = {};
				const base = v.dock.defaultShortcuts();
				for (const id of Object.keys(userMap())) changes[id] = base[id]?.keys ?? null;
				capture = null;
				if (Object.keys(changes).length) setKeys(changes);
				render();
			});
			d.footer.append(resetAll, d.make("span", "tsl-dialog-gap"), d.button(l.done(), () => d.close(), { primary: true }));
			render();
			stop = v.dock.subscribe((now, before) => {
				if (now.doc.prefs !== before.doc.prefs && !capture) render();
			});
		});
	}
	// ../dom/dist/views/layouts.js
	/**
	* The Layout button and menu, files, notices and the locked note
	* (`diseno-ajustes.md`, D, E, G, J, O, T, V and Z).
	*
	* - The button says «Layout», and «Layout · Locked» with a lock while the
	*   layout is locked; while loading it is `aria-disabled` and opens nothing.
	* - The menu lists the factory layouts and the user's own as choices, applied
	*   to the current width; the mobile one only at mobile widths. What the lock
	*   refuses is disabled, not removed.
	* - Export writes the active layout as JSON; import reads one and adds it.
	* - A notice at the top of the dock says a saved layout could not be opened
	*   (until closed) or a file could not be imported.
	*/
	/** How long the locked note stays, unless the user does something first. */
	const NOTE_MS = 4e3;
	var Layouts = class {
		buttons = /* @__PURE__ */ new Set();
		notice = null;
		note = null;
		cleanups = [];
		v;
		constructor(v) {
			this.v = v;
			const dock = v.dock;
			this.cleanups.push(dock.subscribe((now, before) => {
				if (now.doc.layouts !== before.doc.layouts || now.view.layout !== before.view.layout) this.refreshButtons();
			}), dock.events.on("loadFailed", () => void this.showLoadNotice()), dock.events.on("importFailed", (e) => this.importFailed(e.reason)));
			dock.ready.then(() => {
				this.refreshButtons();
				return this.showLoadNotice();
			});
		}
		/** A new Layout button for the app to place (`diseno-ajustes.md`, D); the dock keeps it up to date. */
		button() {
			const b = this.v.doc.createElement("button");
			b.type = "button";
			b.className = "tsl-layout-button";
			b.dataset.tsl = "layout-button";
			b.setAttribute("aria-haspopup", "menu");
			b.setAttribute("aria-expanded", "false");
			b.addEventListener("click", () => this.openMenu(b));
			this.buttons.add(b);
			this.paintButton(b);
			return b;
		}
		/** A Layout button on the page, to open the menu by it. */
		shownButton() {
			for (const b of this.buttons) if (b.isConnected && b.offsetParent !== null) return b;
			return null;
		}
		/** Language or texts changed. */
		retext() {
			this.refreshButtons();
		}
		refreshButtons() {
			for (const b of this.buttons) {
				if (!b.isConnected && b.dataset.tslSeen) {
					this.buttons.delete(b);
					continue;
				}
				if (b.isConnected) b.dataset.tslSeen = "1";
				this.paintButton(b);
			}
		}
		paintButton(b) {
			const m = this.v.messages.layouts;
			const loading = this.v.dock.status === "loading";
			const locked = !!this.v.dock.state.doc.layouts[this.v.dock.state.view.layout]?.locked;
			b.lang = this.v.lang;
			b.replaceChildren();
			if (locked) b.append(this.lockIcon());
			const text = this.v.doc.createElement("span");
			text.textContent = locked ? `${m.button()} · ${m.locked()}` : m.button();
			b.append(text);
			b.toggleAttribute("data-tsl-locked", locked);
			if (loading) b.setAttribute("aria-disabled", "true");
			else b.removeAttribute("aria-disabled");
		}
		/** A padlock in `currentColor`, so it follows the text and forced colours; the app's `lock` icon if it gave one. */
		lockIcon() {
			const own = this.v.options.dockIcons?.lock;
			if (own) {
				const el = own();
				el.setAttribute("aria-hidden", "true");
				return el;
			}
			const NS = "http://www.w3.org/2000/svg";
			const svg = this.v.doc.createElementNS(NS, "svg");
			svg.setAttribute("class", "tsl-layout-lock");
			svg.setAttribute("viewBox", "0 0 16 16");
			svg.setAttribute("aria-hidden", "true");
			svg.setAttribute("focusable", "false");
			const body = this.v.doc.createElementNS(NS, "rect");
			for (const [k, val] of Object.entries({
				x: "3",
				y: "7",
				width: "10",
				height: "7",
				rx: "1.5",
				fill: "currentColor"
			})) body.setAttribute(k, val);
			const shackle = this.v.doc.createElementNS(NS, "path");
			for (const [k, val] of Object.entries({
				d: "M5 7V5a3 3 0 0 1 6 0v2",
				fill: "none",
				stroke: "currentColor",
				"stroke-width": "1.6"
			})) shackle.setAttribute(k, val);
			svg.append(shackle, body);
			return svg;
		}
		/** Open the Layout menu by any element: apps with their own menus call it (`diseno-ajustes.md`, D). */
		openMenu(anchor) {
			const v = this.v;
			if (v.dock.status === "loading") return;
			const m = v.messages.layouts;
			const state = v.dock.state;
			const cur = state.doc.layouts[state.view.layout];
			const locked = !!cur?.locked;
			const mobileWidth = v.dock.widths().find((w) => w.id === state.view.widthClass)?.mobile ?? false;
			const refused = (type) => locked && !COMMANDS[type].whenLocked;
			const why = () => v.say(v.messages.rejected("locked"));
			const keys = (id) => {
				const map = v.dock.shortcuts();
				return {
					keys: Matcher.ariaKeys(map, id, v.platform),
					keysText: Matcher.displayKeys(map, id, v.platform, v.keyLayout, v.messages.keyNames)
				};
			};
			const choice = (id, group) => ({
				label: v.layoutLabel(id),
				group,
				checked: id === state.view.layout,
				run: () => {
					if (id !== state.view.layout) v.act({
						type: "layout.switch",
						layout: id
					});
				}
			});
			const items = [];
			for (const id of state.doc.order) {
				if (!state.doc.layouts[id]?.origin || id === "tsl:mobile" && !mobileWidth) continue;
				items.push(choice(id, m.factory()));
			}
			for (const id of state.doc.order) if (state.doc.layouts[id] && !state.doc.layouts[id]?.origin) items.push(choice(id, m.mine()));
			items.push({
				label: m.saveAs(),
				separatorBefore: true,
				...keys("layout.saveAs"),
				run: () => saveAsDialog(v, anchor)
			}, {
				label: m.manage(),
				run: () => myLayoutsDialog(v, anchor)
			}, {
				label: m.export(),
				run: () => void this.exportLayout(anchor)
			}, {
				label: m.import(),
				run: () => this.importLayout(anchor)
			}, {
				label: m.lock(),
				checked: locked,
				toggle: true,
				...keys("layout.lock"),
				run: () => v.act({
					type: "layout.lock",
					locked: !locked
				})
			}, {
				label: m.reset(),
				disabled: !cur?.origin || refused("layout.reset"),
				...cur?.origin ? { whyDisabled: why } : {},
				run: () => v.act({ type: "layout.reset" })
			}, {
				label: m.undo(),
				separatorBefore: true,
				disabled: !v.dock.history.canUndo() || refused("history.undo"),
				...locked ? { whyDisabled: why } : {},
				...keys("history.undo"),
				run: () => v.act({ type: "history.undo" })
			}, {
				label: m.redo(),
				disabled: !v.dock.history.canRedo() || refused("history.redo"),
				...locked ? { whyDisabled: why } : {},
				...keys("history.redo"),
				run: () => v.act({ type: "history.redo" })
			}, {
				label: m.preferences(),
				separatorBefore: true,
				...keys("prefs.open"),
				run: () => this.preferences(anchor)
			}, {
				label: m.shortcuts(),
				...keys("shortcuts.help"),
				run: () => shortcutHelp(v, anchor)
			});
			v.menus.open(anchor, items, {
				label: m.button(),
				...v.dock.widths().length > 1 ? { note: m.widthNote() } : {}
			});
		}
		saveAs(opener) {
			saveAsDialog(this.v, opener);
		}
		preferences(opener) {
			preferencesDialog(this.v, opener, (o) => shortcutEditor(this.v, o));
		}
		help(opener) {
			shortcutHelp(this.v, opener);
		}
		/** File name: the app's start, then the date, as `layouts-2026-12-17.json` (`diseno-ajustes.md`, J). */
		fileName() {
			const d = /* @__PURE__ */ new Date();
			const p = (n) => String(n).padStart(2, "0");
			return `${this.v.options.exportName ?? "layouts"}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
		}
		async exportLayout(anchor) {
			const doc = this.v.dock.exportLayout(this.v.options.exportState);
			await this.saveFile(anchor, JSON.stringify(doc, null, 2));
		}
		/** The original kept apart, exactly as it was read (`diseno-ajustes.md`, G). */
		async exportBackup(anchor) {
			const list = await this.v.dock.backups();
			const b = list.find((x) => !x.seen) ?? list[0];
			if (!b) return;
			const raw = typeof b.original === "string" ? b.original : JSON.stringify(b.original, null, 2);
			await this.saveFile(anchor, raw);
		}
		async saveFile(anchor, text) {
			const win = anchor.ownerDocument.defaultView ?? this.v.activeWin();
			const blob = new Blob([text], { type: "application/json" });
			if (typeof win.showSaveFilePicker === "function") {
				try {
					const w = await (await win.showSaveFilePicker({
						suggestedName: this.fileName(),
						types: [{ accept: { "application/json": [".json"] } }]
					})).createWritable();
					await w.write(blob);
					await w.close();
				} catch {}
				return;
			}
			const a = anchor.ownerDocument.createElement("a");
			a.href = URL.createObjectURL(blob);
			a.download = this.fileName();
			a.hidden = true;
			anchor.ownerDocument.body.append(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(a.href), 0);
		}
		importLayout(anchor) {
			const input = anchor.ownerDocument.createElement("input");
			input.type = "file";
			input.accept = ".json,application/json";
			input.hidden = true;
			input.addEventListener("change", () => {
				const file = input.files?.[0];
				input.remove();
				if (!file) return;
				file.text().then((text) => {
					let parsed;
					try {
						parsed = JSON.parse(text);
					} catch {
						this.importFailed("invalid");
						return;
					}
					this.clearNotice("import");
					this.v.act({
						type: "layout.import",
						document: parsed,
						name: this.v.messages.layouts.imported()
					});
				}, () => this.importFailed("invalid"));
			});
			input.addEventListener("cancel", () => input.remove());
			anchor.ownerDocument.body.append(input);
			input.click();
		}
		importFailed(reason) {
			const text = this.v.messages.layouts.importFailed(reason);
			this.showNotice("import", [text], []);
			this.v.say(text);
		}
		/** A saved layout could not be opened: a notice while an original kept apart is unseen (`diseno-ajustes.md`, G). */
		async showLoadNotice() {
			const v = this.v;
			const unseen = (await v.dock.backups()).filter((b) => !b.seen);
			const failed = v.dock.status === "failed";
			if (!unseen.length && !failed) return;
			const m = v.messages.layouts;
			const lines = unseen.length ? [m.loadFailed()] : [];
			if (failed) lines.push(m.notSaving());
			const actions = unseen.length ? [[m.exportBackup(), (b) => void this.exportBackup(b)]] : [];
			this.showNotice("load", lines, actions, async () => {
				for (const b of unseen) await v.dock.markBackupSeen(b.id);
			});
		}
		showNotice(kind, lines, actions, onDismiss) {
			const v = this.v;
			const doc = v.doc;
			this.notice?.remove();
			const el = doc.createElement("div");
			el.className = "tsl-notice";
			el.dataset.tsl = "notice";
			el.dataset.tslNotice = kind;
			el.lang = v.lang;
			const text = doc.createElement("div");
			text.className = "tsl-notice-text";
			for (const line of lines) {
				const p = doc.createElement("p");
				p.textContent = line;
				text.append(p);
			}
			el.append(text);
			for (const [label, run] of actions) {
				const b = doc.createElement("button");
				b.type = "button";
				b.className = "tsl-button";
				b.textContent = label;
				b.addEventListener("click", () => run(b));
				el.append(b);
			}
			const x = doc.createElement("button");
			x.type = "button";
			x.className = "tsl-notice-close";
			x.setAttribute("aria-label", v.messages.layouts.dismiss());
			x.dataset.tslTip = v.messages.layouts.dismiss();
			v.closeIcon(x);
			x.addEventListener("click", () => {
				const back = el.contains(doc.activeElement);
				el.remove();
				if (this.notice === el) this.notice = null;
				onDismiss?.();
				if (back) focusEl(this.v.container.querySelector("[role=\"tab\"][tabindex=\"0\"]"));
			});
			el.append(x);
			v.container.prepend(el);
			this.notice = el;
		}
		clearNotice(kind) {
			if (this.notice?.dataset.tslNotice === kind) {
				this.notice.remove();
				this.notice = null;
			}
		}
		/**
		* Something was tried with the layout locked: a short note near the pointer
		* says why and how to unlock (`diseno-ajustes.md`, O). It goes after
		* `NOTE_MS` or at the next action; the refusal is announced apart.
		*/
		lockedNote(at, doc) {
			this.hideNote();
			const win = doc.defaultView;
			if (!win) return;
			const el = doc.createElement("div");
			el.className = "tsl-locked-note";
			el.dataset.tsl = "locked-note";
			el.lang = this.v.lang;
			el.setAttribute("aria-hidden", "true");
			el.textContent = this.v.messages.layouts.lockedNote();
			(doc === this.v.doc ? this.v.container : this.v.containerOf(doc)).append(el);
			const r = el.getBoundingClientRect();
			const x = Math.max(4, Math.min(at.x + 12, win.innerWidth - r.width - 4));
			const y = at.y + 16 + r.height > win.innerHeight ? at.y - r.height - 8 : at.y + 16;
			el.style.left = `${Math.round(x)}px`;
			el.style.top = `${Math.round(Math.max(4, y))}px`;
			const next = () => this.hideNote();
			const arm = win.setTimeout(() => {
				doc.addEventListener("pointerdown", next, true);
				doc.addEventListener("keydown", next, true);
			}, 0);
			const timer = win.setTimeout(next, NOTE_MS);
			this.note = {
				el,
				timer,
				off: () => {
					win.clearTimeout(arm);
					win.clearTimeout(timer);
					doc.removeEventListener("pointerdown", next, true);
					doc.removeEventListener("keydown", next, true);
				}
			};
		}
		hideNote() {
			if (!this.note) return;
			this.note.off();
			this.note.el.remove();
			this.note = null;
		}
		dispose() {
			this.hideNote();
			this.notice?.remove();
			for (const c of this.cleanups) c();
			for (const b of this.buttons) b.remove();
			this.buttons.clear();
		}
	};
	// ../dom/dist/view.js
	/**
	* The mounted dock: one fixed element per node id, compared by id and moved
	* with `moveBefore()` (no virtual DOM), rendered in a microtask after each
	* state change.
	*/
	let regionUid = 0;
	/** Order of the roots, as the core's reading order (`queries/view.ts`). */
	const ROOT_ORDER = [
		"edge:block-start",
		"edge:inline-start",
		"main",
		"sheet",
		"edge:inline-end",
		"edge:block-end",
		"floating"
	];
	var DockView = class {
		doc;
		win;
		messages;
		lang;
		platform;
		keyLayout = null;
		hosts;
		menus;
		menuBuilders;
		moveDrag;
		announcer;
		places;
		floats;
		edges;
		sheets;
		board;
		mosaics;
		/** Docks inside panels (`diseno-presentaciones.md`, 10). */
		nested;
		mobile;
		separate;
		/** The Layout button and menu, its dialogs and notices (`diseno-ajustes.md`). */
		layouts;
		/** Dialogs of the dock open now: the dock's shortcuts wait while there is one. */
		dialogCount = 0;
		/** The main window's surface. */
		main;
		/** The surface the user acted in last: announcements and frames go there. */
		lastSurface = null;
		/** Announcements held while a window opens, to say them in it. */
		sayHeld = null;
		windowDrag;
		groups = /* @__PURE__ */ new Map();
		stacks = /* @__PURE__ */ new Map();
		/** Strips of what is collapsed, as painted last, by key. */
		folds = /* @__PURE__ */ new Map();
		recent = /* @__PURE__ */ new Map();
		renderers;
		regions = /* @__PURE__ */ new Set();
		/** Hidden names of the regions, in the dock's language, by node. */
		regionNames = /* @__PURE__ */ new Map();
		reconciler;
		rootBox;
		overlay;
		mainAnnouncer;
		lastFocus = /* @__PURE__ */ new Map();
		pending = false;
		disposed = false;
		space = null;
		matcher = null;
		matcherFor = null;
		/** The state before the last change, to say when focus goes from one dock to another. */
		before = null;
		cleanups = [];
		/** What the container held before the dock: unmounting leaves it there. */
		notOurs;
		dock;
		container;
		options;
		constructor(dock, container, options) {
			this.dock = dock;
			this.container = container;
			this.options = options;
			this.doc = container.ownerDocument;
			const win = this.doc.defaultView;
			if (!win) throw new Error("tessellae: the container has no window");
			this.win = win;
			this.messages = withMessages(en, options.messages);
			this.lang = options.lang ?? (this.doc.documentElement.lang || "en");
			this.platform = platformOf(win);
			this.readKeyLayout();
			const onWinFocus = () => this.readKeyLayout();
			win.addEventListener("focus", onWinFocus);
			this.cleanups.push(() => win.removeEventListener("focus", onWinFocus));
			this.renderers = new Map([...builtinRenderers, ...options.renderers ?? []].map((x) => [x.id, x]));
			this.places = new Set(typeof win.open === "function" ? [
				"main",
				"floating",
				"window",
				"edge",
				"sheet"
			] : [
				"main",
				"floating",
				"edge",
				"sheet"
			]);
			this.hosts = new Hosts(this);
			this.reconciler = new Reconciler(this.doc, this.hosts);
			const tooltip = new Tooltip(container);
			this.cleanups.push(() => tooltip.dispose());
			this.menus = new MenuHost((doc) => this.surfaceOfDoc(doc).container, () => this.rtl(), () => this.lang);
			this.menuBuilders = new Menus(this);
			this.moveDrag = new MoveDrag(this);
			this.floats = new Floats(this);
			this.edges = new Edges(this);
			this.sheets = new Sheets(this);
			this.board = new Board(this);
			this.mosaics = new Mosaics(this);
			this.nested = new Nested(this);
			this.mobile = new MobileView(this);
			this.windowDrag = new WindowDrag(this);
			this.mainAnnouncer = new Announcer(container, this.heard);
			this.announcer = { say: (text) => {
				if (this.sayHeld) {
					if (text) this.sayHeld.push(text);
					return;
				}
				this.activeSurface().announcer.say(text);
			} };
			this.notOurs = new Set(container.childNodes);
			container.classList.add("tsl-dock");
			container.dataset.tsl = "dock";
			this.rootBox = this.doc.createElement("div");
			this.rootBox.className = "tsl-roots";
			this.overlay = this.doc.createElement("div");
			this.overlay.className = "tsl-preview";
			this.overlay.hidden = true;
			this.overlay.dataset.tsl = "preview";
			container.append(this.rootBox, this.reconciler.parking, this.overlay, this.mainAnnouncer.region);
			this.mainAnnouncer.region.lang = this.lang;
			this.main = {
				doc: this.doc,
				win: this.win,
				container,
				rootBox: this.rootBox,
				overlay: this.overlay,
				parking: this.reconciler.parking,
				announcer: this.mainAnnouncer,
				root: null
			};
			this.cleanups.push(nativeEntry(this, container));
			this.cleanups.push(dock.subscribe((_now, before) => {
				this.before = before;
				this.invalidate();
			}));
			this.cleanups.push(dock.events.on("announce", (a) => this.announcer.say(this.messages.announce(a.key, this.namedFor(a)))));
			dock.setBeforeClose((instance) => this.hosts.askClose(instance));
			this.cleanups.push(() => dock.setBeforeClose(null));
			this.cleanups.push(this.listen(this.main));
			this.separate = new SeparateWindows(this);
			this.layouts = new Layouts(this);
			this.cleanups.push(measure(dock, container, (space) => {
				this.space = space;
				this.invalidate();
			}));
			this.cleanups.push(setupPrint(this));
			if (dock.status === "loading") {
				container.setAttribute("aria-busy", "true");
				this.rootBox.setAttribute("aria-label", this.messages.loading());
				dock.ready.then(() => {
					container.removeAttribute("aria-busy");
					this.rootBox.removeAttribute("aria-label");
					this.invalidate();
				});
			} else this.render();
		}
		rtl() {
			return this.win.getComputedStyle(this.container).direction === "rtl";
		}
		/**
		* Keys, focus and pointer of a surface: shortcuts, F6 and menus work in each
		* window (`spec-dom.md`, 9). Returns the cleanup.
		*/
		listen(s) {
			const onKey = (e) => {
				this.lastSurface = s;
				this.onKeyCapture(e);
			};
			const onFocus = (e) => {
				this.lastSurface = s;
				this.onFocusIn(e);
			};
			const onPointer = () => {
				this.lastSurface = s;
			};
			const onWinFocus = () => {
				this.lastSurface = s;
			};
			s.container.addEventListener("keydown", onKey, true);
			s.container.addEventListener("focusin", onFocus);
			s.container.addEventListener("pointerdown", onPointer, true);
			s.win.addEventListener("focus", onWinFocus);
			return () => {
				s.container.removeEventListener("keydown", onKey, true);
				s.container.removeEventListener("focusin", onFocus);
				s.container.removeEventListener("pointerdown", onPointer, true);
				s.win.removeEventListener("focus", onWinFocus);
				if (this.lastSurface === s) this.lastSurface = null;
			};
		}
		/** Run `fn` holding back what it announces: a window it opens says it there (`diseno-presentaciones.md`, 6, 8). */
		holdSay(fn) {
			const prev = this.sayHeld;
			const held = [];
			this.sayHeld = held;
			try {
				return [fn(), held];
			} finally {
				this.sayHeld = prev;
			}
		}
		/** Every surface: the main window's and each open separate window's. */
		surfaces() {
			return [this.main, ...this.separate.surfaces()];
		}
		/** The surface of a document; the main one if it is none of the dock's. */
		surfaceOfDoc(doc) {
			return this.surfaces().find((s) => s.doc === doc) ?? this.main;
		}
		/** The surface an element is in. */
		surfaceOf(node) {
			return node ? this.surfaceOfDoc(node.ownerDocument ?? node) : this.main;
		}
		/**
		* Where the user is: the surface with focus, else the last one acted in,
		* else the main one. Its live region speaks, and its frames run even while
		* the main window is minimized (`diseno-presentaciones.md`, 6, 5).
		*/
		activeSurface() {
			const all = this.surfaces();
			const menuDoc = this.menus.openDoc;
			const inMenu = menuDoc ? all.find((s) => s.doc === menuDoc) : void 0;
			if (inMenu) return inMenu;
			const focused = all.find((s) => s.doc.hasFocus());
			if (focused) return focused;
			if (this.lastSurface && all.includes(this.lastSurface)) return this.lastSurface;
			return this.main;
		}
		/** The window of the active surface, for frames and timers. */
		activeWin() {
			return this.activeSurface().win;
		}
		/** The window an element is in, for its frames, timers and observers (`diseno-presentaciones.md`, 6, 5). */
		winOf(el) {
			return (el.ownerDocument ?? el).defaultView ?? this.win;
		}
		/** Put an element in the main window's parking now: a separate window is going away. */
		parkInMain(el) {
			this.reconciler.place(this.reconciler.parking, el, null);
		}
		/** The area the roots fill, in client coordinates: floating windows are placed in it. */
		areaBox() {
			return this.rootBox.getBoundingClientRect();
		}
		/** Size of that area, logical px. */
		areaSpace() {
			const r = this.rootBox.getBoundingClientRect();
			if (r.width > 0 || !this.space) return {
				inline: r.width,
				block: r.height
			};
			return this.space;
		}
		layout() {
			return activeLayout(this.dock.state);
		}
		/** The renderer of a presentation; one with none is painted as free, and the core still applies its rules. */
		rendererOf(presentation) {
			return presentation !== void 0 && this.renderers.get(presentation) || this.renderers.get("free");
		}
		keyMap() {
			const map = this.dock.shortcuts();
			if (!this.matcher || this.matcherFor !== this.dock.state.doc.prefs) {
				this.matcher = new Matcher(map, this.platform);
				this.matcherFor = this.dock.state.doc.prefs;
			}
			return this.matcher;
		}
		report(error) {
			if (this.options.onError) this.options.onError(error);
			else this.win.console.error(error);
		}
		/** What every announcer of the dock says, for `onAnnounce`; if the app's function throws, the dock still says it. */
		heard = (text) => {
			const onAnnounce = this.options.onAnnounce;
			if (!onAnnounce) return;
			try {
				onAnnounce(text);
			} catch (error) {
				this.report(error);
			}
		};
		/** Let the app fill one of its slots: if it throws, the slot stays empty and the dock goes on (`diseno-adaptadores.md`, hueco 8). */
		fillSlot(fill, id, slot) {
			if (!fill) return void 0;
			let undo;
			try {
				undo = fill(id, slot);
			} catch (error) {
				slot.replaceChildren();
				this.report(error);
				return;
			}
			return () => {
				try {
					undo?.();
				} catch (error) {
					this.report(error);
				}
			};
		}
		invalidate() {
			if (this.pending || this.disposed) return;
			this.pending = true;
			queueMicrotask(() => {
				if (this.pending) this.render();
			});
		}
		flush() {
			if (this.pending) this.render();
		}
		act(c, opts) {
			const r = this.dock.dispatch(c, opts);
			if (r.status === "rejected" && r.reason !== "no-change") this.announcer.say(r.detail === "widget" ? this.messages.board.noTabs() : this.messages.rejected(r.reason));
			return r;
		}
		/** Names are in the dock's language unless the app gave another with `setTitle` (`diseno-dom.md`, 6). */
		panelName(instance) {
			const inst = this.dock.state.doc.instances[instance] ?? this.before?.doc.instances[instance];
			if (inst?.title) return {
				text: inst.title,
				lang: this.lang
			};
			const rec = this.hosts.recs.get(instance);
			const t = titleText(rec?.title ?? null);
			if (t) return {
				text: t,
				lang: rec?.titleLang ?? this.lang
			};
			const type = inst ? this.dock.type(inst.type) : void 0;
			return {
				text: type ? textOf(type.name) : this.messages.unknownPanel(),
				lang: this.lang
			};
		}
		/** Change language and texts while mounted; text functions are called again. */
		setLanguage(lang, messages) {
			this.lang = lang;
			if (messages) this.messages = withMessages(en, messages);
			this.retext();
		}
		setMessages(messages) {
			this.messages = withMessages(en, messages);
			this.retext();
		}
		retext() {
			this.menus.close(false);
			this.mainAnnouncer.region.lang = this.lang;
			this.separate.retext();
			this.hosts.retext();
			this.layouts.retext();
			this.invalidate();
		}
		groupName(group) {
			return this.layout().nodes[group]?.kind === "tabs" ? this.nodeName(group) : "";
		}
		/** Name of any node: a group's name, or the name of the first group inside it. */
		nodeName(node) {
			if (this.layout().nodes[node]?.kind === "mosaic") {
				const all = this.panelsOf(node);
				if (all.length) return this.messages.mosaic.name(all.slice(0, 2).map((p) => this.panelName(p).text), Math.max(0, all.length - 2));
			}
			const first = this.namedNode(node);
			if (!first) return "";
			const { names, more } = this.nodeNames(first.id);
			if (!names.length) return this.messages.emptyGroupLabel(first.kind === "tabs" && first.role === "documents");
			return this.messages.groupLabel(names.map((n) => n.text), more);
		}
		/** The panels that name a node, each with its language: three at most, and how many more. */
		nodeNames(node) {
			const first = this.namedNode(node);
			const shown = this.layout().nodes[node]?.kind === "mosaic" ? this.panelsOf(node) : first ? this.shownPanels(first) : [];
			return {
				names: shown.slice(0, 3).map((p) => this.panelName(p)),
				more: Math.max(0, shown.length - 3)
			};
		}
		/** The first group in a node, or a stack with something shown: a stack is named by its panels, as a tab list is. */
		namedNode(node) {
			const l = this.layout();
			const queue = [node];
			while (queue.length) {
				const x = l.nodes[queue.shift()];
				if (x?.kind === "tabs" || x?.kind === "stack" && this.shownPanels(x).length) return x;
				if (x && "children" in x) queue.push(...x.children);
			}
		}
		/** Every panel shown in a node, in order. */
		panelsOf(node) {
			const n = this.layout().nodes[node];
			if (n?.kind === "tabs" || n?.kind === "stack") return this.shownPanels(n);
			return n && "children" in n ? n.children.flatMap((c) => this.panelsOf(c)) : [];
		}
		shownPanels(n) {
			const l = this.layout();
			return n.children.flatMap((c) => {
				const p = l.nodes[c];
				return p?.kind === "panel" && !p.hidden && this.isKnown(p.instance) ? [p.instance] : [];
			});
		}
		isKnown(instance) {
			const inst = this.dock.state.doc.instances[instance];
			return !!inst && !inst.migrationFailed && !!this.dock.type(inst.type);
		}
		/** Why a panel that holds a dock cannot close: a document inside that may not (`diseno-presentaciones.md`, 10, hueco 53). */
		cannotClose(instance) {
			const stops = this.dock.closeBlocker(instance);
			return stops === null || stops === instance ? null : this.messages.nested.cannotClose(this.panelName(stops).text);
		}
		closePanel(instance, fromUser) {
			const stopped = fromUser ? this.cannotClose(instance) : null;
			if (stopped !== null) {
				this.announcer.say(stopped);
				return;
			}
			const group = this.groupOfInstance(instance);
			const stack = this.stackOfInstance(instance);
			const at = panelNode(this.layout(), instance);
			const host = at ? hostAbove(this.layout(), at.id) : void 0;
			const nextWidgets = group ? this.board.neighbours(group) : [];
			const r = fromUser ? this.act({
				type: "panel.close",
				instance
			}) : this.dock.dispatch({
				type: "panel.close",
				instance
			});
			const after = () => {
				if (this.focusDockEmpty()) return;
				const l = this.layout();
				if (host !== void 0 && this.focusEmptyOf(nestedRoot(l, host)?.id)) return;
				if (group && nextWidgets.length && !this.groups.get(group)?.visibleInstances().length) {
					this.flush();
					const next = nextWidgets.find((w) => l.nodes[w] && this.groups.get(w)?.visibleInstances().length);
					if (next) return this.focusGroup(next);
				}
				if (group && this.layout().nodes[group]) this.focusGroup(group);
				else if (stack && this.layout().nodes[stack.id]) this.focusNode(stack.id);
				else if (stack) this.focusFirst();
			};
			if (r.status === "pending") r.result.then(after);
			else if (r.status === "applied") after();
		}
		focusGroup(group) {
			this.flush();
			const remembered = this.lastFocus.get(group);
			const gv = this.groups.get(group);
			this.mosaics.reveal(gv?.el);
			if (remembered?.isConnected && remembered.closest(".tsl-group, .tsl-nested") === gv?.el && !remembered.closest("[inert]") && focusEl(remembered)) return;
			gv?.focusEntry();
		}
		/** Focus a panel that holds a dock, from what is inside: its tab, its title in an accordion or a board, or itself without a header. */
		focusHost(host) {
			this.flush();
			const h = holderOf(this.layout(), host);
			if (!h || isCovered(this.dock.state, h.id) || isPassage(this.dock.state, host) || this.dock.foldedAt(h.id) !== null) return false;
			if (h.kind === "stack") return this.stacks.get(h.id)?.focusHeader(host) ?? false;
			const g = this.groups.get(h.id);
			if (!g) return false;
			this.mosaics.reveal(g.el);
			const here = () => g.el.contains(g.el.ownerDocument.activeElement);
			g.focusEntry();
			return here();
		}
		/** The host whose dock an element is in; null in the main dock. */
		hostAround(el) {
			return el?.closest(".tsl-nested")?.dataset.tslHost ?? null;
		}
		/** «inside Editor», «inside Track 1, level 2», «in the main dock» (`diseno-presentaciones.md`, 10, B). */
		dockText(host) {
			const m = this.messages.nested;
			const root = host === null ? void 0 : nestedRoot(this.layout(), host);
			if (host === null || !root) return m.main();
			return m.inside(this.panelName(host).text, hostChain(this.layout(), root.id).length);
		}
		/** Maximize a group in its dock, or restore it. */
		toggleMaximize(group) {
			const l = this.layout();
			const root = dockRoot(l, group);
			if (maximizedIn(l, group) !== group) this.act({
				type: "group.maximize",
				group
			});
			else this.act({
				type: "group.maximize",
				group: null,
				...root?.place.type === "nested" ? { root: root.id } : {}
			});
			afterPaint(this.activeWin(), () => this.focusGroup(group));
		}
		focusTab(instance) {
			this.flush();
			const group = this.groupOfInstance(instance);
			if (group) {
				this.mosaics.reveal(this.groups.get(group)?.el);
				this.groups.get(group)?.focusTab(instance);
			} else this.stackOfInstance(instance)?.focusHeader(instance);
		}
		preview(target) {
			for (const s of this.surfaces()) s.overlay.hidden = true;
			if (!target) return;
			const surf = this.surfaceOf(target.el);
			const c = surf.container.getBoundingClientRect();
			const r = target.el.getBoundingClientRect();
			let { left, top, width, height } = {
				left: r.left - c.left,
				top: r.top - c.top,
				width: r.width,
				height: r.height
			};
			const rtl = this.rtl();
			if (target.side) {
				const [axis, side] = target.side.split("-");
				if (axis === "inline") {
					width /= 2;
					if (side === "end" !== rtl) left += width;
				} else {
					height /= 2;
					if (side === "end") top += height;
				}
			}
			Object.assign(surf.overlay.style, {
				left: `${left}px`,
				top: `${top}px`,
				width: `${width}px`,
				height: `${height}px`
			});
			surf.overlay.hidden = false;
		}
		/**
		* Open what came from outside at a target: the entry gives its state and
		* title, the dock opens it there and focuses its tab. Refusals are announced.
		*/
		async openEntry(item, panelType, at) {
			const entry = this.options.entry;
			let got = null;
			try {
				got = entry ? await entry.open(item, at) : null;
			} catch (e) {
				this.report(e);
			}
			if (!got) {
				this.announcer.say(this.messages.entryRefused());
				return false;
			}
			const before = new Set(Object.keys(this.dock.state.doc.instances));
			let r = this.act({
				type: "panel.open",
				panelType,
				at,
				...got.state !== void 0 ? { state: got.state } : {},
				...got.title !== void 0 ? { title: got.title } : {}
			});
			if (r.status === "pending") r = await r.result;
			if (r.status !== "applied") return false;
			const made = Object.keys(this.dock.state.doc.instances).find((i) => !before.has(i));
			if (made) afterPaint(this.activeWin(), () => this.focusTab(made));
			return true;
		}
		/** An element drawn over the dock while dragging (resize line, copy, compass); removed by the caller. */
		layer(cls, at) {
			const surf = this.surfaceOf(at);
			const el = surf.doc.createElement("div");
			el.className = cls;
			el.setAttribute("aria-hidden", "true");
			surf.container.append(el);
			return el;
		}
		/** While a drag lasts: the panels take no pointer events, or an iframe would swallow the drag (`diseno-arrastre.md`, 1). */
		dragging(on) {
			for (const s of this.surfaces()) s.container.toggleAttribute("data-tsl-dragging", on);
		}
		groupOfInstance(instance) {
			const l = this.layout();
			const p = panelNode(l, instance);
			return p?.parent && l.nodes[p.parent]?.kind === "tabs" ? p.parent : null;
		}
		/**
		* The names of an announcement, with the dock it is about: where something
		* moved to, if it is a nested one; and for focus, the dock it went into,
		* only when it changed (`diseno-presentaciones.md`, 10, B and hueco 33).
		*/
		namedFor(a) {
			const p = a.params;
			const out = this.named(a.params);
			const l = this.layout();
			const host = p.group !== void 0 ? hostAbove(l, p.group) ?? null : null;
			if (a.key === "panel.move" || a.key === "group.move") return host === null ? out : {
				...out,
				dock: this.messages.nested.inside(this.panelName(host).text, 1)
			};
			if (a.key === "focus.parentDock") {
				const from = a.params.instance;
				const at = from !== void 0 ? panelNode(l, from) : void 0;
				return {
					...out,
					dock: this.dockText(at ? hostAbove(l, at.id) ?? null : null)
				};
			}
			if (a.key !== "focus.nextGroup" && a.key !== "focus.prevGroup") return out;
			const was = this.before?.view.activeGroup;
			return (this.before && was != null ? hostAbove(activeLayout(this.before), was) ?? null : null) === host ? out : {
				...out,
				dock: this.dockText(host)
			};
		}
		/** Turn announcement ids into names. */
		named(p) {
			const out = {};
			if (typeof p.instance === "string") out.panel = this.panelName(p.instance).text;
			if (typeof p.group === "string") out.group = this.groupName(p.group);
			if (typeof p.layout === "string") out.layout = p.layout === "tsl:mobile" ? this.messages.mobile.layoutName() : this.dock.layoutName(p.layout) ?? "";
			if (typeof p.command === "string") out.command = this.messages.commandName(p.command);
			if (typeof p.zone === "string") out.zone = this.messages.zoneName(p.zone);
			if (typeof p.root === "string" && this.layout().nodes[p.root]) out.window = this.floats.windowName(p.root);
			for (const k of [
				"index",
				"level",
				"value",
				"reason",
				"width",
				"target",
				"row",
				"column",
				"track",
				"count",
				"documents",
				"hidden"
			]) if (p[k] !== void 0) out[k] = p[k];
			if (typeof p.value === "string" && /^(inline|block)-(start|end)$/.test(p.value)) out.edge = edgeDirection(p.value, this.rtl());
			return out;
		}
		/** Move an element into place (`render/reconcile.ts`). */
		place(parent, el, before) {
			this.reconciler.place(parent, el, before);
		}
		setChildren(parent, list, park = true) {
			this.reconciler.setChildren(parent, list, park);
		}
		make(tag, cls, node) {
			return this.reconciler.make(tag, cls, node);
		}
		/** Fill an element with one of the dock's icons: the app's, or the default character. Hidden from assistive technology. */
		icon(el, name, fallback) {
			const make = this.options.dockIcons?.[name];
			if (el.dataset.tslIcon === name) return;
			el.dataset.tslIcon = name;
			if (make) {
				const node = make();
				node.setAttribute("aria-hidden", "true");
				el.replaceChildren(node);
			} else {
				const span = this.doc.createElement("span");
				span.setAttribute("aria-hidden", "true");
				span.textContent = fallback;
				el.replaceChildren(span);
			}
		}
		/** What each key types in the user's layout, where the browser tells (Keyboard Map API); read again on focus, as the layout may change. */
		readKeyLayout() {
			this.win.navigator.keyboard?.getLayoutMap?.().then((m) => {
				this.keyLayout = m;
				this.invalidate();
			}, () => {});
		}
		nodeEl(node) {
			return this.groups.get(node)?.el ?? this.stacks.get(node)?.el ?? this.reconciler.get(node) ?? null;
		}
		/** The id of a hidden text naming a region, kept beside the announcer. */
		regionLabel(node, name) {
			const span = this.regionSpan(node);
			if (span.textContent !== name) span.textContent = name;
			return span.id;
		}
		/** That hidden text, for a name with parts in other languages. */
		regionSpan(node) {
			let span = this.regionNames.get(node);
			if (!span) {
				span = this.doc.createElement("span");
				span.id = `tsl-region-${++regionUid}`;
				span.hidden = true;
				span.dataset.tsl = "region-name";
				this.container.append(span);
				this.regionNames.set(node, span);
			}
			span.lang = this.lang;
			return span;
		}
		/** Focus what a node shows: a group, the header of a panel in a stack, or the first of these inside. */
		focusNode(node) {
			this.flush();
			const l = this.layout();
			const queue = [node];
			while (queue.length) {
				const id = queue.shift();
				const n = l.nodes[id];
				if (!n) continue;
				if (n.kind === "tabs") return this.focusGroup(id);
				if (n.kind === "panel" && n.parent && this.stacks.get(n.parent)?.focusHeader(n.instance)) return;
				if (n.kind === "stack") {
					const st = this.stacks.get(id);
					const first = st?.instances()[0];
					if (st && first && st.focusHeader(first)) return;
				}
				if ("children" in n) queue.push(...n.children);
			}
		}
		/**
		* F6 stops in reading order: groups, and each open panel of a stack by its
		* header; a stack with none open stops at its first header.
		*/
		stops(surface = this.main) {
			const l = this.layout();
			const order = new Set(this.dock.readingOrder().map((o) => o.group));
			const out = [];
			const s = this.dock.state;
			const into = (instance) => {
				const root = instance !== void 0 && this.hosts.recs.get(instance)?.shown ? nestedRoot(l, instance) : void 0;
				if (root && this.isKnown(instance)) visit(root.id);
			};
			const visit = (id) => {
				const n = l.nodes[id];
				if (!n) return;
				if (n.kind === "tabs") {
					const act = l.active[id];
					if (order.has(id) && !(act !== void 0 && isPassage(s, act))) out.push({ group: id });
					if (order.has(id)) into(act);
					return;
				}
				if (n.kind === "stack") {
					const st = this.stacks.get(id);
					if (!st || st.el.closest("[inert]")) return;
					const open = st.openInstances();
					const through = open.find((i) => isPassage(s, i));
					if (through !== void 0) return into(through);
					const first = st.instances()[0];
					for (const instance of open.length ? open : first ? [first] : []) {
						out.push({
							stack: id,
							instance
						});
						if (open.length) into(instance);
					}
					return;
				}
				if (n.kind === "grid") for (const k of readingIndices(n.cells)) visit(n.children[k]);
				else if (n.kind === "mosaic") for (const stop of this.mosaics.stops(n)) if ("fold" in stop) out.push(stop);
				else visit(stop.group);
				else if ("children" in n) {
					for (const c of n.children) if (!foldedChild(l, c)) visit(c);
					else if (this.folds.has(`${c}|strip`) && !isCovered(s, c)) out.push({ fold: `${c}|strip` });
				}
			};
			if (surface.root !== null) {
				visit(surface.root);
				return out;
			}
			const rank = (r) => {
				const p = r.place;
				const key = p.type === "edge" ? `edge:${p.side}` : p.type;
				return [ROOT_ORDER.indexOf(key), p.type === "floating" ? p.z : 0];
			};
			const roots = rootsOf(l).filter((r) => ROOT_ORDER.includes(r.place.type === "edge" ? `edge:${r.place.side}` : r.place.type));
			roots.sort((a, b) => {
				const [ra, za] = rank(a);
				const [rb, zb] = rank(b);
				return ra - rb || za - zb;
			});
			for (const r of roots) {
				if (r.place.type === "edge" && this.edges.strips.has(r.place.side)) out.push({ strip: r.place.side });
				visit(r.id);
			}
			return out;
		}
		/** F6 when stacks or strips are shown; false when there are none and the core's order does it. */
		hopStops(from, forward) {
			const windows = this.separate.surfaces().length > 0;
			const alone = !!this.layout().focusMode;
			if (this.stacks.size === 0 && this.edges.strips.size === 0 && this.folds.size === 0 && !windows && !alone) return false;
			const stops = this.stops(this.surfaceOf(from));
			if (!windows && !alone && !stops.some((s) => !("group" in s))) return false;
			const own = from.closest(".tsl-group, [data-tsl=\"entry\"]");
			const entry = own?.dataset.tsl === "entry" ? own : void 0;
			const group = own && !entry ? own.dataset.tslNode : void 0;
			const strip = group ? void 0 : from.closest("[data-tsl=\"edge-strip\"]")?.dataset.side;
			const fold = [...this.folds].find(([, f]) => f.el.contains(from))?.[0];
			const at = stops.findIndex((s) => "stack" in s ? entry?.dataset.tslInstance === s.instance : "strip" in s ? strip === s.strip : "fold" in s ? fold === s.fold : s.group === group);
			const next = stops[at < 0 ? forward ? 0 : stops.length - 1 : (at + (forward ? 1 : -1) + stops.length) % stops.length];
			if (!next) return true;
			if ("stack" in next) this.stacks.get(next.stack)?.focusHeader(next.instance);
			else if ("strip" in next) this.edges.focusStrip(next.strip);
			else if ("fold" in next) {
				const el = this.folds.get(next.fold)?.el;
				this.mosaics.reveal(el);
				focusEl(el);
			} else {
				if (this.dock.state.view.activeGroup !== next.group) this.dock.dispatch({
					type: "focus.group",
					group: next.group
				});
				this.focusGroup(next.group);
			}
			const to = "group" in next ? hostAbove(this.layout(), next.group) : "stack" in next ? hostAbove(this.layout(), next.stack) : "fold" in next ? this.hostAround(this.folds.get(next.fold)?.el) : null;
			if ((to ?? null) !== this.hostAround(from)) this.announcer.say(this.dockText(to ?? null));
			return true;
		}
		/** «Go to outer dock», from the dock the element is in (`diseno-presentaciones.md`, 10, 7). */
		toOuterDock(from) {
			const host = this.hostAround(from) ?? this.hostOfActive();
			const l = this.layout();
			const at = host !== null ? panelNode(l, host) : void 0;
			if (host === null || !at) {
				this.announcer.say(this.messages.nested.main());
				return;
			}
			const g = this.dock.state.view.activeGroup;
			if (g !== null && hostAbove(l, g) === host) this.act({ type: "focus.parentDock" });
			else this.announcer.say(this.dockText(hostAbove(l, at.id) ?? null));
			this.focusHost(host);
		}
		hostOfActive() {
			const g = this.dock.state.view.activeGroup;
			return g !== null ? hostAbove(this.layout(), g) ?? null : null;
		}
		/** «Go to outer dock» from the menu of a group or an accordion. */
		outerOf(node) {
			const el = this.groups.get(node)?.el ?? this.stacks.get(node)?.el;
			if (el) this.toOuterDock(el);
		}
		/** The stack a panel is shown in, if any. */
		stackOfInstance(instance) {
			const p = panelNode(this.layout(), instance);
			return p?.parent ? this.stacks.get(p.parent) : void 0;
		}
		render() {
			if (this.reconciler.busy) {
				this.pending = false;
				this.reconciler.onInserted = () => {
					this.reconciler.onInserted = () => {};
					this.invalidate();
				};
				return;
			}
			this.pending = false;
			if (this.disposed) return;
			if (this.dock.status === "loading") return;
			const hadFocus = this.surfaces().filter((s) => s.container.contains(s.doc.activeElement)).map((s) => ({
				s,
				hint: this.mosaics.hint(s.doc.activeElement),
				hosts: this.hostsAround(s.doc.activeElement)
			}));
			this.paint();
			const now = this.surfaces();
			for (const { s, hint, hosts } of hadFocus) {
				if (!now.includes(s)) continue;
				const a = s.doc.activeElement;
				if (a && a !== s.doc.body && s.container.contains(a) && !a.closest(".tsl-tabpanel.tsl-inactive")) continue;
				if (hint && this.mosaics.recover(hint)) continue;
				const g = this.dock.state.view.activeGroup;
				const el = g ? this.groups.get(g)?.el : void 0;
				const usable = !!g && !!el?.isConnected && el.ownerDocument === s.doc && this.dock.foldedAt(g) === null;
				if (hosts.length && !(g && usable && !isCovered(this.dock.state, g) && hostAbove(this.layout(), g) === hosts[0])) {
					if (this.focusEmptyOf(nestedRoot(this.layout(), hosts[0])?.id)) continue;
					if (hosts.some((h) => this.hosts.recs.get(h)?.panel.ownerDocument === s.doc && this.focusHost(h))) continue;
				}
				if (g && usable) this.focusGroup(g);
				else this.focusFirst(s);
			}
		}
		/** The hosts of the docks an element is in, nearest first. */
		hostsAround(el) {
			const out = [];
			for (let at = el?.closest(".tsl-nested"); at; at = at.parentElement?.closest(".tsl-nested")) if (at.dataset.tslHost) out.push(at.dataset.tslHost);
			return out;
		}
		paint() {
			const s = this.dock.state;
			const l = activeLayout(s);
			const main = mainRoot(l);
			const r = this.reconciler;
			const sizes = /* @__PURE__ */ new Map();
			const mainSpace = main ? this.edges.spaceOf(main.id) ?? this.space : void 0;
			if (main && mainSpace) for (const [k, x] of this.dock.sizes(main.id, mainSpace)) sizes.set(k, x);
			for (const root of rootsOf(l)) {
				const sp = root.place.type === "edge" ? this.edges.spaceOf(root.id) : void 0;
				if (sp) for (const [k, x] of this.dock.sizes(root.id, sp)) sizes.set(k, x);
			}
			const pass = {
				v: this,
				r,
				l,
				s,
				sizes,
				seen: /* @__PURE__ */ new Set(),
				placed: /* @__PURE__ */ new Set(),
				renderer: this.rendererOf(main?.presentation),
				regions: /* @__PURE__ */ new Set(),
				labels: /* @__PURE__ */ new Set(),
				concealed: /* @__PURE__ */ new Set()
			};
			r.begin();
			this.folds.clear();
			const mobile = this.mobile.begin(l);
			const mainEl = main ? renderNode(pass, main.id) : null;
			const lead = mobile && main ? [this.mobile.topBar(pass)] : [];
			const kids = [this.edges.paint(pass, mainEl, lead, this.places.has("sheet") ? this.sheets.paint(pass, l) : [])];
			this.edges.frame?.toggleAttribute("data-tsl-mobile", mobile);
			if (this.places.has("floating")) kids.push(...this.floats.paint(pass, l, this.areaSpace(), (id) => shownNode(this, l, id), (id) => isCovered(s, id)));
			r.setChildren(this.rootBox, kids);
			if (this.places.has("window")) this.separate.paint(pass, l);
			this.nested.paint(pass);
			this.floats.finish();
			r.end();
			this.nested.finish(pass.seen);
			keepFocusOut(this.folds);
			this.mosaics.finish();
			this.edges.finish();
			this.sheets.finish();
			for (const g of this.groups.values()) g.settleActions();
			this.relocateLabels();
			for (const g of this.groups.values()) g.rewatch();
			for (const el of this.regions) {
				if (pass.regions.has(el)) continue;
				el.removeAttribute("role");
				el.removeAttribute("aria-labelledby");
				delete el.dataset.tslRegion;
			}
			this.regions = pass.regions;
			const named = /* @__PURE__ */ new Set([...pass.labels, ...[...pass.regions].flatMap((el) => (el.getAttribute("aria-labelledby") ?? "").split(/\s+/))]);
			for (const [key, span] of this.regionNames) {
				if (named.has(span.id)) continue;
				span.remove();
				this.regionNames.delete(key);
			}
			for (const [id, rec] of this.hosts.inward()) {
				if (!s.doc.instances[id]) {
					this.hosts.remove(id);
					continue;
				}
				if (!pass.placed.has(id)) {
					const node = panelNode(l, id);
					const parking = (node ? this.separate.parkingFor(outerRoot(l, node.id)?.id) : null) ?? r.parking;
					if (rec.panel.parentNode !== parking) r.place(parking, rec.panel, null);
					this.hosts.setShown(rec, false);
				}
			}
			r.sweep(pass.seen, (key) => {
				this.floats.sweep(key);
				const g = this.groups.get(key);
				if (g) {
					g.dispose();
					this.groups.delete(key);
				}
				const st = this.stacks.get(key);
				if (st) {
					st.dispose();
					this.stacks.delete(key);
				}
			});
			this.separate.finish();
			this.container.dataset.tslLocked = l.locked ? "true" : "false";
			const wc = this.dock.widths().find((w) => w.id === s.view.widthClass);
			this.container.dataset.tslWidth = wc?.mobile ? `${s.view.widthClass} mobile` : s.view.widthClass;
		}
		/**
		* A hidden text names an element only in its own document: after each
		* render, each text goes to the document of the element it names.
		*/
		relocateLabels() {
			if (this.separate.surfaces().length === 0 && ![...this.regionNames.values()].some((s) => s.ownerDocument !== this.doc)) return;
			const byId = new Map([...this.regionNames.values()].map((s) => [s.id, s]));
			for (const s of this.surfaces()) for (const el of s.container.querySelectorAll("[aria-labelledby],[aria-describedby]")) {
				const ids = `${el.getAttribute("aria-labelledby") ?? ""} ${el.getAttribute("aria-describedby") ?? ""}`.split(/\s+/);
				for (const id of ids) {
					const span = byId.get(id);
					if (span && span.parentNode !== s.container) s.container.append(span);
				}
			}
		}
		/** Command meta for menus: disabled while the layout is locked. */
		lockedOut(type) {
			return !!this.layout().locked && !COMMANDS[type].whenLocked;
		}
		onFocusIn(e) {
			const t = e.target;
			const gEl = t.closest(".tsl-group");
			const group = gEl?.dataset.tslNode;
			if (!group) return;
			if (t.closest(".tsl-group, .tsl-nested") === gEl) this.lastFocus.set(group, t);
			this.floats.noteFocus(group);
			if (this.dock.state.view.activeGroup !== group) this.dock.dispatch({
				type: "focus.group",
				group
			});
		}
		/** The dock's container in a document: dialogs and notes go there. */
		containerOf(doc) {
			return this.surfaceOfDoc(doc).container;
		}
		dialogOpened(on) {
			this.dialogCount = Math.max(0, this.dialogCount + (on ? 1 : -1));
		}
		closeIcon(el) {
			this.icon(el, "close", "×");
		}
		/** A layout's name as shown; the mobile one from the catalog (`diseno-ajustes.md`, U). */
		layoutLabel(id) {
			return id === "tsl:mobile" ? this.messages.mobile.layoutName() : this.dock.layoutName(id) ?? "";
		}
		say(text) {
			this.announcer.say(text);
		}
		/** Refused because the layout is locked: said, and a note near the pointer (`diseno-ajustes.md`, O). */
		lockedRefusal(at, doc) {
			this.announcer.say(this.messages.rejected("locked"));
			if (at) this.layouts.lockedNote(at, doc);
		}
		onKeyCapture(e) {
			if (e.defaultPrevented || this.menus.isOpen || this.dialogCount > 0) return;
			const chord = eventChord(e);
			if (!chord) return;
			const t = e.target;
			const onControl = !!t.closest("[data-tsl-control]");
			const m = this.keyMap().feed(chord);
			if (m === "pending") {
				e.preventDefault();
				return;
			}
			if (!m) return;
			if (m.scope === "controls" && !onControl) return;
			if (this.runShortcut(m.id, t)) {
				e.preventDefault();
				e.stopPropagation();
			}
		}
		/** Run a shortcut by id from the focused element; false if it does not apply here. */
		runShortcut(id, t) {
			const tab = t.closest("[role=\"tab\"]");
			const head = t.closest(".tsl-entry-bar") ? t.closest("[data-tsl=\"entry\"]") : null;
			const instance = tab?.dataset.tslInstance ?? head?.dataset.tslInstance ?? null;
			const own = instance ?? t.closest("[data-tsl=\"widget-handle\"]")?.dataset.tslInstance ?? null;
			const group = t.closest(".tsl-group")?.dataset.tslNode ?? this.dock.state.view.activeGroup;
			if (id === "panel.move" && instance && !this.dock.permits("panel.move", panelNode(this.layout(), instance)?.id)) {
				this.announcer.say(this.messages.rejected("presentation"));
				return true;
			}
			if (head && instance) {
				const st = this.stackOfInstance(instance);
				if (id === "panel.rename") return st?.startRename(instance) ?? false;
				if (id === "panel.close") {
					if (st?.closable(instance)) this.closePanel(instance, true);
					return true;
				}
			}
			if (id === "focus.nextGroup" || id === "focus.prevGroup") {
				if ((group ? this.groups.get(group) : void 0)?.hopLists(t, id === "focus.nextGroup")) return true;
				if (this.hopStops(t, id === "focus.nextGroup")) return true;
				if (group && this.dock.state.view.activeGroup !== group) this.dock.dispatch({
					type: "focus.group",
					group
				});
				const r = this.dock.dispatch({ type: id });
				if (r.status === "applied" && r.state.view.activeGroup) this.focusGroup(r.state.view.activeGroup);
				return true;
			}
			const tabMatch = /^group\.tab\.(\d)$/.exec(id);
			if (tabMatch && group) {
				if (this.act({
					type: "group.tab",
					group,
					index: Number(tabMatch[1]) - 1
				}).status === "applied") this.focusActive(group);
				return true;
			}
			switch (id) {
				case "layout.menu": {
					const button = t.ownerDocument === this.doc ? this.layouts.shownButton() : null;
					this.layouts.openMenu(button ?? t);
					return true;
				}
				case "layout.saveAs":
					this.layouts.saveAs(t);
					return true;
				case "layout.lock": {
					const locked = !!this.layout().locked;
					this.act({
						type: "layout.lock",
						locked: !locked
					});
					return true;
				}
				case "prefs.open":
					this.layouts.preferences(t);
					return true;
				case "shortcuts.help":
					this.layouts.help(t);
					return true;
				case "group.nextTab":
				case "group.prevTab":
					if (!group) return false;
					if (this.act({
						type: id,
						group
					}).status === "applied") this.focusActive(group);
					return true;
				case "group.maximize":
					if (!group) return false;
					this.toggleMaximize(group);
					return true;
				case "focus.parentDock":
					this.toOuterDock(t);
					return true;
				case "history.undo":
				case "history.redo": {
					const surf = this.surfaceOf(t);
					if (this.separate.history(id === "history.undo" ? "undo" : "redo").opened) return true;
					if (group) afterPaint(this.activeWin(), () => this.layout().nodes[group] ? this.focusGroup(group) : this.focusFirst(this.surfaces().includes(surf) ? surf : this.main));
					return true;
				}
				case "window.detach": {
					const win = outerRoot(this.layout(), t.closest("[data-tsl-window]")?.dataset.tslWindow ?? group ?? "")?.id;
					const wr = win ? this.layout().nodes[win] : void 0;
					if (instance) this.separate.detach({ instance });
					else if (wr?.kind === "root" && wr.place.type === "floating") this.separate.detach({ root: wr.id });
					else if (group) this.separate.detach({ group });
					else return false;
					return true;
				}
				case "window.attach": {
					const root = this.surfaceOf(t).root;
					if (root === null) return false;
					this.separate.back(root);
					return true;
				}
				case "panel.pin":
					if (!instance) return false;
					this.act({
						type: "panel.pin",
						instance,
						pinned: !panelNode(this.layout(), instance)?.pinned
					});
					this.focusTab(instance);
					return true;
				case "panel.close":
					if (!own) return false;
					this.closePanel(own, true);
					return true;
				case "panel.rename":
					if (!instance || !tab) return false;
					return this.groups.get(group ?? "")?.startRename(instance) ?? false;
				case "panel.move":
					if (!instance || !tab) return false;
					this.menuBuilders.openMove(tab, { instance });
					return true;
				case "window.float":
					if (!own) return false;
					this.floats.float({ instance: own });
					return true;
				case "window.dock": {
					const r = outerRoot(this.layout(), t.closest("[data-tsl-window]")?.dataset.tslWindow ?? group ?? "");
					if (!r || r.place.type !== "floating") return false;
					this.floats.dock(r.id);
					return true;
				}
				case "edge.dock": {
					const anchor = tab ?? head ?? (group ? this.groups.get(group)?.headerEl : void 0);
					if (!anchor) return false;
					this.menuBuilders.openEdge(anchor, instance ? { instance } : { group });
					return true;
				}
				case "edge.autoHide": {
					const g = group ? this.layout().nodes[group] : void 0;
					if (g?.kind !== "tabs" || !group) return false;
					if (this.act({
						type: "edge.autoHide",
						group,
						autoHide: !g.autoHide
					}).status === "applied") afterPaint(this.activeWin(), () => g.autoHide ? this.focusGroup(group) : this.edges.focusButton(group));
					return true;
				}
				case "sheet.height": {
					const handle = t.closest("[data-tsl=\"sheet\"]")?.querySelector("[data-tsl=\"sheet-handle\"]");
					if (!handle) return false;
					handle.click();
					return true;
				}
				case "mosaic.columns":
				case "mosaic.swap": {
					const anchor = tab ?? (group ? this.groups.get(group)?.headerEl : void 0);
					return !!anchor && !!group && this.menuBuilders.openGrid(anchor, group, id === "mosaic.columns" ? "columns" : "move");
				}
				case "mosaic.arrange": {
					const top = group ? this.menuBuilders.arrangeFrom(group) : null;
					if (!group || top === null) return false;
					this.menuBuilders.arrange(top, group);
					return true;
				}
				case "panels.all":
					if (!this.mobile.active) return false;
					this.mobile.openAll(t);
					return true;
				default: return false;
			}
		}
		focusActive(group) {
			this.flush();
			const act = this.layout().active[group];
			if (act) this.focusTab(act);
		}
		/** Focus the active tab of the first group in a node, or the first header of a stack; false when nothing in it takes focus. */
		focusFront(node) {
			const l = this.layout();
			let id = node;
			let n = l.nodes[id];
			while (n && n.kind !== "tabs" && n.kind !== "stack" && "children" in n && n.children[0] !== void 0) {
				id = n.children[0];
				n = l.nodes[id];
			}
			if (!n || this.dock.foldedAt(id) !== null) return false;
			const act = l.active[id];
			if (n.kind === "tabs" && act) this.focusTab(act);
			else this.focusNode(id);
			return !!this.nodeEl(id)?.contains(this.surfaceOf(this.nodeEl(id)).doc.activeElement);
		}
		/** Focus the dock's empty state, if nothing else is on screen. */
		focusDockEmpty(surface = this.main) {
			return this.focusEmptyOf(surface.root ?? mainRoot(this.layout())?.id);
		}
		/** Focus the empty state of a root, if it shows it. */
		focusEmptyOf(root) {
			this.flush();
			const el = root !== void 0 ? this.reconciler.get(`${root}:empty`) : void 0;
			return !!el?.isConnected && !el.closest("[inert]") && focusEl(el);
		}
		/** Focus the first stop of a window: its empty state, or its first group or stack header. */
		focusFirst(surface = this.main) {
			if (this.focusDockEmpty(surface)) return;
			const stop = this.stacks.size || surface.root !== null ? this.stops(surface).find((x) => "stack" in x || "group" in x) : void 0;
			if (stop && "stack" in stop) {
				this.stacks.get(stop.stack)?.focusHeader(stop.instance);
				return;
			}
			if (stop && "group" in stop) {
				this.focusGroup(stop.group);
				return;
			}
			const l = this.layout();
			const first = this.dock.readingOrder().find((o) => outerRoot(l, o.group)?.place.type !== "window");
			if (first) this.focusGroup(first.group);
		}
		/** The panel has nothing focusable: its tabpanel takes focus (APG). One that holds a dock always has: the tabs inside, or its empty state. */
		tabpanelFocusable(rec) {
			if (rec.failure) {
				rec.panel.tabIndex = -1;
				return;
			}
			const inst = this.dock.state.doc.instances[rec.instance];
			const holds = !!(inst && this.dock.type(inst.type)?.hostsDock);
			rec.panel.tabIndex = holds || focusables(rec.host).length ? -1 : 0;
		}
		dispose() {
			if (this.disposed) return;
			this.disposed = true;
			this.menus.close(false);
			for (const s of this.surfaces()) for (const d of s.container.querySelectorAll("dialog.tsl-dialog")) d.close(), d.remove();
			this.dialogCount = 0;
			this.layouts.dispose();
			for (const c of this.cleanups.splice(0)) c();
			for (const g of this.groups.values()) g.dispose();
			this.groups.clear();
			this.floats.dispose();
			this.edges.dispose();
			this.sheets.dispose();
			this.board.dispose();
			this.nested.dispose();
			this.mobile.dispose();
			this.separate.dispose();
			this.hosts.dispose();
			for (const n of [...this.container.childNodes]) if (!this.notOurs.has(n) && n.nodeName !== "TEMPLATE") n.remove();
			this.container.classList.remove("tsl-dock");
			this.container.removeAttribute("aria-busy");
			for (const key of [
				"tsl",
				"tslLocked",
				"tslWidth"
			]) delete this.container.dataset[key];
		}
	};
	// ../dom/dist/mount.js
	/** Where each dock is mounted, and who waits for it. By dock, so several in a page never mix. */
	const mounts = /* @__PURE__ */ new WeakMap();
	const waiting = /* @__PURE__ */ new WeakMap();
	/** The handle of a dock while it is mounted, or null. */
	function mounted(dock) {
		return mounts.get(dock) ?? null;
	}
	/**
	* Run `fn` with the handle each time the dock is mounted, at once if it is now:
	* for parts of the app that live outside the dock, such as the Layout button.
	* What `fn` returns runs when the dock is unmounted. Returns the function that
	* stops, which runs it too.
	*/
	function onMounted(dock, fn) {
		let fns = waiting.get(dock);
		if (!fns) waiting.set(dock, fns = /* @__PURE__ */ new Map());
		const own = (m) => fn(m);
		const now = mounts.get(dock);
		fns.set(own, void 0);
		if (now) fns.set(own, own(now) ?? void 0);
		return () => {
			const undo = fns.get(own);
			fns.delete(own);
			undo?.();
		};
	}
	/** Paint a dock into a container. Only this needs a browser; importing does nothing. */
	function mountDock(dock, container, options = {}) {
		if (mounts.has(dock)) throw new Error("tessellae: this dock is already mounted; unmount it first, or create another");
		const view = new DockView(dock, container, options);
		const handle = {
			setLanguage: (lang, messages) => view.setLanguage(lang, messages),
			setMessages: (messages) => view.setMessages(messages),
			openIn: (anchor, item) => view.menuBuilders.openHere(anchor, item),
			syncWindowStyles: () => view.separate.syncStyles(),
			layoutButton: () => view.layouts.button(),
			openLayoutMenu: (anchor) => view.layouts.openMenu(anchor),
			openPanelMenu: (anchor, instance) => view.menuBuilders.openHost(instance, void 0, anchor),
			setBoardFit: (on) => view.board.setFit(on),
			requestPersistence: () => dock.requestPersistence(),
			restorePanels: (partial) => dock.restorePanels(partial),
			refreshContent: () => view.hosts.refresh(),
			flush: () => view.flush(),
			announce: (text) => view.announcer.say(text),
			dispose: () => {
				if (mounts.get(dock) !== handle) return;
				mounts.delete(dock);
				const fns = waiting.get(dock);
				for (const [fn, undo] of fns ?? []) {
					fns?.set(fn, void 0);
					undo?.();
				}
				view.dispose();
			}
		};
		mounts.set(dock, handle);
		const fns = waiting.get(dock);
		for (const fn of [...fns?.keys() ?? []]) fns?.set(fn, fn(handle) ?? void 0);
		return handle;
	}
	// ../dom/dist/storage/indexeddb.js
	const VERSION = 1;
	const DOCS = "docs";
	const BACKUPS = "backups";
	const done = (req) => new Promise((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
	const finished = (tx) => new Promise((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error ?? /* @__PURE__ */ new Error("tessellae: transaction aborted"));
	});
	/** Saves the dock in the browser, with IndexedDB; tabs of the same app keep each other up to date. */
	function indexedDbStorage(options) {
		const name = options.name;
		if (!name) throw new Error("tessellae: indexedDbStorage needs a name");
		const dbName = options.database ?? "tessellae";
		const idb = globalThis.indexedDB;
		const sender = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
		const channelName = `tessellae:${dbName}`;
		let db = null;
		const open = () => {
			if (!idb) return Promise.reject(/* @__PURE__ */ new Error("tessellae: IndexedDB is not available"));
			db ??= new Promise((resolve, reject) => {
				const req = idb.open(dbName, VERSION);
				req.onupgradeneeded = () => {
					const d = req.result;
					if (!d.objectStoreNames.contains(DOCS)) d.createObjectStore(DOCS);
					if (!d.objectStoreNames.contains(BACKUPS)) d.createObjectStore(BACKUPS, { keyPath: "id" }).createIndex("name", "name");
				};
				req.onsuccess = () => {
					const d = req.result;
					d.onversionchange = () => {
						d.close();
						db = null;
					};
					d.onclose = () => {
						db = null;
					};
					resolve(d);
				};
				req.onerror = () => {
					db = null;
					reject(req.error);
				};
				req.onblocked = () => {
					db = null;
					reject(/* @__PURE__ */ new Error("tessellae: IndexedDB is blocked by another tab"));
				};
			});
			return db;
		};
		const channel = () => typeof BroadcastChannel === "function" ? new BroadcastChannel(channelName) : null;
		let out = null;
		let kept = 0;
		const tell = () => {
			out ??= channel();
			out?.postMessage({
				dock: name,
				sender
			});
		};
		return {
			async load() {
				if (!idb) return null;
				const d = await open();
				return await done(d.transaction(DOCS, "readonly").objectStore(DOCS).get(name)) ?? null;
			},
			async save(doc) {
				const tx = (await open()).transaction(DOCS, "readwrite");
				tx.objectStore(DOCS).put(doc, name);
				await finished(tx);
				tell();
			},
			async update(change) {
				const tx = (await open()).transaction(DOCS, "readwrite");
				const store = tx.objectStore(DOCS);
				const get = store.get(name);
				let failure;
				get.onsuccess = () => {
					try {
						store.put(change(get.result ?? null), name);
					} catch (error) {
						failure = error;
						tx.abort();
					}
				};
				try {
					await finished(tx);
				} catch (error) {
					throw failure ?? error;
				}
				tell();
			},
			async backup(original, reason) {
				const tx = (await open()).transaction(BACKUPS, "readwrite");
				const stamp = `${Date.now().toString(36).padStart(9, "0")}:${(kept++).toString(36).padStart(4, "0")}`;
				const rec = {
					id: `${name}:${stamp}:${Math.random().toString(36).slice(2, 8)}`,
					name,
					date: (/* @__PURE__ */ new Date()).toISOString(),
					reason,
					original,
					seen: false
				};
				tx.objectStore(BACKUPS).put(rec);
				await finished(tx);
			},
			async backups() {
				if (!idb) return [];
				const d = await open();
				return (await done(d.transaction(BACKUPS, "readonly").objectStore(BACKUPS).index("name").getAll(name))).map((r) => ({
					id: r.id,
					date: r.date,
					reason: r.reason,
					original: r.original,
					seen: r.seen
				})).sort((a, b) => a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
			},
			async markSeen(id) {
				const tx = (await open()).transaction(BACKUPS, "readwrite");
				const store = tx.objectStore(BACKUPS);
				const rec = await done(store.get(id));
				if (rec) store.put({
					...rec,
					seen: true
				});
				await finished(tx);
			},
			async persisted() {
				const s = globalThis.navigator?.storage;
				return s?.persisted ? s.persisted() : false;
			},
			async persist() {
				const s = globalThis.navigator?.storage;
				return s?.persist ? s.persist() : false;
			},
			watch(changed) {
				if (!idb) return () => {};
				const ch = channel();
				if (!ch) return () => {};
				ch.onmessage = (e) => {
					if (e.data?.dock === name && e.data.sender !== sender) changed();
				};
				return () => ch.close();
			}
		};
	}
	const isPlain = (v) => {
		const p = Object.getPrototypeOf(v);
		return p === null || p === Object.prototype || Object.getPrototypeOf(p) === null;
	};
	/** Same content, looking inside plain objects and arrays; functions and anything else by identity. */
	function sameContent(a, b) {
		if (Object.is(a, b)) return true;
		if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
		if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sameContent(x, b[i]));
		if (Array.isArray(b) || !isPlain(a) || !isPlain(b)) return false;
		const ka = Object.keys(a);
		return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && sameContent(a[k], b[k]));
	}
	/** The options that go to `mountDock` as they are: functions are read each time they are needed, the rest once. */
	function passOn(options) {
		const { lang, messages, stackHeadingLevel, renderers, exportName, hiddenPrefs, board } = options();
		return {
			lang,
			messages,
			stackHeadingLevel,
			renderers,
			exportName,
			hiddenPrefs,
			board,
			get print() {
				return options().print;
			},
			get onError() {
				return options().onError;
			},
			get onAnnounce() {
				return options().onAnnounce;
			},
			get entry() {
				return options().entry;
			},
			get windowSetup() {
				return options().windowSetup;
			},
			get exportState() {
				return options().exportState;
			}
		};
	}
	/**
	* Keep the language and the texts of a mounted dock as the options say; returns
	* what to call when they may have changed. Texts are compared by what they say,
	* so a new object with the same ones does nothing (hueco 14).
	*/
	function followTexts(handle, options) {
		let { lang, messages } = options();
		return () => {
			const now = options();
			const newTexts = !sameContent(now.messages, messages);
			if (now.lang !== lang) handle.setLanguage(now.lang ?? (globalThis.document.documentElement.lang || "en"), newTexts ? now.messages ?? {} : void 0);
			else if (newTexts) handle.setMessages(now.messages ?? {});
			({lang, messages} = now);
		};
	}
	// ../element/dist/index.js
	/** The content of `<template data-panel="id">`, a child of the element, for a type that brings none. */
	function templateFor(el, type) {
		for (const c of el.children) if (c.localName === "template" && c.dataset.panel === type) return c;
	}
	function createClass() {
		return class extends HTMLElement {
			static observedAttributes = ["lang"];
			#dock = null;
			#options = {};
			#mounted = null;
			#texts = () => {};
			/** The document it is mounted in: in another one it is mounted anew. */
			#where = null;
			/** Templates the page adds later give content to the panels without it. */
			#templates = null;
			get dock() {
				return this.#dock;
			}
			set dock(dock) {
				if (dock === this.#dock) return;
				this.#unmount();
				this.#dock = dock;
				this.#mount();
			}
			get options() {
				return this.#options;
			}
			set options(options) {
				this.#options = options ?? {};
				this.#texts();
				this.#mounted?.refreshContent();
			}
			get mounted() {
				return this.#mounted;
			}
			connectedCallback() {
				for (const name of ["options", "dock"]) {
					if (!Object.hasOwn(this, name)) continue;
					const value = this[name];
					delete this[name];
					this[name] = value;
				}
				if (this.#mounted && this.#where !== this.ownerDocument) this.#unmount();
				this.#mount();
			}
			/** Moved with `moveBefore()`: everything in it stays as it is. */
			connectedMoveCallback() {}
			/** Taken out and put back in the same task, as `append` does when it moves it, it stays mounted. */
			disconnectedCallback() {
				queueMicrotask(() => {
					if (!this.isConnected) this.#unmount();
				});
			}
			attributeChangedCallback() {
				this.#texts();
			}
			#read = () => {
				const lang = this.#options.lang ?? this.getAttribute("lang");
				return lang ? {
					...this.#options,
					lang
				} : this.#options;
			};
			#content = (type) => {
				const given = this.#options.content?.(type);
				if (given) return given;
				if (!templateFor(this, type.id)) return null;
				return (ctx) => {
					const t = templateFor(this, type.id);
					if (t) ctx.host.append(ctx.host.ownerDocument.importNode(t.content, true));
				};
			};
			#mount() {
				if (!this.#dock || this.#mounted || !this.isConnected) return;
				this.#where = this.ownerDocument;
				const { icons, dockIcons, headerActions, entryActions, empty } = this.#options;
				const own = {
					icons,
					dockIcons,
					headerActions,
					entryActions,
					empty,
					content: this.#content
				};
				const m = mountDock(this.#dock, this, Object.assign(passOn(this.#read), own));
				this.#mounted = m;
				this.#texts = followTexts(m, this.#read);
				this.#templates = new MutationObserver((records) => {
					if (records.some((r) => [...r.addedNodes].some((n) => n.nodeName === "TEMPLATE"))) m.refreshContent();
				});
				this.#templates.observe(this, { childList: true });
				this.dispatchEvent(new CustomEvent("tessellae-mount", {
					detail: m,
					bubbles: true
				}));
			}
			#unmount() {
				const m = this.#mounted;
				if (!m) return;
				this.#mounted = null;
				this.#texts = () => {};
				this.#templates?.disconnect();
				this.#templates = null;
				m.dispose();
			}
		};
	}
	/**
	* Define the element, `<tessellae-dock>` unless given another name. Does
	* nothing on a server, or when that name is already defined.
	*/
	function defineDockElement(name = "tessellae-dock") {
		if (typeof customElements === "undefined" || customElements.get(name)) return;
		customElements.define(name, createClass());
	}
	// ../dom/dist/messages-es.js
	const number = new Intl.NumberFormat("es");
	const num = (n) => number.format(n);
	const counted = (n, one, other) => `${num(n)} ${n === 1 ? one : other}`;
	const list = (names) => new Intl.ListFormat("es", { type: "conjunction" }).format(names);
	const EDGE = {
		left: "izquierdo",
		right: "derecho",
		above: "superior",
		below: "inferior"
	};
	const SIDE = {
		left: "A la izquierda",
		right: "A la derecha",
		above: "Encima",
		below: "Debajo"
	};
	const TOWARDS = {
		left: "a la izquierda",
		right: "a la derecha",
		above: "arriba",
		below: "abajo"
	};
	const HEIGHT = {
		peek: "Asomada",
		half: "Media",
		full: "Completa"
	};
	const TRACK = {
		column: "Columna",
		row: "Fila"
	};
	const track = (t, n) => `${TRACK[t].toLowerCase()} ${num(n)}`;
	const place = (p) => p.row !== void 0 && p.column !== void 0 ? `fila ${num(p.row)}, columna ${num(p.column)}` : "";
	const tracked = (p, what, plain) => p.track && p.index !== void 0 ? `${TRACK[p.track]} ${num(p.index)} ${what}` : plain;
	const inDock = (p, text) => p.dock ? `${text}, ${p.dock}` : text;
	const columns = (n) => counted(n, "columna", "columnas");
	const fit = (n) => `ahora ${n === 1 ? "cabe" : "caben"} ${num(n)}`;
	const insideAll = (hosts) => hosts.map((h, i) => `${i === 0 ? "Dentro" : "dentro"} de ${h}`).join(", ");
	const ANNOUNCE = {
		"panel.open": (p) => place(p) ? `Panel abierto: ${p.panel}, ${place(p)}` : `Panel abierto: ${p.panel}`,
		"panel.show": (p) => `Panel a la vista: ${p.panel}`,
		"panel.hide": (p) => `Panel oculto: ${p.panel}`,
		"panel.close": (p) => [
			`Panel cerrado: ${p.panel}`,
			...p.documents ? [counted(p.documents, "documento cerrado", "documentos cerrados")] : [],
			...p.hidden ? [counted(p.hidden, "panel oculto", "paneles ocultos")] : []
		].join(", "),
		"panel.rename": (p) => `Nuevo nombre: ${p.panel}`,
		"panel.pin": (p) => p.value ? `Pestaña fijada: ${p.panel}` : `Pestaña sin fijar: ${p.panel}`,
		"panel.move": (p) => inDock(p, place(p) ? `${p.panel}, ${place(p)}` : p.zone || p.group ? `${p.panel}, ahora en ${p.zone ?? p.group}` : `Panel movido: ${p.panel}`),
		"panel.removeUnknown": (p) => `Panel quitado: ${p.panel}`,
		"group.move": (p) => inDock(p, place(p) ? `${p.group}, ${place(p)}` : p.zone ? `Grupo movido a ${p.zone}` : "Grupo movido"),
		"group.maximize": (p) => p.group ? `Grupo maximizado: ${p.group}` : "Grupo restaurado",
		"group.focusMode": (p) => p.value ? "Modo enfoque activado" : "Modo enfoque desactivado",
		"group.lock": (p) => p.value ? "Grupo bloqueado" : "Grupo desbloqueado",
		"group.header": () => "Pestañas cambiadas de sitio",
		"group.singleTab": (p) => p.value ? "Solo se ve la pestaña activa" : "Se ven todas las pestañas",
		"window.float": (p) => p.group ? `${p.group} en una ventana flotante` : "En una ventana flotante",
		"window.dock": (p) => p.group ? `Acoplado en ${p.group}` : p.panel ? `Panel acoplado: ${p.panel}` : "Acoplado",
		"window.detach": (p) => `${p.window ?? p.panel ?? ""} en una ventana aparte`,
		"window.attach": (p) => `${p.window ?? ""} de vuelta en la ventana principal`,
		"window.reopen": (p) => `${p.window ?? ""} en una ventana aparte`,
		"window.screen": (p) => p.value ? `Movida a ${p.value}` : "Movida a la pantalla principal",
		"window.onTop": (p) => p.value ? "Siempre encima" : "Ya no está siempre encima",
		"tabGroup.create": () => "Grupo de pestañas creado",
		"tabGroup.collapse": (p) => p.value ? "Grupo de pestañas plegado" : "Grupo de pestañas desplegado",
		"tabGroup.ungroup": () => "Pestañas desagrupadas",
		"size.reset": () => "Tamaño original",
		"size.equalize": () => "Tamaños igualados",
		"size.collapse": (p) => tracked(p, "plegada", "Plegado"),
		"size.expand": (p) => tracked(p, "desplegada", "Desplegado"),
		"edge.dock": (p) => p.edge ? `${p.group} en el borde ${EDGE[p.edge]}` : "",
		"edge.autoHide": (p) => p.value ? `Oculto en el borde: ${p.group}` : `Acoplado: ${p.group}`,
		"edge.size": (p) => `Borde de ${p.value} píxeles`,
		"mosaic.columns": (p) => {
			const now = p.count ?? 1;
			if (p.value === "auto") return `Columnas automáticas, ahora ${num(now)}`;
			if (typeof p.value === "number" && p.value > now) return `${columns(p.value)}, ${fit(now)}`;
			return `Cuadrícula de ${columns(now)}`;
		},
		"mosaic.swap": (p) => `${p.group}, ${place(p)}`,
		"mosaic.arrange": (p) => `${counted(p.count ?? 0, "grupo", "grupos")} en cuadrícula`,
		"mosaic.split": () => "Cuadrícula cambiada a divisiones",
		"focus.nextGroup": (p) => p.dock ?? "",
		"focus.prevGroup": (p) => p.dock ?? "",
		"focus.parentDock": (p) => p.dock ?? "",
		"layout.switch": (p) => `Disposición ${p.layout}`,
		"layout.byWidth": (p) => `Disposición ${p.layout}`,
		"layout.reset": () => "Disposición restablecida",
		"layout.lock": (p) => p.value ? "Disposición bloqueada" : "Disposición desbloqueada",
		"layout.import": (p) => p.value ? `Disposición importada como ${p.value}` : "Disposición importada",
		"layout.saveAs": (p) => `Disposición guardada como ${p.value}`,
		"layout.rename": (p) => `La disposición se llama ahora ${p.value}`,
		"layout.remove": (p) => `Disposición eliminada: ${p.value}`,
		"history.undone": (p) => `Deshecho: ${p.command}`,
		"history.redone": (p) => `Rehecho: ${p.command}`,
		"restore.placed": (p) => p.group ? `Panel recuperado en ${p.group}: ${p.panel}` : `Panel recuperado: ${p.panel}`,
		"load.failed": () => "No se pudo cargar la disposición guardada; se usa la de fábrica"
	};
	const COMMANDS$1 = {
		"panel.open": "abrir panel",
		"panel.show": "mostrar panel",
		"panel.hide": "ocultar panel",
		"panel.close": "cerrar panel",
		"panel.activate": "cambiar de pestaña",
		"panel.rename": "cambiar nombre",
		"panel.pin": "fijar",
		"panel.move": "mover panel",
		"panel.removeUnknown": "quitar panel desconocido",
		"group.move": "mover grupo",
		"group.maximize": "maximizar",
		"group.focusMode": "modo enfoque",
		"group.lock": "bloquear grupo",
		"group.header": "posición de las pestañas",
		"group.singleTab": "solo la pestaña activa",
		"group.tab": "cambiar de pestaña",
		"group.nextTab": "pestaña siguiente",
		"group.prevTab": "pestaña anterior",
		"tabGroup.create": "nuevo grupo de pestañas",
		"tabGroup.update": "cambiar grupo de pestañas",
		"tabGroup.collapse": "plegar grupo de pestañas",
		"tabGroup.ungroup": "desagrupar",
		"size.grow": "cambiar tamaño",
		"size.shrink": "cambiar tamaño",
		"size.set": "cambiar tamaño",
		"size.reset": "tamaño original",
		"size.equalize": "igualar tamaños",
		"size.collapse": "plegar",
		"size.expand": "desplegar",
		"window.float": "hacer flotante",
		"window.setRect": "mover ventana",
		"window.raise": "traer ventana al frente",
		"window.dock": "acoplar ventana",
		"window.detach": "abrir en ventana aparte",
		"window.attach": "devolver ventana",
		"window.reopen": "reabrir ventanas",
		"window.screen": "mover a otra pantalla",
		"window.onTop": "siempre encima",
		"edge.dock": "acoplar a un borde",
		"edge.autoHide": "ocultar automáticamente",
		"edge.size": "tamaño del borde",
		"edge.peek": "asomar",
		"sheet.height": "altura de la hoja",
		"grid.move": "mover widget",
		"grid.resize": "cambiar tamaño del widget",
		"mosaic.columns": "columnas de la cuadrícula",
		"mosaic.swap": "mover en la cuadrícula",
		"mosaic.arrange": "ordenar en cuadrícula",
		"mosaic.split": "cambiar cuadrícula a divisiones",
		"focus.group": "ir a un grupo",
		"focus.nextGroup": "grupo siguiente",
		"focus.prevGroup": "grupo anterior",
		"focus.parentDock": "ir al dock exterior",
		"layout.switch": "cambiar disposición",
		"layout.saveAs": "guardar disposición",
		"layout.reset": "restablecer disposición",
		"layout.lock": "bloquear disposición",
		"layout.rename": "cambiar nombre de disposición",
		"layout.remove": "eliminar disposición",
		"layout.import": "importar disposición",
		"prefs.set": "preferencias",
		"history.undo": "deshacer",
		"history.redo": "rehacer"
	};
	const REJECTED = {
		locked: "La disposición está bloqueada",
		"locked-group": "El grupo está bloqueado",
		loading: "La disposición aún se está cargando",
		"invalid-target": "No puede ir ahí",
		"not-allowed": "Este panel no lo permite",
		gesture: "Hace falta un clic o una tecla",
		intercepted: "La aplicación no lo ha permitido",
		presentation: "No disponible en esta disposición"
	};
	const ZONES = {
		start: "Zona inicial",
		end: "Zona final",
		top: "Zona superior",
		bottom: "Zona inferior",
		documents: "Documentos"
	};
	const COLORS = {
		blue: "Azul",
		red: "Rojo",
		yellow: "Amarillo",
		green: "Verde",
		pink: "Rosa",
		purple: "Morado",
		cyan: "Cian",
		grey: "Gris"
	};
	const SHORTCUTS = {
		"focus.nextGroup": "Ir al grupo siguiente",
		"focus.prevGroup": "Ir al grupo anterior",
		"focus.parentDock": "Ir al dock exterior",
		"panel.move": "Mover panel…",
		"panel.pin": "Fijar pestaña",
		"panel.close": "Cerrar pestaña",
		"panel.rename": "Cambiar nombre de la pestaña",
		"window.float": "Hacer flotante",
		"window.dock": "Acoplar ventana",
		"window.detach": "Abrir en ventana aparte",
		"window.attach": "Devolver a la ventana principal",
		"edge.dock": "Acoplar a un borde…",
		"edge.autoHide": "Ocultar automáticamente",
		"sheet.height": "Altura de la hoja",
		"mosaic.columns": "Columnas de la cuadrícula…",
		"mosaic.swap": "Mover en la cuadrícula…",
		"mosaic.arrange": "Ordenar en cuadrícula",
		"panels.all": "Todos los paneles…",
		"group.maximize": "Maximizar grupo",
		"group.nextTab": "Pestaña siguiente",
		"group.prevTab": "Pestaña anterior",
		"history.undo": "Deshacer cambio de disposición",
		"history.redo": "Rehacer cambio de disposición",
		"layout.menu": "Abrir el menú Disposición",
		"layout.saveAs": "Guardar disposición como…",
		"layout.lock": "Bloquear disposición",
		"prefs.open": "Preferencias de disposición…",
		"shortcuts.help": "Ayuda de atajos"
	};
	const SHORTCUT_GROUPS = {
		groups: "Grupos",
		tabs: "Pestañas y separadores",
		windows: "Ventanas y bordes",
		layout: "Disposición",
		app: "Aplicación"
	};
	const FIXED = {
		menu: "Abrir menú",
		tabs: "Pestaña siguiente o anterior",
		resize: "Cambiar tamaño con el foco en un separador",
		collapse: "Plegar o desplegar",
		extremes: "Tamaño mínimo o máximo",
		close: "Cerrar un menú o una ventana"
	};
	const es = {
		announce: (key, p) => ANNOUNCE[key]?.(p) ?? "",
		rejected: (reason) => REJECTED[reason] ?? "",
		entryRefused: () => "Eso no se puede abrir aquí",
		commandName: (type) => COMMANDS$1[type],
		newTabGroupName: (n) => `Grupo ${n}`,
		colorName: (token) => COLORS[token] ?? token,
		loading: () => "Cargando disposición",
		groupLabel: (names, more) => more > 0 ? `${names.join(", ")} y ${more} más` : names.join(", "),
		emptyGroupLabel: (documents) => documents ? "Zona de documentos vacía" : "Grupo vacío",
		pinnedLabel: () => "Fijadas",
		zoneName: (zone) => ZONES[zone] ?? zone,
		tabGroupToggle: (name, count) => `${name}, ${counted(count, "pestaña", "pestañas")}`,
		modified: () => "con cambios",
		more: (count) => `${num(count)} más`,
		searchPanels: () => "Buscar pestañas",
		groupMenu: () => "Menú del grupo",
		tabMenu: (panel) => `Menú de ${panel}`,
		separatorLabel: (start, end) => `Cambiar tamaño de ${start} y ${end}`,
		separatorMenu: (start, end) => `Opciones de tamaño de ${start} y ${end}`,
		separatorValue: (start, percent) => `${start} ${percent}`,
		closeTab: (panel) => `Cerrar ${panel}`,
		renameField: (panel) => `Nuevo nombre de ${panel}`,
		menu: {
			activate: () => "Mostrar",
			close: () => "Cerrar",
			hide: () => "Ocultar",
			rename: () => "Cambiar nombre…",
			pin: () => "Fijar",
			unpin: () => "Dejar de fijar",
			move: () => "Mover…",
			toGroup: () => "Al grupo",
			beside: () => "Al lado",
			zone: (name) => `A ${name}`,
			side: (d) => SIDE[d],
			maximize: () => "Maximizar grupo",
			restore: () => "Restaurar grupo",
			focusMode: () => "Modo enfoque",
			header: () => "Posición de las pestañas",
			headerAt: (p, d) => p === "none" ? "Sin pestañas" : d === "above" ? "Arriba" : d === "below" ? "Abajo" : d === "left" ? "Izquierda" : "Derecha",
			lockGroup: () => "Bloquear grupo",
			unlockGroup: () => "Desbloquear grupo",
			openPanel: () => "Abrir panel",
			unavailable: (panel) => `${panel} (no disponible)`,
			removeUnknown: (panel) => `Quitar ${panel}`,
			resetSize: () => "Tamaño original",
			equalize: () => "Igualar tamaños",
			grow: (panel) => `Agrandar ${panel}`,
			shrink: (panel) => `Reducir ${panel}`,
			singleTab: () => "Mostrar solo la pestaña activa",
			inGroup: () => "En este grupo",
			before: (panel) => `Antes de ${panel}`,
			beforeAt: (panel, position) => `Antes de ${panel}, pestaña ${num(position)}`,
			atEnd: () => "Al final",
			openHere: () => "Abrir aquí",
			collapse: () => "Plegar",
			expand: () => "Desplegar",
			undo: () => "Deshacer cambio de disposición",
			redo: () => "Rehacer cambio de disposición",
			ungroup: () => "Desagrupar",
			collapseTabGroup: () => "Plegar grupo",
			expandTabGroup: () => "Desplegar grupo",
			newTabGroup: () => "Añadir a un grupo de pestañas nuevo",
			renameTabGroup: () => "Cambiar nombre del grupo…",
			color: () => "Color"
		},
		empty: {
			title: () => "Aquí no hay paneles",
			open: () => "Abrir panel…"
		},
		window: {
			region: () => "Ventana flotante",
			handle: (name) => `Mover la ventana de ${name}`,
			handleKeys: () => "Las flechas la mueven, Mayús con flechas cambia su tamaño, Intro elige una posición",
			dock: (name) => `Acoplar ${name}`,
			maximize: (name) => `Maximizar ${name}`,
			restore: (name) => `Restaurar ${name}`,
			menu: (name) => `Menú de la ventana de ${name}`,
			close: (name) => `Cerrar la ventana de ${name}`,
			resize: (name) => `Cambiar tamaño de la ventana de ${name}`,
			float: () => "Hacer flotante",
			floating: () => "Ventana flotante",
			position: () => "Posición",
			size: () => "Tamaño",
			smaller: () => "Más pequeña",
			larger: () => "Más grande",
			defaultSize: () => "Tamaño original",
			dockItem: () => "Acoplar",
			dockTo: () => "Acoplar en",
			closeWindow: () => "Cerrar ventana",
			place: (block, inline) => {
				if (block === "middle" && inline === "center") return "Centro";
				const b = block === "top" ? "Arriba" : block === "bottom" ? "Abajo" : "";
				const i = inline === "left" ? "izquierda" : inline === "right" ? "derecha" : "";
				if (b && i) return `${b} a la ${i}`;
				return b || (inline === "left" ? "Izquierda" : "Derecha");
			},
			inWindow: (group) => `${group}, en una ventana flotante`,
			aligned: (other) => other === null ? "Alineada con el dock" : `Alineada con ${other}`,
			atEdge: () => "En el borde del dock",
			moved: (name, aligned) => {
				const names = aligned.map((a) => a === null ? "el dock" : a);
				return names.length ? `Ventana de ${name} movida, alineada con ${list(names)}` : `Ventana de ${name} movida`;
			},
			placed: (name, where) => `Ventana de ${name}: ${where}`,
			sized: (name, width, height) => `Ventana de ${name}: ${width} por ${height} píxeles`
		},
		separate: {
			region: () => "Ventana aparte",
			title: (name, page) => page ? `${name} — ${page}` : name,
			back: () => "Volver a la ventana principal",
			target: () => "Ventana aparte",
			openInNew: () => "Abrir en ventana aparte",
			moveToScreen: () => "Mover a la pantalla",
			screen: (label, index, main) => `${label || `Pantalla ${index}`}${main ? " (principal)" : ""}`,
			onTop: () => "Siempre encima",
			inWindow: (group) => `${group}, en una ventana aparte`,
			notAvailable: () => "No disponible en este navegador",
			notAllowed: () => "El navegador no lo permite",
			oneScreen: () => "Solo hay una pantalla",
			otherOnTop: () => "Ya hay otra ventana siempre encima",
			whileOnTop: () => "No se puede mientras está siempre encima",
			reopen: (count) => count === 1 ? "Reabrir 1 ventana" : `Reabrir ${num(count)} ventanas`,
			reopenOffer: (count) => count === 1 ? "Se cerró 1 ventana aparte; se puede reabrir" : `Se cerraron ${num(count)} ventanas aparte; se pueden reabrir`,
			dismiss: () => "Descartar",
			blocked: () => "El navegador ha bloqueado la ventana nueva",
			notOnTop: (name) => `${name} se ha abierto en una ventana normal, no siempre encima`,
			floatedInMain: (name) => `${name}, en una ventana flotante de la principal`,
			movedToMain: (name) => `${name}, ahora en la ventana principal`,
			movedToWindow: (name) => `${name}, ahora en una ventana aparte`
		},
		failure: {
			title: (panel) => `No se pudo abrir ${panel}`,
			detail: (error) => error,
			missing: (type) => `No hay componente para los paneles de tipo «${type}»`,
			retry: () => "Reintentar",
			close: () => "Cerrar"
		},
		edge: {
			region: (dir) => `Borde ${EDGE[dir]}`,
			section: () => "Borde",
			dockTo: (dir) => `Acoplar al borde ${EDGE[dir]}`,
			hideIn: (dir) => `Ocultar en el borde ${EDGE[dir]}`,
			hideInEdge: () => "Ocultar en el borde",
			keep: (name) => `Dejar ${name} a la vista`,
			hide: (name) => `Ocultar ${name}`,
			separator: (dir) => `Tamaño del borde ${EDGE[dir]}`,
			pixels: (n, lang) => `${new Intl.NumberFormat(lang).format(n)} píxeles`,
			larger: () => "Más grande",
			smaller: () => "Más pequeño",
			inMainEdge: (name, dir) => `${name} en el borde ${EDGE[dir]} de la ventana principal`
		},
		sheet: {
			heightName: (h) => HEIGHT[h],
			handle: (h) => `Altura de la hoja: ${HEIGHT[h].toLowerCase()}`,
			close: (name) => `Cerrar ${name}`,
			opened: (name, h) => `Hoja de ${name}, altura ${HEIGHT[h].toLowerCase()}`,
			closed: (name) => `Hoja de ${name} cerrada`,
			target: () => "Hoja nueva",
			inSheet: (group) => `${group}, en una hoja`
		},
		mobile: {
			more: (count) => `Más (${num(count)})`,
			allPanels: () => "Todos los paneles",
			recent: () => "Recientes",
			hidden: () => "Ocultos",
			inSheet: () => "En una hoja",
			layoutName: () => "Móvil"
		},
		board: {
			handle: (name) => `Mover ${name}`,
			position: (col, row, cols, rows) => `columna ${num(col)}, fila ${num(row)}, ${num(cols)} por ${num(rows)}`,
			placed: (name, position) => `${name}, ${position}`,
			movedDown: (names) => `${names.length === 1 ? "Baja" : "Bajan"} ${list(names)}`,
			moving: (name) => `Moviendo ${name}: las flechas lo mueven, Mayús con flechas cambia su tamaño, Escape lo devuelve a su sitio`,
			back: (name) => `${name}, de vuelta en su sitio`,
			atEdge: (name, dir) => `${name} está en el borde ${EDGE[dir]}`,
			atLimit: (name) => `${name} no puede cambiar de tamaño en esa dirección`,
			moveTo: (dir) => `Mover ${TOWARDS[dir]}`,
			wider: () => "Más ancho",
			narrower: () => "Más estrecho",
			taller: () => "Más alto",
			shorter: () => "Más bajo",
			remove: () => "Quitar del tablero",
			openPanel: () => "Abrir panel en el tablero…",
			target: () => "Al tablero",
			inBoard: (name) => `${name}, en el tablero`,
			noTabs: () => "Un widget no tiene pestañas",
			helpTitle: () => "Tablero",
			helpMove: () => "Mover un widget: pulsa su asa y usa las flechas",
			helpResize: () => "Cambiar su tamaño: Mayús y flechas",
			helpBack: () => "Devolverlo a su sitio: Escape"
		},
		mosaic: {
			name: (names, more) => `Cuadrícula con ${more > 0 ? `${names.join(", ")} y ${num(more)} más` : list(names)}`,
			separator: (t, n, before, after) => `Cambiar tamaño de ${track(t, n)}, ${before}, y ${track(t, n + 1)}, ${after}`,
			separatorMenu: (t, n) => `Opciones de tamaño de ${track(t, n)} y ${track(t, n + 1)}`,
			value: (t, n, percent) => `${TRACK[t]} ${num(n)} ${percent}`,
			grow: (t, n) => `Agrandar ${track(t, n)}`,
			shrink: (t, n) => `Reducir ${track(t, n)}`,
			equalize: (t) => t === "column" ? "Igualar columnas" : "Igualar filas",
			section: () => "Cuadrícula",
			columns: () => "Columnas",
			automatic: () => "Automáticas",
			count: (n, now) => now < n ? `${columns(n)}, ${fit(now)}` : columns(n),
			moveTo: (dir) => `Mover ${TOWARDS[dir]}`,
			arrange: () => "Ordenar en cuadrícula",
			split: () => "Cambiar cuadrícula a divisiones",
			atEdge: (name, dir) => `${name} no tiene ningún grupo ${TOWARDS[dir]}`,
			target: (name) => name === null ? "En la cuadrícula" : `En: ${name}`
		},
		nested: {
			label: (host) => `Dentro de ${host}`,
			region: (host) => `Disposición de ${host}`,
			inside: (host, level) => level > 1 ? `dentro de ${host}, nivel ${num(level)}` : `dentro de ${host}`,
			main: () => "en el dock principal",
			target: (name, hosts) => [name, ...hosts.map((h) => `dentro de ${h}`)].join(", "),
			targetInMain: (name) => `${name}, en el dock principal`,
			nextToAll: (hosts) => `${insideAll(hosts)}, al lado de todo`,
			whole: (hosts) => insideAll(hosts),
			outer: () => "Ir al dock exterior",
			cannotClose: (panel) => `${panel}, en su interior, no se puede cerrar`
		},
		layouts: {
			button: () => "Disposición",
			locked: () => "Bloqueada",
			factory: () => "De fábrica",
			mine: () => "Mis disposiciones",
			widthNote: () => "Se aplica con este ancho de ventana",
			saveAs: () => "Guardar como…",
			manage: () => "Mis disposiciones…",
			lock: () => "Bloquear disposición",
			reset: () => "Restablecer disposición",
			undo: () => "Deshacer cambio de disposición",
			redo: () => "Rehacer cambio de disposición",
			export: () => "Exportar a un archivo…",
			import: () => "Importar de un archivo…",
			preferences: () => "Preferencias…",
			shortcuts: () => "Atajos de teclado…",
			lockedNote: () => "La disposición está bloqueada. Desbloquéala en el menú Disposición.",
			close: (title) => `Cerrar ${title}`,
			cancel: () => "Cancelar",
			save: () => "Guardar",
			done: () => "Listo",
			saveAsTitle: () => "Guardar disposición como",
			name: () => "Nombre",
			emptyName: () => "Escribe un nombre",
			exists: (name) => `Ya hay una disposición llamada ${name}.`,
			replace: () => "Reemplazarla",
			factoryName: (name) => `Hay una disposición de fábrica llamada ${name}. Elige otro nombre.`,
			manageTitle: () => "Mis disposiciones",
			inUse: () => "en uso",
			rename: () => "Cambiar nombre",
			renameLabel: (name) => `Cambiar nombre de ${name}`,
			newName: (name) => `Nuevo nombre de ${name}`,
			remove: () => "Eliminar",
			removeLabel: (name) => `Eliminar ${name}`,
			removeConfirm: (name) => `¿Eliminar ${name}?`,
			cannotUndo: () => "No se puede deshacer.",
			none: () => "Aún no tienes disposiciones propias. Usa Guardar como… para crear una.",
			imported: () => "Disposición importada",
			loadFailed: () => "No se pudo abrir tu disposición guardada, así que se muestra la de fábrica. La guardada se conserva.",
			notSaving: () => "Los cambios no se están guardando.",
			exportBackup: () => "Exportar la disposición guardada…",
			dismiss: () => "Descartar",
			importFailed: (reason) => reason === "newer" ? "Esta disposición se hizo con una versión más nueva" : reason === "presentation" ? "Esta disposición usa una presentación que esta aplicación no tiene" : "Este archivo no es una disposición"
		},
		prefs: {
			title: () => "Preferencias de disposición",
			panels: () => "Paneles",
			peek: () => "Mostrar los paneles de los bordes al pasar el ratón",
			delay: () => "Retardo",
			delayLabel: () => "Retardo en segundos",
			seconds: () => "s",
			dim: () => "Atenuar los grupos sin foco",
			overflow: () => "Cuando no caben las pestañas",
			overflowMenu: () => "Menú «Más»",
			overflowWrap: () => "Varias filas",
			overflowScroll: () => "Desplazamiento",
			pinned: () => "Pestañas fijadas",
			pinnedRow: () => "En su propia fila",
			pinnedInline: () => "En la misma fila",
			resizing: () => "Cambio de tamaño",
			resizeLive: () => "En vivo, al arrastrar",
			resizeRelease: () => "Al soltar",
			closedWindow: () => "Al cerrar una ventana aparte",
			closedFloat: () => "Flotar en la página",
			closedPlace: () => "Volver a su sitio",
			reset: () => "Restablecer preferencias"
		},
		shortcuts: {
			title: () => "Atajos de teclado",
			helpTitle: () => "Ayuda de atajos",
			edit: () => "Editar atajos…",
			find: () => "Buscar orden",
			count: (n) => counted(n, "orden", "órdenes"),
			command: () => "Orden",
			shortcut: () => "Atajo",
			actions: () => "Acciones",
			change: () => "Cambiar",
			changeLabel: (command) => `Cambiar el atajo de ${command}`,
			moreLabel: (command) => `Más opciones de ${command}`,
			remove: () => "Quitar",
			resetOne: () => "Restablecer",
			secondKey: () => "Añadir segunda tecla",
			alwaysOn: () => "Siempre activo",
			notSet: () => "Sin asignar",
			press: () => "Pulsa las teclas…",
			pressSecond: (first) => `${first}, y después…`,
			problem: (p) => p === "reserved" ? "Reservado por el navegador. Prueba otro." : p === "single-character" ? "Una sola tecla escribe texto. Añade Ctrl, Alt o Mayús." : p === "editor" ? "Se usa para editar texto. Prueba otro." : "Esta tecla no puede ser un atajo. Prueba otra.",
			usedBy: (command) => `Ya lo usa ${command}.`,
			useFor: (command) => `Usar para ${command}`,
			startsWith: (command) => `Empieza como el atajo de ${command}.`,
			useAnyway: () => "Usar de todos modos",
			resetAll: () => "Restablecer todos",
			name: (id) => {
				const tab = /^group\.tab\.(\d)$/.exec(id);
				return tab ? `Ir a la pestaña ${tab[1]}` : SHORTCUTS[id] ?? "";
			},
			group: (g) => SHORTCUT_GROUPS[g] ?? g,
			fixed: (id) => FIXED[id] ?? "",
			arrows: () => "Flechas"
		},
		removeUnavailable: (count) => `Quitar ${counted(count, "panel no disponible", "paneles no disponibles")}`,
		unknownPanel: () => "Panel desconocido",
		percent: (value, lang) => new Intl.NumberFormat(lang, {
			style: "percent",
			maximumFractionDigits: 0
		}).format(value),
		keyNames: {
			Ctrl: "Ctrl",
			Alt: "Alt",
			Shift: "Mayús",
			Meta: "Meta",
			PageUp: "Re Pág",
			PageDown: "Av Pág",
			ArrowUp: "↑",
			ArrowDown: "↓",
			ArrowLeft: "←",
			ArrowRight: "→",
			Delete: "Supr",
			Escape: "Esc",
			Enter: "Intro",
			Space: "Espacio",
			ContextMenu: "Menú",
			Home: "Inicio",
			End: "Fin"
		}
	};
	exports.ALWAYS_ACTIVE = ALWAYS_ACTIVE;
	exports.COMMANDS = COMMANDS;
	exports.DEFAULT_MIN_COLUMN = DEFAULT_MIN_COLUMN;
	exports.DEFAULT_ROW_HEIGHT = DEFAULT_ROW_HEIGHT;
	exports.DEFAULT_SHORTCUTS = DEFAULT_SHORTCUTS;
	exports.DEFAULT_WIDTHS = DEFAULT_WIDTHS;
	exports.EDGE_SIDES = EDGE_SIDES;
	exports.Emitter = Emitter;
	exports.FACTORY_NAME = FACTORY_NAME;
	exports.FIT_MIN_ROWS = FIT_MIN_ROWS;
	exports.FORMAT = FORMAT;
	exports.LIBRARY_PREFS = LIBRARY_PREFS;
	exports.MOBILE_LAYOUT = MOBILE_LAYOUT;
	exports.NAME_TAKEN = NAME_TAKEN;
	exports.activeLayout = activeLayout;
	exports.admits = admits;
	exports.allows = allows;
	exports.ancestors = ancestors;
	exports.applyCommand = applyCommand;
	exports.baseAdmits = baseAdmits;
	exports.baseShortcuts = baseShortcuts;
	exports.boardPresentation = boardPresentation;
	exports.boardSize = boardSize;
	exports.build = build;
	exports.buildLayout = buildLayout;
	exports.builtinRenderers = builtinRenderers;
	exports.canRedo = canRedo;
	exports.canUndo = canUndo;
	exports.checkDocument = checkDocument;
	exports.checkLayout = checkLayout;
	exports.checkTarget = checkTarget;
	exports.chordProblems = chordProblems;
	exports.chordText = chordText;
	exports.cleanup = cleanup;
	exports.cmd = cmd;
	exports.columnCount = columnCount;
	exports.conflicts = conflicts;
	exports.constraintOf = constraintOf;
	exports.coverOf = coverOf;
	exports.createDock = createDock;
	exports.defineDockElement = defineDockElement;
	exports.directionOf = directionOf;
	exports.distribute = distribute;
	exports.dockRoot = dockRoot;
	exports.edgeDirection = edgeDirection;
	exports.effectivePrefs = effectivePrefs;
	exports.effectiveShortcuts = effectiveShortcuts;
	exports.emptyHistory = emptyHistory;
	exports.en = en;
	exports.es = es;
	exports.eventChord = eventChord;
	exports.exportLayout = exportLayout;
	exports.exportPanels = exportPanels;
	exports.factoryDocument = factoryDocument;
	exports.firstFree = firstFree;
	exports.fitCells = fitCells;
	exports.fixRules = fixRules;
	exports.fixedPresentation = fixedPresentation;
	exports.foldedAt = foldedAt;
	exports.foldedChild = foldedChild;
	exports.foldedIn = foldedIn;
	exports.foldedTile = foldedTile;
	exports.freeName = freeName;
	exports.freePresentation = freePresentation;
	exports.groupOf = groupOf;
	exports.hiddenWidgets = hiddenWidgets;
	exports.holderOf = holderOf;
	exports.hostAbove = hostAbove;
	exports.hostChain = hostChain;
	exports.importLayouts = importLayouts;
	exports.indexedDbStorage = indexedDbStorage;
	exports.isCovered = isCovered;
	exports.isFolded = isFolded;
	exports.isKnown = isKnown;
	exports.isPassage = isPassage;
	exports.layoutName = layoutName;
	exports.levelOf = levelOf;
	exports.loadDocument = loadDocument;
	exports.mainRoot = mainRoot;
	exports.materializeSizes = materializeSizes;
	exports.maximizedIn = maximizedIn;
	exports.mergeDocuments = mergeDocuments;
	exports.mergeExternal = mergeExternal;
	exports.migrateDocument = migrateDocument;
	exports.migrateState = migrateState;
	exports.mobilePresentation = mobilePresentation;
	exports.mosaicNow = mosaicNow;
	exports.mountDock = mountDock;
	exports.mounted = mounted;
	exports.nameOwner = nameOwner;
	exports.neighbor = neighbor;
	exports.nestedRoot = nestedRoot;
	exports.nextTile = nextTile;
	exports.onMounted = onMounted;
	exports.onScreen = onScreen;
	exports.outerRoot = outerRoot;
	exports.overlaps = overlaps;
	exports.ownTile = ownTile;
	exports.pairCells = pairCells;
	exports.panelIndex = panelIndex;
	exports.panelNode = panelNode;
	exports.panelsInside = panelsInside;
	exports.parseChord = parseChord;
	exports.parseSequence = parseSequence;
	exports.placeFits = placeFits;
	exports.platformOf = platformOf;
	exports.prefsDiff = prefsDiff;
	exports.readingIndices = readingIndices;
	exports.readingOrder = readingOrder;
	exports.rebase = rebase;
	exports.record = record;
	exports.redo = redo;
	exports.resizeChild = resizeChild;
	exports.resolveSequence = resolveSequence;
	exports.resolveSizes = resolveSizes;
	exports.restorePanels = restorePanels;
	exports.rootOf = rootOf;
	exports.rootsOf = rootsOf;
	exports.seal = seal;
	exports.shownGroups = shownGroups;
	exports.snapshotOf = snapshotOf;
	exports.tabGroups = tabGroups;
	exports.tagsShare = tagsShare;
	exports.targets = targets;
	exports.textOf = textOf;
	exports.tilesOf = tilesOf;
	exports.typeVersion = typeVersion;
	exports.undo = undo;
	exports.viewMosaic = viewMosaic;
	exports.visiblePanels = visiblePanels;
	exports.widgetSize = widgetSize;
	exports.widthClassOf = widthClassOf;
	exports.zonesPresentation = zonesPresentation;
	return exports;
})({});
