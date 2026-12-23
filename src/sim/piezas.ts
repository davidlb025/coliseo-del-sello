// Piezas reutilizables con las que se componen los hechizos.
import type { Entrada, EstadoEstructura, Forma, Hechizo, HechizoId, StatsHechizo, Vec3 } from '../contratos';
import { REGLAS } from '../datos/hechizos';
import { corteArena, corteEstructura, derecha, escala, frente, giraY, longitud, mezcla, normaliza, punto, resta, suma, vec } from './geometria';
import { SOLIDAS, primeraBarrera } from './barreras';
import {
  altura, azar, corteActor, ponerEstructura, rivales, type DatosEstructura, type Mago, type Mundo,
} from './mundo';
import { disparar, type Disparo } from './proyectiles';

/** `quien` es el mago que lanza; los efectos que sigan vivos se quedan con él. */
export type Pieza = (m: Mundo, quien: Mago, hechizo: Hechizo, stats: StatsHechizo, entrada: Entrada) => void;

export function puntaBaculo(pos: Vec3, yaw: number, talla = 1): Vec3 {
  const { delante, derecha: lado, alto } = REGLAS.mago.baculo;
  return suma(
    suma(pos, escala(frente(yaw), delante * talla)),
    suma(escala(derecha(yaw), lado * talla), vec(0, alto * talla, 0)),
  );
}

/** Punto al que apunta la mira, ignorando lo que quede por detrás del mago y lo que el hechizo atraviesa. */
export function puntoMira(
  m: Mundo, quien: Mago, entrada: Entrada, hechizo: HechizoId | null, ignora?: number,
): Vec3 {
  const j = quien.estado;
  const dir = normaliza(entrada.direccionMira);
  const pecho = altura(j, REGLAS.mago.baculo.alto * j.escala);
  const t0 = Math.max(0, punto(resta(pecho, entrada.origenMira), dir));
  const a = suma(entrada.origenMira, escala(dir, t0));
  const b = suma(a, escala(dir, REGLAS.alcanceMira));
  let t = corteArena(a, b, 0, m.arena) ?? 1;
  if (hechizo) {
    const barrera = primeraBarrera(m, a, b, 0, { hechizo, dueno: j.id, proyectil: true }, pecho);
    if (barrera) t = Math.min(t, barrera.t);
  } else {
    // Al colocar algo en el suelo solo estorba lo sólido.
    for (const e of m.estado.estructuras) {
      if (SOLIDAS.has(e.hechizo) && e.id !== ignora) t = Math.min(t, corteEstructura(a, b, 0, e) ?? 1);
    }
  }
  for (const r of rivales(m, j.id)) {
    t = Math.min(t, corteActor(a, b, 0, r) ?? 1);
  }
  return mezcla(a, b, t);
}

/** Punto del suelo apuntado, como mucho a `alcance` metros del mago. */
export function puntoSuelo(m: Mundo, quien: Mago, entrada: Entrada, alcance: number): Vec3 {
  const j = quien.estado;
  const p = puntoMira(m, quien, entrada, null);
  const dx = p.x - j.pos.x;
  const dz = p.z - j.pos.z;
  const k = Math.min(1, alcance / (Math.hypot(dx, dz) || 1));
  return vec(j.pos.x + dx * k, 0, j.pos.z + dz * k);
}

/** Dirección desde la punta del báculo hacia la mira. */
export function apuntar(
  m: Mundo, quien: Mago, entrada: Entrada, hechizo: HechizoId,
): { desde: Vec3; origen: Vec3; dir: Vec3 } {
  const j = quien.estado;
  const origen = puntaBaculo(j.pos, j.yaw, j.escala);
  const hacia = resta(puntoMira(m, quien, entrada, hechizo), origen);
  return {
    desde: altura(j, REGLAS.mago.baculo.alto * j.escala), origen,
    dir: normaliza(longitud(hacia) > 0.3 ? hacia : entrada.direccionMira),
  };
}

const MOJAN = new Set(['chorro-a-presion', 'latigo-de-marea']);

function disparoBase(
  m: Mundo, quien: Mago, hechizo: Hechizo, stats: StatsHechizo, entrada: Entrada, indice: number,
): Disparo {
  return {
    ...apuntar(m, quien, entrada, hechizo.id), hechizo: hechizo.id, dueno: quien.estado.id,
    velocidad: stats.velocidadProyectil!, radio: hechizo.fijos.radio, dano: stats.dano!,
    moja: MOJAN.has(hechizo.id) ? (stats.duracionEstado ?? 0) : 0,
    alcance: stats.alcance!, indice,
  };
}

