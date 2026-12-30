// Las cinco regiones del país, de oeste a este. Cada una sale siempre igual (semilla fija).

export const CASILLA = 32;
export const ANCHO = 72;
export const ALTO = 42;

export const CAMINO_Y = 20; // el camino ocupa esta fila y la siguiente
export const BARRERA_X = 48;
export const INICIO = { x: 3, y: CAMINO_Y };
/** Casilla de la torre con la sirena, en el bosque. */
export const TORRE = { x: 36, y: 6 };

export type Suelo =
  | 'pasto' | 'tierra' | 'cultivo' | 'asfalto' | 'barro'
  | 'arena' | 'agua' | 'muelle' | 'puente' | 'puente_roto' | 'madera' | 'baldosa'
  | 'acera' | 'cebra' | 'hojarasca';

export type Objeto =
  | 'arbol' | 'pino' | 'arbusto' | 'maiz' | 'junco' | 'roca' | 'cerca'
  | 'caja' | 'caja_abierta' | 'barril' | 'porton' | 'edificio'
  | 'pared' | 'mesa' | 'cama' | 'estante' | 'armario' | 'salida' | 'mueble';

export type Paso = { tipo: 'puente'; madera: number } | { tipo: 'sirena'; pilas: number } | { tipo: 'barca' } | { tipo: 'porton'; piezas: number };

export type TipoEdificio =
  | 'casa' | 'granero' | 'cabana' | 'tienda' | 'hospital' | 'gasolinera' | 'apartamentos' | 'palafito' | 'bodega' | 'faro';

/** Tamaño en casillas de cada sprite grande. */
type Cosa = 'auto_rojo' | 'auto_azul' | 'barco' | 'molino' | 'grua' | 'contenedor_rojo' | 'contenedor_azul';

export const TAMANO: Record<TipoEdificio | Cosa, [number, number]> = {
  casa: [5, 4], granero: [6, 4], cabana: [5, 4], tienda: [5, 4], hospital: [6, 5], gasolinera: [6, 4],
  apartamentos: [6, 5], palafito: [5, 4], bodega: [6, 4], faro: [3, 3], auto_rojo: [2, 1], auto_azul: [2, 1], barco: [4, 2],
  molino: [3, 2], grua: [3, 2], contenedor_rojo: [3, 1], contenedor_azul: [3, 1],
};

const COSAS = new Set<string>(['auto_rojo', 'auto_azul', 'barco', 'molino', 'grua', 'contenedor_rojo', 'contenedor_azul']);
export const esEdificio = (tipo: Grande['tipo']): tipo is TipoEdificio => !COSAS.has(tipo);

/** Sprite que ocupa varias casillas. Si es un edificio, se puede entrar. */
export interface Grande {
  tipo: keyof typeof TAMANO;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  /** Dentro está lo que hace falta: una pieza del portón o una pila. */
  conPieza?: boolean;
  /** Qué plano interior le toca: distinto entre edificios del mismo tipo. */
  variante: number;
  /** La casa donde empieza la partida. */
  hogar?: boolean;
  /** El palafito donde está Elías. */
  elias?: boolean;
  /** Objeto perdido que hay dentro. */
  secreto?: string;
  /** Se crea al entrar por primera vez y conserva lo que cambies. */
  interior?: Region;
}

/** Casilla desde la que se entra: justo delante de la puerta. */
export const puerta = (g: Grande) => ({ x: g.x + Math.floor(g.ancho / 2), y: g.y + g.alto });

export interface Region {
  nombre: string;
  intro: string;
  zombies: number;
  paso: Paso;
  metaX: number;
  suelo: Suelo[][];
  objetos: (Objeto | null)[][];
  grandes: Grande[];
  cajasConPieza: Set<string>;
  /** Objetos perdidos a la vista: casilla y cuál es. */
  secretos: Map<string, string>;
  /** Casilla donde espera Elías, dentro de su palafito. */
  elias?: { x: number; y: number };
  /** Es el interior de tu casa. */
  hogar?: boolean;
  ancho: number;
  alto: number;
  /** Casillas donde empiezan los zombies de un interior. */
  durmientes: { x: number; y: number }[];
  /** Dibujo de una casilla cuando no es el propio de su objeto. */
  aspecto: Map<string, string>;
  /** Decoración sin colisión. */
  adornos: { x: number; y: number; textura: string; enPared: boolean }[];
}

