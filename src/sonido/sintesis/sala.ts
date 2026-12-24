// La piedra del Coliseo: respuesta de una arena abierta al cielo, con gradas que devuelven el sonido.
import { FRECUENCIA } from './dsp';
import { Azar } from './taller';

const LARGO = 1.45;
/** Hasta dónde llega cada franja y cuánto tarda en apagarse: el aire y la piedra se comen antes los agudos. */
const FRANJAS = [
  { hasta: 220, segundos: 1.15, nivel: 0.55 }, { hasta: 700, segundos: 1.35, nivel: 1 }, { hasta: 2000, segundos: 1.15, nivel: 0.85 },
  { hasta: 5000, segundos: 0.75, nivel: 0.5 }, { hasta: 11000, segundos: 0.38, nivel: 0.24 },
];
/** Primeros rebotes en muro y gradas: segundos, fuerza y lado. */
const REBOTES = [
  [0.013, 0.5, -0.6], [0.019, 0.44, 0.7], [0.027, 0.4, 0.2], [0.034, 0.36, -0.8], [0.043, 0.3, 0.5], [0.052, 0.27, -0.3], [0.067, 0.22, 0.8], [0.081, 0.18, -0.7],
];

export function* respuestaSala(semilla = 0x5e110): Generator<void, Float32Array[]> {
  const n = Math.round(LARGO * FRECUENCIA);
  const salida = [new Float32Array(n), new Float32Array(n)];
  const azar = new Azar(semilla);
  for (const [canal, x] of salida.entries()) {
    let previa = 40;
    for (const { hasta, segundos, nivel } of FRANJAS) {
      const alto = 1 - Math.exp(-2 * Math.PI * hasta / FRECUENCIA);
      const bajo = 1 - Math.exp(-2 * Math.PI * previa / FRECUENCIA);
      previa = hasta;
      // -60 dB al cabo de `segundos`.
      const cae = Math.exp(-6.9 / (segundos * FRECUENCIA));
      const compensa = nivel / Math.sqrt(alto);
      let e = 1;
      let a = 0;
      let a2 = 0;
      let b = 0;
      for (let i = 0; i < n; i++) {
        a += alto * (azar.signo() - a);
        a2 += alto * (a - a2);
        b += bajo * (a2 - b);
        // La cola se va formando: primero se oyen los rebotes sueltos.
        const forma = Math.min(1, Math.max(0, (i / FRECUENCIA - 0.01) / 0.07));
        x[i] += (a2 - b) * e * compensa * forma * 0.3;
        e *= cae;
      }
      yield;
    }
    for (const [s, fuerza, lado] of REBOTES) {
      const inicio = Math.round((s + (canal ? 0.0006 : 0) * lado) * FRECUENCIA);
      const oido = fuerza * (canal ? 1 + lado * 0.7 : 1 - lado * 0.7);
      let suave = 0;
      for (let i = 0; i < 90; i++) {
        suave += 0.35 * ((i < 26 ? azar.signo() * (1 - i / 26) : 0) - suave);
        x[inicio + i] += suave * oido * 0.75;
      }
    }
    for (let i = 0; i < 4000; i++) x[n - 1 - i] *= i / 4000;
  }
  // Energía unidad: el nivel de la reverberación lo decide solo el envío.
  const energia = salida.reduce((s, x) => s + x.reduce((q, y) => q + y * y, 0), 0) / 2;
  const g = 1 / Math.sqrt(energia);
  return salida.map(x => x.map(y => y * g));
}
