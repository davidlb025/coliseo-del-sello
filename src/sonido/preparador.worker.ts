import { generarMuestra, type Muestras } from './preparacion';
import type { Clave } from './sintesis/banco';
import { Turnos } from './turnos';

const canal = globalThis as unknown as {
  onmessage: (evento: MessageEvent<Clave>) => void;
  postMessage(muestras: Muestras | undefined | null, transferibles?: Transferable[]): void;
};

canal.onmessage = evento => {
  void generarMuestra(evento.data, new Turnos()).then(muestras => {
    if (muestras) canal.postMessage(muestras, muestras.map(canal => canal.buffer));
    else canal.postMessage(undefined);
  }).catch(() => canal.postMessage(null));
};
