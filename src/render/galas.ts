// Lo que solo llevan los magos jefe, encima de su ropa. Mismos espacios que en vestuario.ts.
import { COLOR, aro, bloque, bola, cono, rombo, superficie, tubo, type Terna } from './comun';
import type { Piezas, Tinte } from './vestuario';

/** 'agua': la copia que llama la Archimaga, hecha de agua. */
export type Aspecto = 'archimaga' | 'archimago' | 'agua' | 'mago' | 'maestro';
const PI = Math.PI;
const PERLA = 0xf4f7ff;
const CORAL = 0xff7d6b;
const MAR = 0x1f63c4;

/** `luces`: lo que brilla sin depender del sol; `flota`, trozos que se mecen junto a los hombros; `grietas`, ocultas hasta que se quiebra. */
export interface Galas { testa: Piezas; tronco: Piezas; capa: Piezas; luces?: Piezas; flota?: Piezas; grietas?: Piezas }

/** Esclavina que cubre los hombros, abierta por delante y con ribete. */
const esclavina = (color: number, ribete: number): Piezas => {
  const punto = (u: number, v: number, g = 0): Terna => {
    const a = PI + (u - 0.5) * 5;
    const r = 0.17 + v * 0.27 + g;
    return [Math.sin(a) * r * 1.12, 1.17 - v * v * 0.3, Math.cos(a) * r * 0.9];
  };
  return [superficie(16, 3, (u, v) => punto(u, v), color, { vario: 0.06 }), superficie(16, 1, (u, v) => punto(u, 0.88 + v * 0.14, 0.008), ribete)];
};

/** Grietas en zigzag por el pecho, la espalda y la capa. */
const quiebros = (color: number): Piezas => {
  const p: Piezas = [];
  const raja = (a0: number, y0: number, r0: number, abre: number, pasos: number, sesgo: number) => {
    const puntos: [number, number, number, number][] = [];
    for (let i = 0; i <= pasos; i++) {
      const a = a0 + (i % 2 ? 0.13 : -0.07) + sesgo * i;
      const r = r0 + abre * i;
      puntos.push([Math.sin(a) * r * 1.1, y0 - i * 0.085, Math.cos(a) * r, i === pasos ? 0.003 : 0.032 - i * 0.002]);
    }
    p.push(tubo(puntos, 4, color));
  };
  raja(0.1, 1.08, 0.265, 0.008, 6, 0.02); raja(-0.55, 0.98, 0.29, 0.006, 4, -0.05); raja(0.75, 1.0, 0.29, 0.006, 4, 0.05);
  raja(PI, 1.08, 0.36, 0.031, 9, 0.02); raja(PI - 0.45, 1.0, 0.385, 0.031, 6, -0.03); raja(PI + 0.5, 0.96, 0.4, 0.031, 6, 0.03);
  return p;
};

/** Capa larga que cae de los hombros y se abre hacia el suelo. */
const manto = (color: number, forro: number, largo: number, vuelo: number): Piezas => [0, 0.012].map((g, k) => superficie(10, 5, (u, v): Terna => {
  const a = PI + (u - 0.5) * (1.9 + v * 0.35);
  const r = 0.33 + v * vuelo + Math.cos(u * PI * 8) * 0.022 * v - g;
  return [Math.sin(a) * r * 1.1, 1.13 - v * largo, Math.cos(a) * r];
}, k ? forro : color, { vario: 0.05 }));

