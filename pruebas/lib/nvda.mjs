// Portable NVDA, silent. Started with a guard: if the log does not show the silence
// synth within 20 s, or shows any other synth, NVDA is shut down at once.
import { spawn, spawnSync } from 'node:child_process';
import { chromium, firefox } from 'playwright';
import { readFile } from 'node:fs/promises';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

export async function arrancarNvda(dir, log) {
  const exe = join(dir, 'nvda.exe');
  if (!existsSync(exe)) throw new Error(`no existe ${exe}`);
  if (existsSync(log)) unlinkSync(log);
  spawn(exe, ['--minimal', '-f', log], { detached: true, stdio: 'ignore' }).unref();
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) {
    await new Promise((r) => setTimeout(r, 250));
    const txt = existsSync(log) ? await readFile(log, 'utf8') : '';
    const m = txt.match(/Loaded synthDriver (\w+)/);
    if (m) {
      if (m[1] === 'silence') return;
      pararNvda(dir);
      throw new Error(`NVDA cargó el sintetizador ${m[1]}; cerrado`);
    }
  }
  pararNvda(dir);
  throw new Error('NVDA no confirmó el sintetizador silence en 20 s; cerrado');
}

// Visible browser, muted, with its accessibility tree on for NVDA.
export function lanzarNavegador(motor = 'firefox') {
  if (motor === 'chrome') {
    return chromium.launch({ channel: 'chrome', headless: false, args: ['--mute-audio', '--force-renderer-accessibility'] });
  }
  return firefox.launch({
    headless: false,
    firefoxUserPrefs: { 'media.volume_scale': '0.0', 'accessibility.force_disabled': 0 },
  });
}

export function pararNvda(dir) {
  spawnSync(join(dir, 'nvda.exe'), ['-q'], { timeout: 15000 });
}

// "IO - speech.speech.speak (04:55:01.123) - MainThread (1234):\nSpeaking [...]"
export async function leerHabla(log) {
  const txt = await readFile(log, 'utf8');
  const out = [];
  const re = /^IO - speech\.speech\.speak \((\d\d):(\d\d):(\d\d)\.(\d\d\d)\)[^\n]*\n(Speaking [^\n]*)/gm;
  for (const m of txt.matchAll(re)) {
    const ms = ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4];
    out.push({ ms, texto: m[5] });
  }
  return out;
}

export function msDelDia(d = new Date()) {
  return ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * 1000 + d.getMilliseconds();
}
