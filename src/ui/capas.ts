// Pantallas entre combates: cartel de fase, fase ganada, caída, recompensas y final.
// Cada una se monta sobre lo que haya y devuelve la función que la quita.
import type { Equipo, HechizoId } from '../contratos';
import { BACULOS, baculoPorId } from '../datos/baculos';
import { REGLAS, hechizoPorId } from '../datos/hechizos';
import { PRENDAS, prendaPorId } from '../datos/prendas';
import { PERSONAJES } from '../datos/personajes';
import { MODOS, ayudaDe } from '../datos/coliseo';
import type { Partida, Recompensa } from '../progreso';
import { arana } from './arana';
import { h, marcado } from './dom';
import { vigilarEscenario } from './escenaViva';
import { flechas } from './flechas';
import { huecoDe } from './equipo';
import { icono } from './iconos';
import { SELLO, escenario } from './menuArte';
import type { TipoMiniatura } from './pantallas/tipos';
import { sello, type Sello } from './sello';
import { CATEGORIAS, ELEMENTOS, RANURAS, nombreElemento, numero } from './textos';

function capa(raiz: HTMLElement, clase: string, ...hijos: (Node | null)[]): () => void {
  const fondo = h('div', { class: `capa ${clase}` }, h('div', { class: 'marco panel' }, ...hijos));
  raiz.append(fondo);
  fondo.querySelector<HTMLElement>('.principal')?.focus({ preventScroll: true });
  const quitarFlechas = flechas(fondo);
  return () => {
    quitarFlechas();
    fondo.remove();
  };
}

/** El coliseo al atardecer, para las pantallas que ya no tienen la partida detrás. */
const decorado = () => marcado(escenario(), 'decorado');

/** Las capas que van encima del combate, si ya no lo hay (partida recién cargada), lo ponen dibujado. */
function sinCombate(raiz: HTMLElement): void {
  if (!raiz.querySelector('.partida')) raiz.lastElementChild!.prepend(decorado());
}

/** Retrato 3D de una prenda, un báculo o un personaje; el hueco se reserva mientras llega. */
function retrato(tipo: TipoMiniatura, id: string, lado: number): HTMLImageElement {
  const img = h('img', { class: 'retrato', width: String(lado), height: String(lado), alt: '' });
  void import('../render/miniaturas')
    .then((m) => m.miniatura(tipo, id, lado))
    .then((url) => { if (url) img.src = url; })
    .catch(() => {});
  return img;
}

const boton = (texto: string, accion: () => void, clase = '') =>
  h('button', { class: clase, onclick: accion }, texto);

const lista = (nombres: string[]) =>
  h('ul', { class: 'enemigos' }, ...nombres.map((n) => h('li', {}, n)));

/** El cartel de antes de cada fase; lo cuelga y lo quita la partida. */
export function cartel(ronda: number, fase: number, nombres: string[]): HTMLElement {
  return h('div', { class: 'cartel' },
    h('div', {},
      h('h2', {}, `Ronda ${ronda}`),
      h('p', { class: 'fase' }, `Fase ${fase} de 3`),
      lista(nombres)));
}

export function faseGanada(raiz: HTMLElement, datos: {
  fase: number; fases: number; pv: number; cura: number; siguientes: string[]; seSigueAqui: boolean; seguir(): void; alMenu(): void;
}): () => void {
  const vida = Math.max(0, Math.min(1, datos.pv / REGLAS.pvMax));
  const barra = h('div', { class: 'vida-fase', 'aria-hidden': 'true' }, h('div', {}));
  (barra.firstChild as HTMLElement).style.transform = `scaleX(${vida})`;
  const quitar = capa(raiz, 'victoria',
    // Un sello por fase: encendidos los ganados.
    h('div', { class: 'progreso' }, ...Array.from({ length: datos.fases }, (_, i) =>
      sello({ elemento: 'neutro', lado: 60, estado: i < datos.fase ? 'elegido' : 'vacio' }).raiz)),
    h('h2', {}, `Fase ${datos.fase} de ${datos.fases} superada`),
    barra,
    h('p', {}, `${datos.cura >= REGLAS.pvMax ? 'Recuperas toda la vida' : `Recuperas hasta ${datos.cura} PV`}: sigues con ${Math.round(datos.pv)}.`),
    h('p', { class: 'nota' }, 'Ahora te esperan:'),
    lista(datos.siguientes),
    h('div', { class: 'fila' },
      boton('Siguiente fase ▶', datos.seguir, 'principal'),
      boton('Volver al menú', datos.alMenu)),
    h('p', { class: 'nota' }, datos.seSigueAqui
      ? 'Si sales ahora, al volver sigues aquí, con la misma vida.'
      : 'Si sales ahora, al volver empiezas la ronda desde la fase 1.'));
  sinCombate(raiz);
  return quitar;
}