/** Todos los proyectiles a la vez, en abanico horizontal si hay más de uno. */
export const abanico = (extra: Partial<Disparo> = {}): Pieza => (m, quien, hechizo, stats, entrada) => {
  const golpes = hechizo.fijos.golpes;
  const angulo = stats.dispersion ?? 0;
  for (let i = 0; i < golpes; i++) {
    const d = disparoBase(m, quien, hechizo, stats, entrada, i);
    if (golpes > 1) d.dir = giraY(d.dir, angulo * (i / (golpes - 1) - 0.5));
    disparar(m, { ...d, ...extra });
  }
};

/** Proyectiles seguidos con dispersión aleatoria; cada uno apunta donde estés mirando. */
export const salva: Pieza = (m, quien, hechizo, stats, entrada) => {
  const { golpes, duracion } = hechizo.fijos;
  const uno = (mundo: Mundo, ent: Entrada, indice: number) => {
    const d = disparoBase(mundo, quien, hechizo, stats, ent, indice);
    const cono = stats.dispersion ?? 0;
    const giro = giraY(d.dir, (azar(mundo) - 0.5) * cono);
    d.dir = normaliza(vec(giro.x, giro.y + Math.tan((azar(mundo) - 0.5) * cono), giro.z));
    disparar(mundo, d);
  };
  uno(m, entrada, 0);
  const intervalo = duracion / (golpes - 1);
  quien.salvas.push({ hechizo: hechizo.id, quedan: golpes - 1, indice: 1, espera: intervalo, intervalo, disparar: uno });
};

export function pasoSalvas(m: Mundo, quien: Mago, dt: number, entrada: Entrada): void {
  for (const s of quien.salvas) {
    s.espera -= dt;
    while (s.quedan > 0 && s.espera <= 1e-9) {
      s.disparar(m, entrada, s.indice++);
      s.quedan--;
      s.espera += s.intervalo;
    }
  }
  quien.salvas = quien.salvas.filter((s) => s.quedan > 0);
}

/** Crea una estructura de `quien`; `pos` según la forma (base; en esferas, el centro). */
export function estructura(
  m: Mundo, quien: Mago, hechizo: Hechizo, pe: number, pos: Vec3, forma: Forma, datos: DatosEstructura,
): EstadoEstructura {
  const j = quien.estado;
  const e: EstadoEstructura = {
    id: m.siguienteId++, hechizo: hechizo.id, dueno: j.id, pos, yaw: j.yaw, forma, pe, peMax: pe, edad: 0,
  };
  ponerEstructura(m, e, datos);
  return e;
}

/** Barrera fija delante del mago. */
export const pantalla: Pieza = (m, quien, hechizo, stats) => {
  const j = quien.estado;
  const { distancia, ancho, alto, fondo, desgaste } = hechizo.fijos;
  const sitio = suma(j.pos, escala(frente(j.yaw), distancia));
  estructura(m, quien, hechizo, stats.estructura!, vec(sitio.x, 0, sitio.z), { tipo: 'caja', ancho, alto, fondo }, { desgaste });
};

/** Dirección horizontal del movimiento, o de la mira si está quieto. */
export function direccionMovimiento(quien: Mago, entrada: Entrada): Vec3 {
  const { yaw } = quien.estado;
  const d = suma(escala(derecha(yaw), entrada.mover.x), escala(frente(yaw), entrada.mover.z));
  return longitud(d) > 0.1 ? normaliza(d) : frente(yaw);
}

/** Recorre `metros` en `duracion` segundos a ras de suelo (o conservando la caída). */
export function impulsar(quien: Mago, dir: Vec3, metros: number, duracion: number, giro?: number): void {
  const v = metros / duracion;
  quien.impulso = { x: dir.x * v, z: dir.z * v, restante: duracion, giro };
}

/** Salto balístico que alcanza `alto` y recorre `metros`; `control` m/s corregibles. */
export function saltar(quien: Mago, dir: Vec3, metros: number, alto: number, correccion = 0): void {
  const j = quien.estado;
  const vy = Math.sqrt(2 * REGLAS.mago.gravedad * alto);
  const vuelo = (2 * vy) / REGLAS.mago.gravedad;
  j.vel.y = vy;
  j.enSuelo = false;
  quien.impulso = {
    x: (dir.x * metros) / vuelo, z: (dir.z * metros) / vuelo, restante: vuelo, salto: true,
    control: correccion / vuelo,
  };
}
