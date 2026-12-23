import type { Arena, Plazas } from './datos/arena';
// Contrato compartido. Copia literal de docs/plan/CONTRATOS.md: los cambios los decide el Jefe.
export interface Vec3 { x: number; y: number; z: number }
export type Elemento = 'fuego' | 'agua' | 'aire' | 'tierra';
/** Los básicos son 'neutro'; prendas y modificadores siguen con `Elemento`. */
export type ElementoHechizo = Elemento | 'neutro';
export type Categoria = 'defensiva' | 'ofensiva' | 'movimiento';
export type Ranura = 'sombrero' | 'ropaje' | 'botas';
export type PersonajeId = 'castano' | 'pelirroja' | 'rizado' | 'canoso';
export type HechizoId = string;
export type EjeBaculo = 'velocidad' | 'dano' | 'precision' | 'recarga' | 'estructura';

export type Estadistica =
  | 'velocidadProyectil' | 'dano' | 'dispersion' | 'recarga' | 'estructura'
  | 'preparacion' | 'desplazamiento' | 'alcance' | 'elevacion' | 'duracionEstado';

export interface Personaje { id: PersonajeId; nombre: string; descripcion: string }

/** Se aplica solo si coinciden todos los filtros presentes. */
export interface Modificador {
  estadistica: Estadistica;
  porcentaje: number;
  elemento?: Elemento;
  categoria?: Categoria;
  hechizo?: HechizoId;
}

export interface Prenda {
  id: string; nombre: string; ranura: Ranura;
  elemento: Elemento | null;            // null = pieza lisa
  modificadores: Modificador[];         // bonificaciones y penalizaciones
  textoBonificacion: string; textoPenalizacion: string;
}

export interface Baculo {
  id: string; nombre: string; descripcion: string;
  ejes: Record<EjeBaculo, 1 | 2 | 3 | 4 | 5>;
}

/** Un campo ausente significa que el hechizo no usa esa estadística. */
export interface StatsHechizo {
  recarga: number;
  dano?: number;               // por impacto o pulso
  velocidadProyectil?: number;
  dispersion?: number;         // ángulo total en radianes; en lluvia-de-ascuas, radio en metros
  estructura?: number;         // PE iniciales
  preparacion?: number;        // carga o aviso
  desplazamiento?: number;     // metros horizontales del propio mago
  alcance?: number;
  elevacion?: number;
  duracionEstado?: number;
}

export interface Hechizo {
  id: HechizoId; nombre: string; elemento: ElementoHechizo; categoria: Categoria;
  descripcion: string; contrarrestes: string;
  base: StatsHechizo;
  /** Cifras que el equipo no modifica: golpes, radio, ancho, duracion, desgaste, empuje... */
  fijos: Record<string, number>;
}

export type Inventario = [HechizoId | null, HechizoId | null, HechizoId | null, HechizoId | null];
export type AtaqueBasicoId = 'dardo-arcano' | 'saeta-arcana' | 'esquirlas-arcanas';
export type EgidaId = 'egida-arcana' | 'egida-partida' | 'egida-viva';

export interface Equipo {
  personaje: PersonajeId;
  sombrero: string; ropaje: string; botas: string; baculo: string;
  inventarios: [Inventario, Inventario, Inventario];
  escudoBasico: EgidaId;
  ataqueBasico: AtaqueBasicoId;
  mejoras?: Mejoras;                    // ausente = ninguna. Práctica no las usa.
}

export type LineaMejora = 'dano' | 'recarga' | 'duracion' | 'alcance';
export type Mejoras = Record<HechizoId, Partial<Record<LineaMejora, 0 | 1 | 2 | 3>>>;

export interface Entrada {
  mover: { x: number; z: number };      // x = derecha, z = adelante, de -1 a 1
  yaw: number; pitch: number;
  origenMira: Vec3; direccionMira: Vec3; // rayo que sale de la cámara
  saltar: boolean;
  lanzar: 0 | 1 | 2 | 3 | null;         // solo el paso en que se pulsa
  cambioInventario: -1 | 0 | 1;         // solo el paso en que se pulsa
  alternarLanzador: boolean;            // solo el paso en que se pulsa
  basico: 'proyectil' | 'escudo' | null; // proyectil: mientras se mantiene; escudo: solo al pulsar
}

export interface EstadosAlterados { mojado: number; ralentizado: number; marcado: number; atrapado: number } // segundos restantes

export interface EstadoMago {
  id: string; pos: Vec3; vel: Vec3; yaw: number; pitch: number; enSuelo: boolean;
  pv: number; pvMax: number; armadura: number; reaparece: number; // 0 = vivo
  estados: EstadosAlterados;
  preparando: { hechizo: HechizoId; restante: number; total: number } | null;
  inventarioActivo: 0 | 1 | 2;
  recargas: Record<HechizoId, { restante: number; total: number }>;
  equipo: Equipo;
  escudo: { hechizo: HechizoId; pe: number; peMax: number } | null;
  // El jugador: '', 1, 0 y false.
  nombre: string; escala: number; furia: 0 | 1 | 2; jefe: boolean;
  /** Magos enemigos que no son jefe ni copia: para vestirlos distinto. */
  rango?: RangoMago;
  /** Multiplicador del daño que recibe ahora un jefe; ausente, 1. */
  recibe?: number;
}

