import type { Categoria, Elemento, Equipo, Estadistica, HechizoId, Modificador, Prenda, Ranura } from '../contratos';

type Filtro = { elemento?: Elemento; categoria?: Categoria; hechizo?: HechizoId };

const m = (estadistica: Estadistica, porcentaje: number, filtro: Filtro = {}): Modificador => ({
  estadistica,
  porcentaje,
  ...filtro,
});

const p = (
  id: string,
  nombre: string,
  ranura: Ranura,
  elemento: Elemento | null,
  textoBonificacion: string,
  textoPenalizacion: string,
  modificadores: Modificador[],
): Prenda => ({ id, nombre, ranura, elemento, textoBonificacion, textoPenalizacion, modificadores });

const fuego: Filtro = { elemento: 'fuego' };
const agua: Filtro = { elemento: 'agua' };
const aire: Filtro = { elemento: 'aire' };
const tierra: Filtro = { elemento: 'tierra' };
const ataque = (elemento: Elemento): Filtro => ({ elemento, categoria: 'ofensiva' });
const defensa = (elemento: Elemento): Filtro => ({ elemento, categoria: 'defensiva' });
const movimiento = (elemento: Elemento): Filtro => ({ elemento, categoria: 'movimiento' });
const solo = (hechizo: HechizoId): Filtro => ({ hechizo });

