/** La ventana de ajustes, igual en la preparación y en la pausa. Todo se aplica y se guarda al momento. */
import {
  ACCIONES, ACCIONES_MANDO, BOTON_PAUSA, CANALES, NOMBRES_ACCION, RANGOS, ajustes, asignarBoton, asignarTecla,
  cambiarAjustes, restablecer, teclaProhibida, CALIDADES, type Accion, type AccionMando, type Ajustes,
} from '../entrada/ajustes';
import { leerMando } from '../entrada/mando';
import { nombreBoton, nombreTecla, verMando } from '../entrada/nombres';
import { SENSIBILIDAD, ponerSensibilidad, sensibilidad } from '../entrada/sensibilidad';
import { h } from './dom';
import { ponerCalidad } from '../render/calidad';
import { capturarBoton } from './menuMando';
import { aplicarTamanoCombate, muestraCombate } from './tamano';
import { aplicarVolumenes, sonido } from './sonido';
import { numero } from './textos';

type Pestana = 'raton' | 'teclado' | 'mando' | 'sonido' | 'interfaz';
const NOMBRES_CANAL = { general: 'General', efectos: 'Efectos', ambiente: 'Ambiente', interfaz: 'Interfaz' };
const PESTANAS: [Pestana, string][] = [['raton', 'Ratón'], ['teclado', 'Teclado'], ['mando', 'Mando'], ['sonido', 'Sonido'], ['interfaz', 'Interfaz']];

export const ajustesAbiertos = (): boolean => document.querySelector('.ajustes') !== null;

function deslizador(
  texto: string, rango: { minimo: number; maximo: number; paso: number }, valor: number,
  formato: (v: number) => string, poner: (v: number) => void,
): HTMLElement {
  const cifra = h('output', {}, formato(valor));
  const entrada = h('input', { type: 'range', min: rango.minimo, max: rango.maximo, step: rango.paso, 'aria-label': texto });
  entrada.value = String(valor);
  entrada.addEventListener('input', () => {
    poner(Number(entrada.value));
    cifra.textContent = formato(Number(entrada.value));
  });
  return h('label', { class: 'deslizador' }, h('span', {}, texto, ' ', cifra), entrada);
}

const veces = (v: number) => `× ${numero(v)}`;
const tanto = (v: number) => `${Math.round(v * 100)} %`;

function casilla(texto: string, marcada: boolean, poner: (v: boolean) => void): HTMLElement {
  const boton = h('button', { class: 'casilla', role: 'switch', 'aria-checked': String(marcada) },
    h('span', {}, texto), h('b', {}, marcada ? 'Sí' : 'No'));
  boton.addEventListener('click', () => {
    const nueva = boton.getAttribute('aria-checked') !== 'true';
    boton.setAttribute('aria-checked', String(nueva));
    boton.lastElementChild!.textContent = nueva ? 'Sí' : 'No';
    poner(nueva);
  });
  return boton;
}

const NOMBRES_CALIDAD = { auto: 'Automática', alta: 'Alta', baja: 'Baja' };

