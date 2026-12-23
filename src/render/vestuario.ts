// Caras, prendas y báculos. Cada función devuelve piezas en el espacio de su hueso.
// El mago mira a +Z y su derecha es -X.
import * as THREE from 'three';
import { COLOR, aro, bloque, bola, caja, cilindro, cono, degradado, pieza, rombo, suave, superficie, tubo, type Terna } from './comun';
import type { ElementoHechizo, PersonajeId } from '../contratos';

export type Piezas = THREE.BufferGeometry[];
const PI = Math.PI;
const PI2 = PI * 2;
const LADOS = [-1, 1] as const;

// ---------- Cabeza (origen en su centro, radio ~0.27) ----------
export interface Cabeza { cara: Piezas; ojos: Piezas }

/** Mechón curvo que cuelga desde `p`. */
const mechon = (color: number, p: Terna, largo: number, grueso: number, dx = 0, dz = 0) => tubo([
  [p[0], p[1], p[2], grueso * 0.75], [p[0] + dx * 0.35, p[1] - largo * 0.4, p[2] + dz * 0.35, grueso],
  [p[0] + dx, p[1] - largo, p[2] + dz, 0.004]], 5, color, { vario: 0.07 });

/** Mechón peinado sobre el cráneo, de una dirección a otra: ancho, aplastado y acabado en punta. */
interface Peinado { ancho?: number; grueso?: number; /** Volumen a media altura. */ vuelo?: number; /** Cuánto se despega la punta. */ punta?: number; /** Cuánto cuelga la punta por debajo del cráneo. */ cae?: number; por?: Terna; /** Anchura de la raíz: poca, y sale de la piel sin escalón. */ nace?: number; /** Raíz en sombra y punta clara, para que se separe de sus vecinos. */ honda?: boolean }
const direccion = new THREE.Vector3();
function peinar(color: number, desde: Terna, hasta: Terna, { ancho = 0.06, grueso = 0.03, vuelo = 0.02, punta = 0, cae = 0, por, nace = 0.7, honda = false }: Peinado, suelo = -1): THREE.BufferGeometry {
  const n = 6;
  const eje: THREE.Vector3[] = [];
  const fuera: THREE.Vector3[] = [];
  const medio = por ?? desde.map((x, i) => (x + hasta[i]) / 2) as Terna;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    direccion.set(...([0, 1, 2].map((k) => {
      // pasa por `medio` a la mitad
      const c = 2 * medio[k] - (desde[k] + hasta[k]) / 2;
      return desde[k] * (1 - t) ** 2 + 2 * c * t * (1 - t) + hasta[k] * t * t;
    }) as Terna)).normalize();
    if (direccion.y < suelo) { const f = Math.sqrt((1 - suelo * suelo) / (1 - direccion.y ** 2)); direccion.set(direccion.x * f, suelo, direccion.z * f); }
    const r = 0.272 + vuelo * Math.sin(t * PI) + punta * t * t;
    fuera.push(direccion.clone());
    eje.push(new THREE.Vector3(direccion.x * r, direccion.y * r * 0.97 + 0.008 - cae * t * t, direccion.z * r - 0.02));
  }
  const lado = eje.map((_, i) => eje[Math.min(n, i + 1)].clone().sub(eje[Math.max(0, i - 1)]).cross(fuera[i]).normalize());
  const g = superficie(5, n, (u, v) => {
    const i = Math.round(v * n);
    const t = i / n;
    const w = t < 0.35 ? nace + ((1 - nace) * t) / 0.35 : Math.max(0.03, 1 - ((t - 0.35) / 0.65) ** 1.7);
    const a = u * PI2 + PI / 2;
    const x = Math.cos(a) * ancho * w;
    const y = Math.sin(a) * grueso * w;
    return [eje[i].x + lado[i].x * x + fuera[i].x * y, eje[i].y + lado[i].y * x + fuera[i].y * y, eje[i].z + lado[i].z * x + fuera[i].z * y];
  }, color, { vario: 0.05 });
  if (honda) {
    const c = g.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < c.count; i++) { // de cara en cara: 5 por fila, dos triángulos cada una
      const f = 0.66 + 0.46 * suave((Math.floor(i / 30) + 0.5) / (n - 1));
      c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f);
    }
  }
  return g;
}

/** Ropas con hombreras o cuello alto: el pelo largo se acorta y las trenzas van por delante. */
const HOMBROS_ALTOS = new Set(['tunica-del-pedernal', 'manto-del-horno', 'abrigo-de-la-fragua', 'jubon-de-las-esclusas', 'coraza-de-adobe']);

