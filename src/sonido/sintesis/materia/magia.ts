// La firma del juego: campanillas y coro lejano, siempre en Re pentatónica mayor para que nada desafine.
import { FRECUENCIA } from '../dsp';
import { onda, resonar, soplo, sucesos, tocar, type Curva, type Toma } from '../taller';

const GRADOS = [0, 2, 4, 7, 9]; // re mi fa# la si
/** Nota de la escala: 0 es el re central (293,7 Hz) y cada cinco grados sube una octava. */
export function nota(grado: number): number {
  const octava = Math.floor(grado / 5);
  return 293.665 * 2 ** (octava + GRADOS[grado - octava * 5] / 12);
}

/** Campanilla pequeña: barra de metal con parciales suaves y un par ligeramente desafinado que la hace flotar. */
export function campanilla(t: Toma, t0: number, grado: number, nivel: number, caida = 0.4, pan = 0): void {
  const hz = nota(grado);
  resonar(t, { t0, hz, nivel, pan, roce: 0.0006, crudo: 0.02, desorden: 0.0012,
    modos: [[1, 1, caida], [1.0035, 0.6, caida * 0.9], [2.756, 0.22, caida * 0.4], [5.404, 0.06, caida * 0.16]] });
}

/** Un puñado de campanillas que suben o bajan por la escala. */
export function campanillas(t: Toma, c: {
  t0: number; grados: readonly number[]; cada: number; nivel: number; caida?: number; ancho?: number;
}): void {
  c.grados.forEach((g, i) => campanilla(t, c.t0 + i * c.cada * t.azar.entre(0.85, 1.15), g,
    1.7 * c.nivel * t.azar.entre(0.7, 1), c.caida, (i % 2 ? 1 : -1) * (c.ancho ?? 0.5) * t.azar.entre(0.4, 1)));
}

const VOCALES = {
  a: [[700, 1, 130], [1150, 0.5, 160], [2700, 0.12, 300]],
  o: [[430, 1, 110], [820, 0.45, 130], [2600, 0.05, 300]],
  u: [[320, 1, 90], [700, 0.2, 120], [2300, 0.02, 300]],
} as const;

/** Coro muy lejano: tres gargantas por nota, cada una con su vibrato, y algo de aliento. */
export function coro(t: Toma, c: {
  t0?: number; largo?: number; grados: readonly number[]; env?: Curva; nivel: number; vocal?: keyof typeof VOCALES;
}): void {
  const vocal = VOCALES[c.vocal ?? 'a'];
  for (const grado of c.grados) {
    const hz = nota(grado);
    const forma = onda(h => vocal.reduce((s, [f, g, b]) =>
      s + g / (1 + ((h * hz - f) / b) ** 2), 0.015) / h ** 0.6, Math.min(40, Math.floor(4200 / hz)));
    for (const v of [-1, 0, 1]) {
      tocar(t, { onda: forma, t0: c.t0, largo: c.largo, env: c.env, nivel: c.nivel * 0.62,
        hz: hz * (1 + v * 0.0045 + t.azar.signo() * 0.001), pan: v * 0.8,
        tiembla: { hz: t.azar.entre(4.4, 5.6), hondo: 0.004 } });
    }
  }
  soplo(t, { t0: c.t0, largo: c.largo, env: c.env, nivel: c.nivel * 0.3, hz: vocal[0][0] * 1.3, q: 2, ancho: 1 });
}

/** Cristal: más claro y frágil que la campanilla, con parciales de copa. */
export function cristal(t: Toma, c: { t0?: number; hz: number; nivel: number; caida?: number; pan?: number; crudo?: number }): void {
  const d = c.caida ?? 0.3;
  resonar(t, { t0: c.t0, hz: c.hz, nivel: c.nivel, pan: c.pan, roce: 0.0007, crudo: c.crudo ?? 0.12, desorden: 0.004,
    modos: [[1, 1, d], [1.004, 0.5, d * 0.8], [2.32, 0.42, d * 0.5], [4.25, 0.2, d * 0.26], [6.63, 0.09, d * 0.14]] });
}

/** Trozos de cristal que saltan y se posan, cada uno en una nota de la escala. */
export function anicos(t: Toma, a: { t0?: number; largo: number; densidad: Curva; nivel: number; grados?: readonly [number, number]; caida?: number }): void {
  const { azar } = t;
  const [bajo, alto] = a.grados ?? [6, 15];
  sucesos(t, a.t0 ?? 0, a.largo, a.densidad, (cuando, u) => cristal(t, { t0: cuando, hz: nota(Math.round(azar.entre(bajo, alto))) * azar.entre(0.995, 1.005),
    nivel: a.nivel * (1 - u * 0.6) * azar.entre(0.2, 1), caida: (a.caida ?? 0.09) * azar.entre(0.4, 1.4), pan: azar.signo() * 0.9, crudo: 0.4 }));
}

/** Cuerda pulsada, como un arpa: un pellizco de ruido que da vueltas por la cuerda y se va ablandando. */
export function cuerda(t: Toma, c: { t0?: number; hz: number; nivel: number; caida?: number; pan?: number; blanda?: number; largo?: number }): void {
  const largo = c.largo ?? (c.caida ?? 0.5) * 2.2;
  const n = Math.round(largo * FRECUENCIA);
  const x = new Float32Array(n);
  const vuelta = FRECUENCIA / c.hz - 0.5;
  const entero = Math.floor(vuelta);
  const resto = vuelta - entero;
  const hilo = new Float32Array(entero + 1);
  const blanda = c.blanda ?? 0.5;
  let suave = 0;
  for (let paso = 0; paso < 3; paso++) for (let i = 0; i < hilo.length; i++) hilo[i] = suave += (1 - blanda * 0.95) * ((paso ? hilo[i] : t.azar.signo()) - suave);
  const media = hilo.reduce((s, y) => s + y, 0) / hilo.length;
  const queda = Math.exp(-1 / ((c.caida ?? 0.5) * c.hz));
  let pico = 1e-9;
  let previa = 0;
  for (let i = 0, p = 0; i < n; i++) {
    const a = hilo[p] - (i < hilo.length ? media : 0);
    const b = hilo[(p + 1) % hilo.length] - (i + 1 < hilo.length ? media : 0);
    const y = a + (b - a) * (1 - resto);
    x[i] = y;
    hilo[p] = queda * (y + previa) * 0.5;
    previa = y;
    p = (p + 1) % hilo.length;
    pico = Math.max(pico, Math.abs(y));
  }
  for (let i = 0; i < n; i++) x[i] = x[i] / pico * Math.min(1, i / 20) * Math.min(1, (n - i) / 600);
  t.poner(x, c.t0 ?? 0, c.nivel, c.pan);
}
