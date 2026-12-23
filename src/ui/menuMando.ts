/**
 * Un único bucle que mira el mando fuera de la partida: anota qué se ha usado y mueve el foco
 * por el menú que esté delante (ajustes, pausa o preparación). `data-volver` marca el botón de B.
 */
import { ajustes } from '../entrada/ajustes';
import { usar, alCambiarDispositivo, moverRaton, mirarMando, dispositivo } from '../entrada/dispositivo';
import { leerMando } from '../entrada/mando';
import { crearRepeticion, direccionDe, masCercana, siguiente, type Caja, type Direccion } from '../entrada/navegacion';
import { ponerDisposicion, verMando } from '../entrada/nombres';
import { sonido } from './sonido';
import { refrescarTeclas } from './teclas';

// En orden: manda el primero que haya en pantalla.
const MENUS = [
  '.ajustes', '.partida .pausa:not([hidden]) .abandono', '.partida .pausa:not([hidden])', '.sala-resultado:not([hidden])', '.capa', '.eleccion', '.menu .confirmar:not([hidden])', '.menu', '.preparar:not([hidden])',
];
const ENFOCABLES = 'button:not(:disabled), input:not(:disabled)';

/** Mientras se espera un botón para asignarlo, los pulsos van aquí y no mueven el foco. */
let captura: ((boton: number) => void) | null = null;
export function capturarBoton(oyente: ((boton: number) => void) | null): void {
  captura = oyente;
}

const menuActivo = (): HTMLElement | null => {
  for (const selector of MENUS) {
    const menu = document.querySelector<HTMLElement>(selector);
    if (menu) return menu;
  }
  return null;
};

const enfocables = (menu: HTMLElement) =>
  [...menu.querySelectorAll<HTMLElement>(ENFOCABLES)].filter((el) => el.getClientRects().length);

const caja = (el: Element): Caja => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, ancho: r.width, alto: r.height };
};

let ultima: Caja | null = null;

/** Lo elegido en cada selector: el mago, la prenda, el báculo, el hueco actual o la mejora. */
const ELEGIDO = ['.hueco.activo .contenido', '.pieza[aria-pressed=true]', '.carta[aria-pressed=true]',
  '.mejorable[aria-pressed=true]'].map((s) => `main ${s}`).join(', ');

/** Dónde empieza el foco al abrirse una pantalla. */
function preferido(menu: HTMLElement): HTMLElement | undefined {
  const selector = menu.matches('.ajustes') ? '[aria-current]'
    : menu.matches('.preparar') ? ELEGIDO
      : menu.matches('.eleccion') ? '[aria-pressed=true]' : '.principal';
  const lista = enfocables(menu);
  return lista.find((el) => el.matches(selector)) ?? lista.find((el) => el.matches('.principal')) ?? lista[0];
}

const conFoco = (menu: HTMLElement): HTMLElement | null => {
  const actual = document.activeElement as HTMLElement | null;
  return actual && actual !== document.body && menu.contains(actual) && !actual.matches(':disabled')
    && actual.getClientRects().length ? actual : null;
};

/** Ventanas que se abren encima: al cerrarlas, el foco vuelve a donde estaba. */
const ENCIMA = '.ajustes, .abandono, .confirmar';
let visto: { menu: HTMLElement; paso: string } | null = null;

/** Con teclado o mando, toda pantalla se abre (y se queda) con el foco a la vista. */
function vigilarFoco(): void {
  const menu = menuActivo();
  if (!menu) {
    visto = null;
    return;
  }
  const paso = menu.querySelector('[aria-current=step]')?.textContent ?? '';
  const nueva = menu !== visto?.menu || paso !== visto.paso;
  const volviendo = nueva && visto?.menu !== menu && visto?.menu.matches(ENCIMA);
  visto = { menu, paso };
  if (nueva && !(volviendo && conFoco(menu))) {
    ultima = null;
    enfocar(preferido(menu));
  } else if (!conFoco(menu)) recuperar(menu);
}

function enfocar(el: HTMLElement | undefined): void {
  if (!el) return;
  el.focus();
  el.scrollIntoView({ block: 'nearest' });
  ultima = caja(el);
}

/** El foco actual dentro del menú; si se perdió al repintar, el más cercano a donde estaba. */
function recuperar(menu: HTMLElement): HTMLElement | null {
  const actual = document.activeElement as HTMLElement | null;
  if (actual && actual !== document.body && menu.contains(actual) && !actual.matches(':disabled')) return actual;
  const lista = enfocables(menu);
  const cerca = ultima ? masCercana(ultima, lista.map(caja)) : null;
  enfocar(cerca !== null ? lista[cerca] : preferido(menu));
  return null;
}