function elegirCalidad(elegida: Ajustes['graficos']['calidad']): HTMLElement {
  const botones = CALIDADES.map((valor) => h('button', { type: 'button', 'data-calidad': valor }, NOMBRES_CALIDAD[valor]));
  const marcar = (v: string) => botones.forEach((b) => {
    if (b.dataset.calidad === v) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  botones.forEach((b) => b.addEventListener('click', () => {
    const valor = b.dataset.calidad as Ajustes['graficos']['calidad'];
    cambiarAjustes((x) => (x.graficos.calidad = valor));
    ponerCalidad(valor);
    marcar(valor);
  }));
  marcar(elegida);
  return h('div', { class: 'calidad', role: 'group', 'aria-label': 'Calidad' },
    h('span', {}, 'Calidad'), h('nav', { class: 'pestanas' }, ...botones));
}

export function abrirAjustes(donde: HTMLElement, alCerrar: () => void = () => {}): void {
  if (ajustesAbiertos()) return;
  const volverA = document.activeElement as HTMLElement | null;
  let pestana: Pestana = 'raton';
  let cancelarCaptura: (() => void) | null = null;
  let mandoVisto = '';

  const pestanas = h('nav', { class: 'pestanas' });
  const cuerpo = h('div', { class: 'cuerpo-ajustes' });
  const aviso = h('p', { class: 'aviso-ajustes', role: 'status' });
  const ventana = h('div', { class: 'ajustes', role: 'dialog', 'aria-label': 'Ajustes' },
    h('div', {},
      h('header', {}, h('h2', {}, 'Ajustes'), pestanas),
      cuerpo,
      aviso,
      h('footer', {},
        h('button', { onclick: () => { restablecer(pestana); ponerCalidad(ajustes().graficos.calidad); aplicarVolumenes(); aplicarTamanoCombate(); aviso.textContent = 'Valores iniciales restaurados'; pintar(); } }, 'Restablecer'),
        h('button', { class: 'principal', 'data-volver': true, onclick: () => cerrar() }, 'Cerrar'))));

  const cambiar = (cambio: (a: Ajustes) => void) => void cambiarAjustes(cambio);

  /** Espera la tecla, el botón del ratón o el del mando para una acción. */
  function esperar(boton: HTMLButtonElement, texto: string, escuchar: (fin: (mensaje: string) => void, signal: AbortSignal) => void): void {
    cancelarCaptura?.();
    const control = new AbortController();
    const antes = boton.textContent;
    boton.textContent = texto;
    boton.classList.add('esperando');
    const fin = (mensaje: string) => {
      control.abort();
      capturarBoton(null);
      cancelarCaptura = null;
      aviso.textContent = mensaje;
      const clave = boton.dataset.accion;
      boton.textContent = antes;
      pintar();
      cuerpo.querySelector<HTMLElement>(`[data-accion="${clave}"]`)?.focus();
    };
    cancelarCaptura = () => fin('');
    escuchar(fin, control.signal);
  }

  const avisoCambio = <A extends Accion>(accion: A, otra: A | null) =>
    otra ? `«${NOMBRES_ACCION[accion]}» y «${NOMBRES_ACCION[otra]}» se han intercambiado` : '';

  function filaTecla(accion: Accion): HTMLElement {
    const boton = h('button', { class: 'tecla', 'data-accion': accion }, nombreTecla(ajustes().teclas[accion]));
    boton.addEventListener('click', () => esperar(boton, 'Pulsa… (Esc cancela)', (fin, signal) => {
      const asignar = (codigo: string) => fin(avisoCambio(accion, asignarTecla(accion, codigo)));
      addEventListener('keydown', (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        if (e.code === 'Escape') fin('');
        // Se avisa y se sigue esperando.
        else if (teclaProhibida(e.code)) {
          sonido.interfaz('error');
          aviso.textContent = 'Ctrl, Alt y Windows no se pueden usar: con otra tecla mandan al navegador. Pulsa otra.';
        }
        else asignar(e.code);
      }, { capture: true, signal });
      addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        // El clic que completa la asignación no debe pulsar lo que haya debajo, ni volver atrás.
        const tragar = (suceso: Event) => { suceso.preventDefault(); suceso.stopImmediatePropagation(); };
        const soltar = () => setTimeout(() => {
          for (const tipo of ['mouseup', 'click', 'auxclick', 'contextmenu']) removeEventListener(tipo, tragar, true);
        });
        // Antes que `tragar`, que no deja pasar el suceso a los oyentes siguientes.
        addEventListener('mouseup', soltar, { capture: true, once: true });
        for (const tipo of ['mouseup', 'click', 'auxclick', 'contextmenu']) addEventListener(tipo, tragar, true);
        asignar(`Mouse${e.button}`);
      }, { capture: true, signal });
      // Con el mando no se puede escribir una tecla: B o Menú cancelan.
      capturarBoton((pulsado) => (pulsado === 1 || pulsado === BOTON_PAUSA) && fin(''));
    }));
    return h('div', { class: 'asignacion' }, h('span', {}, NOMBRES_ACCION[accion]), boton);
  }

  function filaBoton(accion: AccionMando, conectado: boolean): HTMLElement {
    const boton = h('button', { class: 'tecla', 'data-accion': accion, disabled: !conectado },
      ajustes().mando.botones[accion].map(nombreBoton).join(' o '));
    boton.addEventListener('click', () => esperar(boton, 'Pulsa un botón…', (fin) => {
      capturarBoton((pulsado) =>
        fin(pulsado === BOTON_PAUSA ? '' : avisoCambio(accion, asignarBoton(accion, pulsado))));
    }));
    return h('div', { class: 'asignacion' }, h('span', {}, NOMBRES_ACCION[accion]), boton);
  }

  function contenido(): HTMLElement[] {
    const a = ajustes();
    if (pestana === 'raton') {
      return [h('div', { class: 'una' },
        deslizador('Sensibilidad', SENSIBILIDAD, sensibilidad(), veces, ponerSensibilidad),
        deslizador('Sensibilidad vertical', RANGOS.ratonVertical, a.raton.vertical, veces,
          (v) => cambiar((x) => (x.raton.vertical = v))),
        casilla('Invertir eje vertical', a.raton.invertir, (v) => cambiar((x) => (x.raton.invertir = v))))];
    }
    if (pestana === 'teclado') {
      return [
        h('p', { class: 'nota' }, 'Pulsa una acción y después la tecla o el botón del ratón. Esc es la pausa.'),
        h('div', { class: 'dos' }, h('div', {}, ...ACCIONES.slice(0, 7).map(filaTecla)), h('div', {}, ...ACCIONES.slice(7).map(filaTecla))),
      ];
    }
    if (pestana === 'sonido') {
      return [h('div', { class: 'una' },
        ...CANALES.map((canal) => deslizador(NOMBRES_CANAL[canal], RANGOS[canal], a.sonido[canal], tanto, (v) => {
          cambiar((x) => (x.sonido[canal] = v));
          aplicarVolumenes();
          // El general se oye con el sonido de la interfaz.
          sonido.muestra(canal === 'general' ? 'interfaz' : canal);
        })),
        casilla('Silenciar', a.sonido.silencio, (v) => {
          cambiar((x) => (x.sonido.silencio = v));
          aplicarVolumenes();
        }))];
    }
    if (pestana === 'interfaz') {
      return [h('div', { class: 'una' },
        deslizador('Tamaño de la interfaz en combate', RANGOS.combate, a.interfaz.combate, tanto, (v) => {
          cambiar((x) => (x.interfaz.combate = v));
          aplicarTamanoCombate();
        }), elegirCalidad(a.graficos.calidad)), muestraCombate()];
    }
    const lectura = leerMando();
    if (lectura) verMando(lectura.id);
    mandoVisto = lectura?.id ?? '';
    const estado = !lectura
      ? 'No se detecta ningún mando. Conéctalo y pulsa cualquier botón: el navegador no lo muestra hasta entonces.'
      : lectura.estandar
        ? `Mando: ${lectura.id}`
        : `Mando: ${lectura.id}. No usa la disposición estándar: algún botón puede no coincidir.`;
    return [
      h('p', { class: 'nota estado-mando' }, estado),
      h('div', { class: 'dos' },
        h('div', {},
          deslizador('Sensibilidad horizontal', RANGOS.mando, a.mando.horizontal, veces, (v) => cambiar((x) => (x.mando.horizontal = v))),
          deslizador('Sensibilidad vertical', RANGOS.mando, a.mando.vertical, veces, (v) => cambiar((x) => (x.mando.vertical = v))),
          deslizador('Zona muerta: palanca izquierda', RANGOS.zona, a.mando.zonaIzquierda, tanto, (v) => cambiar((x) => (x.mando.zonaIzquierda = v))),
          deslizador('Zona muerta: palanca derecha', RANGOS.zona, a.mando.zonaDerecha, tanto, (v) => cambiar((x) => (x.mando.zonaDerecha = v))),
          casilla('Invertir eje vertical', a.mando.invertir, (v) => cambiar((x) => (x.mando.invertir = v))),
          h('p', { class: 'nota' }, `Palanca izquierda: moverse. Derecha: apuntar. ${nombreBoton(BOTON_PAUSA)}: pausa.`)),
        h('div', {}, ...ACCIONES_MANDO.map((accion) => filaBoton(accion, lectura !== null)))),
    ];
  }

  function pintar(): void {
    pestanas.replaceChildren(...PESTANAS.map(([id, nombre]) =>
      h('button', {
        'aria-current': id === pestana ? 'page' : undefined,
        'data-pestana': id,
        onclick: () => {
          cancelarCaptura?.();
          pestana = id;
          aviso.textContent = '';
          pintar();
          pestanas.querySelector<HTMLElement>(`[data-pestana="${id}"]`)?.focus();
        },
      }, nombre)));
    cuerpo.replaceChildren(...contenido());
  }

  const control = new AbortController();
  addEventListener('keydown', (e) => {
    // Durante una asignación, Esc cancela en su propio oyente.
    if (e.code !== 'Escape' || cancelarCaptura) return;
    e.stopImmediatePropagation();
    if (e.repeat) return;
    sonido.interfaz('volver');
    cerrar();
  }, { capture: true, signal: control.signal });
  const conexion = () => {
    if (pestana === 'mando' && (leerMando()?.id ?? '') !== mandoVisto) {
      cancelarCaptura?.();
      pintar();
    }
  };
  addEventListener('gamepadconnected', conexion, { signal: control.signal });
  addEventListener('gamepaddisconnected', conexion, { signal: control.signal });

  function cerrar(): void {
    cancelarCaptura?.();
    control.abort();
    ventana.remove();
    alCerrar();
    if (volverA?.isConnected) volverA.focus();
  }

  pintar();
  donde.append(ventana);
}
