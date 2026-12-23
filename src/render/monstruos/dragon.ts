// Los dos dragones. Brasas: cuadrúpedo pesado, corona de cuernos y alas de murciélago.
// Tormenta: esbelto, de dos patas, con cornamenta, vela en el lomo y alas de vencejo.
import * as THREE from 'three';
import { bloque, cono, rombo, type Terna } from '../comun';
import { Modelador, curva, materialMonstruo, mezcla, type Anillo, type Peso } from './modelador';

const PI = Math.PI;
const BRASAS = {
  lomo: 0x3a0f18, escama: 0x9c1f22, escamaClara: 0xc23628, vientre: 0xe08a3c, vientreClaro: 0xf2b160,
  cuerno: 0x33222a, cuernoPunta: 0xe9cf9c, garra: 0x2a1c22, hueso: 0x64161b, membrana: 0xa92a1f, borde: 0xee7a2e, boca: 0x4b0d14, diente: 0xfff0d2, ojo: 0xffd23c,
};
const TORMENTA: typeof BRASAS = {
  lomo: 0x1c2547, escama: 0x33508c, escamaClara: 0x5b86c4, vientre: 0xb9d6e6, vientreClaro: 0xe4f3f7,
  cuerno: 0x59708f, cuernoPunta: 0xeafcff, garra: 0x18203a, hueso: 0x263a6e, membrana: 0x3a5aa6, borde: 0x86e6ff, boca: 0x1a1f45, diente: 0xffffff, ojo: 0xb8fbff,
};
/** Espinazo de la punta de la cola a la nuca: x implícita 0; [y, z, ancho, arriba, abajo]. */
const ESPINAZO_BRASAS = [
  [0.42, -6.1, 0.05, 0.05, 0.05], [0.36, -5.4, 0.13, 0.13, 0.11], [0.42, -4.6, 0.21, 0.21, 0.18], [0.6, -3.85, 0.31, 0.3, 0.27], [0.86, -3.1, 0.43, 0.4, 0.37],
  [1.18, -2.4, 0.58, 0.52, 0.5], [1.5, -1.75, 0.78, 0.66, 0.66], // cola
  [1.72, -1.0, 0.95, 0.78, 0.8], // cadera
  [1.82, -0.1, 0.86, 0.78, 0.78],
  [1.95, 0.7, 1.08, 0.92, 1.0], // pecho
  [2.3, 1.35, 0.82, 0.66, 0.84],
  [2.75, 1.75, 0.55, 0.48, 0.56], [3.2, 1.9, 0.43, 0.42, 0.44], [3.62, 1.95, 0.38, 0.38, 0.38], [3.98, 2.15, 0.36, 0.34, 0.34], [4.15, 2.5, 0.36, 0.32, 0.3], // cuello
];
const ESPINAZO_TORMENTA = [
  [0.95, -7.0, 0.03, 0.03, 0.03], [0.7, -6.1, 0.08, 0.08, 0.07], [0.62, -5.2, 0.13, 0.13, 0.12], [0.72, -4.3, 0.19, 0.19, 0.17], [0.98, -3.4, 0.27, 0.26, 0.24],
  [1.35, -2.5, 0.37, 0.36, 0.34], [1.75, -1.7, 0.5, 0.48, 0.46], // cola
  [2.05, -0.9, 0.62, 0.58, 0.6], // cadera
  [2.2, -0.1, 0.56, 0.55, 0.56],
  [2.35, 0.6, 0.7, 0.66, 0.8], // pecho, con quilla
  [2.65, 1.15, 0.5, 0.46, 0.6],
  [3.02, 1.5, 0.33, 0.32, 0.35], [3.38, 1.6, 0.27, 0.27, 0.28], [3.72, 1.66, 0.24, 0.25, 0.25], [4.0, 1.9, 0.24, 0.24, 0.23], [4.12, 2.28, 0.25, 0.23, 0.22], // cuello
];
const COLA = 6;
const CUELLO = 5;

