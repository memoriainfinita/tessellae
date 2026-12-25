// SPDX-License-Identifier: GPL-3.0-or-later
// Everything public of the core, the DOM layer and the custom element, in one file
// for pages without a build step (docs/guias/no-build.md).
export * from '@tessellae/core';
export * from '@tessellae/dom';
export * from '@tessellae/element';
// The Spanish catalog too: a single file cannot leave out what a page does not use.
export { es } from '@tessellae/dom/messages/es';
