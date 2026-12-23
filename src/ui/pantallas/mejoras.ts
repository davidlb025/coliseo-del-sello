// Mejoras con Sellos (COLISEO.md §5): lista de lo desbloqueado y ficha con sus líneas.
import type { Elemento, Equipo, Hechizo, LineaMejora } from '../../contratos';
import { hechizoPorId } from '../../datos/hechizos';
import {
  NIVEL_MAXIMO, costeDeSubir, mejorar, nivelDe, nuevos, sellosLibres, type Partida,
} from '../../progreso';
import { calcularStats, fijosDe, lineasDe, POR_NIVEL } from '../../stats';
import { h, marcado } from '../dom';
import { equipados } from '../equipo';
import { SELLO } from '../menuArte';
import { FORMAS, sello } from '../sello';
import { sonido } from '../sonido';
import { cifra, ELEMENTOS, ESTADISTICAS, numero, ORDEN_STATS, porcentaje } from '../textos';
import { contenidoFicha } from './hechizos';
import type { Contexto, Pantalla } from './tipos';

const LINEAS: Record<LineaMejora, string> = {
  dano: 'Daño', recarga: 'Recarga', duracion: 'Duración', alcance: 'Alcance',
};

/** Cifras de `fijos` que una mejora puede tocar, con su nombre y unidad. */
const FIJOS: Record<string, [string, string]> = {
  duracion: ['Duración', ' s'], duracionRastro: ['Rastro', ' s'], duracionHielo: ['Hielo', ' s'],
  ventanaSalto: ['Ventana de salto', ' s'], pe: ['Protección', ' PE'], velocidad: ['Velocidad', ' m/s'],
  alcancePiedra: ['Alcance de las piedras', ' m'], distancia: ['Recorrido', ' m'],
  danoMarca: ['Daño al consumir la marca', ''], danoSegundo: ['Quemadura por segundo', ''],
  danoReventon: ['Daño al reventar', ''], danoMojado: ['Extra a Mojado', ''], danoMax: ['Daño máximo', ''],
};

/** Todo lo que se lee de un hechizo, para comparar un nivel con el siguiente. */
function cifras(x: Hechizo, equipo: Equipo): [string, string][] {
  const stats = calcularStats(x, equipo);
  const fijos = fijosDe(x, equipo);
  return [
    ...ORDEN_STATS.flatMap((e): [string, string][] => {
      const valor = stats[e];
      return valor === undefined ? [] : [[ESTADISTICAS[e].nombre, cifra(x.id, e, valor)]];
    }),
    ...Object.entries(FIJOS).flatMap(([clave, [nombre, unidad]]): [string, string][] =>
      fijos[clave] === undefined ? [] : [[nombre, `${numero(fijos[clave])}${unidad}`]]),
  ];
}

let elegido: string | null = null;
/** El sello cuyas muescas ya se han visto encenderse: al repintarlo no vuelven a hacerlo. */
let visto: string | null = null;
/** La muesca que se acaba de encender: se anima una vez, al repintar. */
let recien: string | null = null;
let filtro: Elemento | 'todos' = 'todos';
/** La colección no vuelve arriba cada vez que se repinta. */
let desplazamiento = 0;

/** Repinta y deja el foco donde estaba, para seguir con el teclado. */
function repintar(ctx: Contexto, control: HTMLElement, donde: string): void {
  const tenia = document.activeElement === control;
  const panel = control.closest('main');
  ctx.cambiar();
  if (tenia) panel?.querySelector<HTMLElement>(donde)?.focus({ preventScroll: true });
}