/** El pelo se adapta al sombrero y a la ropa para no atravesarlos. */
export function cabeza(personaje: PersonajeId, gorro = '', prenda = ''): Cabeza {
  const altos = HOMBROS_ALTOS.has(prenda);
  const cubierta = gorro.startsWith('capucha');
  const corona = gorro === 'corona-de-escoria'; // enseña la coronilla, pero el pelo no cruza el aro
  const cerrado = !cubierta && !corona && gorro !== '';
  const yelmo = gorro === 'yelmo-de-estratos'; // sus carrilleras tapan las orejas
  /** Tonos alternos y, bajo la corona, puntas recogidas. */
  const melena = (tonos: number[], mechas: [Terna, Terna, Peinado?][], arriba = false) => mechas.map(([a, b, p], i) => peinar(tonos[(i * 2 + (i >> 1)) % tonos.length], a, b, p ?? {}, arriba && corona ? 0.66 : -1));
  /** Lo mismo para la coronilla, con las raíces en sombra. */
  const copete = (tonos: number[], mechas: [Terna, Terna, Peinado?][]) => melena(tonos, mechas.map(([a, b, p]) => [a, b, { ...p, honda: true, ...(corona && { vuelo: Math.min(p?.vuelo ?? 0, 0.05), punta: Math.min(p?.punta ?? 0, b[1] > 0.7 ? 0.1 : 0.01) }) }]), true);
  const base = (color: number) => [bola(0.272, color, { p: [0, 0, -0.035], e: [0.97, 0.95, 1] }, 2),
    // hasta el nacimiento del pelo; queda bajo los mechones
    pieza(new THREE.SphereGeometry(0.276, 12, 5, 0, PI2, 0, PI * 0.36), color, { p: [0, 0.008, -0.015], r: [-0.16, 0, 0] })];
  const raiz = gorro ? 0.2 : 0.42; // por debajo del borde del sombrero
  /** Nuca a capas: cada mechón, ángulo desde atrás, largo, cuánto tuerce y cuánto se levanta la punta. */
  const capas = (lista: [number, number, number, number][], ancho: number): [Terna, Terna, Peinado][] => (cubierta ? [] : lista.filter(([a]) => !yelmo || Math.abs(a) < 1.25).map(([a, largo, tuerce, punta]) => {
    const b = PI + a + tuerce;
    const l = largo * (altos ? 0.5 : 1);
    return [[Math.sin(PI + a), raiz, Math.cos(PI + a)], [Math.sin(b), -0.3 * Math.min(1, l * 5), Math.cos(b)], { ancho, grueso: 0.036, vuelo: 0.026, punta, cae: l }];
  }));
  const tono = { castano: 0xf4c39b, pelirroja: 0xfbd3b4, rizado: 0xc98a5c, canoso: 0xefbf9c }[personaje];
  const rubor = { castano: 0xe99a7c, pelirroja: 0xf2a08a, rizado: 0xb06a48, canoso: 0xe29a80 }[personaje];
  const cara: Piezas = [
    bola(0.27, tono, { e: [1, 0.95, 0.95] }, 2),
    bola(0.15, tono, { p: [0, -0.13, 0.08], e: [1.15, 0.8, 1] }),
    pieza(new THREE.ConeGeometry(0.035, 0.075, 4), rubor, { p: [0, -0.045, 0.27], r: [PI / 2 - 0.35, PI / 4, 0] }),
  ];
  for (const s of LADOS) {
    cara.push(bola(0.06, tono, { p: [s * 0.265, -0.03, 0], e: [0.55, 1, 0.8] }));
    cara.push(bola(0.032, rubor, { p: [s * 0.278, -0.03, 0.02], e: [0.5, 1, 0.8] }, 0));
    cara.push(cilindro(0.04, 0.04, 0.012, 7, rubor, { p: [s * 0.15, -0.075, 0.214], r: [PI / 2, 0, -s * 0.55], e: [1, 1, 0.75] }));
  }
  const ojos: Piezas = [];
  for (const s of LADOS) {
    ojos.push(cilindro(0.034, 0.034, 0.02, 8, COLOR.ojo, { p: [s * 0.095, 0, 0.243], r: [PI / 2, 0, -s * 0.3], e: [1, 1, 1.45] }));
    ojos.push(cilindro(0.011, 0.011, 0.01, 6, 0xffffff, { p: [s * 0.095 + 0.012, 0.018, 0.257], r: [PI / 2, 0, 0] }));
  }
  const ceja = (color: number, alto = 0.026, giro = 0.12) => LADOS.map((s) =>
    caja(0.085, alto, 0.025, color, { p: [s * 0.1, 0.085, 0.242], r: [0, s * 0.35, -s * giro] }));
  const boca = (color: number, ancho = 0.07) => caja(ancho, 0.014, 0.012, color, { p: [0, -0.125, 0.236] });

  if (personaje === 'castano') {
    // raya a su izquierda, flequillo echado a un lado y remolino rebelde
    const c = [0x7d4a26, 0x96602f, 0x643818];
    cara.push(...base(c[2]), ...ceja(0x5e3519), boca(0x9b4f3a));
    const f = { ancho: 0.055, grueso: 0.028, vuelo: 0.016, punta: 0.012 };
    if (cerrado || cubierta) cara.push(...melena(c, [
      [[0.42, 0.72, 1], [0.12, 0.2, 1], f], [[0.12, 0.72, 1], [-0.22, 0.3, 1], f], [[-0.18, 0.7, 1], [-0.52, 0.18, 0.95], f], [[-0.45, 0.65, 0.9], [-0.82, 0.12, 0.75], f], [[0.5, 0.66, 0.9], [0.85, 0.16, 0.7], f],
    ]));
    else {
      cara.push(...copete(c, [
        // debajo, de la raya a las sienes, de atrás adelante
        [[0.3, 1, -0.75], [-0.85, 0.02, -0.75], { ancho: 0.07, grueso: 0.042, vuelo: 0.045, punta: 0.02 }],
        [[0.34, 1, -0.45], [-1, 0.14, -0.42], { ancho: 0.066, grueso: 0.042, vuelo: 0.055, punta: 0.045 }],
        [[0.36, 1, -0.15], [-1, 0.02, -0.08], { ancho: 0.07, grueso: 0.042, vuelo: 0.055, punta: 0.02 }],
        [[0.38, 1, 0.1], [-1, 0.24, 0.24], { ancho: 0.062, grueso: 0.042, vuelo: 0.06, punta: 0.05 }],
        [[0.4, 1, 0.35], [-0.95, 0.14, 0.52], { ancho: 0.064, grueso: 0.042, vuelo: 0.06, punta: 0.03 }],
        [[0.42, 1, -0.6], [0.95, 0.02, -0.65], { ancho: 0.066, grueso: 0.034, vuelo: 0.026, punta: 0.03 }],
        [[0.44, 1, -0.25], [1, 0.16, -0.25], { ancho: 0.062, grueso: 0.034, vuelo: 0.032, punta: 0.045 }],
        [[0.46, 1, 0.08], [1, 0.04, 0.1], { ancho: 0.064, grueso: 0.034, vuelo: 0.032, punta: 0.02 }],
        [[0.48, 1, 0.36], [0.95, 0.2, 0.5], { ancho: 0.056, grueso: 0.034, vuelo: 0.034, punta: 0.04 }],
        [[0.2, 1, -0.55], [0.36, 0.06, -1], { ancho: 0.07, grueso: 0.04, vuelo: 0.045, punta: 0.03 }],
        [[0.1, 1, -0.55], [-0.26, 0.14, -1], { ancho: 0.07, grueso: 0.042, vuelo: 0.05, punta: 0.045 }],
        // encima, más cortos: acaban a media altura, con la punta al aire
        [[0.26, 1, -0.55], [-0.72, 0.66, -0.72], { ancho: 0.046, grueso: 0.034, vuelo: 0.07, punta: 0.11 }],
        [[0.33, 1, -0.28], [-0.94, 0.5, -0.3], { ancho: 0.05, grueso: 0.036, vuelo: 0.07, punta: 0.105 }],
        [[0.36, 1, 0.0], [-0.66, 0.84, 0.02], { ancho: 0.042, grueso: 0.034, vuelo: 0.085, punta: 0.14 }],
        [[0.4, 1, 0.24], [-0.94, 0.46, 0.38], { ancho: 0.05, grueso: 0.036, vuelo: 0.075, punta: 0.1 }],
        [[0.45, 1, -0.4], [0.86, 0.5, -0.55], { ancho: 0.044, grueso: 0.03, vuelo: 0.05, punta: 0.07 }],
        [[0.47, 1, 0.0], [0.95, 0.56, 0.02], { ancho: 0.042, grueso: 0.03, vuelo: 0.05, punta: 0.1 }],
        // flequillo con peso, que sale de la misma raya
        [[0.47, 1, 0.5], [-0.82, 0.3, 0.84], { ancho: 0.066, grueso: 0.046, vuelo: 0.08, punta: 0.05 }],
        [[0.49, 1, 0.6], [-0.5, 0.26, 1], { ancho: 0.062, grueso: 0.046, vuelo: 0.075, punta: 0.035 }],
        [[0.5, 0.95, 0.7], [-0.16, 0.34, 1.05], { ancho: 0.052, grueso: 0.042, vuelo: 0.06, punta: 0.04 }],
        [[0.5, 0.92, 0.74], [0.16, 0.42, 1.05], { ancho: 0.036, grueso: 0.032, vuelo: 0.04, punta: 0.035 }],
        [[0.52, 0.92, 0.66], [0.86, 0.24, 0.8], { ancho: 0.05, grueso: 0.034, vuelo: 0.035, punta: 0.035 }],
        // remolino
        [[0.05, 1, -0.32], [0.5, 1, -0.8], { ancho: 0.034, grueso: 0.026, vuelo: 0.07, punta: 0.15 }],
        [[0.1, 1, -0.3], [-0.2, 1, -0.95], { ancho: 0.04, grueso: 0.028, vuelo: 0.07, punta: 0.12 }],
        [[0.2, 1, -0.2], [-0.35, 1, -0.35], { ancho: 0.03, grueso: 0.024, vuelo: 0.06, punta: 0.17 }],
      ]));
    }
    cara.push(...melena([c[2], c[0]], capas([[-1.55, 0.1, 0.1, 0.05], [-1.0, 0.15, -0.16, 0.04], [-0.42, 0.19, 0.14, 0.03], [0.1, 0.17, -0.12, 0.035], [0.62, 0.2, 0.16, 0.04], [1.12, 0.13, -0.1, 0.05], [1.6, 0.09, -0.12, 0.05]], 0.078)),
      ...melena([c[0], c[1], c[1]], capas([[-1.3, 0.06, 0.24, 0.1], [-0.72, 0.09, -0.26, 0.085], [-0.18, 0.05, -0.3, 0.1], [0.3, 0.11, 0.26, 0.075], [0.85, 0.05, -0.22, 0.11], [1.36, 0.07, 0.2, 0.09]], 0.056)));
    if (!cubierta) for (const s of LADOS) cara.push(...melena(c, [[[s, 0.42, 0.36], [s * 0.98, -0.34, 0.42], { ancho: 0.036, grueso: 0.02, vuelo: 0.01 }]])); // patillas
  } else if (personaje === 'pelirroja') {
    // raya al medio, dos cortinas hasta detrás de la oreja y trenzas de verdad
    const c = [0xdc5a22, 0xf07a35, 0xb94416];
    const [trenza, delante] = cubierta || altos ? [0.2, 0.22] : [0.265, 0.06];
    cara.push(...base(c[2]), ...ceja(0xb4441a, 0.02), boca(0xc05048, 0.06));
    for (const s of LADOS) {
      if (cerrado || cubierta) cara.push(...melena(c, [
        [[s * 0.04, 0.7, 1], [s * 0.62, 0.16, 0.92], { ancho: 0.06, grueso: 0.03, vuelo: 0.02, punta: 0.01 }],
        [[s * 0.5, 0.66, 0.85], [s * 0.98, -0.12, 0.55], { ancho: 0.055, grueso: 0.03, vuelo: 0.016 }],
      ]));
      else {
        const z = s * 0.03; // los dos lados no son gemelos
        cara.push(...copete(s < 0 ? c : [c[1], c[2], c[0]], [
          // debajo, de la raya a la trenza
          [[s * 0.03, 0.75, -1], [s * 0.95, -0.15, -0.6], { ancho: 0.072, grueso: 0.042, vuelo: 0.036 }],
          [[s * 0.03, 1, -0.75 + z], [s * 0.98, -0.02, -0.46], { ancho: 0.068, grueso: 0.042, vuelo: 0.045, punta: 0.015 }],
          [[s * 0.03, 1, -0.46 + z], [s, -0.08, -0.28], { ancho: 0.066, grueso: 0.044, vuelo: 0.045 }],
          [[s * 0.03, 1, -0.18 + z], [s, 0.12, -0.1], { ancho: 0.064, grueso: 0.044, vuelo: 0.042, punta: 0.03 }],
          [[s * 0.03, 1, 0.1 + z], [s, -0.06, 0.1], { ancho: 0.064, grueso: 0.044, vuelo: 0.046, por: [s * 0.75, 0.85, 0.24] }],
          [[s * 0.03, 1, 0.38 + z], [s, 0.1, 0.3], { ancho: 0.064, grueso: 0.044, vuelo: 0.044, por: [s * 0.7, 0.74, 0.52] }],
          [[s * 0.03, 1, 0.62], [s, -0.06, 0.4], { ancho: 0.058, grueso: 0.042, vuelo: 0.056, por: [s * 0.62, 0.64, 0.74] }],
          [[s * 0.03, 0.95, 0.8], [s * 0.98, -0.1, 0.5], { ancho: 0.05, grueso: 0.036, vuelo: 0.044, por: [s * 0.55, 0.55, 0.95] }],
          // encima, más cortos
          [[s * 0.05, 1, -0.62 - z], [s * 0.86, 0.42, -0.62], { ancho: 0.044, grueso: 0.036, vuelo: 0.052, punta: 0.06 }],
          [[s * 0.05, 1, -0.3 - z], [s * 0.92, 0.36, -0.2], { ancho: 0.048, grueso: 0.036, vuelo: 0.06, punta: 0.055 }],
          [[s * 0.05, 1, 0.0 - z], [s * 0.94, 0.5, 0.08], { ancho: 0.042, grueso: 0.036, vuelo: 0.066, punta: 0.075 }],
          [[s * 0.05, 1, 0.3 - z], [s * 0.96, 0.3, 0.36], { ancho: 0.046, grueso: 0.036, vuelo: 0.064, punta: 0.055 }],
          [[s * 0.05, 1, 0.55 - z], [s * 0.86, 0.42, 0.66], { ancho: 0.038, grueso: 0.032, vuelo: 0.058, punta: 0.045 }],
          // pelos sueltos que rompen el contorno
          [[s * 0.1, 1, -0.4], [s * (s < 0 ? 0.62 : 0.4), 1, -0.7], { ancho: 0.016, grueso: 0.012, vuelo: 0.08, punta: 0.13 }],
          [[s * 0.1, 1, 0.1], [s * (s < 0 ? 0.5 : 0.75), 0.95, 0.1], { ancho: 0.015, grueso: 0.012, vuelo: 0.09, punta: 0.12 }],
          [[s * 0.4, 0.9, -0.2], [s, 0.5, s < 0 ? -0.5 : 0.1], { ancho: 0.016, grueso: 0.012, vuelo: 0.08, punta: 0.12 }],
        ]));
      }
      // por encima de la oreja, hacia atrás
      if (!cubierta) cara.push(...melena(c, [[[s * 0.8, 0.44, 0.55], [s, 0.02, -0.45], { ancho: gorro ? 0.06 : 0.074, grueso: 0.034, vuelo: 0.024, por: [s, 0.36, 0.1] }]]));
      // un mechón suelto por delante de la oreja, distinto en cada lado
      if (!cubierta) cara.push(...melena([c[s < 0 ? 1 : 0]], [[[s * 0.86, 0.4, 0.62], [s * (s < 0 ? 0.92 : 0.84), s < 0 ? -0.6 : -0.42, 0.66], { ancho: 0.028, grueso: 0.018, vuelo: 0.02, punta: s < 0 ? 0.03 : 0.045 }]]));
      // la nuca también se reparte hacia las trenzas
      if (!cubierta) cara.push(...melena(c, [raiz, 0.1, -0.16].map((y, i): [Terna, Terna, Peinado] =>
        [[s * 0.03, y, -1], [s * 0.96, -0.32 - i * 0.1, -0.12 - i * 0.12], { ancho: 0.07, grueso: 0.036, vuelo: 0.03 }])));
      // pelillos sueltos en la nuca
      cara.push(...melena([c[0], c[2]], capas(s > 0 ? [[0.1, 0.15, 0.16, 0.045], [0.46, 0.08, 0.24, 0.08]] : [[-0.24, 0.1, -0.2, 0.06], [-0.6, 0.13, 0.1, 0.05]], 0.046)));
      // trenza: cabos cruzados que adelgazan
      for (let i = yelmo ? 1 : 0; i < 6; i++) {
        const k = (1 - i * 0.09) * (yelmo && i === 1 ? 0.75 : 1);
        const l = i % 2 ? 1 : -1;
        cara.push(bola(0.066 * k, c[i % 2], { p: [s * (trenza + i * 0.007) + l * 0.02 * k, -0.1 - i * 0.062, delante + i * 0.008], r: [0, 0, l * 0.75], e: [0.78, 1.15, 0.95], vario: 0.08 }, 1));
      }
      cara.push(cilindro(0.042, 0.046, 0.04, 6, COLOR.menta, { p: [s * (trenza + 0.04), -0.47, delante + 0.045] }));
      for (const [g, l] of [[-0.35, 0.1], [0, 0.13], [0.35, 0.09]]) cara.push(cono(0.03, l, 4, c[g ? 0 : 1], { p: [s * (trenza + 0.043) + g * 0.06, -0.48 - l / 2, delante + 0.047], r: [PI, 0, g] }));
      for (const [x, y] of [[0.125, -0.04], [0.16, -0.055], [0.1, -0.062]]) cara.push(cilindro(0.009, 0.009, 0.012, 5, 0xb8623c, { p: [s * x, y, 0.262 - x * 0.22], r: [PI / 2, 0, 0] }));
    }
  } else if (personaje === 'rizado') {
    const c = 0x33201a;
    cara.push(bola(0.272, c, { p: [0, 0.01, -0.035], e: [0.97, 0.95, 1] }, 2)); // base, para que no asome piel entre rizos
    for (let i = 0; i < 46; i++) {
      const y = 1 - (i / 45) * 1.4;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.39996;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (z > 0.35 && y < 0.62) continue; // deja la cara libre
      if (cubierta && (z < 0.05 || y < 0)) continue;
      if (cerrado && y > 0.08 || corona && y > 0.08 && y < 0.7) continue; // el borde queda libre
      if (yelmo && Math.abs(x) > 0.7 && z > -0.6) continue;
      const k = cubierta ? 0.8 : 1;
      cara.push(bola(0.075 + (i % 3) * 0.014, i % 5 === 1 ? 0x4a332c : i % 7 === 3 ? 0x281812 : c, { p: [x * 0.275 * k, y * 0.255 * k + 0.02, z * 0.275], r: [i, i * 2, 0], vario: 0.12 }, 0));
    }
    // rizos de la nuca, a distinta altura
    if (!cubierta) for (let i = yelmo ? 1 : 0; i < (yelmo ? 8 : 9); i++) {
      const a = PI + (i / 8 - 0.5) * 2.5;
      const y = -0.17 - ((i * 5) % 4) * 0.022 + (altos ? 0.05 : 0);
      cara.push(bola(0.056 + (i % 3) * 0.012, i % 4 === 1 ? 0x46302a : c, { p: [Math.sin(a) * 0.222, y, Math.cos(a) * 0.222 - 0.03], r: [i, i * 2, 0], vario: 0.12 }, 0));
    }
    cara.push(...ceja(c, 0.03), boca(0x7a3a2a, 0.08));
    if (!cubierta) cara.push(aro(0.04, 0.011, COLOR.oro, { p: [-0.285, -0.12, 0.02], r: [0, PI / 2, 0] }));
  } else {
    const c = 0xe4e4ec; // cejas y barba
    // melena echada hacia atrás, entradas con pico y mechones alborotados sobre las orejas
    const canas = [0xe4e4ec, 0xf4f4fa, 0xc6c6d4];
    cara.push(bola(0.272, canas[2], { p: [0, 0, -0.035], e: [0.97, 0.95, 1] }, 2), ...ceja(c, 0.04, 0.25));
    if (!cerrado && !cubierta) cara.push(...copete(canas, [
      // debajo, largos, de la frente a la nuca: raíz fina, a distinta altura, para que no hagan borde
      ...([[-0.8, 0.44, 0.02], [0.8, 0.4, -0.1], [-0.56, 0.42, -0.2], [0.58, 0.46, -0.06], [-0.32, 0.66, -0.02], [0.34, 0.62, -0.22], [-0.1, 0.8, -0.24], [0.14, 0.76, -0.06]] as const).map(([x, z, y], i): [Terna, Terna, Peinado] =>
        [[x * 0.86, 0.84, z], [x * 1.12 + ((i % 3) - 1) * 0.08, y, -1], { ancho: 0.064, grueso: 0.042, vuelo: 0.045 + (1 - Math.abs(x)) * 0.035, punta: 0.02 + (i % 3) * 0.02, por: [x * 0.98, 1, -0.35], nace: 0.22 }]),
      // en medio, montados sobre los huecos
      ...([[-0.68, 0.24, 0.34], [0.68, 0.2, 0.26], [-0.44, 0.4, 0.42], [0.46, 0.36, 0.3], [-0.2, 0.58, 0.3], [0.24, 0.54, 0.44], [0.02, 0.68, 0.36]] as const).map(([x, z, y], i): [Terna, Terna, Peinado] =>
        [[x * 0.84, 0.92, z], [x * 1.2 + ((i % 2) - 0.5) * 0.14, y, -1], { ancho: 0.048, grueso: 0.036, vuelo: 0.066 + (1 - Math.abs(x)) * 0.03 + (i % 2) * 0.014, punta: 0.06 + (i % 3) * 0.035, por: [x, 1, -0.3], nace: 0.25 }]),
      // y tres cortos levantados en la coronilla
      [[-0.16, 1, 0.1], [-0.42, 1, -0.7], { ancho: 0.036, grueso: 0.028, vuelo: 0.07, punta: 0.15, nace: 0.3 }],
      [[0.12, 1, -0.05], [0.14, 0.8, -1], { ancho: 0.034, grueso: 0.028, vuelo: 0.08, punta: 0.17, nace: 0.3 }],
      [[0.36, 1, 0.05], [0.62, 1, -0.55], { ancho: 0.032, grueso: 0.026, vuelo: 0.07, punta: 0.13, nace: 0.3 }],
    ]));
    if (cubierta) cara.push(...melena(canas, [-0.6, 0.6, -0.3, 0.3, 0].map((x): [Terna, Terna, Peinado] => [[x, 0.7 - Math.abs(x) * 0.2, 0.8], [x * 1.1, 1, 0], { ancho: 0.075, grueso: 0.018, vuelo: 0.004 }])));
    for (const s of LADOS) if (!cubierta) cara.push(...melena(canas, [
      ...(gorro ? [] : [[[s * 0.95, 0.44, 0.3], [s * 0.95, 0.2, -0.75], { ancho: 0.06, grueso: 0.036, vuelo: 0.03, punta: 0.075 }]] as [Terna, Terna, Peinado][]),
      ...(yelmo ? [] : [[[s * 0.98, gorro ? 0.12 : 0.34, 0.24], [s, -0.12, -0.6], { ancho: 0.06, grueso: 0.036, vuelo: 0.032, punta: 0.085 }]] as [Terna, Terna, Peinado][]),
      [[s * 0.95, 0.36, 0.42], [s * 0.88, -0.5, 0.56], { ancho: 0.045, grueso: 0.024, vuelo: 0.014 }], // patilla hasta la barba
    ]));
    cara.push(...melena([canas[2], canas[0]], capas([[-1.15, 0.12, -0.1, 0.05], [-0.62, 0.2, 0.12, 0.03], [-0.1, 0.24, -0.1, 0.03], [0.42, 0.21, 0.12, 0.035], [0.95, 0.15, 0.1, 0.05]], 0.085)),
      ...melena([canas[1], canas[0]], capas([[-0.85, 0.1, -0.24, 0.1], [-0.32, 0.14, 0.2, 0.07], [0.2, 0.1, 0.26, 0.09], [0.72, 0.13, -0.22, 0.08]], 0.06)));
    for (const [x, y, z, l, g] of [[0, -0.16, 0.22, 0.38, 0.1], [-0.09, -0.14, 0.19, 0.28, 0.085], [0.09, -0.14, 0.19, 0.28, 0.085], [-0.17, -0.09, 0.13, 0.19, 0.07], [0.17, -0.09, 0.13, 0.19, 0.07]]) {
      cara.push(mechon(c, [x, y, z], l, g, -x * 0.25, 0.03));
    }
    for (const s of LADOS) cara.push(tubo([[s * 0.01, -0.095, 0.275, 0.034], [s * 0.08, -0.115, 0.27, 0.03], [s * 0.16, -0.165, 0.225, 0.003]], 5, 0xf6f6fb));
  }
  return { cara, ojos };
}

