// Interiores de los edificios, dibujados con texto para poder editarlos a mano.
//   #  pared      .  suelo     D  salida     A  armario (escondite)
//   C  caja       P  caja importante (pieza si el edificio la guarda)
//   M  mesa       B  cama      E  estante    b  barril     Z  zombie
//   L  el cuaderno del farero
import type { Objeto, Region, Suelo, TipoEdificio } from './map.ts';

export const PLANOS: Record<TipoEdificio, { nombre: string; suelo: Suelo; planos: string[][] }> = {
  casa: {
    nombre: 'Casa', suelo: 'madera',
    planos: [
      [
        '#############',
        '#BB..#...C.A#',
        '#....#......#',
        '#A...#..MM..#',
        '#....#..MM..#',
        '##.###......#',
        '#...........#',
        '#C.....P....#',
        '######D######',
      ],
      [
        '#############',
        '#C....A....A#',
        '#..MM.......#',
        '#..MM..#....#',
        '####.###.####',
        '#BB..#.#..BB#',
        '#..........C#',
        '#b...P......#',
        '######D######',
      ],
      [
        '#############',
        '#BB.#....E.A#',
        '#...#....E..#',
        '#C..#.......#',
        '#.......##.##',
        '##.##...#...#',
        '#A......#..C#',
        '#..MM...#P..#',
        '######D######',
      ],
    ],
  },
  granero: {
    nombre: 'Granero', suelo: 'madera',
    planos: [
      [
        '###############',
        '#bb...Z.....bb#',
        '#b...........C#',
        '#...###.###...#',
        '#A..#P....#..A#',
        '#...#.....#...#',
        '#C............#',
        '#.............#',
        '#######D#######',
      ],
      [
        '###############',
        '#C....#.#....C#',
        '#.....#P#.....#',
        '#.....#.#.....#',
        '#bb.........bb#',
        '#..Z..........#',
        '#A...bbbbb...A#',
        '#.............#',
        '#######D#######',
      ],
      [
        '###############',
        '#A..#.....#..C#',
        '#...#..Z..#...#',
        '#.bb#.....#bb.#',
        '#.............#',
        '#.MM.......MM.#',
        '#C...........P#',
        '#bb..........A#',
        '#######D#######',
      ],
    ],
  },
  cabana: {
    nombre: 'Cabaña', suelo: 'madera',
    planos: [
      [
        '###########',
        '#A...C..BB#',
        '#.........#',
        '#..MM....P#',
        '#.........#',
        '#b.......A#',
        '#####D#####',
      ],
      [
        '###########',
        '#BB..#...A#',
        '#....#....#',
        '#C...#..MM#',
        '##.###....#',
        '#A.....P.b#',
        '#####D#####',
      ],
      [
        '###########',
        '#C..A#BB..#',
        '#....#....#',
        '#.MM.#....#',
        '#......b..#',
        '#P.......A#',
        '#####D#####',
      ],
    ],
  },
  tienda: {
    nombre: 'Tienda', suelo: 'baldosa',
    planos: [
      [
        '###############',
        '#C.....Z....CA#',
        '#.............#',
        '#.EEEE...EEEE.#',
        '#.............#',
        '#.EEEE...EEEE.#',
        '#.............#',
        '#A..MMM....P..#',
        '#######D#######',
      ],
      [
        '###############',
        '#A...#.....Z.C#',
        '#....#........#',
        '#.P..#..E.E.E.#',
        '#.......E.E.E.#',
        '##.###..E.E.E.#',
        '#C...#.......A#',
        '#bb..#..MMM...#',
        '#######D#######',
      ],
      [
        '###############',
        '#C.EE..A..EE.C#',
        '#.............#',
        '#EE..EEEEE..EE#',
        '#......Z......#',
        '#EE..EEEEE..EE#',
        '#.............#',
        '#A.P.......MM.#',
        '#######D#######',
      ],
    ],
  },
  hospital: {
    nombre: 'Hospital', suelo: 'baldosa',
    planos: [
      [
        '#################',
        '#B.B.#.....#B.BA#',
        '#....#..P..#....#',
        '#..Z........Z...#',
        '##.###.....###.##',
        '#...............#',
        '#A..MM.....MM..C#',
        '#...............#',
        '#EE..........EEA#',
        '########D########',
      ],
    ],
  },
  gasolinera: {
    nombre: 'Gasolinera', suelo: 'baldosa',
    planos: [
      [
        '###############',
        '#bb.#....P...C#',
        '#b..#.........#',
        '#..A#..Z......#',
        '#...#...EEE...#',
        '##.##.........#',
        '#.......EEE..A#',
        '#C............#',
        '#######D#######',
      ],
    ],
  },
  apartamentos: {
    nombre: 'Apartamentos', suelo: 'madera',
    planos: [
      [
        '###############',
        '#BB.A#...#A.BB#',
        '#....#.Z.#....#',
        '#C...#...#...C#',
        '##.###...###.##',
        '#.............#',
        '###.###.###.###',
        '#A.....#....MM#',
        '#..P...#......#',
        '#..MM.........#',
        '#######D#######',
      ],
      [
        '###############',
        '#A.BB#C.P#BB.A#',
        '#....#...#....#',
        '#....#...#....#',
        '###.####.###.##',
        '#......Z......#',
        '#.MM..###..MM.#',
        '#.....#.#.....#',
        '#C...........A#',
        '#b....#...#..b#',
        '#######D#######',
      ],
      [
        '###############',
        '#BB..C#A#C..BB#',
        '#.....#.#.....#',
        '##.####.####.##',
        '#......Z......#',
        '####.##.##.####',
        '#A..#.....#..A#',
        '#.M.#.....#.M.#',
        '#.....P.......#',
        '#..C#.....#C..#',
        '#######D#######',
      ],
    ],
  },
  palafito: {
    nombre: 'Palafito', suelo: 'madera',
    planos: [
      [
        '###########',
        '#BB...b.C.#',
        '#.........#',
        '#A..###...#',
        '#.......P.#',
        '#b.MM....A#',
        '#####D#####',
      ],
      [
        '###########',
        '#A...#..C.#',
        '#.BB.#....#',
        '#....#..P.#',
        '#.##.##.###',
        '#b.......A#',
        '#####D#####',
      ],
      [
        '###########',
        '#C..BBB..A#',
        '#.........#',
        '###..b..###',
        '#A.......P#',
        '#..MM.MM..#',
        '#####D#####',
      ],
    ],
  },
  faro: {
    nombre: 'Faro', suelo: 'madera',
    planos: [
      [
        '#########',
        '##..L..##',
        '#A......#',
        '#E....BB#',
        '#..MM...#',
        '#b.....P#',
        '##.....##',
        '####D####',
      ],
    ],
  },
  bodega: {
    nombre: 'Bodega', suelo: 'baldosa',
    planos: [
      [
        '#################',
        '#bb...C..bb...PA#',
        '#b..............#',
        '#..EEEE...EEEE..#',
        '#.......Z.......#',
        '#..EEEE...EEEE..#',
        '#A.............C#',
        '#..bb.......bb..#',
        '#...............#',
        '########D########',
      ],
      [
        '#################',
        '#C..bb..#..bb..P#',
        '#...bb..#..bb...#',
        '#.......#.......#',
        '#..Z.........Z..#',
        '#.......#.......#',
        '#EEEE...#...EEEE#',
        '#...............#',
        '#A.bb.......bb.C#',
        '########D########',
      ],
      [
        '#################',
        '#A.............A#',
        '#.EEEEEE.EEEEEE.#',
        '#.......Z.......#',
        '#.EEEEEE.EEEEEE.#',
        '#...............#',
        '#.bb.EEEEEEE.bb.#',
        '#C.............P#',
        '#...............#',
        '########D########',
      ],
    ],
  },
};

