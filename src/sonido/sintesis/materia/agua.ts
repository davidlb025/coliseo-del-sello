import { FRECUENCIA } from '../dsp';
import { resonar, soplo, sucesos, type Curva, type Toma } from '../taller';

/**
 * Burbujas como las de verdad: cada una canta el tono de su tamaño, sube un poco al cerrarse y se apaga antes
 * cuanto más pequeña es. Pocas son un goteo; cientos, una masa de agua.
 */
export function burbujas(t: Toma, b: {
  t0?: number; largo?: number; densidad: Curva; hz: readonly [number, number]; nivel: number; sube?: number; ancho?: number;
  /** Más de 1: burbujas que suenan más tiempo, mágicas. */
  canto?: number;
}): void {
  const { azar } = t;
  sucesos(t, b.t0 ?? 0, b.largo ?? t.segundos, b.densidad, cuando => {
    const hz = azar.hz(b.hz[0], b.hz[1]);
    const amortigua = (18 + 0.043 * hz + 0.0014 * hz ** 1.5) / (b.canto ?? 1);
    const sube = (b.sube ?? 0.07) * amortigua * azar.entre(0.2, 1.5);
    const n = Math.min(Math.round(5.5 / amortigua * FRECUENCIA), FRECUENCIA >> 1);
    const x = new Float32Array(n);
    let fase = 0;
    for (let i = 0; i < n; i++) {
      const s = i / FRECUENCIA;
      fase += 2 * Math.PI * hz * Math.min(1.3, 1 + sube * s) / FRECUENCIA;
      x[i] = Math.sin(fase) * Math.exp(-amortigua * s) * Math.min(1, i / 50) * Math.min(1, (n - i) / 60);
    }
    // Las grandes empujan más agua.
    const fuerza = (0.15 + 0.85 * azar.uno() ** 2.2) * (b.hz[0] / hz) ** 0.35;
    t.poner(x, cuando, b.nivel * fuerza, azar.signo() * (b.ancho ?? 0.8));
  });
}

/** Salpicadura: el chasquido del agua al abrirse y la lluvia fina que cae detrás. */
export function salpicar(t: Toma, s: { t0?: number; largo: number; nivel: number; pan?: number; fina?: number }): void {
  const { largo: l, t0 = 0 } = s;
  soplo(t, { t0, largo: l, nivel: s.nivel, pan: s.pan, color: 1, filtro: 'banda', q: 0.55, ancho: 0.9,
    env: [[0, 0], [0.006, 1], [l * 0.22, 0.42, 2], [l, 0, 3.5]], hz: [[0, 900], [0.03, 2100], [l * 0.4, 1500], [l, 800]],
    agita: { hz: 34, volumen: 0.5, filtro: 0.4 } });
  soplo(t, { t0: t0 + 0.015, largo: l * 1.1, nivel: s.nivel * 0.3 * (s.fina ?? 1), color: 0, filtro: 'alto', hz: 5200, ancho: 1,
    env: [[0, 0], [l * 0.12, 1], [l * 1.1, 0, 4]], agita: { hz: 45, volumen: 0.8, filtro: 0.2 } });
}

/** Masa de agua que se mueve: grave, redonda y sin parar quieta. */
export function masa(t: Toma, m: { t0?: number; largo?: number; env?: Curva; hz: Curva; nivel: number; pan?: Curva }): void {
  soplo(t, { ...m, filtro: 'bajo', color: 1, q: 1.1, ancho: 0.65, agita: { hz: 6, volumen: 0.45, filtro: 0.55 }, fuerza: 0.6 });
}

/** Trozo de hielo: cristal frío, con parciales que no casan, y un crujido seco delante. */
export function hielo(t: Toma, h: { t0: number; hz: number; nivel: number; pan?: number; caida?: number; crudo?: number }): void {
  const c = h.caida ?? 0.055;
  resonar(t, { t0: h.t0, hz: h.hz, nivel: h.nivel, pan: h.pan, roce: 0.0008, crudo: h.crudo ?? 0.35, desorden: 0.05,
    modos: [[1, 1, c], [1.62, 0.75, c * 0.8], [2.43, 0.45, c * 0.62], [3.71, 0.3, c * 0.42], [5.2, 0.16, c * 0.25]] });
}
