/**
 * Ajustes guardados en este equipo: teclas, botones del mando y sensibilidades.
 * La sensibilidad general del ratón sigue en su clave de siempre (`sensibilidad.ts`).
 */
import type { Calidad } from '../render/calidad';
import type { Volumenes } from '../sonido';
import { SENSIBILIDAD, ponerSensibilidad } from './sensibilidad';

export const ACCIONES = [
  'adelante', 'atras', 'izquierda', 'derecha', 'saltar',
  'hechizo1', 'hechizo2', 'hechizo3', 'hechizo4',
  'inventarioSiguiente', 'inventarioAnterior', 'dardo', 'egida', 'lanzador',
] as const;
export type Accion = (typeof ACCIONES)[number];

export const NOMBRES_ACCION: Record<Accion, string> = {
  adelante: 'Avanzar', atras: 'Retroceder', izquierda: 'Izquierda', derecha: 'Derecha', saltar: 'Saltar',
  hechizo1: 'Hechizo 1', hechizo2: 'Hechizo 2', hechizo3: 'Hechizo 3', hechizo4: 'Hechizo 4',
  inventarioSiguiente: 'Inventario siguiente', inventarioAnterior: 'Inventario anterior',
  dardo: 'Ataque básico', egida: 'Égida', lanzador: 'Muñeco lanzador',
};

/** En el mando, moverse y apuntar son las palancas: no se reasignan. */
export type AccionMando = Exclude<Accion, 'adelante' | 'atras' | 'izquierda' | 'derecha'>;
export const ACCIONES_MANDO = ACCIONES.slice(4) as readonly AccionMando[];

/** Disposición estándar de la API Gamepad. */
export const BOTON_PAUSA = 9;
const BOTON_GUIA = 16;

export interface Ajustes {
  raton: { vertical: number; invertir: boolean };
  /** `KeyboardEvent.code`, o `Mouse0`…`Mouse4` para los botones del ratón. */
  teclas: Record<Accion, string>;
  mando: {
    botones: Record<AccionMando, number[]>;
    horizontal: number; vertical: number;
    zonaIzquierda: number; zonaDerecha: number;
    invertir: boolean;
  };
  /** De 0 a 1. */
  sonido: Volumenes;
  /** Tamaño de la interfaz en combate: 1 es el original. */
  interfaz: { combate: number };
  graficos: { calidad: Calidad };
}

export const CALIDADES = ['auto', 'alta', 'baja'] as const;

export const RANGOS = {
  ratonVertical: { minimo: 0.5, maximo: 1.5, paso: 0.05, base: 1 },
  mando: { minimo: 0.2, maximo: 3, paso: 0.1, base: 1 },
  zona: { minimo: 0, maximo: 0.4, paso: 0.01, base: 0.12 },
  general: { minimo: 0, maximo: 1, paso: 0.05, base: 0.7 },
  efectos: { minimo: 0, maximo: 1, paso: 0.05, base: 1 },
  ambiente: { minimo: 0, maximo: 1, paso: 0.05, base: 0.6 },
  interfaz: { minimo: 0, maximo: 1, paso: 0.05, base: 0.7 },
  combate: { minimo: 0.6, maximo: 1.4, paso: 0.1, base: 0.8 },
};

export const CANALES = ['general', 'efectos', 'ambiente', 'interfaz'] as const;

export function base(): Ajustes {
  return {
    raton: { vertical: 1, invertir: false },
    teclas: {
      adelante: 'KeyW', atras: 'KeyS', izquierda: 'KeyA', derecha: 'KeyD', saltar: 'Space',
      hechizo1: 'Digit1', hechizo2: 'Digit2', hechizo3: 'Digit3', hechizo4: 'Digit4',
      inventarioSiguiente: 'KeyC', inventarioAnterior: 'KeyV', dardo: 'Mouse0', egida: 'Mouse2', lanzador: 'KeyT',
    },
    mando: {
      botones: {
        dardo: [7], egida: [6], hechizo1: [5], hechizo2: [4], hechizo3: [2], hechizo4: [3], saltar: [0],
        inventarioSiguiente: [1, 15], inventarioAnterior: [14], lanzador: [8],
      },
      horizontal: 1, vertical: 1, zonaIzquierda: 0.12, zonaDerecha: 0.12, invertir: false,
    },
    sonido: { general: 0.7, efectos: 1, ambiente: 0.6, interfaz: 0.7, silencio: false },
    interfaz: { combate: 0.8 },
    graficos: { calidad: 'auto' },
  };
}

const CLAVE = 'coliseo-del-sello.ajustes.v1';

const dentro = (valor: unknown, r: { minimo: number; maximo: number; base: number }): number =>
  typeof valor === 'number' && Number.isFinite(valor) ? Math.min(r.maximo, Math.max(r.minimo, valor)) : r.base;

/** Ctrl, Alt y Windows: con otra tecla mandan al navegador o al sistema (Ctrl+W cierra la pestaña). */
export const teclaProhibida = (codigo: unknown): boolean =>
  typeof codigo === 'string' && /^(Control|Alt|Meta|OS)(Left|Right)$/.test(codigo);

export const teclaValida = (codigo: unknown): codigo is string =>
  typeof codigo === 'string' && codigo !== '' && codigo !== 'Escape' && codigo !== 'Unidentified' &&
  !teclaProhibida(codigo);