export const PRENDAS: Prenda[] = [
  p('sombrero-liso', 'Sombrero liso', 'sombrero', null, 'Sin bonificación.', 'Sin penalización.', []),
  p('visera-de-basalto', 'Visera de basalto', 'sombrero', 'tierra',
    'Proyectiles de Tierra viajan un 50 % más rápido.', 'Proyectiles de Aire viajan un 15 % más lento.',
    [m('velocidadProyectil', 0.5, tierra), m('velocidadProyectil', -0.15, aire)]),
  p('gorro-de-la-brasa', 'Gorro de la brasa', 'sombrero', 'fuego',
    'Preparación de Fuego un 20 % más corta.', 'Preparación de Tierra un 15 % más larga.',
    [m('preparacion', -0.2, fuego), m('preparacion', 0.15, tierra)]),
  p('capucha-de-espuma', 'Capucha de espuma', 'sombrero', 'agua',
    'El estado Mojado de tus hechizos de Agua dura un 20 % más.', 'Proyectiles de Fuego viajan un 15 % más lento.',
    [m('duracionEstado', 0.2, agua), m('velocidadProyectil', -0.15, fuego)]),
  p('sombrero-del-poniente', 'Sombrero del poniente', 'sombrero', 'aire',
    'Proyectiles de Aire viajan un 20 % más rápido.', 'Preparación de Fuego un 15 % más larga.',
    [m('velocidadProyectil', 0.2, aire), m('preparacion', 0.15, fuego)]),
  p('corona-de-escoria', 'Corona de escoria', 'sombrero', 'fuego',
    'Reduce un 25 % el ángulo de Ráfaga de Fuego.', 'Proyectiles de Tierra viajan un 10 % más lento.',
    [m('dispersion', -0.25, solo('rafaga-de-fuego')), m('velocidadProyectil', -0.1, tierra)]),
  p('capucha-de-sirga', 'Capucha de sirga', 'sombrero', 'agua',
    'El aviso de Remolino de arrastre se acorta un 20 %.', 'Lanza solar tarda un 15 % más en prepararse.',
    [m('preparacion', -0.2, solo('remolino-de-arrastre')), m('preparacion', 0.15, solo('lanza-solar'))]),
  p('yelmo-de-estratos', 'Yelmo de estratos', 'sombrero', 'tierra',
    'Acorta un 20 % el aviso de Fractura sísmica.', 'Las defensas de Agua tardan un 12 % más en recargar.',
    [m('preparacion', -0.2, solo('fractura-sismica')), m('recarga', 0.12, defensa('agua'))]),
  p('birrete-de-vendaval', 'Birrete de vendaval', 'sombrero', 'aire',
    'Alarga un 15 % el alcance de Vendaval.', 'Chorro a presión pierde un 15 % de alcance.',
    [m('alcance', 0.15, solo('vendaval')), m('alcance', -0.15, solo('chorro-a-presion'))]),

  p('ropaje-liso', 'Ropaje liso', 'ropaje', null, 'Sin bonificación.', 'Sin penalización.', []),
  p('tunica-del-pedernal', 'Túnica del pedernal', 'ropaje', 'tierra',
    'Ataques de Tierra infligen un 18 % más de daño.', 'Ataques de Agua infligen un 12 % menos de daño.',
    [m('dano', 0.18, ataque('tierra')), m('dano', -0.12, ataque('agua'))]),
  p('manto-del-horno', 'Manto del horno', 'ropaje', 'fuego',
    'Ataques de Fuego infligen un 15 % más de daño.', 'Ataques de Tierra infligen un 10 % menos de daño.',
    [m('dano', 0.15, ataque('fuego')), m('dano', -0.1, ataque('tierra'))]),
  p('toga-de-la-marea', 'Toga de la marea', 'ropaje', 'agua',
    'Las estructuras de Agua empiezan con un 25 % más de PE.', 'Las estructuras de Tierra empiezan con un 15 % menos de PE.',
    [m('estructura', 0.25, agua), m('estructura', -0.15, tierra)]),
  p('capa-de-las-corrientes', 'Capa de las corrientes', 'ropaje', 'aire',
    'Las defensas de Aire recargan un 18 % antes.', 'Las defensas de Agua tardan un 15 % más en recargar.',
    [m('recarga', -0.18, defensa('aire')), m('recarga', 0.15, defensa('agua'))]),
  p('abrigo-de-la-fragua', 'Abrigo de la fragua', 'ropaje', 'fuego',
    'Las defensas de Fuego tardan un 15 % menos en recargar.', 'Las defensas de Aire tardan un 15 % más en recargar.',
    [m('recarga', -0.15, defensa('fuego')), m('recarga', 0.15, defensa('aire'))]),
  p('jubon-de-las-esclusas', 'Jubón de las esclusas', 'ropaje', 'agua',
    'Los ataques de Agua infligen un 16 % más de daño.', 'Los ataques de Fuego infligen un 12 % menos de daño.',
    [m('dano', 0.16, ataque('agua')), m('dano', -0.12, ataque('fuego'))]),
  p('coraza-de-adobe', 'Coraza de adobe', 'ropaje', 'tierra',
    'Las estructuras de Tierra empiezan con un 20 % más de PE.', 'Las defensas de Agua tardan un 15 % más en recargar.',
    [m('estructura', 0.2, tierra), m('recarga', 0.15, defensa('agua'))]),
  p('capa-del-cielo-abierto', 'Capa del cielo abierto', 'ropaje', 'aire',
    'Los ataques de Aire infligen un 14 % más de daño.', 'Los ataques de Tierra infligen un 12 % menos de daño.',
    [m('dano', 0.14, ataque('aire')), m('dano', -0.12, ataque('tierra'))]),

  p('botas-lisas', 'Botas lisas', 'botas', null, 'Sin bonificación.', 'Sin penalización.', []),
  p('botas-de-cantera', 'Botas de cantera', 'botas', 'tierra',
    'El movimiento de Tierra recarga un 15 % antes.', 'El movimiento de Aire tarda un 15 % más en recargar.',
    [m('recarga', -0.15, movimiento('tierra')), m('recarga', 0.15, movimiento('aire'))]),
  p('grebas-de-ascua', 'Grebas de ascua', 'botas', 'fuego',
    'Los desplazamientos propios de Fuego recorren un 20 % más.', 'Los desplazamientos propios de Agua recorren un 15 % menos.',
    [m('desplazamiento', 0.2, fuego), m('desplazamiento', -0.15, agua)]),
  p('botas-de-ribera', 'Botas de ribera', 'botas', 'agua',
    'El movimiento de Agua recarga un 15 % antes.', 'El movimiento de Fuego tarda un 15 % más en recargar.',
    [m('recarga', -0.15, movimiento('agua')), m('recarga', 0.15, movimiento('fuego'))]),
  p('botas-de-pluma', 'Botas de pluma', 'botas', 'aire',
    'Los desplazamientos propios de Aire recorren un 15 % más.', 'El movimiento de Tierra tarda un 15 % más en recargar.',
    [m('desplazamiento', 0.15, aire), m('recarga', 0.15, movimiento('tierra'))]),
  p('botas-de-tizon', 'Botas de tizón', 'botas', 'fuego',
    'El movimiento de Fuego tarda un 15 % menos en recargar.', 'El desplazamiento de los hechizos de Aire se reduce un 15 %.',
    [m('recarga', -0.15, movimiento('fuego')), m('desplazamiento', -0.15, aire)]),
  p('sandalias-del-canal', 'Sandalias del canal', 'botas', 'agua',
    'Deslizamiento de marea recorre un 20 % más y Surtidor corrige un 20 % más.', 'El movimiento de Tierra tarda un 15 % más en recargar.',
    [m('desplazamiento', 0.2, solo('deslizamiento-de-marea')), m('desplazamiento', 0.2, solo('surtidor')),
      m('recarga', 0.15, movimiento('tierra'))]),
  p('botas-de-arcilla-cocida', 'Botas de arcilla cocida', 'botas', 'tierra',
    'Escalera de piedra y Pilar ascendente te elevan un 20 % más.', 'El movimiento de Agua tarda un 15 % más en recargar.',
    [m('elevacion', 0.2, solo('escalera-de-piedra')), m('elevacion', 0.2, solo('pilar-ascendente')),
      m('recarga', 0.15, movimiento('agua'))]),
  p('botines-de-la-rafaga', 'Botines de la ráfaga', 'botas', 'aire',
    'El movimiento de Aire tarda un 15 % menos en recargar.', 'El movimiento de Fuego tarda un 15 % más en recargar.',
    [m('recarga', -0.15, movimiento('aire')), m('recarga', 0.15, movimiento('fuego'))]),
];