const LEYENDA: Record<string, Objeto | null> = {
  '#': 'pared', '.': null, D: 'salida', A: 'armario', C: 'caja', P: 'caja',
  M: 'mesa', B: 'cama', E: 'estante', b: 'barril', Z: null, L: 'mueble',
};

/** Los planos distintos de un tipo, más sus reflejos. */
export const variantesDe = (tipo: TipoEdificio) => PLANOS[tipo].planos.length * 2;

export function planoDe(tipo: TipoEdificio, variante: number): string[] {
  const { planos } = PLANOS[tipo];
  const v = variante % variantesDe(tipo);
  const plano = planos[v % planos.length];
  return v < planos.length ? plano : plano.map((fila) => [...fila].reverse().join(''));
}

interface Estilo {
  /** Cómo se ve aquí cada objeto del plano. */
  cambios: Partial<Record<Objeto, string>>;
  /** Muebles que se arriman a la pared de arriba si no estorban el paso. */
  extras: string[];
  suelo: string[];
  pared: string[];
}

export const ESTILOS: Record<TipoEdificio, Estilo> = {
  casa: { cambios: {}, extras: ['cocina', 'nevera', 'sofa', 'tv', 'planta', 'lavabo'], suelo: ['tapete', 'papeles', 'vidrios'], pared: ['ventana_int', 'cuadro', 'reloj'] },
  granero: { cambios: { barril: 'heno' }, extras: ['heno', 'herramientas', 'heno', 'barril'], suelo: ['paja', 'paja', 'charco'], pared: ['ventana_int'] },
  cabana: { cambios: { mesa: 'mesa_rustica' }, extras: ['chimenea', 'herramientas', 'sofa', 'barril'], suelo: ['tapete', 'paja'], pared: ['cuadro', 'ventana_int'] },
  tienda: { cambios: { estante: 'gondola', mesa: 'mostrador' }, extras: ['nevera', 'maquina', 'gondola', 'planta'], suelo: ['papeles', 'vidrios', 'charco'], pared: ['cuadro', 'reloj', 'cartel'] },
  hospital: { cambios: { cama: 'camilla', mesa: 'carro_medico', estante: 'estante_medicinas' }, extras: ['monitor', 'lavabo', 'estante_medicinas', 'planta'], suelo: ['papeles', 'mancha', 'vidrios'], pared: ['cruz', 'reloj', 'ventana_int'] },
  gasolinera: { cambios: { estante: 'gondola', mesa: 'mostrador' }, extras: ['maquina', 'bidon', 'nevera', 'bidon'], suelo: ['charco', 'papeles', 'vidrios'], pared: ['cartel', 'reloj'] },
  apartamentos: { cambios: {}, extras: ['cocina', 'nevera', 'sofa', 'tv', 'planta', 'lavabo'], suelo: ['tapete', 'vidrios', 'papeles'], pared: ['ventana_int', 'cuadro'] },
  faro: { cambios: {}, extras: ['chimenea', 'herramientas', 'barril', 'planta'], suelo: ['papeles', 'charco'], pared: ['ventana_int', 'cuadro', 'reloj'] },
  palafito: { cambios: { mesa: 'mesa_pesca' }, extras: ['red', 'cocina', 'barril', 'planta'], suelo: ['charco', 'paja'], pared: ['ventana_int', 'cuadro'] },
  bodega: { cambios: { estante: 'palets' }, extras: ['bidon', 'palets', 'herramientas', 'bidon'], suelo: ['charco', 'papeles', 'vidrios'], pared: ['cartel', 'ventana_int'] },
};

