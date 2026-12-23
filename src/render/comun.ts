// Utilidades compartidas: paleta, piezas low poly con color por vértice y fusión.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ElementoHechizo } from '../contratos';

export const COLOR = {
  arena: 0xe9a75c, arenaOscura: 0xd9964f, piedra: 0xebc48f, piedraClara: 0xf5d9a8, piedraOscura: 0xc99c6a,
  grada: 0x9d97b4, gradaClara: 0xbab4cc, rojo: 0xb9262f, menta: 0x78e7bb, hierba: 0x6da84a,
  hoja: 0x3f8f45, hojaClara: 0x5aa64c, tronco: 0x7a5232, hueco: 0x3b2c2e, cielo: 0x86c9f4,
  piel: 0xf0b98c, ojo: 0x2a2030, oro: 0xe8b84a, cuero: 0x7b4a2a, cueroOscuro: 0x4e2f1d,
  azulNoche: 0x1f3470, madera: 0x6b4126, paja: 0xd9b45a,
} as const;

export const COLOR_ELEMENTO: Record<ElementoHechizo, number> = {
  fuego: 0xff6a2b, agua: 0x2f8fe0, aire: 0xbdf7e0, tierra: 0xb98a4a, neutro: 0xa77bff,
};

export type Terna = [number, number, number];
/** `vario`: diferencia de tono entre caras, de 0 a 1. */
export interface Colocacion { p?: Terna; r?: Terna; e?: Terna | number; vario?: number }

const matriz = new THREE.Matrix4();
const cuaternion = new THREE.Quaternion();
const euler = new THREE.Euler();

/** Devuelve la geometría colocada, sin índices y con el color grabado en los vértices. */
export function pieza(geo: THREE.BufferGeometry, color: number, col: Colocacion = {}): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
  for (const nombre of Object.keys(g.attributes)) {
    if (nombre !== 'position') g.deleteAttribute(nombre);
  }
  g.morphAttributes = {};
  g.clearGroups();
  const e = col.e ?? 1;
  const escala = typeof e === 'number' ? new THREE.Vector3(e, e, e) : new THREE.Vector3(...e);
  euler.set(...(col.r ?? [0, 0, 0]));
  cuaternion.setFromEuler(euler);
  matriz.compose(new THREE.Vector3(...(col.p ?? [0, 0, 0])), cuaternion, escala);
  g.applyMatrix4(matriz);
  const n = g.attributes.position.count;
  const c = new THREE.Color(color);
  const colores = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const cara = Math.floor(i / 3);
    const f = col.vario ? 1 + (((cara * 7919 + 13) % 17) / 8 - 1) * col.vario : 1;
    colores.set([c.r * f, c.g * f, c.b * f], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colores, 3));
  g.computeVertexNormals();
  return g;
}

export const caja = (an: number, al: number, fo: number, color: number, col?: Colocacion) =>
  pieza(new THREE.BoxGeometry(an, al, fo), color, col);
export const cilindro = (rArriba: number, rAbajo: number, alto: number, lados: number, color: number, col?: Colocacion) =>
  pieza(new THREE.CylinderGeometry(rArriba, rAbajo, alto, lados), color, col);
export const cono = (radio: number, alto: number, lados: number, color: number, col?: Colocacion) =>
  pieza(new THREE.ConeGeometry(radio, alto, lados), color, col);
export const bola = (radio: number, color: number, col?: Colocacion, detalle = 1) =>
  pieza(new THREE.IcosahedronGeometry(radio, detalle), color, col);
export const rombo = (radio: number, color: number, col?: Colocacion) =>
  pieza(new THREE.OctahedronGeometry(radio), color, col);
export const aro = (radio: number, grosor: number, color: number, col?: Colocacion, arco = Math.PI * 2) =>
  pieza(new THREE.TorusGeometry(radio, grosor, 5, 14, arco), color, col);

