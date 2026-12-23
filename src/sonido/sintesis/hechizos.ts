import { completar, semillaDe, sintetizar, type Capa, type Receta } from './dsp';

const piedra = [1, 1.48, 2.71, 4.12];
const cristal = [1, 2.12, 3.38, 4.91];

export function capa(largo: number, hz: number, rasgos: Partial<Capa> = {}): Capa {
  return { largo, hz, ataque: 0.006, nivel: 1, ...rasgos };
}

export function fuego(largo: number, hz: number, rasgos: Partial<Capa> = {}): Capa {
  return capa(largo, hz, { ruido: 0.85, banda: 1600, bandaFin: 650, fm: 0.75, ...rasgos });
}

export function agua(largo: number, hz: number, rasgos: Partial<Capa> = {}): Capa {
  return capa(largo, hz, { ruido: 0.32, banda: 1100, fm: 0.8, ...rasgos });
}

export function aire(largo: number, hz: number, rasgos: Partial<Capa> = {}): Capa {
  return capa(largo, hz, { ruido: 0.78, banda: 2350, bandaFin: 1120, fm: 0.13, ...rasgos });
}

export function roca(largo: number, hz: number, rasgos: Partial<Capa> = {}): Capa {
  return capa(largo, hz, { modos: piedra, ruido: 0.29, banda: 690, caida: 3.4, ...rasgos });
}

export function arcano(largo: number, hz: number, rasgos: Partial<Capa> = {}): Capa {
  return capa(largo, hz, { modos: cristal, ruido: 0.07, banda: 1300, fm: 0.25, ...rasgos });
}

export function golpes(
  tiempos: readonly number[], voz: (paso: number) => Capa,
): Capa[] {
  return tiempos.map((inicio, paso) => ({ ...voz(paso), inicio }));
}

function brasas(inicio: number, largo: number, cantidad: number, nivel = 0.45): Capa[] {
  return golpes(Array.from({ length: cantidad }, (_, i) =>
    inicio + i * largo / cantidad + (i % 3) * 0.005), i =>
    fuego(0.026 + (i % 4) * 0.009, 135 + (i % 5) * 22, {
      ruido: 0.96, ataque: 0.0025, banda: 1100 + (i % 5) * 230, nivel, caida: 2,
    }));
}

function gotas(tiempos: readonly number[], hz: number, nivel = 0.55): Capa[] {
  return golpes(tiempos, i => agua(0.055 + (i % 3) * 0.017, hz * (1 + (i % 3) * 0.14), {
    fin: hz * (1.36 + (i % 3) * 0.2), ruido: 0.15, ataque: 0.003, nivel,
  }));
}

const golpeInicial = (hz: number, ruido: number): Capa =>
  capa(0.063, hz, { ataque: 0.003, nivel: 0.34, ruido, banda: 1150, caida: 3.6 });

function conjuro(largo: number, nivel: number, primerPulso: Capa, ...capas: Capa[]): Receta {
  return { largo, nivel, capas: [primerPulso, ...capas] };
}

