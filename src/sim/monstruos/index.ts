import type { Vec3 } from '../../contratos';
import { ARENA, type Arena } from '../../datos/arena';
import type { FichaMonstruo, Monstruo } from '../enemigos';
import { dragon } from './dragon';
import { golem } from './golem';
import { monstruoDe } from './monstruo';

export { ATAQUES_MONSTRUO } from './fichas';
export { crearGanchoJefe } from './jefes';

export function crearMonstruo(
  ficha: FichaMonstruo, id: string, pos: Vec3, semilla: number, arena: Arena = ARENA,
): Monstruo {
  const especie = ficha.monstruo === 'golem-coloso' ? golem() : dragon(ficha.monstruo === 'dragon-de-tormenta');
  // El sitio de aparición es de mago: un cuerpo grande se aparta un poco del muro.
  const sitio = { ...pos, x: Math.min(pos.x, arena.semiejeX - especie.radio - 1) };
  return monstruoDe(especie, ficha, id, sitio, semilla, arena.apariciones[1].yaw);
}
