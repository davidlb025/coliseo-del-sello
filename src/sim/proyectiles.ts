// Pieza «proyectil»: vuelo recto con colisión barrida.
import type { HechizoId, Vec3 } from '../contratos';
import { REGLAS, hechizoPorId } from '../datos/hechizos';
import { ROCA, castigo, primeraBarrera } from './barreras';
import { corteArena, escala, frente, longitud, mezcla, normaliza, punto, resta, suma, vec } from './geometria';
import { cubierto } from './zonas';
import {
  actores, alto, altura, bando, corteActor, danar, danarEstructura, esMonstruo, magoDe, mojar, radio as radioDe, rivales,
  romperEstructura,
  type Actor, type Mundo, type Proyectil,
} from './mundo';

export interface Disparo {
  hechizo: HechizoId;
  dueno: string;
  desde: Vec3; // pecho del lanzador: evita disparar a través de una barrera pegada
  origen: Vec3; // punta del báculo
  dir: Vec3;
  velocidad: number;
  radio: number;
  dano: number;
  moja: number;
  alcance: number;
  indice: number;
  marca?: number;
  atraviesa?: boolean;
  vuelve?: boolean;
  paso?: Proyectil['paso'];
  alGolpear?: Proyectil['alGolpear'];
  explota?: number;
  ignora?: number;
  rueda?: boolean;
}

export function disparar(m: Mundo, d: Disparo): void {
  const p: Proyectil = {
    estado: {
      id: m.siguienteId++, hechizo: d.hechizo, dueno: d.dueno, pos: { ...d.origen },
      vel: escala(d.dir, d.velocidad), radio: d.radio, indice: d.indice,
    },
    dano: d.dano, moja: d.moja, restante: d.alcance, marca: d.marca ?? 0,
    golpeados: d.atraviesa ? new Set() : null, vuelve: d.vuelve ?? false,
    paso: d.paso, alGolpear: d.alGolpear, explota: d.explota, ignora: d.ignora, rueda: d.rueda,
  };
  if (!recorrer(m, p, d.desde, d.origen, true)) {
    m.proyectiles.push(p);
    m.estado.proyectiles.push(p.estado);
  }
}

/**
 * Resuelve lo que ocurre en el tramo a→b. Devuelve true si el proyectil se consume. `salida` es el
 * tramo del pecho a la punta del báculo, que empieza dentro del mago: no golpea a quien tiene detrás.
 */
function recorrer(m: Mundo, p: Proyectil, a: Vec3, b: Vec3, salida = false): boolean {
  for (const z of m.zonas) if (z.interceptar?.(m, p, a, b)) return true;

  const { hechizo, dueno, radio } = p.estado;
  let t = corteArena(a, b, radio, m.arena) ?? Infinity;
  const barrera = primeraBarrera(m, a, b, radio, { hechizo, dueno, proyectil: true }, a, p.ignora);
  let conBarrera = false;
  let objetivo: Actor | null = null;
  // Con los rivales puede golpear más ancho que el radio con el que choca con el escenario.
  const { golpeAncho: ancho = radio, golpeAlto: grosor = radio } = hechizoPorId(hechizo)!.fijos;
  // Al salir, el ancho extra alcanzaría a un rival pegado a la espalda.
  const golpeAncho = salida ? Math.min(ancho, radio) : ancho;
  const golpeAlto = salida ? Math.min(grosor, radio) : grosor;
  const { x: vx, z: vz } = p.estado.vel;
  if (barrera && barrera.t < t) { t = barrera.t; conBarrera = true; }
  for (const r of rivales(m, dueno)) {
    if (p.golpeados?.has(r.id) || (p.rueda && r.pos.y > p.estado.pos.y)) continue;
    // Los proyectiles gordos (Fénix, Prisión, Peñasco) llegan hasta la espalda sin ancho extra.
    if (salida && (r.pos.x - a.x) * vx + (r.pos.z - a.z) * vz < -1e-6) continue;
    const c = corteActor(a, b, golpeAncho, r, golpeAlto);
    if (c === null || c >= t) continue;
    if (golpeAncho > radio && tapado(m, p, mezcla(a, b, c), r)) continue;
    if (p.golpeados) {
      // Atraviesa: golpea y sigue.
      p.golpeados.add(r.id);
      golpear(m, p, r, mezcla(a, b, c));
    } else {
      t = c;
      objetivo = r;
      conBarrera = false;
    }
  }
  if (t === Infinity) return false;

  const pos = mezcla(a, b, t);
  if (p.explota) {
    // Explota antes de dañar la barrera: la que se rompe aún protege.
    explotar(m, p, pos);
    if (conBarrera) chocarBarrera(m, p, barrera!, pos);
  } else if (objetivo) {
    golpear(m, p, objetivo, pos);
  } else if (conBarrera) {
    chocarBarrera(m, p, barrera!, pos);
  } else {
    m.eventos.push({ tipo: 'impacto', hechizo, pos });
  }
  return true;
}

/** ¿Hay muro o barrera entre el proyectil y el rival al que roza? Que el ancho no golpee a través. */
function tapado(m: Mundo, p: Proyectil, desde: Vec3, r: Actor): boolean {
  const { hechizo, dueno } = p.estado;
  const cabeza = esMonstruo(r) ? r.cabeza : null;
  const dist = (q: Vec3) => Math.hypot(q.x - desde.x, q.z - desde.z);
  const hasta = cabeza && dist(cabeza.pos) < dist(r.pos)
    ? cabeza.pos
    : vec(r.pos.x, r.pos.y + Math.max(0.05, Math.min(alto(r), desde.y - r.pos.y)), r.pos.z);
  return corteArena(desde, hasta, 0, m.arena) !== null ||
    primeraBarrera(m, desde, hasta, 0, { hechizo, dueno, proyectil: true }, desde, p.ignora) !== null;
}

