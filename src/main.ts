import Phaser from 'phaser';
import { Juego, guardarAhora } from './game.ts';
import { ui } from './ui.ts';
import './ui.css';

const juego = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'juego',
  pixelArt: true,
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  physics: { default: 'arcade' },
  // La segunda instancia son los interiores; la región de fuera queda en pausa.
  scene: [new Juego('juego'), new Juego('interior')],
});

ui.iniciar(juego, () => guardarAhora(juego));

// Solo en desarrollo: permite inspeccionar la partida desde la consola.
if (import.meta.env.DEV) Object.assign(window, { juego });
