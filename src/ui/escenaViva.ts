// El escenario 3D del selector puede quedarse sin contexto gráfico (reinicio del controlador, suspensión,
// demasiadas caídas seguidas). Aquí se vigila: si no vuelve solo, se monta otro; mientras tanto se avisa
// para enseñar el coliseo dibujado, nunca un fondo en negro.

/** Lo que hace falta del escenario tomado. */
export interface Vigilable {
  lienzo: HTMLCanvasElement;
  guardar(): void;
  destruir(): void;
}

/** Lo que se le deja al navegador para devolver el contexto antes de rehacerlo. */
export const MARGEN = 1000;
/** Cada cuánto se vuelve a intentar cuando la tarjeta no da un contexto. */
export const REINTENTO = 4000;

const perdido = (e: Vigilable) => e.lienzo.getContext('webgl2')?.isContextLost() ?? false;

/**
 * `cambia` recibe el escenario en uso (o `null` si no hay) y si se está viendo. Se llama ya al empezar.
 * `soltar` lo guarda para la próxima vez, o lo destruye si no sirve.
 */
export function vigilarEscenario<E extends Vigilable>(tomar: () => E, cambia: (escenario: E | null, seVe: boolean) => void): () => void {
  let actual: E | null = null;
  let cita: ReturnType<typeof setTimeout> | undefined;
  let oidos = new AbortController();

  /** Uno que funcione. El guardado puede venir perdido: se tira y se monta otro. */
  function uno(): E | null {
    for (let i = 0; i < 2; i++) {
      try {
        const e = tomar();
        if (!perdido(e)) return e;
        e.destruir();
      } catch {
        return null; // la tarjeta no da contexto
      }
    }
    return null;
  }

  function montar(): void {
    const e = actual = uno();
    if (!e) {
      cita = setTimeout(montar, REINTENTO);
      cambia(null, false);
      return;
    }
    oidos = new AbortController();
    const { signal } = oidos;
    e.lienzo.addEventListener('webglcontextlost', () => {
      cambia(e, false);
      clearTimeout(cita);
      cita = setTimeout(() => { retirar(); montar(); }, MARGEN);
    }, { signal });
    e.lienzo.addEventListener('webglcontextrestored', () => {
      clearTimeout(cita);
      cambia(e, true);
    }, { signal });
    cambia(e, true);
  }

  function retirar(): void {
    oidos.abort();
    actual?.destruir();
    actual = null;
  }

  montar();
  return () => {
    clearTimeout(cita);
    oidos.abort();
    if (!actual) return;
    if (perdido(actual)) actual.destruir();
    else actual.guardar();
    actual = null;
  };
}
