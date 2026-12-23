// Dónde se pone la cámara del escenario de los selectores: el mago llena su hueco y ella no sale nunca de la arena.
import * as THREE from 'three';
import { ARENA } from '../datos/arena';
import type { Hechizo, StatsHechizo } from '../contratos';

/** Zona libre de la pantalla, en píxeles CSS desde la esquina superior izquierda del lienzo. */
export interface Hueco { x: number; y: number; ancho: number; alto: number }
/** Lo que ocupa la función en la arena, en metros: de `x0` a `x1`, `fondo` a cada lado y `alto`. `mago`: su x. */
export interface Caja { x0: number; x1: number; fondo: number; alto: number; mago: number }
/** Sitio de la cámara, rumbo, elevación, apertura, distancia a lo mirado, alcance de la niebla y desplazamiento del centro en píxeles. */
export interface Vista { x: number; y: number; z: number; rumbo: number; sube: number; fov: number; d: number; bruma: number; ox: number; oy: number }

/** Hace de blanco el muñeco del centro de la arena. */
export const MUNECO = ARENA.munecos.fijos[0];
export const SITIO = { x: MUNECO.x - 5, z: MUNECO.z };
/** Rumbo de la cámara que deja la puerta del fondo justo detrás del mago; en reposo él la mira. */
export const POSA = Math.atan2(SITIO.x - 17, SITIO.z);
export const FOV = 34;
/**
 * Lo que tiene que caber en el hueco, en metros: el mago entero con el sombrero más alto, el más ancho y el báculo más
 * largo. Es el mismo para todas las partes: ni elegir parte ni señalar una prenda mueve la cámara.
 * `y` y `lado`: su centro respecto a los pies; `lado`, por el báculo, que va a la izquierda.
 */
export interface Encuadre { ancho: number; alto: number; y: number; lado: number; /** Elevación de la cámara, en radianes. */ sube?: number }
const ENCUADRE: Encuadre = { ancho: 1.72, alto: 2.68, y: 1.2, lado: -0.05 };
/** Barbilla y centro de la cara, en metros sobre el suelo. */
const BARBILLA = 1.3;
export const CARA = 1.55;
/** Al lanzar, media anchura del hueco a un metro de la cámara: la misma sea cual sea su tamaño, para no salir de la arena. */
const ABRE = 0.38;
/** Hasta dónde llega la cámara: un metro por dentro del muro y de las puertas. */
export const TOPE = { x: ARENA.semiejeX - 1, z: ARENA.semiejeZ - 1 };
/** Lo más cerca que se pone del mago. */
const CERCA = 1.5;

/** Distancia a la que se pone el mago del muñeco para lanzar ese hechizo. */
export function distanciaDe(h: Hechizo, stats: StatsHechizo, z: Hueco | null): number {
  // el Retroceso necesita sitio a la espalda
  if (h.id === 'retroceso-igneo') return 2.4;
  const alcance = h.categoria === 'defensiva' || h.categoria === 'movimiento' ? 9 : stats.alcance ?? 7;
  return THREE.MathUtils.clamp(alcance * 0.75, 2.4, z && z.ancho < z.alto * 1.4 ? 4 : 5);
}

export function cajaDe(h: Hechizo, stats: StatsHechizo, x: number): Caja {
  const c = { x0: x - 0.5, x1: MUNECO.x + 0.6, fondo: 0.5, alto: 2.2, mago: x };
  const sube = (stats.elevacion ?? 0) + (h.fijos.altura ?? 0);
  if (h.categoria === 'movimiento') c.alto = Math.max(c.alto, sube + 2.1);
  if (h.id === 'escalera-de-piedra') c.alto = 4.6;
  if (h.fijos.alto) c.alto = Math.max(c.alto, h.fijos.alto + 0.3);
  if (h.id === 'tornado') { c.alto = 4.1; c.x1 += 1.9; }
  if (h.id === 'cortina-ignea' || h.id === 'derrumbe-dirigido') c.alto = 3.8;
  if (h.id === 'ola-rasante' || h.id === 'fractura-sismica') c.x1 += 0.9;
  if (h.id === 'anillo-de-brasas') c.x1 += 1.2;
  if (h.id === 'fenix') { c.alto = 2.9; c.x1 += 0.5; }
  if (h.id === 'retroceso-igneo') c.x0 -= stats.desplazamiento ?? 4;
  // y lo que rodea al mago
  else if (h.categoria === 'defensiva' && h.fijos.radio > 1) { c.x0 = Math.min(c.x0, x - h.fijos.radio); c.fondo = h.fijos.radio * 0.8; }
  return c;
}
const SIN_FUNCION: Caja = { x0: SITIO.x - 0.5, x1: MUNECO.x + 0.6, fondo: 0.5, alto: 2.2, mago: SITIO.x };

