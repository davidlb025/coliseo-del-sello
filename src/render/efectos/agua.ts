import * as THREE from 'three';
import { aro, bola, caja, cono, pieza, rombo, superficie, tubo, type Terna } from '../comun';
import { PI, contorno, luz, malla, matas, ondulante, rebote, ruido, velo, vigia, type Contexto, type Efectos, type Suceso } from './base';
import type { EstadoZona } from '../../contratos';

export const AGUA = { hondo: 0x1f6fc4, medio: 0x3a9bea, claro: 0x86d2ff, espuma: 0xf2fbff };

export function salpicadura({ pos, dir }: Suceso, c: Contexto, k = 1) {
  c.estrella(pos, AGUA.espuma, 0.55 * k, 0.14);
  c.aro(pos, AGUA.claro, 0.9 * k, 0.32);
  c.particulas.emitir(pos.x, pos.y, pos.z, { n: Math.round(20 * k), forma: 'gota', color: AGUA.claro, color2: AGUA.medio, rapidez: 5.2 * k, vida: 0.65, tam: 0.1, estira: 1.3, peso: 13, dir: { x: -dir.x * 0.6, y: 0.9, z: -dir.z * 0.6 }, abre: 1 });
  c.particulas.emitir(pos.x, pos.y, pos.z, { n: 8, forma: 'nube', color: AGUA.espuma, color2: AGUA.claro, rapidez: 2.2, vida: 0.36, tam: 0.12 * k, peso: 1, radio: 0.12 });
  if (pos.y < 0.9) c.onda({ x: pos.x, y: 0, z: pos.z }, AGUA.claro, 1.1 * k, 0.45);
  c.marca(pos, 0x7a5230, 0.75 * k, 2.6);
}

/** Perfil de la ola visto de lado: [avance, altura]. Sube por detrás, se riza y cae por delante. */
const PERFIL: [number, number][] = [[-1.25, 0], [-0.85, 0.2], [-0.5, 0.52], [-0.2, 0.86], [0.08, 1.03], [0.33, 0.98], [0.44, 0.78], [0.36, 0.64], [0.22, 0.55], [0.13, 0.36], [0.2, 0.14], [0.36, 0]];

function ola() {
  const n = PERFIL.length - 1;
  const g = new THREE.Group();
  const columnas = 12;
  const ANCHO = 3;
  // la cresta es más baja en los extremos: cierra la ola en vez de cortarla
  const punto = (u: number, v: number): Terna => {
    const [z, y] = PERFIL[Math.round(v * n)];
    const x = (u - 0.5) * ANCHO;
    const borde = 1 - Math.abs(u - 0.5) ** 3 * 5;
    const irregular = 0.92 + 0.16 * ruido(Math.round(u * columnas), 5);
    return [x, y * borde * irregular, z - Math.abs(u - 0.5) ** 2 * 0.7];
  };
  const cuerpo = superficie(columnas, n, punto, AGUA.medio);
  const p = cuerpo.attributes.position;
  const color = cuerpo.attributes.color as THREE.BufferAttribute;
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    // el tono depende de la fila (cara entera) y no del vértice: facetas limpias
    const fila = Math.floor(i / 6 / columnas) / n;
    const tono = fila > 0.3 && fila < 0.58 ? AGUA.espuma : fila >= 0.58 && fila < 0.75 ? AGUA.claro : fila < 0.12 || fila > 0.9 ? AGUA.claro : fila >= 0.75 ? AGUA.hondo : AGUA.medio;
    c.setHex(tono).multiplyScalar(0.95 + ruido(i, 7) * 0.1);
    for (let k = 0; k < 3; k++) color.setXYZ(i + k, c.r, c.g, c.b);
  }
  const material = ondulante(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, emissive: 0x1c4a78, emissiveIntensity: 0.55 }), `
    float alto = clamp(position.y, 0.0, 1.2);
    transformed.y += alto * 0.11 * sin(uReloj * 8.0 + position.x * 3.6);
    transformed.z += alto * 0.12 * sin(uReloj * 6.0 + position.x * 2.3 + 1.0);
  `, 'ola');
  const m = new THREE.Mesh(cuerpo, material);
  m.castShadow = true;
  const espuma = malla(Array.from({ length: 17 }, (_, i) => {
    const u = (i + 0.5) / 17;
    const [x, y, z] = punto(u, (i % 3 ? 5 : 6) / n);
    return bola(0.085 + ruido(i, 2) * 0.075, AGUA.espuma, { p: [x, y, z + 0.03], r: [i, i, 0] }, 0);
  }), ondulante(luz(), `
    transformed.y += 0.1 * sin(uReloj * 8.0 + position.x * 3.6);
    transformed.z += 0.12 * sin(uReloj * 6.0 + position.x * 2.3 + 1.0);
  `, 'ola-espuma'));
  // rompiente al pie
  const pie = malla(Array.from({ length: 13 }, (_, i) => {
    const u = (i + 0.5) / 13;
    return bola(0.1 + ruido(i, 9) * 0.07, i % 2 ? AGUA.espuma : AGUA.claro, { p: [(u - 0.5) * ANCHO, 0.05, 0.42 - Math.abs(u - 0.5) ** 2 * 0.7 + ruido(i, 4) * 0.12], e: [1.3, 0.6, 1] }, 0);
  }), luz());
  g.add(m, espuma, pie);
  return { grupo: g, ancho: ANCHO };
}

