import type { Baculo, EjeBaculo, Estadistica } from '../contratos';

type Nivel = 1 | 2 | 3 | 4 | 5;

const b = (
  id: string,
  nombre: string,
  descripcion: string,
  [velocidad, dano, precision, recarga, estructura]: [Nivel, Nivel, Nivel, Nivel, Nivel],
): Baculo => ({ id, nombre, descripcion, ejes: { velocidad, dano, precision, recarga, estructura } });

export const BACULOS: Baculo[] = [
  b('cristal-del-sello', 'Cristal del Sello', 'El punto de partida para comparar configuraciones.', [3, 3, 3, 3, 3]),
  b('aguja-de-vendaval', 'Aguja de Vendaval', 'Proyectiles rápidos y agrupados. Pierde daño y resistencia de estructuras.', [5, 2, 4, 3, 1]),
  b('corazon-de-obsidiana', 'Corazón de Obsidiana', 'Prioriza el daño por impacto. Sus proyectiles son lentos y le cuesta repetir ataques.', [1, 5, 2, 2, 4]),
  b('ojo-de-nacar', 'Ojo de Nácar', 'Concentra las ráfagas. Es más fácil acertar varias bolas al mismo objetivo si apuntas bien.', [4, 3, 5, 2, 3]),
  b('rama-de-los-ciclos', 'Rama de los Ciclos', 'Permite volver a lanzar antes. Cada impacto hace menos daño.', [2, 2, 3, 5, 3]),
  b('columna-de-ambar', 'Columna de Ámbar', 'Refuerza muros, cúpulas y plataformas. Abre más los abanicos y ralentiza los proyectiles.', [2, 3, 2, 3, 5]),
];

export function baculoPorId(id: string): Baculo | undefined {
  return BACULOS.find((baculo) => baculo.id === id);
}

export interface FichaEje {
  eje: EjeBaculo;
  nombre: string;
  queCambia: string;
  estadistica: Estadistica;
  /** Porcentaje que aporta cada nivel, del 1 al 5. */
  niveles: [number, number, number, number, number];
}

/** En el orden en que se dibujan en el gráfico de araña. */
export const EJES_BACULO: FichaEje[] = [
  { eje: 'velocidad', nombre: 'Velocidad', queCambia: 'Velocidad de vuelo de los proyectiles', estadistica: 'velocidadProyectil', niveles: [-0.2, -0.1, 0, 0.1, 0.2] },
  { eje: 'dano', nombre: 'Daño', queCambia: 'Daño por impacto o pulso, también contra estructuras', estadistica: 'dano', niveles: [-0.12, -0.06, 0, 0.06, 0.12] },
  { eje: 'precision', nombre: 'Precisión', queCambia: 'Dispersión: menos ángulo agrupa los disparos', estadistica: 'dispersion', niveles: [0.3, 0.15, 0, -0.15, -0.3] },
  { eje: 'recarga', nombre: 'Recarga', queCambia: 'Tiempo de recarga de cada hechizo', estadistica: 'recarga', niveles: [0.12, 0.06, 0, -0.06, -0.12] },
  { eje: 'estructura', nombre: 'Estructura', queCambia: 'PE iniciales de muros, cúpulas y otras estructuras', estadistica: 'estructura', niveles: [-0.2, -0.1, 0, 0.1, 0.2] },
];

/** Suma máxima de modificadores permitida respecto al valor base: [mínimo, máximo]. */
export const LIMITES: Record<Estadistica, [number, number]> = {
  velocidadProyectil: [-0.4, 0.6],
  preparacion: [-0.25, 0.25],
  recarga: [-0.25, 0.25],
  dano: [-0.25, 0.25],
  estructura: [-0.3, 0.4],
  dispersion: [-0.4, 0.4],
  desplazamiento: [-0.25, 0.25],
  alcance: [-0.25, 0.25],
  elevacion: [-0.25, 0.25],
  duracionEstado: [-0.25, 0.25],
};
