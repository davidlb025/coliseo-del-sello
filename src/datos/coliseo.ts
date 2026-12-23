// Modo Coliseo (docs/plan/COLISEO.md): rondas, niveles de IA y equipos de los enemigos.
// Todas las cifras de partida viven aquí.
import type {
  Combate, Dificultad, Elemento, Equipo, FichaEnemigo, HechizoId, Inventario, Mejoras, MonstruoId, PersonajeId,
  EstadoMundo, RangoMago,
} from '../contratos';
import { REGLAS } from './hechizos';

const ARCHIMAGO = 'Archimago del Sello';

const grados = (g: number) => (g * Math.PI) / 180;

type Nivel = Dificultad['nivel'];

const nivel = (
  n: Nivel, reaccion: number, error: number, anticipa: number, esquiva: number, defiende: number, espera: number,
): Dificultad => ({ nivel: n, reaccion, errorPunteria: grados(error), anticipa, esquiva, defiende, espera });

export const DIFICULTADES: Record<Nivel, Dificultad> = {
  1: nivel(1, 0.7, 9, 0, 0.1, 0.1, 2.5),
  2: nivel(2, 0.55, 6, 0.25, 0.25, 0.3, 1.8),
  3: nivel(3, 0.42, 4, 0.5, 0.45, 0.5, 1.2),
  4: nivel(4, 0.32, 2.5, 0.75, 0.6, 0.7, 0.8),
  5: nivel(5, 0.25, 1.5, 0.9, 0.75, 0.85, 0.5),
};

type Rango = RangoMago;
/** `null`: el elemento lo decide la semilla. */
type Elementos = Elemento | null;

interface Mago { tipo: 'mago'; nombre: string; rango: Rango; elementos: Elementos[]; pv: number }
interface Jefe { tipo: 'jefe'; jefe: 'archimaga-de-las-mareas' | 'archimago-del-sello'; nombre: string; pv: number }
interface Monstruo { tipo: 'monstruo'; monstruo: MonstruoId; nombre: string; pv: number }
export type Plantilla = Mago | Jefe | Monstruo;

export interface Ronda {
  fases: [Plantilla[], Plantilla[], Plantilla[]];
  ia: Nivel;
  /** La del mago jefe, que va aparte. */
  iaJefe?: Nivel;
  /** Su pausa, si no es la de los demás. */
  esperaJefe?: number;
  /** Multiplica el daño de los enemigos. Nunca baja de una ronda a la siguiente ni de 0,7 (§13 B). */
  dano: number;
  /** Pausa de los magos entre ataques, en segundos: con ella se ajusta la dificultad. */
  espera: number;
  /** Cuántos magos de un grupo atacan a la vez; los demás se mueven y se cubren. */
  aLaVez: number;
  /** Multiplica el descanso de los monstruos entre ataques. */
  ritmo: number;
  /** PV que recupera el jugador entre las fases de esta ronda. */
  cura: number;
}

/** Lo que la IA lee además de la dificultad del contrato. */
export type DificultadColiseo = Dificultad & { aLaVez?: number; impaciencia?: number };

/** A partir de estos segundos de combate el Archimago se impacienta: cada vez pausa y se cubre menos. */
export const IMPACIENCIA = 90;
/** Si aún sigue en pie, el Sello se resquebraja y el Archimago recibe cada vez más daño. */
export const SELLO_ROTO = IMPACIENCIA + 40;

/** La señal para el cartel y el dibujo; fuera del combate contra el Archimago, siempre «entero». */
export function selloDe(estado: EstadoMundo): 'entero' | 'impaciente' | 'roto' {
  const combate = estado.tiempo - REGLAS.esperaCombate;
  if (combate < IMPACIENCIA || !estado.magos.some((m) => m.jefe && m.nombre === ARCHIMAGO && m.pv > 0)) return 'entero';
  return combate < SELLO_ROTO ? 'impaciente' : 'roto';
}

const NOMBRE_ELEMENTO: Record<Elemento, string> = { fuego: 'Fuego', agua: 'Agua', aire: 'Aire', tierra: 'Tierra' };
const TITULO: Record<Rango, string> = { aprendiz: 'Aprendiz', adepto: 'Adepto', mago: 'Mago', maestro: 'Maestro' };

