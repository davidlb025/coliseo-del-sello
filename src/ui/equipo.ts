import type { Equipo, Hechizo, HechizoId, Inventario } from '../contratos';
import { BACULOS } from '../datos/baculos';
import { BASICOS } from '../datos/hechizos';
import { PERSONAJES } from '../datos/personajes';
import { PRENDAS } from '../datos/prendas';
import { rellenar } from './rellenar';

const CLAVE = 'coliseo-del-sello.equipo.v1';
/** El Online guarda el suyo: tocarlo no cambia el de Práctica. */
export const CLAVE_ONLINE = 'coliseo-del-sello.online.equipo.v1';

export interface Hueco {
  inventario: number;
  ranura: number;
}

const vacio = (): Inventario => [null, null, null, null];

export function equipoInicial(): Equipo {
  return {
    personaje: PERSONAJES[0].id,
    sombrero: 'sombrero-liso',
    ropaje: 'ropaje-liso',
    botas: 'botas-lisas',
    baculo: BACULOS[0].id,
    inventarios: [vacio(), vacio(), vacio()],
    escudoBasico: 'egida-arcana',
    ataqueBasico: 'dardo-arcano',
  };
}

export const equipados = (equipo: Equipo): HechizoId[] =>
  equipo.inventarios.flat().filter((id): id is HechizoId => id !== null);

export function huecoDe(equipo: Equipo, id: HechizoId): Hueco | null {
  for (let inventario = 0; inventario < 3; inventario++) {
    const ranura = equipo.inventarios[inventario].indexOf(id);
    if (ranura >= 0) return { inventario, ranura };
  }
  return null;
}

/** Todos los huecos donde está: como mucho uno por inventario. */
export const huecosDe = (equipo: Equipo, id: HechizoId): Hueco[] =>
  equipo.inventarios.flatMap((contenido, inventario) => {
    const ranura = contenido.indexOf(id);
    return ranura >= 0 ? [{ inventario, ranura }] : [];
  });

/**
 * Pone el hechizo en el hueco. Cabe en los tres inventarios a la vez (la recarga es una sola), pero solo
 * una vez en cada uno: si ya estaba en ese, se intercambian; los demás inventarios no se tocan.
 */
export function asignar(equipo: Equipo, id: HechizoId, destino: Hueco): void {
  const inventario = equipo.inventarios[destino.inventario];
  const origen = inventario.indexOf(id);
  if (origen >= 0) inventario[origen] = inventario[destino.ranura];
  inventario[destino.ranura] = id;
}

export function vaciar(equipo: Equipo, hueco: Hueco): void {
  equipo.inventarios[hueco.inventario][hueco.ranura] = null;
}

/** Hechizos retirados que se cambian por su sustituto al cargar. */
const SUSTITUTOS: Record<string, HechizoId> = { 'paso-de-grava': 'escalera-de-piedra' };

/** Reconstruye un equipo válido a partir de datos guardados que pueden estar mal. */
export function validar(datos: unknown, hechizos: ReadonlySet<HechizoId>): Equipo {
  const equipo = equipoInicial();
  if (typeof datos !== 'object' || datos === null) return equipo;
  const d = datos as Record<string, unknown>;

  equipo.personaje = PERSONAJES.find((p) => p.id === d.personaje)?.id ?? equipo.personaje;
  for (const ranura of ['sombrero', 'ropaje', 'botas'] as const) {
    equipo[ranura] = PRENDAS.find((p) => p.id === d[ranura] && p.ranura === ranura)?.id ?? equipo[ranura];
  }
  equipo.baculo = BACULOS.find((b) => b.id === d.baculo)?.id ?? equipo.baculo;
  const basico = (id: unknown, categoria: 'ofensiva' | 'defensiva') =>
    BASICOS.find((x) => x.id === id && x.categoria === categoria)?.id;
  equipo.escudoBasico = (basico(d.escudoBasico, 'defensiva') as Equipo['escudoBasico']) ?? equipo.escudoBasico;
  equipo.ataqueBasico = (basico(d.ataqueBasico, 'ofensiva') as Equipo['ataqueBasico']) ?? equipo.ataqueBasico;

  const guardados = Array.isArray(d.inventarios) ? d.inventarios : [];
  equipo.inventarios.forEach((inventario, i) => {
    const origen: unknown = guardados[i];
    if (!Array.isArray(origen)) return;
    const usados = new Set<HechizoId>();
    for (let ranura = 0; ranura < 4; ranura++) {
      const guardado: unknown = origen[ranura];
      const id = typeof guardado === 'string' ? (SUSTITUTOS[guardado] ?? guardado) : null;
      if (id !== null && hechizos.has(id) && !usados.has(id)) {
        inventario[ranura] = id;
        usados.add(id);
      }
    }
  });
  return equipo;
}

/** Quien no tiene nada guardado empieza con todo relleno; lo guardado se respeta, aunque esté vacío. */
export function cargar(hechizos: Hechizo[], clave = CLAVE): Equipo {
  let guardado: string | null = null;
  try {
    guardado = localStorage.getItem(clave);
  } catch {
    // Sin almacenamiento es como la primera vez.
  }
  if (guardado === null) {
    const equipo = equipoInicial();
    rellenar(equipo, hechizos);
    return equipo;
  }
  try {
    return validar(JSON.parse(guardado), new Set(hechizos.map((x) => x.id)));
  } catch {
    return equipoInicial();
  }
}

export function guardar(equipo: Equipo, clave = CLAVE): void {
  try {
    localStorage.setItem(clave, JSON.stringify(equipo));
  } catch {
    // Sin almacenamiento (modo privado): se juega igual, sin recordar el equipo.
  }
}
