// Animación del gólem: pesado, con mucha anticipación y golpes secos. Al caer se desmorona.
import * as THREE from 'three';
import { COLOR, Muelle, malla as fundirMalla, materialPlano, movimientoReducido, pieza, suave } from '../comun';
import { Pata } from './articulacion';
import { modelarGolem } from './golem';
import { roca, velarMonstruo } from './modelador';
import type { Fase, FiguraMonstruo } from './figura';
import type { AccionMonstruo, EstadoMonstruo } from '../../contratos';
import type { Contexto } from '../efectos/base';

/** Brazos: h = giro del hombro (negativo, hacia delante y arriba), s = separación, c = codo. `i` = izquierdo (+X), `d` = derecho. */
const REPOSO = {
  y: 0, z: 0, cab: 0.1, gui: 0, rol: 0,
  ih: -0.12, is: 0.06, ic: -0.22, dh: -0.12, ds: 0.06, dc: -0.22,
  cx: -0.06, cy: 0, pie: 0, carga: 0,
};
type Pose = typeof REPOSO;
type Canal = keyof Pose;
const CANALES = Object.keys(REPOSO) as Canal[];
const dos = (h: number, s: number, c: number): Partial<Pose> => ({ ih: h, dh: h, is: s, ds: s, ic: c, dc: c });

const POSES: Partial<Record<AccionMonstruo, (fase: Fase, p: number, t: number) => Partial<Pose>>> = {
  // levanta la pierna y los dos puños: la silueta crece antes de caer
  pisoton: (f, p) => (f === 'aviso' ? { ...dos(-2.5 * suave(p * 1.3), 0.5, -0.35), cab: -0.24 * suave(p), pie: suave(p * 1.2), rol: -0.13 * suave(p), y: 0.12 * suave(p), carga: p, cx: 0.2 }
    : f === 'activa' ? { ...dos(-0.75, 0.42, -0.2), cab: 0.42, y: -0.36, pie: 0, carga: 1, cx: -0.3 }
      : { ...dos(-0.4, 0.3, -0.3), cab: 0.22, y: -0.18 * (1 - p) }),
  // arranca un bloque del suelo y lo alza sobre la cabeza
  roca: (f, p) => {
    if (f === 'aviso') return p < 0.42 ? { cab: 0.62, y: -0.42, gui: 0.25, dh: -0.75, ds: 0.12, dc: -0.1, ih: 0.5, is: 0.35, ic: -0.5, cx: -0.35 }
      : { cab: -0.2, gui: -0.42, y: 0, dh: -2.75, ds: 0.22, dc: -0.35, ih: -1.15, is: 0.1, ic: -0.15, carga: (p - 0.42) / 0.58, cx: 0.12 };
    return f === 'activa' ? { cab: 0.42, gui: 0.5, y: -0.16, z: 0.25, dh: -0.85, ds: 0, dc: -0.05, ih: 0.65, is: 0.4, ic: -0.4, cx: -0.3 } : { cab: 0.2, gui: 0.2 * (1 - p) };
  },
  // agacha la cabeza, cruza los brazos por delante y escarba
  embestida: (f, p) => (f === 'aviso' ? { ...dos(-0.95 * suave(p * 2), -0.12, -1.15), cab: 0.46 * suave(p * 2), y: -0.34, z: -0.45 * suave(p), carga: p * 0.7, cx: -0.42 }
    : f === 'activa' ? { ...dos(-1.15, -0.14, -1.0), cab: 0.58, y: -0.24, z: 0.35, carga: 0.8, cx: -0.5 } : { ...dos(-0.5, 0.3, -0.5), cab: -0.12 * (1 - p), z: -0.2 }),
  // golpea el suelo con los dos puños, uno tras otro, y el techo responde
  lluvia: (f, p, t) => (f === 'aviso' ? { ...dos(-2.8 * suave(p * 1.3), 0.28, -0.3), cab: -0.3 * suave(p), carga: p, cx: 0.35 }
    : f === 'activa' ? { ih: -1.1 - Math.max(0, Math.sin(t * 11)) * 0.9, dh: -1.1 - Math.max(0, -Math.sin(t * 11)) * 0.9, is: 0.1, ds: 0.1, ic: -0.1, dc: -0.1, cab: 0.55, y: -0.4, carga: 1, cx: -0.45 } : { cab: 0.25 }),
  // se golpea el pecho y se abre
  rugido: (f, p, t) => (f === 'aviso' ? { ih: -0.9, dh: -0.9, is: -0.32, ds: -0.32, ic: -1.5 - Math.max(0, Math.sin(t * 16)) * 0.35, dc: -1.5 - Math.max(0, -Math.sin(t * 16)) * 0.35, cab: 0.05, cx: 0.1, carga: p * 0.7 }
    : f === 'activa' ? { ...dos(-0.7, 1.15, -0.5), cab: -0.34, y: 0.06, cx: 0.4 + Math.sin(t * 40) * 0.03, carga: 1 } : {}),
  aturdido: (_f, _p, t) => ({ ...dos(-0.55, 0.12, -0.1), cab: 0.55 + Math.sin(t * 2.4) * 0.04, rol: Math.sin(t * 2.4) * 0.09, y: -0.5, cx: -0.25, cy: Math.sin(t * 2.4 + 0.6) * 0.35, carga: 0 }),
};

