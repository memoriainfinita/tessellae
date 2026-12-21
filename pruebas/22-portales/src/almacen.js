// What the dock tells the app: the host to fill, and a context of the app.
export function almacen() {
  let foto = { host: null, contexto: 'uno' };
  const oyentes = new Set();
  return {
    leer: () => foto,
    suscribir: (fn) => {
      oyentes.add(fn);
      return () => oyentes.delete(fn);
    },
    poner: (d) => {
      foto = { ...foto, ...d };
      for (const fn of [...oyentes]) fn();
    },
  };
}
