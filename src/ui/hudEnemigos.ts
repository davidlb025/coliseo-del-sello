// Lo que el HUD añade con rivales: ronda y enemigos que quedan, barra de jefe, rondas del duelo y flechas.
// La vida de un mago rival no va aquí: la lleva su placa sobre la cabeza (hud.ts).
import type { EstadoMundo, Evento, RenderPartida, Vec3 } from '../contratos';
import { h, ocultar } from './dom';
import { crearPlaca, marcaRival, type Placa } from './placa';

let rotulo = '';
/** El recorrido lo pone antes de cada fase: la partida no sabe en qué ronda está. */
export function anunciarFase(texto: string): void {
  rotulo = texto;
}

/** Rondas ganadas de un duelo: las propias y las de cada rival por su id. */
export interface Rondas { mias: number; suyas: Record<string, number>; paraGanar: number }
let rondas: Rondas | null = null;
/** El duelo Online lo pone antes de cada ronda; `null` fuera de él. */
export function anunciarRondas(nuevas: Rondas | null): void {
  rondas = nuevas;
}

export interface Enemigo {
  id: string;
  nombre: string;
  pos: Vec3;
  /** Altura del cuerpo, para colgar la placa y apuntar la flecha. */
  alto: number;
  pv: number;
  pvMax: number;
  jefe: boolean;
  furia: 0 | 1 | 2;
  estados: EstadoMundo['magos'][number]['estados'];
  escudo: EstadoMundo['magos'][number]['escudo'];
  armadura: number;
  /** Solo magos que no son jefe: su marca, fija durante el combate. */
  marca?: number;
}

/**
 * Tras caer en un duelo, la vista es la de otro: él pasa a ser `jugador` y tú, un mago más. `yo` es tu id en
 * esa vista; `visto.id`, el que tenía como rival, para que conserve su marca.
 */
export interface Mirada { yo: string; visto: { id: string; nombre: string } }
let mirada: Mirada | null = null;
export function mirarComo(nueva: Mirada | null): void {
  mirada = nueva;
}
export const mirandoAOtro = () => mirada !== null;

/** La marca de cada mago rival se fija por su id la primera vez que se ve: mirar a otro no la cambia. */
const marcas = new Map<string, number>();
export const olvidarMarcas = () => marcas.clear();
const marcaDe = (id: string) => marcas.get(id) ?? (marcas.set(id, marcas.size), marcas.size - 1);

/** Todos los enemigos, también los caídos. */
function enemigos(estado: EstadoMundo): Enemigo[] {
  // Mirando a otro, los rivales siguen siendo los mismos: tú no sales, y al que miras sí.
  const magos = !mirada ? estado.magos ?? [] : [
    { ...estado.jugador, nombre: mirada.visto.nombre, furia: 0 as const, jefe: false, escala: 1 },
    ...(estado.magos ?? []).filter((m) => m.id !== mirada!.yo),
  ];
  return [
    ...magos.map((m) => ({ ...comun(m), alto: 1.8 * m.escala, jefe: m.jefe, escudo: m.escudo, armadura: m.armadura,
      marca: m.jefe ? undefined : marcaDe(mirada && m.id === estado.jugador.id ? mirada.visto.id : m.id) })),
    ...(estado.monstruos ?? []).map((m) => ({ ...comun(m), alto: m.alto, jefe: true, escudo: null, armadura: 0 })),
  ];
}

/** Los enemigos en pie: magos y monstruos. */
export const enemigosVivos = (estado: EstadoMundo): Enemigo[] => enemigos(estado).filter((e) => e.pv > 0);

/** Lo que va fijo arriba: solo los jefes en pie. */
export const deArriba = (estado: EstadoMundo): Enemigo[] => enemigosVivos(estado).filter((e) => e.jefe);

export interface Puesto { id: string; nombre: string; marca?: number; ganadas: number; caido: boolean }

/** El marcador de un duelo: tú primero y los rivales por su marca. Sin vida: esa va sobre cada cabeza. */
export function marcadorDe(estado: EstadoMundo, datos: Rondas): Puesto[] {
  const rivales = enemigos(estado).filter((e) => !e.jefe).map((e) => ({
    id: e.id, nombre: e.nombre, marca: e.marca, caido: e.pv <= 0,
    // Al que se mira lo trae el mundo como `jugador`: sus rondas van por el id que tenía de rival.
    ganadas: datos.suyas[mirada && e.id === estado.jugador.id ? mirada.visto.id : e.id] ?? 0,
  }));
  return [
    { id: 'yo', nombre: 'Tú', ganadas: datos.mias, caido: mirandoAOtro() || estado.jugador.pv <= 0 },
    ...rivales.sort((a, b) => a.marca! - b.marca!),
  ];
}

