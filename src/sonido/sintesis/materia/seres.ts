// Gargantas de bestia y público de las gradas.
import { FRECUENCIA } from '../dsp';
import { onda, soplo, sucesos, tocar, type Curva, type Toma } from '../taller';

const GARGANTA = onda(h => (h === 2 || h === 3 ? 1.3 : 1) / h ** 0.95, 18);

/** Gruñido o rugido: cuerdas vocales enormes y ásperas, con el aire que las mueve. `boca`: por dónde resuena. */
export function bestia(t: Toma, b: {
  t0?: number; largo?: number; hz: Curva; boca: Curva; env?: Curva; nivel: number; aspera?: number; pan?: number; aire?: number;
}): void {
  const { aspera = 1 } = b;
  const mover = (k: number): Curva => typeof b.hz === 'number' ? b.hz * k : b.hz.map(([s, v, c]) => [s, v * k, c] as const);
  for (const [k, pan] of [[1, 0], [1.017, 0.5], [0.752, -0.5]] as const) {
    tocar(t, { onda: GARGANTA, t0: b.t0, largo: b.largo, hz: mover(k), env: b.env, nivel: b.nivel * (k < 0.9 ? 0.2 : 0.3), pan: (b.pan ?? 0) + pan * 0.4,
      tiembla: { hz: 31, hondo: 0.05 * aspera } });
  }
  soplo(t, { t0: b.t0, largo: b.largo, env: b.env, nivel: b.nivel * (b.aire ?? 1), hz: b.boca, q: 1.6, color: 1, ancho: 0.5, pan: b.pan,
    agita: { hz: 27, volumen: 0.8 * aspera, filtro: 0.25 }, fuerza: 1.5 });
  soplo(t, { t0: b.t0, largo: b.largo, env: b.env, nivel: b.nivel * 0.8, hz: typeof b.boca === 'number' ? b.boca * 0.42 : b.boca.map(([s, v, c]) => [s, v * 0.42, c] as const),
    q: 1.8, color: 2, ancho: 0.4, pan: b.pan, agita: { hz: 23, volumen: 0.7 * aspera, filtro: 0.2 }, fuerza: 2 });
}

/** Mucha gente a la vez: ninguna voz se entiende. `boca`: 480 un murmullo, 900 un clamor. */
export function multitud(t: Toma, m: { t0?: number; largo?: number; env?: Curva; nivel: number; boca: Curva; anima?: number }): void {
  const otra = (k: number): Curva => typeof m.boca === 'number' ? m.boca * k : m.boca.map(([s, v, c]) => [s, v * k, c] as const);
  const agita = { hz: m.anima ?? 4, volumen: 0.45, filtro: 0.22 };
  soplo(t, { t0: m.t0, largo: m.largo, env: m.env, nivel: m.nivel, hz: otra(1), q: 1.7, ancho: 1, agita });
  soplo(t, { t0: m.t0, largo: m.largo, env: m.env, nivel: m.nivel * 0.55, hz: otra(1.9), q: 2.1, ancho: 1, agita });
  soplo(t, { t0: m.t0, largo: m.largo, env: m.env, nivel: m.nivel * 0.6, hz: otra(0.45), q: 1.2, ancho: 1, agita });
}

/** Palmas sueltas por todas las gradas. */
export function palmas(t: Toma, p: { t0?: number; largo?: number; densidad: Curva; nivel: number }): void {
  const { azar } = t;
  sucesos(t, p.t0 ?? 0, p.largo ?? t.segundos, p.densidad, cuando => {
    const n = Math.round(0.022 * FRECUENCIA);
    const x = new Float32Array(n);
    const w = 2 * Math.PI * azar.hz(700, 1700) / FRECUENCIA;
    const r = 0.965;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < n; i++) {
      const y = azar.signo() * Math.exp(-i / 110) + 2 * r * Math.cos(w) * y1 - r * r * y2;
      y2 = y1;
      y1 = y;
      x[i] = y * 0.12 * Math.min(1, i / 12) * (1 - i / n);
    }
    t.poner(x, cuando, p.nivel * azar.entre(0.15, 1), azar.signo());
  });
}