export type RangoMago = 'aprendiz' | 'adepto' | 'mago' | 'maestro';

export interface EstadoMuneco {
  id: string; tipo: 'fijo' | 'movil' | 'lanzador'; pos: Vec3; yaw: number;
  pv: number; pvMax: number; reaparece: number; activo: boolean;
  estados: EstadosAlterados;
}

export type MonstruoId = 'golem-coloso' | 'dragon-de-brasas' | 'dragon-de-tormenta';
export type AccionMonstruo =
  | 'pisoton' | 'roca' | 'embestida' | 'lluvia' | 'aliento' | 'coletazo' | 'vuelo' | 'rugido' | 'aturdido'
  | 'rayos' | 'tornados';

export interface EstadoMonstruo {
  id: string; tipo: MonstruoId; nombre: string; pos: Vec3; vel: Vec3; yaw: number; enSuelo: boolean;
  radio: number; alto: number; pv: number; pvMax: number; reaparece: number;
  estados: EstadosAlterados; furia: 0 | 1 | 2;
  /** Segunda zona de golpe (dragones), con el mismo daño: tocar cuerpo y cabeza golpea una vez. */
  cabeza: { pos: Vec3; radio: number } | null;
  accion: { id: AccionMonstruo; fase: 'aviso' | 'activa' | 'recupera'; restante: number; total: number } | null;
}

export interface Dificultad {
  nivel: 1 | 2 | 3 | 4 | 5; reaccion: number; errorPunteria: number; // s, radianes
  anticipa: number; esquiva: number; defiende: number; espera: number; // 0-1, 0-1, 0-1, s
}

export type FichaEnemigo =
  | { tipo: 'mago'; nombre: string; equipo: Equipo; pv: number; dano: number; dificultad: Dificultad;
      jefe?: 'archimaga-de-las-mareas' | 'archimago-del-sello'; rango?: RangoMago }
  | { tipo: 'monstruo'; nombre: string; monstruo: MonstruoId; pv: number; dano: number };

/** Una fase del Coliseo. `dano` de cada ficha multiplica lo que hace ese enemigo. */
export interface Combate { enemigos: FichaEnemigo[]; semilla: number; pvInicial: number }

export interface EstadoProyectil {
  id: number; hechizo: HechizoId; dueno: string; pos: Vec3; vel: Vec3; radio: number; indice: number;
}

export type Forma =
  | { tipo: 'caja'; ancho: number; alto: number; fondo: number }
  | { tipo: 'cilindro'; radio: number; alto: number }
  | { tipo: 'esfera'; radio: number }
  // pos = centro del pie del primer peldaño; sube hacia yaw
  | { tipo: 'escalera'; ancho: number; largo: number; alto: number; peldanos: number };

export interface EstadoEstructura {
  id: number; hechizo: HechizoId; dueno: string; pos: Vec3; yaw: number; forma: Forma;
  pe: number; peMax: number; edad: number;
}

/** Avisos, ondas, conos, rastros, pozas y anillos. `pos` es el origen; `yaw`, su orientación. */
export interface EstadoZona {
  id: number; hechizo: HechizoId; dueno: string; pos: Vec3; yaw: number;
  forma: 'circulo' | 'linea' | 'cono'; radio: number; largo: number; ancho: number;
  fase: 'aviso' | 'activa'; restante: number; total: number;
}

export interface EstadoMundo {
  tiempo: number; jugador: EstadoMago; munecos: EstadoMuneco[];
  proyectiles: EstadoProyectil[]; estructuras: EstadoEstructura[]; zonas: EstadoZona[];
  // Práctica: `magos` y `monstruos` vacíos y siempre 'en-curso'. Coliseo: `munecos` vacío y nadie
  // reaparece (`reaparece` pasa a Infinity al caer).
  magos: EstadoMago[]; monstruos: EstadoMonstruo[]; resultado: 'en-curso' | 'victoria' | 'derrota';
}

