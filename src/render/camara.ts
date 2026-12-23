// Cámara sobre el hombro derecho. Cálculo puro, sin estado de la partida propio. La arena llega como dato:
// las puertas se miden en sus propios ejes, mire donde mire cada una.
import { ARENA, type Arena, type Puerta } from '../datos/arena';
import { SOLIDAS } from '../sim/barreras';
import { PUERTA, alzaDe, filasDe } from './coliseo';
import type { EstadoEstructura, Vec3 } from '../contratos';

export const ATRAS = 4;
export const LADO = 0.9;
export const ALTURA = 1.7;
const MARGEN = 0.25;
/** Cuánto antes de la elipse empieza la piedra en los pilares de la puerta; su hueco es muro a ras de la elipse. */
const PILAR = 0.75;
const VANO = 0;
/** Lo que queda la cara de una puerta por delante de la elipse. */
const CARA = 0.55;
/** En cuántos metros de costado se descuelga el brazo dentro del hueco: con menos, da un tirón al pasar andando. */
const RAMPA = 2.2;

export function direccion(yaw: number, pitch: number): Vec3 {
  return { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
}

/** Seno y coseno del giro de cada puerta y pedestal: se preguntan miles de veces por fotograma. */
const giros = new WeakMap<{ yaw: number }, { sen: number; cos: number }>();
function giro(o: { yaw: number }): { sen: number; cos: number } {
  let g = giros.get(o);
  if (!g) giros.set(o, g = { sen: Math.sin(o.yaw), cos: Math.cos(o.yaw) });
  return g;
}

/** Metros desde la cara de la puerta hacia su fondo (negativo: hacia la arena). */
function hondura(q: Puerta, x: number, z: number): number {
  const { sen, cos } = giro(q);
  return -((x - q.x) * sen + (z - q.z) * cos);
}
/** Metros desde el eje de la puerta, a un lado o a otro. */
function costado(q: Puerta, x: number, z: number): number {
  const { sen, cos } = giro(q);
  return Math.abs((x - q.x) * cos - (z - q.z) * sen);
}

/** Coordenadas de un punto en los ejes de un pedestal. */
function enPedestal(p: Arena['pedestales'][number], x: number, z: number): [number, number] {
  const { sen, cos } = giro(p);
  const dx = x - p.x;
  const dz = z - p.z;
  return [dx * cos - dz * sen, dx * sen + dz * cos];
}

/** Altura de la piedra que hay bajo un punto de fuera de la arena (muro y gradas). */
function alturaFuera(a: Arena, x: number, z: number): number {
  const filas = filasDe(a);
  for (let i = 0; i < filas; i++) {
    const f = CARA + i * 0.75;
    if ((x / (a.semiejeX + f - MARGEN)) ** 2 + (z / (a.semiejeZ + f - MARGEN)) ** 2 <= 1) {
      return a.muroAlto + i * 0.34 + (i ? 0.2 : 0); // en las gradas cuentan también las escaleras
    }
  }
  return 8.5 + alzaDe(a); // fachada exterior
}

/** Cilindros que frenan a la cámara. La Cúpula de Terra es hueca y el Pilar está debajo del mago. */
const REDONDAS = new Set(['golem-de-piedra']);

/** Distancia máxima en planta desde `pos` hasta donde llega una estructura de piedra; 0 si no lo es. */
function radioDe({ hechizo, forma: f }: EstadoEstructura): number {
  if (f.tipo === 'cilindro') return REDONDAS.has(hechizo) ? f.radio : 0;
  if (f.tipo === 'caja') return (f.ancho + f.fondo) / 2;
  return f.tipo === 'escalera' ? f.largo + f.ancho / 2 : 0; // la escalera empieza en `pos`
}

/** Puntos preguntados a la piedra desde el principio: la medida del coste que no depende del ordenador. */
export const cuenta = { sondeos: 0 };

export function obstruido(p: Vec3, estructuras: EstadoEstructura[], margen = MARGEN, arena: Arena = ARENA): boolean {
  cuenta.sondeos++;
  if (p.y < margen) return true;
  const enArena = (p.x / (arena.semiejeX - margen)) ** 2 + (p.z / (arena.semiejeZ - margen)) ** 2 <= 1;
  // Bloque de la puerta: pilares, dintel y frontón. El hueco cuenta como el muro que sigue: al túnel no se entra.
  // A más de 3 m por dentro del muro no llega ningún bloque de puerta.
  const hondo = (p.x / (arena.semiejeX - 3)) ** 2 + (p.z / (arena.semiejeZ - 3)) ** 2 <= 1;
  if (!hondo) for (const q of arena.puertas) {
    const lado = costado(q, p.x, p.z);
    const enVano = lado < PUERTA.medioAncho - margen && p.y < 4.4 - margen;
    if (hondura(q, p.x, p.z) > CARA - (enVano ? VANO : PILAR) - margen && lado < PUERTA.medioAncho + 1.9 && p.y < 7.6) return true;
  }
  if (!enArena && p.y < alturaFuera(arena, p.x, p.z) + margen) return true;
  // El palco de la arena de 3, sobre el muro del extremo sin puerta.
  if (arena.personas === 3 && p.x > arena.semiejeX + 0.1 - margen && Math.abs(p.z) < 4.5 + margen && p.y < 8) return true;
  const medio = arena.pedestalLado / 2 + margen;
  const lejos = medio * Math.SQRT2; // girado, su planta no pasa de la media diagonal
  for (const q of arena.pedestales) {
    if (p.y >= arena.pedestalAlto + 0.1 + margen) break;
    if (Math.abs(p.x - q.x) > lejos || Math.abs(p.z - q.z) > lejos) continue;
    const [x, z] = enPedestal(q, p.x, p.z);
    if (Math.abs(x) < medio && Math.abs(z) < medio) return true;
  }
  for (const e of estructuras) {
    const f = e.forma;
    if (f.tipo === 'esfera' || p.y >= e.pos.y + f.alto + margen || !radioDe(e)) continue;
    const dx = p.x - e.pos.x;
    const dz = p.z - e.pos.z;
    const alcance = radioDe(e) + margen * 2;
    if (Math.abs(dx) > alcance || Math.abs(dz) > alcance) continue;
    if (f.tipo === 'cilindro') {
      if (Math.hypot(dx, dz) < f.radio + margen) return true;
      continue;
    }
    const lateral = dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw);
    const frente = dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw);
    if (Math.abs(lateral) >= f.ancho / 2 + margen) continue;
    if (f.tipo === 'caja') {
      if (Math.abs(frente) < f.fondo / 2 + margen) return true;
    } else if (frente > -margen && frente < f.largo + margen) {
      // cada peldaño es un bloque: manda el más alto de los que alcanza el margen
      const peldano = Math.min(f.peldanos, Math.floor(((frente + margen) / f.largo) * f.peldanos) + 1);
      if (p.y < e.pos.y + (f.alto * peldano) / f.peldanos + margen) return true;
    }
  }
  return false;
}