/** Superficie de filas y columnas: `punto(u, v)` con u y v de 0 a 1. */
export function superficie(columnas: number, filas: number, punto: (u: number, v: number) => Terna, color: number, col?: Colocacion) {
  const v: number[] = [];
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < columnas; c++) {
      const a = punto(c / columnas, f / filas);
      const b = punto((c + 1) / columnas, f / filas);
      const d = punto(c / columnas, (f + 1) / filas);
      const e = punto((c + 1) / columnas, (f + 1) / filas);
      v.push(...a, ...d, ...b, ...b, ...d, ...e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return pieza(g, color, col);
}

/** Tubo que pasa por anillos [x, y, z, radio]. */
export function tubo(anillos: [number, number, number, number][], lados: number, color: number, col?: Colocacion) {
  const n = anillos.length - 1;
  return superficie(lados, n, (u, v) => {
    const [x, y, z, r] = anillos[Math.round(v * n)];
    const a = u * Math.PI * 2;
    return [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
  }, color, col);
}

/** Oscurece o aclara los vértices según su altura. */
export function degradado(g: THREE.BufferGeometry, y0: number, f0: number, y1: number, f1: number): THREE.BufferGeometry {
  const p = g.attributes.position;
  const c = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp((p.getY(i) - y0) / (y1 - y0), 0, 1);
    const f = f0 + (f1 - f0) * t;
    c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f);
  }
  return g;
}

/** Caja con las aristas biseladas. */
export function bloque(an: number, al: number, fo: number, color: number, col?: Colocacion, bisel = 0.18) {
  const b = Math.min(an, al, fo) * bisel;
  const s = new THREE.Shape();
  const x = an / 2 - b;
  const y = al / 2 - b;
  s.moveTo(-x, -y - b); s.lineTo(x, -y - b); s.lineTo(x + b, -y); s.lineTo(x + b, y);
  s.lineTo(x, y + b); s.lineTo(-x, y + b); s.lineTo(-x - b, y); s.lineTo(-x - b, -y);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, fo - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.6, bevelOffset: -b * 0.6, bevelSegments: 1 });
  g.translate(0, 0, -(fo - 2 * b) / 2);
  return pieza(g, color, col);
}

/** Muelle amortiguado: la base de toda la inercia. */
export class Muelle {
  x = 0;
  v = 0;
  constructor(private rigidez: number, private freno: number) {}
  paso(meta: number, dt: number): number {
    const n = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += ((meta - this.x) * this.rigidez - this.v * this.freno) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  a(valor: number): void { this.x = valor; this.v = 0; }
}

export const suave = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/** El sistema pide menos movimiento: sin destellos ni sacudidas. */
export const movimientoReducido = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function fundir(piezas: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(piezas, false);
  if (!g) throw new Error('No se pudieron fundir las geometrías');
  for (const p of piezas) p.dispose();
  return g;
}

export const materialPlano = () =>
  new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });

export function malla(piezas: THREE.BufferGeometry[], material: THREE.Material, sombras = true): THREE.Mesh {
  const m = new THREE.Mesh(fundir(piezas), material);
  m.castShadow = sombras;
  m.receiveShadow = sombras;
  return m;
}

/** Libera geometrías y materiales de todo un subárbol. */
export function liberar(raiz: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    if (m.customDepthMaterial) mats.add(m.customDepthMaterial);
    if (m.material) for (const mat of ([] as THREE.Material[]).concat(m.material)) mats.add(mat);
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

export function ponerLuces(escena: THREE.Scene, alcance: number, mapa: number): void {
  escena.add(new THREE.HemisphereLight(0xeaf4ff, 0xe0b48c, 2.35));
  const sol = new THREE.DirectionalLight(0xffe6c4, 2.3);
  sol.position.set(-14, 26, 12);
  sol.castShadow = true;
  sol.shadow.mapSize.set(mapa, mapa);
  const c = sol.shadow.camera;
  c.left = -alcance; c.right = alcance; c.top = alcance; c.bottom = -alcance; c.far = 80;
  sol.shadow.bias = -0.0005;
  sol.shadow.normalBias = 0.03;
  sol.shadow.radius = 3;
  escena.add(sol);
}

export function crearRenderer(canvas: HTMLCanvasElement, alfa: boolean): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: alfa });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  return r;
}

/** Ángulo interpolado por el camino corto. */
export function acercarAngulo(a: number, b: number, t: number): number {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}
