// La sala del Online: los magos de pie en la arena, el código arriba, tus cosas y el Listo abajo.
// El DOM se hace una vez y luego solo se retoca: que otro cambie algo no puede quitarte el foco.
import type { Equipo } from '../contratos';
import type { Acceso, Miembro, Plazas, ResultadoCombate } from '../red/tipos';
import { hechizoPorId } from '../datos/hechizos';
import { miniatura, type TipoMiniatura } from '../render/miniaturas';
import { h, ocultar } from './dom';
import { equipados } from './equipo';
import { copiar, enlaceDeSala } from './invitacion';
import { sello } from './sello';
import { sonido } from './sonido';
import './sala.css';

export interface ModeloSala {
  codigo: string | null; plazas: Plazas; miembros: Miembro[];
  puedoEmpezar: boolean; quedan: number | null; ultimo: ResultadoCombate | null;
  reconectando: boolean;
}

export interface ConfigSala {
  equipo: Equipo;
  acceso(): Acceso | null;
  listo(si: boolean): void;
  empezar(): void;
  plazas(n: Plazas): void;
  /** Abrir uno de los cuatro selectores (0 a 3). */
  editar(paso: number): void;
  salir(): void;
  /** Partida rápida sin rival: volver a la cola con las mismas plazas. */
  buscarOtro(plazas: Plazas): void;
  /** El resultado se ha abierto o cerrado: la arena cambia con él. */
  alResultado(): void;
}

export interface Sala {
  raiz: HTMLElement;
  /** Donde van los magos en 3D. */
  hueco: HTMLElement;
  pintar(modelo: ModeloSala, error: string): void;
  /** El resultado que está a la vista, para celebrarlo en la arena. */
  resultado(): ResultadoCombate | null;
  /** Quién ocupa cada puesto de la arena, tú en el primero; null, libre. */
  puestos(): (Miembro | null)[];
  /** Coloca cada placa bajo su sello; el punto va en píxeles dentro del hueco, o null para dejarlas en fila. */
  situar(punto: (puesto: number) => { x: number; y: number } | null): void;
  destruir(): void;
}

/** Lo que tarda el báculo en tocar el suelo tras pulsar Listo (escena 3D), en milisegundos. */
const GOLPE_DE_BACULO = 320;

/** El resultado ya enseñado en esta pestaña: recargar no lo repite. */
const VISTO = 'coliseo-del-sello.online.resultado-visto';
function yaVisto(clave: string, apuntar = false): boolean {
  try {
    if (apuntar) sessionStorage.setItem(VISTO, clave);
    return sessionStorage.getItem(VISTO) === clave;
  } catch {
    return false;
  }
}

/** Cuánto se queda el resultado si nadie pulsa «Seguir», en milisegundos. */
export const RESULTADO_DURA = 8000;

/**
 * Sienta a los demás sin mover a nadie: cada uno conserva su puesto aunque otro se vaya. Solo se recoloca
 * a quien se quede fuera al haber menos plazas. Devuelve el id de cada puesto de rival.
 */
export function sentar(antes: (number | null)[], miembros: Pick<Miembro, 'id' | 'yo'>[], plazas: number): (number | null)[] {
  const otros = miembros.filter((m) => !m.yo).map((m) => m.id);
  const puestos = Array.from({ length: plazas - 1 }, (_, i) => {
    const id = antes[i] ?? null;
    return id !== null && otros.includes(id) ? id : null;
  });
  for (const id of otros) {
    if (puestos.includes(id)) continue;
    const libre = puestos.indexOf(null);
    if (libre >= 0) puestos[libre] = id;
  }
  return puestos;
}

export type Estado = 'listo' | 'no-listo' | 'cambiando' | 'sin-conexion';
export const estadoDe = (m: Pick<Miembro, 'listo' | 'editando' | 'ausente'>): Estado =>
  m.ausente ? 'sin-conexion' : m.editando ? 'cambiando' : m.listo ? 'listo' : 'no-listo';

/** Cada estado, con su signo y su texto: se distinguen sin mirar el color. */
export const ESTADOS: Record<Estado, { signo: string; texto: string }> = {
  listo: { signo: '✓', texto: 'Listo' },
  'no-listo': { signo: '○', texto: 'No listo' },
  cambiando: { signo: '✎', texto: 'Cambiando…' },
  'sin-conexion': { signo: '⚠', texto: 'Sin conexión' },
};

