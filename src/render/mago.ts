// Mago articulado. Las manos y los pies se colocan por cinemática inversa: cada pose dice dónde
// están y el cuerpo se adapta. Las poses se mezclan por pesos y nunca saltan de una a otra.
import * as THREE from 'three';
import { Muelle, acercarAngulo, fundir, movimientoReducido, suave } from './comun';
import { terminar } from './reservas';
import { crearTelas } from './tela';
import { ANTEBRAZO, BRAZO, HOMBRO, PUNTA_BACULO, TOBILLO, AZUL, baculo, bota, cabeza, mano as piezasMano, ropaje, sombrero, type Tinte } from './vestuario';
import { galas, type Aspecto } from './galas';
import { COLOR, bola, malla, materialPlano, pieza, rombo, superficie, tubo } from './comun';
import type { Categoria, ElementoHechizo, Equipo } from '../contratos';

export interface PoseMago {
  /** Velocidad en ejes del mago: `adelante` hacia donde mira, `lado` hacia su izquierda (+X local). */
  adelante: number;
  lado: number;
  vertical: number;
  enSuelo: boolean;
  preparando: number;  // 0 = no; si no, progreso 0..1
  elemento?: ElementoHechizo; // el del hechizo que prepara
  pitch: number;
  muerto?: boolean;
  /** De 0 a 1: presenta el báculo, apartado del cuerpo, y lo mira. */
  exhibe?: number;
  /** De 0 a 1: el bajo de la túnica, algo recogido para que se vean las botas. */
  recoge?: number;
  /** De 0 a 1: el báculo plantado en el suelo, a un lado, y el cuerpo erguido. */
  planta?: number;
}
export const QUIETO: PoseMago = { adelante: 0, lado: 0, vertical: 0, enSuelo: true, preparando: 0, pitch: 0 };

export interface Mago {
  grupo: THREE.Group;
  /** Lo que mide la cabeza con lo que lleva puesto: altura desde el suelo y anchura. */
  cabeza: { alto: number; ancho: number };
  /** El hueso de la cabeza, para lo que se le ponga encima. */
  testa: THREE.Group;
  /** Postura del momento; con `imitar`, otro mago la sigue donde este lo deja. */
  postura(): { pose: Pose; reloj: number; quieto: number };
  imitar(otro: Mago): void;
  animar(dt: number, pose: PoseMago): void;
  lanzar(elemento: ElementoHechizo, categoria: Categoria): void;
  golpear(): void;
  /** Levanta la mano libre y saluda. */
  saludar(): void;
  /** Alza el báculo y lo clava en el suelo; se queda como diga `planta`. */
  plantar(): void;
  /** De 0 a 1: a oscuras, como quien no está. */
  apagar(cuanto: number): void;
  /** 1 = opaco; menos, translúcido (la cámara está encima). La sombra se queda. */
  desvanecer(alfa: number): void;
  /** Placas del Armado de arcilla: 0 = sin ellas, 1 = enteras. */
  armar(parte: number): void;
  /** Grietas de luz del Archimago con el Sello roto. */
  agrietar(si: boolean): void;
  /** Posición en el mundo de la punta del báculo. */
  punta(destino: THREE.Vector3): THREE.Vector3;
}

// ---------- Poses ----------
/** Mano derecha (d), izquierda (i), inclinación del báculo (b), giro del tronco (t), altura y avance de cadera (c), cabeza (h: cabeceo y giro). */
const NEUTRA = {
  dx: -0.4, dy: 0.68, dz: 0.17, ix: 0.35, iy: 0.62, iz: 0.09, bx: 0.05, bz: 0.12,
  tx: 0, ty: 0, tz: 0, cy: 0, cz: 0, hx: 0, hy: 0,
};
type Pose = typeof NEUTRA;
type Canal = keyof Pose;
const CANALES = Object.keys(NEUTRA) as Canal[];
type Clave = [t: number, pose: Partial<Pose>];
/** Cuándo toca el suelo el báculo al plantarlo, en segundos. */
export const GOLPE_BACULO = 0.32;
interface Gesto { claves: Clave[]; dura: number }

