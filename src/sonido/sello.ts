import type { EstadoMundo } from '../contratos';
import { selloDe } from '../datos/coliseo';

/** Dice una sola vez cada paso del Sello; vuelve a empezar cuando otro combate lo deja entero. */
export function vigiaDelSello(): (estado: EstadoMundo) => 'impaciente' | 'roto' | null {
  let visto = 'entero';
  return (estado) => {
    const ahora = selloDe(estado);
    if (ahora === visto) return null;
    visto = ahora;
    return ahora === 'entero' ? null : ahora;
  };
}
