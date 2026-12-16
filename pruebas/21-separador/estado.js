// Shared by the two pages of test 21: what the page saw since the last call.
export function prepararEstado() {
  const teclas = [];
  addEventListener('keydown', (e) => teclas.push(e.key), true);
  window.prueba = {
    estado: () => {
      const a = document.activeElement;
      const sep = document.querySelector('[data-tsl="separator"]');
      return {
        foco: a?.dataset.tsl || a?.getAttribute('role') || a?.tagName.toLowerCase() || '',
        texto: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim(),
        valor: sep?.getAttribute('aria-valuetext') ?? null,
        teclas: teclas.splice(0),
      };
    },
  };
}