const gesto = (dura: number, ...claves: Clave[]): Gesto => ({ dura, claves });
/** El hechizo sale en t = 0: el golpe llega casi a la vez y lo que se alarga es la recuperación. */
const GESTOS: Record<ElementoHechizo | 'defensa' | 'impulso', Gesto> = {
  // tajo de arriba abajo que acaba apuntando
  fuego: gesto(0.62, [0, { dx: -0.42, dy: 1.2, dz: 0.02, bx: -0.5, bz: 0.15, tx: -0.14, ty: -0.25 }], [0.08, { dx: -0.2, dy: 0.98, dz: 0.4, bx: 1.15, bz: 0, ix: 0.42, iy: 0.7, iz: -0.12, tx: 0.24, ty: 0.3, cz: 0.07, cy: -0.05 }],
    [0.24, { dx: -0.21, dy: 0.95, dz: 0.39, bx: 1.05, bz: 0.02, ix: 0.42, iy: 0.72, iz: -0.1, tx: 0.2, ty: 0.26, cz: 0.05, cy: -0.04 }], [0.62, {}]),
  // barrido envolvente de derecha a izquierda
  agua: gesto(0.7, [0, { dx: -0.55, dy: 0.95, dz: -0.05, bx: 0.3, bz: 0.95, ty: -0.45, tz: 0.08 }], [0.12, { dx: -0.12, dy: 0.96, dz: 0.4, bx: 1.05, bz: -0.1, ix: 0.4, iy: 0.95, iz: 0.22, ty: 0.18, tx: 0.12, cz: 0.05 }],
    [0.3, { dx: -0.03, dy: 0.9, dz: 0.36, bx: 0.9, bz: -0.6, ix: 0.46, iy: 0.9, iz: 0.05, ty: 0.42, tz: -0.08, cz: 0.04 }], [0.7, {}]),
  // revés seco de izquierda a derecha
  aire: gesto(0.5, [0, { dx: -0.06, dy: 1.0, dz: 0.34, bx: 0.8, bz: -0.9, ix: 0.2, iy: 0.95, iz: 0.36, ty: 0.45 }], [0.07, { dx: -0.4, dy: 1.02, dz: 0.36, bx: 1.1, bz: 0.3, ix: 0.5, iy: 0.95, iz: -0.12, ty: -0.12, tx: 0.08 }],
    [0.2, { dx: -0.6, dy: 0.98, dz: 0.12, bx: 0.75, bz: 1.05, ix: 0.52, iy: 0.9, iz: -0.16, ty: -0.42 }], [0.5, {}]),
  // alza a dos manos y clava el báculo
  tierra: gesto(0.78, [0, { dx: -0.36, dy: 1.16, dz: 0.24, bx: -0.12, bz: 0.02, ix: 0.02, iy: 1.05, iz: 0.36, tx: -0.12, cy: 0.05 }], [0.09, { dx: -0.2, dy: 0.62, dz: 0.34, bx: 0.3, bz: 0, ix: 0.0, iy: 0.78, iz: 0.38, tx: 0.34, cy: -0.13, cz: 0.05, hx: -0.2 }],
    [0.34, { dx: -0.2, dy: 0.63, dz: 0.34, bx: 0.28, bz: 0, ix: 0.0, iy: 0.8, iz: 0.37, tx: 0.3, cy: -0.11, cz: 0.05, hx: -0.18 }], [0.78, {}]),
  // estocada corta: se repite mucho y no puede cansar
  neutro: gesto(0.34, [0, { dx: -0.36, dy: 0.86, dz: 0.2, bx: 0.7, bz: 0.05, ty: -0.12 }], [0.05, { dx: -0.24, dy: 0.96, dz: 0.42, bx: 1.2, bz: 0, ty: 0.14, tx: 0.08, cz: 0.03 }], [0.13, { dx: -0.25, dy: 0.94, dz: 0.4, bx: 1.12, bz: 0.02, ty: 0.12, tx: 0.06, cz: 0.02 }], [0.34, {}]),
  // báculo plantado al frente y palma abierta
  defensa: gesto(0.85, [0, { dx: -0.3, dy: 1.05, dz: 0.28, bx: -0.1, bz: 0, tx: -0.08 }], [0.1, { dx: -0.14, dy: 0.74, dz: 0.38, bx: 0.04, bz: 0, ix: 0.3, iy: 1.08, iz: 0.38, tx: 0.12, cy: -0.09, ty: -0.12 }],
    [0.45, { dx: -0.14, dy: 0.75, dz: 0.38, bx: 0.04, bz: 0, ix: 0.31, iy: 1.1, iz: 0.38, tx: 0.08, cy: -0.07, ty: -0.12 }], [0.85, {}]),
  // el cuerpo se lanza y los brazos quedan atrás
  impulso: gesto(0.5, [0, { dx: -0.42, dy: 0.8, dz: 0.1, tx: 0.1, cy: -0.1 }], [0.06, { dx: -0.52, dy: 0.82, dz: -0.2, bx: -1.05, bz: 0.35, ix: 0.46, iy: 0.86, iz: -0.26, tx: 0.55, cy: -0.09, hx: -0.4 }],
    [0.24, { dx: -0.52, dy: 0.82, dz: -0.2, bx: -1.0, bz: 0.35, ix: 0.46, iy: 0.86, iz: -0.26, tx: 0.48, cy: -0.07, hx: -0.35 }], [0.5, {}]),
};
const mece = (t: number, x: number): Clave => [t, { ix: x, iy: 1.42, iz: 0.16, tz: -0.05, hy: 0.12 }];
const SALUDO = gesto(1.5, [0, {}], mece(0.22, 0.5), mece(0.42, 0.34), mece(0.62, 0.52), mece(0.82, 0.34), mece(1.02, 0.5), [1.5, {}]);
/** El báculo derecho y con el pie en el suelo; la otra mano, a la cadera. */
const PLANTADO: Partial<Pose> = { dx: -0.55, dy: 0.58, dz: 0.34, bx: 0, bz: 0, ix: 0.29, iy: 0.66, iz: 0.2, tx: -0.05, ty: 0.08, hx: -0.08 };
const PLANTAR = gesto(0.95, [0, {}], [0.2, { dx: -0.5, dy: 1.12, dz: 0.3, bx: -0.05, bz: 0, ix: 0.4, iy: 0.8, iz: 0.1, tx: -0.1, cy: 0.04 }], [GOLPE_BACULO, { ...PLANTADO, tx: 0.1, cy: -0.07, hx: 0.08 }], [0.55, PLANTADO], [0.95, PLANTADO]);
/** Pose de carga según el elemento: es la anticipación de los hechizos con preparación. */
const CARGAS: Record<ElementoHechizo, Partial<Pose>> = {
  fuego: { dx: -0.43, dy: 1.22, dz: 0.03, bx: -0.35, bz: 0.12, ix: 0.32, iy: 1.16, iz: 0.26, tx: -0.16, ty: -0.3, cy: -0.05 },
  agua: { dx: -0.56, dy: 0.88, dz: -0.08, bx: 0.1, bz: 0.85, ix: 0.2, iy: 0.95, iz: 0.38, ty: -0.45, cy: -0.07 },
  aire: { dx: -0.1, dy: 0.98, dz: 0.34, bx: 0.3, bz: -0.75, ix: 0.12, iy: 1.05, iz: 0.36, ty: 0.42, cy: -0.05 },
  tierra: { dx: -0.36, dy: 1.16, dz: 0.24, bx: -0.12, bz: 0.02, ix: 0.02, iy: 1.05, iz: 0.36, tx: -0.14, cy: -0.02 },
  neutro: { dx: -0.36, dy: 0.86, dz: 0.2, bx: 0.7, ty: -0.12 },
};

