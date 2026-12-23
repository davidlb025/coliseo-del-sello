// El tamaño de la interfaz en combate: una variable que leen los bloques del HUD (hud.css).
import { ajustes } from '../entrada/ajustes';
import { BASICOS, hechizoPorId } from '../datos/hechizos';
import { h } from './dom';
import { sello } from './sello';

let factor = 1;
/** Cuánto crece lo que flota sobre la arena respecto a un 720p con el tamaño de partida. */
export const factorCombate = (): number => factor;

export function aplicarTamanoCombate(): void {
  const raiz = typeof document === 'undefined' ? null : document.documentElement;
  if (!raiz?.style) return;
  const combate = ajustes().interfaz.combate;
  raiz.style.setProperty('--combate', String(combate));
  const escala = Number(getComputedStyle(raiz).getPropertyValue('--escala')) || 1;
  factor = (combate * escala) / 0.8;
  // Con nombres de 14 px, por debajo de 0,79 ya no llegan a 11 px en pantalla.
  raiz.classList.toggle('hud-compacto', combate * escala < 0.79);
  // Ampliada, la barra de vida llega al centro: lo de arriba baja para no taparse.
  raiz.classList.toggle('hud-grande', combate > 1);
}

// La escala de la pantalla cambia con la ventana.
if (typeof window !== 'undefined') window.addEventListener('resize', aplicarTamanoCombate);

/** Un trozo de HUD al tamaño elegido, para verlo cambiar desde Ajustes. */
export function muestraCombate(): HTMLElement {
  const ranura = (id: string, tecla: string) => {
    const x = hechizoPorId(id) ?? BASICOS[0];
    return h('div', { class: `ranura ${x.elemento}` }, h('kbd', {}, tecla),
      sello({ elemento: x.elemento, id: x.id, estado: 'listo' }).raiz, h('span', { class: 'nombre' }, x.nombre));
  };
  aplicarTamanoCombate();
  return h('div', { class: 'muestra-combate', 'aria-hidden': 'true' },
    h('div', { class: 'barra' }, h('div', { class: 'relleno' }), h('span', {}, '108 / 150')),
    h('div', { class: 'ranuras' },
      ...['rafaga-de-fuego', 'muro-de-terra', 'dash', 'chorro-a-presion'].map((id, i) => ranura(id, String.fromCharCode(49 + i)))));
}