/** ¿Se sigue llegando a todo el suelo libre, y a cada caja y armario? */
function todoAccesible(region: Region): boolean {
  const salida = salidaDe(region);
  const libre = (x: number, y: number) => region.objetos[y]?.[x] === null;
  const vistos = new Set<string>();
  const cola = [[salida.x, salida.y - 1]];
  while (cola.length) {
    const [x, y] = cola.pop()!;
    if (!libre(x, y) || vistos.has(`${x},${y}`)) continue;
    vistos.add(`${x},${y}`);
    cola.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return region.objetos.every((fila, y) =>
    fila.every((o, x) => {
      if (o === null) return vistos.has(`${x},${y}`);
      if (o !== 'caja' && o !== 'armario') return true;
      return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => vistos.has(`${x + dx},${y + dy}`));
    }),
  );
}

/** Viste el interior: cambia dibujos, arrima muebles y reparte detalles. */
function decorar(region: Region, tipo: TipoEdificio, variante: number) {
  const estilo = ESTILOS[tipo];
  let semilla = variante * 977 + tipo.length * 131 + tipo.charCodeAt(0);
  const azar = (n: number) => {
    semilla = (semilla * 1664525 + 1013904223) % 4294967296;
    return Math.floor((semilla / 4294967296) * n);
  };

  region.objetos.forEach((fila, y) =>
    fila.forEach((o, x) => {
      const textura = o && estilo.cambios[o];
      if (textura) region.aspecto.set(`${x},${y}`, textura);
    }),
  );

  const salida = salidaDe(region);
  const huecos: { x: number; y: number }[] = [];
  region.objetos.forEach((fila, y) =>
    fila.forEach((o, x) => {
      const ocupado = region.durmientes.some((d) => d.x === x && d.y === y);
      const entrada = x === salida.x && y === salida.y - 1;
      if (o === null && region.objetos[y - 1]?.[x] === 'pared' && !ocupado && !entrada) huecos.push({ x, y });
    }),
  );
  let puestos = 0;
  while (huecos.length && puestos < 4) {
    const [{ x, y }] = huecos.splice(azar(huecos.length), 1);
    region.objetos[y][x] = 'mueble';
    if (!todoAccesible(region)) {
      region.objetos[y][x] = null;
      continue;
    }
    region.aspecto.set(`${x},${y}`, estilo.extras[(variante + puestos) % estilo.extras.length]);
    puestos++;
  }

  region.objetos.forEach((fila, y) =>
    fila.forEach((o, x) => {
      // Adornos de pared: solo en las caras que dan a una habitación.
      const debajo = region.objetos[y + 1]?.[x];
      if (o === 'pared' && debajo !== undefined && debajo !== 'pared' && debajo !== 'salida') {
        const tapado = debajo !== null && debajo !== 'mesa';
        if (!tapado && azar(100) < 28) region.adornos.push({ x, y, textura: estilo.pared[azar(estilo.pared.length)], enPared: true });
      } else if (o === null && azar(100) < 9) {
        region.adornos.push({ x, y, textura: estilo.suelo[azar(estilo.suelo.length)], enPared: false });
      }
    }),
  );
}

