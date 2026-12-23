import type { ElementoHechizo, EstadoMago, EstadoMundo, Evento, Hechizo, RenderPartida, Vec3 } from '../contratos';
import { BASICOS, hechizoPorId } from '../datos/hechizos';
import { versionAjustes, type Accion } from '../entrada/ajustes';
import { dispositivo } from '../entrada/dispositivo';
import { etiqueta, nombreBoton, versionNombres } from '../entrada/nombres';
import { barraVisible, colocarBarras, type Ancla, type BarraColocada, deslizar } from './barras';
import { DURACION, primeraEntrada } from './bienvenida';
import { cima, Golpes } from './estructuras';
import { h, marcado, ocultar } from './dom';
import { fijosDe } from '../stats';
import { vigiaDelSello } from '../sonido/sello';
import { HudEnemigos, enemigosVivos, mirandoAOtro } from './hudEnemigos';
import { tapado } from '../render/camara';
import type { Arena } from '../datos/arena';
import { icono } from './iconos';
import { numero } from './textos';
import { sello, type Sello } from './sello';
import './hud.css';
import { aplicarTamanoCombate, factorCombate } from './tamano';
import { crearPlaca, type DatosPlaca, type Placa } from './placa';
import { reparto } from './reparto';

const MOTIVOS: Record<Extract<Evento, { tipo: 'fallo' }>['motivo'], string> = {
  recarga: 'Todavía está recargando',
  vacio: 'Ese hueco está vacío',
  suelo: 'Necesitas estar en el suelo',
  ocupado: 'Ahora no puedes lanzarlo',
  'sin-objetivo': 'No hay un objetivo válido',
};

const ESTADOS = { mojado: 'Mojado', ralentizado: 'Ralentizado', marcado: 'Marcado', atrapado: 'Atrapado' } as const;
/** Lo que quita la marca cada segundo: esos pulsos no sacan número, se leen en la barra. */
const MARCA = hechizoPorId('marca-de-combustion')!;
const QUEMADURA = MARCA.fijos.danoSegundo;
const CARTEL_SELLO = { impaciente: '¡Archimago del Sello se enfurece!', roto: '¡El Sello se resquebraja!' };

/** Distingue en el reparto las barras de estructuras de las de muñecos. */
const PREFIJO = 'estructura-';
/** Altura sobre los pies a la que flota la barra de un muñeco. */
const ALTURA_BARRA = 2.25;
const DURACION_CIFRA = 1.1;

interface Cifra {
  el: HTMLElement;
  objetivo: string;
  pos: Vec3;
  edad: number;
  dx: number;
}

/** Por encima, `reaparece` no es una cuenta atrás. */
const SIN_VUELTA = 1e6;

/** La de una estructura: solo sus PE. */
interface Barra {
  raiz: HTMLElement;
  relleno: HTMLElement;
  texto: HTMLElement;
  tallo: HTMLElement;
}

/** La de un mago o un muñeco, con su tamaño medido. */
interface Flotante {
  raiz: HTMLElement;
  tallo: HTMLElement;
  placa: Placa;
  ancho: number;
  alto: number;
}

interface Ranura {
  raiz: HTMLElement;
  hueco: HTMLElement;
  nombre: HTMLElement;
  tecla: HTMLElement;
  sello: Sello | null;
  id: string | null;
  tallados: Map<string, Sello>;
}

function nuevaRanura(clase = ''): Ranura {
  const hueco = h('span', { class: 'engaste' });
  const nombre = h('span', { class: 'nombre' });
  const tecla = h('kbd', {});
  const raiz = h('div', { class: `ranura ${clase}` }, tecla, hueco, nombre);
  return { raiz, hueco, nombre, tecla, sello: null, id: '', tallados: new Map() };
}

/** Un inventario de los que no están en la mano: solo sus sellos, en pequeño, con sus recargas. */
interface Reserva { raiz: HTMLElement; numero: HTMLElement; huecos: Ranura[] }