function mago(rango: Rango, pv: number, ...elementos: Elementos[]): Mago {
  const lista = elementos.length ? elementos : [null];
  const [primero] = lista;
  const nombre = lista.length > 1
    ? `${TITULO[rango]} de ${lista.length === 2 ? 'dos' : 'tres'} elementos`
    : primero ? `${TITULO[rango]} de ${NOMBRE_ELEMENTO[primero]}` : TITULO[rango];
  return { tipo: 'mago', nombre, rango, elementos: lista, pv };
}
const varios = (n: number, m: Mago): Mago[] => Array.from({ length: n }, () => m);
const monstruo = (id: MonstruoId, nombre: string, pv: number): Monstruo => ({ tipo: 'monstruo', monstruo: id, nombre, pv });

export const RONDAS: Ronda[] = [
  { ia: 1, dano: 0.7, espera: 1, aLaVez: 1, ritmo: 1, cura: 75, fases: [
    [mago('aprendiz', 75)], [mago('aprendiz', 75)], varios(2, mago('aprendiz', 50)),
  ] },
  { ia: 1, dano: 0.7, espera: 1.2, aLaVez: 1, ritmo: 1, cura: 75, fases: [
    [mago('adepto', 110, 'fuego')], [mago('adepto', 110, 'agua')],
    [mago('adepto', 70, 'tierra'), mago('adepto', 70, 'aire')],
  ] },
  { ia: 2, dano: 0.7, espera: 0.4, aLaVez: 2, ritmo: 0.35, cura: 55, fases: [
    [mago('adepto', 95, 'tierra')], varios(2, mago('adepto', 65)),
    [monstruo('golem-coloso', 'Gólem coloso', 850)],
  ] },
  { ia: 2, dano: 0.7, espera: 0.65, aLaVez: 3, ritmo: 1, cura: 30, fases: [
    [mago('adepto', 115, 'aire')], [mago('adepto', 80, 'fuego'), mago('adepto', 80, 'tierra')],
    varios(3, mago('aprendiz', 50)),
  ] },
  { ia: 3, dano: 0.7, espera: 2.7, aLaVez: 1, ritmo: 1.55, cura: 90, fases: [
    [mago('mago', 110, 'fuego')], varios(2, mago('mago', 80, 'fuego')),
    [monstruo('dragon-de-brasas', 'Dragón de brasas', 1320)],
  ] },
  { ia: 3, dano: 0.7, espera: 1.15, aLaVez: 3, ritmo: 1, cura: 100, fases: [
    [mago('adepto', 80, 'agua'), mago('adepto', 80, 'aire')], [mago('mago', 175, null, null)],
    varios(3, mago('adepto', 65)),
  ] },
  { ia: 3, iaJefe: 4, dano: 0.7, espera: 5.75, esperaJefe: 4.5, aLaVez: 1, ritmo: 1, cura: 150, fases: [
    [mago('mago', 130, 'agua')], [mago('mago', 80, 'agua'), mago('mago', 80, 'tierra')],
    [{ tipo: 'jefe', jefe: 'archimaga-de-las-mareas', nombre: 'Archimaga de las mareas', pv: 400 }],
  ] },
  { ia: 4, dano: 0.7, espera: 4.75, aLaVez: 1, ritmo: 1, cura: 150, fases: [
    varios(2, mago('maestro', 95)), varios(3, mago('mago', 60)), [mago('maestro', 140, null, null, null)],
  ] },
  { ia: 4, dano: 0.7, espera: 5.06, aLaVez: 1, ritmo: 2.7, cura: 150, fases: [
    [mago('maestro', 140, 'aire')], [mago('maestro', 95, 'aire'), mago('maestro', 95, 'fuego')],
    [monstruo('dragon-de-tormenta', 'Dragón de tormenta', 1685)],
  ] },
  { ia: 4, iaJefe: 5, dano: 0.7, espera: 7.4, aLaVez: 1, ritmo: 1, cura: 150, fases: [
    varios(2, mago('maestro', 95)), varios(3, mago('maestro', 70)),
    [{ tipo: 'jefe', jefe: 'archimago-del-sello', nombre: ARCHIMAGO, pv: 600 }],
  ] },
];

/** PV que se recuperan entre las fases de una ronda. */
export function curaDe(ronda: number): number {
  return RONDAS[ronda - 1].cura;
}

// ───── Dificultad a elegir (COLISEO.md §12) ─────

export type ModoColiseo = 'facil' | 'medio' | 'dificil' | 'hardcore';

export interface ReglasModo {
  nombre: string;
  /** Lo que lee el jugador al elegir. */
  texto: string;
  /** Multiplican el daño y la vida de los enemigos. */
  dano: number;
  vida: number;
  /** Niveles de IA que se suman (0 o menos). */
  ia: number;
  /** Daño que se quita a los enemigos por cada caída en la ronda, y su tope (en tantos por uno). */
  ayuda: number;
  ayudaMax: number;
  /** Morir borra la partida entera. */
  reinicia: boolean;
}

