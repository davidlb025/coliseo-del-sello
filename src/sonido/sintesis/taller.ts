// Taller de sonido: una toma estéreo, curvas que se mueven y las piezas con las que se hace la materia.
import { FRECUENCIA } from './dsp';

const TAU = 2 * Math.PI;
/** Cada cuántas muestras se recalculan curvas y filtros. */
const PASO = 32;
/** Fundido con el que una capa continua se muerde la cola en un bucle. */
const SOLAPE = 0.5;

/** Punto de una curva: segundo, valor y curvatura del tramo que llega a él (0 recta, >0 rápida al principio). */
export type Punto = readonly [number, number, number?];
export type Curva = number | readonly Punto[];

export class Azar {
  private s: number;
  constructor(semilla: number) {
    this.s = semilla | 0 || 1;
    for (let i = 0; i < 8; i++) this.uno();
  }
  /** 0 a 1. */
  uno(): number {
    let s = this.s;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.s = s;
    return (s >>> 0) / 4294967296;
  }
  entre(a: number, b: number): number { return a + (b - a) * this.uno(); }
  /** Reparte por igual entre octavas. */
  hz(a: number, b: number): number { return a * (b / a) ** this.uno(); }
  signo(): number { return this.uno() * 2 - 1; }
}

export function valor(curva: Curva, t: number, exponencial = false): number {
  if (typeof curva === 'number') return curva;
  if (t <= curva[0][0]) return curva[0][1];
  for (let i = 1; i < curva.length; i++) {
    const [t1, v1, k = 0] = curva[i];
    if (t >= t1) continue;
    const [t0, v0] = curva[i - 1];
    let u = (t - t0) / (t1 - t0);
    if (k) u = (1 - Math.exp(-k * u)) / (1 - Math.exp(-k));
    return exponencial && v0 > 0 && v1 > 0 ? v0 * (v1 / v0) ** u : v0 + (v1 - v0) * u;
  }
  return curva[curva.length - 1][1];
}

/** Valores de una curva cada PASO muestras. */
function tabla(curva: Curva, n: number, exponencial = false): Float32Array {
  const salida = new Float32Array(Math.ceil(n / PASO) + 2);
  for (let i = 0; i < salida.length; i++) salida[i] = valor(curva, i * PASO / FRECUENCIA, exponencial);
  return salida;
}

/** Vaivén irregular de media 0, como el del aire y el fuego: tres octavas de azar suavizado. */
function vaiven(azar: Azar, hz: number, n: number): Float32Array {
  const salida = new Float32Array(Math.ceil(n / PASO) + 2);
  for (let octava = 0; octava < 3; octava++) {
    const avance = hz * 2 ** octava * PASO / FRECUENCIA;
    let a = azar.signo();
    let b = azar.signo();
    let fase = azar.uno();
    for (let i = 0; i < salida.length; i++) {
      salida[i] += (a + (b - a) * fase * fase * (3 - 2 * fase)) * 0.62 ** octava;
      fase += avance;
      while (fase >= 1) {
        fase--;
        a = b;
        b = azar.signo();
      }
    }
  }
  return salida;
}

export class Toma {
  readonly izq: Float32Array;
  readonly der: Float32Array;
  readonly azar: Azar;
  readonly n: number;
  /** `bucle`: lo que se sale por el final entra por el principio, así que no hay costura. */
  constructor(readonly segundos: number, semilla: number, readonly bucle = false) {
    this.n = Math.round(segundos * FRECUENCIA);
    this.izq = new Float32Array(this.n);
    this.der = new Float32Array(this.n);
    this.azar = new Azar(semilla);
  }

  /** Suma una pieza mono en `t0`; `pan` de -1 a 1. */
  poner(x: Float32Array, t0: number, nivel: number, pan = 0): void {
    const angulo = (Math.max(-1, Math.min(1, pan)) + 1) * Math.PI / 4;
    this.ponerPar(x, x, t0, nivel * Math.cos(angulo) * Math.SQRT2, nivel * Math.sin(angulo) * Math.SQRT2);
  }

