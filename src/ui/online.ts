// El modo Online: tu equipo, la sala, el combate y el resultado. Pinta lo que diga `cliente.estado`.
import type { Hechizo } from '../contratos';
import type { Cliente, EstadoRed, Participante, Plazas, Situacion } from '../red/tipos';
import { alCambiarDispositivo, dispositivo } from '../entrada/dispositivo';
import { etiqueta } from '../entrada/nombres';
import { LARGO_CODIGO, LETRAS_CODIGO } from '../red/protocolo';
import { limpiarCodigo, PARAMETRO, textoDeError } from './invitacion';
import { callar, llamar } from './llamada';
import { soltarEscenario, tomarEscenario, type Duelo } from '../render/escenario';
import { guardarNombre, limpiarNombre, nombreGuardado, NOMBRE_MAX } from '../red/nombre';
import { h, marcado } from './dom';
import { cargar, CLAVE_ONLINE, guardar } from './equipo';
import { vigilarEscenario } from './escenaViva';
import { marcaRival } from './placa';
import { mirarComo } from './hudEnemigos';
import { escenario as coliseoDibujado } from './menuArte';
import { jugarDuelo, type FabricasPartida } from './partida';
import { preparacion } from './preparacion';
import { apura, crearSala, franjaDeSala, sinRival, type Sala } from './sala';
import { crearCuenta, sonido } from './sonido';
import './online.css';

type De<E extends Situacion['en']> = Extract<Situacion, { en: E }>;

export interface DependenciasOnline extends FabricasPartida {
  hechizos: Hechizo[];
}

/** La segunda ronda ganada ya decide el combate: el cartel lo dice. */
export function resultadoDeRonda(magos: Pick<Participante, 'nombre' | 'puntos'>[], ganador: number | 'empate', yo: number): string {
  if (ganador === 'empate') return 'Empate';
  const que = magos[ganador].puntos >= 2 ? 'Combate' : 'Ronda';
  return ganador === yo ? `${que} ganad${que === 'Ronda' ? 'a' : 'o'}` : `${que} para ${magos[ganador].nombre}`;
}

type Mago = Pick<Participante, 'equipo' | 'yo'>;

/** Por qué un enlace ya no sirve, como título de la pantalla. */
const SIN_SITIO: Record<string, string> = { 'codigo-no-valido': 'Esa sala ya no existe', 'sala-llena': 'La sala ya está llena' };