const SOLIDOS = new Set<Objeto>(['arbol', 'pino', 'roca', 'cerca', 'caja', 'caja_abierta', 'barril', 'porton', 'edificio', 'pared', 'mesa', 'cama', 'estante', 'armario', 'mueble']);
const TAPAN = new Set<Objeto>(['arbol', 'pino', 'roca', 'edificio', 'pared', 'estante', 'armario']);
const OCULTAN = new Set<Objeto>(['arbusto', 'maiz', 'junco']);

/** El tramo de agua que solo se cruza en barca, a la altura del camino. */
export const esCruce = (r: Region, x: number, y: number) =>
  r.paso.tipo === 'barca' && x >= BARRERA_X && x < BARRERA_X + 3 && y >= CAMINO_Y && y <= CAMINO_Y + 1;

export const esSolido = (r: Region, x: number, y: number) =>
  r.suelo[y]?.[x] === 'agua' || r.suelo[y]?.[x] === 'puente_roto' || SOLIDOS.has(r.objetos[y]?.[x]!);
export const tapaVista = (r: Region, x: number, y: number) => TAPAN.has(r.objetos[y]?.[x]!);
export const oculta = (r: Region, x: number, y: number) => OCULTAN.has(r.objetos[y]?.[x]!);

function aleatorio(semilla: number) {
  return () => {
    semilla = (semilla * 1664525 + 1013904223) % 4294967296;
    return semilla / 4294967296;
  };
}

type Rect = [x: number, y: number, ancho: number, alto: number];

class Constructor {
  region: Region;
  azar: () => number;

  constructor(semilla: number, base: Suelo, datos: Pick<Region, 'nombre' | 'intro' | 'zombies' | 'paso'>) {
    this.azar = aleatorio(semilla);
    this.region = {
      ...datos,
      metaX: ANCHO - 2,
      suelo: Array.from({ length: ALTO }, () => Array<Suelo>(ANCHO).fill(base)),
      objetos: Array.from({ length: ALTO }, () => Array<Objeto | null>(ANCHO).fill(null)),
      grandes: [],
      cajasConPieza: new Set(),
      secretos: new Map(),
      ancho: ANCHO,
      alto: ALTO,
      durmientes: [],
      aspecto: new Map(),
      adornos: [],
    };
  }

  recorrer([x0, y0, ancho, alto]: Rect, f: (x: number, y: number) => void) {
    for (let y = y0; y < y0 + alto; y++) {
      for (let x = x0; x < x0 + ancho; x++) {
        if (x >= 0 && y >= 0 && x < ANCHO && y < ALTO) f(x, y);
      }
    }
  }

  suelo(rect: Rect, s: Suelo) {
    this.recorrer(rect, (x, y) => (this.region.suelo[y][x] = s));
  }

  objeto(rect: Rect, o: Objeto | null) {
    this.recorrer(rect, (x, y) => (this.region.objetos[y][x] = o));
  }

  /** Reparte objetos al azar; las densidades son fracciones de las casillas. */
  esparcir(densidades: [Objeto, number][], rect: Rect = [0, 0, ANCHO, ALTO]) {
    this.recorrer(rect, (x, y) => {
      let r = this.azar();
      for (const [objeto, densidad] of densidades) {
        if (r < densidad) {
          this.region.objetos[y][x] = objeto;
          return;
        }
        r -= densidad;
      }
    });
  }

  grande(tipo: Grande['tipo'], x: number, y: number, conPieza = false) {
    const [ancho, alto] = TAMANO[tipo];
    const variante = this.region.grandes.filter((otro) => otro.tipo === tipo).length;
    const g: Grande = { tipo, x, y, ancho, alto, conPieza, variante };
    this.region.grandes.push(g);
    if (tipo === 'barco') return g;
    this.objeto([x, y, ancho, alto], 'edificio');
    // La entrada siempre queda despejada.
    if (esEdificio(tipo)) this.objeto([puerta(g).x - 1, puerta(g).y, 3, 2], null);
    return g;
  }

  /** La torre de la sirena, en un claro, con un sendero que baja hasta el camino. */
  torre() {
    const { x, y } = TORRE;
    const sendero: Rect = [x, y + 1, 1, CAMINO_Y - y - 1];
    this.objeto([x - 2, y - 2, 5, 5], null);
    this.objeto(sendero, null);
    this.suelo(sendero, 'tierra');
    this.objeto([x, y, 1, 1], 'mueble');
    this.region.aspecto.set(`${x},${y}`, 'torre');
  }

