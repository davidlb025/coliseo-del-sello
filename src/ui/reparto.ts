// Qué inventarios pinta el HUD: solo los que tienen algo, numerados seguidos.
import type { Equipo } from '../contratos';
import { inventariosConHechizos, type NumeroInventario } from '../sim/inventarios';

export interface Reparto {
  /** Puesto del que está en la mano entre los que cuentan, desde 1. */
  puesto: number;
  total: number;
  /** Los demás, en el orden en que irán llegando, con su puesto. */
  otros: { inventario: NumeroInventario; puesto: number }[];
}

export function reparto(equipo: Pick<Equipo, 'inventarios'>, activo: NumeroInventario): Reparto {
  const cuentan = inventariosConHechizos(equipo);
  const en = Math.max(0, cuentan.indexOf(activo));
  return {
    puesto: en + 1,
    total: cuentan.length,
    otros: cuentan.slice(1).map((_, k) => {
      const i = (en + k + 1) % cuentan.length;
      return { inventario: cuentan[i], puesto: i + 1 };
    }),
  };
}
