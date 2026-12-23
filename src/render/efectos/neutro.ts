// Básicos sin elemento: tres ataques y tres égidas. Violeta y blanco, que no usa ningún elemento.
import * as THREE from 'three';
import { Muelle, aro, fundir, rombo, suave, superficie, tubo } from '../comun';
import { PI, contorno, luz, malla, rebote, ruido, velo, type Contexto, type Efectos } from './base';
import type { EgidaId, EstadoMago, HechizoId, Vec3 } from '../../contratos';

export const ARCANO = { blanco: 0xffffff, claro: 0xe6d8ff, medio: 0xa77bff, hondo: 0x6a3fd0, apagado: 0x4b3f66 };

const chispas = (c: Contexto, pos: Vec3, n: number, rapidez: number, radio = 0) =>
  c.particulas.emitir(pos.x, pos.y, pos.z, { n, color: ARCANO.blanco, color2: ARCANO.medio, rapidez, vida: 0.35, tam: 0.065, estira: 2, peso: 2, radio });

export const neutro: Efectos = {
  'dardo-arcano': {
    copias: 4,
    proyectil() {
      const g = new THREE.Group();
      const piezas = (mas: number) => [
        rombo(0.12 + mas, ARCANO.blanco, { e: [0.8, 0.8, 3.4] }),
        ...[0, 1, 2].map((i) => rombo(0.13 + mas, i ? ARCANO.medio : ARCANO.claro, { p: [Math.cos(i * 2.094) * 0.12, Math.sin(i * 2.094) * 0.12, -0.2], e: [0.5, 0.5, 2.1] })),
      ];
      const flecha = malla(piezas(0), luz());
      flecha.add(contorno(piezas(0.055), 0x3c1c96, -0.35, 0.075, 2.4));
      g.add(flecha);
      return { objeto: g, animar(_e, edad) { flecha.rotation.z = edad * 15; flecha.scale.z = Math.min(1, 0.3 + edad * 8); } };
    },
    lanzar({ pos, dir }, c) { c.puerta(pos, dir, ARCANO.claro, 0.32, 0.14); },
    impacto({ pos }, c) { c.estrella(pos, ARCANO.blanco, 0.42, 0.12); c.aro(pos, ARCANO.medio, 0.5, 0.2); chispas(c, pos, 8, 4.5); },
  },
  // Aguja con cuatro aletas y un hilo recto detrás: el hilo la dibuja también desde quien la lanza.
  'saeta-arcana': {
    copias: 2,
    proyectil() {
      const g = new THREE.Group();
      const flecha = malla([
        rombo(0.055, ARCANO.blanco, { e: [1, 1, 9], p: [0, 0, 0.1] }),
        rombo(0.075, ARCANO.claro, { e: [1, 1, 2.6], p: [0, 0, 0.38] }),
        ...[0, 1, 2, 3].map((i) => {
          const a = PI / 4 + (i * PI) / 2;
          return superficie(1, 1, (u, v) => { const r = 0.02 + v * 0.15; return [Math.cos(a) * r, Math.sin(a) * r, -0.12 - u * 0.34 - v * 0.2]; }, i % 2 ? ARCANO.medio : ARCANO.hondo);
        }),
      ], luz());
      const hilo = malla([tubo([[0, 0, 0, 0.034], [0, -1.6, 0, 0.022], [0, -5, 0, 0.001]], 4, ARCANO.claro, { r: [PI / 2, 0, 0], p: [0, 0, -0.3] })], velo(ARCANO.claro, 0.85));
      const halo = malla([tubo([[0, 0, 0, 0.085], [0, -1.2, 0, 0.05], [0, -3.4, 0, 0.001]], 4, ARCANO.hondo, { r: [PI / 2, 0, 0], p: [0, 0, -0.3] })], velo(ARCANO.hondo, 0.5));
      g.add(flecha, hilo, halo);
      return { objeto: g, animar(_e, edad) { hilo.scale.z = halo.scale.z = Math.min(1, edad * 7); } };
    },
    lanzar({ pos, dir }, c) {
      c.puerta(pos, dir, ARCANO.medio, 0.42, 0.16);
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 5, color: ARCANO.blanco, color2: ARCANO.medio, rapidez: 5, vida: 0.16, tam: 0.05, estira: 4, peso: 0, dir, abre: 0.12 });
    },
    impacto({ pos, dir }, c) {
      c.estrella(pos, ARCANO.blanco, 0.56, 0.13);
      c.aro(pos, ARCANO.claro, 0.45, 0.14);
      c.aro(pos, ARCANO.hondo, 0.8, 0.24);
      chispas(c, pos, 10, 5);
      // sale por detrás en línea: ha entrado con fuerza
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 8, color: ARCANO.claro, color2: ARCANO.hondo, rapidez: 9, vida: 0.24, tam: 0.07, estira: 4, peso: 0, dir, abre: 0.16 });
    },
  },
  // Tres cristales rotos, cada uno con su giro; se apagan pronto porque alcanzan poco.
  'esquirlas-arcanas': {
    copias: 6,
    proyectil() {
      const g = new THREE.Group();
      const trozo = malla([
        rombo(0.12, ARCANO.medio, { e: [0.75, 1.15, 0.6], r: [0, 0, 0.4] }),
        rombo(0.085, ARCANO.claro, { p: [0.05, 0.05, 0.05], e: [0.6, 1.3, 0.7], r: [0.5, 0, -0.7] }),
        rombo(0.06, ARCANO.blanco, { p: [-0.05, -0.05, 0.05], e: [1.2, 0.6, 0.8] }),
      ], luz());
      const cola = malla([tubo([[0, 0, 0, 0.06], [0, -0.75, 0, 0.002]], 3, ARCANO.medio, { r: [PI / 2, 0, 0] })], velo(ARCANO.medio, 0.5));
      g.add(trozo, cola);
      let i = 0;
      return {
        objeto: g,
        nacer(e) { i = e.indice; trozo.rotation.set(i * 1.9, i * 2.7, i); },
        animar(_e, edad, dt) { trozo.rotation.x += dt * (9 + i * 3); trozo.rotation.z += dt * (i - 1) * 11; cola.scale.z = Math.min(1, edad * 12); },
      };
    },
    lanzar({ pos, dir }, c) {
      c.estrella(pos, ARCANO.claro, 0.24, 0.09);
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 6, color: ARCANO.claro, color2: ARCANO.medio, rapidez: 4.5, vida: 0.18, tam: 0.06, peso: 0, dir, abre: 0.5 });
    },
    // tres a la vez en el mismo sitio: cada golpe es pequeño
    impacto({ pos }, c) { c.estrella(pos, ARCANO.claro, 0.26, 0.1); chispas(c, pos, 5, 3.5); },
    agota({ pos }, c) { chispas(c, pos, 4, 1.6); },
  },
  'egida-arcana': {},
  'egida-partida': {},
  'egida-viva': {},
};

