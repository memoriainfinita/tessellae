// SPDX-License-Identifier: GPL-3.0-or-later
/** The gallery, in its order (`docs/diseno-demo.md`, 4). */
import type { Example } from '../example.ts';
import { board, grid } from './board.ts';
import { editor } from './editor.ts';
import { frameworks } from './frameworks/index.ts';
import { keyboard } from './keyboard.ts';
import { layouts } from './layouts.ts';
import { live } from './live.ts';
import { entry, rtl, theme } from './more.ts';
import { nested } from './nested.ts';
import { phone } from './phone.ts';

export const EXAMPLES: readonly Example[] = [editor, live, board, grid, nested, phone, keyboard, layouts, rtl, frameworks, entry, theme];
