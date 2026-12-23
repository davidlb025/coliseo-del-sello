// Muñecos de práctica: fijos, móvil y lanzador.
import type { EstadoMuneco, Vec3 } from '../contratos';
import { ARENA } from '../datos/arena';
import { PRACTICA, REGLAS, hechizoPorId } from '../datos/hechizos';
import { giraY, normaliza, resta, vec } from './geometria';
import { puntaBaculo } from './piezas';
import { altura, freno, type Mundo } from './mundo';
import { caer, desplazar, flotar } from './movimiento';
import { disparar } from './proyectiles';

export function crearMunecos(): EstadoMuneco[] {
  const { fijos, movil, lanzador } = ARENA.munecos;
  const nuevo = (id: string, tipo: EstadoMuneco['tipo'], pos: Vec3): EstadoMuneco => ({
    id, tipo, pos, yaw: -Math.PI / 2, pv: REGLAS.pvMax, pvMax: REGLAS.pvMax, reaparece: 0,
    activo: tipo !== 'lanzador', estados: { mojado: 0, ralentizado: 0, marcado: 0, atrapado: 0 },
  });
  return [
    ...fijos.map((p, i) => nuevo(`muneco-${i + 1}`, 'fijo', { ...p })),
    nuevo('muneco-movil', 'movil', vec(movil.x, movil.y, 0)),
    nuevo('muneco-lanzador', 'lanzador', { ...lanzador }),
  ];
}

export interface EstadoPractica {
  casa: Map<string, Vec3>;
  espera: Map<string, number>; // segundos antes de volver tras un empuje
  sentido: 1 | -1;
  cadencia: number;
  turno: number;
}

export function crearPractica(munecos: EstadoMuneco[]): EstadoPractica {
  return {
    casa: new Map(munecos.map((d) => [d.id, { ...d.pos }])),
    espera: new Map(), sentido: 1, cadencia: PRACTICA.lanzador.periodo, turno: 0,
  };
}

export function alternarLanzador(m: Mundo, p: EstadoPractica): void {
  for (const d of m.estado.munecos) if (d.tipo === 'lanzador') d.activo = !d.activo;
  p.cadencia = PRACTICA.lanzador.periodo;
}

export function pasoMunecos(m: Mundo, p: EstadoPractica, dt: number): void {
  const j = m.estado.jugador;
  for (const d of m.estado.munecos) {
    if (d.reaparece > 0) continue;
    const casa = p.casa.get(d.id)!;
    if (d.estados.atrapado > 0) {
      flotar(d, dt);
      m.vertical.delete(d.id);
    } else {
      const vertical = caer(m, d, m.vertical.get(d.id) ?? 0, dt);
      m.vertical.set(d.id, vertical.vy);
    }
    if (d.estados.atrapado > 0 || m.empujes.has(d.id)) {
      p.espera.set(d.id, PRACTICA.regreso.espera);
    } else {
      const espera = (p.espera.get(d.id) ?? 0) - dt;
      p.espera.set(d.id, espera);
      if (d.tipo === 'movil') patrullar(m, p, d, casa, dt);
      else if (espera <= 0) volver(m, d, casa, dt);
    }
    d.yaw = Math.atan2(j.pos.x - d.pos.x, j.pos.z - d.pos.z);
    if (d.tipo === 'lanzador' && d.activo) atacar(m, p, d, dt);
  }
}

function patrullar(m: Mundo, p: EstadoPractica, d: EstadoMuneco, casa: Vec3, dt: number): void {
  const { zMin, zMax } = ARENA.munecos.movil;
  if (d.pos.z >= zMax) p.sentido = -1;
  else if (d.pos.z <= zMin) p.sentido = 1;
  const antes = d.pos.z;
  const lento = freno(m, d);
  const dx = Math.max(-1, Math.min(1, casa.x - d.pos.x)) * PRACTICA.regreso.velocidad * lento * dt;
  desplazar(m, d, dx, p.sentido * PRACTICA.movil.velocidad * lento * dt);
  if (Math.abs(d.pos.z - antes) < 1e-4) p.sentido = p.sentido === 1 ? -1 : 1; // algo le cierra el paso
}

function volver(m: Mundo, d: EstadoMuneco, casa: Vec3, dt: number): void {
  const dx = casa.x - d.pos.x;
  const dz = casa.z - d.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-3) return;
  const paso = Math.min(dist, PRACTICA.regreso.velocidad * dt);
  desplazar(m, d, (dx / dist) * paso, (dz / dist) * paso);
}

function atacar(m: Mundo, p: EstadoPractica, d: EstadoMuneco, dt: number): void {
  const j = m.estado.jugador;
  p.cadencia -= dt;
  if (p.cadencia > 1e-9 || j.reaparece > 0) return;
  p.cadencia = PRACTICA.lanzador.periodo;
  const { secuencia, alcance } = PRACTICA.lanzador;
  const hechizo = hechizoPorId(secuencia[p.turno++ % secuencia.length])!;
  const stats = hechizo.base;
  const origen = puntaBaculo(d.pos, d.yaw);
  const dir = normaliza(resta(altura(j, REGLAS.mago.alto / 2), origen));
  const golpes = hechizo.fijos.golpes;
  m.eventos.push({ tipo: 'lanzar', hechizo: hechizo.id, lanzador: d.id, pos: origen, dir });
  for (let i = 0; i < golpes; i++) {
    disparar(m, {
      hechizo: hechizo.id, dueno: d.id, desde: altura(d, REGLAS.mago.baculo.alto), origen,
      dir: golpes > 1 ? giraY(dir, (stats.dispersion ?? 0) * (i / (golpes - 1) - 0.5)) : dir,
      velocidad: stats.velocidadProyectil!, radio: hechizo.fijos.radio, dano: stats.dano!,
      moja: hechizo.elemento === 'agua' ? (stats.duracionEstado ?? 0) : 0, alcance, indice: i,
    });
  }
}

export function reaparecerMuneco(p: EstadoPractica, d: EstadoMuneco): void {
  d.pos = { ...p.casa.get(d.id)! };
  p.espera.delete(d.id);
}