/** Mete el punto en el recinto de la cámara; si ya está dentro, no lo toca. */
export function meter(p: { x: number; z: number }): void {
  const k = Math.hypot(p.x / TOPE.x, p.z / TOPE.z);
  if (k > 1) { p.x /= k; p.z /= k; }
}

const util = (z: Hueco | null): z is Hueco => !!z && [z.x, z.y, z.ancho, z.alto].every(Number.isFinite) && z.ancho > 0 && z.alto > 0;
/** El hueco nuevo, o el de antes si el nuevo no tiene tamaño (una pantalla a medio montar). */
export const huecoUtil = (nuevo: Hueco, antes: Hueco | null): Hueco | null => (util(nuevo) ? { ...nuevo } : antes);

const derecha = new THREE.Vector3();
const arriba = new THREE.Vector3();
const frente = new THREE.Vector3();
const punto = new THREE.Vector3();
const sitio = new THREE.Vector3();
const cara = new THREE.Vector3();

/** Adónde va la cámara con ese hueco en un lienzo de `ancho`×`alto`. Escribe en `v`. */
export function apuntar(v: Vista, lanza: boolean, hueco: Hueco | null, ancho: number, alto: number, caja: Caja = SIN_FUNCION, e: Encuadre = ENCUADRE): void {
  const z = util(hueco) ? hueco : { x: 0, y: 0, ancho, alto };
  if (lanza) {
    // cuanto más estrecho el hueco, más desde detrás del mago
    const r = z.ancho / z.alto;
    v.fov = (Math.atan(THREE.MathUtils.clamp((ABRE * alto) / z.ancho, 0.4, 1.4)) * 360) / Math.PI;
    v.rumbo = -THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(r, 0.8, 1.7), 0.8, 1.7, 0.95, 0.4);
    v.bruma = 26;
    v.sube = 0.17;
    encajar(v, caja, z, alto);
  } else {
    const t = 2 * Math.tan((FOV * Math.PI) / 360);
    v.fov = FOV;
    v.bruma = 75; // la puerta del fondo se tiene que ver
    v.rumbo = POSA;
    v.sube = e.sube ?? 0.07;
    // con un hueco muy pequeño no cabe entero: la cámara se queda dentro de la arena
    const lejos = (SITIO.x + TOPE.x - 0.01) / Math.cos(v.sube);
    v.d = THREE.MathUtils.clamp(Math.max((e.alto * alto) / z.alto, (e.ancho * alto) / z.ancho) / t, CERCA, lejos);
    // si se corta, que sea por abajo; y si no cabe ni la cabeza, la cara al centro
    const cabe = Math.min(e.alto, (t * v.d * z.alto) / alto);
    const y = Math.min(e.y + (e.alto - cabe) / 2, Math.max(CARA, BARBILLA + cabe / 2));
    const plano = Math.cos(v.sube) * v.d;
    const lado = e.lado * Math.min(1, (t * v.d * z.ancho) / alto / e.ancho);
    v.x = SITIO.x + Math.cos(POSA) * lado + Math.sin(POSA) * plano;
    v.y = y + Math.sin(v.sube) * v.d;
    v.z = SITIO.z - Math.sin(POSA) * lado + Math.cos(POSA) * plano;
  }
  v.ox = ancho / 2 - (z.x + z.ancho / 2);
  v.oy = alto / 2 - (z.y + z.alto / 2);
}

