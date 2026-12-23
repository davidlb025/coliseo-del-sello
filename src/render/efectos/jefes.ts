// Ataques de los jefes. Mandan las zonas de la simulación: el dibujo llena el área que hace daño y nada más.
import * as THREE from 'three';
import { aro, bola, cono, fundir, materialPlano, pieza, rombo, superficie, tubo } from '../comun';
import { PI, luz, malla, matas, ondulante, rebote, ruido, semiCono, velo, type Contexto, type Efecto, type Efectos, type VistaZ } from './base';
import { AIRE, aire, rafagaAire } from './aire';
import { agua } from './agua';
import { LLAMA, estallidoFuego, lengua, materialHoguera, materialLlama } from './fuego';
import { ROCA, rotura } from './tierra';
import { roca } from '../monstruos/modelador';
import type { ElementoHechizo, EstadoZona, HechizoId, MonstruoId } from '../../contratos';

const PIEDRA = { oscura: 0x584f55, media: 0x7b6f70, clara: 0xa39488, marmol: 0xf0dcb8, ambar: 0xffb23e };
const TRUENO = { blanco: 0xffffff, claro: 0xb8f4ff, medio: 0x6fd3ff, hondo: 0x2f6fc4 };

/** Lo que cada jefe puede lanzar, para prepararlo antes de empezar. */
export const ATAQUES_JEFE: Record<MonstruoId, HechizoId[]> = {
  'golem-coloso': ['onda-del-coloso', 'roca-del-coloso', 'lluvia-del-coloso', 'embestida-del-coloso'],
  'dragon-de-brasas': ['aliento-de-dragon', 'coletazo-de-dragon', 'embestida-de-dragon', 'bola-de-dragon', 'poza-de-dragon'],
  'dragon-de-tormenta': ['aliento-de-tormenta', 'coletazo-de-tormenta', 'embestida-de-tormenta', 'bola-de-tormenta', 'rayo-del-cielo', 'tornado-de-tormenta'],
};
export function elementoJefe(id: HechizoId): ElementoHechizo | undefined {
  for (const [jefe, ids] of Object.entries(ATAQUES_JEFE)) if (ids.includes(id)) return jefe === 'golem-coloso' ? 'tierra' : jefe === 'dragon-de-brasas' ? 'fuego' : 'aire';
  return id === 'ola-de-la-archimaga' ? 'agua' : undefined;
}

const o = new THREE.Object3D();
const boca = new THREE.Vector3();
const fin = new THREE.Vector3();
const tono = new THREE.Color();
const tono2 = new THREE.Color();