  ponerPar(a: Float32Array, b: Float32Array, t0: number, nivelA: number, nivelB = nivelA): void {
    let j = Math.round(t0 * FRECUENCIA);
    if (this.bucle) j = ((j % this.n) + this.n) % this.n;
    for (let i = 0; i < a.length; i++, j++) {
      if (j >= this.n) {
        if (!this.bucle) return;
        j = 0;
      }
      if (j < 0) continue;
      this.izq[j] += a[i] * nivelA;
      this.der[j] += b[i] * nivelB;
    }
  }

  /** Duración real de una capa continua que debe llenar la toma: en bucle, un poco más para fundirse consigo misma. */
  continuo(): number { return this.segundos + (this.bucle ? SOLAPE : 0); }

  /** Suma una capa larga. En bucle, sus extremos se cruzan con potencia constante. */
  ponerCapa(a: Float32Array, b: Float32Array, t0: number, nivel: number): void {
    if (this.bucle && a.length > this.n) {
      const solape = a.length - this.n;
      for (let i = 0; i < solape; i++) {
        const u = (i + 0.5) / solape * Math.PI / 2;
        a[i] *= Math.sin(u);
        a[this.n + i] *= Math.cos(u);
        if (a !== b) {
          b[i] *= Math.sin(u);
          b[this.n + i] *= Math.cos(u);
        }
      }
    }
    this.ponerPar(a, b, t0, nivel);
  }
}

export type Filtro = 'bajo' | 'banda' | 'alto';

export interface Soplo {
  t0?: number;
  largo?: number;
  nivel: number;
  /** Volumen a lo largo del tiempo. */
  env?: Curva;
  hz: Curva;
  q?: number;
  filtro?: Filtro;
  /** 0 blanco (aire, chispa), 1 rosa (viento, agua), 2 pardo (rugido). */
  color?: 0 | 1 | 2;
  /** 0 mono, 1 cada oído el suyo. */
  ancho?: number;
  pan?: Curva;
  /** Turbulencia: veces por segundo y cuánto mueve el volumen y el filtro. */
  agita?: { hz: number; volumen?: number; filtro?: number };
  /** Saturación suave: espesa los graves para que se oigan en altavoces pequeños. */
  fuerza?: number;
  /** Dos filtros seguidos: más definido. */
  doble?: boolean;
}

