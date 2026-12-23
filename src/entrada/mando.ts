/** Lectura del mando (API Gamepad, disposición estándar) y las cuentas de sus palancas. */

export interface Lectura {
  id: string;
  estandar: boolean;
  ejes: number[];
  botones: boolean[];
}

/** A partir de aquí un gatillo cuenta como pulsado. */
const GATILLO = 0.35;
/** Grados por segundo a tope con la sensibilidad a 1. */
export const GIRO_MANDO = { horizontal: 200, vertical: 130 };

export function leerMando(): Lectura | null {
  const lista = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()] : [];
  const conectados = lista.filter((p): p is Gamepad => Boolean(p?.connected));
  const mando = conectados.find((p) => p.mapping === 'standard') ?? conectados[0];
  if (!mando) return null;
  return {
    id: mando.id,
    estandar: mando.mapping === 'standard',
    ejes: [...mando.axes],
    botones: mando.buttons.map((b) => b.value > GATILLO || (b.pressed && b.value === 0)),
  };
}

/** Zona muerta radial: fuera de ella el recorrido vuelve a ir de 0 a 1 sin salto, también en diagonal. */
export function palanca(x = 0, y = 0, zona = 0): { x: number; y: number } {
  const largo = Math.hypot(x, y);
  if (largo <= zona || largo === 0) return { x: 0, y: 0 };
  const nuevo = Math.min(1, (largo - zona) / (1 - zona));
  return { x: (x / largo) * nuevo, y: (y / largo) * nuevo };
}

/** Curva suave para apuntar: precisa cerca del centro y la misma velocidad a tope. */
export function curva(p: { x: number; y: number }): { x: number; y: number } {
  const largo = Math.hypot(p.x, p.y);
  return { x: p.x * largo, y: p.y * largo };
}

export const esPlayStation = (id: string): boolean => /054c|dualshock|dualsense|playstation|ps[345]/i.test(id);