const comun = (m: EstadoMundo['magos'][number] | EstadoMundo['monstruos'][number]) => ({
  id: m.id, nombre: m.nombre, pos: m.pos, pv: m.pv, pvMax: m.pvMax, furia: m.furia, estados: m.estados,
});

/** Rombo lleno, ronda ganada; hueco, por ganar. */
const fichas = (ganadas: number, de: number) => '◆'.repeat(ganadas) + '◇'.repeat(Math.max(0, de - ganadas));

/** Giro, desde donde mira el jugador, para encarar un punto: 0 delante, positivo a la derecha. */
export function rumbo(desde: { x: number; z: number }, yaw: number, hasta: { x: number; z: number }): number {
  const dx = hasta.x - desde.x;
  const dz = hasta.z - desde.z;
  // La derecha de la pantalla es (−cos, sin).
  return Math.atan2(-dx * Math.cos(yaw) + dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw));
}

/** Golpes menores no encienden el arco: una poza o una quemadura lo dejarían fijo. */
const GOLPE_MINIMO = 4;

/** Si este evento es un golpe de otro al jugador que merece señalar de dónde viene. */
export const senalaGolpe = (e: Evento, jugador: string): e is Evento & { tipo: 'dano'; autor: string } =>
  e.tipo === 'dano' && e.objetivo === jugador && !!e.autor && e.autor !== jugador && e.cantidad >= GOLPE_MINIMO;

/** Segundos que dura el arco hacia quien te ha golpeado. */
const ARCO = 1.2;

/** La barra de arriba de un jefe. */
interface Fija { placa: Placa; furia: HTMLElement }

export class HudEnemigos {
  readonly raiz: HTMLElement;
  private fase = h('div', { class: 'marcador-fase', hidden: true });
  private quedan = h('b', {});
  private jefes = h('div', { class: 'jefes' });
  private barras = new Map<string, Fija>();
  private marcador = h('ul', { class: 'marcador-rondas', 'aria-label': 'Rondas ganadas', hidden: true });
  /** `carro` ocupa la pantalla y es lo que se mueve: así basta un `transform`, sin rehacer la maqueta. */
  private flechas = new Map<string, { carro: HTMLElement; punta: HTMLElement; sitio: string; giro: string }>();
  private arcos = new Map<string, { nodo: HTMLElement; queda: number }>();
  /** Capa de los arcos: el HUD la pone por debajo de las placas, para que no tapen el nombre. */
  readonly detras = h('div', { class: 'hud-arcos' });

  constructor(private proyectar: RenderPartida['proyectar']) {
    this.fase.append(h('span', {}, rotulo), this.quedan);
    olvidarMarcas();
    mirarComo(null);
    this.raiz = h('div', { class: 'hud-enemigos' }, this.fase, this.jefes, this.marcador);
  }

  actualizar(estado: EstadoMundo, eventos: Evento[] = [], dt = 0): void {
    this.pintarGolpes(estado, eventos, dt);
    const combate = Boolean(estado.magos?.length || estado.monstruos?.length);
    // Con marcador de rondas (Online) sobra el de fase. Se decide una vez: cambiarlo dos veces repinta.
    const sinFase = !combate || Boolean(rondas);
    ocultar(this.fase, sinFase);
    if (!combate) return;
    const vivos = enemigosVivos(estado);
    const texto = vivos.length === 1 ? 'Queda 1 enemigo' : `Quedan ${vivos.length} enemigos`;
    if (this.quedan.textContent !== texto) this.quedan.textContent = texto;
    this.pintarFijas(deArriba(estado));
    this.pintarMarcador(estado);
    this.pintarFlechas(vivos, estado);
  }

  /** Un arco rojo alrededor de la mira hacia quien acaba de pegarte; le sigue mientras dura. */
  private pintarGolpes(estado: EstadoMundo, eventos: Evento[], dt: number): void {
    const j = estado.jugador;
    for (const e of eventos) {
      if (!senalaGolpe(e, j.id)) continue;
      let arco = this.arcos.get(e.autor);
      if (!arco) {
        arco = { nodo: h('div', { class: 'arco-golpe', 'data-de': e.autor }), queda: 0 };
        this.detras.append(arco.nodo);
        this.arcos.set(e.autor, arco);
      }
      arco.queda = ARCO;
    }
    for (const [autor, arco] of this.arcos) {
      const quien = [...(estado.magos ?? []), ...(estado.monstruos ?? []), ...(estado.munecos ?? [])]
        .find((x) => x.id === autor);
      arco.queda -= dt;
      if (arco.queda <= 0 || !quien) {
        arco.nodo.remove();
        this.arcos.delete(autor);
        continue;
      }
      arco.nodo.style.transform = `translate(-50%, -50%) rotate(${rumbo(j.pos, j.yaw, quien.pos)}rad)`;
      arco.nodo.style.opacity = String(Math.min(1, (arco.queda / ARCO) * 1.6));
    }
  }

