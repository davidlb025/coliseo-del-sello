import * as THREE from 'three';
import { COLOR, crearRenderer, liberar, ponerLuces } from './comun';
import { crearAjeno } from './ajeno';
import { crearAmbiente } from './ambiente';
import { calidad, nivelActual, vigilante, type Nivel } from './calidad';
import { calcularMira, direccion } from './camara';
import { levantarColiseo } from './coliseo';
import { adelantarEscenario, precargarEscenario, soltarEscenario } from './escenario';
import { levantarHechizos } from './hechizos';
import { levantarMagos } from './magos';
import type { Mago } from './mago';
import { crearMonstruos } from './monstruos';
import { crearMunecos } from './munecos';
import { crearParticulas } from './particulas';
import { calentar, calentarPorPartes, terminar } from './reservas';
import { ARENA, type Arena } from '../datos/arena';
import { hechizoPorId } from '../datos/hechizos';
import type { Combate, Equipo, EstadoEstructura, EstadoMago, EstadoMundo, Evento, RenderPartida, Vec3 } from '../contratos';

/**
 * Una partida online: su arena y los rivales, en el orden de `estado.magos`. De ellos solo cuentan ropa, báculo y básicos.
 * Con `aTrozos` se devuelve enseguida y se monta a ratos, sin parar la página: hasta que `montado` es true no dibuja nada.
 */
export interface RivalesRender { arena: Arena; rivales: Equipo[]; aTrozos?: boolean }

/** `info`, `camara` y `escena` solo los usa la página de pruebas. */
interface Partida extends RenderPartida { montado: boolean; info: THREE.WebGLInfo; camara: THREE.PerspectiveCamera; escena: THREE.Scene }

/** Milisegundos seguidos de montaje antes de ceder la página. */
const RATO = 8;

export function crearRenderPartida(canvas: HTMLCanvasElement, equipo: Equipo, combate?: Combate, duelo?: RivalesRender): Partida {
  const obra = levantar(canvas, equipo, combate, duelo);
  if (!duelo?.aTrozos) return terminar(obra);
  obra.next(); // el contexto gráfico, ya: si no lo hay, falla aquí como siempre
  let hecha: Partida | null = null;
  let fuera = false;
  let talla: [number, number] | null = null;
  // un mensaje, y no un temporizador: con la pestaña oculta los temporizadores van a uno por segundo
  const turno = new MessageChannel();
  const seguir = () => turno.port2.postMessage(0);
  turno.port1.onmessage = () => {
    if (fuera) return;
    const fin = performance.now() + RATO;
    do {
      const r = obra.next();
      if (r.done) {
        hecha = r.value;
        if (talla) hecha.redimensionar(...talla);
        turno.port1.close();
        return;
      }
      if (r.value) { setTimeout(seguir, 8); return; } // compilando: no hay nada que adelantar
    } while (performance.now() < fin);
    seguir();
  };
  seguir();
  return {
    get montado() { return hecha !== null; },
    get info() { return hecha!.info; },
    get camara() { return hecha!.camara; },
    get escena() { return hecha!.escena; },
    mira: (pos, yaw, pitch) => hecha?.mira(pos, yaw, pitch) ?? { origen: pos, direccion: direccion(yaw, pitch) },
    actualizar(estado, eventos, dt) { hecha?.actualizar(estado, eventos, dt); },
    proyectar: (pos) => hecha?.proyectar(pos) ?? { x: 0, y: 0, visible: false },
    redimensionar(w, h) { talla = [w, h]; hecha?.redimensionar(w, h); },
    destruir() {
      if (fuera) return;
      fuera = true;
      turno.port1.close();
      if (hecha) {
        hecha.destruir();
        hecha = null; // la interfaz puede guardar esto hasta el combate siguiente: que no sujete la escena
        return;
      }
      obra.return(undefined as never); // suelta lo que lleve hecho
      soltarEscenario();
    },
  };
}

function* levantar(canvas: HTMLCanvasElement, equipo: Equipo, combate?: Combate, duelo?: RivalesRender): Generator<boolean | void, Partida> {
  soltarEscenario();
  const renderer = crearRenderer(canvas, false);
  const escena = new THREE.Scene();
  let entera = false;
  try {
    const partida = yield* poblar(renderer, escena, canvas, equipo, combate, duelo);
    entera = true;
    return partida;
  } finally { if (!entera) desmontar(renderer, escena); } // se fue a mitad, o falló
}

function desmontar(renderer: THREE.WebGLRenderer, escena: THREE.Scene): void {
  liberar(escena);
  escena.traverse((o) => (o as THREE.DirectionalLight).shadow?.dispose());
  escena.clear();
  renderer.dispose();
  renderer.forceContextLoss(); // cada montaje estrena lienzo
}

