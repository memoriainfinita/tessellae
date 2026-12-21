// SPDX-License-Identifier: GPL-3.0-or-later
import type { Dock } from '@tessellae/core';
import { createApp } from 'vue';
import App from './App.vue';

export function start(node: HTMLElement, dock: Dock): void {
  createApp(App, { dock }).mount(node);
}