function linea(x: Hechizo, cual: LineaMejora, partida: Partida, ctx: Contexto): HTMLElement {
  const nivel = nivelDe(partida, x.id, cual);
  const coste = costeDeSubir(partida, x.id, cual);
  const ahora = cifras(x, ctx.equipo);
  const despues = coste === null
    ? ahora
    : cifras(x, {
      ...ctx.equipo,
      mejoras: { ...ctx.equipo.mejoras, [x.id]: { ...ctx.equipo.mejoras?.[x.id], [cual]: (nivel + 1) as 1 | 2 | 3 } },
    });
  const cambios = ahora.flatMap(([nombre, valor], i) =>
    despues[i][1] === valor ? [] : [`${nombre} ${valor} → ${despues[i][1]}`]);
  const cambiar = (sentido: 1 | -1, e: Event) => {
    if (!mejorar(partida, x.id, cual, sentido)) return;
    sonido.interfaz(sentido === 1 ? 'mejora' : 'devolver');
    recien = sentido === 1 ? `${x.id}:${cual}:${nivel + 1}` : null;
    const clase = sentido === 1 ? 'subir' : 'devolver';
    repintar(ctx, e.currentTarget as HTMLElement, `[data-linea="${cual}"] .${clase}:not(:disabled), [data-linea="${cual}"] button:not(:disabled)`);
  };
  return h('div', { class: 'linea', 'data-linea': cual },
    h('div', { class: 'titulo' },
      h('b', {}, LINEAS[cual]),
      h('span', { class: 'pasos', 'aria-label': `Nivel ${nivel} de ${NIVEL_MAXIMO}` },
        ...[1, 2, 3].map((n) => h('i', {
          class: n <= nivel ? (recien === `${x.id}:${cual}:${n}` ? 'puesto recien' : 'puesto') : '',
        }))),
      h('small', {}, `${porcentaje(POR_NIVEL[cual])} por nivel`)),
    h('p', {}, coste === null ? 'Al máximo.' : cambios.join(' · ')),
    h('button', {
      class: 'devolver', 'data-suena': 'propio', disabled: nivel === 0, title: 'Devolver un nivel', 'aria-label': `Devolver ${LINEAS[cual]}`,
      onclick: (e: Event) => cambiar(-1, e),
    }, '−'),
    h('button', {
      class: 'subir', 'data-suena': 'propio', disabled: coste === null || coste > sellosLibres(partida),
      onclick: (e: Event) => cambiar(1, e),
    }, coste === null ? 'Máximo' : `Mejorar · ${coste} ${coste === 1 ? 'Sello' : 'Sellos'}`));
}