export interface HuesosDragon {
  raiz: THREE.Bone; cadera: THREE.Bone; pecho: THREE.Bone; cuello: THREE.Bone[]; cabeza: THREE.Bone; mandibula: THREE.Bone; cola: THREE.Bone[];
  /** [izquierda (+X), derecha (-X)] */
  alas: { hombro: THREE.Bone; codo: THREE.Bone; dedos: THREE.Bone[]; aleta: THREE.Bone }[];
  delante: { alto: THREE.Bone; bajo: THREE.Bone; pie: THREE.Bone }[];
  detras: { alto: THREE.Bone; bajo: THREE.Bone; pie: THREE.Bone }[];
}

function construir(tormenta: boolean) {
  const C = tormenta ? TORMENTA : BRASAS;
  const ESPINAZO = tormenta ? ESPINAZO_TORMENTA : ESPINAZO_BRASAS;
  const m = new Modelador();
  const raiz = m.hueso('raiz', -1, [0, 0, 0]);
  const en = (i: number): Terna => [0, ESPINAZO[i][0], ESPINAZO[i][1]];
  const cadera = m.hueso('cadera', raiz, en(7));
  const cola: number[] = [];
  for (let i = 0; i < COLA; i++) cola.push(m.hueso(`cola${i}`, i ? cola[i - 1] : cadera, en(6 - i)));
  const pecho = m.hueso('pecho', cadera, en(8));
  const cuello: number[] = [];
  for (let i = 0; i < CUELLO; i++) cuello.push(m.hueso(`cuello${i}`, i ? cuello[i - 1] : pecho, en(10 + i)));
  const cabeza = m.hueso('cabeza', cuello[CUELLO - 1], en(15));

  // Peso de cada punto del espinazo: mezcla entre los huesos vecinos.
  const cadena = [cola[5], cola[4], cola[3], cola[2], cola[1], cola[0], cadera, pecho, pecho, pecho, cuello[0], cuello[1], cuello[2], cuello[3], cuello[4], cabeza];
  const pesoEn = (t: number): Peso => {
    const a = Math.min(cadena.length - 1.001, Math.max(0, t < 7 ? t - 0.5 : t - 0.35));
    const i = Math.floor(a);
    return [cadena[i], cadena[i + 1], a - i];
  };
  const anilloEn = (t: number): Anillo => {
    const [y, z, ancho, arriba, abajo] = curva(ESPINAZO, t);
    return { c: [0, y, z], ancho, arriba, abajo, peso: pesoEn(t) };
  };
  const PASOS = 60;
  const total = ESPINAZO.length - 1;
  const t = (i: number) => (i / PASOS) * total;
  // El vientre son placas solapadas; por la junta asoma la brasa.
  m.piel(Array.from({ length: PASOS + 1 }, (_, i) => anilloEn(t(i))), 12, (a, i) => {
    const b = Math.abs(a);
    const s = t(i);
    if (b > PI * 0.68 && s > 4) {
      if (i % 3 === 2) return { color: tormenta ? 0x3f7fae : 0x7c1c10, luz: 1, sitio: Math.max(0, (s - 7) / 8.5) };
      return { color: i % 3 ? C.vientre : C.vientreClaro };
    }
    return { color: b < PI * 0.2 ? C.lomo : b < PI * 0.48 ? C.escama : C.escamaClara };
  }, (a, i) => (Math.abs(a) > PI * 0.68 && t(i) > 4 ? 1 + [0.07, 0.035, -0.02][i % 3] : 1 + (Math.abs(a) < PI * 0.5 ? 0.025 * (i % 2) : 0)));

  // Cresta: púas en el lomo, mayores en la cruz.
  for (let k = 0; k < (tormenta ? 0 : 24); k++) {
    const s = 0.9 + (k / 23) * 13.6;
    const an = anilloEn(s);
    const an2 = anilloEn(s + 0.1);
    const dy = an2.c[1] - an.c[1];
    const dz = an2.c[2] - an.c[2];
    const l = Math.hypot(dy, dz) || 1;
    const [ny, nz] = [dz / l, -dy / l]; // hacia fuera del lomo
    const alto = 0.2 + 0.36 * Math.exp(-(((s - 9.5) / 3.6) ** 2)) + (k % 2) * 0.06;
    const by = an.c[1] + ny * an.arriba * 0.9;
    const bz = an.c[2] + nz * an.arriba * 0.9;
    const ancho = 0.05 + alto * 0.12;
    const p = (av: number, al: number, x: number): Terna => [x, by + (dy / l) * av + ny * al, bz + (dz / l) * av + nz * al];
    const cima = p(-alto * 0.75, alto, 0);
    const w = an.peso;
    const [f, d1, d2, tr] = [p(alto * 0.55, 0, 0), p(-alto * 0.1, 0, ancho), p(-alto * 0.1, 0, -ancho), p(-alto * 0.5, 0, 0)];
    for (const [a, b] of [[f, d1], [f, d2], [tr, d1], [tr, d2]]) m.tri([a, b, cima], [w, w, w], { color: k % 2 ? C.cuerno : 0x4a2a2c });
  }
  if (tormenta) {
    // Vela de radios: alta en la cruz, baja hacia la cola y la nuca, encendida en el filo.
    const N = 30;
    const radio = (k: number) => {
      const s = 1.6 + (k / N) * 13;
      const an = anilloEn(s);
      const an2 = anilloEn(s + 0.1);
      const l = Math.hypot(an2.c[1] - an.c[1], an2.c[2] - an.c[2]) || 1;
      const [ty, tz] = [(an2.c[1] - an.c[1]) / l, (an2.c[2] - an.c[2]) / l];
      const alto = 0.14 + 0.62 * Math.exp(-(((s - 9.2) / 2.6) ** 2)) + 0.24 * Math.exp(-(((s - 13.4) / 1.3) ** 2)) + (k % 3 === 0 ? 0.12 : 0);
      const p = (h: number, atras: number): Terna => [0, an.c[1] + tz * (an.arriba * 0.85 + h) - ty * atras, an.c[2] - ty * (an.arriba * 0.85 + h) - tz * atras];
      return { base: p(0, 0), medio: p(alto * 0.62, alto * 0.45), cima: p(alto, alto * 0.95), w: an.peso, alto };
    };
    for (let k = 0; k < N; k++) {
      const [a, b] = [radio(k), radio(k + 1)];
      m.quad(a.base, b.base, b.medio, a.medio, a.w, b.w, b.w, a.w, { color: C.membrana });
      m.quad(a.medio, b.medio, b.cima, a.cima, a.w, b.w, b.w, a.w, { color: C.borde, luz: 0.25, sitio: 0.5 });
      if (k % 3 === 0) m.punta([[...a.base, 0.05], [...a.medio, 0.035], [...a.cima, 0.004]], a.w, 4, () => ({ color: C.hueso }), 2);
    }
  }
  // Remate de la cola: maza de púas, o timón partido en dos.
  const [ty, tz] = ESPINAZO[0];
  if (tormenta) for (const s of [1, -1]) {
    const w: Peso = [cola[5], cola[5], 0];
    const [a, b, c1, d]: Terna[] = [[0, ty - 0.12, tz + 1.0], [s * 0.62, ty + 0.12, tz + 0.15], [s * 0.95, ty + 0.35, tz - 1.0], [s * 0.12, ty + 0.05, tz - 0.25]];
    m.tri([a, b, d], [w, w, w], { color: C.membrana });
    m.tri([b, c1, d], [w, w, w], { color: C.borde, luz: 0.25, sitio: 0.3 });
    m.punta([[...a, 0.06], [...b, 0.045], [...c1, 0.004]], w, 4, () => ({ color: C.hueso }), 5);
  } else for (const [x, y] of [[1, 0.1], [-1, 0.1], [0, 1]]) m.punta([[0, ty, tz + 0.45, 0.1], [x * 0.3, ty + y * 0.32, tz + 0.1, 0.09], [x * 0.42, ty + y * 0.5, tz - 0.4, 0.01]], cola[5], 5, (u) => ({ color: u < 0.5 ? C.cuerno : C.cuernoPunta }), 4);
  if (!tormenta) m.punta([[0, ty, tz + 0.3, 0.12], [0, ty, tz - 0.2, 0.12], [0, ty + 0.1, tz - 0.8, 0.01]], cola[5], 5, (u) => ({ color: u < 0.5 ? C.cuerno : C.cuernoPunta }), 4);

  // ---------- Cabeza (medidas locales, con la nuca en el origen) ----------
  const [cy0, cz0] = ESPINAZO[15];
  const K = tormenta ? 1.02 : 1.18;
  const loc = (x: number, y: number, z: number): Terna => [x * K, cy0 + y * K, cz0 + z * K];
  const local = (p: number[][]) => p.map(([x, y, z, r]) => [...loc(x, y, z), r * K]);
  const mandibula = m.hueso('mandibula', cabeza, loc(0, -0.12, 0.08));
  const w0: Peso = [cabeza, cabeza, 0];
  const wm: Peso = [mandibula, mandibula, 0];
  const craneo = tormenta
    ? [[-0.2, 0.0, 0.25, 0.22, 0.21], [0.06, 0.04, 0.32, 0.27, 0.17], [0.32, 0.04, 0.29, 0.24, 0.13], [0.52, 0.02, 0.21, 0.16, 0.1], [0.85, -0.02, 0.15, 0.12, 0.08], [1.2, -0.06, 0.12, 0.1, 0.08], [1.48, -0.1, 0.1, 0.1, 0.09], [1.68, -0.18, 0.03, 0.04, 0.08]]
    : [[-0.2, 0.0, 0.31, 0.27, 0.26], [0.08, 0.05, 0.42, 0.33, 0.2], [0.34, 0.05, 0.4, 0.31, 0.16], [0.52, 0.03, 0.3, 0.2, 0.14], [0.78, 0.0, 0.25, 0.16, 0.12], [1.05, -0.03, 0.23, 0.15, 0.11], [1.24, -0.04, 0.21, 0.17, 0.11], [1.4, -0.07, 0.13, 0.09, 0.08]];
  m.piel(craneo.map(([z, y, an, ar, ab]) => ({ c: loc(0, y, z), ancho: an * K, arriba: ar * K, abajo: ab * K, peso: w0 })), 10,
    (a) => ({ color: Math.abs(a) > PI * 0.72 ? C.boca : Math.abs(a) < PI * 0.25 ? C.lomo : C.escama }));
  const quijada = tormenta
    ? [[0.0, -0.15, 0.27, 0.04, 0.13], [0.3, -0.17, 0.23, 0.04, 0.12], [0.7, -0.16, 0.14, 0.03, 0.08], [1.1, -0.17, 0.11, 0.03, 0.07], [1.36, -0.17, 0.09, 0.03, 0.06], [1.5, -0.17, 0.03, 0.02, 0.03]]
    : [[0.0, -0.17, 0.36, 0.05, 0.17], [0.3, -0.2, 0.32, 0.05, 0.16], [0.65, -0.19, 0.22, 0.04, 0.12], [1.0, -0.18, 0.19, 0.04, 0.1], [1.22, -0.17, 0.15, 0.04, 0.09], [1.32, -0.16, 0.07, 0.03, 0.04]];
  m.piel(quijada.map(([z, y, an, ar, ab]) => ({ c: loc(0, y, z), ancho: an * K, arriba: ar * K, abajo: ab * K, peso: wm })), 8,
    (a) => (Math.abs(a) < PI * 0.35 ? { color: C.boca, luz: 0.9, sitio: 0.95 } : { color: Math.abs(a) > PI * 0.7 ? C.vientre : C.escamaClara }));
  for (const s of [-1, 1]) {
    // ceño, ojo hundido y pómulo
    m.pieza(bloque(0.2 * K, 0.12 * K, 0.5 * K, C.lomo, { p: loc(s * (tormenta ? 0.19 : 0.27), tormenta ? 0.2 : 0.27, 0.4), r: [0.32, -s * 0.32, -s * 0.42] }), cabeza);
    m.pieza(rombo(0.1 * K, C.ojo, { p: loc(s * (tormenta ? 0.235 : 0.335), tormenta ? 0.1 : 0.13, 0.46), e: [0.45, 0.62, 1.25], r: [0.25, -s * 0.3, 0] }), cabeza, 1.5, 9);
    m.pieza(bloque(0.13 * K, 0.1 * K, 0.42 * K, C.escamaClara, { p: loc(s * (tormenta ? 0.25 : 0.35), -0.03, 0.36), r: [-0.1, -s * 0.3, 0] }), cabeza);
    m.pieza(rombo(0.05 * K, 0x1c080c, { p: loc(s * (tormenta ? 0.08 : 0.15), tormenta ? 0 : 0.06, tormenta ? 1.42 : 1.29), e: [0.7, 0.6, 1.3] }), cabeza);
    m.pieza(bloque(0.12 * K, 0.09 * K, 0.2 * K, C.escama, { p: loc(s * (tormenta ? 0.05 : 0.12), tormenta ? 0.03 : 0.12, 1.2), r: [0.2, s * 0.2, 0] }), cabeza);
    if (tormenta) {
      // cornamenta: viga larga hacia atrás con candiles, y puntas que chispean
      const asta = (pts: number[][], luzPunta: number) => m.punta(local(pts), cabeza, 5, (u) => ({ color: u < 0.6 ? C.cuerno : C.cuernoPunta, luz: u < 0.6 ? 0 : luzPunta, sitio: 1 }), 7);
      asta([[s * 0.18, 0.2, 0.05, 0.1], [s * 0.4, 0.55, -0.3, 0.085], [s * 0.72, 0.85, -0.85, 0.065], [s * 0.78, 1.35, -1.3, 0.004]], 0.7);
      asta([[s * 0.36, 0.5, -0.24, 0.07], [s * 0.42, 0.86, -0.12, 0.05], [s * 0.38, 1.18, 0.06, 0.004]], 0.7);
      asta([[s * 0.56, 0.7, -0.56, 0.065], [s * 0.74, 1.05, -0.5, 0.045], [s * 0.78, 1.4, -0.42, 0.004]], 0.7);
      asta([[s * 0.72, 0.86, -0.86, 0.055], [s * 1.02, 0.98, -0.98, 0.04], [s * 1.22, 1.24, -1.06, 0.004]], 0.7);
      // aletas tras la mejilla y bigotes largos
      const w: Peso = [cabeza, cabeza, 0];
      for (const [y0, y1, z1] of [[0.12, 0.34, -0.7], [-0.02, 0.02, -0.82], [-0.14, -0.3, -0.62]]) m.tri([loc(s * 0.28, y0 + 0.08, 0.02), loc(s * 0.28, y0 - 0.1, 0.02), loc(s * 0.72, y1, z1)], [w, w, w], { color: C.borde, luz: 0.2, sitio: 0.9 });
      m.punta(local([[s * 0.11, -0.1, 1.35, 0.028], [s * 0.4, -0.02, 1.0, 0.022], [s * 0.62, -0.28, 0.35, 0.016], [s * 0.7, -0.2, -0.3, 0.003]]), cabeza, 4, () => ({ color: C.borde, luz: 0.3, sitio: 0.95 }), 8);
    } else {
    // corona: tres pares de cuernos
    const cu = (u: number) => ({ color: u < 0.55 ? C.cuerno : C.cuernoPunta });
    m.punta(local([[s * 0.24, 0.24, 0.06, 0.15], [s * 0.42, 0.52, -0.34, 0.135], [s * 0.56, 0.62, -0.86, 0.09], [s * 0.5, 0.98, -1.32, 0.005]]), cabeza, 6, cu, 8);
    m.punta(local([[s * 0.35, 0.1, -0.02, 0.11], [s * 0.62, 0.14, -0.32, 0.085], [s * 0.74, 0.32, -0.68, 0.004]]), cabeza, 5, cu, 5);
    m.punta(local([[s * 0.34, -0.16, 0.1, 0.08], [s * 0.54, -0.24, -0.12, 0.06], [s * 0.6, -0.2, -0.4, 0.004]]), mandibula, 5, cu, 4);
    m.punta(local([[s * 0.12, -0.24, 1.0, 0.05], [s * 0.15, -0.4, 0.92, 0.03], [s * 0.15, -0.5, 0.78, 0.003]]), mandibula, 4, cu, 3);
    }
    for (let i = 0; i < 6; i++) {
      const z = 0.58 + i * 0.135;
      const x = (tormenta ? 0.15 : 0.235) - i * 0.012 - (i === 5 ? 0.05 : 0);
      const l = i === 4 ? 0.21 : i === 1 ? 0.13 : 0.075;
      m.pieza(cono((0.024 + l * 0.1) * K, l * K, 4, C.diente, { p: loc(s * x, -0.08 - l / 2, z), r: [PI, 0, 0] }), cabeza);
      if (i < 5) m.pieza(cono(0.028 * K, 0.075 * K, 4, C.diente, { p: loc(s * (x - 0.05), -0.12, z + 0.06) }), mandibula);
    }
  }
  if (!tormenta) m.punta(local([[0, 0.08, 1.12, 0.075], [0, 0.26, 1.12, 0.05], [0, 0.38, 1.02, 0.003]]), cabeza, 5, (u) => ({ color: u < 0.5 ? C.cuerno : C.cuernoPunta }), 3);

  // ---------- Patas ----------
  const pata = (s: number, trasera: boolean) => {
    const j: Terna[] = tormenta ? [[s * 0.5, 2.0, -0.55], [s * 0.86, 1.2, 0.25], [s * 0.78, 0.6, -0.55], [s * 0.82, 0.14, -0.1]] : trasera
      ? [[s * 0.78, 1.72, -1.05], [s * 1.22, 1.08, -0.5], [s * 1.18, 0.5, -1.25], [s * 1.24, 0.14, -0.85]]
      : [[s * 0.86, 1.95, 0.85], [s * 1.34, 1.18, 0.5], [s * 1.26, 0.42, 0.98], [s * 1.28, 0.14, 1.12]];
    const n = trasera ? 'detras' : 'delante';
    const alto = m.hueso(`${n}Alto`, trasera ? cadera : pecho, j[0]);
    const bajo = m.hueso(`${n}Bajo`, alto, j[1]);
    const pie = m.hueso(`${n}Pie`, bajo, j[2]);
    const r = tormenta ? [0.5, 0.27, 0.13, 0.16] : trasera ? [0.62, 0.36, 0.2, 0.22] : [0.52, 0.33, 0.25, 0.24];
    const pts = j.map((p, i) => [...p, r[i]]);
    const N = 9;
    const huesos = [alto, bajo, pie, pie];
    m.piel(Array.from({ length: N + 1 }, (_, i): Anillo => {
      const u = (i / N) * 3;
      const [x, y, z, rr] = curva(pts, u);
      const k = Math.min(2, Math.floor(u + 0.001));
      const f = u - k;
      // el hueso manda en su tramo; en la articulación se reparte a medias
      const peso: Peso = f < 0.35 && k > 0 ? [huesos[k - 1], huesos[k], 0.5 + f / 0.7] : [huesos[k], huesos[k], 0];
      return { c: [x, y, z], ancho: rr, arriba: rr, abajo: rr * 1.15, peso };
    }), 8, (_, i) => ({ color: i < 3 ? C.escama : i < 6 ? C.escamaClara : C.lomo }));
    // espolón en el codo, dedos y garras
    m.punta([[j[1][0], j[1][1], j[1][2] - 0.1, 0.12], [j[1][0] + s * 0.08, j[1][1] + 0.1, j[1][2] - 0.36, 0.07], [j[1][0] + s * 0.1, j[1][1] + 0.26, j[1][2] - 0.55, 0.004]], bajo, 5, () => ({ color: C.cuerno }), 3);
    for (const d of [-1, 0, 1]) {
      const [x, , z] = j[3];
      const a = d * 0.5 + s * 0.12;
      const q = (l: number, y: number, rr: number) => [x + Math.sin(a) * l, y, z + Math.cos(a) * l, rr];
      m.punta([q(-0.12, 0.2, 0.17), q(0.2, 0.2, 0.15), q(0.42, 0.1, 0.1)], pie, 6, () => ({ color: C.lomo }), 3);
      m.punta([q(0.36, 0.14, 0.085), q(0.55, 0.15, 0.065), q(0.74, 0.02, 0.004)], pie, 5, (u) => ({ color: u < 0.5 ? C.garra : C.cuernoPunta }), 3);
    }
    m.punta([[j[3][0], 0.2, j[3][2] - 0.1, 0.09], [j[3][0], 0.14, j[3][2] - 0.35, 0.06], [j[3][0], 0.02, j[3][2] - 0.5, 0.004]], pie, 5, () => ({ color: C.garra }), 3);
  };

  // ---------- Alas: se modelan abiertas y planas; el gesto las recoge ----------
  const ala = (s: number) => {
    const Y = tormenta ? 2.78 : 2.62;
    const q = (x: number, z: number, y = Y): Terna => [s * x, y, z];
    const S = tormenta ? q(0.38, 0.55) : q(0.55, 0.55);
    const E = tormenta ? q(1.85, -0.35) : q(1.95, 0.0);
    const W = tormenta ? q(3.7, 0.75) : q(3.35, 0.85);
    const hombro = m.hueso('hombro', pecho, S);
    const codo = m.hueso('codo', hombro, E);
    const aleta = m.hueso('aleta', hombro, E);
    const dedos = [0, 1, 2, 3].map((i) => m.hueso(`dedo${i}`, codo, W));
    // brazo y antebrazo
    const fino = tormenta ? 0.7 : 1;
    const brazo = [[...S, 0.3 * fino], [...mezcla(S, E, 0.5), 0.22 * fino], [...E, 0.17 * fino], [...mezcla(E, W, 0.5), 0.14 * fino], [...W, 0.12 * fino]];
    m.piel(Array.from({ length: 9 }, (_, i): Anillo => {
      const u = i / 2;
      const [x, y, z, r] = curva(brazo, u);
      const peso: Peso = u < 1.75 ? [hombro, hombro, 0] : u < 2.3 ? [hombro, codo, 0.5] : [codo, codo, 0];
      return { c: [x, y, z], ancho: r, arriba: r, abajo: r, peso };
    }), 6, () => ({ color: C.hueso }));
    // garra de la muñeca
    m.punta([[W[0] - s * 0.05, Y, W[2] - 0.05, 0.13 * fino], [W[0] + s * 0.05, Y, W[2] + 0.35, 0.1 * fino], [W[0] + s * 0.3, Y - 0.05, W[2] + 0.65, 0.004]], codo, 5, (u) => ({ color: u < 0.4 ? C.cuerno : C.cuernoPunta }), 4);
    // radios de la membrana: desde, hasta, hueso y comba
    const radios: { a: Terna; b: Terna; h: number; comba: number }[] = tormenta ? [
      { a: W, b: q(7.6, -1.5), h: dedos[0], comba: 0.55 }, { a: W, b: q(6.3, -2.9), h: dedos[1], comba: 0.3 },
      { a: W, b: q(4.7, -3.3), h: dedos[2], comba: 0.12 }, { a: W, b: q(3.2, -2.9), h: dedos[3], comba: 0 },
      { a: E, b: q(1.65, -2.3), h: aleta, comba: 0 }, { a: q(0.38, 0.45, Y - 0.1), b: q(0.32, -1.5, 2.4), h: pecho, comba: 0 },
    ] : [
      { a: W, b: q(6.5, 0.05), h: dedos[0], comba: 0.5 }, { a: W, b: q(6.0, -1.85), h: dedos[1], comba: 0.34 },
      { a: W, b: q(4.75, -3.0), h: dedos[2], comba: 0.18 }, { a: W, b: q(3.2, -3.2), h: dedos[3], comba: 0.02 },
      { a: E, b: q(1.7, -2.75), h: aleta, comba: 0 }, { a: q(0.55, 0.45, Y - 0.1), b: q(0.5, -1.75, 2.1), h: pecho, comba: 0 },
    ];
    const enRadio = (k: number, u: number): Terna => {
      const { a, b, comba } = radios[k];
      const p = mezcla(a, b, u);
      const c = Math.sin(u * PI) * comba;
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      return [p[0] + s * (-(b[2] - a[2]) / l) * c * 0.9, p[1] + Math.sin(u * PI) * 0.12, p[2] + (Math.abs(b[0] - a[0]) / l) * c * 0.9];
    };
    radios.slice(0, 5).forEach((r, k) => {
      const gordo = k === 4 ? 0.07 : 0.1;
      m.piel(Array.from({ length: 7 }, (_, i): Anillo => { const u = i / 6; const rr = gordo * (1 - u * 0.82); return { c: enRadio(k, u), ancho: rr, arriba: rr, abajo: rr, peso: [r.h, r.h, 0] }; }), 5, (_, i) => ({ color: i < 4 ? C.hueso : C.cuerno }));
      const fin = enRadio(k, 1);
      const previo = enRadio(k, 0.9);
      if (k < 4) m.punta([[...fin, 0.03], [...mezcla(previo, fin, 1.9), 0.004]], r.h, 4, () => ({ color: C.cuernoPunta }), 1);
    });
    const NU = 6;
    const NV = 4;
    for (let k = 0; k < 5; k++) {
      const [ha, hb] = [radios[k].h, radios[k + 1].h];
      const p = (i: number, j: number): Terna => {
        const v = j / NV;
        const u = (i / NU) * (1 - Math.sin(v * PI) * (k === 4 ? 0.12 : tormenta ? 0.36 : 0.2));
        const x = mezcla(enRadio(k, u), enRadio(k + 1, u), v);
        return [x[0], x[1] - Math.sin(v * PI) * 0.26 * u, x[2]];
      };
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
        const w = (jj: number): Peso => [ha, hb, jj / NV];
        const filo = i === NU - 1;
        m.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), w(j), w(j + 1), w(j + 1), w(j), { color: filo ? C.borde : i > 3 ? (tormenta ? 0x4c7ccc : 0xc8411f) : C.membrana, luz: filo ? 0.12 : 0.05, sitio: 9 }, 0.09);
      }
    }
  };
  for (const s of [1, -1]) { if (!tormenta) pata(s, false); pata(s, true); ala(s); }
  return m;
}