/** Espiral plana de `brazos` cintas, de radio 1. */
const espiral = (brazos: number, vueltas: number, ancho: number, color: number, y = 0) => Array.from({ length: brazos }, (_, k) => superficie(1, 16, (u, v) => {
  const a = v * PI * 2 * vueltas + (k / brazos) * PI * 2;
  const r = 0.12 + v * 0.86 - u * ancho * Math.sin(v * PI);
  return [Math.sin(a) * r, y, Math.cos(a) * r];
}, color));

const HIELO = { claro: 0xf4fdff, medio: 0xb5e6ff, hondo: 0x6fbdf0 };
const gotas = (c: Contexto, x: number, y: number, z: number, n: number, rapidez: number, radio = 0.1) =>
  c.particulas.emitir(x, y, z, { n, forma: 'gota', color: AGUA.espuma, color2: AGUA.claro, rapidez, vida: 0.5, tam: 0.08, peso: 11, radio, dir: { x: 0, y: 1, z: 0 }, abre: 0.7 });

/** Burbuja: piel clara, reflejo y gotas en la superficie. Radio 1. */
export function crearBurbuja() {
  const g = new THREE.Group();
  const piel = ondulante(new THREE.MeshLambertMaterial({ color: AGUA.claro, emissive: AGUA.medio, emissiveIntensity: 0.5, transparent: true, opacity: 0.34, flatShading: true, side: THREE.DoubleSide, depthWrite: false }),
    'transformed *= 1.0 + 0.05 * sin(uReloj * 7.0 + position.y * 5.0) + 0.03 * sin(uReloj * 11.0 + position.x * 6.0);', 'burbuja-prision');
  const arco = (a0: number, ancho: number, h: number, r: number, grueso: number) => superficie(6, 1, (u, v) => { const a = a0 + u * ancho; const y = h + (v - 0.5) * grueso * Math.sin(u * PI); const k = Math.sqrt(Math.max(0, r * r - y * y)); return [Math.sin(a) * k, y, Math.cos(a) * k]; }, AGUA.espuma);
  const brillos = malla([0, 2.1, 4.2].flatMap((a) => [arco(a, 0.9, 0.5, 1.01, 0.2), arco(a + 1.15, 0.22, 0.42, 1.01, 0.13), arco(a + 2.9, 0.6, -0.55, 1.01, 0.1)]), luz());
  const cinturon = malla([aro(1.02, 0.028, AGUA.medio, { r: [PI / 2, 0, 0] })], luz());
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), piel), brillos, cinturon);
  return { objeto: g, animar(t: number) { brillos.rotation.y = t * 0.8; cinturon.rotation.set(Math.sin(t * 2.3) * 0.35, 0, Math.cos(t * 1.9) * 0.35); } };
}
export function reventarBurbuja(pos: { x: number; y: number; z: number }, c: Contexto, r: number) {
  c.aro(pos, AGUA.espuma, r * 1.5, 0.25);
  c.particulas.emitir(pos.x, pos.y, pos.z, { n: 30, forma: 'gota', color: AGUA.espuma, color2: AGUA.medio, rapidez: 5.5, vida: 0.6, tam: 0.13, estira: 1, peso: 10, radio: r * 0.7 });
}

/**
 * Rastro de hielo: placas escarchadas y cristales en los bordes. Al girar, la simulación encadena
 * muchos tramos cortos (unos 13 en la curva más cerrada); aquí son una sola franja y cuatro llamadas de dibujo.
 */
