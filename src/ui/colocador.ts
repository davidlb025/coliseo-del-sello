// Lleva al escenario el tamaño del lienzo y el hueco del mago. Redimensionar coloca la cámara de golpe (y vacía
// el lienzo), así que solo se hace cuando el tamaño cambia de verdad: al cambiar de parte, la cámara viaja.
import type { Escenario, Hueco, ParteEscenario } from '../render/escenario';

type Colocable = Pick<Escenario, 'redimensionar' | 'encuadrar'>;

export function crearColocador(): (escenario: Colocable, ancho: number, alto: number, parte: ParteEscenario, hueco: Hueco) => void {
  let de: Colocable | null = null;
  let medida = '';
  return (escenario, ancho, alto, parte, hueco) => {
    const ahora = `${ancho}×${alto}`;
    // Un escenario recién tomado se mide siempre.
    if (escenario !== de || ahora !== medida) escenario.redimensionar(ancho, alto);
    de = escenario;
    medida = ahora;
    escenario.encuadrar(parte, hueco);
  };
}
