export const FRECUENCIA = 44100;

export function azar(semilla: number): () => number {
  let estado = semilla | 0 || 1;
  return () => {
    estado ^= estado << 13;
    estado ^= estado >>> 17;
    estado ^= estado << 5;
    return (estado >>> 0) / 4294967296;
  };
}

export function semillaDe(nombre: string): number {
  let valor = 5381;
  for (const letra of nombre) valor = Math.imul(valor, 33) ^ letra.charCodeAt(0);
  return valor;
}

/** Ejecuta un trabajo a trozos de una vez. */
export function completar<T>(trabajo: Generator<void, T>): T {
  let paso = trabajo.next();
  while (!paso.done) paso = trabajo.next();
  return paso.value;
}