/** Aire en movimiento: ruido por un filtro que se mueve. Es la base del fuego, el viento, la espuma y el retumbo. */
export function soplo(t: Toma, s: Soplo): void {
  const largo = s.largo ?? t.continuo();
  const n = Math.round(largo * FRECUENCIA);
  const { azar } = t;
  const env = tabla(s.env ?? 1, n);
  const hz = tabla(s.hz, n, true);
  const pan = tabla(s.pan ?? 0, n);
  const agita = s.agita ? vaiven(azar, s.agita.hz, n) : undefined;
  const hondoV = s.agita?.volumen ?? 0.4;
  const hondoF = s.agita?.filtro ?? 0.3;
  const k = 1 / (s.q ?? 0.8);
  const color = s.color ?? 1;
  const filtro = s.filtro ?? 'banda';
  const etapas = s.doble ? 2 : 1;
  const ancho = s.ancho ?? 0.8;
  const fuerza = s.fuerza ?? 0;
  const ceros = 1 / Math.sqrt(1 + ancho * ancho);
  const canales = [new Float32Array(n), new Float32Array(n)];
  const estados = canales.map(() => [0, 0, 0, 0]);
  const centro = new Float32Array(PASO);
  const lados = new Float32Array(PASO);
  const ruido = (f: number[]): number => {
    const w = azar.uno() * 2 - 1;
    if (color === 0) return w;
    if (color === 1) {
      f[0] = 0.99765 * f[0] + w * 0.099046;
      f[1] = 0.963 * f[1] + w * 0.2965164;
      f[2] = 0.57 * f[2] + w * 1.0526913;
      return (f[0] + f[1] + f[2] + w * 0.1848) * 0.42;
    }
    f[3] = 0.9965 * f[3] + w * 0.09;
    return f[3];
  };
  const colores = [[0, 0, 0, 0], [0, 0, 0, 0]];
  let pedida = 1e-9;
  let lograda = 1e-9;
  for (let bloque = 0, i = 0; i < n; bloque++, i += PASO) {
    const v = agita ? agita[bloque] : 0;
    const e0 = env[bloque] * Math.max(0, 1 + v * hondoV);
    const v1 = agita ? agita[bloque + 1] : 0;
    const e1 = env[bloque + 1] * Math.max(0, 1 + v1 * hondoV);
    const f = Math.min(18000, Math.max(20, hz[bloque] * 2 ** (v * hondoF)));
    const g = Math.tan(Math.PI * f / FRECUENCIA);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const fin = Math.min(PASO, n - i);
    for (let j = 0; j < fin; j++) {
      centro[j] = ruido(colores[0]);
      lados[j] = ancho ? ruido(colores[1]) : 0;
    }
    const angulo = (Math.max(-1, Math.min(1, pan[bloque])) + 1) * Math.PI / 4;
    for (let c = 0; c < 2; c++) {
      const signo = c ? -ancho : ancho;
      const oido = (c ? Math.sin(angulo) : Math.cos(angulo)) * Math.SQRT2;
      const z = estados[c];
      const salida = canales[c];
      for (let j = 0; j < fin; j++) {
        let x = (centro[j] + signo * lados[j]) * ceros;
        for (let etapa = 0; etapa < etapas; etapa++) {
          const o = etapa * 2;
          const v3 = x - z[o + 1];
          const banda = a1 * z[o] + a2 * v3;
          const bajo = z[o + 1] + a2 * z[o] + a3 * v3;
          z[o] = 2 * banda - z[o];
          z[o + 1] = 2 * bajo - z[o + 1];
          x = filtro === 'bajo' ? bajo : filtro === 'banda' ? banda * k : x - k * banda - bajo;
        }
        const e = e0 + (e1 - e0) * j / PASO;
        if (!c) pedida += e * e;
        x *= e;
        lograda += x * x;
        salida[i + j] = x * oido;
      }
    }
  }
  // Un filtro estrecho deja pasar menos que uno ancho: se iguala aquí, así `nivel` significa siempre lo mismo.
  const g = 0.3 * Math.sqrt(2 * pedida / lograda);
  for (const x of canales) {
    for (let i = 0; i < n; i++) x[i] = fuerza ? Math.tanh(x[i] * g * (1 + fuerza)) / (1 + fuerza * 0.55) : x[i] * g;
  }
  t.ponerCapa(canales[0], canales[1], s.t0 ?? 0, s.nivel);
}

/** Golpe grave: baja de `hz` a `fin` como un parche de tambor, con armónicos para altavoces pequeños. */
export function golpe(t: Toma, g: {
  t0?: number; hz: number; fin: number; caida: number; nivel: number; fuerza?: number; baja?: number; pan?: number; ataque?: number;
  /** Un segundo golpe, dos octavas largas por encima: lo que se oye donde no hay graves. */
  medio?: number;
}): void {
  const n = Math.round(Math.min(g.caida * 7, 1.6) * FRECUENCIA);
  const x = new Float32Array(n);
  const fuerza = g.fuerza ?? 1.2;
  const baja = Math.exp(-1 / ((g.baja ?? 0.035) * FRECUENCIA));
  const cae = Math.exp(-1 / (g.caida * FRECUENCIA));
  const ataque = (g.ataque ?? 0.0025) * FRECUENCIA;
  let extra = g.hz - g.fin;
  let e = 1;
  let fase = 0;
  for (let i = 0; i < n; i++) {
    fase += TAU * (g.fin + extra) / FRECUENCIA;
    extra *= baja;
    e *= cae;
    const s = Math.sin(fase) + 0.22 * Math.sin(2 * fase + 0.6);
    const sube = i < ataque ? 0.5 - 0.5 * Math.cos(Math.PI * i / ataque) : 1;
    const baja2 = i > n - 400 ? (n - i) / 400 : 1;
    x[i] = Math.tanh(s * e * (1 + fuerza)) / Math.tanh(1 + fuerza) * sube * baja2;
  }
  t.poner(x, g.t0 ?? 0, g.nivel * 0.62, g.pan);
  if (g.medio) golpe(t, { ...g, hz: g.hz * 2.3, fin: Math.max(210, g.fin * 3.2), caida: g.caida * 0.55, nivel: g.nivel * g.medio, medio: 0 });
}