function nuevaReserva(): Reserva {
  const numero = h('b', {});
  const huecos = [1, 2, 3, 4].map(() => nuevaRanura('mini'));
  return { raiz: h('div', { class: 'reserva' }, numero, ...huecos.map((x) => x.hueco)), numero, huecos };
}

/** Cuarto de círculo bajo la mira: un trazo de halo y otro fino. Sin filtros ni máscaras, que dan tirón. */
const ARCO = 'M23.32 128.68A74.5 74.5 0 0 0 128.68 128.68';
const ARCO_EGIDA = `<svg viewBox="0 0 152 152" fill="none" aria-hidden="true">
<path class="halo" d="${ARCO}" pathLength="100"/><path d="${ARCO}" pathLength="100"/></svg>`;

/** Escribe en el DOM solo si cambia: se llama en cada fotograma. */
function poner(el: HTMLElement, texto: string): void {
  if (el.textContent === texto) return;
  // Se cambia la letra del nodo que ya está: quitarlo y poner otro rehace estilos y maqueta.
  const nodo = el.childNodes?.length === 1 && el.firstChild!.nodeType === 3 ? el.firstChild as Text : null;
  if (nodo && texto) nodo.data = texto;
  else el.textContent = texto;
}

export class Hud {
  readonly raiz: HTMLElement;
  private porId: Map<string, Hechizo>;
  private mundo = h('div', { class: 'hud-mundo' });
  private barras = new Map<string, Flotante>();
  private cifras: Cifra[] = [];
  private colocadas: BarraColocada[] = [];
  private golpeado: string | null = null;
  /** Altura a la que se pinta cada barra apilada, mientras se desliza. */
  private alturas = new Map<string, number>();
  private vigia = new Golpes();
  private barrasEstructura = new Map<number, Barra>();
  private golpes = 0;
  private sello = vigiaDelSello();
  private enemigos: HudEnemigos;
  private enCombate = false;
  private vida = h('div', { class: 'relleno' });
  /** Se encoge con retraso: enseña lo que acabas de perder. */
  private rastro = h('div', { class: 'rastro' });
  private reservas = [nuevaReserva(), nuevaReserva()];
  private enMano = -1;
  private fila = h('div', { class: 'ranuras' });
  private vidaTexto = h('span', {});
  private estados = h('div', { class: 'estados' });
  private huecos = [1, 2, 3, 4].map(() => nuevaRanura());
  private ataque = nuevaRanura('basica');
  private egida = nuevaRanura('basica');
  private teclas = { siguiente: h('kbd', {}), anterior: h('kbd', {}) };
  private rotulado = '';
  /** La lista completa de controles: la partida la coloca en la pausa. */
  readonly controles = h('dl', { class: 'controles' });
  private bienvenida = h('div', { class: 'bienvenida', role: 'status', hidden: true });
  private bienvenidaResta = 0;
  private saludado = false;
  private escudo = marcado(ARCO_EGIDA, 'escudo-puesto');
  private inventario = h('b', {});
  private cambio!: HTMLElement;
  /** Cuántos inventarios cuentan: con uno solo no hay nada que cambiar. */
  private inventarios = 3;
  private preparacion = h('div', { class: 'preparacion', hidden: true });
  private preparacionRelleno = h('div', { class: 'relleno' });
  private preparacionTexto = h('span', {});
  private aviso = h('div', { class: 'aviso', role: 'status' });
  private avisoResta = 0;
  private dolor = h('div', { class: 'dolor' });
  private dolorResta = 0;
  private caido = h('div', { class: 'caido', hidden: true });

