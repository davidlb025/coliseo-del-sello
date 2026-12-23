export const FRECUENCIA = 44100;
const TAU = 2 * Math.PI;
const BLOQUE = 512;

export function azar(semilla: number): () => number {
  let estado = semilla | 0 || 1;
  return () => {
    estado ^= estado << 13;
    estado ^= estado >>> 17;
    estado ^= estado << 5;
    return (estado >>> 0) / 4294967296;
  };
}

export function semillaDe(nombre: string): number {
  let valor = 5381;
  for (const letra of nombre) valor = Math.imul(valor, 33) ^ letra.charCodeAt(0);
  return valor;
}

export interface Capa {
  inicio?: number;
  largo: number;
  ataque: number;
  nivel: number;
  hz: number;
  fin?: number;
  modos?: readonly number[];
  fm?: number;
  ruido?: number;
  banda?: number;
  bandaFin?: number;
  pulso?: number;
  caida?: number;
}

export interface Receta {
  largo: number;
  nivel: number;
  capas: readonly Capa[];
  sala?: number;
}

const alfa = (hz: number) => 1 - Math.exp(-TAU * hz / FRECUENCIA);
const suave = (x: number) => x * x * (3 - 2 * x);

function* dibujar(
  muestras: Float32Array, capa: Capa, aleatorio: () => number, color: number,
): Generator<void> {
  const inicio = Math.round((capa.inicio ?? 0) * FRECUENCIA);
  const n = Math.min(muestras.length - inicio, Math.round(capa.largo * FRECUENCIA));
  const ataque = Math.max(2, capa.ataque * FRECUENCIA);
  const cola = Math.max(2, Math.min(n * 0.4, FRECUENCIA * 0.065));
  const modos = capa.modos ?? [1];
  const ruido = capa.ruido ?? 0;
  const banda = capa.banda ?? 950;
  const cambio = (capa.bandaFin ?? banda) - banda;
  const base = capa.hz * color;
  const deriva = (capa.fin ?? capa.hz) * color - base;
  let fase = 0;
  let modulador = 0;
  let lento = 0;
  let rapido = 0;
  let corteAlto = alfa(banda);
  let corteBajo = alfa(banda * 0.26);
  for (let i = 0; i < n; i++) {
    if (i % BLOQUE === 0) {
      corteAlto = alfa(banda + cambio * i / n);
      corteBajo = alfa((banda + cambio * i / n) * 0.26);
      yield;
    }
    const u = i / n;
    const hz = base + deriva * suave(u);
    fase += TAU * hz / FRECUENCIA;
    modulador += TAU * hz * 1.503 / FRECUENCIA;
    let tono = 0;
    const fm = (capa.fm ?? 0) * (1 - 0.7 * u);
    const desviacion = fm ? fm * Math.sin(modulador) : 0;
    for (let m = 0; m < modos.length; m++) {
      tono += Math.sin(fase * modos[m] + desviacion) / (1 + m * (1.3 + 3 * u));
    }
    let textura = 0;
    if (ruido) {
      const blanco = aleatorio() * 2 - 1;
      rapido += corteAlto * (blanco - rapido);
      lento += corteBajo * (blanco - lento);
      textura = (rapido - lento) * 3.2;
    }
    const borde = suave(Math.min(1, i / ataque, (n - i - 1) / cola));
    const pulso = capa.pulso ? 0.62 + 0.38 * Math.cos(TAU * capa.pulso * i / FRECUENCIA) : 1;
    const env = borde * Math.exp(-(capa.caida ?? 2.4) * u) * pulso;
    muestras[inicio + i] += capa.nivel * env * (tono * (1 - ruido) + textura * ruido);
  }
}

export function* sintetizar(receta: Receta, semilla: number): Generator<void, Float32Array> {
  const muestras = new Float32Array(Math.round(receta.largo * FRECUENCIA));
  const aleatorio = azar(semilla);
  const color = 0.98 + aleatorio() * 0.04;
  for (const capa of receta.capas) yield* dibujar(muestras, capa, aleatorio, color);

  // Reflexiones tempranas dispersas. El recorrido inverso conserva la señal seca de cada toma.
  const ecos = [0.019, 0.034, 0.057, 0.083].map(t => Math.round(t * FRECUENCIA));
  const sala = receta.sala ?? 0.19;
  for (let i = muestras.length - 1; i >= 0; i--) {
    if (i % BLOQUE === 0) yield;
    let reflejo = 0;
    for (let j = 0; j < ecos.length; j++) {
      const retardo = ecos[j];
      if (i > retardo) reflejo += (muestras[i - retardo] + muestras[i - retardo - 1]) / (3 + j);
    }
    muestras[i] += sala * reflejo;
  }
  let continua = 0;
  let agudos = 0;
  let salida = 0;
  let escucha = 0;
  let energia = 0;
  let maxEnergia = 0;
  let pico = 0;
  let suma = 0;
  const pasoAlto = alfa(28);
  const pasoBajo = alfa(4250);
  const pasoFinal = alfa(6200);
  const ponderacion = alfa(220);
  const ventana = alfa(6);
  const largo = muestras.length;
  for (let i = 0; i < largo; i++) {
    if (i % BLOQUE === 0) yield;
    const valor = muestras[i];
    continua += pasoAlto * (valor - continua);
    agudos += pasoBajo * (valor - continua - agudos);
    salida += pasoFinal * (agudos - salida);
    const borde = suave(Math.min(1, i / 80, (largo - i - 1) / 1100));
    const x = Math.tanh(salida) * borde;
    escucha += ponderacion * (x - escucha);
    const ponderada = x - escucha;
    energia += ventana * (ponderada * ponderada - energia);
    maxEnergia = Math.max(maxEnergia, energia);
    pico = Math.max(pico, Math.abs(x));
    suma += x;
    muestras[i] = x;
  }
  const ganancia = Math.min(receta.nivel / Math.max(0.0001, Math.sqrt(maxEnergia)), 0.87 / Math.max(0.0001, pico));
  // Quita la media con una ventana de área conocida para conservar ambos extremos en cero.
  const media = suma / ((largo - 1) / 2);
  const paso = TAU / (largo - 1);
  for (let i = 0; i < largo; i++) {
    if (i % BLOQUE === 0) yield;
    muestras[i] = ganancia * (muestras[i] - media * (0.5 - 0.5 * Math.cos(i * paso)));
  }
  muestras[0] = 0;
  muestras[largo - 1] = 0;
  return muestras;
}

export function completar<T>(trabajo: Generator<void, T>): T {
  let paso = trabajo.next();
  while (!paso.done) paso = trabajo.next();
  return paso.value;
}
