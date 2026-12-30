// La meta general y los objetivos de cada región, sin dependencias de Phaser.
import type { EstadoElias } from './elias.ts';

export const META = 'Llega a las balizas del puerto antes del bombardeo';
/** Horas de viaje que se ahorran al cumplir el objetivo extra. */
export const ATAJO_MINUTOS = 6 * 60;

/** Lo conseguido en la región actual. Se vacía al viajar. */
export interface Avance {
  /** Se abrió el paso hacia el este. */
  abierto: boolean;
  /** De dónde salió cada pieza: 'calle' o el nombre del edificio. */
  piezas: string[];
  /** Ya encendiste la sirena del bosque. */
  sirena: boolean;
  /** Cajas registradas, por lugar. */
  cajas: Record<string, number>;
  /** Edificios en los que ya entraste. */
  visitados: string[];
  /** Objetivos ya anunciados como cumplidos. */
  avisados: string[];
  /** Cajas abiertas y árboles talados, para rehacer el mapa al cargar. */
  cambios: string[];
}

export const nuevoAvance = (): Avance => ({
  abierto: false, piezas: [], sirena: false, cajas: {}, visitados: [], avisados: [], cambios: [],
});

export interface Objetivo {
  id: string;
  texto: string;
  hecho: boolean;
  extra?: boolean;
}

const cuenta = (n: number, total: number) => `${Math.min(n, total)}/${total}`;
const totalCajas = (a: Avance) => Object.values(a.cajas).reduce((s, n) => s + n, 0);
const piezasDe = (a: Avance, lugar: string) => a.piezas.filter((p) => p === lugar).length;

/** Objetivos de la región `region` (de 0 a 4). El último siempre es el extra. */
export function objetivosDe(region: number, a: Avance, madera: number, elias: EstadoElias = 'sin_ver'): Objetivo[] {
  const paso = (id: string, texto: string, hecho: boolean) => ({ id, texto, hecho: a.abierto || hecho });
  const extra = (texto: string, n: number, total: number) => ({
    id: 'extra', texto: `${texto} (${cuenta(n, total)})`, hecho: n >= total, extra: true,
  });
  const leña = (total: number) =>
    paso('madera', `Consigue madera (${cuenta(a.abierto ? total : madera, total)})`, madera >= total);

  switch (region) {
    case 0:
      return [
        leña(12),
        paso('paso', 'Repara el puente del río', false),
        extra('Registra cajas', totalCajas(a), 4),
      ];
    case 1:
      return [
        paso('pilas', `Consigue pilas en las cabañas (${cuenta(a.abierto ? 2 : a.piezas.length, 2)})`, a.piezas.length >= 2),
        paso('sirena', 'Enciende la sirena de la torre', a.sirena),
        paso('paso', 'Cruza mientras la horda está lejos', false),
        extra('Explora las cabañas', a.visitados.length, 3),
      ];
    case 2:
      return [
        paso('calle', `Pieza de la calle (${cuenta(a.abierto ? 1 : piezasDe(a, 'calle'), 1)})`, piezasDe(a, 'calle') >= 1),
        paso('hospital', 'Pieza del hospital', piezasDe(a, 'Hospital') >= 1),
        paso('gasolinera', 'Pieza de la gasolinera', piezasDe(a, 'Gasolinera') >= 1),
        paso('paso', 'Abre el portón', false),
        extra('Saquea cajas en tiendas', a.cajas.Tienda ?? 0, 3),
      ];
    case 3:
      return [
        paso('elias', 'Encuentra a Elías, el barquero', elias !== 'sin_ver'),
        // Salvarlo es decisión tuya: no se da por hecho al cruzar.
        { id: 'salvar', texto: `Sálvalo: medicinas (${cuenta(elias === 'sin_ver' || elias === 'herido' ? a.piezas.length : 2, 2)}) y a la barca`, hecho: elias === 'salvado' },
        paso('paso', 'Cruza el canal en la barca', false),
        extra('Explora los palafitos', a.visitados.length, 3),
      ];
    default:
      return [
        paso('bodegas', `Piezas de las bodegas (${cuenta(a.abierto ? 2 : piezasDe(a, 'Bodega'), 2)})`, piezasDe(a, 'Bodega') >= 2),
        paso('calle', 'Pieza de fuera', piezasDe(a, 'calle') >= 1),
        paso('paso', 'Abre el portón', false),
        { id: 'balizas', texto: 'Llega a las balizas', hecho: false },
        extra('Registra cajas', totalCajas(a), 5),
      ];
  }
}
