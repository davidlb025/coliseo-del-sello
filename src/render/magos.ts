// Todos los magos de la partida: el jugador y sus rivales. Las figuras se preparan antes de empezar.
import * as THREE from 'three';
import { crearMago, type Mago } from './mago';
import { hechizoPorId } from '../datos/hechizos';
import { equipoArchimago, selloDe } from '../datos/coliseo';
import { COLOR_ELEMENTO, cono, fundir, pieza } from './comun';
import { terminar } from './reservas';
import { TINTE_RIVAL } from './vestuario';
import type { Aspecto } from './galas';
import type { Contexto } from './efectos/base';
import type { Combate, Equipo, EstadoMago, EstadoMundo, RangoMago } from '../contratos';

const ROJO = 0xd4213a;
const VINO = 0x3a0713;
const PLACA = hechizoPorId('armado-de-arcilla')?.fijos.pe ?? 28;
/** Lo que tarda en desvanecerse un rival caído. */
const DESVANECE = 2.4;

const elementoDe = (e: Equipo) => hechizoPorId(e.inventarios[0][0] ?? '')?.elemento ?? 'neutro';
const claveDe = (e: Equipo, rival: boolean, a?: Aspecto) => [e.personaje, e.sombrero, e.ropaje, e.botas, e.baculo, a ?? '', rival ? elementoDe(e) : ''].join('|');

/** Anillo rojo a los pies con cuatro muescas: distingue al rival sin tapar su ropa. */
function geoSenal(): THREE.BufferGeometry {
  const plano = (r0: number, r1: number, color: number, y: number) => pieza(new THREE.RingGeometry(r0, r1, 28), color, { r: [-Math.PI / 2, 0, 0], p: [0, y, 0] });
  return fundir([plano(0.5, 0.62, VINO, 0), plano(0.525, 0.595, ROJO, 0.004),
    ...[0, 1, 2, 3].map((i) => { const a = (i + 0.5) * Math.PI / 2; return pieza(new THREE.CircleGeometry(0.12, 3), ROJO, { p: [Math.sin(a) * 0.68, 0.006, Math.cos(a) * 0.68], r: [-Math.PI / 2, 0, a - Math.PI / 2] }); })]);
}
/** Punta de flecha sobre la cabeza: el rival se encuentra también entre el público. */
const geoFlecha = () => fundir([cono(0.13, 0.22, 4, 0xff3348, { r: [Math.PI, 0, 0] }), cono(0.155, 0.05, 4, VINO, { p: [0, 0.135, 0] })]);

/** Online, cada rival lleva su forma y su color, los mismos que en la interfaz (`.marca-N`): triángulo, cuadrado y círculo. */
export const MARCAS = [{ lados: 3, color: 0xffb03a }, { lados: 4, color: 0x6fd8ff }, { lados: 32, color: 0xe39bff }] as const;
export function geoMarca({ lados, color }: (typeof MARCAS)[number]): THREE.BufferGeometry {
  // mismo hueco para los pies en las tres: el radio crece cuanto menos lados
  const r = 0.5 / Math.max(0.62, Math.cos(Math.PI / lados));
  const g = 1 / Math.cos(Math.PI / lados); // el radio se mide en las esquinas: así el trazo es igual de ancho en las tres
  const plano = (r0: number, r1: number, c: number, y: number) => pieza(new THREE.RingGeometry(r0, r1, lados, 1, Math.PI / 2), c, { r: [-Math.PI / 2, 0, 0], p: [0, y, 0] });
  return fundir([plano(r - 0.04 * g, r + 0.16 * g, 0x1d1626, 0), plano(r, r + 0.12 * g, color, 0.004)]);
}
const geoFlechaMarca = (color: number) => fundir([cono(0.13, 0.22, 4, color, { r: [Math.PI, 0, 0] }), cono(0.155, 0.05, 4, 0x1d1626, { p: [0, 0.135, 0] })]);

/** Los rangos altos se ven venir: más altos y con más gala. Solo dibujo; el daño y el choque no cambian. */
const RANGO: Record<RangoMago, { talla: number; aspecto?: Aspecto }> = {
  aprendiz: { talla: 1 }, adepto: { talla: 1.03 }, mago: { talla: 1.06, aspecto: 'mago' }, maestro: { talla: 1.1, aspecto: 'maestro' },
};

