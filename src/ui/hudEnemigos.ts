// Lo que el HUD añade en el Coliseo: ronda y enemigos que quedan, barra de jefe y flechas.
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
  /** Altura del cuerpo, para colgar la barra y apuntar la flecha. */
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

/** Más rivales que estos no caben arriba. */
const CABEN = 3;

/**
 * Lo que va fijo arriba: los jefes; si no los hay, los magos rivales (de uno a tres). En un duelo se quedan
 * también los caídos, con sus rondas; en el Coliseo, solo los que siguen en pie.
 */
export function deArriba(estado: EstadoMundo, enDuelo: boolean): Enemigo[] {
  const todos = enemigos(estado);
  const jefes = todos.filter((e) => e.jefe && e.pv > 0);
  if (jefes.length) return jefes;
  const magos = todos.filter((e) => !e.jefe && (enDuelo || e.pv > 0));
  return magos.length <= CABEN ? magos : [];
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

/** Una fija de arriba: la de un jefe, o la del rival cuando es el único mago que queda. */
/** `rondas` son las suyas y `mias` las propias (solo con un rival): van en la línea del nombre. */
interface Fija { placa: Placa; furia: HTMLElement; rondas: HTMLElement; mias: HTMLElement }

export class HudEnemigos {
  readonly raiz: HTMLElement;
  private fase = h('div', { class: 'marcador-fase', hidden: true });
  private quedan = h('b', {});
  private jefes = h('div', { class: 'jefes' });
  private barras = new Map<string, Fija>();
  private mias = h('p', { class: 'rondas mias', hidden: true });
  /** `carro` ocupa la pantalla y es lo que se mueve: así basta un `transform`, sin rehacer la maqueta. */
  private flechas = new Map<string, { carro: HTMLElement; punta: HTMLElement; sitio: string; giro: string }>();
  private arcos = new Map<string, { nodo: HTMLElement; queda: number }>();
  /** Capa de los arcos: el HUD la pone por debajo de las placas, para que no tapen el nombre. */
  readonly detras = h('div', { class: 'hud-arcos' });

  constructor(private proyectar: RenderPartida['proyectar']) {
    this.fase.append(h('span', {}, rotulo), this.quedan);
    this.jefes.append(this.mias);
    olvidarMarcas();
    mirarComo(null);
    this.raiz = h('div', { class: 'hud-enemigos' }, this.fase, this.jefes);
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
    this.pintarFijas(deArriba(estado, Boolean(rondas)));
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

  /** Los estados se leen sobre la cabeza; arriba solo salen de quien no está a la vista. */
  aLaVista(ids: ReadonlySet<string>): void {
    for (const [, { placa }] of this.barras) {
      const id = placa.raiz.dataset.rival;
      if (id) placa.raiz.classList.toggle('en-vista', ids.has(id));
    }
  }

  private pintarFijas(arriba: Enemigo[]): void {
    // Con dos o tres rivales, compactas y en fila.
    const fila = arriba.length > 1 && !arriba[0].jefe;
    this.jefes.classList.toggle('en-fila', fila);
    const clave = (e: Enemigo) => `${fila ? 'fila' : 'sola'}:${e.id}:${e.nombre}`;
    for (const [id, barra] of this.barras) {
      if (arriba.some((e) => clave(e) === id)) continue;
      barra.placa.raiz.remove();
      this.barras.delete(id);
    }
    for (const e of arriba) {
      let barra = this.barras.get(clave(e));
      if (!barra) {
        const placa = crearPlaca({
          nombre: e.nombre, conMaxima: !fila, marcaRival: e.marca,
          // Las dos rayas del jefe: al bajar de cada una pasa a la furia siguiente.
          ...(e.jefe ? { clase: 'jefe', atributos: { 'data-jefe': e.id }, rayas: [66, 33] }
            : { clase: `jefe rival${fila ? ' compacta' : ''}`, atributos: { 'data-rival': e.id } }),
        });
        barra = { placa, furia: h('small', {}), rondas: h('span', { class: 'rondas', hidden: true }), mias: h('span', { class: 'rondas', hidden: true }) };
        const rotulo = placa.raiz.querySelector('em');
        rotulo?.prepend(barra.mias);
        rotulo?.append(' ', barra.furia, barra.rondas);
        this.mias.before(placa.raiz);
        this.barras.set(clave(e), barra);
      }
      barra.placa.pintar(e);
      const furia = e.furia ? `Furia ${e.furia}` : '';
      if (barra.furia.textContent !== furia) barra.furia.textContent = furia;
      this.pintarRondas(barra, e.jefe ? null : rondas, e.id, fila);
    }
    this.pintarMias(fila ? rondas : null);
  }

  /** En fila, las rondas propias van una vez, debajo. */
  private pintarMias(datos: Rondas | null): void {
    ocultar(this.mias, !datos);
    if (datos) this.ponerFichas(this.mias, `${datos.mias}`, () => [h('span', {}, 'Tú ', h('b', {}, fichas(datos.mias, datos.paraGanar)))]);
  }

  private ponerFichas(en: HTMLElement, firma: string, hijos: () => HTMLElement[]): void {
    if (en.dataset.firma === firma) return;
    en.dataset.firma = firma;
    en.replaceChildren(...hijos());
  }

  private pintarRondas({ rondas: suyas, mias }: Fija, datos: Rondas | null, rival: string, fila: boolean): void {
    ocultar(suyas, !datos);
    ocultar(mias, !datos || fila);
    if (!datos) return;
    const n = datos.suyas[rival] ?? 0;
    this.ponerFichas(suyas, `${n}-${datos.paraGanar}`, () => [h('b', {}, fichas(n, datos.paraGanar))]);
    // Con un solo rival, frente a frente: las tuyas a la izquierda de su nombre, con rótulo.
    if (!fila) this.ponerFichas(mias, `${datos.mias}-${datos.paraGanar}`, () => [h('span', {}, 'Tú ', h('b', {}, fichas(datos.mias, datos.paraGanar)))]);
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