export const MODOS: Record<ModoColiseo, ReglasModo> = {
  facil: {
    nombre: 'Fácil', texto: 'Rivales más blandos y torpes. Cada caída en una ronda la suaviza.',
    dano: 0.65, vida: 0.8, ia: -1, ayuda: 0.055, ayudaMax: 0.33, reinicia: false,
  },
  medio: {
    nombre: 'Medio', texto: 'El reto pensado. Si caes en una ronda, los rivales pegan un poco menos.',
    dano: 1, vida: 1, ia: 0, ayuda: 0.05, ayudaMax: 0.25, reinicia: false,
  },
  dificil: {
    nombre: 'Difícil', texto: 'Sin ayudas. Si caes, repites la ronda desde su primera fase.',
    dano: 1, vida: 1, ia: 0, ayuda: 0, ayudaMax: 0, reinicia: false,
  },
  hardcore: {
    nombre: 'Hardcore', texto: 'Una sola vida: si mueres, lo pierdes todo y vuelves a la ronda 1.',
    dano: 1, vida: 1, ia: 0, ayuda: 0, ayudaMax: 0, reinicia: true,
  },
};

/** Cuánto menos daño hacen los enemigos (de 0 a 1) tras `caidasRonda` caídas en la ronda actual. */
export function ayudaDe(modo: ModoColiseo, caidasRonda: number): number {
  const { ayuda, ayudaMax } = MODOS[modo];
  return Math.round(Math.min(ayudaMax, ayuda * Math.max(0, caidasRonda)) * 1000) / 1000;
}

/** Cuántos de los magos que podrían llevar el Gólem invocado lo llevan: en sus manos castiga mucho. */
const CON_GOLEM = 0.25;

// ───── Equipos ─────

interface Repertorio { ofensiva: HechizoId[]; defensiva: HechizoId[]; movimiento: HechizoId[] }

/** Por orden de sencillez: los rangos bajos solo eligen entre los primeros. */
export const REPERTORIOS: Record<Elemento, Repertorio> = {
  fuego: {
    ofensiva: ['rafaga-de-fuego', 'lanza-solar', 'lluvia-de-ascuas', 'marca-de-combustion', 'fenix', 'semilla-volcanica'],
    defensiva: ['cortina-ignea', 'anillo-de-brasas', 'fuego-fatuo'],
    movimiento: ['dash', 'carrera-de-ascuas', 'retroceso-igneo'],
  },
  agua: {
    ofensiva: ['chorro-a-presion', 'granizo', 'ola-rasante', 'prision-de-burbuja', 'latigo-de-marea'],
    defensiva: ['espejo-de-marea', 'cupula-de-agua', 'corriente-de-retorno'],
    movimiento: ['dash', 'deslizamiento-de-marea', 'surtidor'],
  },
  aire: {
    ofensiva: ['cuchilla-de-viento', 'agujas-de-cefiro', 'vendaval', 'rayo-de-tormenta', 'bumeran-de-viento', 'tornado'],
    defensiva: ['pantalla-de-viento', 'contraviento', 'vacio-de-impacto'],
    movimiento: ['dash', 'brinco-de-aire'],
  },
  tierra: {
    ofensiva: ['estaca-de-roca', 'metralla-de-guijarros', 'fractura-sismica', 'penasco-rodante'],
    defensiva: ['muro-de-terra', 'armado-de-arcilla', 'golem-de-piedra'],
    movimiento: ['dash'],
  },
};

/** Cuántos hechizos lleva cada rango y cuántos de la lista puede elegir. */
const RANGOS: Record<Rango, { of: number; def: number; mov: number; lista: number; prendas: number }> = {
  aprendiz: { of: 2, def: 0, mov: 0, lista: 2, prendas: 1 },
  adepto: { of: 2, def: 1, mov: 1, lista: 4, prendas: 2 },
  mago: { of: 4, def: 2, mov: 1, lista: 6, prendas: 3 },
  maestro: { of: 6, def: 3, mov: 1, lista: 6, prendas: 3 },
};