/** Chorro de copos que nacen en la boca, crecen y llenan el cono. `colores`: de la boca a la punta. */
function aliento(geo: () => THREE.BufferGeometry, colores: number[], viento: boolean): Efecto {
  const N = 110;
  return {
    copias: 2,
    suelo: { color: colores[1], relleno: 0.16 },
    zona(): VistaZ {
      const g = new THREE.Group();
      const m = new THREE.InstancedMesh(geo(), new THREE.MeshBasicMaterial(), N);
      m.frustumCulled = false;
      for (let i = 0; i < N; i++) m.setColorAt(i, tono);
      g.add(m);
      let t = 0;
      return {
        objeto: g,
        nacer() { t = 0; },
        animar(z, avance, dt, c) {
          m.visible = z.fase === 'activa';
          const p = c.bocas.get(z.dueno);
          if (!m.visible) {
            t = 0;
            // durante el aviso la boca aspira
            if (p && Math.random() < 0.4 + avance * 0.6) {
              const a = z.yaw + (Math.random() - 0.5) * 1.6;
              const r = 1.2 + Math.random();
              c.particulas.emitir(p.x + Math.sin(a) * r, p.y + Math.random() - 0.5, p.z + Math.cos(a) * r, { n: 1, color: colores[0], color2: colores[1], rapidez: r * 3.2, vida: 0.3, tam: 0.07 + avance * 0.05, estira: 2, peso: 0, dir: { x: -Math.sin(a), y: 0, z: -Math.cos(a) }, abre: 0.05 });
            }
            return;
          }
          t += dt;
          const largo = z.largo || z.radio;
          const semi = semiCono(z);
          // todo en ejes de la zona, que ya va colocada y girada
          const [sen, cos] = [Math.sin(z.yaw), Math.cos(z.yaw)];
          if (p) { const [x, zz] = [p.x - z.pos.x, p.z - z.pos.z]; boca.set(x * cos - zz * sen, p.y - z.pos.y, x * sen + zz * cos); } else boca.set(0, 1.8, 0);
          const llega = Math.min(1, t / 0.22);
          const queda = Math.min(1, z.restante / 0.18);
          for (let i = 0; i < N; i++) {
            const u = (ruido(i) + t * (viento ? 2.3 : 1.7) * (0.85 + ruido(i, 1) * 0.3)) % 1;
            const vale = u <= llega && u >= 1 - queda ? 1 : 0;
            const a = (ruido(i, 2) * 2 - 1) * semi * 0.94;
            fin.set(Math.sin(a) * largo, 0.35 + ruido(i, 3) * 1.1, Math.cos(a) * largo);
            const k = u ** 0.8;
            o.position.lerpVectors(boca, fin, k);
            // el chorro cae al suelo pronto y luego corre por él
            o.position.y = THREE.MathUtils.lerp(boca.y, fin.y, Math.min(1, k * 1.7)) + Math.sin(u * PI) * ruido(i, 4) * 0.4;
            if (viento) {
              const giro = t * 9 + i;
              o.position.x += Math.cos(giro) * 0.5 * u;
              o.position.y += Math.sin(giro) * 0.35 * u;
              o.rotation.set(0, a, giro * 0.2);
              const s = (0.18 + u * 0.4) * vale;
              o.scale.set(s * 0.5, s * 0.5, s * 3.4);
            } else {
              o.rotation.set(t * 5 + i, t * 4 + i * 2, 0);
              o.scale.setScalar((0.14 + u * 0.78) * (0.7 + ruido(i, 5) * 0.6) * (1 - Math.max(0, u - 0.86) / 0.14 * 0.8) * vale);
            }
            o.updateMatrix();
            m.setMatrixAt(i, o.matrix);
            const paso = Math.min(colores.length - 1.001, u * (colores.length - 1) * (0.85 + ruido(i, 6) * 0.3));
            const n = Math.floor(paso);
            m.setColorAt(i, tono.setHex(colores[n]).lerp(tono2.setHex(colores[n + 1]), paso - n));
          }
          o.rotation.set(0, 0, 0);
          m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
          const b = z.yaw + (Math.random() * 2 - 1) * semi;
          const r = (0.4 + Math.random() * 0.6) * largo;
          const q = { x: z.pos.x + Math.sin(b) * r, z: z.pos.z + Math.cos(b) * r };
          if (viento) c.particulas.emitir(q.x, 0.2, q.z, { n: 1, forma: 'nube', color: AIRE.polvo, color2: 0xffffff, rapidez: 7, vida: 0.4, tam: 0.24, peso: -0.3, roce: 2, dir: { x: Math.sin(b), y: 0.1, z: Math.cos(b) }, abre: 0.2 });
          else {
            c.particulas.emitir(q.x, 0.4, q.z, { n: 2, color: LLAMA.claro, color2: LLAMA.rojo, rapidez: 3, vida: 0.7, tam: 0.08, peso: -3, radio: 0.4, dir: { x: 0, y: 1, z: 0 }, abre: 0.7 });
            if (Math.random() < 0.12) c.marca({ x: q.x, y: 0, z: q.z }, 0x3a1d12, 0.9, 2.5);
          }
        },
      };
    },
  };
}

