import { createContext, createSignal, flush, Show, useContext } from 'solid-js';
import { Portal, render } from '@solidjs/web';

const Ctx = createContext(() => '-');

function Panel() {
  const [cuenta, setCuenta] = createSignal(0);
  const [texto, setTexto] = createSignal('');
  const contexto = useContext(Ctx);
  return (
    <div>
      <button data-prueba="sumar" onClick={() => setCuenta((c) => c + 1)}>Sumar</button>
      <span data-prueba="cuenta">{cuenta()}</span>
      <input data-prueba="texto" value={texto()} onInput={(e) => setTexto(e.currentTarget.value)} />
      <span data-prueba="eco">{texto()}</span>
      <span data-prueba="contexto">{contexto()}</span>
    </div>
  );
}

export function montarApp(nodo) {
  const [host, setHost] = createSignal(null);
  const [contexto, setContexto] = createSignal('uno');
  render(() => (
    <Ctx value={contexto}>
      <i>app</i>
      <Show when={host()} keyed>{(h) => <Portal mount={typeof h === 'function' ? h() : h}><Panel /></Portal>}</Show>
    </Ctx>
  ), nodo);
  return {
    poner(d) {
      if ('host' in d) setHost(() => d.host);
      if ('contexto' in d) setContexto(d.contexto);
      flush();
    },
  };
}
