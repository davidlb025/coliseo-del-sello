/** La única instancia de sonido, para menús y partida, y los sonidos de la interfaz. */
import { ajustes } from '../entrada/ajustes';
import { dispositivo } from '../entrada/dispositivo';
import type { Situacion } from '../red/tipos';
import { crearSonido, type SonidoInterfaz } from '../sonido';

export const sonido = crearSonido();
export const aplicarVolumenes = (): void => sonido.volumenes(ajustes().sonido);

/** Entre dos «mover» del ratón: barrer el catálogo no puede ser una ametralladora. */
const PAUSA_RATON = 160;
/** Tras un clic la pantalla se repinta bajo el cursor: ese «encima» no suena. */
const TRAS_CLIC = 250;

export function sonidoDeBoton(boton: { matches(selector: string): boolean }): SonidoInterfaz | null {
  // Los que ya suenan por su cuenta (mejorar y devolver) no añaden el clic.
  if (boton.matches('[data-suena="propio"], [aria-disabled="true"]')) return null;
  if (boton.matches('[data-volver], .quitar')) return 'volver';
  if (boton.matches('.catalogo button, [data-suena="equipar"]')) return 'equipar';
  return 'aceptar';
}

/** Decide si el ratón encima de un botón suena. `ahora` en milisegundos. */
export function crearEncima(): { encima(boton: object, ahora: number): boolean; clic(ahora: number): void } {
  let ultimo: object | null = null;
  let libre = 0;
  return {
    encima(boton, ahora) {
      if (boton === ultimo) return false;
      ultimo = boton;
      if (ahora < libre) return false;
      libre = ahora + PAUSA_RATON;
      return true;
    },
    clic(ahora) {
      libre = ahora + TRAS_CLIC;
    },
  };
}

const TAMBORES = { 3: 'cuenta-3', 2: 'cuenta-2', 1: 'cuenta-1' } as const;

/**
 * La cuenta atrás de cada ronda del Online: qué suena con cada estado que llega. Un golpe por número aunque
 * se repinte o la conexión vuelva a mitad, y el cuerno solo si se ha visto acabar la cuenta.
 */
export function crearCuenta(): (s: Situacion) => SonidoInterfaz | null {
  let numero = 0;
  let ultimo = Infinity;
  return (s) => {
    if (s.en === 'conectando') return null;
    if (s.en !== 'duelo' || s.ronda.fase === 'resultado' || s.numero !== numero) ultimo = Infinity;
    if (s.en !== 'duelo') return null;
    numero = s.numero;
    if (s.ronda.fase === 'cartel') {
      const { quedan } = s.ronda;
      if (quedan >= ultimo) return null;
      ultimo = quedan;
      return TAMBORES[quedan as 1 | 2 | 3] ?? null;
    }
    if (s.ronda.fase !== 'jugando') return null;
    const acabada = ultimo === 1;
    ultimo = Infinity;
    return acabada ? 'empieza' : null;
  };
}

let iniciado = false;

export function iniciarSonido(): void {
  if (iniciado) return;
  iniciado = true;
  aplicarVolumenes();
  // El navegador solo deja sonar tras un gesto; el mando avisa desde su bucle.
  for (const gesto of ['pointerdown', 'keydown']) addEventListener(gesto, () => sonido.desbloquear(), true);
  document.addEventListener('visibilitychange', () => sonido.visible(!document.hidden));

  const raton = crearEncima();
  const de = (e: globalThis.Event, selector: string) => (e.target as Element | null)?.closest?.(selector) ?? null;
  document.addEventListener('click', (e) => {
    const boton = de(e, 'button');
    if (!boton) return;
    raton.clic(performance.now());
    const cual = sonidoDeBoton(boton);
    if (cual) sonido.interfaz(cual);
  }, true);
  document.addEventListener('drop', (e) => de(e, '.hueco') && sonido.interfaz('equipar'), true);
  document.addEventListener('contextmenu', (e) => de(e, '.hueco') && sonido.interfaz('volver'), true);
  document.addEventListener('mouseover', (e) => {
    const boton = de(e, 'button:not(:disabled)');
    if (boton && dispositivo() !== 'mando' && raton.encima(boton, performance.now())) sonido.interfaz('mover');
  }, true);
}
