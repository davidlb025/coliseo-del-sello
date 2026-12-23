import * as THREE from 'three';
import { hechizoPorId } from '../../datos/hechizos';
import { acercarAngulo, aro, bola, cono, fundir, materialPlano, pieza, rombo, superficie, tubo } from '../comun';
import { QUIETO, crearMago } from '../mago';
import { TINTE_RIVAL } from '../vestuario';
import { PI, luz, malla, matas, ondulante, rebote, ruido, vigia, type Contexto, type Efectos, type Suceso } from './base';

export const LLAMA = { rojo: 0xe8401c, naranja: 0xff7a2b, ambar: 0xffb52e, claro: 0xffeb9c, humo: 0x5a4640 };

/** Lenguas que ondean hacia atrás (-Z). */
export const materialLlama = () => ondulante(luz(), `
  float cola = max(0.0, 0.05 - position.z);
  transformed.x += sin(uReloj * 21.0 + position.z * 9.0 + position.y * 5.0) * 0.2 * cola;
  transformed.y += cos(uReloj * 25.0 + position.z * 8.0 + position.x * 5.0) * 0.2 * cola;
  transformed.z -= cola * 0.22 * sin(uReloj * 33.0 + position.x * 20.0);
`, 'llama-cola');

/** Llamas que suben: se mecen más cuanto más altas. Sirve para copias. */
export const materialHoguera = () => ondulante(luz(), `
  float fase = position.x * 4.0 + position.z * 3.0;
  #ifdef USE_INSTANCING
    fase += instanceMatrix[3].x * 5.0 + instanceMatrix[3].z * 7.0;
  #endif
  float alto = max(0.0, position.y);
  transformed.y *= 1.0 + 0.2 * sin(uReloj * 13.0 + fase * 2.0) + 0.1 * sin(uReloj * 21.0 + fase);
  transformed.x += sin(uReloj * 7.0 + fase + alto * 3.0) * 0.13 * alto;
  transformed.z += cos(uReloj * 6.0 + fase + alto * 2.6) * 0.09 * alto;
`, 'hoguera');

/** Una lengua de fuego de tres capas y 1 m de alto. */
export const lengua = () => {
  const gota = (r: number, alto: number, color: number, x: number, z: number, giro: number, lados = 5) => tubo([
    [0, 0, 0, r * 0.62], [0, alto * 0.2, 0, r], [r * 0.22, alto * 0.46, 0, r * 0.72], [-r * 0.12, alto * 0.74, 0, r * 0.34], [r * 0.5, alto, 0, 0.002],
  ], lados, color, { p: [x, 0, z], r: [0, giro, 0] });
  return fundir([
    gota(0.17, 1, LLAMA.rojo, 0, 0, 0), ...[1, -1].flatMap((s) => [
      gota(0.14, 0.76, LLAMA.naranja, s * 0.02, s * 0.075, s > 0 ? 0 : PI), gota(0.105, 0.54, LLAMA.ambar, 0, s * 0.13, s > 0 ? 0 : PI), gota(0.066, 0.32, LLAMA.claro, 0, s * 0.18, s > 0 ? 0 : PI, 4)]),
  ]);
};
const brasa = (c: Contexto, x: number, y: number, z: number, radio = 0.1) =>
  c.particulas.emitir(x, y, z, { n: 1, color: LLAMA.claro, color2: LLAMA.rojo, rapidez: 1.3, vida: 0.7, tam: 0.055, peso: -2.2, radio, dir: { x: 0, y: 1, z: 0 }, abre: 0.6 });

export function estallidoFuego({ pos, dir }: Suceso, c: Contexto, k = 1) {
  c.estrella(pos, LLAMA.claro, 0.85 * k, 0.17);
  c.estrella(pos, LLAMA.naranja, 1.15 * k, 0.24);
  c.aro(pos, LLAMA.ambar, 0.95 * k, 0.28);
  c.particulas.emitir(pos.x, pos.y, pos.z, { n: Math.round(16 * k), color: LLAMA.claro, color2: LLAMA.naranja, rapidez: 6.5 * k, vida: 0.5, tam: 0.085, estira: 2.4, peso: 9, dir: { x: -dir.x, y: 0.7, z: -dir.z }, abre: 1.2 });
  c.particulas.emitir(pos.x, pos.y, pos.z, { n: 9, forma: 'nube', color: LLAMA.naranja, color2: LLAMA.ambar, rapidez: 1.7, vida: 0.3, tam: 0.15 * k, peso: -2, radio: 0.12 });
  c.particulas.emitir(pos.x, pos.y + 0.1, pos.z, { n: 6, forma: 'nube', color: 0x7d665c, color2: 0xb09a8c, rapidez: 1.5, vida: 0.7, tam: 0.115 * k, peso: -1.8, roce: 1.5, radio: 0.2 });
  c.marca(pos, 0x3a1d12, 0.55 * k);
}

