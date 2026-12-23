// Muñecos de entrenamiento: fijo (diana), móvil (carro) y lanzador (autómata con orbe).
// Van montados sobre muelles: se cimbrean con los golpes en vez de girar rígidos.
import * as THREE from 'three';
import { COLOR, Muelle, acercarAngulo, aro, bloque, bola, caja, cilindro, cono, fundir, liberar, malla, materialPlano, movimientoReducido, pieza, rombo, suave, tubo } from './comun';
import type { EstadoMuneco, Vec3 } from '../contratos';

const PI = Math.PI;
const PAJA = [0xe2bf62, 0xcfa545, 0xeccd7c];
const EJE = 0.34; // altura a la que se dobla el poste

/** Manojo de paja que sale hacia -Y. */
const manojo = (p: [number, number, number], giro: number, n: number, largo: number) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * PI * 2;
  return cono(0.035, largo * (0.8 + (i % 3) * 0.14), 4, PAJA[i % 3], { p: [p[0] + Math.sin(giro) * largo * 0.4 + Math.sin(a) * 0.04 * Math.cos(giro), p[1] - Math.cos(giro) * largo * 0.4 + Math.sin(a) * 0.04 * Math.sin(giro), p[2] + Math.cos(a) * 0.045], r: [Math.cos(a) * 0.2, 0, giro + PI + Math.sin(a) * 0.2] });
});

function base(tipo: EstadoMuneco['tipo']) {
  if (tipo === 'movil') {
    return [
      bloque(0.92, 0.14, 0.74, COLOR.madera, { p: [0, 0.32, 0] }),
      ...[-0.24, 0, 0.24].map((z) => caja(0.94, 0.02, 0.02, COLOR.cueroOscuro, { p: [0, 0.395, z] })),
      ...[-0.42, 0.42].flatMap((x) => [caja(0.06, 0.2, 0.78, 0x4a4550, { p: [x, 0.33, 0] })]),
      cilindro(0.12, 0.16, 0.12, 7, 0x4a4550, { p: [0, 0.44, 0] }),
    ];
  }
  return [
    cilindro(0.4, 0.5, 0.14, 8, COLOR.piedraOscura, { p: [0, 0.07, 0], vario: 0.05 }),
    cilindro(0.3, 0.38, 0.1, 8, COLOR.piedra, { p: [0, 0.18, 0], vario: 0.05 }),
    ...[0, 1, 2, 3].map((i) => caja(0.07, 0.24, 0.09, COLOR.cueroOscuro, { p: [Math.sin(i * PI / 2) * 0.13, 0.28, Math.cos(i * PI / 2) * 0.13], r: [0, i * PI / 2, 0] })),
  ];
}

/** Cuerpo, con el origen en el punto donde se dobla el poste. */
function torso(tipo: EstadoMuneco['tipo']) {
  const tela = tipo === 'movil' ? 0x3f73ba : tipo === 'lanzador' ? 0xb42a32 : 0xcda662;
  const oscuro = tipo === 'movil' ? 0x2d5590 : tipo === 'lanzador' ? 0x842028 : 0xa98345;
  const y = (v: number) => v - EJE;
  const p = [
    cilindro(0.075, 0.09, 0.5, 6, COLOR.madera, { p: [0, y(0.42), 0], vario: 0.06 }),
    tubo([[0, y(0.52), 0, 0.2], [0, y(0.58), 0, 0.33], [0, y(0.78), 0, 0.37], [0, y(1.0), 0, 0.33], [0, y(1.14), 0, 0.22], [0, y(1.19), 0, 0.1]], 9, tela, { vario: 0.04 }),
    tubo([[0, y(0.66), 0, 0.375], [0, y(0.73), 0, 0.38]], 9, COLOR.cuero),
    bloque(0.12, 0.11, 0.04, COLOR.oro, { p: [0, y(0.695), 0.37] }),
    ...manojo([0, y(0.55), 0], 0, 9, 0.17),
    cilindro(0.055, 0.055, 1.02, 6, COLOR.madera, { p: [0, y(1.04), 0], r: [0, 0, PI / 2] }),
  ];
  for (const s of [-1, 1]) {
    p.push(tubo([[0, 0, 0, 0.1], [0, 0.16, 0, 0.115], [0, 0.3, 0, 0.09]], 7, tela, { p: [s * 0.24, y(1.04), 0], r: [0, 0, -s * PI / 2] }), aro(0.08, 0.018, COLOR.cuero, { p: [s * 0.52, y(1.04), 0], r: [0, PI / 2, 0] }), ...manojo([s * 0.52, y(1.04), 0], s * PI / 2, 6, 0.17));
    p.push(caja(0.1, 0.1, 0.012, oscuro, { p: [s * 0.19, y(0.88 + s * 0.12), 0.31], r: [-0.1, s * 0.55, 0.2] })); // remiendos
  }
  if (tipo !== 'lanzador') {
    [[0.225, 0.035, 0xfff3dd], [0.165, 0.045, COLOR.rojo], [0.105, 0.055, 0xfff3dd], [0.05, 0.065, COLOR.oro]].forEach(([r, g, c]) =>
      p.push(cilindro(r, r, g, 14, c, { p: [0, y(0.92), 0.345 + g / 2], r: [PI / 2, 0, 0] })));
  } else {
    p.push(rombo(0.1, COLOR.oro, { p: [0, y(0.95), 0.34], e: [0.8, 1.2, 0.35] }), tubo([[0, y(1.0), 0, 0.36], [0, y(1.17), 0, 0.17]], 9, oscuro));
  }
  return p;
}