function* poblar(renderer: THREE.WebGLRenderer, escena: THREE.Scene, canvas: HTMLCanvasElement, equipo: Equipo, combate?: Combate, duelo?: RivalesRender): Generator<boolean | void, Partida> {
  const arena = duelo?.arena ?? ARENA;
  yield;
  escena.background = new THREE.Color(COLOR.cielo);
  escena.fog = new THREE.Fog(0xcfe4ee, 45, 150);
  // lo que espera oculto en las reservas no necesita recolocarse en cada fotograma: son cientos de objetos
  escena.updateMatrixWorld = (forzar?: boolean) => { for (const o of escena.children) if (o.visible) o.updateMatrixWorld(forzar); };
  const camara = new THREE.PerspectiveCamera(62, 1, 0.1, 220);
  camara.position.set(-19, 3, 1);
  ponerLuces(escena, arena.semiejeX + 7, 2048);
  const ambiente = crearAmbiente(false, arena);
  yield;
  const coliseo = yield* levantarColiseo(arena);
  coliseo.name = 'coliseo';
  escena.add(coliseo, ambiente.grupo);
  yield;

  const munecos = crearMunecos(escena, camara);
  const particulas = crearParticulas(escena, camara);
  yield;
  const hechizos = yield* levantarHechizos(escena, particulas, equipo, camara, combate, duelo);
  const magos = yield* levantarMagos(escena, equipo, combate, hechizos.contexto, duelo?.rivales);
  const ajeno = duelo && crearAjeno(escena, camara, hechizos.medioDibujado);
  const monstruos = crearMonstruos(escena, combate, hechizos.contexto);
  yield;

  let estructuras: EstadoEstructura[] = [];
  let bultos: { pos: Vec3; radio: number; alto: number }[] = [];
  let ancho = 1;
  let alto = 1;
  const v = new THREE.Vector3();

  function redimensionar(w: number, h: number) {
    ancho = Math.max(1, w);
    alto = Math.max(1, h);
    renderer.setSize(ancho, alto, false);
    camara.aspect = ancho / alto;
    camara.updateProjectionMatrix();
  }
  redimensionar(canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height);
  // three pinta dos veces lo translúcido de doble cara y revisa su programa cada vez; si no escribe profundidad, una basta
  escena.traverse((o) => {
    for (const m of [(o as THREE.Mesh).material ?? []].flat()) if (m instanceof THREE.MeshBasicMaterial && m.transparent && !m.depthWrite && m.side === THREE.DoubleSide) m.forceSinglePass = true;
  });
  // translúcidos usan otros programas: se compilan también antes de empezar
  monstruos.velarTodo(0.5);
  magos.propio.desvanecer(0.5);
  if (duelo?.aTrozos) {
    let falta = true;
    renderer.compileAsync(magos.propio.grupo, camara, escena).finally(() => { falta = false; });
    while (falta) yield true;
  } else renderer.compile(escena, camara);
  magos.propio.desvanecer(1);
  monstruos.velarTodo(1);
  if (duelo?.aTrozos) {
    yield* calentarPorPartes(renderer, escena, camara);
    yield* adelantarEscenario(equipo); // lo siguiente que se ve es la presentación
  } else calentar(renderer, escena, camara);

  // calidad: la resolución, las sombras y el público; nunca lo que es información de juego
  const sol = escena.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight && o.castShadow)!;
  const densidad = renderer.getPixelRatio();
  let puesto: Nivel = 0;
  function aplicarCalidad(): void {
    const nivel = nivelActual();
    if (nivel === puesto) return;
    const antes = puesto;
    puesto = nivel;
    if (antes > 0 !== nivel > 0) renderer.setPixelRatio(densidad * (nivel > 0 ? 0.75 : 1));
    if (antes > 1 !== nivel > 1) {
      magos.sombrasFinas(nivel < 2);
      sol.shadow.mapSize.setScalar(nivel > 1 ? 1024 : 2048);
      sol.shadow.map?.dispose();
      sol.shadow.map = null;
    }
    ambiente.aligerar(nivel > 2);
  }
  vigilante.descanso();
  aplicarCalidad();
  let ultimo = 0;
  let tiempo = 0;
  /** Mide el ritmo, y entre rondas (el reloj del mundo vuelve atrás) deja que se intente algo mejor. */
  function vigilar(ahoraMundo: number, dt: number): void {
    const ahora = performance.now();
    if (ahoraMundo < tiempo - 0.5) vigilante.descanso();
    else if (dt > 0 && calidad() === 'auto' && ultimo) vigilante.fotograma(ahora - ultimo);
    tiempo = ahoraMundo;
    ultimo = dt > 0 ? ahora : 0;
    aplicarCalidad();
  }

  let alfa = 1;
  /** Con la cámara pegada, el mago del jugador se transparenta: opaco desde 1,6 m en planta, casi nada a 0,8 m. */
  function transparentar(mago: Mago, pos: Vec3, dt: number): void {
    const lejos = Math.hypot(camara.position.x - pos.x, camara.position.z - pos.z);
    const meta = 0.15 + 0.85 * THREE.MathUtils.smoothstep(lejos, 0.8, 1.6);
    alfa += (meta - alfa) * (1 - Math.exp(-dt * 25)); // la cámara se acerca de golpe; el mago, no
    if (Math.abs(meta - alfa) < 0.004) alfa = meta;
    mago.desvanecer(alfa);
  }

  function mira(pos: Vec3, yaw: number, pitch: number) {
    const r = calcularMira(pos, yaw, pitch, estructuras, bultos, arena);
    camara.position.set(r.origen.x, r.origen.y, r.origen.z);
    camara.lookAt(r.origen.x + r.direccion.x, r.origen.y + r.direccion.y, r.origen.z + r.direccion.z);
    if (Math.abs(camara.fov - r.fov) > 0.01) {
      camara.fov = r.fov;
      camara.updateProjectionMatrix();
    }
    camara.updateMatrixWorld();
    return r;
  }

  /** Lo que se junta en la punta del báculo mientras prepara un hechizo. */
  function cargar(m: EstadoMago) {
    if (!m.preparando || m.reaparece > 0) return;
    const p = magos.punta(m.id);
    if (!p) return;
    const avance = 1 - m.preparando.restante / Math.max(0.01, m.preparando.total);
    if (!hechizos.cargar(m.preparando.hechizo, p, avance)) particulas.emitir(p.x, p.y, p.z, { n: 2, color: 0xffd24a, rapidez: 1.2, vida: 0.3, tam: 0.07, peso: -1, radio: 0.2 });
  }

  return {
    montado: true,
    info: renderer.info,
    camara,
    escena,
    mira,
    redimensionar,
    actualizar(estado: EstadoMundo, eventos: Evento[], dt: number) {
      vigilar(estado.tiempo, dt);
      estructuras = estado.estructuras;
      const j = estado.jugador;
      bultos = [
        ...estado.monstruos.filter((m) => m.reaparece <= 0),
        ...estado.magos.filter((m) => m.jefe && m.reaparece <= 0).map((m) => ({ pos: m.pos, radio: 0.4 * m.escala, alto: 1.8 * m.escala })),
      ];
      for (const ev of eventos) {
        if (ev.tipo === 'lanzar') {
          const h = hechizoPorId(ev.hechizo);
          const mago = magos.de(ev.lanzador);
          if (mago) mago.lanzar(h?.elemento ?? 'aire', h?.categoria ?? 'ofensiva');
          else if (estado.monstruos.length) monstruos.lanzar(ev.lanzador);
          else munecos.lanzar(ev.lanzador);
        } else if (ev.tipo === 'dano') {
          const mago = magos.de(ev.objetivo);
          if (mago) mago.golpear();
          else if (estado.monstruos.length) monstruos.golpear(ev.objetivo, ev.cantidad);
          else {
            munecos.golpear(ev.objetivo, j.pos, ev.cantidad);
            if (ev.hechizo === 'marca-de-combustion') munecos.latir(ev.objetivo);
          }
          ambiente.animar(Math.min(0.55, ev.cantidad / 60));
        } else if (ev.tipo === 'muerte') {
          ambiente.animar(1);
        } else if (ev.tipo === 'furia') {
          magos.furia(ev.objetivo);
          monstruos.furia(ev.objetivo, ev.pos);
          ambiente.animar(1);
        }
      }

      magos.empezar(estado);
      const propio = magos.actualizar(j, dt, false);
      transparentar(propio, j.pos, dt);
      for (const m of estado.magos) magos.actualizar(m, dt, true);
      cargar(j);
      for (const m of estado.magos) cargar(m);

      munecos.actualizar(estado.munecos, dt, j.pos);
      monstruos.actualizar(estado.monstruos, dt);
      monstruos.velar(estado.monstruos, dt);
      hechizos.eventos(eventos, estado);
      hechizos.actualizar(estado, dt);
      ajeno?.(estado, dt);
      particulas.actualizar(dt);
      ambiente.actualizar(dt);
      renderer.render(escena, camara);
    },
    proyectar(pos: Vec3) {
      v.set(pos.x, pos.y, pos.z).project(camara);
      return {
        x: ((v.x + 1) / 2) * ancho,
        y: ((1 - v.y) / 2) * alto,
        visible: v.z > -1 && v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1,
      };
    },
    destruir() {
      monstruos.destruir();
      desmontar(renderer, escena);
      // lo siguiente suele ser prepararse: se adelanta mientras se ven las recompensas. Otro combate lo cancela.
      precargarEscenario(equipo);
    },
  };
}
