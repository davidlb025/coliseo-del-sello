import type { EstadoMundo, Evento, HechizoId, MonstruoId, Vec3 } from '../contratos';
import { Motor } from './motor';
import type { INTERFAZ } from './sintesis/banco';

export type SonidoInterfaz = typeof INTERFAZ[number];
export interface Volumenes { general: number; efectos: number; ambiente: number; interfaz: number; silencio: boolean }
export interface Oyente { pos: Vec3; yaw: number }
export interface Sonido {
  desbloquear(): void;
  /** Esperar antes del combate. Incluir los hechizos enemigos y solo los monstruos de esta fase. */
  preparar(hechizos: HechizoId[], monstruos?: readonly MonstruoId[]): Promise<void>;
  fotograma(estado: EstadoMundo, eventos: Evento[], oyente: Oyente, dt: number): void;
  interfaz(cual: SonidoInterfaz): void;
  volumenes(v: Volumenes): void;
  pausa(si: boolean): void;
  visible(si: boolean): void;
  muestra(canal: 'efectos' | 'ambiente' | 'interfaz'): void;
  terminar(): void;
}

function proteger(accion: () => void): void {
  try { accion(); } catch { /* El audio es opcional, incluso si falla el dispositivo. */ }
}

export function crearSonido(): Sonido {
  let motor: Motor | undefined;
  proteger(() => {
    const entorno = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    const Contexto = entorno.AudioContext ?? entorno.webkitAudioContext;
    if (typeof Contexto === 'function') motor = new Motor(Contexto);
  });
  return {
    desbloquear: () => proteger(() => motor?.desbloquear()),
    async preparar(hechizos, monstruos) {
      try { await motor?.preparar(hechizos, monstruos); } catch { /* Se conserva lo ya preparado. */ }
    },
    fotograma: (estado, eventos, oyente, dt) => proteger(() => motor?.fotograma(estado, eventos, oyente, dt)),
    interfaz: cual => proteger(() => motor?.interfaz(cual)),
    volumenes: v => proteger(() => motor?.volumenes(v)),
    pausa: si => proteger(() => motor?.pausa(si)),
    visible: si => proteger(() => motor?.visible(si)),
    muestra: canal => proteger(() => motor?.muestra(canal)),
    terminar: () => proteger(() => motor?.terminar()),
  };
}