  private pintarFijas(jefes: Enemigo[]): void {
    const clave = (e: Enemigo) => `${e.id}:${e.nombre}`;
    for (const [id, barra] of this.barras) {
      if (jefes.some((e) => clave(e) === id)) continue;
      barra.placa.raiz.remove();
      this.barras.delete(id);
    }
    for (const e of jefes) {
      let barra = this.barras.get(clave(e));
      if (!barra) {
        // Las dos rayas del jefe: al bajar de cada una pasa a la furia siguiente.
        const placa = crearPlaca({ nombre: e.nombre, conMaxima: true, clase: 'jefe', atributos: { 'data-jefe': e.id }, rayas: [66, 33] });
        barra = { placa, furia: h('small', {}) };
        placa.raiz.querySelector('em')?.append(' ', barra.furia);
        this.jefes.append(placa.raiz);
        this.barras.set(clave(e), barra);
      }
      barra.placa.pintar(e);
      const furia = e.furia ? `Furia ${e.furia}` : '';
      if (barra.furia.textContent !== furia) barra.furia.textContent = furia;
    }
  }

  private pintarMarcador(estado: EstadoMundo): void {
    ocultar(this.marcador, !rondas);
    if (!rondas) return;
    const puestos = marcadorDe(estado, rondas);
    const de = rondas.paraGanar;
    const firma = `${de}|${puestos.map((p) => `${p.id},${p.nombre},${p.marca},${p.ganadas},${p.caido}`).join(';')}`;
    if (this.marcador.dataset.firma === firma) return;
    this.marcador.dataset.firma = firma;
    this.marcador.replaceChildren(...puestos.map((p) => h('li', { class: p.caido ? 'apagado' : '', 'data-de': p.id },
      p.marca === undefined ? null : marcaRival(p.marca),
      h('span', {}, p.nombre),
      h('b', { 'aria-label': `${p.ganadas} de ${de}` }, fichas(p.ganadas, de)))));
  }

  /** Una flecha en el borde hacia cada enemigo que no se ve. */
  private pintarFlechas(vivos: Enemigo[], estado: EstadoMundo): void {
    // Al que sigue la cámara no hace falta señalarlo.
    const fuera = vivos.filter((e) => e.id !== estado.jugador.id && !this.proyectar({ x: e.pos.x, y: e.pos.y + e.alto / 2, z: e.pos.z }).visible);
    for (const [id, flecha] of this.flechas) {
      if (fuera.some((e) => e.id === id)) continue;
      flecha.carro.remove();
      this.flechas.delete(id);
    }
    const j = estado.jugador;
    for (const enemigo of fuera) {
      let flecha = this.flechas.get(enemigo.id);
      if (!flecha) {
        // Un rival con marca lleva su forma, quieta, y alrededor gira la punta que señala.
        const nodo = h('div', { class: `flecha${enemigo.marca === undefined ? '' : ` de-rival rival-${enemigo.marca % 3}`}`, 'data-hacia': enemigo.id },
          h('b', {}, h('i', {}), enemigo.marca === undefined ? null : marcaRival(enemigo.marca)),
          h('span', {}, enemigo.nombre));
        const carro = h('div', { class: 'flecha-carro' }, nodo);
        flecha = { carro, punta: nodo.firstChild!.firstChild as HTMLElement, sitio: '', giro: '' };
        this.raiz.append(carro);
        this.flechas.set(enemigo.id, flecha);
      }
      const angulo = rumbo(j.pos, j.yaw, enemigo.pos);
      // Sobre una elipse alrededor de la mira: nunca encima de las ranuras ni de las barras.
      // Redondeado a lo que se nota: quieto el rival, no se escribe nada.
      const sitio = `translate(${(Math.sin(angulo) * 40).toFixed(2)}%, ${(-Math.cos(angulo) * 26).toFixed(2)}%)`;
      const giro = `rotate(${angulo.toFixed(2)}rad)`;
      if (sitio !== flecha.sitio) flecha.carro.style.transform = flecha.sitio = sitio;
      if (giro !== flecha.giro) flecha.punta.style.transform = flecha.giro = giro;
    }
  }
}