/** Modo de un cuerpo que resuena: proporción de tono, fuerza y segundos que tarda en apagarse. */
export type Modo = readonly [number, number, number];

/**
 * Un objeto golpeado: un chasquido de ruido hace sonar sus modos. Con caídas de milésimas es piedra;
 * de décimas, cristal o metal.
 */
export function resonar(t: Toma, r: {
  t0?: number; hz: number; modos: readonly Modo[]; nivel: number; pan?: number;
  /** Segundos de roce del golpe: corto, duro; largo, blando. */
  roce?: number; crudo?: number; desorden?: number;
}): void {
  const { azar } = t;
  const maximo = r.modos.reduce((m, [, , d]) => Math.max(m, d), 0);
  const n = Math.round((maximo * 6 + (r.roce ?? 0.002) * 4) * FRECUENCIA);
  const x = new Float32Array(n);
  const roce = Math.max(2, Math.round((r.roce ?? 0.002) * FRECUENCIA));
  const excita = new Float32Array(Math.min(n, roce * 5));
  let suave = 0;
  for (let i = 0; i < excita.length; i++) {
    suave += 0.55 * (azar.signo() - suave);
    excita[i] = suave * Math.exp(-i / roce) * Math.min(1, i / 12);
  }
  const desorden = r.desorden ?? 0.04;
  for (const [ratio, fuerza, caida] of r.modos) {
    const hz = r.hz * ratio * (1 + azar.signo() * desorden);
    if (hz > 15000) continue;
    const d = caida * (1 + azar.signo() * 0.2);
    const radio = Math.exp(-1 / (d * FRECUENCIA));
    const c1 = 2 * radio * Math.cos(TAU * hz / FRECUENCIA);
    const c2 = -radio * radio;
    const g = fuerza * Math.sin(TAU * hz / FRECUENCIA) * 0.9 + fuerza * 0.012;
    const hasta = Math.min(n, Math.round(d * 6 * FRECUENCIA) + excita.length);
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < hasta; i++) {
      const y = (i < excita.length ? excita[i] * g : 0) + c1 * y1 + c2 * y2;
      y2 = y1;
      y1 = y;
      x[i] += y;
    }
  }
  // El mismo pico para cualquier combinación de modos: así `nivel` significa siempre lo mismo.
  let pico = 1e-9;
  for (let i = 0; i < n; i++) pico = Math.max(pico, Math.abs(x[i]));
  let picoCrudo = 1e-9;
  for (let i = 0; i < excita.length; i++) picoCrudo = Math.max(picoCrudo, Math.abs(excita[i]));
  const crudo = (r.crudo ?? 0.25) / picoCrudo;
  for (let i = 0; i < n; i++) x[i] = x[i] / pico + (i < excita.length ? excita[i] * crudo : 0);
  for (let i = Math.max(0, n - 300); i < n; i++) x[i] *= (n - i) / 300;
  t.poner(x, r.t0 ?? 0, r.nivel, r.pan);
}

/** Instantes al azar entre `t0` y `t0 + largo` con una densidad (sucesos por segundo) que puede cambiar. */
export function sucesos(t: Toma, t0: number, largo: number, densidad: Curva, hacer: (cuando: number, u: number) => void): void {
  const tope = typeof densidad === 'number' ? densidad : densidad.reduce((m, p) => Math.max(m, p[1]), 0);
  if (tope <= 0) return;
  for (let s = 0; ;) {
    s -= Math.log(1 - t.azar.uno() * 0.99999) / tope;
    if (s >= largo) return;
    if (t.azar.uno() * tope < valor(densidad, s)) hacer(t0 + s, s / largo);
  }
}