export type Evento =
  | { tipo: 'lanzar'; hechizo: HechizoId; lanzador: string; pos: Vec3; dir: Vec3 }
  | { tipo: 'dano'; objetivo: string; cantidad: number; pvRestante: number; pvMax: number; hechizo: HechizoId; elemento: ElementoHechizo; pos: Vec3; autor?: string }
  | { tipo: 'impacto'; hechizo: HechizoId; pos: Vec3 }
  | { tipo: 'bloqueado'; hechizo: HechizoId; por: HechizoId; pos: Vec3 }
  | { tipo: 'estructuraRota'; id: number; hechizo: HechizoId; pos: Vec3 }
  | { tipo: 'muerte'; objetivo: string; pos: Vec3 }
  | { tipo: 'reaparece'; objetivo: string; pos: Vec3 }
  | { tipo: 'inventario'; activo: 0 | 1 | 2 }  // solo del jugador, como 'fallo'
  | { tipo: 'accion'; monstruo: string; accion: AccionMonstruo; fase: 'aviso' | 'activa' | 'recupera'; pos: Vec3 }
  | { tipo: 'furia'; objetivo: string; furia: 1 | 2; pos: Vec3 }
  | { tipo: 'fin'; resultado: 'victoria' | 'derrota' }
  | { tipo: 'rayo'; hechizo: HechizoId; desde: Vec3; hasta: Vec3 }
  | { tipo: 'escudoRoto'; objetivo: string; hechizo: HechizoId; pos: Vec3 }
  | { tipo: 'fallo'; ranura: 0 | 1 | 2 | 3 | 'proyectil' | 'escudo'; motivo: 'recarga' | 'vacio' | 'suelo' | 'ocupado' | 'sin-objetivo' };

export interface Simulacion {
  readonly estado: EstadoMundo;          // solo lectura para render e interfaz
  paso(dt: number, entrada: Entrada): void;
  drenarEventos(): Evento[];
}

export interface RenderPartida {
  /** Coloca la cámara y devuelve el rayo de la mira. */
  mira(pos: Vec3, yaw: number, pitch: number): { origen: Vec3; direccion: Vec3 };
  actualizar(estado: EstadoMundo, eventos: Evento[], dt: number): void; // también dibuja
  proyectar(pos: Vec3): { x: number; y: number; visible: boolean };     // píxeles CSS
  redimensionar(ancho: number, alto: number): void;
  destruir(): void;
  /** Montaje a trozos (solo Online): vale true cuando ya está todo listo para jugar. Si falta, se montó de una vez. */
  readonly montado?: boolean;
}

export type Enfoque = 'cuerpo' | 'sombrero' | 'ropaje' | 'botas' | 'baculo';

// ── Jugar online (docs/plan/ONLINE.md §4) ──

export type { Arena, Plazas, Puerta } from './datos/arena';
export type Lado = 0 | 1 | 2 | 3;

/** Una RONDA de 2 a 4 magos, todos contra todos. El marcador del combate va aparte. */
export interface Duelo {
  readonly arena: Arena;
  /** Segundos desde que empezó, contando los 3 de cartel. */
  readonly tiempo: number;
  readonly resultado: 'en-curso' | Lado | 'empate';
  /**
   * Una entrada por lado, en orden de lado; la de un caído o retirado no cuenta. Con `null` (su entrada aún
   * no ha llegado) ese mago no actúa ni se mueve por sí mismo y conserva su velocidad; lo demás le sigue
   * afectando.
   *
   * Con dos entradas (alcance tras haber esperado) solo se repite el movimiento propio: recargas, preparación,
   * estados, daño y zonas avanzan una vez y se lanza como mucho un hechizo. Sin `alcance` de ese lado, la
   * segunda no cuenta.
   */
  paso(dt: number, entradas: (Entrada | Entrada[] | null)[]): void;
  /**
   * Cuántas entradas de más puede recuperar ese lado: los pasos que esperó con `null` en el último medio
   * segundo y aún no ha recuperado. Lo que no se recupera a tiempo se pierde.
   */
  alcance(lado: Lado): number;
  /** Abandona o no vuelve: cae y se borra lo suyo. */
  retirar(lado: Lado): void;
  /**
   * Copia del mundo visto por ese lado: él es `jugador` (id 'jugador') y los demás `magos` (id 'rival-<lado>'),
   * sin inventarios ni recargas. Dueños y autores, traducidos. `resultado`: 'victoria' si gana él, 'derrota' si
   * la ronda acaba de otra forma (también en empate: el dato bueno es `Duelo.resultado`).
   */
  vista(lado: Lado): EstadoMundo;
  drenarEventos(): Evento[][]; // uno por lado, traducidos igual
  /** Lo que hace falta para predecir al mago propio. Serializable. */
  privado(lado: Lado): MagoPrivado;
}

export interface MagoPrivado {
  personas: Plazas; // qué arena
  impulso: { x: number; z: number; restante: number; giro?: number; control?: number; salto?: boolean } | null;
  empuje: { x: number; z: number; restante: number; arrastre?: boolean } | null;
  pausaMovimiento: number;
  saltoExtra: number;
  /** Pisa hielo ajeno (frena) o el suyo (acelera). */
  hielo: boolean;
  patina: boolean;
  /** Tornados que ya le han golpeado: cuántas veces y desde qué `tiempo` puede volver a hacerlo. */
  tornados?: { id: number; golpes: number; siguiente: number }[];
}

export interface Prediccion {
  /** Vuelve a lo que dice el servidor. No guarda referencias a lo recibido. */
  reiniciar(vista: EstadoMundo, privado: MagoPrivado): void;
  /** Repite una entrada solo sobre el mago propio. Devuelve su estado. */
  paso(dt: number, entrada: Entrada): EstadoMago;
}