/** Lo que se quita de daño a los enemigos en el siguiente intento, si el modo ayuda. */
function lineaDeAyuda(partida: Partida): HTMLElement | null {
  const ayuda = ayudaDe(partida.modo, partida.caidasRonda);
  if (!ayuda) return null;
  const tope = ayuda >= MODOS[partida.modo].ayudaMax ? ' Es el máximo.' : '';
  return h('p', { class: 'ayuda' },
    `Ayuda: los enemigos hacen un ${numero(Math.round(ayuda * 1000) / 10)} % menos de daño.${tope}`);
}

export function caida(raiz: HTMLElement, partida: Partida, datos: {
  derribo?: string | null; reintentar(): void; preparar(): void; alMenu(): void;
}): () => void {
  const quitar = capa(raiz, 'derrota',
    h('h2', {}, 'Has caído'),
    datos.derribo ? h('p', { class: 'motivo' }, datos.derribo) : null,
    h('p', {}, `Vuelves a la fase 1 de la ronda ${partida.ronda}, con toda la vida. No pierdes nada.`),
    lineaDeAyuda(partida),
    h('div', { class: 'fila' },
      boton('Reintentar ▶', datos.reintentar, 'principal'),
      boton('Cambiar equipo y mejoras', datos.preparar),
      boton('Volver al menú', datos.alMenu)));
  sinCombate(raiz);
  return quitar;
}

/** Hardcore: aquí se acaba. La partida ya está borrada cuando esto se ve. */
export function muerte(raiz: HTMLElement, datos: {
  ronda: number; fase: number; segundos: number; motivo?: string | null; deNuevo(): void; alMenu(): void;
}): () => void {
  const quitar = capa(raiz, 'muerte',
    h('h2', {}, 'Has muerto'),
    datos.motivo ? h('p', { class: 'motivo' }, datos.motivo) : null,
    h('p', { class: 'llegada' }, `Llegaste a la ronda ${datos.ronda}, fase ${datos.fase} de 3.`),
    h('p', {}, `Tiempo de combate: ${duracion(datos.segundos)}`),
    h('p', { class: 'nota' }, 'Hardcore: tu partida se ha borrado, con sus hechizos, Sellos y mejoras.'),
    h('div', { class: 'fila' },
      boton('Empezar de nuevo', datos.deNuevo, 'principal'),
      boton('Menú', datos.alMenu)));
  sinCombate(raiz);
  return quitar;
}

/**
 * Confirmación dentro de la pausa de Hardcore. Cuelga de ella, así que seguir jugando (Esc u Options)
 * la tapa sin abandonar nada.
 */
export function abandono(pausa: HTMLElement, confirmar: () => void): void {
  pausa.querySelector('.abandono')?.remove();
  const volver = h('button', { class: 'principal', 'data-volver': true, onclick: () => caja.remove() }, 'No, volver a la pausa');
  const caja = h('div', { class: 'abandono', role: 'alertdialog' },
    h('div', {},
      h('h2', {}, '¿Abandonar el combate?'),
      h('p', {}, 'En Hardcore abandonar es morir: la partida se borra entera y no hay vuelta atrás.'),
      h('div', { class: 'fila' }, volver, h('button', { class: 'peligro', onclick: confirmar }, 'Abandonar y perderlo todo'))));
  pausa.append(caja);
  volver.focus();
}

/** Una cosa ganada: lo que se ve en su engarce y lo que se lee al señalarla. */
interface Premio {
  clase: string; tipo: string; nombre: string; arte: HTMLElement; detalle: (Node | null)[];
  sello?: Sello;
}

