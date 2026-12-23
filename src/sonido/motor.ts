import type { EstadoMundo, EstadoMonstruo, Evento, HechizoId, MonstruoId, Vec3 } from '../contratos';
import { BASICOS, HECHIZOS, PRACTICA, hechizoPorId } from '../datos/hechizos';
import { ambientes, aviso, carga, elementoDe, interfaz, MAX_VOCES, peticiones, type Canal, type Peticion } from './eventos';
import { vigiaDelSello } from './sello';
import type { Oyente, Sonido, SonidoInterfaz, Volumenes } from './index';
import { crearSintetizador, generarMuestra } from './preparacion';
import { CLAVES_COMUNES, INTERFAZ, type Clave } from './sintesis/banco';
import { azar, FRECUENCIA } from './sintesis/dsp';
import { avisoMonstruoSegundos, CLAVES_MONSTRUOS, claveAviso, claveMonstruo } from './sintesis/jefes';
import { Turnos } from './turnos';

const POR_DEFECTO: Volumenes = { general: 0.7, efectos: 1, ambiente: 0.6, interfaz: 0.7, silencio: false };
const MAX_BUCLES = 7;
const MAX_ORDINARIAS = MAX_VOCES - 4;
const MAX_RIVALES = 6;
const unidad = (x: number) => Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
const distancia = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

interface Grafo {
  contexto: AudioContext;
  principal: GainNode;
  buses: Record<Canal, GainNode>;
  mezcla: GainNode;
  avisos: GainNode;
}

interface Voz {
  fuente: AudioBufferSourceNode;
  ganancia: GainNode;
  paneo?: StereoPannerNode;
  prioridad: number;
  canal: Canal;
  deteniendose: boolean;
  rival?: boolean;
  avisoJefe?: boolean;
  relevo?: () => void;
}

interface Activo {
  muestras?: Float32Array;
  buffer?: AudioBuffer;
}

function suavizar(parametro: AudioParam, objetivo: number, ahora: number, constante: number): void {
  parametro.cancelScheduledValues(ahora);
  parametro.setTargetAtTime(objetivo, ahora, constante);
}

function crearGrafo(contexto: AudioContext, volumen: Volumenes): Grafo {
  const principal = contexto.createGain();
  const compresor = contexto.createDynamicsCompressor();
  compresor.threshold.value = -13;
  compresor.knee.value = 11;
  compresor.ratio.value = 11;
  compresor.attack.value = 0.002;
  compresor.release.value = 0.13;
  const techo = contexto.createWaveShaper();
  techo.curve = Float32Array.from({ length: 2049 }, (_, i) =>
    0.94 * Math.tanh((i / 1024 - 1) / 0.94));
  principal.connect(compresor);
  compresor.connect(techo);
  techo.connect(contexto.destination);
  principal.gain.value = volumen.silencio ? 0 : volumen.general;
  const buses = { efectos: contexto.createGain(), ambiente: contexto.createGain(), interfaz: contexto.createGain() };
  const mezcla = contexto.createGain();
  const avisos = contexto.createGain();
  mezcla.gain.value = 1;
  avisos.gain.value = volumen.efectos;
  mezcla.connect(principal);
  avisos.connect(principal);
  for (const canal of Object.keys(buses) as Canal[]) {
    buses[canal].gain.value = volumen[canal];
    buses[canal].connect(mezcla);
  }
  return { contexto, principal, buses, mezcla, avisos };
}

