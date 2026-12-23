import type * as THREE from 'three';
import type { Contexto } from '../efectos/base';
import type { EstadoMonstruo } from '../../contratos';

export type Fase = 'aviso' | 'activa' | 'recupera';
/** Lo que el gestor necesita de cada monstruo dibujado. */
export interface FiguraMonstruo {
  grupo: THREE.Group;
  malla: THREE.SkinnedMesh;
  /** Hueso de la cabeza, si echa aliento. */
  boca?: THREE.Bone;
  tormenta?: boolean;
  animar(e: EstadoMonstruo, dt: number, c: Contexto): void;
  golpear(cantidad: number): void;
  furia(): void;
  /** Opacidad: 1 = opaco. Los ojos y las grietas se ven siempre. */
  velar(alfa: number): void;
  /** Ha soltado un proyectil. */
  lanza(): void;
}