// ---------- Sombreros (mismo origen que la cabeza; `punta` ondea) ----------
/** Colores de las prendas lisas. */
export interface Tinte { tela: number; honda: number; clara: number; ribete: number; pierna: number }
export const AZUL: Tinte = { tela: 0x27418f, honda: 0x223a82, clara: 0x3557b4, ribete: 0x3f62c4, pierna: 0x182244 };
/** Los rivales visten las suyas en el tono de su elemento: el azul es del jugador. */
export const TINTE_RIVAL: Record<ElementoHechizo, Tinte> = {
  fuego: { tela: 0x7d2419, honda: 0x5e1a14, clara: 0xa83a22, ribete: 0xd0602c, pierna: 0x3a1512 },
  agua: { tela: 0x1c6b70, honda: 0x145257, clara: 0x2b8c8c, ribete: 0x5cc4bc, pierna: 0x0f3a40 },
  aire: { tela: 0x5f9c88, honda: 0x47806e, clara: 0x86c4ae, ribete: 0xd4f5e8, pierna: 0x2f5a4d },
  tierra: { tela: 0x6b4c30, honda: 0x523924, clara: 0x8a6540, ribete: 0xb98f58, pierna: 0x36261a },
  neutro: { tela: 0x3d3745, honda: 0x2e2935, clara: 0x574e62, ribete: 0x7d7189, pierna: 0x231f29 },
};
export interface Sombrero { base: Piezas; punta: Piezas }

