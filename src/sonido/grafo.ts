// Mesa de mezclas de Web Audio: canales, reverberación del Coliseo y limitador. La usan el juego y la página de escucha.
import type { Canal } from './eventos';
import type { Volumenes } from './index';

/** Cuánto se oye la sala: cerca, un poco; lejos llega sobre todo lo que devuelve la piedra. */
export const reverberacion = (d: number) => 0.24 + 0.8 * Math.min(1, d / 28);

export interface Grafo {
  contexto: AudioContext;
  principal: GainNode;
  buses: Record<Canal, GainNode>;
  mezcla: GainNode;
  avisos: GainNode;
  /** Aparta un instante todo lo demás cuando aciertas o te dan. */
  aparte: GainNode;
  /** Acierto y daño recibido: directos, por delante de la mezcla. */
  delante: GainNode;
  /** Reverberación del Coliseo, con una entrada por canal para respetar sus volúmenes. */
  sala?: { eco: ConvolverNode; entradas: Record<'efectos' | 'ambiente', GainNode> };
}

export function suavizar(parametro: AudioParam, objetivo: number, ahora: number, constante: number): void {
  parametro.cancelScheduledValues(ahora);
  parametro.setTargetAtTime(objetivo, ahora, constante);
}

export function crearGrafo(contexto: AudioContext, volumen: Volumenes): Grafo {
  const principal = contexto.createGain();
  const compresor = contexto.createDynamicsCompressor();
  compresor.threshold.value = -13;
  compresor.knee.value = 11;
  compresor.ratio.value = 11;
  compresor.attack.value = 0.002;
  compresor.release.value = 0.13;
  const techo = contexto.createWaveShaper();
  techo.curve = Float32Array.from({ length: 2049 }, (_, i) =>
    0.94 * Math.tanh((i / 1024 - 1) / 0.94));
  principal.connect(compresor);
  compresor.connect(techo);
  techo.connect(contexto.destination);
  principal.gain.value = volumen.silencio ? 0 : volumen.general;
  const buses = { efectos: contexto.createGain(), ambiente: contexto.createGain(), interfaz: contexto.createGain() };
  const mezcla = contexto.createGain();
  const avisos = contexto.createGain();
  const aparte = contexto.createGain();
  const delante = contexto.createGain();
  mezcla.gain.value = 1;
  aparte.gain.value = 1;
  delante.gain.value = volumen.efectos;
  avisos.gain.value = volumen.efectos;
  mezcla.connect(aparte);
  aparte.connect(principal);
  delante.connect(principal);
  avisos.connect(principal);
  for (const canal of Object.keys(buses) as Canal[]) {
    buses[canal].gain.value = volumen[canal];
    buses[canal].connect(mezcla);
  }
  let sala: Grafo['sala'];
  if (typeof contexto.createConvolver === 'function') {
    const eco = contexto.createConvolver();
    eco.normalize = false;
    eco.connect(mezcla);
    const entradas = { efectos: contexto.createGain(), ambiente: contexto.createGain() };
    for (const canal of ['efectos', 'ambiente'] as const) {
      entradas[canal].gain.value = volumen[canal];
      entradas[canal].connect(eco);
    }
    sala = { eco, entradas };
  }
  return { contexto, principal, buses, mezcla, avisos, aparte, delante, sala };
}
