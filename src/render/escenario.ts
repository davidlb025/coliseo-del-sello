// El mago en la arena al atardecer, a pantalla completa, detrás de los selectores. También lanza de verdad
// el hechizo que se señala: la simulación de Práctica con un solo muñeco y los efectos del combate.
import * as THREE from 'three';
import { crearSimulacion } from '../sim';
import { ARENA } from '../datos/arena';
import { BASICOS, HECHIZOS, hechizoPorId } from '../datos/hechizos';
import { calcularStats } from '../stats';
import { crearAmbiente } from './ambiente';
import { levantarColiseo } from './coliseo';
import { miraObjetivo } from './camara';
import { acercarAngulo, crearRenderer, fundir, liberar, materialPlano, movimientoReducido, suave } from './comun';
import { FOV, MUNECO, POSA, SITIO, apuntar, cajaDe, distanciaDe, huecoUtil, meter, type Caja, type Hueco, type Vista } from './encuadre';
import { crearPareja, type Duelo, type Quien } from './duelo';
import { crearHechizos } from './hechizos';
import { precargarMiniaturas } from './miniaturas';
import { QUIETO, crearMago, type Mago } from './mago';
import { crearMunecos } from './munecos';
import { crearParticulas } from './particulas';
import { sombrero as piezasSombrero } from './vestuario';
import { asomar, calentar, terminar } from './reservas';
import type { AtaqueBasicoId, EgidaId, Entrada, Equipo, EstadoMundo, Evento, Hechizo, HechizoId, Inventario, Simulacion, StatsHechizo } from '../contratos';

export type ParteEscenario = 'cuerpo' | 'sombrero' | 'ropaje' | 'botas' | 'baculo' | 'lanzar';
export type { Duelo, Hueco, Quien };

export interface Escenario {
  mostrar(equipo: Equipo): void;
  encuadrar(parte: ParteEscenario, hueco: Hueco): void;
  /** El mago lanza ese hechizo en bucle; `null` para parar. */
  lanzarVista(hechizo: HechizoId | null): void;
  saludar(): void;
  /** Suma giro al mago, en radianes (al arrastrar). */
  girar(radianes: number): void;
  redimensionar(ancho: number, alto: number): void;
  /** Con o sin sombrero, sin tocar el equipo. Se mantiene al cambiar de ropa; va y viene flotando, sin gesto. */
  sombrero(visible: boolean): void;
  /** Punto de esa parte del mago, en píxeles CSS desde la esquina del lienzo, en el fotograma actual; null si aún no hay mago o queda detrás. */
  ancla(parte: 'sombrero' | 'ropaje' | 'botas'): { x: number; y: number } | null;
  /**
   * Presentación, final o sala de un duelo, con sus rivales en escena; `null` para volver a lo normal. Caben todos en `hueco`.
   * Repetir el mismo momento solo recoloca; con otro momento, u otros rivales, empieza de nuevo. En la sala no: se llama con
   * cada cambio y solo cambia el mago al que le toca (el propio se viste con `mostrar`).
   */
  duelo(cual: Duelo | null, hueco?: Hueco): void;
  /**
   * Punto justo encima de ese mago del duelo o, con 'suelo', justo debajo de sus pies y de su sello; en píxeles CSS desde la
   * esquina del lienzo, y null si no lo hay. En la sala vale también para los sitios libres, a la misma altura que los demás.
   */
  anclaDuelo(quien: Quien, donde?: 'cabeza' | 'suelo'): { x: number; y: number } | null;
  destruir(): void;
}

/** Giro del mago hacia un lado de la cámara; arrastrando se cambia. */
const GIRO = 0.35;
/** Hacia el muñeco. */
const ATACA = Math.PI / 2;
/** Paso con el que vuelve a su sitio entre un lanzamiento y otro. */
const ANDAR = 4.5;
/** Espera antes de lanzar lo señalado: al pasar por la lista no se lanza nada. */
const ESPERA = 0.18;
/** Ritmo con el que cámara y cuerpo van juntos a otra parte: medio segundo largo, arrancando y posándose suave. */
const COMPAS = 11.5;
/** Lo rápido que el destino llega al muelle: evita el tirón del primer fotograma. */
const AVISO = 20;
/** Milisegundos por fotograma que se dedican a adelantar hechizos. */
const RATO = 4;
/** Segundos tranquilos tras aparecer antes de ponerse a adelantar. */
const REPOSO = 0.6;
/** Lo que tarda el sombrero en aparecer o desaparecer, en segundos. */
const VUELO = 0.36;
/** `alAire`: el sombrero que se quita o se pone a la vista. */
type Vestido = Equipo & { alAire?: string };
const VACIO: Inventario = [null, null, null, null];

