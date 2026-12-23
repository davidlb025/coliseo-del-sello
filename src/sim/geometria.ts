// Vectores e intersecciones. Ejes y convenciones de docs/plan/CONTRATOS.md.
import type { EstadoEstructura, Vec3 } from '../contratos';
import { ARENA, type Arena } from '../datos/arena';

export const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const suma = (a: Vec3, b: Vec3): Vec3 => vec(a.x + b.x, a.y + b.y, a.z + b.z);
export const resta = (a: Vec3, b: Vec3): Vec3 => vec(a.x - b.x, a.y - b.y, a.z - b.z);
export const escala = (a: Vec3, k: number): Vec3 => vec(a.x * k, a.y * k, a.z * k);
export const punto = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const longitud = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export const mezcla = (a: Vec3, b: Vec3, t: number): Vec3 => suma(a, escala(resta(b, a), t));

export function normaliza(a: Vec3): Vec3 {
  const l = longitud(a);
  return l > 1e-9 ? escala(a, 1 / l) : vec(0, 0, 0);
}

export const frente = (yaw: number): Vec3 => vec(Math.sin(yaw), 0, Math.cos(yaw));
export const derecha = (yaw: number): Vec3 => vec(-Math.cos(yaw), 0, Math.sin(yaw));

/** Gira alrededor del eje Y: un ángulo positivo aumenta el yaw. */
export function giraY(a: Vec3, angulo: number): Vec3 {
  const c = Math.cos(angulo);
  const s = Math.sin(angulo);
  return vec(a.x * c + a.z * s, a.y, a.z * c - a.x * s);
}

/** Gira la dirección `dir` hacia `meta` (ambas unitarias) como mucho `maximo` radianes. */
export function girarHacia(dir: Vec3, meta: Vec3, maximo: number): Vec3 {
  const coseno = Math.max(-1, Math.min(1, punto(dir, meta)));
  const angulo = Math.acos(coseno);
  if (angulo <= maximo) return meta;
  // Componente de `meta` perpendicular a `dir`; si es justo la contraria, gira en horizontal.
  let lado = resta(meta, escala(dir, coseno));
  if (longitud(lado) < 1e-6) lado = giraY(dir, Math.PI / 2);
  return normaliza(suma(escala(dir, Math.cos(maximo)), escala(normaliza(lado), Math.sin(maximo))));
}

// Las funciones «corte*» devuelven la fracción t ∈ [0, 1] del segmento a→b en la que
// una esfera de radio r toca el volumen, o null. Si ya empieza dentro, devuelven 0.

function intervalo(desde: number, delta: number, min: number, max: number): [number, number] | null {
  if (Math.abs(delta) < 1e-12) return desde >= min && desde <= max ? [-Infinity, Infinity] : null;
  const t1 = (min - desde) / delta;
  const t2 = (max - desde) / delta;
  return t1 < t2 ? [t1, t2] : [t2, t1];
}

function primero(...intervalos: ([number, number] | null)[]): number | null {
  let entra = 0;
  let sale = 1;
  for (const i of intervalos) {
    if (!i) return null;
    entra = Math.max(entra, i[0]);
    sale = Math.min(sale, i[1]);
  }
  return entra <= sale ? entra : null;
}

/** Caja orientada: `base` es el centro de la cara inferior; ancho sobre la derecha de `yaw`. */
export function corteCaja(
  a: Vec3, b: Vec3, r: number, base: Vec3, yaw: number, ancho: number, alto: number, fondo: number,
): number | null {
  const u = derecha(yaw);
  const w = frente(yaw);
  const o = resta(a, base);
  const d = resta(b, a);
  return primero(
    intervalo(punto(o, u), punto(d, u), -ancho / 2 - r, ancho / 2 + r),
    intervalo(o.y, d.y, -r, alto + r),
    intervalo(punto(o, w), punto(d, w), -fondo / 2 - r, fondo / 2 + r),
  );
}

/** Cilindro vertical apoyado en `base`. */
export function corteCilindro(
  a: Vec3, b: Vec3, r: number, base: Vec3, radio: number, alto: number, rVertical = r,
): number | null {
  const ox = a.x - base.x;
  const oz = a.z - base.z;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const R = radio + r;
  const A = dx * dx + dz * dz;
  const C = ox * ox + oz * oz - R * R;
  let planta: [number, number] | null;
  if (A < 1e-12) {
    planta = C <= 0 ? [-Infinity, Infinity] : null;
  } else {
    const B = 2 * (ox * dx + oz * dz);
    const disc = B * B - 4 * A * C;
    planta = disc < 0 ? null : [(-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A)];
  }
  return primero(planta, intervalo(a.y - base.y, b.y - a.y, -rVertical, alto + rVertical));
}

