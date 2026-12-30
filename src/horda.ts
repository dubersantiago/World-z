// La horda que tapa el paso del bosque y la sirena que la aleja.
import { BARRERA_X, CAMINO_Y, CASILLA } from './map.ts';
import type { Punto } from './rules.ts';

export const SIRENA = {
  /** Margen para apartarte antes de que suene. */
  arranque: 4000,
  dura: 45000,
  /** A qué distancia de la torre acuden los demás zombies, en píxeles. */
  alcance: 600,
};

/** Casillas donde se planta cada uno de la horda. */
export const PUESTOS: [number, number][] = [46, 47, 48, 49].flatMap((x): [number, number][] => [[x, CAMINO_Y], [x, CAMINO_Y + 1]]);

const PASO: Punto = { x: (BARRERA_X + 0.5) * CASILLA, y: (CAMINO_Y + 1) * CASILLA };

/** Con dos o más de la horda cerca del hueco no hay quien pase. */
export const pasoTapado = (horda: Punto[]) =>
  horda.filter((z) => Math.hypot(z.x - PASO.x, z.y - PASO.y) < CASILLA * 3.5).length >= 2;
