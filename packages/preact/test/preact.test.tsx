// SPDX-License-Identifier: GPL-3.0-or-later
import { battery } from '@tessellae/conformance';
import pkg from 'preact/package.json' with { type: 'json' };
import { expect, it } from 'vitest';
import { fixture } from './fixture.tsx';

battery(fixture(false));

it('Preact runs with the version it says', () => {
  const lowest = (import.meta as { env?: { LOWEST?: unknown } }).env?.LOWEST;
  expect(pkg.version.split('.')[0]).toBe(lowest ? '10' : '11');
});