/** Malla y huesos de un dragón; la animación está en `gestoDragon.ts`. */
export function modelarDragon(tormenta: boolean) {
  const { material, luz } = materialMonstruo(tormenta ? 0x7fe8ff : 0xff7a1e);
  const m = construir(tormenta);
  const grupo = new THREE.Group();
  const malla = m.malla(material);
  grupo.add(malla);
  const uno = (n: string) => m.huesos.find((h) => h.name === n)!;
  const par = (n: string) => m.huesos.filter((h) => h.name === n);
  const patas = (n: string) => par(`${n}Alto`).map((alto, i) => ({ alto, bajo: par(`${n}Bajo`)[i], pie: par(`${n}Pie`)[i] }));
  const huesos: HuesosDragon = {
    raiz: uno('raiz'), cadera: uno('cadera'), pecho: uno('pecho'), cabeza: uno('cabeza'), mandibula: uno('mandibula'),
    cuello: Array.from({ length: CUELLO }, (_, i) => uno(`cuello${i}`)), cola: Array.from({ length: COLA }, (_, i) => uno(`cola${i}`)),
    alas: par('hombro').map((hombro, i) => ({ hombro, codo: par('codo')[i], aleta: par('aleta')[i], dedos: [0, 1, 2, 3].map((k) => par(`dedo${k}`)[i]) })),
    delante: patas('delante'), detras: patas('detras'),
  };
  for (const a of huesos.alas) a.hombro.rotation.order = 'ZYX';
  return { grupo, huesos, luz, material, malla };
}