/** Cilindro que ocupa el mago con sombrero, más un margen para el plano cercano. */
export function dentroDelMago(p: Vec3, pos: Vec3): boolean {
  return p.y < pos.y + 2.3 && Math.hypot(p.x - pos.x, p.z - pos.z) < 0.55;
}

const mezcla = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
});

/**
 * Atajo: ¿es seguro que en todo el tramo no hay piedra? Dentro de la elipse, sin llegar al bloque de
 * las puertas y lejos de pedestales y estructuras. Ante la duda responde que no.
 */
function despejado(a: Vec3, b: Vec3, estructuras: EstadoEstructura[], margen: number, arena: Arena): boolean {
  if (a.y < margen || b.y < margen) return false;
  const rx = arena.semiejeX - margen;
  const rz = arena.semiejeZ - margen;
  if ((a.x / rx) ** 2 + (a.z / rz) ** 2 > 1 || (b.x / rx) ** 2 + (b.z / rz) ** 2 > 1) return false;
  for (const q of arena.puertas) {
    if (Math.max(hondura(q, a.x, a.z), hondura(q, b.x, b.z)) > CARA - PILAR - margen) return false;
  }
  const x0 = Math.min(a.x, b.x);
  const x1 = Math.max(a.x, b.x);
  const z0 = Math.min(a.z, b.z);
  const z1 = Math.max(a.z, b.z);
  const toca = (x: number, z: number, radio: number) => x1 > x - radio && x0 < x + radio && z1 > z - radio && z0 < z + radio;
  if (Math.min(a.y, b.y) < arena.pedestalAlto + 0.1 + margen) {
    // girado, su planta llega hasta la media diagonal
    for (const q of arena.pedestales) if (toca(q.x, q.z, (arena.pedestalLado / 2) * (q.yaw ? Math.SQRT2 : 1) + margen)) return false;
  }
  for (const e of estructuras) {
    const radio = radioDe(e);
    if (radio && toca(e.pos.x, e.pos.z, radio + margen * 2)) return false;
  }
  return true;
}