/** Ala con grosor: `caida` la baja en el borde y `onda` la alabea. */
function ala(dentro: number, fuera: number, y: number, color: number, forro: number, caida = 0.03, onda = 0.03, lados = 14): Piezas {
  const alto = (u: number, v: number, g: number) => y + g - caida * v * v + Math.cos(u * PI2 * 2) * onda * v;
  const cara = (g: number) => (u: number, v: number): Terna => {
    const r = dentro + (fuera - dentro) * v;
    return [Math.sin(u * PI2) * r, alto(u, v, g), Math.cos(u * PI2) * r];
  };
  return [superficie(lados, 2, cara(0.02), color, { vario: 0.04 }), superficie(lados, 2, cara(-0.02), forro),
    superficie(lados, 1, (u, v) => [Math.sin(u * PI2) * fuera, alto(u, 1, 0.02 - v * 0.04), Math.cos(u * PI2) * fuera], color)];
}

function capucha(color: number, forro: number): Piezas {
  const concha = (r: number, c: number, abre: number) => superficie(9, 6, (u, v) => {
    const a = (0.5 + abre + u * (1 - 2 * abre) + 0.5) * PI2 * 1; // hueco centrado en +Z
    const h = v * PI * 0.8;
    const pico = Math.max(0, 0.3 - v) * 0.25;
    return [Math.sin(a) * Math.sin(h) * r, Math.cos(h) * r + 0.03 + pico, Math.cos(a) * Math.sin(h) * r - 0.03 - pico * 0.6];
  }, c, { vario: 0.05 });
  return [concha(0.345, color, 0.135), concha(0.325, forro, 0.13),
    // cuello ceñido: más ancho cortaría las hombreras y las capas
    superficie(10, 1, (u, v) => { const a = (0.08 + u * 0.84) * PI2; const r = 0.215 + v * 0.035; return [Math.sin(a) * r, -0.22 - v * 0.09, Math.cos(a) * r - 0.03]; }, color, { vario: 0.05 })];
}

export function sombrero(id: string, tinte = AZUL): Sombrero {
  const base: Piezas = [];
  const punta: Piezas = [];
  switch (id) {
    case '': break; // a pelo
    case 'visera-de-basalto': {
      const c = 0x5b5561;
      base.push(tubo([[0, 0.13, 0, 0.31], [0, 0.24, 0, 0.3], [0, 0.32, -0.01, 0.22], [0, 0.35, -0.01, 0.001]], 6, c, { vario: 0.08 }));
      base.push(bloque(0.62, 0.075, 0.28, 0x3b3640, { p: [0, 0.15, 0.3], r: [0.2, 0, 0], vario: 0.08 }), cilindro(0.318, 0.322, 0.05, 6, 0x8a6a48, { p: [0, 0.15, 0] }));
      // columnas de basalto
      [[-0.14, 0.26, 0.05], [-0.05, 0.36, -0.06], [0.05, 0.3, 0.02], [0.13, 0.22, -0.08]].forEach(([x, h, z], i) =>
        base.push(cilindro(0.062, 0.068, h, 6, i % 2 ? 0x4a4550 : 0x6d6674, { p: [x, 0.24 + h / 2, z], r: [0, i, 0], vario: 0.06 })));
      base.push(rombo(0.05, 0xd8a24a, { p: [0, 0.23, 0.29], e: [1, 1.2, 0.5] }));
      break;
    }
    case 'gorro-de-la-brasa':
      base.push(tubo([[0, 0.12, 0, 0.325], [0, 0.22, 0, 0.335], [0, 0.26, 0, 0.29]], 9, 0x7e2414, { vario: 0.07 }));
      for (let i = 0; i < 9; i++) base.push(cono(0.04, 0.09, 4, 0xffb13a, { p: [Math.sin(i * 0.698) * 0.325, 0.25, Math.cos(i * 0.698) * 0.325] }));
      punta.push(tubo([[0, 0.22, 0, 0.3], [0, 0.38, 0, 0.24], [0.04, 0.54, -0.03, 0.17], [0.0, 0.7, -0.07, 0.1], [0.09, 0.9, -0.1, 0.001]], 8, 0xe2501f, { vario: 0.08 }));
      punta.push(tubo([[-0.13, 0.32, 0.12, 0.1], [-0.19, 0.48, 0.12, 0.075], [-0.14, 0.66, 0.08, 0.001]], 6, 0xff8a2b, { vario: 0.08 }));
      punta.push(tubo([[0.14, 0.3, 0.1, 0.09], [0.21, 0.42, 0.08, 0.06], [0.17, 0.55, 0.06, 0.001]], 6, 0xffc04a, { vario: 0.08 }));
      break;
    case 'capucha-de-espuma':
      base.push(...capucha(0x3a8dd8, 0x1f5a9c));
      for (let i = 0; i < 15; i++) {
        const a = -0.75 + (i / 14) * (PI + 1.5);
        base.push(bola(0.055 + (i % 3) * 0.018, i % 3 === 1 ? 0xd2efff : 0xf6fdff, { p: [Math.cos(a) * 0.29, Math.sin(a) * 0.3 + 0.03, 0.17 + Math.sin(a) * 0.04], r: [i, i, 0] }, 1));
      }
      punta.push(tubo([[0, 0.31, -0.06, 0.14], [0, 0.42, -0.13, 0.1], [0, 0.46, -0.25, 0.055], [0, 0.4, -0.33, 0.001]], 6, 0x3a8dd8, { vario: 0.06 }));
      break;
    case 'sombrero-del-poniente':
      base.push(...ala(0.24, 0.62, 0.17, 0x43a78b, 0x2b6f5e, 0.02, 0.07, 16));
      base.push(tubo([[0, 0.17, 0, 0.275], [0, 0.28, 0, 0.255], [0, 0.37, -0.01, 0.225], [0, 0.35, -0.01, 0.12], [0, 0.34, -0.01, 0.001]], 10, 0x378d76, { vario: 0.06 }));
      base.push(cilindro(0.282, 0.288, 0.055, 10, COLOR.oro, { p: [0, 0.21, 0] }));
      for (const [g, l, c] of [[0, 0.62, 0xe6fff5], [0.35, 0.48, 0xaef0d6]]) {
        punta.push(superficie(2, 5, (u, v) => [0.25 + v * 0.16 + (u - 0.5) * 0.13 * Math.sin(v * PI * 0.85 + 0.35), 0.24 + Math.sin(v * 1.9) * l * 0.55 + g * 0.1, -0.05 - v * l - Math.abs(u - 0.5) * 0.06], c));
      }
      break;
    case 'corona-de-escoria':
      base.push(tubo([[0, 0.11, 0, 0.3], [0, 0.17, 0, 0.32], [0, 0.25, 0, 0.3]], 12, 0x453940, { vario: 0.12 }), aro(0.31, 0.018, 0xff7a2b, { p: [0, 0.14, 0], r: [PI / 2, 0, 0] }));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * PI2;
        const h = i % 2 ? 0.17 : 0.36;
        base.push(tubo([[Math.sin(a) * 0.3, 0.2, Math.cos(a) * 0.3, 0.075], [Math.sin(a) * 0.33, 0.22 + h * 0.5, Math.cos(a) * 0.33, 0.045], [Math.sin(a) * 0.4, 0.22 + h, Math.cos(a) * 0.4, 0.001]], 4, 0x3a2f35, { vario: 0.14 }));
        base.push(rombo(0.038, i % 2 ? 0xffb14a : 0xff5a22, { p: [Math.sin(a) * 0.335, 0.21, Math.cos(a) * 0.335], r: [0, a, 0], e: [0.8, 1.5, 0.6] }));
      }
      break;
    case 'capucha-de-sirga':
      base.push(...capucha(0x23808a, 0x124a52));
      for (const [y, r] of [[0.13, 0.335], [0.2, 0.31]]) {
        base.push(aro(r, 0.03, 0xe3c26e, { p: [0, y, -0.02], r: [PI / 2 - 0.22, 0, 0] }));
        for (let i = 0; i < 10; i++) base.push(caja(0.02, 0.066, 0.066, 0xb98f45, { p: [Math.sin(i * 0.628) * r, y + Math.cos(i * 0.628) * r * 0.218, Math.cos(i * 0.628) * r - 0.02], r: [0, i * 0.628, 0.5] }));
      }
      punta.push(tubo([[0, 0.3, -0.12, 0.17], [0, 0.36, -0.28, 0.12], [0, 0.3, -0.42, 0.08], [0, 0.12, -0.5, 0.05]], 7, 0x23808a, { vario: 0.07 }), bola(0.065, 0xe3c26e, { p: [0, 0.07, -0.51] }), cono(0.05, 0.14, 6, 0xe3c26e, { p: [0, -0.03, -0.51] }));
      break;
    case 'yelmo-de-estratos':
      [[0.12, 0.325, 0.33, 0x8a5f34], [0.2, 0.3, 0.325, 0xcf9d62], [0.28, 0.255, 0.295, 0x74502f], [0.36, 0.19, 0.245, 0xdcb277], [0.43, 0.09, 0.175, 0x8a5f34]].forEach(([y, a, b, c], i) =>
        base.push(cilindro(a, b, 0.085, 9, c, { p: [0, y, 0], r: [0, i * 0.3, 0], vario: 0.07 })));
      base.push(bloque(0.07, 0.24, 0.06, 0x74502f, { p: [0, 0.04, 0.295] }), rombo(0.05, 0x9fe08a, { p: [0, 0.2, 0.33], e: [1, 1.3, 0.6] }));
      for (const s of LADOS) base.push(bloque(0.07, 0.27, 0.21, 0x9a6b3c, { p: [s * 0.3, -0.02, 0.02], vario: 0.06 }), bloque(0.085, 0.07, 0.23, 0xdcb277, { p: [s * 0.302, 0.05, 0.02] }));
      punta.push(tubo([[0, 0.45, 0.02, 0.05], [0, 0.55, -0.02, 0.06], [0, 0.62, -0.1, 0.001]], 5, 0x7fae58, { vario: 0.1 }));
      break;
    case 'birrete-de-vendaval':
      base.push(tubo([[0, 0.12, 0, 0.31], [0, 0.22, 0, 0.3], [0, 0.29, 0, 0.27]], 10, 0x5fbfa2, { vario: 0.06 }), cilindro(0.315, 0.318, 0.045, 10, COLOR.oro, { p: [0, 0.14, 0] }));
      base.push(bloque(0.62, 0.05, 0.62, 0xd4fcec, { p: [0, 0.32, 0], r: [0, PI / 4, 0] }), bloque(0.5, 0.03, 0.5, 0x8fe0c6, { p: [0, 0.35, 0], r: [0, PI / 4, 0] }), bola(0.045, COLOR.oro, { p: [0, 0.38, 0] }));
      punta.push(tubo([[0.3, 0.36, 0.14, 0.012], [0.42, 0.33, 0.2, 0.012], [0.44, 0.16, 0.21, 0.012]], 4, COLOR.oro), cono(0.04, 0.13, 6, COLOR.oro, { p: [0.44, 0.12, 0.21] }));
      for (const s of LADOS) {
        for (let i = 0; i < 4; i++) {
          base.push(superficie(2, 3, (u, v) => { const l = 0.42 - i * 0.07; return [s * (0.28 + v * l), 0.2 - i * 0.06 + v * (0.3 - i * 0.1) + (u - 0.5) * 0.1 * Math.sin(v * PI * 0.8 + 0.5), -0.08 - v * 0.14 - (u - 0.5) * 0.03]; }, i % 2 ? 0xd9f7ee : 0xffffff));
        }
      }
      break;
    default: { // sombrero liso: cono clásico con la punta vencida
      const c = tinte.tela;
      base.push(...ala(0.24, 0.5, 0.16, c, tinte === AZUL ? 0x1a2c66 : tinte.pierna, 0.05, 0.035));
      base.push(cilindro(0.272, 0.29, 0.07, 9, 0x6b4a2c, { p: [0, 0.2, 0] }), bloque(0.09, 0.08, 0.03, COLOR.oro, { p: [0, 0.2, 0.28] }));
      punta.push(tubo([[0, 0.17, 0, 0.29], [0, 0.32, 0, 0.225], [0.01, 0.47, -0.02, 0.155], [0.05, 0.6, -0.07, 0.095], [0.14, 0.68, -0.14, 0.05], [0.23, 0.66, -0.2, 0.001]], 9, c, { vario: 0.07 }));
    }
  }
  return { base, punta };
}

