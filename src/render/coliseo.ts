// Coliseo completo: todo lo estático se funde en pocas mallas.
import * as THREE from 'three';
import { COLOR, aro, bloque, bola, caja, cono, cilindro, fundir, malla, materialPlano, pieza, rombo } from './comun';
import { ARENA, type Arena, type Puerta } from '../datos/arena';

export const ARENA_R = { x: ARENA.semiejeX, z: ARENA.semiejeZ };
export const PEDESTALES: [number, number][] = ARENA.pedestales.map((p) => [p.x, p.z]);
export const PUERTA = { medioAncho: 3.4, fondo: 3 } as const;

const PI2 = Math.PI * 2;

// ---------- Medidas que salen de la arena ----------
/** Filas de gradas y pisos de arcos: cuanta más gente, más alto el coliseo. Cada pieza conserva su tamaño. */
export const filasDe = (a: Arena): number => 6 + (a.personas - 2) * 2;
const pisosDe = (a: Arena): number => a.personas - 1;
/** Lo que sube la fachada para quedar por encima de la última fila. */
const SUBE_FILA = 0.34;
const FONDO_FILA = 0.75;
export const alzaDe = (a: Arena): number => (filasDe(a) - 6) * SUBE_FILA;
const ALTO_PISO = 3.35;
/** De la cara del muro a la fachada exterior. */
export const fondoDe = (a: Arena): number => 0.6 + filasDe(a) * FONDO_FILA;
/** Remate de los arcos altos. */
export const cimaDe = (a: Arena): number => 7.55 + alzaDe(a) + (pisosDe(a) - 1) * ALTO_PISO;
/** Longitud de una elipse (Ramanujan). */
const vuelta = (x: number, z: number) => Math.PI * (3 * (x + z) - Math.sqrt((3 * x + z) * (x + 3 * z)));
/** Cuántas piezas caben en esta arena si en la de 2 son `n`: mismo tamaño, más cantidad. Múltiplo de `de`. */
export function cuantas(a: Arena, n: number, fuera = 0, de = 1): number {
  if (a === ARENA) return n;
  const f = vuelta(a.semiejeX + fuera, a.semiejeZ + fuera) / vuelta(ARENA.semiejeX + fuera, ARENA.semiejeZ + fuera);
  return Math.round((n * f) / de) * de;
}
/** Ángulo en la elipse del centro de una puerta, de 0 a 2π. */
export const anguloDe = (a: Arena, p: { x: number; z: number }): number => (Math.atan2(p.z / a.semiejeZ, p.x / a.semiejeX) + PI2) % PI2;
/** Un semiángulo medido en la arena de 2, junto a su puerta, pasado a esta con la misma anchura en metros. */
export function semiangulo(a: Arena, p: { x: number; z: number }, h: number): number {
  const t = anguloDe(a, p);
  return Math.asin((ARENA.semiejeZ * Math.sin(h)) / Math.hypot(a.semiejeX * Math.sin(t), a.semiejeZ * Math.cos(t)));
}
const separa = (t: number, u: number) => Math.abs(Math.atan2(Math.sin(t - u), Math.cos(t - u)));
/** ¿Queda `t` a menos de ese semiángulo del centro de una puerta? */
export const junto = (a: Arena, t: number, h: number): boolean => a.puertas.some((p) => separa(t, anguloDe(a, p)) < semiangulo(a, p, h));
/** Tramos libres entre puertas, dejando `h` a cada lado. */
function tramos(a: Arena, h: number): [number, number][] {
  const orden = a.puertas.map((p) => ({ t: anguloDe(a, p), h: semiangulo(a, p, h) })).sort((p, q) => p.t - q.t);
  return orden.map((p, i) => {
    const q = orden[(i + 1) % orden.length];
    return [p.t + p.h, (i + 1 < orden.length ? q.t : q.t + PI2) - q.h];
  });
}
/** Escaleras de las gradas: a los lados de cada puerta y repartidas entre ellas. */
export function escalerasDe(a: Arena): number[] {
  if (a === ARENA) return [0.62, 1.1, 1.57, 2.04, 2.52, 3.76, 4.24, 4.71, 5.18, 5.66];
  return tramos(a, 0.62).flatMap(([t0, t1]) => {
    const n = Math.max(2, Math.round(((t1 - t0) * a.semiejeX) / 8) + 1);
    return Array.from({ length: n }, (_, i) => (t0 + ((t1 - t0) * i) / (n - 1)) % PI2);
  });
}
/** De los ejes de una puerta a la arena: `dentro` hacia el muro y `lado` a lo largo de la cara. */
export function enPuerta(p: Puerta, dentro: number, y: number, lado: number): [number, number, number] {
  const [sen, cos] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  return [p.x - sen * dentro + cos * lado, y, p.z - cos * dentro - sen * lado];
}

