/** Multiplicador del ratón, compartido por los controles y el ajuste de la pausa. */
export const SENSIBILIDAD = { minimo: 0.2, maximo: 3, paso: 0.1, base: 1 };
const CLAVE = 'coliseo-del-sello.sensibilidad.v1';

export function acotar(valor: unknown): number {
  const n = typeof valor === 'number' ? valor : Number.parseFloat(String(valor));
  if (!Number.isFinite(n)) return SENSIBILIDAD.base;
  return Math.min(SENSIBILIDAD.maximo, Math.max(SENSIBILIDAD.minimo, n));
}

function leer(): number {
  try {
    return acotar(localStorage.getItem(CLAVE));
  } catch {
    return SENSIBILIDAD.base;
  }
}

let actual: number | null = null;

export const sensibilidad = (): number => (actual ??= leer());

export function ponerSensibilidad(valor: unknown): number {
  actual = acotar(valor);
  try {
    localStorage.setItem(CLAVE, String(actual));
  } catch {
    // Sin almacenamiento: vale para esta sesión.
  }
  return actual;
}
