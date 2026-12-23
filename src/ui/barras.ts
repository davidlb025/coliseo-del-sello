/** Medidas de una barra de muñeco a escala 1 (las mismas que en estilos.css). */
export const BARRA = { ancho: 96, alto: 18 };
const HUECO = 3;
/** Para que dos barras que se cruzan no se turnen el sitio en cada fotograma: metros que hay que ganar
 *  para quitarle el de abajo a quien ya lo tiene, y píxeles de más que hay que separarse para bajar. */
const VENTAJA = 2;
const HOLGURA = 18;
/** Rapidez con la que una barra se desliza a su altura en la pila. */
const DESLIZ = 14;

/** Metros desde el mago a partir de los que un muñeco intacto no enseña su barra. */
const CERCA = 10;
/** Cuánto puede separarse de la mira, en fracción del alto de la pantalla, para contar como apuntado. */
const APUNTADO = { x: 0.05, y: 0.1 };

/**
 * Un muñeco con daño o con un estado enseña siempre su barra; intacto, solo de cerca o al apuntarle.
 * `pecho` es su centro proyectado y `pantalla` el tamaño de la ventana.
 */
export function barraVisible(
  muneco: { pv: number; pvMax: number; pos: { x: number; z: number }; estados: object },
  mago: { x: number; z: number },
  pecho: { x: number; y: number },
  pantalla: { ancho: number; alto: number },
): boolean {
  if (muneco.pv < muneco.pvMax || Object.values(muneco.estados).some((t: number) => t > 0)) return true;
  if (Math.hypot(muneco.pos.x - mago.x, muneco.pos.z - mago.z) < CERCA) return true;
  return Math.abs(pecho.x - pantalla.ancho / 2) < APUNTADO.x * pantalla.alto &&
    Math.abs(pecho.y - pantalla.alto / 2) < APUNTADO.y * pantalla.alto;
}

export interface Ancla {
  id: string;
  /** Punto de la pantalla sobre la cabeza del muñeco. */
  x: number;
  y: number;
  /** Metros desde la cámara. */
  distancia: number;
  /** Alto a escala 1, si no es el normal: las barras de enemigo llevan el nombre encima. */
  alto?: number;
  /** Ancho a escala 1, si lo que se pinta (el nombre) sobresale de la barra. */
  ancho?: number;
  /** Placas: el tamaño de interfaz elegido, que multiplica al de la distancia. */
  zoom?: number;
}

/** Una placa no baja de aquí: su nombre dejaría de leerse. */
const PLACA_MINIMA = 0.8;
/** La del último golpeado crece menos que una barra: ya es grande. */
const PLACA_DESTACADA = 1.15;

export interface BarraColocada {
  id: string;
  x: number;
  /** Borde inferior de la barra. */
  y: number;
  ancho: number;
  alto: number;
  escala: number;
  /** Mayor = delante. */
  capa: number;
  destacada: boolean;
  /** Píxeles que le toca estar por encima de su sitio; 0 si no choca con ninguna. */
  sube: number;
}

/** La altura que se pinta: se acerca a la que toca en vez de saltar. */
export const deslizar = (actual: number, destino: number, dt: number): number =>
  actual + (destino - actual) * Math.min(1, dt * DESLIZ);

/**
 * Reparte las barras para que se lean todas: más grandes cuanto más cerca, y las que coinciden en
 * pantalla se apilan hacia arriba. La destacada (último golpeado) conserva su sitio; después,
 * de la más cercana a la más lejana. Con las `previas` (las del fotograma anterior) la pila no baila.
 */
export function colocarBarras(anclas: Ancla[], destacada: string | null, previas: BarraColocada[] = []): BarraColocada[] {
  const antes = new Map(previas.map((b) => [b.id, b]));
  const pesa = (a: Ancla) => a.distancia - (antes.get(a.id)?.sube === 0 ? VENTAJA : 0);
  const orden = [...anclas].sort(
    (a, b) => Number(b.id === destacada) - Number(a.id === destacada) || pesa(a) - pesa(b),
  );
  const colocadas: BarraColocada[] = [];
  orden.forEach((ancla, i) => {
    const esDestacada = ancla.id === destacada;
    const cercania = Math.min(1.15, Math.max(0.85, 1.35 - ancla.distancia / 40));
    const escala = ancla.zoom === undefined
      ? (esDestacada ? 1.3 : cercania)
      : Math.max(PLACA_MINIMA, (esDestacada ? PLACA_DESTACADA : cercania) * ancla.zoom);
    const ancho = Math.max(BARRA.ancho, ancla.ancho ?? 0) * escala;
    const alto = (ancla.alto ?? BARRA.alto) * escala;
    let y = ancla.y;
    const apilada = (id: string) => (antes.get(id)?.sube ?? 0) > 0;
    for (;;) {
      const choque = colocadas.find(
        (o) => Math.abs(o.x - ancla.x) < (o.ancho + ancho) / 2 + HUECO + (apilada(ancla.id) ? HOLGURA : 0) && y > o.y - o.alto - HUECO && y - alto - HUECO < o.y,
      );
      if (!choque) break;
      y = choque.y - choque.alto - HUECO;
    }
    colocadas.push({ id: ancla.id, x: ancla.x, y, ancho, alto, escala, capa: orden.length - i, destacada: esDestacada, sube: ancla.y - y });
  });
  return colocadas;
}
