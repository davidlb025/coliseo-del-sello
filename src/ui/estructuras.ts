import type { EstadoEstructura } from '../contratos';

/** Segundos que la barra sigue visible tras un golpe. */
export const DURACION_AVISO = 2.5;
/** Pérdida de PE por encima del desgaste que ya se considera golpe. */
const MARGEN = 0.5;

interface Seguimiento {
  pe: number;
  visible: number;
}

/**
 * No hay evento de daño a estructuras: un golpe es una bajada de PE mayor que la del desgaste
 * continuo. Devuelve las que han recibido uno hace poco.
 */
export class Golpes {
  private vistas = new Map<number, Seguimiento>();
  private tiempo = 0;

  actualizar(estructuras: EstadoEstructura[], tiempo: number, desgaste: (e: EstadoEstructura) => number): EstadoEstructura[] {
    const dt = Math.max(0, tiempo - this.tiempo);
    this.tiempo = tiempo;
    const siguientes = new Map<number, Seguimiento>();
    const golpeadas: EstadoEstructura[] = [];
    for (const e of estructuras) {
      const antes = this.vistas.get(e.id);
      // Una estructura recién vista que ya perdió más que su desgaste también cuenta.
      const perdido = antes ? antes.pe - e.pe - desgaste(e) * dt : e.peMax - e.pe - desgaste(e) * e.edad;
      const visible = perdido > MARGEN ? DURACION_AVISO : Math.max(0, (antes?.visible ?? 0) - dt);
      siguientes.set(e.id, { pe: e.pe, visible });
      if (visible > 0) golpeadas.push(e);
    }
    this.vistas = siguientes;
    return golpeadas;
  }
}

export const cima = (e: EstadoEstructura): number =>
  e.pos.y + (e.forma.tipo === 'esfera' ? e.forma.radio : e.forma.alto);
