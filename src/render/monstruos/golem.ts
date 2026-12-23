// Gólem coloso: sillares y restos de columna del propio coliseo, unidos por una luz ámbar.
import * as THREE from 'three';
import { aro, bloque, cilindro, cono, pieza, rombo, type Terna } from '../comun';
import { Modelador, materialMonstruo, roca } from './modelador';

const PI = Math.PI;
const C = { oscura: 0x584f55, media: 0x7b6f70, clara: 0xa39488, marmol: 0xf0dcb8, marmolOscuro: 0xcfae80, musgo: 0x6da84a, musgoClaro: 0x8cc25a, luz: 0xffb23e, junta: 0x3a2c30 };

export interface HuesosGolem {
  raiz: THREE.Bone; cadera: THREE.Bone; torso: THREE.Bone; cabeza: THREE.Bone;
  /** [izquierda (+X), derecha (-X)] */
  brazos: { hombro: THREE.Bone; codo: THREE.Bone; mano: THREE.Bone }[];
  piernas: { muslo: THREE.Bone; rodilla: THREE.Bone; pie: THREE.Bone }[];
}

function construir() {
  const m = new Modelador();
  let semilla = 11;
  const piedra = (h: number, t: Terna, p: Terna, color: number, r: Terna = [0, 0, 0], n = 26) =>
    m.pieza(pieza(roca(t[0], t[1], t[2], semilla += 17, n), color, { p, r, vario: 0.09 }), h);
  /** Grieta encendida en zigzag que se afina hacia abajo, sobre un surco oscuro. */
  const veta = (h: number, p: Terna, largo: number, r: Terna, sitio = 0.5) => {
    const giro = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1));
    const pasos = [[0, 0.5], [0.13, 0.22], [-0.07, 0.02], [0.08, -0.24], [-0.02, -0.5]];
    for (let i = 0; i < 4; i++) {
      const [[x0, y0], [x1, y1]] = [pasos[i], pasos[i + 1]];
      const a = Math.atan2(-(x1 - x0), y1 - y0);
      const l = Math.hypot(x1 - x0, y1 - y0) * largo;
      for (const [ancho, fondo, color, luz] of [[0.15 - i * 0.022, 0.05, C.junta, 0], [0.075 - i * 0.014, 0.08, C.luz, 1]]) {
        const g = bloque(ancho, l + 0.05, fondo, color, { p: [(x0 + x1) / 2 * largo, (y0 + y1) / 2 * largo, 0], r: [0, 0, a] });
        g.applyMatrix4(giro);
        m.pieza(g, h, luz, sitio);
      }
    }
  };
  const mata = (h: number, p: Terna, t: number, r: Terna = [0, 0, 0]) => {
    m.pieza(pieza(roca(t, t * 0.28, t * 0.9, semilla += 5, 18), C.musgo, { p, r, vario: 0.16 }), h);
    for (let i = 0; i < 4; i++) m.pieza(cono(0.045, 0.2, 4, C.musgoClaro, { p: [p[0] + Math.sin(i * 2.1) * t * 0.3, p[1] + t * 0.18, p[2] + Math.cos(i * 2.1) * t * 0.28], r: [Math.cos(i * 2.1) * 0.4, 0, -Math.sin(i * 2.1) * 0.4] }), h);
  };

  const raiz = m.hueso('raiz', -1, [0, 0, 0]);
  const cadera = m.hueso('cadera', raiz, [0, 1.35, -0.1]);
  const torso = m.hueso('torso', cadera, [0, 1.7, -0.1]);
  const cabeza = m.hueso('cabeza', torso, [0, 3.1, 0.55]);

  piedra(cadera, [1.5, 0.75, 1.1], [0, 1.4, -0.1], C.oscura);
  piedra(cadera, [0.7, 0.55, 0.4], [0, 1.25, 0.42], C.media);
  // vientre estrecho y pecho enorme: triángulo invertido
  piedra(torso, [1.35, 0.8, 1.05], [0, 1.95, -0.02], C.media);
  m.pieza(pieza(roca(1.5, 1.4, 1.1, 3), C.junta, { p: [0, 2.55, 0] }), torso);
  piedra(torso, [1.2, 1.15, 0.85], [0.6, 2.68, 0.36], C.media, [0.1, 0.22, -0.12]);
  piedra(torso, [1.2, 1.15, 0.85], [-0.6, 2.68, 0.36], C.clara, [0.1, -0.22, 0.12]);
  piedra(torso, [2.3, 1.45, 1.1], [0, 2.85, -0.4], C.oscura, [0.15, 0, 0], 34);
  // el sello en el pecho: anillo dorado con núcleo encendido
  m.pieza(aro(0.36, 0.075, C.marmol, { p: [0, 2.62, 0.84], r: [-0.12, 0, 0] }), torso);
  m.pieza(rombo(0.29, C.luz, { p: [0, 2.62, 0.82], e: [0.85, 1.05, 0.5] }), torso, 1.3, 0.4);
  for (const a of [2.2, 3.9]) m.pieza(bloque(0.07, 0.34, 0.06, C.luz, { p: [Math.sin(a) * 0.62, 2.62 + Math.cos(a) * 0.55, 0.79], r: [0, 0, -a] }), torso, 0.9, 0.6);
  // columna rota clavada en la espalda
  const col = (p: Terna, r: Terna, radio: number, alto: number) => {
    const g = new THREE.Group();
    g.position.set(...p); g.rotation.set(...r); g.updateMatrix();
    const pon = (q: THREE.BufferGeometry) => { q.applyMatrix4(g.matrix); m.pieza(q, torso); };
    pon(cilindro(radio, radio * 1.08, alto, 9, C.marmol, { vario: 0.08 }));
    for (let i = 0; i < 9; i++) pon(bloque(radio * 0.2, alto * 0.96, radio * 0.14, C.marmolOscuro, { p: [Math.sin((i / 9) * PI * 2) * radio, 0, Math.cos((i / 9) * PI * 2) * radio], r: [0, (i / 9) * PI * 2, 0] }));
    pon(pieza(roca(radio * 1.9, radio * 0.9, radio * 1.9, 71), C.marmol, { p: [0, alto / 2, 0], r: [0.25, 0, 0.3], vario: 0.1 }));
  };
  col([0.62, 3.55, -0.72], [-0.5, 0, -0.38], 0.27, 1.15);
  col([-0.5, 3.35, -0.85], [-0.72, 0, 0.3], 0.22, 0.8);
  mata(torso, [0.1, 3.58, -0.45], 0.95, [-0.1, 0, 0]);

  // cabeza hundida entre los hombros: ceño pesado y mirada encendida
  piedra(cabeza, [0.78, 0.72, 0.7], [0, 3.3, 0.72], C.clara);
  m.pieza(bloque(0.88, 0.24, 0.42, C.media, { p: [0, 3.5, 0.95], r: [0.3, 0, 0], vario: 0.06 }), cabeza);
  m.pieza(bloque(0.62, 0.3, 0.4, C.media, { p: [0, 3.02, 0.92], r: [-0.15, 0, 0], vario: 0.06 }), cabeza);
  m.pieza(bloque(0.66, 0.16, 0.1, C.junta, { p: [0, 3.31, 1.05] }), cabeza);
  for (const s of [-1, 1]) {
    m.pieza(rombo(0.115, 0xffd76a, { p: [s * 0.18, 3.32, 1.1], e: [1.25, 0.62, 0.5], r: [0, 0, s * 0.22] }), cabeza, 1.7, 9);
    m.pieza(bloque(0.2, 0.44, 0.36, C.media, { p: [s * 0.4, 3.18, 0.78], r: [0, 0, s * 0.12] }), cabeza);
  }
  mata(cabeza, [0.08, 3.68, 0.66], 0.5);

  for (const s of [1, -1]) {
    const lado = s > 0;
    const hombro = m.hueso('hombro', torso, [s * 1.15, 3.05, -0.05]);
    const codo = m.hueso('codo', hombro, [s * 1.55, 2.0, 0]);
    const mano = m.hueso('mano', codo, [s * 1.52, 0.98, 0.25]);
    m.pieza(pieza(roca(0.6, 0.6, 0.6, 5), C.junta, { p: [s * 1.2, 3.0, -0.05] }), hombro);
    piedra(hombro, [1.1, 0.95, 1.15], [s * 1.42, 3.12, -0.05], lado ? C.clara : C.media, [0, 0, -s * 0.25], 32);
    piedra(hombro, [0.62, 0.85, 0.66], [s * 1.52, 2.42, -0.02], C.oscura, [0, 0, s * 0.12]);
    // hombrera: sillar tallado del coliseo en un lado, musgo en el otro
    if (lado) {
      m.pieza(bloque(0.95, 0.24, 0.95, C.marmol, { p: [1.52, 3.62, -0.05], r: [0.05, 0.2, -0.3], vario: 0.05 }), hombro);
      m.pieza(bloque(0.72, 0.2, 0.72, C.marmolOscuro, { p: [1.58, 3.8, -0.05], r: [0.05, 0.2, -0.3], vario: 0.05 }), hombro);
    } else mata(hombro, [-1.45, 3.56, -0.05], 0.85, [0, 0, 0.25]);
    // antebrazo más ancho que el brazo, y puño de sillares
    m.pieza(pieza(roca(0.5, 0.5, 0.5, 9), C.junta, { p: [s * 1.55, 1.98, 0] }), codo);
    piedra(codo, [0.95, 1.05, 0.98], [s * 1.58, 1.52, 0.1], C.media, [-0.18, 0, 0], 32);
    m.pieza(bloque(1.04, 0.2, 1.06, C.marmol, { p: [s * 1.58, 1.24, 0.16], r: [-0.18, 0, 0], vario: 0.06 }), codo);
    veta(codo, [s * 1.6, 1.6, 0.58], 0.6, [-0.22, s * 0.1, s * 0.25]);
    veta(hombro, [s * 1.45, 3.1, 0.5], 0.7, [0, s * 0.15, -s * 0.3]);
    piedra(mano, [0.92, 0.72, 0.85], [s * 1.5, 0.72, 0.3], C.oscura, [0, 0, 0], 30);
    for (let i = 0; i < 3; i++) m.pieza(bloque(0.29, 0.5, 0.34, i % 2 ? C.media : C.clara, { p: [s * 1.5 + (i - 1) * 0.31, 0.6, 0.72], r: [0.12, 0, 0], vario: 0.07 }), mano);
    m.pieza(bloque(0.28, 0.46, 0.32, C.media, { p: [s * 1.02, 0.7, 0.45], r: [0.2, 0, s * 0.3] }), mano);

    const muslo = m.hueso('muslo', cadera, [s * 0.52, 1.3, -0.1]);
    const rodilla = m.hueso('rodilla', muslo, [s * 0.64, 0.78, 0]);
    const pie = m.hueso('pie', rodilla, [s * 0.66, 0.28, -0.05]);
    piedra(muslo, [0.72, 0.75, 0.8], [s * 0.6, 1.05, -0.05], C.media, [0, 0, s * 0.15]);
    piedra(rodilla, [0.74, 0.62, 0.78], [s * 0.66, 0.55, 0], C.oscura);
    m.pieza(bloque(0.42, 0.34, 0.16, C.marmol, { p: [s * 0.66, 0.74, 0.4], r: [-0.12, 0, 0] }), rodilla);
    piedra(pie, [0.9, 0.36, 1.1], [s * 0.68, 0.18, 0.12], C.media);
    for (const d of [-1, 0, 1]) m.pieza(bloque(0.26, 0.22, 0.26, C.clara, { p: [s * 0.68 + d * 0.28, 0.12, 0.66 - Math.abs(d) * 0.06], vario: 0.08 }), pie);
  }
  return m;
}

/** Malla y huesos del gólem; la animación está en `gestoGolem.ts`. */
export function modelarGolem() {
  const { material, luz } = materialMonstruo(0xff9d2a);
  const m = construir();
  const grupo = new THREE.Group();
  const malla = m.malla(material);
  grupo.add(malla);
  const uno = (n: string) => m.huesos.find((h) => h.name === n)!;
  const par = (n: string) => m.huesos.filter((h) => h.name === n);
  const huesos: HuesosGolem = {
    raiz: uno('raiz'), cadera: uno('cadera'), torso: uno('torso'), cabeza: uno('cabeza'),
    brazos: par('hombro').map((hombro, i) => ({ hombro, codo: par('codo')[i], mano: par('mano')[i] })),
    piernas: par('muslo').map((muslo, i) => ({ muslo, rodilla: par('rodilla')[i], pie: par('pie')[i] })),
  };
  return { grupo, huesos, luz, material, malla };
}