/** Prisma entre dos elipses, de y0 a y1, sobre el tramo [t0, t1]. */
function banda(ax: number, az: number, grueso: number, y0: number, y1: number, color: number,
  t0 = 0, t1 = PI2, segmentos = 72): THREE.BufferGeometry {
  const n = Math.max(1, Math.round((segmentos * (t1 - t0)) / PI2));
  const v: number[] = [];
  const punto = (t: number, fuera: number, y: number) =>
    [(ax + fuera) * Math.cos(t), y, (az + fuera) * Math.sin(t)];
  const cara = (a: number[], b: number[], c: number[], d: number[]) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) {
    const a = t0 + ((t1 - t0) * i) / n;
    const b = t0 + ((t1 - t0) * (i + 1)) / n;
    cara(punto(a, 0, y1), punto(b, 0, y1), punto(b, grueso, y1), punto(a, grueso, y1));
    cara(punto(a, 0, y0), punto(b, 0, y0), punto(b, 0, y1), punto(a, 0, y1));
    cara(punto(a, grueso, y1), punto(b, grueso, y1), punto(b, grueso, y0), punto(a, grueso, y0));
  }
  for (const t of [t0, t1]) cara(punto(t, 0, y0), punto(t, grueso, y0), punto(t, grueso, y1), punto(t, 0, y1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  const p = pieza(g, color);
  p.userData.abierta = true; // sin cara de abajo: desde la arena se le ve el interior
  return p;
}

/** Los tramos de elipse que dejan libres las puertas. */
function sinPuertas(a: Arena, ax: number, az: number, grueso: number, y0: number, y1: number, color: number, hueco: number): THREE.BufferGeometry[] {
  return tramos(a, hueco).map(([t0, t1]) => banda(ax, az, grueso, y0, y1, color, t0, t1, cuantas(a, 72)));
}

/** Posición sobre la elipse y giro para que el eje Z local mire al centro. */
export function sobreElipse(t: number, ax: number, az: number) {
  const x = ax * Math.cos(t);
  const z = az * Math.sin(t);
  const nx = Math.cos(t) / ax;
  const nz = Math.sin(t) / az;
  return { x, z, giro: Math.atan2(-nx, -nz) };
}

function vano(ancho: number, alto: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-ancho / 2, 0); s.lineTo(ancho / 2, 0); s.lineTo(ancho / 2, alto); s.lineTo(-ancho / 2, alto);
  s.closePath();
  const r = ancho * 0.34;
  const h = new THREE.Path();
  h.moveTo(-r, 0.01); h.lineTo(-r, alto * 0.52);
  h.absarc(0, alto * 0.52, r, Math.PI, 0, true);
  h.lineTo(r, 0.01);
  h.closePath();
  s.holes.push(h);
  return new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false, curveSegments: 5 });
}

/** Altura del hueco recto; el arco sube por encima (la cámara cuenta con 4,4 m libres). */
const JAMBA = 4.4;
/** Braseros de la cornisa, en ejes de la puerta. */
export const BRASERO = { dentro: 0.65, lado: 4.95, y: 6.98 } as const;
const FLECHA = 1.25;

export const JUNTA = 0.035;
export interface Dovela { contorno: [number, number][]; clave: boolean }

/**
 * Dovelas del arco, vistas de frente en [z, altura]. Se reparten por longitud, no por ángulo (el arco es
 * muy achatado), y cada junta sigue la normal de la curva: cuñas con separación constante.
 */
