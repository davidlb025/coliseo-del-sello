// Estado interno de la simulación y reglas de daño.
import type {
  Entrada, EstadoEstructura, EstadoMago, EstadoMonstruo, EstadoMundo, EstadoMuneco, EstadoProyectil, EstadoZona,
  Evento, Hechizo, HechizoId, Vec3,
} from '../contratos';
import type { Arena } from '../datos/arena';
import { REGLAS, hechizoPorId } from '../datos/hechizos';
import { calcularStats, fijosDe } from '../stats';
import type { Cerebro, Fabricas, GanchoJefe, Monstruo } from './enemigos';
import { corteCilindro, corteEsfera, frente, normaliza, punto, vec } from './geometria';

export type Actor = EstadoMago | EstadoMuneco | EstadoMonstruo;

/** Un mago con su estado interno: el jugador y cada mago enemigo tienen el suyo. */
export interface Mago {
  estado: EstadoMago;
  impulso: Impulso | null;
  pausaMovimiento: number;
  contraviento: Zona | null;
  vacio: Zona | null;
  saltoExtra: number; // segundos para aprovechar el salto de Vacío de impacto
  /** Última entrada recibida: la mira que sigue el Ave fénix. */
  entrada: Entrada | null;
  /** Cuándo recibió su último golpe: retrasa la cura de la Égida viva. */
  ultimoGolpe: number;
  salvas: Salva[];
  /** Solo enemigos. */
  cerebro?: Cerebro;
  /** Solo magos jefe. */
  gancho?: GanchoJefe;
}

export function crearMago(estado: EstadoMago): Mago {
  return {
    estado, impulso: null, pausaMovimiento: 0, contraviento: null, vacio: null, saltoExtra: 0, entrada: null,
    ultimoGolpe: 0, salvas: [],
  };
}

export interface Proyectil {
  estado: EstadoProyectil;
  dano: number;
  /** Segundos de Mojado que aplica; 0 si no moja. */
  moja: number;
  restante: number; // metros que le quedan
  /** Segundos de Marca que aplica. */
  marca: number;
  /** Si atraviesa magos: a quién ha golpeado ya en este trayecto. */
  golpeados: Set<string> | null;
  /** Bumerán pendiente de dar la vuelta. */
  vuelve: boolean;
  /** Cambia rumbo, tamaño o daño antes de avanzar. */
  paso?(m: Mundo, p: Proyectil, dt: number): void;
  /** Tras golpear a un mago; `entra` es false si la Égida paró el golpe entero. */
  alGolpear?(m: Mundo, objetivo: Actor, entra: boolean): void;
  /** Radio de la explosión con la que termina, choque con lo que choque. */
  explota?: number;
  /** Estructura de la que sale y que no la frena. */
  ignora?: number;
  /** Rueda por el suelo: se libra quien tenga los pies por encima de su centro. */
  rueda?: boolean;
}

/** Aviso, onda, cono, rastro, poza o efecto que sigue al mago. */
export interface Zona {
  estado: EstadoZona;
  paso?(m: Mundo, dt: number): void;
  /** Al agotarse el tiempo; puede alargarlo (p. ej. de aviso a activa). */
  fin?(m: Mundo): void;
  /** Devuelve true si consume el proyectil que recorre a→b. */
  interceptar?(m: Mundo, p: Proyectil, a: Vec3, b: Vec3): boolean;
  /** Las que golpean varias veces: lo que llevan con ese objetivo, o nada si aún no le han dado. */
  golpes?(id: string): { golpes: number; siguiente: number } | null;
}

export interface DatosEstructura {
  desgaste: number; // PE por segundo
  vida?: number; // segundos de vida, además de los PE
  vel?: Vec3; // copias que avanzan
  sigue?: boolean; // acompaña a su dueño
  reflejado?: boolean;
  paso?(m: Mundo, e: EstadoEstructura, dt: number): void;
}

export interface Empuje {
  x: number;
  z: number;
  restante: number;
  /** Tirón continuo del tornado, que se renueva en cada paso. */
  arrastre?: boolean;
}

/** Desplazamiento propio en curso. */
export interface Impulso extends Empuje {
  /** rad/s con los que se puede girar. */
  giro?: number;
  /** m/s de corrección con las teclas. */
  control?: number;
  /** Salto: termina también al volver a tocar el suelo. */
  salto?: boolean;
}

/** Hechizo que sale en varios disparos seguidos. */
export interface Salva {
  hechizo: HechizoId;
  quedan: number;
  indice: number;
  espera: number;
  intervalo: number;
  disparar(m: Mundo, entrada: Entrada, indice: number): void;
}

