import type { Enfoque, Equipo, Hechizo, HechizoId } from '../../contratos';
import type { Partida } from '../../progreso';

/** Qué parte del mago se mira; 'lanzar' se aparta para ver también al muñeco. */
export type ParteEscena = Enfoque | 'lanzar';
export type TipoMiniatura = 'personaje' | 'sombrero' | 'ropaje' | 'botas' | 'baculo';

export interface Contexto {
  equipo: Equipo;
  hechizos: Hechizo[];
  /** Solo en el Coliseo: limita prendas, báculos y básicos a lo desbloqueado. */
  partida?: Partida;
  /** Guarda el equipo y vuelve a pintar la pantalla y el escenario. */
  cambiar(): void;
  /** El escenario enseña el equipo con estos cambios, sin guardarlos; `null` vuelve a lo puesto. */
  probar(cambio: Partial<Equipo> | null): void;
  /** Dónde queda una parte del mago, en píxeles de ventana; `null` si no se ve. */
  ancla(parte: 'sombrero' | 'ropaje' | 'botas'): { x: number; y: number } | null;
  /**
   * Encuadra al mago en la zona libre de la pantalla: el elemento `[data-hueco]` de la pantalla si lo hay
   * y, si no, el del armazón. El armazón mide; la pantalla solo dice la parte.
   */
  encuadrar(parte: ParteEscena): void;
  /** Imagen (URL para `<img>`, fondo transparente). Reserva un hueco del mismo tamaño mientras llega. */
  miniatura(tipo: TipoMiniatura, id: string, lado: number): Promise<string>;
  /** El mago lanza ese hechizo en el escenario; `null` para parar. */
  lanzarVista(hechizo: HechizoId | null): void;
  /** @deprecated Usa `encuadrar`. */
  enfocar(enfoque: Enfoque): void;
}

/** Pinta el contenido de una pantalla dentro de `panel`, que llega vacío. */
export type Pantalla = (panel: HTMLElement, ctx: Contexto) => void;
