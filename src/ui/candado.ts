// En Hardcore, la pestaña que juega retiene un bloqueo (Web Locks); el navegador lo suelta solo al
// cerrarla. Así otra pestaña distingue una partida abierta de una abandonada (COLISEO.md §13 A).
const NOMBRE = 'coliseo-del-sello.hardcore';

/** El último bloqueo propio que se ha soltado: tarda un instante en liberarse de verdad. */
let soltado: Promise<unknown> = Promise.resolve();

const bloqueos = (): LockManager | undefined => globalThis.navigator?.locks;

/** Devuelve la función que lo suelta. Sin Web Locks no hace nada. */
export function tomarCandado(): () => void {
  const locks = bloqueos();
  if (!locks) return () => {};
  let soltar = () => {};
  const retenido = new Promise<void>((resolver) => { soltar = resolver; });
  const peticion = locks.request(NOMBRE, { mode: 'shared' }, () => retenido).catch(() => {});
  return () => {
    soltar();
    soltado = peticion;
  };
}

/** Solo para cuando esta pestaña no lo tiene. Sin Web Locks, o si fallan, responde que no. */
export async function abiertaEnOtra(): Promise<boolean> {
  const locks = bloqueos();
  if (!locks) return false;
  try {
    await soltado;
    const { held } = await locks.query();
    return !!held?.some((b) => b.name === NOMBRE);
  } catch {
    return false;
  }
}
