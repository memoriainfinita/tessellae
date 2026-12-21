// Built twice: Preact 11 and Preact 10 (alias in construir.mjs).
import { createContext, h, render } from 'preact';
import { useContext, useState } from 'preact/hooks';
import { createPortal, useSyncExternalStore } from 'preact/compat';
import { almacen } from './almacen.js';

const Ctx = createContext('-');

function Panel() {
  const [cuenta, setCuenta] = useState(0);
  const [texto, setTexto] = useState('');
  return h('div', null,
    h('button', { 'data-prueba': 'sumar', onClick: () => setCuenta((c) => c + 1) }, 'Sumar'),
    h('span', { 'data-prueba': 'cuenta' }, cuenta),
    h('input', { 'data-prueba': 'texto', value: texto, onInput: (e) => setTexto(e.currentTarget.value) }),
    h('span', { 'data-prueba': 'eco' }, texto),
    h('span', { 'data-prueba': 'contexto' }, useContext(Ctx)));
}

export function montarApp(nodo) {
  const s = almacen();
  function App() {
    const { host, contexto } = useSyncExternalStore(s.suscribir, s.leer);
    return h(Ctx.Provider, { value: contexto }, h('i', null, 'app'), host && createPortal(h(Panel), host));
  }
  render(h(App), nodo);
  return { poner: s.poner };
}
