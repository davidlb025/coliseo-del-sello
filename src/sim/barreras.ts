// Qué para cada estructura, qué la atraviesa y qué la disipa.
import type { EstadoEstructura, HechizoId, Vec3 } from '../contratos';
import { hechizoPorId } from '../datos/hechizos';
import { corteEstructura, longitud, resta } from './geometria';
import { bando, type Mundo } from './mundo';

/** Cortan el paso a los cuerpos. */
export const SOLIDAS = new Set([
  'muro-de-terra', 'cupula-de-terra', 'pilar-ascendente', 'escalera-de-piedra', 'golem-de-piedra',
]);

/** Roca grande: cruza las pantallas de Fuego y Aire y no hay quien la anule al vuelo. */
export const ROCA = new Set(['estaca-de-roca', 'penasco-rodante', 'roca-del-coloso']);
/** Piedras pequeñas: las paran más defensas que a la roca grande. */
export const PIEDRAS = new Set(['metralla-de-guijarros', 'golem-de-piedra']);

/** La Tierra castiga vez y media las defensas de Agua que consiguen pararla. */
export function castigo(e: EstadoEstructura, hechizo: HechizoId): number {
  const agua = e.hechizo === 'cupula-de-agua' || e.hechizo === 'espejo-de-marea';
  return agua && hechizoPorId(hechizo)!.elemento === 'tierra' ? 1.5 : 1;
}

export type Efecto = 'para' | 'pasa' | 'disipa';

export interface Ataque {
  hechizo: HechizoId;
  dueno: string;
  /** Las pantallas solo interceptan proyectiles. */
  proyectil: boolean;
}

export function efecto(e: EstadoEstructura, ataque: Ataque, desde: Vec3): Efecto {
  // El pilar no hace sombra a las áreas lanzadas desde su propia cima.
  if (e.hechizo === 'pilar-ascendente' && !ataque.proyectil && e.forma.tipo === 'cilindro' &&
      desde.y >= e.pos.y + e.forma.alto && Math.hypot(desde.x - e.pos.x, desde.z - e.pos.z) <= e.forma.radio) {
    return 'pasa';
  }
  if (SOLIDAS.has(e.hechizo)) return 'para';
  const { elemento } = hechizoPorId(ataque.hechizo)!;
  // Lo que frenan las pantallas: Fuego, Aire y los disparos sin elemento.
  const ligero = elemento === 'fuego' || elemento === 'aire' || elemento === 'neutro';
  switch (e.hechizo) {
    case 'cupula-de-agua':
      // Desde dentro se ataca sin estorbo.
      if (bando(ataque.dueno) === bando(e.dueno)) return 'pasa';
      if (e.forma.tipo === 'esfera' && longitud(resta(desde, e.pos)) < e.forma.radio) return 'pasa';
      return 'para';
    case 'cortina-ignea':
      if (ataque.hechizo === 'chorro-a-presion') return 'disipa';
      return ataque.proyectil && ligero ? 'para' : 'pasa';
    case 'pantalla-de-viento':
      return ataque.proyectil && (ligero || PIEDRAS.has(ataque.hechizo)) ? 'para' : 'pasa';
    case 'espejo-de-marea':
      return ataque.proyectil ? 'para' : 'pasa';
    case 'fuego-fatuo':
      return ataque.proyectil && !ROCA.has(ataque.hechizo) && bando(ataque.dueno) !== bando(e.dueno) ? 'para' : 'pasa';
    default:
      return 'para';
  }
}

/** Primera estructura que detiene (o se disipa con) el ataque en el tramo a→b. */
export function primeraBarrera(
  m: Mundo, a: Vec3, b: Vec3, radio: number, ataque: Ataque, desde: Vec3 = a, ignora?: number,
): { e: EstadoEstructura; t: number; efecto: Efecto } | null {
  let mejor: { e: EstadoEstructura; t: number; efecto: Efecto } | null = null;
  for (const e of m.estado.estructuras) {
    if (e.id === ignora) continue;
    const t = corteEstructura(a, b, radio, e);
    if (t === null || (mejor && t >= mejor.t)) continue;
    const ef = efecto(e, ataque, desde);
    if (ef !== 'pasa') mejor = { e, t, efecto: ef };
  }
  return mejor;
}