/** Ala de tres plumas grandes, con la bisagra en el origen; `s` = lado. */
function ala(s: number): THREE.BufferGeometry[] {
  const pluma = (x0: number, largo: number, atras: number, ancho: number, y: number, color: number) => superficie(5, 1, (u, v) => {
    const w = ancho * Math.sin(Math.min(1, u * 1.15 + 0.12) * PI) ** 0.7;
    return [s * (x0 + u * largo), y + Math.sin(u * PI) * 0.06, -u * u * atras + (v - 0.5) * w - v * 0.05];
  }, color);
  return [pluma(0, 0.95, 0.42, 0.42, 0, 0xc92f14), pluma(0, 0.84, 0.22, 0.32, 0.025, LLAMA.naranja), pluma(0, 0.66, 0.08, 0.2, 0.05, LLAMA.claro),
    ...[0, 1, 2, 3].map((i) => pluma(0.12 + i * 0.17, 0.42 + i * 0.05, 0.62 - i * 0.06, 0.17, -0.012 * (i + 1), i % 2 ? 0xc92f14 : LLAMA.rojo))];
}

export const fuego: Efectos = {
  fenix: {
    cine: 0.85,
    copias: 2,
    proyectil() {
      const g = new THREE.Group();
      const ave = new THREE.Group();
      const cuerpo = malla([
        tubo([[0, -0.42, 0, 0.02], [0, -0.2, 0, 0.13], [0, 0.08, 0, 0.17], [0, 0.32, 0.02, 0.09], [0, 0.46, 0.05, 0.1], [0, 0.56, 0.05, 0.02]], 7, LLAMA.naranja, { r: [PI / 2, 0, 0], vario: 0.1 }),
        bola(0.11, LLAMA.ambar, { p: [0, 0.01, 0.12], e: [1, 0.8, 1.5] }, 0), cono(0.045, 0.2, 4, LLAMA.claro, { p: [0, -0.05, 0.66], r: [PI / 2, 0, 0] }),
        ...[0, 1, 2].map((i) => cono(0.035, 0.26 - i * 0.03, 3, i ? LLAMA.ambar : LLAMA.claro, { p: [0, 0.08 + i * 0.01, 0.46 - i * 0.07], r: [-0.9 - i * 0.2, 0, 0] })),
        ...[-1, 1].map((s) => rombo(0.025, 0x3a0d08, { p: [s * 0.075, 0, 0.54] })),
      ], luz());
      const alas = [-1, 1].map((s) => { const m = malla(ala(s), luz()); m.position.set(s * 0.08, 0.04, 0.1); return m; });
      // cola en abanico de cinco plumas, con un ojo claro en cada punta
      const cola = malla([-2, -1, 0, 1, 2].flatMap((k) => {
        const largo = 1.05 - Math.abs(k) * 0.14;
        const pluma = (ancho: number, desde: number, hasta: number, y: number, color: number) => superficie(1, 5, (u, v) => { const t = desde + (hasta - desde) * v; return [k * (0.04 + t * 0.2) + (u - 0.5) * ancho * Math.sin(v * PI * 0.92 + 0.12), y, -0.3 - t * largo]; }, color);
        return [pluma(0.17, 0, 1, 0, k % 2 ? LLAMA.naranja : 0xc92f14), pluma(0.1, 0.55, 0.95, 0.014, LLAMA.claro)];
      }), ondulante(luz(), 'transformed.y += 0.09 * sin(uReloj * 9.0 + position.z * 4.0) * max(0.0, -0.3 - position.z);', 'cola-fenix'));
      ave.add(cuerpo, ...alas, cola);
      g.add(ave);
      let rumbo = 0;
      let ladeo = 0;
      return {
        objeto: g,
        nacer(e) { rumbo = Math.atan2(e.vel.x, e.vel.z); ladeo = 0; },
        animar(e, edad, dt, c) {
          const r = Math.atan2(e.vel.x, e.vel.z);
          const gira = dt > 0 ? Math.atan2(Math.sin(r - rumbo), Math.cos(r - rumbo)) / dt : 0;
          rumbo = r;
          ladeo = acercarAngulo(ladeo, Math.max(-0.9, Math.min(0.9, -gira * 0.4)), Math.min(1, dt * 9));
          // aletea fuerte y planea a ratos
          const bate = Math.sin(edad * 15) * (0.55 + 0.25 * Math.sin(edad * 2.3));
          ave.rotation.z = ladeo;
          ave.rotation.x = -0.8; // enseña la espalda y las alas a quien lo lanza
          ave.position.y = -bate * 0.1;
          alas.forEach((m, i) => { const s = i ? 1 : -1; m.rotation.z = s * (0.18 + bate); m.rotation.y = s * bate * 0.18; });
          ave.scale.setScalar(0.8 * rebote(edad / 0.25));
          brasa(c, e.pos.x, e.pos.y, e.pos.z, 0.45);
          c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, color: LLAMA.ambar, color2: LLAMA.rojo, rapidez: 0.8, vida: 0.5, tam: 0.07, estira: 1.5, peso: 2, radio: 0.3 });
        },
      };
    },
    lanzar({ pos, dir }, c) { c.puerta(pos, dir, LLAMA.ambar, 1.1, 0.35); c.particulas.emitir(pos.x, pos.y, pos.z, { n: 22, color: LLAMA.claro, color2: LLAMA.rojo, rapidez: 5, vida: 0.5, tam: 0.09, estira: 2, peso: 0, dir, abre: 0.8 }); },
    impacto(s, c) {
      estallidoFuego(s, c, 2);
      c.onda({ x: s.pos.x, y: Math.max(0, s.pos.y - 1), z: s.pos.z }, LLAMA.ambar, 1.8, 0.45);
      // plumas que caen
      c.particulas.emitir(s.pos.x, s.pos.y, s.pos.z, { n: 16, color: LLAMA.ambar, color2: LLAMA.rojo, rapidez: 4, vida: 1.3, tam: 0.12, estira: 1, peso: 2.5, roce: 2.2 });
    },
    agota(s, c) { this.impacto!(s, c); },
  },

  'semilla-volcanica': {
    suelo: { color: LLAMA.rojo, relleno: 0.13 },
    zona() {
      const g = new THREE.Group();
      const volcan = new THREE.Group();
      const roca = malla([
        tubo([[0, 0, 0, 0.8], [0.02, 0.3, 0, 0.56], [0, 0.62, 0.02, 0.36], [0, 0.88, 0, 0.27], [0, 0.78, 0, 0.17]], 8, 0x7d4433, { vario: 0.22 }),
        ...Array.from({ length: 9 }, (_, i) => { const a = i * 0.7; return bola(0.1 + ruido(i) * 0.08, 0x4b2a25, { p: [Math.sin(a) * 0.8, 0.05, Math.cos(a) * 0.8], r: [i, i, 0] }, 0); }),
      ], materialPlano(), true);
      const lava = malla([
        pieza(new THREE.CircleGeometry(0.22, 8), LLAMA.claro, { p: [0, 0.82, 0], r: [-PI / 2, 0, 0] }),
        ...Array.from({ length: 6 }, (_, i) => { const a = i * 1.047 + 0.3; return superficie(1, 5, (u, v) => { const r = 0.29 + v * 0.55; const b = a + Math.sin(v * 7 + i) * 0.13 + (u - 0.5) * 0.42 * (1 - v * 0.5); return [Math.sin(b) * r, 0.89 - v * 0.86, Math.cos(b) * r]; }, i % 2 ? LLAMA.ambar : LLAMA.naranja); }),
      ], luz());
      // la semilla: solo asoma, encendida y latiendo, cuando ya está armada
      const semilla = malla([
        rombo(0.2, LLAMA.claro, { e: [0.9, 1.35, 0.9] }),
        ...[0, 1, 2, 3, 4].map((i) => { const a = i * 1.257; return superficie(2, 4, (u, v) => { const b = a + (u - 0.5) * 1.0 * (1 - v); const r = 0.17 + Math.sin(v * PI) * 0.12; return [Math.sin(b) * r, -0.24 + v * 0.62, Math.cos(b) * r]; }, i % 2 ? LLAMA.rojo : LLAMA.naranja); }),
      ], luz());
      volcan.add(roca, lava);
      g.add(semilla);
      g.add(volcan);
      let lista = false;
      return {
        objeto: g,
        nacer(z, c) { lista = false; c.particulas.emitir(z.pos.x, 0.2, z.pos.z, { n: 12, forma: 'roca', color: 0x4b3230, color2: 0x7a4a3a, rapidez: 4, vida: 0.8, tam: 0.1, peso: 14, dir: { x: 0, y: 1, z: 0 }, abre: 0.7 }); },
        animar(z, avance, _dt, c) {
          const aviso = z.fase === 'aviso';
          const t = avance * z.total;
          if (!aviso && !lista) { lista = true; c.onda(z.pos, LLAMA.ambar, z.radio, 0.5); }
          const late = aviso ? 0 : Math.max(0, Math.sin(t * 4.2)) ** 6;
          volcan.scale.set(1 + late * 0.05, Math.max(0.05, aviso ? 0.15 + rebote(avance) * 0.85 : 1 + late * 0.12), 1 + late * 0.05);
          (lava.material as THREE.MeshBasicMaterial).color.setScalar(aviso ? 0.3 + avance * 0.4 : 0.8 + late * 0.2);
          semilla.visible = !aviso;
          semilla.position.y = 0.85 + rebote(t / 0.35) * 0.35 + Math.sin(t * 2.1) * 0.04;
          semilla.rotation.y = t * 1.4;
          semilla.scale.setScalar(Math.max(0.01, rebote(t / 0.35)) * (1 + late * 0.22));
          if (Math.random() < (aviso ? 0.1 : 0.3)) brasa(c, z.pos.x, 0.95, z.pos.z, 0.14);
          if (Math.random() < 0.05) c.particulas.emitir(z.pos.x, 1.0, z.pos.z, { n: 1, forma: 'nube', color: 0x8a7468, color2: 0xc9b8aa, rapidez: 0.5, vida: 1.3, tam: 0.13, peso: -0.9 });
        },
      };
    },
    impacto({ pos }, c) {
      const x = pos.x;
      const z = pos.z;
      estallidoFuego({ pos: { x, y: 0.5, z }, dir: { x: 0, y: -1, z: 0 } }, c, 1.7);
      c.onda({ x, y: 0, z }, LLAMA.rojo, 1.9, 0.5);
      // columna de lava: sube, abre y cae
      for (let i = 0; i < 4; i++) c.particulas.emitir(x, 0.4 + i * 0.5, z, { n: 12, color: i % 2 ? LLAMA.ambar : LLAMA.claro, color2: LLAMA.rojo, rapidez: 12 - i, vida: 0.95, tam: 0.15, estira: 1.6, peso: 15, dir: { x: 0, y: 1, z: 0 }, abre: 0.22, radio: 0.2 });
      c.particulas.emitir(x, 0.5, z, { n: 14, forma: 'roca', color: 0x4b3230, color2: LLAMA.naranja, rapidez: 9, vida: 1.3, tam: 0.14, peso: 15, dir: { x: 0, y: 1, z: 0 }, abre: 0.45 });
      c.marca({ x, y: 0, z }, 0x3a1d12, 1.3, 5);
    },
  },

  'cortina-ignea': {
    formas: ['caja'],
    copias: 2,
    estructura() {
      const g = new THREE.Group();
      const fuegos = matas(lengua(), materialHoguera(), Array.from({ length: 19 }, (_, i) => {
        const u = (i + 0.5) / 19;
        const fila = i % 2;
        return { p: [(u - 0.5) * 2.9, 0, fila ? 0.07 : -0.07] as [number, number, number], giro: ruido(i) * 0.5, tam: [1.75, (fila ? 0.64 : 0.94) + ruido(i, 3) * 0.2, 0.85] as [number, number, number] };
      }));
      const ascuas = malla(Array.from({ length: 15 }, (_, i) => bola(0.07 + ruido(i) * 0.06, i % 3 ? 0x4a2418 : LLAMA.naranja, { p: [(i / 14 - 0.5) * 3, 0.04, (ruido(i, 2) - 0.5) * 0.35], r: [i, i, 0], e: [1.3, 0.7, 1] }, 0)), luz());
      g.add(fuegos, ascuas);
      const v = vigia();
      let toque = 0;
      return {
        objeto: g,
        nacer(e, c) {
          v.nacer(e.pe);
          toque = 0;
          c.onda(e.pos, LLAMA.ambar, 1.9, 0.35);
          for (let i = -2; i <= 2; i++) c.particulas.emitir(e.pos.x + Math.cos(e.yaw) * i * 0.6, 0.3, e.pos.z - Math.sin(e.yaw) * i * 0.6, { n: 5, color: LLAMA.claro, color2: LLAMA.naranja, rapidez: 6, vida: 0.4, tam: 0.08, estira: 2, peso: 4, dir: { x: 0, y: 1, z: 0 }, abre: 0.5 });
        },
        animar(e, dt, c) {
          const f = e.forma.tipo === 'caja' ? e.forma : { ancho: 3, alto: 2.4, fondo: 0.3 };
          if (v.golpe(e.pe)) {
            // se traga el golpe: llamarada y chispas
            toque = 1;
            c.particulas.emitir(e.pos.x, e.pos.y + 1.2, e.pos.z, { n: 16, color: LLAMA.claro, color2: LLAMA.naranja, rapidez: 4.5, vida: 0.45, tam: 0.08, estira: 2, peso: -1, radio: 0.7 });
          }
          toque = Math.max(0, toque - dt * 3.5);
          const vida = Math.max(0, e.pe) / e.peMax;
          fuegos.scale.set(f.ancho / 3, f.alto * rebote(e.edad / 0.22) * (0.8 + vida * 0.2) * (1 + toque * 0.2), 1 + toque * 1.4);
          ascuas.scale.x = f.ancho / 3;
          const l = (Math.random() - 0.5) * f.ancho;
          brasa(c, e.pos.x + Math.cos(e.yaw) * l, 0.6 + Math.random() * 1.4, e.pos.z - Math.sin(e.yaw) * l);
        },
      };
    },
    rota({ pos }, c) {
      c.particulas.emitir(pos.x, pos.y + 0.9, pos.z, { n: 16, forma: 'nube', color: LLAMA.naranja, color2: 0xf3e2d2, rapidez: 1.2, vida: 0.6, tam: 0.13, peso: -4, roce: 1, radio: 1.2 });
      c.particulas.emitir(pos.x, pos.y + 0.9, pos.z, { n: 26, color: LLAMA.claro, color2: LLAMA.rojo, rapidez: 3.5, vida: 0.7, tam: 0.07, peso: 2, radio: 1.2 });
      c.marca(pos, 0x3a1d12, 1.3, 4);
    },
  },

  'anillo-de-brasas': {
    suelo: { color: LLAMA.naranja, relleno: 0.12 },
    zona() {
      const g = new THREE.Group();
      const n = 30;
      const llamas = matas(lengua(), materialHoguera(), Array.from({ length: n }, (_, i) => {
        const a = (i / n) * PI * 2;
        return { p: [Math.sin(a) * 1.93, 0, Math.cos(a) * 1.93] as [number, number, number], giro: a, tam: [1.05, 1.05 + ruido(i) * 0.4, 0.8] as [number, number, number] };
      }));
      const ascuas = malla(Array.from({ length: 34 }, (_, i) => { const a = i * 0.185; return bola(0.05 + ruido(i) * 0.05, i % 2 ? 0x4a2418 : LLAMA.naranja, { p: [Math.sin(a) * (1.86 + ruido(i, 3) * 0.14), 0.04, Math.cos(a) * (1.86 + ruido(i, 3) * 0.14)], r: [i, 0, i] }, 0); }), luz());
      g.add(llamas, ascuas);
      let prendido = false;
      return {
        objeto: g,
        nacer() { prendido = false; },
        animar(z, avance, _dt, c) {
          const k = z.radio / 2;
          const t = avance * z.total;
          g.scale.set(k, 1, k);
          if (z.fase === 'aviso') llamas.scale.y = 0.08 + avance * 0.14; // solo brasas: aún no daña
          else {
            if (!prendido) { prendido = true; c.onda(z.pos, LLAMA.ambar, z.radio * 1.15, 0.35); }
            llamas.scale.y = Math.max(0.01, (0.2 + 0.8 * rebote(t / 0.25)) * Math.min(1, (z.total - t) / 0.35));
          }
          const a = Math.random() * PI * 2;
          brasa(c, z.pos.x + Math.sin(a) * z.radio * 0.96, 0.4, z.pos.z + Math.cos(a) * z.radio * 0.96);
        },
      };
    },
  },

  'fuego-fatuo': {
    formas: ['cilindro'],
    estructura(_tipo, equipo, ajeno) {
      // la copia es el mismo mago, con su equipo, su animación y, online, el tinte con que se ve al rival
      const mago = crearMago(equipo, undefined, ajeno ? TINTE_RIVAL.neutro : undefined);
      const g = new THREE.Group();
      g.add(mago.grupo);
      const antes = new THREE.Vector3();
      return {
        objeto: g,
        nacer(e, c) {
          antes.set(e.pos.x, e.pos.y, e.pos.z);
          c.particulas.emitir(e.pos.x, 0.9, e.pos.z, { n: 16, color: LLAMA.claro, color2: LLAMA.naranja, rapidez: 3, vida: 0.4, tam: 0.07, peso: -1, radio: 0.4 });
        },
        animar(e, dt, c) {
          const v = dt > 0 ? Math.min(6, Math.hypot(e.pos.x - antes.x, e.pos.z - antes.z) / dt) : 0;
          antes.set(e.pos.x, e.pos.y, e.pos.z);
          mago.animar(dt, { ...QUIETO, adelante: v });
          if (Math.random() < 0.35) brasa(c, e.pos.x, 0.15, e.pos.z, 0.3);
        },
      };
    },
    rota({ pos }, c) {
      estallidoFuego({ pos: { x: pos.x, y: pos.y + 0.9, z: pos.z }, dir: { x: 0, y: 0, z: 0 } }, c, 1.2);
    },
  },

  'marca-de-combustion': {
    copias: 2,
    proyectil() {
      const g = new THREE.Group();
      const sello = malla([
        pieza(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 6), 0x5a1410, { r: [PI / 2, 0, 0] }), rombo(0.13, LLAMA.ambar, { e: [0.8, 1.15, 0.5], p: [0, 0, 0.03] }), rombo(0.07, LLAMA.claro, { e: [0.8, 1.15, 0.8], p: [0, 0, 0.05] }),
        ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * PI * 2; return cono(0.045, 0.17, 3, LLAMA.rojo, { p: [Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0], r: [0, 0, a - PI / 2] }); }),
      ], luz());
      const orbita = malla([aro(0.31, 0.018, LLAMA.naranja), ...[0, 1, 2].map((i) => rombo(0.045, LLAMA.claro, { p: [Math.cos(i * 2.1) * 0.31, Math.sin(i * 2.1) * 0.31, 0] }))], luz());
      const cola = malla([tubo([[0, 0, 0, 0.13], [0, -0.35, 0, 0.09], [0, -0.95, 0, 0.004]], 5, LLAMA.rojo, { r: [PI / 2, 0, 0], p: [0, 0, -0.03] })], materialLlama());
      g.add(sello, orbita, cola);
      return {
        objeto: g,
        animar(e, edad, _dt, c) {
          sello.rotation.z = edad * 6;
          orbita.rotation.set(Math.sin(edad * 9) * 0.6, Math.cos(edad * 9) * 0.6, -edad * 9);
          brasa(c, e.pos.x, e.pos.y, e.pos.z, 0.06);
        },
      };
    },
    impacto(s, c) {
      estallidoFuego(s, c, 0.8);
      c.aro(s.pos, LLAMA.rojo, 1.2, 0.5);
    },
  },

  'lluvia-de-ascuas': {
    zona() {
      const SALPICA = hechizoPorId('lluvia-de-ascuas')!.fijos.radioGolpe;
      const g = new THREE.Group();
      const nube = new THREE.Group();
      const meteoros = Array.from({ length: 5 }, (_, i) => {
        const m = malla([bola(0.24, 0x5a2a1c, { vario: 0.2 }, 0), bola(0.2, LLAMA.ambar, { p: [0, -0.09, 0] }, 0), tubo([[0, 0, 0, 0.23], [0, 0.5, 0, 0.13], [0, 1.4, 0, 0.004]], 6, LLAMA.naranja)], luz());
        nube.add(m);
        return m;
      });
      const fuera = malla([aro(0.97, 0.03, LLAMA.naranja, { r: [PI / 2, 0, 0] })], luz());
      const dentro = malla([aro(1, 0.04, LLAMA.ambar, { r: [PI / 2, 0, 0] })], luz());
      nube.add(fuera, dentro);
      g.add(nube);
      return {
        objeto: g,
        animar(z, avance, _dt, c) {
          // se juntan arriba y se desploman en el último tramo
          const cae = Math.max(0, (avance - 0.72) / 0.28);
          nube.position.y = 7 - cae * cae * 6.4;
          nube.rotation.y = avance * 5;
          // las de alrededor, donde golpean: su salpicadura llega justo al borde del aviso
          const k = Math.max(0, z.radio - SALPICA);
          fuera.scale.set(z.radio, 1, z.radio);
          dentro.scale.set(k, 1, k);
          fuera.visible = cae === 0;
          dentro.visible = cae === 0 && k > 0;
          meteoros.forEach((m, i) => {
            const t = rebote((avance - i * 0.09) / 0.25);
            const a = i * PI / 2;
            m.position.set(i ? Math.sin(a) * k : 0, 0, i ? Math.cos(a) * k : 0);
            m.scale.set(t * 0.72, t, t * 0.72);
          });
          const a = Math.random() * PI * 2;
          const r = Math.sqrt(Math.random()) * z.radio;
          c.particulas.emitir(z.pos.x + Math.sin(a) * r, nube.position.y - 0.4, z.pos.z + Math.cos(a) * r, { n: 1, color: LLAMA.claro, color2: LLAMA.naranja, rapidez: 1, vida: 0.7, tam: 0.06, estira: 2, peso: 7 });
        },
      };
    },
    impacto({ pos }, c) {
      const s = { pos: { x: pos.x, y: pos.y + 0.2, z: pos.z }, dir: { x: 0, y: -1, z: 0 } };
      estallidoFuego(s, c, 1.05);
      c.onda(pos, LLAMA.ambar, 1, 0.4);
      c.particulas.emitir(pos.x, pos.y + 0.2, pos.z, { n: 5, forma: 'roca', color: 0x4a2418, color2: LLAMA.naranja, rapidez: 4, vida: 0.9, tam: 0.09, peso: 14, dir: { x: 0, y: 1, z: 0 }, abre: 0.9 });
    },
  },

  'carrera-de-ascuas': {
    suelo: { color: LLAMA.naranja, relleno: 0.3 },
    zona() {
      const PASO = 0.26;
      const llamas = matas(lengua(), materialHoguera(), Array.from({ length: 32 }, (_, i) => ({
        p: [(i % 2 ? 0.24 : -0.24) + (ruido(i) - 0.5) * 0.16, 0, (i + 0.5) * PASO] as [number, number, number], giro: ruido(i, 2) * 3, tam: [1, 0.45 + ruido(i, 5) * 0.45, 1] as [number, number, number],
      })));
      const g = new THREE.Group();
      g.add(llamas);
      return {
        objeto: g,
        animar(z, avance, _dt, c) {
          llamas.count = Math.max(0, Math.min(32, Math.floor(z.largo / PASO)));
          llamas.scale.set(z.ancho, Math.max(0.01, Math.min(1, (1 - avance) * 5)), 1);
          const l = Math.random() * z.largo;
          brasa(c, z.pos.x + Math.sin(z.yaw) * l, 0.3, z.pos.z + Math.cos(z.yaw) * l, z.ancho * 0.4);
        },
      };
    },
    lanzar({ pos, dir }, c) { impulsoFuego(pos, dir, c); },
    estela(pos, dir, _dt, c) { chorroFuego(pos, dir, c, 0.7); },
  },

  'retroceso-igneo': {
    lanzar({ pos, dir }, c) {
      // la explosión queda delante: es lo que lo empuja hacia atrás
      const p = { x: pos.x + dir.x * 0.5, y: 0.45, z: pos.z + dir.z * 0.5 };
      estallidoFuego({ pos: p, dir: { x: -dir.x, y: 0, z: -dir.z } }, c, 1.35);
      c.onda({ x: p.x, y: 0, z: p.z }, LLAMA.ambar, 1.8, 0.4);
    },
    estela(pos, dir, _dt, c) { chorroFuego(pos, dir, c, 0.25); },
  },

  'rafaga-de-fuego': {
    copias: 6,
    proyectil() {
      const g = new THREE.Group();
      const nucleo = malla([
        tubo([[0, 0.02, 0, 0.2], [0, -0.16, 0, 0.19], [0, -0.42, 0, 0.11], [0, -0.85, 0, 0.004]], 7, LLAMA.rojo, { r: [PI / 2, 0, 0] }),
        tubo([[0, 0.1, 0, 0.185], [0, -0.04, 0, 0.215], [0, -0.3, 0, 0.004]], 7, LLAMA.naranja, { r: [PI / 2, 0, 0] }),
        ...[0, 1, 2, 3].map((i) => cono(0.075, 0.5, 4, LLAMA.naranja, { p: [Math.cos(i * PI / 2 + 0.4) * 0.12, Math.sin(i * PI / 2 + 0.4) * 0.12, -0.33], r: [-PI / 2, 0, 0] })),
      ], materialLlama());
      const corazon = malla([bola(0.185, LLAMA.ambar, { p: [0, 0, 0.08], e: [1, 1, 1.1] }), bola(0.135, LLAMA.claro, { p: [0, 0, 0.17], e: [1.05, 1.05, 1] })], luz());
      g.add(nucleo, corazon);
      return {
        objeto: g,
        animar(e, edad, _dt, c) {
          nucleo.rotation.z = edad * 7;
          corazon.scale.setScalar(1 + Math.sin(edad * 38) * 0.09);
          c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, color: LLAMA.ambar, color2: LLAMA.rojo, rapidez: 0.8, vida: 0.34, tam: 0.085, peso: -1.5, radio: 0.08 });
        },
      };
    },
    lanzar({ pos, dir }, c) {
      c.estrella(pos, LLAMA.ambar, 0.5, 0.13);
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 9, color: LLAMA.claro, color2: LLAMA.naranja, rapidez: 5, vida: 0.26, tam: 0.07, estira: 2, peso: 0, dir, abre: 0.7 });
    },
    impacto: (s, c) => estallidoFuego(s, c),
  },

  'lanza-solar': {
    cine: 0.72,
    copias: 2,
    proyectil() {
      const g = new THREE.Group();
      const GRANATE = 0x7a1c0e; // el asta oscura es lo que la recorta sobre la arena
      const lanza = malla([
        pieza(new THREE.CylinderGeometry(0.055, 0.045, 1.5, 6), GRANATE, { p: [0, 0, -0.35], r: [PI / 2, 0, 0] }),
        ...[-0.95, -0.45, 0.05].map((z) => aro(0.062, 0.024, 0xffc83c, { p: [0, 0, z] })),
        rombo(0.1, 0xffc83c, { p: [0, 0, -1.12], e: [0.7, 0.7, 1.3] }),
        // hoja ancha: filo granate y corazón casi blanco
        rombo(1, GRANATE, { p: [0, 0, 0.78], e: [0.2, 0.07, 0.46] }), rombo(1, 0xfffbe6, { p: [0, 0, 0.8], e: [0.135, 0.1, 0.36] }),
        // el sol de la guarda, pequeño para no tapar el asta
        pieza(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 10), 0xffc83c, { p: [0, 0, 0.36], r: [PI / 2, 0, 0] }),
        ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * PI * 2; return pieza(new THREE.ConeGeometry(0.05, 0.13, 3), LLAMA.naranja, { p: [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.36], r: [0, 0, a - PI / 2] }); }),
      ], luz());
      // vuela con la punta alta, como una jabalina: quien la lanza ve el asta entera y no solo su culata.
      // Va en la geometría para que el tope de tamaño la cuente
      lanza.geometry.rotateX(-0.4).scale(0.96, 0.96, 0.96);
      const estela = malla([0, PI / 2].map((giro) => superficie(1, 5, (u, v) => { const w = (u - 0.5) * 0.17 * (1 - v) ** 0.6; return [Math.cos(giro) * w, Math.sin(giro) * w, -0.1 - v * 3.4]; }, LLAMA.naranja)), velo2(LLAMA.naranja, 0.6));
      g.add(lanza, estela);
      return {
        objeto: g,
        animar(e, edad, _dt, c) {
          lanza.rotation.x = -0.5 * Math.max(0, 1 - edad / 0.22) ** 2; // sale más alzada y se endereza
          estela.scale.z = Math.min(1, edad * 7);
          c.particulas.emitir(e.pos.x - e.vel.x * 0.05, e.pos.y - e.vel.y * 0.05, e.pos.z - e.vel.z * 0.05, { n: 1, color: LLAMA.claro, color2: LLAMA.naranja, rapidez: 1.2, vida: 0.35, tam: 0.06, peso: 1, radio: 0.08 });
        },
      };
    },
    lanzar({ pos, dir }, c) {
      c.estrella(pos, 0xfff2b8, 0.55, 0.12);
      c.puerta(pos, dir, LLAMA.ambar, 0.95, 0.32);
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 12, color: LLAMA.claro, color2: LLAMA.naranja, rapidez: 8, vida: 0.25, tam: 0.07, estira: 3, peso: 0, dir, abre: 0.9 });
    },
    impacto(s, c) {
      estallidoFuego(s, c, 1.75);
      c.estrella(s.pos, 0xfffbe6, 1.1, 0.3);
      c.aro(s.pos, LLAMA.claro, 2.3, 0.42);
      if (s.pos.y < 2) c.onda({ x: s.pos.x, y: 0, z: s.pos.z }, LLAMA.ambar, 2.1, 0.5);
      // rayos del sol: pocas esquirlas muy largas
      c.particulas.emitir(s.pos.x, s.pos.y, s.pos.z, { n: 14, color: 0xfff2b8, color2: LLAMA.ambar, rapidez: 13, vida: 0.32, tam: 0.12, estira: 6, peso: 0, roce: 5 });
    },
  },
};