/** Cabeza de saco con ojos de botón; origen en el cuello. */
function testa(tipo: EstadoMuneco['tipo']) {
  const saco = 0xe0c084;
  const p = [
    pieza(new THREE.IcosahedronGeometry(0.255, 1), saco, { p: [0, 0.24, 0], e: [1, 1.02, 0.96], vario: 0.05 }),
    tubo([[0, 0, 0, 0.13], [0, 0.04, 0, 0.09], [0, 0.09, 0, 0.15]], 7, saco), aro(0.095, 0.02, COLOR.cuero, { p: [0, 0.035, 0], r: [PI / 2, 0, 0] }),
  ];
  for (const s of [-1, 1]) {
    p.push(cilindro(0.045, 0.045, 0.025, 8, COLOR.ojo, { p: [s * 0.095, 0.275, 0.228], r: [PI / 2, 0, -s * 0.3] }),
      caja(0.05, 0.01, 0.01, 0xf5e2b8, { p: [s * 0.095, 0.275, 0.246], r: [0, s * 0.3, PI / 4] }), caja(0.05, 0.01, 0.01, 0xf5e2b8, { p: [s * 0.095, 0.275, 0.246], r: [0, s * 0.3, -PI / 4] }));
  }
  p.push(caja(0.17, 0.014, 0.012, COLOR.cueroOscuro, { p: [0, 0.165, 0.232] }), ...[-0.06, 0, 0.06].map((x) => caja(0.012, 0.045, 0.012, COLOR.cueroOscuro, { p: [x, 0.165, 0.235] })));
  if (tipo === 'fijo') {
    p.push(cilindro(0.4, 0.42, 0.03, 10, PAJA[0], { p: [0, 0.4, 0], vario: 0.1 }), cilindro(0.17, 0.24, 0.19, 8, PAJA[0], { p: [0, 0.5, 0], vario: 0.1 }), cilindro(0.235, 0.25, 0.05, 8, COLOR.rojo, { p: [0, 0.44, 0] }));
  } else if (tipo === 'movil') {
    // casco de bacinete con cresta
    p.push(pieza(new THREE.SphereGeometry(0.28, 9, 4, 0, PI * 2, 0, PI * 0.42), 0x8b93a6, { p: [0, 0.27, -0.01], vario: 0.06 }), aro(0.272, 0.024, COLOR.oro, { p: [0, 0.33, -0.01], r: [PI / 2, 0, 0] }),
      ...[-2, -1, 0, 1, 2].map((i) => cono(0.05, 0.2 - Math.abs(i) * 0.02, 4, COLOR.rojo, { p: [0, 0.57 - Math.abs(i) * 0.035, -i * 0.085], r: [-i * 0.35, 0, 0] })));
  } else {
    p.push(cilindro(0.43, 0.45, 0.035, 10, 0xb42a32, { p: [0, 0.4, 0] }), tubo([[0, 0.4, 0, 0.26], [0, 0.6, -0.02, 0.17], [0, 0.78, -0.07, 0.09], [0, 0.93, -0.17, 0.005]], 8, 0xb42a32, { vario: 0.05 }),
      cilindro(0.262, 0.27, 0.06, 8, COLOR.oro, { p: [0, 0.44, 0] }));
  }
  return p;
}

