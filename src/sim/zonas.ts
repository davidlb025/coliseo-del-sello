// Zonas en el suelo y pulsos de área.
import type { Vec3 } from '../contratos';
import { castigo, primeraBarrera, type Ataque } from './barreras';
import { corteArena, derecha, frente, punto, resta, vec } from './geometria';
import { danarEstructura, partes, rivales, type Actor, type Mundo } from './mundo';

export function pasoZonas(m: Mundo, dt: number): void {
  for (const z of [...m.zonas]) {
    const e = z.estado;
    if (e.restante > 0) {
      e.restante = Math.max(0, e.restante - dt);
      if (e.restante < 1e-9) e.restante = 0;
      z.paso?.(m, dt);
      if (e.restante === 0) z.fin?.(m);
    }
  }
  m.zonas = m.zonas.filter((z) => z.estado.restante > 0);
  m.estado.zonas = m.zonas.map((z) => z.estado);
  for (const q of m.magos) {
    if (q.contraviento?.estado.restante === 0) q.contraviento = null;
    if (q.vacio?.estado.restante === 0) q.vacio = null;
  }
}

export const enSuelo = (a: Actor): boolean => a.pos.y < 0.05;

/** ¿Pisa la franja que sale de `origen` hacia `yaw`? */
export function enFranja(a: Actor, origen: Vec3, yaw: number, largo: number, ancho: number): boolean {
  return partes(a).some(({ pos, radio }) => {
    const d = resta(pos, origen);
    const adelante = punto(d, frente(yaw));
    return adelante >= 0 && adelante - radio <= largo && Math.abs(punto(d, derecha(yaw))) <= ancho / 2 + radio;
  });
}

export function enCono(a: Actor, origen: Vec3, yaw: number, radio: number, angulo: number): boolean {
  return partes(a).some(({ pos, radio: cuerpo }) => {
    const dx = pos.x - origen.x;
    const dz = pos.z - origen.z;
    const d = Math.hypot(dx, dz);
    if (d > radio + cuerpo) return false;
    if (d < cuerpo) return true;
    const giro = Math.atan2(dx, dz) - yaw;
    const delta = Math.abs(Math.atan2(Math.sin(giro), Math.cos(giro)));
    return delta <= angulo / 2 + Math.asin(Math.min(1, cuerpo / d));
  });
}

/** ¿Hay algo entre `origen` y el objetivo que detenga el ataque? */
export function cubierto(m: Mundo, origen: Vec3, objetivo: Vec3, ataque: Ataque): boolean {
  const a = vec(origen.x, origen.y + 0.5, origen.z);
  const b = vec(objetivo.x, objetivo.y + 0.5, objetivo.z);
  return corteArena(a, b, 0, m.arena) !== null || primeraBarrera(m, a, b, 0, ataque) !== null;
}

/**
 * Golpea a los rivales que cumplan `dentro` y no estén a cubierto, y desgasta una vez
 * cada barrera alcanzada.
 */
export function pulso(
  m: Mundo, ataque: Ataque, origen: Vec3, dano: number, dentro: (a: Actor) => boolean,
  golpear: (r: Actor) => void,
): void {
  const golpeados: Actor[] = [];
  for (const r of rivales(m, ataque.dueno)) {
    if (dentro(r) && !cubierto(m, origen, r.pos, ataque)) golpeados.push(r);
  }
  // Las barreras se dañan después de calcular la cobertura: la que se rompe aún protege.
  for (const e of [...m.estado.estructuras]) {
    const medio = e.forma.tipo === 'caja' ? e.forma.ancho / 2 : 0;
    const u = derecha(e.yaw);
    const alcanzada = [0, -0.5, 0.5, -1, 1].some((k) => {
      const punta = { x: e.pos.x + u.x * k * medio, y: e.pos.y, z: e.pos.z + u.z * k * medio };
      if (!dentro({ pos: punta } as Actor)) return false;
      return primeraBarrera(m, vec(origen.x, origen.y + 0.5, origen.z), vec(punta.x, punta.y + 0.5, punta.z), 0, ataque)?.e === e;
    });
    if (!alcanzada) continue;
    m.eventos.push({ tipo: 'bloqueado', hechizo: ataque.hechizo, por: e.hechizo, pos: { ...e.pos } });
    danarEstructura(m, e, dano * castigo(e, ataque.hechizo));
  }
  golpeados.forEach(golpear);
}
