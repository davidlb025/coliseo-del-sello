// Partículas con reserva fija: una llamada de dibujo por forma.
import * as THREE from 'three';
import { lejania } from './efectos/base';

export type FormaGrano = 'esquirla' | 'gota' | 'nube' | 'roca';
interface Grano {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; vida: number; total: number;
  tam: number; peso: number; roce: number; estira: number; giro: number;
}
export interface Rafaga {
  n: number; color: number; color2?: number; forma?: FormaGrano;
  rapidez?: number; vida?: number; tam?: number; peso?: number; radio?: number;
  /** Dirección preferente y cuánto se abre: 0 = todas iguales, 1 = en todas direcciones. */
  dir?: { x: number; y: number; z: number }; abre?: number;
  /** Alarga el grano a lo largo de su trayectoria. */
  estira?: number;
  roce?: number;
}

const MAXIMOS: Record<FormaGrano, number> = { esquirla: 420, gota: 260, nube: 130, roca: 150 };
const ARRIBA = new THREE.Vector3(0, 1, 0);

export function crearParticulas(escena: THREE.Scene, camara?: THREE.Camera) {
  const d = new THREE.Object3D();
  const color = new THREE.Color();
  const color2 = new THREE.Color();
  const v = new THREE.Vector3();
  const luz = () => new THREE.MeshBasicMaterial();
  const mate = (brillo: number) => new THREE.MeshLambertMaterial({ flatShading: true, emissive: 0xffffff, emissiveIntensity: brillo });
  const crear = (forma: FormaGrano, geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const maximo = MAXIMOS[forma];
    const malla = new THREE.InstancedMesh(geo, mat, maximo);
    malla.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    malla.frustumCulled = false;
    malla.castShadow = forma === 'roca';
    d.scale.setScalar(0);
    d.updateMatrix();
    for (let i = 0; i < maximo; i++) { malla.setMatrixAt(i, d.matrix); malla.setColorAt(i, color); }
    escena.add(malla);
    const granos: Grano[] = Array.from({ length: maximo }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, vida: 0, total: 1, tam: 0, peso: 0, roce: 0, estira: 0, giro: 0 }));
    return { forma, malla, granos, siguiente: 0 };
  };
  const grupos = {
    esquirla: crear('esquirla', new THREE.TetrahedronGeometry(1), luz()),
    gota: crear('gota', new THREE.OctahedronGeometry(0.8), luz()),
    nube: crear('nube', new THREE.IcosahedronGeometry(1, 0), mate(0.12)),
    roca: crear('roca', new THREE.DodecahedronGeometry(0.8), mate(0)),
  };
  const lista = Object.values(grupos);

  return {
    emitir(x: number, y: number, z: number, r: Rafaga) {
      const grupo = grupos[r.forma ?? 'esquirla'];
      const { granos, malla } = grupo;
      const rapidez = r.rapidez ?? 3;
      const lejos = camara ? lejania(camara, x, y, z) : 1;
      const abre = r.dir ? r.abre ?? 0.4 : 1;
      for (let k = 0; k < r.n; k++) {
        const i = grupo.siguiente;
        grupo.siguiente = (i + 1) % granos.length;
        const g = granos[i];
        const a = Math.random() * Math.PI * 2;
        const u = Math.random() * 2 - 1;
        const h = Math.sqrt(1 - u * u);
        v.set(Math.cos(a) * h, u, Math.sin(a) * h);
        if (r.dir) v.multiplyScalar(abre).add(r.dir as THREE.Vector3).normalize();
        v.multiplyScalar(rapidez * (0.35 + Math.random() * 0.65));
        const rad = r.radio ?? 0;
        g.x = x + (Math.random() - 0.5) * rad * 2;
        g.y = y + (Math.random() - 0.5) * rad;
        g.z = z + (Math.random() - 0.5) * rad * 2;
        g.vx = v.x; g.vy = v.y; g.vz = v.z;
        g.total = g.vida = (r.vida ?? 0.5) * (0.6 + Math.random() * 0.4);
        g.tam = lejos * (r.tam ?? 0.1) * (0.6 + Math.random() * 0.7);
        g.peso = r.peso ?? 6;
        g.roce = r.roce ?? 0;
        g.estira = r.estira ?? 0;
        g.giro = Math.random() * 6;
        color.setHex(r.color);
        if (r.color2 !== undefined) color.lerp(color2.setHex(r.color2), Math.random());
        malla.setColorAt(i, color);
      }
      if (malla.instanceColor) malla.instanceColor.needsUpdate = true;
    },
    actualizar(dt: number) {
      for (const { forma, malla, granos } of lista) {
        let cambio = false;
        for (let i = 0; i < granos.length; i++) {
          const g = granos[i];
          if (g.vida <= 0) continue;
          cambio = true;
          g.vida -= dt;
          g.vy -= g.peso * dt;
          if (g.roce) { const f = Math.exp(-g.roce * dt); g.vx *= f; g.vy *= f; g.vz *= f; }
          g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
          const suelo = forma === 'roca' ? g.tam * 0.5 : 0.03;
          if (g.y < suelo) {
            g.y = suelo;
            g.vy = forma === 'roca' && g.vy < -1.2 ? -g.vy * 0.36 : 0;
            g.vx *= 0.7; g.vz *= 0.7;
          }
          const edad = 1 - Math.max(0, g.vida) / g.total;
          // las nubes se hinchan y se encogen; lo demás mengua al final
          const s = g.vida <= 0 ? 0 : g.tam * (forma === 'nube' ? Math.sin(Math.min(1, edad * 1.15 + 0.12) * Math.PI) * 1.1 : Math.min(1, (1 - edad) * (forma === 'roca' ? 5 : 1.9)));
          d.position.set(g.x, g.y, g.z);
          if (g.estira && s > 0) {
            v.set(g.vx, g.vy, g.vz);
            const rapidez = v.length();
            d.quaternion.setFromUnitVectors(ARRIBA, rapidez > 0.001 ? v.divideScalar(rapidez) : ARRIBA);
            d.scale.set(s * 0.42, s * (1 + g.estira * Math.min(1, rapidez / 5)), s * 0.42);
          } else {
            const quieta = forma === 'roca' && Math.abs(g.vy) < 0.01;
            if (!quieta) g.giro += dt * (forma === 'nube' ? 0.8 : 8);
            d.rotation.set(g.giro, g.giro * 0.8, 0);
            d.scale.setScalar(Math.max(0, s));
          }
          d.updateMatrix();
          malla.setMatrixAt(i, d.matrix);
        }
        if (cambio) malla.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

export type Particulas = ReturnType<typeof crearParticulas>;