/** Flechas que corren por la franja: dicen hacia dónde embiste. */
function embestida(color: number, claro: number): Efecto {
  const N = 9;
  return {
    copias: 1,
    suelo: { color, relleno: 0.1 },
    zona(): VistaZ {
      const g = new THREE.Group();
      const punta = (k: number, y: number, tinte: number) => superficie(2, 1, (u, v) => { const x = (u * 2 - 1) * 0.5 * k; return [x, y, 0.42 - Math.abs(u * 2 - 1) * 0.42 - v * 0.24 * k]; }, tinte);
      const m = matas(fundir([punta(1.12, 0, 0x2a0b14), punta(1, 0.006, claro)]), luz(), Array.from({ length: N }, () => ({ p: [0, 0.055, 0] as [number, number, number] })));
      m.renderOrder = 3;
      g.add(m);
      let t = 0;
      return {
        objeto: g,
        nacer() { t = 0; },
        animar(z, avance, dt) {
          t += dt * (1 + avance * 2.2);
          m.visible = z.fase === 'aviso';
          for (let i = 0; i < N; i++) {
            const u = (i / N + t * 0.35) % 1;
            const s = Math.min(1, u * 8, (1 - u) * 8);
            o.position.set(0, 0.055, u * z.largo);
            o.rotation.set(0, 0, 0);
            o.scale.set(z.ancho * 0.5 * s, 1, 1.5 * s);
            o.updateMatrix();
            m.setMatrixAt(i, o.matrix);
          }
          m.instanceMatrix.needsUpdate = true;
        },
      };
    },
  };
}

/** Media luna de arena que da la vuelta completa siguiendo la cola. */
function coletazo(claro: number, hondo: number): Efecto {
  return {
    copias: 1,
    suelo: { color: hondo, relleno: 0.12 },
    zona(): VistaZ {
      const g = new THREE.Group();
      const hoja = (r0: number, r1: number, y: number, arco: number, color: number) => superficie(14, 1, (u, v) => {
        const a = PI - u * arco;
        const f = Math.sin(Math.min(1, u * 1.4 + 0.02) * PI * 0.5) * (1 - u) ** 0.5;
        const r = r1 - (1 - v) * (r1 - r0) * f;
        return [Math.sin(a) * r, y + v * 0.35 * f, Math.cos(a) * r];
      }, color);
      const mat = velo(0xffffff, 0.75);
      mat.vertexColors = true;
      const luna = malla([hoja(0.35, 0.98, 0.25, 2.3, hondo), hoja(0.62, 1, 0.45, 2.0, claro), hoja(0.86, 1, 0.62, 1.6, 0xffffff)], mat);
      g.add(luna);
      let dio = false;
      return {
        objeto: g,
        nacer() { dio = false; },
        animar(z, avance, _dt, c) {
          luna.visible = z.fase === 'activa';
          if (!luna.visible) return;
          if (!dio) { dio = true; c.onda(z.pos, claro, z.radio * 1.05, 0.45); }
          const a = -1.2 + Math.min(1, avance * 1.35) * PI * 2;
          luna.rotation.y = a;
          luna.scale.set(z.radio, 1.6, z.radio);
          mat.opacity = 0.8 * Math.min(1, (1 - avance) * 3);
          const q = z.yaw + a + PI;
          c.particulas.emitir(z.pos.x + Math.sin(q) * z.radio * 0.8, 0.25, z.pos.z + Math.cos(q) * z.radio * 0.8, { n: 3, forma: 'nube', color: AIRE.polvo, color2: 0xdcb585, rapidez: 4, vida: 0.45, tam: 0.2, peso: -0.3, roce: 2.5, radio: 0.4 });
        },
      };
    },
  };
}

const brote = (n: number) => Array.from({ length: n }, () => ({ p: [0, -5, 0] as [number, number, number] }));

