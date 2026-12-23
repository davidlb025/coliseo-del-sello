// El nombre del jugador: de 3 a 16 caracteres. El servidor lo vuelve a limpiar y se pinta siempre como texto.
export const NOMBRE_MIN = 3;
export const NOMBRE_MAX = 16;
const CLAVE = 'coliseo-del-sello.online.nombre';

/** Letras, números, espacios y `-_.`. Devuelve null si no llega al mínimo. */
export function limpiarNombre(texto: unknown): string | null {
  if (typeof texto !== 'string') return null;
  const limpio = [...texto.normalize('NFC').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim()]
    .slice(0, NOMBRE_MAX).join('').trim();
  return [...limpio].length >= NOMBRE_MIN ? limpio : null;
}

export function nombreGuardado(): string {
  try {
    return localStorage.getItem(CLAVE) ?? '';
  } catch {
    return '';
  }
}

export function guardarNombre(nombre: string): void {
  try {
    localStorage.setItem(CLAVE, nombre);
  } catch {
    // sin almacenamiento: se vuelve a escribir la próxima vez
  }
}