/** Atardecer del menú: sol cálido y rasante, sombras violetas. */
function luces(escena: THREE.Scene): void {
  escena.add(new THREE.HemisphereLight(0x9a90f0, 0x8a6890, 1.9));
  const sol = new THREE.DirectionalLight(0xffc48a, 3.9);
  sol.position.set(SITIO.x - 9, 9, SITIO.z + 12);
  sol.target.position.set(SITIO.x + 3, 0, SITIO.z);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  const c = sol.shadow.camera;
  c.left = -11; c.right = 11; c.top = 11; c.bottom = -11; c.far = 50;
  sol.shadow.bias = -0.002; // telas de dos caras y sol rasante: con menos, se motean
  sol.shadow.normalBias = 0.05;
  sol.shadow.radius = 3;
  // borde frío por detrás: separa al mago del graderío
  const borde = new THREE.DirectionalLight(0x9d8cff, 1.8);
  borde.position.set(SITIO.x + 9, 7, SITIO.z - 9);
  borde.target.position.set(SITIO.x, 1, SITIO.z);
  // relleno bajo y de frente: la cara no se queda a oscuras bajo el ala
  const cara = new THREE.DirectionalLight(0xffd2ac, 1.1);
  cara.position.set(SITIO.x - 10, 1.2, SITIO.z + 1);
  cara.target.position.set(SITIO.x, 1.2, SITIO.z);
  escena.add(sol, sol.target, borde, borde.target, cara, cara.target);
}

interface Funcion { id: HechizoId; sim: Simulacion; t: number; tiros: number; defensa: boolean; dura: number; caja: Caja }

/** Lo que además usan la precarga y la página de pruebas. */
interface Completo extends Escenario {
  info: THREE.WebGLInfo;
  camara: THREE.PerspectiveCamera;
  /** Rumbo del mago, en radianes. */
  rumbo(): number;
  paso(dt: number): void;
  adelantado(): boolean;
  /** Viste, compila y sube a la tarjeta por partes, con el lienzo aún fuera de la página. */
  calentarse(equipo: Equipo, sinHechizos?: boolean): Generator<void, void>;
  /** Como recién montado, para guardarlo. */
  descansar(): void;
}

