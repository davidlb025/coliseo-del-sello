// Animación de los dragones. Cada acción dice hacia qué pose va; los canales la siguen con inercia y nunca saltan.
// La cabeza va al punto que marca la simulación; patas y cuello se resuelven por cinemática inversa.
import * as THREE from 'three';
import { Muelle, movimientoReducido, suave } from '../comun';
import { Cuello, Pata } from './articulacion';
import { modelarDragon } from './dragon';
import { velarMonstruo } from './modelador';
import type { Contexto } from '../efectos/base';
import type { AccionMonstruo, EstadoMonstruo } from '../../contratos';

import type { Fase, FiguraMonstruo } from './figura';

const REPOSO = {
  y: 0, z: 0, cab: 0, gui: 0, rol: 0,                   // cuerpo: altura, avance, cabeceo, guiñada, ladeo
  alza: 0.72, tiende: -0.85, abre: 0, bate: 0,          // alas: levantadas, tendidas, abiertas (0 recogidas, 1 abiertas), aleteo
  colaY: 0.13, colaX: 0, colaOnda: 0.07,                // cola: curva por hueso, elevación, vaivén
  boca: 0.07, mira: 0.05, recoge: 0, carga: 0,          // mandíbula, cabeceo de la cabeza, patas recogidas, luz
  hd: 3.0, ha: 3.9, hl: 0,                              // cabeza si la simulación no la coloca
};
type Pose = typeof REPOSO;
type Canal = keyof Pose;
const CANALES = Object.keys(REPOSO) as Canal[];

