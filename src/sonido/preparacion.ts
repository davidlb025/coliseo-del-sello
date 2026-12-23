import { prepararComun, type Clave } from './sintesis/banco';
import { prepararLanzamiento } from './sintesis/hechizos';
import { Turnos } from './turnos';

export async function generarMuestra(clave: Clave, turnos: Turnos): Promise<Float32Array | undefined> {
  const trabajo = clave.startsWith('lanzar:') ? prepararLanzamiento(clave.slice(7)) : prepararComun(clave);
  if (!trabajo) return undefined;
  let paso = trabajo.next();
  while (!paso.done) {
    // Los generadores ceden cada 512 muestras. Deja margen para el siguiente bloque.
    const espera = turnos.revisar();
    if (espera) await espera;
    paso = trabajo.next();
  }
  return paso.value;
}

interface Sintetizador {
  generar(clave: Clave): Promise<Float32Array | undefined>;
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
            worker.onmessage = (evento: MessageEvent<Float32Array | undefined | null>) => {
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