/** Cada acción con una tecla prohibida recupera la de serie; quien la tuviera pasa a una libre. */
function reponer(teclas: Record<Accion, string>, pendientes: Set<Accion>): void {
  const serie = base().teclas;
  for (const accion of [...pendientes]) {
    const otras = () => ACCIONES.filter((o) => o !== accion && !pendientes.has(o));
    const dueno = otras().find((o) => teclas[o] === serie[accion]);
    pendientes.delete(accion);
    teclas[accion] = serie[accion];
    if (!dueno) continue;
    const usadas = new Set(ACCIONES.filter((o) => o !== dueno && !pendientes.has(o)).map((o) => teclas[o]));
    teclas[dueno] = [serie[dueno], ...Object.values(serie)].find((t) => !usadas.has(t))!;
  }
}

export const botonValido = (boton: unknown): boton is number =>
  Number.isInteger(boton) && (boton as number) >= 0 && boton !== BOTON_PAUSA && boton !== BOTON_GUIA;

/** Lo guardado puede estar incompleto o roto: lo que no valga vuelve a su valor inicial. */
export function sanear(dato: unknown): Ajustes {
  const a = base();
  const d = (dato ?? {}) as { raton?: any; teclas?: any; mando?: any; sonido?: any; interfaz?: any; graficos?: any };
  a.raton.vertical = dentro(d.raton?.vertical, RANGOS.ratonVertical);
  a.raton.invertir = d.raton?.invertir === true;

  const teclas = { ...a.teclas };
  for (const accion of ACCIONES) if (teclaValida(d.teclas?.[accion])) teclas[accion] = d.teclas[accion];
  reponer(teclas, new Set(ACCIONES.filter((accion) => teclaProhibida(d.teclas?.[accion]))));
  // Dos acciones con la misma tecla dejarían una sin usar: se vuelve a las iniciales.
  if (new Set(Object.values(teclas)).size === ACCIONES.length) a.teclas = teclas;

  const botones = { ...a.mando.botones };
  for (const accion of ACCIONES_MANDO) {
    const lista = d.mando?.botones?.[accion];
    if (Array.isArray(lista) && lista.length && lista.every(botonValido)) botones[accion] = [...lista];
  }
  const todos = Object.values(botones).flat();
  if (new Set(todos).size === todos.length) a.mando.botones = botones;

  a.mando.horizontal = dentro(d.mando?.horizontal, RANGOS.mando);
  a.mando.vertical = dentro(d.mando?.vertical, RANGOS.mando);
  a.mando.zonaIzquierda = dentro(d.mando?.zonaIzquierda, RANGOS.zona);
  a.mando.zonaDerecha = dentro(d.mando?.zonaDerecha, RANGOS.zona);
  a.mando.invertir = d.mando?.invertir === true;

  for (const canal of CANALES) a.sonido[canal] = dentro(d.sonido?.[canal], RANGOS[canal]);
  a.sonido.silencio = d.sonido?.silencio === true;
  a.interfaz.combate = Math.round(dentro(d.interfaz?.combate, RANGOS.combate) * 10) / 10;
  if (CALIDADES.includes(d.graficos?.calidad)) a.graficos.calidad = d.graficos.calidad;
  return a;
}

function leer(): Ajustes {
  try {
    return sanear(JSON.parse(localStorage.getItem(CLAVE) ?? 'null'));
  } catch {
    return base();
  }
}

let actual: Ajustes | null = null;
let cambios = 0;

export const ajustes = (): Ajustes => (actual ??= leer());
/** Sube con cada cambio: quien pinta teclas sabe cuándo repintar. */
export const versionAjustes = (): number => cambios;
/** Olvida lo leído; la siguiente consulta vuelve al almacenamiento. */
export function recargarAjustes(): void {
  actual = null;
  cambios++;
}

export function cambiarAjustes(cambio: (a: Ajustes) => void): Ajustes {
  const siguiente = structuredClone(ajustes());
  cambio(siguiente);
  actual = sanear(siguiente);
  cambios++;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(actual));
  } catch {
    // Sin almacenamiento: vale para esta sesión.
  }
  return actual;
}

/** Asigna la tecla. Si la tenía otra acción, se intercambian y se devuelve cuál. */
export function asignarTecla(accion: Accion, codigo: string): Accion | null {
  if (!teclaValida(codigo)) return null;
  let cambiada: Accion | null = null;
  cambiarAjustes((a) => {
    cambiada = ACCIONES.find((otra) => otra !== accion && a.teclas[otra] === codigo) ?? null;
    if (cambiada) a.teclas[cambiada] = a.teclas[accion];
    a.teclas[accion] = codigo;
  });
  return cambiada;
}

/** La misma regla para el mando. Menú es la pausa y no se asigna. */
export function asignarBoton(accion: AccionMando, boton: number): AccionMando | null {
  if (!botonValido(boton)) return null;
  let cambiada: AccionMando | null = null;
  cambiarAjustes((a) => {
    const { botones } = a.mando;
    cambiada = ACCIONES_MANDO.find((otra) => otra !== accion && botones[otra].includes(boton)) ?? null;
    if (cambiada) botones[cambiada] = botones[cambiada].map((b) => (b === boton ? botones[accion][0] : b));
    botones[accion] = [boton];
  });
  return cambiada;
}

export function restablecer(pestana: 'raton' | 'teclado' | 'mando' | 'sonido' | 'interfaz'): void {
  if (pestana === 'raton') ponerSensibilidad(SENSIBILIDAD.base);
  cambiarAjustes((a) => {
    const b = base();
    if (pestana === 'raton') a.raton = b.raton;
    else if (pestana === 'teclado') a.teclas = b.teclas;
    else if (pestana === 'mando') a.mando = b.mando;
    else if (pestana === 'interfaz') { a.interfaz = b.interfaz; a.graficos = b.graficos; }
    else a.sonido = b.sonido;
  });
}