const reloj = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** `invitado`: el código con el que se abrió la página; se va derecho a poner el nombre y jugar. */
export function modoOnline(raiz: HTMLElement, deps: DependenciasOnline, cliente: Cliente, alMenu: () => void, invitado: string | null = null): () => void {
  const equipo = cargar(deps.hechizos, CLAVE_ONLINE);
  let quitarPreparacion: (() => void) | null = null;
  let quitarDuelo: (() => void) | null = null;
  let plazas: Plazas = 2;
  // Con uno puesto de entrada, quien juega con mando no necesita escribir.
  let nombre = nombreGuardado() || `Mago ${10 + Math.floor(Math.random() * 90)}`;
  let codigo = invitado ?? '';
  let invitacion = invitado !== null;
  /** La pregunta de «¿seguro que sales?» que está a la vista. */
  let preguntando: string | null = null;
  /** Quiénes había en la presentación, para contar que se empieza sin alguien. */
  let presentes: string[] = [];
  let sin = '';
  let antes: Situacion['en'] = 'desconectado';
  /** La sala dura mientras se está en ella, combates incluidos: así recuerda puestos y el resultado ya visto. */
  let laSala: Sala | null = null;
  const franja = h('p', { class: 'franja', role: 'status' });
  /** Quien llega por un enlace con nombre ya puesto entra sin preguntar, una vez. */
  let probado = false;
  /** Para contar en la franja que el anfitrión ahora eres tú. */
  let eraAnfitrion = false;
  /** Fallo del propio formulario, antes de llegar a la red. */
  let falta = '';
  /** Lo pintado: solo se rehace al cambiar, para no quitar el foco ni lo que se está escribiendo. */
  let pintado = '';

  const capa = h('div', { class: 'capa online' });
  const fondo = marcado(coliseoDibujado(), 'decorado');
  const marcador = h('div', { class: 'duelo-online' });
  const pantalla = h('div', { class: 'pantalla-online' }, fondo, capa);

  const salir = () => alMenu();
  /** La invitación se gasta al usarla: recargar o volver del menú no la repite. */
  function gastarInvitacion(): void {
    invitacion = false;
    const url = new URL(location.href);
    if (!url.searchParams.has(PARAMETRO)) return;
    url.searchParams.delete(PARAMETRO);
    history.replaceState(null, '', url);
  }

  // La arena 3D de la presentación y del resultado, detrás de la sala. Sin gráficos queda el coliseo dibujado.
  let escena: ReturnType<typeof tomarEscenario> | null = null;
  let soltarEscena: (() => void) | null = null;
  /** `cual` a null: tu mago solo, esperando en la sala. */
  let enEscena: { equipo: Participante['equipo']; cual: Duelo | null } | null = null;
  let vestida: ReturnType<typeof tomarEscenario> | null = null;

  function colocarEscena(): void {
    const zona = capa.querySelector('.hueco-duelo')?.getBoundingClientRect();
    if (!escena || !enEscena || !zona?.height) return;
    const base = pantalla.getBoundingClientRect();
    escena.redimensionar(base.width, base.height);
    if (vestida !== escena) escena.mostrar(enEscena.equipo);
    vestida = escena;
    const hueco = { x: zona.left - base.left, y: zona.top - base.top, ancho: zona.width, alto: zona.height };
    escena.duelo(enEscena.cual, hueco);
    if (!enEscena.cual) escena.encuadrar('cuerpo', hueco);
  }

  function escenificar(magos: Mago[], momento: Duelo['momento'], ganador?: number | 'empate'): void {
    const yo = magos.find((m) => m.yo);
    if (!yo) return;
    const otros = magos.filter((m) => !m.yo);
    const gana = ganador === undefined ? undefined : ganador === 'empate' ? ganador
      : magos[ganador].yo ? 'propio' : otros.indexOf(magos[ganador]);
    enArena(yo.equipo, { rivales: otros.map((m) => m.equipo), momento, gana });
  }

  function enArena(propio: Participante['equipo'], cual: Duelo | null): void {
    enEscena = { equipo: propio, cual };
    soltarEscena ??= vigilarEscenario(tomarEscenario, (nueva, seVe) => {
      escena = nueva;
      if (nueva && seVe) {
        nueva.lienzo.classList.add('arena-duelo');
        fondo.after(nueva.lienzo);
        colocarEscena();
      } else nueva?.lienzo.remove();
    });
    colocarEscena();
  }

  function quitarEscena(): void {
    if (!soltarEscena) return;
    escena?.duelo(null);
    soltarEscena();
    soltarEscenario(); // no se guarda: su memoria es del combate
    soltarEscena = escena = enEscena = vestida = null;
  }
  /** Suelta el escenario sin destruirlo: lo van a usar los selectores. */
  function dejarEscena(): void {
    if (!soltarEscena) return;
    escena?.duelo(null);
    escena?.lienzo.classList.remove('arena-duelo');
    soltarEscena();
    soltarEscena = escena = enEscena = vestida = null;
  }

  function escenaDeSala(s: De<'esperando'>): void {
    if (!laSala) return;
    const r = laSala.resultado();
    if (r) return escenificar(r.magos, 'final', r.ganador);
    // Sin rival queda un solo sello apagado: el de quien se ha ido.
    const plazas = sinRival(s) ? 2 : s.plazas;
    const puestos = laSala.puestos().slice(0, plazas);
    enArena(equipo, {
      momento: 'sala', plazas,
      rivales: puestos.slice(1).map((m) => m?.equipo ?? null),
      listos: puestos.map((m) => Boolean(m?.listo)),
      ausentes: puestos.map((m) => Boolean(m?.ausente)),
    });
  }

  /** Las placas siguen a sus sellos fotograma a fotograma: la fila se desliza al cambiar las plazas. */
  let siguiendo = 0;
  let medida = '';
  function seguirSellos(): void {
    siguiendo = requestAnimationFrame(seguirSellos);
    if (!laSala) return;
    const zona = laSala.hueco.getBoundingClientRect();
    const base = pantalla.getBoundingClientRect();
    const ahora = `${zona.left},${zona.top},${zona.width},${zona.height}`;
    if (ahora !== medida) {
      medida = ahora;
      colocarEscena();
    }
    laSala.situar((i) => {
      if (enEscena?.cual?.momento !== 'sala' || !escena?.lienzo.isConnected) return null;
      const p = escena.anclaDuelo(i === 0 ? 'propio' : i - 1, 'suelo');
      return p && { x: p.x + base.left - zona.left, y: p.y + base.top - zona.top };
    });
  }
  function dejarDeSeguir(): void {
    cancelAnimationFrame(siguiendo);
    siguiendo = 0;
    medida = '';
  }

  const alRedimensionar = () => colocarEscena();
  addEventListener('resize', alRedimensionar);

  /**
   * El combate se monta ya en la presentación, debajo de la sala: al acabar manda «listo» él solo. Antes se
   * deja pintar la espera, porque montar bloquea la página un momento.
   */
  let montando = 0;
  function montarDuelo(): void {
    if (quitarDuelo || montando) return;
    montando = requestAnimationFrame(() => {
      montando = requestAnimationFrame(() => {
        montando = 0;
        quitarDuelo = jugarDuelo(raiz, cliente, deps.hechizos, deps, { encima: marcador });
        pintar(cliente.estado);
      });
    });
  }

  /** Uno de los cuatro selectores, desde la sala. Los demás ven «cambiando…» y quita el Listo. */
  function preparar(pasoInicial: number): void {
    const s = cliente.estado.situacion;
    eraAnfitrion = s.en === 'esperando' && s.miembros.some((m) => m.yo && m.anfitrion);
    cliente.editar(true);
    dejarDeSeguir();
    dejarEscena();
    pantalla.remove();
    quitarPreparacion = preparacion(raiz, {
      equipo,
      hechizos: deps.hechizos,
      guardar: () => guardar(equipo, CLAVE_ONLINE),
      alMenu: salir,
      pasoInicial,
      sala: { franja },
      entrar: () => {
        cerrarPreparacion();
        cliente.editar(false, equipo);
        pintar(cliente.estado);
      },
    });
    pintar(cliente.estado);
  }

  function cerrarPreparacion(): void {
    quitarPreparacion?.();
    quitarPreparacion = null;
    raiz.prepend(pantalla);
    pintado = '';
  }

  /** Comprueba el nombre antes de pedir nada. */
  function conNombre(hacer: (limpio: string) => void): void {
    const limpio = limpiarNombre(nombre);
    if (!limpio) {
      falta = `Escribe un nombre de 3 a ${NOMBRE_MAX} letras o números.`;
      pintar(cliente.estado);
      capa.querySelector<HTMLInputElement>('input[name=nombre]')?.focus();
      return;
    }
    falta = '';
    nombre = limpio;
    guardarNombre(limpio);
    hacer(limpio);
  }

  const boton = (texto: string, accion: () => void, extra: Record<string, unknown> = {}) =>
    h('button', { type: 'button', onclick: accion, ...extra }, texto);
  const volver = (texto: string, accion: () => void) => boton(texto, accion, { 'data-volver': true });
  // El título hace de paso: al cambiar de pantalla, el foco del mando empieza en su sitio.
  const marco = (titulo: string, ...hijos: (Node | string | null)[]) =>
    h('div', { class: 'marco panel', role: 'group', 'aria-label': titulo }, h('h2', { 'aria-current': 'step' }, titulo), ...hijos);
  /** Un botón que antes de actuar pregunta: salir de aquí es perder el sitio. */
  function salida(texto: string, pregunta: string, si: string, hacer: () => void): Node {
    const repintar = (valor: string | null) => { preguntando = valor; pintado = ''; pintar(cliente.estado); };
    if (preguntando !== texto) return volver(texto, () => { repintar(texto); capa.querySelector<HTMLElement>('.seguro button')?.focus(); });
    return h('div', { class: 'seguro', role: 'group', 'aria-label': pregunta },
      h('p', {}, pregunta),
      h('div', { class: 'fila' },
        boton('Me quedo', () => repintar(null), { class: 'principal', 'data-volver': true }),
        boton(si, () => { preguntando = null; hacer(); })));
  }
  const nombreDe = (m: { nombre: string; yo: boolean }) => `${m.nombre}${m.yo ? ' (tú)' : ''}`;
  const aviso = (texto: string) => h('p', { class: 'fallo', role: 'alert' }, texto);

  const campoNombre = (alPulsar?: () => void) => {
    const campo = h('input', {
      type: 'text', name: 'nombre', maxlength: NOMBRE_MAX, value: nombre, autocomplete: 'off', spellcheck: 'false',
      oninput: () => { nombre = campo.value; },
      onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') alPulsar?.(); },
    });
    return h('label', {}, h('span', {}, 'Tu nombre'), campo);
  };
  const unirseA = (cod: string) => conNombre((n) => cliente.unirse(cod, n, equipo));
  const crear = () => conNombre((n) => cliente.crearSala(n, equipo));
  const rapida = () => conNombre((n) => cliente.partidaRapida(n, equipo, plazas));
  /** Olvida el enlace y el aviso, y vuelve a la Entrada. */
  function aLaEntrada(): void {
    gastarInvitacion();
    codigo = '';
    cliente.descartarError();
    pintado = '';
    pintar(cliente.estado);
  }

  function entrada(): Node {
    const campoCodigo = h('input', {
      type: 'text', name: 'codigo', value: codigo, autocomplete: 'off', spellcheck: 'false',
      oninput: () => { codigo = campoCodigo.value = limpiarCodigo(campoCodigo.value); },
      onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') unirse(); },
    });
    const unirse = () => {
      if (codigo.length !== LARGO_CODIGO) {
        falta = 'El código tiene 5 letras.';
        return pintar(cliente.estado);
      }
      unirseA(codigo);
    };
    const poner = (texto: string) => { codigo = campoCodigo.value = limpiarCodigo(texto); };
    const teclas = dispositivo() === 'mando'
      ? h('div', { class: 'teclas-codigo', role: 'group', 'aria-label': 'Letras del código' },
        ...[...LETRAS_CODIGO].map((letra) => boton(letra, () => poner(codigo + letra))),
        boton('Borrar', () => poner(codigo.slice(0, -1)), { class: 'borrar' }))
      : null;
    return marco('Online',
      campoNombre(),
      boton('Crear sala', crear, { class: 'principal' }),
      h('div', { class: 'fila unirse' },
        h('label', {}, h('span', {}, 'Código'), campoCodigo),
        boton('Unirse', unirse)),
      teclas,
      h('div', { class: 'rapida-entrada' },
        boton('Partida rápida', rapida),
        h('div', { class: 'plazas', role: 'group', 'aria-label': 'Cuántos magos en la partida rápida' },
          ...([2, 3, 4] as const).map((n) => boton(String(n), () => { plazas = n; pintado = ''; pintar(cliente.estado); }, { 'aria-pressed': String(plazas === n) })),
          h('span', {}, 'magos'))),
      volver('Menú', salir));
  }

  /** Quien llega por un enlace sin nombre puesto: solo el nombre. */
  function invitado_(): Node {
    const jugar = () => unirseA(codigo);
    return marco('Te han invitado',
      h('p', {}, 'Sala ', h('output', { class: 'codigo' }, codigo)),
      campoNombre(jugar),
      boton('Entrar ▶', jugar, { class: 'principal' }),
      volver('No, gracias', aLaEntrada));
  }

  /** El enlace ya no lleva a ningún sitio: se dice y se ofrece qué hacer, sin quedarse en la invitación. */
  function invitacionMuerta(titulo: string): Node {
    const seguir = (hacer: () => void) => () => { gastarInvitacion(); codigo = ''; hacer(); };
    return marco(titulo,
      campoNombre(),
      boton('Crear sala', seguir(crear), { class: 'principal' }),
      boton('Partida rápida', seguir(rapida)),
      volver('Menú', () => { gastarInvitacion(); salir(); }));
  }

  /** Están jugando: se prueba otra vez con el mismo código puesto. */
  function enCombate_(): Node {
    return marco('Están en pleno combate',
      h('p', {}, 'Prueba en un momento. Sala ', h('output', { class: 'codigo' }, codigo)),
      boton('Volver a probar', () => unirseA(codigo), { class: 'principal' }),
      volver('Volver', aLaEntrada));
  }

  function buscando(s: De<'buscando'>): Node {
    return marco('Buscando rival',
      h('p', { role: 'status' }, `Sois ${s.hay} de ${s.plazas}.`),
      s.oferta
        ? h('p', {}, s.oferta.aceptada ? 'Esperando a que los demás acepten…' : `Podéis empezar ya ${s.oferta.con} magos.`)
        : null,
      s.oferta && !s.oferta.aceptada ? boton(`Jugar ${s.oferta.con}`, () => cliente.empezar(), { class: 'principal' }) : null,
      volver('Cancelar', () => cliente.cancelar()));
  }

  /** Mientras los demás cargan: quién está ya. La rueda se mueve aunque el montaje bloquee la página. */
  function preparando(magos: Participante[], plazo: number | null = null, sinEllos = false): Node {
    const faltan = magos.filter((m) => !m.yo && (!m.montado || m.ausente !== null)).map((m) => m.nombre).join(' y ');
    return marco('Preparando el combate',
      h('span', { class: 'rueda-espera', 'aria-hidden': 'true' }),
      sin ? h('p', { class: 'cambio-arena', role: 'status' }, sin) : null,
      faltan ? h('p', { role: 'status' }, `Esperando a ${faltan}…`) : null,
      faltan && plazo !== null ? h('p', { class: 'nota' }, `Si no llega en ${plazo} s, se vuelve a la sala sin ganador.`) : null,
      h('ul', { class: 'huecos' }, ...magos.map((m) =>
        h('li', { class: m.montado ? 'lleno' : '' }, `${nombreDe(m)} · ${m.ausente !== null ? `sin conexión, ${m.ausente} s` : m.montado ? 'listo ✓' : 'Esperando…'}`))),
      sinEllos ? boton(`Empezar sin ${faltan}`, () => cliente.empezar(), { class: 'principal' }) : null,
      sinEllos ? h('p', { class: 'nota' }, 'La arena se ajusta a los que quedéis.') : null,
      salida('Menú', 'Si sales ahora, abandonas el combate.', 'Abandonar', salir));
  }

  /** Alguien sin conexión antes de empezar: se dice cuánto se le espera, y hay salida. */
  const caidos = (magos: Participante[]) => {
    const faltan = magos.filter((m) => m.ausente !== null);
    return faltan.length
      ? [h('p', { class: 'fallo', role: 'alert' }, faltan.map((m) => `Esperando a ${m.nombre}… ${m.ausente} s`).join(' · '))]
      : [];
  };

  /** Cara a cara en la arena: el título arriba, los nombres en el orden de la escena y la cuenta. */
  function presentacion(s: De<'presentacion'>): Node {
    let marca = 0;
    const orden = [...s.magos.filter((m) => m.yo), ...s.magos.filter((m) => !m.yo)];
    return h('div', { class: 'frente' },
      h('h2', { 'aria-current': 'step' }, s.magos.length > 2 ? 'Rivales encontrados' : 'Rival encontrado'),
      h('div', { class: 'hueco-duelo' }),
      h('ul', { class: 'nombres' }, ...orden.map((m) => h('li', {}, m.yo ? null : marcaRival(marca++), nombreDe(m)))),
      ...caidos(s.magos),
      h('p', { class: 'cuenta', role: 'status' }, String(s.quedan)),
      salida('Salir', 'Si sales ahora, abandonas el combate.', 'Abandonar', salir));
  }

  /** La ventana a un lado; en el otro, la arena. */
  const alLado = (ventana: Node) => h('div', { class: 'resultado' }, h('div', { class: 'hueco-duelo' }), ventana);

  function vista(estado: EstadoRed, s: Exclude<Situacion, { en: 'esperando' }>): Node {
    switch (s.en) {
      case 'desconectado':
        if (estado.error?.codigo === 'otra-pestana') {
          return alLado(marco('Abierta en otra pestaña',
            boton('Seguir aquí', () => cliente.conectar(), { class: 'principal' }),
            volver('Menú', salir)));
        }
        return alLado(marco('Sin conexión',
          // Con otra versión, reintentar no arregla nada: hay que recargar.
          estado.error?.codigo === 'version'
            ? boton('Recargar la página', () => location.reload(), { class: 'principal' })
            : boton('Reintentar', () => cliente.conectar(), { class: 'principal' }),
          volver('Menú', salir)));
      case 'conectando': return alLado(marco('Conectando…', volver('Menú', salir)));
      case 'sala': {
        if (estado.error?.codigo === 'sala-en-combate') return alLado(enCombate_());
        if (!invitacion) return alLado(entrada());
        const muerta = SIN_SITIO[estado.error?.codigo ?? ''];
        if (muerta) return alLado(invitacionMuerta(muerta));
        return alLado(nombreGuardado() && !estado.error
          ? marco('Entrando en la sala…', volver('Cancelar', aLaEntrada))
          : invitado_());
      }
      case 'buscando': return alLado(buscando(s));
      case 'presentacion': return s.cargando ? preparando(s.magos, s.plazo, s.puedoEmpezarSin) : presentacion(s);
      // Al volver a un combate tras recargar, mientras se monta.
      case 'duelo': return preparando(s.magos);
    }
  }

  function pintarSala(estado: EstadoRed, s: De<'esperando'>): void {
    laSala ??= crearSala({
      equipo,
      acceso: () => cliente.estado.acceso,
      listo: (si) => cliente.estarListo(si, si ? equipo : undefined),
      empezar: () => cliente.empezar(),
      plazas: (n) => cliente.cambiarPlazas(n),
      editar: preparar,
      salir: () => cliente.cancelar(),
      buscarOtro: (n) => {
        cliente.dejarSala();
        cliente.partidaRapida(limpiarNombre(nombre) ?? nombre, equipo, n);
      },
      alResultado: () => { if (cliente.estado.situacion.en === 'esperando') pintar(cliente.estado); },
    });
    const entra = capa.firstChild !== laSala.raiz;
    if (entra) {
      capa.replaceChildren(laSala.raiz);
      pintado = '';
    }
    laSala.pintar(s, falta || (!estado.error || estado.error.codigo === 'otra-pestana' ? '' : textoDeError(estado.error, location.href)));
    pantalla.classList.add('con-escena');
    escenaDeSala(s);
    if (!siguiendo) seguirSellos();
  }

  /** Se conserva entre repintados: cambia cada segundo lo demás, no él. */
  const otro = h('button', { type: 'button', class: 'mirar-otro', onclick: () => cliente.mirarSiguiente() });

  /** Le dice al HUD a quién se mira. Su número de rival es el que falta entre los de los demás. */
  function contarMirada(s: De<'duelo'>): void {
    const yo = s.magos.find((m) => m.yo);
    if (s.mirando === null || !yo) return mirarComo(null);
    const ids = new Set(s.magos.map((m) => m.id));
    const lado = s.magos.map((_, i) => `rival-${i}`).find((id) => !ids.has(id)) ?? 'jugador';
    mirarComo({ yo: yo.id, visto: { id: lado, nombre: s.magos[s.mirando].nombre } });
  }

  /** Lo que va sobre el combate: cartel de ronda, resultado, reloj y avisos de conexión. */
  function sobreElDuelo(s: De<'duelo'>): void {
    const yo = s.magos.findIndex((m) => m.yo);
    const { ronda } = s;
    const ausentes = s.magos.filter((m) => m.ausente !== null);
    const cartel = ronda.fase === 'cartel' ? [`Ronda ${s.numero}`, String(ronda.quedan)]
      : ronda.fase === 'resultado' ? [resultadoDeRonda(s.magos, ronda.ganador, yo), ''] : null;
    const avisos = s.reconectando ? ['Se ha cortado tu conexión. Reconectando…']
      : ausentes.map((m) => `Esperando a ${m.nombre}… ${m.ausente} s`);
    const mirando = s.mirando !== null && s.magos.filter((m) => !m.caido && !m.fuera).length > 1;
    if (mirando) otro.replaceChildren('Mirar a otro ▶ ', h('kbd', {}, etiqueta('saltar')));
    marcador.replaceChildren(
      ...(mirando ? [otro] : []),
      ...(ronda.fase === 'jugando' ? [h('p', { class: 'reloj' }, `Ronda ${s.numero} · ${reloj(ronda.quedan)}`)] : []),
      ...(cartel ? [h('div', { class: 'cartel-ronda', role: 'status' }, h('h2', {}, cartel[0]), cartel[1] ? h('p', {}, cartel[1]) : null)] : []),
      ...(avisos.length ? [h('div', { class: 'aviso-red', role: 'alert' }, ...avisos.map((a) => h('p', {}, a)))] : []));
  }

  const cuenta = crearCuenta();

  function pintar(estado: EstadoRed): void {
    const toca = cuenta(estado.situacion);
    if (toca) sonido.interfaz(toca);
    // Eligiendo equipo no se pinta nada debajo; si el combate arranca, manda el combate.
    const s = estado.situacion;
    if (s.en !== antes) {
      if (s.en === 'presentacion' && (antes === 'esperando' || antes === 'buscando')) llamar();
      else if (s.en !== 'presentacion') callar();
      // Ya dentro de una sala, la invitación está gastada.
      if (s.en === 'esperando' || s.en === 'presentacion') gastarInvitacion();
      preguntando = null;
      antes = s.en;
    }
    if (quitarPreparacion) {
      if (s.en === 'esperando') {
        const texto = franjaDeSala(s, eraAnfitrion);
        if (franja.textContent !== texto) franja.textContent = texto;
        franja.classList.toggle('apura', apura(s.quedan));
        laSala?.pintar(s, '');
        return;
      }
      // Ya no hay sala de la que venir (o empieza el combate): se cierra para contarlo.
      cerrarPreparacion();
    }
    if (s.en !== 'esperando') dejarDeSeguir();
    if (s.en === 'sala' || s.en === 'desconectado') {
      laSala?.destruir();
      laSala = null;
    }
    if (s.en === 'presentacion') {
      const ahora = s.magos.map((m) => m.nombre);
      const faltan = presentes.filter((n) => !ahora.includes(n));
      if (faltan.length) sin = `Empezáis sin ${faltan.join(' y ')}: se está montando la arena para ${ahora.length}.`;
      presentes = ahora;
    } else {
      presentes = [];
      sin = '';
    }
    const enCombate = s.en === 'presentacion' || s.en === 'duelo';
    if (enCombate) montarDuelo();
    else {
      cancelAnimationFrame(montando);
      montando = 0;
      quitarDuelo?.();
      quitarDuelo = null;
    }
    // La pantalla tapa el combate hasta que empieza la primera ronda.
    pantalla.classList.toggle('tapando', enCombate);
    if (s.en !== 'duelo') mirarComo(null);
    if (s.en === 'duelo') {
      contarMirada(s);
      sobreElDuelo(s);
      if (quitarDuelo) {
        quitarEscena();
        pantalla.remove();
        pintado = '';
        return;
      }
    } else marcador.replaceChildren();
    if (!pantalla.isConnected) raiz.prepend(pantalla);
    if (s.en === 'esperando') return pintarSala(estado, s);
    if (s.en === 'sala' && invitacion && !probado && !estado.error && nombreGuardado()) {
      probado = true;
      unirseA(codigo);
      if (cliente.estado !== estado) return;
    }
    const clave = JSON.stringify([s, estado.error?.codigo, falta, plazas, dispositivo(), preguntando, invitacion]);
    if (clave === pintado) return;
    pintado = clave;
    const activo = document.activeElement as HTMLInputElement | null;
    const campo = activo && capa.contains(activo) ? activo.name : '';
    const nueva = vista(estado, s) as HTMLElement;
    // El título de esa pantalla ya lo dice.
    const dicho = estado.error?.codigo === 'otra-pestana' || estado.error?.codigo === 'sala-en-combate'
      || (invitacion && SIN_SITIO[estado.error?.codigo ?? '']);
    const fallo = falta || (dicho || !estado.error ? '' : textoDeError(estado.error, location.href));
    if (fallo) nueva.querySelector('h2')?.after(aviso(fallo));
    capa.replaceChildren(nueva);
    if (campo) capa.querySelector<HTMLInputElement>(`input[name=${campo}]`)?.focus();
    // Mientras se monta el combate no se toca el 3D; en el resto, siempre hay alguien en la arena.
    const cargando = s.en === 'duelo' || (s.en === 'presentacion' && s.cargando);
    pantalla.classList.toggle('con-escena', !cargando);
    if (cargando) quitarEscena();
    else if (s.en === 'presentacion') escenificar(s.magos, 'presentacion');
    else {
      vestida = null; // puede venir de cambiar de equipo
      enArena(equipo, null);
    }
  }

  const darDeBaja = cliente.suscribir(pintar);
  const darDeBajaMando = alCambiarDispositivo(() => { if (!quitarPreparacion) pintar(cliente.estado); });
  raiz.prepend(pantalla);
  cliente.conectar();
  pintar(cliente.estado);

  return () => {
    darDeBaja();
    darDeBajaMando();
    callar();
    removeEventListener('resize', alRedimensionar);
    cancelAnimationFrame(montando);
    dejarDeSeguir();
    laSala?.destruir();
    quitarEscena();
    quitarDuelo?.();
    quitarPreparacion?.();
    pantalla.remove();
    cliente.salir();
  };
}