  /** Un cartel clavado junto al camino, con sitio alrededor. */
  cartel(x: number, y: number, textura: string) {
    this.objeto([x - 1, y - 1, 3, 3], null);
    this.objeto([x, y, 1, 1], 'mueble');
    this.region.aspecto.set(`${x},${y}`, textura);
  }

  /** Deja un objeto perdido en la casilla alcanzable más cercana a (x, y). */
  secreto(id: string, x: number, y: number) {
    const r = this.region;
    const paso = (a: number, b: number) =>
      r.objetos[b][a] === 'porton' || r.suelo[b][a] === 'puente_roto' || esCruce(r, a, b);
    const delanteDePuerta = (a: number, b: number) =>
      r.grandes.some((g) => esEdificio(g.tipo) && puerta(g).y === b && Math.abs(puerta(g).x - a) <= 1);
    const vistas = new Set<string>();
    const cola = [[INICIO.x, INICIO.y]];
    let mejor = '';
    let cerca = Infinity;
    while (cola.length) {
      const [a, b] = cola.pop()!;
      if (a < 0 || b < 0 || a >= ANCHO || b >= ALTO || vistas.has(`${a},${b}`)) continue;
      if (!paso(a, b) && esSolido(r, a, b)) continue;
      vistas.add(`${a},${b}`);
      cola.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
      const d = Math.hypot(a - x, b - y);
      const enCamino = b >= CAMINO_Y && b <= CAMINO_Y + 1;
      if (d < cerca && !paso(a, b) && !enCamino && a < r.metaX && !r.secretos.has(`${a},${b}`) && !delanteDePuerta(a, b)) {
        cerca = d;
        mejor = `${a},${b}`;
      }
    }
    r.secretos.set(mejor, id);
  }

  camino(s: Suelo) {
    this.suelo([0, CAMINO_Y, ANCHO, 2], s);
    this.objeto([0, CAMINO_Y, ANCHO, 2], null);
  }

  caja(x: number, y: number, conPieza = false) {
    this.objeto([x - 1, y - 1, 3, 3], null);
    this.objeto([x, y, 1, 1], 'caja');
    if (conPieza) this.region.cajasConPieza.add(`${x},${y}`);
  }

  /** Franja vertical que solo se cruza por el camino, resolviendo el paso de la región. */
  barrera(objeto: 'roca' | 'cerca' | 'agua') {
    const ancho = objeto === 'agua' ? 3 : 1;
    const rect: Rect = [BARRERA_X, 0, ancho, ALTO];
    const hueco: Rect = [BARRERA_X, CAMINO_Y, ancho, 2];
    if (objeto === 'agua') {
      this.objeto(rect, null);
      this.suelo(rect, 'agua');
      // Con barca no hay puente que reparar: el canal queda entero.
      if (this.region.paso.tipo !== 'barca') this.suelo(hueco, 'puente_roto');
    } else {
      this.objeto(rect, objeto);
      // En el bosque el hueco queda abierto: lo tapa la horda.
      this.objeto(hueco, this.region.paso.tipo === 'sirena' ? null : 'porton');
    }
  }

  /** Una tierra desde cada puerta hasta el camino principal. */
  senderos(suelo: Suelo) {
    const r = this.region;
    for (const g of r.grandes) {
      if (!esEdificio(g.tipo)) continue;
      const entrada = puerta(g);
      const casillas: [number, number][] = [];
      let { x, y } = entrada;
      // Las casas al sur del camino tienen la puerta al otro lado: hay que rodearlas.
      if (g.y > CAMINO_Y) {
        for (; x >= g.x - 1; x--) casillas.push([x, y]);
        x = g.x - 1;
      }
      const paso = y < CAMINO_Y ? 1 : -1;
      for (; y !== CAMINO_Y && y !== CAMINO_Y + 1; y += paso) casillas.push([x, y]);
      if (casillas.some(([a, b]) => r.objetos[b][a] === 'edificio' || r.suelo[b][a] === 'agua')) continue;
      for (const [a, b] of casillas) {
        r.suelo[b][a] = suelo;
        if (r.objetos[b][a] !== 'caja' && r.objetos[b][a] !== 'cerca') r.objetos[b][a] = null;
      }
    }
  }

  /** Varias apariencias para el mismo objeto. */
  variar(objeto: Objeto, texturas: string[]) {
    this.region.objetos.forEach((fila, y) =>
      fila.forEach((o, x) => {
        if (o === objeto) this.region.aspecto.set(`${x},${y}`, texturas[Math.floor(this.azar() * texturas.length)]);
      }),
    );
  }

