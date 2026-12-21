// SPDX-License-Identifier: GPL-3.0-or-later
/** The app's props as reactive state. The dock in it is not wrapped in a proxy. */
export function live(first) {
  const at = $state({ ...first });
  return at;
}
