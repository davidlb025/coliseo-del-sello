// Catálogo de los sonidos de cada hechizo. Los generales, la interfaz y los jefes están en `banco.ts`.
import { FRECUENCIA, semillaDe } from '../dsp';
import { acabar, Toma } from '../taller';
import { AGUA } from './agua';
import { AIRE } from './aire';
import { ATAQUES } from './ataques';
import { FUEGO } from './fuego';
import { NEUTRO } from './neutro';
import { TIERRA } from './tierra';
import type { Conjuro, Pieza } from './tipos';

export const CONJUROS: ReadonlyMap<string, Conjuro> = new Map(Object.entries({ ...FUEGO, ...AGUA, ...AIRE, ...TIERRA, ...NEUTRO, ...ATAQUES }));

export const MOMENTOS = ['carga', 'lanzar', 'tiro', 'brota', 'impacto', 'bucle', 'final', 'para', 'rompe'] as const;
export type Momento = typeof MOMENTOS[number];

function pieza(clave: string): { pieza: Pieza; momento: Momento; version: number } | undefined {
  const [momento, id, version = '1'] = clave.split(/[:~]/) as [Momento, string, string?];
  if (!MOMENTOS.includes(momento)) return undefined;
  const p = CONJUROS.get(id)?.[momento];
  return p && { pieza: p, momento, version: Number(version) - 1 };
}

/** Son la misma piedra: parar un golpe suena igual en las cuatro. */
const MISMO_BLOQUE = new Set(['golem-de-piedra', 'escalera-de-piedra', 'pilar-ascendente']);

/** La clave de ese momento de un hechizo, si tiene sonido propio. */
export function claveDe(momento: Momento, id: string): `${Momento}:${string}` | undefined {
  const dueno = momento === 'para' && MISMO_BLOQUE.has(id) ? 'muro-de-terra' : id;
  return CONJUROS.get(dueno)?.[momento] && `${momento}:${dueno}`;
}
export const tiene = (momento: Momento, id: string): boolean => claveDe(momento, id) !== undefined;

/** Todas las tomas de una clave: `lanzar:x`, `lanzar:x~2`… La primera basta para poder jugar. */
export function versiones<T extends string>(clave: T): T[] {
  const total = pieza(clave)?.pieza.versiones ?? 1;
  return Array.from({ length: total }, (_, i) => (i ? `${clave}~${i + 1}` : clave) as T);
}

/** Claves de un hechizo, sin sus otras tomas. */
export function clavesDe(id: string): `${Momento}:${string}`[] {
  return MOMENTOS.flatMap(m => claveDe(m, id) ?? []);
}

/** Bytes que ocupará, como mucho. */
export const tamano = (p: Pieza, mono: boolean): number => Math.round(p.largo * FRECUENCIA) * (mono ? 4 : 8);
export function tamanoConjuro(clave: string): number {
  const p = pieza(clave);
  return p ? tamano(p.pieza, EN_UN_PUNTO.has(p.momento) || !!p.pieza.mono) : 0;
}

/** Siempre suenan en un punto del espacio: con un canal basta y ocupan la mitad. */
const EN_UN_PUNTO: ReadonlySet<Momento> = new Set(['tiro', 'brota', 'impacto', 'final', 'para', 'rompe']);

export function prepararConjuro(clave: string, semilla = semillaDe(clave)): Generator<void, Float32Array[]> | undefined {
  const p = pieza(clave);
  return p && dibujar(p.pieza, semilla, { bucle: p.momento === 'bucle', mono: EN_UN_PUNTO.has(p.momento) || p.pieza.mono, version: p.version });
}

export function* dibujar(
  p: Pieza, semilla: number, { bucle = false, mono = false, version = 0 } = {},
): Generator<void, Float32Array[]> {
  const toma = new Toma(p.largo, semilla, bucle);
  yield* p.hacer(toma, version);
  yield;
  // Al colocarlo en el centro, un canal pierde 3 dB y dos no: se descuentan aquí para que `db` diga lo que se oye.
  return acabar(toma, mono ? p.db : p.db - 3, mono);
}
