/** Cuentas para manejar los menús con mando. Sin DOM: la interfaz pone las cajas y el foco. */
export type Direccion = 'arriba' | 'abajo' | 'izquierda' | 'derecha';

export interface Caja { x: number; y: number; ancho: number; alto: number }

/** Espera antes de repetir una dirección mantenida y ritmo después, en segundos. */
const PRIMERA = 0.4;
const SIGUIENTES = 0.13;
/** Cuánto hay que inclinar la palanca para moverse por un menú. */
const INCLINACION = 0.55;

/** Hueco entre dos tramos; 0 si se solapan. */
const hueco = (a: number, largoA: number, b: number, largoB: number) => Math.max(0, b - (a + largoA), a - (b + largoB));

/** La caja más próxima en esa dirección, o null si no hay ninguna. */
export function siguiente(actual: Caja, cajas: Caja[], direccion: Direccion): number | null {
  const vertical = direccion === 'arriba' || direccion === 'abajo';
  const signo = direccion === 'abajo' || direccion === 'derecha' ? 1 : -1;
  const centro = (c: Caja) => ({ x: c.x + c.ancho / 2, y: c.y + c.alto / 2 });
  const desde = centro(actual);
  let mejor: number | null = null;
  let coste = Infinity;
  cajas.forEach((c, i) => {
    const hasta = centro(c);
    const avance = (vertical ? hasta.y - desde.y : hasta.x - desde.x) * signo;
    if (avance <= 1) return;
    const lado = vertical
      ? hueco(actual.x, actual.ancho, c.x, c.ancho)
      : hueco(actual.y, actual.alto, c.y, c.alto);
    const desvio = Math.abs(vertical ? hasta.x - desde.x : hasta.y - desde.y);
    const nuevo = avance + lado * 3 + desvio * 0.2;
    if (nuevo < coste) {
      coste = nuevo;
      mejor = i;
    }
  });
  return mejor;
}

/** Índice de la caja más cercana a un punto: para recuperar el foco al repintar. */
export function masCercana(punto: Caja, cajas: Caja[]): number | null {
  let mejor: number | null = null;
  let distancia = Infinity;
  cajas.forEach((c, i) => {
    const d = Math.hypot(c.x + c.ancho / 2 - punto.x - punto.ancho / 2, c.y + c.alto / 2 - punto.y - punto.alto / 2);
    if (d < distancia) {
      distancia = d;
      mejor = i;
    }
  });
  return mejor;
}

/** Cruceta, o la palanca izquierda bien inclinada. */
export function direccionDe(botones: boolean[], ejes: number[]): Direccion | null {
  if (botones[12]) return 'arriba';
  if (botones[13]) return 'abajo';
  if (botones[14]) return 'izquierda';
  if (botones[15]) return 'derecha';
  const [x = 0, y = 0] = ejes;
  if (Math.max(Math.abs(x), Math.abs(y)) < INCLINACION) return null;
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'derecha' : 'izquierda';
  return y > 0 ? 'abajo' : 'arriba';
}

/** Un paso al pulsar y, si se mantiene, repeticiones a ritmo fijo. */
export function crearRepeticion() {
  let anterior: Direccion | null = null;
  let resta = 0;
  return (direccion: Direccion | null, dt: number): Direccion | null => {
    if (direccion !== anterior) {
      anterior = direccion;
      resta = PRIMERA;
      return direccion;
    }
    if (!direccion) return null;
    resta -= dt;
    if (resta > 0) return null;
    resta = SIGUIENTES;
    return direccion;
  };
}
