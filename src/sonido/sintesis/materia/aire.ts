import { FRECUENCIA } from '../dsp';
import { soplo, sucesos, type Curva, type Toma } from '../taller';

/** Ráfaga que pasa de un lado a otro: el tono sube al acercarse y baja al irse. */
export function rafaga(t: Toma, r: {
  t0?: number; largo: number; nivel: number; hz: number; de?: number; a?: number; cima?: number; q?: number;
}): void {
  const { largo: l, hz, de = -0.7, a = 0.7, cima = 0.35 } = r;
  soplo(t, { t0: r.t0, largo: l, nivel: r.nivel, color: 1, q: r.q ?? 1.1, ancho: 0.45, pan: [[0, de], [l * cima, (de + a) / 2], [l, a]],
    env: [[0, 0], [l * cima, 1, -1.6], [l, 0, 2.6]], hz: [[0, hz * 0.45], [l * cima, hz * 1.3], [l, hz * 0.4]],
    agita: { hz: 11, volumen: 0.3, filtro: 0.22 } });
}

/** Silbido de caña: aire por un hueco estrecho. Con tono, pero hecho de soplo. */
export function silbo(t: Toma, s: { t0?: number; largo?: number; env?: Curva; hz: Curva; nivel: number; pan?: Curva; q?: number }): void {
  soplo(t, { ...s, color: 0, q: s.q ?? 22, doble: true, ancho: 0.35, nivel: s.nivel * 1.3, agita: { hz: 5, volumen: 0.6, filtro: 0.035 } });
}

/** Restallido: el aire se rasga en varias descargas seguidas. Seco y muy corto. */
export function restallido(t: Toma, r: { t0?: number; nivel: number; descargas?: readonly number[]; brillo?: number }): void {
  const descargas = r.descargas ?? [0, 0.031, 0.074];
  descargas.forEach((d, i) => {
    const t0 = (r.t0 ?? 0) + d;
    const fuerza = r.nivel * 0.72 ** i;
    const brillo = (r.brillo ?? 7000) * 0.85 ** i;
    soplo(t, { t0, largo: 0.05, nivel: fuerza * 2.2, color: 0, filtro: 'bajo', q: 0.6, ancho: 0.4, pan: t.azar.signo() * 0.4,
      env: [[0, 0], [0.0007, 1], [0.006, 0.42, 2], [0.05, 0, 4]], hz: [[0, brillo], [0.05, 900]] });
    soplo(t, { t0: t0 + 0.001, largo: 0.1, nivel: fuerza * 1.7, color: 1, filtro: 'banda', q: 0.7, ancho: 0.3,
      env: [[0, 0], [0.002, 1], [0.1, 0, 4]], hz: [[0, 900], [0.1, 260]], fuerza: 1 });
  });
}

/** Trueno: el ruido de cada tramo del rayo llega a su hora, cada vez más grave y más lejos. */
export function trueno(t: Toma, tr: { t0?: number; largo: number; nivel: number; golpes?: number; brillo?: number }): void {
  const { azar } = t;
  const golpes: { s: number; f: number; d: number }[] = [];
  sucesos(t, 0, tr.largo * 0.75, [[0, tr.golpes ?? 26], [tr.largo * 0.75, 3, 2]], (s, u) =>
    golpes.push({ s, f: azar.entre(0.3, 1) * (1 - u * 0.75), d: azar.entre(0.03, 0.09) * (1 + u * 2.4) }));
  golpes.push({ s: 0, f: 1, d: 0.12 });
  const env: [number, number][] = [];
  for (let s = 0; s <= tr.largo; s += 0.003) {
    const fin = Math.min(1, (tr.largo - s) / 0.35);
    env.push([s, fin * Math.min(1.6, golpes.reduce((v, g) => s < g.s ? v
      : v + g.f * Math.min(1, (s - g.s) / 0.006) * Math.exp(-(s - g.s) / g.d), 0))]);
  }
  const brillo = tr.brillo ?? 3200;
  soplo(t, { t0: tr.t0, largo: tr.largo, nivel: tr.nivel, env, filtro: 'bajo', color: 1, q: 0.7, ancho: 0.8, fuerza: 1.4,
    hz: [[0, brillo], [tr.largo * 0.22, brillo * 0.32], [tr.largo, 130]], agita: { hz: 13, volumen: 0.3, filtro: 0.4 } });
}

/** Chispas eléctricas: descargas diminutas en racimos irregulares. */
export function chispas(t: Toma, c: { t0?: number; largo?: number; densidad: Curva; nivel: number; hz?: readonly [number, number] }): void {
  const { azar } = t;
  sucesos(t, c.t0 ?? 0, c.largo ?? t.segundos, c.densidad, cuando => {
    const racimo = 1 + Math.floor(azar.uno() ** 2 * 6);
    const cada = azar.entre(0.004, 0.011);
    const pan = azar.signo() * 0.8;
    const fuerza = 0.25 + 0.75 * azar.uno() ** 3;
    for (let k = 0; k < racimo; k++) {
      const n = Math.round(azar.entre(0.001, 0.0035) * FRECUENCIA);
      const x = new Float32Array(n);
      const w = 2 * Math.PI * azar.hz(...(c.hz ?? [1500, 6500])) / FRECUENCIA;
      const fase = azar.uno() * 6;
      for (let i = 0; i < n; i++) x[i] = (0.55 * azar.signo() + 0.45 * Math.sin(w * i + fase)) * (1 - i / n) ** 2 * Math.min(1, i / 5);
      t.poner(x, cuando + k * cada * azar.entre(0.7, 1.4), c.nivel * fuerza * 0.8 ** k, pan);
    }
  });
}