export class Motor implements Sonido {
  private grafo?: Grafo;
  private ajustes = POR_DEFECTO;
  private enPausa = false;
  private banco = new Map<Clave, Activo>();
  private bancoMonstruos = new Set<Clave>();
  private pendientes = new Set<Clave>();
  private preparando?: Promise<void>;
  private voces = new Set<Voz>();
  private bucles = new Map<string, Voz>();
  private avisadas = new Set<number>();
  private ultimos = new Map<string, number>();
  private aleatorio = azar(0x73bc4);
  private publico = 0;
  private sello = vigiaDelSello();
  private cargaActual?: { id: string; voz?: Voz };
  private escudo?: { id: string; pe: number };
  private ultimoBarrido = 0;
  private generacionPartida = 0;
  private interfazPendiente?: { cual: SonidoInterfaz; instante: number };
  private jefesActivos = 0;
  private avisosJefe = new Map<string, { clave: Clave; restante: number; voz: Voz }>();
  private buclesJefe = new Map<string, { clave: Clave; voz: Voz }>();
  private aturdidos = new Set<string>();
  private cargasRivales = new Map<string, { hechizo: string; restante: number; voz: Voz }>();
  private egidasRivales = new Map<string, { hechizo: string; pe: number }>();
  private mezclaAtenuada = false;

  constructor(private readonly Contexto: typeof AudioContext) {
    void this.prepararInterfaz().catch(() => {});
  }

  private prepararInterfaz(): Promise<void> {
    return this.encolar(INTERFAZ.map((tipo): Clave => `ui:${tipo}`));
  }

  desbloquear(): void {
    if (!this.grafo) {
      const contexto = new this.Contexto();
      try {
        this.grafo = crearGrafo(contexto, this.ajustes);
      } catch {
        void contexto.close().catch(() => {});
        return;
      }
      // La primera pulsación suele caer en un menú: es el momento de dejarlo todo hecho.
      void this.prepararTodo().catch(() => {});
    }
    const { contexto } = this.grafo;
    // En cada gesto: si el navegador no aceptó el anterior (un botón del mando no siempre cuenta),
    // su promesa se queda pendiente y solo otra llamada desbloquea.
    if (contexto.state !== 'running') this.reanudar(contexto);
    if (!this.banco.has('ui:mover')) void this.prepararInterfaz().catch(() => {});
  }

  /**
   * Encola lo que puede sonar en cualquier combate y convierte a trozos lo ya sintetizado: crear los
   * búferes de golpe, o en el primer fotograma que los pide, paraba el juego.
   */
  private async prepararTodo(): Promise<void> {
    const lanzamientos = [...BASICOS, ...HECHIZOS].map((h): Clave => `lanzar:${h.id}`);
    void this.encolar([...CLAVES_COMUNES, ...lanzamientos]).catch(() => {});
    const turnos = new Turnos();
    await turnos.ceder();
    for (const clave of [...this.banco.keys()]) {
      this.buffer(clave);
      const espera = turnos.revisar();
      if (espera) await espera;
    }
  }

  private reanudar(contexto: AudioContext): void {
    void (async () => {
      try {
        await contexto.resume();
        this.reproducirInterfazPendiente();
      } catch { /* El próximo gesto puede reintentar. */ }
    })();
  }

  /** Pestaña oculta o ventana minimizada: silencio total y sin colas al volver. */
  visible(si: boolean): void {
    const contexto = this.grafo?.contexto;
    if (!contexto) return;
    if (si) this.reanudar(contexto);
    else {
      this.cortarCombate();
      void contexto.suspend().catch(() => {});
    }
  }

  /** Para oír el volumen que se está moviendo. */
  muestra(canal: Canal): void {
    if (canal === 'interfaz') return this.interfaz('aceptar');
    this.solicitar({
      clave: canal === 'efectos' ? 'acierto:fuego' : 'bucle:publico', grupo: `muestra:${canal}`, canal,
      prioridad: 6, intervalo: canal === 'efectos' ? 0.15 : 1.5, nivel: canal === 'efectos' ? 0.8 : 0.5,
    });
  }

  preparar(hechizos: HechizoId[], monstruos: readonly MonstruoId[] = []): Promise<void> {
    const ids = [...BASICOS.map(h => h.id), ...PRACTICA.lanzador.secuencia, ...hechizos];
    const claves = CLAVES_MONSTRUOS.filter(clave => monstruos.some(tipo => clave.startsWith(`monstruo:${tipo}:`)));
    this.seleccionarMonstruos(claves);
    return this.encolar([...CLAVES_COMUNES, ...ids.filter(id => hechizoPorId(id)).map((id): Clave => `lanzar:${id}`), ...claves]);
  }

