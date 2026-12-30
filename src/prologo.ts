// El comienzo: en cuarentena, en casa, hasta que llega la noticia.
import type { Objetivo } from './objetivos.ts';

export interface Linea {
  quien: string;
  texto: string;
}

export const NOTICIAS: Linea[] = [
  { quien: 'Televisión', texto: 'Interrumpimos la programación. Comunicado urgente del Mando de Emergencia.' },
  { quien: 'Portavoz', texto: 'La cuarentena ha fracasado. La infección ya no se puede contener.' },
  { quien: 'Portavoz', texto: 'Se ha firmado la orden de destrucción. La región será bombardeada dentro de 6 días.' },
  { quien: 'Portavoz', texto: 'Queda una sola salida: la zona segura de Puerto Aurora, en la costa este.' },
  { quien: 'Portavoz', texto: 'Los barcos solo recogerán a quien llegue a las balizas. No habrá rescate en los hogares.' },
  { quien: 'Portavoz', texto: 'No se enfrente a los infectados. No haga ruido. No se deje ver.' },
  { quien: 'Televisión', texto: 'Repetimos: seis días. Zona segura en Puerto Aurora. Seis días.' },
];

export function objetivosPrologo(noticia: boolean, hacha: boolean, radio: boolean): Objetivo[] {
  return [
    { id: 'noticia', texto: 'Mira las noticias en la tele', hecho: noticia },
    { id: 'hachaMano', texto: 'Coge tu hacha', hecho: hacha },
    { id: 'radio', texto: 'Coge la radio', hecho: radio },
    { id: 'salir', texto: 'Sal de casa', hecho: false },
  ];
}
