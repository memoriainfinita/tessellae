import { createSignal } from 'solid-js';
import { render } from '@solidjs/web';

function Panel() {
  const [cuenta, setCuenta] = createSignal(0);
  const [texto, setTexto] = createSignal('');
  return (
    <div>
      <button data-prueba="sumar" onClick={() => setCuenta((c) => c + 1)}>Sumar</button>
      <span data-prueba="cuenta">{cuenta()}</span>
      <input data-prueba="texto" value={texto()} onInput={(e) => setTexto(e.currentTarget.value)} />
      <span data-prueba="eco">{texto()}</span>
    </div>
  );
}

export function montar(host) {
  const dispose = render(() => <Panel />, host);
  return { desmontar: dispose };
}
