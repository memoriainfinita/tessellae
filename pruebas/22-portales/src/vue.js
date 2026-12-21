import { createApp, h, inject, provide, ref, shallowRef, Teleport } from 'vue';
import { almacen } from './almacen.js';

const Panel = {
  setup() {
    const cuenta = ref(0);
    const texto = ref('');
    const contexto = inject('ctx');
    return () => h('div', [
      h('button', { 'data-prueba': 'sumar', onClick: () => cuenta.value++ }, 'Sumar'),
      h('span', { 'data-prueba': 'cuenta' }, cuenta.value),
      h('input', { 'data-prueba': 'texto', value: texto.value, onInput: (e) => (texto.value = e.currentTarget.value) }),
      h('span', { 'data-prueba': 'eco' }, texto.value),
      h('span', { 'data-prueba': 'contexto' }, contexto.value),
    ]);
  },
};

export function montarApp(nodo) {
  const s = almacen();
  createApp({
    setup() {
      const foto = shallowRef(s.leer());
      s.suscribir(() => (foto.value = s.leer()));
      const contexto = ref(foto.value.contexto);
      provide('ctx', contexto);
      return () => {
        contexto.value = foto.value.contexto;
        return [h('i', 'app'), foto.value.host ? h(Teleport, { to: foto.value.host }, [h(Panel)]) : null];
      };
    },
  }).mount(nodo);
  return { poner: s.poner };
}