function velo2(color: number, opacidad: number) {
  return ondulante(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, side: THREE.DoubleSide, depthWrite: false }), `
    transformed.xy *= 1.0 + 0.16 * sin(uReloj * 30.0 + position.z * 6.0);
  `, 'estela-luz');
}

function impulsoFuego(pos: { x: number; y: number; z: number }, dir: { x: number; z: number }, c: Contexto) {
  c.puerta({ x: pos.x, y: 0.9, z: pos.z }, { x: dir.x, y: 0, z: dir.z }, LLAMA.ambar, 0.8, 0.22);
  c.onda({ x: pos.x, y: 0, z: pos.z }, LLAMA.naranja, 1.3, 0.35);
  c.particulas.emitir(pos.x, 0.3, pos.z, { n: 18, color: LLAMA.claro, color2: LLAMA.rojo, rapidez: 7, vida: 0.4, tam: 0.085, estira: 2.5, peso: 3, dir: { x: -dir.x, y: 0.35, z: -dir.z }, abre: 0.6 });
}

function chorroFuego(pos: { x: number; y: number; z: number }, dir: { x: number; z: number }, c: Contexto, alto: number) {
  const atras = { x: -dir.x, y: 0.1, z: -dir.z };
  c.particulas.emitir(pos.x, pos.y + alto, pos.z, { n: 3, color: LLAMA.claro, color2: LLAMA.naranja, rapidez: 4, vida: 0.32, tam: 0.085, estira: 4, peso: -1, dir: atras, abre: 0.15, radio: 0.4 });
  c.particulas.emitir(pos.x, pos.y + 0.2, pos.z, { n: 1, forma: 'nube', color: LLAMA.naranja, color2: LLAMA.ambar, rapidez: 1, vida: 0.32, tam: 0.17, peso: -2, radio: 0.2 });
}