  /** `arena`: la del combate (Online crece con los jugadores); sin ella, la de siempre. */
  constructor(hechizos: Hechizo[], private proyectar: RenderPartida['proyectar'], private arena?: Arena) {
    this.porId = new Map([...hechizos, ...BASICOS].map((x) => [x.id, x]));
    this.preparacion.append(this.preparacionRelleno, this.preparacionTexto);
    this.enemigos = new HudEnemigos(proyectar);
    this.raiz = h('div', { class: 'hud' },
      this.dolor,
      this.enemigos.detras,
      this.mundo,
      this.enemigos.raiz,
      h('div', { class: 'mira' }),
      this.escudo,
      this.preparacion,
      this.aviso,
      this.bienvenida,
      this.caido,
      // Arriba a la izquierda: los estados van debajo de la barra para que no la muevan.
      h('div', { class: 'vida' },
        h('div', { class: 'barra' }, this.rastro, this.vida, this.vidaTexto),
        this.estados),
      h('div', { class: 'accion' },
        h('div', { class: 'reservas' }, ...this.reservas.map((x) => x.raiz)),
        this.cambio = h('p', { class: 'cambio' }, this.teclas.anterior, ' ◀ ', this.inventario, ' ▶ ', this.teclas.siguiente),
        this.fila));
    this.fila.append(this.ataque.raiz, this.egida.raiz, h('div', { class: 'separador' }), ...this.huecos.map((x) => x.raiz));
    this.rotular();
  }

  /** El aviso habla del muñeco que ataca: solo tiene sentido en Práctica. */
  private saludar(enPractica: boolean): void {
    if (this.saludado) return;
    this.saludado = true;
    if (enPractica && primeraEntrada()) {
      this.bienvenida.hidden = false;
      this.bienvenidaResta = DURACION;
    }
  }

  /** Teclas o botones asignados, según lo último usado. Solo escribe cuando algo cambia. */
  private rotular(): void {
    const clave = `${dispositivo()} ${versionAjustes()} ${versionNombres()} ${this.enCombate} ${this.inventarios > 1}`;
    if (clave === this.rotulado) return;
    this.rotulado = clave;
    aplicarTamanoCombate();
    const pares: [HTMLElement, Accion][] = [
      ...this.huecos.map((x, i): [HTMLElement, Accion] => [x.tecla, `hechizo${i + 1}` as Accion]),
      [this.ataque.tecla, 'dardo'], [this.egida.tecla, 'egida'],
      [this.teclas.siguiente, 'inventarioSiguiente'], [this.teclas.anterior, 'inventarioAnterior'],
    ];
    for (const [el, accion] of pares) poner(el, etiqueta(accion));
    this.rotularControles();
  }

  private rotularControles(): void {
    const mando = dispositivo() === 'mando';
    const teclas = (...acciones: Accion[]) => acciones.map((a) => h('kbd', {}, etiqueta(a)));
    const pausa = h('kbd', {}, mando ? nombreBoton(9) : 'Esc');
    const filas: [string, HTMLElement[]][] = [
      ['Moverse', mando ? [h('kbd', {}, 'Palanca izq.')] : teclas('adelante', 'izquierda', 'atras', 'derecha')],
      ['Apuntar', [h('kbd', {}, mando ? 'Palanca der.' : 'Ratón')]],
      ['Saltar', teclas('saltar')],
      ['Hechizos', teclas('hechizo1', 'hechizo2', 'hechizo3', 'hechizo4')],
      ...(this.inventarios > 1 ? [['Inventario ◀ ▶', teclas('inventarioAnterior', 'inventarioSiguiente')] as [string, HTMLElement[]]] : []),
      ['Ataque básico', teclas('dardo')],
      ['Égida', teclas('egida')],
      ...(this.enCombate ? [] : [['Muñeco que ataca', teclas('lanzador')] as [string, HTMLElement[]]]),
      ['Pausa', [pausa]],
    ];
    this.controles.replaceChildren(...filas.flatMap(([nombre, valor]) => [h('dt', {}, nombre), h('dd', {}, ...valor)]));
    this.bienvenida.replaceChildren(
      ...teclas('lanzador'), ' activa el muñeco que ataca  ·  ', pausa.cloneNode(true), ' pausa y lista de controles');
  }

