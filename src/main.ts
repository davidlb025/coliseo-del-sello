import './ui/tema.css';
import './ui/estilos.css';
import './ui/coliseo.css';
import { HECHIZOS } from './datos/hechizos';
import { crearRenderPartida } from './render/partida';
import { crearSimulacion } from './sim';
import { iniciar } from './ui/app';

const app = document.querySelector<HTMLElement>('#app');
if (app) {
  iniciar(app, { hechizos: HECHIZOS, crearSimulacion, crearRenderPartida });
  // En el coliseo el clic derecho pone la égida: no debe abrir el menú del navegador.
  document.addEventListener('contextmenu', (e) => {
    if (e.target instanceof Element && e.target.closest('.partida')) e.preventDefault();
  });
}
