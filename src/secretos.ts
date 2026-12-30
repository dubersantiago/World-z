// Objetos perdidos repartidos por el país: en cada región, un recuerdo y el gnomo viajero.

export interface Secreto {
  id: string;
  nombre: string;
  /** Imagen en public/sprites. */
  textura: string;
  texto: string;
}

export const SECRETOS: Secreto[] = [
  { id: 'gnomo1', nombre: 'El gnomo viajero', textura: 'sec_gnomo',
    texto: 'Un gnomo de jardín detrás del molino. Alguien le colgó un cartel: «Yo también me voy».' },
  { id: 'oso', nombre: 'El oso de Lía', textura: 'sec_oso',
    texto: 'Le falta un ojo: es Pelusa, el oso del cartel de Lía.' },
  { id: 'gnomo2', nombre: 'El gnomo, otra vez', textura: 'sec_gnomo',
    texto: '¿No estaba en el valle? Ahora lleva una ramita como bastón.' },
  { id: 'camara', nombre: 'Cámara de fotos', textura: 'sec_camara',
    texto: 'La última foto: una familia empujando un bote. Detrás de ellos, una baliza encendida.' },
  { id: 'gnomo3', nombre: 'El gnomo en la ciudad', textura: 'sec_gnomo',
    texto: 'Lleva una mascarilla diminuta. Sigue mirando hacia el este.' },
  { id: 'consola', nombre: 'Consola de bolsillo', textura: 'sec_consola',
    texto: 'Sin pilas. En una pegatina: «Récord de Tomás: 999999. No lo borres».' },
  { id: 'gnomo4', nombre: 'El gnomo embarrado', textura: 'sec_gnomo',
    texto: 'Hundido hasta las rodillas y sin una queja. Qué temple.' },
  { id: 'pato', nombre: 'Capitán Pato', textura: 'sec_pato',
    texto: 'Un patito de goma con una gorra pintada a mano. Nadie sabe cómo llegó a la ciénaga.' },
  { id: 'gnomo5', nombre: 'El gnomo te ganó', textura: 'sec_gnomo',
    texto: 'Está en el muelle con un billete de barco. Llegó antes que tú.' },
  { id: 'botella', nombre: 'Carta en una botella', textura: 'sec_botella',
    texto: '«Si lees esto, yo sí llegué. No te detengas. — Nora».' },
];

export const secretoDe = (id: string) => SECRETOS.find((s) => s.id === id)!;