const rueda = () => [
  cilindro(0.19, 0.19, 0.09, 10, COLOR.cueroOscuro, { r: [0, 0, PI / 2] }), cilindro(0.14, 0.14, 0.1, 10, COLOR.madera, { r: [0, 0, PI / 2] }),
  ...[0, 1, 2].map((i) => caja(0.112, 0.27, 0.035, COLOR.cueroOscuro, { r: [i * PI / 3, 0, 0] })), cilindro(0.045, 0.045, 0.13, 6, COLOR.oro, { r: [0, 0, PI / 2] }),
];

interface Vista {
  raiz: THREE.Group; cuerpo: THREE.Group; cabeza: THREE.Group; mat: THREE.MeshLambertMaterial;
  /** Material de cuando estorba, piezas que lo usan y cuánto se ve (1 = entero). */
  fantasma: THREE.MeshLambertMaterial; piezas: THREE.Mesh[]; fondos: THREE.Mesh[]; opaco: number;
  ruedas: THREE.Mesh[]; vara: THREE.Group | null; orbe: THREE.Mesh | null; estado: THREE.Mesh;
  x: Muelle; z: Muelle; cuello: Muelle; salto: Muelle; gira: Muelle;
  marca: THREE.Mesh; latido: Muelle; flota: number; destello: number; caida: number; nace: number; lanza: number; giro: number; antesX: number; antesZ: number; antesV: number;
}

/** Icono de llama plano, con contorno oscuro para que se lea sobre cualquier fondo. */
function iconoLlama(): THREE.BufferGeometry {
  const capa = (k: number, z: number, color: number, y = 0) => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.42 * k);
    s.bezierCurveTo(0.42 * k, -0.42 * k, 0.46 * k, 0.02 * k, 0.24 * k, 0.24 * k);
    s.bezierCurveTo(0.22 * k, 0.1 * k, 0.15 * k, 0.06 * k, 0.12 * k, 0.05 * k);
    s.bezierCurveTo(0.16 * k, 0.3 * k, 0.02 * k, 0.46 * k, -0.08 * k, 0.6 * k);
    s.bezierCurveTo(-0.06 * k, 0.36 * k, -0.2 * k, 0.24 * k, -0.3 * k, 0.06 * k);
    s.bezierCurveTo(-0.44 * k, -0.2 * k, -0.3 * k, -0.42 * k, 0, -0.42 * k);
    return pieza(new THREE.ShapeGeometry(s, 5), color, { p: [0, y, z] });
  };
  return fundir([capa(1.24, 0, 0x4a1010, -0.015), capa(1, 0.01, 0xf0401c), capa(0.7, 0.02, 0xff9a24, -0.09), capa(0.4, 0.03, 0xfff0a8, -0.2)]);
}

/** Con esta opacidad se dibuja el muñeco que estorba. */
const TENUE = 0.24;
const materialFantasma = () => { const m = materialPlano(); m.transparent = true; return m; };

/**
 * Cuánto estorba (0..1) un muñeco: 1 si queda por delante del mago tapándolo a él o a la mira.
 * Sube y baja poco a poco en los bordes, para que no parpadee al girar. Lo de más allá del mago nunca estorba.
 */
export function estorbo(muneco: Vec3, mago: Vec3, camara: THREE.Camera): number {
  const m = camara.matrixWorld.elements;
  const largo = Math.hypot(m[8], m[10]) || 1;
  const fx = -m[8] / largo;
  const fz = -m[10] / largo;
  const c = camara.position;
  const fondo = (p: Vec3) => (p.x - c.x) * fx + (p.z - c.z) * fz;
  const lado = (p: Vec3) => (p.z - c.z) * fx - (p.x - c.x) * fz;
  const lejos = Math.max(0.5, fondo(mago));
  const d = fondo(muneco);
  const t = THREE.MathUtils.clamp(d / lejos, 0, 1);
  const entre = suave((lejos - d - 0.35) / 0.5) * suave((d + 0.9) / 0.4);
  // por encima de su cabeza se ve todo
  const alto = suave((muneco.y + 2.5 - (c.y + (mago.y - c.y) * t)) / 0.4);
  const x = lado(muneco);
  const cubre = Math.max(suave((1.15 + 0.45 * t - Math.abs(x - lado(mago) * t)) / 0.4), suave((1.15 - Math.abs(x)) / 0.4));
  return entre * alto * cubre;
}

