// Elías, el barquero de la ciénaga: cómo está y cómo camina contigo.

/**
 * sin_ver: no lo has encontrado. herido: espera en su palafito. siguiendo: curado, va contigo.
 * salvado: cruzó contigo. perdido: lo alcanzaron o lo dejaste por el camino.
 */
export type EstadoElias = 'sin_ver' | 'herido' | 'siguiendo' | 'salvado' | 'perdido';

export const ELIAS = {
  /** Píxeles por segundo: menos que andando tú. */
  velocidad: 55,
  /** Se para a esta distancia de ti. */
  cerca: 44,
  /** Sus quejidos se oyen hasta aquí. */
  ruido: 150,
  quejidoCada: 5000,
  /** Mordiscos que aguanta antes de darlo por perdido. */
  vida: 2,
  /** A esta distancia de la barca sube contigo. */
  embarca: 130,
  medicinas: 2,
};
