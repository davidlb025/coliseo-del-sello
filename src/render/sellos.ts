// Los sellos de la sala: uno por plaza, grabado en la arena, que se enciende bajo los pies de quien está listo.
import * as THREE from 'three';
import { COLOR, fundir, pieza } from './comun';
import { POSA, SITIO } from './encuadre';

/** Del centro al borde de fuera. */
export const RADIO_SELLO = 0.74;
const ALTO_LUZ = 1.25;

const plano = (g: THREE.BufferGeometry, color: number, y = 0) => pieza(g, color, { r: [-Math.PI / 2, 0, 0], p: [0, y, 0] });
const anillo = (r0: number, r1: number, color: number, y = 0, lados = 40) => plano(new THREE.RingGeometry(r0, r1, lados, 1, Math.PI / 2), color, y);
/** El dibujo: dos anillos, el rombo del Coliseo y cuatro muescas. `g`, lo que engorda el trazo. */
function dibujo(color: number, g: number, y = 0): THREE.BufferGeometry[] {
  return [
    anillo(0.66 - g, 0.7 + g, color, y), anillo(0.52 - g / 2, 0.535 + g / 2, color, y), anillo(0.4 - g, 0.44 + g, color, y, 4),
    ...[0, 1, 2, 3].map((i) => {
      const a = ((i + 0.5) * Math.PI) / 2;
      return plano(new THREE.RingGeometry(0.035, 0.07 + g, 4).translate(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0), color, y);
    }),
  ];
}

/** Luz que sube por detrás del mago, sin velarlo, y se apaga arriba: suma sobre lo de detrás, así que el negro no se ve. */
function cortina(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.72, 0.68, ALTO_LUZ, 40, 8, true).translate(0, ALTO_LUZ / 2, 0);
  const c = new THREE.Color(COLOR.menta);
  const y = g.attributes.position;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: y.count }, (_, i) => {
    const f = Math.max(0, 1 - y.getY(i) / ALTO_LUZ) ** 3; // deprisa: en pantalla lo oscuro se aclara
    return [c.r * f, c.g * f, c.b * f];
  }).flat()), 3));
  return g;
}

export function crearSellos(escena: THREE.Scene) {
  const apagado = fundir(dibujo(0x2a2140, 0));
  const encendido = fundir([...dibujo(0x1d5a52, 0.022), ...dibujo(0xa8ffe0, 0, 0.004)]);
  const luz = cortina();
  const piedra = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false });
  const todos = Array.from({ length: 4 }, () => {
    const grupo = new THREE.Group();
    const base = new THREE.Mesh(apagado, piedra);
    const vivo = new THREE.Mesh(encendido, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false }));
    const sube = new THREE.Mesh(luz, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, blending: THREE.AdditiveBlending }));
    base.renderOrder = 1;
    vivo.renderOrder = 2;
    sube.renderOrder = 3;
    grupo.add(base, vivo, sube);
    grupo.rotation.y = POSA;
    grupo.visible = false;
    escena.add(grupo);
    return { grupo, vivo, sube };
  });
  return {
    /** `luz` de 0 a 1. */
    poner(i: number, visible: boolean, lado: number, lejos: number, cuanta: number): void {
      const { grupo, vivo, sube } = todos[i];
      grupo.visible = visible;
      grupo.position.set(SITIO.x + lejos, 0.03, SITIO.z + lado);
      // a cero siguen dibujándose: así el primero que se enciende no tiene nada que preparar
      vivo.material.opacity = cuanta;
      vivo.scale.setScalar(0.8 + 0.2 * cuanta);
      sube.material.opacity = cuanta * 0.75;
      sube.scale.y = Math.max(0.01, cuanta);
    },
    esconder(): void { for (const { grupo } of todos) grupo.visible = false; },
    quitar(): void {
      for (const { grupo, vivo, sube } of todos) { escena.remove(grupo); vivo.material.dispose(); sube.material.dispose(); }
      for (const g of [apagado, encendido, luz]) g.dispose();
      piedra.dispose();
    },
  };
}