const RADIO = 0.95;
/** Trozo de cilindro delante del mago, entre dos ángulos y con el perfil que se pida. */
const placa = (a0: number, a1: number, bajo: (u: number) => number, alto: (u: number) => number, r: number, color: number, columnas = 10) =>
  superficie(columnas, 1, (u, v) => { const a = a0 + (a1 - a0) * u; return [Math.sin(a) * r, bajo(u) + (alto(u) - bajo(u)) * v, Math.cos(a) * r]; }, color);
const ribete = (a0: number, a1: number, y: (u: number) => number, color: number, grueso = 0.045) => placa(a0, a1, (u) => y(u) - grueso / 2, (u) => y(u) + grueso / 2, RADIO + 0.012, color, 14);

const PETALOS = 6;
/** Los pétalos se pierden de fuera hacia el centro y vuelven a brotar al revés. */
const TURNO = [4, 2, 0, 1, 3, 5];

/**
 * Flor de la Égida viva. El velo y los tallos cubren siempre los 120°, como el golpe que para;
 * cada pétalo es un sexto de la vida: caído queda en capullo y al curarse vuelve a crecer.
 */
function crearFlor(c: Contexto) {
  const objeto = new THREE.Group();
  const M = PI / 3;
  const suelo = (w: number) => 0.2 + 0.26 * w * w;
  const techo = (w: number) => 1.18 - 0.34 * w * w + Math.cos(w * PI * PETALOS / 2) * 0.03;
  const w = (u: number) => u * 2 - 1;
  const piel = velo(ARCANO.medio, 0.2);
  const tallo = (y: (u: number) => number, color: number, grueso: number) =>
    superficie(18, 1, (u, v) => { const a = w(u) * M; return [Math.sin(a) * RADIO, y(u) + (v - 0.5) * grueso * (1.15 - Math.abs(w(u))), Math.cos(a) * RADIO]; }, color);
  const savia = luz();
  objeto.add(
    malla([placa(-M, M, (u) => suelo(w(u)), (u) => techo(w(u)), RADIO - 0.03, ARCANO.blanco, 14)], piel),
    malla([
      tallo((u) => suelo(w(u)) + Math.sin(u * PI * 5) * 0.025, ARCANO.hondo, 0.1),
      tallo((u) => suelo(w(u)) + 0.02 - Math.sin(u * PI * 5) * 0.03, ARCANO.medio, 0.06),
      tallo((u) => techo(w(u)), ARCANO.medio, 0.035),
    ], savia),
  );
  // pétalo de 1 m de alto y ancho 1, curvado sobre el escudo
  const medio = (v: number) => 0.2 * Math.sin(PI * Math.min(1, 0.1 + v * 0.9)) ** 0.75;
  const petalo = superficie(4, 5, (u, v) => { const a = (w(u) * medio(v)) / RADIO; const r = RADIO + 0.03 + 0.07 * v * v + 0.03 * (1 - w(u) ** 2); return [Math.sin(a) * r, v, Math.cos(a) * r]; }, ARCANO.blanco);
  const borde = (s: number) => superficie(1, 5, (u, v) => { const a = (s * medio(v) * (1 - u * 0.16)) / RADIO; const r = RADIO + 0.04 + 0.07 * v * v; return [Math.sin(a) * r, v, Math.cos(a) * r]; }, ARCANO.claro);
  const nervio = superficie(1, 5, (u, v) => { const a = (w(u) * 0.014 * (1 - v)) / RADIO; const r = RADIO + 0.07 + 0.07 * v * v; return [Math.sin(a) * r, v * 0.8, Math.cos(a) * r]; }, ARCANO.claro);
  const hojas = new THREE.InstancedMesh(petalo, velo(0xffffff, 0.5), PETALOS);
  const venas = new THREE.InstancedMesh(fundir([borde(-1), borde(1), nervio]), luz(), PETALOS);
  hojas.frustumCulled = venas.frustumCulled = false;
  const corazon = malla([rombo(0.085, ARCANO.blanco, { e: [1, 1.3, 0.6] })], luz());
  corazon.position.set(0, 0.24, RADIO + 0.1);
  objeto.add(hojas, venas, corazon);
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  const tono = new THREE.Color();
  const mezcla = new THREE.Color();
  // con color desde el principio: si no, el sombreador se compilaría al ponerla
  for (const m of [hojas, venas]) for (let i = 0; i < PETALOS; i++) m.setColorAt(i, tono);
  const altura = new Float32Array(PETALOS);
  let cura = 0;
  let pulso = 0;
  let gota = 0;
  return {
    objeto,
    piel,
    nacer() { altura.fill(0); cura = 0; },
    animar(j: EstadoMago, vida: number, sube: boolean, edad: number, destello: number, dt: number) {
      cura = sube ? 1 : Math.max(0, cura - dt * 3);
      pulso += dt * (2.2 + cura * 6);
      const late = Math.sin(pulso) * (c.reducido ? 0.3 : 1);
      corazon.scale.setScalar((0.7 + vida * 0.4) * (1 + late * (0.08 + cura * 0.2)));
      for (let i = 0; i < PETALOS; i++) {
        const lleno = Math.min(1, Math.max(0, vida * PETALOS - TURNO[i]));
        altura[i] += (lleno - altura[i]) * Math.min(1, dt * 12);
        const h = suave(altura[i]);
        const x = ((i + 0.5) / PETALOS) * 2 - 1;
        const brota = lleno < 1 && lleno > 0 ? cura : 0;
        o.position.set(0, suelo(x), 0);
        o.rotation.set(0, x * M, Math.sin(edad * 1.7 + i * 1.3) * 0.012);
        o.scale.set(0.5 + h * 0.5, (0.2 + h * 0.8) * (techo(x) - suelo(x)) * (1 + late * 0.012), 1);
        o.updateMatrix();
        hojas.setMatrixAt(i, o.matrix);
        venas.setMatrixAt(i, o.matrix);
        tono.setHex(ARCANO.apagado).lerp(mezcla.setHex(ARCANO.medio), h).lerp(mezcla.setHex(ARCANO.blanco), Math.max(brota * 0.85, destello * 0.5, cura * h * (0.2 + 0.2 * Math.sin(pulso - TURNO[i])))); // onda de luz
        hojas.setColorAt(i, tono);
        tono.setHex(ARCANO.apagado).lerp(mezcla.setHex(ARCANO.blanco), Math.max(h, brota));
        venas.setColorAt(i, tono);
      }
      hojas.instanceMatrix.needsUpdate = venas.instanceMatrix.needsUpdate = true;
      hojas.instanceColor!.needsUpdate = venas.instanceColor!.needsUpdate = true;
      gota -= dt;
      if (sube && gota <= 0) { // luz que sube por el pétalo que está brotando
        gota = c.reducido ? 0.3 : 0.1;
        const i = TURNO.indexOf(Math.min(PETALOS - 1, Math.floor(vida * PETALOS)));
        const a = j.yaw + (((i + 0.5) / PETALOS) * 2 - 1) * M;
        c.particulas.emitir(j.pos.x + Math.sin(a) * 1.05, j.pos.y + 0.4, j.pos.z + Math.cos(a) * 1.05, { n: 2, color: ARCANO.blanco, color2: ARCANO.claro, rapidez: 1.3, vida: 0.5, tam: 0.055, peso: -1, radio: 0.12, dir: { x: 0, y: 1, z: 0 }, abre: 0.2 });
      }
    },
  };
}

