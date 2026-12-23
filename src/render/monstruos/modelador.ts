// Modelado de monstruos: todo el cuerpo es una sola malla con esqueleto (una llamada de dibujo).
// Los huesos no llevan giro en reposo, así que las piezas se escriben en coordenadas del modelo.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import type { Terna } from '../comun';

/** Reparto de un vértice entre dos huesos: [hueso, hueso, peso del segundo]. */
export type Peso = [number, number, number];
export interface Anillo { c: Terna; ancho: number; arriba: number; abajo: number; peso: Peso }
/** `luz`: cuánto brilla; `sitio`: por dónde sube la carga, de 0 (vientre) a 1 (boca). */
export interface Tono { color: number; luz?: number; sitio?: number }

export function azar(semilla: number): () => number {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const mezcla = (a: Terna, b: Terna, t: number): Terna => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Curva suave por una lista de puntos con radios; `t` en unidades de punto. */
export function curva(puntos: number[][], t: number): number[] {
  const n = puntos.length - 1;
  const i = Math.min(n - 1, Math.max(0, Math.floor(t)));
  const u = t - i;
  const p = (k: number) => puntos[Math.min(n, Math.max(0, k))];
  return puntos[0].map((_, k) => {
    const [a, b, c, d] = [p(i - 1)[k], p(i)[k], p(i + 1)[k], p(i + 2)[k]];
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  });
}

export class Modelador {
  readonly huesos: THREE.Bone[] = [];
  private sitios: Terna[] = [];
  private pos: number[] = [];
  private col: number[] = [];
  private hue: number[] = [];
  private pes: number[] = [];
  private luz: number[] = [];
  private tinte = new THREE.Color();
  private rnd = azar(7);

  /** `sitio` en coordenadas del modelo. */
  hueso(nombre: string, padre: number, sitio: Terna): number {
    const h = new THREE.Bone();
    h.name = nombre;
    const p: Terna = padre < 0 ? [0, 0, 0] : this.sitios[padre];
    h.position.set(sitio[0] - p[0], sitio[1] - p[1], sitio[2] - p[2]);
    if (padre >= 0) this.huesos[padre].add(h);
    this.huesos.push(h);
    this.sitios.push(sitio);
    return this.huesos.length - 1;
  }

  tri(p: [Terna, Terna, Terna], w: [Peso, Peso, Peso], t: Tono, vario = 0.07): void {
    this.tinte.setHex(t.color).multiplyScalar(1 + (this.rnd() * 2 - 1) * vario);
    for (let i = 0; i < 3; i++) {
      this.pos.push(...p[i]);
      this.col.push(this.tinte.r, this.tinte.g, this.tinte.b);
      this.hue.push(w[i][0], w[i][1], 0, 0);
      this.pes.push(1 - w[i][2], w[i][2], 0, 0);
      this.luz.push(t.luz ?? 0, t.sitio ?? 0);
    }
  }
  quad(a: Terna, b: Terna, c: Terna, d: Terna, wa: Peso, wb: Peso, wc: Peso, wd: Peso, t: Tono, vario?: number): void {
    this.tri([a, b, c], [wa, wb, wc], t, vario);
    this.tri([a, c, d], [wa, wc, wd], t, vario);
  }

  /** Añade una geometría de `comun.ts` (con color por vértice) pegada a un hueso, o repartida entre dos. */
  pieza(g: THREE.BufferGeometry, w: number | Peso, luz = 0, sitio = 0): void {
    const peso: Peso = typeof w === 'number' ? [w, w, 0] : w;
    const p = g.attributes.position;
    const c = g.attributes.color;
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.col.push(c.getX(i), c.getY(i), c.getZ(i));
      this.hue.push(peso[0], peso[1], 0, 0);
      this.pes.push(1 - peso[2], peso[2], 0, 0);
      this.luz.push(luz, sitio);
    }
    g.dispose();
  }

  /**
   * Piel continua por una serie de anillos. `tono(a, i)`: color según el ángulo (0 = lomo, ±π = vientre) y el tramo.
   * `relieve(a, i)` multiplica el radio.
   */
  piel(anillos: Anillo[], lados: number, tono: (a: number, i: number) => Tono, relieve?: (a: number, i: number) => number, tapas = true): void {
    const n = anillos.length;
    const v = (i: number) => new THREE.Vector3(...anillos[Math.min(n - 1, Math.max(0, i))].c);
    const filas = anillos.map((an, i) => {
      const dir = v(i + 1).sub(v(i - 1)).normalize();
      // lado horizontal estable aunque el tramo vaya casi vertical
      const lado = new THREE.Vector3(1, 0, 0).addScaledVector(dir, -dir.x).normalize();
      const alto = new THREE.Vector3().crossVectors(dir, lado).normalize();
      return Array.from({ length: lados }, (_, k): Terna => {
        const a = this.angulo(k, lados);
        const f = relieve?.(a, i) ?? 1;
        const s = Math.sin(a) * an.ancho * f;
        const c = Math.cos(a) * (Math.cos(a) > 0 ? an.arriba : an.abajo) * f;
        return [an.c[0] + lado.x * s + alto.x * c, an.c[1] + lado.y * s + alto.y * c, an.c[2] + lado.z * s + alto.z * c];
      });
    });
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < lados; k++) {
        const m = (k + 1) % lados;
        const a = this.angulo(k + 0.5, lados);
        this.quad(filas[i][k], filas[i][m], filas[i + 1][m], filas[i + 1][k], anillos[i].peso, anillos[i].peso, anillos[i + 1].peso, anillos[i + 1].peso, tono(a, i));
      }
    }
    if (!tapas) return;
    for (const i of [0, n - 1]) {
      for (let k = 0; k < lados; k++) {
        const w = anillos[i].peso;
        this.tri([anillos[i].c, filas[i][k], filas[i][(k + 1) % lados]], [w, w, w], tono(this.angulo(k + 0.5, lados), Math.min(i, n - 2)));
      }
    }
  }
  private angulo(k: number, lados: number): number {
    const a = (k / lados) * Math.PI * 2;
    return a > Math.PI ? a - Math.PI * 2 : a;
  }

  /** Cuerno, garra o púa que se afila siguiendo una curva. Puntos [x, y, z, radio]. */
  punta(puntos: number[][], w: number | Peso, lados: number, tono: (t: number) => Tono, pasos = 5): void {
    const peso: Peso = typeof w === 'number' ? [w, w, 0] : w;
    const n = puntos.length - 1;
    const anillos = Array.from({ length: pasos + 1 }, (_, i): Anillo => {
      const [x, y, z, r] = curva(puntos, (i / pasos) * n);
      const q = Math.max(0.004, r);
      return { c: [x, y, z], ancho: q, arriba: q, abajo: q, peso };
    });
    this.piel(anillos, lados, (_, i) => tono(i / pasos));
  }

  malla(material: THREE.Material): THREE.SkinnedMesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.hue, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.pes, 4));
    g.setAttribute('brillo', new THREE.Float32BufferAttribute(this.luz, 2));
    g.computeVertexNormals();
    const m = new THREE.SkinnedMesh(g, material);
    m.add(this.huesos[0]);
    m.updateMatrixWorld(true);
    m.bind(new THREE.Skeleton(this.huesos));
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false; // alas y cola se salen de la caja de reposo
    return m;
  }
}