  private seleccionarMonstruos(claves: Clave[]): void {
    const seleccion = new Set(claves);
    for (const clave of this.bancoMonstruos) if (!seleccion.has(clave)) this.banco.delete(clave);
    this.bancoMonstruos = seleccion;
  }

  private encolar(claves: Clave[]): Promise<void> {
    for (const clave of claves) if (!this.banco.has(clave)) this.pendientes.add(clave);
    // Sin nada que hacer no se abre otro Worker.
    if (!this.preparando && !this.pendientes.size) return Promise.resolve();
    this.preparando ??= this.generar();
    return this.preparando;
  }

  private async generar(): Promise<void> {
    const turnos = new Turnos();
    let sintetizador = crearSintetizador(
      () => new Worker(new URL('./preparador.worker.ts', import.meta.url), { type: 'module' }),
    );
    try {
      await turnos.ceder();
      for (const clave of this.pendientes) {
        if (clave.startsWith('monstruo:') && !this.bancoMonstruos.has(clave)) {
          this.pendientes.delete(clave);
          continue;
        }
        let muestras: Float32Array | undefined;
        if (sintetizador) {
          try { muestras = await sintetizador.generar(clave); }
          catch {
            sintetizador.cerrar();
            sintetizador = undefined;
          }
        }
        if (!sintetizador) {
          const espera = turnos.revisar();
          if (espera) await espera;
          muestras = await generarMuestra(clave, turnos);
        }
        if (muestras && (!clave.startsWith('monstruo:') || this.bancoMonstruos.has(clave))) {
          this.banco.set(clave, { muestras });
          if (this.grafo) this.buffer(clave);
          if (clave.startsWith('ui:')) this.reproducirInterfazPendiente();
        }
        this.pendientes.delete(clave);
      }
    } finally {
      sintetizador?.cerrar();
      this.preparando = undefined;
    }
  }

  private buffer(clave: Clave): AudioBuffer | undefined {
    const activo = this.banco.get(clave);
    const contexto = this.grafo?.contexto;
    if (!activo || !contexto) return undefined;
    if (activo.muestras) {
      const buffer = contexto.createBuffer(1, activo.muestras.length, FRECUENCIA);
      buffer.getChannelData(0).set(activo.muestras);
      activo.buffer = buffer;
      activo.muestras = undefined;
    }
    return activo.buffer;
  }

  volumenes(v: Volumenes): void {
    this.ajustes = {
      general: unidad(v.general), efectos: unidad(v.efectos), ambiente: unidad(v.ambiente),
      interfaz: unidad(v.interfaz), silencio: v.silencio,
    };
    const g = this.grafo;
    if (!g) return;
    const ahora = g.contexto.currentTime;
    suavizar(g.principal.gain, v.silencio ? 0 : this.ajustes.general, ahora, 0.012);
    suavizar(g.avisos.gain, this.ajustes.efectos, ahora, 0.012);
    for (const canal of Object.keys(g.buses) as Canal[]) {
      suavizar(g.buses[canal].gain, this.ajustes[canal], ahora, 0.012);
    }
    this.ajustarMezcla();
  }

  interfaz(cual: SonidoInterfaz): void {
    if (!this.grafo) return;
    this.interfazPendiente = { cual, instante: performance.now() };
    this.reproducirInterfazPendiente();
  }

  private reproducirInterfazPendiente(): void {
    const pendiente = this.interfazPendiente;
    if (!pendiente) return;
    if (performance.now() - pendiente.instante > 200) {
      this.interfazPendiente = undefined;
      return;
    }
    const clave = `ui:${pendiente.cual}` as const;
    if (this.grafo?.contexto.state !== 'running' || !this.banco.has(clave)) return;
    this.interfazPendiente = undefined;
    this.solicitar(interfaz(clave, pendiente.cual === 'mover' ? 0.065 : 0.09));
  }

