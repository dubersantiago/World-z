// Reproducción de sonidos. El ambiente y el latido son únicos para todo el juego.
import type Phaser from 'phaser';
import { SONIDOS, type Sonido } from './sonidos.ts';

export function cargarSonidos(escena: Phaser.Scene) {
  for (const nombre of SONIDOS) escena.load.audio(nombre, `sounds/${nombre}.wav`);
}

/** Un efecto suelto. `variar` cambia un poco el tono para que no suene siempre igual. */
export function sonar(escena: Phaser.Scene, nombre: Sonido, volumen = 1, variar = 0) {
  if (escena.sound.locked || volumen <= 0.02) return;
  escena.sound.play(nombre, { volume: Math.min(1, volumen), rate: 1 + (Math.random() * 2 - 1) * variar });
}

const bucles = new Map<string, Phaser.Sound.BaseSound>();

function poner(escena: Phaser.Scene, canal: string, nombre: Sonido | null, volumen: number) {
  const actual = bucles.get(canal);
  if (actual?.key === nombre) return;
  actual?.destroy();
  bucles.delete(canal);
  if (!nombre) return;
  const sonido = escena.sound.add(nombre, { loop: true, volume: volumen });
  sonido.play();
  bucles.set(canal, sonido);
}

export const ambiente = (escena: Phaser.Scene, nombre: Sonido | null) => poner(escena, 'ambiente', nombre, 0.5);
export const latido = (escena: Phaser.Scene, activo: boolean) => poner(escena, 'latido', activo ? 'latido' : null, 0.8);

/** Quita ambiente y latido, para que la siguiente partida los vuelva a poner. */
export function callar() {
  callarVoz();
  for (const sonido of bucles.values()) sonido.destroy();
  bucles.clear();
}

let voz: Phaser.Sound.BaseSound | null = null;

/** El murmullo de Nora. Nunca se pisa consigo misma. */
export function hablar(escena: Phaser.Scene) {
  callarVoz();
  if (escena.sound.locked) return;
  voz = escena.sound.add(`voz${1 + Math.floor(Math.random() * 3)}`);
  voz.play({ volume: 0.45 });
}

export function callarVoz() {
  voz?.destroy();
  voz = null;
}