/**
 * Fracción del tramo a→b que se puede recorrer sin tocar nada. Si ya se sabe libre más allá de
 * `basta`, no sigue mirando y da 1.
 */
function tramoLibre(a: Vec3, b: Vec3, estructuras: EstadoEstructura[], arena: Arena, margen = MARGEN, basta = 1): number {
  if (despejado(a, b, estructuras, margen, arena)) return 1;
  const pasos = 24;
  for (let i = 1; i <= pasos; i++) {
    if ((i - 1) / pasos >= basta) return 1;
    if (!obstruido(mezcla(a, b, i / pasos), estructuras, margen, arena)) continue;
    let bien = (i - 1) / pasos;
    let mal = i / pasos;
    for (let k = 0; k < 6; k++) {
      const medio = (bien + mal) / 2;
      if (obstruido(mezcla(a, b, medio), estructuras, margen, arena)) mal = medio;
      else bien = medio;
    }
    return bien;
  }
  return 1;
}

/** Ángulo vertical de la cámara: no cambia nunca. */
export const FOV = 62;
/** Lo más baja que va sobre el suelo al mirar hacia arriba. */
const BAJO_MINIMO = 0.45;
/** Con el brazo corto se queda sobre el hombro: esta parte de `LADO` no se recoge. */
const HOMBRO = 0.7;

/** Altura sobre el suelo que pisa el mago: depende solo de la inclinación que elige el jugador. */
export const alturaCamara = (pitch: number): number => Math.max(BAJO_MINIMO, ALTURA - Math.sin(pitch) * ATRAS);

/** El dintel de las puertas: la única piedra que puede quedar encima del brazo. Continuo en el espacio. */
function techo({ x, z }: Vec3, arena: Arena): number {
  // rige en cuanto el brazo puede llegar hasta la puerta, no solo cuando el mago está debajo
  const alcance = ATRAS + LADO;
  return Math.min(...arena.puertas.map((q) => {
    const fuera = Math.max(0, CARA - 1.15 - alcance - hondura(q, x, z)) + Math.max(0, costado(q, x, z) - (PUERTA.medioAncho + 2.3 + alcance));
    return 4 + fuera * 1.5;
  }));
}