export function crearHielo(padre: THREE.Object3D, c: Contexto) {
  const PASO = 0.42;
  const FILAS = 96;
  const TRAMOS = 48;
  const mate = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x5fa8d8, emissiveIntensity: 0.28 });
  const vacias = (n: number) => Array.from({ length: n }, () => ({ p: [0, 0, 0] as [number, number, number], tam: 0 }));
  const suelo = matas(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xd3effa }), vacias(TRAMOS));
  const placas = matas(malla([
    pieza(new THREE.CylinderGeometry(0.31, 0.36, 0.07, 6), HIELO.medio, { p: [0, 0.035, 0], vario: 0.12 }),
    caja(0.03, 0.012, 0.42, 0xffffff, { p: [0.05, 0.075, 0], r: [0, 0.7, 0] }), caja(0.02, 0.012, 0.24, 0xffffff, { p: [-0.09, 0.075, 0.05], r: [0, -0.4, 0] }),
  ], mate()).geometry, mate(), vacias(FILAS * 2), true);
  const cristales = matas(malla([
    rombo(0.12, HIELO.claro, { p: [0, 0.13, 0], e: [0.6, 1.7, 0.6] }), rombo(0.08, HIELO.hondo, { p: [0.09, 0.08, 0.04], e: [0.6, 1.5, 0.6], r: [0, 0, -0.5] }), rombo(0.07, HIELO.medio, { p: [-0.07, 0.07, -0.05], e: [0.6, 1.5, 0.6], r: [0.3, 0, 0.5] }),
  ], luz()).geometry, luz(), vacias(FILAS));
  const mallas = [suelo, placas, cristales];
  for (const m of mallas) { m.visible = false; padre.add(m); }
  /** Metros de rastro que hay antes de cada tramo: el dibujo sigue sin cortes de uno a otro. */
  const previos = new Map<number, number>();
  /** Último tramo de cada mago: los rastros de dos magos no se mezclan. */
  const ultimos = new Map<string, EstadoZona>();
  const o = new THREE.Object3D();

  return (zonas: EstadoZona[]) => {
    let nSuelo = 0;
    let nPlacas = 0;
    let nCristales = 0;
    ultimos.clear();
    for (const z of zonas) {
      if (z.hechizo !== 'deslizamiento-de-marea') continue;
      const antes = ultimos.get(z.dueno);
      const sx = Math.sin(z.yaw);
      const cz = Math.cos(z.yaw);
      let previo = previos.get(z.id);
      if (previo === undefined) {
        const sigue = antes && Math.hypot(antes.pos.x + Math.sin(antes.yaw) * antes.largo - z.pos.x, antes.pos.z + Math.cos(antes.yaw) * antes.largo - z.pos.z) < 0.4;
        previo = sigue ? previos.get(antes!.id)! + antes!.largo : 0;
        previos.set(z.id, previo);
      }
      ultimos.set(z.dueno, z);
      const alto = Math.max(0.01, Math.min(1, z.restante / 0.5));
      const poner = (m: THREE.InstancedMesh, n: number, lado: number, l: number, giro: number, ex: number, ey: number, ez: number, y: number) => {
        o.position.set(z.pos.x + sx * l + cz * lado, z.pos.y + y, z.pos.z + cz * l - sx * lado);
        o.rotation.y = giro;
        o.scale.set(ex, ey, ez);
        o.updateMatrix();
        m.setMatrixAt(n, o.matrix);
      };
      // cada losa entra un poco en la siguiente para tapar la cuña de fuera de la curva; se estrecha al derretirse
      if (nSuelo < TRAMOS && z.largo > 0) poner(suelo, nSuelo++, 0, z.largo / 2, z.yaw, z.ancho * Math.min(1, alto * 1.5), 1, z.largo + 0.1, 0.03);
      const ancho = z.ancho / 1.2;
      for (let fila = Math.ceil(previo / PASO - 0.5); (fila + 0.5) * PASO < previo + z.largo && nCristales < FILAS; fila++) {
        const l = (fila + 0.5) * PASO - previo;
        for (const s of [0, 1]) {
          const i = fila * 2 + s;
          poner(placas, nPlacas++, ((s ? 0.29 : -0.29) + (ruido(i) - 0.5) * 0.08) * ancho, l + (s ? 0.1 : -0.04), z.yaw + ruido(i, 2) * 6, 1 + ruido(i, 3) * 0.2, (0.8 + ruido(i, 4) * 0.7) * alto, 0.9 + ruido(i, 5) * 0.2, 0);
        }
        const t = 0.75 + ruido(fila, 8) * 0.6;
        poner(cristales, nCristales++, (fila % 2 ? 1 : -1) * (0.54 + ruido(fila, 6) * 0.05) * ancho, l, z.yaw + ruido(fila, 7) * 6, t, t * alto, t, 0);
      }
      if (Math.random() < z.largo * 0.02) { const l = Math.random() * z.largo; c.particulas.emitir(z.pos.x + sx * l, 0.25, z.pos.z + cz * l, { n: 1, color: 0xffffff, color2: HIELO.claro, rapidez: 0.4, vida: 0.7, tam: 0.045, peso: -0.3, radio: 0.5 }); }
    }
    if (!ultimos.size) previos.clear();
    [nSuelo, nPlacas, nCristales].forEach((n, i) => { const m = mallas[i]; m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; });
  };
}