// ---------- Ropajes (origen en los pies; mangas desde el hombro y el codo hacia -Y) ----------
export interface Ropaje {
  torso: Piezas; falda: Piezas; capa: Piezas;
  brazo: (lado: -1 | 1) => Piezas; antebrazo: (lado: -1 | 1) => Piezas;
  pierna: number;
}
export const HOMBRO = { x: 0.24, y: 0.97 } as const;
export const BRAZO = 0.21;
export const ANTEBRAZO = 0.21;

/** Busto con hombros: base de casi todas las prendas. */
const busto = (color: number, ancho = 1) => tubo([[0, 1.09, 0, 0.11], [0, 1.04, 0, 0.2 * ancho], [0, 0.94, 0, 0.255 * ancho], [0, 0.78, 0, 0.235 * ancho], [0, 0.6, 0, 0.225 * ancho]], 10, color, { e: [1.08, 1, 0.88], vario: 0.04 });

/** Falda con pliegues que se abren hacia el bajo, con ribete. `corte` deja una abertura delante. */
function falda(color: number, ribete: number, bajo: number, vuelo: number, pliegues = 9, corte = 0, desde = 0.68): Piezas {
  const lados = pliegues * 2;
  const forma = (sobra: number, v0: number, v1: number) => (u: number, vv: number): Terna => {
    const v = v0 + (v1 - v0) * vv;
    const i = Math.round(u * lados);
    const a = PI2 * (corte / 2 + (i / lados) * (1 - corte));
    const r = 0.225 + (vuelo - 0.225) * Math.pow(v, 0.85) + (i % 2 ? 1 : -1) * 0.03 * v * v + sobra;
    return [Math.sin(a) * r * 1.06, desde + (bajo - desde) * v - (i % 2 ? 0 : 0.012) * v, Math.cos(a) * r * 0.94];
  };
  return [degradado(superficie(lados, 5, forma(0, 0, 1), color, { vario: 0.05 }), bajo, 0.82, desde, 1.06),
    superficie(lados, 1, forma(0.012, 0.88, 1.01), ribete, { vario: 0.04 })];
}

/** Capa curva con forro. `picos` recorta el bajo. */
function capa(color: number, forro: number, ancho: number, bajo: number, picos = 0, x = 0): Piezas {
  const alto = 1.03;
  const cara = (g: number) => (u: number, v: number): Terna => {
    const s = u * 2 - 1;
    const medio = 0.24 + (ancho - 0.24) * Math.pow(v, 0.8);
    const pliegue = (Math.round(u * 8) % 2 ? 1 : -1) * 0.022 * v;
    const pico = picos ? Math.abs(((u * picos) % 1) * 2 - 1) * 0.12 * v * v : 0;
    return [x + Math.sin(s * 1.15) * medio, alto + (bajo - alto) * v + pico, -0.2 - v * 0.2 + (1 - Math.cos(s * 1.15)) * 0.26 + pliegue + g];
  };
  return [degradado(superficie(8, 6, cara(-0.012), color, { vario: 0.05 }), bajo, 0.85, alto, 1.05), superficie(8, 6, cara(0.012), forro, { vario: 0.04 })];
}

const cinto = (color: number, hebilla: number, y = 0.68, r = 0.245): Piezas => [
  cilindro(r, r + 0.008, 0.07, 10, color, { p: [0, y, 0], e: [1.08, 1, 0.92] }), bloque(0.1, 0.09, 0.035, hebilla, { p: [0, y, r * 0.93] }), bloque(0.05, 0.045, 0.045, color, { p: [0, y, r * 0.93] })];
const collar = (color: number, y = 1.03, r0 = 0.15, r1 = 0.33, alto = 0.13): THREE.BufferGeometry =>
  superficie(12, 2, (u, v) => { const a = u * PI2; const r = r0 + (r1 - r0) * v + (Math.round(u * 12) % 2 ? 0.012 : -0.012) * v; return [Math.sin(a) * r * 1.08, y + 0.05 - alto * v * v, Math.cos(a) * r * 0.92]; }, color, { vario: 0.05 });

/** Manga acampanada con forro y ribete. */
function manga(color: number, ribete: number, boca = 0.115, hombro = 0.105) {
  return {
    brazo: (): Piezas => [bola(hombro, color, { p: [0, -0.01, 0], vario: 0.04 }), tubo([[0, 0.02, 0, 0.085], [0, -BRAZO, 0, 0.078]], 8, color, { vario: 0.04 })],
    antebrazo: (): Piezas => [bola(0.079, color, {}), tubo([[0, 0.01, 0, 0.077], [0, -0.1, 0, 0.5 * (0.077 + boca)], [0, -0.175, 0, boca]], 8, color, { vario: 0.05 }),
      tubo([[0, -0.15, 0, boca * 0.97], [0, -0.182, 0, boca * 1.09]], 8, ribete), cilindro(boca * 0.95, boca * 0.95, 0.01, 8, 0x2a2024, { p: [0, -0.165, 0] })],
  };
}

