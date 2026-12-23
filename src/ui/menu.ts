// Menú inicial: tres puertas del coliseo (COLISEO.md §1).
import { MODOS } from '../datos/coliseo';
import { FASES, RONDAS_TOTALES, type Partida } from '../progreso';
import { h, marcado } from './dom';
import { escenario, ilustraciones, SELLO } from './menuArte';

export interface AccionesMenu {
  practica(): void;
  /** Continúa la partida guardada o empieza la primera. */
  coliseo(): void;
  /** Borra la partida y empieza otra; ya viene confirmado. */
  deNuevo(): void;
  ajustes(): void;
  online(): void;
}

function puerta(
  id: 'practica' | 'coliseo' | 'online', ilustracion: string, nombre: string, texto: string, pie: string,
  accion: (() => void) | null, principal = false,
): HTMLButtonElement {
  return h('button', {
    class: `puerta puerta-${id}${principal ? ' principal' : ''}`,
    'data-puerta': id,
    disabled: !accion,
    onclick: accion ?? undefined,
  },
  marcado(ilustracion, 'vano'),
  h('span', { class: 'peana' },
    h('span', { class: 'dintel' }, nombre),
    h('span', { class: 'que' }, texto),
    h('span', { class: 'pie' }, pie)));
}

/** Monta el menú dentro de `raiz` y devuelve la función que lo desmonta. */
export function menuInicial(raiz: HTMLElement, partida: Partida | null, acciones: AccionesMenu): () => void {
  const progreso = !partida
    ? 'Empezar'
    : partida.terminada
      ? `¡Superado! · ${MODOS[partida.modo].nombre}`
      : `Continuar · Ronda ${partida.ronda} · ${MODOS[partida.modo].nombre}`;

  const superadas = !partida ? 0 : partida.terminada ? RONDAS_TOTALES : partida.ronda - 1;
  const arte = ilustraciones(superadas);

  const confirmacion = h('div', { class: 'confirmar', hidden: true });
  const coliseo = puerta('coliseo', arte.coliseo, 'Coliseo',
    `${RONDAS_TOTALES} rondas de ${FASES} fases. Gana hechizos, mejóralos y vence al Archimago del Sello.`,
    progreso, acciones.coliseo, true);
  const deNuevo = partida
    ? h('button', {
      class: 'de-nuevo',
      onclick: () => {
        confirmacion.hidden = false;
        confirmacion.querySelector('button')?.focus();
      },
    }, 'Empezar de nuevo')
    : null;

  confirmacion.append(h('div', { class: 'panel' },
    h('h2', {}, '¿Empezar de nuevo?'),
    h('p', {}, partida
      ? `Se borrará tu partida del Coliseo: ronda ${partida.ronda}, ${partida.desbloqueados.hechizos.length} hechizos y sus mejoras.`
      : ''),
    h('p', { class: 'nota' }, 'El equipo de Práctica no se toca.'),
    h('div', { class: 'fila' },
      h('button', { class: 'principal', 'data-volver': true, onclick: () => { confirmacion.hidden = true; deNuevo?.focus(); } }, 'Conservar'),
      h('button', { class: 'peligro', onclick: acciones.deNuevo }, 'Borrar y empezar'))));

  const menu = h('div', { class: 'menu' },
    marcado(escenario(), 'escenario'),
    h('header', {},
      marcado(SELLO, 'emblema'),
      h('h1', {}, 'Coliseo del Sello'),
      h('p', {}, 'Duelos de magia en la arena')),
    h('div', { class: 'puertas' },
      h('div', { class: 'lado' },
        puerta('practica', arte.practica, 'Práctica', 'Muñecos y todos los hechizos para probar lo que quieras.', 'Entrenar', acciones.practica)),
      h('div', { class: 'lado centro' }, coliseo, deNuevo),
      h('div', { class: 'lado' },
        puerta('online', arte.online, 'Online', 'Combates contra otras personas, de 2 a 4 magos.', 'Jugar', acciones.online))),
    h('footer', {},
      h('button', { onclick: acciones.ajustes }, 'Ajustes'),
      h('span', { class: 'nota solo-teclado' }, 'Flechas y ', h('kbd', {}, 'Intro'), ' para elegir.')),
    confirmacion);
  raiz.append(menu);

  // Las flechas recorren los botones; el mando ya lo hace solo (menuMando).
  const cancelar = new AbortController();
  addEventListener('keydown', (e) => {
    const paso = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code];
    if (e.code === 'Escape' && !confirmacion.hidden) confirmacion.querySelector<HTMLElement>('[data-volver]')?.click();
    if (!paso || document.querySelector('.ajustes')) return;
    e.preventDefault();
    const zona = confirmacion.hidden ? menu : confirmacion;
    const lista = [...zona.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
      .filter((b) => b.getClientRects().length && (zona === confirmacion || !confirmacion.contains(b)));
    const actual = lista.indexOf(document.activeElement as HTMLButtonElement);
    const destino = actual < 0 ? lista.indexOf(coliseo) : (actual + paso + lista.length) % lista.length;
    (lista[destino] ?? lista[0])?.focus();
  }, { signal: cancelar.signal });
  coliseo.focus({ preventScroll: true });

  return () => {
    cancelar.abort();
    menu.remove();
  };
}
