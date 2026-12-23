// Lo que da vida al coliseo sin afectar al juego: cielo, nubes, público, estandartes, antorchas y polvo.
// Todo se mueve en la GPU con un único reloj.
import * as THREE from 'three';
import { COLOR, bola, caja, cilindro, cono, fundir, materialPlano, movimientoReducido, pieza, rombo, superficie, type Terna } from './comun';
import { BRASERO, cimaDe, cuantas, enPuerta, escalerasDe, filasDe, fondoDe, junto, sobreElipse } from './coliseo';
import { ARENA, type Arena } from '../datos/arena';

const PI2 = Math.PI * 2;

/** Añade al vértice un desplazamiento escrito en GLSL. */
function animado(m: THREE.Material, uniformes: Record<string, { value: number }>, cabecera: string, cuerpo: string, clave: string) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniformes);
    s.vertexShader = Object.keys(uniformes).map((u) => `uniform float ${u};\n`).join('') + cabecera
      + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${cuerpo}`);
  };
  m.customProgramCacheKey = () => clave;
  return m;
}

function azarCon(semilla: number) {
  let s = semilla;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function cielo(atardecer: boolean): THREE.Mesh {
  const g = new THREE.SphereGeometry(180, 24, 14).toNonIndexed();
  const p = g.attributes.position;
  const abajo = new THREE.Color(atardecer ? 0xf0935c : 0xfbe6c2);
  const medio = new THREE.Color(atardecer ? 0x6a4478 : 0x9fd6f5);
  const arriba = new THREE.Color(atardecer ? 0x141a3a : 0x4f9fe0);
  const c = new THREE.Color();
  const colores = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / 180;
    if (h < 0.24) c.copy(abajo).lerp(medio, THREE.MathUtils.smoothstep(h, 0.0, 0.24));
    else c.copy(medio).lerp(arriba, THREE.MathUtils.smoothstep(h, 0.24, 0.85));
    c.toArray(colores, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colores, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1;
  return m;
}

function nubes(): THREE.Mesh {
  const azar = azarCon(31);
  const piezas: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * PI2 + azar() * 0.3;
    const lejos = 105 + azar() * 25;
    const alto = 30 + azar() * 34;
    const tam = 5 + azar() * 5;
    for (let k = 0; k < 4; k++) {
      const d = (k - 1.5) * tam * 0.75;
      piezas.push(bola(tam * (k === 1 || k === 2 ? 0.8 : 0.5), 0xffffff, {
        p: [Math.cos(a) * lejos - Math.sin(a) * d, alto + (k % 2) * tam * 0.18, Math.sin(a) * lejos + Math.cos(a) * d], e: [1, 0.48, 1], r: [0, k + i, 0],
      }));
    }
  }
  const m = new THREE.Mesh(fundir(piezas), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, emissive: 0x8fa9c4, emissiveIntensity: 0.55 }));
  return m;
}

/** Asientos ocupados: [x, y, z, giro]. Deja libres puertas y escaleras. */
function asientos(a: Arena): [number, number, number, number][] {
  const azar = azarCon(97);
  const lista: [number, number, number, number][] = [];
  const escaleras = escalerasDe(a);
  const paso = (0.052 * ARENA.semiejeX) / a.semiejeX;
  for (let i = 0; i < filasDe(a); i++) {
    const ax = a.semiejeX + 0.98 + i * 0.75;
    const az = a.semiejeZ + 0.98 + i * 0.75;
    const n = cuantas(a, 104 + i * 4);
    for (let k = 0; k < n; k++) {
      const t = ((k + (i % 2) * 0.5) / n) * PI2;
      const r = azar();
      const giro = azar();
      if (junto(a, t, 0.44) && (i < 7 || a === ARENA)) continue;
      if (a.personas === 3 && i < 6 && Math.min(t, PI2 - t) < 0.25) continue; // el palco
      if (escaleras.some((e) => Math.abs(e - t) < paso)) continue;
      if (r > 0.72) continue;
      const c = sobreElipse(t, ax, az);
      lista.push([c.x, a.muroAlto + i * 0.34, c.z, c.giro + (giro - 0.5) * 0.5]);
    }
  }
  return lista;
}

const SECTORES = 6;
function publico(a: Arena, uniformes: Record<string, { value: number }>): THREE.InstancedMesh[] {
  const sitios = asientos(a);
  const azar = azarCon(11);
  const busto = () => [cilindro(0.13, 0.21, 0.42, 5, 0xffffff, { p: [0, 0.3, 0] }), caja(0.32, 0.14, 0.3, 0xd8d8d8, { p: [0, 0.1, 0.1] })];
  const cuerpo = fundir([
    ...busto(),
    ...[-1, 1].map((s) => caja(0.07, 0.3, 0.08, 0xf0f0f0, { p: [s * 0.2, 0.34, 0.05], r: [-0.4, 0, s * 0.25] })),
  ]);
  const cabeza = fundir([bola(0.125, 0xffffff, { p: [0, 0.63, 0.01], e: [1, 1.1, 1] }, 0), pieza(new THREE.SphereGeometry(0.137, 6, 2, 0, PI2, 0, 1.5), 0x5a4438, { p: [0, 0.64, -0.015], r: [-0.35, 0, 0] })]);
  const telas = [0xc4574b, 0xd9a14a, 0x5f7fb5, 0x6fa07a, 0xe8dcc4, 0x8d6aa3, 0xb9826a, 0x4f8f97];
  const pieles = [0xf2c49d, 0xe0a87e, 0xb87c52, 0x8a5a3c, 0xf7d3b5];
  const salto = `
  {
    float fase = instanceMatrix[3].x * 7.3 + instanceMatrix[3].z * 5.1;
    float brinco = abs(sin(uReloj * (3.6 + fract(fase) * 1.6) + fase));
    transformed.y += brinco * (0.012 + 0.2 * uAnimo * step(0.25, fract(fase * 1.7)));
    transformed.x += sin(uReloj * 0.9 + fase) * 0.025 * position.y;
  }`;
  // en la de 2, dos mallas. En las grandes, por sectores, para no dibujar al que queda a la espalda; las filas altas, sin brazos
  const grande = a !== ARENA;
  const lejano = grande ? fundir(busto()) : cuerpo;
  const alta = a.muroAlto + 6 * 0.34 - 0.01;
  const grupos = new Map<number, number[]>();
  sitios.forEach(([x, y, z], i) => {
    const sector = grande ? Math.floor(((Math.atan2(z, x) + Math.PI) / PI2) * SECTORES) % SECTORES + (y > alta ? SECTORES : 0) : 0;
    grupos.get(sector)?.push(i) ?? grupos.set(sector, [i]);
  });
  // uno de cada dos asientos primero: con calidad baja se dibuja solo esa mitad, repartida por todo el graderío
  for (const l of grupos.values()) l.sort((p, q) => (p % 2) - (q % 2) || p - q);
  return [cuerpo, cabeza].flatMap((g, k) => {
    const mat = animado(materialPlano(), uniformes, '', salto, 'publico');
    const lista = k ? pieles : telas;
    const colores = sitios.map(() => lista[Math.floor(azar() * lista.length)]);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    return [...grupos].map(([sector, quienes]) => {
      const m = new THREE.InstancedMesh(!k && sector >= SECTORES ? lejano : g, mat, quienes.length);
      quienes.forEach((i, n) => {
        const [x, y, z, giro] = sitios[i];
        o.position.set(x, y, z);
        o.rotation.y = giro;
        o.scale.setScalar(0.92 + ((i * 7) % 5) * 0.05);
        o.updateMatrix();
        m.setMatrixAt(n, o.matrix);
        m.setColorAt(n, c.setHex(colores[i]).multiplyScalar(0.86));
      });
      m.receiveShadow = true;
      return m;
    });
  });
}

/** Tela colgante con borde y emblema. `onda` = hacia dónde ondea cada vértice. */
function estandarte(ancho: number, largo: number, p: Terna, giro: number): THREE.BufferGeometry[] {
  const pico = (u: number, v: number) => v * (largo - Math.abs(u - 0.5) * 0.5 * largo * 0.4);
  const capa = (u0: number, u1: number, v0: number, v1: number, color: number, z: number, cols = 4, filas = 8) =>
    superficie(cols, filas, (u, v) => { const a = u0 + (u1 - u0) * u; const b = v0 + (v1 - v0) * v; return [(a - 0.5) * ancho, -pico(a, b), z]; }, color);
  const partes = [
    capa(0, 1, 0, 1, COLOR.rojo, 0),
    capa(0.05, 0.12, 0, 0.93, COLOR.oro, 0.02, 1), capa(0.88, 0.95, 0, 0.93, COLOR.oro, 0.02, 1),
    capa(0.05, 0.95, 0.87, 0.93, COLOR.oro, 0.022, 4, 1),
    pieza(new THREE.CircleGeometry(ancho * 0.25, 4), COLOR.menta, { p: [0, -largo * 0.42, 0.03], e: [0.8, 1.2, 1] }),
    pieza(new THREE.RingGeometry(ancho * 0.31, ancho * 0.36, 4), COLOR.oro, { p: [0, -largo * 0.42, 0.03], e: [0.8, 1.2, 1] }),
  ];
  const nx = Math.sin(giro);
  const nz = Math.cos(giro);
  for (const g of partes) {
    const pos = g.attributes.position;
    const onda = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const f = Math.min(1, -pos.getY(i) / largo);
      onda.set([nx * f, nz * f, -pos.getY(i) * 1.9 + pos.getX(i) * 1.6, p[0] * 0.7 + p[2] * 1.3], i * 4);
    }
    g.setAttribute('onda', new THREE.BufferAttribute(onda, 4));
    g.rotateY(giro).translate(...p);
  }
  // el palo no ondea
  const palo = cilindro(0.045, 0.045, ancho * 1.25, 6, COLOR.cueroOscuro, { p: [0, 0.02, 0], r: [0, 0, Math.PI / 2] });
  const pomos = [-1, 1].map((s) => rombo(0.09, COLOR.oro, { p: [s * ancho * 0.65, 0.02, 0] }));
  for (const g of [palo, ...pomos]) {
    g.setAttribute('onda', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
    g.rotateY(giro).translate(...p);
    partes.push(g);
  }
  return partes;
}

function estandartes(a: Arena, uniformes: Record<string, { value: number }>): THREE.Mesh {
  const piezas: THREE.BufferGeometry[] = [];
  const n = cuantas(a, 12, 5, a.personas === 3 ? 6 : 4);
  const fondo = fondoDe(a) - 0.4;
  for (let i = 0; i < n; i++) {
    const c = sobreElipse(((i + 0.5) / n) * PI2, a.semiejeX + fondo, a.semiejeZ + fondo);
    piezas.push(...estandarte(1.25, 3.1, [c.x, cimaDe(a) + 0.2, c.z], c.giro));
  }
  for (const q of a.puertas) for (const z of [-1, 1]) piezas.push(...estandarte(0.85, 2.5, enPuerta(q, -0.33, 5.2, z * 4.45), q.yaw));
  const mat = animado(materialPlano(), uniformes, 'attribute vec4 onda;\n', `
  {
    float o = sin(uReloj * 2.1 + onda.z + onda.w) * 0.17 + sin(uReloj * 3.7 + onda.z * 1.7 + onda.w) * 0.06 + 0.12;
    transformed.x += onda.x * o;
    transformed.z += onda.y * o;
  }`, 'estandarte');
  const m = new THREE.Mesh(fundir(piezas), mat);
  m.receiveShadow = true;
  return m;
}

function llamas(a: Arena, uniformes: Record<string, { value: number }>): THREE.Mesh {
  const piezas: THREE.BufferGeometry[] = [];
  for (const q of a.puertas) for (const z of [-1, 1]) {
    const en = (asoma: number, sube: number) => enPuerta(q, BRASERO.dentro - asoma, BRASERO.y + sube, z * BRASERO.lado);
    piezas.push(cono(0.27, 0.8, 6, 0xff7a2b, { p: en(0, 0.36) }), cono(0.18, 0.55, 5, 0xffc04a, { p: en(0.06, 0.25) }), cono(0.07, 0.25, 5, 0xfff0b0, { p: en(0.12, 0.13) }));
  }
  return new THREE.Mesh(fundir(piezas), animado(new THREE.MeshBasicMaterial({ vertexColors: true }), uniformes, '', `
  {
    float h = max(0.0, position.y - 6.98);
    float f = position.z * 3.0 + position.x;
    transformed.x += sin(uReloj * 9.0 + f + h * 6.0) * 0.14 * h;
    transformed.z += cos(uReloj * 7.3 + f + h * 5.0) * 0.14 * h;
    transformed.y += h * (0.16 * sin(uReloj * 12.0 + f) + 0.1 * sin(uReloj * 19.0 + f));
  }`, 'llama'));
}

/** Motas que flotan al sol: pocas y pequeñas, para no estorbar la mira. */
function polvo(a: Arena, uniformes: Record<string, { value: number }>): THREE.InstancedMesh {
  const total = Math.round((70 * a.semiejeX * a.semiejeZ) / (ARENA.semiejeX * ARENA.semiejeZ));
  const azar = azarCon(5);
  const mat = animado(new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0.55, depthWrite: false }), uniformes, '', `
  {
    vec3 b = instanceMatrix[3].xyz;
    float t = uReloj * 0.12 + b.x * 0.31 + b.z * 0.17;
    transformed *= smoothstep(0.0, 0.2, fract(t)) * smoothstep(1.0, 0.7, fract(t));
    transformed += vec3(sin(t * 5.0 + b.z) * 0.8, fract(t) * 1.7, cos(t * 4.0 + b.x) * 0.8);
  }`, 'polvo');
  const m = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.022), mat, total);
  const o = new THREE.Object3D();
  for (let i = 0; i < total; i++) {
    const t = azar() * PI2;
    const r = Math.sqrt(azar());
    o.position.set(Math.cos(t) * r * (a.semiejeX - 2), 0.4 + azar() * 3, Math.sin(t) * r * (a.semiejeZ - 1.5));
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  }
  m.frustumCulled = false;
  return m;
}

/** `atardecer`: el cielo del menú, para los selectores. */
export function crearAmbiente(atardecer = false, a: Arena = ARENA) {
  const uniformes = { uReloj: { value: 0 }, uAnimo: { value: 0 } };
  const grupo = new THREE.Group();
  const nube = nubes();
  const gente = publico(a, uniformes);
  const llenos = gente.map((m) => m.count);
  const motas = polvo(a, uniformes);
  grupo.add(cielo(atardecer), nube, ...gente, estandartes(a, uniformes), llamas(a, uniformes), motas);
  const reducido = movimientoReducido();
  let animo = 0;
  return {
    grupo,
    /** Calidad baja: la mitad del público y sin polvo. */
    aligerar(si: boolean) {
      gente.forEach((m, i) => { m.count = si ? Math.ceil(llenos[i] / 2) : llenos[i]; });
      motas.visible = !si;
    },
    /** El público reacciona: 0..1. */
    animar(cuanto: number) { animo = Math.min(1, Math.max(animo, cuanto)); },
    actualizar(dt: number) {
      uniformes.uReloj.value += dt * (reducido ? 0.35 : 1);
      animo = Math.max(0, animo - dt * 0.55);
      uniformes.uAnimo.value += ((reducido ? 0 : animo) - uniformes.uAnimo.value) * Math.min(1, dt * 7);
      nube.rotation.y += dt * 0.0035;
    },
  };
}