/** Con capucha, el Manto del horno va sin su cuello alto, que la cortaría. */
export function ropaje(id: string, capucha = false, tinte = AZUL): Ropaje {
  switch (id) {
    case 'tunica-del-pedernal': {
      const c = 0x94704a;
      const m = manga(c, 0x4a4248, 0.095);
      return {
        torso: [busto(c), collar(0x6d6674, 1.03, 0.14, 0.27, 0.08), ...cinto(0x4a4248, 0xd8a24a), rombo(0.075, 0x3b3640, { p: [0, 0.87, 0.225], e: [1, 1.3, 0.6] }),
          ...LADOS.flatMap((s) => [rombo(0.16, 0x6d6674, { p: [s * 0.29, 1.02, 0], r: [0.3, 0.4, s * 0.7], e: [1.1, 0.8, 1], vario: 0.1 }), rombo(0.09, 0x4a4550, { p: [s * 0.36, 1.1, -0.04], r: [0.5, 0, -s * 0.5], e: [0.8, 1.5, 0.8], vario: 0.1 })])],
        falda: [...falda(c, 0x4a4248, 0.32, 0.36, 7),
          ...[0, 1, 2, 3, 4].map((i) => { const a = -0.9 + i * 0.45; return bloque(0.13, 0.3 - Math.abs(i - 2) * 0.04, 0.03, i % 2 ? 0x6b4e30 : 0x5a4028, { p: [Math.sin(a) * 0.31, 0.52, Math.cos(a) * 0.29], r: [-0.2, a, 0] }); })],
        capa: [], brazo: m.brazo, antebrazo: m.antebrazo, pierna: 0x4a4248,
      };
    }
    case 'manto-del-horno': {
      const c = 0xc93c1c;
      const m = manga(c, 0xffa53a, 0.15);
      return {
        torso: [busto(c), ...cinto(0x5c1a10, 0xffb13a), ...(capucha ? [] : [superficie(9, 2, (u, v) => { const a = (0.16 + u * 0.68) * PI2; const r = 0.19 + v * 0.26; return [Math.sin(a) * r, 1.03 + v * (0.15 + (Math.round(u * 9) % 2) * 0.07), Math.cos(a) * r - 0.02]; }, 0x8a2413, { vario: 0.06 })]),
          rombo(0.06, 0xffc04a, { p: [0, 0.97, 0.235], e: [1, 1.2, 0.6] })],
        falda: [...falda(c, 0x8a2413, 0.14, 0.44, 10), ...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * PI2; const h = 0.2 + (i % 3) * 0.07; return tubo([[Math.sin(a) * 0.452, 0.13, Math.cos(a) * 0.41, 0.075], [Math.sin(a + 0.05) * 0.44, 0.13 + h * 0.55, Math.cos(a + 0.05) * 0.4, 0.045], [Math.sin(a - 0.05) * 0.4, 0.13 + h, Math.cos(a - 0.05) * 0.36, 0.001]], 4, i % 2 ? 0xff8a2b : 0xffc04a); })],
        capa: capa(0x8a2413, 0xff8a2b, 0.42, 0.2, 5), brazo: m.brazo, antebrazo: m.antebrazo, pierna: 0x3a1a14,
      };
    }
    case 'toga-de-la-marea': {
      const c = 0x2f78cc;
      const m = manga(c, 0xe2f6ff, 0.165);
      return {
        torso: [busto(c), superficie(3, 9, (u, v) => { const t = v * PI * 1.1 - 0.1; return [0.25 - v * 0.5 + (u - 0.5) * 0.09, 1.04 - v * 0.42 - (u - 0.5) * 0.11, Math.sin(t) * 0.12 + 0.14]; }, 0x9fdcff, { vario: 0.05 }),
          superficie(3, 9, (u, v) => { const t = v * PI * 1.1 - 0.1; return [0.25 - v * 0.5 + (u - 0.5) * 0.09, 1.04 - v * 0.42 - (u - 0.5) * 0.11, -Math.sin(t) * 0.13 - 0.12]; }, 0x9fdcff, { vario: 0.05 }),
          cilindro(0.07, 0.07, 0.03, 8, 0xf6fdff, { p: [0.2, 1.0, 0.17], r: [PI / 2, 0, 0.3] }), ...cinto(0x1c4d8c, 0xe2f6ff)],
        falda: [...falda(c, 0x1c4d8c, 0.17, 0.42, 9), ...falda(0x4f9ae6, 0xe2f6ff, 0.36, 0.37, 9), ...Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * PI2; return bola(0.058 + (i % 2) * 0.02, 0xf0fbff, { p: [Math.sin(a) * 0.445, 0.17 + (i % 2) * 0.02, Math.cos(a) * 0.4], e: [1.1, 0.8, 1], r: [i, i, 0] }, 0); })],
        capa: [], brazo: m.brazo, antebrazo: m.antebrazo, pierna: 0x17406e,
      };
    }
    case 'capa-de-las-corrientes': {
      const c = 0x369c80;
      const m = manga(c, 0xd9fff0, 0.1);
      return {
        torso: [busto(c), collar(0x9df0d0, 1.03, 0.14, 0.3, 0.1), ...cinto(0xd9fff0, COLOR.oro), rombo(0.05, COLOR.oro, { p: [0, 1.0, 0.24], e: [1, 1.2, 0.6] })],
        falda: falda(c, 0xd9fff0, 0.36, 0.34, 8),
        capa: [...capa(0x7fdcbc, 0x43a78b, 0.2, 0.12, 1, -0.2), ...capa(0xb8f6de, 0x5fbfa2, 0.22, 0.04, 1, 0), ...capa(0x7fdcbc, 0x43a78b, 0.2, 0.12, 1, 0.2)],
        brazo: m.brazo, antebrazo: m.antebrazo, pierna: 0x205446,
      };
    }
    case 'abrigo-de-la-fragua': {
      const c = 0x6b3527;
      const m = manga(c, 0xd8652a, 0.11, 0.12);
      return {
        torso: [busto(c, 1.08), ...cinto(0x2a1710, COLOR.oro, 0.7, 0.262),
          bloque(0.27, 0.3, 0.04, 0x3a2219, { p: [0, 0.87, 0.225], r: [-0.08, 0, 0] }), ...LADOS.map((s) => caja(0.035, 0.26, 0.03, 0x8a5433, { p: [s * 0.13, 0.98, 0.19], r: [-0.35, 0, s * 0.25] })),
          ...LADOS.flatMap((s) => [bloque(0.24, 0.07, 0.3, 0xd8652a, { p: [s * 0.29, 1.05, 0], r: [0, 0, -s * 0.3], vario: 0.06 }), bloque(0.2, 0.06, 0.26, 0xf08a3c, { p: [s * 0.26, 1.1, 0], r: [0, 0, -s * 0.25], vario: 0.06 })]),
          superficie(8, 1, (u, v) => { const a = (0.14 + u * 0.72) * PI2; const r = 0.17 + v * 0.1; return [Math.sin(a) * r, 1.04 + v * 0.15, Math.cos(a) * r]; }, 0x4a2319, { vario: 0.06 })],
        falda: [...falda(c, 0xd8652a, 0.18, 0.4, 7, 0.12), bloque(0.32, 0.46, 0.035, 0x3a2219, { p: [0, 0.44, 0.275], r: [-0.2, 0, 0] }), ...[[-0.09, 0.03], [0.08, -0.02]].map(([x, g]) => bloque(0.04, 0.2, 0.03, 0xb8bcc6, { p: [x, 0.55, 0.285], r: [-0.2, 0, g] }))],
        capa: [], brazo: m.brazo, antebrazo: m.antebrazo, pierna: 0x2a1710,
      };
    }
    case 'jubon-de-las-esclusas': {
      const c = 0x2590be;
      const m = manga(c, 0xd4dde2, 0.082, 0.1);
      return {
        torso: [busto(c), ...cinto(0x14506c, 0xd4dde2), ...[-0.1, 0.1].map((x) => caja(0.03, 0.36, 0.02, 0x14506c, { p: [x, 0.87, 0.222] })),
          aro(0.105, 0.024, 0xe6edf1, { p: [0, 0.87, 0.24] }), ...[0, 1, 2].map((i) => caja(0.2, 0.024, 0.024, 0xe6edf1, { p: [0, 0.87, 0.242], r: [0, 0, (i * PI) / 3] })), cilindro(0.032, 0.032, 0.04, 6, COLOR.oro, { p: [0, 0.87, 0.25], r: [PI / 2, 0, 0] }),
          ...LADOS.flatMap((s) => [bola(0.15, 0x6ccbe8, { p: [s * 0.27, 0.99, 0], e: [1, 0.95, 1], vario: 0.1 }), cilindro(0.11, 0.11, 0.03, 8, 0x14506c, { p: [s * 0.33, 0.9, 0], r: [0, 0, s * 0.4] })])],
        falda: falda(0x14506c, 0xd4dde2, 0.46, 0.35, 8),
        capa: [], brazo: m.brazo, antebrazo: m.antebrazo, pierna: 0xdfe9ee,
      };
    }
    case 'coraza-de-adobe': {
      const m = manga(0x8a5433, 0xd99360, 0.1);
      const ladrillos: Piezas = [];
      for (let f = 0; f < 4; f++) {
        for (let i = 0; i < 11; i++) {
          const a = ((i + (f % 2) * 0.5) / 11) * PI2;
          ladrillos.push(bloque(0.148, 0.088, 0.07, [0xc9794a, 0xe09b66, 0xb0663c][(i * 2 + f) % 3], { p: [Math.sin(a) * 0.275, 0.68 + f * 0.097, Math.cos(a) * 0.24], r: [0, a, 0], vario: 0.05 }));
        }
      }
      return {
        torso: [busto(0x8a5433), ...ladrillos, collar(0x74502f, 1.04, 0.14, 0.26, 0.05),
          ...LADOS.flatMap((s) => [bloque(0.24, 0.13, 0.34, 0xc9794a, { p: [s * 0.31, 1.03, 0], r: [0, 0, -s * 0.18], vario: 0.06 }), bloque(0.18, 0.09, 0.26, 0xe09b66, { p: [s * 0.3, 1.12, 0], r: [0, 0, -s * 0.18], vario: 0.06 })])],
        falda: falda(0x74502f, 0xd99360, 0.34, 0.35, 6),
        capa: [], brazo: m.brazo, antebrazo: m.antebrazo, pierna: 0x4e3320,
      };
    }
    case 'capa-del-cielo-abierto': {
      const c = 0x5cc3e2;
      const m = manga(0xf4fbff, c, 0.12);
      const pluma = (s: number, i: number) => superficie(2, 4, (u, v) => { const l = 0.52 - i * 0.09; const g = 0.95 - i * 0.42; return [s * (0.2 + Math.cos(g) * v * l), 1.02 - i * 0.05 + Math.sin(g) * v * l + (u - 0.5) * 0.15 * Math.sin(v * PI * 0.75 + 0.6), -0.21 - v * 0.12 - (u - 0.5) * 0.02]; }, [0xffffff, 0xc9f1fb, c, 0x3f9fc0][i]);
      return {
        torso: [busto(0xf4fbff), collar(c, 1.03, 0.14, 0.28, 0.08), ...cinto(c, COLOR.oro), bola(0.045, COLOR.oro, { p: [0, 1.0, 0.24] }), ...LADOS.flatMap((s) => [0, 1, 2, 3].map((i) => pluma(s, i)))],
        falda: falda(0xf4fbff, c, 0.34, 0.34, 9),
        capa: capa(c, 0xe2f8ff, 0.36, 0.38, 3), brazo: m.brazo, antebrazo: m.antebrazo, pierna: 0x4aa9c8,
      };
    }
    default: {
      const c = tinte.tela;
      const m = manga(c, tinte.ribete, 0.125);
      return {
        torso: [busto(c), collar(tinte.clara, 1.04, 0.13, 0.33, 0.14), ...cinto(0x6b4a2c, COLOR.oro), rombo(0.045, COLOR.menta, { p: [0, 1.0, 0.265], e: [1, 1.2, 0.6] })],
        falda: falda(c, tinte.ribete, 0.15, 0.42, 9),
        capa: capa(tinte.honda, tinte.clara, 0.42, 0.18), brazo: m.brazo, antebrazo: m.antebrazo, pierna: tinte.pierna,
      };
    }
  }
}