const PASO = 0.62;

export function crearGolem(): FiguraMonstruo {
  const { grupo, malla, huesos: h, luz } = modelarGolem();
  const reducido = movimientoReducido();
  const pose: Pose = { ...REPOSO };
  const meta: Pose = { ...REPOSO };
  const caderaY = h.cadera.position.clone();
  const hombros = h.brazos.map((b) => b.hombro.position.clone());
  const cuello = h.cabeza.position.clone();
  const patas = h.piernas.map((q, i) => ({ ik: new Pata(q.muslo, q.rodilla, q.pie), fase: i * 0.5, x: i ? -1 : 1, sitio: q.muslo.position.clone().add(q.rodilla.position).add(q.pie.position).add(caderaY) }));
  // bloque que arranca del suelo; va en la mano derecha
  const bloque = fundirMalla([pieza(roca(1.25, 1.15, 1.2, 91, 30), COLOR.piedraOscura, { vario: 0.12 }), pieza(roca(0.7, 0.4, 0.6, 37, 18), COLOR.piedraClara, { p: [0.2, 0.42, 0.1], vario: 0.08 })], materialPlano());
  bloque.position.set(0, -0.95, 0.45);
  bloque.visible = false;
  h.brazos[1].mano.add(bloque);
  const velarCuerpo = velarMonstruo(malla, 0.95, luz);

  let reloj = 0;
  let ciclo = 0;
  let camina = 0;
  let caido = 0;
  let destello = 0;
  let trueno = 0;
  let suelta = false;
  let pisada = [false, false];
  let hundido = false;
  const bote = new Muelle(210, 15);
  const latigo = new Muelle(110, 10);
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const qPie = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const polo = new THREE.Vector3(0, 0, 1);

  const polvo = (c: Contexto, x: number, z: number, n: number, rapidez: number, tam = 0.3) =>
    c.particulas.emitir(x, 0.15, z, { n, forma: 'nube', color: 0xf0d3a0, color2: 0xdcb585, rapidez, vida: 0.7, tam, peso: -0.2, roce: 2.5, radio: 0.4 });

  return {
    grupo, malla,
    velar(alfa) {
      velarCuerpo(alfa);
      const m = bloque.material as THREE.Material;
      if (m.transparent !== alfa < 1) { m.transparent = alfa < 1; m.needsUpdate = true; }
      m.opacity = alfa;
    },
    golpear(cantidad) { destello = 1; bote.v -= Math.min(0.9, 0.2 + cantidad * 0.016); latigo.v += (Math.random() - 0.5) * Math.min(2, 0.5 + cantidad * 0.03); },
    furia() { trueno = 1; },
    lanza() { suelta = true; },
    animar(e: EstadoMonstruo, dt: number, c: Contexto) {
      reloj += dt;
      const hacia = (ritmo: number) => 1 - Math.exp(-dt * ritmo);
      const muerto = e.reaparece > 0;
      const respira = Math.sin(reloj * 1.2);
      const { accion } = e;
      const p = accion && accion.total > 0 ? THREE.MathUtils.clamp(1 - accion.restante / accion.total, 0, 1) : 1;
      for (const k of CANALES) meta[k] = REPOSO[k];
      const sen = Math.sin(e.yaw);
      const cos = Math.cos(e.yaw);
      const adelante = e.vel.x * sen + e.vel.z * cos;
      const lado = e.vel.x * cos - e.vel.z * sen;
      const rapidez = muerto || !e.enSuelo ? 0 : Math.hypot(adelante, lado);
      camina += (Math.min(1, rapidez / 1.2) - camina) * hacia(9);
      const onda = Math.sin(ciclo * Math.PI * 2);
      meta.ih += onda * 0.38 * camina;
      meta.dh -= onda * 0.38 * camina;
      meta.gui = onda * -0.12 * camina;
      meta.rol = Math.cos(ciclo * Math.PI * 2) * 0.06 * camina;
      if (accion && !muerto) Object.assign(meta, POSES[accion.id]?.(accion.fase, p, reloj));
      if (muerto) {
        caido = Math.min(1, caido + dt / 2);
        const t = suave(caido / 0.4);
        Object.assign(meta, { ...dos(-0.5, 0.1, -0.1), y: -0.62 * t, cab: 0.75 * t, cx: -0.2, carga: 0 });
      } else caido = 0;
      const vivo = accion?.fase === 'activa' ? 26 : accion?.id === 'rugido' || accion?.id === 'lluvia' ? 16 : 8;
      for (const k of CANALES) pose[k] += (meta[k] - pose[k]) * hacia(vivo);
      bote.paso(0, dt);
      latigo.paso(0, dt);

      // el bloque: asoma al hundir la mano y se va con el lanzamiento
      const agarra = accion?.id === 'roca' && accion.fase === 'aviso' && p > 0.34;
      if (!agarra) suelta = false;
      if (agarra && !bloque.visible) { c.particulas.emitir(e.pos.x + sen * 1.5 - cos * 1.2, 0.3, e.pos.z + cos * 1.5 + sen * 1.2, { n: 14, forma: 'roca', color: COLOR.piedra, color2: COLOR.piedraOscura, rapidez: 5, vida: 1, tam: 0.14, peso: 12, radio: 0.4 }); }
      bloque.visible = agarra && !suelta;
      if (agarra) bloque.scale.setScalar(Math.min(1, 0.4 + (p - 0.34) * 6));

      const paso = 1.5 + rapidez * 0.2;
      ciclo = (ciclo + (rapidez * dt) / paso) % 1;
      grupo.position.set(e.pos.x, e.pos.y, e.pos.z);
      grupo.rotation.y = e.yaw;
      h.cadera.position.set(caderaY.x, caderaY.y + pose.y + bote.x * 0.8 + camina * (Math.cos(ciclo * Math.PI * 4) * 0.06 - 0.05), caderaY.z + pose.z);
      h.cadera.rotation.set(pose.cab * 0.25, pose.gui * 0.3, pose.rol + latigo.x * 0.06, 'YXZ');
      h.torso.rotation.set(pose.cab * 0.75 + respira * 0.015 + bote.x * 0.2, pose.gui * 0.8, latigo.x * 0.08, 'YXZ');
      h.cabeza.rotation.set(pose.cx - pose.cab * 0.4 - respira * 0.015, pose.cy + Math.sin(reloj * 0.5) * 0.08 - pose.gui * 0.7, 0);
      h.brazos.forEach((b, i) => {
        const s = i ? -1 : 1;
        const [a, sep, cod] = i ? [pose.dh, pose.ds, pose.dc] : [pose.ih, pose.is, pose.ic];
        b.hombro.rotation.set(a - respira * 0.02, 0, s * (sep + respira * 0.012), 'ZXY');
        b.codo.rotation.x = cod;
        b.mano.rotation.x = 0.12 - cod * 0.3;
        b.hombro.position.copy(hombros[i]);
      });

      // ---- piernas
      h.cadera.updateMatrix();
      inv.copy(h.cadera.matrix).invert();
      const zancada = paso * PASO * 0.5;
      const dx = rapidez > 0.05 ? lado / rapidez : 0;
      const dz = rapidez > 0.05 ? adelante / rapidez : 1;
      patas.forEach((k, i) => {
        const u = (ciclo + k.fase) % 1;
        let s: number;
        let sube = 0;
        if (u < PASO) s = zancada * (1 - (2 * u) / PASO);
        else { const t = (u - PASO) / (1 - PASO); s = zancada * (2 * suave(t) - 1); sube = Math.sin(t * Math.PI) * 0.36; }
        const pisa = u < PASO;
        if (pisa && !pisada[i] && camina > 0.5) { bote.v -= 0.5; polvo(c, e.pos.x + cos * k.x * 0.65 + sen * 0.6, e.pos.z - sen * k.x * 0.65 + cos * 0.6, 3, 1.8); }
        pisada[i] = pisa;
        v.copy(k.sitio);
        v.x += dx * s * camina;
        v.z += dz * s * camina;
        v.y += sube * camina;
        if (!i) { v.y += pose.pie * 0.75; v.z += pose.pie * 0.35; }
        if (accion?.id === 'embestida' && accion.fase === 'aviso' && i) { const t = (reloj * 2.2) % 1; v.z -= t < 0.5 ? suave(t * 2) * 0.55 : (1 - suave(t * 2 - 1)) * 0.55; if (t > 0.5) v.y += Math.sin((t - 0.5) * Math.PI * 2) * 0.22; }
        v.applyMatrix4(inv);
        q.copy(h.cadera.quaternion).invert().multiply(qPie.setFromEuler(euler.set(sube * 0.6 * camina + (i ? 0 : pose.pie * -0.25), 0, 0)));
        k.ik.llevar(v, polo, q);
      });

      // ---- se desmorona: la cabeza rueda y los brazos se sueltan
      if (caido > 0) {
        const cae = (desde: number) => Math.min(1, Math.max(0, (caido - desde) / 0.22)) ** 2;
        const b1 = cae(0.42);
        const b2 = cae(0.52);
        const cab = cae(0.6);
        // en ejes del torso, que ya está vencido hacia delante
        h.brazos[0].hombro.position.y -= b1 * 1.35; h.brazos[0].hombro.position.x += b1 * 0.35;
        h.brazos[1].hombro.position.y -= b2 * 1.35; h.brazos[1].hombro.position.x -= b2 * 0.35;
        h.brazos[0].hombro.rotation.z += b1 * 0.9; h.brazos[1].hombro.rotation.z -= b2 * 0.9;
        // rueda hasta la arena, delante del cuerpo
        h.torso.updateMatrix();
        inv.multiplyMatrices(h.cadera.matrix, h.torso.matrix).invert();
        v.set(0.75, 0.42, 2.15).applyMatrix4(inv);
        h.cabeza.position.copy(cuello).lerp(v, cab);
        h.cabeza.rotation.set(pose.cx - cab * 0.9, 0.5 * cab, 0.55 * cab);
        if (!hundido && caido > 0.6) {
          hundido = true;
          c.particulas.emitir(e.pos.x, 1.4, e.pos.z, { n: 46, forma: 'roca', color: 0x7b6f70, color2: 0xf0dcb8, rapidez: 6, vida: 1.8, tam: 0.24, peso: 13, radio: 1.2 });
          polvo(c, e.pos.x, e.pos.z, 24, 6, 0.55);
          c.onda({ x: e.pos.x, y: 0, z: e.pos.z }, 0xf0d3a0, 5, 0.6);
        }
      } else { hundido = false; h.cabeza.position.copy(cuello); }

      destello = Math.max(0, destello - dt * 8);
      trueno = Math.max(0, trueno - dt * 0.9);
      const late = reducido ? 0 : Math.sin(reloj * (5 + e.furia * 4)) * 0.12 * e.furia;
      luz.base.value = (0.6 + respira * 0.15 + e.furia * 0.5 + late + trueno * 1.5) * (muerto ? Math.max(0, 1 - caido * 1.8) : accion?.id === 'aturdido' ? 0.25 + Math.max(0, Math.sin(reloj * 19)) * 0.3 : 1);
      luz.carga.value = pose.carga;
      luz.apaga.value = muerto ? suave((caido - 0.35) / 0.45) : 0;
      luz.golpe.value = destello * (reducido ? 0.4 : 1);
    },
  };
}