/** El montaje, a trozos: así cabe entre fotograma y fotograma del menú. */
function* montar(canvas: HTMLCanvasElement): Generator<void, Completo> {
  const renderer = crearRenderer(canvas, false);
  yield;
  const escena = new THREE.Scene();
  escena.background = new THREE.Color(0x3a2f63);
  // sombra violeta del fondo: empieza justo detrás de lo que se mira (se ajusta en `mirar`)
  const niebla = new THREE.Fog(0x33254f, 10, 40);
  escena.fog = niebla;
  const camara = new THREE.PerspectiveCamera(FOV, 1, 0.1, 220);
  luces(escena);
  const ambiente = crearAmbiente(true);
  yield;
  const coliseo = yield* levantarColiseo();
  coliseo.traverse((o) => {
    const m = o as THREE.Mesh;
    // la arena, algo apagada: manda el mago. Sin pedestales, que se cruzan con los hechizos.
    if (m.isMesh) (m.material as THREE.MeshLambertMaterial).color.setRGB(0.56, 0.49, 0.6);
    if (o.name === 'pedestal') o.visible = false;
  });
  escena.add(coliseo, ambiente.grupo);
  const reducido = movimientoReducido();

  const tablado = new THREE.Group(); // muñeco: solo mientras se lanza
  tablado.visible = false;
  escena.add(tablado);
  yield;
  const munecos = crearMunecos(tablado as unknown as THREE.Scene);
  const particulas = crearParticulas(escena, camara);

  let equipo: Equipo | null = null;
  let hechizos: ReturnType<typeof crearHechizos> | null = null;
  let mago: Mago | null = null;
  let firma = '';
  const viejos: Mago[] = [];
  let listo = false;
  let calma = 0;

  let ancho = 1;
  let alto = 1;
  let hueco: Hueco | null = null;
  let parte: ParteEscenario = 'cuerpo';
  let giroMeta = GIRO;
  let giro = POSA + giroMeta;
  /** Cuánto presenta el báculo. */
  let exhibe = 0;
  /** Cuánto se recoge el bajo de la túnica, para ver las botas. */
  let recoge = 0;
  let cubierto = true;
  /** El sombrero en el aire, sobre la cabeza. */
  let vuelo: { objeto: THREE.Object3D; t: number; pone: boolean; con: Equipo; sin: Equipo; tapa: boolean } | null = null;
  /** Lo último pedido; se viste en el siguiente fotograma. */
  let porVestir: Equipo | null = null;
  const vista: Vista = { x: 0, y: 1, z: 0, rumbo: POSA, sube: 0.07, fov: FOV, d: 6, bruma: 60, ox: 0, oy: 0 };
  const meta = { ...vista };
  let colocada = false;
  const pareja = crearPareja(escena, reducido);
  /** Velocidad de todo lo que viaja: al cambiar de idea a medias se sigue desde donde se está, sin parar en seco. */
  const inercia: Record<string, number> = {};
  const guia: Record<string, number> = {};
  function fijar(nombre: string, valor: number): number { inercia[nombre] = 0; return guia[nombre] = valor; }
  /** Un paso de `x` hacia `hasta` con muelle crítico: no se pasa ni tiembla. */
  function llevar(nombre: string, x: number, hasta: number, dt: number): number {
    if (reducido) return fijar(nombre, hasta);
    hasta = guia[nombre] = hasta + ((guia[nombre] ?? x) - hasta) * Math.exp(-AVISO * dt);
    const v = inercia[nombre] ?? 0;
    const d = x - hasta;
    const k = (v + COMPAS * d) * dt;
    const e = Math.exp(-COMPAS * dt);
    inercia[nombre] = (v - COMPAS * k) * e;
    return hasta + (d + k) * e;
  }

  let pedido: HechizoId | null = null;
  let espera = 0;
  let funcion: Funcion | null = null;
  let resto = 0;
  /** Lo que se ve menos lo que dice la simulación: al empezar de nuevo se recorre andando. */
  const falta = { mago: new THREE.Vector3(), muneco: new THREE.Vector3() };
  const visto = { mago: new THREE.Vector3(SITIO.x, 0, SITIO.z), muneco: new THREE.Vector3(MUNECO.x, 0, MUNECO.z) };
  const andado = new THREE.Vector3();

  const punto = new THREE.Vector3();

  function mirar(dt: number): void {
    if (pareja.activa) {
      pareja.mirar(vista, hueco, ancho, alto);
      return enfocar();
    }
    apuntar(meta, parte === 'lanzar', hueco, ancho, alto, funcion?.caja);
    meta.rumbo = acercarAngulo(vista.rumbo, meta.rumbo, 1); // por el lado corto
    for (const k of Object.keys(vista) as (keyof typeof vista)[]) {
      vista[k] = colocada ? llevar(k, vista[k], meta[k], dt) : fijar(k, meta[k]);
    }
    colocada = true;
    enfocar();
  }
  function enfocar(): void {
    meter(vista); // tampoco a medio camino
    camara.position.set(vista.x, Math.max(0.12, vista.y), vista.z);
    camara.rotation.set(-vista.sube, vista.rumbo, 0, 'YXZ');
    camara.fov = vista.fov;
    camara.setViewOffset(ancho, alto, vista.ox, vista.oy, ancho, alto);
    camara.updateMatrixWorld();
    niebla.near = vista.d + 3;
    niebla.far = vista.d + vista.bruma;
  }

  /** Empieza de cero: arena limpia, el mago en su sitio y el muñeco entero. */
  function empezar(id: HechizoId): Funcion | null {
    const h = hechizoPorId(id);
    if (!h || !equipo) return null;
    const defensa = h.categoria === 'defensiva';
    const basico = BASICOS.some((b) => b.id === id);
    // el Derrumbe necesita un muro propio que derribar
    const lanza: Inventario = id === 'derrumbe-dirigido' ? ['muro-de-terra', id, null, null] : [basico ? null : id, null, null, null];
    const suyo: Equipo = {
      ...equipo, inventarios: [lanza, VACIO, VACIO],
      ataqueBasico: basico && !defensa ? id as AtaqueBasicoId : equipo.ataqueBasico,
      escudoBasico: basico && defensa ? id as EgidaId : equipo.escudoBasico,
    };
    const sim = crearSimulacion(suyo);
    const e = sim.estado;
    e.munecos.splice(0, e.munecos.length, e.munecos[0]);
    // para ver una defensa, el muñeco ataca
    Object.assign(e.munecos[0], { tipo: 'lanzador', activo: defensa });
    const stats = calcularStats(h, suyo);
    const lejos = distanciaDe(h, stats, hueco);
    Object.assign(e.jugador.pos, { x: MUNECO.x - lejos, y: 0, z: SITIO.z });
    falta.mago.copy(visto.mago).sub(e.jugador.pos);
    falta.muneco.copy(visto.muneco).sub(MUNECO);
    if (defensa) {
      // el muñeco tarda en atacar: se adelanta el reloj para que la defensa reciba el golpe recién puesta
      const quieto: Entrada = { mover: { x: 0, z: 0 }, yaw: ATACA, pitch: 0, origenMira: e.jugador.pos, direccionMira: { x: 1, y: 0, z: 0 }, saltar: false, lanzar: null, cambioInventario: 0, alternarLanzador: false, basico: null };
      for (let i = 0; i < 60; i++) sim.paso(1 / 60, quieto);
      sim.drenarEventos();
    }
    return { id, sim, t: 0, tiros: 0, defensa, caja: cajaDe(h, stats, MUNECO.x - lejos), dura: defensa ? 4.3 : 3.6 };
  }

  /** Lo que quede en pie se rompe a la vista, no desaparece. */
  function recoger(): void {
    if (!funcion || !hechizos) return;
    const e = funcion.sim.estado;
    hechizos.eventos(e.estructuras.map((x): Evento => ({ tipo: 'estructuraRota', id: x.id, hechizo: x.hechizo, pos: x.pos })), e);
    hechizos.actualizar({ ...e, proyectiles: [], estructuras: [], zonas: [], jugador: { ...e.jugador, escudo: null } } as EstadoMundo, 1 / 60);
  }

  function pasoFuncion(f: Funcion, dt: number): void {
    const e = f.sim.estado;
    const j = e.jugador;
    f.t += dt;
    const primero = f.defensa ? 0.6 : 0.35;
    const orden: Entrada['lanzar'] = f.t >= primero && f.tiros === 0 ? 0 : f.id === 'derrumbe-dirigido' && f.t >= 1.5 && f.tiros === 1 ? 1 : null;
    if (orden !== null) f.tiros++;
    const h = hechizoPorId(f.id)!;
    const esBasico = BASICOS.some((b) => b.id === f.id);
    const m = e.munecos[0];
    const blanco = { x: m.pos.x, y: m.pos.y + 1, z: m.pos.z };
    const origen = miraObjetivo(j.pos, Math.PI / 2, 0, []).origen;
    const d = new THREE.Vector3(blanco.x - origen.x, blanco.y - origen.y, blanco.z - origen.z).normalize();
    f.sim.paso(dt, {
      mover: { x: 0, z: h.categoria === 'movimiento' && f.tiros === 1 && f.t < primero + 0.5 ? 1 : 0 },
      yaw: Math.PI / 2, pitch: 0, origenMira: origen, direccionMira: { x: d.x, y: d.y, z: d.z },
      saltar: false, lanzar: esBasico ? null : orden, cambioInventario: 0, alternarLanzador: false,
      basico: esBasico && (orden !== null || h.categoria === 'ofensiva' && f.t > primero && f.t < 2.4) ? (f.defensa ? 'escudo' : 'proyectil') : null,
    });
    const eventos = f.sim.drenarEventos();
    for (const ev of eventos) {
      if (ev.tipo === 'lanzar') {
        const x = hechizoPorId(ev.hechizo);
        if (ev.lanzador === j.id) mago?.lanzar(x?.elemento ?? 'neutro', x?.categoria ?? 'ofensiva'); else munecos.lanzar(ev.lanzador);
      } else if (ev.tipo === 'dano') {
        if (ev.objetivo === j.id) mago?.golpear(); else munecos.golpear(ev.objetivo, j.pos, ev.cantidad);
        ambiente.animar(0.4);
      }
    }
    if (j.preparando && mago && hechizos) {
      const p = mago.punta(new THREE.Vector3());
      hechizos.cargar(j.preparando.hechizo, p, 1 - j.preparando.restante / Math.max(0.01, j.preparando.total));
    }
    hechizos?.eventos(eventos, e);
  }

  /** Adelanta los hechizos en los ratos libres de las otras pantallas: crear, compilar sin esperar y subir a la tarjeta. */
  function* adelantar(): Generator<THREE.Object3D | null, void> {
    // el muñeco, escondido con su tablado
    munecos.actualizar(crearSimulacion(equipo!).estado.munecos.slice(0, 1).map((m) => ({ ...m, tipo: 'lanzador' as const })), 1 / 60);
    yield* subir(tablado);
    for (const h of [...HECHIZOS, ...BASICOS]) for (const objeto of hechizos!.preparar(h.id)) {
      yield null;
      yield* subir(objeto);
    }
  }
  function* subir(objeto: THREE.Object3D): Generator<THREE.Object3D | null, void> {
    esperando = true;
    renderer.compileAsync(objeto, camara, escena).finally(() => { esperando = false; });
    do yield null; while (esperando);
    yield objeto;
  }
  let esperando = false;
  let adelanto: ReturnType<typeof adelantar> | null = null;
  let adelantado = false;
  /** Un trozo del adelanto. Devuelve lo que hay que asomar en este dibujo. */
  function rato(): THREE.Object3D | null {
    if (adelantado || !listo || !hechizos || funcion || pedido || parte === 'lanzar') return null;
    adelanto ??= adelantar();
    const fin = performance.now() + RATO;
    // si toca esperar a que compile, se deja para el siguiente fotograma
    do {
      const r = adelanto.next();
      if (r.done) { adelantado = true; return null; }
      if (r.value) return r.value;
    } while (performance.now() < fin && !esperando);
    return null;
  }

  function* calentarse(suyo: Equipo, sinHechizos = false): Generator<void, void> {
    mostrar(suyo);
    yield;
    if (porVestir) { vestir(porVestir); porVestir = null; }
    yield;
    for (const _ of subir(escena)) yield; // espera a que compile sin parar nada
    // cada cosa por separado, con las luces siempre puestas: cambian los programas
    const partes = escena.children.flatMap((o) => (o === coliseo ? o.children : (o as THREE.Light).isLight ? [] : [o]));
    const veia = partes.map((o) => o.visible);
    for (const o of partes) o.visible = false;
    try {
      for (const o of partes) {
        const guardar = asomar(o);
        renderer.shadowMap.needsUpdate = true;
        renderer.render(escena, camara);
        guardar();
        yield;
      }
      listo = true;
    } finally { partes.forEach((o, i) => { o.visible = veia[i]; }); }
    // y, si el menú sigue abierto, también los hechizos
    while (!adelantado && !sinHechizos) {
      const asomado = rato();
      if (asomado) {
        const guardar = asomar(asomado);
        renderer.render(escena, camara);
        guardar();
      }
      yield;
    }
  }

  function vestir(nuevo: Equipo): void {
    const { alAire } = nuevo as Vestido;
    const t = vuelo ? Math.max(0, 1 - vuelo.t) : 0; // a medio camino, vuelve desde donde está
    aterrizar();
    // sin él sube y se encoge; con él, al revés
    if (alAire && mago && colocada && !reducido && !funcion) {
      const { base, punta } = piezasSombrero(alAire);
      const objeto = new THREE.Mesh(fundir([...base, ...punta]), materialPlano());
      objeto.castShadow = true;
      const pone = nuevo.sombrero !== '';
      vuelo = { objeto, t, pone, con: { ...nuevo, sombrero: alAire }, sin: { ...nuevo, sombrero: '' }, tapa: !pone };
      if (!pone) cambiar(vuelo.con, true);
      mago.testa.add(objeto);
      volar(0);
      return;
    }
    cambiar(nuevo);
  }
  function cambiar(nuevo: Equipo, enMano = false): void {
    const antes = mago;
    if (mago) {
      viejos.push(mago); // se libera tras dibujar el nuevo: comparten programas
      mago.grupo.visible = false;
    }
    mago = crearMago(nuevo, undefined, undefined, undefined, enMano);
    if (antes) mago.imitar(antes);
    escena.add(mago.grupo);
  }
  function volar(dt: number): void {
    if (!vuelo) return;
    vuelo.t += dt / VUELO;
    const { objeto, t, pone, con, sin } = vuelo;
    if (t >= 1) {
      aterrizar();
      if (pone) cambiar(con);
      return;
    }
    const s = suave(pone ? 1 - t : t); // 0 = en la cabeza
    // casi puesto, el pelo ya va aplastado: si no, asomaría a través
    const tapa = s < 0.15;
    if (tapa !== vuelo.tapa) {
      vuelo.tapa = tapa;
      cambiar(tapa ? con : sin, tapa);
      mago!.testa.add(objeto);
    }
    objeto.position.y = 0.32 * s;
    objeto.scale.setScalar(Math.max(0.01, 1 - Math.max(0, (s - 0.45) / 0.55) ** 2));
  }
  function aterrizar(): void {
    if (!vuelo) return;
    vuelo.objeto.removeFromParent();
    liberar(vuelo.objeto);
    vuelo = null;
  }

  /** Un fotograma; lo llama el reloj propio y, en la página de pruebas, a mano. */
  function paso(dt: number): void {
    for (const v of viejos.splice(0)) { escena.remove(v.grupo); liberar(v.grupo); }
    if (porVestir) { vestir(porVestir); porVestir = null; }
    volar(dt);
    if (pedido !== (funcion?.id ?? null)) {
      espera -= dt;
      if (espera <= 0) {
        recoger();
        funcion = pedido ? empezar(pedido) : null;
        tablado.visible = funcion !== null;
        if (!funcion) {
          pedido = null;
          falta.mago.copy(visto.mago).sub({ x: SITIO.x, y: 0, z: SITIO.z } as THREE.Vector3);
          falta.muneco.set(0, 0, 0);
          visto.muneco.set(MUNECO.x, 0, MUNECO.z);
        }
      }
    } else if (funcion && funcion.t > funcion.dura) {
      if (reducido) funcion.sim.estado.munecos[0].activo = false; // una sola vez, sin bucle
      else {
        recoger();
        funcion = empezar(funcion.id);
      }
    }

    const andando = falta.mago.lengthSq() + falta.muneco.lengthSq() > 0;
    andado.copy(falta.mago);
    for (const v of [falta.mago, falta.muneco]) {
      const l = v.length();
      if (l) v.multiplyScalar(reducido ? 0 : Math.max(0, 1 - (ANDAR * dt) / l));
    }
    andado.sub(falta.mago).multiplyScalar(-1 / Math.max(dt, 1e-3));

    if (funcion) {
      if (!andando) resto = Math.min(resto + dt, 0.1);
      for (; resto >= 1 / 60; resto -= 1 / 60) pasoFuncion(funcion, 1 / 60);
      hechizos?.actualizar(funcion.sim.estado, dt);
      const m = funcion.sim.estado.munecos[0];
      visto.muneco.copy(m.pos as THREE.Vector3).add(falta.muneco);
      munecos.actualizar([{ ...m, pos: visto.muneco }], dt);
    } else {
      resto = 0;
      if (pareja.activa) hechizos?.contexto.actualizar(dt);
    }

    if (mago && pareja.activa) pareja.paso(dt, mago, equipo, hechizos!.contexto);
    else if (mago) {
      const j = funcion?.sim.estado.jugador;
      giro = llevar('giro', giro, acercarAngulo(giro, j ? ATACA : (parte === 'lanzar' ? ATACA - 0.9 : POSA) + giroMeta, 1), dt);
      exhibe = llevar('exhibe', exhibe, parte === 'baculo' && !j ? 1 : 0, dt);
      recoge = llevar('recoge', recoge, parte === 'botas' && !j ? 1 : 0, dt);
      mago.grupo.rotation.y = giro;
      visto.mago.set(j?.pos.x ?? SITIO.x, j?.pos.y ?? 0, j?.pos.z ?? SITIO.z).add(falta.mago);
      mago.grupo.position.copy(visto.mago);
      const prepara = j?.preparando;
      mago.animar(dt, j ? {
        adelante: andando ? andado.x : j.vel.x, lado: andando ? -andado.z : -j.vel.z, vertical: j.vel.y, enSuelo: j.enSuelo, pitch: j.pitch,
        preparando: prepara ? 0.05 + 0.95 * (1 - prepara.restante / Math.max(0.01, prepara.total)) : 0,
        elemento: prepara ? hechizoPorId(prepara.hechizo)?.elemento : undefined,
      } : { ...QUIETO, adelante: andado.x * Math.sin(giro) + andado.z * Math.cos(giro), exhibe, recoge });
      mago.armar(j ? Math.min(1, j.armadura / 28) : 0);
    }
    particulas.actualizar(dt);
    ambiente.actualizar(dt);
    mirar(dt);
    if (!listo && mago) { calentar(renderer, escena, camara); listo = true; }
    calma += dt;
    const asomado = calma > REPOSO ? rato() : null;
    const guardar = asomado && asomar(asomado);
    renderer.render(escena, camara);
    guardar?.();
  }

  function redimensionar(w: number, h: number): void {
    ancho = Math.max(1, w || 1);
    alto = Math.max(1, h || 1);
    renderer.setSize(ancho, alto, false);
    camara.aspect = ancho / alto;
    camara.updateProjectionMatrix();
    colocada = false; // sin travesía: la ventana ya ha cambiado
  }
  redimensionar(canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height);

  function mostrar(nuevo: Equipo): void {
    equipo = nuevo;
    // con el hielo dentro, sus tramos se dibujan como una sola franja; lo demás se crea al señalarlo
    hechizos ??= crearHechizos(escena, particulas, { ...nuevo, inventarios: [['deslizamiento-de-marea', null, null, null], VACIO, VACIO] }, camara);
    const puesto: Vestido = { ...nuevo, sombrero: cubierto ? nuevo.sombrero : '' };
    const resto = [nuevo.personaje, nuevo.ropaje, nuevo.botas, nuevo.baculo].join('|');
    const nueva = `${resto}|${puesto.sombrero}`;
    if (nueva === firma) return;
    const llevaba = firma.slice(firma.lastIndexOf('|') + 1);
    if (firma === `${resto}|${llevaba}` && !llevaba !== !puesto.sombrero && !porVestir) puesto.alAire = llevaba || puesto.sombrero;
    firma = nueva;
    porVestir = puesto; // si se señalan varias seguidas, solo se viste la última
  }

  /** Fuera todo lo que estuviera a medias. */
  function despejar(): void {
    recoger();
    funcion = pedido = null;
    tablado.visible = false;
    espera = 0;
    if (vuelo) cambiar(vuelo.pone ? vuelo.con : vuelo.sin);
    aterrizar();
    falta.mago.setScalar(0);
    falta.muneco.setScalar(0);
    visto.mago.set(SITIO.x, 0, SITIO.z);
    visto.muneco.set(MUNECO.x, 0, MUNECO.z);
    colocada = false;
  }
  function descansar(): void {
    despejar();
    pareja.quitar(mago);
    hueco = null;
    parte = 'cuerpo';
    giroMeta = GIRO;
    giro = POSA + giroMeta;
    exhibe = fijar('exhibe', 0);
    recoge = fijar('recoge', 0);
    fijar('giro', giro);
    calma = 0;
  }

  /** Dónde se ve, en píxeles del lienzo, el punto a esa altura del mago. */
  function enLienzo(m: Mago, y: number): { x: number; y: number } | null {
    punto.copy(m.grupo.position);
    punto.y += y;
    return proyectar();
  }
  /** Lo mismo con lo que haya en `punto`. */
  function proyectar(): { x: number; y: number } | null {
    punto.applyMatrix4(camara.matrixWorldInverse);
    if (punto.z >= -camara.near) return null;
    punto.applyMatrix4(camara.projectionMatrix);
    return { x: ((punto.x + 1) / 2) * ancho, y: ((1 - punto.y) / 2) * alto };
  }

  let antes = performance.now();
  let cuadro = requestAnimationFrame(function dibujar(ahora) {
    cuadro = requestAnimationFrame(dibujar);
    const dt = Math.min(0.05, Math.max(0, (ahora - antes) / 1000));
    antes = ahora;
    if (canvas.clientWidth && dt > 0) paso(dt); // oculto no gasta
  });

  return {
    info: renderer.info,
    camara,
    rumbo: () => mago?.grupo.rotation.y ?? 0,
    adelantado: () => adelantado,
    paso,
    redimensionar,
    mostrar,
    calentarse,
    descansar,
    encuadrar(nueva, zona) {
      hueco = huecoUtil(zona, hueco);
      if (nueva === parte) return;
      if (parte === 'lanzar') giroMeta = GIRO; // entre las demás se conserva lo que haya girado el jugador
      parte = nueva;
    },
    lanzarVista(id) {
      if (id === pedido) return;
      pedido = id;
      espera = id ? ESPERA : 0;
    },
    saludar() { mago?.saludar(); },
    sombrero(visible) {
      if (visible === cubierto) return;
      cubierto = visible;
      if (equipo) mostrar(equipo);
    },
    ancla(cual) {
      if (!mago) return null;
      const y = cual === 'sombrero' ? mago.cabeza.alto - 0.25 : cual === 'ropaje' ? 0.75 : 0.12;
      return enLienzo(mago, y);
    },
    duelo(cual, zona) {
      if (zona) hueco = huecoUtil(zona, hueco);
      if (!cual) {
        if (pareja.activa) { pareja.quitar(mago); despejar(); }
        return;
      }
      if (!pareja.empezar(cual)) return;
      despejar();
      cubierto = true;
      if (equipo) mostrar(equipo);
    },
    anclaDuelo(quien, donde = 'cabeza') {
      return pareja.ancla(quien, donde, mago, vista, punto) && proyectar();
    },
    girar(radianes) { giroMeta += radianes; giro += radianes; if (guia.giro !== undefined) guia.giro += radianes; },
    destruir() {
      cancelAnimationFrame(cuadro);
      liberar(escena);
      escena.traverse((o) => (o as THREE.DirectionalLight).shadow?.dispose());
      escena.clear();
      renderer.dispose();
      renderer.forceContextLoss(); // cada montaje estrena lienzo
    },
  };
}