export const mejoras: Pantalla = (panel, ctx) => {
  const partida = ctx.partida!;
  const puestos = new Set([...equipados(ctx.equipo), ctx.equipo.ataqueBasico, ctx.equipo.escudoBasico]);
  const todos = [...partida.desbloqueados.hechizos, ...partida.desbloqueados.basicos]
    .flatMap((id) => hechizoPorId(id) ?? []);
  // Primero lo que se lleva puesto, que es lo que se quiere mejorar.
  todos.sort((a, b) => Number(puestos.has(b.id)) - Number(puestos.has(a.id)));
  const visibles = todos.filter((t) => filtro === 'todos' || t.elemento === filtro);
  const x = visibles.find((t) => t.id === elegido) ?? visibles[0] ?? todos[0];
  const recientes = nuevos(partida);
  const nivelesDe = (id: string) =>
    Object.values(ctx.equipo.mejoras?.[id] ?? {}).reduce<number>((s, n) => s + (n ?? 0), 0);
  const medallon = (t: Hechizo, lado: number, muescas?: { total: number; encendidas: number }) => sello({
    elemento: t.elemento, id: t.id, categoria: t.categoria, lado, muescas,
    estado: nivelesDe(t.id) ? 'mejorado' : 'normal',
  }).raiz;

  const chip = (valor: Elemento | 'todos', contenido: string | Node, nombre?: string) => h('button', {
    class: `chip ${valor}${nombre ? ' de-forma' : ''}`,
    'data-filtro': valor,
    'aria-label': nombre,
    title: nombre,
    'aria-pressed': String(filtro === valor),
    onclick: (e: Event) => {
      filtro = valor;
      desplazamiento = 0;
      repintar(ctx, e.currentTarget as HTMLElement, `[data-filtro="${valor}"]`);
    },
  }, contenido);
  const tarjeta = (t: Hechizo) => h('button', {
    class: `mejorable ${t.elemento}`,
    'data-id': t.id,
    'aria-pressed': String(t.id === x.id),
    onclick: (e: Event) => {
      elegido = t.id;
      recien = null;
      repintar(ctx, e.currentTarget as HTMLElement, `[data-id="${t.id}"]`);
    },
  },
  medallon(t, 46),
  h('span', {}, t.nombre),
  recientes.has(t.id) ? h('em', { class: 'nuevo' }, 'Nuevo') : null,
  nivelesDe(t.id) ? h('small', {}, `+${nivelesDe(t.id)}`) : null);
  const grupo = (titulo: string, suyos: Hechizo[]) => (suyos.length
    ? [h('h3', {}, titulo), h('div', { class: 'rejilla' }, ...suyos.map(tarjeta))]
    : []);
  const coleccion = h('div', {
    class: 'coleccion',
    onscroll: (e: Event) => { desplazamiento = (e.currentTarget as HTMLElement).scrollTop; },
  },
  ...grupo('Puestos', visibles.filter((t) => puestos.has(t.id))),
  ...grupo('Sin poner', visibles.filter((t) => !puestos.has(t.id))),
  visibles.length ? null : h('p', { class: 'nota' }, 'Aún no tienes ninguno de ese elemento.'));

  const [nombre, tipo, ...resto] = contenidoFicha(x, ctx);
  // Lo primero es qué hace y qué se puede subir; las cifras, abajo.
  const texto = resto.filter((n) => n.tagName !== 'TABLE');
  const tablas = resto.filter((n) => n.tagName === 'TABLE');

  const grande = medallon(x, 200, { total: lineasDe(x).length * NIVEL_MAXIMO, encendidas: nivelesDe(x.id) });
  const muescas = [...grande.querySelectorAll<HTMLElement>('.sello-muescas i.encendida')];
  // Al elegirlo se encienden una tras otra; al mejorar, solo la nueva.
  const estrenadas = visto !== x.id ? muescas : recien?.startsWith(`${x.id}:`) ? muescas.slice(-1) : [];
  estrenadas.forEach((m, i) => {
    m.classList.add('recien');
    m.style.animationDelay = `${i * 70}ms`;
  });
  visto = x.id;

  panel.append(
    h('section', { class: 'columna panel' },
      h('h2', {}, 'Mejoras'),
      h('p', { class: 'sellos-libres' }, marcado(SELLO, 'emblema-sello'), 'Sellos libres: ', h('b', {}, sellosLibres(partida))),
      h('div', { class: 'filtros' },
        chip('todos', 'Todos'),
        ...(Object.keys(ELEMENTOS) as Elemento[]).map((e) =>
          chip(e, marcado(`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${FORMAS[e]}"/></svg>`), ELEMENTOS[e]))),
      coleccion,
      h('p', { class: 'nota' }, 'Devolver un nivel es gratis: prueba lo que quieras entre rondas.')),
    h('div', { class: `vitrina ${x.elemento}` },
      grande,
      h('div', { class: 'rotulo' }, nombre, tipo),
      // Ahí asoma el mago, en la arena.
      h('div', { class: 'hueco-escena', 'data-hueco': true })),
    h('aside', { class: `ficha panel ${x.elemento}` },
      h('div', { class: 'lineas' }, ...lineasDe(x).map((l) => linea(x, l, partida, ctx))),
      ...texto,
      // Un botón que no hace nada: así el mando y el teclado llegan a las cifras y el panel se desplaza.
      tablas.length ? h('button', { class: 'cifras', 'data-suena': 'propio' }, ...tablas) : null),
  );
  coleccion.scrollTop = desplazamiento;
};