  /**
   * Props que estorban el paso. Solo se ponen con las ocho casillas vecinas libres,
   * así nunca cierran un camino.
   */
  props(texturas: string[], cantidad: number, sobre: Suelo[]) {
    const r = this.region;
    for (let intento = 0, puestos = 0; intento < 4000 && puestos < cantidad; intento++) {
      const x = 2 + Math.floor(this.azar() * (ANCHO - 4));
      const y = 2 + Math.floor(this.azar() * (ALTO - 4));
      if (x < INICIO.x + 6 && Math.abs(y - INICIO.y) < 5) continue;
      if (y >= CAMINO_Y - 1 && y <= CAMINO_Y + 2) continue;
      if (!sobre.includes(r.suelo[y][x])) continue;
      const despejado = [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => !esSolido(r, x + dx, y + dy)));
      if (!despejado) continue;
      r.objetos[y][x] = 'mueble';
      r.aspecto.set(`${x},${y}`, texturas[puestos % texturas.length]);
      puestos++;
    }
  }

  /** Detalles sin colisión sobre ciertos suelos. */
  detalles(texturas: string[], densidad: number, sobre: Suelo[]) {
    const r = this.region;
    r.suelo.forEach((fila, y) =>
      fila.forEach((s, x) => {
        if (!sobre.includes(s) || r.objetos[y][x] !== null || this.azar() >= densidad) return;
        r.adornos.push({ x, y, textura: texturas[Math.floor(this.azar() * texturas.length)], enPared: false });
      }),
    );
  }

  terminar(): Region {
    // Claro alrededor del punto de partida.
    this.objeto([0, INICIO.y - 3, INICIO.x + 5, 8], null);
    return this.region;
  }
}

function valle(): Region {
  const c = new Constructor(7, 'pasto', {
    nombre: 'Valle Sereno',
    intro: 'Las granjas quedaron vacías. El puente sobre el río está roto.',
    zombies: 14,
    paso: { tipo: 'puente', madera: 12 },
  });
  c.esparcir([['arbol', 0.09], ['arbusto', 0.07]]);
  for (const rect of [[9, 5, 10, 8], [26, 27, 12, 9], [55, 6, 9, 10]] as Rect[]) {
    c.suelo(rect, 'cultivo');
    c.objeto(rect, null);
    c.esparcir([['maiz', 0.55]], rect);
    c.objeto([rect[0], rect[1] - 1, rect[2], 1], 'cerca');
  }
  c.grande('granero', 22, 7);
  c.grande('casa', 12, 27);
  c.grande('casa', 37, 11);
  c.grande('granero', 58, 27);
  c.camino('tierra');
  c.barrera('agua');
  c.caja(27, 13);
  c.caja(41, 17);
  c.objeto([31, 4, 5, 4], null);
  c.grande('molino', 32, 5);
  c.grande('casa', 2, 13).hogar = true;
  c.senderos('tierra');
  c.variar('arbol', ['arbol', 'arbol', 'manzano', 'arbol_oscuro', 'arbol_otono']);
  c.variar('arbusto', ['arbusto', 'arbusto_flor']);
  c.props(['pozo', 'espantapajaros', 'carretilla', 'heno', 'buzon', 'tronco_caido', 'roca'], 18, ['pasto']);
  c.detalles(['flores', 'flores_azules', 'mata', 'mata', 'piedritas'], 0.09, ['pasto']);
  c.detalles(['piedritas'], 0.05, ['tierra']);
  c.cartel(10, 18, 'cartel_lia');
  c.secreto('gnomo1', 33, 3);
  c.secreto('oso', 59, 12);
  return c.terminar();
}

