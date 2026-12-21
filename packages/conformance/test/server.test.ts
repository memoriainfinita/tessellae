// SPDX-License-Identifier: GPL-3.0-or-later
// Each package imported and painted in a Node process of its own: it must end by itself, with nothing left open.
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

const run = promisify(execFile);

for (const name of ['dom', 'element', 'react', 'preact', 'vue', 'solid', 'solid-1', 'svelte', 'angular']) {
  it(`${name} on a server`, async () => {
    const cwd = fileURLToPath(new URL(`../../${name}/`, import.meta.url));
    // Killed after the timeout, and then it fails: the process did not end.
    const { stdout, stderr } = await run(process.execPath, ['--conditions=tessellae-source', 'test/server.ts'], { cwd, timeout: 50000 });
    expect(stderr).toBe('');
    expect(stdout).toContain('server ok');
  });
}