const ROPA: Record<Elemento, [string, string, string]> = {
  fuego: ['gorro-de-la-brasa', 'manto-del-horno', 'botas-de-tizon'],
  agua: ['capucha-de-espuma', 'jubon-de-las-esclusas', 'botas-de-ribera'],
  aire: ['sombrero-del-poniente', 'capa-del-cielo-abierto', 'botines-de-la-rafaga'],
  tierra: ['visera-de-basalto', 'tunica-del-pedernal', 'botas-de-cantera'],
};
const LISAS = ['sombrero-liso', 'ropaje-liso', 'botas-lisas'] as const;

export const BACULO_DE: Record<Elemento, string> = {
  fuego: 'corazon-de-obsidiana', agua: 'ojo-de-nacar', aire: 'aguja-de-vendaval', tierra: 'columna-de-ambar',
};

const PERSONAJES_ENEMIGOS: PersonajeId[] = ['castano', 'pelirroja', 'rizado', 'canoso'];
const ELEMENTOS: Elemento[] = ['fuego', 'agua', 'aire', 'tierra'];

/** Aleatorio reproducible en [0, 1). */
export function generador(semilla: number): () => number {
  let s = semilla | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sacar<T>(lista: T[], azar: () => number): T {
  return lista.splice(Math.floor(azar() * lista.length), 1)[0];
}

/** Elige `n` de los primeros `entre`; el primero de la lista (fiable y sencillo) entra siempre. */
function elegir(lista: HechizoId[], n: number, entre: number, azar: () => number): HechizoId[] {
  if (n <= 0) return [];
  const resto = lista.slice(1, Math.max(n, entre));
  const elegidos = [lista[0]];
  while (elegidos.length < n && resto.length) elegidos.push(sacar(resto, azar));
  return elegidos;
}

export function inventariosDe(ids: HechizoId[]): [Inventario, Inventario, Inventario] {
  const hueco = (i: number): HechizoId | null => ids[i] ?? null;
  const uno = (k: number): Inventario => [hueco(k), hueco(k + 1), hueco(k + 2), hueco(k + 3)];
  return [uno(0), uno(4), uno(8)];
}

/** Ropa, báculo y hechizos de un mago según su rango y sus elementos. */
export function equipoDe(rango: Rango, elementos: Elemento[], azar: () => number): Equipo {
  const r = RANGOS[rango];
  const n = elementos.length;
  // Los huecos se reparten entre los elementos; al menos un ataque de cada uno.
  const parte = (total: number, i: number) => Math.floor(total / n) + (i < total % n ? 1 : 0);
  const ofensivas: HechizoId[] = [];
  const defensivas: HechizoId[] = [];
  elementos.forEach((e, i) => {
    const lista = REPERTORIOS[e];
    ofensivas.push(...elegir(lista.ofensiva, Math.max(1, parte(r.of, i)), r.lista, azar));
    const defensas = elegir(lista.defensiva, parte(r.def, i), rango === 'adepto' ? 1 : r.lista, azar);
    defensivas.push(...defensas.filter((id) => id !== 'golem-de-piedra' || azar() < CON_GOLEM));
  });
  const movimiento: HechizoId[] = [];
  if (r.mov) {
    const lista = REPERTORIOS[elementos[0]].movimiento;
    movimiento.push(rango === 'adepto' ? 'dash' : lista[Math.floor(azar() * lista.length)]);
  }
  // Una prenda por elemento mientras queden ranuras; con uno solo, las que marque el rango.
  const prendas = [0, 1, 2].map((ranura) => (ranura < r.prendas ? ROPA[elementos[ranura % n]][ranura] : LISAS[ranura]));
  if (rango === 'aprendiz') {
    prendas[0] = LISAS[0];
    prendas[1] = ROPA[elementos[0]][1];
  }
  return {
    personaje: PERSONAJES_ENEMIGOS[Math.floor(azar() * PERSONAJES_ENEMIGOS.length)],
    sombrero: prendas[0], ropaje: prendas[1], botas: prendas[2],
    baculo: BACULO_DE[elementos[0]],
    inventarios: inventariosDe([...ofensivas, ...defensivas, ...movimiento]),
    escudoBasico: 'egida-arcana',
    ataqueBasico: 'dardo-arcano',
  };
}

/** La Archimaga: ocho hechizos de Agua mejorados. */
function archimaga(): Equipo {
  const ids = [
    'chorro-a-presion', 'granizo', 'ola-rasante', 'prision-de-burbuja',
    'latigo-de-marea', 'espejo-de-marea', 'cupula-de-agua', 'deslizamiento-de-marea',
  ];
  const mejoras: Mejoras = Object.fromEntries(ids.map((id) => [id, { dano: 1, recarga: 1 }]));
  return {
    personaje: 'pelirroja', sombrero: ROPA.agua[0], ropaje: ROPA.agua[1], botas: ROPA.agua[2], baculo: BACULO_DE.agua,
    inventarios: inventariosDe(ids), escudoBasico: 'egida-viva', ataqueBasico: 'dardo-arcano', mejoras,
  };
}

/** La misma en todos los combates: así la sim, los jefes y el render ven el mismo atuendo. */
const SEMILLA_ARCHIMAGO = 10;

/** Las tres parejas del Archimago del Sello, una por furia. */
export const PAREJAS_ARCHIMAGO: [Elemento, Elemento][] = [['fuego', 'aire'], ['agua', 'tierra'], ['fuego', 'tierra']];

export function equipoArchimago(furia: 0 | 1 | 2, _semilla?: number): Equipo {
  const equipo = equipoDe('maestro', PAREJAS_ARCHIMAGO[furia], generador(SEMILLA_ARCHIMAGO + furia));
  return { ...equipo, personaje: 'canoso' };
}

function mezclaSemilla(semilla: number, ronda: number, fase: number): number {
  return (Math.imul(semilla | 0, 0x2c1b3c6d) + Math.imul(ronda, 0x297a2d39) + Math.imul(fase, 0x1b873593)) | 0;
}

/** El combate de `ronda` (1-10) y `fase` (1-3). Misma semilla, mismos enemigos. */
export function combateDe(
  ronda: number, fase: number, semilla: number, modo: ModoColiseo = 'medio', caidasRonda = 0,
): Combate {
  const { dano: porModo, vida, ia } = MODOS[modo];
  /** El nivel de la IA en este modo, sin salirse de la tabla. */
  const nivel = (n: Nivel) => DIFICULTADES[Math.max(1, n + ia) as Nivel];
  const r = RONDAS[ronda - 1];
  const plantillas = r?.fases[fase - 1];
  if (!plantillas) throw new Error(`No existe la ronda ${ronda}, fase ${fase}`);
  const s = mezclaSemilla(semilla, ronda, fase);
  const azar = generador(s);
  const libres = [...ELEMENTOS];
  const dano = r.dano * porModo * (1 - ayudaDe(modo, caidasRonda));
  const conTurnos = (n: Nivel): DificultadColiseo => ({ ...nivel(n), espera: r.espera, aLaVez: r.aLaVez });
  const vidaDe = (pv: number) => Math.round(pv * vida);
  const enemigos: FichaEnemigo[] = plantillas.map((p) => {
    if (p.tipo === 'monstruo') {
      return { tipo: 'monstruo', nombre: p.nombre, monstruo: p.monstruo, pv: vidaDe(p.pv), dano, ritmo: r.ritmo };
    }
    if (p.tipo === 'jefe') {
      const marea = p.jefe === 'archimaga-de-las-mareas';
      return {
        tipo: 'mago', nombre: p.nombre, jefe: p.jefe, pv: vidaDe(p.pv), dano,
        equipo: marea ? archimaga() : equipoArchimago(0, s),
        dificultad: {
          ...conTurnos(r.iaJefe ?? r.ia), espera: r.esperaJefe ?? r.espera,
          ...(marea ? {} : { impaciencia: IMPACIENCIA }),
        },
      };
    }
    // Los elementos libres no se repiten en el combate mientras queden.
    const elementos = p.elementos.map((e) => {
      if (e) return e;
      if (!libres.length) libres.push(...ELEMENTOS);
      return sacar(libres, azar);
    });
    const nombre = p.nombre === 'Aprendiz' || p.nombre.endsWith('elementos') || p.elementos[0]
      ? p.nombre : `${p.nombre} de ${NOMBRE_ELEMENTO[elementos[0]]}`;
    return {
      tipo: 'mago', nombre, rango: p.rango, pv: vidaDe(p.pv), dano,
      equipo: equipoDe(p.rango, elementos, azar), dificultad: conTurnos(r.ia),
    };
  });
  // Dos con el mismo nombre se distinguen con un número.
  const veces = new Map<string, number>();
  for (const e of enemigos) veces.set(e.nombre, (veces.get(e.nombre) ?? 0) + 1);
  const cuenta = new Map<string, number>();
  for (const e of enemigos) {
    if (veces.get(e.nombre)! < 2) continue;
    const n = (cuenta.get(e.nombre) ?? 0) + 1;
    cuenta.set(e.nombre, n);
    e.nombre = `${e.nombre} ${['I', 'II', 'III'][n - 1]}`;
  }
  return { enemigos, semilla: s, pvInicial: REGLAS.pvMax };
}