  pausa(si: boolean): void {
    if (si === this.enPausa) return;
    this.enPausa = si;
    if (si) this.cortarCombate();
  }

  terminar(): void {
    this.cortarCombate();
    this.seleccionarMonstruos([]);
    this.jefesActivos = 0;
    this.enPausa = false;
    this.avisadas.clear();
    this.aturdidos.clear();
    this.ultimos.clear();
    this.escudo = undefined;
    this.egidasRivales.clear();
    this.publico = 0;
  }

  private cortarCombate(): void {
    this.generacionPartida++;
    for (const voz of this.voces) if (voz.canal !== 'interfaz') this.detener(voz, 0.045);
    this.bucles.clear();
    this.buclesJefe.clear();
    this.avisosJefe.clear();
    this.cargasRivales.clear();
    this.cargaActual = undefined;
    this.ajustarMezcla();
  }

  fotograma(estado: EstadoMundo, eventos: Evento[], oyente: Oyente, dt: number): void {
    const g = this.grafo;
    if (!g || this.enPausa || g.contexto.state !== 'running') return;
    const ahora = g.contexto.currentTime;
    if (ahora - this.ultimoBarrido > 2) {
      this.ultimoBarrido = ahora;
      for (const [grupo, ultimo] of this.ultimos) if (ahora - ultimo > 3) this.ultimos.delete(grupo);
    }
    this.publico *= Math.exp(-Math.max(0, Math.min(1, dt || 0)) * 1.65);
    if (eventos.some(e => e.tipo === 'muerte')) this.publico = 1;
    const muertos = new Set(eventos.filter(e => e.tipo === 'muerte').map(e => e.objetivo));
    const terminado = estado.resultado === 'victoria' || estado.resultado === 'derrota';
    const monstruos = terminado ? [] : (estado.monstruos ?? []).filter(m => m.pv > 0 && !m.reaparece && !muertos.has(m.id));
    this.jefesActivos = monstruos.length;
    this.actualizarMonstruos(monstruos, eventos, oyente);
    // El Sello no tiene evento propio: suena como una furia del Archimago.
    const sello = this.sello(estado);
    const jefe = sello && estado.magos.find(m => m.jefe && m.pv > 0);
    const cola = peticiones(estado, jefe
      ? [...eventos, { tipo: 'furia', objetivo: jefe.id, furia: sello === 'roto' ? 2 : 1, pos: jefe.pos }]
      : eventos);
    const zonas = new Map<Peticion, number>();
    const presentes = new Set<number>();
    for (const z of estado.zonas) {
      if (z.dueno === estado.jugador.id) continue;
      presentes.add(z.id);
      if (!this.avisadas.has(z.id)) {
        const peticion = aviso(z.pos, z.id);
        zonas.set(peticion, z.id);
        cola.push(peticion);
      }
    }
    for (const id of this.avisadas) if (!presentes.has(id)) this.avisadas.delete(id);
    for (const peticion of cola.sort((a, b) => b.prioridad - a.prioridad)) {
      const voz = this.solicitar(peticion, oyente);
      const zona = zonas.get(peticion);
      if (voz && zona !== undefined) this.avisadas.add(zona);
    }
    this.actualizarCarga(estado);
    this.actualizarEgida(estado, eventos);
    this.actualizarRivales(estado, eventos, muertos, oyente);
    this.actualizarAmbiente(estado, oyente);
  }