function muestrear(g: Gesto, t: number, destino: Pose): void {
  let i = 0;
  while (i < g.claves.length - 2 && t > g.claves[i + 1][0]) i++;
  const [t0, a] = g.claves[i];
  const [t1, b] = g.claves[i + 1];
  const f = suave((t - t0) / (t1 - t0));
  for (const c of CANALES) destino[c] = (a[c] ?? NEUTRA[c]) + ((b[c] ?? NEUTRA[c]) - (a[c] ?? NEUTRA[c])) * f;
}

// ---------- Cinemática inversa de dos huesos ----------
const v1 = new THREE.Vector3();
const ejeX = new THREE.Vector3();
const ejeY = new THREE.Vector3();
const ejeZ = new THREE.Vector3();
const base = new THREE.Matrix4();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const euler = new THREE.Euler();
const GIRO_X = new THREE.Vector3(1, 0, 0);

/** Lleva el extremo de `raiz` → `union` hasta `meta`, doblando hacia `polo`. Los huesos cuelgan hacia -Y. */
function alcanzar(raiz: THREE.Object3D, union: THREE.Object3D, meta: THREE.Vector3, l1: number, l2: number, polo: THREE.Vector3): void {
  v1.subVectors(meta, raiz.position);
  const d = THREE.MathUtils.clamp(v1.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.002);
  ejeY.copy(v1).normalize().negate();
  ejeZ.copy(polo).addScaledVector(ejeY, -polo.dot(ejeY)).normalize().negate();
  ejeX.crossVectors(ejeY, ejeZ);
  base.makeBasis(ejeX, ejeY, ejeZ);
  const a1 = Math.acos(THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const a2 = Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  raiz.quaternion.setFromRotationMatrix(base).multiply(q1.setFromAxisAngle(GIRO_X, a1));
  union.quaternion.setFromAxisAngle(GIRO_X, a2 - Math.PI);
}

/** Orienta `hijo` según `giro` en ejes del padre de `raiz`. */
function orientar(hijo: THREE.Object3D, raiz: THREE.Object3D, union: THREE.Object3D, giro: THREE.Quaternion): void {
  hijo.quaternion.copy(q2.copy(raiz.quaternion).multiply(union.quaternion).invert()).multiply(giro);
}

// ---------- Construcción ----------
const PI = Math.PI;
const SOMBRA = new THREE.Color(0x2b2745);
const CADERA = 0.48;
const MUSLO = 0.22;
const PANTORRILLA = 0.21;
const PASO_EN_SUELO = 0.27; // parte del ciclo con el pie apoyado
const POLO_D = new THREE.Vector3(-0.8, -0.5, -0.6);
const POLO_I = new THREE.Vector3(0.8, -0.5, -0.6);
const POLO_RODILLA = new THREE.Vector3(0, 0, 1);

type Hechura = [equipo: Equipo, aspecto?: Aspecto, tinte?: Tinte, luz?: number, enMano?: boolean];
export const crearMago = (...h: Hechura): Mago => terminar(levantarMago(...h));

/** El mago, pieza a pieza, para poder repartirlo entre fotogramas. */
export function* levantarMago(...[equipo, aspecto, tinte, luz = COLOR.oro, enMano = false]: Hechura): Generator<void, Mago> {
  const telas = crearTelas();
  const { viento, material } = telas;
  const brillo = new THREE.MeshBasicMaterial({ vertexColors: true });
  const reducido = movimientoReducido();

  const grupo = new THREE.Group();
  const interior = new THREE.Group(); // caída y estiramiento
  const cuerpo = new THREE.Group();   // gira en la cadera
  const tronco = new THREE.Group();
  const piernas = new THREE.Group();
  tronco.position.y = -CADERA;
  cuerpo.add(tronco);
  interior.add(cuerpo, piernas);
  grupo.add(interior);

  const ropa = ropaje(equipo.ropaje, equipo.sombrero.startsWith('capucha'), tinte);
  const gala = aspecto ? galas(aspecto, tinte ?? AZUL, luz) : null;
  const deAgua = aspecto === 'agua';
  if (deAgua) material.color.setHex(0x8fdcff);
  tronco.add(telas.malla({ rigido: [...ropa.torso, ...(gala?.tronco ?? [])], falda: ropa.falda, capa: gala?.capa.length ? gala.capa : ropa.capa }));

  const suelta = (piezas?: THREE.BufferGeometry[]) => { const m = piezas?.length ? new THREE.Mesh(fundir(piezas), brillo) : null; if (m) tronco.add(m); return m; };
  suelta(gala?.luces);
  const flota = suelta(gala?.flota);

  yield;
  const placas = new THREE.Group();
  const ARCILLA = [0xb5673c, 0xc97a4a, 0xa65a33];
  const placasMat = materialPlano();
  /** Lama curva que abraza el cuerpo entre los ángulos `a0` y `a1` (0 = delante), con canto claro abajo. */
  const lama = (a0: number, a1: number, y0: number, y1: number, r0: number, r1: number, color: number) => {
    const punto = (u: number, y: number, r: number): [number, number, number] => { const a = a0 + (a1 - a0) * u; return [Math.sin(a) * r * 1.12, y, Math.cos(a) * r]; };
    return [
      superficie(6, 1, (u, v) => punto(u, y1 + (y0 - y1) * v, r1 + (r0 - r1) * v), color, { vario: 0.07 }),
      superficie(6, 1, (u, v) => punto(u, y0 + (v ? 0 : 0.035), r0 + 0.006), 0xe09a66),
      superficie(6, 1, (u, v) => punto(u, y0, r0 + 0.006 - v * 0.05), 0x7d4226),
    ];
  };
  const placa = (piezas: THREE.BufferGeometry[], x = 0, y = 0, z = 0) => { const m = malla(piezas, placasMat); m.castShadow = true; m.position.set(x, y, z); placas.add(m); };
  // coraza de lamas con el sello. Si hay capa, el espaldar va corto y por encima de la tela
  const conCapa = ropa.capa.length > 0;
  const bulto = equipo.ropaje === 'coraza-de-adobe' ? 0.045 : 0; // sus ladrillos sobresalen del busto
  placa([0, PI].flatMap((g) => {
    const h = g && conCapa ? 0.055 : bulto;
    const z = 0.292 + h;
    return [
      ...lama(g - 0.95, g + 0.95, 0.9, 1.06, 0.293 + h, 0.28 + h, ARCILLA[1]), ...lama(g - 1.05, g + 1.05, 0.77, 0.93, 0.297 + h * 1.5, 0.276 + h, ARCILLA[0]),
      ...(g && conCapa ? [] : lama(g - 1.12, g + 1.12, 0.63, 0.8, 0.312 + h, 0.28 + h, ARCILLA[2])),
      rombo(0.075, 0x7d4226, { p: [0, 0.95, Math.cos(g) * z], e: [1, 1.25, 0.35] }), rombo(0.05, COLOR.oro, { p: [0, 0.95, Math.cos(g) * (z + 0.014)], e: [1, 1.25, 0.4] }),
    ];
  }));
  // hombreras de tres capas
  for (const s of [-1, 1]) placa([0, 1, 2].map((i) => pieza(new THREE.SphereGeometry(0.17 - i * 0.012, 7, 3, 0, PI * 2, 0, PI * 0.5), ARCILLA[(i + 1) % 3], { p: [s * i * 0.045, -i * 0.062, 0], r: [0, 0, -s * 0.5], e: [1, 0.75, 1.05], vario: 0.08 })), s * 0.27, 1.02, 0);
  // faldar abierto en cuatro
  placa((conCapa ? [0.5, -0.5] : [0.5, -0.5, PI - 0.5, PI + 0.5]).flatMap((g, i) => lama(g - 0.4, g + 0.4, 0.42, 0.62, 0.385, 0.315, ARCILLA[i % 2 ? 0 : 1])));
  placas.visible = false;
  tronco.add(placas);

  yield;
  const testa = new THREE.Group();
  testa.position.set(0, 1.35, 0.01);
  testa.scale.setScalar(1.2);
  const { cara, ojos: piezasOjos } = cabeza(equipo.personaje, equipo.sombrero, equipo.ropaje);
  const gorro = sombrero(enMano ? '' : equipo.sombrero, tinte); // en la mano: el pelo, como si lo llevara
  yield;
  const ojos = new THREE.Mesh(fundir(piezasOjos), brillo);
  const craneo = telas.malla({ rigido: [...cara, ...gorro.base, ...(gala?.testa ?? [])], punta: gorro.punta });
  craneo.geometry.computeBoundingBox();
  const { min: bajo, max: tope } = craneo.geometry.boundingBox!;
  testa.add(craneo, ojos);
  tronco.add(testa);

  const brazo = (lado: -1 | 1) => {
    const hombro = new THREE.Group();
    const codo = new THREE.Group();
    const mano = new THREE.Group();
    hombro.position.set(lado * HOMBRO.x, HOMBRO.y, 0);
    codo.position.y = -BRAZO;
    mano.position.y = -ANTEBRAZO;
    hombro.add(telas.malla({ rigido: ropa.brazo(lado) }), codo);
    codo.add(telas.malla({ rigido: ropa.antebrazo(lado) }), mano);
    tronco.add(hombro);
    return { hombro, codo, mano };
  };
  yield;
  const der = brazo(-1);
  const izq = brazo(1);
  yield;
  const vara = baculo(equipo.baculo);
  der.mano.add(telas.malla({ rigido: [...vara.madera, ...piezasMano(equipo.personaje, true)] }));
  izq.mano.add(telas.malla({ rigido: piezasMano(equipo.personaje, false) }));
  const cristal = new THREE.Group();
  cristal.position.y = PUNTA_BACULO;
  cristal.add(new THREE.Mesh(fundir(vara.gema).translate(0, -PUNTA_BACULO, 0), brillo));
  const orbita = new THREE.Group();
  if (vara.orbita.length) orbita.add(new THREE.Mesh(fundir(vara.orbita).translate(0, -PUNTA_BACULO, 0), brillo));
  orbita.position.y = PUNTA_BACULO;
  der.mano.add(cristal, orbita);

  yield;
  const pierna = (lado: -1 | 1) => {
    const muslo = new THREE.Group();
    const rodilla = new THREE.Group();
    const pie = new THREE.Group();
    pie.name = 'pie';
    muslo.position.set(lado * 0.105, 0, 0);
    rodilla.position.y = -MUSLO;
    pie.position.y = -PANTORRILLA;
    const calzado = bota(equipo.botas);
    muslo.add(telas.malla({ rigido: [tubo([[0, 0.03, 0, 0.085], [0, -MUSLO, 0, 0.068]], 7, ropa.pierna), bola(0.07, ropa.pierna, { p: [0, -MUSLO, 0] })] }), rodilla);
    rodilla.add(telas.malla({ rigido: [tubo([[0, 0, 0, 0.066], [0, -PANTORRILLA, 0, 0.052]], 7, ropa.pierna), ...calzado.cana.map((g) => g.translate(0, -PANTORRILLA, 0))] }), pie);
    pie.add(telas.malla({ rigido: calzado.pie }));
    piernas.add(muslo);
    return { muslo, rodilla, pie, lado, z: 0 };
  };
  const pies = [pierna(-1), pierna(1)];

  yield;
  const figura: THREE.Mesh[] = [];
  grupo.traverse((o) => { if ((o as THREE.Mesh).isMesh) figura.push(o as THREE.Mesh); });
  for (const m of figura) if (!m.geometry.attributes.tela) m.geometry.setAttribute('tela', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 2), 2));

  const grietas = suelta(gala?.grietas);
  if (grietas) grietas.visible = false;
  let grieta = false;

  const claro = [material, brillo, placasMat].map((m) => m.color.clone());
  let oscuro = 0;
  let previas: THREE.Mesh[] | null = null; // solo las crea quien se desvanece
  let alfaAhora = 1;

  // ---------- Estado de la animación ----------
  const pose: Pose = { ...NEUTRA };
  const meta: Pose = { ...NEUTRA };
  const muestra: Pose = { ...NEUTRA };
  const metaMano = new THREE.Vector3();
  const giroPie = new THREE.Quaternion();
  const giroMano = new THREE.Quaternion();
  let reloj = Math.random() * 5;
  let ciclo = 0;
  let corre = 0;
  let aire = 0;
  let carga = 0;
  let cargaDe: ElementoHechizo = 'fuego';
  let rumbo = 0;
  let sentido = 1;
  let quieto = 0;
  let activo: Gesto | null = null;
  let tGesto = 0;
  let destello = 0;
  let caida = 0;
  let nace = 1;
  let placaMeta = 0;
  let placaAhora = 0;
  let antesAdelante = 0;
  let antesLado = 0;
  let antesSuelo = true;
  let antesVertical = 0;
  const inclina = new Muelle(150, 15);  // adelante y atrás: arranque y frenado
  const ladea = new Muelle(150, 15);
  const bote = new Muelle(320, 20);     // aterrizaje y golpes
  const telaX = new Muelle(60, 7);
  const telaZ = new Muelle(60, 7);
  const telaY = new Muelle(70, 9);

  return {
    grupo, testa,
    postura: () => ({ pose, reloj, quieto }),
    imitar(otro) { const p = otro.postura(); Object.assign(pose, p.pose); ({ reloj, quieto } = p); },
    cabeza: { alto: 1.35 + tope.y * 1.2, ancho: (tope.x - bajo.x) * 1.2 },
    lanzar(elemento, categoria) {
      activo = GESTOS[categoria === 'defensiva' ? 'defensa' : categoria === 'movimiento' ? 'impulso' : elemento];
      tGesto = 0;
      carga = 0;
    },
    saludar() { activo = SALUDO; tGesto = 0; },
    plantar() { activo = PLANTAR; tGesto = 0; },
    apagar(cuanto) {
      if (cuanto === oscuro) return;
      oscuro = cuanto;
      [material, brillo, placasMat].forEach((m, i) => m.color.copy(claro[i]).lerp(SOMBRA, cuanto));
    },
    golpear() {
      destello = 1;
      inclina.v -= 5.2;
      ladea.v += (Math.random() - 0.5) * 3;
      bote.v -= 0.7;
      telaZ.v += 2;
    },
    desvanecer(alfa) {
      if (alfa === alfaAhora) return;
      const cambia = (alfa < 1) !== (alfaAhora < 1);
      alfaAhora = alfa;
      previas ??= figura.map((m) => {
        const p = new THREE.Mesh(m.geometry, telas.previo);
        p.renderOrder = 10;
        m.add(p);
        return p;
      });
      for (const m of [material, brillo, placasMat]) {
        m.opacity = alfa;
        if (cambia) { m.transparent = alfa < 1; m.needsUpdate = true; }
      }
      // translúcido va después de zonas y partículas: a través de él se ven los avisos
      if (cambia) { for (const p of previas) p.visible = alfa < 1; for (const m of figura) m.renderOrder = alfa < 1 ? 11 : 0; }
    },
    armar(parte) { placaMeta = parte > 0 ? 0.55 + 0.45 * parte : 0; },
    agrietar(si) { grieta = si; },
    punta: (destino) => cristal.getWorldPosition(destino),

    animar(dt, p) {
      if (dt <= 0) return;
      reloj += dt;
      viento.reloj.value = reloj;
      const hacia = (ritmo: number) => 1 - Math.exp(-dt * ritmo);
      const muerto = p.muerto === true;
      const rapidez = muerto ? 0 : Math.hypot(p.adelante, p.lado);

      // ---- pesos de cada capa
      corre += ((p.enSuelo ? Math.min(1, rapidez / 4.2) : 0) - corre) * hacia(14);
      aire += ((p.enSuelo || muerto ? 0 : 1) - aire) * hacia(p.enSuelo ? 20 : 13);
      carga += ((p.preparando > 0 && !muerto ? 1 : 0) - carga) * hacia(p.preparando > 0 ? 13 : 22);
      if (p.preparando > 0 && p.elemento) cargaDe = p.elemento;
      quieto = rapidez > 0.3 || carga > 0.1 || activo ? 0 : quieto + dt;

      // ---- inercia: solo reacciona a cambios de velocidad
      const cambioZ = THREE.MathUtils.clamp(p.adelante - antesAdelante, -8, 8);
      const cambioX = THREE.MathUtils.clamp(p.lado - antesLado, -8, 8);
      antesAdelante = p.adelante;
      antesLado = p.lado;
      inclina.v += cambioZ * 0.42;
      ladea.v -= cambioX * 0.36;
      if (p.enSuelo && !antesSuelo) bote.v += Math.max(-2.6, antesVertical * 0.42);
      if (!p.enSuelo && antesSuelo && p.vertical > 0) bote.v += 1.1;
      antesSuelo = p.enSuelo;
      antesVertical = p.vertical;
      inclina.paso(muerto ? 0 : p.adelante * 0.028, dt);
      ladea.paso(muerto ? 0 : -p.lado * 0.022, dt);
      bote.paso(0, dt);

      // ---- pose del tronco y los brazos
      const respira = Math.sin(reloj * 2.1);
      for (const c of CANALES) meta[c] = NEUTRA[c];
      meta.dy += respira * 0.008;
      meta.iy += respira * 0.012;
      meta.cy = respira * 0.005;
      meta.tz = Math.sin(reloj * 0.9) * 0.014;
      if (quieto > 2.5) meta.hy = Math.sin((quieto - 2.5) * 0.7) * 0.32 * suave((quieto - 2.5) / 1.5);
      const onda = Math.sin(ciclo * Math.PI * 2);
      const mezclar = (c: Canal, valor: number, peso: number) => { meta[c] += (valor - meta[c]) * peso; };
      if (corre > 0.001) {
        mezclar('dx', -0.42, corre); mezclar('dy', 0.76 + Math.abs(onda) * 0.02, corre); mezclar('dz', 0.2 - onda * 0.07 * sentido, corre);
        mezclar('bx', 0.32, corre); mezclar('bz', 0.2, corre);
        mezclar('ix', 0.33, corre); mezclar('iy', 0.76 + Math.abs(onda) * 0.05, corre); mezclar('iz', 0.06 + onda * 0.25 * sentido, corre);
        mezclar('tx', 0.05, corre); mezclar('ty', onda * 0.13 * sentido, corre); mezclar('tz', Math.cos(ciclo * Math.PI * 2) * 0.03, corre);
        mezclar('cy', -0.035 - Math.cos((ciclo - PASO_EN_SUELO / 2) * Math.PI * 4) * 0.032, corre);
      }
      if (aire > 0.001) {
        const baja = THREE.MathUtils.clamp(-p.vertical / 6, -1, 1);
        mezclar('dx', -0.5, aire); mezclar('dy', 0.86 + baja * 0.12, aire); mezclar('dz', 0.12, aire); mezclar('bz', 0.32, aire); mezclar('bx', 0.12 - baja * 0.2, aire);
        mezclar('ix', 0.5, aire); mezclar('iy', 0.9 + baja * 0.17, aire); mezclar('iz', 0.08, aire);
        mezclar('tx', 0.1 - baja * 0.12, aire); mezclar('cy', 0, aire);
      }
      if (carga > 0.001) {
        const c = CARGAS[cargaDe];
        for (const k of CANALES) if (c[k] !== undefined) mezclar(k, c[k]!, carga);
        const tiembla = reducido ? 0 : p.preparando * p.preparando * 0.012;
        meta.dx += Math.sin(reloj * 47) * tiembla;
        meta.dy += Math.cos(reloj * 53) * tiembla;
        meta.cy -= p.preparando * 0.05 * carga;
      }
      if (p.planta) for (const c of CANALES) if (PLANTADO[c] !== undefined) mezclar(c, PLANTADO[c]!, p.planta);
      let ritmo = 17;
      if (activo) {
        tGesto += dt;
        if (tGesto >= activo.dura) activo = null;
        else {
          muestrear(activo, tGesto, muestra);
          const peso = 1 - suave((tGesto - activo.dura * 0.55) / (activo.dura * 0.45));
          for (const c of CANALES) mezclar(c, muestra[c], peso);
          ritmo = 17 + 33 * peso;
        }
      }
      if (p.exhibe) {
        mezclar('dx', -0.6, p.exhibe); mezclar('dy', 0.84, p.exhibe); mezclar('dz', 0.16, p.exhibe); mezclar('bz', 0.06, p.exhibe);
        mezclar('hy', -0.38, p.exhibe); mezclar('hx', -0.08, p.exhibe); mezclar('ty', -0.1, p.exhibe);
      }
      if (caida > 0) {
        const f = suave(caida * 1.6);
        mezclar('dx', -0.62, f); mezclar('dy', 1.0, f); mezclar('dz', 0.0, f); mezclar('bz', 1.35, f); mezclar('bx', 0, f);
        mezclar('ix', 0.62, f); mezclar('iy', 1.08, f); mezclar('iz', 0.0, f); mezclar('hx', -0.25, f); mezclar('cy', 0, f);
      }
      const k = hacia(ritmo);
      for (const c of CANALES) pose[c] += (meta[c] - pose[c]) * k;

      // ---- cuerpo
      const salto = THREE.MathUtils.clamp(bote.x, -0.16, 0.12);
      const alturaCadera = CADERA + pose.cy + salto * 0.75;
      cuerpo.position.set(0, alturaCadera, pose.cz);
      cuerpo.rotation.set(pose.tx + inclina.x, pose.ty, pose.tz + ladea.x);
      testa.rotation.set(-p.pitch * 0.5 - (pose.tx + inclina.x) * 0.75 + pose.hx, pose.hy - pose.ty * 0.8, -(pose.tz + ladea.x) * 0.6);
      testa.position.y = 1.35 + salto * 0.12;

      alcanzar(der.hombro, der.codo, metaMano.set(pose.dx, pose.dy, pose.dz), BRAZO, ANTEBRAZO, POLO_D);
      orientar(der.mano, der.hombro, der.codo, giroMano.setFromEuler(euler.set(pose.bx - (pose.tx + inclina.x) * 0.5, 0, pose.bz)));
      alcanzar(izq.hombro, izq.codo, metaMano.set(pose.ix, pose.iy, pose.iz), BRAZO, ANTEBRAZO, POLO_I);

      // ---- piernas: el pie apoyado retrocede exactamente lo que avanza el mago
      if (rapidez > 0.25) {
        // la cadera gira hacia el rumbo; hacia atrás corre de espaldas en vez de darse la vuelta
        let a = Math.atan2(p.lado, p.adelante);
        const alReves = Math.abs(a) > Math.PI * (sentido < 0 ? 0.52 : 0.6);
        sentido = alReves ? -1 : 1;
        if (alReves) a = Math.atan2(-p.lado, -p.adelante);
        rumbo = acercarAngulo(rumbo, THREE.MathUtils.clamp(a, -1.15, 1.15), hacia(16));
      } else rumbo += -rumbo * hacia(10);
      const zancada = 0.7 + 0.15 * rapidez;     // metros por ciclo completo
      ciclo = (ciclo + (rapidez * dt) / zancada) % 1;
      const alcance = (zancada * PASO_EN_SUELO) / 2;
      piernas.position.set(0, alturaCadera, pose.cz * 0.5);
      piernas.rotation.y = rumbo;
      const cos = Math.cos(rumbo);
      const sen = Math.sin(rumbo);
      // rumbo real en ejes de la cadera
      const dirX = rapidez > 0.01 ? (p.lado * cos - p.adelante * sen) / rapidez : 0;
      const dirZ = rapidez > 0.01 ? (p.lado * sen + p.adelante * cos) / rapidez : 0;
      for (const [i, pie] of pies.entries()) {
        const f = (ciclo + i * 0.5) % 1;
        let s: number;
        let alza = 0;
        let punta = 0;
        if (f < PASO_EN_SUELO) s = alcance * (1 - (2 * f) / PASO_EN_SUELO);
        else {
          const t = (f - PASO_EN_SUELO) / (1 - PASO_EN_SUELO);
          // sale y llega con la velocidad del suelo: no resbala al despegar ni al posarse
          const m = (-2 * alcance * (1 - PASO_EN_SUELO)) / PASO_EN_SUELO;
          s = -alcance + 2 * alcance * suave(t) + m * (t * (1 - t) * (1 - t) - t * t * (1 - t));
          alza = Math.sin(t * Math.PI) * 0.15;
          punta = Math.sin(Math.min(1, t * 1.6) * Math.PI) * 0.75 - (t > 0.7 ? (t - 0.7) * 0.9 : 0);
        }
        const recoge = pie.lado < 0 ? 0.12 : 0.05;
        const x = pie.lado * 0.105 + dirX * s * corre;
        const y = -alturaCadera + TOBILLO + alza * corre + aire * recoge;
        const z = dirZ * s * corre + aire * (pie.lado < 0 ? 0.03 : -0.1);
        alcanzar(pie.muslo, pie.rodilla, metaMano.set(x, Math.min(-0.12, y), z), MUSLO, PANTORRILLA, POLO_RODILLA);
        orientar(pie.pie, pie.muslo, pie.rodilla, giroPie.setFromEuler(euler.set(punta * corre * sentido + aire * 0.45, 0, 0)));
        pie.z = v1.set(0, -MUSLO, 0.05).applyQuaternion(pie.muslo.quaternion).z * cos; // rodilla: empuja la falda
      }
      viento.piernas.set(pies[0].z * 1.15, pies[1].z * 1.15);

      viento.recogida.value = p.recoge ?? 0;
      // ---- telas: quedan atrás respecto al movimiento
      telaZ.paso(-p.adelante * 0.075 - inclina.x * 0.5, dt);
      telaX.paso(-p.lado * 0.055 + pose.ty * 0.12, dt);
      telaY.paso(THREE.MathUtils.clamp(-p.vertical * 0.05, -0.1, 0.34), dt);
      viento.tela.set(THREE.MathUtils.clamp(telaX.x, -0.4, 0.4), telaY.x, THREE.MathUtils.clamp(telaZ.x, -0.62, 0.07));

      // ---- caída y reaparición
      if (muerto) { caida = Math.min(1, caida + dt * 1.7); nace = 0; } else {
        if (caida > 0) { caida = 0; nace = 0; for (const c of CANALES) pose[c] = NEUTRA[c]; inclina.a(0); ladea.a(0); bote.a(0); }
        nace = Math.min(1, nace + dt * 2.6);
      }
      if (caida > 0) {
        const t = caida;
        const cae = t < 0.55 ? (t / 0.55) ** 2 : 1 - Math.abs(Math.sin(((t - 0.55) / 0.45) * Math.PI)) * 0.07 * (1 - t);
        interior.rotation.x = -cae * Math.PI * 0.48;
        interior.position.set(0, cae * 0.24, 0);
      } else { interior.rotation.x = 0; interior.position.set(0, 0, 0); }
      const crece = !muerto && nace < 1 ? 1 + 1.9 * (nace - 1) ** 3 + 0.9 * (nace - 1) ** 2 : 1;
      const estira = salto * 0.55;
      interior.scale.set(crece * (1 - estira * 0.6), Math.max(0.01, crece * (1 + estira)), crece * (1 - estira * 0.6));

      // ---- detalles
      placaAhora += (placaMeta - placaAhora) * hacia(16);
      placas.visible = placaAhora > 0.03 && !muerto;
      // al gastarse se encogen y se separan del cuerpo
      for (const m of placas.children) m.scale.setScalar(placaAhora);
      const guino = (reloj * 0.27) % 1;
      ojos.scale.y = muerto ? 0.12 : guino > 0.97 ? 0.12 : 1;
      destello = Math.max(0, destello - dt * 9);
      material.emissive.setRGB(destello * 0.3, destello * 0.09, destello * 0.05).multiplyScalar(reducido ? 0.4 : 1);
      if (deAgua) { material.emissive.g += 0.16; material.emissive.b += 0.34; }
      if (flota) { flota.position.y = reducido ? 0 : Math.sin(reloj * 1.9) * 0.045; flota.visible = !muerto; }
      if (grietas) {
        // laten; en altura no cambian, para no despegarse de la ropa
        grietas.visible = grieta && !muerto;
        const g = 1.01 + (reducido ? 0 : Math.sin(reloj * 7) * 0.008);
        grietas.scale.set(g, 1, g);
      }
      orbita.rotation.y += dt * (1.3 + carga * 9);
      cristal.rotation.y += dt * 0.8;
      cristal.scale.setScalar(1 + carga * p.preparando * 0.55 + (activo ? Math.max(0, 0.45 - tGesto * 2.5) : 0));
    },
  };
}