export const jefes: Efectos = {
  // ---------- Gólem ----------
  'onda-del-coloso': {
    copias: 2,
    suelo: { color: ROCA.media, relleno: 0.05 },
    zona(): VistaZ {
      // corona de losas que se levantan justo en el frente: lo que hay que saltar
      const N = 44;
      const g = new THREE.Group();
      const m = matas(fundir([
        pieza(roca(0.95, 1.1, 0.55, 5, 16), ROCA.media, { p: [0, 0.2, 0], r: [0.45, 0, 0], vario: 0.15 }),
        pieza(roca(0.5, 0.7, 0.4, 8, 14), ROCA.clara, { p: [0.4, 0.12, 0.16], r: [0.6, 0, -0.3], vario: 0.12 }),
        pieza(roca(0.4, 0.5, 0.35, 12, 14), PIEDRA.marmol, { p: [-0.4, 0.1, 0.2], r: [0.5, 0, 0.4] }),
      ]), materialPlano(), brote(N), true);
      g.add(m);
      let dio = false;
      return {
        objeto: g,
        nacer() { dio = false; },
        animar(z, avance, _dt, c) {
          m.visible = z.fase === 'activa';
          if (!m.visible) return;
          if (!dio) {
            dio = true;
            c.estrella({ x: z.pos.x, y: 0.4, z: z.pos.z }, 0xffe2b0, 2.4, 0.2);
            c.marca({ x: z.pos.x, y: 0, z: z.pos.z }, 0x3a2418, 2.2, 5);
            rotura({ pos: { x: z.pos.x, y: 0.3, z: z.pos.z }, dir: { x: 0, y: 0, z: 0 } }, c, 2.2);
          }
          const vigor = Math.min(1, avance * 6, (1 - avance) * 5);
          for (let i = 0; i < N; i++) {
            const a = (i / N) * PI * 2 + ruido(i) * 0.06;
            const r = Math.max(0.1, z.radio - 0.25);
            o.position.set(Math.sin(a) * r, -0.12, Math.cos(a) * r);
            o.rotation.set(0, a, 0);
            const s = (0.65 + ruido(i, 2) * 0.35) * vigor;
            o.scale.set(Math.min(1.25, 0.3 + r * 0.15), Math.max(0.01, s), Math.max(0.01, s));
            o.updateMatrix();
            m.setMatrixAt(i, o.matrix);
          }
          o.rotation.set(0, 0, 0);
          m.instanceMatrix.needsUpdate = true;
          for (let k = 0; k < 3; k++) {
            const a = Math.random() * PI * 2;
            c.particulas.emitir(z.pos.x + Math.sin(a) * z.radio, 0.2, z.pos.z + Math.cos(a) * z.radio, { n: 1, forma: k ? 'nube' : 'roca', color: k ? ROCA.polvo : ROCA.media, color2: 0xf0d8b0, rapidez: k ? 2 : 4, vida: 0.6, tam: k ? 0.3 : 0.12, peso: k ? -0.4 : 12, roce: k ? 2.5 : 0, dir: { x: 0, y: 1, z: 0 }, abre: 0.7 });
          }
        },
      };
    },
  },
  'roca-del-coloso': {
    copias: 2,
    exacto: true,
    proyectil() {
      const g = new THREE.Group();
      const R = 0.6;
      const m = malla([pieza(roca(R * 2.1, R * 1.95, R * 2, 91, 30), PIEDRA.media, { vario: 0.14 }), pieza(roca(0.7, 0.4, 0.6, 37, 18), PIEDRA.marmol, { p: [0.2, 0.4, 0.1], vario: 0.08 })], materialPlano(), true);
      g.add(m);
      return {
        objeto: g,
        animar(e, _edad, dt, c) {
          m.rotation.x += dt * 7; m.rotation.z += dt * 2;
          c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, forma: 'nube', color: ROCA.polvo, color2: 0xf0d8b0, rapidez: 0.6, vida: 0.5, tam: 0.26, peso: 0.5, radio: 0.35 });
          c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, forma: 'roca', color: PIEDRA.media, rapidez: 1, vida: 0.7, tam: 0.07, peso: 11, radio: 0.4 });
        },
      };
    },
    lanzar({ pos, dir }, c) { c.puerta(pos, dir, 0xffe2b0, 1.6, 0.25); },
    impacto(s, c) { rotura(s, c, 2.4); c.particulas.emitir(s.pos.x, s.pos.y, s.pos.z, { n: 12, forma: 'roca', color: PIEDRA.media, color2: PIEDRA.marmol, rapidez: 8, vida: 1.4, tam: 0.24, peso: 15, dir: { x: -s.dir.x * 0.4, y: 1, z: -s.dir.z * 0.4 }, abre: 1.1 }); },
    agota(s, c) { this.impacto!(s, c); },
  },
  'lluvia-del-coloso': {
    copias: 8,
    suelo: { color: ROCA.media, relleno: 0.12 },
    zona(): VistaZ {
      const g = new THREE.Group();
      const piedra = malla([pieza(roca(1.3, 1.5, 1.2, 61, 28), PIEDRA.media, { vario: 0.14 }), pieza(roca(0.8, 0.5, 0.7, 13, 16), PIEDRA.marmol, { p: [-0.15, 0.55, 0.1] })], materialPlano(), true);
      const sombra = new THREE.Mesh(new THREE.CircleGeometry(1, 14).rotateX(-PI / 2).translate(0, 0.05, 0), velo(0x2a0b14, 0.4));
      sombra.renderOrder = 3;
      g.add(piedra, sombra);
      let dio = false;
      let gira = 0;
      return {
        objeto: g,
        nacer(z) { dio = false; gira = ruido(Math.round(z.pos.x * 10), Math.round(z.pos.z * 10)) * 6; },
        animar(z, avance, _dt, c) {
          const cae = z.fase === 'aviso';
          const k = Math.min(1.2, z.radio * 0.62);
          sombra.visible = cae;
          if (cae) {
            // la sombra crece bajo la piedra: marca el punto y el momento
            const u = THREE.MathUtils.clamp((avance - 0.35) / 0.65, 0, 1);
            sombra.scale.setScalar(z.radio * (0.15 + avance * 0.55));
            piedra.visible = u > 0;
            piedra.position.y = 0.4 * k + 15 * (1 - u * u);
            piedra.rotation.set(gira + avance * 5, gira, avance * 3);
            piedra.scale.setScalar(k);
            return;
          }
          if (!dio) {
            dio = true;
            rotura({ pos: { x: z.pos.x, y: z.pos.y + 0.3, z: z.pos.z }, dir: { x: 0, y: 0, z: 0 } }, c, 1.7);
            c.onda(z.pos, 0xffe2b0, z.radio * 1.1, 0.35);
          }
          piedra.visible = true;
          piedra.position.y = 0.25 * k - 1.1 * k * Math.max(0, avance - 0.6) / 0.4;
          piedra.scale.setScalar(k * (1 - Math.max(0, avance - 0.6)));
        },
      };
    },
  },
  'embestida-del-coloso': embestida(ROCA.media, 0xffe2b0),

  // ---------- Dragón de brasas ----------
  'aliento-de-dragon': aliento(() => new THREE.IcosahedronGeometry(0.8, 0), [LLAMA.claro, LLAMA.ambar, LLAMA.naranja, LLAMA.rojo, 0x7a2a1c], false),
  'coletazo-de-dragon': coletazo(0xffd9a0, 0xc23628),
  'embestida-de-dragon': embestida(LLAMA.rojo, LLAMA.ambar),
  'bola-de-dragon': {
    copias: 5,
    proyectil() {
      const g = new THREE.Group();
      const m = malla([
        bola(0.36, LLAMA.claro, { p: [0, 0, 0.1] }, 0), bola(0.46, LLAMA.ambar, { p: [0, 0, -0.06], r: [0.5, 0.3, 0] }, 0),
        ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * PI * 2; return cono(0.24, 1.25 + (i % 2) * 0.45, 4, i % 2 ? LLAMA.rojo : LLAMA.naranja, { p: [Math.sin(a) * 0.27, Math.cos(a) * 0.27, -0.62 - (i % 2) * 0.2], r: [-PI / 2, 0, 0] }); }),
      ], materialLlama());
      g.add(m);
      return {
        objeto: g,
        animar(e, edad, _dt, c) {
          m.rotation.z = edad * 6;
          c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 2, color: LLAMA.claro, color2: LLAMA.rojo, rapidez: 1.4, vida: 0.55, tam: 0.1, estira: 1, peso: -1, radio: 0.3 });
          c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, forma: 'nube', color: LLAMA.humo, color2: 0x8a6a5c, rapidez: 0.5, vida: 0.6, tam: 0.2, peso: -1, radio: 0.2 });
        },
      };
    },
    lanzar({ pos, dir }, c) { c.puerta(pos, dir, LLAMA.ambar, 1.5, 0.28); c.estrella(pos, LLAMA.claro, 1.2, 0.14); },
    impacto(s, c) { estallidoFuego(s, c, 2.1); if (s.pos.y < 1.2) c.onda({ x: s.pos.x, y: 0, z: s.pos.z }, LLAMA.ambar, 2, 0.4); },
    agota(s, c) { estallidoFuego(s, c, 1.4); },
  },
  'poza-de-dragon': {
    copias: 6,
    suelo: { color: LLAMA.rojo, relleno: 0.45 },
    zona(): VistaZ {
      const g = new THREE.Group();
      const llamas = matas(lengua(), materialHoguera(), Array.from({ length: 14 }, (_, i) => {
        const r = Math.sqrt((i + 0.5) / 14) * 0.86;
        const a = i * 2.4;
        const t = 0.62 + ruido(i) * 0.4;
        return { p: [Math.sin(a) * r, 0, Math.cos(a) * r] as [number, number, number], giro: a, tam: [t, t, t] as [number, number, number] };
      }));
      const lava = malla([0, 1, 2].map((k) => pieza(new THREE.CircleGeometry([0.95, 0.7, 0.42][k], 9 - k), [0x5a1a10, LLAMA.rojo, LLAMA.ambar][k], { r: [-PI / 2, 0, k], p: [0, 0.05 + k * 0.006, 0] })), luz());
      g.add(lava, llamas);
      return {
        objeto: g,
        animar(z, avance, _dt, c) {
          const t = avance * z.total;
          const activa = z.fase === 'activa';
          g.scale.set(z.radio, 1, z.radio);
          lava.scale.setScalar(activa ? 1 : 0.3 + avance * 0.5);
          llamas.scale.y = activa ? Math.max(0.01, rebote(t / 0.25) * Math.min(1, (z.total - t) / 0.4)) : 0.08;
          if (Math.random() < 0.35) { const a = Math.random() * 6.3; const r = Math.sqrt(Math.random()) * z.radio; c.particulas.emitir(z.pos.x + Math.sin(a) * r, z.pos.y + 0.3, z.pos.z + Math.cos(a) * r, { n: 1, color: LLAMA.claro, color2: LLAMA.rojo, rapidez: 1.6, vida: 0.8, tam: 0.06, peso: -2, dir: { x: 0, y: 1, z: 0 }, abre: 0.5 }); }
        },
      };
    },
  },

  // ---------- Dragón de tormenta ----------
  'aliento-de-tormenta': aliento(() => new THREE.OctahedronGeometry(0.8), [TRUENO.blanco, TRUENO.claro, TRUENO.medio, 0x9df5d3, TRUENO.blanco], true),
  'coletazo-de-tormenta': coletazo(TRUENO.claro, TRUENO.hondo),
  'embestida-de-tormenta': embestida(TRUENO.hondo, TRUENO.claro),
  'bola-de-tormenta': {
    copias: 5,
    proyectil() {
      const g = new THREE.Group();
      const nucleo = malla([bola(0.3, TRUENO.blanco, {}, 0), rombo(0.4, TRUENO.claro, { r: [0.4, 0.6, 0] })], luz());
      const halo = malla([bola(0.52, TRUENO.medio, {}, 1)], velo(TRUENO.medio, 0.34));
      // tres aros quebrados que giran cada uno a su aire
      const aros = [0, 1, 2].map((i) => malla([aro(0.55, 0.03, i ? TRUENO.claro : TRUENO.blanco, { r: [i * 1.1, i * 0.8, 0] }, 4.2)], luz()));
      const cola = malla([tubo([[0, 0, 0, 0.26], [0.1, -0.5, 0, 0.16], [-0.08, -0.95, 0, 0.1], [0, -1.5, 0, 0.002]], 4, TRUENO.hondo, { r: [PI / 2, 0, 0] })], ondulante(luz(), 'transformed.x += sin(uReloj * 30.0 + position.z * 6.0) * 0.14 * max(0.0, -position.z);', 'cola-trueno'));
      g.add(nucleo, halo, cola, ...aros);
      return {
        objeto: g,
        animar(e, edad, dt, c) {
          nucleo.rotation.y += dt * 9;
          aros.forEach((m, i) => { m.rotation.x += dt * (7 + i * 3); m.rotation.y += dt * (5 - i * 4); });
          halo.scale.setScalar(1 + Math.sin(edad * 26) * 0.08);
          c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, color: TRUENO.blanco, color2: TRUENO.medio, rapidez: 4, vida: 0.22, tam: 0.07, estira: 3, peso: 0, radio: 0.3 });
        },
      };
    },
    lanzar({ pos, dir }, c) { c.puerta(pos, dir, TRUENO.claro, 1.5, 0.28); c.estrella(pos, TRUENO.blanco, 1.1, 0.14); },
    impacto(s, c) {
      rafagaAire(s, c, 1.6);
      c.estrella(s.pos, TRUENO.blanco, 1.7, 0.2);
      c.particulas.emitir(s.pos.x, s.pos.y, s.pos.z, { n: 26, color: TRUENO.blanco, color2: TRUENO.medio, rapidez: 9, vida: 0.4, tam: 0.09, estira: 3.5, peso: 4 });
    },
    agota(s, c) { rafagaAire(s, c, 1); },
  },
  'rayo-del-cielo': {
    copias: 8,
    suelo: { color: TRUENO.claro, relleno: 0.3 },
    zona(): VistaZ {
      const g = new THREE.Group();
      // guía que baja del cielo y se cierra: cuando llega al centro, cae
      const hilo = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 14, 8, 1, true).translate(0, 7, 0), velo(TRUENO.claro, 0.2));
      const nube = malla([[0, 0, 0, 1], [0.9, 0.1, 0.2, 0.7], [-0.8, 0.05, -0.2, 0.75], [0.2, 0.1, -0.8, 0.65], [-0.2, 0, 0.8, 0.6]].map(([x, y, z, r], i) => bola(r, i % 2 ? 0x54648c : 0x3d4a70, { p: [x, y, z], e: [1, 0.55, 1], vario: 0.06 }, 0)), materialPlano());
      nube.position.y = 11;
      const cerco = malla([aro(1, 0.045, TRUENO.blanco, { r: [PI / 2, 0, 0], p: [0, 0.07, 0] })], luz());
      g.add(hilo, nube, cerco);
      let dio = false;
      return {
        objeto: g,
        nacer() { dio = false; },
        animar(z, avance, _dt, c) {
          const aviso = z.fase === 'aviso';
          hilo.visible = cerco.visible = aviso;
          nube.scale.setScalar(aviso ? Math.min(1, avance * 4) : Math.max(0.01, 1 - avance));
          if (aviso) {
            hilo.scale.set(z.radio * (1 - avance * 0.92), 1, z.radio * (1 - avance * 0.92));
            (hilo.material as THREE.MeshBasicMaterial).opacity = 0.08 + avance * 0.4;
            cerco.scale.set(z.radio * (1 - avance * 0.9), 1, z.radio * (1 - avance * 0.9));
            if (Math.random() < 0.3 + avance * 0.5) { const a = Math.random() * 6.3; c.particulas.emitir(z.pos.x + Math.sin(a) * z.radio * 0.8, z.pos.y + 0.1, z.pos.z + Math.cos(a) * z.radio * 0.8, { n: 1, color: TRUENO.blanco, color2: TRUENO.medio, rapidez: 4, vida: 0.4, tam: 0.06, estira: 3, peso: 0, dir: { x: 0, y: 1, z: 0 }, abre: 0.15 }); }
            return;
          }
          if (!dio) {
            dio = true;
            c.rayo({ x: z.pos.x, y: z.pos.y + 11, z: z.pos.z }, { x: z.pos.x, y: z.pos.y + 0.1, z: z.pos.z });
            c.onda(z.pos, TRUENO.blanco, z.radio * 1.15, 0.35);
          }
        },
      };
    },
  },
  'tornado-de-tormenta': { ...aire.tornado, copias: 4 },

  // ---------- Archimaga ----------
  'ola-de-la-archimaga': {
    copias: 2,
    suelo: { color: 0x3a9bea, relleno: 0.13 },
    zona(): VistaZ {
      const dentro = agua['ola-rasante']!.zona!();
      const g = new THREE.Group();
      g.add(dentro.objeto);
      dentro.objeto.scale.y = 2; // más alta que un mago: no se salta, se busca el hueco
      return { objeto: g, nacer: (z, c) => dentro.nacer?.(z, c), animar: (z, a, dt, c) => dentro.animar(z, a, dt, c) };
    },
  },
};