export function crearInterior(tipo: TipoEdificio, conPieza = false, variante = 0, secreto?: string, conElias = false): Region {
  const { nombre, suelo } = PLANOS[tipo];
  const plano = planoDe(tipo, variante);
  const region: Region = {
    nombre,
    intro: '',
    zombies: 0,
    paso: { tipo: 'sirena', pilas: 0 }, // dentro no hay paso que abrir
    metaX: Infinity,
    ancho: plano[0].length,
    alto: plano.length,
    suelo: plano.map((fila) => [...fila].map(() => suelo)),
    objetos: plano.map((fila) => [...fila].map((c) => LEYENDA[c])),
    grandes: [],
    cajasConPieza: new Set(),
    secretos: new Map(),
    durmientes: [],
    aspecto: new Map(),
    adornos: [],
  };
  plano.forEach((fila, y) =>
    [...fila].forEach((c, x) => {
      if (c === 'Z') region.durmientes.push({ x, y });
      if (c === 'L') region.aspecto.set(`${x},${y}`, 'libro');
      if (c === 'P' && conPieza) region.cajasConPieza.add(`${x},${y}`);
    }),
  );
  decorar(region, tipo, variante);
  if (secreto) esconder(region, secreto);
  if (conElias) region.elias = alFondo(region);
  return region;
}

/** El suelo libre más alejado de la salida. */
function alFondo(region: Region) {
  const salida = salidaDe(region);
  let mejor = { x: salida.x, y: salida.y - 1 };
  let lejos = -1;
  region.objetos.forEach((fila, y) =>
    fila.forEach((o, x) => {
      const d = Math.hypot(x - salida.x, y - salida.y);
      if (o === null && d > lejos && !region.durmientes.some((z) => z.x === x && z.y === y)) {
        lejos = d;
        mejor = { x, y };
      }
    }),
  );
  return mejor;
}

function esconder(region: Region, id: string) {
  const { x, y } = alFondo(region);
  region.secretos.set(`${x},${y}`, id);
}

// Tu casa. T tele, R radio, H hacha, S sofá.
const HOGAR = [
  '###########',
  '#BB.#S.T.R#',
  '#...#.....#',
  '#...#..MM.#',
  '##.##.....#',
  '#H.......C#',
  '#A.......E#',
  '#####D#####',
];
const PROPIOS: Record<string, string> = { T: 'tv_noticias', R: 'radio', H: 'hacha_apoyada', S: 'sofa' };

export function crearHogar(): Region {
  const region: Region = {
    nombre: 'Tu casa',
    intro: '',
    zombies: 0,
    paso: { tipo: 'sirena', pilas: 0 },
    metaX: Infinity,
    ancho: HOGAR[0].length,
    alto: HOGAR.length,
    suelo: HOGAR.map((fila) => [...fila].map(() => 'madera' as Suelo)),
    objetos: HOGAR.map((fila) => [...fila].map((c) => (c in PROPIOS ? 'mueble' : LEYENDA[c]))),
    grandes: [],
    cajasConPieza: new Set(),
    secretos: new Map(),
    durmientes: [],
    aspecto: new Map(),
    adornos: [
      { x: 6, y: 0, textura: 'ventana_tapiada', enPared: true },
      { x: 3, y: 4, textura: 'ventana_tapiada', enPared: true },
      { x: 8, y: 0, textura: 'calendario', enPared: true },
      { x: 7, y: 2, textura: 'tapete', enPared: false },
      { x: 3, y: 5, textura: 'papeles', enPared: false },
    ],
    hogar: true,
  };
  HOGAR.forEach((fila, y) =>
    [...fila].forEach((c, x) => {
      if (c in PROPIOS) region.aspecto.set(`${x},${y}`, PROPIOS[c]);
    }),
  );
  return region;
}

/** Casilla de la salida de un interior. */
export function salidaDe(region: Region) {
  const y = region.alto - 1;
  return { x: region.objetos[y].indexOf('salida'), y };
}
