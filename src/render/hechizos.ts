// Gestor de proyectiles, estructuras, zonas y sucesos. Solo lee el estado; cada hechizo se dibuja en efectos/.
import * as THREE from 'three';
import { COLOR, COLOR_ELEMENTO, bola, materialPlano, rombo } from './comun';
import { HECHIZOS, PRACTICA, hechizoPorId } from '../datos/hechizos';
import type { Arena } from '../datos/arena';
import { equipoArchimago } from '../datos/coliseo';
import { RELOJ, crearContexto, lejania, luz, malla, rebote, semiCono, velo, type Efecto, type Efectos, type Suceso, type VistaE, type VistaP, type VistaZ } from './efectos/base';
import { agua, crearBurbuja, crearHielo, reventarBurbuja, salpicadura } from './efectos/agua';
import { aire, crearRayos, rafagaAire } from './efectos/aire';
import { estallidoFuego, fuego } from './efectos/fuego';
import { EGIDAS, ES_EGIDA, crearEgida, neutro, type Egida } from './efectos/neutro';
import { rotura, tierra } from './efectos/tierra';
import { ATAQUES_JEFE, elementoJefe, jefes } from './efectos/jefes';
import { superficie } from './superficie';
import { Reserva, Reservas, terminar } from './reservas';
import type { Particulas } from './particulas';
import type { Combate, EgidaId, ElementoHechizo, Equipo, EstadoMago, EstadoMundo, EstadoZona, Evento, Forma, HechizoId, Vec3 } from '../contratos';

const PI = Math.PI;
export const EFECTOS: Efectos = { ...fuego, ...agua, ...aire, ...tierra, ...neutro, ...jefes };
const IMPACTO = { fuego: estallidoFuego, agua: salpicadura, aire: rafagaAire, tierra: rotura, neutro: rafagaAire };

export function elementoDe(id: HechizoId): ElementoHechizo {
  return hechizoPorId(id)?.elemento ?? elementoJefe(id) ?? 'aire';
}
export const colorDe = (id: HechizoId) => COLOR_ELEMENTO[elementoDe(id)];

// ---------- Efectos genéricos, para lo que aún no tenga el suyo ----------
/** Las formas se hacen a este radio y se escalan al real. */
const radioDe = (id: HechizoId) => hechizoPorId(id)?.fijos.radio ?? (elementoJefe(id) ? 0.6 : 0.14);

function proyectilGenerico(id: HechizoId): VistaP {
  const c = colorDe(id);
  const terroso = elementoDe(id) === 'tierra';
  return {
    objeto: malla([terroso ? bola(0.19, c, { vario: 0.15 }, 0) : rombo(0.19, c, { e: [1, 1, 1.8] })], terroso ? materialPlano() : luz(), terroso),
    animar(e, edad, _dt, ctx) {
      this.objeto.rotateZ(edad * 9);
      ctx.particulas.emitir(e.pos.x, e.pos.y, e.pos.z, { n: 1, color: c, rapidez: 0.6, vida: 0.28, tam: 0.08, peso: 0 });
    },
  };
}

function estructuraGenerica(id: HechizoId, tipo: Forma['tipo']): VistaE {
  const elemento = elementoDe(id);
  const color = COLOR_ELEMENTO[elemento];
  const solido = elemento === 'tierra';
  const geo = tipo === 'caja' ? new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    : tipo === 'cilindro' ? new THREE.CylinderGeometry(1, 1, 1, 12, 1, !solido).translate(0, 0.5, 0)
      : new THREE.IcosahedronGeometry(1, 1);
  const material = solido ? new THREE.MeshLambertMaterial({ color, flatShading: true }) : velo(color, 0.34);
  const objeto = new THREE.Group();
  objeto.add(new THREE.Mesh(geo, material), new THREE.LineSegments(new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color: solido ? 0x6e4a2c : 0xffffff, transparent: true, opacity: 0.6 })));
  return {
    objeto,
    animar(e) {
      const f = e.forma;
      const alto = Math.max(0.05, rebote(e.edad / 0.22));
      const dano = 1 - e.pe / e.peMax;
      if (f.tipo === 'caja') objeto.scale.set(f.ancho, f.alto * alto, f.fondo);
      else if (f.tipo === 'cilindro') objeto.scale.set(f.radio, f.alto * alto, f.radio);
      else if (f.tipo === 'escalera') objeto.scale.set(f.ancho, f.alto * alto, f.largo);
      else objeto.scale.setScalar(f.radio * alto);
      material.color.setHex(color).multiplyScalar(1 - dano * 0.45);
    },
  };
}

// ---------- Zonas: el dibujo coincide con el área real ----------
const LADOS_ZONA = 40;

