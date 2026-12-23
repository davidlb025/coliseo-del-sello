// Va dentro de index.html (lo mete vite.config.ts), antes que el juego: una página que no puede arrancar
// lo dice y deja recargar, en vez de quedarse en blanco. No puede depender de nada del juego.
(() => {
  let puesto = null;
  const vacia = () => !document.getElementById('app')?.firstElementChild;
  function avisar() {
    if (puesto?.isConnected || !document.body) return;
    const entero = vacia();
    puesto = document.createElement('div');
    puesto.id = 'aviso-recarga';
    puesto.setAttribute('role', 'alert');
    puesto.style.cssText = 'position:fixed;left:0;right:0;z-index:99;display:flex;flex-direction:column;gap:12px;'
      + 'align-items:center;justify-content:center;padding:16px;text-align:center;font:18px system-ui,sans-serif;'
      + `background:#152246;color:#fff;${entero ? 'top:0;bottom:0' : 'top:0'}`;
    const texto = document.createElement('p');
    texto.style.margin = '0';
    texto.textContent = entero
      ? 'No se ha podido cargar el juego. Puede que el servidor se haya actualizado.'
      : 'El juego se ha actualizado. Recarga la página.';
    const boton = document.createElement('button');
    boton.textContent = 'Recargar e ir al menú';
    boton.style.cssText = 'font:inherit;padding:8px 20px;cursor:pointer';
    boton.onclick = () => location.reload();
    puesto.append(texto, boton);
    document.body.append(puesto);
  }
  const siVacia = () => { if (vacia()) avisar(); };
  // Un archivo que no llega (el error no sube: se caza al bajar) o un fallo antes de pintar nada.
  addEventListener('error', (e) => {
    if (e.target && e.target !== window && e.target.tagName !== 'SCRIPT') return;
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', siVacia, { once: true });
    else siVacia();
  }, true);
  addEventListener('unhandledrejection', siVacia);
  // Un trozo que se carga más tarde y ya no existe: la página es de una versión anterior.
  addEventListener('vite:preloadError', avisar);
  addEventListener('load', () => setTimeout(siVacia, 8000));
})();