/** Sitio desde el que la caja llena el hueco sin salirse, con el rumbo y la elevación de `v`. */
function encajar(v: Vista, caja: Caja, z: Hueco, alto: number): void {
  const { rumbo, sube } = v;
  frente.set(-Math.sin(rumbo) * Math.cos(sube), -Math.sin(sube), -Math.cos(rumbo) * Math.cos(sube));
  derecha.set(Math.cos(rumbo), 0, -Math.sin(rumbo));
  arriba.crossVectors(derecha, frente);
  const t = Math.tan((v.fov * Math.PI) / 360) * 0.93; // algo de aire en los bordes
  const tx = (t * z.ancho) / alto;
  const ty = (t * z.alto) / alto;
  let izq = Infinity, der = -Infinity, aba = Infinity, arr = -Infinity;
  // planos del hueco pegados a las esquinas de la caja
  for (const x of [caja.x0, caja.x1]) for (const y of [0, caja.alto]) for (const lado of [-caja.fondo, caja.fondo]) {
    punto.set(x, y, MUNECO.z + lado);
    const a = punto.dot(derecha), b = punto.dot(frente), c = punto.dot(arriba);
    izq = Math.min(izq, a + tx * b); der = Math.max(der, a - tx * b);
    aba = Math.min(aba, c + ty * b); arr = Math.max(arr, c - ty * b);
  }
  const f = Math.min((izq - der) / (2 * tx), (aba - arr) / (2 * ty));
  sitio.set(0, 0, 0).addScaledVector(frente, f).addScaledVector(derecha, (izq + der) / 2).addScaledVector(arriba, (aba + arr) / 2);
  if (fuera(sitio) > 1) acercar(tx, ty, caja);
  v.x = sitio.x; v.y = sitio.y; v.z = sitio.z;
  v.d = Math.hypot(sitio.x - (caja.x0 + caja.x1) / 2, sitio.z - MUNECO.z);
}

const fuera = (p: THREE.Vector3): number => Math.hypot(p.x / TOPE.x, p.z / TOPE.z);

/** Avance por `frente` que lleva desde `p` hasta el borde del recinto: el de entrada (-1) o el de salida (1). */
function hastaElBorde(p: THREE.Vector3, lado: 1 | -1): number {
  const a = (frente.x / TOPE.x) ** 2 + (frente.z / TOPE.z) ** 2;
  const b = (p.x * frente.x) / TOPE.x ** 2 + (p.z * frente.z) / TOPE.z ** 2;
  return (-b + lado * Math.sqrt(b * b - a * (fuera(p) ** 2 - 1))) / a;
}

/** No cabe desde dentro de la arena: se avanza hasta el borde y se aparta lo justo para que la cara del mago siga en el hueco. */
function acercar(tx: number, ty: number, caja: Caja): void {
  cara.set(caja.mago, CARA, MUNECO.z);
  for (let i = 0; i < 12; i++) {
    const s = fuera(sitio) > 1 ? hastaElBorde(sitio, -1) + 0.02 : 0;
    if (!Number.isFinite(s)) break; // por ahí no se entra
    sitio.addScaledVector(frente, s);
    punto.copy(cara).sub(sitio);
    const b = punto.dot(frente);
    const dx = excede(punto.dot(derecha), tx * b);
    const dy = excede(punto.dot(arriba), ty * b);
    if (!dx && !dy) return;
    sitio.addScaledVector(derecha, dx).addScaledVector(arriba, dy);
    if (fuera(sitio) <= 1) return;
  }
  // el hueco es mínimo: la cara, justo en medio
  sitio.copy(cara).addScaledVector(frente, hastaElBorde(cara, -1) * 0.98);
}
/** Lo que se sale `x` de `limite`, con sitio para la cara entera si cabe. */
function excede(x: number, limite: number): number {
  const l = Math.max(0, limite - 0.3);
  return x - THREE.MathUtils.clamp(x, -l, l);
}
