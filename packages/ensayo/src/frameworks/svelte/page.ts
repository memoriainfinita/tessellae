// SPDX-License-Identifier: GPL-3.0-or-later
import type { Dock } from '@tessellae/core';
import { mount } from 'svelte';
import App from './App.svelte';

export function start(node: HTMLElement, dock: Dock): void {
  mount(App, { target: node, props: { dock } });
}
