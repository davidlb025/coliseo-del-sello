// Lo común a los efectos: materiales animados en la GPU, destellos, anillos y marcas del suelo.
import * as THREE from 'three';
import { fundir, movimientoReducido, tubo } from '../comun';
import type { Particulas } from '../particulas';
import type { Equipo, EstadoEstructura, EstadoProyectil, EstadoZona, Forma, HechizoId, Vec3 } from '../../contratos';

export const PI = Math.PI;
/** Reloj único de todos los materiales animados. */
export const RELOJ = { value: 0 };

export interface VistaP { objeto: THREE.Object3D; nacer?(e: EstadoProyectil): void; animar?(e: EstadoProyectil, edad: number, dt: number, c: Contexto): void;
  /** Despedida cuando el proyectil ya no existe: devuelve false al terminar. */
  morir?(edad: number, c: Contexto): boolean }
export interface VistaE { objeto: THREE.Object3D; nacer?(e: EstadoEstructura, c: Contexto): void; animar(e: EstadoEstructura, dt: number, c: Contexto): void;
  /** Ha lanzado algo (el gólem). */
  actua?(): void }
export interface VistaZ {
  objeto: THREE.Object3D; nacer?(z: EstadoZona, c: Contexto): void;
  /** `avance` de la fase actual, 0..1. */
  animar(z: EstadoZona, avance: number, dt: number, c: Contexto): void;
}
/** Medio ángulo de un cono: la simulación da el ancho de su cuerda, `2 · largo · sin(medio ángulo)`. */
export const semiCono = (z: { ancho: number; largo: number; radio: number }): number => (z.ancho > 0 ? Math.asin(Math.min(1, z.ancho / 2 / (z.largo || z.radio))) : Math.PI / 5);

/** Suceso con su dirección, cuando se conoce. */
export interface Suceso { pos: Vec3; dir: Vec3 }
/** Todo lo que un hechizo dibuja. Lo que falte usa el efecto genérico de su elemento. */
export interface Efecto {
  proyectil?(): VistaP;
  /** Se dibuja a su radio real, también de lejos. */
  exacto?: boolean;
  /** Online, parte de la anchura del dibujo a la que se ciñe el aro del rival, si el halo o las puntas sobresalen mucho. */
  cine?: number;
  /** Mientras se prepara, en la punta del báculo. */
  carga?(pos: Vec3, avance: number, c: Contexto): void;
  /** Copias preparadas de antemano. */
  copias?: number;
  estructura?(tipo: Forma['tipo'], equipo: Equipo, ajeno?: boolean): VistaE;
  formas?: Forma['tipo'][];
  zona?(): VistaZ;
  /** Color y opacidad del área activa en el suelo. */
  suelo?: { color: number; relleno: number };
  lanzar?(s: Suceso, c: Contexto): void;
  impacto?(s: Suceso, c: Contexto): void;
  /** El proyectil llega al final de su alcance sin tocar nada. */
  agota?(s: Suceso, c: Contexto): void;
  rota?(s: Suceso, c: Contexto): void;
  /** Hechizos de movimiento: estela tras quien lo lanza. */
  estela?(pos: Vec3, dir: Vec3, dt: number, c: Contexto): void;
}
export type Efectos = Partial<Record<HechizoId, Efecto>>;

export const luz = () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
export const velo = (color: number, opacidad: number) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity: opacidad, side: THREE.DoubleSide, depthWrite: false,
});

/** Desplaza los vértices con GLSL (`transformed`, `position`, `uReloj`). `clave` identifica el programa. */
export function ondulante<T extends THREE.Material>(m: T, cuerpo: string, clave: string): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uReloj = RELOJ;
    s.vertexShader = 'uniform float uReloj;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{${cuerpo}}`);
  };
  m.customProgramCacheKey = () => clave;
  return m;
}

export function malla(piezas: THREE.BufferGeometry[], material: THREE.Material, sombra = false): THREE.Mesh {
  const m = new THREE.Mesh(fundir(piezas), material);
  m.castShadow = m.receiveShadow = sombra;
  return m;
}

