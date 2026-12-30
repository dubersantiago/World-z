// La partida guardada en este navegador, y cómo se rehace el mapa al cargarla.
import type { EstadoElias } from './elias.ts';
import { nuevoAvance, type Avance } from './objetivos.ts';
import { CASILLA, INICIO, type Region } from './map.ts';

/** Lo que se conserva al pasar de una región a otra. */
export interface Estado {
  region: number;
  minutos: number;
  energia: number;
  vida: number;
  madera: number;
  avance: Avance;
  /** Aún no has salido de casa. */
  prologo: boolean;
  noticia: boolean;
  hachaMano: boolean;
  radio: boolean;
  /** Mensajes de Nora ya oídos. */
  oidos: string[];
  /** Objetos perdidos encontrados. */
  secretos: string[];
  elias: EstadoElias;
  /** Tienes la llave de la barca. */
  llave: boolean;
}

export interface Partida {
  estado: Estado;
  /** Posición fuera: si guardaste dentro de un edificio, la de su puerta. */
  jugador: { x: number; y: number };
  sigilo: boolean;
  /** Dónde va Elías, si te sigue. */
  elias?: { x: number; y: number; vida: number };
  /** `puesto` es el sitio de los que forman la horda. */
  zombies: { x: number; y: number; aspecto: string; mirada: number; puesto?: number }[];
}

const CLAVE = 'worldz.partida';
/** Súbela si cambia la forma de la partida o los mapas: las viejas se descartan. */
const VERSION = 3;

export function leerPartida(): Partida | null {
  try {
    const { v, ...partida } = JSON.parse(localStorage.getItem(CLAVE) ?? '') as Partida & { v: number };
    const region = partida.estado.region;
    const valida = v === VERSION && Number.isInteger(region) && region >= 0 && region < 5 && Array.isArray(partida.estado.avance.cambios);
    if (valida) return partida;
    return (v === 1 || v === 2) && Array.isArray(partida.estado.avance.cambios) ? actualizar(partida, v) : null;
  } catch {
    return null;
  }
}

/** La 2 cambió el bosque y la 3 la ciénaga: ahí se empieza la región de nuevo, sin perder lo demás. */
function actualizar(vieja: Partida, version: number): Partida {
  const { region } = vieja.estado;
  if (!(region === 3 || (region === 1 && version === 1))) return vieja;
  return {
    ...vieja,
    estado: { ...vieja.estado, avance: nuevoAvance() },
    jugador: { x: (INICIO.x + 0.5) * CASILLA, y: (INICIO.y + 0.5) * CASILLA },
    zombies: [],
  };
}

export function guardarPartida(partida: Partida) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ v: VERSION, ...partida }));
  } catch {
    // Sin almacenamiento (navegación privada) no hay guardado.
  }
}

export function borrarPartida() {
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    // Nada que borrar.
  }
}

// ---------- Cambios en el mapa ----------

export type Cambio = 'caja' | 'tala';

/** `lugar` es '' fuera, o las coordenadas del edificio. */
export const anotarCambio = (lugar: string, x: number, y: number, que: Cambio) => `${lugar}|${x},${y}|${que}`;

/** Rehace cajas abiertas y árboles talados. Devuelve las casillas con tocón. */
export function aplicarCambios(region: Region, cambios: string[], lugar: string) {
  const tocones: { x: number; y: number }[] = [];
  for (const cambio of cambios) {
    const [donde, casilla, que] = cambio.split('|');
    if (donde !== lugar) continue;
    const [x, y] = casilla.split(',').map(Number);
    if (que === 'caja') region.objetos[y][x] = 'caja_abierta';
    else {
      region.objetos[y][x] = null;
      tocones.push({ x, y });
    }
  }
  return tocones;
}

/** El paso hacia el este, ya resuelto. */
export function abrirPaso(region: Region) {
  region.suelo.forEach((fila) =>
    fila.forEach((s, x) => {
      if (s === 'puente_roto') fila[x] = 'puente';
    }),
  );
  region.objetos.forEach((fila) =>
    fila.forEach((o, x) => {
      if (o === 'porton') fila[x] = null;
    }),
  );
}
