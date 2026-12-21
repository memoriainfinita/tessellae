// One app root, the panel as a portal into the host the dock gives.
import { createContext, createElement as h, useContext, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal, flushSync } from 'react-dom';
import { almacen } from './almacen.js';

const Ctx = createContext('-');

function Panel() {
  const [cuenta, setCuenta] = useState(0);
  const [texto, setTexto] = useState('');
  return h('div', null,
    h('button', { 'data-prueba': 'sumar', onClick: () => setCuenta((c) => c + 1) }, 'Sumar'),
    h('span', { 'data-prueba': 'cuenta' }, cuenta),
    h('input', { 'data-prueba': 'texto', value: texto, onChange: (e) => setTexto(e.currentTarget.value) }),
    h('span', { 'data-prueba': 'eco' }, texto),
    h('span', { 'data-prueba': 'contexto' }, useContext(Ctx)));
}

export function montarApp(nodo) {
  const s = almacen();
  function App() {
    const { host, contexto } = useSyncExternalStore(s.suscribir, s.leer);
    return h(Ctx.Provider, { value: contexto }, h('i', null, 'app'), host && createPortal(h(Panel), host));
  }
  createRoot(nodo).render(h(App));
  return { poner: (d) => flushSync(() => s.poner(d)) };
}
