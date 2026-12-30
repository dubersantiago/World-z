// Reglas del juego sin dependencias de Phaser, para poder probarlas aparte.

export const DIAS_LIMITE = 6;
export const HORA_INICIO = 7;
export const MADERA_POR_ARBOL = 4;
export const GOLPES_ARBOL = 3;
export const GOLPES_TRONCO = 8;
export const MINUTOS_VIAJE = 12 * 60;
export const COMIDA_ENERGIA = 30;

export const MINUTOS_POR_CASILLA = 5;
export const MINUTOS_POR_GOLPE = 10;
export const MINUTOS_DESCANSO = 8 * 60;

export type Modo = 'sigilo' | 'caminar' | 'correr';

export const VELOCIDAD: Record<Modo, number> = { sigilo: 60, caminar: 110, correr: 180 };
export const RUIDO: Record<Modo, number> = { sigilo: 0, caminar: 70, correr: 180 };
export const RUIDO_TALAR = 260;
export const CANSANCIO_POR_CASILLA: Record<Modo, number> = { sigilo: 0.4, caminar: 0.5, correr: 1.4 };
export const CANSANCIO_POR_GOLPE = 4;

/** `minutos` cuenta desde las 00:00 del día 1. */
export function reloj(minutos: number) {
  const dia = Math.floor(minutos / 1440) + 1;
  const hora = Math.floor((minutos % 1440) / 60);
  const min = Math.floor(minutos % 60);
  return { dia, hora, min };
}

export function esDeNoche(minutos: number): boolean {
  const { hora } = reloj(minutos);
  return hora >= 19 || hora < 6;
}

/** Los bombardeos empiezan cuando termina el último día. */
export function hayBombardeo(minutos: number): boolean {
  return reloj(minutos).dia > DIAS_LIMITE;
}

export interface Punto {
  x: number;
  y: number;
}

/** ¿El objetivo está dentro del cono de visión? Ángulos en radianes. */
export function enCono(
  ojo: Punto,
  mirada: number,
  objetivo: Punto,
  alcance: number,
  apertura: number,
): boolean {
  const dx = objetivo.x - ojo.x;
  const dy = objetivo.y - ojo.y;
  if (Math.hypot(dx, dy) > alcance) return false;
  const diferencia = Math.atan2(dy, dx) - mirada;
  const normalizada = Math.atan2(Math.sin(diferencia), Math.cos(diferencia));
  return Math.abs(normalizada) <= apertura / 2;
}

/** Recorre la línea entre dos puntos y comprueba que nada tape la vista. */
export function lineaLibre(a: Punto, b: Punto, tapa: (x: number, y: number) => boolean): boolean {
  const pasos = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8);
  for (let i = 1; i < pasos; i++) {
    const t = i / pasos;
    if (tapa(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}