  /** `ojo` es la posición de la cámara: decide qué muñeco está más cerca. */
  actualizar(estado: EstadoMundo, eventos: Evento[], dt: number, ojo: Vec3): void {
    this.enCombate = Boolean(estado.magos?.length || estado.monstruos?.length);
    // Con el cartel de fase delante, las placas se esconden. Una clase, y no `:has`: aquel rehacía cientos de estilos.
    // Mirando a otro no hay vida ni hechizos propios que enseñar; los suyos no son tuyos.
    this.raiz.classList.toggle('de-espectador', mirandoAOtro());
    this.raiz.classList.toggle('con-cartel', Boolean(this.raiz.parentElement?.querySelector(':scope > .cartel')));
    this.saludar(!this.enCombate);
    this.rotular();
    for (const evento of eventos) this.atender(evento, estado);
    // Después de los eventos: si coincide con otro aviso, manda el del Sello.
    const sello = this.sello(estado);
    if (sello) this.avisar(CARTEL_SELLO[sello], 2.5);
    this.pintarJugador(estado);
    this.pintarHechizos(estado);
    this.pintarMunecos(estado, ojo, dt);
    this.enemigos.actualizar(estado, eventos, dt);
    this.enemigos.aLaVista(this.placasVistas);
    this.pintarCifras(dt, ojo, estado);

    if (this.bienvenidaResta > 0 && (this.bienvenidaResta -= dt) <= 0) this.bienvenida.hidden = true;
    this.avisoResta -= dt;
    if (this.avisoResta <= 0) this.aviso.classList.remove('visible');
    this.dolorResta = Math.max(0, this.dolorResta - dt);
    this.dolor.style.opacity = String(Math.min(1, this.dolorResta * 3));
  }

  private atender(evento: Evento, estado: EstadoMundo): void {
    if (evento.tipo === 'fallo') {
      // El ataque básico mantenido choca con su propia recarga todo el rato: no es un fallo que contar.
      if (evento.ranura === 'proyectil' && evento.motivo === 'recarga') return;
      this.avisar(this.explicar(evento, estado));
    } else if (evento.tipo === 'escudoRoto') {
      if (evento.objetivo === estado.jugador.id) this.avisar('Se ha roto tu égida');
    } else if (evento.tipo === 'dano') {
      if (evento.hechizo === 'marca-de-combustion' && evento.cantidad <= fijosDe(MARCA, estado.jugador.equipo).danoSegundo) return;
      if (evento.objetivo === estado.jugador.id) this.dolorResta = 0.5;
      else {
        this.golpeado = evento.objetivo;
        this.nuevaCifra(evento.objetivo, evento.cantidad, evento.elemento, evento.pos, estado);
      }
    } else if (evento.tipo === 'furia') {
      const enemigo = enemigosVivos(estado).find((e) => e.id === evento.objetivo);
      if (enemigo) this.avisar(`¡${enemigo.nombre} se enfurece!`);
    }
  }

  private avisar(texto: string, segundos = 1.2): void {
    poner(this.aviso, texto);
    this.aviso.classList.add('visible');
    this.avisoResta = segundos;
  }