export const crearEscenario = (canvas: HTMLCanvasElement): Completo => terminar(montar(canvas));

// ---------- El escenario se deja montado desde el menú ----------
interface Guardado { lienzo: HTMLCanvasElement; obra: Generator<void, Completo>; hecho: Completo | null; calor: Generator<void, void> | null; empezado: boolean }
let guardado: Guardado | null = null;
let turno: ReturnType<typeof setTimeout> | number = 0;
const conRatos = typeof requestIdleCallback === 'function';

function parar(): void {
  if (conRatos) cancelIdleCallback(turno as number); else clearTimeout(turno);
}

/** Monta el escenario sin prisa, un trozo por rato libre. Se llama con el menú a la vista; si ya hay uno, no hace nada. */
export function precargarEscenario(equipo: Equipo): void {
  precargarMiniaturas();
  if (guardado) return;
  const lienzo = document.createElement('canvas');
  const g: Guardado = guardado = { lienzo, obra: montar(lienzo), hecho: null, calor: null, empezado: false };
  const seguir = () => {
    g.empezado = true;
    try {
      if (!g.hecho) {
        const r = g.obra.next();
        if (r.done) { g.hecho = r.value; g.calor = r.value.calentarse(equipo); }
      } else if (g.calor!.next().done) return;
    } catch { // sin gráficos: ya fallará, con su aviso, al entrar
      if (guardado === g) guardado = null;
      return;
    }
    citar();
  };
  const citar = () => { turno = conRatos ? requestIdleCallback(seguir, { timeout: 250 }) : setTimeout(seguir, 16); };
  citar();
}