/** La ficha de cualquier cosa ganada: hechizo, básico, prenda o báculo. */
function premio(id: HechizoId, equipo: Equipo): Premio | null {
  const hechizo = hechizoPorId(id);
  if (hechizo) {
    const hueco = huecoDe(equipo, id);
    const basico = hechizo.elemento === 'neutro';
    const medallon = sello({ elemento: hechizo.elemento, id, categoria: hechizo.categoria, lado: 104 });
    return {
      clase: hechizo.elemento,
      tipo: basico
        ? (hechizo.categoria === 'defensiva' ? 'Égida' : 'Ataque básico')
        : `Hechizo · ${nombreElemento(hechizo.elemento)} · ${CATEGORIAS[hechizo.categoria].toLowerCase()}`,
      nombre: hechizo.nombre,
      arte: medallon.raiz,
      sello: medallon,
      detalle: [
        h('p', {}, hechizo.descripcion),
        h('p', { class: 'nota' }, hechizo.contrarrestes),
        basico ? null : h('p', { class: 'puesto' },
          hueco ? `Puesto en el inventario ${hueco.inventario + 1}` : 'Sin poner: no quedan huecos'),
      ],
    };
  }
  const prenda = prendaPorId(id);
  if (prenda && PRENDAS.includes(prenda)) {
    const elemento = prenda.elemento;
    return {
      clase: elemento ?? 'lisa',
      tipo: `${RANURAS[prenda.ranura]} · ${elemento ? ELEMENTOS[elemento] : 'lisa'}`,
      nombre: prenda.nombre,
      arte: h('span', { class: 'engarce' }, retrato(prenda.ranura, id, 92),
        elemento ? sello({ elemento, lado: 36 }).raiz : null),
      detalle: [
        h('p', { class: 'mejor' }, `▲ ${prenda.textoBonificacion}`),
        h('p', { class: 'peor' }, `▼ ${prenda.textoPenalizacion}`),
      ],
    };
  }
  const baculo = baculoPorId(id);
  if (baculo && BACULOS.includes(baculo)) {
    return {
      clase: 'neutro', tipo: 'Báculo', nombre: baculo.nombre,
      arte: h('span', { class: 'engarce' }, retrato('baculo', id, 92)),
      detalle: [h('p', {}, baculo.descripcion), marcado(arana(baculo), 'grafico')],
    };
  }
  return null;
}

/** Cuándo llega el primer premio y cuánto tarda en llegar cada uno de los siguientes, en ms. */
const PRIMERO = 250;
const ENTRE_PREMIOS = 220;

export function recompensas(
  raiz: HTMLElement, r: Recompensa, equipo: Equipo, datos: { seguir(): void },
): () => void {
  const premios = [...r.hechizos, r.prenda, r.extra]
    .flatMap((id) => (id ? premio(id, equipo) ?? [] : []));
  const detalle = h('div', { class: 'detalle', 'aria-live': 'polite' });
  const hallazgos = premios.map((p, i) => {
    const mostrar = () => {
      hallazgos.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
      detalle.className = `detalle ${p.clase}`;
      detalle.replaceChildren(h('small', {}, p.tipo), h('h3', {}, p.nombre), ...p.detalle.filter((n): n is Node => n !== null));
    };
    const el = h('button', { class: `hallazgo ${p.clase}`, onmouseenter: mostrar, onfocus: mostrar, onclick: mostrar },
      p.arte, h('b', {}, p.nombre));
    el.style.animationDelay = `${PRIMERO + i * ENTRE_PREMIOS}ms`;
    return Object.assign(el, { mostrar });
  });
  hallazgos[0]?.mostrar();
  // Cada sello encaja según llega. El botón de seguir está desde el principio: no se hace esperar.
  const encajes = premios.map((p, i) => setTimeout(() => p.sello?.estado('elegido'), PRIMERO + 200 + i * ENTRE_PREMIOS));
  const quitar = capa(raiz, 'recompensas',
    h('h2', {}, `¡Ronda ${r.ronda} superada!`),
    h('div', { class: 'botin' }, ...hallazgos),
    premios.length ? detalle : null,
    h('p', { class: 'sellos' }, marcado(SELLO, 'emblema-sello'), `+${r.sellos} Sellos para mejorar tus hechizos`),
    h('div', { class: 'fila' }, boton('Prepararse ▶', datos.seguir, 'principal')));
  raiz.lastElementChild!.prepend(decorado());
  return () => {
    encajes.forEach(clearTimeout);
    quitar();
  };
}