/** Mano: la derecha se cierra sobre el báculo (eje Y); la izquierda queda abierta. */
export function mano(personaje: PersonajeId, cerrada: boolean): Piezas {
  const c = { castano: 0xf4c39b, pelirroja: 0xfbd3b4, rizado: 0xc98a5c, canoso: 0xefbf9c }[personaje];
  if (cerrada) {
    return [bloque(0.075, 0.11, 0.075, c, { p: [0, 0, -0.052] }), ...[0.036, 0, -0.036].map((y) => bloque(0.108, 0.032, 0.05, c, { p: [0.006, y, 0.034] })),
      bloque(0.032, 0.034, 0.09, c, { p: [-0.05, 0.03, 0] }), bloque(0.03, 0.09, 0.075, c, { p: [0.05, 0, 0] })];
  }
  return [bloque(0.045, 0.085, 0.085, c, { p: [0, -0.04, 0] }), ...[-0.03, 0, 0.03].map((z) => bloque(0.034, 0.075, 0.027, c, { p: [-0.008, -0.11 + Math.abs(z) * 0.3, z], r: [0, 0, -0.25] })),
    bloque(0.03, 0.065, 0.03, c, { p: [-0.018, -0.055, 0.056], r: [-0.7, 0, -0.2] })];
}

// ---------- Botas (`pie`: origen en el tobillo, suelo en -TOBILLO, punta hacia +Z; `cana`: del tobillo hacia arriba) ----------
export const TOBILLO = 0.08;
export interface Bota { pie: Piezas; cana: Piezas }

export function bota(id: string): Bota {
  /** Zapato de suela plana, empeine redondeado y punta. */
  const zapato = (color: number, suela: number, ancho = 0.17, largo = 0.3, alto = 0.13): Piezas => [
    superficie(8, 3, (u, v) => {
      const a = u * PI2;
      const r = [1, 1.04, 0.86, 0.0][Math.round(v * 3)];
      const z = Math.cos(a) * largo * 0.5 * r;
      return [Math.sin(a) * ancho * 0.5 * r, -TOBILLO + 0.02 + [0, 0.35, 0.75, 1][Math.round(v * 3)] * alto * (z > 0 ? 0.72 : 1.05), 0.045 + z];
    }, color, { vario: 0.05 }),
    pieza(new THREE.CylinderGeometry(0.5, 0.5, 0.03, 8), suela, { p: [0, -TOBILLO + 0.015, 0.045], e: [ancho * 1.08, 1, largo * 1.05] })];
  const cana = (color: number, alto: number, r0 = 0.075, r1 = 0.09): THREE.BufferGeometry => tubo([[0, -0.03, 0, r0], [0, alto * 0.5, 0, (r0 + r1) / 2], [0, alto, 0, r1]], 8, color, { vario: 0.05 });
  const vuelta = (color: number, y: number, r = 0.1, alto = 0.05) => cilindro(r, r * 0.95, alto, 8, color, { p: [0, y, 0] });
  switch (id) {
    case 'botas-de-cantera':
      return { pie: [...zapato(0x7a654d, 0x3b3640, 0.22, 0.34, 0.16), bloque(0.21, 0.11, 0.13, 0x9a97a2, { p: [0, -0.01, 0.17], vario: 0.08 })],
        cana: [cana(0x7a654d, 0.17, 0.09, 0.105), vuelta(0x9a97a2, 0.17, 0.122, 0.06), ...[0.05, 0.1].map((y) => bloque(0.12, 0.022, 0.03, 0x4a4248, { p: [0, y, 0.09] }))] };
    case 'grebas-de-ascua':
      return { pie: [...zapato(0x43292a, 0xff7a2b), bloque(0.13, 0.06, 0.12, 0xe2501f, { p: [0, 0.0, 0.12], r: [0.35, 0, 0] })],
        cana: [cana(0x43292a, 0.22, 0.08, 0.095), bloque(0.13, 0.22, 0.045, 0xe2501f, { p: [0, 0.11, 0.09], vario: 0.06 }), ...[-0.045, 0, 0.045].map((x) => cono(0.034, x ? 0.11 : 0.18, 4, 0xffb13a, { p: [x, x ? 0.26 : 0.3, 0.095], r: [0.12, 0, -x * 4] }))] };
    case 'botas-de-ribera':
      return { pie: zapato(0x256fae, 0x17406e, 0.19, 0.31), cana: [cana(0x3a8dd8, 0.22, 0.08, 0.125), vuelta(0xd2efff, 0.215, 0.14, 0.055), ...[0, 1, 2].map((i) => bola(0.022, 0xf0fbff, { p: [0.09, 0.14 - i * 0.05, 0.05] }))] };
    case 'botas-de-pluma':
      return { pie: zapato(0xd6f7ea, 0x8fe0c6, 0.15, 0.29, 0.11),
        cana: [cana(0xd6f7ea, 0.13, 0.068, 0.08), vuelta(0x8fe0c6, 0.12, 0.09, 0.03), ...LADOS.flatMap((s) => [0, 1, 2].map((i) => superficie(2, 3, (u, v) => { const l = 0.26 - i * 0.05; return [s * (0.07 + v * 0.07), 0.1 - i * 0.035 + v * (0.17 - i * 0.07) + (u - 0.5) * 0.07 * Math.sin(v * 2.4 + 0.5), -0.02 - v * l]; }, i === 1 ? 0xd9f7ee : 0xffffff)))] };
    case 'botas-de-tizon':
      return { pie: [...zapato(0x33292e, 0xff6a2b, 0.17, 0.3), tubo([[0, -0.03, 0.17, 0.055], [0, 0.0, 0.24, 0.04], [0, 0.07, 0.27, 0.02], [0, 0.11, 0.24, 0.001]], 5, 0x33292e), bola(0.026, 0xffb13a, { p: [0, 0.1, 0.245] })],
        cana: [cana(0x33292e, 0.17), vuelta(0xff6a2b, 0.165, 0.098, 0.028), ...[0, 2.1, 4.2].map((a) => caja(0.014, 0.09, 0.014, 0xff8a2b, { p: [Math.sin(a) * 0.086, 0.07, Math.cos(a) * 0.086], r: [0, 0, 0.3] }))] };
    case 'sandalias-del-canal':
      return { pie: [...zapato(COLOR.piel, 0x23808a, 0.14, 0.26, 0.09), bloque(0.17, 0.035, 0.32, 0x23808a, { p: [0, -TOBILLO + 0.018, 0.045] }), ...[0.02, 0.1].map((z) => bloque(0.155, 0.075, 0.035, 0x35b2c4, { p: [0, -0.035, z] }))],
        cana: [cana(COLOR.piel, 0.2, 0.052, 0.062), ...[0.03, 0.09, 0.15].map((y, i) => aro(0.062, 0.014, 0x35b2c4, { p: [0, y, 0], r: [PI / 2 + (i % 2 ? 0.3 : -0.3), 0, 0] }))] };
    case 'botas-de-arcilla-cocida':
      return { pie: [bola(0.14, 0xd06f42, { p: [0, 0.0, 0.06], e: [0.95, 0.62, 1.25], vario: 0.06 }), cilindro(0.12, 0.13, 0.03, 9, 0x8a4526, { p: [0, -TOBILLO + 0.015, 0.05], e: [0.95, 1, 1.3] })],
        cana: [cana(0xb85c35, 0.14, 0.09, 0.1), aro(0.103, 0.028, 0xeaa878, { p: [0, 0.14, 0], r: [PI / 2, 0, 0] }), aro(0.092, 0.012, 0xeaa878, { p: [0, 0.06, 0], r: [PI / 2, 0, 0] })] };
    case 'botines-de-la-rafaga':
      return { pie: [...zapato(0x43a78b, 0xd4fcec, 0.15, 0.3, 0.11), cono(0.05, 0.13, 5, 0x43a78b, { p: [0, -0.035, 0.24], r: [PI / 2 - 0.35, 0, 0] }), ...LADOS.map((s) => superficie(1, 3, (u, v) => [s * (0.075 + v * 0.05), 0 + v * 0.1 + (u - 0.5) * 0.08 * (1 - v), -0.04 - v * 0.24], 0xd4fcec))],
        cana: [cana(0x378d76, 0.08), vuelta(COLOR.oro, 0.08, 0.092, 0.024)] };
    default:
      return { pie: zapato(0x8a5531, COLOR.cueroOscuro), cana: [cana(0x8a5531, 0.16), vuelta(0x5e3a22, 0.155, 0.102, 0.05), bloque(0.05, 0.05, 0.02, COLOR.oro, { p: [0, 0.04, 0.085] })] };
  }
}