  private actualizarMonstruos(monstruos: EstadoMonstruo[], eventos: Evento[], oyente: Oyente): void {
    const transiciones = new Map(eventos.filter(e => e.tipo === 'accion').map(e => [e.monstruo, e]));
    const vivos = new Map(monstruos.map(m => [m.id, m]));
    for (const id of this.aturdidos) if (vivos.get(id)?.accion?.id !== 'aturdido') this.aturdidos.delete(id);
    for (const [id, aviso] of this.avisosJefe) {
      const m = vivos.get(id);
      const accion = m?.accion;
      if (m && accion?.fase === 'aviso' && accion.restante > 0 && accion.restante <= aviso.restante
        && claveAviso(m.tipo, accion.id) === aviso.clave) continue;
      this.avisosJefe.delete(id);
      this.detener(aviso.voz, 0.024);
    }
    for (const [id, bucle] of this.buclesJefe) {
      const m = vivos.get(id);
      if (m?.accion?.fase === 'activa' && m.accion.restante > 0
        && claveMonstruo(m.tipo, m.accion.id) === bucle.clave) continue;
      this.buclesJefe.delete(id);
      this.detener(bucle.voz, 0.085);
    }
    for (const m of monstruos) {
      const accion = m.accion;
      const evento = transiciones.get(m.id);
      const pos = evento && evento.accion === accion?.id && evento.fase === accion.fase ? evento.pos : m.pos;
      if (accion?.fase === 'aviso' && accion.restante > 0 && accion.total > 0) {
        const clave = claveAviso(m.tipo, accion.id);
        if (!clave) continue;
        const previo = this.avisosJefe.get(m.id);
        if (previo) {
          previo.restante = accion.restante;
          this.moverVoz(previo.voz, 1.32, m.pos, oyente, 28, 1.03);
          continue;
        }
        const voz = this.solicitar({
          clave, grupo: `aviso:${m.id}`, canal: 'efectos', prioridad: 15, intervalo: 0, nivel: 1.32,
          pos, alcance: 28, avisoJefe: true, ritmo: avisoMonstruoSegundos / accion.total,
          inicio: avisoMonstruoSegundos * (1 - unidad(accion.restante / accion.total)),
        }, oyente);
        if (voz) this.avisosJefe.set(m.id, { clave, restante: accion.restante, voz });
      } else if (m.tipo !== 'golem-coloso' && accion?.fase === 'activa' && accion.restante > 0
        && (accion.id === 'vuelo' || accion.id === 'aliento')) {
        const clave = claveMonstruo(m.tipo, accion.id);
        const nivel = accion.id === 'vuelo' ? 0.59 : 0.79;
        const origen = accion.id === 'aliento' ? m.cabeza?.pos ?? pos : pos;
        const previo = this.buclesJefe.get(m.id);
        if (previo) this.moverVoz(previo.voz, nivel, origen, oyente, 21);
        else {
          const voz = this.solicitar({
            clave, grupo: clave, canal: 'efectos', prioridad: 7, intervalo: 0, nivel, pos: origen, alcance: 21,
          }, oyente, true);
          if (voz) this.buclesJefe.set(m.id, { clave, voz });
        }
      } else if (m.tipo === 'golem-coloso' && accion?.id === 'aturdido' && !this.aturdidos.has(m.id)) {
        const voz = this.solicitar({
          clave: claveMonstruo(m.tipo, 'aturdido'), grupo: `aturdido:${m.id}`, canal: 'efectos',
          prioridad: 8, intervalo: 0, nivel: 0.95, pos, alcance: 23,
        }, oyente);
        if (voz) this.aturdidos.add(m.id);
      } else if (m.tipo === 'golem-coloso' && (!accion || (accion.fase === 'recupera' && accion.id !== 'aturdido'))
        && m.enSuelo && Math.hypot(m.vel.x, m.vel.z) > 0.35) {
        this.solicitar({
          clave: claveMonstruo(m.tipo, 'paso'), grupo: `paso:${m.id}`, canal: 'efectos',
          prioridad: 3, intervalo: Math.max(0.35, 0.9 - Math.hypot(m.vel.x, m.vel.z) * 0.12),
          nivel: 0.57, pos: m.pos, alcance: 16,
        }, oyente);
      }
    }
    this.ajustarMezcla();
  }