const duracion = (segundos: number): string => {
  const s = Math.round(segundos);
  return `${Math.floor(s / 60)} min ${s % 60} s`;
};

/** El mago celebrando en la arena, con el público detrás. El escenario llega aparte: trae three.js. */
function celebracion(fondo: HTMLElement, equipo: Equipo): () => void {
  const sala = h('div', { class: 'escena-final', 'aria-hidden': 'true' });
  const hueco = h('div', { class: 'hueco-mago' });
  const podio = h('div', { class: 'podio', 'aria-hidden': 'true' }, marcado(SELLO, 'sello-triunfo'), hueco);
  fondo.prepend(sala, podio);
  let fuera = false;
  let soltar = () => {};
  void import('../render/escenario').then(({ tomarEscenario }) => {
    if (fuera) return;
    let escenario: ReturnType<typeof tomarEscenario> | null = null;
    let dibujo: HTMLElement | null = null;
    const colocar = () => {
      const base = sala.getBoundingClientRect();
      const r = hueco.getBoundingClientRect();
      if (!escenario || !r.width || !r.height) return;
      escenario.redimensionar(base.width, base.height);
      escenario.encuadrar('cuerpo', { x: r.left - base.left, y: r.top - base.top, ancho: r.width, alto: r.height });
    };
    const observador = new ResizeObserver(colocar);
    observador.observe(fondo);
    // Como en los selectores: si se pierde el contexto, coliseo dibujado mientras se rehace.
    const soltarVigia = vigilarEscenario(tomarEscenario, (nuevo, seVe) => {
      const estrena = nuevo !== escenario;
      escenario = nuevo;
      if (!seVe) return sala.replaceChildren(dibujo ??= decorado());
      const { lienzo } = nuevo!;
      lienzo.hidden = false;
      sala.replaceChildren(lienzo, ...(dibujo ? [dibujo] : []));
      if (estrena) { nuevo!.mostrar(equipo); colocar(); }
      if (dibujo) requestAnimationFrame(() => requestAnimationFrame(() => { if (lienzo.isConnected) dibujo?.remove(); }));
    });
    const saludar = () => escenario?.saludar();
    const primero = setTimeout(saludar, 500);
    // Con movimiento reducido saluda una vez y se queda.
    const repetir = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : setInterval(saludar, 3200);
    soltar = () => {
      observador.disconnect();
      clearTimeout(primero);
      clearInterval(repetir);
      soltarVigia();
    };
  }).catch(() => {
    // Sin el módulo 3D, el coliseo dibujado.
    sala.replaceChildren(decorado());
  });
  return () => {
    fuera = true;
    soltar();
  };
}

export function final(raiz: HTMLElement, partida: Partida, alMenu: () => void): () => void {
  const { equipo } = partida;
  const dato = (titulo: string, valor: string) => h('div', {}, h('dt', {}, titulo), h('dd', {}, valor));
  const puesto = (id: HechizoId) => {
    const hechizo = hechizoPorId(id);
    if (!hechizo) return null;
    return h('li', { class: hechizo.elemento },
      sello({ elemento: hechizo.elemento, id, categoria: hechizo.categoria, lado: 46 }).raiz, hechizo.nombre);
  };
  const quitar = capa(raiz, 'final',
    h('h2', {}, 'El Sello es tuyo'),
    h('p', {}, 'Has superado las diez rondas del Coliseo.'),
    h('dl', { class: 'marcas' },
      dato('Dificultad', MODOS[partida.modo].nombre),
      dato('Tiempo de combate', duracion(partida.tiempo)),
      dato('Caídas', String(partida.caidas)),
      dato('Mago', PERSONAJES.find((p) => p.id === equipo.personaje)?.nombre ?? '')),
    h('p', { class: 'nota' }, [
      prendaPorId(equipo.sombrero)?.nombre, prendaPorId(equipo.ropaje)?.nombre,
      prendaPorId(equipo.botas)?.nombre, baculoPorId(equipo.baculo)?.nombre,
    ].join(' · ')),
    h('ul', { class: 'equipo-final' },
      ...equipo.inventarios.flat().map((id) => (id ? puesto(id) : null))),
    h('div', { class: 'fila' }, boton('Volver al menú', alMenu, 'principal')));
  const despedir = celebracion(raiz.lastElementChild as HTMLElement, equipo);
  return () => {
    despedir();
    quitar();
  };
}
