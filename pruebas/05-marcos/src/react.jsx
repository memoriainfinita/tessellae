import { useState } from 'react';
import { createRoot } from 'react-dom/client';

function Panel() {
  const [cuenta, setCuenta] = useState(0);
  const [texto, setTexto] = useState('');
  return (
    <div>
      <button data-prueba="sumar" onClick={() => setCuenta((c) => c + 1)}>Sumar</button>
      <span data-prueba="cuenta">{cuenta}</span>
      <input data-prueba="texto" value={texto} onInput={(e) => setTexto(e.currentTarget.value)} onChange={() => {}} />
      <span data-prueba="eco">{texto}</span>
    </div>
  );
}

export function montar(host) {
  const root = createRoot(host);
  root.render(<Panel />);
  return { desmontar: () => root.unmount() };
}
