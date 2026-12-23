import * as THREE from 'three';
import { acercarAngulo, bloque, Muelle, bola, caja, cono, materialPlano, pieza, rombo, superficie, tubo, type Terna } from '../comun';
import { PI, luz, malla, matas, rebote, ruido, semiCono, velo, vigia, type Contexto, type Efectos, type Suceso } from './base';

export const ROCA = { oscura: 0x6b4a2e, media: 0x94683d, clara: 0xb98a55, luz: 0xd6ab73, polvo: 0xdcb585, grieta: 0x2e1c12 };

export function rotura({ pos, dir }: Suceso, c: Contexto, k = 1) {
  c.estrella(pos, 0xffe2b0, 0.55 * k, 0.12);
  c.particulas.emitir(pos.x, pos.y, pos.z, { n: Math.round(9 * k), forma: 'roca', color: ROCA.media, color2: ROCA.luz, rapidez: 5 * k, vida: 1.1, tam: 0.12 * k, peso: 15, dir: { x: -dir.x * 0.5, y: 0.8, z: -dir.z * 0.5 }, abre: 1 });
  c.particulas.emitir(pos.x, pos.y, pos.z, { n: 9, forma: 'nube', color: ROCA.polvo, color2: 0xf0d8b0, rapidez: 2.6, vida: 0.6, tam: 0.15 * k, peso: -0.6, roce: 3, radio: 0.15 });
  if (pos.y < 0.9) c.onda({ x: pos.x, y: 0, z: pos.z }, ROCA.luz, 0.95 * k, 0.32);
  c.marca(pos, 0x5a3a20, 0.6 * k);
}

/** Pilar de roca irregular: planta casi rectangular, aristas rotas y remate inclinado. */
export function monolito(an: number, al: number, fo: number, semilla: number, p: Terna = [0, 0, 0]): THREE.BufferGeometry {
  const lados = 8;
  const filas = 6;
  const g = superficie(lados, filas + 1, (u, v) => {
    const k = Math.round(u * lados) % lados;
    const f = Math.round(v * (filas + 1));
    const a = (k / lados) * PI * 2 + PI / 8;
    const rx = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.55;
    const rz = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.55;
    const tapa = f > filas; // última fila: cierra por arriba
    const h = Math.min(1, f / filas);
    const merma = tapa ? 0.12 : 1 - h * 0.1 - (f % 2) * 0.035;
    const mella = 1 - ruido(semilla * 31 + k, f) * 0.13;
    const pico = f >= filas ? (ruido(semilla, k) - 0.5) * 0.24 + (tapa ? 0.07 : 0) : (ruido(semilla + k, f * 3) - 0.5) * 0.12 * (f ? 1 : 0);
    return [rx * an * 0.5 * merma * mella, h * al + pico, rz * fo * 0.5 * merma * mella];
  }, ROCA.clara, { p, vario: 0.1 });
  // vetas horizontales y base húmeda
  const pos = g.attributes.position;
  const color = g.attributes.color as THREE.BufferAttribute;
  const c = new THREE.Color();
  const tonos = [ROCA.media, ROCA.clara, ROCA.clara, ROCA.luz, ROCA.clara, ROCA.media];
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3 - p[1];
    c.setHex(tonos[Math.floor(Math.max(0, y) * 2.3 + semilla * 1.7) % tonos.length]).multiplyScalar((0.72 + Math.min(1, y / al) * 0.36) * (0.93 + ruido(i, semilla) * 0.14));
    for (let k = 0; k < 3; k++) color.setXYZ(i + k, c.r, c.g, c.b);
  }
  return g;
}

/** Grieta en zigzag que cruza la pared de lado a lado, visible por las dos caras. */
function grieta(puntos: [number, number][], grueso: number, fondo: number): THREE.BufferGeometry[] {
  const piezas: THREE.BufferGeometry[] = [];
  for (let i = 0; i < puntos.length - 1; i++) {
    const [x0, y0] = puntos[i];
    const [x1, y1] = puntos[i + 1];
    const w = grueso * (1 - (i / puntos.length) * 0.6);
    piezas.push(caja(w, Math.hypot(x1 - x0, y1 - y0) + w * 0.6, fondo, ROCA.grieta, { p: [(x0 + x1) / 2, (y0 + y1) / 2, 0], r: [0, 0, -Math.atan2(x1 - x0, y1 - y0)] }));
  }
  return piezas;
}

const MURO = { ancho: 3, alto: 3, fondo: 0.5 };

const polvo = (c: Contexto, x: number, y: number, z: number, n: number, tam = 0.24, radio = 0.3, rapidez = 2) =>
  c.particulas.emitir(x, y, z, { n, forma: 'nube', color: ROCA.polvo, color2: 0xf0d8b0, rapidez, vida: 0.7, tam, peso: -0.5, roce: 2.5, radio });
const cantos = (c: Contexto, x: number, y: number, z: number, n: number, rapidez: number, tam = 0.1, radio = 0.2) =>
  c.particulas.emitir(x, y, z, { n, forma: 'roca', color: ROCA.media, color2: ROCA.luz, rapidez, vida: 1, tam, peso: 15, radio, dir: { x: 0, y: 1, z: 0 }, abre: 0.8 });
const derrumbe = (alto: number, radio: number) => ({ pos }: Suceso, c: Contexto) => {
  for (let i = 0; i < 3; i++) { cantos(c, pos.x, pos.y + 0.4 + (i * alto) / 3, pos.z, 12, 4.4, 0.2, radio); polvo(c, pos.x, pos.y + 0.3 + (i * alto) / 3, pos.z, 6, 0.28, radio); }
  c.onda(pos, ROCA.luz, radio * 2, 0.5);
  c.marca(pos, 0x5a3a20, radio, 4);
};
/** Púa de roca de 1 m, inclinada hacia +Z. */
const pua = () => tubo([[0, -0.15, 0, 0.27], [0.02, 0.25, 0.03, 0.22], [-0.01, 0.62, 0.1, 0.12], [0, 1, 0.2, 0.004]], 5, ROCA.clara, { vario: 0.2 });

const OJO = 0xffc44a;

/** Medidas de fábrica de la escalera; el alto real se ajusta escalando. */
const ESCALERA = { ancho: 1.6, largo: 3.5, alto: 2.5, n: 5 };
const HUELLA = ESCALERA.largo / ESCALERA.n;
const TABICA = ESCALERA.alto / ESCALERA.n;
const LOSA = 0.15;

