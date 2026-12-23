/** Cómo se escriben las teclas y los botones asignados. */
import { ajustes, type Accion, type AccionMando } from './ajustes';
import { dispositivo } from './dispositivo';
import { esPlayStation } from './mando';

const TECLAS: Record<string, string> = {
  Mouse0: 'Clic izq.', Mouse1: 'Clic central', Mouse2: 'Clic der.', Mouse3: 'Ratón 4', Mouse4: 'Ratón 5',
  Space: 'Espacio', Enter: 'Intro', Tab: 'Tab', Backspace: 'Borrar', CapsLock: 'Bloq Mayús',
  ShiftLeft: 'Mayús izq.', ShiftRight: 'Mayús der.', ControlLeft: 'Ctrl izq.', ControlRight: 'Ctrl der.',
  AltLeft: 'Alt', AltRight: 'Alt Gr', MetaLeft: 'Windows izq.', MetaRight: 'Windows der.', ContextMenu: 'Menú contextual',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Insert: 'Insert', Delete: 'Supr', Home: 'Inicio', End: 'Fin', PageUp: 'Re Pág', PageDown: 'Av Pág',
  Minus: 'Guion', Equal: 'Igual', Comma: 'Coma', Period: 'Punto', Slash: 'Barra', Backslash: 'Barra inv.',
  Semicolon: 'Punto y coma', Quote: 'Comilla', Backquote: 'Acento', BracketLeft: 'Corchete izq.',
  BracketRight: 'Corchete der.', IntlBackslash: '< >',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadMultiply: 'Num ×', NumpadDivide: 'Num ÷',
  NumpadDecimal: 'Num .', NumpadEnter: 'Num Intro', NumLock: 'Bloq Num',
};

let disposicion: ReadonlyMap<string, string> | null = null;

export function ponerDisposicion(mapa: ReadonlyMap<string, string> | null): void {
  disposicion = mapa;
}

export function nombreTecla(codigo: string): string {
  if (codigo.startsWith('Digit')) return codigo.slice(5);
  // Los nombres fijos mandan: el mapa del teclado solo trae las teclas de escribir.
  const letra = disposicion?.get(codigo)?.trim();
  if (letra) return letra.toLocaleUpperCase('es');
  if (TECLAS[codigo]) return TECLAS[codigo];
  if (codigo.startsWith('Key')) return codigo.slice(3);
  if (codigo.startsWith('Numpad')) return `Num ${codigo.slice(6)}`;
  return codigo;
}

const XBOX = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Vista', 'Menú', 'L3', 'R3', 'Cruceta ↑', 'Cruceta ↓', 'Cruceta ←', 'Cruceta →'];
const PLAY = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', 'Cruceta ↑', 'Cruceta ↓', 'Cruceta ←', 'Cruceta →'];

let idMando = '';
let cambios = 0;

/** El último mando visto decide si se escribe como Xbox o como PlayStation. */
export function verMando(id: string): void {
  if (id === idMando) return;
  idMando = id;
  cambios++;
}
export const versionNombres = (): number => cambios;

export const nombreBoton = (boton: number): string =>
  (esPlayStation(idMando) ? PLAY : XBOX)[boton] ?? `Botón ${boton + 1}`;

/** Etiqueta de una acción en lo último que se ha usado, con lo que tenga asignado. */
export function etiqueta(accion: Accion): string {
  const a = ajustes();
  if (dispositivo() === 'mando') {
    const botones = a.mando.botones[accion as AccionMando];
    return botones ? nombreBoton(botones[0]) : 'Palanca izq.';
  }
  return nombreTecla(a.teclas[accion]);
}
