// Solid 1 without its compiler: what compiled JSX does, written by hand
// (a delegated click is `$$click` on the node plus `delegateEvents`).
import { createComponent, createContext, createRenderEffect, createSignal, Show, useContext } from 'solid-js';
import { delegateEvents, DelegatedEvents, Portal, render } from 'solid-js/web';

const Ctx = createContext(() => '-');
delegateEvents(['click', 'input']);

function Panel() {
  const [cuenta, setCuenta] = createSignal(0);
  const [texto, setTexto] = createSignal('');
  const contexto = useContext(Ctx);
  const caja = document.createElement('div');
  const mk = (tag, prueba) => {
    const el = document.createElement(tag);
    el.dataset.prueba = prueba;
    caja.append(el);
    return el;
  };
  const boton = mk('button', 'sumar');
  boton.textContent = 'Sumar';
  boton.$$click = () => setCuenta((c) => c + 1);
  const c = mk('span', 'cuenta');
  createRenderEffect(() => (c.textContent = String(cuenta())));
  const t = mk('input', 'texto');
  t.$$input = (e) => setTexto(e.currentTarget.value);
  const eco = mk('span', 'eco');
  createRenderEffect(() => (eco.textContent = texto()));
  const x = mk('span', 'contexto');
  createRenderEffect(() => (x.textContent = contexto()));
  return caja;
}

export function montarApp(nodo) {
  const [host, setHost] = createSignal(null);
  const [contexto, setContexto] = createSignal('uno');
  render(() => createComponent(Ctx.Provider, {
    value: contexto,
    get children() {
      return createComponent(Show, {
        get when() { return host(); },
        keyed: true,
        children: (h) => createComponent(Portal, { mount: h, get children() { return createComponent(Panel, {}); } }),
      });
    },
  }), nodo);
  return {
    poner(d) {
      if ('host' in d) setHost(() => d.host);
      if ('contexto' in d) setContexto(d.contexto);
    },
    // The fix of the design's gap 10; without it, clicks in another window must fail.
    escucharEn: (doc) => delegateEvents([...DelegatedEvents], doc),
  };
}