export const agua: Efectos = {
  'prision-de-burbuja': {
    cine: 0.53,
    copias: 2,
    exacto: true,
    proyectil() {
      const g = new THREE.Group();
      const b = crearBurbuja();
      const pez = malla([rombo(0.3, AGUA.hondo, { e: [0.5, 0.7, 1.3] }), rombo(0.16, AGUA.espuma, { p: [0, 0, 0], e: [0.7, 1.1, 0.7] })], luz());
      g.add(b.objeto, pez);
      return {
        objeto: g,
        animar(e, edad, _dt, c) {
          const r = e.radio * 1.15 * (1 + Math.sin(edad * 9) * 0.05);
          b.objeto.scale.set(r, r * (1 - Math.sin(edad * 9) * 0.06), r);
          pez.scale.setScalar(e.radio);
          pez.rotation.set(edad * 3, edad * 5, 0);
          b.animar(edad);
          if (Math.random() < 0.6) c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, forma: 'gota', color: AGUA.espuma, color2: AGUA.claro, rapidez: 0.5, vida: 0.7, tam: 0.07, peso: -0.8, radio: e.radio });
        },
      };
    },
    impacto({ pos }, c) { reventarBurbuja(pos, c, 0.5); },
    agota({ pos }, c) { reventarBurbuja(pos, c, 0.5); },
  },

  'latigo-de-marea': {
    copias: 2,
    proyectil() {
      const g = new THREE.Group();
      // amplias curvas de serpiente que se tensan hacia la punta; el chorro, en cambio, va recto
      const culebra = `
        float metros = -position.z * length(modelMatrix[2].xyz);
        float libre = smoothstep(0.0, 2.5, metros) * smoothstep(0.0, 0.18, 1.0 + position.z);
        transformed.x += sin(metros * 1.15 - uReloj * 17.0) * 0.4 * libre;
        transformed.y += cos(metros * 0.8 - uReloj * 13.0) * 0.26 * libre;
      `;
      const cuerda = malla([
        tubo(Array.from({ length: 49 }, (_, i) => [0, -i / 48, 0, 0.05 + 0.075 * (i / 48) + (i % 4 === 0 ? 0.02 : 0)] as [number, number, number, number]), 6, AGUA.hondo, { r: [PI / 2, 0, 0], vario: 0.1 }),
        ...[0, 1].map((k) => superficie(1, 48, (u, v) => { const a = v * PI * 16 + k * PI + u * 0.9; const r = 0.075 + v * 0.075; return [Math.cos(a) * r, Math.sin(a) * r, -v]; }, k ? AGUA.claro : AGUA.espuma)),
      ], ondulante(luz(), culebra, 'latigo'));
      // garra de tres garfios
      const garra = malla([bola(0.13, AGUA.medio, { e: [1, 1, 1.3] }, 0), ...[0, 1, 2].map((i) => { const a = i * 2.094 + 0.5; return tubo([[0, 0, 0, 0.07], [Math.cos(a) * 0.17, 0.16, -Math.sin(a) * 0.17, 0.055], [Math.cos(a) * 0.16, 0.34, -Math.sin(a) * 0.16, 0.035], [Math.cos(a) * 0.04, 0.44, -Math.sin(a) * 0.04, 0.003]], 4, i ? AGUA.claro : AGUA.espuma, { r: [PI / 2, 0, 0] }); })], luz());
      g.add(cuerda, garra);
      const origen = new THREE.Vector3();
      const fin = new THREE.Vector3();
      return {
        objeto: g,
        nacer(e) { origen.set(e.pos.x, e.pos.y, e.pos.z); },
        animar(e, edad, _dt, c) {
          fin.copy(g.position);
          cuerda.scale.z = Math.max(0.05, origen.distanceTo(g.position) / g.scale.x);
          garra.rotation.z = edad * 7;
          gotas(c, e.pos.x, e.pos.y, e.pos.z, 1, 1.5);
        },
        // se recoge hacia quien lo lanzó: es el tirón
        morir(edad, c) {
          const t = Math.min(1, edad / 0.32);
          g.position.lerpVectors(fin, origen, t * t);
          cuerda.scale.z = Math.max(0.05, origen.distanceTo(g.position) / g.scale.x);
          gotas(c, g.position.x, g.position.y, g.position.z, 1, 2);
          return t < 1;
        },
      };
    },
    lanzar({ pos, dir }, c) { c.puerta(pos, dir, AGUA.espuma, 0.55, 0.2); },
    impacto: (s, c) => salpicadura(s, c),
  },

  'cupula-de-agua': {
    formas: ['esfera'],
    estructura() {
      const g = new THREE.Group();
      // membrana muy clara: el jugador tiene que ver a través
      const piel = ondulante(new THREE.MeshLambertMaterial({ color: AGUA.claro, emissive: AGUA.medio, emissiveIntensity: 0.35, transparent: true, opacity: 0.2, flatShading: true, side: THREE.DoubleSide, depthWrite: false }),
        'transformed *= 1.0 + 0.028 * sin(uReloj * 4.0 + position.y * 6.0 + position.x * 4.0) + 0.018 * sin(uReloj * 6.3 + position.z * 7.0);', 'burbuja');
      const burbuja = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), piel);
      const cintas = malla([0.55, -0.15].map((h, i) => { const r = Math.sqrt(1 - h * h) * 1.005; return superficie(26, 1, (u, v) => { const a = u * PI * 2; return [Math.sin(a) * r, h + Math.sin(a * 4 + i) * 0.05 + (v - 0.5) * 0.035 * (1 + Math.sin(a * 3)), Math.cos(a) * r]; }, AGUA.espuma); }), velo(AGUA.espuma, 0.6));
      const brillo = malla([superficie(6, 1, (u, v) => { const a = 0.5 + u * 0.75; const r = 0.985; const h = 0.62 + v * 0.1 * Math.sin(u * PI); return [Math.sin(a) * r * Math.sqrt(1 - h * h), h, Math.cos(a) * r * Math.sqrt(1 - h * h)]; }, AGUA.espuma)], luz());
      const orilla = malla(Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * PI * 2; return bola(0.06 + ruido(i) * 0.045, i % 2 ? AGUA.espuma : AGUA.claro, { p: [Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86], e: [1.4, 0.6, 1.4] }, 0); }), luz());
      g.add(burbuja, cintas, brillo, orilla);
      const v = vigia();
      let toque = 0;
      return {
        objeto: g,
        nacer(e, c) { v.nacer(e.pe); toque = 1; c.onda({ x: e.pos.x, y: 0, z: e.pos.z }, AGUA.claro, 2, 0.4); gotas(c, e.pos.x, 0.2, e.pos.z, 20, 5, 1.2); },
        animar(e, dt, c) {
          const r = e.forma.tipo === 'esfera' ? e.forma.radio : 1.6;
          if (v.golpe(e.pe)) { toque = 1; gotas(c, e.pos.x, e.pos.y + r * 0.6, e.pos.z, 10, 4, r * 0.6); }
          toque = Math.max(0, toque - dt * 3.5);
          g.scale.setScalar(Math.max(0.01, r * rebote(e.edad / 0.3) * (1 + Math.sin(toque * 14) * toque * 0.05)));
          const vida = Math.max(0, e.pe) / e.peMax;
          piel.opacity = 0.12 + vida * 0.1 + toque * 0.3;
          cintas.rotation.y += dt * 0.9;
          orilla.position.y = -g.position.y / r + 0.02;
          orilla.rotation.y -= dt * 0.5;
        },
      };
    },
    rota({ pos }, c) {
      for (let i = 0; i < 3; i++) c.particulas.emitir(pos.x, pos.y + (i - 1) * 0.6, pos.z, { n: 24, forma: 'gota', color: AGUA.espuma, color2: AGUA.medio, rapidez: 4.5, vida: 0.85, tam: 0.19, estira: 1, peso: 11, radio: 1.3 });
      c.aro(pos, AGUA.claro, 2.1, 0.35);
      c.onda({ x: pos.x, y: 0, z: pos.z }, AGUA.claro, 2.2, 0.5);
    },
  },

  'espejo-de-marea': {
    formas: ['caja'],
    estructura() {
      const g = new THREE.Group();
      const placa = malla([superficie(8, 9, (u, v) => [(u - 0.5) * 1.9, 0.1 + v * 2, 0], AGUA.claro, { vario: 0.1 })], ondulante(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: AGUA.medio, emissiveIntensity: 0.4, transparent: true, opacity: 0.55, flatShading: true, side: THREE.DoubleSide, depthWrite: false }),
        'transformed.z += 0.05 * sin(uReloj * 5.0 + position.y * 5.0 + position.x * 3.0);', 'espejo'));
      const reflejos = malla([[-0.35, 0.16], [-0.06, 0.07], [0.5, 0.11]].map(([x, w]) => superficie(1, 6, (u, v) => [x + u * w + v * 0.5 - 0.2, 0.35 + v * 1.45, 0], AGUA.espuma)), ondulante(velo(0xffffff, 0.75), 'transformed.z += 0.05 * sin(uReloj * 5.0 + position.y * 5.0 + position.x * 3.0);', 'espejo-brillo'));
      const marco: THREE.BufferGeometry[] = [];
      for (const s of [-1, 1]) {
        marco.push(tubo(Array.from({ length: 9 }, (_, i): [number, number, number, number] => [s * (0.97 + Math.sin(i * 1.3) * 0.045), (i / 8) * 2.16, 0, 0.1 - i * 0.004]), 6, AGUA.medio, { vario: 0.12 }));
        for (let i = 0; i < 4; i++) marco.push(cono(0.07, 0.3, 4, i % 2 ? AGUA.espuma : AGUA.claro, { p: [s * 1.06, 0.45 + i * 0.5, 0], r: [0, 0, -s * 1.1] }));
      }
      marco.push(...Array.from({ length: 11 }, (_, i) => bola(0.11 + ruido(i) * 0.05, i % 2 ? AGUA.espuma : AGUA.claro, { p: [(i / 10 - 0.5) * 1.95, 2.12 + Math.sin((i / 10) * PI) * 0.1, 0], r: [i, i, 0] }, 0)), ...Array.from({ length: 9 }, (_, i) => bola(0.12, AGUA.claro, { p: [(i / 8 - 0.5) * 2, 0.05, 0], e: [1.2, 0.6, 1.3] }, 0)));
      const cerco = malla(marco, luz());
      g.add(placa, reflejos, cerco);
      const v = vigia();
      let toque = 0;
      return {
        objeto: g,
        nacer(e, c) { v.nacer(e.pe); toque = 0; gotas(c, e.pos.x, 0.2, e.pos.z, 18, 5, 0.9); },
        animar(e, dt, c) {
          const f = e.forma.tipo === 'caja' ? e.forma : { ancho: 2, alto: 2.2 };
          if (v.golpe(e.pe)) { toque = 1; c.puerta({ x: e.pos.x, y: e.pos.y + 1.2, z: e.pos.z }, { x: Math.sin(e.yaw), y: 0, z: Math.cos(e.yaw) }, AGUA.espuma, 1.2, 0.35); }
          toque = Math.max(0, toque - dt * 4);
          g.scale.set(f.ancho / 2, Math.max(0.01, (f.alto / 2.2) * rebote(e.edad / 0.25)), 1 + toque * 1.5);
          reflejos.position.x = Math.sin(e.edad * 1.4) * 0.12;
          (placa.material as THREE.Material).opacity = 0.3 + 0.28 * (Math.max(0, e.pe) / e.peMax) + toque * 0.3;
        },
      };
    },
    rota({ pos }, c) { for (let i = 0; i < 3; i++) c.particulas.emitir(pos.x, pos.y + 0.4 + i * 0.7, pos.z, { n: 18, forma: 'gota', color: AGUA.espuma, color2: AGUA.medio, rapidez: 3.6, vida: 0.75, tam: 0.18, peso: 11, radio: 0.9 }); c.onda(pos, AGUA.claro, 1.6); },
  },

  'corriente-de-retorno': {
    suelo: { color: 0x3fa6f2, relleno: 0.88 },
    copias: 2,
    proyectil() {
      const g = new THREE.Group();
      const bolaAgua = malla([bola(0.24, AGUA.medio, { vario: 0.12 }), bola(0.1, AGUA.espuma, { p: [0.09, 0.12, 0.1] }, 0), tubo([[0, 0, 0, 0.21], [0, -0.35, 0, 0.12], [0, -0.8, 0, 0.004]], 6, AGUA.claro, { r: [PI / 2, 0, 0], p: [0, 0, -0.05] })], ondulante(luz(), 'transformed.xy *= 1.0 + 0.12 * sin(uReloj * 24.0 + position.z * 9.0);', 'bola-agua'));
      g.add(bolaAgua);
      return { objeto: g, animar(e, edad, _dt, c) { bolaAgua.rotation.z = edad * 8; gotas(c, e.pos.x, e.pos.y, e.pos.z, 1, 1); } };
    },
    zona() {
      const g = new THREE.Group();
      const giro = malla([...espiral(3, 0.8, 0.16, AGUA.claro), ...espiral(3, 0.8, 0.06, AGUA.espuma, 0.006)], luz());
      giro.position.y = 0.06;
      const crestas = malla(Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * PI * 2; return bola(0.05 + ruido(i) * 0.04, i % 3 ? AGUA.claro : AGUA.espuma, { p: [Math.sin(a) * 0.97, 0.03, Math.cos(a) * 0.97], e: [1.2, 0.7, 1.2] }, 0); }), luz());
      g.add(giro, crestas);
      return {
        objeto: g,
        nacer(z, c) { c.onda(z.pos, AGUA.claro, z.radio * 1.1); gotas(c, z.pos.x, 0.1, z.pos.z, 16, 4, z.radio * 0.6); },
        animar(z, avance, dt, c) {
          const t = avance * z.total;
          const k = z.radio * Math.max(0.01, rebote(t / 0.3) * Math.min(1, (z.total - t) / 0.3));
          g.scale.set(k, 1, k);
          giro.rotation.y -= dt * 2.6;
          crestas.rotation.y += dt * 0.7;
          if (Math.random() < 0.5) { const a = Math.random() * PI * 2; const r = Math.random() * z.radio * 0.9; gotas(c, z.pos.x + Math.sin(a) * r, 0.1, z.pos.z + Math.cos(a) * r, 1, 3.5); }
        },
      };
    },
  },

  granizo: {
    copias: 6,
    proyectil() {
      const g = new THREE.Group();
      const piezas = (mas: number) => [
        rombo(0.17 + mas, HIELO.medio, { e: [0.8, 0.8, 2.1], vario: 0.15 }),
        rombo(0.1 + mas, HIELO.claro, { p: [0.09, 0.05, -0.08], e: [0.7, 0.7, 1.7], r: [0.2, 0.25, 0] }),
        rombo(0.09 + mas, HIELO.hondo, { p: [-0.08, -0.06, -0.1], e: [0.7, 0.7, 1.6], r: [-0.2, -0.25, 0] }),
      ];
      const m = malla(piezas(0), luz());
      m.add(contorno(piezas(0.045), 0x1b56ad, -0.3, 0.065, 1.6));
      g.add(m);
      return { objeto: g, animar(e, edad, _dt, c) { m.rotation.z = edad * 14; m.scale.z = Math.min(1, 0.3 + edad * 8); if (Math.random() < 0.6) c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, color: HIELO.claro, color2: HIELO.medio, rapidez: 0.7, vida: 0.35, tam: 0.05, peso: 2 }); } };
    },
    impacto({ pos, dir }, c) {
      c.estrella(pos, HIELO.claro, 0.45, 0.12);
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 9, color: HIELO.claro, color2: HIELO.hondo, rapidez: 4.5, vida: 0.5, tam: 0.09, peso: 11, dir: { x: -dir.x, y: 0.7, z: -dir.z }, abre: 0.9 });
    },
  },

  surtidor: {
    suelo: { color: AGUA.claro, relleno: 0.5 },
    zona() {
      const g = new THREE.Group();
      const columna = malla([
        tubo([[0, 0, 0, 0.62], [0, 0.5, 0, 0.42], [0, 1.4, 0, 0.36], [0, 2.3, 0, 0.42], [0, 2.7, 0, 0.6]], 9, AGUA.medio, { vario: 0.14 }), tubo([[0, 0, 0, 0.4], [0, 1.4, 0, 0.27], [0, 2.95, 0, 0.3]], 7, AGUA.claro),
        ...[0, 1, 2].map((k) => superficie(1, 14, (u, v) => { const a = v * 6 + k * 2.1 + u * 0.35; const r = 0.45 + Math.abs(v - 0.5) * 0.3; return [Math.sin(a) * r, v * 2.7, Math.cos(a) * r]; }, AGUA.espuma)),
        ...Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * PI * 2; return bola(0.15 + ruido(i) * 0.08, AGUA.espuma, { p: [Math.sin(a) * 0.5, 2.7 + ruido(i, 2) * 0.2, Math.cos(a) * 0.5] }, 0); }),
      ], ondulante(luz(), 'transformed.xz *= 1.0 + 0.14 * sin(uReloj * 20.0 - position.y * 5.0);', 'surtidor'));
      g.add(columna);
      return {
        objeto: g,
        nacer(z, c) { c.onda(z.pos, AGUA.claro, 1.7, 0.4); gotas(c, z.pos.x, 0.2, z.pos.z, 26, 8, 0.4); },
        animar(z, avance, dt, c) {
          columna.rotation.y += dt * 9;
          columna.scale.set(z.radio / 0.7, Math.max(0.01, Math.min(1, avance * 6) * Math.min(1, (1 - avance) * 2.6)), z.radio / 0.7);
          gotas(c, z.pos.x, 2.4 * columna.scale.y, z.pos.z, 2, 3, 0.4);
        },
      };
    },
    estela(pos, _dir, _dt, c) { gotas(c, pos.x, pos.y + 0.2, pos.z, 2, 1.5, 0.25); },
  },

  'remolino-de-arrastre': {
    suelo: { color: 0x3fa6f2, relleno: 0.8 },
    zona() {
      const g = new THREE.Group();
      const plano = malla([...espiral(4, 1.1, 0.13, AGUA.claro), ...espiral(4, 1.1, 0.05, AGUA.espuma, 0.008)], velo(0xffffff, 0.9));
      (plano.material as THREE.MeshBasicMaterial).vertexColors = true;
      plano.position.y = 0.07;
      const embudo = malla([0, 1, 2, 3].map((k) => superficie(1, 18, (u, v) => { const a = v * 7 + k * PI / 2 + u * 0.5; const r = 0.1 + v * v * 0.62; return [Math.sin(a) * r, v * 1.7 + u * 0.12, Math.cos(a) * r]; }, k % 2 ? AGUA.espuma : AGUA.medio)), luz());
      g.add(plano, embudo);
      return {
        objeto: g,
        animar(z, avance, dt, c) {
          const activa = z.fase === 'activa';
          plano.rotation.y -= dt * (activa ? 15 : 3 + avance * 6);
          plano.scale.set(z.radio, 1, z.radio);
          (plano.material as THREE.Material).opacity = activa ? 1 - avance * 0.6 : 0.15 + avance * 0.45;
          embudo.visible = activa;
          embudo.rotation.y -= dt * 20;
          embudo.scale.set(z.radio * 0.6, Math.max(0.01, Math.min(1, avance * 5) * Math.min(1, (1 - avance) * 3)), z.radio * 0.6);
          if (!activa) return;
          // las gotas van hacia el centro: se entiende que atrae
          for (let i = 0; i < 4; i++) { const a = Math.random() * PI * 2; const x = Math.sin(a); const k = Math.cos(a); c.particulas.emitir(z.pos.x + x * z.radio, 0.2, z.pos.z + k * z.radio, { n: 1, forma: 'gota', color: AGUA.espuma, color2: AGUA.claro, rapidez: 9, vida: 0.3, tam: 0.09, estira: 3, peso: 0, dir: { x: -x + k * 0.6, y: 0.15, z: -k - x * 0.6 }, abre: 0.1 }); }
        },
      };
    },
  },

  'deslizamiento-de-marea': {
    lanzar({ pos, dir }, c) {
      c.onda({ x: pos.x, y: 0, z: pos.z }, AGUA.claro, 1.5, 0.4);
      c.particulas.emitir(pos.x, 0.2, pos.z, { n: 18, forma: 'gota', color: AGUA.espuma, color2: AGUA.claro, rapidez: 5, vida: 0.5, tam: 0.1, peso: 10, dir: { x: -dir.x, y: 0.6, z: -dir.z }, abre: 0.7 });
    },
    estela(pos, dir, _dt, c) {
      for (const s of [-1, 1]) c.particulas.emitir(pos.x + dir.z * s * 0.25, pos.y + 0.12, pos.z - dir.x * s * 0.25, { n: 2, forma: 'gota', color: AGUA.espuma, color2: AGUA.medio, rapidez: 4, vida: 0.42, tam: 0.1, peso: 11, dir: { x: dir.z * s - dir.x * 0.5, y: 0.8, z: -dir.x * s - dir.z * 0.5 }, abre: 0.3 });
      c.particulas.emitir(pos.x, pos.y + 0.08, pos.z, { n: 2, color: 0xffffff, color2: HIELO.medio, rapidez: 1.6, vida: 0.5, tam: 0.07, peso: 1, radio: 0.4 });
    },
  },

  'chorro-a-presion': {
    copias: 5,
    proyectil() {
      const g = new THREE.Group();
      const anillos = (r0: number, r1: number): [number, number, number, number][] => Array.from({ length: 41 }, (_, i) => [0, -i / 40, 0, r0 + (r1 - r0) * (i / 40)]);
      const serpentea = `
        // el chorro mide lo que haya recorrido: la ondulación va por metros, no por tramo
        float metros = -position.z * length(modelMatrix[2].xyz);
        float giro = metros * 2.4;
        transformed.xy = mat2(cos(giro), sin(giro), -sin(giro), cos(giro)) * transformed.xy;
        transformed.xy *= 1.0 + 0.22 * sin(uReloj * 34.0 + metros * 5.0) * smoothstep(0.0, 0.4, metros);
        float suelta = min(1.0, metros * 0.5) * smoothstep(0.0, 0.12, 1.0 + position.z);
        transformed.x += sin(uReloj * 22.0 + metros * 2.1) * 0.07 * suelta;
        transformed.y += cos(uReloj * 18.0 + metros * 1.7) * 0.07 * suelta;
      `;
      const chorro = new THREE.Group();
      chorro.add(malla([tubo(anillos(0.17, 0.1), 7, AGUA.medio, { r: [PI / 2, 0, 0], vario: 0.12 })], ondulante(luz(), serpentea, 'chorro')));
      // hebras blancas enroscadas
      const hebras = malla([0, 1, 2].map((k) => superficie(1, 40, (u, v) => {
        const a = (k * PI * 2) / 3 + u * 0.6;
        const r = 0.195 - v * 0.07;
        return [Math.cos(a) * r, Math.sin(a) * r, -v];
      }, k ? AGUA.claro : AGUA.espuma)), ondulante(luz(), serpentea, 'chorro'));
      chorro.add(hebras);
      const punta = malla([
        bola(0.21, AGUA.claro, { e: [1, 1, 1.35] }), bola(0.13, AGUA.espuma, { p: [0, 0, 0.17] }),
        ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * PI * 2; return cono(0.055, 0.3, 4, i % 2 ? AGUA.espuma : AGUA.claro, { p: [Math.cos(a) * 0.2, Math.sin(a) * 0.2, -0.1], r: [-PI / 2 - Math.sin(a) * 0.55, Math.cos(a) * 0.55, 0] }); }),
      ], luz());
      g.add(chorro, punta);
      const origen = new THREE.Vector3();
      let largo = 0;
      return {
        objeto: g,
        nacer(e) { origen.set(e.pos.x, e.pos.y, e.pos.z); punta.visible = true; },
        // la cola alcanza a la punta mientras el agua cae
        morir(edad, c) {
          punta.visible = false;
          const queda = 1 - edad / 0.24;
          chorro.scale.z = Math.max(0.05, largo * queda);
          const p = g.position;
          const t = Math.random() * queda;
          c.particulas.emitir(p.x + (origen.x - p.x) * t, p.y + (origen.y - p.y) * t, p.z + (origen.z - p.z) * t, { n: 3, forma: 'gota', color: AGUA.claro, color2: AGUA.espuma, rapidez: 1.2, vida: 0.5, tam: 0.09, peso: 10, radio: 0.2 });
          return queda > 0;
        },
        animar(e, edad, _dt, c) {
          largo = origen.distanceTo(g.position) / g.scale.x;
          chorro.scale.z = Math.max(0.05, largo);
          hebras.rotation.z = edad * 16;
          punta.rotation.z = -edad * 12;
          c.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, forma: 'gota', color: AGUA.claro, color2: AGUA.espuma, rapidez: 1.4, vida: 0.4, tam: 0.07, peso: 8, radio: 0.12 });
        },
      };
    },
    lanzar({ pos, dir }, c) {
      c.puerta(pos, dir, AGUA.claro, 0.5, 0.22);
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 12, forma: 'gota', color: AGUA.espuma, color2: AGUA.claro, rapidez: 5, vida: 0.32, tam: 0.075, estira: 1.5, peso: 5, dir, abre: 0.7 });
    },
    impacto: (s, c) => salpicadura(s, c),
    agota: (s, c) => salpicadura(s, c),
  },

  'ola-rasante': {
    copias: 2,
    suelo: { color: 0x3a9bea, relleno: 0.13 },
    zona() {
      const g = new THREE.Group();
      const { grupo, ancho } = ola();
      // arena mojada que deja a su paso
      const mojado = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0.026, 0.5), velo(0x8a5a30, 0.42));
      mojado.renderOrder = 1;
      g.add(grupo, mojado);
      return {
        objeto: g,
        nacer(z, c) {
          grupo.scale.x = (z.ancho || ancho) / ancho;
          c.onda(z.pos, AGUA.claro, 1.5, 0.4);
        },
        animar(z, avance, _dt, c) {
          const activa = z.fase === 'activa';
          grupo.visible = mojado.visible = activa;
          if (!activa) return;
          // brota, corre y se deshace en la orilla
          const vigor = Math.min(1, avance * 7) * Math.min(1, (1 - avance) * 7 + 0.12);
          const frente = avance * z.largo;
          grupo.position.z = frente;
          grupo.scale.y = 0.25 + 0.8 * vigor;
          mojado.scale.set(z.ancho * 0.94, 1, Math.max(0.01, frente));
          const seno = Math.sin(z.yaw);
          const coseno = Math.cos(z.yaw);
          for (let i = 0; i < 2; i++) {
            const l = (Math.random() - 0.5) * z.ancho;
            c.particulas.emitir(z.pos.x + seno * (frente + 0.3) + coseno * l, z.pos.y + 0.85 * vigor, z.pos.z + coseno * (frente + 0.3) - seno * l,
              { n: 1, forma: 'gota', color: AGUA.espuma, color2: AGUA.claro, rapidez: 2.8, vida: 0.5, tam: 0.1, peso: 9, dir: { x: seno, y: 1, z: coseno }, abre: 0.6 });
          }
          const l = (Math.random() - 0.5) * z.ancho;
          c.particulas.emitir(z.pos.x + seno * (frente + 0.4) + coseno * l, z.pos.y + 0.12, z.pos.z + coseno * (frente + 0.4) - seno * l,
            { n: 1, forma: 'nube', color: AGUA.espuma, rapidez: 0.8, vida: 0.4, tam: 0.17, peso: -0.5 });
        },
      };
    },
    lanzar({ pos, dir }, c) {
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 12, forma: 'gota', color: AGUA.claro, color2: AGUA.espuma, rapidez: 4, vida: 0.4, tam: 0.09, peso: 8, dir, abre: 1 });
    },
    impacto: (s, c) => salpicadura(s, c, 1.25),
  },
};