const nombres = (lista: string[]) =>
  lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`;

/** La línea que explica por qué no ha empezado todavía. Siempre dice algo. */
export function motivoDeEspera(miembros: Miembro[], codigo: string | null): string {
  if (miembros.length < 2) return 'Hace falta alguien más.';
  const faltan = miembros.filter((m) => estadoDe(m) !== 'listo');
  if (faltan.length) {
    const otros = faltan.filter((m) => !m.yo).map((m) => m.nombre);
    if (!otros.length) return 'Te falta pulsar «Listo».';
    const yo = faltan.some((m) => m.yo);
    return `${otros.length > 1 || yo ? 'Faltan' : 'Falta'} ${nombres(yo ? [...otros, 'tú'] : otros)}.`;
  }
  if (codigo === null) return 'Empezando…';
  const anfitrion = miembros.find((m) => m.anfitrion);
  return anfitrion?.yo ? 'Todos listos: puedes empezar.' : `Esperando a que ${anfitrion?.nombre ?? 'el anfitrión'} empiece.`;
}

/** Cómo están los demás, para la franja de los selectores. */
export const SIN_CONEXION = 'Sin conexión. Reconectando…';
export const SE_FUE = 'Tu rival se ha ido.';
/** Los últimos segundos de la partida rápida, en los que la cuenta destaca y suena. */
export const APURA = 10;
export const apura = (quedan: number | null): boolean => quedan !== null && quedan <= APURA;
/** En partida rápida, quedarte solo: no hay a quién esperar. */
export const sinRival = (m: { codigo: string | null; miembros: unknown[] }): boolean => m.codigo === null && m.miembros.length === 1;

/** La cuenta de la partida rápida. Sin tu Listo, al acabar sales: no se anuncia como un comienzo. */
export function cuentaDe(miembros: Pick<Miembro, 'yo' | 'listo'>[], quedan: number | null): string {
  if (quedan === null) return '';
  return miembros.some((m) => m.yo && m.listo) ? `Empieza en ${quedan} s` : `Prepárate: ${quedan} s`;
}

/** La franja mientras se elige: cómo están los demás y lo que no puede esperar. */
export function franjaDeSala(modelo: Pick<ModeloSala, 'codigo' | 'miembros' | 'quedan' | 'reconectando'>, eraAnfitrion = false): string {
  if (modelo.reconectando) return SIN_CONEXION;
  if (sinRival(modelo)) return SE_FUE;
  const cuenta = cuentaDe(modelo.miembros, modelo.quedan);
  return franjaDe(modelo.miembros, eraAnfitrion) + (cuenta && ` · ${cuenta}`);
}

export function franjaDe(miembros: Miembro[], eraAnfitrion = false): string {
  const otros = miembros.filter((m) => !m.yo);
  const nuevo = !eraAnfitrion && miembros.some((m) => m.yo && m.anfitrion) ? 'Ahora eres el anfitrión. ' : '';
  if (!otros.length) return `${nuevo}Aún no ha entrado nadie más.`;
  return nuevo + otros.map((m) => {
    const e = estadoDe(m);
    return `${m.nombre} ${e === 'listo' ? '✓' : ESTADOS[e].texto.toLowerCase()}`;
  }).join(' · ');
}

/** Lo que ha pasado desde el repintado anterior: qué contar y qué sonido toca. */
export function novedades(antes: Miembro[], ahora: Miembro[]): { texto: string; sonido: 'entra' | 'listo' | 'todos' | null } {
  const eran = new Map(antes.map((m) => [m.id, m]));
  const son = new Set(ahora.map((m) => m.id));
  const entran = ahora.filter((m) => !eran.has(m.id)).map((m) => m.nombre);
  const salen = antes.filter((m) => !son.has(m.id)).map((m) => m.nombre);
  const todos = (lista: Miembro[]) => lista.length > 1 && lista.every((m) => estadoDe(m) === 'listo');
  const jefe = ahora.find((m) => m.anfitrion);
  const previo = antes.find((m) => m.anfitrion);
  const textos = [
    entran.length ? `${nombres(entran)} ${entran.length > 1 ? 'han entrado' : 'ha entrado'}.` : '',
    salen.length ? `${nombres(salen)} ${salen.length > 1 ? 'se han ido' : 'se ha ido'}.` : '',
    jefe && previo && previo.id !== jefe.id
      ? (jefe.yo ? 'Ahora eres el anfitrión.' : `Ahora ${jefe.nombre} es el anfitrión.`) : '',
  ].filter(Boolean);
  const encendido = ahora.some((m) => m.listo && eran.get(m.id)?.listo === false);
  return {
    texto: textos.join(' '),
    sonido: todos(ahora) && !todos(antes) ? 'todos' : encendido ? 'listo' : entran.some(() => antes.length) ? 'entra' : null,
  };
}

/** Título y clasificación del combate que acaba de terminar. */
export function resumenDe(r: ResultadoCombate): { titulo: string; motivo: string; filas: { nombre: string; yo: boolean; rondas: string; nota: string }[] } {
  const yo = r.magos.findIndex((m) => m.yo);
  const titulo = r.ganador === 'empate' ? 'Empate' : r.ganador === yo ? 'Has ganado' : `Gana ${r.magos[r.ganador].nombre}`;
  return {
    titulo,
    motivo: r.motivo === 'abandono' ? 'Por abandono.' : r.motivo === 'desconexion' ? 'Por desconexión.' : '',
    filas: [...r.magos].sort((a, b) => b.puntos - a.puntos).map((m) => ({
      nombre: m.nombre, yo: m.yo, rondas: `${m.puntos} ${m.puntos === 1 ? 'ronda' : 'rondas'}`,
      nota: m.fuera ? (r.motivo === 'abandono' ? 'abandonó' : 'se ha ido') : '',
    })),
  };
}

const poner = (el: HTMLElement, texto: string) => { if (el.textContent !== texto) el.textContent = texto; };
/** Apagado pero sin soltar el foco: con `disabled`, el navegador lo quita y acaba en cualquier otro botón. */
const apagar = (b: HTMLButtonElement, si: boolean) => { if (apagado(b) !== si) b.setAttribute('aria-disabled', String(si)); };
const apagado = (b: HTMLButtonElement) => b.getAttribute('aria-disabled') === 'true';

const COSAS = ['Personaje', 'Atuendo', 'Báculo', 'Hechizos'];

export function crearSala(config: ConfigSala): Sala {
  let modelo: ModeloSala | null = null;
  const boton = (texto: string, accion: () => void, extra: Record<string, unknown> = {}) => {
    const b: HTMLButtonElement = h('button', { type: 'button', onclick: () => { if (!apagado(b)) accion(); }, ...extra }, texto);
    return b;
  };
  const yo = () => modelo?.miembros.find((m) => m.yo);

  // --- Arriba: código, enlace y plazas ---
  const titulo = h('h2', { 'aria-current': 'step' }, 'Sala');
  const codigo = h('output', { class: 'codigo' });
  const enlace = h('input', { type: 'text', name: 'enlace', readonly: true, 'aria-label': 'Enlace de la sala', onfocus: () => enlace.select() });
  const copiado = h('span', { class: 'copiado', role: 'status' });
  const copiarEnlace = () => void copiar(enlace).then((bien) => {
    poner(copiado, bien ? 'Enlace copiado ✓' : 'Cópialo a mano: está seleccionado.');
    if (bien) return;
    ayudar(true);
    enlace.focus();
  });
  const alcance = h('span', { class: 'alcance' });
  const como = h('p', { class: 'como', hidden: true });
  const botonComo = boton('¿Cómo?', () => ayudar(Boolean(como.hidden)), { class: 'enlace-suave', 'aria-expanded': 'false' });
  const cajaEnlace = h('div', { class: 'caja-enlace', hidden: true }, como, enlace);
  // En internet no hay nada que explicar: si no se puede copiar, solo se enseña el enlace.
  let enInternet = false;
  function ayudar(si: boolean): void {
    ocultar(cajaEnlace, !si);
    ocultar(como, !si || enInternet);
    botonComo.setAttribute('aria-expanded', String(si));
  }
  const invitacion = h('div', { class: 'invitacion' },
    h('div', { class: 'fila' }, codigo, boton('Copiar enlace', copiarEnlace)),
    h('div', { class: 'fila poco' }, alcance, botonComo, copiado),
    cajaEnlace);
  const rapida = h('p', { class: 'rapida' }, 'Partida rápida');
  const elegirPlazas = ([2, 3, 4] as const).map((n) => boton(String(n), () => config.plazas(n), { 'data-plazas': n }));
  const textoPlazas = h('span', {});
  const plazas = h('div', { class: 'plazas', role: 'group', 'aria-label': 'Cuántos magos' }, textoPlazas, ...elegirPlazas);
  const arriba = h('header', { class: 'sala-arriba' }, titulo, invitacion, rapida, plazas);

  // --- En medio: una placa por sitio ---
  const placas = Array.from({ length: 4 }, () => {
    const quien = h('span', {});
    const tu = h('span', { class: 'tu' }, '(tú)');
    const nombre = h('b', {}, quien, tu);
    const marcas = h('small', {});
    const signo = h('i', { 'aria-hidden': 'true' });
    const estado = h('span', {});
    const linea = h('p', { class: 'estado' }, signo, estado);
    const invitar = boton('Invitar', copiarEnlace, { class: 'invitar' });
    const libre = h('span', { class: 'libre' }, 'Libre');
    const placa = h('div', { class: 'placa-sala' }, nombre, marcas, linea, invitar, libre);
    const raiz = h('li', {}, placa);
    return { raiz, placa, quien, tu, nombre, marcas, signo, estado, linea, invitar, libre };
  });
  const lista = h('ul', { class: 'sala-placas' }, ...placas.map((p) => p.raiz));
  const aviso = h('p', { class: 'sala-aviso', role: 'status' });
  const fallo = h('p', { class: 'fallo', role: 'alert', hidden: true });
  const hueco = h('div', { class: 'hueco-duelo' });
  const centro = h('div', { class: 'sala-centro' }, fallo, aviso, hueco, lista);

  // --- Abajo: tus cosas y el Listo ---
  const cosas = COSAS.map((nombre, i) => {
    const vista = h('span', { class: i === 3 ? 'sellos' : 'mini', 'aria-hidden': 'true' });
    return { vista, boton: h('button', { type: 'button', class: 'cosa', onclick: () => config.editar(i) }, vista, h('span', {}, nombre)) };
  });
  let vestido = '';
  function ensenarEquipo(): void {
    const e = config.equipo;
    const firma = JSON.stringify([e.personaje, e.sombrero, e.ropaje, e.botas, e.baculo, e.inventarios]);
    if (firma === vestido) return;
    vestido = firma;
    const fotos: [TipoMiniatura, string][] = [['personaje', e.personaje], ['ropaje', e.ropaje], ['baculo', e.baculo]];
    fotos.forEach(([tipo, id], i) => {
      const img = h('img', { alt: '' });
      cosas[i].vista.replaceChildren(img);
      void miniatura(tipo, id).then((url) => { img.src = url; });
    });
    cosas[3].vista.replaceChildren(...[...new Set(equipados(e))].slice(0, 4).flatMap((id) => {
      const x = hechizoPorId(id);
      return x ? [sello({ elemento: x.elemento, id }).raiz] : [];
    }));
  }

  const motivo = h('p', { class: 'porque', role: 'status' });
  const listo = boton('Listo', () => config.listo(!yo()?.listo), { class: 'listo' });
  const empezar = boton('Empezar', () => config.empezar(), { class: 'empezar' });
  const otro = boton('Buscar otro', () => config.buscarOtro(modelo!.plazas), { class: 'principal listo' });
  const pregunta = h('div', { class: 'seguro', role: 'group', 'aria-label': '¿Salir de la sala?', hidden: true });
  // Sin rival no queda nada que perder: se sale sin preguntar.
  const salir = boton('Salir de la sala', () => (modelo && sinRival(modelo) ? config.salir() : preguntar(true)), { class: 'salir', 'data-volver': true });
  const meQuedo = boton('Me quedo', () => preguntar(false), { class: 'principal', 'data-volver': true });
  pregunta.append(h('p', {}, '¿Salir de la sala?'), h('div', { class: 'fila' }, meQuedo, boton('Salir', () => config.salir())));
  function preguntar(si: boolean): void {
    ocultar(pregunta, !si);
    ocultar(salir, si);
    // `data-volver` solo en uno: B y Esc deshacen la pregunta en vez de volver a hacerla.
    salir.toggleAttribute('data-volver', !si);
    (si ? meQuedo : salir).focus();
  }
  const abajo = h('footer', { class: 'sala-abajo', 'data-fila': true },
    h('div', { class: 'tus-cosas', role: 'group', 'aria-label': 'Tus cosas' }, ...cosas.map((c) => c.boton)),
    h('div', { class: 'marcha' }, motivo, h('div', { class: 'fila' }, listo, empezar, otro), salir, pregunta));

  // --- El resultado, encima ---
  const resTitulo = h('h2', { 'aria-current': 'step' });
  const resMotivo = h('p', {});
  const resFilas = h('ol', { class: 'clasificacion' });
  const seguir = boton('Seguir', () => cerrarResultado(), { class: 'principal', 'data-volver': true });
  const resultado = h('div', { class: 'sala-resultado', hidden: true },
    h('div', { class: 'marco panel', role: 'dialog', 'aria-label': 'Resultado del combate' }, resTitulo, resMotivo, resFilas, seguir));
  let visto = '';
  /** La cuenta suena una vez. */
  let avisado = false;
  let olvido: ReturnType<typeof setTimeout> | undefined;
  let abierto: ResultadoCombate | null = null;
  let reloj: ReturnType<typeof setTimeout> | undefined;
  function tapar(si: boolean): void {
    for (const el of [arriba, centro, abajo]) el.inert = si;
    ocultar(resultado, !si);
    // La arena deja sitio al panel: el hueco se estrecha y la celebración no queda detrás.
    raiz.classList.toggle('celebrando', si);
  }
  function cerrarResultado(): void {
    if (!abierto) return;
    clearTimeout(reloj);
    abierto = null;
    tapar(false);
    (apagado(listo) ? cosas[0].boton : listo).focus({ preventScroll: true });
    config.alResultado();
  }
  function abrirResultado(r: ResultadoCombate): void {
    visto = r.id;
    yaVisto(r.id, true);
    abierto = r;
    const { titulo, motivo, filas } = resumenDe(r);
    poner(resTitulo, titulo);
    poner(resMotivo, motivo);
    ocultar(resMotivo, !motivo);
    resFilas.replaceChildren(...filas.map((f) =>
      h('li', {}, h('b', {}, `${f.nombre}${f.yo ? ' (tú)' : ''}`), h('small', {}, f.nota), h('span', {}, f.rondas))));
    tapar(true);
    seguir.focus({ preventScroll: true });
    clearTimeout(reloj);
    reloj = setTimeout(cerrarResultado, RESULTADO_DURA);
  }

  const raiz = h('div', { class: 'sala' }, arriba, centro, abajo, resultado);
  let rivales: (number | null)[] = [];
  const sentados = (): (Miembro | null)[] => !modelo ? [] : [
    modelo.miembros.find((m) => m.yo) ?? null,
    ...rivales.map((id) => modelo!.miembros.find((m) => m.id === id) ?? null),
  ];

  function pintar(nuevo: ModeloSala, error: string): void {
    const tenia = raiz.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    const antes = modelo?.miembros ?? [];
    modelo = nuevo;
    const { miembros, ultimo } = nuevo;
    const mio = miembros.find((m) => m.yo);
    const manda = Boolean(mio?.anfitrion) && nuevo.codigo !== null;
    const solo = sinRival(nuevo);
    const corte = nuevo.reconectando;

    ocultar(invitacion, nuevo.codigo === null);
    ocultar(rapida, nuevo.codigo !== null);
    ocultar(plazas, nuevo.codigo === null);
    if (nuevo.codigo !== null) {
      poner(codigo, nuevo.codigo);
      const e = enlaceDeSala(nuevo.codigo, location.href, config.acceso());
      if (enlace.value !== e.url) enlace.value = e.url;
      enInternet = e.alcance === 'internet';
      ocultar(alcance, enInternet);
      ocultar(botonComo, enInternet);
      poner(alcance, enInternet ? '' : e.alcance === 'red' ? 'Para quien esté en tu wifi.' : 'Solo en este ordenador.');
      poner(como, enInternet ? '' : e.alcance === 'red'
        ? `Manda el enlace a quien esté en tu misma red.${e.otras.length ? ` Si no le abre, prueba con: ${e.otras.join(' · ')}` : ''}`
        : 'Para jugar en la red de casa, cierra el servidor y ábrelo con «npm run servidor:red».');
    }
    poner(textoPlazas, manda ? 'Magos' : `${nuevo.plazas} magos`);
    elegirPlazas.forEach((b) => {
      const n = Number(b.dataset.plazas);
      ocultar(b, !manda);
      apagar(b, corte || n < miembros.length);
      b.setAttribute('aria-pressed', String(n === nuevo.plazas));
    });

    rivales = sentar(rivales, miembros, nuevo.plazas);
    const fila = sentados();
    placas.forEach((p, i) => {
      const m = fila[i] ?? null;
      // Sin rival no se enseñan sitios «Libre».
      ocultar(p.raiz, i >= nuevo.plazas || (solo && !m));
      ocultar(p.nombre, !m);
      ocultar(p.marcas, !m);
      ocultar(p.linea, !m);
      ocultar(p.invitar, Boolean(m) || nuevo.codigo === null);
      ocultar(p.libre, Boolean(m) || nuevo.codigo !== null);
      const clase = m ? estadoDe(m) : 'vacio';
      if (p.raiz.dataset.estado !== clase) p.raiz.dataset.estado = clase;
      if (!m) return;
      poner(p.quien, m.nombre);
      ocultar(p.tu, !m.yo);
      poner(p.marcas, [m.anfitrion && nuevo.codigo !== null ? '♛ Anfitrión' : '',
        m.victorias ? `${m.victorias} ${m.victorias === 1 ? 'victoria' : 'victorias'}` : ''].filter(Boolean).join(' · '));
      poner(p.signo, ESTADOS[estadoDe(m)].signo);
      poner(p.estado, ESTADOS[estadoDe(m)].texto);
    });

    ensenarEquipo();
    const estoyListo = Boolean(mio?.listo);
    const conHechizos = equipados(config.equipo).length > 0;
    poner(listo, estoyListo ? 'No estoy listo' : 'Listo');
    listo.classList.toggle('principal', !estoyListo);
    ocultar(listo, solo);
    apagar(listo, corte || (!estoyListo && !conHechizos));
    ocultar(otro, !solo);
    apagar(otro, corte);
    ocultar(empezar, !manda);
    apagar(empezar, corte || !nuevo.puedoEmpezar);
    empezar.classList.toggle('principal', estoyListo);
    const texto = cuentaDe(miembros, nuevo.quedan);
    const cuenta = texto && ` ${texto}.`;
    poner(motivo, solo ? SE_FUE
      : `${conHechizos ? motivoDeEspera(miembros, nuevo.codigo) : 'Equipa al menos un hechizo para estar listo.'}${cuenta}`);
    motivo.classList.toggle('apura', apura(nuevo.quedan));
    if (apura(nuevo.quedan) && !avisado) sonido.interfaz('cartel');
    avisado = apura(nuevo.quedan);

    const problema = corte ? SIN_CONEXION : error;
    poner(fallo, problema);
    ocultar(fallo, !problema);
    if (antes.length) {
      const n = novedades(antes, miembros);
      if (n.texto) {
        poner(aviso, n.texto);
        clearTimeout(olvido);
        olvido = setTimeout(() => poner(aviso, ''), 6000);
      }
      // El golpe del Listo suena cuando el báculo toca el suelo y se enciende el sello.
      const { sonido: cual } = n;
      if (cual === 'entra') sonido.interfaz(cual);
      else if (cual) setTimeout(() => sonido.interfaz(cual), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : GOLPE_DE_BACULO);
    }
    // Si el botón con el foco ha desaparecido, a «Listo»: nunca a «Salir de la sala».
    if (tenia?.closest('[hidden]')) (solo ? otro : listo).focus({ preventScroll: true });
    if (ultimo && ultimo.id !== visto && ultimo.magos.some((m) => m.yo) && !yaVisto(ultimo.id)) abrirResultado(ultimo);
  }

  return {
    puestos: sentados,
    raiz,
    hueco,
    pintar,
    resultado: () => abierto,
    situar(punto) {
      const sitios = placas.map((p, i) => (p.raiz.hidden ? null : punto(i)));
      // Cada placa, como mucho lo que separa a dos sellos vecinos: en una ventana estrecha no se pisan.
      const equis = sitios.flatMap((s) => (s ? [s.x] : [])).sort((a, b) => a - b);
      const paso = Math.min(...equis.slice(1).map((x, i) => x - equis[i]));
      const tope = Number.isFinite(paso) ? `${Math.floor(paso) - 6}px` : '';
      placas.forEach(({ raiz }, i) => {
        const donde = sitios[i];
        raiz.classList.toggle('anclada', donde !== null);
        const estilo = {
          left: donde ? `${hueco.offsetLeft + donde.x}px` : '', top: donde ? `${hueco.offsetTop + donde.y}px` : '',
          maxWidth: donde ? tope : '',
        };
        for (const clave of ['left', 'top', 'maxWidth'] as const) if (raiz.style[clave] !== estilo[clave]) raiz.style[clave] = estilo[clave];
      });
    },
    destruir() {
      clearTimeout(reloj);
      clearTimeout(olvido);
      raiz.remove();
    },
  };
}
