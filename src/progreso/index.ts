// Partida del modo Coliseo (docs/plan/COLISEO.md §2, §4 y §5). Sin DOM: la interfaz llama y guarda.
import type {
  Equipo, HechizoId, LineaMejora, Mejoras, PersonajeId,
} from '../contratos';
import { BACULOS } from '../datos/baculos';
import { MODOS, curaDe, type ModoColiseo } from '../datos/coliseo';
import { BASICOS, HECHIZOS, REGLAS, hechizoPorId } from '../datos/hechizos';
import { PERSONAJES } from '../datos/personajes';
import { PRENDAS } from '../datos/prendas';
import { lineasDe } from '../stats';
import { equipoInicial, validar } from '../ui/equipo';

export const RONDAS_TOTALES = 10;
export const FASES = 3;
export const NIVEL_MAXIMO = 3;
const CON_JEFE = [3, 5, 7, 9, 10];
/** Sellos gastados al llegar a cada nivel: 1 + 1 + 2. */
const COSTE_ACUMULADO = [0, 1, 2, 4];

const INICIALES: HechizoId[] = ['estaca-de-roca', 'muro-de-terra', 'dash', 'chorro-a-presion'];

export interface Recompensa {
  /** La ronda que se acaba de ganar. */
  ronda: number;
  hechizos: HechizoId[];
  prenda: string | null;
  /** Solo tras un jefe: báculo, ataque básico o égida. */
  extra: string | null;
  sellos: number;
}

export interface Desbloqueados {
  hechizos: HechizoId[];
  prendas: string[];
  baculos: string[];
  /** Ataques básicos y égidas. */
  basicos: HechizoId[];
}

export interface Partida {
  version: 1;
  semilla: number;
  /** La dificultad, fija hasta empezar de nuevo. */
  modo: ModoColiseo;
  /** Caídas en la ronda actual: de ellas sale la ayuda. */
  caidasRonda: number;
  /** Hardcore tras morir: la partida ya no existe y no se puede volver a guardar. */
  perdida?: boolean;
  /** Fase que se está combatiendo en Hardcore (0: ninguna). Si se carga así, es una muerte. */
  enCombate: number;
  /** Sube con cada guardado: una pestaña atrasada no puede pisar lo que hizo otra. */
  rev: number;
  /** Otra pestaña ha cambiado o borrado lo guardado: esta ya no escribe. */
  atrasada?: boolean;
  ronda: number;
  fase: number;
  /** PV con los que empieza la fase actual. */
  pv: number;
  equipo: Equipo;
  desbloqueados: Desbloqueados;
  /** Lo último que tocó; lo que trae va marcado como nuevo. */
  ultima: Recompensa | null;
  /** True mientras no se haya visto la pantalla de recompensas. */
  porVer: boolean;
  caidas: number;
  /** Segundos de combate acumulados. */
  tiempo: number;
  terminada: boolean;
}

export function nuevaPartida(personaje: PersonajeId, semilla: number, modo: ModoColiseo = 'medio'): Partida {
  const equipo = equipoInicial();
  equipo.personaje = personaje;
  equipo.inventarios[0] = [...INICIALES] as Equipo['inventarios'][0];
  return {
    version: 1,
    semilla: semilla >>> 0,
    modo,
    caidasRonda: 0,
    enCombate: 0,
    rev: 0,
    ronda: 1,
    fase: 1,
    pv: REGLAS.pvMax,
    equipo,
    desbloqueados: {
      hechizos: [...INICIALES],
      prendas: ['sombrero-liso', 'ropaje-liso', 'botas-lisas'],
      baculos: [BACULOS[0].id],
      basicos: ['dardo-arcano', 'egida-arcana'],
    },
    ultima: null,
    porVer: false,
    caidas: 0,
    tiempo: 0,
    terminada: false,
  };
}