  /** Los motivos genéricos se concretan cuando se sabe la causa. */
  private explicar(fallo: Extract<Evento, { tipo: 'fallo' }>, estado: EstadoMundo): string {
    const j = estado.jugador;
    if (fallo.ranura === 'escudo') {
      if (fallo.motivo === 'recarga') return 'La égida todavía está recargando';
      if (fallo.motivo === 'ocupado' && j.escudo) return 'Ya llevas la égida puesta';
    }
    const id = typeof fallo.ranura === 'number' ? j.equipo.inventarios[j.inventarioActivo][fallo.ranura] : null;
    const activa = (hechizo: string) => estado.estructuras.some((e) => e.dueno === j.id && e.hechizo === hechizo);
    if (fallo.motivo === 'ocupado' && activa('cupula-de-terra')) return 'Abre antes la Cúpula de Terra';
    if (fallo.motivo === 'ocupado' && activa('cupula-de-agua')) return 'Dentro de la Cúpula de agua solo Agua, Tierra y Dash';
    if (fallo.motivo === 'sin-objetivo' && id === 'derrumbe-dirigido') return 'Necesitas un muro o pilar tuyo cerca';
    return MOTIVOS[fallo.motivo];
  }

  private nuevaCifra(objetivo: string, cantidad: number, elemento: ElementoHechizo, pos: Vec3, estado: EstadoMundo): void {
    const muneco = estado.munecos.find((m) => m.id === objetivo);
    const enemigo = enemigosVivos(estado).find((e) => e.id === objetivo && !e.jefe);
    const de = muneco ?? enemigo;
    const base = de ? { x: de.pos.x, y: de.pos.y + ALTURA_BARRA, z: de.pos.z } : pos;
    const el = h('div', { class: `cifra ${elemento}` }, numero(Math.round(cantidad)));
    this.mundo.append(el);
    // Golpes seguidos: se abren en abanico para que no se tapen.
    const dx = [0, 34, -34, 18, -18][this.golpes++ % 5];
    this.cifras.push({ el, objetivo, pos: base, edad: 0, dx });
  }

  private pintarCifras(dt: number, ojo: Vec3, estado: EstadoMundo): void {
    this.cifras = this.cifras.filter((c) => {
      c.edad += dt;
      if (c.edad >= DURACION_CIFRA) {
        c.el.remove();
        return false;
      }
      const p = this.proyectar(c.pos);
      c.el.style.display = p.visible ? '' : 'none';
      c.el.classList.toggle('tapada', tapado(ojo, c.pos, estado.estructuras, this.arena));
      // Nace por encima de las barras apiladas en esa columna para no taparlas.
      const techo = this.colocadas
        .filter((b) => Math.abs(b.x - p.x) < 70)
        .reduce((y, b) => Math.min(y, b.y - b.alto), p.y);
      c.el.style.transform = `translate(${p.x + c.dx}px, ${techo - 4 - c.edad * 60}px) translate(-50%, -100%)`;
      c.el.style.opacity = String(Math.min(1, (DURACION_CIFRA - c.edad) * 2.5));
      return true;
    });
  }

  private pintarJugador(estado: EstadoMundo): void {
    const j = estado.jugador;
    const escala = `scaleX(${Math.max(0, j.pv) / j.pvMax})`;
    if (this.vida.style.transform !== escala) this.vida.style.transform = this.rastro.style.transform = escala;
    const armadura = j.armadura > 0 ? ` + ${Math.ceil(j.armadura)} armadura` : '';
    poner(this.vidaTexto, `${Math.ceil(j.pv)} / ${j.pvMax}${armadura}`);
    poner(this.estados, (Object.keys(ESTADOS) as (keyof typeof ESTADOS)[])
      .filter((e) => j.estados[e] > 0)
      // Contra enemigos la quemadura depende de quién la puso: no se promete una cifra.
      .map((e) => `${ESTADOS[e]} ${j.estados[e].toFixed(1).replace('.', ',')} s${e === 'marcado' && !this.enCombate ? ` (−${QUEMADURA} PV/s)` : ''}`)
      .join(' · '));

    ocultar(this.preparacion, !j.preparando);
    if (j.preparando) {
      const { hechizo, restante, total } = j.preparando;
      // Con `transform`, que no maqueta; `width` sí.
      this.preparacionRelleno.style.transform = `scaleX(${(total > 0 ? 1 - restante / total : 1).toFixed(3)})`;
      poner(this.preparacionTexto, this.porId.get(hechizo)?.nombre ?? hechizo);
    }

    // En el Coliseo (Infinity) y en Online (1e9) no se reaparece: la caída la cuenta otro aviso.
    ocultar(this.caido, j.reaparece <= 0 || j.reaparece >= SIN_VUELTA);
    if (!this.caido.hidden) poner(this.caido, `Has caído. Vuelves en ${Math.ceil(j.reaparece)} s`);
  }

