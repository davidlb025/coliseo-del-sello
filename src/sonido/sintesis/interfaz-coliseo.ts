import { arcano, capa, roca } from './hechizos';
import type { Receta } from './dsp';

// Re–Fa–La, con la última nota en suspenso en el cartel y resolución en el final.
const motivo = [293.66, 349.23, 440, 587.33];
export const INTERFAZ_COLISEO = ['victoria', 'ronda', 'caida', 'recompensa', 'mejora', 'devolver', 'cartel', 'final'] as const;
export type InterfazColiseo = typeof INTERFAZ_COLISEO[number];

function frase(notas: number[], tiempos: number[], cola: number, peso = 0): Receta {
  const largo = tiempos[tiempos.length - 1] + cola;
  return { largo, nivel: 0.123 + peso * 0.043, sala: 0.12 + peso * 0.14, capas: [
    ...notas.map((nota, i) => arcano(i === notas.length - 1 ? cola - 0.04 : 0.24, motivo[nota], {
      inicio: tiempos[i], ataque: 0.012, nivel: 0.77 + i * 0.045, caida: 2.45,
      modos: [1, 2.01, 3.02, 4.12], ruido: 0.03,
    })),
    ...notas.map((nota, i) => capa(0.23, motivo[nota] / 2, {
      inicio: tiempos[i], ataque: 0.017, nivel: 0.34 + peso * 0.19, caida: 2.3,
    })),
    roca(0.28 + peso * 0.16, 94, { nivel: peso * 0.61, fin: 61, ataque: 0.008 }),
  ] };
}

export const recetasColiseo: Record<InterfazColiseo, Receta> = {
  victoria: frase([0, 1, 2], [0, 0.09, 0.19], 0.28),
  ronda: frase([0, 1, 2, 3, 2], [0, 0.12, 0.24, 0.39, 0.62], 0.48, 0.6),
  caida: frase([2, 1, 0], [0, 0.17, 0.37], 0.64, 0.48),
  recompensa: frase([1, 2, 0, 3], [0, 0.07, 0.18, 0.29], 0.41, 0.28),
  mejora: frase([0, 2, 3], [0, 0.063, 0.137], 0.26, 0.16),
  devolver: frase([1, 0], [0, 0.093], 0.23),
  cartel: frase([0, 0, 1, 2], [0, 0.22, 0.47, 0.74], 0.54, 0.46),
  final: frase([0, 1, 2, 3, 1, 2, 3], [0, 0.145, 0.29, 0.48, 0.87, 1.01, 1.25], 0.84, 1),
};