/** `luz`: color del elemento. */
export function galas(aspecto: Aspecto, t: Tinte, luz: number): Galas {
  if (aspecto === 'mago') return { testa: [], tronco: [...esclavina(t.clara, COLOR.oro), rombo(0.05, COLOR.oro, { p: [0, 1.06, 0.25], e: [1, 1.2, 0.5] })], capa: manto(t.honda, t.ribete, 0.62, 0.3) };
  if (aspecto === 'maestro') {
    const tronco: Piezas = [aro(0.2, 0.03, COLOR.oro, { p: [0, 1.14, -0.01], r: [PI / 2, 0, 0] })];
    const luces: Piezas = [rombo(0.06, luz, { p: [0, 1.0, 0.27], e: [1, 1.4, 0.5] })];
    const flota: Piezas = [];
    for (const s of [-1, 1]) {
      // hombreras de tres lamas, anchas y en punta hacia fuera
      for (let k = 0; k < 3; k++) tronco.push(bloque(0.46 - k * 0.09, 0.085, 0.44 - k * 0.07, k % 2 ? t.ribete : COLOR.oro, { p: [s * (0.4 + k * 0.06), 1.08 + k * 0.085, 0], r: [0, 0, s * (0.12 + k * 0.16)] }));
      tronco.push(cono(0.075, 0.34, 4, COLOR.oro, { p: [s * 0.66, 1.33, 0], r: [0, 0, -s * 0.75] }));
      luces.push(rombo(0.055, luz, { p: [s * 0.44, 1.12, 0.24], e: [1, 1.2, 0.6] }));
      for (let k = 0; k < 2; k++) flota.push(rombo(0.12 - k * 0.03, luz, { p: [s * (0.74 + k * 0.02), 1.72 + k * 0.38, -0.16], e: [0.7, 1.9, 0.7], r: [0, 0, -s * 0.25] }));
    }
    return { testa: [], tronco, capa: manto(t.honda, t.ribete, 1.03, 0.36), luces, flota };
  }
  if (aspecto === 'archimaga') {
    const testa: Piezas = [aro(0.315, 0.03, COLOR.oro, { p: [0, 0.15, -0.02], r: [PI / 2 - 0.12, 0, 0] })];
    // diadema de coral y perlas, más alta al frente
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.42;
      const h = 0.4 - Math.abs(i) * 0.06;
      const [x, z] = [Math.sin(a) * 0.31, Math.cos(a) * 0.31 - 0.02];
      testa.push(tubo([[x, 0.15, z, 0.036], [x * 1.12, 0.15 + h * 0.55, z * 1.05, 0.026], [x * 1.3, 0.15 + h, z * 1.0, 0.004]], 5, i % 2 ? PERLA : CORAL));
      if (i % 2 === 0) testa.push(bola(0.035, PERLA, { p: [x * 1.06, 0.17, z * 1.06 + 0.01] }));
    }
    testa.push(rombo(0.06, 0x5fe0ff, { p: [0, 0.2, 0.32], e: [0.8, 1.5, 0.5] }));
    const tronco: Piezas = [];
    for (const s of [-1, 1]) {
      // hombreras de concha
      for (let k = 0; k < 5; k++) tronco.push(cono(0.062, 0.36 - Math.abs(k - 2) * 0.045, 4, k % 2 ? PERLA : 0x8fd4ff, { p: [s * (0.36 + Math.abs(k - 2) * -0.01), 1.13, (k - 2) * 0.085], r: [(k - 2) * 0.32, 0, -s * 1.05] }));
      tronco.push(bola(0.055, PERLA, { p: [s * 0.25, 1.12, 0.1] }));
    }
    return { testa, tronco, capa: manto(MAR, 0x9fe6ff, 1.05, 0.34) };
  }
  if (aspecto === 'archimago') {
    // el Sello, como un sol detrás de la cabeza
    const z = -0.36;
    const testa: Piezas = [aro(0.5, 0.03, COLOR.oro, { p: [0, 0.16, z] }), aro(0.39, 0.014, 0x78e7bb, { p: [0, 0.16, z] })];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      const l = i % 3 ? 0.13 : 0.24;
      testa.push(cono(0.045, l, 4, i % 3 ? 0xc9942e : COLOR.oro, { p: [Math.sin(a) * (0.52 + l / 2), 0.16 + Math.cos(a) * (0.52 + l / 2), z], r: [0, 0, -a], e: [1, 1, 0.5] }));
      if (i % 3 === 0) testa.push(rombo(0.05, 0x78e7bb, { p: [Math.sin(a) * 0.5, 0.16 + Math.cos(a) * 0.5, z + 0.04], e: [1, 1, 0.5] }));
    }
    const tronco: Piezas = [];
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      tronco.push(bloque(0.3 - k * 0.045, 0.07, 0.34 - k * 0.05, k % 2 ? 0x2a2140 : COLOR.oro, { p: [s * (0.33 + k * 0.035), 1.1 + k * 0.065, 0], r: [0, 0, -s * (0.35 - k * 0.05)] }));
    }
    return { testa, tronco, capa: manto(0x2a2140, COLOR.oro, 1.05, 0.36), grietas: quiebros(0xffa51f) };
  }
  return { testa: [], tronco: [], capa: [] };
}