/** Contorno en el plano XZ con origen en `pos` y avance hacia +Z; siempre LADOS_ZONA puntos. */
function contorno(z: EstadoZona, puntos: Float32Array): void {
  const n = LADOS_ZONA;
  const pon = (i: number, x: number, y: number) => { puntos[i * 2] = x; puntos[i * 2 + 1] = y; };
  if (z.forma === 'circulo') {
    for (let i = 0; i < n; i++) pon(i, Math.sin((i / n) * PI * 2) * z.radio, Math.cos((i / n) * PI * 2) * z.radio);
  } else if (z.forma === 'linea') {
    const m = z.ancho / 2;
    const cuarto = n / 4;
    for (let i = 0; i < n; i++) {
      const t = (i % cuarto) / cuarto;
      const lado = Math.floor(i / cuarto);
      if (lado === 0) pon(i, -m, t * z.largo);
      else if (lado === 1) pon(i, -m + t * z.ancho, z.largo);
      else if (lado === 2) pon(i, m, (1 - t) * z.largo);
      else pon(i, m - t * z.ancho, 0);
    }
  } else {
    const largo = z.largo || z.radio;
    const semi = semiCono(z);
    pon(0, 0, 0);
    for (let i = 1; i < n; i++) {
      const a = -semi + ((i - 1) / (n - 2)) * semi * 2;
      pon(i, Math.sin(a) * largo, Math.cos(a) * largo);
    }
  }
}

const puntosZona = new Float32Array(LADOS_ZONA * 2);

/** Color de cada elemento en el suelo y su filo, que lo separa de la arena. */
const COLOR_ZONA: Record<ElementoHechizo, { color: number; filo: number }> = {
  fuego: { color: 0xe5341a, filo: 0xfff0b0 }, agua: { color: 0x1f7fe0, filo: 0xffffff }, aire: { color: 0xb6ffe6, filo: 0x1c7a68 },
  tierra: { color: 0x5f3a20, filo: 0xffe9c2 }, neutro: { color: 0x7a4be0, filo: 0xffffff },
};
/** Las del rival: filo casi negro y dientes hacia dentro. */
const FILO_ENEMIGO = 0x2a0b14;
const tinte = new THREE.Color();

/**
 * Reescribe relleno y borde (hacia dentro del área real) sin crear nada.
 * El borde lleva una banda del color, un filo de contraste y, si es del rival, dientes.
 */
function dibujarZona(v: VistaZona, z: EstadoZona, enemiga: boolean): void {
  contorno(z, puntosZona);
  const n = LADOS_ZONA;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < n; i++) { cx += puntosZona[i * 2] / n; cz += puntosZona[i * 2 + 1] / n; }
  const relleno = v.relleno.geometry.attributes.position as THREE.BufferAttribute;
  const borde = v.borde.geometry.attributes.position as THREE.BufferAttribute;
  const colores = v.borde.geometry.attributes.color as THREE.BufferAttribute;
  const tono = COLOR_ZONA[elementoDe(z.hechizo)];
  let vuelta = 0;
  const pinta = (k: number, cuantos: number, color: number) => { tinte.setHex(color); for (let i = 0; i < cuantos; i++) colores.setXYZ(k + i, tinte.r, tinte.g, tinte.b); };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = puntosZona[i * 2];
    const az = puntosZona[i * 2 + 1];
    const bx = puntosZona[j * 2];
    const bz = puntosZona[j * 2 + 1];
    relleno.setXYZ(i * 3, cx, 0, cz); relleno.setXYZ(i * 3 + 1, ax, 0, az); relleno.setXYZ(i * 3 + 2, bx, 0, bz);
    // normal del lado, hacia dentro
    const largo = Math.hypot(bx - ax, bz - az) || 1;
    let nx = (bz - az) / largo;
    let nz = -(bx - ax) / largo;
    if (nx * (cx - ax) + nz * (cz - az) < 0) { nx = -nx; nz = -nz; }
    let k = i * 12;
    const banda = (g0: number, g1: number, color: number) => {
      pinta(k, 6, color);
      borde.setXYZ(k++, ax + nx * g0, 0, az + nz * g0); borde.setXYZ(k++, bx + nx * g0, 0, bz + nz * g0); borde.setXYZ(k++, bx + nx * g1, 0, bz + nz * g1);
      borde.setXYZ(k++, ax + nx * g0, 0, az + nz * g0); borde.setXYZ(k++, bx + nx * g1, 0, bz + nz * g1); borde.setXYZ(k++, ax + nx * g1, 0, az + nz * g1);
    };
    banda(0, FILO_ZONA, enemiga ? FILO_ENEMIGO : tono.filo);
    banda(FILO_ZONA, FILO_ZONA + BORDE_ZONA, tono.color);
    vuelta += largo;
  }
  // dientes repartidos por igual en todo el contorno; en las zonas propias quedan plegados
  const cada = vuelta / n;
  const medio = enemiga ? Math.min(cada * 0.36, 0.24) : 0;
  const punta = !enemiga ? 0 : z.forma === 'circulo' ? THREE.MathUtils.clamp(z.radio * 0.32, 0.3, 0.65) : 0.42;
  pinta(n * 12, n * 3, FILO_ENEMIGO);
  let lado = 0;
  let andado = 0;
  for (let i = 0; i < n; i++) {
    let ax = 0, az = 0, dx = 0, dz = 0, largo = 0;
    for (;;) {
      const b = (lado + 1) % n;
      ax = puntosZona[lado * 2]; az = puntosZona[lado * 2 + 1];
      dx = puntosZona[b * 2] - ax; dz = puntosZona[b * 2 + 1] - az;
      largo = Math.hypot(dx, dz);
      if (andado + largo >= (i + 0.5) * cada || lado === n - 1) break;
      andado += largo;
      lado++;
    }
    largo ||= 1;
    dx /= largo; dz /= largo;
    const t = (i + 0.5) * cada - andado;
    const mx = ax + dx * t;
    const mz = az + dz * t;
    const s = dz * (cx - ax) - dx * (cz - az) < 0 ? -punta : punta;
    const k = n * 12 + i * 3;
    borde.setXYZ(k, mx - dx * medio, 0.004, mz - dz * medio); borde.setXYZ(k + 1, mx + dx * medio, 0.004, mz + dz * medio); borde.setXYZ(k + 2, mx + dz * s, 0.004, mz - dx * s);
  }
  relleno.needsUpdate = borde.needsUpdate = colores.needsUpdate = true;
}