// ---------- Báculos (origen en la mano; la punta queda en y ≈ PUNTA_BACULO) ----------
export const PUNTA_BACULO = 0.92;
/** `orbita` gira alrededor de la gema. */
export interface Baston { madera: Piezas; gema: Piezas; orbita: Piezas }

export function baculo(id: string): Baston {
  /** Vara con nudos y ligera curva. */
  const vara = (color: number, r = 0.032, hasta = 0.75, nudo = 0.006, lados = 6) => tubo(Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return [Math.sin(t * 5) * nudo * 1.5, hasta - t * (hasta + 0.55), Math.cos(t * 4) * nudo, r * (1.05 - t * 0.25) + (i % 3 === 1 ? nudo : 0)] as [number, number, number, number];
  }), lados, color, { vario: 0.09 });
  const agarre = (color: number) => [-0.07, -0.025, 0.02, 0.065].map((y, i) => cilindro(0.041, 0.041, 0.026, 7, color, { p: [0, y, 0], r: [i % 2 ? 0.16 : -0.16, 0, 0] }));
  const regaton = (color: number) => cono(0.036, 0.09, 6, color, { p: [0, -0.56, 0], r: [PI, 0, 0] });
  switch (id) {
    case 'aguja-de-vendaval':
      return {
        madera: [vara(0xeaf6f1, 0.022, 0.72, 0.001, 8), ...agarre(0x5fbfa2), regaton(COLOR.oro), cilindro(0.045, 0.024, 0.07, 6, COLOR.oro, { p: [0, 0.72, 0] }),
          ...LADOS.map((s) => superficie(1, 5, (u, v) => { const a = v * 2.3; return [s * (Math.sin(a) * 0.15 + 0.012), 0.74 + v * 0.36, (u - 0.5) * 0.045 * (1 - v)]; }, 0xf6fffb)), cono(0.028, 0.3, 5, 0xeaf6f1, { p: [0, 1.2, 0] })],
        gema: [rombo(0.062, 0x9dffd8, { p: [0, 0.92, 0], e: [1, 2, 1] })],
        orbita: [aro(0.15, 0.01, COLOR.oro, { p: [0, 0.92, 0], r: [PI / 2 - 0.35, 0, 0] }), aro(0.115, 0.009, 0xb8f6de, { p: [0, 0.92, 0], r: [PI / 2 + 0.5, 0.3, 0] })],
      };
    case 'corazon-de-obsidiana':
      return {
        madera: [vara(0x3a2f3c, 0.045, 0.72, 0.008, 5), ...agarre(0x8a2430), regaton(0x1c1622),
          ...[0, 1, 2, 3].map((i) => { const a = i * PI / 2 + PI / 4; const x = Math.sin(a); const z = Math.cos(a); return tubo([[x * 0.03, 0.68, z * 0.03, 0.045], [x * 0.16, 0.8, z * 0.16, 0.04], [x * 0.17, 0.96, z * 0.17, 0.028], [x * 0.08, 1.14 + (i % 2) * 0.06, z * 0.08, 0.001]], 4, 0x241c2c, { vario: 0.16 }); })],
        gema: [pieza(new THREE.DodecahedronGeometry(0.095), 0xff3348, { p: [0, 0.92, 0], vario: 0.22 })],
        orbita: [0, 1, 2].map((i) => rombo(0.03, 0xff7a6a, { p: [Math.sin(i * 2.09) * 0.23, 0.92 + (i - 1) * 0.06, Math.cos(i * 2.09) * 0.23], e: [0.7, 1.5, 0.7] })),
      };
    case 'ojo-de-nacar':
      return {
        madera: [vara(0xc4b5d6, 0.03, 0.7), ...agarre(0x7a5ac0), regaton(COLOR.oro), tubo([[0, 0.79, 0, 0.09], [0, 0.73, 0, 0.055], [0, 0.66, 0, 0.034]], 8, COLOR.oro),
          aro(0.185, 0.024, 0xe6dcf4, { p: [0, 0.94, 0] }), ...Array.from({ length: 7 }, (_, i) => { const a = -1.2 + i * 0.4; return cono(0.022, 0.09 + (i === 3 ? 0.07 : 0), 4, COLOR.oro, { p: [Math.sin(a) * 0.235, 0.94 + Math.cos(a) * 0.235, 0], r: [0, 0, -a] }); })],
        gema: [bola(0.115, 0xf8f0ff, { p: [0, 0.94, 0], vario: 0.06 }, 2), ...LADOS.flatMap((s) => [bola(0.06, 0x8a66dc, { p: [0, 0.94, s * 0.075], e: [1, 1, 0.7] }), bola(0.028, 0x2a1a4a, { p: [0, 0.94, s * 0.108], e: [1, 1.3, 0.6] })])],
        orbita: [0, 1, 2, 3].map((i) => bola(0.018, 0xffffff, { p: [Math.sin(i * 1.57) * 0.25, 0.94, Math.cos(i * 1.57) * 0.25] })),
      };
    case 'rama-de-los-ciclos':
      return {
        madera: [vara(0x7d6638, 0.032, 0.7, 0.014, 6), ...agarre(0x5a8a3a), ...Array.from({ length: 15 }, (_, i) => { const a = PI + 0.15 + i * 0.36; const b = a + 0.4; const r = 0.17 - i * 0.004; const q = r - 0.004; const d = Math.hypot(Math.sin(b) * q - Math.sin(a) * r, Math.cos(b) * q - Math.cos(a) * r); const an = Math.atan2(-(Math.sin(b) * q - Math.sin(a) * r), Math.cos(b) * q - Math.cos(a) * r); return cilindro(0.028 - i * 0.001, 0.03 - i * 0.001, d * 1.15, 5, i % 2 ? 0x7d6638 : 0x8f7644, { p: [(Math.sin(a) * r + Math.sin(b) * q) / 2, 0.9 + (Math.cos(a) * r + Math.cos(b) * q) / 2, 0], r: [0, 0, an] }); }),
          tubo([[0.02, 0.55, 0, 0.02], [0.1, 0.62, 0.02, 0.015], [0.17, 0.62, 0.03, 0.002]], 4, 0x7d6638),
          ...[[0.2, 0.64, 0.9], [-0.2, 0.86, -0.9], [-0.15, 1.06, -0.5], [0.05, 1.11, 0.2], [0.2, 1.0, 0.8], [0.17, 0.57, 1.6]].map(([x, y, g], i) => rombo(0.066, i % 2 ? 0x8fd456 : 0x6cb23e, { p: [x, y, (i % 2 - 0.5) * 0.05], r: [0.3, i, -g], e: [0.55, 1.3, 0.22] }))],
        gema: [bola(0.062, 0xd0ff7a, { p: [0, 0.91, 0] }), bola(0.03, 0xffffff, { p: [0, 0.93, 0.03] })],
        orbita: [0, 1, 2].map((i) => rombo(0.026, 0xaef06a, { p: [Math.sin(i * 2.09) * 0.11, 0.91 + (i - 1) * 0.05, Math.cos(i * 2.09) * 0.11], e: [0.6, 1.3, 0.3] })),
      };
    case 'columna-de-ambar':
      return {
        madera: [vara(0x6b472b, 0.046, 0.64, 0.004, 8), ...agarre(0xd99a3c), cilindro(0.055, 0.065, 0.07, 8, COLOR.oro, { p: [0, -0.54, 0] }), cilindro(0.13, 0.06, 0.09, 8, 0xa87642, { p: [0, 0.66, 0], vario: 0.06 }), cilindro(0.14, 0.14, 0.035, 8, COLOR.oro, { p: [0, 0.72, 0] }),
          ...[0, 1, 2, 3].map((i) => cilindro(0.017, 0.017, 0.38, 5, COLOR.oro, { p: [Math.sin(i * 1.57 + 0.78) * 0.115, 0.92, Math.cos(i * 1.57 + 0.78) * 0.115] })), cilindro(0.115, 0.14, 0.05, 8, 0xa87642, { p: [0, 1.13, 0] }), cono(0.09, 0.14, 8, COLOR.oro, { p: [0, 1.22, 0] })],
        gema: [tubo([[0, 1.1, 0, 0.055], [0, 1.0, 0, 0.088], [0, 0.85, 0, 0.088], [0, 0.74, 0, 0.055]], 6, 0xffae25, { vario: 0.14 })],
        orbita: [],
      };
    default: // cristal-del-sello
      return {
        madera: [vara(0x7d4d2e, 0.032, 0.7), ...agarre(0x4e2f1d), regaton(COLOR.cueroOscuro), tubo([[0, 0.83, 0, 0.1], [0, 0.76, 0, 0.07], [0, 0.68, 0, 0.036]], 6, 0x5e3a22, { vario: 0.08 }),
          ...[0, 1, 2].map((i) => { const a = i * 2.09 + 0.5; return tubo([[Math.sin(a) * 0.07, 0.76, Math.cos(a) * 0.07, 0.026], [Math.sin(a) * 0.14, 0.86, Math.cos(a) * 0.14, 0.02], [Math.sin(a) * 0.12, 0.97, Math.cos(a) * 0.12, 0.001]], 4, 0x5e3a22); })],
        gema: [rombo(0.115, 0x86f2c8, { p: [0, 0.97, 0], e: [1, 1.5, 1], vario: 0.13 })],
        orbita: [0, 1].map((i) => rombo(0.028, 0xc9ffe8, { p: [(i ? 1 : -1) * 0.2, 0.97 + (i ? 0.05 : -0.04), 0], e: [0.8, 1.5, 0.8] })),
      };
  }
}
