// Medidas del coliseo (docs/plan/CONTRATOS.md, «Arena»). Metros; origen en el centro del suelo.
export type Plazas = 2 | 3 | 4;

/** Cara de una puerta a ras de suelo; `yaw` mira hacia la arena. Cierra el paso como un tramo de muro. */
export interface Puerta { x: number; z: number; yaw: number }

/** Lo que mide un coliseo. Viaja como dato: nunca se cambia una arena en marcha. */
export interface Arena {
  personas: Plazas;
  /** Suelo elíptico (círculo con 3 y 4); el muro interior impide salir. */
  semiejeX: number;
  semiejeZ: number;
  /** Sólidos. `x`/`z` = centro de la base. */
  pedestales: { x: number; z: number; yaw: number }[];
  pedestalLado: number;
  pedestalAlto: number;
  /** Una por aparición y en su mismo orden. */
  puertas: Puerta[];
  /** Por encima, los proyectiles salen de la arena y se pierden. */
  muroAlto: number;
  radioCirculoCentral: number;
  /** El lado k aparece en la k-ésima, mirando al centro. */
  apariciones: { x: number; y: number; z: number; yaw: number }[];
}

export const ARENA = {
  personas: 2 as Plazas,
  /** Suelo elíptico; el muro interior impide salir. */
  semiejeX: 18,
  semiejeZ: 12,
  /** Sólidos. `x`/`z` = centro de la base. */
  pedestales: [
    { x: -8.5, z: -7.5, yaw: 0 },
    { x: -8.5, z: 7.5, yaw: 0 },
    { x: 8.5, z: -7.5, yaw: 0 },
    { x: 8.5, z: 7.5, yaw: 0 },
  ],
  pedestalLado: 2,
  pedestalAlto: 2.2,
  /** Cara de las puertas, en |x|: su hueco está cerrado ahí, como un tramo más del muro. */
  puertaCara: 17.45,
  puertas: [
    { x: -17.45, z: 0, yaw: Math.PI / 2 },
    { x: 17.45, z: 0, yaw: -Math.PI / 2 },
  ],
  /** Por encima, los proyectiles salen de la arena y se pierden. */
  muroAlto: 2.5,
  radioCirculoCentral: 5.5,
  /** Puertas en los extremos de X: jugador y segunda aparición. */
  apariciones: [
    { x: -13.5, y: 0, z: 0, yaw: Math.PI / 2 },
    { x: 13.5, y: 0, z: 0, yaw: -Math.PI / 2 },
  ],
  munecos: {
    fijos: [
      { x: 0, y: 0, z: 0 },
      { x: 5, y: 0, z: -4 },
      { x: 5, y: 0, z: 4 },
    ],
    movil: { x: 10, y: 0, zMin: -6, zMax: 6 },
    lanzador: { x: 14, y: 0, z: 0 },
  },
};

/**
 * Con 3 y 4 el suelo es un círculo y todo se repite cada 360°/personas: así ningún sitio tiene ventaja.
 * `radio` mantiene la superficie por persona; `apertura` separa los dos pedestales de cada puerta.
 */
function redonda(personas: 3 | 4, radio: number, pedestal: number, apertura: number): Arena {
  const en = (r: number, angulo: number) => ({ x: r * Math.sin(angulo), z: r * Math.cos(angulo) });
  const angulos = Array.from({ length: personas }, (_, k) => -Math.PI / 2 + (k * 2 * Math.PI) / personas);
  const { pedestalLado, pedestalAlto, muroAlto, radioCirculoCentral } = ARENA;
  return {
    personas, semiejeX: radio, semiejeZ: radio, pedestalLado, pedestalAlto, muroAlto, radioCirculoCentral,
    pedestales: angulos.flatMap((a) => [a - apertura, a + apertura].map((b) => ({ ...en(pedestal, b), yaw: b }))),
    puertas: angulos.map((a) => ({ ...en(radio - 0.55, a), yaw: a + Math.PI })),
    apariciones: angulos.map((a) => ({ ...en(radio - 4.5, a), y: 0, yaw: a + Math.PI })),
  };
}

const ARENAS: Record<Plazas, Arena> = {
  2: ARENA,
  3: redonda(3, 18, 10.5, (35 * Math.PI) / 180),
  4: redonda(4, 21, 12, Math.PI / 8),
};

/** La de 2 es `ARENA`, la de Práctica y Coliseo. */
export const arenaPara = (personas: Plazas): Arena => ARENAS[personas];