/** Roca tallada: envolvente de puntos sobre una caja redondeada. */
export function roca(an: number, al: number, fo: number, semilla: number, puntos = 26): THREE.BufferGeometry {
  const r = azar(semilla);
  const lista: THREE.Vector3[] = [];
  for (let i = 0; i < puntos; i++) {
    const v = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
    const k = Math.pow(Math.abs(v.x) ** 4 + Math.abs(v.y) ** 4 + Math.abs(v.z) ** 4, 0.25) || 1;
    lista.push(v.divideScalar(k).multiply(new THREE.Vector3(an / 2, al / 2, fo / 2)));
  }
  return new ConvexGeometry(lista);
}

export interface Resplandor { color: { value: THREE.Color }; base: { value: number }; carga: { value: number }; fuerza: { value: number }; golpe: { value: number }; /** 0 = vivo; 1 = ojos y grietas en brasa muerta. */ apaga: { value: number } }

/** Material mate con partes que brillan. `carga` (0..1) sube el brillo del vientre a la boca. */
export function materialMonstruo(color: number): { material: THREE.MeshLambertMaterial; luz: Resplandor } {
  const luz: Resplandor = { color: { value: new THREE.Color(color) }, base: { value: 0.55 }, carga: { value: 0 }, fuerza: { value: 2.2 }, golpe: { value: 0 }, apaga: { value: 0 } };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLuz: luz.color, uBase: luz.base, uCarga: luz.carga, uFuerza: luz.fuerza, uGolpe: luz.golpe, uApaga: luz.apaga });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 brillo;\nvarying vec2 vBrillo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrillo = brillo;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBrillo;\nuniform vec3 uLuz;\nuniform float uBase, uCarga, uFuerza, uGolpe, uApaga;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.88 * uApaga * min(1.0, vBrillo.x);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float sube = smoothstep(vBrillo.y - 0.12, vBrillo.y + 0.12, uCarga * 1.25 - 0.12);
        // translúcido, lo que brilla se nota más: la carga de un ataque se sigue leyendo
        diffuseColor.a = mix(diffuseColor.a, 1.0, min(0.8, vBrillo.x * (uBase * 0.3 + sube * 0.7)));
        totalEmissiveRadiance += uLuz * vBrillo.x * (uBase + sube * uFuerza) + vec3(0.42, 0.2, 0.12) * uGolpe;`);
  };
  material.customProgramCacheKey = () => 'monstruo';
  return { material, luz };
}

/**
 * Monstruo translúcido, para cuando la cámara queda dentro o pegada a él. Un pase previo de profundidad deja
 * ver solo la capa de fuera; otro pinta encima lo que brilla al menos `corte` (ojos, grietas), tape lo que tape.
 */
export function velarMonstruo(malla: THREE.SkinnedMesh, corte: number, luz: Resplandor): (alfa: number) => void {
  const material = malla.material as THREE.MeshLambertMaterial;
  const previo = material.clone();
  previo.onBeforeCompile = material.onBeforeCompile;
  previo.customProgramCacheKey = material.customProgramCacheKey;
  previo.transparent = true;
  previo.colorWrite = false;
  const brasa = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false });
  const uCorte = { value: corte };
  brasa.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLuz: luz.color, uApaga: luz.apaga, uCorte });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 brillo;\nvarying float vBrasa;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrasa = brillo.x;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBrasa;\nuniform vec3 uLuz;\nuniform float uApaga, uCorte;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vBrasa < uCorte) discard;\ndiffuseColor.rgb = (diffuseColor.rgb + uLuz * 0.35) * (1.0 - 0.88 * uApaga);\n// pegado a la cámara taparía la vista\ndiffuseColor.a *= mix(0.22, 0.9, smoothstep(0.6, 2.4, 1.0 / gl_FragCoord.w));');
  };
  brasa.customProgramCacheKey = () => 'monstruo-brasa';
  const pases = [previo, brasa].map((m, i) => {
    const p = new THREE.SkinnedMesh(malla.geometry, m);
    p.bind(malla.skeleton, malla.bindMatrix);
    p.frustumCulled = false;
    p.renderOrder = i ? 7.5 : 6;
    p.visible = false;
    malla.add(p);
    return p;
  });
  let ahora = 1;
  return (alfa) => {
    if (alfa === ahora) return;
    const cambia = (alfa < 1) !== (ahora < 1);
    ahora = alfa;
    material.opacity = alfa;
    brasa.opacity = Math.min(1, (1 - alfa) * 1.5);
    if (!cambia) return;
    material.transparent = alfa < 1;
    material.needsUpdate = true;
    for (const p of pases) p.visible = alfa < 1;
    // después de zonas y partículas, para ver los avisos a través; antes que la piedra y el mago translúcidos
    malla.renderOrder = alfa < 1 ? 7 : 0;
  };
}
