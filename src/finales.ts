// Ocho finales (uno por partida), cuatro escenas extra y lo que se recuerda entre partidas.

export type FinalId =
  | 'pasaje' | 'quedado' | 'dentro' | 'guardian' | 'cerca' | 'tarde' | 'quedo' | 'zombie';
export type EscenaId = 'oso' | 'nora' | 'gnomo' | 'primero';

export interface Desenlace<Id = string> {
  id: Id;
  titulo: string;
  texto: string;
  /** Cómo se consigue, para la galería. */
  pista: string;
  retrato?: string;
}

export const DESENLACES: Desenlace<FinalId>[] = [
  { id: 'pasaje', titulo: 'Pasaje de vuelta', pista: 'Salva a Elías y llega sano.', retrato: 'retrato_elias',
    texto: 'Elías toma el timón. Antes de que caigan las bombas, vuelve dos veces a por gente que no llegó a las balizas.' },
  { id: 'quedado', titulo: 'El que se quedó', pista: 'Llega sano sin Elías.',
    texto: 'Las balizas te vieron y subes a uno de los últimos barcos. Lejos, en la ciénaga, parpadea una linterna.' },
  { id: 'dentro', titulo: 'El que llevas dentro', pista: 'Llega con dos mordiscos y sube.',
    texto: 'Subes con la herida tapada. El barco se aleja y el brazo empieza a picar.' },
  { id: 'guardian', titulo: 'El guardián de las balizas', pista: 'Llega con dos mordiscos y quédate.',
    texto: 'No subes. Con la herida ardiendo, enciendes una a una las balizas que faltan. Tres barcos más encuentran el puerto.' },
  { id: 'cerca', titulo: 'Tan cerca', pista: 'Que caigan las bombas con el puerto a la vista.',
    texto: 'Desde el muelle ves alejarse las luces del último barco. Detrás de ti suenan los aviones.' },
  { id: 'tarde', titulo: 'Demasiado tarde', pista: 'Que caigan las bombas lejos del puerto.',
    texto: 'Los aviones llegan cuando todavía quedaba camino. La región fue bombardeada.' },
  { id: 'quedo', titulo: 'Me quedo', pista: 'Secreto.', retrato: 'retrato_nora',
    texto: 'Te tumbas en tu cama. Nora insiste un buen rato por la radio; luego solo te hace compañía hasta el final.' },
  { id: 'zombie', titulo: 'Uno de ellos', pista: 'Secreto.',
    texto: 'La infección suma uno más. Alguien que pase por aquí te encontrará deambulando.' },
];

export const ESCENAS: Desenlace<EscenaId>[] = [
  { id: 'oso', titulo: 'El oso vuelve a casa', pista: 'Sube al barco con el oso de Lía.', retrato: 'retrato_lia',
    texto: 'En cubierta, una niña grita «¡Pelusa!». Lía abraza al oso y no lo suelta en todo el viaje.' },
  { id: 'nora', titulo: 'La voz de Nora', pista: 'Sube al barco habiendo encontrado su carta.', retrato: 'retrato_nora',
    texto: '«Tardaste», dice una voz que conoces de sobra. Nora te esperaba en el muelle con la radio en la mano.' },
  { id: 'gnomo', titulo: 'El gnomo capitán', pista: 'Sube al barco con los 5 gnomos.', retrato: 'sec_gnomo',
    texto: 'Los cinco gnomos toman el puente de mando. Nadie se atreve a discutir las órdenes.' },
  { id: 'primero', titulo: 'El primer barco', pista: 'Sube al barco antes del día 5.',
    texto: 'Llegaste con tiempo de sobra: te dio para ayudar a subir a los que venían detrás.' },
];

export const desenlace = (id: FinalId) => DESENLACES.find((d) => d.id === id)!;
export const escena = (id: EscenaId) => ESCENAS.find((d) => d.id === id)!;

/** Se añade a los finales con mordiscos si salvaste a Elías. */
export const ELIAS_A_BORDO = 'Elías, al timón del primer barco, levanta la mano al reconocerte.';

export const DIA_PRIMER_BARCO = 4;

/** El final de quien llega y sube al barco. Quedarse en el muelle es 'guardian'. */
export const finalAlEmbarcar = (p: { vida: number; salvado: boolean }): FinalId =>
  p.vida === 1 ? 'dentro' : p.salvado ? 'pasaje' : 'quedado';

export function escenasAlEmbarcar(p: { dia: number; secretos: string[] }): EscenaId[] {
  const gnomos = p.secretos.filter((id) => id.startsWith('gnomo')).length;
  const logradas: EscenaId[] = [];
  if (p.secretos.includes('botella')) logradas.push('nora');
  if (p.secretos.includes('oso')) logradas.push('oso');
  if (gnomos === 5) logradas.push('gnomo');
  if (p.dia <= DIA_PRIMER_BARCO) logradas.push('primero');
  return logradas;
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

/** Finales y escenas conseguidos, en una misma lista. */
const vistos = () => leer<string[]>('worldz.finales', []);
export const finalesVistos = () => DESENLACES.filter((d) => vistos().includes(d.id)).map((d) => d.id);
export const escenasVistas = () => ESCENAS.filter((d) => vistos().includes(d.id)).map((d) => d.id);
export const anotarFinales = (ids: (FinalId | EscenaId)[]) => escribir('worldz.finales', [...new Set([...vistos(), ...ids])]);

/** El cuaderno del farero: hasta que lo encuentras, el menú no enseña nada de esto. */
export const tieneLibro = () => leer<boolean>('worldz.libro', false);
export const guardarLibro = () => escribir('worldz.libro', true);

/** Objetos encontrados en cualquier partida. */
export const objetosVistos = () => leer<string[]>('worldz.objetos', []);
export const anotarObjetos = (ids: string[]) => escribir('worldz.objetos', [...new Set([...objetosVistos(), ...ids])]);

/** Dónde atraparon al personaje de una partida anterior. */
export interface Caido {
  region: number;
  x: number;
  y: number;
}
export const caido = () => leer<Caido | null>('worldz.caido', null);
export const guardarCaido = (c: Caido) => escribir('worldz.caido', c);