/** Online: más lejos de esto, un rival no proyecta la sombra de manos, botas y antebrazos, que cae dentro de la de la túnica. */
const SOMBRA_FINA = 14;

interface Figura { mago: Mago; clave: string; menudas: THREE.Mesh[] }
interface Rival { senal: THREE.Mesh; flecha: THREE.Mesh; caido: number; furia: number }

type Pedido = [escena: THREE.Scene, jugador: Equipo, combate: Combate | undefined, c: Pick<Contexto, 'particulas' | 'onda' | 'estrella' | 'reducido'>, online?: Equipo[]];
export const crearMagos = (...p: Pedido) => terminar(levantarMagos(...p));

/** Las figuras, una a una para poder repartirlas entre fotogramas. */
export function* levantarMagos(...[escena, jugador, combate, c, online]: Pedido) {
  /** De un rival online no se conocen los hechizos: su tinte es siempre el neutro. */
  const sinHechizos = (e: Equipo): Equipo => ({ ...e, inventarios: [[null, null, null, null], [null, null, null, null], [null, null, null, null]] });
  const libres: Figura[] = [];
  const puestas = new Map<string, Figura>();
  const rivales = new Map<string, Rival>();
  const nueva = (e: Equipo, rival: boolean, aspecto?: Aspecto): Figura => {
    const mago = crearMago(e, aspecto, rival ? TINTE_RIVAL[elementoDe(e)] : undefined, COLOR_ELEMENTO[elementoDe(e)]);
    mago.grupo.visible = false;
    escena.add(mago.grupo);
    const menudas: THREE.Mesh[] = [];
    mago.grupo.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.castShadow) return;
      o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere!.radius < 0.26) menudas.push(o);
    });
    return { mago, clave: claveDe(e, rival, aspecto), menudas };
  };
  const jefe = combate?.enemigos.find((f) => f.tipo === 'mago' && f.jefe !== undefined);
  const galaJefe: Aspecto | undefined = jefe?.tipo !== 'mago' ? undefined : jefe.jefe === 'archimago-del-sello' ? 'archimago' : 'archimaga';
  const aspectoDe = (m: EstadoMago): Aspecto | undefined => (m.jefe ? galaJefe : galaJefe === 'archimaga' && m.nombre ? 'agua' : m.rango && RANGO[m.rango].aspecto);

  const propio = nueva(jugador, false);
  libres.push(propio);
  yield;
  for (const f of combate?.enemigos ?? []) {
    if (f.tipo !== 'mago') continue;
    libres.push(nueva(f.equipo, true, f.jefe ? galaJefe : f.rango && RANGO[f.rango].aspecto));
    if (f.jefe === 'archimaga-de-las-mareas') libres.push(nueva(f.equipo, true, 'agua'));
    if (f.jefe === 'archimago-del-sello') for (const furia of [1, 2] as const) libres.push(nueva(equipoArchimago(furia, combate!.semilla), true, 'archimago'));
  }

  for (const e of online ?? []) { libres.push(nueva(sinHechizos(e), true)); yield; }

  const matSenal = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  const matFlecha = new THREE.MeshBasicMaterial({ vertexColors: true });
  const gSenal = geoSenal();
  const gFlecha = geoFlecha();
  const marcas = (online ?? []).map((_, i) => ({ senal: geoMarca(MARCAS[i]), flecha: geoFlechaMarca(MARCAS[i].color) }));
  const nuevoRival = (marca?: number): Rival => {
    const g = marca === undefined ? undefined : marcas[marca];
    const senal = new THREE.Mesh(g?.senal ?? gSenal, matSenal);
    const flecha = new THREE.Mesh(g?.flecha ?? gFlecha, matFlecha);
    senal.renderOrder = 1;
    if (g) senal.name = 'marca';
    senal.visible = flecha.visible = false;
    escena.add(senal, flecha);
    return { senal, flecha, caido: 0, furia: 0 };
  };
  const reserva = Array.from({ length: combate ? 4 : 0 }, () => nuevoRival());
  /** Online: la marca de cada rival es su puesto al empezar, aunque luego caiga alguno. */
  const deMarca = marcas.map((_, i) => nuevoRival(i));
  /** La misma, para su Fuego fatuo: sin ella se sabría cuál es la copia. */
  const deCopia = marcas.map((_, i) => nuevoRival(i));
  const punta = new THREE.Vector3();
  /** Al caer y mirar a otro, la marca del mirado: va con él, que ahora es `jugador`. */
  let mirado: Rival | undefined;
  let sombrasFinas = true;
  let reloj = 0;
  const aqui = new THREE.Vector3();
  let sello: ReturnType<typeof selloDe> = 'entero';

  const ponerMarca = (r: Rival, pos: { x: number; y: number; z: number }, yaw: number, talla = 1) => {
    r.senal.visible = r.flecha.visible = true;
    r.senal.position.set(pos.x, pos.y + 0.028, pos.z);
    r.senal.rotation.y = yaw;
    r.flecha.position.set(pos.x, pos.y + 2.6 * talla + Math.sin(reloj * 2.4) * 0.04, pos.z);
    r.flecha.rotation.y = reloj * 1.4;
  };

  function figura(m: EstadoMago, rival: boolean): Mago {
    const aspecto = aspectoDe(m);
    const clave = claveDe(m.equipo, rival, aspecto);
    let f = puestas.get(m.id);
    if (f?.clave !== clave) {
      if (f) { f.mago.grupo.visible = false; f.mago.desvanecer(1); libres.push(f); }
      const i = libres.findIndex((x) => x.clave === clave);
      f = i >= 0 ? libres.splice(i, 1)[0] : nueva(m.equipo, rival, aspecto);
      f.mago.grupo.visible = true;
      puestas.set(m.id, f);
    }
    return f!.mago;
  }

  return {
    /** Con false, las piezas menudas de los magos no dan sombra; el bulto sí. */
    sombrasFinas(si: boolean): void { sombrasFinas = si; },
    /** El del jugador, también antes de empezar. */
    propio: propio.mago,
    /** Figura de un mago ya dibujado. */
    de: (id: string): Mago | undefined => puestas.get(id)?.mago,
    furia(id: string): void { const r = rivales.get(id); if (r) { r.furia = 1; } },
    /** Antes de actualizar a nadie: en qué está el Sello del Archimago. */
    empezar(estado: EstadoMundo): void {
      sello = selloDe(estado);
      if (deMarca.length && !rivales.size) estado.magos.forEach((m, i) => { if (deMarca[i]) rivales.set(m.id, deMarca[i]); });
      // al pasar a mirar a otro mago cambia quién es rival: el que ya no lo es deja su figura
      if (online) for (const [id, f] of puestas) {
        if (id === estado.jugador.id || estado.magos.some((m) => m.id === id)) continue;
        f.mago.grupo.visible = false;
        f.mago.desvanecer(1);
        libres.push(f);
        puestas.delete(id);
        const r = rivales.get(id);
        if (r) r.senal.visible = r.flecha.visible = false;
      }
      deCopia.forEach((r) => { r.senal.visible = r.flecha.visible = false; });
      if (online) for (const e of estado.estructuras) {
        const r = e.hechizo === 'fuego-fatuo' && e.dueno !== estado.jugador.id ? deCopia[deMarca.indexOf(rivales.get(e.dueno)!)] : undefined;
        if (r) ponerMarca(r, e.pos, e.yaw);
      }
      if (online) {
        mirado = undefined;
        for (const [id, r] of rivales) if (deMarca.includes(r) && !estado.magos.some((m) => m.id === id)) mirado = r;
      }
    },
    actualizar(m: EstadoMago, dt: number, rival: boolean): Mago {
      // online cada uno conserva sus colores aunque se mire a otro: el mirado es `jugador` y el propio, ya caído, va en la lista
      const mago = figura(m, online ? (rival ? deMarca.includes(rivales.get(m.id)!) : !!mirado) : rival);
      const giro = m.yaw; // sin suavizar: el cuerpo gira a la vez que la cámara
      const muerto = m.reaparece > 0;
      const g = mago.grupo;
      const talla = m.escala * (m.rango ? RANGO[m.rango].talla : 1);
      g.position.set(m.pos.x, m.pos.y, m.pos.z);
      g.rotation.y = giro;
      g.scale.setScalar(talla);
      mago.animar(dt, {
        // a mayor escala, la misma velocidad son menos pasos
        adelante: (m.vel.x * Math.sin(giro) + m.vel.z * Math.cos(giro)) / talla,
        lado: (m.vel.x * Math.cos(giro) - m.vel.z * Math.sin(giro)) / talla,
        vertical: m.vel.y,
        muerto,
        elemento: m.preparando ? hechizoPorId(m.preparando.hechizo)?.elemento : undefined,
        enSuelo: m.enSuelo,
        preparando: m.preparando && m.preparando.total > 0 ? 0.05 + 0.95 * (1 - m.preparando.restante / m.preparando.total) : 0,
        pitch: m.pitch,
      });
      mago.armar(Math.min(1, m.armadura / PLACA));
      if (!rival) {
        aqui.copy(g.position);
        for (const o of puestas.get(m.id)!.menudas) o.castShadow = sombrasFinas;
        if (mirado) {
          mirado.senal.visible = !muerto;
          mirado.senal.position.set(m.pos.x, m.pos.y + 0.028, m.pos.z);
          mirado.senal.rotation.y = m.yaw;
        }
        return mago;
      }
      const cerca = sombrasFinas && (!online || aqui.distanceTo(g.position) < SOMBRA_FINA);
      for (const o of puestas.get(m.id)!.menudas) o.castShadow = cerca;

      reloj += dt;
      let r = rivales.get(m.id);
      if (!r) rivales.set(m.id, r = reserva.pop() ?? nuevoRival());
      r.senal.visible = r.flecha.visible = !muerto && (!online || deMarca.includes(r)); // el propio, ya caído, no lleva marca
      r.senal.position.set(m.pos.x, (online ? m.pos.y : 0) + 0.028, m.pos.z); // online va a los pies también en el aire y sobre un pedestal
      r.senal.scale.setScalar(talla * (m.jefe ? 1.25 : 1));
      r.senal.rotation.y = online ? m.yaw : reloj * 0.5; // la forma se lee mejor quieta: apunta a donde mira
      r.flecha.position.set(m.pos.x, m.pos.y + (m.jefe ? 2.75 : 2.6) * talla + Math.sin(reloj * 2.4) * 0.04, m.pos.z);
      r.flecha.rotation.y = reloj * 1.4;
      if (muerto) {
        const antes = r.caido;
        r.caido += dt;
        if (antes < DESVANECE && r.caido >= DESVANECE) {
          c.particulas.emitir(m.pos.x, m.pos.y + 0.3, m.pos.z, { n: 14, forma: 'nube', color: 0xffffff, color2: 0xd9ccff, rapidez: 1.6, vida: 0.8, tam: 0.34, peso: -0.8, roce: 2, radio: 0.6 });
        }
        g.visible = r.caido < DESVANECE;
        return mago;
      }
      r.caido = 0;
      g.visible = true;
      if (r.furia > 0) {
        r.furia = 0;
        const color = COLOR_ELEMENTO[elementoDe(m.equipo)];
        const pecho = { x: m.pos.x, y: m.pos.y + 1.2 * m.escala, z: m.pos.z };
        c.estrella(pecho, 0xffffff, 1.9, 0.28);
        c.onda(m.pos, color, 5, 0.6);
        c.particulas.emitir(pecho.x, pecho.y, pecho.z, { n: 60, color, color2: 0xffffff, rapidez: 7, vida: 0.9, tam: 0.12, estira: 2.2, peso: 3, radio: 0.4 });
      }
      // con el Sello roto recibe más: esquirlas doradas a su alrededor. Pasajeras en cada furia; con grietas y sin fin si el combate se alarga
      const roto = m.jefe && sello === 'roto';
      mago.agrietar(roto);
      if ((m.recibe ?? 1) > 1) {
        for (let i = 0; i < 2; i++) {
          const a = reloj * 5 + i * Math.PI;
          c.particulas.emitir(m.pos.x + Math.sin(a) * 1.05, m.pos.y + 0.5 + ((reloj * 0.9 + i * 0.5) % 1) * 2, m.pos.z + Math.cos(a) * 1.05, { n: 1, color: 0xffe27a, color2: 0xffffff, rapidez: 0.4, vida: 0.45, tam: 0.12, peso: 0 });
        }
      }
      return mago;
    },
    punta: (id: string) => { const f = puestas.get(id); if (!f) return null; f.mago.grupo.updateMatrixWorld(); return f.mago.punta(punta); },
  };
}