/** Un peldaño completo, con su trozo de lateral: núcleo rehundido, marco escalonado y losa gastada. */
function peldano(i: number): THREE.BufferGeometry[] {
  const p: THREE.BufferGeometry[] = [];
  const z0 = i * HUELLA;
  const z1 = z0 + HUELLA;
  const h = (i + 1) * TABICA;
  const antes = i * TABICA;
  const ultimo = i === ESCALERA.n - 1;
  const tramo = (x0: number, x1: number, y0: number, y1: number, a: number, b: number, color: number, vario = 0) =>
    caja(x1 - x0, y1 - y0, b - a, color, { p: [(x0 + x1) / 2, (y0 + y1) / 2, (a + b) / 2], vario });
  // núcleo: el fondo de los paneles tallados
  p.push(tramo(-0.77, 0.77, 0, h - LOSA + 0.01, z0 + 0.05, ultimo ? z1 - 0.04 : z1 + 0.05, i % 2 ? 0xa87a49 : ROCA.media));
  // contrahuella más oscura: separa los peldaños vistos desde atrás
  p.push(tramo(-0.74, 0.74, antes - 0.02, h - LOSA + 0.01, z0 + 0.03, z0 + 0.07, 0x7c5534));
  for (const s of [-1, 1]) {
    const lado = (y0: number, y1: number, a: number, b: number, color: number) => tramo(s > 0 ? 0.74 : -0.8, s > 0 ? 0.8 : -0.74, y0, y1, a, b, color);
    p.push(lado(0, 0.16, z0 + (i ? 0 : 0.02), z1, ROCA.oscura)); // zócalo
    p.push(lado(h - LOSA - 0.12, h - LOSA + 0.01, z0 + 0.02, z1 + (ultimo ? 0 : 0.02), ROCA.clara)); // marco: bajo la losa
    p.push(lado(i ? antes - LOSA - 0.12 : 0.16, h - LOSA - 0.12, z0 + 0.02, z0 + 0.15, ROCA.clara)); // marco: canto del peldaño
    if (ultimo) p.push(lado(0.16, h - LOSA - 0.12, z1 - 0.15, z1, ROCA.clara));
  }
  if (ultimo) {
    // cara alta, la que ve el rival: el mismo marco y el rombo de Tierra
    p.push(tramo(-0.74, 0.74, 0, 0.16, z1 - 0.06, z1, ROCA.oscura), tramo(-0.74, 0.74, h - LOSA - 0.12, h - LOSA + 0.01, z1 - 0.06, z1, ROCA.clara));
    p.push(rombo(1, ROCA.clara, { p: [0, 1.22, z1 - 0.045], e: [0.42, 0.66, 0.04] }));
  }
  // mitad del rombo lateral que toca a cada uno de los dos últimos peldaños
  if (i >= ESCALERA.n - 2) for (const s of [-1, 1]) p.push(...medioRombo(s, i === ESCALERA.n - 2 ? -1 : 1));
  // losa: canto delantero mellado, distinto en cada peldaño
  const an = ESCALERA.ancho / 2;
  const fin = ultimo ? z1 : z1 + 0.02;
  const canto = Array.from({ length: 13 }, (_, k) => {
    const u = k / 12;
    const mella = ruido(k * 3 + i * 17, 11) > 0.72 ? 0.025 + ruido(k, i) * 0.035 : ruido(k, i + 5) * 0.012;
    return new THREE.Vector2(-an + u * an * 2, -(z0 + mella));
  });
  canto[0].x += 0.035; canto[12].x -= 0.035;
  const d = new THREE.Shape([...canto, new THREE.Vector2(an, -(z0 + 0.06)), new THREE.Vector2(an, -fin), new THREE.Vector2(-an, -fin), new THREE.Vector2(-an, -(z0 + 0.06))]);
  p.push(pieza(new THREE.ExtrudeGeometry(d, { depth: LOSA - 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.014, bevelOffset: -0.014, bevelSegments: 1 }), ROCA.luz, { p: [0, h - LOSA + 0.02, 0], r: [-PI / 2, 0, 0] }));
  // huella gastada por el centro y un surco a cada lado
  p.push(superficie(6, 2, (u, v) => {
    const borde = (0.4 + ruido(Math.round(v * 2) * 5 + i, u < 0.5 ? 1 : 2) * 0.09) * (v === 0 ? 1.08 : 1);
    return [(u - 0.5) * 2 * borde, h + 0.005, z0 + 0.075 + v * (HUELLA - 0.1)];
  }, 0xe9c893));
  for (const s of [-1, 1]) p.push(tramo(s * 0.655 - 0.013, s * 0.655 + 0.013, h - 0.01, h + 0.004, z0 + 0.08, z1 + (ultimo ? -0.07 : 0.02), ROCA.media));
  return p;
}

const ROMBO_LATERAL = { z: 4 * HUELLA, y: 0.86, ancho: 0.34, alto: 0.44 };
/** Media punta de diamante en el lateral `s`, hacia delante o hacia atrás (`hacia`). */
function medioRombo(s: number, hacia: number): THREE.BufferGeometry[] {
  const { z, y, ancho, alto } = ROMBO_LATERAL;
  const c: Terna = [s * 0.798, y, z];
  const punta: Terna = [s * 0.765, y, z + hacia * ancho];
  const cara = (e: number) => superficie(1, 1, (u, v) => (v === 0 ? c : u === 0 ? punta : [s * 0.765, y + e * alto, z] as Terna), ROCA.clara, { vario: 0.08 });
  return [cara(1), cara(-1)];
}

/** Luz de Tierra: greca escalonada en los costados, flechas de subida en las contrahuellas y el emblema trasero. */
function grecaEscalera(): THREE.BufferGeometry[] {
  const p: THREE.BufferGeometry[] = [];
  const G = 0.05;
  for (const s of [-1, 1]) {
    const linea = (z0: number, y0: number, z1: number, y1: number) =>
      p.push(caja(0.02, Math.abs(y1 - y0) + G, Math.abs(z1 - z0) + G, OJO, { p: [s * 0.768, (y0 + y1) / 2, (z0 + z1) / 2] }));
    const x = (i: number) => i * HUELLA + 0.3;
    const y = (i: number) => (i + 1) * TABICA - 0.42;
    const fin = ESCALERA.largo - 0.3;
    linea(x(1), 0.3, x(1), y(1));
    for (let i = 1; i < 5; i++) {
      linea(x(i) + G, y(i), i < 4 ? x(i + 1) - G : fin - G, y(i));
      if (i < 4) linea(x(i + 1), y(i), x(i + 1), y(i + 1));
    }
    linea(fin, y(4), fin, 0.3);
    linea(x(1) + G, 0.3, fin - G, 0.3);
    p.push(rombo(1, 0xffe9b0, { p: [s * 0.785, ROMBO_LATERAL.y, ROMBO_LATERAL.z], e: [0.018, 0.13, 0.1] }));
  }
  for (let i = 0; i < 5; i++) {
    const y = i * TABICA + 0.13;
    for (const s of [-1, 1]) p.push(caja(0.2, 0.045, 0.02, OJO, { p: [s * 0.075, y + 0.03, i * HUELLA + 0.027], r: [0, 0, -s * 0.72] }));
  }
  const z = ESCALERA.largo - 0.035;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.push(caja(0.045, 0.94, 0.02, OJO, { p: [sx * 0.265, 1.22 + sy * 0.415, z], r: [0, 0, sx * sy * 0.566] }));
  p.push(rombo(1, 0xffe9b0, { p: [0, 1.22, ESCALERA.largo - 0.012], e: [0.12, 0.19, 0.012] }));
  return p;
}