/** Deja montado el de la presentación de un duelo, a trozos y sin los hechizos: quien llama reparte el tiempo. */
export function* adelantarEscenario(equipo: Equipo): Generator<void, void> {
  soltarEscenario();
  const lienzo = document.createElement('canvas');
  const g: Guardado = guardado = { lienzo, obra: montar(lienzo), hecho: null, calor: null, empezado: true };
  // si mientras tanto alguien se lo lleva o lo suelta, se acabó
  while (guardado === g) {
    if (g.hecho) {
      if (g.calor!.next().done) return;
    } else {
      const r = g.obra.next();
      if (r.done) { g.hecho = r.value; g.calor = r.value.calentarse(equipo, true); }
    }
    yield;
  }
}

/** Libera el que esté guardado: al empezar un combate no hace falta. */
export function soltarEscenario(): void {
  if (!guardado) return;
  parar();
  const { hecho, calor, empezado, lienzo } = guardado;
  calor?.return();
  guardado.obra.return(undefined as never);
  guardado = null;
  if (hecho) hecho.destruir();
  else if (empezado) lienzo.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); // a medio montar
}

/** El escenario precargado, o uno nuevo si no lo hay, con su lienzo para colgarlo de la página. */
export function tomarEscenario(): Completo & { lienzo: HTMLCanvasElement; guardar(): void } {
  const g = guardado;
  guardado = null;
  let lienzo: HTMLCanvasElement;
  let e: Completo;
  if (g) {
    parar();
    lienzo = g.lienzo;
    e = g.hecho ?? terminar(g.obra);
    g.calor?.return(); // lo que falte por subir se hace en el primer dibujo
  } else e = crearEscenario(lienzo = document.createElement('canvas'));
  return {
    ...e, lienzo,
    guardar() {
      lienzo.remove();
      if (guardado?.hecho) return e.destruir();
      soltarEscenario(); // uno recién empezado vale menos que este
      e.descansar();
      guardado = { lienzo, obra: montar(lienzo), hecho: e, calor: null, empezado: true };
    },
  };
}