  private pintarHechizos(estado: EstadoMundo): void {
    const j = estado.jugador;
    const activo = j.inventarioActivo;
    const { puesto, total, otros } = reparto(j.equipo, activo);
    this.inventarios = total;
    ocultar(this.cambio, total < 2);
    poner(this.inventario, `Inventario ${puesto} / ${total}`);
    // Al cambiar, la fila y las reservas giran: se ve que entra otro juego de sellos.
    if (activo !== this.enMano) {
      if (this.enMano >= 0) for (const el of [this.fila, ...this.reservas.map((x) => x.raiz)]) {
        el.classList.remove('gira');
        void el.offsetWidth;
        el.classList.add('gira');
      }
      this.enMano = activo;
    }
    j.equipo.inventarios[activo].forEach((id, i) => this.pintarRanura(this.huecos[i], id, j));
    this.reservas.forEach((reserva, k) => {
      const otro = otros[k];
      ocultar(reserva.raiz, !otro);
      if (!otro) return;
      poner(reserva.numero, String(otro.puesto));
      j.equipo.inventarios[otro.inventario].forEach((id, i) => this.pintarRanura(reserva.huecos[i], id, j));
    });
    this.pintarRanura(this.ataque, j.equipo.ataqueBasico, j);
    this.pintarRanura(this.egida, j.equipo.escudoBasico, j);

    // La égida puesta se ve como un arco bajo la mira; sus PE, en la ranura.
    ocultar(this.escudo, !j.escudo);
    this.egida.raiz.classList.toggle('puesta', Boolean(j.escudo));
    if (j.escudo) {
      this.escudo.style.setProperty('--resto', String(j.escudo.pe / j.escudo.peMax));
      this.egida.sello?.estado('elegido');
      this.egida.sello?.recarga(1, String(Math.ceil(j.escudo.pe)));
    }
  }

  private pintarRanura(ranura: Ranura, id: string | null, j: EstadoMago): void {
    if (ranura.id !== id) {
      ranura.id = id;
      const hechizo = id ? this.porId.get(id) : undefined;
      const clases = ['basica', 'mini'].filter((c) => ranura.raiz.className.split(' ').includes(c));
      ranura.raiz.className = ['ranura', hechizo?.elemento ?? 'libre', ...clases].join(' ');
      ranura.raiz.dataset.id = id ?? '';
      // Cada sello se talla una vez por ranura: al volver a su inventario solo se cambia de sitio.
      let tallado = ranura.tallados.get(id ?? '');
      if (!tallado) {
        tallado = sello({
          elemento: hechizo?.elemento ?? 'neutro', id: hechizo?.id, categoria: hechizo?.categoria,
          estado: hechizo ? 'listo' : 'vacio',
        });
        ranura.tallados.set(id ?? '', tallado);
      }
      ranura.sello = tallado;
      ranura.hueco.replaceChildren(ranura.sello.raiz);
      poner(ranura.nombre, hechizo?.nombre ?? 'Vacío');
    }
    if (!id || !ranura.sello) return;
    const recarga = j.recargas[id];
    const resta = recarga?.restante ?? 0;
    if (resta <= 0) {
      // Al volver de una recarga destella; al quitarse la égida, vuelve a encenderse.
      if (ranura === this.egida && ranura.raiz.classList.contains('puesta') && !j.escudo) ranura.sello.estado('listo');
      ranura.sello.recarga(1);
      return;
    }
    ranura.sello.recarga(recarga!.total > 0 ? 1 - resta / recarga!.total : 0,
      resta < 10 ? (Math.ceil(resta * 10) / 10).toFixed(1).replace('.', ',') : String(Math.ceil(resta)));
  }