  private actualizarRivales(estado: EstadoMundo, eventos: Evento[], muertos: Set<string>, oyente: Oyente): void {
    const vivos = new Set<string>();
    const magos = estado.resultado === 'victoria' || estado.resultado === 'derrota' ? [] : estado.magos ?? [];
    for (const m of magos) {
      if (m.id === estado.jugador.id || m.pv <= 0 || m.reaparece || muertos.has(m.id)) continue;
      vivos.add(m.id);
      const preparando = m.preparando;
      const previo = this.cargasRivales.get(m.id);
      if (previo && (previo.hechizo !== preparando?.hechizo || preparando.restante > previo.restante)) {
        this.detener(previo.voz, 0.027);
        this.cargasRivales.delete(m.id);
      }
      if (preparando && preparando.total > 0 && preparando.restante > 0) {
        const p = carga(preparando.hechizo, preparando.total);
        const actual = this.cargasRivales.get(m.id);
        if (actual) {
          actual.restante = preparando.restante;
          this.moverVoz(actual.voz, 0.39, m.pos, oyente, 13);
        } else {
          const voz = this.solicitar({ ...p, grupo: `rival:carga:${m.id}`, prioridad: 3, rival: true,
            nivel: 0.39, pos: m.pos, alcance: 13, inicio: (preparando.total - preparando.restante) * p.ritmo! }, oyente);
          if (voz) this.cargasRivales.set(m.id, { hechizo: preparando.hechizo, restante: preparando.restante, voz });
        }
      }
      const egida = m.escudo;
      const anterior = this.egidasRivales.get(m.id);
      if (egida && anterior?.hechizo === egida.hechizo && egida.pe < anterior.pe
        && !eventos.some(e => e.tipo === 'bloqueado' && e.por === egida.hechizo && distancia(m.pos, e.pos) < 3)) {
        this.solicitar({ clave: 'egida', grupo: 'rival:egida', canal: 'efectos',
          prioridad: 3, intervalo: 0.11, nivel: 0.39, pos: m.pos, rival: true }, oyente);
      }
      if (egida) this.egidasRivales.set(m.id, { hechizo: egida.hechizo, pe: egida.pe });
      else this.egidasRivales.delete(m.id);
    }
    for (const [id, carga] of this.cargasRivales) {
      if (!vivos.has(id)) {
        this.detener(carga.voz, 0.027);
        this.cargasRivales.delete(id);
      }
    }
    for (const id of this.egidasRivales.keys()) if (!vivos.has(id)) this.egidasRivales.delete(id);
  }

  private moverVoz(voz: Voz, nivel: number, pos: Vec3, oyente: Oyente, alcance: number, minimo = 0): void {
    if (voz.deteniendose || !this.voces.has(voz)) return;
    const ahora = this.grafo!.contexto.currentTime;
    const [ganancia, paneo] = this.posicion(nivel, pos, oyente, alcance);
    suavizar(voz.ganancia.gain, Math.max(minimo, ganancia), ahora, 0.042);
    if (voz.paneo) suavizar(voz.paneo.pan, paneo, ahora, 0.046);
  }

  private ajustarMezcla(): void {
    const g = this.grafo;
    if (!g) return;
    const aviso = this.ajustes.efectos > 0 && [...this.avisosJefe.values()].some(a => this.voces.has(a.voz) && !a.voz.deteniendose);
    if (this.mezclaAtenuada === aviso) return;
    this.mezclaAtenuada = aviso;
    suavizar(g.mezcla.gain, aviso ? 0.18 : 1, g.contexto.currentTime, aviso ? 0.009 : 0.06);
  }