/**
 * Las mismas piezas algo mayores, vistas del revés: dejan un contorno oscuro que separa lo claro de la arena.
 * Lleva también una estela de ese `grueso` y `largo`, desde `z`: todo en una sola llamada de dibujo.
 */
export function contorno(piezas: THREE.BufferGeometry[], color: number, z: number, grueso: number, largo: number): THREE.Mesh {
  const estela = tubo([[0, 0, 0, grueso], [0, -largo * 0.3, 0, grueso * 0.65], [0, -largo, 0, 0.002]], 4, color, { r: [PI / 2, 0, 0], p: [0, 0, z] });
  return malla([...piezas, estela], new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }));
}

/** Pasa de golpe y se asienta. */
export const rebote = (t: number) => { const x = Math.min(1, Math.max(0, t)) - 1; return 1 + 2.4 * x ** 3 + 1.4 * x ** 2; };
/** Número estable entre 0 y 1 para una pareja de enteros. */
export const ruido = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Copias de una pieza en una sola llamada de dibujo; `ver(n)` muestra las n primeras. */
export function matas(geo: THREE.BufferGeometry, material: THREE.Material, sitios: { p: [number, number, number]; giro?: number; tam?: number | [number, number, number]; vuelca?: number }[], sombra = false) {
  const m = new THREE.InstancedMesh(geo, material, sitios.length);
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  sitios.forEach((s, i) => {
    o.position.set(...s.p);
    o.rotation.set(s.vuelca ?? 0, s.giro ?? 0, 0);
    if (Array.isArray(s.tam)) o.scale.set(...s.tam); else o.scale.setScalar(s.tam ?? 1);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.castShadow = m.receiveShadow = sombra;
  m.frustumCulled = false;
  return m;
}

/** Detecta golpes: bajadas de PE mayores que el desgaste. */
export function vigia() {
  let antes = 0;
  return { nacer(pe: number) { antes = pe; }, golpe(pe: number) { const d = antes - pe; antes = pe; return d > 2 ? d : 0; } };
}

/** De lejos todo se dibuja algo mayor, para que se lea a 25-30 m. */
export function lejania(camara: THREE.Camera, x: number, y: number, z: number): number {
  const p = camara.position;
  return Math.min(1.9, Math.max(1, Math.hypot(p.x - x, p.y - y, p.z - z) / 13));
}

interface Fugaz { malla: THREE.Mesh; vida: number; total: number; tam: number; tipo: 'estrella' | 'aro' | 'onda' | 'marca'; giro: number }

export function crearContexto(escena: THREE.Object3D, particulas: Particulas, camara: THREE.Camera) {
  const reducido = movimientoReducido();
  const estrella = (() => {
    const s = new THREE.Shape();
    const puntas = 9;
    for (let i = 0; i <= puntas * 2; i++) {
      const a = (i / (puntas * 2)) * PI * 2;
      const r = i % 2 ? 0.34 : 0.72 + ruido(i % (puntas * 2)) * 0.28;
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ShapeGeometry(s);
  })();
  const mancha = (() => {
    const s = new THREE.Shape();
    for (let i = 0; i <= 15; i++) {
      const a = (i / 15) * PI * 2;
      const r = 0.72 + ruido(i % 15, 3) * 0.28;
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ShapeGeometry(s);
  })();
  const geos = { estrella, aro: new THREE.RingGeometry(0.8, 1, 28), onda: new THREE.RingGeometry(0.8, 1, 36), marca: mancha };
  const crear = (tipo: Fugaz['tipo'], n: number) => Array.from({ length: n }, (_, i): Fugaz => {
    const m = new THREE.Mesh(geos[tipo], velo(0xffffff, 1));
    m.visible = false;
    if (tipo === 'marca') m.position.y = 0.02 + i * 0.0012;
    m.renderOrder = tipo === 'marca' ? 1 : 4;
    escena.add(m);
    return { malla: m, vida: 0, total: 1, tam: 1, tipo, giro: 0 };
  });
  const reservas = { estrella: crear('estrella', 20), aro: crear('aro', 16), onda: crear('onda', 14), marca: crear('marca', 12) };
  const todos = Object.values(reservas).flat();
  const turno = { estrella: 0, aro: 0, onda: 0, marca: 0 };

  function sacar(tipo: Fugaz['tipo'], pos: Vec3, color: number, tam: number, dura: number): Fugaz {
    const lista = reservas[tipo];
    const f = lista[turno[tipo]++ % lista.length];
    f.malla.position.set(pos.x, tipo === 'marca' || tipo === 'onda' ? f.malla.position.y : pos.y, pos.z);
    if (tipo === 'onda') f.malla.position.y = pos.y + 0.05;
    (f.malla.material as THREE.MeshBasicMaterial).color.setHex(color);
    f.vida = f.total = dura;
    f.tam = tipo === 'estrella' || tipo === 'aro' ? tam * lejania(camara, pos.x, pos.y, pos.z) : tam;
    f.giro = Math.random() * 6;
    f.malla.visible = true;
    return f;
  }

  return {
    camara,
    particulas,
    reducido,
    /** Boca de cada dragón, en el mundo: de ahí sale su aliento. */
    bocas: new Map<string, Vec3>(),
    /** Descarga entre dos puntos; la pone el gestor de hechizos. */
    rayo: (_desde: Vec3, _hasta: Vec3): void => {},
    /** Destello plano que mira a la cámara: aparece de golpe y se cierra. */
    estrella(pos: Vec3, color: number, tam: number, dura = 0.16) { sacar('estrella', pos, color, tam * (reducido ? 0.55 : 1), dura); },
    /** Anillo que mira a la cámara. */
    aro(pos: Vec3, color: number, tam: number, dura = 0.3) { sacar('aro', pos, color, tam, dura); },
    /** Anillo perpendicular a `dir`. */
    puerta(pos: Vec3, dir: Vec3, color: number, tam: number, dura = 0.3) {
      const f = sacar('aro', pos, color, tam, dura);
      f.giro = NaN; // ya orientado
      f.malla.lookAt(pos.x + dir.x, pos.y + dir.y, pos.z + dir.z);
    },
    /** Anillo tumbado en el suelo. */
    onda(pos: Vec3, color: number, tam: number, dura = 0.4) { sacar('onda', pos, color, tam, dura); },
    /** Mancha en la arena; solo si el golpe fue a ras de suelo. */
    marca(pos: Vec3, color: number, tam: number, dura = 3) { if (pos.y < 0.7) sacar('marca', pos, color, tam, dura); },
    actualizar(dt: number) {
      for (const f of todos) {
        if (f.vida <= 0) continue;
        f.vida -= dt;
        const t = 1 - Math.max(0, f.vida) / f.total;
        const m = f.malla.material as THREE.MeshBasicMaterial;
        if (f.tipo === 'estrella') {
          f.malla.quaternion.copy(camara.quaternion);
          f.malla.rotateZ(f.giro);
          f.malla.scale.setScalar(Math.max(0.001, f.tam * (t < 0.3 ? 0.5 + t * 1.7 : 1 - ((t - 0.3) / 0.7) ** 2)));
          m.opacity = 1;
        } else if (f.tipo === 'marca') {
          f.malla.rotation.set(-PI / 2, 0, f.giro);
          f.malla.scale.setScalar(f.tam * Math.min(1, 0.6 + t * 12));
          m.opacity = 0.34 * Math.min(1, (1 - t) * 2.5);
        } else {
          if (f.tipo === 'onda') f.malla.rotation.set(-PI / 2, 0, f.giro);
          else if (!Number.isNaN(f.giro)) f.malla.quaternion.copy(camara.quaternion);
          f.malla.scale.setScalar(f.tam * (0.2 + 0.8 * (1 - (1 - t) ** 3)));
          m.opacity = (1 - t) ** 1.3;
        }
        if (f.vida <= 0) f.malla.visible = false;
      }
    },
  };
}
export type Contexto = ReturnType<typeof crearContexto>;
