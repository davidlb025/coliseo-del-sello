// Embestida recta, común a los tres monstruos. El recorrido se calcula entero al avisar.
import type { Vec3 } from '../../contratos';
import { SOLIDAS } from '../barreras';
import { cabeEnArena, derecha, frente, punto, resta, suma, escala } from '../geometria';
import { danarEstructura } from '../mundo';
import type { Accion, Cuerpo } from './monstruo';

export interface Recorrido {
  largo: number;
  /** Se estrella contra un pedestal o una estructura de piedra. */
  choca: boolean;
  estructura: number | null;
}

const PASO = 0.25;

export function recorrido(c: Cuerpo, yaw: number, maximo: number): Recorrido {
  const { pos, radio } = c.estado;
  const dir = frente(yaw);
  const r = radio - 0.1;
  const arena = c.m.arena;
  const lado = arena.pedestalLado / 2;
  const tocaCaja = (p: Vec3, centro: Vec3, giro: number, ancho: number, fondo: number) => {
    const d = resta(p, centro);
    const x = Math.max(0, Math.abs(punto(d, derecha(giro))) - ancho);
    const z = Math.max(0, Math.abs(punto(d, frente(giro))) - fondo);
    return Math.hypot(x, z) < r;
  };
  for (let s = PASO; s <= maximo; s += PASO) {
    const p = suma(pos, escala(dir, s));
    // Contra el muro de la arena solo se para: no aturde.
    if (!cabeEnArena(p.x, p.z, radio, arena)) {
      return { largo: s - PASO, choca: false, estructura: null };
    }
    // Lo que ya está tocando al salir no cuenta: se aparta de ello.
    if (s < 1) continue;
    if (arena.pedestales.some((q) => tocaCaja(p, { x: q.x, y: 0, z: q.z }, q.yaw, lado, lado))) {
      return { largo: s - PASO, choca: true, estructura: null };
    }
    for (const e of c.m.estado.estructuras) {
      if (!SOLIDAS.has(e.hechizo)) continue;
      const f = e.forma;
      const toca = f.tipo === 'caja' ? tocaCaja(p, e.pos, e.yaw, f.ancho / 2, f.fondo / 2)
        : f.tipo === 'cilindro' && Math.hypot(p.x - e.pos.x, p.z - e.pos.z) < r + f.radio;
      if (toca) return { largo: s - PASO, choca: true, estructura: e.id };
    }
  }
  return { largo: maximo, choca: false, estructura: null };
}

export function embestida(opciones: {
  hechizo: string;
  velocidad: number;
  maximo: number;
  /** Al estrellarse; sin ella, solo se para. */
  alChocar?: (c: Cuerpo) => void;
}): Accion {
  const { hechizo, velocidad, maximo, alChocar } = opciones;
  let plan: Recorrido = { largo: 0, choca: false, estructura: null };
  let yaw = 0;
  let hecho = 0;
  let dado = false;
  return {
    id: 'embestida',
    aviso: 0.9,
    activa: maximo / velocidad,
    recupera: 0.8,
    preparar(c) {
      yaw = c.haciaJugador().yaw;
      c.estado.yaw = yaw;
      plan = recorrido(c, yaw, maximo);
      hecho = 0;
      dado = false;
      this.activa = Math.max(0.15, plan.largo / velocidad);
      c.zona({
        hechizo, pos: { ...c.estado.pos }, yaw, forma: 'linea', largo: plan.largo + c.estado.radio,
        ancho: c.estado.radio * 2, fase: 'aviso', total: this.aviso,
      });
    },
    durante(c, dt) {
      const tramo = Math.min(velocidad * dt, plan.largo - hecho);
      if (tramo > 0) {
        hecho += tramo;
        c.estado.pos = suma(c.estado.pos, escala(frente(yaw), tramo));
      }
      const { pos, radio } = c.estado;
      const j = c.jugador.pos;
      if (!dado && Math.hypot(j.x - pos.x, j.z - pos.z) < radio + 0.5 && j.y < c.estado.alto) {
        dado = true;
        c.herir(hechizo, { ...pos });
        const u = derecha(yaw);
        c.empujar(escala(u, Math.sign(punto(resta(j, pos), u)) || 1), 4);
      }
      if (hecho >= plan.largo - 1e-6 && plan.choca) {
        plan.choca = false;
        const muro = c.m.estado.estructuras.find((e) => e.id === plan.estructura);
        if (muro) danarEstructura(c.m, muro, 90);
        alChocar?.(c);
      }
    },
  };
}
