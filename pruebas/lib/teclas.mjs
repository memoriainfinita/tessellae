// Keeps one teclas.ps1 alive and sends it one command at a time.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export async function abrirTeclas(titulo) {
  const script = fileURLToPath(new URL('./teclas.ps1', import.meta.url));
  const ps = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Titulo', titulo], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const lineas = createInterface({ input: ps.stdout })[Symbol.asyncIterator]();
  const leer = async () => {
    let reloj;
    const tope = new Promise((_, no) => {
      reloj = setTimeout(() => no(new Error('teclas.ps1 no responde en 15 s')), 15000);
    });
    try {
      const { value, done } = await Promise.race([lineas.next(), tope]);
      if (done) throw new Error('teclas.ps1 se ha cerrado');
      return value.trim();
    } finally {
      clearTimeout(reloj);
    }
  };
  const cerrar = () => {
    ps.stdin.end();
    ps.kill();
  };
  try {
    const r = await leer();
    if (r !== 'lista') throw new Error(`teclas.ps1 respondió «${r}»`);
  } catch (err) {
    cerrar();
    throw err;
  }
  return {
    orden: (o) => {
      ps.stdin.write(o + '\n');
      return leer();
    },
    cerrar,
  };
}
