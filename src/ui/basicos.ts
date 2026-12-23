/** Lo que la ficha cuenta de un básico además de su tabla: para qué sirve y la curación. */
import type { Hechizo } from '../contratos';
import { numero } from './textos';

export const PARA_QUE: Record<string, string> = {
  'dardo-arcano': 'Equilibrado y fiable.',
  'saeta-arcana': 'A distancia: pega fuerte, fallar cuesta.',
  'esquirlas-arcanas': 'De cerca: tres trozos en abanico.',
  'egida-arcana': 'Para el golpe entero.',
  'egida-partida': 'Aguanta más, pero deja pasar parte.',
  'egida-viva': 'Se cura sola si evitas golpes.',
};

export const curaBasico = (x: Hechizo): string | null =>
  x.fijos.cura ? `+${numero(x.fijos.cura)} PE/s tras ${numero(x.fijos.espera)} s sin golpes` : null;
