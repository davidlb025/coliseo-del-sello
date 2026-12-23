// Las flechas del teclado recorren los botones de una pantalla; el mando ya lo hace solo (menuMando).

/** Devuelve la función que deja de escuchar. Esc pulsa el botón de volver. */
export function flechas(zona: HTMLElement): () => void {
  const cancelar = new AbortController();
  addEventListener('keydown', (e) => {
    if (document.querySelector('.ajustes')) return;
    if (e.code === 'Escape') zona.querySelector<HTMLElement>('[data-volver]')?.click();
    const paso = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code];
    if (!paso) return;
    e.preventDefault();
    const lista = [...zona.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const actual = lista.indexOf(document.activeElement as HTMLButtonElement);
    lista[(actual + paso + lista.length) % lista.length]?.focus();
  }, { signal: cancelar.signal });
  return () => cancelar.abort();
}