function bosque(): Region {
  const c = new Constructor(23, 'pasto', {
    nombre: 'Bosque de Umbría',
    intro: 'Árboles hasta donde alcanza la vista. Una horda tapa el único paso.',
    zombies: 20,
    paso: { tipo: 'sirena', pilas: 2 },
  });
  c.esparcir([['pino', 0.17], ['arbol', 0.07], ['arbusto', 0.11], ['roca', 0.03]]);
  for (const rect of [[14, 8, 7, 6], [30, 28, 8, 7], [56, 10, 6, 6]] as Rect[]) c.objeto(rect, null);
  c.grande('cabana', 15, 9, true); // una pila
  c.grande('cabana', 58, 29).secreto = 'camara';
  c.grande('cabana', 31, 30, true); // la otra
  c.camino('tierra');
  c.barrera('roca');
  c.caja(36, 29);
  c.caja(59, 13);
  c.suelo([0, 0, ANCHO, ALTO], 'hojarasca');
  c.camino('tierra');
  c.senderos('tierra');
  c.variar('pino', ['pino', 'pino', 'pino_alto']);
  c.variar('arbol', ['arbol_oscuro', 'arbol', 'arbol_otono']);
  c.variar('arbusto', ['arbusto', 'arbusto', 'arbusto_flor']);
  c.props(['tronco_caido', 'tronco_caido', 'fogata', 'pozo', 'roca'], 14, ['hojarasca']);
  c.detalles(['setas', 'hojas', 'hojas', 'mata', 'piedritas', 'flores_azules'], 0.12, ['hojarasca']);
  c.detalles(['hojas'], 0.08, ['tierra']);
  c.torre();
  c.secreto('gnomo2', 5, 37);
  return c.terminar();
}

function ciudad(): Region {
  const c = new Constructor(41, 'acera', {
    nombre: 'Ciudad Ferrán',
    intro: 'El portón pide 3 piezas: una en la calle, otra en el hospital y otra en la gasolinera.',
    zombies: 30,
    paso: { tipo: 'porton', piezas: 3 },
  });
  c.esparcir([['barril', 0.035], ['arbusto', 0.035]]);
  for (const y of [3, 11, 25, 33]) {
    for (const x of [8, 18, 28, 38, 54, 63]) {
      c.objeto([x - 1, y - 1, 8, 7], null);
      if (x === 38 && y === 3) c.grande('hospital', x, y, true);
      else if (x === 18 && y === 25) c.grande('gasolinera', x, y, true);
      else {
        const r = c.azar();
        c.grande(r < 0.45 ? 'apartamentos' : r < 0.7 ? 'tienda' : 'casa', x, y);
      }
    }
  }
  // Calles entre las manzanas; el camino principal es la avenida.
  for (const x of [15, 25, 35, 60]) c.suelo([x, 0, 2, ALTO], 'asfalto');
  for (const y of [8, 31, 39]) c.suelo([0, y, ANCHO, 2], 'asfalto');
  c.camino('asfalto');
  for (const x of [15, 25, 35, 60]) for (const y of [CAMINO_Y - 2, CAMINO_Y + 3]) c.suelo([x, y, 2, 1], 'cebra');
  for (const x of [15, 25, 35, 60]) c.objeto([x, 0, 2, ALTO], null);
  // Autos abandonados: ocupan un carril y dejan libre el otro.
  for (const [x, y] of [[12, 21], [29, 20], [41, 21], [56, 20], [12, 9], [31, 9], [44, 32], [52, 9], [12, 31], [31, 31]]) {
    c.grande(c.azar() < 0.5 ? 'auto_rojo' : 'auto_azul', x, y);
  }
  c.barrera('cerca');
  c.caja(45, 17, true);
  c.caja(26, 17);
  c.caja(5, 34);
  c.senderos('acera');
  c.variar('arbusto', ['arbusto', 'arbusto_flor']);
  c.props(['farola', 'farola', 'banco', 'hidrante', 'cubo_basura', 'semaforo', 'barrera_obra', 'buzon', 'sacos'], 34, ['acera']);
  c.detalles(['basura', 'papeles', 'grieta', 'vidrios', 'alcantarilla', 'maleta'], 0.05, ['asfalto']);
  c.detalles(['basura', 'papeles', 'grieta', 'mata'], 0.04, ['acera']);
  c.region.grandes.find((g) => g.tipo === 'apartamentos')!.secreto = 'consola';
  c.secreto('gnomo3', 66, 3);
  return c.terminar();
}

