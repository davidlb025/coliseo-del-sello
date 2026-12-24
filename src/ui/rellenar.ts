/** «Rellenar huecos»: completa el equipo sin cambiar lo que ya se ha elegido. */
import type { Categoria, Equipo, Estadistica, Hechizo, HechizoId, Inventario } from '../contratos';
import { calcularStats } from '../stats';
import { ESTADISTICAS } from './textos';

/** Variados y sencillos: desempatan a su favor. */
export const PREFERIDOS: HechizoId[] = [
  'rafaga-de-fuego', 'lanza-solar', 'chorro-a-presion', 'ola-rasante',
  'cuchilla-de-viento', 'dash', 'estaca-de-roca', 'muro-de-terra',
];

/** Las que no pueden faltar, en el orden en que se buscan. */
const OBLIGADAS: Categoria[] = ['defensiva', 'movimiento', 'ofensiva'];
/** Hueco de cada categoría, para que cada tecla haga lo mismo en los tres inventarios. El cuarto es libre. */
const SITIO: Record<Categoria, number> = { ofensiva: 0, defensiva: 1, movimiento: 2 };
const LIBRE = 3;
/** En los huecos libres no se pasa de tantos de la misma categoría. */
const TOPE = 2;

/**
 * Cuánto mejora el hechizo con la ropa puesta respecto a la lisa, con el mismo báculo:
 * suma de cambios en porcentaje, para que las cifras grandes no pesen más. Menos de 0, penalizado.
 */
export function afinidad(hechizo: Hechizo, equipo: Equipo): number {
  const lisa = calcularStats(hechizo, { ...equipo, sombrero: 'sombrero-liso', ropaje: 'ropaje-liso', botas: 'botas-lisas' });
  const puesta = calcularStats(hechizo, equipo);
  let suma = 0;
  for (const estadistica of Object.keys(lisa) as Estadistica[]) {
    const antes = lisa[estadistica];
    if (!antes) continue;
    const cambio = puesta[estadistica]! / antes - 1;
    suma += ESTADISTICAS[estadistica].menosEsMejor ? -cambio : cambio;
  }
  // Sin ruido binario: los empates tienen que ser empates.
  return Math.round(suma * 1e6) / 1e6 || 0;
}

/** Completa los huecos libres sin tocar lo puesto y sin repetir. */
export function rellenar(equipo: Equipo, hechizos: Hechizo[]): void {
  const porId = new Map(hechizos.map((x) => [x.id, x]));
  const orden = new Map([...PREFERIDOS, ...hechizos.map((x) => x.id)].reverse().map((id, i, todos) => [id, todos.length - i]));
  const gusto = new Map(hechizos.map((x) => [x.id, afinidad(x, equipo)]));
  const usados = new Set(equipo.inventarios.flat());
  const puestos = equipo.inventarios.map((inventario) => inventario.flatMap((id) => porId.get(id ?? '') ?? []));
  const nuevos: Hechizo[][] = [[], [], []];

  const contenido = (i: number) => [...puestos[i], ...nuevos[i]];
  const cabe = (i: number) =>
    nuevos[i].length < equipo.inventarios[i].filter((id) => id === null).length;
  const cuantos = (i: number, campo: 'categoria' | 'elemento', valor: string) =>
    contenido(i).filter((x) => x[campo] === valor).length;

  /** Más afinidad; a igualdad, ataque (solo en huecos libres), elemento menos repetido y preferidos. */
  function elegir(i: number, candidatos: Hechizo[], libre: boolean): void {
    const clave = (x: Hechizo) => [
      -gusto.get(x.id)!,
      libre && x.categoria !== 'ofensiva' ? 1 : 0,
      cuantos(i, 'elemento', x.elemento),
      orden.get(x.id)!,
    ];
    const comparar = (a: Hechizo, b: Hechizo) => {
      const [ka, kb] = [clave(a), clave(b)];
      const j = ka.findIndex((v, n) => v !== kb[n]);
      return j < 0 ? 0 : ka[j] - kb[j];
    };
    const mejor = [...candidatos].sort(comparar)[0];
    if (!mejor) return;
    nuevos[i].push(mejor);
    usados.add(mejor.id);
  }
  const sinUsar = () => hechizos.filter((x) => !usados.has(x.id));

  // Primero las categorías que faltan en los tres inventarios; después, los huecos libres.
  for (const categoria of OBLIGADAS) {
    for (let i = 0; i < 3; i++) {
      if (cabe(i) && !cuantos(i, 'categoria', categoria)) {
        elegir(i, sinUsar().filter((x) => x.categoria === categoria), false);
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    while (cabe(i)) {
      const antes = nuevos[i].length;
      elegir(i, sinUsar().filter((x) => cuantos(i, 'categoria', x.categoria) < TOPE), true);
      if (nuevos[i].length === antes) break;
    }
  }

  equipo.inventarios.forEach((inventario, i) => colocar(inventario, nuevos[i]));
}

/** Cada uno a su sitio si está libre; los demás, primero al cuarto hueco y luego en orden. */
function colocar(inventario: Inventario, nuevos: Hechizo[]): void {
  const resto: Hechizo[] = [];
  for (const x of nuevos) {
    const sitio = SITIO[x.categoria];
    if (inventario[sitio] === null) inventario[sitio] = x.id;
    else resto.push(x);
  }
  for (const ranura of [LIBRE, 0, 1, 2]) {
    if (inventario[ranura] === null) inventario[ranura] = resto.shift()?.id ?? null;
  }
}
