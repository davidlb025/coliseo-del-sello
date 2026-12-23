/** Lo último que ha usado el jugador: decide las etiquetas del HUD y la captura del ratón. */
export type Dispositivo = 'teclado' | 'mando';

/** Píxeles por evento para dar por usado el ratón: un roce de la mesa no quita el mando. */
const ROCE = 3;

let actual: Dispositivo = 'teclado';
const oyentes = new Set<(d: Dispositivo) => void>();

export const dispositivo = (): Dispositivo => actual;

export function usar(d: Dispositivo): void {
  if (d === actual) return;
  actual = d;
  for (const oyente of oyentes) oyente(d);
}

export function alCambiarDispositivo(oyente: (d: Dispositivo) => void): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

/** Jugando y sin captura el ratón no hace nada en la partida, así que tampoco quita el mando. */
export function moverRaton(dx: number, dy: number, jugandoSinCaptura = false): void {
  if (!jugandoSinCaptura && Math.hypot(dx, dy) > ROCE) usar('teclado');
}

/** Una palanca quieta nunca da cero exacto, ni con la zona muerta a 0. */
const RUIDO = 0.08;

/** Un botón recién pulsado o una palanca fuera de la zona muerta del jugador: se está usando el mando. */
export function mirarMando(nuevos: number[], ejes: number[], zonaIzquierda: number, zonaDerecha: number): void {
  const [ix = 0, iy = 0, dx = 0, dy = 0] = ejes;
  if (nuevos.length || Math.hypot(ix, iy) > Math.max(zonaIzquierda, RUIDO) || Math.hypot(dx, dy) > Math.max(zonaDerecha, RUIDO)) {
    usar('mando');
  }
}

/** Con mando se juega sin capturar el ratón: ni se pide la captura ni perderla pausa. */
export const pideCaptura = (): boolean => actual !== 'mando';