/** Oscilador con una onda dibujada: `fuerzas` son los armónicos. */
export function onda(fuerzas: (armonico: number) => number, armonicos: number): Float32Array {
  const tablaOnda = new Float32Array(2049);
  for (let h = 1; h <= armonicos; h++) {
    const f = fuerzas(h);
    if (f < 1e-4) continue;
    const fase = h * h * 0.7;
    for (let i = 0; i < 2049; i++) tablaOnda[i] += f * Math.sin(TAU * h * i / 2048 + fase);
  }
  let pico = 1e-9;
  for (const x of tablaOnda) pico = Math.max(pico, Math.abs(x));
  return tablaOnda.map(x => x / pico);
}

/** Toca una onda con tono y volumen que se mueven. `tiembla`: vibrato irregular. */
export function tocar(t: Toma, o: {
  onda: Float32Array; t0?: number; largo?: number; hz: Curva; env?: Curva; nivel: number; pan?: number;
  tiembla?: { hz: number; hondo: number };
}): void {
  const n = Math.round((o.largo ?? t.continuo()) * FRECUENCIA);
  const hz = tabla(o.hz, n, true);
  const env = tabla(o.env ?? 1, n);
  const x = new Float32Array(n);
  const tiembla = o.tiembla;
  const deriva = tiembla ? vaiven(t.azar, tiembla.hz * 0.35, n) : undefined;
  let fase = t.azar.uno();
  let faseV = t.azar.uno();
  for (let bloque = 0, i = 0; i < n; bloque++, i += PASO) {
    let f = hz[bloque];
    if (tiembla) {
      faseV += tiembla.hz * PASO / FRECUENCIA;
      f *= 1 + tiembla.hondo * (Math.sin(TAU * faseV) + deriva![bloque] * 0.6);
    }
    const avance = f / FRECUENCIA;
    const fin = Math.min(PASO, n - i);
    for (let j = 0; j < fin; j++) {
      fase += avance;
      if (fase >= 1) fase--;
      const p = fase * 2048;
      const e = p | 0;
      const y = o.onda[e] + (o.onda[e + 1] - o.onda[e]) * (p - e);
      x[i + j] = y * (env[bloque] + (env[bloque + 1] - env[bloque]) * j / PASO);
    }
  }
  const angulo = ((o.pan ?? 0) + 1) * Math.PI / 4;
  const copia = t.bucle ? x.slice() : x;
  for (let i = 0; i < n; i++) {
    const y = x[i];
    x[i] = y * Math.cos(angulo) * Math.SQRT2;
    if (copia !== x) copia[i] = y * Math.sin(angulo) * Math.SQRT2;
  }
  if (copia !== x) t.ponerCapa(x, copia, o.t0 ?? 0, o.nivel);
  else t.ponerPar(x, x, o.t0 ?? 0, o.nivel, o.nivel * Math.tan(angulo));
}

// ───── Medida y acabado ─────

/** Bicuadrático en el sitio. En bucle se calienta antes con el final, para que no haya costura. */
function filtrar(x: Float32Array, [b0, b1, b2, a1, a2]: readonly number[], bucle: boolean): void {
  let z1 = 0;
  let z2 = 0;
  for (let i = bucle ? Math.max(0, x.length - 22050) : x.length; i < x.length; i++) {
    const y = b0 * x[i] + z1;
    z1 = b1 * x[i] - a1 * y + z2;
    z2 = b2 * x[i] - a2 * y;
  }
  for (let i = 0; i < x.length; i++) {
    const e = x[i];
    const y = b0 * e + z1;
    z1 = b1 * e - a1 * y + z2;
    z2 = b2 * e - a2 * y;
    x[i] = y;
  }
}