function golpear(m: Mundo, p: Proyectil, objetivo: Actor, pos: Vec3): void {
  const { hechizo, vel, dueno } = p.estado;
  const mago = magoDe(m, objetivo.id);
  if (mago?.contraviento && !ROCA.has(hechizo) && punto(vel, frente(mago.estado.yaw)) < 0) {
    mago.contraviento.estado.restante = 0;
    mago.contraviento = null;
    m.eventos.push({ tipo: 'bloqueado', hechizo, por: 'contraviento', pos });
    return;
  }
  m.eventos.push({ tipo: 'impacto', hechizo, pos });
  const entra = danar(m, objetivo, p.dano, hechizo, { de: dueno, desde: resta(objetivo.pos, vel) });
  if (entra) {
    mojar(objetivo, p.moja);
    if (p.marca > 0 && objetivo.reaparece === 0 && objetivo.estados.mojado === 0) {
      objetivo.estados.marcado = p.marca;
      m.marcas.set(objetivo.id, { t: 0, de: dueno });
    }
  }
  p.alGolpear?.(m, objetivo, entra);
}

/** Daña a todo rival al que llegue la explosión y no esté a cubierto. */
function explotar(m: Mundo, p: Proyectil, pos: Vec3): void {
  const { hechizo, dueno } = p.estado;
  m.eventos.push({ tipo: 'impacto', hechizo, pos });
  for (const r of rivales(m, dueno)) {
    const planta = Math.max(0, Math.hypot(r.pos.x - pos.x, r.pos.z - pos.z) - radioDe(r));
    const vertical = Math.max(0, r.pos.y - pos.y, pos.y - r.pos.y - alto(r));
    const cabeza = esMonstruo(r) ? r.cabeza : null;
    const aCabeza = cabeza ? longitud(resta(cabeza.pos, pos)) - cabeza.radio : Infinity;
    if (Math.min(Math.hypot(planta, vertical), aCabeza) > p.explota!) continue;
    if (cubierto(m, vec(pos.x, pos.y - 0.5, pos.z), r.pos, { hechizo, dueno, proyectil: false })) continue;
    danar(m, r, p.dano, hechizo, { de: dueno, desde: pos });
  }
}

function chocarBarrera(m: Mundo, p: Proyectil, choque: NonNullable<ReturnType<typeof primeraBarrera>>, pos: Vec3): void {
  const { hechizo, dueno, vel, radio, indice } = p.estado;
  const { e } = choque;
  m.eventos.push({ tipo: 'bloqueado', hechizo, por: e.hechizo, pos });
  if (choque.efecto === 'disipa' || e.hechizo === 'fuego-fatuo') {
    romperEstructura(m, e);
    return;
  }
  const datos = m.estructuras.get(e.id);
  danarEstructura(m, e, p.dano * castigo(e, hechizo));
  // Espejo de marea: si sigue en pie devuelve el primer proyectil (nunca la Lanza solar).
  if (e.hechizo !== 'espejo-de-marea' || !datos || datos.reflejado || !m.estado.estructuras.includes(e)) return;
  const { elemento } = hechizoPorId(hechizo)!;
  if (bando(dueno) === bando(e.dueno) || hechizo === 'lanza-solar' || elemento === 'tierra' || elemento === 'neutro') return;
  datos.reflejado = true;
  const dir = normaliza(vel);
  const salida = resta(pos, escala(dir, 0.05));
  disparar(m, {
    hechizo, dueno: e.dueno, desde: salida, origen: salida, dir: escala(dir, -1), velocidad: longitud(vel),
    radio, dano: p.dano * hechizoPorId('espejo-de-marea')!.fijos.reflejo, moja: p.moja,
    alcance: p.restante + 2, indice, marca: p.marca,
  });
}

export function pasoProyectiles(m: Mundo, dt: number): void {
  const consumidos = new Set<Proyectil>();
  // Copia: un reflejo o una conversión añaden proyectiles durante el recorrido.
  for (const p of [...m.proyectiles]) {
    p.paso?.(m, p, dt);
    const { pos, vel } = p.estado;
    const velocidad = longitud(vel);
    const tramo = Math.min(velocidad * dt, p.restante);
    const fin = suma(pos, escala(vel, tramo / velocidad));
    if (recorrer(m, p, pos, fin)) {
      consumidos.add(p);
      continue;
    }
    p.estado.pos = fin;
    p.restante -= tramo;
    if (p.restante > 1e-9) continue;
    if (p.vuelve) {
      volver(m, p);
      continue;
    }
    consumidos.add(p);
    if (p.explota) explotar(m, p, fin);
    else if (p.estado.hechizo === 'chorro-a-presion') m.eventos.push({ tipo: 'impacto', hechizo: p.estado.hechizo, pos: fin });
  }
  m.proyectiles = m.proyectiles.filter((p) => !consumidos.has(p));
  m.estado.proyectiles = m.proyectiles.map((p) => p.estado);
}

/** Bumerán: vuelve en línea recta hacia donde está su dueño en el momento del giro. */
function volver(m: Mundo, p: Proyectil): void {
  const duenoActor = actores(m).find((a) => a.id === p.estado.dueno)!;
  const camino = resta(altura(duenoActor, REGLAS.mago.baculo.alto), p.estado.pos);
  p.estado.vel = escala(normaliza(camino), longitud(p.estado.vel));
  p.restante = longitud(camino);
  p.vuelve = false;
  p.golpeados?.clear();
}