const recetas = new Map<string, Receta>(Object.entries({
  'cortina-ignea': conjuro(0.61, 0.137, { ...golpeInicial(171, 0.72), nivel: 0.71 },
    fuego(0.49, 122, { fin: 89, ataque: 0.066, caida: 1.1 }), ...brasas(0.045, 0.33, 17)),
  'anillo-de-brasas': conjuro(0.47, 0.128, golpeInicial(200, 0.75),
    fuego(0.36, 185, { fin: 270, ataque: 0.022, pulso: 12 }), ...brasas(0.085, 0.24, 10)),
  'fuego-fatuo': conjuro(0.52, 0.126, golpeInicial(175, 0.75),
    fuego(0.4, 385, { fin: 151, ruido: 0.55, fm: 1.8, pulso: 7, ataque: 0.025 }),
    ...brasas(0.2, 0.19, 9, 0.31)),
  'rafaga-de-fuego': conjuro(0.34, 0.143, golpeInicial(174, 0.86),
    ...golpes([0, 0.025, 0.044, 0.069, 0.092], i => fuego(0.125, 225 - i * 19, {
      nivel: 0.76, banda: 1700 - i * 145, ataque: 0.004,
    }))),
  'lanza-solar': conjuro(0.53, 0.189, golpeInicial(119, 0.75),
    fuego(0.4, 310, { fin: 137, fm: 1.9, ruido: 0.74, banda: 2500, ataque: 0.011 }),
    roca(0.19, 88, { nivel: 0.42 }), ...brasas(0.08, 0.31, 13)),
  'marca-de-combustion': conjuro(0.31, 0.121, golpeInicial(215, 0.75),
    fuego(0.23, 268, { fin: 123, ruido: 0.72, banda: 1850, caida: 3.9 }), ...brasas(0.1, 0.11, 6)),
  'lluvia-de-ascuas': conjuro(0.73, 0.158, golpeInicial(182, 0.8),
    ...golpes([0.048, 0.14, 0.24, 0.37, 0.48], i => fuego(0.16, 275 - 23 * i, {
      fin: 91, ataque: 0.03, ruido: 0.72, bandaFin: 1230,
    })), ...brasas(0.34, 0.21, 12, 0.38)),
  fenix: conjuro(0.76, 0.171, { ...golpeInicial(187, 0.73), nivel: 0.44 },
    fuego(0.61, 275, { fin: 481, ruido: 0.6, fm: 1.7, ataque: 0.046, pulso: 5.7, caida: 1.5 }),
    fuego(0.28, 476, { inicio: 0.34, fin: 260, ruido: 0.47, ataque: 0.045, nivel: 0.53 }),
    ...brasas(0.068, 0.48, 22, 0.31)),
  'semilla-volcanica': conjuro(0.48, 0.151, golpeInicial(110, 0.9),
    roca(0.26, 73, { fin: 49, nivel: 0.6, ruido: 0.43 }),
    ...brasas(0.13, 0.22, 15, 0.55), fuego(0.18, 123, { inicio: 0.18, ataque: 0.043, banda: 900 })),
  'carrera-de-ascuas': conjuro(0.54, 0.139, golpeInicial(165, 0.82),
    fuego(0.39, 196, { fin: 95, pulso: 17, ataque: 0.019, caida: 1.3, bandaFin: 990 }),
    ...brasas(0.11, 0.31, 19, 0.39)),
  'retroceso-igneo': conjuro(0.39, 0.125, golpeInicial(161, 0.81),
    fuego(0.22, 131, { fin: 232, ruido: 0.78, caida: 3 }),
    fuego(0.102, 91, { inicio: 0.215, banda: 800, nivel: 0.48 })),

  'cupula-de-agua': conjuro(0.58, 0.132, agua(0.085, 166, { fin: 272, ataque: 0.004, nivel: 0.69 }),
    agua(0.45, 122, { fin: 405, ataque: 0.045, caida: 1.3, fm: 0.46 }),
    ...gotas([0.036, 0.083, 0.15, 0.26, 0.37], 258, 0.35)),
  'espejo-de-marea': conjuro(0.47, 0.128, golpeInicial(240, 0.43),
    agua(0.33, 460, { fin: 376, modos: [1, 1.5, 2.02], fm: 0.24, pulso: 8 }),
    ...gotas([0.06, 0.15, 0.224], 340, 0.35)),
  'corriente-de-retorno': conjuro(0.59, 0.13, golpeInicial(178, 0.55),
    agua(0.43, 251, { fin: 137, ataque: 0.033, ruido: 0.52, pulso: 8 }),
    ...gotas([0.019, 0.074, 0.109, 0.195, 0.285, 0.39], 208)),
  'chorro-a-presion': conjuro(0.39, 0.142, golpeInicial(244, 0.64),
    agua(0.29, 223, { fin: 283, ruido: 0.7, banda: 1510, bandaFin: 800, pulso: 25, caida: 1.2 }),
    ...gotas([0.013, 0.042, 0.18, 0.245], 310, 0.33)),
  'ola-rasante': conjuro(0.68, 0.153, agua(0.095, 174, { fin: 119, ruido: 0.55, ataque: 0.005, nivel: 0.81 }),
    agua(0.53, 187, { fin: 102, ruido: 0.6, banda: 760, bandaFin: 1500, ataque: 0.097, caida: 0.9 }),
    ...gotas([0.12, 0.168, 0.207, 0.283, 0.311, 0.39, 0.48], 184, 0.48)),
  granizo: conjuro(0.78, 0.14, golpeInicial(307, 0.39),
    ...golpes([0, 0.111, 0.219, 0.332, 0.44, 0.555], i => arcano(0.125, 485 + (i % 3) * 56, {
      fin: 377 + (i % 3) * 52, ruido: 0.26, banda: 1220, ataque: 0.003, caida: 3.7,
    })), ...gotas([0.09, 0.29, 0.51], 200, 0.28)),
  'prision-de-burbuja': conjuro(0.5, 0.139, golpeInicial(212, 0.44),
    agua(0.36, 151, { fin: 387, ruido: 0.19, fm: 1.18, ataque: 0.028, caida: 1.1 }),
    ...gotas([0.045, 0.076, 0.204, 0.34], 262)),
  'latigo-de-marea': conjuro(0.39, 0.146, golpeInicial(256, 0.56),
    agua(0.18, 181, { fin: 589, ruido: 0.35, banda: 1730, caida: 1.5 }),
    agua(0.134, 420, { inicio: 0.163, fin: 124, ruido: 0.49, ataque: 0.003, nivel: 0.78 }),
    ...gotas([0.022, 0.204], 288, 0.38)),
  'deslizamiento-de-marea': conjuro(0.65, 0.127, golpeInicial(196, 0.51),
    agua(0.54, 333, { fin: 203, ruido: 0.48, banda: 1730, bandaFin: 610, ataque: 0.033, caida: 1.1 }),
    arcano(0.34, 487, { inicio: 0.13, fin: 616, nivel: 0.23, ataque: 0.046 })),
  surtidor: conjuro(0.55, 0.146, golpeInicial(157, 0.55),
    agua(0.41, 136, { fin: 486, ruido: 0.5, ataque: 0.024, caida: 1.1 }),
    ...gotas([0.026, 0.052, 0.1, 0.179, 0.243, 0.36], 253)),
  'remolino-de-arrastre': conjuro(0.71, 0.149, golpeInicial(165, 0.53),
    agua(0.57, 321, { fin: 116, ruido: 0.57, banda: 920, ataque: 0.038, pulso: 10, caida: 1.1 }),
    ...gotas([0.037, 0.102, 0.157, 0.246, 0.36, 0.405, 0.48, 0.55], 185)),

  'pantalla-de-viento': conjuro(0.53, 0.135, aire(0.081, 458, { fin: 372, ruido: 0.7, nivel: 0.54 }),
    aire(0.42, 601, { fin: 425, banda: 2540, ataque: 0.062, ruido: 0.69, caida: 1.3 })),
  contraviento: conjuro(0.34, 0.133, golpeInicial(235, 0.76),
    aire(0.24, 879, { fin: 406, banda: 2700, ruido: 0.7, ataque: 0.017, caida: 3.4 })),
  'vacio-de-impacto': conjuro(0.45, 0.128, aire(0.076, 342, { fin: 213, ruido: 0.66, nivel: 0.59, banda: 1570 }),
    aire(0.33, 770, { fin: 280, banda: 3050, bandaFin: 480, ruido: 0.72, ataque: 0.071, caida: 1 }),
    capa(0.1, 96, { inicio: 0.26, fin: 55, nivel: 0.26 })),
  'cuchilla-de-viento': conjuro(0.28, 0.146, golpeInicial(267, 0.77),
    aire(0.19, 1128, { fin: 559, banda: 3080, ruido: 0.68, ataque: 0.007, caida: 3.5 })),
  vendaval: conjuro(0.51, 0.147, golpeInicial(197, 0.82),
    aire(0.4, 524, { fin: 297, banda: 2150, bandaFin: 850, ruido: 0.87, ataque: 0.035, caida: 1.6 }),
    aire(0.26, 394, { inicio: 0.12, fin: 217, ruido: 0.85, nivel: 0.52, pulso: 17 })),
  'bumeran-de-viento': conjuro(0.84, 0.147, golpeInicial(260, 0.74),
    aire(0.39, 877, { fin: 361, ruido: 0.69, pulso: 18, caida: 1.1 }),
    aire(0.43, 326, { inicio: 0.29, fin: 940, ruido: 0.68, pulso: 22, ataque: 0.09, caida: 0.95 })),
  'agujas-de-cefiro': conjuro(0.29, 0.141, golpeInicial(294, 0.65),
    ...golpes([0, 0.011, 0.023], i => aire(0.17, 797 + i * 196, {
      fin: 487 + i * 130, ruido: 0.56, banda: 2880, nivel: 0.55, caida: 3.5,
    }))),
  tornado: conjuro(0.75, 0.162, aire(0.092, 480, { fin: 289, ruido: 0.67, nivel: 0.72, banda: 1440 }),
    aire(0.64, 340, { fin: 627, ruido: 0.88, ataque: 0.062, banda: 1950, pulso: 14, caida: 1.1 }),
    aire(0.4, 693, { inicio: 0.23, fin: 303, pulso: 11, ataque: 0.06, nivel: 0.54 })),
  'rayo-de-tormenta': conjuro(0.5, 0.188, golpeInicial(251, 0.85),
    aire(0.19, 236, { fin: 107, banda: 3210, bandaFin: 860, fm: 2.6, ruido: 0.72, ataque: 0.003 }),
    ...golpes([0.037, 0.075, 0.11], i => aire(0.108, 446 - i * 86, {
      ruido: 0.82, ataque: 0.0025, nivel: 0.63 - i * 0.11, banda: 2200,
    })), roca(0.34, 78, { inicio: 0.047, nivel: 0.42, caida: 2.3 })),
  dash: conjuro(0.24, 0.122, golpeInicial(227, 0.74),
    aire(0.155, 595, { fin: 295, ruido: 0.86, banda: 1830, bandaFin: 920, caida: 2.8 })),
  'brinco-de-aire': conjuro(0.44, 0.128, golpeInicial(203, 0.71),
    aire(0.31, 391, { fin: 753, ruido: 0.69, ataque: 0.025, caida: 1.2 }),
    capa(0.104, 119, { fin: 207, nivel: 0.36 })),

  'cupula-de-terra': conjuro(0.59, 0.146, golpeInicial(102, 0.43),
    roca(0.42, 93, { fin: 60, caida: 1.6, pulso: 7 }),
    roca(0.27, 145, { inicio: 0.21, fin: 94, nivel: 0.63, ruido: 0.5 })),
  'muro-de-terra': conjuro(0.54, 0.155, golpeInicial(127, 0.48),
    roca(0.42, 87, { fin: 133, ataque: 0.025, caida: 1.3, ruido: 0.6, bandaFin: 460 }),
    roca(0.22, 108, { inicio: 0.17, nivel: 0.82 })),
  'armado-de-arcilla': conjuro(0.34, 0.126, golpeInicial(118, 0.47),
    roca(0.24, 136, { fin: 95, ruido: 0.58, banda: 490, caida: 2.2 }),
    roca(0.11, 186, { inicio: 0.11, nivel: 0.53, modos: [1, 1.28] })),
  'golem-de-piedra': conjuro(0.63, 0.153, golpeInicial(115, 0.46),
    ...golpes([0, 0.123, 0.29], i => roca(0.22, 143 - i * 25, {
      fin: 116 - i * 21, nivel: 0.77 + i * 0.17, ruido: 0.44, caida: 1.8,
    }))),
  'estaca-de-roca': conjuro(0.41, 0.158, golpeInicial(158, 0.48),
    roca(0.31, 163, { fin: 83, ruido: 0.41, banda: 1050, caida: 2.7 })),
  'fractura-sismica': conjuro(0.74, 0.177, golpeInicial(87, 0.49),
    roca(0.61, 81, { fin: 48, ruido: 0.57, banda: 550, caida: 1.15, pulso: 23 }),
    ...golpes([0.057, 0.176, 0.31, 0.455], i => roca(0.17, 170 - 19 * i, {
      nivel: 0.41, banda: 980, ruido: 0.55,
    }))),
  'derrumbe-dirigido': conjuro(0.71, 0.171, golpeInicial(107, 0.46),
    ...golpes([0, 0.071, 0.18, 0.24, 0.28, 0.39, 0.46], i => roca(0.19, 157 - i * 13, {
      nivel: 0.47 + i * 0.07, ruido: 0.5, fin: 110 - i * 9, banda: 1050 - i * 83,
    }))),
  'metralla-de-guijarros': conjuro(0.66, 0.146, golpeInicial(168, 0.45),
    ...golpes([0, 0.125, 0.249, 0.374], i => roca(0.18, 172 + i * 9, {
      fin: 128, banda: 1210, ruido: 0.39, ataque: 0.003, caida: 3,
    }))),
  'penasco-rodante': conjuro(0.85, 0.173, golpeInicial(98, 0.46),
    roca(0.69, 107, { fin: 64, ruido: 0.49, pulso: 12, caida: 0.8 }),
    ...golpes([0, 0.15, 0.281, 0.399, 0.505, 0.596, 0.675], i => roca(0.145, 118 - i * 8, {
      fin: 83 - i * 5, nivel: 0.45 + i * 0.06, ruido: 0.51, caida: 2.7,
    }))),
  'escalera-de-piedra': conjuro(0.59, 0.14, golpeInicial(124, 0.45),
    ...golpes([0, 0.083, 0.17, 0.26, 0.355], i => roca(0.14, 104 + i * 19, { ruido: 0.35, caida: 2.7 }))),
  'pilar-ascendente': conjuro(0.61, 0.155, { ...golpeInicial(110, 0.43), nivel: 0.54 },
    roca(0.48, 75, { fin: 173, ataque: 0.055, ruido: 0.5, caida: 1.1, pulso: 16 }),
    roca(0.17, 127, { inicio: 0.29, ruido: 0.47, nivel: 0.62 })),

  'dardo-arcano': conjuro(0.17, 0.077, arcano(0.108, 502, { fin: 321, ataque: 0.004, caida: 3.9 })),
  'saeta-arcana': conjuro(0.23, 0.097, arcano(0.16, 492, { fin: 632, fm: 0.6 }),
    capa(0.09, 197, { nivel: 0.41, fin: 131 })),
  'esquirlas-arcanas': conjuro(0.21, 0.085, arcano(0.123, 461, { fin: 297, caida: 3.1 }),
    ...golpes([0.016, 0.044], i => arcano(0.108, 617 + i * 104, { nivel: 0.43, caida: 3.7 }))),
  'egida-arcana': conjuro(0.35, 0.111, arcano(0.265, 333, { fin: 443, ataque: 0.011, fm: 0.4 }),
    arcano(0.18, 514, { inicio: 0.047, nivel: 0.41 })),
  'egida-partida': conjuro(0.39, 0.119, arcano(0.3, 246, { fin: 287, fm: 0.56 }),
    ...golpes([0.019, 0.084], i => arcano(0.16, 430 - i * 68, { nivel: 0.55 }))),
  'egida-viva': conjuro(0.43, 0.112, arcano(0.33, 365, { fin: 474, pulso: 9, caida: 1.7 }),
    arcano(0.18, 556, { inicio: 0.146, fin: 642, nivel: 0.47 })),
}));

export function prepararLanzamiento(id: string, semilla = semillaDe(id)): Generator<void, Float32Array> | undefined {
  const receta = recetas.get(id);
  return receta && sintetizar(receta, semilla);
}

export function sintetizarLanzamiento(id: string, semilla = semillaDe(id)): Float32Array | undefined {
  const trabajo = prepararLanzamiento(id, semilla);
  return trabajo && completar(trabajo);
}
