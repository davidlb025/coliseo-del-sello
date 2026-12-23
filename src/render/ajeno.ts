// Lo que lanza un rival en un duelo, señalado sin tocar el color de su elemento: un aro oscuro con dientes ceñido a sus
// proyectiles y una línea en el borde de arriba de sus estructuras. Es el lenguaje de las zonas enemigas.
import * as THREE from 'three';
import { fundir, pieza } from './comun';
import type { EstadoMundo, EstadoProyectil } from '../contratos';

const FILO = 0x1d0a14;
const DIENTE = 0xff3348;
const DIENTES = 8;
const TOPE = 96;
/** Grosor de la línea de las estructuras. */
const GRUESO = 0.07;
/** La piedra acaba a alturas desiguales: la línea la ciñe algo por debajo del borde y por fuera. */
const BAJA = 0.22;
const ASOMA = 0.12;
/** Más cerca que esto de quien mira, el aro se va desvaneciendo: ahí ya solo estorba. */
const CERCA = 4;
const LEJOS = 9;
/** En una ráfaga, el aro entero lo lleva el que va delante; los que siguen a menos de esto, casi nada. */
const RAFAGA = 4;
const SEGUIDOR = 0.22;

/** Aro en el plano XY con el borde de dentro a radio 1. */
const geoAro = () => fundir([
  pieza(new THREE.RingGeometry(1, 1.09, 28), FILO, {}),
  ...Array.from({ length: DIENTES }, (_, i) => {
    const a = (i / DIENTES) * Math.PI * 2;
    return pieza(new THREE.CircleGeometry(0.12, 3), DIENTE, { p: [Math.cos(a) * 1.12, Math.sin(a) * 1.12, 0.002], r: [0, 0, a] });
  }),
]);
/** Banda vertical alrededor de algo redondo: se ve desde cualquier lado. */
const geoCerco = () => pieza(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), DIENTE, {});

export function crearAjeno(escena: THREE.Scene, camara: THREE.Camera, medioDibujado: (id: number) => number) {
  const nueva = (g: THREE.BufferGeometry, conVelo: boolean) => {
    const pintura = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: conVelo, depthWrite: !conVelo });
    const velo = new THREE.InstancedBufferAttribute(new Float32Array(TOPE).fill(1), 1);
    if (conVelo) {
      g.setAttribute('velo', velo);
      pintura.onBeforeCompile = (s) => {
        s.vertexShader = `attribute float velo;\nvarying float vVelo;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvVelo = velo;');
        s.fragmentShader = `varying float vVelo;\n${s.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vVelo;');
      };
      pintura.customProgramCacheKey = () => 'ajeno';
    }
    const m = new THREE.InstancedMesh(g, pintura, TOPE);
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 2;
    escena.add(m);
    return { m, velo };
  };
  const aros = nueva(geoAro(), true);
  const barras = nueva(pieza(new THREE.BoxGeometry(1, 1, 1), DIENTE, {}), false);
  const cercos = nueva(geoCerco(), false);
  const o = new THREE.Object3D();
  const poner = ({ m, velo }: typeof aros, alfa = 1) => {
    if (m.count >= TOPE) return;
    o.updateMatrix();
    velo.setX(m.count, alfa);
    m.setMatrixAt(m.count++, o.matrix);
  };
  const lejosDe = (p: EstadoProyectil) => camara.position.distanceTo(p.pos as THREE.Vector3);
  let reloj = 0;

  return (estado: EstadoMundo, dt: number): void => {
    reloj += dt;
    for (const x of [aros, barras, cercos]) x.m.count = 0;
    const mio = estado.jugador.id;
    for (const p of estado.proyectiles) {
      if (p.dueno === mio) continue;
      const lejos = lejosDe(p);
      let alfa = 0.9 * THREE.MathUtils.smoothstep(lejos, CERCA, LEJOS);
      const sigue = estado.proyectiles.some((q) => q.id !== p.id && q.dueno === p.dueno && q.hechizo === p.hechizo
        && Math.hypot(q.pos.x - p.pos.x, q.pos.y - p.pos.y, q.pos.z - p.pos.z) < RAFAGA && (lejosDe(q) < lejos || (lejosDe(q) === lejos && q.id < p.id)));
      if (sigue) alfa *= SEGUIDOR;
      if (alfa < 0.02) continue;
      o.position.set(p.pos.x, p.pos.y, p.pos.z);
      o.quaternion.copy(camara.quaternion); // de cara a quien mira
      o.rotateZ(reloj * 1.5);
      o.scale.setScalar(Math.max(p.radio, medioDibujado(p.id)));
      poner(aros, alfa);
    }
    for (const e of estado.estructuras) {
      if (e.dueno === mio || e.hechizo === 'fuego-fatuo') continue; // la copia lleva la marca de su mago
      const f = e.forma;
      if (f.tipo === 'cilindro' || f.tipo === 'esfera') {
        // en una cúpula, cerca de lo alto
        const [alto, radio] = f.tipo === 'cilindro' ? [f.alto - BAJA, f.radio] : [f.radio * 0.8, f.radio * 0.6];
        o.position.set(e.pos.x, e.pos.y + alto, e.pos.z);
        o.rotation.set(0, 0, 0);
        o.scale.set(radio + ASOMA, GRUESO, radio + ASOMA);
        poner(cercos);
        continue;
      }
      const [s, c] = [Math.sin(e.yaw), Math.cos(e.yaw)];
      const barra = (x: number, y: number, z: number, largo: number, ancho: number, cuesta = 0) => {
        o.position.set(e.pos.x + x * c + z * s, e.pos.y + y, e.pos.z - x * s + z * c);
        o.rotation.set(cuesta, e.yaw, 0, 'YXZ');
        o.scale.set(largo, GRUESO, ancho);
        poner(barras);
      };
      const medio = f.ancho / 2 + ASOMA;
      if (f.tipo === 'caja') {
        const fondo = f.fondo / 2 + ASOMA;
        for (const l of [-1, 1]) { barra(0, f.alto - BAJA, l * fondo, medio * 2 + GRUESO, GRUESO); barra(l * medio, f.alto - BAJA, 0, GRUESO, fondo * 2); }
      } else {
        for (const l of [-1, 1]) barra(l * medio, f.alto / 2, f.largo / 2, GRUESO, Math.hypot(f.largo, f.alto), -Math.atan2(f.alto, f.largo));
        barra(0, f.alto, f.largo, medio * 2 + GRUESO, GRUESO);
      }
    }
    for (const { m, velo } of [aros, barras, cercos]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = velo.needsUpdate = true; }
  };
}