/** mulberry32: el mismo sorteo para la misma semilla y ronda, se recargue lo que se recargue. */
function generador(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const elegir = <T>(azar: () => number, lista: T[]): T | undefined => lista[Math.floor(azar() * lista.length)];

export const sellosDeRonda = (ronda: number): number => (CON_JEFE.includes(ronda) ? 3 : 2);

/** Lo que toca al ganar `ronda`, sin repetir nada de lo ya desbloqueado. */
export function sortear(semilla: number, ronda: number, tiene: Desbloqueados): Recompensa {
  const azar = generador(semilla + Math.imul(ronda, 0x9e3779b1));
  const libres = HECHIZOS.filter((x) => !tiene.hechizos.includes(x.id));
  const hechizos: HechizoId[] = [];
  const sacar = (lista: typeof libres) => {
    const elegido = elegir(azar, lista.filter((x) => !hechizos.includes(x.id)));
    if (elegido) hechizos.push(elegido.id);
  };
  sacar(libres);
  sacar(libres);
  // Garantías: el azar no puede dejar un equipo injugable.
  const cambiarUno = (categoria: string) => {
    const candidatos = libres.filter((x) => x.categoria === categoria && !hechizos.includes(x.id));
    const nuevo = elegir(azar, candidatos);
    if (nuevo) hechizos[hechizos.length - 1] = nuevo.id;
  };
  const categorias = new Set([...tiene.hechizos, ...hechizos].map((id) => hechizoPorId(id)?.categoria));
  for (const categoria of ['defensiva', 'ofensiva', 'movimiento'] as const) {
    if (!categorias.has(categoria)) cambiarUno(categoria);
  }
  if (ronda <= 4 && !hechizos.some((id) => hechizoPorId(id)!.categoria === 'ofensiva')) cambiarUno('ofensiva');

  const prenda = elegir(azar, PRENDAS.filter((x) => x.elemento !== null && !tiene.prendas.includes(x.id)))?.id ?? null;
  const conExtra = CON_JEFE.includes(ronda) && ronda < RONDAS_TOTALES;
  const extra = conExtra
    ? elegir(azar, [
      ...BACULOS.map((x) => x.id).filter((id) => !tiene.baculos.includes(id)),
      ...BASICOS.map((x) => x.id).filter((id) => !tiene.basicos.includes(id)),
    ]) ?? null
    : null;
  return { ronda, hechizos, prenda, extra, sellos: sellosDeRonda(ronda) };
}

/** Cada hechizo ganado va al primer hueco libre, para que nadie pelee solo con lo inicial por despiste. */
function equipar(equipo: Equipo, ids: HechizoId[]): void {
  for (const id of ids) {
    const inventario = equipo.inventarios.find((i) => i.includes(null));
    if (inventario) inventario[inventario.indexOf(null)] = id;
  }
}

function desbloquear(partida: Partida, r: Recompensa): void {
  const d = partida.desbloqueados;
  d.hechizos.push(...r.hechizos);
  if (r.prenda) d.prendas.push(r.prenda);
  if (r.extra) (BACULOS.some((b) => b.id === r.extra) ? d.baculos : d.basicos).push(r.extra);
}

/** Ids recién conseguidos, para la marca «Nuevo» de la preparación. */
export function nuevos(partida: Partida): Set<string> {
  const r = partida.ultima;
  return new Set(r ? [...r.hechizos, r.prenda, r.extra].filter((x): x is string => x !== null) : []);
}

export type FinDeFase = 'fase' | 'ronda' | 'final';

/** La fase se ha ganado. `pvRestante` es lo que le quedaba al jugador; `segundos`, lo que duró. */
export function ganarFase(partida: Partida, pvRestante: number, segundos: number): FinDeFase {
  if (partida.terminada) return 'final';
  partida.tiempo += Math.max(0, segundos);
  partida.enCombate = 0;
  if (partida.fase < FASES) {
    partida.fase++;
    partida.pv = Math.min(REGLAS.pvMax, Math.max(1, pvRestante) + curaDe(partida.ronda));
    return 'fase';
  }
  partida.pv = REGLAS.pvMax;
  partida.caidasRonda = 0;
  if (partida.ronda >= RONDAS_TOTALES) {
    partida.terminada = true;
    return 'final';
  }
  partida.ultima = sortear(partida.semilla, partida.ronda, partida.desbloqueados);
  partida.porVer = true;
  desbloquear(partida, partida.ultima);
  equipar(partida.equipo, partida.ultima.hechizos);
  partida.ronda++;
  partida.fase = 1;
  return 'ronda';
}

/**
 * El jugador ha caído, y queda guardado en el acto. Vuelve a la fase 1 de la ronda sin perder nada,
 * salvo en Hardcore: ahí la partida se borra. Devuelve true si se ha borrado.
 */
export function caer(partida: Partida, segundos: number, almacen = delNavegador()): boolean {
  if (!vigente(partida, almacen)) {
    partida.atrasada = true;
    return false;
  }
  partida.enCombate = 0;
  partida.tiempo += Math.max(0, segundos);
  partida.caidas++;
  partida.caidasRonda++;
  volverAEmpezarRonda(partida);
  if (MODOS[partida.modo].reinicia) {
    partida.perdida = true;
    borrarPartida(almacen);
    return true;
  }
  guardarPartida(partida, almacen);
  return false;
}

export function volverAEmpezarRonda(partida: Partida): void {
  partida.fase = 1;
  partida.pv = REGLAS.pvMax;
}

// ───── Mejoras ─────

export const sellosGanados = (partida: Partida): number => {
  const ganadas = partida.terminada ? RONDAS_TOTALES : partida.ronda - 1;
  let total = 0;
  for (let ronda = 1; ronda <= ganadas; ronda++) total += sellosDeRonda(ronda);
  return total;
};

export const sellosGastados = (mejoras: Mejoras = {}): number =>
  Object.values(mejoras).reduce(
    (total, lineas) => total + Object.values(lineas).reduce<number>((s, n) => s + COSTE_ACUMULADO[n ?? 0], 0), 0);

export const sellosLibres = (partida: Partida): number =>
  sellosGanados(partida) - sellosGastados(partida.equipo.mejoras);

export const nivelDe = (partida: Partida, id: HechizoId, linea: LineaMejora): number =>
  partida.equipo.mejoras?.[id]?.[linea] ?? 0;

/** Sellos que cuesta el siguiente nivel, o null si ya está al máximo. */
export function costeDeSubir(partida: Partida, id: HechizoId, linea: LineaMejora): number | null {
  const nivel = nivelDe(partida, id, linea);
  return nivel >= NIVEL_MAXIMO ? null : COSTE_ACUMULADO[nivel + 1] - COSTE_ACUMULADO[nivel];
}

const tieneHechizo = (partida: Partida, id: HechizoId) =>
  partida.desbloqueados.hechizos.includes(id) || partida.desbloqueados.basicos.includes(id);

/** Sube (+1) o devuelve (−1) un nivel. Devolver es gratis. False si no se puede. */
export function mejorar(partida: Partida, id: HechizoId, linea: LineaMejora, sentido: 1 | -1): boolean {
  const hechizo = hechizoPorId(id);
  if (!hechizo || !tieneHechizo(partida, id) || !lineasDe(hechizo).includes(linea)) return false;
  const nivel = nivelDe(partida, id, linea);
  if (sentido === 1) {
    const coste = costeDeSubir(partida, id, linea);
    if (coste === null || coste > sellosLibres(partida)) return false;
  } else if (nivel === 0) return false;
  const mejoras = (partida.equipo.mejoras ??= {});
  (mejoras[id] ??= {})[linea] = (nivel + sentido) as 0 | 1 | 2 | 3;
  return true;
}

// ───── Guardado ─────

const objeto = (x: unknown): Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
const entero = (x: unknown, minimo: number, maximo: number, defecto: number): number =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(maximo, Math.max(minimo, Math.trunc(x))) : defecto;
/** Los ids guardados que sigan existiendo, sin repetir, más los que siempre se tienen. */
const ids = (x: unknown, validos: string[], fijos: string[]): string[] => {
  const guardados = Array.isArray(x) ? x.filter((i): i is string => validos.includes(i as string)) : [];
  return [...new Set([...fijos, ...guardados])];
};

/** Reconstruye una partida a partir de lo guardado. Null si no hay nada aprovechable. */
export function validarPartida(datos: unknown): Partida | null {
  const d = objeto(datos);
  if (d.version !== 1 || typeof d.semilla !== 'number') return null;
  const partida = nuevaPartida(PERSONAJES[0].id, d.semilla);
  const inicio = partida.desbloqueados;
  const tiene = objeto(d.desbloqueados);
  partida.desbloqueados = {
    hechizos: ids(tiene.hechizos, HECHIZOS.map((x) => x.id), inicio.hechizos),
    prendas: ids(tiene.prendas, PRENDAS.map((x) => x.id), inicio.prendas),
    baculos: ids(tiene.baculos, BACULOS.map((x) => x.id), inicio.baculos),
    basicos: ids(tiene.basicos, BASICOS.map((x) => x.id), inicio.basicos),
  };
  partida.ronda = entero(d.ronda, 1, RONDAS_TOTALES, 1);
  partida.caidas = entero(d.caidas, 0, 1e6, 0);
  // Lo guardado antes de haber dificultades es Medio.
  partida.modo = typeof d.modo === 'string' && d.modo in MODOS ? (d.modo as ModoColiseo) : 'medio';
  partida.caidasRonda = entero(d.caidasRonda, 0, 1e6, 0);
  partida.enCombate = entero(d.enCombate, 0, FASES, 0);
  // En Hardcore salir entre fases ni cura ni castiga: se sigue con la fase y la vida que había.
  if (MODOS[partida.modo].reinicia) {
    partida.fase = entero(d.fase, 1, FASES, 1);
    // También en la fase 1: se puede salir de un combate sin gráficos, y eso no cura.
    if (typeof d.pv === 'number' && d.pv > 0) partida.pv = Math.min(REGLAS.pvMax, d.pv);
  }
  partida.rev = entero(d.rev, 1, 1e12, 1);
  partida.tiempo = typeof d.tiempo === 'number' && Number.isFinite(d.tiempo) ? Math.max(0, d.tiempo) : 0;
  partida.terminada = d.terminada === true;

  const libre = partida.desbloqueados;
  const equipo = validar(d.equipo, new Set(libre.hechizos));
  const base = partida.equipo;
  for (const ranura of ['sombrero', 'ropaje', 'botas'] as const) {
    if (!libre.prendas.includes(equipo[ranura])) equipo[ranura] = base[ranura];
  }
  if (!libre.baculos.includes(equipo.baculo)) equipo.baculo = base.baculo;
  if (!libre.basicos.includes(equipo.ataqueBasico)) equipo.ataqueBasico = base.ataqueBasico;
  if (!libre.basicos.includes(equipo.escudoBasico)) equipo.escudoBasico = base.escudoBasico;
  partida.equipo = equipo;

  const u = objeto(d.ultima);
  if (Array.isArray(u.hechizos)) {
    const ronda = entero(u.ronda, 1, RONDAS_TOTALES, 1);
    partida.ultima = {
      ronda,
      hechizos: ids(u.hechizos, libre.hechizos, []),
      prenda: libre.prendas.find((x) => x === u.prenda) ?? null,
      extra: [...libre.baculos, ...libre.basicos].find((x) => x === u.extra) ?? null,
      sellos: sellosDeRonda(ronda),
    };
    partida.porVer = d.porVer === true;
  }

  for (const [id, lineas] of Object.entries(objeto(objeto(d.equipo).mejoras))) {
    const hechizo = hechizoPorId(id);
    if (!hechizo || !tieneHechizo(partida, id)) continue;
    for (const linea of lineasDe(hechizo)) {
      const nivel = entero(objeto(lineas)[linea], 0, NIVEL_MAXIMO, 0);
      if (nivel) ((partida.equipo.mejoras ??= {})[id] ??= {})[linea] = nivel as 1 | 2 | 3;
    }
  }
  // Más gastado que ganado solo puede venir de datos tocados: se devuelve todo.
  if (sellosLibres(partida) < 0) delete partida.equipo.mejoras;
  return partida;
}

const CLAVE = 'coliseo-del-sello.coliseo.v1';
export type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const delNavegador = (): Almacen | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
};