  private actualizarCarga(estado: EstadoMundo): void {
    const preparando = estado.jugador.preparando;
    if (this.cargaActual && this.cargaActual.id !== preparando?.hechizo) {
      if (this.cargaActual.voz) this.detener(this.cargaActual.voz, 0.027);
      this.cargaActual = undefined;
    }
    if (!preparando || this.cargaActual) return;
    if (preparando.hechizo === 'rayo-de-tormenta' || preparando.hechizo === 'lanza-solar') {
      this.cargaActual = { id: preparando.hechizo, voz: this.solicitar(carga(preparando.hechizo, preparando.total)) };
    }
  }

  private actualizarEgida(estado: EstadoMundo, eventos: Evento[]): void {
    const egida = estado.jugador.escudo;
    // La Égida partida pierde PE sin emitir «bloqueado» si deja pasar parte del golpe.
    if (egida && this.escudo?.id === egida.hechizo && egida.pe < this.escudo.pe
      && !eventos.some(e => e.tipo === 'bloqueado' && e.por === egida.hechizo)) {
      this.solicitar({ clave: 'egida', grupo: 'egida', canal: 'efectos', prioridad: 7, intervalo: 0.11, nivel: 0.62 });
    }
    this.escudo = egida ? { id: egida.hechizo, pe: egida.pe } : undefined;
  }

  private actualizarAmbiente(estado: EstadoMundo, oyente: Oyente): void {
    const ambiente = ambientes(estado).map(a => ({ ...a, distancia: distancia(a.pos ?? oyente.pos, oyente.pos) }));
    const objetivos = ambiente.filter(a => a.distancia < 45).sort((a, b) => a.distancia - b.distancia).slice(0, MAX_BUCLES - 1);
    objetivos.unshift({ id: 'publico', tipo: 'publico', nivel: 0.083 + this.publico * 0.145, distancia: 0, pos: undefined });
    const vivos = new Set(objetivos.map(a => a.id));
    for (const [id, voz] of this.bucles) {
      if (vivos.has(id)) continue;
      this.bucles.delete(id);
      this.detener(voz, 0.085);
    }
    for (const a of objetivos) {
      const previo = this.bucles.get(a.id);
      if (previo) {
        const [ganancia, paneo] = this.posicion(a.nivel, a.pos, oyente, 12);
        const ahora = this.grafo!.contexto.currentTime;
        suavizar(previo.ganancia.gain, ganancia, ahora, 0.071);
        if (previo.paneo) suavizar(previo.paneo.pan, paneo, ahora, 0.046);
        continue;
      }
      const voz = this.solicitar({
        clave: `bucle:${a.tipo}`, grupo: a.id, canal: 'ambiente', prioridad: 1,
        intervalo: 0, nivel: a.nivel, pos: a.pos, alcance: 12,
      }, oyente, true);
      if (voz) this.bucles.set(a.id, voz);
    }
  }

  private posicion(nivel: number, pos?: Vec3, oyente?: Oyente, alcance = 10): [number, number] {
    if (!pos || !oyente) return [nivel, 0];
    const d = distancia(pos, oyente.pos);
    const x = pos.x - oyente.pos.x;
    const z = pos.z - oyente.pos.z;
    const lado = -x * Math.cos(oyente.yaw) + z * Math.sin(oyente.yaw);
    return [nivel / (1 + (d / alcance) ** 1.6), 0.84 * lado / Math.max(2, d)];
  }

