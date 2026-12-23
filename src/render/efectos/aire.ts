import * as THREE from 'three';
import { aro, bola, pieza, rombo, superficie } from '../comun';
import { PI, contorno, luz, malla, ondulante, rebote, ruido, velo, vigia, type Contexto, type Efectos, type Suceso } from './base';

export const AIRE = { blanco: 0xffffff, claro: 0xdffff2, menta: 0x9df5d3, hondo: 0x4fc7a0, polvo: 0xf0d3a0 };

/** Media luna tumbada en XZ con el filo hacia +Z. */
export function luna(radio: number, grueso: number, color: number, y = 0, arco = 1.15) {
  return superficie(12, 1, (u, v) => {
    const a = (u - 0.5) * 2 * arco;
    const r = radio - v * grueso * Math.cos((u - 0.5) * PI) ** 0.8;
    return [Math.sin(a) * r, y, Math.cos(a) * r - radio * 0.72];
  }, color);
}

export function rafagaAire({ pos, dir }: Suceso, c: Contexto, k = 1) {
  c.estrella(pos, AIRE.blanco, 0.6 * k, 0.13);
  c.aro(pos, AIRE.menta, 1.05 * k, 0.28);
  c.puerta(pos, dir, AIRE.claro, 0.7 * k, 0.22);
  c.particulas.emitir(pos.x, pos.y, pos.z, { n: Math.round(16 * k), color: AIRE.blanco, color2: AIRE.menta, rapidez: 8 * k, vida: 0.32, tam: 0.075, estira: 4.5, peso: 0, roce: 4 });
  if (pos.y < 1) c.particulas.emitir(pos.x, 0.12, pos.z, { n: 5, forma: 'nube', color: AIRE.polvo, rapidez: 2, vida: 0.5, tam: 0.18, peso: -0.4, roce: 3, radio: 0.3 });
}

/** Líneas de viento que salen de un punto. */
const vetas = (c: Contexto, x: number, y: number, z: number, n: number, dir: { x: number; y: number; z: number }, rapidez: number, abre = 0.15, radio = 0.3) =>
  c.particulas.emitir(x, y, z, { n, color: AIRE.blanco, color2: AIRE.menta, rapidez, vida: 0.32, tam: 0.065, estira: 7, peso: 0, dir, abre, radio });
const polvareda = (c: Contexto, x: number, z: number, n: number, rapidez = 2.4) =>
  c.particulas.emitir(x, 0.12, z, { n, forma: 'nube', color: AIRE.polvo, color2: 0xfff0d0, rapidez, vida: 0.5, tam: 0.18, peso: -0.4, roce: 3.5, radio: 0.3 });