/** Altura de la superficie que hay bajo los pies: pedestal, muro, pilar o rampa de la escalera. */
function apoyo(pos: Vec3, estructuras: EstadoEstructura[], arena: Arena): number {
  let suelo = 0;
  const poner = (cima: number) => { if (cima > suelo && cima <= pos.y + 0.05) suelo = cima; };
  const medio = arena.pedestalLado / 2;
  for (const q of arena.pedestales) {
    const [x, z] = enPedestal(q, pos.x, pos.z);
    if (Math.abs(x) <= medio && Math.abs(z) <= medio) poner(arena.pedestalAlto);
  }
  for (const e of estructuras) {
    const f = e.forma;
    const dx = pos.x - e.pos.x;
    const dz = pos.z - e.pos.z;
    const lateral = dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw);
    const frente = dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw);
    if (f.tipo === 'escalera') {
      if (Math.abs(lateral) <= f.ancho / 2 && frente >= 0 && frente <= f.largo) {
        poner(e.pos.y + f.alto * Math.min(1, frente / f.largo + 0.5 / f.peldanos));
      }
    } else if (!SOLIDAS.has(e.hechizo)) continue;
    else if (f.tipo === 'cilindro') {
      if (Math.hypot(dx, dz) <= f.radio) poner(e.pos.y + f.alto);
    } else if (f.tipo === 'caja' && Math.abs(lateral) <= f.ancho / 2 && Math.abs(frente) <= f.fondo / 2) poner(e.pos.y + f.alto);
  }
  return suelo;
}

/**
 * Punto del que cuelga el brazo: sobre el mago, a la altura de la cámara. El mago puede arrimarse a
 * una puerta más que la cámara; entonces el brazo cuelga un poco por delante de él.
 */
function sobre(pos: Vec3, suelo: number, pitch: number, arena: Arena): Vec3 {
  let { x, z } = pos;
  for (const q of arena.puertas) {
    const hondo = Math.max(0, Math.min(1, (PUERTA.medioAncho - HOLGADO - costado(q, pos.x, pos.z)) / RAMPA));
    const sobra = hondura(q, x, z) - (CARA - PILAR - HOLGADO - 0.01 + hondo * (PILAR - VANO));
    if (sobra <= 0) continue;
    x += Math.sin(q.yaw) * sobra;
    z += Math.cos(q.yaw) * sobra;
  }
  return { x, y: Math.min(suelo + alturaCamara(pitch), techo(pos, arena)), z };
}

/** ¿Hay piedra entre el ojo y ese punto? Para no enseñar a través de ella barras ni nombres. */
export function tapado(ojo: Vec3, punto: Vec3, estructuras: EstadoEstructura[], arena: Arena = ARENA): boolean {
  const pasos = Math.ceil(Math.hypot(punto.x - ojo.x, punto.y - ojo.y, punto.z - ojo.z) / 0.25);
  for (let i = 1; i < pasos; i++) if (obstruido(mezcla(ojo, punto, i / pasos), estructuras, 0, arena)) return true;
  return false;
}

/** Final del brazo entero. Es horizontal: acortarlo cambia la distancia, nunca la altura. */
function final(base: Vec3, yaw: number, pitch: number): Vec3 {
  const atras = Math.cos(pitch) * ATRAS;
  return {
    x: base.x - Math.sin(yaw) * atras - Math.cos(yaw) * LADO,
    y: base.y,
    z: base.z - Math.cos(yaw) * atras + Math.sin(yaw) * LADO,
  };
}

/** Donde queda la cámara con el brazo recogido del todo: sobre el hombro derecho. */
const punta = (base: Vec3, yaw: number): Vec3 =>
  ({ x: base.x - Math.cos(yaw) * LADO * HOMBRO, y: base.y, z: base.z + Math.sin(yaw) * LADO * HOMBRO });

/**
 * El brazo tiene dos tramos: de la cabeza al hombro y del hombro hacia atrás. Esto mide qué fracción
 * de cada uno cabe sin tocar piedra, mirando hacia `yaw` desde `p`.
 */
type Medida = (p: Vec3, yaw: number, margen: number, basta: number) => number;
const medirHombro = (estructuras: EstadoEstructura[], arena: Arena): Medida =>
  (p, yaw, margen, basta) => tramoLibre(p, punta(p, yaw), estructuras, arena, margen, basta);
