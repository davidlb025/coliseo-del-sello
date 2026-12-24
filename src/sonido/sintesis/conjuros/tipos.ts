import type { Toma } from '../taller';

export interface Pieza {
  /** Segundos de sitio; el silencio que sobre al final se recorta. En los bucles, la vuelta exacta. */
  largo: number;
  /** Volumen percibido del momento más fuerte (en los bucles, medio). */
  db: number;
  /** Tomas distintas de verdad, para lo que se oye a menudo. */
  versiones?: number;
  /** Un solo canal. Los bucles y lanzamientos son estéreo si no se dice; lo que suena en un punto, siempre mono. */
  mono?: boolean;
  /** Bucles con compás: empiezan siempre por el principio, a la vez que el dibujo. */
  compas?: boolean;
  /** Dibuja el sonido. Cede entre capas para no parar el juego si no hay Worker. */
  hacer(t: Toma, version: number): Iterable<void>;
}

export interface Conjuro {
  /** Solo los que se cargan: acaba justo cuando sale el hechizo. */
  carga?: Pieza;
  /** Falta solo en los ataques de jefe, que ya suenan con su acción. */
  lanzar?: Pieza;
  /** Lo que ha invocado ataca por su cuenta. */
  tiro?: Pieza;
  /** Acaba el aviso y prende, se arma o brota. */
  brota?: Pieza;
  impacto?: Pieza;
  bucle?: Pieza;
  /** Cómo se deshace lo que permanece. */
  final?: Pieza;
  /** Detiene algo. */
  para?: Pieza;
  /** Se rompe o se acaba una defensa. */
  rompe?: Pieza;
}
