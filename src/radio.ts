// Lo que dice Nora por la radio: al llegar a cada región, cuando algo pasa y si le pides una pista.
import type { Linea } from './prologo.ts';
import type { Objetivo } from './objetivos.ts';

export const PRIMER_CONTACTO: Linea[] = [
  { quien: 'Radio', texto: '...shhh... ¿Hay alguien escuchando? Soy Nora. Voy por el camino del este, unos días por delante.' },
  { quien: 'Nora', texto: 'Llévate la radio. Te avisaré de lo que vea, y si te atascas pulsa N y te doy una pista.' },
  { quien: 'Nora', texto: 'Y otra cosa: en el valle hay carteles de una niña, Lía. Perdió su oso en el maíz. Si lo ves, llévaselo.' },
];

export const CARTEL_LIA: Linea[] = [
  { quien: 'Cartel', texto: 'SE BUSCA A MI OSO. Se llama Pelusa y le falta un ojo.' },
  { quien: 'Cartel', texto: 'Lo perdí en el maíz. Nos vamos a Puerto Aurora. Si lo encuentras, tráemelo, por favor. Lía, 5 años.' },
];

export const LLEGADA = [
  'Nora: ¿Me oyes? Bien, ya estás fuera. El puente se arregla con 12 de madera. Y no olvides el oso de Lía.',
  'Nora: Una horda tapa el único paso. Los guardabosques tenían una sirena en una torre. Sin pilas no suena: mira en las cabañas.',
  'Nora: La ciudad está llena. Las piezas del portón: calle, hospital y gasolinera. Vi a Lía pasar con su madre, iban al puerto.',
  'Nora: La pasarela ya no existe. Busca a Elías, un barquero: está herido en un palafito. Sin su barca no cruzas.',
  'Nora: ¡Has llegado al puerto! Dos piezas en las bodegas y una fuera. Aquí te espero... date prisa.',
];

export const CARTEL_FARO: Linea[] = [
  { quien: 'Cartel', texto: 'FARO DE PUERTO AURORA. Por el sendero, hacia el norte.' },
  { quien: 'Cartel', texto: 'Debajo, a mano: «Antes de zarpar, sube a leer. No todos los viajes terminan igual».' },
];

export const CUADERNO: Linea[] = [
  { quien: 'Cuaderno', texto: 'Anoto cada barco que sale: quién subió, quién se quedó y qué llevaba consigo.' },
  { quien: 'Cuaderno', texto: 'He visto este viaje terminar de muchas maneras. Las que faltan las dejo en blanco, por si alguien vuelve a intentarlo.' },
  { quien: 'Cuaderno', texto: 'Te llevas el cuaderno. Desde ahora lo tienes en la portada y en la pausa, también en partidas nuevas.' },
];

/** La pista de la N mientras no tengas el cuaderno, ya pasado el portón. */
export const PISTA_FARO = 'Nora: El sendero del faro sale hacia el norte nada más pasar el portón. Las balizas pueden esperar un minuto.';

export const CONSEJOS = {
  faro: 'Nora: Antes de las balizas, sube al faro. El farero apuntaba cada barco: quién llegó, quién no y por qué. No zarpes sin leerlo.',
  visto: 'Nora: Sale una interrogación: aún duda. Sal de su vista o agáchate con C antes de que se llene.',
  persigue: 'Nora: ¡Te ha visto! Rompe la línea de visión y métete en un arbusto, sin correr al final.',
  mordido: 'Nora: ¿Te han mordido? Aguanta. Al viajar de región te recuperas un poco.',
  ultimaVida: 'Nora: Otro mordisco y se acabó. Ve en sigilo, aunque tardes.',
  cansado: 'Nora: Suenas agotado. Come de las cajas o descansa con R, pero descansar cuesta ocho horas.',
  noche: 'Nora: De noche ven menos lejos. Buen momento para pasar cerca.',
  ultimoDia: 'Nora: Es el último día. No te entretengas: al este, ya.',
  dentro: 'Nora: Si hay alguno dentro, muévete en sigilo y ten un armario cerca.',
  siguiendo: 'Nora: Sus quejidos los atraen. Ve delante, despeja el camino y no lo pierdas de vista.',
  yo: 'Nora: Ese infectado lleva tu misma mochila... No pienses en ello. Rodéalo.',
} as const;

export type Consejo = keyof typeof CONSEJOS;
/** Estos no esperan a que termine el mensaje anterior. */
export const URGENTES: Consejo[] = ['persigue', 'mordido', 'ultimaVida', 'faro'];

const PISTAS: Record<string, string> = {
  madera: 'Tala árboles con E: tres golpes dan 4 de madera. Hacen ruido, mira antes alrededor.',
  '0:paso': 'El puente está donde el camino cruza el río. Acércate y pulsa E.',
  pilas: 'Hay pilas en dos cabañas: una al noroeste y otra al sur del camino.',
  sirena: 'La torre está al norte del camino, al final de un sendero. Tarda unos segundos en sonar: apártate.',
  '1:paso': 'Con la sirena no te oyen, pero sí te ven. Rodea por los árboles. Si la horda vuelve, enciéndela otra vez.',
  calle: 'La pieza de la calle está en una caja al norte de la avenida, junto a la cerca.',
  hospital: 'El hospital queda al norte, hacia el centro. Cuidado dentro.',
  gasolinera: 'La gasolinera está al sur del camino, hacia el oeste.',
  '2:paso': 'Con las tres piezas, el portón se abre donde la avenida choca con la cerca.',
  elias: 'Elías está en el palafito del suroeste.',
  salvar: 'Las medicinas están en otros dos palafitos, uno al norte y otro al sur. Si no puedes, pídele la llave.',
  '3:paso': 'La barca está donde el camino llega al canal. Si Elías va contigo, espéralo.',
  bodegas: 'Hay dos bodegas: una al noroeste y otra al sur, cerca de la cerca.',
  '4:calle': 'La pieza de fuera está en una caja, al sur del camino y antes de la mitad.',
  '4:paso': 'El portón está donde el camino llega a la cerca.',
  balizas: 'Sigue al este hasta el muelle. Allí están las balizas.',
};

/** La pista para el primer objetivo obligatorio que falte. */
export function pista(region: number, objetivos: Objetivo[]): string {
  const falta = objetivos.find((o) => !o.hecho && !o.extra);
  if (!falta) return 'Nora: Ya lo tienes. Sigue hacia el este.';
  const texto = PISTAS[`${region}:${falta.id}`] ?? PISTAS[falta.id];
  return `Nora: ${texto ?? falta.texto}`;
}
