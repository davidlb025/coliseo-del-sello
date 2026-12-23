import type { Categoria, Elemento, ElementoHechizo, Estadistica, Modificador, Ranura, StatsHechizo } from '../contratos';

export const ELEMENTOS: Record<Elemento, string> = { fuego: 'Fuego', agua: 'Agua', aire: 'Aire', tierra: 'Tierra' };
export const nombreElemento = (elemento: ElementoHechizo): string =>
  elemento === 'neutro' ? 'Sin elemento' : ELEMENTOS[elemento];
export const CATEGORIAS: Record<Categoria, string> = { ofensiva: 'Ofensiva', defensiva: 'Defensiva', movimiento: 'Movimiento' };
export const RANURAS: Record<Ranura, string> = { sombrero: 'Sombrero', ropaje: 'Ropaje', botas: 'Botas' };

interface FichaEstadistica {
  nombre: string;
  unidad: string;
  menosEsMejor?: boolean;
}

export const ESTADISTICAS: Record<Estadistica, FichaEstadistica> = {
  dano: { nombre: 'Daño', unidad: '' },
  recarga: { nombre: 'Recarga', unidad: 's', menosEsMejor: true },
  preparacion: { nombre: 'Preparación', unidad: 's', menosEsMejor: true },
  velocidadProyectil: { nombre: 'Velocidad', unidad: 'm/s' },
  dispersion: { nombre: 'Dispersión', unidad: '°', menosEsMejor: true },
  alcance: { nombre: 'Alcance', unidad: 'm' },
  desplazamiento: { nombre: 'Desplazamiento', unidad: 'm' },
  elevacion: { nombre: 'Elevación', unidad: 'm' },
  estructura: { nombre: 'Estructura', unidad: 'PE' },
  duracionEstado: { nombre: 'Duración del estado', unidad: 's' },
};

export const numero = (valor: number): string =>
  valor.toLocaleString('es-ES', { maximumFractionDigits: 2 });

export const porcentaje = (valor: number): string =>
  `${valor > 0 ? '+' : valor < 0 ? '−' : ''}${numero(Math.abs(valor) * 100)} %`;

/** Cifra de un hechizo tal como se lee en pantalla. */
export function cifra(hechizo: string, estadistica: Estadistica, valor: number): string {
  let { unidad } = ESTADISTICAS[estadistica];
  if (estadistica === 'dispersion') {
    // En la lluvia de ascuas la dispersión es un radio en metros; en el resto, radianes.
    if (hechizo === 'lluvia-de-ascuas') unidad = 'm';
    else return `${numero((valor * 180) / Math.PI)}°`;
  }
  return unidad ? `${numero(valor)} ${unidad}` : numero(valor);
}

export type Cambio = 'mejor' | 'peor' | 'igual';

export function cambio(estadistica: Estadistica, base: number, efectivo: number): Cambio {
  if (Math.abs(efectivo - base) < 1e-6) return 'igual';
  const sube = efectivo > base;
  return sube !== Boolean(ESTADISTICAS[estadistica].menosEsMejor) ? 'mejor' : 'peor';
}

export const ORDEN_STATS = Object.keys(ESTADISTICAS) as (keyof StatsHechizo)[];

/** «Daño · Tierra · ofensiva» */
export function alcanceModificador(mod: Modificador, nombreHechizo: (id: string) => string): string {
  const partes = [ESTADISTICAS[mod.estadistica].nombre];
  if (mod.hechizo) partes.push(nombreHechizo(mod.hechizo));
  if (mod.elemento) partes.push(ELEMENTOS[mod.elemento]);
  if (mod.categoria) partes.push(CATEGORIAS[mod.categoria].toLowerCase());
  return partes.join(' · ');
}
