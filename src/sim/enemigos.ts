// Enemigos del Coliseo: lo que ponen la IA y los monstruos, y cómo entran en el mundo.
import type {
  Combate, Dificultad, Entrada, EstadoMago, EstadoMonstruo, EstadoMundo, FichaEnemigo, Vec3,
} from '../contratos';
import { ARENA, type Arena } from '../datos/arena';
import { REGLAS } from '../datos/hechizos';
import { inventariosConHechizos } from './inventarios';
import { crearMago, type Mago, type Mundo } from './mundo';

export type FichaMago = Extract<FichaEnemigo, { tipo: 'mago' }>;
export type FichaMonstruo = Extract<FichaEnemigo, { tipo: 'monstruo' }>;

export interface Cerebro { decidir(estado: EstadoMundo, dt: number): Entrada }

/** Un monstruo: su estado y lo que hace en cada paso. Lo interno es suyo. */
export interface Monstruo { estado: EstadoMonstruo; paso(m: Mundo, dt: number): void }

/** Lo propio de cada mago jefe. */
export interface GanchoJefe {
  furia(m: Mundo, mago: EstadoMago, furia: 1 | 2): void;
  paso?(m: Mundo, mago: EstadoMago, dt: number): void;
  /** Cambia el daño que le entra. */
  recibe?(cantidad: number): number;
}

export interface Fabricas {
  cerebro(id: string, dificultad: Dificultad, semilla: number): Cerebro;
  monstruo(ficha: FichaMonstruo, id: string, pos: Vec3, semilla: number, arena?: Arena): Monstruo;
  gancho(ficha: FichaMago): GanchoJefe | undefined;
}

/** Sitios junto a la puerta contraria a la del jugador, separados entre sí. */
export function sitios(cuantos: number, arena: Arena = ARENA): Vec3[] {
  const { x } = arena.apariciones[1];
  const z = cuantos === 2 ? [-3, 3] : [0, -3.5, 3.5].slice(0, cuantos);
  return z.map((v) => ({ x: v === 0 || cuantos === 2 ? x : x - 1, y: 0, z: v }));
}

export function crearEstadoMago(
  id: string, ficha: FichaMago, pos: Vec3, yaw = ARENA.apariciones[1].yaw,
): EstadoMago {
  const jefe = ficha.jefe !== undefined;
  return {
    id, pos: { ...pos }, vel: { x: 0, y: 0, z: 0 }, yaw, pitch: 0, enSuelo: true,
    pv: ficha.pv, pvMax: ficha.pv, armadura: 0, reaparece: 0,
    estados: { mojado: 0, ralentizado: 0, marcado: 0, atrapado: 0 }, preparando: null,
    inventarioActivo: inventariosConHechizos(ficha.equipo)[0] ?? 0,
    escudo: null, nombre: ficha.nombre, escala: jefe ? REGLAS.jefe.escala : 1, furia: 0, jefe,
    recargas: {}, equipo: structuredClone(ficha.equipo),
    ...(ficha.rango && { rango: ficha.rango }),
  };
}

/** Añade un mago enemigo, también a mitad de combate (copias de un jefe). */
export function anadirMago(m: Mundo, ficha: FichaMago, pos: Vec3): Mago {
  const id = siguienteEnemigo(m);
  const mago = crearMago(crearEstadoMago(id, ficha, pos, m.arena.apariciones[1].yaw));
  mago.gancho = ficha.jefe ? m.fabricas.gancho(ficha) : undefined;
  mago.cerebro = m.fabricas.cerebro(id, ficha.dificultad, m.semilla + m.siguienteId++);
  m.magos.push(mago);
  m.estado.magos.push(mago.estado);
  m.multiplicadores.set(id, ficha.dano);
  return mago;
}

const siguienteEnemigo = (m: Mundo): string => `enemigo-${m.estado.magos.length + m.estado.monstruos.length + 1}`;

export function poblar(m: Mundo, combate: Combate): void {
  const donde = sitios(combate.enemigos.length, m.arena);
  combate.enemigos.forEach((ficha, i) => {
    if (ficha.tipo === 'mago') {
      anadirMago(m, ficha, donde[i]);
      return;
    }
    const id = siguienteEnemigo(m);
    const monstruo = m.fabricas.monstruo(ficha, id, donde[i], m.semilla + m.siguienteId++, m.arena);
    m.monstruos.push(monstruo);
    m.estado.monstruos.push(monstruo.estado);
    m.multiplicadores.set(id, ficha.dano);
  });
}
