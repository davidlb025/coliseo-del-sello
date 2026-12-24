import { FRECUENCIA } from '../dsp';
import { golpe, soplo, sucesos, type Curva, type Toma } from '../taller';

/** Crepitar: chispas de leña, casi todas pequeñas y alguna que salta fuerte. */
export function crepitar(t: Toma, c: {
  t0?: number; largo?: number; densidad: Curva; nivel: number; hz?: readonly [number, number]; ancho?: number;
}): void {
  const { azar } = t;
  const [bajo, alto] = c.hz ?? [700, 4200];
  sucesos(t, c.t0 ?? 0, c.largo ?? t.segundos, c.densidad, (cuando, u) => {
    // Al final quedan brasas: en un bucle el fuego no decae.
    const fuerza = (0.12 + 0.88 * azar.uno() ** 4) * (t.bucle ? 1 : 1 - 0.6 * u);
    // Las que saltan fuerte son más graves y duran más.
    const hz = azar.hz(bajo, alto) * (1 - 0.45 * fuerza);
    // Tan corto que no llega a tener tono: se oye chasquido, no nota.
    const caida = azar.entre(0.00035, 0.0011) * (1 + fuerza * 1.2);
    const n = Math.round(caida * 8 * FRECUENCIA) + 60;
    const x = new Float32Array(n);
    const r = Math.exp(-1 / (caida * FRECUENCIA));
    const w = 2 * Math.PI * hz / FRECUENCIA;
    const c1 = 2 * r * Math.cos(w);
    let y1 = 0;
    let y2 = 0;
    let pico = 1e-9;
    for (let i = 0; i < n; i++) {
      const e = azar.signo() * Math.exp(-i / 34);
      const y = e + c1 * y1 - r * r * y2;
      y2 = y1;
      y1 = y;
      x[i] = y * Math.min(1, i / 6) * Math.min(1, (n - i) / 20);
      pico = Math.max(pico, Math.abs(x[i]));
    }
    t.poner(x, cuando, c.nivel * fuerza / pico, azar.signo() * (c.ancho ?? 0.8));
  });
}

/** Rugido con cuerpo: el aire que el fuego se traga, con el aleteo irregular de las llamas. */
export function rugido(t: Toma, r: {
  t0?: number; largo?: number; env?: Curva; nivel: number; hz?: Curva; aleteo?: number; ancho?: number;
}): void {
  soplo(t, { t0: r.t0, largo: r.largo, env: r.env, nivel: r.nivel, hz: r.hz ?? 420, filtro: 'bajo', color: 1, q: 0.9,
    ancho: r.ancho ?? 0.5, agita: { hz: r.aleteo ?? 9, volumen: 0.55, filtro: 0.5 }, fuerza: 1.5 });
}

/** Llamarada: prende de golpe, se abre y se apaga. Un «fuuuf» con peso. */
export function llamarada(t: Toma, f: { t0?: number; largo: number; nivel: number; brillo?: number; pan?: number; grave?: number }): void {
  const { largo: l } = f;
  const brillo = f.brillo ?? 1900;
  soplo(t, { t0: f.t0, largo: l, nivel: f.nivel, pan: f.pan, ancho: 0.55, color: 1, filtro: 'bajo', q: 0.75,
    env: [[0, 0], [Math.min(0.02, l * 0.14), 1], [l * 0.35, 0.5, 2], [l, 0, 3]],
    hz: [[0, brillo * 0.35], [l * 0.13, brillo], [l * 0.45, brillo * 0.42], [l, 170]], agita: { hz: 17, volumen: 0.35, filtro: 0.35 } });
  // El soplido: es lo que se reconoce como llama en cualquier altavoz.
  soplo(t, { t0: f.t0, largo: l * 0.85, nivel: f.nivel * 0.8, pan: f.pan, ancho: 0.7, color: 1, q: 0.6,
    env: [[0, 0], [Math.min(0.016, l * 0.1), 1], [l * 0.3, 0.42, 2], [l * 0.85, 0, 3]],
    hz: [[0, brillo * 0.5], [l * 0.14, brillo * 1.25], [l * 0.85, brillo * 0.3]], agita: { hz: 26, volumen: 0.5, filtro: 0.4 } });
  if (f.grave !== 0) {
    golpe(t, { t0: (f.t0 ?? 0) + 0.004, hz: 165, fin: 68, caida: l * 0.17, nivel: f.nivel * (f.grave ?? 0.5), pan: (f.pan ?? 0) * 0.4, ataque: 0.006 });
  }
}