/** Caen del cielo y golpean a cualquier altura: su marca va sobre lo que pisa el jugador, no debajo. */
const DESDE_ARRIBA = new Set<HechizoId>(['lluvia-del-coloso', 'rayo-del-cielo', 'poza-de-dragon']);

const BORDE_ZONA = 0.13;
const FILO_ZONA = 0.055;
/** Por lado: dos franjas de seis vértices y un diente. */
const VERTICES_BORDE = 15;
interface VistaZona { objeto: THREE.Group; relleno: THREE.Mesh; borde: THREE.Mesh; talla: number; propia: VistaZ | null; hechizo: HechizoId; suelo: number | null }

function crearZona(): VistaZona {
  const hacer = (vertices: number, y: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.Mesh(g, velo(COLOR.menta, 0.3));
    m.position.y = y;
    m.renderOrder = 2;
    m.frustumCulled = false; // los vértices cambian con cada zona
    return m;
  };
  const relleno = hacer(LADOS_ZONA * 3, 0.035);
  const borde = hacer(LADOS_ZONA * VERTICES_BORDE, 0.045);
  borde.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(LADOS_ZONA * VERTICES_BORDE * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const pintado = borde.material as THREE.MeshBasicMaterial;
  pintado.vertexColors = true;
  pintado.color.setHex(0xffffff);
  const objeto = new THREE.Group();
  objeto.add(relleno, borde);
  return { objeto, relleno, borde, talla: 0, propia: null, hechizo: '', suelo: null };
}

// ---------- Gestor ----------
/** Cualquiera con ese id: jugador, mago, muñeco o monstruo. */
function actorDe(estado: EstadoMundo, id: string): { pos: Vec3; yaw: number } | undefined {
  if (id === estado.jugador.id) return estado.jugador;
  return estado.magos.find((m) => m.id === id) ?? estado.munecos.find((m) => m.id === id) ?? estado.monstruos.find((m) => m.id === id);
}
interface Proyectil { objeto: THREE.Object3D; id: HechizoId; vista: VistaP; edad: number; dir: Vec3 }
interface Estructura { objeto: THREE.Object3D; clave: string; vista: VistaE; dueno: string }
interface Rastro { lanzador: string; restante: number; hechizo: HechizoId; antes: Vec3; dir: Vec3 }

type Pedido = [escena: THREE.Scene, particulas: Particulas, equipo: Equipo, camara: THREE.Camera, combate?: Combate, duelo?: { arena: Arena; rivales: Equipo[] }];
export const crearHechizos = (...p: Pedido) => terminar(levantarHechizos(...p));

/** Todo lo que puede verse en la partida, creado de uno en uno para poder repartirlo entre fotogramas. */
export function* levantarHechizos(...[escena, particulas, equipo, camara, combate, duelo]: Pedido) {
  const rivales = duelo?.rivales ?? [];
  const equipos = [equipo, ...rivales, ...(combate?.enemigos ?? []).flatMap((f) => (f.tipo !== 'mago' ? [] : f.jefe === 'archimago-del-sello' ? [f.equipo, equipoArchimago(1, combate!.semilla), equipoArchimago(2, combate!.semilla)] : [f.equipo]))];
  const c = crearContexto(escena, particulas, camara);
  const proyectiles = new Map<number, Proyectil>();
  const estructuras = new Map<number, Estructura>();
  const zonas = new Map<number, VistaZona>();
  const rastros: Rastro[] = [];
  /** Proyectiles ya consumidos que aún se despiden. */
  const idos: Proyectil[] = [];
  const chocados = new Set<HechizoId>();
  /** Hacia dónde iba el último proyectil de cada hechizo: orienta su impacto. */
  const rumbos = new Map<HechizoId, Vec3>();
  let reloj = 0;
  /** Media anchura de cada proyectil sin aumentar. */
  const anchos = new Map<string, number>();
  const caja = new THREE.Box3();
  const parte = new THREE.Box3();
  function medioDe(id: string, objeto: THREE.Object3D): number {
    let medio = anchos.get(id);
    if (medio === undefined) {
      caja.makeEmpty();
      for (const o of objeto.children) o.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return;
        m.geometry.boundingBox ?? m.geometry.computeBoundingBox();
        caja.union(parte.copy(m.geometry.boundingBox!));
      });
      medio = Math.max(caja.max.x - caja.min.x, caja.max.y - caja.min.y) / 2;
      anchos.set(id, medio);
    }
    return medio;
  }
  /** Agranda de lejos sin pasar de 35 cm más que el choque real, para que no parezca que da cuando falla. */
  function aumento(id: string, objeto: THREE.Object3D, radio: number, pedido: number): number {
    return Math.min(pedido, Math.max(1, (radio + 0.35) / medioDe(id, objeto)));
  }
  // el Dragón de tormenta deja caer varios rayos a la vez
  const tormenta = combate?.enemigos.some((f) => f.tipo === 'monstruo' && f.monstruo === 'dragon-de-tormenta');
  const rayos = Array.from({ length: tormenta ? 6 : 1 }, () => crearRayos(escena, c));
  let turnoRayo = 0;
  c.rayo = (desde, hasta) => rayos[turnoRayo++ % rayos.length].lanzar(desde, hasta);
  // una égida por mago; se preparan las de todos los que empiezan la partida
  const reservaG = new Reservas<Egida>(escena, (id) => crearEgida(id as EgidaId, c));
  for (const id of EGIDAS) { const n = equipos.filter((e) => e.escudoBasico === id).length; if (n) yield* reservaG.llenar(id, n); }
  const egidas = new Map<string, { id: EgidaId; vista: Egida }>();
  function egidaDe(m: EstadoMago): Egida {
    const id = m.equipo.escudoBasico;
    let e = egidas.get(m.id);
    if (e && e.id !== id) { reservaG.soltar(e.id, e.vista); e = undefined; }
    if (!e) {
      egidas.set(m.id, e = { id, vista: reservaG.tomar(id) });
      e.vista.objeto.visible = false; // la enciende ella al ver el escudo
    }
    return e.vista;
  }
  // encierros de la Prisión de burbuja: uno por mago o muñeco
  const encierros = new Reserva(escena, () => ({ ...crearBurbuja(), edad: 0 }), 1 + rivales.length);
  const presos = new Map<string, ReturnType<typeof encierros.tomar>>();

  const hielo = duelo || equipos.some((e) => e.inventarios.flat().includes('deslizamiento-de-marea')) ? crearHielo(escena, c) : null;

  const reservaP = new Reservas<Proyectil>(escena, (id) => {
    const vista = EFECTOS[id]?.proyectil?.() ?? proyectilGenerico(id);
    // el gestor coloca y escala el grupo; el efecto anima lo de dentro
    return { objeto: vista.objeto, id, vista, edad: 0, dir: { x: 0, y: 0, z: 0 } };
  });
  const reservaE = new Reservas<Estructura>(escena, (clave) => {
    const [id, tipo, de, ajeno] = clave.split('|') as [HechizoId, Forma['tipo'], string?, string?];
    const vista = EFECTOS[id]?.estructura?.(tipo, trajes[Number(de ?? 0)], ajeno === 'ajeno') ?? estructuraGenerica(id, tipo);
    return { objeto: vista.objeto, clave, vista, dueno: '' };
  });
  /** Atuendos vistos: el Fuego fatuo copia a quien lo lanza, así que se reserva por atuendo. */
  const trajes: Equipo[] = [];
  function claveDe(id: HechizoId, tipo: Forma['tipo'], quien: Equipo, ajeno = false): string {
    if (id !== 'fuego-fatuo') return `${id}|${tipo}`;
    const igual = (e: Equipo) => e.personaje === quien.personaje && e.sombrero === quien.sombrero && e.ropaje === quien.ropaje && e.botas === quien.botas && e.baculo === quien.baculo;
    let i = trajes.findIndex(igual);
    if (i < 0) i = trajes.push(quien) - 1;
    return `${id}|${tipo}|${i}${ajeno ? '|ajeno' : ''}`;
  }
  const reservaZ = new Reserva<VistaZona>(escena, crearZona, duelo ? 24 : 12);
  const reservaPropia = new Reservas<VistaZ>(escena, (id) => EFECTOS[id]!.zona!());

  // Lo que puede aparecer en esta partida: lo que lleva cada mago y, en Práctica, lo del muñeco lanzador.
  const cuantos = new Map<HechizoId, number>();
  for (const e of equipos) for (const id of new Set([...e.inventarios.flat(), e.ataqueBasico])) if (id) cuantos.set(id, (cuantos.get(id) ?? 0) + 1);
  // online no se sabe qué hechizos lleva cada rival: se preparan todos
  if (duelo) for (const { id } of HECHIZOS) cuantos.set(id, (cuantos.get(id) ?? 0) + Math.min(2, rivales.length));
  else if (!combate) for (const id of PRACTICA.lanzador.secuencia) if (!cuantos.has(id)) cuantos.set(id, 1);
  for (const [id, n] of cuantos) {
    const h = hechizoPorId(id);
    if (!h) continue;
    const e: Efecto = EFECTOS[id] ?? {};
    if (e.proyectil || (h.base.velocidadProyectil && !e.zona)) yield* reservaP.llenar(id, Math.max(e.copias ?? 3, h.fijos.golpes ?? 0) * n);
    if (h.base.estructura || e.estructura) for (const forma of e.formas ?? ['caja', 'cilindro', 'esfera']) {
      const claves = equipos.filter((q) => rivales.includes(q) || q.inventarios.flat().includes(id)).map((q) => claveDe(id, forma, q, rivales.includes(q)));
      for (const clave of new Set(claves.length ? claves : [claveDe(id, forma, equipo)])) yield* reservaE.llenar(clave, (e.copias ?? 1) * Math.min(n, Math.max(1, claves.filter((x) => x === clave).length)));
    }
    if (e.zona) yield* reservaPropia.llenar(id, (e.copias ?? 1) * n);
  }

  for (const f of combate?.enemigos ?? []) {
    const ids = f.tipo === 'monstruo' ? ATAQUES_JEFE[f.monstruo] : f.jefe === 'archimaga-de-las-mareas' ? ['ola-de-la-archimaga'] : [];
    for (const id of ids) {
      const e = EFECTOS[id]!;
      if (e.proyectil) yield* reservaP.llenar(id, e.copias ?? 1);
      if (e.zona) yield* reservaPropia.llenar(id, e.copias ?? 1);
    }
  }

  const vivosP = new Set<number>();
  const vivosE = new Set<number>();
  const vivasZ = new Set<number>();
  const SIN_RUMBO: Vec3 = { x: 0, y: 0, z: 0 };

  function impacto(id: HechizoId, pos: Vec3) {
    // varios magos pueden tener el mismo hechizo en el aire: vale el rumbo del más cercano
    let dir = rumbos.get(id) ?? SIN_RUMBO;
    let cerca = Infinity;
    for (const v of proyectiles.values()) {
      if (v.id !== id) continue;
      const p = v.objeto.position;
      const d = (p.x - pos.x) ** 2 + (p.y - pos.y) ** 2 + (p.z - pos.z) ** 2;
      if (d < cerca) { cerca = d; dir = v.dir; }
    }
    const s: Suceso = { pos, dir };
    const propio = EFECTOS[id]?.impacto;
    if (propio) propio(s, c); else IMPACTO[elementoDe(id)](s, c);
  }

  return {
    contexto: c,
    /** Radio con el que se está viendo un proyectil; 0 si no está. */
    medioDibujado(id: number): number {
      const v = proyectiles.get(id);
      return v ? medioDe(v.id, v.objeto) * v.objeto.scale.x * (EFECTOS[v.id]?.cine ?? 1) : 0;
    },
    /** Crea por adelantado lo que usa un hechizo, pieza a pieza, para repartirlo entre fotogramas. */
    *preparar(id: HechizoId): Generator<THREE.Object3D> {
      const h = hechizoPorId(id);
      if (!h || id === 'fuego-fatuo') return; // el fatuo depende del atuendo: se hace al lanzarlo
      if (ES_EGIDA(id)) { yield reservaG.preparar(id, 0).crecer().objeto; return; }
      const e: Efecto = EFECTOS[id] ?? {};
      if (e.proyectil || (h.base.velocidadProyectil && !e.zona)) {
        for (let i = Math.max(e.copias ?? 1, h.fijos.golpes ?? 0); i > 0; i--) yield reservaP.preparar(id, 0).crecer().objeto;
      }
      if (h.base.estructura || e.estructura) for (const forma of e.formas ?? ['caja', 'cilindro', 'esfera']) yield reservaE.preparar(`${id}|${forma}`, 0).crecer().objeto;
      if (e.zona) for (let i = e.copias ?? 1; i > 0; i--) yield reservaPropia.preparar(id, 0).crecer().objeto;
    },
    /** El mago prepara un hechizo. Devuelve false si no tiene carga propia. */
    cargar(id: HechizoId, pos: Vec3, avance: number): boolean {
      const carga = EFECTOS[id]?.carga;
      carga?.(pos, avance, c);
      return !!carga;
    },
    eventos(lista: Evento[], estado: EstadoMundo) {
      for (const ev of lista) {
        if (ev.tipo === 'lanzar') {
          const propio = EFECTOS[ev.hechizo];
          if (ES_EGIDA(ev.hechizo)) continue; // aparece con `jugador.escudo`
          if (propio?.lanzar) propio.lanzar(ev, c);
          else particulas.emitir(ev.pos.x, ev.pos.y, ev.pos.z, { n: 14, color: colorDe(ev.hechizo), rapidez: 2.5, vida: 0.35, tam: 0.09, peso: 0 });
          const h = hechizoPorId(ev.hechizo);
          if (h?.categoria === 'movimiento') {
            const quien = actorDe(estado, ev.lanzador);
            if (quien) rastros.push({ lanzador: ev.lanzador, restante: Math.max(0.35, (h.fijos.arranque ?? 0) + (h.fijos.duracion ?? 0)), hechizo: ev.hechizo, antes: { ...quien.pos }, dir: { ...ev.dir } });
          }
        } else if (ev.tipo === 'impacto') {
          chocados.add(ev.hechizo);
          impacto(ev.hechizo, ev.pos);
        } else if (ev.tipo === 'bloqueado') {
          chocados.add(ev.hechizo);
          impacto(ev.hechizo, ev.pos);
          c.aro(ev.pos, 0xffffff, 0.8, 0.22);
        } else if (ev.tipo === 'rayo') {
          c.rayo(ev.desde, ev.hasta);
        } else if (ev.tipo === 'escudoRoto') {
          const quien = actorDe(estado, ev.objetivo);
          if (ES_EGIDA(ev.hechizo)) egidas.get(ev.objetivo)?.vista.roto(quien?.pos ?? ev.pos, quien?.yaw ?? 0);
        } else if (ev.tipo === 'estructuraRota') {
          // aún está dibujada: de ella sale hacia dónde miraba
          const giro = estructuras.get(ev.id)?.objeto.rotation.y;
          const s: Suceso = { pos: ev.pos, dir: giro === undefined ? SIN_RUMBO : { x: Math.sin(giro), y: 0, z: Math.cos(giro) } };
          const propio = EFECTOS[ev.hechizo]?.rota;
          if (propio) propio(s, c);
          else {
            particulas.emitir(ev.pos.x, ev.pos.y + 1, ev.pos.z, { n: 50, color: colorDe(ev.hechizo), rapidez: 5, vida: 0.9, tam: 0.18, peso: 12, radio: 1.2 });
            c.onda(ev.pos, colorDe(ev.hechizo), 2.2);
          }
        } else if (ev.tipo === 'muerte') {
          // la paja es solo de los muñecos; los magos dejan luz y los monstruos tienen su propia caída
          if (estado.monstruos.some((m) => m.id === ev.objetivo)) continue;
          const paja = estado.munecos.some((m) => m.id === ev.objetivo);
          particulas.emitir(ev.pos.x, ev.pos.y + 0.9, ev.pos.z, { n: 34, color: paja ? 0xe2bf62 : 0xffffff, color2: paja ? 0xcfa545 : COLOR_ELEMENTO.neutro, rapidez: 4.5, vida: 0.9, tam: 0.11, estira: 1.5, peso: 9 });
          particulas.emitir(ev.pos.x, ev.pos.y + 0.4, ev.pos.z, { n: 8, forma: 'nube', color: 0xf0d3a0, rapidez: 2.2, vida: 0.7, tam: 0.3, peso: -0.4, roce: 2.5, radio: 0.4 });
        } else if (ev.tipo === 'reaparece') {
          particulas.emitir(ev.pos.x, ev.pos.y + 0.3, ev.pos.z, { n: 26, color: COLOR.menta, color2: 0xffffff, rapidez: 3, vida: 0.7, tam: 0.08, estira: 2.5, peso: -1, radio: 0.5, dir: { x: 0, y: 1, z: 0 }, abre: 0.2 });
          c.onda(ev.pos, COLOR.menta, 1.5);
        }
      }
    },

    actualizar(estado: EstadoMundo, dt: number) {
      reloj += dt;
      RELOJ.value = reloj;

      vivosP.clear();
      for (const e of estado.proyectiles) {
        vivosP.add(e.id);
        let v = proyectiles.get(e.id);
        if (!v) {
          v = reservaP.tomar(e.hechizo);
          v.edad = 0;
          v.vista.nacer?.(e);
          for (const s of estructuras.values()) if (s.dueno === e.dueno && s.clave.startsWith(`${e.hechizo}|`)) s.vista.actua?.();
          proyectiles.set(e.id, v);
        }
        v.edad += dt;
        v.objeto.position.set(e.pos.x, e.pos.y, e.pos.z);
        v.objeto.lookAt(e.pos.x + e.vel.x, e.pos.y + e.vel.y, e.pos.z + e.vel.z);
        const talla = e.radio / radioDe(e.hechizo);
        v.objeto.scale.setScalar(EFECTOS[e.hechizo]?.exacto ? talla : aumento(e.hechizo, v.objeto, e.radio, 1.3 * Math.max(1, talla) * lejania(camara, e.pos.x, e.pos.y, e.pos.z)));
        v.vista.animar?.(e, v.edad, dt, c);
        const rapidez = Math.hypot(e.vel.x, e.vel.y, e.vel.z) || 1;
        let r = rumbos.get(e.hechizo);
        if (!r) rumbos.set(e.hechizo, r = { x: 0, y: 0, z: 0 });
        r.x = v.dir.x = e.vel.x / rapidez; r.y = v.dir.y = e.vel.y / rapidez; r.z = v.dir.z = e.vel.z / rapidez;
      }
      for (const [id, v] of proyectiles) {
        if (vivosP.has(id)) continue;
        proyectiles.delete(id);
        const p = v.objeto.position;
        if (!chocados.has(v.id)) EFECTOS[v.id]?.agota?.({ pos: { x: p.x, y: p.y, z: p.z }, dir: v.dir }, c);
        v.edad = 0;
        if (v.vista.morir) idos.push(v); else reservaP.soltar(v.id, v);
      }
      chocados.clear();
      for (let i = idos.length - 1; i >= 0; i--) {
        const v = idos[i];
        v.edad += dt;
        if (!v.vista.morir!(v.edad, c)) { reservaP.soltar(v.id, v); idos.splice(i, 1); }
      }

      vivosE.clear();
      for (const e of estado.estructuras) {
        vivosE.add(e.id);
        let v = estructuras.get(e.id);
        if (!v) {
          const quien = e.dueno === estado.jugador.id ? estado.jugador : estado.magos.find((m) => m.id === e.dueno);
          v = reservaE.tomar(claveDe(e.hechizo, e.forma.tipo, quien?.equipo ?? equipo, !!duelo && e.dueno !== estado.jugador.id));
          v.dueno = e.dueno;
          estructuras.set(e.id, v);
          if (v.vista.nacer) v.vista.nacer(e, c);
          else particulas.emitir(e.pos.x, e.pos.y + 0.2, e.pos.z, { n: 30, color: colorDe(e.hechizo), rapidez: 3, vida: 0.6, tam: 0.12, radio: 1.2 });
        }
        v.objeto.position.set(e.pos.x, e.pos.y, e.pos.z);
        v.objeto.rotation.y = e.yaw;
        v.vista.animar(e, dt, c);
      }
      for (const [id, v] of estructuras) if (!vivosE.has(id)) { reservaE.soltar(v.clave, v); estructuras.delete(id); }

      vivasZ.clear();
      for (const real of estado.zonas) {
        let z = real;
        vivasZ.add(z.id);
        if (hielo && z.hechizo === 'deslizamiento-de-marea') continue; // todos sus tramos son una sola franja
        const efecto = EFECTOS[z.hechizo];
        let v = zonas.get(z.id);
        if (!v) {
          v = reservaZ.tomar();
          v.talla = NaN;
          v.suelo = DESDE_ARRIBA.has(z.hechizo) && z.dueno !== estado.jugador.id ? superficie(z.pos.x, z.pos.z, estado.jugador.pos.y, estado.estructuras, duelo?.arena) : null;
          if (v.suelo !== null) z = { ...real, pos: { x: z.pos.x, y: v.suelo, z: z.pos.z } };
          v.hechizo = z.hechizo;
          zonas.set(z.id, v);
          if (efecto?.zona) {
            v.propia = reservaPropia.tomar(z.hechizo);
            v.propia.nacer?.(z, c);
          }
        }
        if (v.suelo !== null && z === real) z = { ...real, pos: { x: z.pos.x, y: v.suelo, z: z.pos.z } };
        const talla = z.largo + z.ancho * 97 + z.radio * 9409;
        if (v.talla !== talla) { dibujarZona(v, z, z.dueno !== estado.jugador.id); v.talla = talla; } // hay zonas que crecen
        v.objeto.position.set(z.pos.x, z.pos.y, z.pos.z);
        v.objeto.rotation.y = z.yaw;
        const avance = z.total > 0 ? Math.min(1, Math.max(0, 1 - z.restante / z.total)) : 1;
        const aviso = z.fase === 'aviso';
        const color = aviso ? COLOR_ZONA[elementoDe(z.hechizo)].color : efecto?.suelo?.color ?? colorDe(z.hechizo);
        const relleno = v.relleno.material as THREE.MeshBasicMaterial;
        relleno.color.setHex(color);
        relleno.opacity = aviso ? 0.2 + avance * 0.35 : efecto?.suelo?.relleno ?? 0.4;
        const borde = v.borde.material as THREE.MeshBasicMaterial;
        borde.opacity = aviso ? 0.7 + Math.sin(reloj * 20) * 0.3 : 0.95;
        if (v.propia) {
          v.propia.objeto.position.copy(v.objeto.position);
          v.propia.objeto.rotation.y = z.yaw;
          v.propia.animar(z, avance, dt, c);
        } else if (!aviso && z.forma !== 'circulo') {
          particulas.emitir(z.pos.x + Math.sin(z.yaw) * z.largo * avance, 0.2, z.pos.z + Math.cos(z.yaw) * z.largo * avance,
            { n: 3, color, rapidez: 2.5, vida: 0.4, tam: 0.12, radio: z.ancho / 2 });
        }
      }
      hielo?.(estado.zonas);
      for (const [id, v] of zonas) {
        if (vivasZ.has(id)) continue;
        if (v.propia) { reservaPropia.soltar(v.hechizo, v.propia); v.propia = null; }
        reservaZ.soltar(v);
        zonas.delete(id);
      }

      for (let i = rastros.length - 1; i >= 0; i--) {
        const r = rastros[i];
        r.restante -= dt;
        const quien = actorDe(estado, r.lanzador);
        if (quien) {
          const dx = quien.pos.x - r.antes.x;
          const dz = quien.pos.z - r.antes.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.001) { r.dir.x = dx / d; r.dir.z = dz / d; }
          r.antes.x = quien.pos.x; r.antes.z = quien.pos.z;
          const propia = EFECTOS[r.hechizo]?.estela;
          if (propia) propia(quien.pos, r.dir, dt, c);
          else particulas.emitir(quien.pos.x, quien.pos.y + 0.8, quien.pos.z, { n: 5, color: colorDe(r.hechizo), rapidez: 0.7, vida: 0.3, tam: 0.07, peso: 0, radio: 0.35 });
        }
        if (r.restante <= 0) rastros.splice(i, 1);
      }
      if (duelo) { // al pasar a mirar a otro mago cambia quién está en la lista
        const esta = (id: string) => id === estado.jugador.id || estado.magos.some((m) => m.id === id);
        for (const [id, e] of egidas) if (!esta(id)) { reservaG.soltar(e.id, e.vista); egidas.delete(id); }
        for (const [id, b] of presos) if (!esta(id)) { encierros.soltar(b); presos.delete(id); }
      }
      const propia = egidaDe(estado.jugador);
      propia.actualizar(estado.jugador, dt);
      // con la cámara pegada al mago se vería desde dentro y taparía la pantalla: se recoge a la vez que él se desvanece
      const { x, z } = estado.jugador.pos;
      propia.objeto.scale.multiplyScalar(Math.max(0.001, THREE.MathUtils.smoothstep(Math.hypot(camara.position.x - x, camara.position.z - z), 1, 1.8)));
      for (const m of estado.magos) egidaDe(m).actualizar(m, dt);
      for (const a of [estado.jugador, ...estado.munecos, ...estado.magos]) {
        const preso = a.estados.atrapado > 0 && a.reaparece <= 0;
        let b = presos.get(a.id);
        if (preso) {
          if (!b) { presos.set(a.id, b = encierros.tomar()); b.edad = 0; }
          b.edad += dt;
          const talla = 'escala' in a ? a.escala : 1;
          b.objeto.position.set(a.pos.x, a.pos.y + 1.15 * talla, a.pos.z);
          const r = 1.3 * talla * Math.max(0.05, rebote(b.edad / 0.3)) * (1 + Math.sin(b.edad * 5) * 0.025);
          b.objeto.scale.set(r, r * 1.08, r);
          b.animar(b.edad);
        } else if (b) {
          reventarBurbuja(b.objeto.position, c, 1.2);
          encierros.soltar(b);
          presos.delete(a.id);
        }
      }
      for (const r of rayos) r.actualizar(dt);
      c.actualizar(dt);
    },
  };
}