/** Dos fases de daño: rajas en costados y peldaños, y después una red ancha con trozos caídos. */
function grietasEscalera(): THREE.BufferGeometry[][] {
  const costado = (puntos: [number, number][], grueso: number) => [-1, 1].flatMap((s) => grieta(puntos, grueso, 0.045).map((g) => g.rotateY(-PI / 2).translate(s * 0.782, 0, 0)));
  // raja que baja por la losa y la contrahuella del peldaño, la que ve quien sube
  const peldano = (i: number, x: number, grueso: number) => {
    const z0 = i * HUELLA;
    const h = (i + 1) * TABICA;
    const giro = i % 2 ? 1 : -1;
    const plano = [0, 1, 2].map((k) => {
      const a = [x + giro * (k % 2 ? 0.09 : 0) + k * 0.05 * giro, z0 + 0.02 + k * 0.21];
      const b = [x + giro * (k % 2 ? 0 : 0.09) + (k + 1) * 0.05 * giro, z0 + 0.02 + (k + 1) * 0.21];
      return caja(grueso * (1 - k * 0.2), 0.008, Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.02, ROCA.grieta, { p: [(a[0] + b[0]) / 2, h + 0.003, (a[1] + b[1]) / 2], r: [0, Math.atan2(b[0] - a[0], b[1] - a[1]), 0] });
    });
    return [...plano, caja(grueso * 1.2, LOSA, 0.02, ROCA.grieta, { p: [x, h - LOSA / 2, z0 + 0.012] }), caja(grueso, TABICA - LOSA, 0.02, ROCA.grieta, { p: [x - giro * 0.03, h - LOSA - (TABICA - LOSA) / 2, z0 + 0.024], r: [0, 0, giro * 0.16] })];
  };
  return [
    [...costado([[3.2, 2.2], [2.95, 1.75], [3.1, 1.3], [2.8, 0.7]], 0.05), ...peldano(1, 0.3, 0.04), ...peldano(3, -0.35, 0.045)],
    [...costado([[2.95, 1.75], [2.4, 1.45], [2.2, 0.8], [2.45, 0.2]], 0.075), ...costado([[2.2, 0.8], [1.6, 0.7], [1.35, 0.15]], 0.07), ...costado([[0.9, 0.8], [1.0, 0.45], [0.8, 0.1]], 0.05),
      ...peldano(0, -0.3, 0.06), ...peldano(2, 0.12, 0.07), ...peldano(4, 0.38, 0.07), ...peldano(3, 0.25, 0.05)],
  ];
}
export const tierra: Efectos = {
  'golem-de-piedra': {
    cine: 0.42,
    formas: ['cilindro'],
    copias: 4,
    proyectil() {
      const g = new THREE.Group();
      const m = malla([bola(0.19, ROCA.media, { e: [1, 0.85, 1.1], vario: 0.2 }, 0), rombo(0.06, OJO, { p: [0.1, 0.09, 0.1] }), rombo(0.05, OJO, { p: [-0.12, -0.06, 0.08] })], materialPlano(), true);
      g.add(m);
      return { objeto: g, animar(e, edad, _dt, c) { m.rotation.set(edad * 11, edad * 6, 0); if (Math.random() < 0.6) polvo(c, e.pos.x, e.pos.y, e.pos.z, 1, 0.1, 0.05, 0.4); } };
    },
    impacto: (s, c) => rotura(s, c, 0.75),
    estructura() {
      const g = new THREE.Group();
      const cuerpo = new THREE.Group(); // gira suave hacia su objetivo
      const mat = materialPlano();
      const brillo = luz();
      const piernas = [-1, 1].map((l) => { const m = malla([monolito(0.36, 0.52, 0.4, 40 + l), bola(0.2, ROCA.oscura, { p: [0, 0.06, 0.08], e: [1.05, 0.5, 1.3] }, 0)], mat, true); m.position.x = l * 0.25; return m; });
      const torso = new THREE.Group();
      torso.position.y = 0.46;
      torso.add(malla([monolito(0.98, 0.86, 0.68, 7), bola(0.34, ROCA.media, { p: [-0.5, 0.74, 0], e: [1, 0.85, 1] }, 0), bola(0.34, ROCA.media, { p: [0.5, 0.74, 0], e: [1, 0.85, 1] }, 0), bola(0.15, 0x5f9a4a, { p: [-0.48, 1.0, 0.02], e: [1.5, 0.5, 1.4] }, 0), bola(0.1, 0x5f9a4a, { p: [0.3, 0.84, -0.26], e: [1.5, 0.6, 1.2] }, 0)], mat, true),
        malla([rombo(0.13, OJO, { p: [0, 0.45, 0.33], e: [0.8, 1.2, 0.5] }), ...[-1, 1].map((l) => rombo(0.05, OJO, { p: [l * 0.2, 0.28, 0.33], e: [0.6, 1.3, 0.5] }))], brillo));
      const cabeza = new THREE.Group();
      cabeza.position.set(0, 0.92, 0.1);
      cabeza.add(malla([monolito(0.5, 0.42, 0.46, 21), bola(0.12, ROCA.oscura, { p: [0, 0.27, 0.19], e: [2, 0.5, 0.8] }, 0)], mat, true), malla([-1, 1].map((l) => rombo(0.06, OJO, { p: [l * 0.12, 0.18, 0.235], e: [1.2, 0.7, 0.5] })), brillo));
      torso.add(cabeza);
      const brazos = [-1, 1].map((l) => {
        const b = new THREE.Group();
        b.position.set(l * 0.62, 0.74, 0);
        b.add(malla([monolito(0.27, 0.46, 0.28, 50 + l, [0, -0.5, 0]), bola(0.23, ROCA.clara, { p: [0, -0.62, 0.03], e: [1, 1.05, 1.05], vario: 0.15 }, 0)], mat, true));
        torso.add(b);
        return b;
      });
      cuerpo.add(...piernas, torso);
      g.add(cuerpo);
      // grietas en dos tandas, a los lados del sello del pecho
      const rajas = [
        malla(grieta([[-0.2, 0.84], [-0.34, 0.62], [-0.2, 0.42], [-0.32, 0.12]], 0.06, 0.71), mat),
        malla([...grieta([[0.3, 0.8], [0.2, 0.62], [0.36, 0.42], [0.2, 0.2], [0.26, 0.04]], 0.06, 0.71), ...grieta([[-0.2, 0.42], [-0.02, 0.2], [0.2, 0.2]], 0.045, 0.71)], mat),
        malla([...grieta([[-0.3, 0.5], [-0.2, 0.32], [-0.28, 0.14]], 0.05, 0.42), ...grieta([[0.2, 0.5], [0.3, 0.3], [0.22, 0.12]], 0.05, 0.42)], mat),
        malla(grieta([[0.04, -0.02], [-0.06, -0.2], [0.05, -0.42]], 0.05, 0.31), mat),
      ];
      torso.add(rajas[0], rajas[1]);
      cuerpo.add(rajas[2]);
      brazos[0].add(rajas[3]);
      const v = vigia();
      const golpe = new Muelle(380, 12);
      let giro = 0;
      let tira = 0;
      return {
        objeto: g,
        nacer(e, c) {
          v.nacer(e.pe); golpe.a(0); giro = e.yaw; tira = 0;
          c.onda(e.pos, ROCA.luz, 1.7, 0.45);
          for (let i = 0; i < 6; i++) { polvo(c, e.pos.x + Math.sin(i) * 0.6, 0.15, e.pos.z + Math.cos(i) * 0.6, 2, 0.26); cantos(c, e.pos.x + Math.sin(i) * 0.6, 0.3, e.pos.z + Math.cos(i) * 0.6, 2, 4.5); }
        },
        actua() { tira = 1; },
        animar(e, dt, c) {
          const f = e.forma.tipo === 'cilindro' ? e.forma : { radio: 0.6, alto: 2 };
          if (v.golpe(e.pe)) { golpe.v += 2.4; cantos(c, e.pos.x, e.pos.y + 1.2, e.pos.z, 4, 3, 0.1, 0.4); }
          golpe.paso(0, dt);
          giro = acercarAngulo(giro, e.yaw, Math.min(1, dt * 8));
          cuerpo.rotation.y = giro - e.yaw;
          g.scale.set(f.radio / 0.6, f.alto / 2, f.radio / 0.6);
          const sube = rebote(e.edad / 0.45);
          cuerpo.position.y = -2.1 * (1 - sube);
          tira = Math.max(0, tira - dt * 1.8);
          // la piedra sale al empezar: brazo abajo de golpe y vuelta lenta
          const g1 = tira > 0.8 ? (1 - tira) / 0.2 : tira / 0.8;
          const dano = 1 - Math.max(0, e.pe) / e.peMax;
          rajas.forEach((r, i) => { r.visible = dano > (i ? 0.65 : 0.35); });
          const respira = Math.sin(e.edad * 2.2);
          torso.rotation.set(golpe.x * -1.2 + g1 * 0.35 + dano * 0.16, g1 * -0.3, dano * 0.1);
          torso.position.y = 0.46 + respira * 0.018 - g1 * 0.05;
          cabeza.rotation.set(-g1 * 0.25, Math.sin(e.edad * 0.9) * 0.18 * (1 - g1), 0);
          brazos[1].rotation.x = tira > 0 ? -2.7 + g1 * 1.6 : -0.12 + respira * 0.05;
          if (tira > 0 && tira < 0.8) brazos[1].rotation.x = -0.12 - g1 * 0.98;
          brazos[0].rotation.x = g1 * 0.6 - 0.12 - respira * 0.05;
          brazos.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * 0.14; });
          brillo.color.setScalar(0.72 + 0.28 * Math.max(g1, 0.5 + 0.5 * Math.sin(e.edad * 3)) - dano * 0.25);
        },
      };
    },
    rota: derrumbe(1.8, 0.55),
  },

  'penasco-rodante': {
    copias: 2,
    exacto: true,
    proyectil() {
      const g = new THREE.Group();
      // radio 0,4 como el inicial; el gestor lo agranda según rueda
      const m = malla([bola(0.4, ROCA.clara, { vario: 0.2 }, 1), ...Array.from({ length: 11 }, (_, i) => { const y = 1 - (i + 0.5) * (2 / 11); const a = i * 2.4; const r = Math.sqrt(1 - y * y); return bola(0.12 + ruido(i) * 0.06, i % 3 ? ROCA.media : ROCA.oscura, { p: [Math.cos(a) * r * 0.33, y * 0.33, Math.sin(a) * r * 0.33], r: [i, i, i], vario: 0.1 }, 0); })], materialPlano(), true);
      g.add(m);
      let marcado = 0;
      return {
        objeto: g,
        nacer() { m.rotation.x = 0; marcado = 0; },
        animar(e, _edad, dt, c) {
          const v = Math.hypot(e.vel.x, e.vel.z);
          m.rotation.x += (v / Math.max(0.2, e.radio)) * dt;
          marcado += v * dt;
          const y = e.pos.y - e.radio;
          const s = e.radio / 0.4;
          if (marcado > 1.1) { marcado = 0; c.marca({ x: e.pos.x, y: Math.max(0, y), z: e.pos.z }, 0x8a5a30, e.radio * 0.9, 1.6); }
          polvo(c, e.pos.x - (e.vel.x / v) * e.radio * 0.7, y + 0.12, e.pos.z - (e.vel.z / v) * e.radio * 0.7, 1, 0.12 * s, 0.2 * s, 1.2);
          if (Math.random() < 0.4) cantos(c, e.pos.x, y + 0.1, e.pos.z, 1, 2 + s, 0.04 * s, e.radio * 0.6);
        },
      };
    },
    lanzar({ pos }, c) { c.onda({ x: pos.x, y: 0, z: pos.z }, ROCA.luz, 1.1, 0.35); },
    impacto({ pos, dir }, c) {
      rotura({ pos, dir }, c, 1.6);
      cantos(c, pos.x, pos.y, pos.z, 16, 5.5, 0.2, 0.5);
      polvo(c, pos.x, pos.y, pos.z, 10, 0.3, 0.6, 3);
      c.onda({ x: pos.x, y: 0, z: pos.z }, ROCA.luz, 1.9, 0.45);
    },
    agota(s, c) { this.impacto!(s, c); },
  },

  'escalera-de-piedra': {
    formas: ['escalera'],
    estructura() {
      const E = ESCALERA;
      const g = new THREE.Group();
      const mat = materialPlano();
      const brillo = luz();
      const modulos = Array.from({ length: E.n }, (_, i) => { const m = malla(peldano(i), mat, true); g.add(m); return m; });
      const talla = malla(grecaEscalera(), brillo);
      const suelo = malla(Array.from({ length: 14 }, (_, i) => {
        // tierra rajada alrededor: plana, nada con lo que parezca que se choca
        const l = i % 2 ? 1 : -1;
        const largo = 0.22 + ruido(i, 3) * 0.3;
        return superficie(1, 3, (u, v) => [l * (E.ancho / 2 - 0.05 + v * largo), 0.012, 0.15 + (i / 13) * 3.2 + Math.sin(v * 5 + i) * 0.06 + (u - 0.5) * 0.11 * (1 - v)], ROCA.grieta);
      }), mat);
      const grietas = grietasEscalera().map((p) => { const m = malla(p, mat); g.add(m); return m; });
      g.add(talla, suelo);
      const v = vigia();
      const golpe = new Muelle(420, 13);
      const PASO = 0.05;
      const SUBE = 0.15;
      let asentados = 0;
      return {
        objeto: g,
        nacer(e) { v.nacer(e.pe); golpe.a(0); asentados = 0; },
        animar(e, dt, c) {
          const f = e.forma.tipo === 'escalera' ? e.forma : { ancho: E.ancho, largo: E.largo, alto: E.alto };
          const sx = Math.sin(e.yaw);
          const cz = Math.cos(e.yaw);
          const en = (l: number, lado: number) => [e.pos.x + sx * l + cz * lado, e.pos.z + cz * l - sx * lado] as const;
          if (v.golpe(e.pe)) {
            golpe.v += 1.1;
            const [x, z] = en(1.9, 0);
            polvo(c, x, e.pos.y + 1.2, z, 5, 0.18, 0.8);
            cantos(c, x, e.pos.y + 1.4, z, 4, 3, 0.09, 0.8);
          }
          golpe.paso(0, dt);
          g.scale.set(f.ancho / E.ancho, f.alto / E.alto, f.largo / E.largo);
          const dano = 1 - Math.max(0, e.pe) / e.peMax;
          const vencida = dano > 0.7 ? 1 : 0;
          modulos.forEach((m, i) => {
            const t = Math.min(1, Math.max(0, (e.edad - i * PASO) / SUBE));
            // sube frenando y encaja con un golpe seco
            m.position.y = -((i + 1) / E.n) * E.alto * (1 - t) ** 2;
            // vencida, las hiladas quedan descolocadas; las losas siguen a su altura
            m.position.x = golpe.x * (i % 2 ? 1 : -1) + vencida * [0.012, -0.02, 0.016, -0.014, 0.02][i];
          });
          // cada peldaño que encaja levanta polvo y chispas a sus dos lados
          while (asentados < E.n && e.edad >= asentados * PASO + SUBE * 0.7) {
            const l = (asentados + 0.5) * (f.largo / E.n);
            for (const lado of [-0.8, 0.8]) {
              const [x, z] = en(l, lado);
              polvo(c, x, e.pos.y + 0.12, z, 3, 0.2, 0.2);
              cantos(c, x, e.pos.y + 0.15, z, 2, 3.4, 0.08, 0.2);
              c.particulas.emitir(x, e.pos.y + 0.2 + asentados * 0.3, z, { n: 3, color: 0xffe9b0, color2: OJO, rapidez: 2.6, vida: 0.4, tam: 0.05, estira: 2, peso: 3, radio: 0.15 });
            }
            asentados++;
          }
          // la talla se enciende al encajar el último peldaño y queda como un rescoldo; se apaga al vencerse
          const t = e.edad - (E.n - 1) * PASO - SUBE;
          talla.visible = t > 0;
          talla.position.x = golpe.x * 0.5;
          const llama = Math.exp(-Math.max(0, t) * 2.2);
          const ascua = vencida ? 0.16 + 0.1 * Math.max(0, Math.sin(e.edad * 23) * Math.sin(e.edad * 7)) : 0.62 + 0.08 * Math.sin(e.edad * 2.4) - dano * 0.25;
          brillo.color.setScalar(ascua + (1 - ascua) * llama);
          grietas.forEach((m, i) => { m.visible = t > 0 && dano > [0.35, 0.7][i]; m.position.x = golpe.x; });
          suelo.scale.set(Math.min(1, 0.5 + e.edad * 3), 1, 1);
        },
      };
    },
    rota({ pos, dir }, c) {
      // se desploma desde abajo: cada peldaño suelta losas claras y cascote oscuro a su altura
      for (let i = 0; i < 5; i++) {
        const l = (i + 0.5) * 0.7;
        const x = pos.x + dir.x * l;
        const z = pos.z + dir.z * l;
        const h = (i + 1) * 0.5;
        c.particulas.emitir(x, pos.y + h * 0.9, z, { n: 5, forma: 'roca', color: ROCA.luz, color2: ROCA.clara, rapidez: 2.4, vida: 1.2, tam: 0.24, peso: 13, radio: 0.55, dir: { x: 0, y: 1, z: 0 }, abre: 0.9 });
        cantos(c, x, pos.y + h * 0.45, z, 3 + i, 3.2, 0.17, 0.6);
        polvo(c, x, pos.y + h * 0.4, z, 3, 0.28, 0.6);
        c.particulas.emitir(x, pos.y + h * 0.6, z, { n: 3, color: 0xffe9b0, color2: OJO, rapidez: 3, vida: 0.5, tam: 0.06, estira: 1.5, peso: 2, radio: 0.6 });
        if (i % 2 === 0) c.marca({ x, y: pos.y, z }, 0x5a3a20, 0.75, 3);
      }
      c.onda({ x: pos.x + dir.x * 1.75, y: 0, z: pos.z + dir.z * 1.75 }, ROCA.luz, 2.3, 0.5);
    },
  },

  'cupula-de-terra': {
    formas: ['cilindro'],
    estructura() {
      const g = new THREE.Group();
      const mat = materialPlano();
      const n = 9;
      // los gajos entre la cámara y el mago se vuelven translúcidos: el jugador se ve y puede apuntar
      const fantasma = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.26 });
      const w = new THREE.Vector3();
      const rajas: THREE.Mesh[] = [];
      // gajos que se cierran sobre el mago; quedan rendijas para ver fuera
      const gajos = Array.from({ length: n }, (_, i) => {
        const eje = new THREE.Group();
        eje.rotation.y = (i / n) * PI * 2 + 0.2;
        const alto = 1.75 + ruido(i) * 0.2;
        const pieza = malla([monolito(0.8, alto, 0.3, i + 3), monolito(0.56, 0.95, 0.24, i + 20).rotateX(-0.95).translate(0, alto - 0.14, -0.02)], i ? mat : fantasma, true); // el primero, para precompilarlo
        pieza.position.z = 1.25;
        if (i % 2 === 0) { const r = malla(grieta([[-0.12 + ruido(i) * 0.2, alto - 0.1], [0.12, alto * 0.7], [-0.1, alto * 0.42], [0.14, 0.12]], 0.07, 0.37), mat); r.visible = false; pieza.add(r); rajas.push(r); }
        eje.add(pieza);
        g.add(eje);
        return pieza;
      });
      const pie = malla(Array.from({ length: 20 }, (_, i) => { const a = i * 0.314; const r = 0.09 + ruido(i) * 0.1; return bola(r, i % 2 ? ROCA.media : ROCA.clara, { p: [Math.sin(a) * 1.5, r * 0.3, Math.cos(a) * 1.5], r: [i, i, 0] }, 0); }), mat, true);
      g.add(pie);
      const golpe = new Muelle(420, 13);
      const v = vigia();
      return {
        objeto: g,
        nacer(e, c) { v.nacer(e.pe); golpe.a(0); for (let i = 0; i < 7; i++) { const a = i * 0.9; polvo(c, e.pos.x + Math.sin(a) * 1.4, 0.15, e.pos.z + Math.cos(a) * 1.4, 2, 0.28); cantos(c, e.pos.x + Math.sin(a) * 1.4, 0.2, e.pos.z + Math.cos(a) * 1.4, 2, 4); } },
        animar(e, dt, c) {
          const f = e.forma.tipo === 'cilindro' ? e.forma : { radio: 1.4, alto: 2.4 };
          if (v.golpe(e.pe)) { golpe.v += 1.1; polvo(c, e.pos.x, 1.6, e.pos.z, 5, 0.2, 1.2); }
          golpe.paso(0, dt);
          const dano = 1 - Math.max(0, e.pe) / e.peMax;
          g.scale.set(f.radio / 1.4, f.alto / 2.4, f.radio / 1.4);
          gajos.forEach((m, i) => {
            m.getWorldPosition(w);
            const cx = c.camara.position.x - e.pos.x;
            const cz = c.camara.position.z - e.pos.z;
            const lejos = Math.hypot(cx, cz) || 1;
            const haciaCamara = ((w.x - e.pos.x) * cx + (w.z - e.pos.z) * cz) / lejos;
            m.material = haciaCamara > 0.35 && lejos < 6 ? fantasma : mat;
            const t = rebote((e.edad - (i % 3) * 0.05) / 0.28);
            m.position.y = -2.7 * (1 - t) - (i % 4 === 1 ? dano * 0.5 : 0);
            m.position.z = 1.25 + golpe.x * 2 * (i % 2 ? 1 : 0.6);
            m.rotation.x = (1 - t) * 0.4 + (i % 2 ? 1 : -1) * dano * 0.07;
          });
          // las grietas no se pintan en los gajos translúcidos, que taparían la vista
          rajas.forEach((r, i) => { r.visible = dano > (i % 2 ? 0.7 : 0.4) && (r.parent as THREE.Mesh).material === mat; });
          pie.scale.setScalar(Math.min(1, e.edad * 6));
        },
      };
    },
    rota: derrumbe(2.4, 1.3),
  },

  'pilar-ascendente': {
    formas: ['cilindro'],
    estructura() {
      const g = new THREE.Group();
      const mat = materialPlano();
      const fuste = malla([monolito(1.75, 2.42, 1.75, 11), ...[0, 1, 2, 3, 4].map((i) => monolito(0.62, 1.1 + ruido(i) * 0.9, 0.5, 30 + i, [Math.sin(i * 1.26) * 0.72, 0, Math.cos(i * 1.26) * 0.72])),
        tubo([[0, 2.26, 0, 0.86], [0, 2.44, 0, 0.92], [0, 2.5, 0, 0.84], [0, 2.5, 0, 0.001]], 9, ROCA.luz, { vario: 0.08 })], mat, true);
      const pie = malla(Array.from({ length: 14 }, (_, i) => { const a = i * 0.45; const r = 0.1 + ruido(i) * 0.12; return bola(r, i % 2 ? ROCA.media : ROCA.clara, { p: [Math.sin(a) * 1.02, r * 0.3, Math.cos(a) * 1.02], r: [i, i, 0] }, 0); }), mat, true);
      g.add(fuste, pie);
      // avisan de que se va a romper bajo los pies
      const cruzadas = (puntos: [number, number][], grueso: number) => [...grieta(puntos, grueso, 1.66), ...grieta(puntos, grueso, 1.66).map((p) => p.rotateY(PI / 2))];
      const grietas = [
        cruzadas([[-0.3, 2.2], [-0.05, 1.8], [-0.32, 1.35], [-0.1, 0.95]], 0.06),
        [...cruzadas([[-0.1, 0.95], [0.15, 0.6], [-0.05, 0.15]], 0.075), ...cruzadas([[-0.05, 1.8], [0.35, 1.55], [0.2, 1.15], [0.5, 0.8]], 0.07)],
      ].map((piezas) => { const m = malla(piezas, mat); fuste.add(m); return m; });
      const v = vigia();
      const golpe = new Muelle(420, 13);
      return {
        objeto: g,
        nacer(e, c) { v.nacer(e.pe); golpe.a(0); c.onda(e.pos, ROCA.luz, 2, 0.45); for (let i = 0; i < 6; i++) { polvo(c, e.pos.x + Math.sin(i) * 0.9, 0.15, e.pos.z + Math.cos(i) * 0.9, 3, 0.3); cantos(c, e.pos.x + Math.sin(i) * 0.9, 0.3, e.pos.z + Math.cos(i) * 0.9, 3, 5); } },
        animar(e, dt, c) {
          const f = e.forma.tipo === 'cilindro' ? e.forma : { radio: 0.9, alto: 2.5 };
          if (v.golpe(e.pe)) { golpe.v += 0.7; polvo(c, e.pos.x, e.pos.y + 1.2, e.pos.z, 5, 0.2, 0.9); }
          golpe.paso(0, dt);
          g.scale.set(f.radio / 0.9, f.alto / 2.5, f.radio / 0.9);
          fuste.position.y = -2.6 * (1 - Math.min(1, e.edad / 0.12)) ; // el mago ya está arriba: sube deprisa y sin pasarse
          fuste.rotation.z = golpe.x * 0.9;
          const dano = 1 - Math.max(0, e.pe) / e.peMax;
          grietas.forEach((m, i) => { m.visible = e.edad > 0.2 && dano > [0.35, 0.7][i]; });
          pie.scale.setScalar(Math.min(1, e.edad * 8));
        },
      };
    },
    rota: derrumbe(2.5, 0.9),
  },

  'armado-de-arcilla': {
    lanzar({ pos }, c) {
      c.onda({ x: pos.x, y: 0, z: pos.z }, ROCA.luz, 1.4, 0.4);
      // la arcilla sube del suelo y se le pega
      c.particulas.emitir(pos.x, 0.2, pos.z, { n: 16, forma: 'roca', color: 0xb5673c, color2: 0xd58a56, rapidez: 4.5, vida: 0.5, tam: 0.1, peso: 3, radio: 0.7, dir: { x: 0, y: 1, z: 0 }, abre: 0.25 });
      polvo(c, pos.x, 0.2, pos.z, 6, 0.2);
    },
    impacto({ pos }, c) { c.estrella(pos, 0xffd9b0, 0.5, 0.14); c.particulas.emitir(pos.x, pos.y, pos.z, { n: 9, forma: 'roca', color: 0xb5673c, color2: 0xd58a56, rapidez: 3.6, vida: 0.8, tam: 0.09, peso: 13 }); },
  },

  'fractura-sismica': {
    suelo: { color: ROCA.media, relleno: 0.3 },
    zona() {
      const g = new THREE.Group();
      const PASO = 0.34;
      const n = 72; // hasta 24 m
      const puas = matas(pua(), materialPlano(), Array.from({ length: n }, (_, i) => ({
        p: [(ruido(i, 1) - 0.5) * 1.55, 0, (i + 0.6) * PASO] as [number, number, number], giro: (ruido(i, 2) - 0.5) * 1.3, tam: [0.9 + ruido(i, 3) * 0.5, 0.75 + ruido(i, 4) * 0.75, 0.9 + ruido(i, 5) * 0.4] as [number, number, number],
      })), true);
      const tajos: THREE.BufferGeometry[] = [];
      const TRAMO = 1.45;
      const paso = TRAMO / 2;
      for (let i = 0; i < 2; i++) {
        const x0 = i % 2 ? 0.28 : -0.24;
        const x1 = i % 2 ? -0.24 : 0.28;
        tajos.push(caja(0.13 + ruido(i) * 0.09, 0.02, Math.hypot(x1 - x0, paso) + 0.08, ROCA.grieta, { p: [(x0 + x1) / 2, 0.055, (i + 0.5) * paso], r: [0, Math.atan2(x1 - x0, paso), 0] }));
        if (i % 2) tajos.push(caja(0.07, 0.02, 0.7, ROCA.grieta, { p: [x0 + 0.13, 0.055, (i + 0.36) * paso], r: [0, 0.45, 0] }), caja(0.07, 0.02, 0.6, ROCA.grieta, { p: [x1 - 0.12, 0.055, (i + 1.3) * paso], r: [0, -0.45, 0] }));
      }
      const surco = matas(malla(tajos, luz()).geometry, luz(), Array.from({ length: 17 }, (_, i) => ({ p: [0, 0, i * TRAMO] as [number, number, number] })));
      g.add(puas, surco);
      let ultima = 0;
      return {
        objeto: g,
        nacer() { ultima = 0; },
        animar(z, avance, _dt, c) {
          const activa = z.fase === 'activa';
          const sx = z.ancho / 2;
          surco.scale.x = sx;
          surco.count = Math.min(17, Math.ceil((z.largo / TRAMO) * (activa ? 1 : avance) - 0.4));
          puas.visible = activa;
          const s = Math.sin(z.yaw);
          const k = Math.cos(z.yaw);
          if (!activa) {
            // la grieta avanza y la tierra tiembla: aviso claro
            if (Math.random() < 0.5) polvo(c, z.pos.x + s * z.largo * avance, 0.1, z.pos.z + k * z.largo * avance, 1, 0.13, 0.3, 1);
            return;
          }
          puas.count = Math.min(n, Math.floor((Math.min(1, avance * 3) * z.largo) / PASO));
          puas.scale.set(sx, Math.max(0.01, Math.min(1, (1 - avance) * 3.5)), 1);
          while (ultima < puas.count) { const l = (ultima + 0.6) * PASO; if (ultima % 4 === 0) { cantos(c, z.pos.x + s * l, 0.3, z.pos.z + k * l, 3, 5.5, 0.12, 0.6); polvo(c, z.pos.x + s * l, 0.3, z.pos.z + k * l, 2, 0.24, 0.6); } ultima++; }
        },
      };
    },
  },

  'derrumbe-dirigido': {
    suelo: { color: ROCA.media, relleno: 0.3 },
    zona() {
      const g = new THREE.Group();
      const rocas = Array.from({ length: 9 }, (_, i) => {
        const m = malla([bola(0.32 + ruido(i) * 0.2, i % 3 ? ROCA.clara : ROCA.luz, { e: [1.15, 0.9, 1], vario: 0.15 }, 0)], materialPlano(), true);
        g.add(m);
        return m;
      });
      return {
        objeto: g,
        animar(z, avance, dt, c) {
          const activa = z.fase === 'activa';
          const s = Math.sin(z.yaw);
          const k = Math.cos(z.yaw);
          rocas.forEach((m, i) => {
            m.visible = activa;
            const a = ((i + 0.5) / 9 - 0.5) * 1.9 * semiCono(z); // dentro del cono
            const t = Math.min(1, avance * 1.5 + ruido(i, 4) * 0.12);
            const r = z.radio * (0.2 + t * (0.45 + ruido(i, 2) * 0.32));
            m.position.set(Math.sin(a) * r, 0.25 + (1 - t) * (1.1 + ruido(i, 6)) + Math.abs(Math.sin(t * PI * 2)) * 0.25 * (1 - t), Math.cos(a) * r);
            m.rotation.x += dt * 9 * (1 - avance);
            m.scale.setScalar(Math.max(0.01, Math.min(1, (1 - avance) * 4)));
          });
          if (!activa) { if (Math.random() < 0.6) cantos(c, z.pos.x + s * 0.3, 2, z.pos.z + k * 0.3, 1, 1.2, 0.07, 0.9); return; }
          const a = z.yaw + (Math.random() - 0.5);
          const r = z.radio * avance;
          polvo(c, z.pos.x + Math.sin(a) * r, 0.2, z.pos.z + Math.cos(a) * r, 2, 0.28);
          cantos(c, z.pos.x + Math.sin(a) * r, 0.3, z.pos.z + Math.cos(a) * r, 1, 3.5, 0.11);
        },
      };
    },
  },

  'metralla-de-guijarros': {
    cine: 0.8,
    copias: 6,
    proyectil() {
      const g = new THREE.Group();
      // racimo de lascas oscuras de punta: contrastan con la arena y con el polvo claro que dejan
      const lasca = (r: number, x: number, y: number, z: number, i: number) => [rombo(r, i % 2 ? 0x5a3d28 : ROCA.oscura, { p: [x, y, z], r: [0, 0, i * 1.3], e: [0.95, 0.7, 1.9], vario: 0.25 }), rombo(r * 0.55, ROCA.luz, { p: [x, y + r * 0.35, z + r * 0.25], r: [0, 0, i * 1.3], e: [0.9, 0.7, 2] })];
      const m = malla([...lasca(0.17, 0, 0, 0.08, 0), ...lasca(0.1, 0.2, 0.08, -0.18, 1), ...lasca(0.09, -0.17, 0.1, -0.24, 2), ...lasca(0.08, -0.03, -0.18, -0.3, 3)], materialPlano(), true);
      const estela = malla([[0, 0, 0.32], [0.2, 0.08, 0.16], [-0.17, 0.1, 0.14]].flatMap(([x, y, w]) => [0, PI / 2].map((giro) => superficie(1, 3, (u, v) => { const l = (u - 0.5) * w * (1 - v); return [x + Math.cos(giro) * l, y + Math.sin(giro) * l, -0.1 - v * 1.15]; }, 0xf3d9ac))), velo(0xf3d9ac, 0.5));
      g.add(m, estela);
      return { objeto: g, animar(e, edad, _dt, c) { m.rotation.z = edad * 9; estela.rotation.z = edad * 9; estela.scale.z = Math.min(1, edad * 9); if (Math.random() < 0.55) polvo(c, e.pos.x, e.pos.y, e.pos.z, 1, 0.08, 0.05, 0.4); } };
    },
    impacto: (s, c) => rotura(s, c, 0.62),
  },

  'estaca-de-roca': {
    copias: 4,
    proyectil() {
      const g = new THREE.Group();
      const estaca = malla([
        tubo([[0, 0.82, 0, 0.005], [0.01, 0.45, 0, 0.1], [0, 0.08, 0.01, 0.175], [0.015, -0.26, 0, 0.2], [0, -0.48, 0, 0.13], [0, -0.56, 0, 0.01]], 6, ROCA.clara, { r: [PI / 2, 0, 0], vario: 0.22 }),
        tubo([[0, 0.02, 0, 0.19], [0, -0.08, 0, 0.2]], 6, ROCA.oscura, { r: [PI / 2, 0, 0] }),
        ...[0, 1, 2].map((i) => cono(0.07, 0.34, 4, ROCA.media, { p: [Math.cos(i * 2.1) * 0.17, Math.sin(i * 2.1) * 0.17, -0.28], r: [PI / 2 - Math.sin(i * 2.1) * 0.4, Math.cos(i * 2.1) * 0.4, 0], vario: 0.15 })),
      ], materialPlano(), true);
      const orbitan = malla([0, 1, 2, 3].map((i) => bola(0.05 + (i % 2) * 0.03, i % 2 ? ROCA.luz : ROCA.media, { p: [Math.cos(i * 1.57) * 0.34, Math.sin(i * 1.57) * 0.34, -0.3 - (i % 2) * 0.22], r: [i, i, 0] }, 0)), materialPlano());
      g.add(estaca, orbitan);
      return {
        objeto: g,
        animar(e, edad, _dt, c) {
          estaca.rotation.z = edad * 11;
          orbitan.rotation.z = -edad * 7;
          if (Math.random() < 0.7) c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, forma: 'nube', color: ROCA.polvo, rapidez: 0.5, vida: 0.4, tam: 0.12, peso: -0.3, radio: 0.08 });
          if (Math.random() < 0.3) c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, forma: 'roca', color: ROCA.media, rapidez: 0.8, vida: 0.6, tam: 0.045, peso: 12 });
        },
      };
    },
    lanzar({ pos, dir }, c) {
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 6, forma: 'nube', color: ROCA.polvo, rapidez: 2.4, vida: 0.4, tam: 0.16, peso: 0, roce: 3, dir, abre: 0.8 });
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 5, forma: 'roca', color: ROCA.media, color2: ROCA.luz, rapidez: 3, vida: 0.6, tam: 0.06, peso: 12, dir, abre: 1 });
    },
    impacto: (s, c) => rotura(s, c, 1.1),
  },

  'muro-de-terra': {
    copias: 2,
    formas: ['caja'],
    estructura() {
      const g = new THREE.Group();
      const mat = materialPlano();
      const { ancho, alto, fondo } = MURO;
      // cinco monolitos que brotan uno tras otro desde el centro
      const n = 5;
      const alturas = [0.9, 1, 0.95, 1.02, 0.88];
      const columnas = alturas.map((h, i) => {
        const x = ((i + 0.5) / n - 0.5) * ancho;
        const m = malla([monolito(ancho / n + 0.16, alto * h + 0.4, fondo * 1.12, i + 1, [0, -0.4, (i % 2 ? 1 : -1) * 0.03])], mat, true);
        m.position.x = x;
        m.rotation.z = (ruido(i, 8) - 0.5) * 0.05;
        g.add(m);
        return m;
      });
      // cascotes pegados que se desprenden con el daño
      const cascotes = Array.from({ length: 10 }, (_, i) => {
        const lado = i % 2 ? 1 : -1;
        const m = malla([bola(0.17 + ruido(i) * 0.1, i % 3 ? ROCA.clara : ROCA.luz, { e: [1.15, 0.85, 0.7], r: [i, i * 2, 0], vario: 0.12 }, 0)], mat, true);
        m.position.set((ruido(i, 1) - 0.5) * ancho * 0.9, 0.35 + ruido(i, 2) * alto * 0.8, lado * fondo * 0.46);
        g.add(m);
        return m;
      });
      const pie = malla(Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * PI * 2;
        const r = 0.1 + ruido(i, 6) * 0.13;
        return bola(r, i % 2 ? ROCA.media : ROCA.clara, { p: [Math.cos(a) * (ancho / 2 + 0.05), r * 0.35, Math.sin(a) * (fondo / 2 + 0.14)], r: [i, i, i], vario: 0.12 }, 0);
      }), mat, true);
      g.add(pie);
      const f = fondo * 1.2;
      const grietas = [
        [...grieta([[-0.55, 2.95], [-0.32, 2.45], [-0.6, 2.05], [-0.36, 1.6]], 0.06, f), ...grieta([[1.05, 0.1], [0.82, 0.55], [1.02, 0.95]], 0.055, f)],
        [...grieta([[-0.36, 1.6], [-0.08, 1.2], [-0.34, 0.75], [-0.12, 0.2]], 0.075, f), ...grieta([[-0.32, 2.45], [0.12, 2.2], [0.42, 2.36]], 0.05, f), ...grieta([[1.02, 0.95], [0.7, 1.4], [0.95, 1.95]], 0.055, f)],
        [...grieta([[0.95, 1.95], [0.62, 2.35], [0.8, 2.85]], 0.08, f), ...grieta([[-0.08, 1.2], [0.4, 1.05], [0.7, 1.4]], 0.07, f), ...grieta([[-0.6, 2.05], [-1.05, 1.75], [-1.3, 1.9]], 0.07, f), ...grieta([[-0.34, 0.75], [-0.85, 0.55], [-1.2, 0.8], [-1.42, 0.6]], 0.075, f)],
      ].map((piezas) => { const m = malla(piezas, mat); g.add(m); return m; });
      const golpe = new Muelle(420, 13);
      let antes = 0;
      let sueltos = 0;
      return {
        objeto: g,
        nacer(e, c) {
          antes = e.pe;
          sueltos = 0;
          golpe.a(0);
          for (const m of cascotes) m.visible = true;
          const s = Math.sin(e.yaw);
          const k = Math.cos(e.yaw);
          for (let i = -2; i <= 2; i++) {
            const x = e.pos.x + k * i * 0.62;
            const z = e.pos.z - s * i * 0.62;
            c.particulas.emitir(x, 0.15, z, { n: 3, forma: 'nube', color: ROCA.polvo, color2: 0xf0d8b0, rapidez: 2.4, vida: 0.8, tam: 0.34, peso: -0.5, roce: 2.5, radio: 0.3 });
            c.particulas.emitir(x, 0.2, z, { n: 4, forma: 'roca', color: ROCA.media, color2: ROCA.luz, rapidez: 4.5, vida: 0.9, tam: 0.11, peso: 14, dir: { x: 0, y: 1, z: 0 }, abre: 0.8 });
          }
          c.onda(e.pos, ROCA.luz, 2.2, 0.45);
        },
        animar(e, dt, c) {
          const forma = e.forma.tipo === 'caja' ? e.forma : MURO;
          g.scale.set(forma.ancho / ancho, forma.alto / alto, forma.fondo / fondo);
          const dano = 1 - Math.max(0, e.pe) / e.peMax;
          // un golpe es una bajada mayor que el desgaste normal
          const pierde = antes - e.pe;
          antes = e.pe;
          if (pierde > 2) {
            golpe.v += Math.min(1.6, 0.5 + pierde * 0.03);
            c.particulas.emitir(e.pos.x, e.pos.y + 1.4, e.pos.z, { n: 6, forma: 'nube', color: ROCA.polvo, rapidez: 1.4, vida: 0.6, tam: 0.22, peso: 1, radio: 1 });
          }
          golpe.paso(0, dt);
          columnas.forEach((m, i) => {
            const t = (e.edad - Math.abs(i - 2) * 0.045) / 0.24;
            m.position.y = -alto * 1.1 * (1 - rebote(t));
            m.position.z = golpe.x * (i % 2 ? 0.5 : 0.8) * (c.reducido ? 0.3 : 1);
            m.rotation.x = golpe.x * 0.25 * (i % 2 ? -1 : 1);
          });
          const listo = e.edad > 0.3;
          grietas.forEach((m, i) => { m.visible = listo && dano > [0.2, 0.45, 0.7][i]; });
          pie.scale.setScalar(Math.min(1, e.edad * 6));
          const caen = listo ? Math.floor(dano * 11) : 0;
          cascotes.forEach((m, i) => {
            m.visible = i >= caen;
            m.scale.setScalar(rebote((e.edad - 0.16) / 0.2));
          });
          while (sueltos < Math.min(caen, cascotes.length)) {
            const m = cascotes[sueltos++];
            const s = Math.sin(e.yaw);
            const k = Math.cos(e.yaw);
            const lado = Math.sign(m.position.z);
            c.particulas.emitir(e.pos.x + k * m.position.x + s * m.position.z, m.position.y, e.pos.z - s * m.position.x + k * m.position.z,
              { n: 3, forma: 'roca', color: ROCA.clara, color2: ROCA.luz, rapidez: 2, vida: 1.6, tam: 0.17, peso: 14, dir: { x: s * lado, y: 0.4, z: k * lado }, abre: 0.5 });
          }
        },
      };
    },
    rota({ pos }, c) {
      for (let i = 0; i < 3; i++) {
        c.particulas.emitir(pos.x, pos.y + 0.6 + i * 0.8, pos.z, { n: 14, forma: 'roca', color: ROCA.media, color2: ROCA.luz, rapidez: 4.2, vida: 1.7, tam: 0.24, peso: 15, radio: 1.1 });
        c.particulas.emitir(pos.x, pos.y + 0.3 + i * 0.7, pos.z, { n: 8, forma: 'nube', color: ROCA.polvo, color2: 0xf0d8b0, rapidez: 2.2, vida: 1, tam: 0.29, peso: -0.3, roce: 2, radio: 1.1 });
      }
      c.onda(pos, ROCA.luz, 2.6, 0.5);
      c.marca(pos, 0x5a3a20, 1.5, 4);
    },
    impacto: (s, c) => rotura(s, c),
  },
};