/** `tope` es cuánto hombro lleva de verdad la cámara: el brazo se mide desde donde va a estar. */
const medirBrazo = (pitch: number, tope: number, estructuras: EstadoEstructura[], arena: Arena): Medida => (p, yaw, margen, basta) => {
  const h = punta(p, yaw);
  const desde = mezcla(p, h, Math.min(tope, tramoLibre(p, h, estructuras, arena, margen)));
  return tramoLibre(desde, final(p, yaw, pitch), estructuras, arena, margen, basta);
};

/** Direcciones que se tantean alrededor, en una rejilla fija para que todo cambie sin escalones. */
const DIRECCIONES = 180;
/** Al anticipar se mide con la piedra más gorda: unos centímetros deciden si el brazo pasa un borde. */
const HOLGADO = MARGEN + 0.12;
const PASO = (Math.PI * 2) / DIRECCIONES;
/** Cambio máximo del brazo libre por radián de giro y por metro andado, en fracción. */
const POR_RADIAN = 0.27;
const POR_METRO = 0.45;

const separacion = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** ¿Hay muro, pedestal o estructura al alcance del brazo, mire donde mire? */
function piedraCerca(pos: Vec3, estructuras: EstadoEstructura[], arena: Arena): boolean {
  const radio = ATRAS + LADO + 0.6;
  return (pos.x / (arena.semiejeX - radio)) ** 2 + (pos.z / (arena.semiejeZ - radio)) ** 2 > 1 ||
    arena.pedestales.some((q) => Math.hypot(pos.x - q.x, pos.z - q.z) < radio + 1.5) ||
    estructuras.some((e) => radioDe(e) > 0 && Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z) < radio + radioDe(e));
}

/** Sitios a los que el mago puede llegar enseguida, con los metros que le faltan. */
function alrededor(pos: Vec3, subido: boolean, arena: Arena): { p: Vec3; lejos: number }[] {
  const lista = [{ p: pos, lejos: 0 }];
  // subido a algo no puede andar a esa altura (caería)
  if (subido) return lista;
  for (let r = 0.2; r * POR_METRO < 1; r += 0.2) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      let x = pos.x + Math.cos(a) * r;
      let z = pos.z + Math.sin(a) * r;
      const fuera = Math.hypot(x / (arena.semiejeX - 0.4), z / (arena.semiejeZ - 0.4));
      if (fuera > 1) { x /= fuera; z /= fuera; } // el muro no le deja pasar
      lista.push({ p: { x, y: pos.y, z }, lejos: Math.hypot(x - pos.x, z - pos.z) });
    }
  }
  return lista;
}

/** El menor valor alrededor: cada dirección o sitio obliga tanto menos cuanto más lejos está. */
function envolver(base: Vec3, subido: boolean, yaw: number, estructuras: EstadoEstructura[], arena: Arena, medir: Medida): number {
  let f = 1;
  for (const { p, lejos } of alrededor(base, subido, arena)) {
    const pide = lejos * POR_METRO;
    if (pide >= f) continue;
    // donde el pivote caería dentro de la piedra el mago no puede estar: no obliga a nada
    if (lejos > 0 && obstruido(p, estructuras, HOLGADO, arena)) continue;
    f = Math.min(f, medir(p, yaw, HOLGADO, f - pide) + pide);
  }
  // del rumbo actual hacia los lados: en cuanto la distancia sola ya no obliga, se acabó
  const centro = Math.round(yaw / PASO);
  for (let k = 0; k <= DIRECCIONES / 2 && POR_RADIAN * (k - 0.5) * PASO < f; k++) {
    for (const n of k ? [centro - k, centro + k] : [centro]) {
      const i = ((n % DIRECCIONES) + DIRECCIONES) % DIRECCIONES;
      const lejos = POR_RADIAN * separacion(i * PASO, yaw);
      if (lejos < f) f = Math.min(f, medir(base, i * PASO, HOLGADO, f - lejos) + lejos);
    }
  }
  return f;
}

/** Las últimas respuestas: quieto, la segunda consulta de cada fotograma pregunta lo mismo. */
const sabido = new Map<string, { hombro: number; brazo: number }>();

