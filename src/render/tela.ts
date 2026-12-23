// Material de caras planas cuyas telas se doblan en la GPU. Todas las figuras comparten programa.
import * as THREE from 'three';
import { COLOR, fundir, materialPlano } from './comun';

export interface Viento {
  /** Desplazamiento del borde libre de la tela, en metros y ejes del cuerpo. */
  tela: THREE.Vector3;
  /** Avance de la pierna derecha (x) e izquierda (y): empujan la falda. */
  piernas: THREE.Vector2;
  reloj: { value: number };
  /** 0..1: bajo de la falda recogido, para enseñar las botas. */
  recogida: { value: number };
}

const CABECERA = `
attribute vec2 tela;
uniform vec3 uTela;
uniform vec2 uPiernas;
uniform float uReloj;
uniform float uRecogida;
`;
const DOBLEZ = `
#include <begin_vertex>
{
  vec3 d = uTela * tela.x * tela.x;
  d.x += sin(uReloj * 2.7 + position.y * 7.0 + position.z * 3.0) * 0.012 * tela.x;
  d.z += cos(uReloj * 3.3 + position.y * 8.0 + position.x * 9.0) * 0.022 * tela.x;
  d.y += dot(d.xz, d.xz) * 0.55;
  float p = mix(uPiernas.x, uPiernas.y, smoothstep(-0.14, 0.14, position.x));
  d.z += p * tela.y * smoothstep(-0.12, 0.2, position.z * sign(p));
  d.y += uRecogida * tela.y * 0.25;
  transformed += d;
}
`;

function doblar(m: THREE.Material, v: Viento, clave: string) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTela = { value: v.tela };
    s.uniforms.uPiernas = { value: v.piernas };
    s.uniforms.uReloj = v.reloj;
    s.uniforms.uRecogida = v.recogida;
    s.vertexShader = CABECERA + s.vertexShader.replace('#include <begin_vertex>', DOBLEZ);
  };
  m.customProgramCacheKey = () => clave;
}

export function crearTelas() {
  const viento: Viento = { tela: new THREE.Vector3(), piernas: new THREE.Vector2(), reloj: { value: 0 }, recogida: { value: 0 } };
  const material = materialPlano();
  const sombra = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  doblar(material, viento, 'tela');
  doblar(sombra, viento, 'tela-sombra');
  // solo profundidad: con la figura translúcida, evita que se le vean las piezas de dentro
  const previo = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, transparent: true });
  doblar(previo, viento, 'tela-previa');

  /** Peso de cada vértice: x = ondea con el viento, y = la empujan las piernas. */
  function pesar(g: THREE.BufferGeometry, peso: (y: number) => [number, number]) {
    const p = g.attributes.position;
    const t = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) t.set(peso(p.getY(i)), i * 2);
    g.setAttribute('tela', new THREE.BufferAttribute(t, 2));
    return g;
  }

  return {
    viento, material, sombra, previo,
    malla(partes: { rigido?: THREE.BufferGeometry[]; falda?: THREE.BufferGeometry[]; capa?: THREE.BufferGeometry[]; punta?: THREE.BufferGeometry[] }) {
      const rampa = (y: number, y0: number, y1: number) => Math.min(1, Math.max(0, (y0 - y) / (y0 - y1)));
      const g = fundir([
        ...(partes.rigido ?? []).map((x) => pesar(x, () => [0, 0])),
        ...(partes.falda ?? []).map((x) => pesar(x, (y) => [rampa(y, 0.62, 0.1) * 0.5, rampa(y, 0.6, 0.18)])),
        ...(partes.capa ?? []).map((x) => pesar(x, (y) => [rampa(y, 1.02, 0.15), 0])),
        ...(partes.punta ?? []).map((x) => pesar(x, (y) => [Math.min(0.7, Math.max(0, (y - 0.25) * 1.1)), 0])),
      ]);
      const m = new THREE.Mesh(g, material);
      m.customDepthMaterial = sombra;
      m.castShadow = m.receiveShadow = true;
      return m;
    },
  };
}
export type Telas = ReturnType<typeof crearTelas>;
