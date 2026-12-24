// Mensajes entre el navegador y el servidor. JSON por WebSocket. Si cambia algo aquí, sube VERSION.
import type { Entrada, Equipo, EstadoMundo, Evento, MagoPrivado, Vec3 } from '../contratos';
import type { Acceso, CodigoError, Plazas, Situacion } from './tipos';

export const VERSION = 3;
export const PUERTO = 8787;
export const RUTA_WS = '/ws';
/** Tamaño máximo de un mensaje del navegador. */
export const MAX_MENSAJE = 4096;
export const PASO = 1 / 60;
/** Fotos y envíos de entradas: cada cuántos pasos. */
export const PASOS_POR_ENVIO = 2;
export const ENTRADAS_POR_MENSAJE = 8;
export const LETRAS_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const LARGO_CODIGO = 5;

export type Numerada = [seq: number, entrada: Entrada];

export type DelCliente =
  | { t: 'hola'; v: number; ficha?: string }
  | { t: 'rapida'; nombre: string; equipo: unknown; plazas: Plazas }
  | { t: 'crear'; nombre: string; equipo: unknown }
  /** El anfitrión empieza, o se acepta la oferta de partida rápida. */
  | { t: 'empezar' }
  /** Tras caer: mirar al siguiente. */
  | { t: 'mirar' }
  /** La arena está montada y a la vista (o, con `si: false`, ha dejado de estarlo). */
  | { t: 'montado'; si?: boolean; personas?: number }
  /** En la sala: Listo (con el equipo con el que se juega) o No listo. */
  | { t: 'listo'; si: boolean; equipo?: unknown }
  /** En la sala: abre un selector, o vuelve de él con el equipo nuevo. */
  | { t: 'editar'; si: boolean; equipo?: unknown }
  | { t: 'plazas'; n: Plazas }
  | { t: 'unirse'; codigo: string; nombre: string; equipo: unknown }
  | { t: 'cancelar' }
  | { t: 'dejar' }
  | { t: 'abandonar' }
  | { t: 'entradas'; e: Numerada[] }
  | { t: 'eco'; n: number };

export type DelServidor =
  /** `ficha` es secreta: sirve para volver al mismo duelo. */
  /** `servidor` cambia en cada arranque: así se sabe que lo que no está se perdió al reiniciar. */
  | { t: 'bienvenido'; ficha: string; vuelve: boolean; acceso?: Acceso; servidor?: string }
  | { t: 'situacion'; s: Situacion }
  | { t: 'error'; codigo: CodigoError }
  /**
   * Empieza una ronda (o se vuelve a ella). La arena sale de `personas`; `equipos`, por lado, que las
   * fotos ya no repiten (de los demás, sin inventarios).
   */
  | { t: 'ronda'; personas: Plazas; lado: number; equipos: Equipo[] }
  /**
   * `n`: paso de la ronda. `de`: de qué lado es la vista (otro si se está mirando). `ack`: última
   * entrada aplicada. `p`: lo privado para predecir, o null al mirar.
   */
  | { t: 'foto'; n: number; de: number; ack: number; v: EstadoMundo; p: MagoPrivado | null; ev: Evento[] }
  | { t: 'eco'; n: number };

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const finito = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const acotar = (v: number, limite: number) => Math.min(limite, Math.max(-limite, v));
const texto = (x: unknown, max = 64): x is string => typeof x === 'string' && x.length <= max;
const plazas = (x: unknown): x is Plazas => x === 2 || x === 3 || x === 4;

function vector(x: unknown): Vec3 | null {
  return esObjeto(x) && finito(x.x) && finito(x.y) && finito(x.z) ? { x: x.x, y: x.y, z: x.z } : null;
}

/** Una entrada limpia, o null si no hay por dónde cogerla. El origen de la mira se comprueba aparte, con el mago. */
export function leerEntrada(x: unknown): Entrada | null {
  if (!esObjeto(x) || !esObjeto(x.mover) || !finito(x.mover.x) || !finito(x.mover.z) || !finito(x.yaw) || !finito(x.pitch)) return null;
  const origenMira = vector(x.origenMira);
  const direccion = vector(x.direccionMira);
  if (!origenMira || !direccion) return null;
  const d = Math.hypot(direccion.x, direccion.y, direccion.z);
  if (!(d > 1e-6) || !Number.isFinite(d)) return null;
  const largo = Math.hypot(x.mover.x, x.mover.z);
  const k = largo > 1 ? 1 / largo : 1;
  return {
    mover: { x: x.mover.x * k || 0, z: x.mover.z * k || 0 },
    yaw: x.yaw % (Math.PI * 2),
    pitch: acotar(x.pitch, 1.3),
    origenMira,
    direccionMira: { x: direccion.x / d, y: direccion.y / d, z: direccion.z / d },
    saltar: x.saltar === true,
    lanzar: x.lanzar === 0 || x.lanzar === 1 || x.lanzar === 2 || x.lanzar === 3 ? x.lanzar : null,
    cambioInventario: x.cambioInventario === 1 || x.cambioInventario === -1 ? x.cambioInventario : 0,
    alternarLanzador: false,
    basico: x.basico === 'proyectil' || x.basico === 'escudo' ? x.basico : null,
  };
}

/** Lo que llega del navegador no se cree: forma, tipos y tamaños. El equipo se valida donde se usa. */
export function leerDelCliente(datos: string): DelCliente | null {
  if (datos.length > MAX_MENSAJE) return null;
  let x: unknown;
  try {
    x = JSON.parse(datos);
  } catch {
    return null;
  }
  if (!esObjeto(x)) return null;
  switch (x.t) {
    case 'hola':
      return finito(x.v) ? { t: 'hola', v: x.v, ficha: texto(x.ficha) ? x.ficha : undefined } : null;
    case 'rapida':
      return texto(x.nombre) && plazas(x.plazas) ? { t: 'rapida', nombre: x.nombre, equipo: x.equipo, plazas: x.plazas } : null;
    case 'crear':
      return texto(x.nombre) ? { t: 'crear', nombre: x.nombre, equipo: x.equipo } : null;
    case 'unirse':
      return texto(x.nombre) && texto(x.codigo, 16) ? { t: 'unirse', codigo: x.codigo, nombre: x.nombre, equipo: x.equipo } : null;
    case 'cancelar':
    case 'empezar':
    case 'mirar':
    case 'dejar':
    case 'abandonar':
      return { t: x.t };
    case 'montado':
      return { t: 'montado', si: x.si !== false, personas: finito(x.personas) ? x.personas : undefined };
    case 'listo':
    case 'editar':
      return { t: x.t, si: x.si === true, equipo: x.equipo };
    case 'plazas':
      return plazas(x.n) ? { t: 'plazas', n: x.n } : null;
    case 'eco':
      return finito(x.n) ? { t: 'eco', n: x.n } : null;
    case 'entradas': {
      if (!Array.isArray(x.e) || x.e.length > ENTRADAS_POR_MENSAJE) return null;
      const e: Numerada[] = [];
      for (const par of x.e) {
        if (!Array.isArray(par) || !Number.isSafeInteger(par[0])) return null;
        const entrada = leerEntrada(par[1]);
        if (!entrada) return null;
        e.push([par[0], entrada]);
      }
      return { t: 'entradas', e };
    }
    default:
      return null;
  }
}

/** Tres decimales bastan y ahorran la mitad del tráfico. */
export const escribir = (mensaje: DelCliente | DelServidor): string =>
  JSON.stringify(mensaje, (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v));
