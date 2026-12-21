// SPDX-License-Identifier: GPL-3.0-or-later
declare module '*.svelte' {
  import type { Component } from 'svelte';
  const component: Component<any, any, any>;
  export default component;
}
declare module '*/props.svelte.js' {
  export function live<T extends object>(first: T): T;
}
