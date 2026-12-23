// Qué inventarios cuentan: los vacíos no salen en el ciclo. La interfaz usa estas mismas funciones.
import type { Equipo } from '../contratos';

export type NumeroInventario = 0 | 1 | 2;

/** Los inventarios con algún hechizo, en orden. Vacía si no hay ninguno. */
export function inventariosConHechizos(equipo: Pick<Equipo, 'inventarios'>): NumeroInventario[] {
  return ([0, 1, 2] as const).filter((i) => equipo.inventarios[i].some((id) => id !== null));
}

/** Al que se pasa desde `actual` con C o V; si no hay otro que cuente, el mismo. */
export function inventarioVecino(equipo: Pick<Equipo, 'inventarios'>, actual: NumeroInventario, sentido: 1 | -1): NumeroInventario {
  const cuentan = inventariosConHechizos(equipo);
  for (let k = 1; k < 3; k++) {
    const i = ((actual + k * sentido + 3) % 3) as NumeroInventario;
    if (cuentan.includes(i)) return i;
  }
  return actual;
}