function cienaga(): Region {
  const c = new Constructor(59, 'barro', {
    nombre: 'La Ciénaga',
    intro: 'El canal se tragó la pasarela. Solo una barca puede cruzarlo.',
    zombies: 20,
    paso: { tipo: 'barca' },
  });
  c.esparcir([['junco', 0.17], ['arbol', 0.06], ['arbusto', 0.04]]);
  for (let i = 0; i < 34; i++) {
    const x = 6 + Math.floor(c.azar() * 60);
    const y = Math.floor(c.azar() * (ALTO - 4));
    const charco: Rect = [x, y, 2 + Math.floor(c.azar() * 4), 2 + Math.floor(c.azar() * 3)];
    c.objeto(charco, null);
    c.suelo(charco, 'agua');
  }
  const palafitos: [number, number][] = [[29, 8], [17, 28], [57, 12], [36, 30]];
  for (const [x, y] of palafitos) {
    c.objeto([x - 1, y - 1, 7, 7], null);
    c.suelo([x - 1, y - 1, 7, 7], 'barro');
  }
  const [norte, deElias, , sur] = palafitos.map(([x, y]) => c.grande('palafito', x, y));
  norte.conPieza = sur.conPieza = true; // las medicinas
  deElias.elias = true;
  c.camino('tierra');
  c.barrera('agua');
  c.caja(25, 14);
  c.senderos('tierra');
  c.variar('arbol', ['sauce', 'sauce', 'arbol_seco', 'arbol_oscuro']);
  c.props(['arbol_seco', 'bote', 'tronco_caido', 'red', 'barril'], 16, ['barro']);
  c.detalles(['nenufar'], 0.16, ['agua']);
  c.detalles(['mata', 'setas', 'piedritas', 'charco', 'charco'], 0.09, ['barro']);
  c.secreto('gnomo4', 62, 37);
  c.secreto('pato', 12, 5);
  return c.terminar();
}

function puerto(): Region {
  const c = new Constructor(83, 'arena', {
    nombre: 'Puerto Aurora',
    intro: 'Las balizas están tras la cerca. 3 piezas: dos en las bodegas y una fuera.',
    zombies: 26,
    paso: { tipo: 'porton', piezas: 3 },
  });
  c.region.metaX = 62;
  c.esparcir([['barril', 0.012], ['arbusto', 0.05], ['roca', 0.012]]);
  const edificios: [TipoEdificio, number, number, boolean?][] = [
    ['bodega', 9, 6, true], ['casa', 20, 29], ['tienda', 31, 8], ['bodega', 37, 30, true],
    ['casa', 53, 7], ['tienda', 53, 29],
  ];
  for (const [tipo, x, y, conPieza] of edificios) {
    c.objeto([x - 1, y - 1, 8, 7], null);
    c.grande(tipo, x, y, conPieza);
  }
  c.suelo([58, 0, ANCHO - 58, ALTO], 'muelle');
  c.objeto([60, 0, ANCHO - 60, ALTO], null);
  c.esparcir([['barril', 0.04]], [60, 0, 6, ALTO]);
  c.camino('tierra');
  c.suelo([58, CAMINO_Y, 10, 2], 'muelle');
  c.suelo([68, 0, 4, ALTO], 'agua'); // el mar va al final para cortar el camino
  c.barrera('cerca');
  c.grande('barco', 68, CAMINO_Y - 4);
  // El faro, en un desvío pasado el portón: dentro está el cuaderno del farero.
  // Cerca del camino para que la linterna se vea al cruzar.
  c.objeto([49, 10, 4, 6], null);
  c.grande('faro', 49, 11);
  c.caja(29, 24, true);
  c.caja(41, 14);
  for (const [tipo, x, y] of [
    ['grua', 59, 5], ['contenedor_rojo', 60, 11], ['contenedor_azul', 59, 14], ['contenedor_azul', 60, 28],
    ['contenedor_rojo', 62, 31], ['grua', 59, 35], ['contenedor_rojo', 43, 10], ['contenedor_azul', 14, 14],
  ] as [Grande['tipo'], number, number][]) {
    c.objeto([x - 1, y - 1, 5, 4], null);
    c.grande(tipo, x, y);
  }
  c.senderos('tierra');
  c.variar('roca', ['roca']);
  c.variar('arbusto', ['arbusto']);
  c.props(['palmera', 'palmera', 'bote', 'ancla', 'sacos', 'barrera_obra'], 24, ['arena']);
  c.props(['noray', 'noray', 'ancla', 'red', 'palets', 'bidon'], 14, ['muelle']);
  c.detalles(['concha', 'concha', 'piedritas', 'mata'], 0.07, ['arena']);
  c.detalles(['charco', 'papeles', 'grieta'], 0.05, ['muelle']);
  c.cartel(52, 18, 'cartel_faro');
  c.secreto('gnomo5', 61, 39);
  c.secreto('botella', 4, 38);
  return c.terminar();
}

export const REGIONES = [valle, bosque, ciudad, cienaga, puerto];
