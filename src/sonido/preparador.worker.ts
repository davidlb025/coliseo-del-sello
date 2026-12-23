import { generarMuestra } from './preparacion';
import type { Clave } from './sintesis/banco';
import { Turnos } from './turnos';

const canal = globalThis as unknown as {
  onmessage: (evento: MessageEvent<Clave>) => void;
  postMessage(muestras: Float32Array | undefined | null, transferibles?: Transferable[]): void;
};

canal.onmessage = evento => {
  void generarMuestra(evento.data, new Turnos()).then(muestras => {
    if (muestras) canal.postMessage(muestras, [muestras.buffer]);
    else canal.postMessage(undefined);
  }).catch(() => canal.postMessage(null));
};
