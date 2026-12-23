// La elección de dificultad al empezar el Coliseo (COLISEO.md §12).
import { MODOS, type ModoColiseo } from '../datos/coliseo';
import { h, marcado } from './dom';
import { flechas } from './flechas';
import { escenario } from './menuArte';
import { numero } from './textos';

const porCiento = (x: number) => `${numero(Math.round(x * 1000) / 10)} %`;

/** Qué pasa al morir, con las cifras de la tabla. */
function alMorir(modo: ModoColiseo): string {
  const { ayuda, ayudaMax, reinicia } = MODOS[modo];
  if (reinicia) return 'Lo pierdes todo: ronda 1, sin hechizos ganados, Sellos ni mejoras. Salir a mitad de un combate cuenta como morir.';
  if (!ayuda) return 'Repites la ronda desde su primera fase. Sin ayuda.';
  return `Repites la ronda. Cada caída: −${porCiento(ayuda)} de daño enemigo, hasta −${porCiento(ayudaMax)}.`;
}

const CALAVERA = `<svg viewBox="0 0 64 64" aria-hidden="true">
<path d="M32 4C17 4 8 14 8 27c0 8 4 13 10 16v9h7v-6h4v6h6v-6h4v6h7v-9c6-3 10-8 10-16C56 14 47 4 32 4z" fill="currentColor"/>
<ellipse cx="22" cy="29" rx="7" ry="8" fill="#1a0508"/><ellipse cx="42" cy="29" rx="7" ry="8" fill="#1a0508"/>
<path d="M32 36l-4 7h8z" fill="#1a0508"/>
</svg>`;

/** Rombos encendidos según lo duro que es. */
const nivel = (n: number) =>
  `<svg viewBox="0 0 68 16" aria-hidden="true">${[0, 1, 2].map((i) =>
    `<path d="M${12 + i * 22} 1l7 7-7 7-7-7z" fill="${i < n ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6"/>`).join('')}</svg>`;

// Lo que aguarda tras las puertas, sobre un suelo común en y=60. Son los mismos en las cuatro:
// cambia lo cerca y lo amenazantes que se ven.
const DRAGON = '<path class="dragon" d="M50 2l5 8 4-6v11l-5 5 3 8c8-12 22-20 41-21-5 5-6 9-6 14-5-2-9-1-12 3-3-3-8-2-10 2-3 1-6 4-7 9l8 25H30l8-25c-1-5-4-8-7-9-2-4-7-5-10-2-3-4-7-5-12-3 0-5-1-9-6-14 19 1 33 9 41 21l3-8-5-5V4l4 6z"/>';
const GOLEM = '<path class="delante" transform="translate(21 27) scale(.8)" d="M-6 0h12v9h11l5 7v17h-8v-12h-3v9l3 12h-10l-4-9-4 9h-10l3-12v-9h-3v12h-8V16l5-7h11z"/>';
const MAGO = '<path class="delante" transform="translate(78 28) scale(.9)" d="M0 0l5 11h3v2H5a5 5 0 0 1 1 7l6 16h-24l6-16a5 5 0 0 1 1-7h-3v-2h3zM13 6h2v30h-2z"/>';
const OJOS = '<path class="ojos" d="M45 14l4 2-4 1zM55 14l-4 2 4 1zM18 30.5h2v2h-2zM23 30.5h2v2h-2zM76 41h1.6v1.6H76zM79.4 41H81v1.6h-1.6z"/>';
/** [tamaño, altura del suelo, opacidad] por puerta: de pequeños y lejanos a encima de ti. */
const CERCA = [[0.42, 47, 0.55], [0.62, 52, 0.75], [0.82, 57, 0.9], [1.04, 60, 1]];
const siluetas = (i: number, ojos: boolean) => {
  const [k, suelo, alfa] = CERCA[i];
  return `<svg viewBox="0 0 100 60" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
<g opacity="${alfa}" transform="translate(50 ${suelo}) scale(${k}) translate(-50 -60)">${DRAGON}${GOLEM}${MAGO}${ojos ? OJOS : ''}</g></svg>`;
};

/** Monta la pantalla en `raiz` y devuelve la función que la desmonta. */
export function elegirModo(raiz: HTMLElement, datos: { empezar(modo: ModoColiseo): void; volver(): void }): () => void {
  let elegido: ModoColiseo = 'medio';
  const aviso = h('p', { class: 'advertencia', role: 'status' });
  const confirmar = h('button', { class: 'principal', onclick: () => datos.empezar(elegido) });
  const ids = Object.keys(MODOS) as ModoColiseo[];
  // Cuatro puertas; la frase y lo que pasa al caer, solo de la señalada.
  const detalle = h('div', { class: 'panel explicacion' });
  const describir = (id: ModoColiseo) => {
    detalle.className = `panel explicacion de-${id}`;
    detalle.replaceChildren(
      h('p', { class: 'frase' }, MODOS[id].texto),
      h('p', { class: 'morir' }, h('b', {}, 'Si caes: '), alMorir(id)));
  };
  const tarjetas = ids.map((id, i) => {
    const { nombre, reinicia } = MODOS[id];
    return h('button', {
      class: `modo modo-${id}`, 'data-modo': id,
      onclick: () => marcar(id), onmouseenter: () => describir(id), onfocus: () => describir(id),
      onmouseleave: () => describir(elegido), onblur: () => describir(elegido),
    },
    marcado(siluetas(i, reinicia), 'siluetas'),
    marcado(reinicia ? CALAVERA : nivel(i + 1), 'emblema'),
    h('span', { class: 'nombre' }, nombre),
    reinicia ? h('strong', {}, 'Una sola vida') : null);
  });

  function marcar(id: ModoColiseo): void {
    elegido = id;
    ids.forEach((x, i) => tarjetas[i].setAttribute('aria-pressed', String(x === id)));
    const { nombre, reinicia } = MODOS[id];
    pantalla.classList.toggle('a-muerte', reinicia);
    aviso.textContent = reinicia
      ? 'Si mueres, la partida se borra en ese mismo instante. No hay vuelta atrás.'
      : 'La dificultad queda fija hasta que termines o empieces de nuevo.';
    confirmar.textContent = reinicia ? 'Aceptar el riesgo y empezar ▶' : `Empezar en ${nombre} ▶`;
    describir(id);
  }

  const pantalla = h('div', { class: 'eleccion' },
    marcado(escenario(), 'decorado'),
    h('h2', {}, 'Elige la dificultad'),
    h('div', { class: 'modos' }, ...tarjetas),
    detalle,
    aviso,
    h('div', { class: 'fila' },
      h('button', { 'data-volver': true, onclick: datos.volver }, '◀ Menú'),
      confirmar));
  raiz.append(pantalla);
  marcar(elegido);
  const quitarFlechas = flechas(pantalla);
  tarjetas[ids.indexOf(elegido)].focus({ preventScroll: true });

  return () => {
    quitarFlechas();
    pantalla.remove();
  };
}