/**
 * Escudo pegado al mago: 120° por delante y por debajo de la mira. Cada gema del borde vale 10 PE.
 * La arcana es una luna entera; la partida, dos mitades con un hueco: deja pasar la mitad.
 * La viva es una flor: su vida se cuenta en pétalos.
 */
export function crearEgida(id: EgidaId, c: Contexto) {
  const grupo = new THREE.Group();
  const partida = id === 'egida-partida';
  const M = PI / 3;
  const HUECO = 0.13;
  const flor = id === 'egida-viva' ? crearFlor(c) : null;
  const lados = flor ? [] : partida ? [-1, 1] : [0];
  const pieles: THREE.MeshBasicMaterial[] = flor ? [flor.piel] : [];
  const mitades = lados.map((s) => {
    const m = new THREE.Group();
    const a0 = s === 0 ? -M : s < 0 ? -M : HUECO;
    const a1 = s === 0 ? M : s < 0 ? -HUECO : M;
    // u → posición de -1 a 1 en el arco completo
    const w = (u: number) => (a0 + (a1 - a0) * u) / M;
    const diente = (u: number) => (partida && Math.abs(w(u)) < 0.35 ? (ruido(Math.round(u * 10), s + 3) - 0.5) * 0.16 : 0);
    const alto = (u: number) => (partida ? 1.16 - 0.2 * Math.abs(w(u)) + s * 0.06 : 1.2 - 0.38 * w(u) ** 2) + diente(u);
    const bajo = (u: number) => (partida ? 0.3 + 0.16 * Math.abs(w(u)) + s * 0.06 : 0.18 + 0.36 * w(u) ** 2) - diente(u);
    const piel = velo(partida ? 0xc9a6ff : ARCANO.medio, 0.26);
    pieles.push(piel);
    const borde = [ribete(a0, a1, alto, ARCANO.claro), ribete(a0, a1, bajo, ARCANO.medio)];
    if (partida) {
      // barras: se nota que tiene huecos
      for (const k of [0.33, 0.66]) borde.push(ribete(a0, a1, (u) => bajo(u) + (alto(u) - bajo(u)) * k, ARCANO.hondo, 0.03));
      const x = s < 0 ? a1 : a0;
      borde.push(placa(x - 0.02, x + 0.02, () => bajo(s < 0 ? 1 : 0), () => alto(s < 0 ? 1 : 0), RADIO + 0.014, ARCANO.blanco, 1));
    } else {
      // sello central
      borde.push(aro(0.2, 0.018, ARCANO.claro, { p: [0, 0.68, RADIO + 0.01] }), rombo(0.1, ARCANO.blanco, { p: [0, 0.68, RADIO + 0.01], e: [0.7, 1.2, 0.3] }));
    }
    m.add(malla([placa(a0, a1, bajo, alto, RADIO, ARCANO.blanco)], piel), malla(borde, luz()));
    grupo.add(m);
    return m;
  });
  const total = partida ? 8 : 4;
  const gemas = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.055), new THREE.MeshBasicMaterial(), total);
  gemas.frustumCulled = false;
  const o = new THREE.Object3D();
  const tono = new THREE.Color();
  for (let i = 0; i < total; i++) {
    let w = ((i + 0.5) / total) * 2 - 1;
    if (partida) w += Math.sign(w) * 0.06 * (1 - Math.abs(w));
    const y = partida ? 1.25 - 0.2 * Math.abs(w) + Math.sign(w) * 0.06 : 1.29 - 0.38 * w * w;
    o.position.set(Math.sin(w * M) * RADIO, y, Math.cos(w * M) * RADIO);
    o.scale.set(1, 1.5, 1);
    o.updateMatrix();
    gemas.setMatrixAt(i, o.matrix);
    gemas.setColorAt(i, tono.setHex(ARCANO.blanco));
  }
  grupo.add(flor ? flor.objeto : gemas);
  grupo.visible = false;
  const empuje = new Muelle(360, 15);
  let edad = 0;
  let antes = 0;
  let destello = 0;
  let encendidas = -1;

  return {
    objeto: grupo,
    actualizar(j: EstadoMago, dt: number) {
      const e = j.escudo;
      if (!e || j.reaparece > 0) { grupo.visible = false; return; }
      if (!grupo.visible) {
        grupo.visible = true;
        edad = 0; antes = e.pe; destello = 0.6; encendidas = -1;
        empuje.a(0);
        flor?.nacer();
        chispas(c, { x: j.pos.x + Math.sin(j.yaw) * RADIO, y: j.pos.y + 0.7, z: j.pos.z + Math.cos(j.yaw) * RADIO }, 12, 2.5, 0.5);
      }
      edad += dt;
      if (e.pe < antes - 0.01) {
        destello = 1;
        empuje.v -= Math.min(3.2, 1.2 + (antes - e.pe) * 0.08);
        chispas(c, { x: j.pos.x + Math.sin(j.yaw) * 1.05, y: j.pos.y + 0.8, z: j.pos.z + Math.cos(j.yaw) * 1.05 }, 12, 4, 0.35);
      }
      const sube = e.pe > antes + 1e-4;
      if (sube && e.pe >= e.peMax) destello = 0.7; // curada del todo
      antes = e.pe;
      destello = Math.max(0, destello - dt * 4);
      empuje.paso(0, dt);
      const vida = Math.max(0, e.pe) / e.peMax;
      grupo.position.set(j.pos.x, j.pos.y + Math.sin(edad * 2.2) * 0.02, j.pos.z);
      grupo.rotation.y = j.yaw;
      const s = Math.max(0.01, rebote(edad / 0.2));
      grupo.scale.set(s, s, s * (1 + empuje.x * 0.9)).multiplyScalar(j.escala);
      for (const p of pieles) p.opacity = 0.1 + vida * 0.14 + destello * (c.reducido ? 0.12 : 0.36);
      // la partida se separa al desgastarse; la arcana se ladea
      mitades.forEach((m, i) => { m.rotation.y = partida ? (i ? 1 : -1) * (1 - vida) * 0.14 : 0; m.rotation.z = partida ? (i ? -1 : 1) * (1 - vida) * 0.06 : 0; });
      if (flor) { flor.animar(j, vida, sube, edad, destello, dt); return; }
      const n = Math.ceil((e.pe / e.peMax) * total - 0.001);
      if (n !== encendidas) {
        encendidas = n;
        for (let i = 0; i < total; i++) gemas.setColorAt(i, tono.setHex(i < n ? ARCANO.blanco : ARCANO.apagado));
        gemas.instanceColor!.needsUpdate = true;
      }
    },
    roto(pos: Vec3, yaw: number) {
      const f = { x: pos.x + Math.sin(yaw) * RADIO, y: pos.y + 0.75, z: pos.z + Math.cos(yaw) * RADIO };
      c.aro(f, ARCANO.claro, 1.2, 0.3);
      c.particulas.emitir(f.x, f.y, f.z, { n: 28, color: ARCANO.claro, color2: ARCANO.hondo, rapidez: 4.5, vida: 0.75, tam: 0.12, peso: 9, radio: 0.6 });
    },
  };
}
export type Egida = ReturnType<typeof crearEgida>;
export const EGIDAS: readonly EgidaId[] = ['egida-arcana', 'egida-partida', 'egida-viva'];
export const ES_EGIDA = (id: HechizoId): id is EgidaId => (EGIDAS as readonly string[]).includes(id);