export function prendaPorId(id: string): Prenda | undefined {
  return PRENDAS.find((prenda) => prenda.id === id);
}

/** Multiplicadores del conjunto: a los hechizos de su elemento y a los de los otros tres. */
export const CONJUNTO: { estadistica: Estadistica; propio: number; otros: number }[] = [
  { estadistica: 'dano', propio: 0.15, otros: -0.15 },
  { estadistica: 'recarga', propio: -0.12, otros: 0.12 },
  { estadistica: 'velocidadProyectil', propio: 0.15, otros: -0.1 },
  { estadistica: 'estructura', propio: 0.15, otros: -0.15 },
  { estadistica: 'desplazamiento', propio: 0.1, otros: -0.1 },
  { estadistica: 'elevacion', propio: 0.1, otros: -0.1 },
];

/** Piezas de cada elemento entre sombrero, ropaje y botas. El báculo no tiene elemento. */
export function piezasPorElemento(equipo: Pick<Equipo, Ranura>): Partial<Record<Elemento, Ranura[]>> {
  const piezas: Partial<Record<Elemento, Ranura[]>> = {};
  for (const ranura of ['sombrero', 'ropaje', 'botas'] as const) {
    const elemento = prendaPorId(equipo[ranura])?.elemento;
    if (elemento) (piezas[elemento] ??= []).push(ranura);
  }
  return piezas;
}

/** El elemento del conjunto completo, o null si las tres prendas no coinciden. */
export function conjuntoActivo(equipo: Pick<Equipo, Ranura>): Elemento | null {
  const completo = Object.entries(piezasPorElemento(equipo)).find(([, ranuras]) => ranuras.length === 3);
  return completo ? (completo[0] as Elemento) : null;
}