/** La partida guardada, en la fase 1 de su ronda (en Hardcore, donde iba). Null si no hay. */
export function cargarPartida(almacen = delNavegador()): Partida | null {
  try {
    const guardado = almacen?.getItem(CLAVE);
    return guardado ? validarPartida(JSON.parse(guardado)) : null;
  } catch {
    return null;
  }
}

/** Si lo guardado sigue siendo lo que esta pestaña dejó (o cargó). */
export function vigente(partida: Partida, almacen = delNavegador()): boolean {
  let texto: string | null;
  try {
    if (!almacen) return true;
    texto = almacen.getItem(CLAVE);
  } catch {
    return true;
  }
  if (texto === null) return partida.rev === 0;
  try {
    const d = objeto(JSON.parse(texto));
    return d.semilla === partida.semilla && entero(d.rev, 1, 1e12, 1) === partida.rev;
  } catch {
    return partida.rev === 0;
  }
}

/** Devuelve false si no se ha escrito porque la partida ya no es de esta pestaña. */
export function guardarPartida(partida: Partida, almacen = delNavegador()): boolean {
  if (partida.perdida || partida.atrasada) return false;
  if (!vigente(partida, almacen)) {
    partida.atrasada = true;
    return false;
  }
  partida.rev++;
  try {
    almacen?.setItem(CLAVE, JSON.stringify(partida));
  } catch {
    // Sin almacenamiento: se juega igual, sin recordar la partida.
    partida.rev--;
  }
  return true;
}

/** Al empezar cada combate. En Hardcore deja escrito que se está dentro. */
export function entrarEnCombate(partida: Partida, almacen = delNavegador()): boolean {
  partida.enCombate = MODOS[partida.modo].reinicia ? partida.fase : 0;
  return guardarPartida(partida, almacen);
}

/**
 * Hardcore: lo que se quedó «en combate» (pestaña cerrada o recargada) es una muerte.
 * La borra y dice dónde fue; null si no había nada que cobrar.
 */
export function cobrarAbandono(almacen = delNavegador()): { partida: Partida; fase: number } | null {
  const partida = cargarPartida(almacen);
  if (!partida?.enCombate || !MODOS[partida.modo].reinicia) return null;
  const fase = partida.enCombate;
  caer(partida, 0, almacen);
  return { partida, fase };
}

export function borrarPartida(almacen = delNavegador()): void {
  try {
    almacen?.removeItem(CLAVE);
  } catch {
    // Nada que borrar.
  }
}
