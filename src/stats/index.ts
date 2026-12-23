import type {
  Equipo, Estadistica, Hechizo, HechizoId, LineaMejora, Modificador, StatsHechizo,
} from '../contratos';
import { EJES_BACULO, LIMITES, baculoPorId } from '../datos/baculos';
import { CONJUNTO, conjuntoActivo, prendaPorId } from '../datos/prendas';

function modificadoresDe(equipo: Equipo): Modificador[] {
  const deRopa = [equipo.sombrero, equipo.ropaje, equipo.botas].flatMap(
    (id) => prendaPorId(id)?.modificadores ?? [],
  );
  const baculo = baculoPorId(equipo.baculo);
  if (!baculo) return deRopa;
  const deBaculo = EJES_BACULO.map(({ eje, estadistica, niveles }) => ({
    estadistica,
    porcentaje: niveles[baculo.ejes[eje] - 1],
  }));
  return [...deRopa, ...deBaculo];
}

function afecta(mod: Modificador, hechizo: Hechizo): boolean {
  return (
    (!mod.elemento || mod.elemento === hechizo.elemento) &&
    (!mod.categoria || mod.categoria === hechizo.categoria) &&
    (!mod.hechizo || mod.hechizo === hechizo.id)
  );
}

/** El multiplicador del conjunto de elemento. Los básicos (sin elemento) no lo notan. */
function multiplicadorConjunto(estadistica: Estadistica, hechizo: Hechizo, equipo: Equipo): number {
  const conjunto = conjuntoActivo(equipo);
  const elemento: string = hechizo.elemento;
  if (!conjunto || elemento === 'neutro') return 1;
  const fila = CONJUNTO.find((c) => c.estadistica === estadistica);
  if (!fila) return 1;
  return 1 + (elemento === conjunto ? fila.propio : fila.otros);
}

/** Lo que cambia cada nivel de una línea de mejora (COLISEO.md §5). */
export const POR_NIVEL: Record<LineaMejora, number> = {
  dano: 0.1, recarga: -0.08, duracion: 0.15, alcance: 0.1,
};

const LINEAS = Object.keys(POR_NIVEL) as LineaMejora[];

const ESTADISTICAS: Record<LineaMejora, Estadistica[]> = {
  dano: ['dano'],
  recarga: ['recarga'],
  duracion: ['duracionEstado', 'estructura'],
  alcance: ['alcance', 'velocidadProyectil', 'desplazamiento'],
};

const FIJOS_DANO = ['danoMarca', 'danoSegundo', 'danoReventon', 'danoMojado', 'danoMax'];
const FIJOS_DURACION = ['duracion', 'duracionRastro', 'duracionHielo', 'ventanaSalto', 'pe'];
/** En estos, `duracion` es lo que tarda la ráfaga o el impulso: alargarlo no sería una mejora. */
const DURACION_ES_GESTO = new Set<HechizoId>([
  'granizo', 'metralla-de-guijarros', 'dash', 'carrera-de-ascuas', 'retroceso-igneo', 'deslizamiento-de-marea',
]);

/** Las claves de `fijos` que sube una línea en este hechizo. */
function fijosDeLinea(linea: LineaMejora, hechizo: Hechizo): string[] {
  let claves: string[] = [];
  if (linea === 'dano') claves = FIJOS_DANO;
  if (linea === 'duracion') {
    claves = FIJOS_DURACION.filter((c) => c !== 'duracion' || !DURACION_ES_GESTO.has(hechizo.id));
  }
  if (linea === 'alcance') {
    // `distancia` solo es alcance en Fuego fátuo (lo que corre la copia); en los muros es dónde nacen.
    claves = ['velocidad', 'alcancePiedra', ...(hechizo.id === 'fuego-fatuo' ? ['distancia'] : [])];
  }
  return claves.filter((c) => hechizo.fijos[c] !== undefined);
}

function multiplicadorMejora(linea: LineaMejora, hechizo: Hechizo, equipo: Equipo): number {
  const nivel = equipo.mejoras?.[hechizo.id]?.[linea] ?? 0;
  return 1 + POR_NIVEL[linea] * nivel;
}

/** Quita el ruido binario (7 × 1,08 = 7,560000000000001). */
const redondo = (n: number) => Math.round(n * 1e6) / 1e6;

/** Las líneas de mejora que le sirven a un hechizo. */
export function lineasDe(hechizo: Hechizo): LineaMejora[] {
  return LINEAS.filter((linea) =>
    ESTADISTICAS[linea].some((e) => hechizo.base[e] !== undefined)
    || fijosDeLinea(linea, hechizo).length > 0);
}

/** Los `fijos` del hechizo con las mejoras del equipo aplicadas. */
export function fijosDe(hechizo: Hechizo, equipo: Equipo): Record<string, number> {
  const fijos = { ...hechizo.fijos };
  for (const linea of LINEAS) {
    const por = multiplicadorMejora(linea, hechizo, equipo);
    for (const clave of fijosDeLinea(linea, hechizo)) fijos[clave] = redondo(fijos[clave] * por);
  }
  return fijos;
}

/**
 * Suma los porcentajes por estadística, limita la suma y la aplica una vez sobre la base.
 * El conjunto de elemento y las mejoras multiplican aparte, después de los límites.
 */
export function calcularStats(hechizo: Hechizo, equipo: Equipo): StatsHechizo {
  const modificadores = modificadoresDe(equipo).filter((mod) => afecta(mod, hechizo));
  const stats: StatsHechizo = { ...hechizo.base };
  for (const estadistica of Object.keys(stats) as Estadistica[]) {
    const base = stats[estadistica];
    if (base === undefined) continue;
    const suma = modificadores
      .filter((mod) => mod.estadistica === estadistica)
      .reduce((total, mod) => total + mod.porcentaje, 0);
    const [minimo, maximo] = LIMITES[estadistica];
    const limitado = 1 + Math.min(maximo, Math.max(minimo, suma));
    const efectivo = base * limitado * multiplicadorConjunto(estadistica, hechizo, equipo);
    const linea = LINEAS.find((l) => ESTADISTICAS[l].includes(estadistica));
    stats[estadistica] = redondo(linea ? efectivo * multiplicadorMejora(linea, hechizo, equipo) : efectivo);
  }
  return stats;
}