  /** PE de las estructuras golpeadas hace poco; comparten reparto con las barras de muñecos. */
  private anclarEstructuras(estado: EstadoMundo, ojo: Vec3, anclas: Ancla[]): void {
    const golpeadas = this.vigia.actualizar(
      estado.estructuras, estado.tiempo, (e) => this.porId.get(e.hechizo)?.fijos.desgaste ?? 0);
    const vivas = new Set(golpeadas.map((e) => e.id));
    for (const [id, barra] of this.barrasEstructura) {
      if (vivas.has(id)) continue;
      barra.raiz.remove();
      barra.tallo.remove();
      this.barrasEstructura.delete(id);
    }
    for (const e of golpeadas) {
      let barra = this.barrasEstructura.get(e.id);
      if (!barra) {
        const propia = e.dueno === estado.jugador.id;
        barra = this.nuevaBarra(`estructura ${propia ? 'propia' : 'enemiga'}`, { 'data-estructura': e.hechizo });
        this.barrasEstructura.set(e.id, barra);
      }
      const punto = { x: e.pos.x, y: cima(e) + 0.2, z: e.pos.z };
      const p = this.proyectar(punto);
      barra.raiz.style.display = p.visible ? '' : 'none';
      barra.tallo.style.display = 'none';
      barra.relleno.style.width = `${(Math.max(0, e.pe) / e.peMax) * 100}%`;
      poner(barra.texto, `${Math.ceil(e.pe)} PE`);
      if (p.visible) {
        const distancia = Math.hypot(punto.x - ojo.x, punto.y - ojo.y, punto.z - ojo.z);
        anclas.push({ id: `${PREFIJO}${e.id}`, x: p.x, y: p.y, distancia });
      }
    }
  }

  private nuevaBarra(clase: string, atributos: Record<string, string>): Barra {
    const relleno = h('div', { class: 'relleno' });
    const texto = h('span', {});
    const raiz = h('div', { class: `barra muneco ${clase}`, ...atributos }, relleno, texto);
    const tallo = h('div', { class: 'tallo' });
    this.mundo.append(tallo, raiz);
    return { raiz, relleno, texto, tallo };
  }

  private nuevaPlaca(id: string, placa: Placa): Flotante {
    const tallo = h('div', { class: 'tallo' });
    this.mundo.append(tallo, placa.raiz);
    const flotante = { raiz: placa.raiz, tallo, placa, ancho: 0, alto: 0 };
    this.barras.set(id, flotante);
    return flotante;
  }

  /** Pinta una placa y la apunta en el reparto si se ve. */
  private situar(
    flotante: Flotante, id: string, datos: DatosPlaca, cabeza: Vec3, visible: boolean,
    estado: EstadoMundo, ojo: Vec3, anclas: Ancla[],
  ): void {
    const p = this.proyectar(cabeza);
    const seVe = visible && p.visible;
    flotante.raiz.style.display = seVe ? '' : 'none';
    flotante.tallo.style.display = 'none';
    // El tamaño se mide al cambiar los iconos, y la primera vez que se enseña.
    if (flotante.placa.pintar(datos)) flotante.alto = 0;
    if (!seVe) return;
    if (!flotante.alto) {
      flotante.ancho = flotante.raiz.offsetWidth;
      flotante.alto = flotante.raiz.offsetHeight;
    }
    // Tras la piedra se funde y deja su sitio a las demás.
    const oculta = tapado(ojo, cabeza, estado.estructuras, this.arena);
    flotante.raiz.classList.toggle('tapada', oculta);
    flotante.tallo.classList.toggle('tapada', oculta);
    if (oculta) return;
    const distancia = Math.hypot(cabeza.x - ojo.x, cabeza.y - ojo.y, cabeza.z - ojo.z);
    anclas.push({ id, x: p.x, y: p.y, distancia, ancho: flotante.ancho, alto: flotante.alto, zoom: factorCombate() });
  }