function mover(menu: HTMLElement, direccion: Direccion): void {
  const actual = recuperar(menu);
  if (!actual) return;
  if (actual instanceof HTMLInputElement && actual.type === 'range' && (direccion === 'izquierda' || direccion === 'derecha')) {
    if (direccion === 'derecha') actual.stepUp();
    else actual.stepDown();
    actual.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  let lista = enfocables(menu).filter((el) => el !== actual);
  let i: number | null = null;
  // En una barra (`data-fila`), izquierda y derecha no se escapan a lo de arriba mientras quede algo en ella.
  const fila = direccion === 'izquierda' || direccion === 'derecha' ? actual.closest('[data-fila]') : null;
  if (fila) {
    const suyos = lista.filter((el) => fila.contains(el));
    i = siguiente(caja(actual), suyos.map(caja), direccion);
    if (i !== null) lista = suyos;
  }
  i ??= siguiente(caja(actual), lista.map(caja), direccion);
  if (i === null) return;
  enfocar(lista[i]);
  sonido.interfaz('mover');
}

function aceptar(menu: HTMLElement): void {
  // Sin foco previo, A actúa a la primera solo sobre el botón principal, que ya se ve resaltado.
  const actual = recuperar(menu) ??
    (document.activeElement?.matches('.principal') ? (document.activeElement as HTMLElement) : null);
  if (!actual) return;
  ultima = caja(actual);
  actual.click();
  const despues = menuActivo();
  if (!despues) return;
  // Menú nuevo: el foco empieza en su sitio, no donde estaba el botón anterior.
  if (despues !== menu) {
    ultima = null;
    (document.activeElement as HTMLElement | null)?.blur();
  }
  recuperar(despues);
}

let iniciado = false;

export function iniciarMando(): void {
  if (iniciado) return;
  iniciado = true;

  // Con ratón no se pinta ningún marco de foco (tema.css); se arranca así hasta que se toque otra cosa.
  let modo: 'raton' | 'teclado' | 'mando' = 'raton';
  const usando = (nuevo: typeof modo) => {
    if (nuevo === modo) return;
    modo = nuevo;
    // Al dejar el ratón, el foco se coloca de nuevo en lo elegido.
    visto = null;
    document.documentElement.classList.toggle('con-raton', nuevo === 'raton');
  };
  document.documentElement.classList.add('con-raton');
  addEventListener('keydown', (e) => {
    usar('teclado');
    // Solo las teclas de moverse por un menú. Esc no cuenta (es como se pausa jugando con ratón),
    // ni las que se pulsan en combate, donde no hay menú delante.
    if (/^(Tab|Arrow|Enter|Space)/.test(e.code) && menuActivo()) usando('teclado');
  }, true);
  addEventListener('mousedown', (e) => {
    if (!e.isTrusted) return;
    usar('teclado');
    usando('raton');
  }, true);
  addEventListener('mousemove', (e) => {
    const jugando = Boolean(document.querySelector('.partida') && !menuActivo());
    moverRaton(e.movementX, e.movementY, jugando && !document.pointerLockElement);
    if (e.movementX || e.movementY) usando('raton');
  }, true);
  // En los selectores, flechas y Esc hacen lo mismo que la cruceta y B (el menú y la pausa llevan lo suyo).
  const FLECHAS: Record<string, Direccion> = { ArrowLeft: 'izquierda', ArrowRight: 'derecha', ArrowUp: 'arriba', ArrowDown: 'abajo' };
  addEventListener('keydown', (e) => {
    const menu = menuActivo();
    if (e.defaultPrevented || !menu?.matches('.preparar, .online, .sala-resultado')) return;
    if (e.code === 'Escape') {
      if (!e.repeat) menu.querySelector<HTMLButtonElement>('[data-volver]:not(:disabled)')?.click();
      return;
    }
    const direccion = FLECHAS[e.code];
    if (!direccion) return;
    // En un campo de texto, izquierda y derecha mueven el cursor.
    if (e.target instanceof HTMLInputElement && e.target.type === 'text' && (direccion === 'izquierda' || direccion === 'derecha')) return;
    e.preventDefault();
    mover(menu, direccion);
  });
  alCambiarDispositivo((d) => document.documentElement.classList.toggle('con-mando', d === 'mando'));

  // La letra de cada tecla según el teclado de quien juega, si el navegador lo cuenta.
  const teclado = (navigator as Navigator & { keyboard?: { getLayoutMap?(): Promise<Map<string, string>> } }).keyboard;
  teclado?.getLayoutMap?.().then((mapa) => ponerDisposicion(mapa)).catch(() => {});

  const repetir = crearRepeticion();
  let previos: boolean[] = [];
  let anterior = performance.now();

  const fotograma = (ahora: number) => {
    requestAnimationFrame(fotograma);
    const dt = Math.min(0.1, (ahora - anterior) / 1000);
    anterior = ahora;
    // Ajustes cambiados, mando recién usado: las etiquetas de cualquier pantalla se reescriben.
    refrescarTeclas(document);
    if (modo !== 'raton') vigilarFoco();
    const lectura = leerMando();
    if (!lectura) {
      previos = [];
      return;
    }
    verMando(lectura.id);
    const nuevos = lectura.botones.flatMap((pulsado, i) => (pulsado && !previos[i] ? [i] : []));
    previos = lectura.botones;
    if (nuevos.length) sonido.desbloquear();
    const { zonaIzquierda, zonaDerecha } = ajustes().mando;
    mirarMando(nuevos, lectura.ejes, zonaIzquierda, zonaDerecha);

    if (captura) {
      repetir(null, dt);
      if (nuevos.length) captura(nuevos[0]);
      return;
    }
    const menu = menuActivo();
    const direccion = repetir(direccionDe(lectura.botones, lectura.ejes), dt);
    if (nuevos.length || direccion) usando('mando');
    if (!menu || dispositivo() !== 'mando') return;
    if (direccion) mover(menu, direccion);
    else if (nuevos.includes(0)) aceptar(menu);
    else if (nuevos.includes(1)) menu.querySelector<HTMLButtonElement>('[data-volver]:not(:disabled)')?.click();
  };
  requestAnimationFrame(fotograma);
}