export function corteEsfera(a: Vec3, b: Vec3, r: number, centro: Vec3, radio: number): number | null {
  const o = resta(a, centro);
  const d = resta(b, a);
  const R = radio + r;
  const A = punto(d, d);
  const C = punto(o, o) - R * R;
  if (C <= 0) return 0;
  if (A < 1e-12) return null;
  const B = 2 * punto(o, d);
  const disc = B * B - 4 * A * C;
  if (disc < 0) return null;
  const t = (-B - Math.sqrt(disc)) / (2 * A);
  return t >= 0 && t <= 1 ? t : null;
}

export function corteEstructura(a: Vec3, b: Vec3, r: number, e: EstadoEstructura): number | null {
  const f = e.forma;
  if (f.tipo === 'caja') return corteCaja(a, b, r, e.pos, e.yaw, f.ancho, f.alto, f.fondo);
  if (f.tipo === 'cilindro') return corteCilindro(a, b, r, e.pos, f.radio, f.alto);
  if (f.tipo === 'esfera') return corteEsfera(a, b, r, e.pos, f.radio);
  // Escalera: una caja por peldaño, cada una más alta que la anterior.
  const fondo = f.largo / f.peldanos;
  let primera: number | null = null;
  for (let i = 0; i < f.peldanos; i++) {
    const base = suma(e.pos, escala(frente(e.yaw), (i + 0.5) * fondo));
    const t = corteCaja(a, b, r, base, e.yaw, f.ancho, (f.alto * (i + 1)) / f.peldanos, fondo);
    if (t !== null && (primera === null || t < primera)) primera = t;
  }
  return primera;
}

/** Metros por delante de la cara de una puerta; negativo, detrás. */
const antePuerta = (p: Arena['puertas'][number], x: number, z: number): number =>
  (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw);

/** ¿Cabe en el suelo un cuerpo de radio `r`? Dentro del muro y sin meterse en el hueco de las puertas. */
export function cabeEnArena(x: number, z: number, r: number, arena: Arena = ARENA): boolean {
  return (x / (arena.semiejeX - r)) ** 2 + (z / (arena.semiejeZ - r)) ** 2 <= 1 &&
    arena.puertas.every((p) => antePuerta(p, x, z) >= r - 1e-9);
}

/** Devuelve al suelo una posición que se ha salido (cambia `pos`). */
export function meterEnArena(pos: { x: number; z: number }, r: number, arena: Arena = ARENA): void {
  const k = Math.hypot(pos.x / (arena.semiejeX - r), pos.z / (arena.semiejeZ - r));
  if (k > 1) {
    pos.x /= k;
    pos.z /= k;
  }
  for (const p of arena.puertas) {
    const falta = r - antePuerta(p, pos.x, pos.z);
    if (falta <= 0) continue;
    pos.x += Math.sin(p.yaw) * falta;
    pos.z += Math.cos(p.yaw) * falta;
  }
}

/** Primer corte con lo fijo del coliseo: suelo, muro interior y pedestales. */
export function corteArena(a: Vec3, b: Vec3, r: number, arena: Arena = ARENA): number | null {
  const cortes: number[] = [];
  if (b.y - r <= 0 && b.y < a.y) cortes.push(Math.max(0, (a.y - r) / (a.y - b.y)));

  const rx = arena.semiejeX - r;
  const rz = arena.semiejeZ - r;
  if ((b.x / rx) ** 2 + (b.z / rz) ** 2 > 1) {
    const dx = (b.x - a.x) / rx;
    const dz = (b.z - a.z) / rz;
    const A = dx * dx + dz * dz;
    const B = 2 * ((a.x / rx) * dx + (a.z / rz) * dz);
    const C = (a.x / rx) ** 2 + (a.z / rz) ** 2 - 1;
    const disc = B * B - 4 * A * C;
    if (A > 1e-12 && disc >= 0) {
      const t = Math.max(0, (-B + Math.sqrt(disc)) / (2 * A));
      if (t <= 1 && a.y + (b.y - a.y) * t <= arena.muroAlto) cortes.push(t);
    }
  }

  // El plano de cada puerta: solo queda dentro de la elipse delante de su hueco.
  for (const p of arena.puertas) {
    const desde = antePuerta(p, a.x, a.z);
    const hasta = antePuerta(p, b.x, b.z);
    if (hasta >= r || hasta >= desde) continue;
    const t = Math.max(0, (desde - r) / (desde - hasta));
    if (a.y + (b.y - a.y) * t <= arena.muroAlto) cortes.push(t);
  }

  const lado = arena.pedestalLado;
  for (const p of arena.pedestales) {
    const t = corteCaja(a, b, r, vec(p.x, 0, p.z), p.yaw, lado, arena.pedestalAlto, lado);
    if (t !== null) cortes.push(t);
  }
  return cortes.length ? Math.min(...cortes) : null;
}
