// Todo lo que puede sonar, por su clave: hechizos, generales, interfaz y jefes.
import type { ElementoHechizo } from '../../contratos';
import { semillaDe } from './dsp';
import { dibujar, prepararConjuro, tamano, tamanoConjuro, versiones as versionesConjuro, type Momento } from './conjuros';
import type { Pieza } from './conjuros/tipos';
import { GENERALES, INTERFAZ as PIEZAS_INTERFAZ } from './generales';
import { JEFES, type ClaveArchimago, type ClaveMonstruo } from './jefes';
import { respuestaSala } from './sala';

export { ELEMENTOS } from './generales';
export const INTERFAZ = Object.keys(PIEZAS_INTERFAZ) as (keyof typeof PIEZAS_INTERFAZ)[];
export type Clave = `${Momento}:${string}` | `${'bloqueo' | 'acierto' | 'base'}:${ElementoHechizo}` | 'sala'
  | `ui:${typeof INTERFAZ[number]}` | `publico:${'vitor' | 'lamento'}`
  | 'herida' | 'pulso' | 'estructura-rota' | 'muerte' | 'derribado' | 'reaparece' | 'peligro' | 'recarga'
  | ClaveMonstruo | ClaveArchimago;

/** La clave sin el número de toma. */
export const base = (clave: string): Clave => clave.split('~')[0] as Clave;
/** Las piezas que no son de un hechizo. */
export function pieza(clave: string): Pieza | undefined {
  const k = base(clave);
  return k.startsWith('ui:') ? PIEZAS_INTERFAZ[k.slice(3) as keyof typeof PIEZAS_INTERFAZ] : GENERALES[k] ?? JEFES[k];
}
const esBucle = (clave: string): boolean => clave.startsWith('bucle:') || /^monstruo:.*:(vuelo|aliento)$/.test(clave);

/** Todas las tomas de una clave: `x`, `x~2`… La primera basta para poder jugar. */
export function versiones(clave: Clave): Clave[] {
  const total = pieza(clave)?.versiones;
  return total ? Array.from({ length: total }, (_, i) => (i ? `${clave}~${i + 1}` : clave) as Clave) : versionesConjuro(clave);
}

export const CLAVES_INTERFAZ = INTERFAZ.map((id): Clave => `ui:${id}`);
/** Primero los sonidos base: con ellos ya no hay nada mudo. */
export const CLAVES_COMUNES: Clave[] = [
  ...Object.keys(GENERALES).sort((a, b) => Number(!a.startsWith('base:')) - Number(!b.startsWith('base:'))) as Clave[], ...CLAVES_INTERFAZ,
];

/** Bytes que ocupará una clave, como mucho. */
export function bytesDe(clave: Clave): number {
  if (clave === 'sala') return 520_000;
  const p = pieza(clave);
  return p ? tamano(p, !!p.mono) : tamanoConjuro(clave);
}

export function preparar(clave: Clave): Generator<void, Float32Array[]> | undefined {
  if (clave === 'sala') return respuestaSala();
  const p = pieza(clave);
  if (!p) return prepararConjuro(clave);
  return dibujar(p, semillaDe(clave), { bucle: esBucle(clave), mono: p.mono, version: Number(clave.split('~')[1] ?? 1) - 1 });
}