/** Pose de cada acción; `p` = progreso de la fase, 0..1. */
const POSES: Partial<Record<AccionMonstruo, (fase: Fase, p: number, t: number) => Partial<Pose>>> = {
  aliento: (f, p, t) => (f === 'aviso'
    // se echa atrás e hincha el pecho mientras la luz sube a la boca
    ? { z: -0.35 * suave(p), cab: -0.2 * suave(p), alza: 0.72 + 0.4 * suave(p), abre: 0.45 * suave(p), carga: p, boca: p > 0.8 ? 0.4 : 0.02, mira: -0.25 * suave(p), hd: 2.2, ha: 4.4, colaX: 0.05 }
    : f === 'activa' ? { z: 0.2, cab: 0.12, alza: 0.95, abre: 0.6, bate: 0.08, carga: 1, boca: 0.72 + Math.sin(t * 40) * 0.03, mira: 0.22, hd: 3.6, ha: 2.9, y: -0.12 }
      : { boca: 0.2, carga: 0.3, mira: 0.2 }),
  embestida: (f, p, t) => (f === 'aviso'
    // se agazapa con las alas prietas y rasca la arena
    ? { y: -0.42 * suave(p * 2), z: -0.5 * suave(p), cab: 0.14, alza: 0.5, tiende: -0.55, abre: -0.35, mira: 0.12, hd: 3.5, ha: 2.3, colaX: 0.16, colaOnda: 0.16, boca: 0.02, carga: 0.25 }
    : f === 'activa' ? { y: -0.15, z: 0.35, cab: 0.1, alza: 0.28, tiende: -0.2, abre: -0.45, mira: 0.05, hd: 3.7, ha: 2.1, colaX: 0.05, colaY: 0, boca: 0.45, carga: 0.4 }
      : { z: -0.25, cab: -0.16 * (1 - p), alza: 1.05, abre: 0.7 * (1 - p), boca: 0.15 }),
  coletazo: (f, p) => {
    // la cola se enrosca a un lado y barre todo el alrededor
    if (f === 'aviso') return { gui: 0.55 * suave(p), rol: -0.1, y: -0.2, colaY: -0.13 - 0.42 * suave(p), colaX: 0.12, colaOnda: 0, alza: 1.0, abre: 0.1, mira: 0.1, hd: 2.7, ha: 3.3, boca: 0.2 };
    const s = suave(p);
    if (f === 'activa') return { gui: 0.55 - 1.2 * s, rol: 0.12, y: -0.25, colaY: -0.55 + 1.12 * s, colaX: 0.02, colaOnda: 0, alza: 1.1, abre: 0.3, hd: 2.7, ha: 3.3, boca: 0.4 };
    return { gui: -0.65 * (1 - s), colaY: 0.57 - 0.44 * s, colaOnda: 0.05 };
  },
  vuelo: (f, p) => (f === 'aviso'
    // toma impulso: baja, levanta las alas y despega con el batido
    ? (p < 0.6 ? { y: -0.5 * suave(p / 0.6), alza: 0.72 + 0.55 * suave(p / 0.6), tiende: -0.3, abre: 0.9, cab: 0.08, colaX: 0.05, hd: 3.0, ha: 3.6 }
      : { y: 0.25, alza: -0.35, tiende: -0.12, abre: 1, cab: -0.22, recoge: 0.3, colaX: -0.05, hd: 3.0, ha: 3.6 })
    : f === 'activa' ? { alza: 0.18, tiende: -0.12, abre: 1, bate: 0.72, cab: -0.24, recoge: 1, colaX: -0.05, colaOnda: 0.1, colaY: 0, mira: 0.38, hd: 3.2, ha: 3.2, boca: 0.15, carga: 0.35 }
      : { alza: 0.75, tiende: -0.5, abre: 1 - p, bate: 0.3 * (1 - p), cab: -0.3 * (1 - p), recoge: 0.35 * (1 - p), hd: 3.0, ha: 3.7 }),
  rugido: (f, p, t) => (f === 'aviso'
    ? { y: -0.3 * suave(p), cab: 0.1, alza: 0.5, abre: -0.2, mira: 0.35, hd: 3.4, ha: 3.0, boca: 0, carga: p * 0.6 }
    : f === 'activa' ? { cab: -0.3, z: -0.15, alza: 0.85 + Math.sin(t * 34) * 0.025, tiende: -0.75, abre: 1, mira: -0.42, hd: 2.4, ha: 4.7, boca: 0.85 + Math.sin(t * 46) * 0.04, colaX: 0.1, colaOnda: 0.14, carga: 1 }
      : { boca: 0.2, mira: 0.1 }),
  aturdido: (_f, _p, t) => ({ y: -0.35, cab: 0.12, rol: Math.sin(t * 2.6) * 0.06, alza: 0.18, tiende: -0.5, abre: 0.25, mira: 0.5, hd: 3.3, ha: 1.1, hl: Math.sin(t * 2.6) * 0.25, boca: 0.38, colaOnda: 0.02, colaY: 0.04 }),
};
/** Llama al cielo con las alas en alto: rayos y tornados se distinguen por el batir. */
const invoca = (giro: boolean) => (f: Fase, p: number, t: number): Partial<Pose> => (f === 'recupera' ? { boca: 0.2 } : {
  cab: -0.3, z: -0.2, tiende: giro ? -0.35 : -0.9, mira: -0.55, hd: 2.3, ha: 4.6, colaX: 0.12, carga: f === 'aviso' ? p : 1,
  alza: f === 'aviso' ? 0.72 + 0.6 * suave(p) : giro ? 0.75 : 0.95, abre: suave(f === 'aviso' ? p : 1),
  bate: giro ? 0.35 : 0, boca: f === 'activa' ? 0.75 : 0.1 + 0.03 * Math.sin(t * 30),
});
POSES.rayos = invoca(false);
POSES.tornados = invoca(true);

const GIRO_PLIEGUE = { brasas: [0.95, 0.72, 0.5, 0.3], tormenta: [1.25, 0.95, 0.65, 0.36] };
const PASO = 0.62; // parte del ciclo con la pata apoyada