function envolvente(base: Vec3, subido: boolean, yaw: number, pitch: number, estructuras: EstadoEstructura[], arena: Arena) {
  if (!piedraCerca(base, estructuras, arena)) return { hombro: 1, brazo: 1 };
  let clave = `${arena.personas},${base.x},${base.y},${base.z},${subido},${yaw},${pitch}`;
  for (const e of estructuras) {
    if (radioDe(e)) clave += `;${e.pos.x},${e.pos.y},${e.pos.z},${e.yaw},${JSON.stringify(e.forma)}`;
  }
  let r = sabido.get(clave);
  if (r === undefined) {
    if (sabido.size > 16) sabido.clear();
    const hombro = envolver(base, subido, yaw, estructuras, arena, medirHombro(estructuras, arena));
    r = { hombro, brazo: envolver(base, subido, yaw, estructuras, arena, medirBrazo(pitch, hombro, estructuras, arena)) };
    sabido.set(clave, r);
  }
  return r;
}

/** La cámara con esas fracciones de cada tramo. */
const colocar = (base: Vec3, yaw: number, pitch: number, hombro: number, brazo: number): Vec3 =>
  mezcla(mezcla(base, punta(base, yaw), hombro), final(base, yaw, pitch), brazo);

/**
 * Posición de la cámara sin suavizado: función pura. La piedra puede tapar al mago (el render dibuja
 * su silueta), pero la cámara nunca la atraviesa ni cambia hacia dónde apunta.
 */
export function miraObjetivo(pos: Vec3, yaw: number, pitch: number, estructuras: EstadoEstructura[], arena: Arena = ARENA) {
  const suelo = apoyo(pos, estructuras, arena);
  const base = sobre(pos, Math.max(suelo, pos.y - SALTO_LIBRE), pitch, arena);
  const { hombro, brazo } = envolvente(base, suelo > 0.5, yaw, pitch, estructuras, arena);
  return { origen: colocar(base, yaw, pitch, hombro, brazo), direccion: direccion(yaw, pitch), fov: FOV };
}

/** Constante de tiempo al alejarse, en segundos. */
const ALEJAR = 0.25;
/** Tope del brazo y del hombro al recuperar o recoger por anticipado, en fracción por segundo. */
const BRAZO = 2.5;
/** Un salto de hasta esta altura no mueve la cámara. */
const SALTO_LIBRE = 1.5;
/** Rigidez del seguimiento vertical (amortiguación crítica: una sola curva, sin rebote), en 1/s. */
const SEGUIR = 7;
/** Por muy deprisa que suba o caiga, el mago no se aleja del encuadre más de esto, en metros. */
const ENCIMA = 1.8;
const DEBAJO = 1.4;
/** Velocidad con la que se corrige si se sale de ese margen, m/s. */
const ALCANZAR = 4;

/** Segundos del fotograma en curso: no avanza entre las dos consultas, tarden lo que tarden. */
const relojDeFotograma = () => Number(globalThis.document?.timeline?.currentTime ?? performance.now()) / 1000;

/** Un cuerpo grande (jefe) en el que la cámara tampoco se mete. */
export interface Bulto { pos: Vec3; radio: number; alto: number }

/** Para la cámara es como el Gólem de piedra: un cilindro macizo. */
const comoPiedra = ({ pos, radio, alto }: Bulto, i: number): EstadoEstructura => ({
  id: -1 - i, hechizo: 'golem-de-piedra', dueno: '', pos, yaw: 0, forma: { tipo: 'cilindro', radio, alto },
  pe: 1, peMax: 1, edad: 0,
});

/**
 * Cámara con memoria. La altura sigue al suelo que pisa el mago; ante la piedra solo se acerca (en el
 * acto, nunca la atraviesa) y se aleja con suavidad. El giro no se suaviza.
 */
