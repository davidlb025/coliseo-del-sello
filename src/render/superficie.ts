// Qué piedra hay bajo un punto: para pintar una marca encima y no dentro.
import { ARENA, type Arena } from '../datos/arena';
import { SOLIDAS } from '../sim/barreras';
import type { EstadoEstructura } from '../contratos';

/** Caja girada: centro en planta, medias medidas y altura de la cima. */
interface Bloque { x: number; z: number; yaw: number; mx: number; mz: number; cima: number }

const bloquePedestal = (a: Arena, p: Arena['pedestales'][number]): Bloque => ({ x: p.x, z: p.z, yaw: p.yaw, mx: a.pedestalLado / 2, mz: a.pedestalLado / 2, cima: a.pedestalAlto });

function bloqueDe({ pos, yaw, forma: f }: EstadoEstructura): Bloque | null {
  if (f.tipo === 'esfera') return null;
  const base = { x: pos.x, z: pos.z, yaw, cima: pos.y + f.alto };
  if (f.tipo === 'caja') return { ...base, mx: f.ancho / 2, mz: f.fondo / 2 };
  if (f.tipo === 'cilindro') return { ...base, mx: f.radio * 0.9, mz: f.radio * 0.9 };
  // la escalera empieza en `pos` y sube hacia delante
  return { ...base, x: pos.x + Math.sin(yaw) * f.largo / 2, z: pos.z + Math.cos(yaw) * f.largo / 2, mx: f.ancho / 2, mz: f.largo / 2 };
}

/** ¿Está el punto sobre la planta del bloque, con ese margen? */
const encima = (b: Bloque, x: number, z: number, margen: number): boolean => {
  const [dx, dz] = [x - b.x, z - b.z];
  return Math.abs(dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw)) < b.mx + margen && Math.abs(dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)) < b.mz + margen;
};

/** Altura de la piedra que se pisa en un punto, sin pasar de `tope` (los pies del jugador). */
export function superficie(x: number, z: number, tope: number, estructuras: EstadoEstructura[], arena: Arena = ARENA): number {
  let y = 0;
  const poner = (cima: number) => { if (cima > y && cima <= tope + 0.3) y = cima; };
  for (const p of arena.pedestales) if (encima(bloquePedestal(arena, p), x, z, 0.3)) poner(arena.pedestalAlto);
  for (const e of estructuras) {
    const b = SOLIDAS.has(e.hechizo) && e.hechizo !== 'cupula-de-terra' ? bloqueDe(e) : null;
    if (!b || !encima(b, x, z, 0.3)) continue;
    const f = e.forma;
    if (f.tipo !== 'escalera') { poner(b.cima); continue; }
    const avance = ((x - e.pos.x) * Math.sin(e.yaw) + (z - e.pos.z) * Math.cos(e.yaw)) / f.largo;
    poner(e.pos.y + f.alto * Math.min(1, Math.max(0, avance) + 0.5 / f.peldanos));
  }
  return y;
}