export function dovelas(n = 15): Dovela[] {
  const m = PUERTA.medioAncho;
  /** Punto a `fuera` metros del borde del hueco, movido `lado` metros a lo largo del arco. */
  const punto = (t: number, fuera: number, lado = 0): [number, number] => {
    const nz = Math.cos(t) / m;
    const ny = Math.sin(t) / FLECHA;
    const l = Math.hypot(nz, ny);
    return [m * Math.cos(t) + (nz * fuera - ny * lado) / l, JAMBA + FLECHA * Math.sin(t) + (ny * fuera + nz * lado) / l];
  };
  // longitud acumulada por la línea media de las dovelas
  const PASOS = 2000;
  const largo = [0];
  for (let i = 1; i <= PASOS; i++) {
    const a = punto(((i - 1) / PASOS) * Math.PI, 0.22);
    const b = punto((i / PASOS) * Math.PI, 0.22);
    largo.push(largo[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const corte = (i: number) => {
    const meta = (largo[PASOS] * i) / n;
    const k = Math.max(1, largo.findIndex((l) => l >= meta - 1e-9));
    return ((k - 1 + (meta - largo[k - 1]) / (largo[k] - largo[k - 1])) / PASOS) * Math.PI;
  };
  return Array.from({ length: n }, (_, i) => {
    const t0 = corte(i);
    const t1 = corte(i + 1);
    const clave = i === (n - 1) / 2;
    const [dentro, fuera] = clave ? [-0.08, 0.45] : [0.03, 0.42];
    const j = JUNTA / 2;
    const medio = [1 / 3, 2 / 3].map((f) => t0 + (t1 - t0) * f);
    return { clave, contorno: [
      punto(t0, dentro, j), punto(t0, fuera, j), ...medio.map((t) => punto(t, fuera)), punto(t1, fuera, -j),
      punto(t1, dentro, -j), ...medio.reverse().map((t) => punto(t, dentro)),
    ] };
  });
}

/** Se levanta con la cara en el origen, mirando a -X (`lado` 1) o a +X (-1). */
function puerta(lado: 1 | -1): THREE.BufferGeometry[] {
  const p: THREE.BufferGeometry[] = [];
  const m = PUERTA.medioAncho;
  const fondo = PUERTA.fondo + 1;
  // de frente a la arena: x local = z del mundo, y = altura, z local = hacia dentro
  const giro: [number, number, number] = [0, lado * Math.PI / 2, 0];
  const en = (z: number, y: number, dentro: number): [number, number, number] => [lado * dentro, y, z];
  // cuerpo macizo con el hueco en arco
  const s = new THREE.Shape();
  s.moveTo(-5.2, 0); s.lineTo(-m, 0); s.lineTo(-m, JAMBA);
  s.absellipse(0, JAMBA, m, FLECHA, Math.PI, 0, true);
  s.lineTo(m, 0); s.lineTo(5.2, 0); s.lineTo(5.2, 6.15); s.lineTo(-5.2, 6.15);
  s.closePath();
  p.push(pieza(new THREE.ExtrudeGeometry(s, { depth: fondo, bevelEnabled: false, curveSegments: 16 }), COLOR.piedra,
    { p: [lado > 0 ? 0 : -fondo, 0, 0], r: [0, Math.PI / 2, 0], vario: 0.02 }));
  // dovelas alternas y clave; la parte de atrás queda metida en el muro
  dovelas().forEach(({ contorno, clave }, i) => {
    const d = new THREE.Shape(contorno.map(([z, y]) => new THREE.Vector2(z, y)));
    const frente = clave ? 0.28 : 0.2;
    const bisel = 0.035;
    p.push(pieza(new THREE.ExtrudeGeometry(d, { depth: frente + 0.05 - bisel * 2, bevelEnabled: true, bevelThickness: bisel, bevelSize: bisel * 0.7, bevelOffset: -bisel * 0.7, bevelSegments: 1 }).translate(0, 0, bisel - 0.05),
      clave ? COLOR.oro : i % 2 ? COLOR.piedraClara : COLOR.piedraOscura, { p: en(0, 0, 0), r: [0, -giro[1], 0] }));
  });
  // pilastras almohadilladas hasta la cornisa, con la imposta en la que apoya el arco
  for (const z of [-1, 1]) {
    const sillar = (i: number, y: number, alto: number) =>
      p.push(bloque(i % 2 ? 0.86 : 1.02, alto, 0.24, i % 2 ? COLOR.piedra : COLOR.piedraClara, { p: en(z * 4.55, y, -0.04), r: giro, vario: 0.03 }, 0.2));
    for (let i = 0; i < 6; i++) sillar(i, 0.36 + i * 0.7, 0.67);
    for (let i = 0; i < 2; i++) sillar(i + 1, JAMBA + 0.44 + i * 0.86, 0.83);
    p.push(bloque(1.83, 0.18, 0.36, COLOR.piedraClara, { p: en(z * (m + 0.93), JAMBA - 0.09, -0.06), r: giro }, 0.2));
    // brasero sobre la cornisa, donde nunca llega la cámara
    const b = (y: number): [number, number, number] => [lado * BRASERO.dentro, y, z * BRASERO.lado];
    p.push(cilindro(0.13, 0.2, 0.36, 6, COLOR.piedraOscura, { p: b(BRASERO.y - 0.4) }), cilindro(0.34, 0.16, 0.26, 8, COLOR.cueroOscuro, { p: b(BRASERO.y - 0.12) }),
      aro(0.34, 0.035, COLOR.oro, { p: b(BRASERO.y + 0.01), r: [Math.PI / 2, 0, 0] }));
  }
  // túnel: paredes oscuras hacia el fondo y rastrillo de hierro
  p.push(caja(7.2, 6, 0.3, 0x2a1f24, { p: en(0, 3, fondo - 0.1), r: giro }));
  for (const z of [-1, 1]) p.push(caja(0.04, JAMBA, 1.7, 0x6b5148, { p: en(z * (m - 0.03), JAMBA / 2, fondo - 0.9), r: giro }));
  const hierro = 0x4a4550;
  for (let i = -5; i <= 5; i++) {
    const z = i * 0.6;
    const alto = JAMBA + FLECHA * Math.sqrt(Math.max(0, 1 - (z / m) ** 2));
    p.push(caja(0.11, alto - 0.3, 0.11, hierro, { p: en(z, (alto + 0.3) / 2, 3.6), r: [0, Math.PI / 4, 0] }), cono(0.1, 0.32, 4, hierro, { p: en(z, 0.18, 3.6), r: [Math.PI, 0, 0] }));
  }
  for (const y of [1, 2.1, 3.2, 4.3]) p.push(caja(6.8, 0.13, 0.09, hierro, { p: en(0, y, 3.6), r: giro }));
  // cornisa, frontón hundido y emblema
  p.push(bloque(10.8, 0.3, fondo + 0.5, COLOR.piedraClara, { p: en(0, 6.28, fondo / 2), r: giro }, 0.25));
  const f = new THREE.Shape();
  f.moveTo(-5.2, 0); f.lineTo(5.2, 0); f.lineTo(0, 1.45); f.closePath();
  const marco = new THREE.Shape();
  marco.moveTo(-5.4, 0); marco.lineTo(5.4, 0); marco.lineTo(0, 1.66); marco.closePath();
  const hueco = new THREE.Path();
  hueco.moveTo(-3.9, 0.2); hueco.lineTo(0, 1.32); hueco.lineTo(3.9, 0.2); hueco.closePath();
  marco.holes.push(hueco);
  p.push(pieza(new THREE.ExtrudeGeometry(f, { depth: fondo - 0.1, bevelEnabled: false }), COLOR.piedra, { p: [lado > 0 ? 0.15 : -0.05 - fondo, 6.4, 0], r: [0, Math.PI / 2, 0] }),
    pieza(new THREE.ExtrudeGeometry(marco, { depth: 0.3, bevelEnabled: false }), COLOR.piedraClara, { p: [lado > 0 ? -0.13 : -0.17, 6.4, 0], r: [0, Math.PI / 2, 0] }));
  p.push(rombo(0.34, COLOR.menta, { p: en(0, 7.1, 0.1), e: [0.5, 1, 1] }), aro(0.44, 0.05, COLOR.oro, { p: en(0, 7.1, 0.06), r: giro }));
  return p;
}

/** La puerta en su sitio. Las de la izquierda son el reflejo de las de la derecha, como siempre. */
function colocada(p: Puerta): THREE.BufferGeometry[] {
  const lado = Math.sin(p.yaw) > 0.5 ? -1 : 1;
  const giro = p.yaw + (lado * Math.PI) / 2;
  return puerta(lado).map((g) => (Math.abs(giro) > 1e-9 ? g.rotateY(giro) : g).translate(p.x, 0, p.z));
}

/** Sillares del muro y pilastras con remate: solo relieve, por fuera del suelo de juego. */
function relieveMuro(a: Arena): THREE.BufferGeometry[] {
  const p: THREE.BufferGeometry[] = [];
  const n = cuantas(a, 76);
  const { semiejeX: x, semiejeZ: z } = a;
  for (let i = 0; i < n; i++) {
    for (let fila = 0; fila < 3; fila++) {
      const t = ((i + (fila % 2) * 0.5) / n) * PI2;
      if (junto(a, t, 0.34)) continue;
      const c = sobreElipse(t, x + 0.13, z + 0.13);
      const largo = (Math.hypot(x * Math.sin(t), z * Math.cos(t)) * PI2) / n;
      const tono = [COLOR.piedra, 0xe4ba84, 0xf0cd9a, 0xe0b47c][(i * 7 + fila * 5) % 4];
      p.push(bloque(largo * 0.965, 0.62, 0.34, tono, { p: [c.x, 0.55 + fila * 0.66, c.z], r: [0, c.giro, 0] }, 0.1));
    }
  }
  p.push(...sinPuertas(a, x - 0.02, z - 0.02, 0.4, 0, 0.24, COLOR.piedraOscura, 0.297)); // acaba antes que el muro: sus caras no coinciden
  return p;
}

function* arquitectura(a: Arena): Generator<void, THREE.BufferGeometry[]> {
  const p: THREE.BufferGeometry[] = [];
  const { semiejeX: x, semiejeZ: z, muroAlto } = a;
  const filas = filasDe(a);
  // muro interior
  p.push(...sinPuertas(a, x, z, 0.5, 0, muroAlto - 0.25, COLOR.piedra, 0.29));
  p.push(...sinPuertas(a, x - 0.05, z - 0.05, 0.65, muroAlto - 0.25, muroAlto, COLOR.piedraClara, 0.29));
  // gradas
  for (let i = 0; i < filas; i++) {
    const f = 0.55 + i * FONDO_FILA;
    const alto = muroAlto + (i ? i * SUBE_FILA : -0.02);
    const color = i % 2 ? COLOR.grada : COLOR.gradaClara;
    // de la séptima en adelante pasan por detrás de las puertas
    if (i < 6) p.push(...sinPuertas(a, x + f, z + f, FONDO_FILA, 0, alto, color, 0.36));
    else p.push(banda(x + f, z + f, FONDO_FILA, 0, alto, color, 0, PI2, cuantas(a, 72)));
  }
  yield;
  // escaleras radiales
  for (const t of escalerasDe(a)) {
    for (let i = 0; i < filas; i++) {
      const c = sobreElipse(t, x + 0.93 + i * FONDO_FILA, z + 0.93 + i * FONDO_FILA);
      p.push(caja(0.8, 0.2, 0.8, COLOR.piedraOscura, { p: [c.x, muroAlto + 0.1 + i * SUBE_FILA, c.z], r: [0, c.giro, 0] }));
    }
  }
  yield;
  // fachada exterior
  const ax = x + fondoDe(a);
  const az = z + fondoDe(a);
  const lados = cuantas(a, 72);
  const base = 4.4 + alzaDe(a);
  p.push(banda(ax, az, 0.9, 0, base, COLOR.piedra, 0, PI2, lados));
  p.push(banda(ax - 0.1, az - 0.1, 1.1, base, base + 0.35, COLOR.piedraClara, 0, PI2, lados));
  const vanos = cuantas(a, 44, 5, 12);
  for (let piso = 0; piso < pisosDe(a); piso++) {
    const y = base + piso * ALTO_PISO;
    for (let i = 0; i < vanos; i++) {
      const t = ((i + 0.5) / vanos) * PI2;
      const c = sobreElipse(t, ax + 0.7, az + 0.7);
      const largo = (Math.hypot(ax * Math.sin(t), az * Math.cos(t)) * PI2) / vanos + 0.12;
      p.push(pieza(vano(largo, 2.9), COLOR.piedra, { p: [c.x, y + 0.3, c.z], r: [0, c.giro, 0] }));
      if (piso) continue;
      const f = sobreElipse(t, ax + 0.95, az + 0.95);
      p.push(caja(largo * 0.55, 2.4, 0.1, COLOR.hueco, { p: [f.x, 1.3, f.z], r: [0, f.giro, 0] }));
    }
    if (piso) p.push(banda(ax - 0.1, az - 0.1, 1.1, y - 0.2, y + 0.35, COLOR.piedraClara, 0, PI2, lados));
    yield;
  }
  const cima = cimaDe(a);
  p.push(banda(ax - 0.1, az - 0.1, 1.2, cima, cima + 0.5, COLOR.piedraClara, 0, PI2, lados));
  for (let i = 0; i < vanos; i += 1) {
    const c = sobreElipse((i / vanos) * PI2, ax + 0.45, az + 0.45);
    p.push(caja(0.9, 0.35, 0.9, COLOR.piedra, { p: [c.x, cima + 0.65, c.z], r: [0, c.giro, 0] }));
  }
  yield;
  if (a === ARENA) p.push(...relieveMuro(a)); // en las grandes va aparte, sin sombra: ya la da el muro
  p.push(...palco(a));
  return p;
}

/** Disco de arena con el tono roto en parches, como arena pisada. */
function arena(a: Arena): THREE.BufferGeometry {
  const v: number[] = [];
  const color: number[] = [];
  const c = new THREE.Color();
  const clara = new THREE.Color(0xeeb066);
  const oscura = new THREE.Color(0xe09c52);
  const anillos = a === ARENA ? 13 : Math.round((13 * (a.semiejeX + a.semiejeZ)) / 30);
  const lados = cuantas(a, 72);
  const tono = (x: number, z: number) => 0.5 + 0.28 * Math.sin(x * 0.55 + Math.sin(z * 0.6) * 1.7) + 0.22 * Math.sin(z * 0.9 - x * 0.25);
  const punto = (f: number, t: number) => [Math.cos(t) * (a.semiejeX + 0.4) * f, 0, Math.sin(t) * (a.semiejeZ + 0.4) * f];
  for (let i = 0; i < anillos; i++) {
    for (let k = 0; k < lados; k++) {
      const g = (i % 2) * 0.5;
      const t0 = ((k + g) / lados) * PI2;
      const b = ((k + 1 + g) / lados) * PI2;
      const medio = ((k + 0.5 + g) / lados) * PI2;
      const f0 = i / anillos;
      const f1 = (i + 1) / anillos;
      for (const t of [[punto(f0, t0), punto(f1, medio), punto(f1, t0 - (b - t0) / 2)], [punto(f0, t0), punto(f0, b), punto(f1, medio)]]) {
        for (const q of t) v.push(...q);
        const x = (t[0][0] + t[1][0] + t[2][0]) / 3;
        const z = (t[0][2] + t[1][2] + t[2][2]) / 3;
        c.copy(oscura).lerp(clara, THREE.MathUtils.clamp(tono(x, z) + ((k * 13 + i * 7) % 5 - 2) * 0.05, 0, 1));
        for (let j = 0; j < 3; j++) color.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  const p = pieza(g, 0xffffff);
  p.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  const n = p.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return p;
}

function suelo(a: Arena): THREE.BufferGeometry[] {
  const p: THREE.BufferGeometry[] = [arena(a)];
  const plano = (geo: THREE.BufferGeometry, color: number, y: number, x = 0, z = 0) => pieza(geo, color, { p: [x, y, z], r: [-Math.PI / 2, 0, 0] });
  const anillo = (r0: number, r1: number, color: number, y: number, x = 0, lados = 56, z = 0) => plano(new THREE.RingGeometry(r0, r1, lados), color, y, x, z);
  for (const q of a.puertas) p.push(caja(7.4, 0.04, 4.4, COLOR.arenaOscura, { p: enPuerta(q, 2.2, -0.012, 0), r: [0, q.yaw, 0] }));
  // losa central: anillos de piedra gastada y el sello
  p.push(plano(new THREE.CircleGeometry(5.15, 56), 0xdb9a54, 0.006));
  p.push(anillo(5.12, 5.5, COLOR.menta, 0.016), anillo(4.86, 4.93, 0xc98a48, 0.014), anillo(2.2, 2.28, COLOR.menta, 0.014, 0, 40));
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * PI2;
    const largo = i % 6 === 0 ? 0.6 : i % 2 ? 0.16 : 0.3;
    p.push(pieza(new THREE.PlaneGeometry(0.07, largo), 0xc98a48, { p: [Math.sin(t) * (4.82 - largo / 2), 0.012, Math.cos(t) * (4.82 - largo / 2)], r: [-Math.PI / 2, 0, t] }));
  }
  p.push(rombo(0.75, COLOR.menta, { p: [0, 0.012, 0], e: [1, 0.03, 1] }));
  for (const [rx, rz] of [[3.3, 0], [-3.3, 0], [0, 3.3], [0, -3.3]]) p.push(rombo(0.42, COLOR.menta, { p: [rx, 0.012, rz], e: [1, 0.04, 1] }));
  for (const q of a.puertas) { const [x, , z] = enPuerta(q, -1.95, 0, 0); p.push(anillo(0.75, 1.05, COLOR.menta, 0.016, x, 56, z)); }
  // cantos sueltos junto al muro
  for (let i = 0; i < cuantas(a, 46); i++) {
    const t = i * 2.39996;
    const cerca = 0.93 + ((i * 7) % 10) * 0.0045;
    if (a === ARENA ? Math.abs(Math.sin(t)) < 0.35 : junto(a, t, 0.35)) continue;
    const r = 0.05 + ((i * 5) % 7) * 0.014;
    p.push(bola(r, i % 3 ? COLOR.piedraOscura : COLOR.piedra, { p: [Math.cos(t) * a.semiejeX * cerca, r * 0.3, Math.sin(t) * a.semiejeZ * cerca], r: [i, i * 2, 0], e: [1.2, 0.7, 1] }, 0));
  }
  return p;
}

function pedestales(a: Arena): THREE.BufferGeometry[] {
  return a.pedestales.flatMap(({ x: px, z: pz, yaw }) => {
    const [x, z] = yaw ? [0, 0] : [px, pz];
    const p: THREE.BufferGeometry[] = [];
    p.push(bloque(2, 0.32, 2, COLOR.piedra, { p: [x, 0.16, z] }, 0.2));
    p.push(cilindro(1.0, 1.14, 1.5, 4, COLOR.piedra, { p: [x, 1.07, z], r: [0, Math.PI / 4, 0] }));
    // paneles hundidos con el rombo del sello
    for (let i = 0; i < 4; i++) {
      const g = (i * Math.PI) / 2;
      p.push(pieza(new THREE.PlaneGeometry(0.98, 1.0), COLOR.piedraOscura, { p: [x + Math.sin(g) * 0.775, 1.08, z + Math.cos(g) * 0.775], r: [-0.065, g, 0] }),
        pieza(new THREE.CircleGeometry(0.27, 4), COLOR.menta, { p: [x + Math.sin(g) * 0.785, 1.08, z + Math.cos(g) * 0.785], r: [-0.065, g, 0], e: [0.75, 1.15, 1] }));
    }
    p.push(caja(1.85, 0.15, 1.85, COLOR.piedraOscura, { p: [x, 1.86, z] }));
    p.push(bloque(2, 0.28, 2, COLOR.piedraClara, { p: [x, 2.06, z] }, 0.22));
    // anillo decorativo, visible desde lejos
    p.push(aro(0.45, 0.05, COLOR.menta, { p: [x, 2.2, z], r: [Math.PI / 2, 0, 0] }));
    return yaw ? p.map((g) => g.rotateY(yaw).translate(px, 0, pz)) : p;
  });
}

/** El palco de honor de la arena de 3, en el extremo sin puerta: balcón sobre el muro, dosel y sillas. */
function palco(a: Arena): THREE.BufferGeometry[] {
  if (a.personas !== 3) return [];
  const [x, y] = [a.semiejeX, a.muroAlto];
  const p: THREE.BufferGeometry[] = [];
  // empieza detrás de la cara del muro: no quita ni un palmo de suelo
  p.push(bloque(3.1, 0.5, 8.4, COLOR.piedraClara, { p: [x + 1.75, y + 0.35, 0] }, 0.2), bloque(0.3, 0.2, 8.4, COLOR.piedraClara, { p: [x + 0.4, y + 1.42, 0] }, 0.15));
  for (let i = -6; i <= 6; i++) p.push(cilindro(0.09, 0.13, 0.74, 6, COLOR.piedra, { p: [x + 0.4, y + 0.97, i * 0.64] }));
  for (const z of [-1, 1]) for (const dx of [0.55, 3]) {
    p.push(cilindro(0.19, 0.23, 3.5, 8, COLOR.piedraClara, { p: [x + dx, y + 2.35, z * 3.95] }), bloque(0.62, 0.24, 0.62, COLOR.piedra, { p: [x + dx, y + 4.2, z * 3.95] }, 0.15));
  }
  p.push(bloque(3.4, 0.3, 9, COLOR.piedraClara, { p: [x + 1.8, y + 4.45, 0] }, 0.2), bloque(3, 0.22, 8.4, COLOR.rojo, { p: [x + 1.8, y + 4.7, 0] }, 0.1));
  // faldón del dosel, a picos y con filo de oro
  for (let i = -4; i <= 4; i++) p.push(cono(0.46, 0.62, 4, i % 2 ? COLOR.oro : COLOR.rojo, { p: [x + 0.12, y + 4.02, i * 0.94], r: [Math.PI, 0, 0], e: [0.16, 1, 1] }));
  p.push(rombo(0.42, COLOR.menta, { p: [x + 0.12, y + 5.25, 0], e: [0.5, 1, 1] }), aro(0.55, 0.06, COLOR.oro, { p: [x + 0.12, y + 5.25, 0], r: [0, Math.PI / 2, 0] }));
  for (const z of [-2, 0, 2]) {
    const alto = z ? 1.15 : 1.6;
    p.push(bloque(0.75, 0.5, 0.85, COLOR.cueroOscuro, { p: [x + 2.1, y + 0.85, z] }, 0.1), bloque(0.16, alto, 0.85, COLOR.rojo, { p: [x + 2.5, y + 0.6 + alto / 2, z] }, 0.1), rombo(0.12, COLOR.oro, { p: [x + 2.5, y + 0.75 + alto, z] }));
  }
  return p;
}

/** Árboles instanciados en un anillo alrededor del coliseo. */
function arboles(a: Arena, material: THREE.Material): THREE.InstancedMesh {
  const geo = fundir([
    cilindro(0.3, 0.4, 1.4, 5, COLOR.tronco, { p: [0, 0.7, 0] }),
    cono(1.9, 3.2, 6, COLOR.hoja, { p: [0, 2.8, 0] }),
    cono(1.35, 2.6, 6, COLOR.hojaClara, { p: [0, 4.4, 0] }),
  ]);
  const fondo = fondoDe(a) - 5.1 + 10;
  const total = cuantas(a, 95, 10);
  const m = new THREE.InstancedMesh(geo, material, total);
  const d = new THREE.Object3D();
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < total; i++) {
    const t = (i / total) * PI2 + azar() * 0.2;
    const f = azar() * 16;
    d.position.set((a.semiejeX + fondo + f) * Math.cos(t), -0.3, (a.semiejeZ + fondo + f) * Math.sin(t));
    d.rotation.y = azar() * PI2;
    d.scale.setScalar(0.75 + azar() * 0.9);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
  }
  return m;
}

/**
 * En las arenas grandes, quita las caras que dan la espalda a todo punto desde el que se puede mirar:
 * la cámara no pasa de las gradas ni sube más de 9 m, así que lo que se ve no cambia.
 */
function soloDentro(a: Arena, piezas: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  if (a === ARENA) return piezas;
  const lejos = Math.max(a.semiejeX, a.semiejeZ) + 5;
  return piezas.map((g) => {
    if (g.userData.abierta) return g;
    const p = g.attributes.position.array;
    const quedan: number[] = [];
    for (let i = 0; i < p.length; i += 9) {
      const [ux, uy, uz, vx, vy, vz] = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2], p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const mejor = Math.hypot(nx, nz) * lejos + Math.max(0, ny * 9) - (nx * p[i] + ny * p[i + 1] + nz * p[i + 2]);
      if (mejor > 0) quedan.push(i / 3);
    }
    const r = new THREE.BufferGeometry();
    for (const [nombre, at] of Object.entries(g.attributes)) {
      const t = at.itemSize;
      const v = new Float32Array(quedan.length * 3 * t);
      quedan.forEach((q, j) => { for (let m = 0; m < 3 * t; m++) v[j * 3 * t + m] = at.array[q * t + m]; });
      r.setAttribute(nombre, new THREE.BufferAttribute(v, t));
    }
    return r;
  });
}

/** El coliseo a trozos, para montarlo sin parar lo que se esté viendo. */
export function* levantarColiseo(a: Arena = ARENA): Generator<void, THREE.Group> {
  const grupo = new THREE.Group();
  const mat = materialPlano();
  const estructura = malla(soloDentro(a, yield* arquitectura(a)), mat);
  yield;
  if (a !== ARENA) {
    const relieve = malla(soloDentro(a, relieveMuro(a)), mat, false);
    relieve.receiveShadow = true;
    grupo.add(relieve);
    yield;
  }
  const piso = malla(suelo(a), mat, false);
  piso.receiveShadow = true;
  yield;
  const cesped = malla([pieza(new THREE.RingGeometry(1, 90, 48), COLOR.hierba,
    { p: [0, -0.06, 0], r: [-Math.PI / 2, 0, 0] })], mat, false);
  grupo.add(estructura, piso, cesped, arboles(a, mat));
  // con nombre: la prueba de la cámara comprueba que no las atraviesa
  for (const [nombre, piezas] of [...a.puertas.map((q) => ['puerta', () => colocada(q)] as const), ['pedestal', () => pedestales(a)] as const]) {
    yield;
    const m = malla(soloDentro(a, piezas()), mat);
    m.name = nombre;
    grupo.add(m);
  }
  return grupo;
}

export function crearColiseo(a: Arena = ARENA): THREE.Group {
  const obra = levantarColiseo(a);
  for (;;) { const r = obra.next(); if (r.done) return r.value; }
}