export function crearCamara(reloj: () => number = relojDeFotograma) {
  let antes = -Infinity;
  let actual = { suelo: 0, vel: 0, hombro: 1, brazo: 1 };
  let ultima: Vec3 = { x: 0, y: 0, z: 0 };
  /** Cómo estaba al empezar el fotograma y cuánto dura: la partida consulta dos veces en cada uno. */
  let previo = { actual, dt: 0 };

  return function mira(
    pos: Vec3, yaw: number, pitch: number, piedras: EstadoEstructura[], bultos: Bulto[] = [], arena: Arena = ARENA,
  ) {
    const estructuras = bultos.length ? [...piedras, ...bultos.map(comoPiedra)] : piedras;
    const ahora = reloj();
    // La segunda consulta (ya con el mago movido) rehace el mismo fotograma, no abre otro.
    const repetida = ahora - antes < 0.001;
    const dt = repetida ? previo.dt : ahora - antes;
    if (repetida) actual = previo.actual;
    else {
      previo = { actual, dt };
      antes = ahora;
    }
    const nuevo = dt > 0.5 || Math.hypot(pos.x - ultima.x, pos.z - ultima.z) > 3;
    ultima = { x: pos.x, y: pos.y, z: pos.z };

    const pisa = apoyo(pos, piedras, arena);
    const meta = Math.max(pisa, pos.y - SALTO_LIBRE);
    let { suelo, vel } = actual;
    if (nuevo) { suelo = meta; vel = 0; }
    else {
      const dx = suelo - meta;
      const k = vel + SEGUIR * dx;
      const e = Math.exp(-SEGUIR * dt);
      suelo = meta + (dx + k * dt) * e;
      vel = (vel - SEGUIR * k * dt) * e;
      const dentro = Math.max(pos.y - ENCIMA, Math.min(pos.y + DEBAJO, suelo));
      suelo += Math.max(-ALCANZAR * dt, Math.min(ALCANZAR * dt, dentro - suelo));
    }

    let base = sobre(pos, suelo, pitch, arena);
    const libre = envolvente(base, pisa > 0.5, yaw, pitch, estructuras, arena);
    let { hombro, brazo } = libre;
    if (!nuevo) {
      // Si va a bajar, el brazo se recoge antes hasta lo que cabrá abajo.
      const destino = sobre(pos, meta, pitch, arena);
      if (destino.y < base.y - 0.05) brazo = Math.min(brazo, medirBrazo(pitch, hombro, estructuras, arena)(destino, yaw, HOLGADO, brazo));
      // acercarse por preferencia va a velocidad limitada
      const hacia = (desde: number, a: number) => a < desde
        ? Math.max(a, desde - BRAZO * dt)
        : desde + Math.min(BRAZO * dt, (a - desde) * (1 - Math.exp(-dt / ALEJAR)));
      hombro = hacia(actual.hombro, hombro);
      brazo = hacia(actual.brazo, brazo);
      // y por piedra, en el acto
      const caben = (b: Vec3) => {
        const s = Math.min(hombro, medirHombro(estructuras, arena)(b, yaw, MARGEN, 1));
        const desde = mezcla(b, punta(b, yaw), s);
        return { s, f: Math.min(brazo, tramoLibre(desde, final(b, yaw, pitch), estructuras, arena)) };
      };
      let c = caben(base);
      // bajar no puede cortar el brazo de golpe: espera arriba a que se recoja
      if (suelo < actual.suelo && c.f < brazo - 0.01) {
        const arriba = sobre(pos, actual.suelo, pitch, arena);
        const d = caben(arriba);
        if (d.f > c.f) { c = d; base = arriba; suelo = actual.suelo; vel = 0; }
      }
      hombro = c.s;
      brazo = c.f;
    }
    actual = { suelo, vel, hombro, brazo };
    return { origen: colocar(base, yaw, pitch, hombro, brazo), direccion: direccion(yaw, pitch), fov: FOV };
  };
}

/** La que usa la partida (una sola a la vez; se recoloca sola al empezar otra). */
export const calcularMira = crearCamara();