const RAYO = { nucleo: 0xffffff, halo: 0xfff3a0, borde: 0x8fe9ff };
/** Descargas quebradas: tramos de caja recolocados en cada disparo, en una sola llamada por capa. */
export function crearRayos(escena: THREE.Object3D, c: Contexto) {
  const TRONCO = 26;
  const TRAMOS = TRONCO + 18;
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
  const capa = (color: number, op: number) => {
    const m = new THREE.InstancedMesh(geo, op < 1 ? velo(color, op) : new THREE.MeshBasicMaterial({ color }), TRAMOS);
    m.frustumCulled = false;
    m.visible = false;
    escena.add(m);
    return m;
  };
  const capas = [capa(RAYO.nucleo, 1), capa(RAYO.halo, 0.55), capa(RAYO.borde, 0.28)];
  const gruesos = [0.05, 0.14, 0.28];
  const o = new THREE.Object3D();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  const lado = new THREE.Vector3();
  const alto = new THREE.Vector3();
  const desde = new THREE.Vector3();
  const hasta = new THREE.Vector3();
  let vida = 0;
  let trazo = 0;
  const DURA = 0.3;

  function tramo(i: number, p: THREE.Vector3, q: THREE.Vector3, k: number) {
    capas.forEach((m, n) => {
      o.position.copy(p);
      o.lookAt(q);
      o.scale.set(gruesos[n] * k, gruesos[n] * k, p.distanceTo(q) + gruesos[n] * 0.3);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
  }
  function trazar() {
    d.subVectors(hasta, desde);
    const largo = d.length() || 1;
    d.divideScalar(largo);
    if (Math.abs(d.y) > 0.99) lado.set(1, 0, 0); // cae del cielo
    else lado.set(d.z, 0, -d.x).normalize();
    alto.crossVectors(d, lado);
    const amplio = Math.min(0.55, largo * 0.05);
    let ramas = TRONCO;
    a.copy(desde);
    for (let i = 0; i < TRONCO; i++) {
      const t = (i + 1) / TRONCO;
      const suelta = i === TRONCO - 1 ? 0 : amplio;
      b.copy(desde).addScaledVector(d, largo * t).addScaledVector(lado, (Math.random() - 0.5) * 2 * suelta).addScaledVector(alto, (Math.random() - 0.5) * 2 * suelta);
      tramo(i, a, b, 1);
      if (i % 4 === 2 && ramas + 2 < TRAMOS) {
        const p = b.clone();
        for (let k = 0; k < 3; k++) {
          const q2 = p.clone().addScaledVector(d, 0.35 + Math.random() * 0.4).addScaledVector(lado, (i % 8 === 2 ? 1 : -1) * (0.25 + Math.random() * 0.35)).addScaledVector(alto, (Math.random() - 0.4) * 0.6);
          tramo(ramas++, p, q2, 0.55 - k * 0.13);
          p.copy(q2);
        }
      }
      a.copy(b);
    }
    for (; ramas < TRAMOS; ramas++) tramo(ramas, hasta, hasta, 0.001);
    for (const m of capas) m.instanceMatrix.needsUpdate = true;
  }
  return {
    lanzar(p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number }) {
      desde.set(p.x, p.y, p.z);
      hasta.set(q.x, q.y, q.z);
      vida = DURA;
      trazo = 0;
      trazar();
      for (const m of capas) m.visible = true;
      c.estrella(q, RAYO.nucleo, 1.1, 0.18);
      c.estrella(q, RAYO.halo, 1.6, 0.26);
      c.aro(q, RAYO.borde, 1.2, 0.3);
      c.particulas.emitir(q.x, q.y, q.z, { n: 24, color: RAYO.nucleo, color2: RAYO.halo, rapidez: 9, vida: 0.4, tam: 0.07, estira: 3.5, peso: 9 });
      if (q.y < 1.6) { c.onda({ x: q.x, y: 0, z: q.z }, RAYO.borde, 1.2, 0.35); c.marca({ x: q.x, y: 0, z: q.z }, 0x3a2a3a, 0.6, 3); }
    },
    actualizar(dt: number) {
      if (vida <= 0) return;
      vida -= dt;
      const t = Math.max(0, vida / DURA);
      // se quiebra otra vez a medio camino, salvo con movimiento reducido
      if (!c.reducido && trazo < 2 && 1 - t > (trazo + 1) * 0.28) { trazo++; trazar(); }
      capas.forEach((m, i) => {
        m.visible = vida > 0;
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.transparent = true;
        mat.opacity = [1, 0.55, 0.28][i] * Math.min(1, t * 2);
      });
    },
  };
}

export const aire: Efectos = {
  'rayo-de-tormenta': {
    carga(pos, avance, c) {
      const r = 0.7 * (1 - avance) + 0.12;
      const a = Math.random() * PI * 2;
      c.particulas.emitir(pos.x + Math.cos(a) * r, pos.y + Math.sin(a) * r, pos.z, { n: 2, color: RAYO.nucleo, color2: RAYO.borde, rapidez: 2.6, vida: 0.2, tam: 0.05, estira: 5, peso: 0, dir: { x: -Math.cos(a), y: -Math.sin(a), z: 0 }, abre: 0.3 });
      if (Math.random() < 0.25 + avance * 0.3) c.estrella(pos, Math.random() < 0.5 ? RAYO.halo : RAYO.borde, 0.15 + avance * 0.25, 0.08);
    },
    lanzar({ pos, dir }, c) { c.puerta(pos, dir, RAYO.halo, 0.7, 0.2); },
    impacto({ pos }, c) { c.estrella(pos, RAYO.nucleo, 0.7, 0.14); },
  },

  tornado: {
    suelo: { color: AIRE.menta, relleno: 0.12 },
    zona() {
      const g = new THREE.Group();
      // embudo de cintas inclinadas: estrecho abajo, ancho arriba, y cada piso va a su aire
      const PISOS = 7;
      const mat = velo(0xffffff, 0.8);
      mat.vertexColors = true;
      const pisos = Array.from({ length: PISOS }, (_, i) => {
        const h = i / (PISOS - 1);
        const r = 0.28 + h ** 1.35 * 1.22;
        const cinta = (a0: number, arco: number, dr: number, ancho: number, color: number) => superficie(14, 1, (u, v) => {
          const a = a0 + u * arco;
          const w = ancho * Math.sin(u * PI) ** 0.6;
          return [Math.sin(a) * (r + dr + (v - 0.5) * 0.12), (v - 0.5) * w + u * 0.16, Math.cos(a) * (r + dr + (v - 0.5) * 0.12)];
        }, color);
        const m = malla([cinta(0, 3.4, 0, 0.42, AIRE.blanco), cinta(3.3, 2.6, 0.03, 0.34, AIRE.menta), cinta(1.5, 2.4, 0.13, 0.12, AIRE.hondo)], mat);
        m.position.y = 0.2 + h * 2.7;
        g.add(m);
        return m;
      });
      const restos = malla(Array.from({ length: 9 }, (_, i) => { const a = i * 2.4; const h = ruido(i) * 2.2; const r = 0.6 + h * 0.42; return i % 3 ? rombo(0.07 + ruido(i, 2) * 0.05, 0xb98a55, { p: [Math.sin(a) * r, 0.3 + h, Math.cos(a) * r] }) : bola(0.1, 0x94683d, { p: [Math.sin(a) * r, 0.3 + h, Math.cos(a) * r] }, 0); }), luz());
      g.add(restos);
      return {
        objeto: g,
        nacer(z, c) { c.onda(z.pos, AIRE.blanco, z.radio * 1.4, 0.4); polvareda(c, z.pos.x, z.pos.z, 10, 3.5); },
        animar(z, avance, dt, c) {
          const t = avance * z.total;
          const k = Math.min(1, t / 0.3) * Math.min(1, (z.total - t) / 0.35);
          g.scale.set((z.radio / 1.5) * (0.4 + k * 0.6), Math.max(0.01, rebote(t / 0.35) * Math.min(1, (z.total - t) / 0.35)), (z.radio / 1.5) * (0.4 + k * 0.6));
          mat.opacity = 0.82 * k;
          pisos.forEach((m, i) => {
            const h = i / (PISOS - 1);
            m.rotation.y -= dt * (15 - h * 6);
            m.position.x = Math.sin(t * 3.1 - h * 2.6) * 0.26 * h;
            m.position.z = Math.cos(t * 2.6 - h * 2.2) * 0.26 * h;
          });
          restos.rotation.y -= dt * 8;
          const a = Math.random() * PI * 2;
          const x = Math.sin(a);
          const q = Math.cos(a);
          // el aire entra girando desde el borde
          vetas(c, z.pos.x + x * z.radio * 1.3, 0.3 + Math.random() * 0.8, z.pos.z + q * z.radio * 1.3, 1, { x: -x * 0.5 - q, y: 0.25, z: -q * 0.5 + x }, 6, 0.1, 0.1);
          if (Math.random() < 0.6) polvareda(c, z.pos.x + x * 0.4, z.pos.z + q * 0.4, 1, 2.6);
        },
      };
    },
    impacto: (s, c) => rafagaAire(s, c, 0.7),
  },

  'pantalla-de-viento': {
    formas: ['caja'],
    estructura() {
      const g = new THREE.Group();
      // cintas horizontales que corren de lado a lado: se lee como corriente, no como cristal
      const cintas = Array.from({ length: 3 }, (_, capa) => {
        const piezas = Array.from({ length: 6 }, (_, i) => {
          const y = 0.2 + (i + capa / 3) * 0.38;
          const largo = 2.2 + ruido(i, capa) * 0.8;
          const x0 = (ruido(i, capa + 5) - 0.5) * (3 - largo);
          return superficie(12, 1, (u, v) => [x0 + (u - 0.5) * largo, y + (v - 0.5) * 0.17 * Math.sin(u * PI), (capa - 1) * 0.11], capa === 1 ? AIRE.blanco : AIRE.menta);
        });
        return malla(piezas, ondulante(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: capa === 1 ? 0.85 : 0.6, side: THREE.DoubleSide, depthWrite: false }), `
          transformed.y += 0.09 * sin(position.x * 3.0 - uReloj * 11.0 + position.y * 4.0);
          transformed.z += 0.09 * cos(position.x * 2.4 - uReloj * 9.0 + position.y * 3.0);
        `, 'cinta-viento'));
      });
      const fondo = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.3).translate(0, 1.18, 0), velo(AIRE.claro, 0.13));
      // cada extremo se enrosca como un rizo de viento, dentro del ancho que bloquea
      const topes = malla([-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => superficie(14, 1, (u, v) => {
        const a = u * PI * 2.7;
        const r = 0.17 * (1 - u * 0.78) + (v - 0.5) * 0.05 * (1 - u * 0.5);
        const vuelta = i % 2 ? -1 : 1;
        return [s * (1.3 + Math.sin(a) * r), 0.32 + i * 0.58 + vuelta * Math.cos(a) * r, 0];
      }, i % 2 ? AIRE.menta : AIRE.blanco))), luz());
      g.add(...cintas, fondo, topes);
      const v = vigia();
      let toque = 0;
      return {
        objeto: g,
        nacer(e, c) { v.nacer(e.pe); toque = 0; polvareda(c, e.pos.x, e.pos.z, 9); c.onda(e.pos, AIRE.claro, 1.9, 0.35); },
        animar(e, dt, c) {
          const f = e.forma.tipo === 'caja' ? e.forma : { ancho: 3, alto: 2.4 };
          if (v.golpe(e.pe)) toque = 1;
          toque = Math.max(0, toque - dt * 3.5);
          const vida = Math.max(0, e.pe) / e.peMax;
          g.scale.set(f.ancho / 3, Math.max(0.01, (f.alto / 2.4) * rebote(e.edad / 0.25)), 1 + toque * 2);
          cintas.forEach((m, i) => { m.position.x = Math.sin(e.edad * (3 + i) + i * 2) * 0.13; (m.material as THREE.Material).opacity = (i === 1 ? 0.45 : 0.3) + vida * 0.4; });
          fondo.material.opacity = 0.05 + vida * 0.09 + toque * 0.35;
          const l = (Math.random() - 0.5) * f.ancho;
          const lado = { x: Math.cos(e.yaw), y: 0, z: -Math.sin(e.yaw) };
          if (Math.random() < 0.5) vetas(c, e.pos.x + lado.x * l, 0.3 + Math.random() * 1.9, e.pos.z + lado.z * l, 1, lado, 5, 0.05, 0.05);
        },
      };
    },
    rota({ pos }, c) {
      c.particulas.emitir(pos.x, pos.y + 1.1, pos.z, { n: 34, color: AIRE.blanco, color2: AIRE.menta, rapidez: 7, vida: 0.4, tam: 0.075, estira: 5, peso: 0, roce: 3, radio: 1.1 });
      polvareda(c, pos.x, pos.z, 8);
    },
  },

  contraviento: {
    suelo: { color: AIRE.menta, relleno: 0.16 },
    zona() {
      const g = new THREE.Group();
      // turbina de cara al enemigo: palas curvas que giran y devuelven lo que llega de frente
      const pala = (a0: number, r0: number, r1: number, ancho: number, color: number, z: number) => superficie(7, 1, (u, v) => {
        const r = r0 + (r1 - r0) * u;
        const a = a0 + u * 1.05 + (v - 0.5) * ancho * Math.sin(Math.min(1, u * 0.86 + 0.14) * PI) ** 0.7;
        return [Math.sin(a) * r, Math.cos(a) * r, z - u * u * 0.4 + (v - 0.5) * 0.12];
      }, color);
      const rotor = (n: number, giro: number, fila: (a: number) => THREE.BufferGeometry[], op: number) => {
        const mat = velo(0xffffff, op);
        mat.vertexColors = true;
        const m = malla(Array.from({ length: n }, (_, i) => fila(giro + (i / n) * PI * 2)).flat(), mat);
        g.add(m);
        return m;
      };
      const rotores = [
        rotor(6, 0, (a) => [pala(a, 0.22, 1.18, 0.62, AIRE.menta, 0), pala(a + 0.1, 0.3, 1.14, 0.2, AIRE.blanco, 0.03)], 0.85),
        rotor(6, 0.5, (a) => [pala(a, 0.5, 1.28, 0.24, AIRE.hondo, -0.12)], 0.7),
      ];
      return {
        objeto: g,
        nacer(z, c) { const d = { x: Math.sin(z.yaw), y: 0, z: Math.cos(z.yaw) }; c.puerta({ x: z.pos.x + d.x * 0.9, y: z.pos.y + 1.05, z: z.pos.z + d.z * 0.9 }, d, AIRE.blanco, 1.2, 0.3); polvareda(c, z.pos.x + d.x * 0.8, z.pos.z + d.z * 0.8, 5); },
        animar(z, avance, _dt, c) {
          const t = avance * z.total;
          const nace = rebote(t / 0.12);
          const queda = Math.min(1, (1 - avance) / 0.3);
          rotores.forEach((m, i) => {
            m.position.set(0, 1.05, 0.85);
            m.scale.setScalar(Math.max(0.01, nace * (1 + (1 - queda) * 0.25)));
            m.rotation.z = -t * (i ? 9 : 15);
            (m.material as THREE.Material).opacity = (i ? 0.7 : 0.85) * queda;
          });
          vetas(c, z.pos.x + Math.sin(z.yaw), z.pos.y + 1, z.pos.z + Math.cos(z.yaw), 1, { x: Math.sin(z.yaw), y: 0, z: Math.cos(z.yaw) }, 7, 0.25, 0.8);
        },
      };
    },
  },

  'bumeran-de-viento': {
    copias: 2,
    proyectil() {
      const g = new THREE.Group();
      // dos brazos macizos en V, con el canto oscuro y una franja blanca
      const uve = (k: number, fo: number, color: number, y: number) => {
        const s = new THREE.Shape();
        [[0, 0.2], [0.1, 0.17], [0.62, -0.3], [0.6, -0.4], [0.5, -0.4], [0, -0.02], [-0.5, -0.4], [-0.6, -0.4], [-0.62, -0.3], [-0.1, 0.17]].forEach(([x, z], i) => { const X = x * k; const Z = (z + 0.1) * k - 0.02; if (i) s.lineTo(X, Z); else s.moveTo(X, Z); });
        return pieza(new THREE.ExtrudeGeometry(s, { depth: fo, bevelEnabled: false }), color, { p: [0, y - fo / 2, 0], r: [PI / 2, 0, 0], vario: 0.04 }).translate(0, fo, 0);
      };
      const palas = malla([uve(1, 0.07, AIRE.hondo, 0), uve(0.88, 0.1, AIRE.menta, 0), uve(0.55, 0.13, AIRE.blanco, 0), rombo(0.07, AIRE.hondo, { p: [0, 0, 0.1], e: [1, 1.2, 1] })], luz());
      const disco = malla([aro(0.6, 0.02, AIRE.blanco, { r: [PI / 2, 0, 0] }, PI * 0.8), aro(0.6, 0.02, AIRE.menta, { r: [PI / 2, 0, PI] }, PI * 0.8)], velo(AIRE.claro, 0.5));
      g.add(palas, disco);
      return {
        objeto: g,
        animar(e, edad, _dt, c) {
          palas.rotation.set(-0.8, edad * 19, 0); // inclinado hacia quien lo lanza: se ve la V girando
          disco.rotation.set(-0.8, edad * 19, 0);
          if (Math.random() < 0.7) vetas(c, e.pos.x, e.pos.y, e.pos.z, 1, { x: -e.vel.x / 12, y: 0, z: -e.vel.z / 12 }, 1.5, 0.2, 0.45);
        },
      };
    },
  },

  'agujas-de-cefiro': {
    copias: 6,
    proyectil() {
      const g = new THREE.Group();
      const piezas = (mas: number) => [
        rombo(0.08 + mas, AIRE.blanco, { e: [0.75, 0.75, 6.5] }),
        rombo(0.08 + mas, AIRE.menta, { p: [0, 0, -0.34], e: [2.1, 0.45, 2.4] }),
        rombo(0.08 + mas, AIRE.menta, { p: [0, 0, -0.36], e: [0.45, 2.1, 2.2] }),
      ];
      const aguja = malla(piezas(0), luz());
      aguja.add(contorno(piezas(0.035), 0x0f6354, -0.5, 0.045, 2.4));
      g.add(aguja);
      return { objeto: g, animar(_e, edad) { aguja.rotation.z = edad * 18; aguja.scale.z = Math.min(1, 0.3 + edad * 8); } };
    },
    impacto: (s, c) => rafagaAire(s, c, 0.55),
  },

  'brinco-de-aire': {
    lanzar({ pos }, c) {
      const y = pos.y > 1.5 ? pos.y - 1.2 : 0;
      c.onda({ x: pos.x, y, z: pos.z }, AIRE.blanco, 1.7, 0.4);
      c.onda({ x: pos.x, y: y + 0.35, z: pos.z }, AIRE.menta, 1.05, 0.5);
      vetas(c, pos.x, y + 0.3, pos.z, 16, { x: 0, y: 1, z: 0 }, 9, 0.12, 0.55);
      polvareda(c, pos.x, pos.z, 11, 3.8);
    },
    estela(pos, _dir, _dt, c) { vetas(c, pos.x, pos.y + 0.2, pos.z, 2, { x: 0, y: -1, z: 0 }, 3, 0.12, 0.35); },
  },

  'cuchilla-de-viento': {
    copias: 5,
    proyectil() {
      const g = new THREE.Group();
      const hoja = malla([luna(0.78, 0.34, AIRE.menta), luna(0.8, 0.14, AIRE.blanco, 0.012), luna(0.8, 0.14, AIRE.blanco, -0.012), luna(0.5, 0.1, AIRE.hondo, 0.014, 0.9), luna(0.5, 0.1, AIRE.hondo, -0.014, 0.9)], luz());
      // dos ecos que se quedan atrás
      const ecos = [0.4, 0.2].map((opacidad, i) => {
        const m = malla([luna(0.7 - i * 0.12, 0.2, AIRE.claro, 0, 1.05)], velo(AIRE.claro, opacidad));
        m.position.z = -0.38 - i * 0.34;
        return m;
      });
      g.add(hoja, ...ecos);
      return {
        objeto: g,
        animar(e, edad, _dt, c) {
          const ladeo = 0.32 + Math.sin(edad * 13) * 0.2;
          hoja.rotation.set(-0.75, 0, ladeo); // morro arriba: tumbada solo se vería el canto
          ecos.forEach((m, i) => { m.rotation.set(-0.75, 0, 0.32 + Math.sin((edad - 0.035 * (i + 1)) * 13) * 0.2); m.scale.setScalar(Math.min(1, edad * 9)); });
          const punta = Math.random() < 0.5 ? -1 : 1;
          const l = Math.hypot(e.vel.x, e.vel.z) || 1;
          c.particulas.emitir(e.pos.x + (e.vel.z / l) * 0.6 * punta, e.pos.y - Math.sin(ladeo) * 0.55 * punta, e.pos.z - (e.vel.x / l) * 0.6 * punta,
            { n: 1, color: AIRE.blanco, color2: AIRE.menta, rapidez: 1.2, vida: 0.26, tam: 0.06, estira: 5, peso: 0, dir: { x: -e.vel.x / l, y: 0, z: -e.vel.z / l }, abre: 0.1 });
        },
      };
    },
    lanzar({ pos, dir }, c) {
      c.puerta(pos, dir, AIRE.claro, 0.6, 0.2);
      c.particulas.emitir(pos.x, pos.y, pos.z, { n: 9, color: AIRE.blanco, color2: AIRE.menta, rapidez: 6, vida: 0.24, tam: 0.06, estira: 4, peso: 0, dir, abre: 0.6 });
    },
    impacto: (s, c) => rafagaAire(s, c),
  },

  dash: {
    lanzar({ pos, dir }, c) {
      const centro = { x: pos.x, y: Math.max(0.9, pos.y * 0.7), z: pos.z };
      c.puerta(centro, dir, AIRE.blanco, 0.85, 0.2);
      c.puerta({ x: centro.x - dir.x * 0.5, y: centro.y, z: centro.z - dir.z * 0.5 }, dir, AIRE.menta, 0.6, 0.28);
      c.onda({ x: pos.x, y: 0, z: pos.z }, AIRE.claro, 1.3, 0.35);
      c.particulas.emitir(pos.x, 0.15, pos.z, { n: 11, forma: 'nube', color: AIRE.polvo, color2: 0xfff0d0, rapidez: 3.4, vida: 0.55, tam: 0.24, peso: -0.5, roce: 4, dir: { x: -dir.x, y: 0.25, z: -dir.z }, abre: 0.7, radio: 0.25 });
    },
    estela(pos, dir, _dt, c) {
      const atras = { x: -dir.x, y: 0, z: -dir.z };
      c.particulas.emitir(pos.x, pos.y + 0.9, pos.z, { n: 4, color: AIRE.blanco, color2: AIRE.menta, rapidez: 4.5, vida: 0.32, tam: 0.07, estira: 9, peso: 0, dir: atras, abre: 0.05, radio: 0.55 });
      c.particulas.emitir(pos.x, pos.y + 0.12, pos.z, { n: 1, forma: 'nube', color: AIRE.polvo, rapidez: 1, vida: 0.45, tam: 0.2, peso: -0.6, roce: 3, radio: 0.15 });
    },
  },
};
