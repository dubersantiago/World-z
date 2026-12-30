// Comportamiento de un zombie, sin dependencias de Phaser.
import type { Modo, Punto } from './rules.ts';

export type EstadoZombie = 'quieto' | 'vagar' | 'alerta' | 'perseguir' | 'investigar' | 'buscar' | 'aturdido';

export const RAPIDEZ: Record<EstadoZombie, number> = {
  quieto: 0, vagar: 30, alerta: 0, perseguir: 125, investigar: 65, buscar: 0, aturdido: 0,
};

export interface Cerebro {
  estado: EstadoZombie;
  /** De 0 a 1. Al llegar a 1 empieza la persecución. */
  sospecha: number;
  mirada: number;
  /** Ángulo alrededor del cual mira cuando está parado. */
  base: number;
  destino: Punto;
  /** Milisegundos en el estado actual. */
  t: number;
  /** Cuánto dura el estado, para los que terminan por tiempo. */
  duracion: number;
  sinVer: number;
}

export interface Percepcion {
  yo: Punto;
  jugador: Punto;
  /** El jugador está dentro del cono y nada tapa la vista. */
  aLaVista: boolean;
  /** El jugador está entre arbustos, maíz o juncos sin correr. */
  oculto: boolean;
  modo: Modo;
  alcance: number;
  /** Radio del ruido que hace el jugador ahora mismo. */
  ruido: number;
  delta: number;
  azar: () => number;
  /** Un punto cercano al que se pueda ir en línea recta. */
  puntoLibre: () => Punto;
}

export function nuevoCerebro(donde: Punto, mirada: number): Cerebro {
  return {
    estado: 'quieto', sospecha: 0, mirada, base: mirada, destino: { ...donde },
    t: 0, duracion: 1500, sinVer: 1e9,
  };
}

/** Cuánta sospecha se acumula por segundo: más cerca y más ruidoso, más rápido. */
export function sospechaPorSegundo(distancia: number, alcance: number, modo: Modo): number {
  const cercania = Math.max(0, 1 - distancia / alcance);
  return (0.5 + 2 * cercania) * { sigilo: 0.5, caminar: 1, correr: 1.8 }[modo];
}

function pasar(c: Cerebro, estado: EstadoZombie, duracion = 0) {
  if (c.estado !== estado) c.t = 0;
  c.estado = estado;
  c.duracion = duracion;
  c.base = c.mirada;
}

/** Algo sonó en `origen`: va a ver, salvo que ya esté persiguiendo. */
export function oir(c: Cerebro, origen: Punto) {
  if (c.estado === 'perseguir' || c.estado === 'aturdido') return;
  c.destino = { x: origen.x, y: origen.y };
  if (c.estado !== 'investigar') pasar(c, 'investigar');
}

/** Tras morder se queda quieto un momento, para dar ocasión de huir. */
export function aturdir(c: Cerebro) {
  pasar(c, 'aturdido', 1500);
}

export function pensar(c: Cerebro, p: Percepcion) {
  c.t += p.delta;
  if (c.estado === 'aturdido') {
    if (c.t >= c.duracion) pasar(c, 'buscar', 3500);
    return;
  }

  const distancia = Math.hypot(p.jugador.x - p.yo.x, p.jugador.y - p.yo.y);
  const haciaJugador = Math.atan2(p.jugador.y - p.yo.y, p.jugador.x - p.yo.x);
  // Si te vio meterte en el escondite, el escondite no sirve.
  const teViEntrar = c.sinVer < 300 && c.sospecha >= 1 && distancia < 80;
  const ve = p.aLaVista && (!p.oculto || distancia < 28 || teViEntrar);

  if (ve) {
    c.sinVer = 0;
    const ganancia = (sospechaPorSegundo(distancia, p.alcance, p.modo) * p.delta) / 1000;
    c.sospecha = distancia < 40 ? 1 : Math.min(1, c.sospecha + ganancia);
    c.destino = { x: p.jugador.x, y: p.jugador.y };
    c.mirada = haciaJugador;
    pasar(c, c.sospecha >= 1 || c.estado === 'perseguir' ? 'perseguir' : 'alerta');
    return;
  }

  c.sinVer += p.delta;
  if (c.estado !== 'perseguir') c.sospecha = Math.max(0, c.sospecha - (0.4 * p.delta) / 1000);
  if (p.ruido > 0 && distancia < p.ruido) oir(c, p.jugador);

  const llego = Math.hypot(c.destino.x - p.yo.x, c.destino.y - p.yo.y) < 8;
  const barrido = (amplitud: number) => c.base + Math.sin(c.t / 450) * amplitud;

  switch (c.estado) {
    case 'alerta':
      if (c.sospecha > 0.35) pasar(c, 'investigar');
      else pasar(c, 'quieto', 1000);
      break;
    case 'perseguir':
      // Va al último sitio donde te vio; si no te encuentra, busca.
      if (llego || c.sinVer > 5000) pasar(c, 'buscar', 3500);
      break;
    case 'investigar':
      if (llego || c.t > 9000) pasar(c, 'buscar', 3500);
      break;
    case 'buscar':
      c.mirada = barrido(1.8);
      if (c.t >= c.duracion) {
        c.sospecha = 0;
        pasar(c, 'quieto', 1000);
      }
      break;
    case 'quieto':
      c.mirada = barrido(0.8);
      if (c.t >= c.duracion) {
        c.destino = p.puntoLibre();
        pasar(c, 'vagar');
      }
      break;
    case 'vagar':
      if (llego || c.t > 6000) pasar(c, 'quieto', 1000 + p.azar() * 2000);
      break;
  }
}