  private solicitar(p: Peticion, oyente?: Oyente, bucle = false): Voz | undefined {
    const g = this.grafo;
    if (!g || g.contexto.state !== 'running') return undefined;
    const ahora = g.contexto.currentTime;
    if (ahora - (this.ultimos.get(p.grupo) ?? -Infinity) < p.intervalo) return undefined;
    const [nivelEspacial, pan] = this.posicion(p.nivel, p.pos, oyente, p.alcance);
    const nivel = p.avisoJefe ? Math.max(1.03, nivelEspacial) : nivelEspacial;
    if (nivel < 0.011) return undefined;
    if (p.rival && [...this.voces].filter(v => v.rival).length >= MAX_RIVALES) return undefined;
    const reservadas = Math.max(0, this.jefesActivos - this.avisosJefe.size);
    const limite = p.avisoJefe ? MAX_VOCES : p.prioridad >= 6 ? MAX_VOCES - reservadas : MAX_ORDINARIAS;
    if (this.voces.size >= limite) {
      if (p.avisoJefe && ![...this.voces].some(v => v.deteniendose)) {
        const victima = [...this.voces].filter(v => !v.avisoJefe).sort((a, b) => a.prioridad - b.prioridad)[0];
        if (victima) this.detener(victima, 0.008);
      }
      if (this.voces.size >= MAX_VOCES && p.prioridad >= 9 && !p.avisoJefe) this.cederVoz(p, oyente);
      return undefined;
    }
    const buffer = this.buffer(p.clave) ?? (p.clave.startsWith('lanzar:') ? this.buffer(`base:${elementoDe(p.clave.slice(7))}`) : undefined);
    if (!buffer) return undefined;
    const fuente = g.contexto.createBufferSource();
    const ganancia = g.contexto.createGain();
    const paneo = typeof g.contexto.createStereoPanner === 'function' ? g.contexto.createStereoPanner() : undefined;
    const voz: Voz = { fuente, ganancia, paneo, canal: p.canal, prioridad: p.prioridad,
      deteniendose: false, rival: p.rival, avisoJefe: p.avisoJefe };
    fuente.buffer = buffer;
    fuente.loop = bucle;
    fuente.playbackRate.value = p.ritmo ?? 1 + (this.aleatorio() - 0.5) * (bucle ? 0.034 : 0.068);
    ganancia.gain.value = bucle ? 0 : nivel;
    if (bucle) ganancia.gain.setTargetAtTime(nivel, ahora, 0.06);
    if (paneo) {
      paneo.pan.value = pan;
      fuente.connect(paneo);
      paneo.connect(ganancia);
    } else {
      fuente.connect(ganancia);
    }
    ganancia.connect(p.avisoJefe ? g.avisos : g.buses[p.canal]);
    const liberar = () => {
      this.voces.delete(voz);
      try {
        fuente.disconnect();
        paneo?.disconnect();
        ganancia.disconnect();
      } catch { /* Algunos dispositivos se cierran antes de que llegue el evento. */ }
      for (const [id, activa] of this.bucles) if (activa === voz) this.bucles.delete(id);
      for (const [id, activo] of this.buclesJefe) if (activo.voz === voz) this.buclesJefe.delete(id);
      if (voz.avisoJefe) this.ajustarMezcla();
      try { voz.relevo?.(); } catch { /* El dispositivo puede haberse perdido durante el fundido. */ }
    };
    fuente.onended = liberar;
    try { fuente.start(ahora, bucle ? this.aleatorio() * buffer.duration : Math.max(0, p.inicio ?? 0)); }
    catch {
      liberar();
      return undefined;
    }
    this.voces.add(voz);
    if (p.intervalo > 0) this.ultimos.set(p.grupo, ahora);
    return voz;
  }

  private cederVoz(p: Peticion, oyente?: Oyente): void {
    let victima: Voz | undefined;
    for (const voz of this.voces) {
      if (voz.relevo || voz.prioridad >= p.prioridad) continue;
      if (!victima || voz.prioridad < victima.prioridad) victima = voz;
    }
    if (!victima) return;
    const partida = this.generacionPartida;
    victima.relevo = () => {
      if (partida === this.generacionPartida) this.solicitar(p, oyente);
    };
    this.detener(victima, 0.008);
  }

  private detener(voz: Voz, fundido: number): void {
    if (voz.deteniendose || !this.grafo) return;
    voz.deteniendose = true;
    const ahora = this.grafo.contexto.currentTime;
    suavizar(voz.ganancia.gain, 0, ahora, fundido / 6);
    try { voz.fuente.stop(ahora + fundido); } catch { /* Puede haber acabado entre fotogramas. */ }
  }
}
