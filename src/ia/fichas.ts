// Cómo usa la IA cada hechizo: a qué distancia, apuntando adónde y con qué prisa.
import type { HechizoId } from '../contratos';

export type Uso =
  | 'proyectil'     // vuela hacia el rival: necesita verlo y se anticipa
  | 'directo'       // descarga o látigo: necesita verlo
  | 'suelo'         // se coloca en el suelo, bajo el rival
  | 'frente';       // onda o cono desde los pies

export interface Ataque {
  uso: Uso;
  min?: number;
  max: number;
  /** Cuentan para el límite de 2 ataques fuertes por segundo del grupo. */
  fuerte?: boolean;
  peso: number;
}

export const ATAQUES: Record<HechizoId, Ataque> = {
  'rafaga-de-fuego': { uso: 'proyectil', max: 13, peso: 1.2 },
  'lanza-solar': { uso: 'proyectil', min: 6, max: 28, peso: 1.2, fuerte: true },
  'marca-de-combustion': { uso: 'proyectil', max: 20, peso: 1 },
  'lluvia-de-ascuas': { uso: 'suelo', max: 22, peso: 0.9, fuerte: true },
  'fenix': { uso: 'proyectil', min: 5, max: 26, peso: 1.1, fuerte: true },
  'semilla-volcanica': { uso: 'suelo', max: 20, peso: 0.7 },
  'anillo-de-brasas': { uso: 'suelo', max: 20, peso: 0.5 },
  'chorro-a-presion': { uso: 'proyectil', max: 17, peso: 1.2 },
  'ola-rasante': { uso: 'frente', max: 15, peso: 1, fuerte: true },
  'granizo': { uso: 'proyectil', max: 17, peso: 1.1 },
  'prision-de-burbuja': { uso: 'proyectil', max: 8, peso: 1, fuerte: true },
  'latigo-de-marea': { uso: 'directo', min: 4, max: 16, peso: 0.9 },
  'remolino-de-arrastre': { uso: 'suelo', max: 20, peso: 0.4 },
  'cuchilla-de-viento': { uso: 'proyectil', max: 22, peso: 1.3 },
  'vendaval': { uso: 'frente', max: 8.5, peso: 1.2 },
  'bumeran-de-viento': { uso: 'proyectil', max: 17, peso: 1 },
  'agujas-de-cefiro': { uso: 'proyectil', max: 18, peso: 1.1 },
  'tornado': { uso: 'proyectil', max: 18, peso: 0.8, fuerte: true },
  'rayo-de-tormenta': { uso: 'directo', max: 27, peso: 1.1, fuerte: true },
  'estaca-de-roca': { uso: 'proyectil', max: 20, peso: 1.2, fuerte: true },
  'fractura-sismica': { uso: 'frente', max: 17, peso: 1, fuerte: true },
  'derrumbe-dirigido': { uso: 'suelo', max: 14, peso: 1, fuerte: true },
  'metralla-de-guijarros': { uso: 'proyectil', max: 15, peso: 1.1 },
  'penasco-rodante': { uso: 'proyectil', min: 5, max: 24, peso: 0.9, fuerte: true },
  'golem-de-piedra': { uso: 'suelo', max: 13, peso: 1 },
};

/** Defensas que levantan algo delante o anulan lo que llega. */
export const DEFENSAS: HechizoId[] = [
  'contraviento', 'espejo-de-marea', 'cortina-ignea', 'pantalla-de-viento', 'muro-de-terra', 'cupula-de-agua',
  'fuego-fatuo', 'corriente-de-retorno', 'armado-de-arcilla', 'vacio-de-impacto',
];

/** Desplazamientos que sirven para quitarse de en medio de lado. */
export const ESCAPES: HechizoId[] = ['dash', 'deslizamiento-de-marea', 'carrera-de-ascuas'];
/** Saltos: para lo que va por el suelo. */
export const SALTOS: HechizoId[] = ['brinco-de-aire', 'surtidor'];

/** Avisos y efectos que no hacen daño: no merece la pena apartarse. */
export const INOFENSIVAS = new Set([
  'contraviento', 'vacio-de-impacto', 'surtidor', 'corriente-de-retorno', 'deslizamiento-de-marea',
]);
