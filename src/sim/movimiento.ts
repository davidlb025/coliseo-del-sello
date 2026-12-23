// Movimiento de magos y muñecos: muro, pedestales, estructuras, otros cuerpos y suelo.
import type { Vec3 } from '../contratos';
import { REGLAS } from '../datos/hechizos';
import { SOLIDAS } from './barreras';
import { derecha, escala, frente, meterEnArena, punto, resta, suma, vec } from './geometria';
import { actores, alto as altoDe, esMonstruo, radio, type Actor, type Mundo } from './mundo';

const PASO_MAXIMO = 0.2; // subpasos cortos para no atravesar barreras finas

/** `escalon`: lo que se puede subir andando sin chocar. */
interface Planta { centro: Vec3; yaw: number; ancho: number; fondo: number; alto: number; escalon?: number }
/** m/s como mucho al subir una escalera: evita tirones de altura. */
const SUBIDA = 6;
/** Cuánto puede bajar de golpe sin despegarse de la escalera. */
const AGARRE = 0.2;

function cajas(m: Mundo): Planta[] {
  const { pedestalLado: lado, pedestalAlto, pedestales } = m.arena;
  const lista: Planta[] = pedestales.map((p) => ({
    centro: vec(p.x, 0, p.z), yaw: p.yaw, ancho: lado, fondo: lado, alto: pedestalAlto,
  }));
  for (const e of m.estado.estructuras) {
    if (e.forma.tipo === 'caja' && SOLIDAS.has(e.hechizo)) {
      lista.push({ centro: e.pos, yaw: e.yaw, ancho: e.forma.ancho, fondo: e.forma.fondo, alto: e.forma.alto });
    } else if (e.forma.tipo === 'escalera') {
      const { ancho, largo, alto, peldanos } = e.forma;
      const fondo = largo / peldanos;
      for (let i = 0; i < peldanos; i++) {
        lista.push({
          centro: suma(e.pos, escala(frente(e.yaw), (i + 0.5) * fondo)), yaw: e.yaw, ancho, fondo,
          alto: (alto * (i + 1)) / peldanos, escalon: (alto / peldanos) * 1.2,
        });
      }
    }
  }
  return lista;
}

function sacarDeCaja(a: Actor, c: Planta): void {
  const { pos } = a;
  const R = radio(a);
  if (pos.y >= c.centro.y + c.alto - (c.escalon ?? 0.01) || pos.y + altoDe(a) <= c.centro.y) return;
  const u = derecha(c.yaw);
  const w = frente(c.yaw);
  const d = resta(pos, c.centro);
  d.y = 0;
  let x = punto(d, u);
  let z = punto(d, w);
  const hx = c.ancho / 2;
  const hz = c.fondo / 2;
  const cx = Math.max(-hx, Math.min(hx, x));
  const cz = Math.max(-hz, Math.min(hz, z));
  const dist = Math.hypot(x - cx, z - cz);
  if (dist >= R) return;
  if (dist > 1e-9) {
    x = cx + ((x - cx) / dist) * R;
    z = cz + ((z - cz) / dist) * R;
  } else if (hx - Math.abs(x) < hz - Math.abs(z)) {
    x = Math.sign(x || 1) * (hx + R);
  } else {
    z = Math.sign(z || 1) * (hz + R);
  }
  pos.x = c.centro.x + u.x * x + w.x * z;
  pos.z = c.centro.z + u.z * x + w.z * z;
}

/** Los monstruos no ceden ante nadie: son los demás quienes se apartan. */
function sacarDeCuerpos(m: Mundo, a: Actor): void {
  if (esMonstruo(a)) return;
  for (const b of actores(m)) {
    if (b === a || b.reaparece > 0) continue;
    if (a.pos.y - b.pos.y >= altoDe(b) || b.pos.y - a.pos.y >= altoDe(a)) continue;
    const juntos = radio(a) + radio(b);
    const dx = a.pos.x - b.pos.x;
    const dz = a.pos.z - b.pos.z;
    const d = Math.hypot(dx, dz);
    if (d >= juntos) continue;
    const nx = d > 1e-9 ? dx / d : 1;
    const nz = d > 1e-9 ? dz / d : 0;
    a.pos.x = b.pos.x + nx * juntos;
    a.pos.z = b.pos.z + nz * juntos;
  }
}

