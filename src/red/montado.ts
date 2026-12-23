// Cuándo se dice «montado» al servidor. La pestaña a la vista solo se exige para empezar un combate: quien ya
// está dentro y recupera la red con la arena montada no puede perder por tenerla escondida.
import type { Situacion } from './tipos';

export const puedeDecirMontado = (en: Situacion['en'], montada: boolean, visible: boolean): boolean =>
  montada && (en === 'duelo' || (en === 'presentacion' && visible));
