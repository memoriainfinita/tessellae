// Launches the three Playwright engines silently and records their versions.
import { chromium, firefox, webkit } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const ENGINES = {
  // System Chrome: Playwright 1.63's own Chromium build is not downloaded on this machine.
  chromium: () =>
    chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] }),
  firefox: () =>
    firefox.launch({
      firefoxUserPrefs: {
        'media.volume_scale': '0.0',
        'media.autoplay.default': 0,
        'media.autoplay.blocking_policy': 0,
      },
    }),
  // WebKit on Windows is not Safari: every result is labelled as such.
  webkit: () => webkit.launch(),
};

/** Runs fn(page, info) once per engine; returns { engine: { version, result | error } }. */
export async function forEachEngine(fn, only = Object.keys(ENGINES)) {
  const out = {};
  for (const name of only) {
    const browser = await ENGINES[name]();
    const version = browser.version();
    try {
      const context = await browser.newContext();
      const page = await context.newPage();
      const result = await fn(page, { name, version, context, browser });
      out[name] = { version, result };
    } catch (err) {
      out[name] = { version, error: String(err?.stack ?? err) };
    } finally {
      await browser.close();
    }
  }
  return out;
}

const RESULTS = new URL('../resultados/', import.meta.url);

/** Writes the raw results of one test to pruebas/resultados/<id>.json. */
export async function saveResults(id, data) {
  await mkdir(RESULTS, { recursive: true });
  const file = new URL(`${id}.json`, RESULTS);
  const payload = { id, date: new Date().toISOString(), ...data };
  await writeFile(file, JSON.stringify(payload, null, 2) + '\n');
  return fileURLToPath(file);
}
