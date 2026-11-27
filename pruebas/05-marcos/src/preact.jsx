import { render } from 'preact';
import { useState } from 'preact/hooks';

function Panel() {
  const [cuenta, setCuenta] = useState(0);
  const [texto, setTexto] = useState('');
  return (
    <div>
      <button data-prueba="sumar" onClick={() => setCuenta((c) => c + 1)}>Sumar</button>
      <span data-prueba="cuenta">{cuenta}</span>
      <input data-prueba="texto" value={texto} onInput={(e) => setTexto(e.currentTarget.value)} />
      <span data-prueba="eco">{texto}</span>
    </div>
  );
}

export function montar(host) {
  render(<Panel />, host);
  return { desmontar: () => render(null, host) };
}