/** Cilindros sólidos (pilar y cúpula). La cúpula no expulsa a quien la levantó. */
function sacarDeCilindros(m: Mundo, a: Actor): void {
  for (const e of m.estado.estructuras) {
    if (e.forma.tipo !== 'cilindro' || !SOLIDAS.has(e.hechizo)) continue;
    if (e.hechizo === 'cupula-de-terra' && e.dueno === a.id) continue;
    if (a.pos.y >= e.pos.y + e.forma.alto - 0.01) continue;
    const dx = a.pos.x - e.pos.x;
    const dz = a.pos.z - e.pos.z;
    const d = Math.hypot(dx, dz);
    const minimo = e.forma.radio + radio(a);
    if (d >= minimo) continue;
    a.pos.x = e.pos.x + (d > 1e-9 ? dx / d : 1) * minimo;
    a.pos.z = e.pos.z + (d > 1e-9 ? dz / d : 0) * minimo;
  }
}

/** Altura de la superficie bajo los pies, contando solo lo que ya estaba por debajo. */
function apoyo(m: Mundo, pos: Vec3, yAnterior: number): number {
  let suelo = 0;
  for (const c of cajas(m)) {
    const cima = c.centro.y + c.alto;
    if (c.escalon || cima <= suelo || yAnterior < cima - 0.01) continue;
    const d = resta(pos, c.centro);
    d.y = 0;
    if (Math.abs(punto(d, derecha(c.yaw))) <= c.ancho / 2 && Math.abs(punto(d, frente(c.yaw))) <= c.fondo / 2) {
      suelo = cima;
    }
  }
  for (const e of m.estado.estructuras) {
    if (e.forma.tipo !== 'cilindro' || !SOLIDAS.has(e.hechizo)) continue;
    const cima = e.pos.y + e.forma.alto;
    if (cima > suelo && yAnterior >= cima - 0.01 && Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z) <= e.forma.radio) suelo = cima;
  }
  return suelo;
}

/**
 * Altura de la escalera bajo los pies: una rampa que pasa por el centro de cada peldaño,
 * así se sube corriendo sin saltos de altura.
 */
function rampa(m: Mundo, pos: Vec3, yAnterior: number): number | null {
  let mejor: number | null = null;
  for (const e of m.estado.estructuras) {
    if (e.forma.tipo !== 'escalera') continue;
    const { ancho, largo, alto, peldanos } = e.forma;
    const d = resta(pos, e.pos);
    d.y = 0;
    const s = punto(d, frente(e.yaw));
    const medio = largo / peldanos / 2;
    if (Math.abs(punto(d, derecha(e.yaw))) > ancho / 2 || s < -medio || s > largo) continue;
    const y = e.pos.y + Math.min(alto, (alto * (s + medio)) / largo);
    // Desde un costado alto no se trepa.
    if (y - yAnterior > (alto / peldanos) * 1.5) continue;
    if (mejor === null || y > mejor) mejor = y;
  }
  return mejor;
}

/** Desplaza en horizontal resolviendo colisiones. */
export function desplazar(m: Mundo, a: Actor, dx: number, dz: number): void {
  const pasos = Math.max(1, Math.ceil(Math.hypot(dx, dz) / PASO_MAXIMO));
  for (let i = 0; i < pasos; i++) {
    a.pos.x += dx / pasos;
    a.pos.z += dz / pasos;
    sacarDeCuerpos(m, a);
    for (const c of cajas(m)) sacarDeCaja(a, c);
    sacarDeCilindros(m, a);
    meterEnArena(a.pos, radio(a), m.arena);
  }
}

/** Gravedad y suelo. Devuelve la velocidad vertical resultante y si está apoyado. */
export function caer(m: Mundo, a: Actor, vy: number, dt: number): { vy: number; enSuelo: boolean } {
  const antes = a.pos.y;
  const apoyado = vy === 0;
  vy -= REGLAS.mago.gravedad * dt;
  a.pos.y += vy * dt;
  const suelo = apoyo(m, a.pos, antes);
  const escalera = rampa(m, a.pos, antes);
  if (escalera !== null && escalera > suelo &&
      (a.pos.y <= escalera || (apoyado && a.pos.y - escalera < AGARRE))) {
    a.pos.y = escalera > antes ? Math.min(escalera, antes + SUBIDA * dt) : escalera;
    return vy > 0 ? { vy, enSuelo: false } : { vy: 0, enSuelo: true };
  }
  if (a.pos.y <= suelo) {
    a.pos.y = suelo;
    return { vy: 0, enSuelo: true };
  }
  return { vy, enSuelo: false };
}

/** Dentro de la burbuja se sube hasta quedar flotando, sin gravedad. */
export function flotar(a: Actor, dt: number): void {
  const { altura, subida } = REGLAS.burbuja;
  if (a.pos.y < altura) a.pos.y = Math.min(altura, a.pos.y + subida * dt);
}
