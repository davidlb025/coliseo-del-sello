// Fichas de los ataques de jefe. `hechizoPorId` las encuentra, pero no están en el catálogo ni se equipan.
// Las cifras de daño son a multiplicador 1: la ronda las escala.
import type { Elemento, Hechizo, HechizoId } from '../../contratos';

const ataque = (
  id: HechizoId, nombre: string, elemento: Elemento, dano: number, fijos: Record<string, number> = {},
): Hechizo => ({
  id, nombre, elemento, categoria: 'ofensiva', descripcion: '', contrarrestes: '', base: { recarga: 0, dano }, fijos,
});

export const ATAQUES_MONSTRUO: Hechizo[] = [
  ataque('onda-del-coloso', 'Pisotón', 'tierra', 30),
  ataque('roca-del-coloso', 'Roca del coloso', 'tierra', 32),
  ataque('embestida-del-coloso', 'Embestida del coloso', 'tierra', 40),
  ataque('lluvia-del-coloso', 'Lluvia de piedras', 'tierra', 22),
  ataque('aliento-de-dragon', 'Aliento de brasas', 'fuego', 11),
  ataque('coletazo-de-dragon', 'Coletazo', 'fuego', 28),
  ataque('embestida-de-dragon', 'Embestida del dragón', 'fuego', 36),
  ataque('bola-de-dragon', 'Bola de fuego', 'fuego', 24),
  ataque('poza-de-dragon', 'Poza de brasas', 'fuego', 6),
  ataque('aliento-de-tormenta', 'Aliento de tormenta', 'aire', 10),
  ataque('coletazo-de-tormenta', 'Coletazo de tormenta', 'aire', 26),
  ataque('embestida-de-tormenta', 'Embestida de tormenta', 'aire', 36),
  ataque('bola-de-tormenta', 'Bola de viento', 'aire', 22),
  ataque('rayo-del-cielo', 'Rayo del cielo', 'aire', 30),
  ataque('tornado-de-tormenta', 'Tornado de tormenta', 'aire', 8),
  ataque('ola-de-la-archimaga', 'Gran ola', 'agua', 30),
];