export interface Mundo {
  estado: EstadoMundo;
  arena: Arena;
  /** Solo en un duelo: de quién es cada aviso privado ('fallo', 'inventario'). */
  duelo?: { destino: WeakMap<Evento, string> };
  eventos: Evento[];
  siguienteId: number;
  proyectiles: Proyectil[];
  zonas: Zona[];
  /** El jugador y detrás los magos enemigos. */
  magos: Mago[];
  monstruos: Monstruo[];
  /** Multiplicador de daño de cada enemigo; quien no esté hace 1. */
  multiplicadores: Map<string, number>;
  estructuras: Map<number, DatosEstructura>;
  empujes: Map<string, Empuje>;
  /** Velocidad vertical de los muñecos. */
  vertical: Map<string, number>;
  /** Quién puso cada Marca y segundos desde su último daño. */
  marcas: Map<string, { t: number; de: string }>;
  /** Quién atrapó a cada uno en una burbuja. */
  burbujas: Map<string, string>;
  /** En este paso: quién pisa hielo rival (frena) y quién el suyo (acelera). */
  hielo: Set<string>;
  patina: Set<string>;
  semilla: number;
  /** En el Coliseo nadie reaparece. */
  coliseo: boolean;
  fabricas: Fabricas;
}

/** Aleatorio reproducible en [0, 1). */
export function azar(m: Mundo): number {
  m.semilla = (m.semilla + 0x6d2b79f5) | 0;
  let t = Math.imul(m.semilla ^ (m.semilla >>> 15), 1 | m.semilla);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const altura = (a: Actor, y: number): Vec3 => vec(a.pos.x, a.pos.y + y, a.pos.z);

export function actores(m: Mundo): Actor[] {
  return [m.estado.jugador, ...m.estado.munecos, ...m.estado.magos, ...m.estado.monstruos];
}

export const magoDe = (m: Mundo, id: string): Mago | undefined => m.magos.find((x) => x.estado.id === id);

/** Práctica y Coliseo: el jugador contra el resto. En un duelo cada 'lado-N' va por su cuenta. */
export const bando = (id: string): string => (id === 'jugador' || id.startsWith('lado-') ? id : 'enemigos');

/** Aviso para quien juega ese mago: en el Coliseo solo el jugador; en un duelo, cada lado. */
export function avisar(m: Mundo, quien: EstadoMago, evento: Evento): void {
  if (m.duelo) m.duelo.destino.set(evento, quien.id);
  else if (quien !== m.estado.jugador) return;
  m.eventos.push(evento);
}

export const esMonstruo = (a: Actor): a is EstadoMonstruo => 'radio' in a;
export const esMuneco = (a: Actor): a is EstadoMuneco => 'activo' in a;

export const radio = (a: Actor): number =>
  esMonstruo(a) ? a.radio : REGLAS.mago.radio * ((a as Partial<EstadoMago>).escala ?? 1);
export const alto = (a: Actor): number =>
  esMonstruo(a) ? a.alto : REGLAS.mago.alto * ((a as Partial<EstadoMago>).escala ?? 1);

/** Zonas de golpe en planta: el cuerpo y, en los dragones, la cabeza. */
export function partes(a: Actor): { pos: Vec3; radio: number }[] {
  const cuerpo = { pos: a.pos, radio: radio(a) };
  return esMonstruo(a) && a.cabeza ? [cuerpo, a.cabeza] : [cuerpo];
}

/**
 * Distancia en planta a la parte más cercana, descontando lo que un cuerpo sobresale del de un mago:
 * para un mago normal es la distancia a su centro.
 */
export const lejania = (a: Actor, p: { x: number; z: number }): number =>
  Math.min(...partes(a).map((q) => Math.hypot(q.pos.x - p.x, q.pos.z - p.z) - (q.radio - REGLAS.mago.radio)));

/** Primera t en la que una esfera de radio `r` que va de `a` a `b` toca al actor, o null. */
export function corteActor(a: Vec3, b: Vec3, r: number, actor: Actor, rVertical = r): number | null {
  const cuerpo = corteCilindro(a, b, r, actor.pos, radio(actor), alto(actor), rVertical);
  if (!esMonstruo(actor) || !actor.cabeza) return cuerpo;
  const cabeza = corteEsfera(a, b, r, actor.cabeza.pos, actor.cabeza.radio);
  return cuerpo === null ? cabeza : cabeza === null ? cuerpo : Math.min(cuerpo, cabeza);
}

/** Jefes y monstruos: ni burbuja ni elevación, y el empuje muy reducido. */
export const pesado = (a: Actor): boolean => esMonstruo(a) || ('jefe' in a && a.jefe);

/** Los `fijos` con las mejoras de quien lanza. */
export function fijosDelDueno(m: Mundo, dueno: string, hechizo: Hechizo): Record<string, number> {
  const mago = magoDe(m, dueno);
  return mago ? fijosDe(hechizo, mago.estado.equipo) : hechizo.fijos;
}

/** Lo que frena a un muñeco: el hielo manda sobre la ralentización normal. */
export function freno(m: Mundo, a: Actor): number {
  if (m.hielo.has(a.id)) return 1 - hechizoPorId('deslizamiento-de-marea')!.fijos.ralentizacion;
  return a.estados.ralentizado > 0 ? 1 - REGLAS.mago.ralentizacion : 1;
}

/** A quién puede alcanzar un ataque de `dueno`: nunca a sí mismo ni a su bando. */
export function rivales(m: Mundo, dueno: string): Actor[] {
  const mio = bando(dueno);
  return actores(m).filter((a) => bando(a.id) !== mio && a.reaparece === 0);
}

export interface Golpe {
  /** Id de quien hace el daño. */
  de: string;
  /** Punto del que llega, si es algo que la Égida puede parar. */
  desde?: Vec3;
  /** false en el daño por segundo: no revienta burbujas. */
  golpe?: boolean;
}

/** Devuelve false si la Égida paró el golpe entero (o no había a quién golpear). */
export function danar(
  m: Mundo, objetivo: Actor, cantidad: number, hechizo: HechizoId, { de, desde, golpe = true }: Golpe,
): boolean {
  if (objetivo.reaparece > 0 || cantidad <= 0 || m.estado.resultado !== 'en-curso') return false;
  // En un duelo quien cae sigue en pie hasta el final del paso: así dos golpes a la vez tumban a los dos.
  if (m.duelo && objetivo.pv <= 0) return false;
  const mago = magoDe(m, objetivo.id);
  // Lo pare el escudo o no, cualquier golpe al mago retrasa la cura de la Égida viva.
  if (mago) mago.ultimoGolpe = m.estado.tiempo;
  const { elemento } = hechizoPorId(hechizo)!;
  const marca = elemento === 'fuego' && hechizo !== 'marca-de-combustion' && objetivo.estados.marcado > 0;
  const moja = elemento === 'fuego' && golpe && objetivo.estados.mojado > 0;
  // No consume el Mojado: solo el Fuego lo seca.
  const empapado = elemento === 'agua' && golpe && objetivo.estados.mojado > 0;
  const revienta = golpe && hechizo !== 'prision-de-burbuja' && objetivo.estados.atrapado > 0;
  if (marca) {
    const quien = m.marcas.get(objetivo.id)?.de ?? de;
    cantidad += fijosDelDueno(m, quien, hechizoPorId('marca-de-combustion')!).danoMarca;
  }
  if (moja) cantidad *= 1 - REGLAS.mojado.reduccionFuego;
  if (empapado) cantidad *= 1 + REGLAS.mojado.aumentoAgua;
  if (revienta) {
    const quien = m.burbujas.get(objetivo.id) ?? de;
    cantidad += fijosDelDueno(m, quien, hechizoPorId('prision-de-burbuja')!).danoReventon;
  }
  cantidad *= m.multiplicadores.get(de) ?? 1;
  if (mago?.gancho?.recibe) cantidad = mago.gancho.recibe(cantidad);
  const pos = altura(objetivo, alto(objetivo));
  if (desde && 'escudo' in objetivo && objetivo.escudo) {
    cantidad = escudar(m, objetivo, cantidad, hechizo, desde, pos);
    if (cantidad <= 1e-9) return false;
  }
  if (marca) objetivo.estados.marcado = 0;
  if (moja) objetivo.estados.mojado = 0;
  if (revienta) objetivo.estados.atrapado = 0;
  if ('armadura' in objetivo && objetivo.armadura > 0) {
    const absorbido = Math.min(objetivo.armadura, cantidad);
    objetivo.armadura -= absorbido;
    cantidad -= absorbido;
    if (cantidad <= 1e-9) {
      m.eventos.push({ tipo: 'bloqueado', hechizo, por: 'armado-de-arcilla', pos });
      return true;
    }
  }
  cantidad = Math.min(cantidad, objetivo.pv);
  objetivo.pv -= cantidad;
  m.eventos.push({
    tipo: 'dano', objetivo: objetivo.id, cantidad, pvRestante: objetivo.pv, pvMax: objetivo.pvMax,
    hechizo, elemento, pos, ...(de && { autor: de }),
  });
  if (objetivo.pv <= 1e-9) {
    objetivo.pv = 0;
    if (!m.duelo) objetivo.reaparece = m.coliseo ? Infinity : REGLAS.reaparicion;
    m.eventos.push({ tipo: 'muerte', objetivo: objetivo.id, pos });
  }
  return true;
}

/** Égida: cubre 120° por delante. Devuelve el daño que la pasa. */
function escudar(m: Mundo, j: EstadoMago, cantidad: number, hechizo: HechizoId, desde: Vec3, pos: Vec3): number {
  const escudo = j.escudo!;
  const { fijos } = hechizoPorId(escudo.hechizo)!;
  const hacia = vec(desde.x - j.pos.x, 0, desde.z - j.pos.z);
  if (punto(normaliza(hacia), frente(j.yaw)) < Math.cos(fijos.angulo / 2)) return cantidad;
  const absorbido = Math.min(escudo.pe, cantidad * fijos.absorbe);
  escudo.pe -= absorbido;
  cantidad -= absorbido;
  if (cantidad <= 1e-9) m.eventos.push({ tipo: 'bloqueado', hechizo, por: escudo.hechizo, pos });
  if (escudo.pe <= 1e-9) romperEscudo(m, j, pos);
  return cantidad;
}

function romperEscudo(m: Mundo, j: EstadoMago, pos: Vec3): void {
  const hechizo = hechizoPorId(j.escudo!.hechizo)!;
  j.escudo = null;
  const { recarga } = calcularStats(hechizo, j.equipo);
  j.recargas[hechizo.id] = { restante: recarga, total: recarga };
  m.eventos.push({ tipo: 'escudoRoto', objetivo: j.id, hechizo: hechizo.id, pos });
}

/** Manda por los aires hasta `metros`. */
export function lanzarArriba(m: Mundo, objetivo: Actor, metros: number): void {
  if (objetivo.reaparece > 0 || pesado(objetivo)) return;
  const vy = Math.sqrt(2 * REGLAS.mago.gravedad * metros);
  if (esMuneco(objetivo)) m.vertical.set(objetivo.id, vy);
  else {
    objetivo.vel.y = vy;
    objetivo.enSuelo = false;
  }
}

export function mojar(objetivo: Actor, segundos: number): void {
  if (segundos <= 0 || objetivo.reaparece > 0) return;
  objetivo.estados.mojado = segundos;
  objetivo.estados.marcado = 0;
}

export function empujar(m: Mundo, objetivo: Actor, dir: Vec3, metros: number): void {
  if (objetivo.reaparece > 0 || metros <= 0) return;
  if (m.estado.estructuras.some((e) => e.dueno === objetivo.id && e.hechizo === 'cupula-de-terra')) return;
  const mago = magoDe(m, objetivo.id);
  if (mago?.vacio) {
    const { ventanaSalto } = fijosDelDueno(m, objetivo.id, hechizoPorId('vacio-de-impacto')!);
    mago.vacio.estado.restante = 0;
    mago.vacio = null;
    mago.saltoExtra = ventanaSalto;
    return;
  }
  if (pesado(objetivo)) metros *= REGLAS.jefe.empuje;
  const v = metros / REGLAS.duracionEmpuje;
  m.empujes.set(objetivo.id, { x: dir.x * v, z: dir.z * v, restante: REGLAS.duracionEmpuje });
}

export function romperEstructura(m: Mundo, e: EstadoEstructura): void {
  const lista = m.estado.estructuras;
  const i = lista.indexOf(e);
  if (i < 0) return;
  lista.splice(i, 1);
  m.estructuras.delete(e.id);
  m.eventos.push({ tipo: 'estructuraRota', id: e.id, hechizo: e.hechizo, pos: { ...e.pos } });
}

/** Añade la estructura; solo puede haber una activa por hechizo y mago. */
export function ponerEstructura(m: Mundo, e: EstadoEstructura, datos: DatosEstructura): void {
  for (const vieja of [...m.estado.estructuras]) {
    if (vieja.dueno === e.dueno && vieja.hechizo === e.hechizo) romperEstructura(m, vieja);
  }
  m.estado.estructuras.push(e);
  m.estructuras.set(e.id, datos);
}

export function danarEstructura(m: Mundo, e: EstadoEstructura, cantidad: number): void {
  e.pe -= cantidad;
  if (e.pe <= 1e-9) romperEstructura(m, e);
}

export function ponerZona(
  m: Mundo,
  datos: Pick<EstadoZona, 'hechizo' | 'dueno' | 'pos' | 'forma' | 'total'> & Partial<EstadoZona>,
  logica: Omit<Zona, 'estado'> = {},
): Zona {
  const zona: Zona = {
    estado: {
      id: m.siguienteId++, yaw: 0, radio: 0, largo: 0, ancho: 0, fase: 'activa', restante: datos.total,
      ...datos,
    },
    ...logica,
  };
  m.zonas.push(zona);
  m.estado.zonas.push(zona.estado);
  return zona;
}