export function crearDragon(tormenta: boolean): FiguraMonstruo {
  const { grupo, malla, huesos: h, luz } = modelarDragon(tormenta);
  const reducido = movimientoReducido();
  const pose: Pose = { ...REPOSO };
  const meta: Pose = { ...REPOSO };
  const pliegue = tormenta ? GIRO_PLIEGUE.tormenta : GIRO_PLIEGUE.brasas;
  const altoCuello = new Cuello([...h.cuello, h.cabeza]);
  const caderaY = h.cadera.position.clone();
  const patas = [
    ...h.delante.map((p, i) => ({ ...p, padre: 'pecho' as const, fase: i ? 0 : 0.5 })),
    ...h.detras.map((p, i) => ({ ...p, padre: 'cadera' as const, fase: i ? 0.5 : 0 })),
  ].map((p) => {
    const sitio = p.alto.position.clone().add(p.bajo.position).add(p.pie.position).add(caderaY);
    if (p.padre === 'pecho') sitio.add(h.pecho.position);
    // la articulación dobla hacia donde ya doblaba el modelo
    const linea = p.bajo.position.clone().add(p.pie.position).normalize();
    const polo = p.bajo.position.clone().addScaledVector(linea, -p.bajo.position.dot(linea)).normalize();
    return { ...p, ik: new Pata(p.alto, p.bajo, p.pie), sitio, polo, x: sitio.x < 0 ? -1 : 1 };
  });
  const ESPINA = tormenta ? 0.62 : 0.72; // de la articulación de la cabeza a su centro

  let reloj = Math.random() * 5;
  let ciclo = 0;
  let camina = 0;
  let caido = 0;
  let destello = 0;
  let trueno = 0;
  let enAire = false;
  let disparo = 0;
  let siguiente = 0;
  const bote = new Muelle(150, 13);
  const latigo = new Muelle(90, 9);
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const mCadera = new THREE.Matrix4();
  const mPecho = new THREE.Matrix4();
  const inv = new THREE.Matrix4();
  const qPecho = new THREE.Quaternion();
  const qCabeza = new THREE.Quaternion();
  const qTemp = new THREE.Quaternion();
  const qPie = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  function chispas(e: EstadoMonstruo, c: Contexto, dt: number) {
    siguiente -= dt;
    if (siguiente > 0 || e.reaparece > 0) return;
    siguiente = [0.16, 0.07, 0.035][e.furia];
    const k = Math.floor(Math.random() * 4);
    (k ? h.cuello[k] : h.pecho).getWorldPosition(v);
    c.particulas.emitir(v.x, v.y, v.z, tormenta
      ? { n: 1, color: 0xffffff, color2: 0x7fe8ff, rapidez: 2.5, vida: 0.25, tam: 0.06, estira: 3, peso: 0, radio: 0.7 }
      : { n: 1, color: 0xffeb9c, color2: 0xff5a1e, rapidez: 1, vida: 0.9, tam: 0.06, peso: -2, radio: 0.7, dir: { x: 0, y: 1, z: 0 }, abre: 0.6 });
  }

  return {
    grupo, malla, boca: h.cabeza, tormenta,
    velar: velarMonstruo(malla, 1.2, luz),
    golpear(cantidad) { destello = 1; bote.v -= Math.min(1.4, 0.35 + cantidad * 0.025); latigo.v += (Math.random() - 0.5) * Math.min(3, 0.8 + cantidad * 0.05); },
    furia() { trueno = 1; },
    lanza() { disparo = 1; },
    animar(e, dt, c) {
      reloj += dt;
      const hacia = (ritmo: number) => 1 - Math.exp(-dt * ritmo);
      const muerto = e.reaparece > 0;
      const prisa = 1 + e.furia * 0.15;
      const respira = Math.sin(reloj * 1.5 * prisa);
      const { accion } = e;
      const p = accion && accion.total > 0 ? THREE.MathUtils.clamp(1 - accion.restante / accion.total, 0, 1) : 1;

      // ---- pose
      for (const k of CANALES) meta[k] = REPOSO[k];
      if (tormenta) { meta.alza = 1.0; meta.tiende = -0.7; }
      const sen = Math.sin(e.yaw);
      const cos = Math.cos(e.yaw);
      const adelante = e.vel.x * sen + e.vel.z * cos;
      const lado = e.vel.x * cos - e.vel.z * sen;
      const rapidez = e.enSuelo && !muerto ? Math.hypot(adelante, lado) : 0;
      camina += (Math.min(1, rapidez / 1.5) - camina) * hacia(9);
      if (accion && !muerto) {
        const objetivo = POSES[accion.id]?.(accion.fase, p, reloj);
        if (objetivo) Object.assign(meta, objetivo);
      } else if (!e.enSuelo && !muerto) Object.assign(meta, POSES.vuelo!('activa', 1, reloj));
      disparo = Math.max(0, disparo - dt * 3.2);
      if (disparo > 0) { meta.boca = Math.max(meta.boca, 0.75 * disparo); meta.carga = Math.max(meta.carga, disparo); }
      if (muerto) {
        caido = Math.min(1, caido + dt / 1.9);
        const alza = suave(caido / 0.28) * (1 - suave((caido - 0.28) / 0.2)); // último rugido antes de desplomarse
        const cae = suave((caido - 0.3) / 0.35);
        Object.assign(meta, {
          y: -1.05 * cae + 0.1 * alza, cab: -0.3 * alza + 0.06 * cae, rol: 0.16 * cae, gui: 0.12 * cae,
          alza: 0.72 + 0.5 * alza - 0.78 * cae, tiende: -0.85 + 0.72 * cae, abre: 0.9 * Math.max(alza, cae * 0.8), bate: 0,
          colaY: 0.2, colaX: -0.05 * cae, colaOnda: 0.05 * (1 - cae), boca: 0.8 * alza + 0.22 * cae, mira: -0.5 * alza + 0.12 * cae,
          recoge: 0, carga: alza, hd: 3.0 - 0.6 * alza + 0.3 * cae, ha: 3.9 + 0.7 * alza - 3.3 * cae, hl: 0.9 * cae,
        });
      } else caido = 0;
      const vivo = accion?.fase === 'activa' ? 17 : 9;
      for (const k of CANALES) pose[k] += (meta[k] - pose[k]) * hacia(muerto ? 12 : vivo);

      // ---- aterrizaje y despegue
      const vuela = !e.enSuelo;
      if (vuela !== enAire && dt > 0) {
        enAire = vuela;
        if (!vuela) bote.v -= 2.6;
        c.onda({ x: e.pos.x, y: 0, z: e.pos.z }, 0xf0d3a0, 4, 0.5);
        c.particulas.emitir(e.pos.x, 0.3, e.pos.z, { n: 18, forma: 'nube', color: 0xf0d3a0, color2: 0xdcb585, rapidez: 5, vida: 0.8, tam: 0.42, peso: -0.3, roce: 2.5, radio: 1.4 });
      }
      bote.paso(0, dt);
      latigo.paso(0, dt);

      // ---- cuerpo
      const f = reloj * (vuela ? 7.2 : 5.5) * prisa;
      const batir = Math.sin(f) * pose.bate;
      ciclo = (ciclo + (rapidez * dt) / (1.7 + rapidez * 0.24)) % 1;
      const trote = camina * Math.cos(ciclo * Math.PI * 4) * 0.05;
      grupo.position.set(e.pos.x, e.pos.y, e.pos.z);
      grupo.rotation.y = e.yaw;
      h.cadera.position.set(caderaY.x, caderaY.y + pose.y + trote + bote.x * 0.8 + respira * 0.012 - batir * 0.28, caderaY.z + pose.z);
      euler.set(pose.cab + bote.x * 0.25, pose.gui, pose.rol + latigo.x * 0.12 + camina * Math.sin(ciclo * Math.PI * 2) * 0.035);
      h.cadera.quaternion.setFromEuler(euler);
      h.pecho.rotation.set(-pose.cab * 0.12, -pose.gui * 0.25, 0);
      h.pecho.scale.setScalar(1 + respira * 0.012 + pose.carga * 0.035);
      mCadera.compose(h.cadera.position, h.cadera.quaternion, w.set(1, 1, 1));
      mPecho.compose(h.pecho.position, h.pecho.quaternion, h.pecho.scale).premultiply(mCadera);

      // ---- patas: la apoyada retrocede lo que avanza el cuerpo
      const zancada = (1.7 + rapidez * 0.24) * PASO * 0.5;
      const dx = rapidez > 0.05 ? lado / rapidez : 0;
      const dz = rapidez > 0.05 ? adelante / rapidez : 1;
      const rasca = accion?.id === 'embestida' && accion.fase === 'aviso' ? 1 : 0;
      patas.forEach((q, i) => {
        const u = (ciclo + q.fase) % 1;
        let s: number;
        let sube = 0;
        if (u < PASO) s = zancada * (1 - (2 * u) / PASO);
        else { const t = (u - PASO) / (1 - PASO); s = zancada * (2 * suave(t) - 1); sube = Math.sin(t * Math.PI) * 0.42; }
        v.copy(q.sitio);
        v.x += dx * s * camina;
        v.z += dz * s * camina;
        v.y += sube * camina;
        if (rasca && i === 0) { const t = (reloj * 2.4) % 1; v.z += (t < 0.35 ? suave(t / 0.35) : 1 - suave((t - 0.35) / 0.4)) * 0.7 - 0.25; v.y += t < 0.35 ? Math.sin((t / 0.35) * Math.PI) * 0.3 : 0; }
        if (pose.recoge > 0.01) {
          v.y += pose.recoge * (q.padre === 'pecho' ? 0.85 : 0.35);
          v.z -= pose.recoge * (q.padre === 'pecho' ? 0.35 : 1.05);
        }
        if (caido > 0) { const a = suave((caido - 0.3) / 0.35); v.x += q.x * 0.55 * a; v.z += (q.padre === 'pecho' ? 0.5 : -0.2) * a; }
        inv.copy(q.padre === 'pecho' ? mPecho : mCadera).invert();
        v.applyMatrix4(inv);
        w.copy(q.polo);
        qTemp.copy(h.cadera.quaternion);
        if (q.padre === 'pecho') qTemp.multiply(h.pecho.quaternion);
        q.ik.llevar(v, w, qTemp.invert().multiply(qPie.setFromEuler(euler.set(pose.recoge * 0.9 + sube * 0.5 * camina, 0, 0))));
      });

      // ---- alas
      h.alas.forEach((a, i) => {
        const s = i ? -1 : 1;
        const cierra = 1 - pose.abre;
        a.hombro.rotation.set(pose.tiende + batir * 0.12, s * 0.1 * cierra, s * (pose.alza + respira * 0.02 + batir - bote.x * 0.25));
        a.codo.rotation.set(0, s * -0.3 * cierra, s * -Math.cos(f) * pose.bate * 0.35);
        a.aleta.rotation.y = s * 0.12 * cierra;
        a.dedos.forEach((d, k) => d.rotation.set(0, s * pliegue[k] * cierra, s * (-Math.cos(f - 0.5) * pose.bate * 0.4 + Math.sin(reloj * 1.1 + k) * 0.012)));
      });

      // ---- cola: cada hueso va con retraso
      h.cola.forEach((b, i) => {
        const onda = Math.sin(reloj * 1.6 * prisa - i * 0.55) * pose.colaOnda + Math.sin(ciclo * Math.PI * 2 - i * 0.5) * 0.09 * camina;
        b.rotation.set((i > 3 ? 0.06 : 0) + pose.colaX * (i < 3 ? 1 : 0.4) + pose.y * -0.05 - bote.x * 0.05, pose.colaY + onda + latigo.x * 0.05 - pose.gui * 0.08, 0);
      });

      // ---- cuello y cabeza
      if (e.cabeza && !muerto) {
        v.set(e.cabeza.pos.x - e.pos.x, e.cabeza.pos.y - e.pos.y, e.cabeza.pos.z - e.pos.z);
        const x = v.x * cos - v.z * sen;
        v.set(x, v.y, v.x * sen + v.z * cos);
        // lo guarda por si la simulación deja de darla
        pose.hl = v.x; pose.ha = v.y; pose.hd = v.z;
      } else v.set(pose.hl, pose.ha, pose.hd);
      v.y += respira * 0.03;
      const giroX = pose.mira + disparo * -0.25;
      euler.set(giroX, Math.atan2(v.x, Math.max(0.6, v.z - 1.1)), latigo.x * 0.15);
      qCabeza.setFromEuler(euler);
      v.sub(w.set(0, 0.02, ESPINA).applyQuaternion(qCabeza));
      v.applyMatrix4(inv.copy(mPecho).invert());
      qPecho.copy(h.cadera.quaternion).multiply(h.pecho.quaternion).invert();
      altoCuello.llevar(v, qCabeza.premultiply(qPecho));
      h.mandibula.rotation.x = pose.boca + respira * 0.02;

      // ---- luz
      destello = Math.max(0, destello - dt * 8);
      trueno = Math.max(0, trueno - dt * 0.9);
      const late = reducido ? 0 : Math.sin(reloj * (6 + e.furia * 4)) * 0.12 * e.furia;
      luz.base.value = muerto ? 0.6 * (1 - caido) : 0.6 + respira * 0.12 + e.furia * 0.45 + late + trueno * 1.5;
      luz.carga.value = muerto ? pose.carga * (1 - caido) : pose.carga;
      luz.fuerza.value = 2.2 + e.furia * 0.5;
      luz.apaga.value = muerto ? suave((caido - 0.35) / 0.45) : 0;
      luz.golpe.value = destello * (reducido ? 0.4 : 1);
      chispas(e, c, dt);
    },
  };
}

