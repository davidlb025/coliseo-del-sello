// Los textos de los errores, para el cliente real y el de mentira.
import type { CodigoError } from './tipos';

export const MENSAJES: Record<CodigoError, string> = {
  'servidor-apagado': 'No hay servidor. Arráncalo con «npm run servidor» y vuelve a intentarlo.',
  version: 'El juego ha cambiado. Recarga la página para jugar online.',
  'conexion-perdida': 'Se ha perdido la conexión.',
  'servidor-lleno': 'El servidor está lleno. Prueba dentro de un rato.',
  'codigo-no-valido': 'Ese código no es de ninguna sala.',
  'sala-llena': 'La sala ya está completa.',
  'sala-en-combate': 'Están en pleno combate. Prueba en un momento.',
  'demasiados-intentos': 'Demasiados intentos. Espera un momento.',
  nombre: 'El nombre tiene que tener de 3 a 16 letras o números.',
  equipo: 'El servidor no admite ese equipo.',
  'sala-cerrada': 'La sala se ha cerrado.',
  'otra-pestana': 'La partida está abierta en otra pestaña.',
  'rival-no-llego': 'No todos llegaron a tiempo: se ha cancelado sin ganador.',
  'no-estabas-listo': 'No estabas listo a tiempo y has salido de la sala. Tus cambios están guardados.',
  'rival-no-se-preparo': 'Tu rival no se preparó a tiempo. Buscando otro.',
  'empezo-sin-ti': 'El combate ha empezado sin ti: tu arena no estaba montada a tiempo.',
  'sitio-perdido': 'Has estado demasiado tiempo sin conexión y has perdido tu sitio en la sala. Puedes volver a entrar con el código.',
  'sitio-perdido-rapida': 'Has estado demasiado tiempo sin conexión y has perdido tu sitio en la sala.',
  'servidor-reiniciado': 'El servidor se ha reiniciado y las salas en curso se han perdido. Vuelve a entrar en un momento.',
  'combate-perdido': 'Has estado demasiado tiempo sin conexión y has perdido tu sitio en el combate.',
};
