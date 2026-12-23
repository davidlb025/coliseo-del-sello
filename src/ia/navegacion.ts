// Rodear pedestales y muros, no rozar la pared y ver si hay línea de tiro. Sin estado.
import type { EstadoEstructura, EstadoMundo, HechizoId, Vec3 } from '../contratos';
import { ARENA, type Arena } from '../datos/arena';
import { SOLIDAS, primeraBarrera } from '../sim/barreras';
import { cabeEnArena, corteArena, derecha, giraY } from '../sim/geometria';
import type { Mundo } from '../sim/mundo';

export interface Obstaculo { x: number; z: number; radio: number }

/** Los sólidos como círculos en planta; un muro, como varios seguidos. */
export function obstaculos(estado: EstadoMundo, yo: string, arena: Arena = ARENA): Obstaculo[] {
  const lista: Obstaculo[] = arena.pedestales.map((p) => ({ x: p.x, z: p.z, radio: arena.pedestalLado * 0.71 }));
  for (const e of estado.estructuras) {
    if (e.forma.tipo === 'cilindro' && SOLIDAS.has(e.hechizo)) {
      if (e.hechizo === 'cupula-de-terra' && e.dueno === yo) continue;
      lista.push({ x: e.pos.x, z: e.pos.z, radio: e.forma.radio });
    } else if (e.forma.tipo === 'caja' && SOLIDAS.has(e.hechizo)) {
      const u = derecha(e.yaw);
      for (const k of [-0.33, 0, 0.33]) {
        lista.push({ x: e.pos.x + u.x * k * e.forma.ancho, z: e.pos.z + u.z * k * e.forma.ancho, radio: 0.55 });
      }
    }
  }
  return lista;
}

function libre(pos: Vec3, dir: Vec3, radio: number, lista: Obstaculo[], arena: Arena): boolean {
  for (const d of [0.7, 1.5]) {
    const x = pos.x + dir.x * d;
    const z = pos.z + dir.z * d;
    if (!cabeEnArena(x, z, radio + 0.1, arena)) return false;
    for (const o of lista) {
      const lejos = Math.hypot(x - o.x, z - o.z);
      // Alejarse de algo que ya se está tocando siempre vale.
      if (lejos < o.radio + radio && lejos < Math.hypot(pos.x - o.x, pos.z - o.z)) return false;
    }
  }
  return true;
}

/** La dirección más parecida a `dir` (unitaria) que no choca; `lado` decide por dónde rodear primero. */
export function rodear(
  pos: Vec3, dir: Vec3, radio: number, lado: number, lista: Obstaculo[], arena: Arena = ARENA,
): Vec3 {
  for (const grados of [0, 35, 70, 105, 140]) {
    for (const s of grados ? [lado, -lado] : [1]) {
      const d = giraY(dir, (s * grados * Math.PI) / 180);
      if (libre(pos, d, radio, lista, arena)) return d;
    }
  }
  return giraY(dir, Math.PI);
}

/** ¿Llegaría de `a` a `b` un disparo de `hechizo`? El Chorro cuenta como libre si solo lo para lo que disipa. */
export function hayTiro(
  estado: EstadoMundo, a: Vec3, b: Vec3, hechizo: HechizoId, dueno: string, arena: Arena = ARENA,
): boolean {
  if (corteArena(a, b, 0, arena) !== null) return false;
  const barrera = primeraBarrera({ estado, arena } as Mundo, a, b, 0.1, { hechizo, dueno, proyectil: true }, a);
  return !barrera || barrera.efecto === 'disipa';
}

/** El sitio más cercano desde el que se vería a `b`: anillos cada vez mayores alrededor de `pos`. */
export function sitioConTiro(
  estado: EstadoMundo, pos: Vec3, b: Vec3, hechizo: HechizoId, dueno: string, radio: number, arena: Arena = ARENA,
): Vec3 | null {
  const lista = obstaculos(estado, dueno, arena);
  for (let r = 1.5; r <= arena.semiejeX * 0.7; r += 1.5) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const p = { x: pos.x + Math.cos(a) * r, y: pos.y, z: pos.z + Math.sin(a) * r };
      if (!cabeEnArena(p.x, p.z, radio + 0.2, arena)) continue;
      if (lista.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.radio + radio)) continue;
      if (hayTiro(estado, { x: p.x, y: p.y + 1.3, z: p.z }, b, hechizo, dueno, arena)) return p;
    }
  }
  return null;
}

/** ¿Llegaría un disparo hasta la estructura `id`, sin otra cosa en medio? */
export function hayTiroA(
  estado: EstadoMundo, a: Vec3, b: Vec3, yo: { id: string; equipo: { ataqueBasico: string } }, id: number,
  arena: Arena = ARENA,
): boolean {
  if (corteArena(a, b, 0, arena) !== null) return false;
  const ataque = { hechizo: yo.equipo.ataqueBasico, dueno: yo.id, proyectil: true };
  return primeraBarrera({ estado, arena } as Mundo, a, b, 0.1, ataque, a)?.e.id === id;
}

/** ¿Está el punto dentro de la planta de una estructura? */
export function encerrado(e: EstadoEstructura, pos: Vec3): boolean {
  return e.forma.tipo !== 'caja' && e.forma.tipo !== 'escalera' &&
    Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z) < e.forma.radio;
}
