// Los nueve finales y lo que se recuerda entre partidas.

export type FinalId =
  | 'salvo' | 'primero' | 'oso' | 'herido' | 'nora' | 'gnomo' | 'cerca' | 'quedo' | 'zombie';

export interface Desenlace {
  id: FinalId;
  titulo: string;
  texto: string;
  /** Cómo se consigue, para la galería. */
  pista: string;
  retrato?: string;
}

export const DESENLACES: Desenlace[] = [
  { id: 'salvo', titulo: 'A salvo', pista: 'Llega a las balizas.',
    texto: 'Las balizas te vieron. Subes a uno de los últimos barcos antes de que caigan las bombas.' },
  { id: 'primero', titulo: 'El primer barco', pista: 'Llega antes del día 5.',
    texto: 'Llegas con tiempo de sobra. Te quedas en la rampa ayudando a subir a los que vienen detrás.' },
  { id: 'oso', titulo: 'El oso vuelve a casa', pista: 'Llega con el oso de Lía.', retrato: 'retrato_lia',
    texto: 'En cubierta, una niña grita «¡Pelusa!». Lía abraza al oso y no lo suelta en todo el viaje.' },
  { id: 'herido', titulo: 'El que llevas dentro', pista: 'Llega con dos mordiscos.',
    texto: 'Subes con la herida tapada. El barco se aleja y el brazo empieza a picar.' },
  { id: 'nora', titulo: 'La voz de la radio', pista: 'Encuentra la carta de Nora y llega.', retrato: 'retrato_nora',
    texto: '«Tardaste», dice una voz que conoces de sobra. Nora te esperaba en el muelle con la radio en la mano.' },
  { id: 'gnomo', titulo: 'El gnomo capitán', pista: 'Encuentra los 5 gnomos y llega.', retrato: 'sec_gnomo',
    texto: 'Los cinco gnomos toman el puente de mando. Nadie se atreve a discutir las órdenes.' },
  { id: 'cerca', titulo: 'Tan cerca', pista: 'Que caigan las bombas con el puerto a la vista.',
    texto: 'Desde el muelle ves alejarse las luces del último barco. Detrás de ti suenan los aviones.' },
  { id: 'quedo', titulo: 'Me quedo', pista: 'Secreto.', retrato: 'retrato_nora',
    texto: 'Te tumbas en tu cama. Nora insiste un buen rato por la radio; luego solo te hace compañía hasta el final.' },
  { id: 'zombie', titulo: 'Uno de ellos', pista: 'Secreto.',
    texto: 'La infección suma uno más. Alguien que pase por aquí te encontrará deambulando.' },
];

export const desenlace = (id: FinalId) => DESENLACES.find((d) => d.id === id)!;

export const QUEDARSE_EN_EL_MUELLE =
  'No subes. Con la herida ardiendo, enciendes una a una las balizas que faltan. Tres barcos más encuentran el puerto.';

export const DIA_PRIMER_BARCO = 4;

/** Lo que se consigue al embarcar. El primero es el que se cuenta en grande. */
export function finalesAlEmbarcar(p: { dia: number; vida: number; secretos: string[] }): FinalId[] {
  const gnomos = p.secretos.filter((id) => id.startsWith('gnomo')).length;
  const logrados: FinalId[] = [];
  if (p.vida === 1) logrados.push('herido');
  if (p.secretos.includes('botella')) logrados.push('nora');
  if (p.secretos.includes('oso')) logrados.push('oso');
  if (gnomos === 5) logrados.push('gnomo');
  if (p.dia <= DIA_PRIMER_BARCO) logrados.push('primero');
  logrados.push('salvo');
  return logrados;
}

// ---------- Entre partidas ----------

const leer = <T>(clave: string, si_no: T): T => {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? '') as T;
  } catch {
    return si_no;
  }
};
const escribir = (clave: string, valor: unknown) => {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Sin almacenamiento (navegación privada) no se recuerda nada.
  }
};

export const finalesVistos = () => leer<FinalId[]>('worldz.finales', []);
export const anotarFinales = (ids: FinalId[]) => escribir('worldz.finales', [...new Set([...finalesVistos(), ...ids])]);

/** Dónde atraparon al personaje de una partida anterior. */
export interface Caido {
  region: number;
  x: number;
  y: number;
}
export const caido = () => leer<Caido | null>('worldz.caido', null);
export const guardarCaido = (c: Caido) => escribir('worldz.caido', c);