  /** Placa sobre cada mago enemigo; los jefes llevan la suya arriba. */
  private pintarEnemigos(estado: EstadoMundo, ojo: Vec3, anclas: Ancla[]): void {
    const vivos = enemigosVivos(estado).filter((e) => !e.jefe && e.id !== estado.jugador.id);
    for (const [id, barra] of this.barras) {
      if (!barra.raiz.dataset.enemigo || vivos.some((e) => e.id === id)) continue;
      barra.raiz.remove();
      barra.tallo.remove();
      this.barras.delete(id);
    }
    for (const e of vivos) {
      const barra = this.barras.get(e.id) ?? this.nuevaPlaca(e.id, crearPlaca({
        nombre: e.nombre, clase: 'barra muneco enemigo', atributos: { 'data-enemigo': e.id }, marcaRival: e.marca,
      }));
      const cabeza = { x: e.pos.x, y: e.pos.y + e.alto + 0.45, z: e.pos.z };
      this.situar(barra, e.id, e, cabeza, true, estado, ojo, anclas);
    }
  }

  /** Enemigos cuya placa se ve ahora mismo sobre su cabeza. */
  private placasVistas = new Set<string>();

  private pintarMunecos(estado: EstadoMundo, ojo: Vec3, dt: number): void {
    const anclas: Ancla[] = [];
    this.anclarEstructuras(estado, ojo, anclas);
    const pantalla = { ancho: innerWidth, alto: innerHeight };
    this.pintarEnemigos(estado, ojo, anclas);
    for (const m of estado.munecos) {
      const barra = this.barras.get(m.id) ?? this.nuevaPlaca(m.id, crearPlaca({
        clase: 'barra muneco de-practica', atributos: { 'data-muneco': m.id }, conMaxima: true, marca: `−${QUEMADURA}/s`,
      }));
      const cabeza = { x: m.pos.x, y: m.pos.y + ALTURA_BARRA, z: m.pos.z };
      const pecho = this.proyectar({ x: m.pos.x, y: m.pos.y + 1, z: m.pos.z });
      const visible = m.reaparece <= 0 && barraVisible(m, estado.jugador.pos, pecho, pantalla);
      this.situar(barra, m.id, m, cabeza, visible, estado, ojo, anclas);
    }

    this.placasVistas = new Set(anclas.filter((a) => a.x >= 0 && a.x <= pantalla.ancho && a.y >= 0 && a.y <= pantalla.alto).map((a) => a.id));
    this.colocadas = colocarBarras(anclas, this.golpeado, this.colocadas);
    const alturas = new Map<string, number>();
    for (const c of this.colocadas) {
      const barra = this.barras.get(c.id) ?? this.barrasEstructura.get(Number(c.id.slice(PREFIJO.length)));
      const ancla = anclas.find((a) => a.id === c.id);
      if (!barra || !ancla) continue;
      const altura = deslizar(this.alturas.get(c.id) ?? c.sube, c.sube, dt);
      alturas.set(c.id, altura);
      c.y = ancla.y - altura;
      barra.raiz.style.transform = `translate(${c.x}px, ${c.y}px) translate(-50%, -100%) scale(${c.escala})`;
      barra.raiz.style.zIndex = String(c.capa);
      barra.raiz.classList.toggle('golpeada', c.destacada);
      // Una línea une la barra que ha subido con su muñeco.
      const subida = ancla.y - c.y;
      if (subida > 0) {
        barra.tallo.style.display = '';
        barra.tallo.style.height = `${subida}px`;
        barra.tallo.style.transform = `translate(${c.x}px, ${c.y}px)`;
      }
    }
    this.alturas = alturas;
  }
}