/** Coeficientes de campana (gana dB en `hz`), paso alto o estante de agudos. */
function filtro(tipo: 'campana' | 'alto' | 'estante', hz: number, q: number, db = 0): number[] {
  const w = TAU * hz / FRECUENCIA;
  const c = Math.cos(w);
  const a = 10 ** (db / 40);
  const alfa = Math.sin(w) / (2 * q);
  let b: number[];
  let d: number[];
  if (tipo === 'campana') {
    b = [1 + alfa * a, -2 * c, 1 - alfa * a];
    d = [1 + alfa / a, -2 * c, 1 - alfa / a];
  } else if (tipo === 'alto') {
    b = [(1 + c) / 2, -(1 + c), (1 + c) / 2];
    d = [1 + alfa, -2 * c, 1 - alfa];
  } else {
    const r = 2 * Math.sqrt(a) * alfa;
    b = [a * (a + 1 + (a - 1) * c + r), -2 * a * (a - 1 + (a + 1) * c), a * (a + 1 + (a - 1) * c - r)];
    d = [a + 1 - (a - 1) * c + r, 2 * (a - 1 - (a + 1) * c), a + 1 - (a - 1) * c - r];
  }
  return [b[0] / d[0], b[1] / d[0], b[2] / d[0], d[1] / d[0], d[2] / d[0]];
}

const PESO_K = [filtro('estante', 1500, 0.707, 4), filtro('alto', 38, 0.5)];

/** Volumen percibido (dB, ponderación K) del momento más fuerte: 100 ms, o la media entera en un bucle. */
export function sonoridad(canales: readonly Float32Array[], entero = false): number {
  const n = canales[0].length;
  const ventana = entero ? n : Math.min(n, Math.round(0.1 * FRECUENCIA));
  const energia = new Float32Array(n);
  for (const canal of canales) {
    const x = canal.slice();
    for (const f of PESO_K) filtrar(x, f, entero);
    for (let i = 0; i < n; i++) energia[i] += x[i] * x[i] / canales.length;
  }
  let suma = 0;
  let maximo = 0;
  for (let i = 0; i < n; i++) {
    suma += energia[i];
    if (i >= ventana) suma -= energia[i - ventana];
    maximo = Math.max(maximo, suma);
  }
  return 10 * Math.log10(maximo / ventana + 1e-12);
}

export const TECHO = 0.89;
/** Deja intacto lo que cabe y dobla con suavidad lo que no. */
const doblar = (x: number): number => {
  const m = Math.abs(x);
  if (m <= 0.6) return x;
  return Math.sign(x) * (0.6 + (TECHO - 0.6) * Math.tanh((m - 0.6) / (TECHO - 0.6)));
};

/**
 * Acabado común: sin graves inútiles, un poco menos de 2-5 kHz, volumen percibido pedido, sin recortes y sin
 * silencio sobrante. `mono`: para lo que siempre se coloca en el espacio; ocupa la mitad.
 */
export function acabar(t: Toma, db: number, mono = false): Float32Array[] {
  let canales = [t.izq, t.der];
  if (mono) {
    const m = t.izq;
    for (let i = 0; i < t.n; i++) m[i] = (m[i] + t.der[i]) * Math.SQRT1_2;
    canales = [m];
  }
  const cadena = [filtro('alto', 32, 0.707), filtro('campana', 3100, 0.7, -3), filtro('estante', 9500, 0.707, -3)];
  for (const x of canales) for (const f of cadena) filtrar(x, f, t.bucle);
  let pico = 1e-9;
  for (const x of canales) for (const y of x) pico = Math.max(pico, Math.abs(y));
  const g = Math.min(10 ** ((db - sonoridad(canales, t.bucle)) / 20), 1.7 / pico);
  let ultimo = t.bucle ? t.n - 1 : 0;
  for (const x of canales) {
    for (let i = 0; i < x.length; i++) {
      x[i] = doblar(x[i] * g);
      if (i > ultimo && Math.abs(x[i]) > 0.0012) ultimo = i;
    }
  }
  if (t.bucle) return canales;
  const n = Math.min(t.n, ultimo + 1500);
  return canales.map(x => {
    const y = x.slice(0, n);
    for (let i = 0; i < 40; i++) y[i] *= i / 40;
    for (let i = 0; i < 1400; i++) y[n - 1 - i] *= i / 1400;
    return y;
  });
}
