import { preparar, type Clave } from './sintesis/banco';
import { Turnos } from './turnos';

/** Un canal, o dos si es estéreo. */
export type Muestras = Float32Array[];

export async function generarMuestra(clave: Clave, turnos: Turnos): Promise<Muestras | undefined> {
  const trabajo = preparar(clave);
  if (!trabajo) return undefined;
  let paso = trabajo.next();
  while (!paso.done) {
    // Se cede entre capas. Deja margen para el siguiente bloque.
    const espera = turnos.revisar();
    if (espera) await espera;
    paso = trabajo.next();
  }
  return paso.value;
}

interface Sintetizador {
  generar(clave: Clave): Promise<Muestras | undefined>;
  cerrar(): void;
}

export function crearSintetizador(fabrica: () => Worker): Sintetizador | undefined {
  if (typeof Worker !== 'function') return undefined;
  try {
    const worker = fabrica();
    let fallo = false;
    let rechazar: ((error: Error) => void) | undefined;
    const error = () => {
      fallo = true;
      rechazar?.(new Error('Terminó el sintetizador de audio'));
    };
    worker.onerror = error;
    worker.onmessageerror = error;
    return {
      generar(clave) {
        return new Promise((resolver, rechazo) => {
          rechazar = rechazo;
          if (fallo) error();
          else {
            worker.onmessage = (evento: MessageEvent<Muestras | undefined | null>) => {
              if (evento.data === null) error();
              else {
                rechazar = undefined;
                resolver(evento.data);
              }
            };
            worker.postMessage(clave);
          }
        });
      },
      cerrar: () => worker.terminate(),
    };
  } catch {
    return undefined;
  }
}