export function crearMunecos(escena: THREE.Scene, camara?: THREE.Camera) {
  const vistas = new Map<string, Vista>();
  const vivos = new Set<string>();
  const reducido = movimientoReducido();
  let reloj = 0;
  const geoMarca = iconoLlama();
  // Escribe solo profundidad: del muñeco translúcido se ve la cara de fuera, no las piezas de dentro.
  const matFondo = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide });
  // Ocultos: hacen que `calentar` prepare los dos materiales antes de que haga falta.
  for (const m of [materialFantasma(), matFondo]) {
    const previo = malla([caja(0.01, 0.01, 0.01, 0xffffff, {})], m);
    previo.visible = false;
    escena.add(previo);
  }
  const matMarca = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });

  function crear(e: EstadoMuneco): Vista {
    const raiz = new THREE.Group();
    const cuerpo = new THREE.Group();
    const cabeza = new THREE.Group();
    const mat = materialPlano();
    cuerpo.position.y = EJE;
    cabeza.position.y = 1.19 - EJE;
    cuerpo.add(malla(torso(e.tipo), mat), cabeza);
    cabeza.add(malla(testa(e.tipo), mat));
    raiz.add(malla(base(e.tipo), mat), cuerpo);
    const ruedas: THREE.Mesh[] = [];
    if (e.tipo === 'movil') {
      for (const x of [-0.5, 0.5]) for (const z of [-0.25, 0.25]) {
        const r = malla(rueda(), mat);
        r.position.set(x, 0.19, z);
        ruedas.push(r);
        raiz.add(r);
      }
    }
    let orbe: THREE.Mesh | null = null;
    let vara: THREE.Group | null = null;
    if (e.tipo === 'lanzador') {
      vara = new THREE.Group();
      vara.position.set(-0.6, 1.04 - EJE, 0.06);
      vara.add(malla([cilindro(0.03, 0.035, 1.25, 6, COLOR.cueroOscuro, { p: [0, 0.02, 0] }), aro(0.05, 0.02, COLOR.oro, { p: [0, 0.5, 0], r: [PI / 2, 0, 0] }),
        ...[0, 1, 2].map((i) => cono(0.03, 0.24, 4, COLOR.oro, { p: [Math.sin(i * 2.1) * 0.11, 0.7, Math.cos(i * 2.1) * 0.11], r: [Math.cos(i * 2.1) * 0.35, 0, -Math.sin(i * 2.1) * 0.35] }))], mat));
      orbe = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: 0x6a4038 }));
      orbe.position.y = 0.78;
      vara.add(orbe);
      cuerpo.add(vara);
    }
    const piezas: THREE.Mesh[] = [];
    raiz.traverse((o) => { if (o instanceof THREE.Mesh && o.material === mat) piezas.push(o); });
    const fondos = piezas.map((p) => {
      const m = new THREE.Mesh(p.geometry, matFondo);
      m.visible = false;
      m.renderOrder = 9;
      p.add(m);
      return m;
    });
    // indicador de estado alterado sobre la cabeza
    const estado = malla([aro(0.3, 0.03, 0xffffff, { r: [PI / 2, 0, 0] }), rombo(0.07, 0xffffff, { p: [0.3, 0, 0] })],
      new THREE.MeshBasicMaterial({ color: 0xffffff }), false);
    estado.position.y = e.tipo === 'lanzador' ? 2.4 : 2.0;
    estado.visible = false;
    raiz.add(estado);
    const marca = new THREE.Mesh(geoMarca, matMarca);
    marca.visible = false;
    marca.renderOrder = 5;
    escena.add(raiz, marca);
    return {
      raiz, cuerpo, cabeza, mat, fantasma: materialFantasma(), piezas, fondos, opaco: 1, ruedas, vara, orbe, estado,
      x: new Muelle(130, 5), z: new Muelle(130, 5), cuello: new Muelle(210, 7), salto: new Muelle(260, 13), gira: new Muelle(70, 5),
      marca, latido: new Muelle(190, 9), flota: 0,
      destello: 0, caida: 0, nace: 1, lanza: 0, giro: e.yaw, antesX: e.pos.x, antesZ: e.pos.z, antesV: 0,
    };
  }

  function transparentar(v: Vista, cuanto: number, dt: number) {
    const eraFantasma = v.opaco < 1;
    v.opaco += (1 - cuanto * (1 - TENUE) - v.opaco) * (1 - Math.exp(-dt * 11));
    if (v.opaco > 0.985) v.opaco = 1;
    v.fantasma.opacity = v.opaco;
    v.fantasma.emissive.copy(v.mat.emissive);
    const esFantasma = v.opaco < 1;
    if (esFantasma === eraFantasma) return;
    for (const p of v.piezas) { p.material = esFantasma ? v.fantasma : v.mat; p.renderOrder = esFantasma ? 10 : 0; }
    for (const p of v.fondos) p.visible = esFantasma;
  }

  return {
    /** `desde`: de dónde viene el golpe, para que se incline hacia el lado contrario. */
    golpear(id: string, desde: { x: number; z: number }, cantidad: number) {
      const v = vistas.get(id);
      if (!v) return;
      const dx = v.raiz.position.x - desde.x;
      const dz = v.raiz.position.z - desde.z;
      const d = Math.hypot(dx, dz) || 1;
      const fuerza = Math.min(7.5, 2.4 + cantidad * 0.16);
      // a ejes del muñeco
      const c = Math.cos(v.giro);
      const s = Math.sin(v.giro);
      const lado = (dx / d) * c - (dz / d) * s;
      const frente = (dx / d) * s + (dz / d) * c;
      v.x.v += frente * fuerza;
      v.z.v -= lado * fuerza;
      v.cuello.v -= fuerza * 1.5;
      v.salto.v -= fuerza * 0.28;
      v.gira.v += (Math.random() - 0.5) * fuerza * 1.3;
      v.destello = 1;
    },
    /** La marca de combustión quema: su icono late. */
    latir(id: string) {
      const v = vistas.get(id);
      if (v) v.latido.v += 9;
    },
    lanzar(id: string) {
      const v = vistas.get(id);
      if (v) v.lanza = 1;
    },
    /** `mago`: el muñeco que se cruce entre él y la cámara se vuelve translúcido. */
    actualizar(lista: EstadoMuneco[], dt: number, mago?: Vec3) {
      reloj += dt;
      vivos.clear();
      for (const e of lista) {
        vivos.add(e.id);
        let v = vistas.get(e.id);
        if (!v) { v = crear(e); vistas.set(e.id, v); }
        const muerto = e.reaparece > 0;
        if (muerto) { v.caida = Math.min(1, v.caida + dt * 1.9); v.nace = 0; } else {
          if (v.caida > 0) { v.caida = 0; v.x.a(0); v.z.a(0); v.gira.a(0); v.salto.a(-0.1); }
          v.nace = Math.min(1, v.nace + dt * 2.8);
        }
        // dentro de la burbuja flota y se balancea
        v.flota += ((e.estados.atrapado > 0 && !muerto ? 1 : 0) - v.flota) * Math.min(1, dt * 7);
        v.raiz.position.set(e.pos.x, e.pos.y + v.flota * (0.24 + Math.sin(reloj * 3.4) * 0.07), e.pos.z);
        v.giro = acercarAngulo(v.giro, e.yaw, Math.min(1, dt * 12));
        v.raiz.rotation.set(Math.sin(reloj * 2.1) * 0.16 * v.flota, v.giro, Math.cos(reloj * 1.7) * 0.16 * v.flota);

        // avance real sobre la arena, en ejes del muñeco
        if (dt > 0) {
          const mx = (e.pos.x - v.antesX) / dt;
          const mz = (e.pos.z - v.antesZ) / dt;
          v.antesX = e.pos.x;
          v.antesZ = e.pos.z;
          const lado = THREE.MathUtils.clamp(mx * Math.cos(v.giro) - mz * Math.sin(v.giro), -9, 9);
          const frente = THREE.MathUtils.clamp(mx * Math.sin(v.giro) + mz * Math.cos(v.giro), -9, 9);
          v.z.v += THREE.MathUtils.clamp(lado - v.antesV, -5, 5) * 0.28;
          v.antesV = lado;
          for (const r of v.ruedas) {
            r.rotation.y = acercarAngulo(r.rotation.y, Math.abs(lado) > 0.2 ? PI / 2 : 0, Math.min(1, dt * 8));
            r.rotation.order = 'YXZ';
            r.rotation.x += ((Math.abs(lado) > Math.abs(frente) ? lado : frente) / 0.19) * dt;
          }
        }
        v.x.paso(0, dt); v.z.paso(0, dt); v.cuello.paso(0, dt); v.salto.paso(0, dt); v.gira.paso(0, dt);

        // caída: se vence hacia atrás, rebota y queda en el suelo
        const t = v.caida;
        const cae = t < 0.5 ? (t / 0.5) ** 2 : 1 - Math.abs(Math.sin(((t - 0.5) / 0.5) * PI * 2)) * 0.12 * (1 - t);
        const vivo = 1 - Math.min(1, t * 3);
        const mece = Math.sin(reloj * 1.3 + e.pos.z) * 0.02;
        v.cuerpo.rotation.set(-cae * PI * 0.47 + v.x.x * vivo, v.gira.x, (v.z.x + mece) * vivo);
        v.cabeza.rotation.set((v.cuello.x + v.x.x * 0.5) * 0.7, -v.gira.x * 0.4, v.z.x * 0.6 + Math.sin(reloj * 0.9 + e.pos.x) * 0.03);
        const crece = !muerto && v.nace < 1 ? 1 + 1.9 * (v.nace - 1) ** 3 + 0.9 * (v.nace - 1) ** 2 : 1;
        const s = THREE.MathUtils.clamp(v.salto.x, -0.2, 0.15);
        v.cuerpo.scale.set(crece * (1 - s * 0.6), Math.max(0.01, crece * (1 + s)), crece * (1 - s * 0.6));

        v.destello = Math.max(0, v.destello - dt * 9);
        const f = v.destello * (reducido ? 0.35 : 1);
        v.mat.emissive.setRGB(f * 0.4, f * 0.17, f * 0.1);
        transparentar(v, mago && camara ? estorbo(e.pos, mago, camara) : 0, dt);

        if (v.vara && v.orbe) {
          // el lanzamiento: sacudida hacia delante y vuelta lenta
          v.lanza = Math.max(0, v.lanza - dt * 2.2);
          const g = v.lanza > 0.85 ? suave((1 - v.lanza) / 0.15) : suave(v.lanza / 0.85);
          v.vara.rotation.x = g * 1.0 - 0.05;
          v.vara.position.z = 0.06 + g * 0.2;
          v.orbe.rotation.y += dt * (e.activo ? 5 : 0.5);
          (v.orbe.material as THREE.MeshBasicMaterial).color.setHex(!e.activo ? 0x6a4038 : v.lanza > 0.6 ? 0xffe08a : 0xff8a2b);
          v.orbe.scale.setScalar(e.activo ? 1 + Math.sin(reloj * 7) * 0.12 + g * 0.6 : 0.8);
        }
        const { mojado, ralentizado, marcado } = e.estados;
        const estaba = v.marca.visible;
        v.marca.visible = !muerto && marcado > 0;
        if (v.marca.visible) {
          if (!estaba) v.latido.a(-0.8);
          v.latido.paso(0, dt);
          // de lejos crece para no perder tamaño en pantalla; en el último segundo parpadea
          const lejos = camara ? THREE.MathUtils.clamp(camara.position.distanceTo(v.raiz.position) / 9, 1, 3) : 1;
          const acaba = marcado < 1 && !reducido ? 0.8 + 0.2 * Math.sin(reloj * 26) : 1;
          const k = 0.8 * lejos * acaba * Math.max(0.05, 1 + v.latido.x);
          v.marca.scale.set(k * (1 + Math.sin(reloj * 7) * 0.03), k * (1 + Math.sin(reloj * 9) * 0.05), k);
          v.marca.position.set(e.pos.x, e.pos.y + (e.tipo === 'lanzador' ? 2.75 : 2.55) + 0.5 * lejos, e.pos.z);
          if (camara) v.marca.quaternion.copy(camara.quaternion);
        }
        v.estado.visible = !muerto && (mojado > 0 || ralentizado > 0);
        if (v.estado.visible) {
          v.estado.rotation.y = reloj * 3;
          (v.estado.material as THREE.MeshBasicMaterial).color.setHex(mojado > 0 ? 0x3aa0ff : 0xb98a4a);
        }
      }
      for (const [id, v] of vistas) {
        if (!vivos.has(id)) { escena.remove(v.raiz, v.marca); liberar(v.raiz); v.mat.dispose(); v.fantasma.dispose(); vistas.delete(id); }
      }
    },
  };
}
