// Genera todo el pixel art del juego en public/sprites (arte nativo ampliado x2).
// Uso: npm run sprites
// Atención: sobrescribe los PNG. Si editas alguno a mano, no vuelvas a ejecutarlo.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const SALIDA = new URL('../public/sprites/', import.meta.url);
const BORDE = 0x2a1a24;

let semilla = 11;
const azar = (n) => {
  semilla = (semilla * 1664525 + 1013904223) % 4294967296;
  return Math.floor((semilla / 4294967296) * n);
};

class Lienzo {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Uint8Array(w * h * 4);
  }
  px(x, y, c, a = 255) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.d.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, a], (y * this.w + x) * 4);
    return this;
  }
  lleno(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[(y * this.w + x) * 4 + 3] > 0;
  }
  rect(x, y, w, h, c, a = 255) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.px(i, j, c, a);
    return this;
  }
  elipse(cx, cy, rx, ry, c, a = 255) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.px(x, y, c, a);
      }
    }
    return this;
  }
  /** Puntos al azar, solo sobre lo ya pintado. */
  motas(n, c, x = 0, y = 0, w = this.w, h = this.h) {
    for (let i = 0; i < n; i++) {
      const px = x + azar(w);
      const py = y + azar(h);
      if (this.lleno(px, py)) this.px(px, py, c);
    }
    return this;
  }
  contorno(c = BORDE) {
    const puntos = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.lleno(x, y)) continue;
        if (this.lleno(x + 1, y) || this.lleno(x - 1, y) || this.lleno(x, y + 1) || this.lleno(x, y - 1)) {
          puntos.push([x, y]);
        }
      }
    }
    for (const [x, y] of puntos) this.px(x, y, c);
    return this;
  }
  pegar(otro, dx, dy) {
    for (let y = 0; y < otro.h; y++) {
      for (let x = 0; x < otro.w; x++) {
        const i = (y * otro.w + x) * 4;
        if (!otro.d[i + 3]) continue;
        const [r, g, b, a] = otro.d.subarray(i, i + 4);
        this.px(x + dx, y + dy, (r << 16) | (g << 8) | b, a);
      }
    }
    return this;
  }
  espejo() {
    const l = new Lienzo(this.w, this.h);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        l.d.set(this.d.subarray(i, i + 4), (y * this.w + (this.w - 1 - x)) * 4);
      }
    }
    return l;
  }
  png(k = 2) {
    const w = this.w * k;
    const h = this.h * k;
    const filas = Buffer.alloc((w * 4 + 1) * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (Math.floor(y / k) * this.w + Math.floor(x / k)) * 4;
        filas.set(this.d.subarray(i, i + 4), y * (w * 4 + 1) + 1 + x * 4);
      }
    }
    const bloque = (tipo, datos) => {
      const cuerpo = Buffer.concat([Buffer.from(tipo), datos]);
      const b = Buffer.alloc(cuerpo.length + 8);
      b.writeUInt32BE(datos.length, 0);
      cuerpo.copy(b, 4);
      b.writeUInt32BE(crc32(cuerpo), b.length - 4);
      return b;
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(h, 4);
    ihdr.set([8, 6], 8);
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      bloque('IHDR', ihdr),
      bloque('IDAT', deflateSync(filas)),
      bloque('IEND', Buffer.alloc(0)),
    ]);
  }
}

const hechos = new Map();
function guardar(nombre, lienzo) {
  hechos.set(nombre, lienzo);
  writeFileSync(new URL(`${nombre}.png`, SALIDA), lienzo.png());
}

// ---------- Personajes: 20x30. Filas = animación x dirección; 6 columnas ----------
// Animaciones: 0 quieto (2 cuadros), 1 andar (6), 2 la especial: sigilo o perseguir (6).

const hojasHechas = [];

/** Aclara u oscurece un color. */
function tinte(c, k) {
  const canal = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return (canal((c >> 16) & 255) << 16) | (canal((c >> 8) & 255) << 8) | canal(c & 255);
}

function figura(dir, anim, k, e) {
  const l = new Lienzo(20, 30);
  const z = !!e.zombie;
  const persigue = z && anim === 2;
  const sigilo = !z && anim === 2;
  const anda = anim === 1 || anim === 2;
  const lado = dir === 'izquierda';
  const atras = dir === 'arriba';

  const respira = anim === 0 ? k % 2 : 0;
  const rebote = anda && k % 3 === 1 ? -1 : 0;
  const baja = (sigilo ? 4 : 0) + respira + rebote;
  const vaiven = z && anda && !lado ? [0, 1, 1, 0, -1, -1][k] : 0; // tambaleo
  const pasoDe = [0, 1, 1, 0, -1, -1];
  const paso = anda ? pasoDe[k] : 0;

  const r = (x, y, w, h, c) => l.rect(x + vaiven, y + baja, w, h, c);
  const p = (x, y, c) => l.px(x + vaiven, y + baja, c);
  const piel = e.piel;
  const pielS = tinte(piel, -0.18);
  const ropaS = tinte(e.ropa, -0.25);
  const ropaL = tinte(e.ropa, 0.18);
  const manga = e.manga ?? e.ropa;

  // ----- Piernas -----
  const cadera = 21 + (sigilo ? 2 : 0) + rebote;
  const pierna = (x, alzada, color, inclinada = 0) => {
    const fin = 27 - alzada;
    for (let y = cadera; y <= fin; y++) {
      const dx = Math.round((inclinada * (y - cadera + 1)) / Math.max(1, fin - cadera + 1));
      const bota = y >= fin - 1;
      l.rect(x + dx, y, 3, 1, bota ? e.botas : color);
      if (bota && lado && y === fin) l.px(x + dx - 1, y, e.botas);
    }
  };
  const pantS = tinte(e.pantalon, -0.22);
  if (lado) {
    const zancada = anda ? [3, 2, 0, -3, -2, 0][k] * (sigilo ? 0.7 : 1) : 0;
    pierna(9, anda && k >= 3 ? 1 : 0, pantS, Math.round(-zancada));
    pierna(8, anda && k < 3 && k > 0 ? 1 : 0, e.pantalon, Math.round(zancada));
  } else {
    // Los zombies arrastran una pierna: apenas la levantan.
    pierna(6, paso > 0 ? (z ? 1 : 2) : 0, e.pantalon);
    pierna(11, paso < 0 ? 2 : 0, pantS);
    l.rect(9, cadera, 2, 2, e.pantalon);
  }

  // ----- Brazo de atrás (perfil) -----
  const balanceo = anda && !persigue ? paso : 0;
  if (lado && !persigue) r(11 - balanceo * 2, 14, 2, 6, ropaS);

  // ----- Mochila de perfil -----
  if (lado && e.mochila) {
    r(13, 13, 4, 8, e.mochila);
    r(13, 13, 4, 2, tinte(e.mochila, 0.25));
    r(16, 15, 1, 6, tinte(e.mochila, -0.3));
    r(13, 11, 4, 2, 0x5f9a3c);
  }

  // ----- Torso -----
  const tx = lado ? 7 : 6;
  const tw = lado ? 6 : 8;
  r(tx, 13, tw, 8, e.ropa);
  r(tx + tw - 2, 13, 2, 8, ropaS);
  r(tx, 13, 2, 3, ropaL);
  r(tx, 20, tw, 1, e.cinto ?? ropaS);
  if (e.falda) r(tx - 1, 20, tw + 2, 3, e.ropa);
  if (dir === 'abajo') {
    r(9, 13, 2, 7, e.camisa ?? ropaS);
    if (e.corbata) r(9, 13, 2, 5, e.corbata);
    if (e.peto) {
      r(7, 16, 6, 5, e.peto);
      r(7, 13, 1, 3, e.peto);
      r(12, 13, 1, 3, e.peto);
    }
    if (e.delantal) r(8, 16, 4, 6, e.delantal);
    if (e.placa) p(7, 15, 0xf2c94c);
    if (e.cruz) {
      r(11, 14, 1, 3, 0xd4142a);
      r(10, 15, 3, 1, 0xd4142a);
    }
    if (e.mochila) {
      r(6, 13, 1, 6, e.mochila);
      r(13, 13, 1, 6, e.mochila);
    }
    if (e.bufanda) {
      r(6, 13, 8, 2, e.bufanda);
      r(11, 15, 2, 3, e.bufanda);
    }
  }
  if (atras) {
    if (e.mochila) {
      r(6, 13, 8, 8, e.mochila);
      r(6, 13, 8, 2, tinte(e.mochila, 0.25));
      r(5, 11, 10, 2, 0x5f9a3c);
      r(7, 17, 6, 3, tinte(e.mochila, -0.18));
      p(9, 17, 0xe8c547);
    }
    if (e.peto) r(7, 13, 1, 7, e.peto), r(12, 13, 1, 7, e.peto);
  }
  if (z) {
    // Ropa rota y manchas.
    r(tx + 1, 18, 2, 2, pielS);
    p(tx + 2, 17, 0x7a1f2b);
    p(tx + tw - 2, 16, 0x7a1f2b);
    p(tx + tw - 2, 17, 0x5a1520);
    p(tx + 1, 21, e.ropa);
    p(tx + tw - 1, 21, e.ropa);
  }

  // ----- Brazos -----
  const mano = (x, y, alto = 2) => {
    r(x, y, 2, alto, piel);
    if (z) p(x, y + alto, pielS);
  };
  if (persigue) {
    if (lado) {
      const temblor = k % 2;
      r(3, 14 + temblor, 6, 2, manga);
      r(1, 14 + temblor, 3, 2, piel);
      p(0, 15 + temblor, pielS);
      r(4, 17 - temblor, 6, 2, ropaS);
      r(2, 17 - temblor, 3, 2, pielS);
    } else if (atras) {
      const alza = k % 2;
      r(3, 10 + alza, 3, 5, manga);
      r(14, 11 - alza, 3, 5, ropaS);
      mano(3, 8 + alza);
      mano(15, 9 - alza);
    } else {
      const alza = k % 2;
      r(4, 13, 3, 4, manga);
      r(13, 13, 3, 4, ropaS);
      r(5, 16, 2, 2 - alza, manga);
      r(13, 16, 2, 1 + alza, ropaS);
      r(4, 17 - alza, 4, 3, piel);
      r(12, 16 + alza, 4, 3, piel);
      for (const x of [4, 6, 12, 14]) p(x, x < 10 ? 20 - alza : 19 + alza, pielS);
    }
  } else if (lado) {
    const x = 8 + balanceo * 2;
    if (z) {
      r(6, 14, 2, 4, manga);
      r(3, 17, 4, 2, manga);
      mano(2, 17);
    } else {
      r(x, 14, 3, 5, manga);
      r(x + 2, 14, 1, 5, ropaS);
      mano(x, 19);
    }
  } else {
    const largo = z ? 7 : 6;
    r(4, 13 + balanceo, 2, largo, manga);
    r(14, 13 - balanceo, 2, largo, ropaS);
    mano(4, 13 + balanceo + largo);
    mano(14, 13 - balanceo + largo);
  }

  // ----- Cabeza -----
  // Los zombies la llevan ladeada.
  const hx = vaiven + (z && !lado ? 1 : 0) + (lado && (sigilo || persigue) ? -1 : 0);
  const hy = baja + (z && anim !== 2 ? 1 : 0);
  const R = (x, y, w, h, c) => l.rect(x + hx, y + hy, w, h, c);
  const P = (x, y, c) => l.px(x + hx, y + hy, c);
  const pelo = e.pelo;
  const peloS = tinte(pelo, -0.3);
  const peloL = tinte(pelo, 0.25);

  R(5, 3, 10, 10, piel);
  R(4, 4, 12, 8, piel);
  R(14, 5, 2, 7, pielS);
  R(6, 12, 8, 1, pielS);

  if (atras) {
    R(4, 2, 12, 9, pelo);
    R(5, 1, 10, 1, pelo);
    R(5, 11, 10, 1, peloS);
    R(6, 3, 4, 2, peloL);
    R(13, 4, 3, 7, peloS);
  } else if (lado) {
    R(5, 1, 10, 3, pelo);
    R(4, 3, 12, 2, pelo);
    R(12, 5, 4, 6, pelo);
    R(14, 5, 2, 6, peloS);
    R(7, 2, 4, 1, peloL);
    P(3, 9, piel);
    P(3, 8, piel);
    R(11, 7, 2, 3, pielS);
  } else {
    R(5, 1, 10, 2, pelo);
    R(4, 2, 12, 3, pelo);
    R(3, 4, 2, 6, pelo);
    R(15, 4, 2, 6, peloS);
    R(5, 5, 4, 1, pelo);
    R(5, 6, 2, 1, pelo);
    R(13, 5, 2, 1, pelo);
    R(6, 2, 4, 1, peloL);
  }

  if (!atras) {
    if (z) {
      const ojos = lado ? [5] : [6, 11];
      for (const x of ojos) {
        R(x, 7, 3, 3, tinte(piel, -0.45));
        R(x + (x < 10 ? 1 : 0), 8, 2, 1, e.ojo);
        P(x + 1, 8, tinte(e.ojo, 0.5));
      }
      const bx = lado ? 4 : 8;
      if (persigue) {
        R(bx, 10, 4, 3, 0x3a0d14);
        R(bx, 10, 4, 1, 0xe9e4d8);
        P(bx + 1, 12, 0xe9e4d8);
      } else {
        R(bx, 11, 4, 1, 0x3a0d14);
        P(bx + 1, 11, 0xe9e4d8);
      }
      P(bx + 3, 12, 0x8f1f2b);
      P(bx + 3, 13, 0x7a1f2b);
      P(lado ? 9 : 14, 6, 0x7a1f2b);
    } else {
      const ojos = lado ? [6] : [6, 12];
      for (const x of ojos) {
        R(x, 7, 2, 3, 0x2a1a24);
        P(x, 7, 0xffffff);
        R(x, 6, 2, 1, peloS);
      }
      if (lado) R(4, 11, 2, 1, 0xa8584a);
      else {
        R(9, 11, 2, 1, 0xa8584a);
        R(4, 10, 2, 1, 0xe8857a);
        R(14, 10, 2, 1, 0xe8857a);
      }
    }
  }

  // ----- Sombreros y peinados -----
  switch (e.gorro) {
    case 'paja':
      R(2, 3, 16, 2, 0xd9b451);
      R(5, 0, 10, 3, 0xecd072);
      R(5, 2, 10, 1, 0xa35a4a);
      break;
    case 'casco':
      R(4, 3, 12, 2, 0xf2c94c);
      R(5, 0, 10, 3, 0xf2c94c);
      R(6, 0, 3, 2, 0xfff2b0);
      break;
    case 'policia':
      R(4, 3, 12, 2, 0x26262c);
      R(5, 0, 10, 3, 0x2f4470);
      R(9, 1, 2, 2, 0xf2c94c);
      break;
    case 'cofia':
      R(6, 0, 8, 3, 0xf7f5ef);
      R(9, 0, 2, 3, 0xd4142a);
      R(8, 1, 4, 1, 0xd4142a);
      break;
    case 'lana':
      R(4, 2, 12, 3, e.lana);
      R(6, 0, 8, 2, e.lana);
      R(4, 4, 12, 1, tinte(e.lana, -0.3));
      break;
    case 'marinero':
      R(5, 2, 10, 2, 0xf7f5ef);
      R(6, 0, 8, 2, 0xf7f5ef);
      R(5, 3, 10, 1, 0x34568a);
      break;
    case 'mono':
      R(lado ? 14 : 7, lado ? 2 : -1, 5, 3, pelo);
      break;
    case 'coleta':
      if (lado) R(15, 5, 3, 7, pelo);
      else if (atras) R(8, 11, 4, 5, peloS);
      break;
  }
  if (e.barba && !atras) {
    R(lado ? 4 : 5, 11, lado ? 8 : 10, 2, e.barba);
    R(lado ? 5 : 7, 13, 5, 1, e.barba);
    R(lado ? 4 : 8, 11, 4, 1, z ? 0x3a0d14 : 0xa8584a);
  }
  if (e.gafas && !atras) {
    for (const x of lado ? [5] : [5, 11]) {
      R(x, 7, 4, 1, 0x2a1a24);
      R(x, 10, 4, 1, 0x2a1a24);
      P(x, 8, 0x2a1a24);
      P(x + 3, 9, 0x2a1a24);
    }
  }
  return l.contorno();
}

function hoja(nombre, estilo) {
  const h = new Lienzo(20 * 6, 30 * 12);
  for (let anim = 0; anim < 3; anim++) {
    ['abajo', 'izquierda', 'derecha', 'arriba'].forEach((dir, fila) => {
      for (let k = 0; k < 6; k++) {
        let f = figura(dir === 'derecha' ? 'izquierda' : dir, anim, anim === 0 ? k % 2 : k, estilo);
        if (dir === 'derecha') f = f.espejo();
        const celda = new Lienzo(20, 30).elipse(9.5, 28, 7, 2, 0x000000, 70).pegar(f, 0, 0);
        h.pegar(celda, k * 20, (anim * 4 + fila) * 30);
      }
    });
  }
  hojasHechas.push(nombre);
  guardar(nombre, h);
}

// ---------- Suelos: una hoja de casillas 16x16 ----------

function casilla(base, ...capas) {
  const l = new Lienzo(16, 16).rect(0, 0, 16, 16, base);
  for (const [n, c] of capas) l.motas(n, c);
  return l;
}

function pasto(flores = false) {
  const l = casilla(0x6aa843, [14, 0x5f9a3c], [10, 0x79b84d]);
  for (let i = 0; i < 3; i++) {
    const x = 1 + azar(13);
    const y = 2 + azar(12);
    l.px(x, y, 0x4e8a34).px(x + 1, y + 1, 0x4e8a34).px(x + 2, y, 0x4e8a34);
  }
  if (flores) {
    for (const c of [0xf6e27a, 0xf2a0b8, 0xffffff]) {
      const x = 2 + azar(12);
      const y = 2 + azar(12);
      l.px(x, y, c).px(x + 1, y, c).px(x, y + 1, 0x4e8a34);
    }
  }
  return l;
}

function tablas(base, junta) {
  const l = casilla(base, [12, junta]);
  for (const y of [0, 5, 10, 15]) l.rect(0, y, 16, 1, junta);
  return l.px(2, 2, BORDE).px(13, 7, BORDE).px(4, 12, BORDE);
}

function agua(cuadro) {
  const l = casilla(0x3d83bd, [8, 0x367aae]);
  l.rect(2 + cuadro * 2, 4, 5, 1, 0x7fc0e8).rect(9 - cuadro * 2, 11, 5, 1, 0x7fc0e8);
  return l;
}

function suelos() {
  const cultivo = casilla(0x8b5a36, [16, 0x7a4c2d]);
  for (const y of [3, 8, 13]) cultivo.rect(0, y, 16, 2, 0x6d4227);
  for (const [x, y] of [[3, 2], [11, 2], [7, 7], [3, 12], [12, 12]]) {
    cultivo.px(x, y, 0x8fd14f).px(x + 1, y - 1, 0x8fd14f).px(x - 1, y - 1, 0x5f9a3c);
  }
  const asfalto = casilla(0x66666e, [20, 0x5b5b63], [8, 0x75757d]);
  const linea = casilla(0x66666e, [16, 0x5b5b63]).rect(3, 15, 9, 1, 0xe8c547);
  const roto = agua(0).rect(0, 2, 5, 3, 0xa8774a).rect(11, 10, 5, 3, 0xa8774a).rect(12, 2, 2, 4, 0x6e4a2a);

  const lista = [
    pasto(),
    pasto(),
    pasto(true),
    casilla(0xc99c66, [18, 0xb8894f], [10, 0xdbb27c]),
    casilla(0xc99c66, [16, 0xb8894f], [6, 0x9c7a4c]),
    cultivo,
    asfalto,
    linea,
    casilla(0x6f5c3f, [24, 0x5a4930], [8, 0x86724e]),
    casilla(0xe5cf98, [18, 0xd4bb80], [8, 0xf3e2b4]),
    agua(0),
    agua(1),
    tablas(0x9c6d44, 0x74502f),
    tablas(0xbd8a55, 0x7e5833),
    roto,
    tablas(0xb58a5c, 0x93693f),
    casilla(0xc9ccc4, [10, 0xb7bab2]).rect(0, 0, 16, 1, 0x9da099).rect(0, 8, 16, 1, 0x9da099).rect(0, 0, 1, 16, 0x9da099).rect(8, 0, 1, 16, 0x9da099),
    casilla(0xa9aab0, [8, 0x9b9ca3]).rect(0, 0, 16, 1, 0x86878f).rect(0, 0, 1, 16, 0x86878f),
    casilla(0x66666e, [12, 0x5b5b63]).rect(0, 1, 16, 3, 0xd9d9d2).rect(0, 7, 16, 3, 0xd9d9d2).rect(0, 13, 16, 3, 0xd9d9d2),
    casilla(0x4f7f3a, [22, 0x456f33], [8, 0x5f9244], [5, 0x8a6a3a]),
    casilla(0x4f7f3a, [14, 0x456f33], [8, 0x8a6a3a], [4, 0xa9823f]),
  ];
  const h = new Lienzo(16 * lista.length, 16);
  lista.forEach((l, i) => h.pegar(l, i * 16, 0));
  guardar('suelos', h);
}

// ---------- Objetos ----------

function utileria() {
  const roca = new Lienzo(16, 16);
  roca.elipse(8, 10, 7, 5, 0x83828c).elipse(7, 8, 5, 4, 0x9d9ca6).elipse(6, 6, 2.5, 1.5, 0xbfbec6);
  guardar('roca', roca.motas(10, 0x6b6a74).contorno());

  const tocon = new Lienzo(16, 16);
  tocon.rect(4, 9, 8, 5, 0x6b4429).elipse(7.5, 9, 4.5, 2.5, 0xc99c66).px(7, 9, 0x8b5a36);
  guardar('tocon', tocon.contorno());

  const cerca = new Lienzo(16, 16);
  cerca.rect(6, 1, 4, 14, 0x9c6d44).rect(9, 1, 1, 14, 0x74502f).rect(6, 0, 3, 1, 0xbd8a55);
  cerca.rect(0, 5, 16, 2, 0x9c6d44).rect(0, 10, 16, 2, 0x74502f);
  guardar('cerca', cerca);

  // Cerca vista de lado, para las franjas verticales.
  const cercaV = new Lienzo(16, 24);
  cercaV.rect(7, 4, 2, 20, 0x74502f).rect(5, 8, 6, 13, 0x9c6d44).rect(9, 8, 2, 13, 0x74502f).rect(5, 7, 6, 1, 0xbd8a55);
  guardar('cerca_v', cercaV.contorno());

  const caja = (abierta) => {
    const l = new Lienzo(16, 18);
    if (abierta) {
      // Tapa levantada detrás y el fondo vacío.
      l.rect(2, 1, 12, 5, 0x9c6d44).rect(3, 2, 10, 1, 0xbd8a55).rect(3, 4, 10, 1, 0x74502f);
      l.rect(2, 6, 12, 11, 0xb07d48).rect(3, 7, 10, 4, 0x2a1a24).rect(4, 10, 3, 1, 0x6e4a2a).px(10, 9, 0x6e4a2a);
    } else {
      l.rect(2, 4, 12, 13, 0xb07d48).rect(2, 4, 12, 4, 0xd09d62).rect(3, 5, 10, 1, 0xe0b57a);
      l.rect(7, 9, 2, 4, 0xe8c547).px(7, 11, 0x7a5a10);
    }
    l.rect(2, 12, 12, 1, 0x7e5833).rect(2, 8, 2, 9, 0x8b5f36).rect(12, 8, 2, 9, 0x8b5f36);
    for (const [x, y] of [[2, 8], [13, 8], [2, 16], [13, 16]]) l.px(x, y, 0xc9ccd4);
    return l.contorno();
  };
  guardar('caja', caja(false));
  guardar('caja_abierta', caja(true));

  const barril = new Lienzo(16, 20);
  barril.rect(3, 3, 10, 16, 0x9c6d44).rect(2, 6, 12, 10, 0x9c6d44).rect(10, 3, 3, 16, 0x74502f).rect(3, 5, 2, 12, 0xbd8a55);
  for (const x of [6, 9]) barril.rect(x, 4, 1, 14, 0x74502f);
  for (const y of [6, 15]) barril.rect(2, y, 12, 2, 0x55565f).rect(3, y, 3, 1, 0x9a9ea9);
  barril.elipse(7.5, 3, 5, 2, 0xbd8a55).elipse(7.5, 3, 3, 1, 0x8b5f36);
  guardar('barril', barril.contorno());

  const tronco = new Lienzo(16, 16);
  for (const x of [1, 8]) {
    tronco.rect(x, 0, 7, 16, 0x7a5130).rect(x + 5, 0, 2, 16, 0x5c3c24).rect(x + 1, 0, 1, 16, 0x9c6d44);
  }
  guardar('tronco', tronco.motas(14, 0x4d3120));

  const porton = new Lienzo(16, 24);
  porton.rect(0, 2, 2, 22, 0x8d919c).rect(14, 2, 2, 22, 0x8d919c).rect(0, 4, 16, 2, 0xb6bac4);
  for (let y = 7; y < 22; y++) {
    for (let x = 2; x < 14; x++) if ((x + y) % 4 === 0 || (x - y + 40) % 4 === 0) porton.px(x, y, 0x9a9ea9);
  }
  porton.rect(5, 12, 6, 5, 0xe8c547).rect(7, 13, 2, 3, BORDE).rect(0, 22, 16, 2, 0x6d7079);
  guardar('porton', porton);

  const senal = new Lienzo(16, 24);
  senal.rect(7, 10, 2, 13, 0x74502f).rect(1, 3, 11, 8, 0xbd8a55);
  for (let i = 0; i < 4; i++) senal.rect(12 + i, 3 + i, 1, 8 - i * 2, 0xbd8a55);
  senal.rect(3, 6, 7, 2, 0x74502f).px(8, 5, 0x74502f).px(8, 8, 0x74502f);
  guardar('senal', senal.contorno());

  const baliza = new Lienzo(16, 32);
  baliza.rect(4, 27, 8, 4, 0x6d7079).rect(6, 12, 4, 15, 0xe9e4d8).rect(6, 15, 4, 3, 0xd8432f);
  baliza.rect(6, 21, 4, 3, 0xd8432f).rect(5, 7, 6, 5, 0xffb020).rect(6, 8, 2, 2, 0xfff2b0).rect(4, 5, 8, 2, 0x6d7079);
  guardar('baliza', baliza.contorno());

  guardar('bloque', new Lienzo(16, 16));
}

// ---------- Edificios: `ancho` x `alto` casillas, más una de alto para el tejado ----------

function edificio(nombre, ancho, alto, dibujar) {
  const w = ancho * 16;
  const h = alto * 16 + 16;
  const l = new Lienzo(w, h);
  // La puerta cae en el centro de una casilla, la misma que usa el juego para entrar.
  const puerta = Math.floor(ancho / 2) * 16 + 8;
  dibujar(l, w, h, puerta);
  guardar(nombre, l.contorno());
}

function ventana(l, x, y, { w = 13, h = 11, tapiada = false, rota = false, marco = 0x4d3120 } = {}) {
  l.rect(x, y, w, h, marco).rect(x + 2, y + 2, w - 4, h - 4, 0x8fd0e8);
  l.rect(x + Math.floor(w / 2), y + 2, 1, h - 4, marco).rect(x + 2, y + 2, 2, 2, 0xd4f0fa);
  l.rect(x - 1, y + h, w + 2, 1, 0xd9c7a0);
  if (rota) l.rect(x + 3, y + 4, 3, 3, BORDE).px(x + 6, y + 3, BORDE).px(x + 2, y + 7, BORDE);
  if (tapiada) {
    for (let i = 0; i < w; i++) l.rect(x + i, y + 2 + Math.floor((i * (h - 6)) / w), 1, 2, 0xbd8a55);
    l.px(x + 1, y + 3, BORDE).px(x + w - 2, y + h - 3, BORDE);
  }
}

function puertaDe(l, cx, h, color = 0x7a5130) {
  l.rect(cx - 7, h - 22, 14, 21, 0x3d2718).rect(cx - 5, h - 20, 10, 19, color);
  l.rect(cx - 3, h - 18, 6, 6, 0x5c3c24).rect(cx - 3, h - 10, 6, 7, 0x5c3c24).px(cx + 3, h - 11, 0xe8c547);
  l.rect(cx - 8, h - 1, 16, 1, 0x8d919c);
}

/** Tejado a dos aguas visto de frente, con tejas. */
function tejado(l, w, alto, teja, oscura, clara) {
  for (let y = 1; y < alto; y++) {
    const m = Math.max(0, 9 - Math.floor(y / 2));
    l.rect(1 + m, y, w - 2 - m * 2, 1, y % 5 === 0 ? oscura : teja);
    if (y % 5 === 1) l.rect(2 + m, y, w - 4 - m * 2, 1, clara);
    if (y % 5 > 1) for (let x = 3 + m + (Math.floor(y / 5) % 2) * 3; x < w - 3 - m; x += 7) l.px(x, y, oscura);
  }
  l.rect(0, alto, w, 2, oscura).rect(3, alto + 2, w - 6, 1, BORDE);
}

function muro(l, w, desde, h, color, junta, paso = 5) {
  l.rect(3, desde, w - 6, h - desde - 1, color);
  for (let y = desde + paso; y < h - 1; y += paso) l.rect(3, y, w - 6, 1, junta);
  l.rect(w - 7, desde, 4, h - desde - 1, junta).rect(3, h - 4, w - 6, 3, junta);
}

/** Hiedra y grietas: el abandono. */
function abandono(l, w, desde, h) {
  for (let i = 0; i < 3; i++) {
    let x = 5 + azar(w - 10);
    let y = desde + 2 + azar(8);
    for (let j = 0; j < 7; j++) {
      l.px(x, y, 0x3d2f33);
      x += azar(3) - 1;
      y += 1;
    }
  }
  for (let i = 0; i < 70; i++) {
    const y = h - 2 - azar(14);
    const x = azar(2) ? 3 + azar(9) : w - 4 - azar(9);
    l.px(x, y, azar(2) ? 0x4f8a3a : 0x6fae45);
  }
}

function edificios() {
  edificio('casa', 5, 4, (l, w, h, p) => {
    muro(l, w, 36, h, 0xe6c99a, 0xcfae7c);
    tejado(l, w, 36, 0xb85042, 0x8a362e, 0xcc6a55);
    l.rect(58, 2, 9, 14, 0x9a6a5a).rect(57, 1, 11, 3, 0x6d4a40).rect(59, 8, 7, 1, 0x6d4a40);
    ventana(l, 8, 44, { rota: true });
    ventana(l, w - 21, 44);
    ventana(l, 8, 62, {});
    ventana(l, w - 21, 62, { tapiada: true });
    puertaDe(l, p, h);
    for (let x = 8; x < 21; x += 3) l.px(x, 72, 0xd8435b).px(x + 1, 73, 0x4f8a3a);
    abandono(l, w, 40, h);
  });

  edificio('granero', 6, 4, (l, w, h, p) => {
    muro(l, w, 34, h, 0xa8453a, 0x8a362e, 100);
    for (let x = 9; x < w - 6; x += 7) l.rect(x, 34, 1, h - 35, 0x8a362e);
    tejado(l, w, 34, 0x7b7f88, 0x54575f, 0x9296a0);
    l.rect(w / 2 - 9, 40, 18, 13, 0xf1ead8).rect(w / 2 - 7, 42, 14, 9, BORDE).rect(w / 2 - 5, 47, 10, 4, 0xe8c547);
    l.rect(p - 13, h - 27, 26, 26, 0xf1ead8).rect(p - 11, h - 25, 22, 24, 0x7a2f28);
    for (let i = 0; i < 22; i++) l.px(p - 11 + i, h - 25 + i, 0xf1ead8).px(p + 10 - i, h - 25 + i, 0xf1ead8);
    l.rect(p - 1, h - 25, 2, 24, 0xf1ead8);
    ventana(l, 8, 60, { tapiada: true });
    ventana(l, w - 21, 60, { rota: true });
    abandono(l, w, 38, h);
  });

  edificio('cabana', 5, 4, (l, w, h, p) => {
    for (let y = 36; y < h - 1; y += 6) {
      l.rect(2, y, w - 4, 6, 0x8b5f36).rect(2, y, w - 4, 1, 0xa9784a).rect(2, y + 5, w - 4, 1, 0x5c3c24);
      for (const x of [2, w - 6]) l.elipse(x + 2, y + 3, 3, 3, 0xc99c66).px(x + 2, y + 3, 0x8b5f36);
    }
    tejado(l, w, 36, 0x4d6b45, 0x34492f, 0x62855a);
    l.motas(90, 0x7fa35a, 4, 4, w - 8, 30);
    l.rect(12, 3, 9, 16, 0x83828c).rect(11, 2, 11, 3, 0x6b6a74).motas(12, 0xbfbec6, 12, 6, 9, 12);
    ventana(l, 9, 50, {});
    ventana(l, w - 22, 50, { tapiada: true });
    puertaDe(l, p, h, 0x6b4429);
    abandono(l, w, 40, h);
  });

  edificio('tienda', 5, 4, (l, w, h, p) => {
    muro(l, w, 22, h, 0xd9b98a, 0xbd9a6c, 6);
    l.rect(1, 12, w - 2, 12, 0x8a6a4a).rect(1, 12, w - 2, 2, 0xa9845c);
    l.rect(14, 2, w - 28, 16, 0x3f6f5a).rect(16, 4, w - 32, 12, 0x559478);
    // Carrito de compras en el rótulo.
    l.rect(34, 7, 11, 1, 0xf1ead8).rect(35, 8, 9, 4, 0xf1ead8).rect(32, 5, 3, 1, 0xf1ead8).px(36, 13, 0xf1ead8).px(42, 13, 0xf1ead8);
    for (let x = 3; x < w - 3; x += 6) {
      const c = Math.floor(x / 6) % 2 ? 0xf1ead8 : 0xd8432f;
      l.rect(x, 40, 6, 9, c).rect(x + 1, 49, 4, 2, c);
    }
    ventana(l, 6, 54, { w: 22, h: 20, rota: true });
    ventana(l, w - 28, 54, { w: 22, h: 20, tapiada: true });
    puertaDe(l, p, h, 0x4a6b8a);
    abandono(l, w, 28, h);
  });

  edificio('hospital', 6, 5, (l, w, h, p) => {
    muro(l, w, 20, h, 0xe9e6de, 0xcbc8c0, 9);
    l.rect(1, 12, w - 2, 9, 0xb9b6ae).rect(1, 12, w - 2, 2, 0xd9d6ce);
    l.rect(w / 2 - 11, 1, 22, 22, 0xf7f5ef).rect(w / 2 - 3, 4, 6, 16, 0xd4142a).rect(w / 2 - 8, 9, 16, 6, 0xd4142a);
    for (const y of [28, 47, 66]) {
      for (const x of [7, 26, w - 39, w - 20]) {
        ventana(l, x, y, { rota: (x + y) % 3 === 0, tapiada: (x + y) % 5 === 1, marco: 0x6d7a8a });
      }
    }
    l.rect(p - 14, h - 27, 28, 4, 0xd4142a);
    l.rect(p - 9, h - 23, 18, 22, 0x6d7a8a).rect(p - 7, h - 21, 6, 20, 0x8fd0e8).rect(p + 1, h - 21, 6, 20, 0x8fd0e8);
    abandono(l, w, 24, h);
  });

  edificio('gasolinera', 6, 4, (l, w, h, p) => {
    muro(l, w, 30, h, 0xdfe3e6, 0xbfc5ca, 7);
    l.rect(0, 14, w, 16, 0xd8432f).rect(0, 19, w, 5, 0xf1ead8).rect(0, 28, w, 2, 0x8f3029);
    l.rect(8, 2, 20, 13, 0xf2c94c).rect(12, 4, 8, 9, 0x26262c).rect(20, 6, 3, 1, 0x26262c).rect(22, 6, 1, 6, 0x26262c);
    for (const x of [8, w - 20]) {
      l.rect(x, h - 24, 12, 22, 0xd8432f).rect(x + 2, h - 21, 8, 6, 0x8fd0e8).rect(x + 2, h - 12, 8, 2, 0xf1ead8);
      l.rect(x + 12, h - 18, 2, 11, 0x26262c).rect(x - 1, h - 2, 14, 1, 0x6d7079);
    }
    ventana(l, 24, 42, { w: 18, h: 16, rota: true, marco: 0x6d7079 });
    puertaDe(l, p, h, 0x6d7a8a);
    abandono(l, w, 34, h);
  });

  edificio('apartamentos', 6, 5, (l, w, h, p) => {
    muro(l, w, 16, h, 0xb0685a, 0x935346, 4);
    for (let y = 18; y < h - 4; y += 8) for (let x = 6 + (((y - 18) / 8) % 2) * 5; x < w - 8; x += 11) l.rect(x, y, 1, 3, 0x935346);
    l.rect(1, 8, w - 2, 9, 0x6d7079).rect(1, 8, w - 2, 2, 0x8d919c);
    l.rect(10, 1, 14, 8, 0xb6bac4).elipse(17, 5, 3, 3, 0x54575f).rect(w - 30, 3, 20, 6, 0x9a9ea9);
    for (const y of [22, 43, 64]) {
      for (const x of [8, 27, w - 40, w - 21]) {
        ventana(l, x, y, { rota: (x + y) % 4 === 0, tapiada: (x + y) % 3 === 2 });
      }
    }
    puertaDe(l, p, h, 0x3f5a4a);
    abandono(l, w, 20, h);
  });

  edificio('palafito', 5, 4, (l, w, h, p) => {
    for (const x of [5, 20, w - 24, w - 9]) l.rect(x, h - 20, 4, 19, 0x5c3c24).rect(x, h - 20, 1, 19, 0x7a5130);
    l.rect(3, 34, w - 6, h - 46, 0xa9845c);
    for (let x = 8; x < w - 4; x += 6) l.rect(x, 34, 1, h - 46, 0x7e5f3f);
    l.rect(1, h - 13, w - 2, 4, 0x6b4429).rect(1, h - 13, w - 2, 1, 0x9c6d44);
    tejado(l, w, 34, 0xc2a24c, 0x93782f, 0xdcc06a);
    l.motas(120, 0x93782f, 3, 3, w - 6, 30);
    ventana(l, 9, 44, {});
    ventana(l, w - 22, 44, { rota: true });
    puertaDe(l, p, h, 0x6b4429);
    for (let y = h - 8; y < h - 1; y += 3) l.rect(p - 8, y, 16, 1, 0x9c6d44);
    abandono(l, w, 36, h - 14);
  });

  edificio('bodega', 6, 4, (l, w, h, p) => {
    muro(l, w, 28, h, 0x7f95a0, 0x647883, 100);
    for (let x = 6; x < w - 4; x += 4) l.rect(x, 28, 1, h - 29, 0x647883);
    for (let y = 2; y < 29; y++) {
      const m = Math.max(0, Math.round(16 - Math.sqrt(y * 10)));
      l.rect(1 + m, y, w - 2 - m * 2, 1, y % 6 === 0 ? 0x4d5f69 : 0x93a7b1);
    }
    l.motas(60, 0xa8643a, 4, 6, w - 8, h - 10);
    l.rect(p - 15, h - 30, 30, 29, 0x3d4a52);
    for (let y = h - 28; y < h - 1; y += 4) l.rect(p - 13, y, 26, 3, 0x9a9ea9);
    l.rect(p - 13, h - 4, 26, 3, 0xf2c94c);
    ventana(l, 8, 40, { rota: true, marco: 0x3d4a52 });
    ventana(l, w - 21, 40, { tapiada: true, marco: 0x3d4a52 });
    abandono(l, w, 32, h);
  });
}

function interiores() {
  const pared = casilla(0x8c6f62, [10, 0x7a5f54]);
  for (const y of [0, 5, 10]) pared.rect(0, y, 16, 1, 0x5f4a42);
  pared.rect(4, 1, 1, 4, 0x5f4a42).rect(12, 6, 1, 4, 0x5f4a42).rect(0, 13, 16, 3, 0x4a3a34);
  guardar('pared', pared);
  guardar('pared_techo', casilla(0x3d3038, [14, 0x342930]).rect(0, 0, 16, 1, 0x57454f));

  const salida = new Lienzo(16, 16);
  salida.rect(0, 0, 16, 16, 0x1c141a).rect(2, 0, 12, 6, 0x9b3b32).rect(3, 1, 10, 4, 0xc0564a);
  guardar('salida', salida);

  muebles();
  adornos();
}

/** Un prop de 16 de ancho: `dibujar` lo pinta y se le añade sombra y contorno. */
function prop(nombre, alto, dibujar) {
  const figura = new Lienzo(16, alto);
  dibujar(figura);
  figura.contorno();
  guardar(nombre, new Lienzo(16, alto).elipse(7.5, alto - 2, 7.5, 2, 0x000000, 60).pegar(figura, 0, 0));
}

const COLORES = [0xd8432f, 0x4a77b8, 0xf2c94c, 0x5f9a3c, 0xe9e4d8, 0xa35ab0];
const color = () => COLORES[azar(COLORES.length)];

/** Tablero con sus patas, base de varias mesas. */
function tablero(l, claro, medio, oscuro) {
  l.rect(1, 9, 14, 5, claro).rect(1, 9, 14, 1, 0xf0d0a0).rect(1, 14, 14, 2, medio);
  l.rect(2, 16, 2, 6, oscuro).rect(12, 16, 2, 6, oscuro).rect(4, 18, 8, 1, oscuro);
}

function muebles() {
  prop('armario', 28, (l) => {
    l.rect(1, 3, 14, 22, 0x9c6d44).rect(0, 1, 16, 3, 0xbd8a55).rect(0, 3, 16, 1, 0x74502f);
    for (const x of [2, 9]) {
      l.rect(x, 6, 5, 16, 0x8b5f36).rect(x, 6, 5, 1, 0x74502f).rect(x + 1, 7, 3, 6, 0xa9784a).rect(x + 1, 15, 3, 6, 0xa9784a);
    }
    l.rect(7, 4, 2, 20, 0x5c3c24).rect(6, 13, 1, 3, 0xe8c547).rect(9, 13, 1, 3, 0xe8c547);
    l.rect(2, 25, 2, 2, 0x5c3c24).rect(12, 25, 2, 2, 0x5c3c24);
  });

  prop('mesa', 24, (l) => {
    tablero(l, 0xbd8a55, 0x8b5f36, 0x74502f);
    l.elipse(5, 11, 3, 1.5, 0xe9e4d8).px(5, 11, 0xc4483a);
    l.rect(10, 7, 2, 4, 0xe9e4d8).px(10, 6, 0xffb020).px(10, 5, 0xfff2b0);
    l.rect(12, 10, 2, 2, 0x4a77b8);
  });

  prop('mesa_rustica', 24, (l) => {
    tablero(l, 0x9c6d44, 0x6b4429, 0x5c3c24);
    for (const x of [5, 10]) l.rect(x, 10, 1, 4, 0x74502f);
    l.rect(6, 4, 4, 6, 0x55565f).rect(7, 5, 2, 4, 0xffd060).rect(7, 3, 2, 1, 0x55565f).px(7, 6, 0xfff2b0);
  });

  prop('mesa_pesca', 24, (l) => {
    tablero(l, 0xa9845c, 0x7e5f3f, 0x5c3c24);
    for (const [x, y] of [[2, 10], [8, 11]]) {
      l.rect(x + 1, y, 3, 2, 0x9fc4d6).px(x, y, 0x6d93a8).px(x + 4, y, 0x9fc4d6).px(x + 5, y - 1, 0x6d93a8).px(x + 5, y + 1, 0x6d93a8).px(x + 1, y, BORDE);
    }
  });

  prop('mostrador', 24, (l) => {
    l.rect(0, 11, 16, 11, 0x8b5f36).rect(0, 9, 16, 3, 0xd09d62).rect(2, 14, 12, 6, 0x74502f).rect(3, 15, 10, 4, 0x9c6d44);
    l.rect(3, 4, 9, 5, 0x55565f).rect(4, 2, 6, 3, 0x2a1a24).rect(5, 3, 4, 1, 0x7fe08a);
    for (let x = 4; x < 11; x += 2) l.px(x, 6, 0xe9e4d8).px(x, 8, 0xe9e4d8);
  });

  prop('carro_medico', 24, (l) => {
    l.rect(2, 10, 12, 2, 0xd9dde2).rect(2, 17, 12, 2, 0xb6bac4).rect(2, 10, 1, 10, 0x8d919c).rect(13, 10, 1, 10, 0x8d919c);
    l.rect(4, 6, 2, 4, 0x8fd0e8).rect(7, 7, 2, 3, 0xd8432f).rect(10, 5, 3, 5, 0xe9e4d8).px(11, 7, 0xd8432f);
    l.rect(4, 15, 7, 2, 0xf7f5ef).rect(3, 20, 2, 2, 0x26262c).rect(11, 20, 2, 2, 0x26262c);
  });

  const cama = (nombre, marco, colcha, brillo, cruz) =>
    prop(nombre, 28, (l) => {
      l.rect(1, 2, 14, 5, marco).rect(2, 3, 12, 2, brillo === 0xffffff ? 0xd9dde2 : 0xbd8a55);
      l.rect(1, 7, 14, 18, marco).rect(2, 7, 12, 16, 0xe9e4d8);
      l.rect(4, 8, 8, 4, 0xffffff).rect(4, 11, 8, 1, 0xcfcabc);
      l.rect(2, 14, 12, 9, colcha).rect(2, 13, 12, 2, 0xf7f5ef).rect(2, 15, 2, 8, brillo === 0xffffff ? 0xcbc8c0 : 0x3a5f94);
      if (cruz) l.rect(7, 16, 2, 6, 0xd4142a).rect(5, 18, 6, 2, 0xd4142a);
      else for (let y = 17; y < 23; y += 3) l.rect(4, y, 10, 1, brillo);
      l.rect(1, 25, 2, 2, marco).rect(13, 25, 2, 2, marco);
    });
  cama('cama', 0x74502f, 0x4a77b8, 0x7ba3d8, false);
  cama('camilla', 0x8d919c, 0xdfe7e4, 0xffffff, true);

  const mueble = (nombre, fuera, dentro, balda, contenido) =>
    prop(nombre, 28, (l) => {
      l.rect(1, 2, 14, 24, fuera).rect(1, 2, 14, 2, balda).rect(2, 4, 12, 20, dentro);
      for (const y of [10, 17, 24]) {
        l.rect(2, y, 12, 1, balda);
        for (let x = 2; x < 13; x += 3) if (azar(5)) contenido(l, x, y);
      }
    });
  // Libros de distintas alturas.
  mueble('estante', 0x74502f, 0x4d3120, 0x9c6d44, (l, x, y) => {
    for (let i = 0; i < 3; i++) {
      const alto = 3 + azar(3);
      l.rect(x + i, y - alto, 1, alto, color());
    }
  });
  // Latas y cajas de la tienda.
  mueble('gondola', 0x8d919c, 0x55565f, 0xd9dde2, (l, x, y) => {
    const c = color();
    if (azar(2)) l.rect(x, y - 4, 2, 4, c).rect(x, y - 4, 2, 1, 0xd9dde2).rect(x, y - 2, 2, 1, 0xf7f5ef);
    else l.rect(x, y - 5, 3, 5, c).rect(x, y - 3, 3, 1, 0xf7f5ef);
  });
  mueble('estante_medicinas', 0xe9e6de, 0x8fa8b4, 0xf7f5ef, (l, x, y) => {
    l.rect(x, y - 4, 2, 4, azar(2) ? 0xf7f5ef : 0xc9823a).rect(x, y - 5, 2, 1, 0x55565f).px(x, y - 2, 0xd4142a);
  });

  prop('palets', 28, (l) => {
    for (const [x, y, w, h] of [[1, 15, 8, 8], [9, 17, 6, 6], [3, 6, 9, 9]]) {
      l.rect(x, y, w, h, 0xc99c66).rect(x, y, w, 2, 0xdbb27c).rect(x + Math.floor(w / 2) - 1, y, 2, h, 0x9c7a4c);
      l.rect(x, y + h - 1, w, 1, 0x8b5f36);
    }
    l.rect(0, 23, 16, 2, 0x8b5f36).rect(1, 25, 3, 2, 0x5c3c24).rect(7, 25, 3, 2, 0x5c3c24).rect(12, 25, 3, 2, 0x5c3c24);
  });

  prop('heno', 20, (l) => {
    l.rect(1, 6, 14, 12, 0xd9b451).rect(1, 6, 14, 3, 0xecd072).motas(30, 0xb8922f, 1, 9, 14, 9).motas(14, 0xf6e49a, 1, 6, 14, 6);
    for (const x of [4, 11]) l.rect(x, 6, 1, 12, 0x8b5a36);
    l.px(0, 7, 0xd9b451).px(15, 9, 0xd9b451).px(2, 5, 0xecd072).px(12, 5, 0xecd072);
  });

  prop('nevera', 28, (l) => {
    l.rect(2, 2, 12, 23, 0xdfe7ea).rect(11, 2, 3, 23, 0xb9c5ca).rect(3, 3, 7, 1, 0xf7fbfc).rect(2, 10, 12, 1, 0x7f8f96);
    l.rect(11, 6, 1, 3, 0x55565f).rect(11, 12, 1, 5, 0x55565f).rect(4, 13, 3, 3, 0xf2c94c).px(5, 5, 0xd8432f);
    l.rect(3, 25, 2, 2, 0x55565f).rect(11, 25, 2, 2, 0x55565f);
  });

  prop('cocina', 24, (l) => {
    l.rect(1, 9, 14, 14, 0xd9dde2).rect(1, 9, 14, 3, 0x55565f).rect(3, 14, 10, 7, 0x3d2f33).rect(4, 15, 8, 4, 0x6b4c3a);
    for (const x of [3, 6, 9, 12]) l.px(x, 12, 0x26262c);
    l.rect(3, 5, 6, 5, 0x8d919c).rect(2, 5, 8, 1, 0xb6bac4).rect(9, 6, 3, 1, 0x55565f).px(5, 3, 0xffffff).px(6, 2, 0xffffff);
  });

  prop('lavabo', 24, (l) => {
    l.rect(3, 2, 10, 8, 0x8d919c).rect(4, 3, 8, 6, 0xa8d8e8).rect(5, 4, 2, 3, 0xe0f4fa);
    l.rect(2, 13, 12, 4, 0xf7fbfc).rect(4, 13, 8, 2, 0xa8d8e8).rect(7, 10, 2, 4, 0x8d919c).rect(6, 17, 4, 6, 0xdfe7ea);
  });

  prop('sofa', 22, (l) => {
    l.rect(2, 5, 12, 9, 0x6f8a4a).rect(2, 5, 12, 2, 0x8aa862).rect(0, 9, 4, 10, 0x55703a).rect(12, 9, 4, 10, 0x55703a);
    l.rect(3, 13, 10, 5, 0x7f9c56).rect(7, 13, 1, 5, 0x55703a).rect(1, 19, 2, 2, 0x5c3c24).rect(13, 19, 2, 2, 0x5c3c24);
    l.rect(9, 9, 4, 4, 0xd8432f);
  });

  prop('tv', 24, (l) => {
    l.rect(2, 5, 12, 10, 0x55565f).rect(3, 6, 8, 8, 0x26323a).rect(4, 7, 2, 2, 0x8fb8c8).rect(12, 7, 1, 2, 0xd9dde2).px(12, 11, 0xd9dde2);
    l.rect(5, 2, 1, 3, 0x8d919c).rect(10, 3, 1, 2, 0x8d919c).px(4, 1, 0x8d919c).px(11, 2, 0x8d919c);
    l.rect(1, 15, 14, 3, 0x9c6d44).rect(2, 18, 2, 5, 0x74502f).rect(12, 18, 2, 5, 0x74502f);
  });

  prop('planta', 26, (l) => {
    l.rect(4, 17, 8, 7, 0xc4683a).rect(3, 16, 10, 2, 0xdb8250).rect(10, 18, 2, 6, 0x9a4f2a);
    l.elipse(8, 11, 5, 5, 0x3d8a3f).elipse(5, 8, 3, 4, 0x57a84a).elipse(11, 7, 3, 4, 0x4a9c45).elipse(8, 5, 2, 4, 0x6fbe55);
    l.motas(12, 0x275c2c, 3, 8, 10, 8);
  });

  prop('chimenea', 28, (l) => {
    l.rect(0, 6, 16, 20, 0x83828c).rect(0, 4, 16, 3, 0x74502f).rect(3, 1, 10, 3, 0x55565f);
    for (const y of [11, 16, 21]) l.rect(0, y, 16, 1, 0x6b6a74);
    l.rect(3, 13, 10, 13, 0x2a1a24).elipse(8, 22, 4, 3.5, 0xff7b20).elipse(8, 23, 2.5, 2.5, 0xffd060).px(8, 17, 0xff7b20).px(6, 19, 0xffb020);
    l.rect(4, 25, 8, 1, 0x5c3c24);
  });

  prop('herramientas', 28, (l) => {
    l.rect(1, 3, 14, 17, 0x9c6d44).rect(1, 3, 14, 1, 0xbd8a55).rect(2, 20, 1, 7, 0x74502f).rect(13, 20, 1, 7, 0x74502f);
    l.rect(3, 6, 1, 12, 0x74502f).rect(2, 6, 4, 3, 0x9a9ea9);
    l.rect(7, 6, 1, 8, 0x74502f).rect(6, 13, 3, 4, 0x9a9ea9);
    l.rect(11, 6, 1, 6, 0x9a9ea9).rect(10, 12, 3, 5, 0x74502f);
  });

  prop('red', 28, (l) => {
    l.rect(1, 2, 2, 25, 0x74502f).rect(13, 2, 2, 25, 0x74502f).rect(1, 3, 14, 2, 0x9c6d44);
    for (let y = 6; y < 22; y++) for (let x = 3; x < 13; x++) if ((x + y) % 4 === 0 || (x - y + 40) % 4 === 0) l.px(x, y, 0xcfcab0);
    l.elipse(6, 12, 2, 2, 0xd8432f).rect(9, 16, 3, 2, 0x9fc4d6);
  });

  prop('bidon', 22, (l) => {
    l.rect(3, 4, 10, 16, 0xd9a521).rect(10, 4, 3, 16, 0xa87d14).rect(4, 5, 2, 14, 0xf2c94c);
    l.rect(3, 9, 10, 1, 0x7a5a10).rect(3, 15, 10, 1, 0x7a5a10).elipse(7.5, 4, 5, 2, 0xf2c94c).px(6, 4, 0x55565f);
    l.rect(6, 11, 4, 3, 0x26262c);
  });

  prop('maquina', 28, (l) => {
    l.rect(1, 1, 14, 24, 0xc4483a).rect(12, 1, 3, 24, 0x8f3029).rect(2, 3, 9, 16, 0x26323a);
    for (const y of [4, 9, 14]) for (const x of [3, 6, 9]) if (azar(3)) l.rect(x, y, 2, 4, color());
    l.rect(12, 5, 2, 4, 0xd9dde2).rect(3, 21, 7, 2, 0x26262c).rect(2, 25, 2, 2, 0x55565f).rect(12, 25, 2, 2, 0x55565f);
  });

  prop('monitor', 28, (l) => {
    l.rect(2, 4, 12, 10, 0xd9dde2).rect(3, 5, 10, 7, 0x14241c);
    for (const [x, y] of [[3, 9], [4, 9], [5, 9], [6, 7], [7, 11], [8, 6], [9, 9], [10, 9], [11, 9], [12, 9]]) l.px(x, y, 0x5fe07a);
    l.rect(7, 14, 2, 9, 0x8d919c).rect(3, 23, 10, 2, 0x8d919c).rect(3, 25, 2, 2, 0x26262c).rect(11, 25, 2, 2, 0x26262c);
  });
}

/** Detalles sin colisión: en el suelo o colgados de la pared. */
function adornos() {
  const plano = (nombre, dibujar) => {
    const l = new Lienzo(16, 16);
    dibujar(l);
    guardar(nombre, l);
  };
  plano('tapete', (l) => {
    l.rect(1, 3, 14, 11, 0x9b3b32).rect(2, 4, 12, 9, 0xd9a05a).rect(3, 5, 10, 7, 0x9b3b32).rect(6, 7, 4, 3, 0xe8c547);
    for (let y = 4; y < 13; y += 2) l.px(0, y, 0xd9a05a).px(15, y, 0xd9a05a);
  });
  plano('papeles', (l) => {
    l.rect(2, 3, 5, 4, 0xefeadc).rect(3, 4, 3, 1, 0x8d919c).rect(9, 8, 5, 5, 0xddd6c2).rect(10, 10, 3, 1, 0x8d919c).rect(4, 11, 3, 3, 0xefeadc);
  });
  plano('vidrios', (l) => {
    for (const [x, y] of [[3, 4], [8, 3], [12, 9], [5, 11], [9, 13], [2, 8]]) l.px(x, y, 0xe0f4fa).px(x + 1, y, 0x9fd6ea).px(x, y + 1, 0x9fd6ea);
  });
  plano('mancha', (l) => {
    l.elipse(7, 9, 5, 3, 0x5a1520, 150).elipse(11, 6, 2, 1.5, 0x5a1520, 150).px(3, 4, 0x5a1520, 150).px(13, 12, 0x5a1520, 150);
  });
  plano('charco', (l) => {
    l.elipse(8, 9, 6, 4, 0x3a4a5a, 120).elipse(6, 8, 2, 1, 0xbfd8e8, 130);
  });
  plano('paja', (l) => {
    for (let i = 0; i < 16; i++) {
      const x = 1 + azar(12);
      const y = 2 + azar(12);
      l.px(x, y, 0xe2c25e).px(x + 1, y, 0xd9b451).px(x + 2, y + (azar(2) ? 1 : -1), 0xe2c25e);
    }
  });
  plano('ventana_int', (l) => {
    l.rect(2, 2, 12, 10, 0x5c3c24).rect(3, 3, 10, 8, 0x8fd0e8).rect(7, 3, 2, 8, 0x5c3c24).rect(3, 6, 10, 1, 0x5c3c24);
    l.rect(1, 12, 14, 1, 0xd9c7a0).px(4, 4, 0xe0f4fa).px(5, 4, 0xe0f4fa);
    for (let i = 0; i < 12; i++) l.rect(2 + i, 8 - Math.floor(i / 3), 1, 2, 0xbd8a55);
  });
  plano('cuadro', (l) => {
    l.rect(3, 2, 10, 10, 0xc99c3a).rect(4, 3, 8, 8, 0x8fc0d8).rect(4, 8, 8, 3, 0x5f9a3c).elipse(9, 5, 1.5, 1.5, 0xf6e27a);
  });
  plano('reloj', (l) => {
    l.elipse(7.5, 7, 5, 5, 0x55565f).elipse(7.5, 7, 4, 4, 0xf7f5ef).rect(7, 4, 1, 4, BORDE).rect(8, 7, 3, 1, BORDE);
  });
  plano('cruz', (l) => {
    l.rect(3, 2, 10, 10, 0xf7f5ef).rect(7, 3, 2, 8, 0xd4142a).rect(4, 6, 8, 2, 0xd4142a);
  });
  plano('cartel', (l) => {
    l.rect(2, 3, 12, 8, 0xe8c547).rect(2, 3, 12, 1, BORDE).rect(2, 10, 12, 1, BORDE);
    l.rect(7, 5, 2, 3, BORDE).rect(7, 9, 2, 1, BORDE);
  });
}

function vehiculos() {
  const auto = (nombre, color, oscuro, claro) => {
    const l = new Lienzo(32, 24);
    l.elipse(16, 21, 15, 3, 0x000000, 60);
    const c = new Lienzo(32, 24);
    c.rect(8, 3, 16, 2, claro).rect(7, 5, 18, 7, color).rect(9, 5, 6, 6, 0x9fd6ea).rect(17, 5, 6, 6, 0x9fd6ea);
    c.rect(10, 6, 2, 2, 0xe0f4fa).rect(18, 6, 2, 2, 0xe0f4fa).px(20, 8, BORDE).px(21, 9, BORDE).px(19, 9, BORDE);
    c.rect(2, 11, 28, 7, color).rect(2, 11, 28, 1, claro).rect(2, 16, 28, 2, oscuro).rect(15, 12, 1, 4, oscuro).rect(12, 13, 2, 1, BORDE);
    c.rect(1, 17, 30, 2, 0x55565f).rect(2, 12, 2, 2, 0xfff2b0).rect(28, 12, 2, 2, 0xd8432f);
    for (const x of [8, 23]) c.elipse(x, 19, 4, 4, 0x26262c).elipse(x, 19, 1.5, 1.5, 0xb6bac4);
    c.motas(14, 0x8b5a36, 3, 11, 26, 6).contorno();
    guardar(nombre, l.pegar(c, 0, 0));
  };
  auto('auto_rojo', 0xc4483a, 0x8f3029, 0xe06a5a);
  auto('auto_azul', 0x4a77b8, 0x34568a, 0x6f9ad6);

  const contenedor = (nombre, color, oscuro, claro) => {
    const l = new Lienzo(48, 30);
    l.rect(1, 3, 46, 8, claro).rect(1, 11, 46, 17, color);
    for (let x = 5; x < 45; x += 4) l.rect(x, 13, 2, 13, oscuro).rect(x, 4, 2, 6, color);
    l.rect(1, 11, 46, 1, oscuro).rect(1, 26, 46, 2, oscuro).rect(38, 14, 1, 11, 0xd9dde2).rect(42, 14, 1, 11, 0xd9dde2);
    l.motas(40, 0x8b5a36, 2, 11, 44, 16);
    guardar(nombre, l.contorno());
  };
  contenedor('contenedor_rojo', 0xb0493c, 0x86342b, 0xcc6a55);
  contenedor('contenedor_azul', 0x3f7a8c, 0x2e5c6b, 0x5a9aad);

  const molino = new Lienzo(48, 64);
  for (let y = 22; y < 62; y++) {
    const m = Math.round(9 + (y - 22) / 5);
    molino.rect(24 - m, y, m * 2, 1, y % 6 === 0 ? 0xbd9a6c : 0xe0c595).rect(24 + m - 4, y, 4, 1, 0xbd9a6c);
  }
  for (let y = 12; y < 23; y++) molino.rect(24 - (y - 10), y, (y - 10) * 2, 1, y % 4 === 0 ? 0x8a362e : 0xb85042);
  molino.rect(19, 50, 10, 12, 0x5c3c24).rect(21, 52, 6, 10, 0x7a5130).rect(20, 34, 8, 7, 0x4d3120).rect(22, 36, 4, 3, 0x8fd0e8);
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    for (let i = 3; i < 22; i++) {
      molino.rect(23 + dx * i, 22 + dy * i, 2, 2, 0x74502f);
      if (i > 7) molino.rect(23 + dx * i + dx * 2, 22 + dy * i - dy * 2, 3, 3, 0xf1ead8);
    }
  }
  molino.elipse(24, 23, 3, 3, 0x55565f);
  guardar('molino', molino.contorno());

  const grua = new Lienzo(48, 80);
  grua.rect(2, 72, 26, 7, 0x6d7079).rect(2, 72, 26, 2, 0x9a9ea9);
  for (const x of [9, 19]) grua.rect(x, 8, 3, 64, 0xd9a521).rect(x, 8, 1, 64, 0xf2c94c);
  for (let y = 14; y < 70; y += 10) for (let i = 0; i < 8; i++) grua.px(12 + i, y + i, 0xa87d14).px(19 - i, y + i, 0xa87d14);
  grua.rect(2, 6, 45, 4, 0xd9a521).rect(2, 6, 45, 1, 0xf2c94c).rect(1, 10, 8, 8, 0x55565f).rect(9, 11, 12, 9, 0xd8432f).rect(12, 13, 6, 4, 0x8fd0e8);
  grua.rect(41, 10, 1, 26, 0x55565f).rect(38, 36, 7, 3, 0x55565f).rect(36, 39, 11, 9, 0xb07d48).rect(36, 43, 11, 1, 0x7e5833);
  guardar('grua', grua.contorno());

  const barco = new Lienzo(64, 40);
  barco.rect(30, 2, 3, 22, 0x74502f).rect(33, 4, 16, 14, 0xf1ead8).rect(33, 9, 16, 3, 0xd8432f);
  barco.rect(12, 16, 16, 9, 0xe9e4d8).rect(15, 18, 4, 4, 0x8fd0e8).rect(21, 18, 4, 4, 0x8fd0e8);
  for (let y = 0; y < 13; y++) barco.rect(3 + y, 25 + y, 58 - y * 2, 1, y < 3 ? 0xbd8a55 : 0x8b5a36);
  barco.rect(8, 31, 48, 1, 0x5c3c24);
  guardar('barco', barco.contorno());
}

// ---------- Naturaleza y exteriores ----------

/** Árbol de copa redonda; cambia la paleta para cada especie. */
function roble(nombre, [fondo, medio, claro, brillo], fruta) {
  const l = new Lienzo(32, 44);
  l.elipse(16, 41, 12, 3, 0x000000, 60);
  const a = new Lienzo(32, 44);
  a.rect(13, 27, 6, 14, 0x7a5130).rect(17, 27, 2, 14, 0x5c3c24).rect(14, 31, 1, 5, 0x9c6d44);
  a.rect(10, 40, 4, 2, 0x7a5130).rect(18, 40, 4, 2, 0x5c3c24);
  a.elipse(16, 20, 14, 11, fondo).elipse(8, 17, 7, 7, medio).elipse(23, 16, 8, 8, medio);
  a.elipse(15, 11, 11, 9, medio).elipse(12, 9, 7, 5, claro).elipse(22, 13, 5, 4, claro).elipse(7, 17, 4, 3, claro);
  a.motas(60, brillo, 3, 3, 24, 17).motas(50, fondo, 3, 18, 26, 13);
  if (fruta) for (const [x, y] of [[7, 19], [14, 24], [21, 20], [25, 14], [11, 13], [18, 8]]) a.rect(x, y, 2, 2, fruta).px(x, y, 0xffd0c0);
  guardar(nombre, l.pegar(a.contorno(), 0, 0));
}

function pinoDe(nombre, pisos, oscuro, medio, claro) {
  const l = new Lienzo(24, 48);
  l.elipse(12, 45, 9, 3, 0x000000, 60);
  const a = new Lienzo(24, 48);
  a.rect(10, 38, 4, 8, 0x6b4429).rect(12, 38, 2, 8, 0x4d3120);
  for (const [arriba, ancho] of pisos) {
    for (let y = 0; y < 13; y++) {
      const m = Math.round((ancho * (y + 1)) / 13);
      a.rect(12 - m, arriba + y, m * 2, 1, y > 10 ? oscuro : medio).rect(12 - m, arriba + y, Math.ceil(m / 2), 1, claro);
    }
  }
  guardar(nombre, l.pegar(a.motas(24, claro, 3, 6, 18, 30).contorno(), 0, 0));
}

function vegetacion() {
  roble('arbol', [0x2f6b34, 0x3d8a3f, 0x57a84a, 0x7cc95a]);
  roble('arbol_oscuro', [0x23543a, 0x2f6e46, 0x3f8a55, 0x5aa86a]);
  roble('manzano', [0x3a7232, 0x4f9440, 0x6bb04c, 0x8ccc5e], 0xd8432f);
  roble('arbol_otono', [0x9a5520, 0xc4752a, 0xe09a38, 0xf2c24c]);
  pinoDe('pino', [[9, 6], [17, 9], [27, 11]], 0x1f4a36, 0x2d6b4a, 0x3f8a5c);
  pinoDe('pino_alto', [[2, 5], [10, 7], [19, 9], [28, 11]], 0x17392c, 0x23543c, 0x32704e);

  const seco = new Lienzo(32, 44);
  seco.rect(14, 16, 5, 26, 0x6e5a4a).rect(17, 16, 2, 26, 0x544439).rect(11, 40, 11, 2, 0x6e5a4a);
  for (const [x, y, dx, n] of [[14, 22, -1, 9], [18, 18, 1, 9], [14, 14, -1, 7], [17, 27, 1, 7], [16, 16, 1, 3]]) {
    for (let i = 0; i < n; i++) seco.rect(x + dx * i, y - i, 2, 2, 0x6e5a4a);
  }
  guardar('arbol_seco', seco.contorno());

  const sauce = new Lienzo(32, 44);
  sauce.rect(13, 22, 6, 20, 0x6b5a3a).rect(17, 22, 2, 20, 0x4f422a).rect(10, 40, 12, 2, 0x6b5a3a);
  sauce.elipse(16, 13, 13, 9, 0x5f7a3a).elipse(14, 10, 9, 5, 0x7f9a4a);
  for (let x = 3; x < 30; x += 3) {
    const largo = 12 + azar(12);
    sauce.rect(x, 13, 2, largo, x % 2 ? 0x6f8a42 : 0x8aa852).px(x, 13 + largo, 0xa9c468);
  }
  guardar('sauce', sauce.contorno());

  const palmera = new Lienzo(32, 48);
  for (let y = 14; y < 46; y++) {
    const x = 15 + Math.round(Math.sin((y - 14) / 14) * 3) - 2;
    palmera.rect(x, y, 4, 1, y % 4 === 0 ? 0x74502f : 0xa9784a);
  }
  for (const [dx, caida] of [[-1, 0.11], [1, 0.11], [-1, 0.04], [1, 0.04], [-0.5, -0.02], [0.5, -0.02]]) {
    for (let i = 0; i < 15; i++) {
      const x = Math.round(14 + dx * i);
      const y = Math.round(14 - i * 0.55 + i * i * caida * 0.9);
      palmera.rect(x, y, 3, 2, 0x3d8a3f).px(x + 1, y + 2, 0x2f6b34).px(x, y, 0x6fbe55);
    }
  }
  palmera.elipse(13, 16, 2, 2, 0x8b5a36).elipse(18, 16, 2, 2, 0x74502f);
  guardar('palmera', palmera.contorno());

  const arbusto = (nombre, baya) => {
    const l = new Lienzo(16, 16);
    l.elipse(5, 10, 4.5, 4.5, 0x3d8a3f).elipse(11, 10, 4.5, 4.5, 0x347a38).elipse(8, 6, 5, 4.5, 0x4a9c45).elipse(7, 4, 3, 2, 0x6fbe55);
    l.motas(18, 0x6fbe55, 2, 2, 12, 8).motas(8, 0x2a6030, 2, 9, 12, 5);
    for (const [x, y] of [[4, 8], [11, 6], [9, 11], [6, 4], [13, 10]]) l.px(x, y, baya).px(x + 1, y, baya);
    guardar(nombre, l.contorno());
  };
  arbusto('arbusto', 0xd8435b);
  arbusto('arbusto_flor', 0xf6e27a);

  const maiz = new Lienzo(16, 24);
  for (const x of [3, 8, 13]) {
    maiz.rect(x, 4 + azar(3), 1, 20, 0x5f9a3c);
    for (const y of [9, 14, 19]) maiz.px(x - 1, y, 0x8fd14f).px(x - 2, y + 1, 0x8fd14f).px(x + 1, y - 2, 0x79b84d);
    maiz.rect(x - 1, 10 + azar(5), 2, 4, 0xf2c94c);
    maiz.px(x, 3 + azar(2), 0xe8d9a0);
  }
  guardar('maiz', maiz);

  const junco = new Lienzo(16, 20);
  for (let x = 1; x < 16; x += 2) junco.rect(x, 4 + azar(7), 1, 16, x % 4 === 1 ? 0xc2cf6a : 0x93ad4c);
  for (const x of [3, 9, 13]) junco.rect(x, 3 + azar(3), 2, 4, 0xb0703a);
  guardar('junco', junco);
}

/** Detalles de suelo sin colisión. */
function suelosDecorados() {
  const plano = (nombre, dibujar) => {
    const l = new Lienzo(16, 16);
    dibujar(l);
    guardar(nombre, l);
  };
  const flores = (colores) => (l) => {
    for (let i = 0; i < 4; i++) {
      const x = 2 + azar(12);
      const y = 3 + azar(10);
      const c = colores[azar(colores.length)];
      l.px(x, y + 1, 0x3f7a2e).px(x, y + 2, 0x3f7a2e).px(x - 1, y, c).px(x + 1, y, c).px(x, y - 1, c).px(x, y, 0xf2c94c);
    }
  };
  plano('flores', flores([0xffffff, 0xf2a0b8]));
  plano('flores_azules', flores([0x8fb8f2, 0xc9a0f2]));
  plano('mata', (l) => {
    for (const x of [3, 5, 7, 9, 11, 13]) l.rect(x, 7 + azar(4), 1, 7, x % 4 === 1 ? 0x8fd14f : 0x4e8a34);
    l.rect(4, 13, 9, 1, 0x4e8a34);
  });
  plano('piedritas', (l) => {
    for (const [x, y] of [[3, 5], [10, 8], [6, 12]]) l.rect(x, y, 3, 2, 0x9d9ca6).rect(x, y + 2, 3, 1, 0x6b6a74).px(x, y, 0xbfbec6);
  });
  plano('setas', (l) => {
    for (const [x, y] of [[4, 8], [10, 11]]) l.rect(x, y, 2, 3, 0xf1ead8).rect(x - 1, y - 2, 4, 2, 0xc4483a).px(x, y - 2, 0xffffff);
  });
  plano('hojas', (l) => {
    for (let i = 0; i < 8; i++) {
      const c = [0xc4752a, 0x9a5520, 0xd9a521][azar(3)];
      const x = 1 + azar(13);
      const y = 1 + azar(13);
      l.rect(x, y, 2, 1, c).px(x + 1, y + 1, c);
    }
  });
  plano('nenufar', (l) => {
    l.elipse(6, 9, 4, 3, 0x4f9440).elipse(12, 5, 2.5, 2, 0x3d7a34).rect(6, 9, 4, 1, 0x3d83bd).elipse(4, 8, 1.5, 1, 0xf2a0b8).px(4, 8, 0xf2c94c);
  });
  plano('concha', (l) => {
    l.elipse(5, 6, 2.5, 2, 0xf2c8b0).px(4, 6, 0xd9977a).px(6, 6, 0xd9977a);
    l.rect(11, 9, 1, 5, 0xe0764a).rect(9, 11, 5, 1, 0xe0764a).px(10, 10, 0xe0764a).px(12, 12, 0xe0764a);
  });
  plano('basura', (l) => {
    l.rect(2, 9, 4, 3, 0xefeadc).rect(9, 4, 2, 4, 0x8fb8a0).rect(10, 3, 1, 1, 0x55565f).rect(11, 11, 3, 2, 0xc4483a).px(5, 4, 0x9a9ea9);
  });
  plano('alcantarilla', (l) => {
    l.elipse(7.5, 7.5, 6, 6, 0x4d4e57).elipse(7.5, 7.5, 5, 5, 0x6d7079);
    for (const y of [5, 8, 11]) l.rect(4, y, 8, 1, 0x4d4e57);
  });
  plano('grieta', (l) => {
    let y = 4 + azar(6);
    for (let x = 1; x < 15; x++) {
      l.px(x, y, 0x3d3e45);
      if (x === 7) l.px(x, y + 1, 0x3d3e45).px(x, y + 2, 0x3d3e45).px(x + 1, y + 3, 0x3d3e45);
      y += azar(3) - 1;
    }
  });
  plano('maleta', (l) => {
    l.rect(3, 6, 10, 7, 0x8a5a38).rect(3, 6, 10, 1, 0xa9784a).rect(6, 4, 4, 2, 0x4d3120).rect(5, 7, 1, 5, 0xe8c547).rect(10, 7, 1, 5, 0xe8c547);
    l.rect(12, 12, 3, 2, 0x4a77b8).contorno();
  });
}

/** Fleco de un suelo que invade la casilla vecina, en sus cuatro lados. */
function bordes() {
  const girar = (l, veces) => {
    let actual = l;
    for (let v = 0; v < veces; v++) {
      const g = new Lienzo(16, 16);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const i = (y * 16 + x) * 4;
          g.d.set(actual.d.subarray(i, i + 4), (x * 16 + (15 - y)) * 4);
        }
      }
      actual = g;
    }
    return actual;
  };
  const guardarLados = (nombre, l) => ['n', 'e', 's', 'o'].forEach((lado, i) => guardar(`${nombre}_${lado}`, girar(l, i)));
  const fleco = (nombre, color, sombra) => {
    const l = new Lienzo(16, 16);
    for (let x = 0; x < 16; x++) {
      const alto = 2 + azar(3);
      l.rect(x, 0, 1, alto, color).px(x, alto, sombra);
    }
    guardarLados(`borde_${nombre}`, l);
  };
  fleco('pasto', 0x6aa843, 0x4e8a34);
  fleco('hojarasca', 0x4f7f3a, 0x35592a);
  fleco('barro', 0x6f5c3f, 0x54462f);
  fleco('arena', 0xe5cf98, 0xc4a970);

  const orilla = new Lienzo(16, 16);
  orilla.rect(0, 0, 16, 2, 0x8a6a46).rect(0, 2, 16, 1, 0x5c452e);
  for (let x = 0; x < 16; x++) orilla.px(x, 3 + (azar(3) === 0 ? 1 : 0), 0xbfe4f2);
  guardarLados('orilla', orilla);

  const bordillo = new Lienzo(16, 16);
  bordillo.rect(0, 0, 16, 2, 0xc9cad0).rect(0, 2, 16, 1, 0x4d4e57);
  guardarLados('bordillo', bordillo);
}

/** Objetos perdidos y lo que hay en tu casa. */
function recuerdos() {
  const cosa = (nombre, dibujar) => {
    const l = new Lienzo(16, 16);
    dibujar(l);
    guardar(nombre, l.contorno());
  };
  cosa('sec_gnomo', (l) => {
    l.rect(7, 1, 2, 2, 0xd8432f).rect(6, 3, 4, 2, 0xd8432f).rect(5, 5, 6, 1, 0xd8432f).rect(5, 6, 6, 3, 0xf2c39b);
    l.px(6, 7, 0x2a1a24).px(9, 7, 0x2a1a24).rect(5, 8, 6, 4, 0xf1ead8).rect(4, 9, 2, 4, 0x4a77b8).rect(10, 9, 2, 4, 0x4a77b8);
    l.rect(5, 12, 6, 1, 0x4a77b8).rect(5, 13, 2, 2, 0x5c3c24).rect(9, 13, 2, 2, 0x5c3c24);
  });
  cosa('sec_oso', (l) => {
    l.elipse(4.5, 4, 2, 2, 0x8b5a36).elipse(10.5, 4, 2, 2, 0x8b5a36).elipse(7.5, 6, 4, 3.5, 0xa9713f);
    l.elipse(7.5, 11.5, 3.5, 3, 0xa9713f).rect(2, 10, 3, 2, 0x8b5a36).rect(11, 10, 3, 2, 0x8b5a36);
    l.rect(4, 13, 3, 2, 0x8b5a36).rect(9, 13, 3, 2, 0x8b5a36).elipse(7.5, 7.5, 2, 1.5, 0xe9c99a);
    l.px(6, 5, 0x2a1a24).px(9, 5, 0x8d919c).px(7, 7, 0x2a1a24).rect(6, 9, 4, 1, 0xd8432f);
  });
  cosa('sec_camara', (l) => {
    l.rect(1, 5, 14, 9, 0x3d3e45).rect(1, 5, 14, 3, 0xc9ccd4).rect(4, 3, 5, 2, 0x55565f);
    l.elipse(8, 10, 3.5, 3.5, 0x22222a).elipse(8, 10, 2, 2, 0x4a77b8).px(7, 9, 0xffffff).rect(12, 6, 2, 1, 0xd8432f);
  });
  cosa('sec_consola', (l) => {
    l.rect(3, 1, 10, 14, 0x8a5a8c).rect(4, 2, 8, 6, 0x2f3036).rect(5, 3, 6, 4, 0x9dbd6e).rect(7, 4, 2, 2, 0x3f5a3a);
    l.rect(4, 10, 3, 1, 0x26262c).rect(5, 9, 1, 3, 0x26262c).rect(9, 11, 1, 1, 0xd8432f).rect(11, 10, 1, 1, 0xd8432f);
  });
  cosa('sec_pato', (l) => {
    l.elipse(7.5, 11, 5.5, 3.5, 0xf2c94c).elipse(10, 6, 3, 3, 0xf2c94c).rect(12, 6, 3, 2, 0xe8872c);
    l.px(10, 5, 0x2a1a24).rect(8, 2, 5, 2, 0x2f4470).rect(3, 10, 4, 2, 0xd9a521);
  });
  cosa('sec_botella', (l) => {
    l.rect(7, 1, 2, 2, 0x8b5a36).rect(7, 3, 2, 3, 0x8fc4c0).rect(4, 6, 8, 9, 0x8fc4c0);
    l.rect(6, 8, 4, 5, 0xf1ead8).rect(7, 9, 2, 1, 0x8d919c).rect(7, 11, 2, 1, 0x8d919c).rect(5, 7, 1, 7, 0xd8f0ee);
  });

  prop('tv_noticias', 24, (l) => {
    l.rect(2, 16, 12, 6, 0x74502f).rect(3, 18, 4, 1, 0x5c3c24).rect(9, 18, 4, 1, 0x5c3c24);
    l.rect(1, 4, 14, 12, 0x2f3036).rect(2, 5, 12, 9, 0x8f3029).rect(3, 6, 10, 4, 0xd8432f);
    l.rect(7, 6, 2, 2, 0xf2c39b).rect(6, 8, 4, 3, 0x2f4470).rect(2, 11, 12, 2, 0xf7f5ef).rect(3, 12, 7, 1, 0x8f3029);
    l.rect(5, 1, 1, 3, 0x55565f).rect(10, 1, 1, 3, 0x55565f);
  });
  prop('radio', 24, (l) => {
    tablero(l, 0xbd8a55, 0x8b5f36, 0x74502f);
    l.rect(3, 5, 10, 7, 0x55565f).elipse(6, 8.5, 2.5, 2.5, 0x22222a).rect(10, 7, 2, 1, 0xf2c94c).rect(10, 9, 2, 1, 0xd8432f);
    l.rect(11, 0, 1, 5, 0xc9ccd4);
  });
  prop('hacha_apoyada', 24, (l) => {
    for (let i = 0; i < 14; i++) l.rect(3 + Math.floor(i * 0.6), 20 - i, 2, 1, 0x8b5a36);
    l.rect(9, 4, 5, 6, 0xc9ccd4).rect(13, 3, 2, 8, 0xc9ccd4).rect(9, 4, 5, 1, 0xffffff);
  });

  const plano = (nombre, dibujar) => {
    const l = new Lienzo(16, 16);
    dibujar(l);
    guardar(nombre, l);
  };
  plano('ventana_tapiada', (l) => {
    l.rect(2, 2, 12, 11, 0x5c3c24).rect(3, 3, 10, 9, 0x2f4470);
    l.rect(1, 4, 14, 2, 0xbd8a55).rect(1, 9, 14, 2, 0xa9784a);
    for (let i = 0; i < 11; i++) l.rect(2 + i, 11 - Math.floor(i * 0.8), 2, 2, 0x9c6d44);
    l.px(2, 4, 0x2a1a24).px(13, 9, 0x2a1a24);
  });
  plano('calendario', (l) => {
    l.rect(3, 2, 10, 12, 0xf7f5ef).rect(3, 2, 10, 3, 0xd8432f);
    for (let y = 6; y < 13; y += 2) for (let x = 4; x < 12; x += 2) l.px(x, y, y < 10 ? 0xd8432f : 0x8d919c);
  });
  const icono = new Lienzo(16, 16);
  for (const [x, y, w, h] of [[7, 1, 2, 14], [1, 7, 14, 2], [5, 5, 6, 6]]) icono.rect(x, y, w, h, 0xf2c94c);
  icono.rect(7, 7, 2, 2, 0xffffff);
  guardar('ui_secreto', icono.contorno());
}

function personas() {
  guardar('retrato_nora', figura('abajo', 0, 0, {
    piel: 0xc98e64, pelo: 0x2a1a14, ropa: 0x5f7a4a, camisa: 0xe9e4d8, pantalon: 0x3f4a63, botas: 0x3a2c28,
    gorro: 'lana', lana: 0xa35ab0, bufanda: 0xe8c547,
  }));
  guardar('retrato_elias', figura('abajo', 0, 0, {
    piel: 0xd9a47a, pelo: 0x8d919c, ropa: 0xc0564a, camisa: 0xe9e4d8, pantalon: 0x34425f, botas: 0x2c2a30,
    gorro: 'lana', lana: 0x2f5e8a, barba: 0xb9bcc4,
  }));
  const icono = (nombre, dibujar) => {
    const l = new Lienzo(16, 16);
    dibujar(l);
    guardar(`ui_${nombre}`, l.contorno());
  };
  icono('medicina', (l) => l.rect(2, 4, 12, 10, 0xf7f5ef).rect(5, 2, 6, 2, 0x8d919c).rect(7, 6, 2, 6, 0xd4142a).rect(5, 8, 6, 2, 0xd4142a));
  icono('llave', (l) => l.elipse(5, 8, 3.5, 3.5, 0xe8c547).rect(4, 7, 2, 2, 0x8b5a36).rect(8, 7, 7, 2, 0xe8c547).rect(11, 9, 1, 3, 0xe8c547).rect(13, 9, 2, 2, 0xe8c547));
  // La barca de Elías, de perfil: motor a popa (izquierda) y proa a la derecha.
  const casco = new Lienzo(32, 20);
  for (let i = 0; i < 7; i++) casco.rect(4 + Math.floor(i / 3), 11 + i, 26 - i, 1, i % 3 === 2 ? 0x74502f : 0x9a6a3c);
  casco.rect(3, 9, 28, 2, 0xbd8a55).rect(12, 8, 5, 1, 0x74502f).rect(21, 8, 4, 1, 0x74502f);
  casco.rect(1, 6, 4, 5, 0x55565f).rect(1, 6, 4, 2, 0xd8432f).rect(2, 11, 1, 7, 0x3d3e45);
  casco.contorno();
  guardar('barca', new Lienzo(32, 20).elipse(16, 17, 15, 2.5, 0xbfe3f5, 110).pegar(casco, 0, 0));
  const lia = new Lienzo(16, 22);
  lia.rect(3, 2, 10, 4, 0x8a4a26).rect(2, 4, 3, 8, 0x8a4a26).rect(11, 4, 3, 8, 0x8a4a26).rect(2, 5, 2, 2, 0xd8432f).rect(12, 5, 2, 2, 0xd8432f);
  lia.rect(4, 4, 8, 8, 0xf2c39b).rect(4, 3, 8, 2, 0x8a4a26).rect(5, 7, 2, 2, 0x2a1a24).rect(9, 7, 2, 2, 0x2a1a24).rect(7, 10, 2, 1, 0xa8584a);
  lia.rect(5, 12, 6, 6, 0xf2c94c).rect(4, 16, 8, 2, 0xf2c94c).rect(3, 12, 2, 4, 0xf2c39b).rect(11, 12, 2, 4, 0xf2c39b);
  lia.rect(5, 18, 2, 3, 0xf2c39b).rect(9, 18, 2, 3, 0xf2c39b).rect(5, 20, 2, 2, 0xd8432f).rect(9, 20, 2, 2, 0xd8432f);
  guardar('retrato_lia', lia.contorno());

  prop('cartel_lia', 28, (l) => {
    l.rect(7, 14, 2, 13, 0x74502f).rect(1, 2, 14, 16, 0x9c6d44).rect(2, 3, 12, 14, 0xf7f5ef).rect(4, 4, 8, 2, 0xd8432f);
    l.elipse(5.5, 8, 1.2, 1.2, 0x8b5a36).elipse(9.5, 8, 1.2, 1.2, 0x8b5a36).elipse(7.5, 10, 3, 2.5, 0xa9713f);
    l.px(6, 9, 0x2a1a24).px(9, 9, 0x2a1a24).rect(4, 14, 8, 1, 0x8d919c).rect(5, 15, 6, 1, 0x8d919c);
  });
  const radio = new Lienzo(16, 16);
  radio.rect(3, 5, 10, 10, 0x55565f).elipse(7, 11, 2.5, 2.5, 0x22222a).rect(5, 6, 6, 2, 0x9dbd6e).rect(11, 10, 1, 1, 0xd8432f).rect(10, 0, 2, 5, 0xc9ccd4);
  guardar('ui_radio', radio.contorno());

  // El faro (3 casillas de ancho), su cartel y el cuaderno sobre la mesa.
  const faro = new Lienzo(48, 80);
  faro.rect(8, 66, 32, 13, 0x8d919c).rect(8, 66, 32, 2, 0xb6bac4);
  for (let y = 22; y < 66; y++) {
    const m = 12 + Math.floor((65 - y) / 12);
    faro.rect(m, y, 48 - m * 2, 1, Math.floor((y - 22) / 9) % 2 ? 0xd8432f : 0xf1ead8).rect(48 - m - 5, y, 5, 1, 0x000000, 45);
  }
  faro.rect(11, 20, 26, 3, 0x4d3120).rect(16, 9, 16, 11, 0x3d4a52).rect(18, 11, 12, 8, 0xffd34d).rect(20, 12, 4, 4, 0xfff2b0);
  faro.rect(23, 9, 2, 11, 0x3d4a52).rect(14, 7, 20, 3, 0x8f3029).rect(18, 4, 12, 3, 0x8f3029).rect(22, 1, 4, 3, 0x8f3029);
  faro.rect(22, 34, 4, 6, 0x2f4470).rect(22, 50, 4, 6, 0x2f4470);
  puertaDe(faro, 24, 80, 0x6b4429);
  guardar('faro', faro.contorno());
  prop('cartel_faro', 28, (l) => {
    l.rect(7, 14, 2, 13, 0x74502f).rect(1, 3, 14, 13, 0x9c6d44).rect(2, 4, 12, 11, 0xf7f5ef);
    l.rect(7, 6, 2, 7, 0x2f4470).rect(6, 7, 4, 1, 0x2f4470).rect(5, 8, 6, 1, 0x2f4470);
  });
  prop('libro', 24, (l) => {
    tablero(l, 0xbd8a55, 0x8b5f36, 0x74502f);
    l.rect(2, 4, 12, 9, 0x6b2f29).rect(3, 5, 5, 7, 0xf7f5ef).rect(8, 5, 5, 7, 0xeee6d2);
    for (const y of [6, 8, 10]) l.rect(4, y, 3, 1, 0x8d919c).rect(9, y, 3, 1, 0x8d919c);
    l.rect(8, 5, 1, 9, 0xd8432f);
  });
}

function mobiliario() {
  prop('torre', 56, (l) => {
    for (let y = 18; y < 54; y++) {
      const k = Math.floor((y - 18) / 9);
      l.rect(4 - Math.min(3, k), y, 2, 1, 0x74502f).rect(10 + Math.min(3, k), y, 2, 1, 0x74502f);
    }
    for (const y of [26, 36, 46]) l.rect(3, y, 10, 2, 0x9c6d44);
    l.rect(1, 15, 14, 4, 0x9c6d44).rect(1, 15, 14, 1, 0xbd8a55);
    l.rect(6, 9, 4, 6, 0x55565f).rect(2, 4, 12, 6, 0xd8432f).rect(1, 3, 3, 8, 0xa32f22).rect(12, 3, 3, 8, 0xa32f22).rect(5, 5, 6, 1, 0xffb0a0);
  });
  prop('farola', 44, (l) => {
    l.rect(7, 8, 2, 33, 0x55565f).rect(5, 39, 6, 3, 0x3d3e45).rect(3, 3, 10, 2, 0x3d3e45).rect(4, 5, 8, 5, 0xffe7a0).rect(5, 6, 2, 3, 0xffffff);
    l.rect(4, 10, 8, 1, 0x3d3e45).rect(6, 1, 4, 2, 0x55565f);
  });
  prop('semaforo', 44, (l) => {
    l.rect(7, 18, 2, 23, 0x55565f).rect(5, 39, 6, 3, 0x3d3e45).rect(4, 2, 8, 17, 0x2f3036);
    l.rect(6, 4, 4, 3, 0xd8432f).rect(6, 9, 4, 3, 0x6b5a20).rect(6, 14, 4, 3, 0x244a30);
  });
  prop('banco', 20, (l) => {
    l.rect(0, 5, 16, 3, 0xa9784a).rect(0, 9, 16, 3, 0x9c6d44).rect(0, 13, 16, 3, 0xbd8a55).rect(1, 3, 2, 15, 0x55565f).rect(13, 3, 2, 15, 0x55565f);
  });
  prop('hidrante', 20, (l) => {
    l.rect(5, 6, 6, 11, 0xd8432f).rect(4, 4, 8, 3, 0xe86a55).rect(6, 2, 4, 2, 0xd8432f).rect(2, 9, 12, 3, 0xc4392a).rect(4, 16, 8, 3, 0x8f3029).rect(6, 7, 1, 9, 0xf28a78);
  });
  prop('cubo_basura', 24, (l) => {
    l.rect(2, 7, 12, 14, 0x4f7a5a).rect(1, 4, 14, 4, 0x679a72).rect(5, 2, 6, 2, 0x3d5f46).rect(11, 8, 3, 13, 0x3d5f46);
    for (const x of [4, 7]) l.rect(x, 10, 1, 9, 0x3d5f46);
    l.rect(3, 5, 4, 2, 0xefeadc);
  });
  prop('barrera_obra', 22, (l) => {
    l.rect(0, 6, 16, 7, 0xf1ead8);
    for (let x = -3; x < 16; x += 6) for (let i = 0; i < 7; i++) l.rect(x + i, 6 + i, 3, 1, 0xd8432f);
    l.rect(2, 13, 2, 7, 0x55565f).rect(12, 13, 2, 7, 0x55565f).rect(2, 3, 3, 3, 0xffb020);
  });
  prop('buzon', 26, (l) => {
    l.rect(7, 12, 2, 12, 0x74502f).rect(2, 5, 12, 8, 0x4a77b8).rect(3, 3, 10, 2, 0x6f9ad6).rect(4, 8, 7, 1, BORDE).rect(13, 3, 2, 5, 0xd8432f);
  });
  prop('pozo', 32, (l) => {
    l.rect(2, 6, 2, 16, 0x74502f).rect(12, 6, 2, 16, 0x74502f).rect(0, 3, 16, 4, 0xb85042).rect(2, 1, 12, 2, 0x8a362e);
    l.rect(7, 7, 1, 9, 0xc9b98a).rect(5, 15, 5, 4, 0x8b5f36);
    l.rect(1, 20, 14, 10, 0x83828c).elipse(7.5, 20, 6.5, 2.5, 0x2a3a4a).rect(1, 24, 14, 1, 0x6b6a74).rect(5, 25, 1, 5, 0x6b6a74).rect(10, 20, 1, 4, 0x6b6a74);
  });
  prop('espantapajaros', 36, (l) => {
    l.rect(7, 14, 2, 20, 0x74502f).rect(0, 15, 16, 2, 0x74502f).rect(3, 14, 10, 11, 0xa35a4a).rect(1, 14, 4, 4, 0xa35a4a).rect(11, 14, 4, 4, 0xa35a4a);
    l.rect(4, 5, 8, 9, 0xe5cf98).rect(5, 8, 2, 2, BORDE).rect(9, 8, 2, 2, BORDE).rect(6, 12, 4, 1, BORDE);
    l.rect(1, 4, 14, 2, 0xd9b451).rect(4, 1, 8, 3, 0xecd072).rect(5, 19, 3, 3, 0x4a77b8);
    for (const x of [0, 14]) l.rect(x, 17, 2, 3, 0xd9b451);
  });
  prop('carretilla', 22, (l) => {
    l.rect(2, 8, 12, 6, 0x5f9a3c).rect(3, 14, 10, 2, 0x47752d).elipse(5, 8, 3, 2, 0xc99c66).elipse(10, 7, 3, 2.5, 0xb07d48);
    l.elipse(8, 18, 3, 3, 0x26262c).px(8, 18, 0xb6bac4).rect(0, 7, 3, 2, 0x74502f).rect(13, 7, 3, 2, 0x74502f);
  });
  prop('tronco_caido', 20, (l) => {
    l.rect(1, 8, 13, 9, 0x7a5130).rect(1, 8, 13, 2, 0x9c6d44).rect(1, 15, 13, 2, 0x5c3c24).elipse(13, 12, 2.5, 4.5, 0xd9b07a).px(13, 12, 0x8b5f36);
    l.motas(10, 0x6fae45, 2, 7, 9, 4).rect(4, 4, 2, 4, 0x7a5130);
  });
  prop('fogata', 22, (l) => {
    for (const [x, y] of [[1, 17], [5, 19], [10, 19], [13, 17]]) l.rect(x, y, 3, 2, 0x83828c);
    l.rect(2, 15, 12, 2, 0x5c3c24).rect(4, 17, 8, 2, 0x7a5130).elipse(8, 11, 4, 5, 0xff7b20).elipse(8, 12, 2.5, 3.5, 0xffd060).rect(7, 4, 2, 3, 0xff7b20);
  });
  prop('sacos', 20, (l) => {
    for (const [x, y] of [[0, 12], [8, 12], [4, 6]]) l.elipse(x + 4, y + 3, 4, 3.5, 0xc2ab7a).rect(x + 2, y + 1, 4, 1, 0xdcc89a).px(x + 4, y + 3, 0x8a7a50);
  });
  prop('noray', 18, (l) => {
    l.rect(4, 7, 8, 8, 0x3d3e45).elipse(7.5, 6, 6, 3, 0x55565f).rect(5, 4, 3, 1, 0x9a9ea9).rect(3, 14, 10, 2, 0x26262c).rect(4, 10, 8, 2, 0xd9b451);
  });
  prop('ancla', 24, (l) => {
    l.rect(7, 4, 2, 17, 0x6d7079).elipse(7.5, 3, 2.5, 2.5, 0x9a9ea9).rect(3, 7, 10, 2, 0x6d7079);
    l.rect(1, 15, 2, 5, 0x6d7079).rect(13, 15, 2, 5, 0x6d7079).rect(3, 19, 10, 2, 0x6d7079);
  });
  prop('bote', 20, (l) => {
    l.rect(0, 9, 16, 4, 0xbd8a55).rect(1, 13, 14, 3, 0x8b5a36).rect(3, 16, 10, 2, 0x74502f).rect(2, 10, 12, 2, 0x5c3c24).rect(6, 9, 2, 4, 0xbd8a55);
    for (let i = 0; i < 8; i++) l.px(7 + i, 8 - i, 0x9c6d44);
  });
}

// ---------- Iconos de la interfaz ----------
function iconos() {
  const icono = (nombre, dibujar) => {
    const l = new Lienzo(16, 16);
    dibujar(l);
    guardar(`ui_${nombre}`, l.contorno());
  };
  const corazon = (color, brillo) => (l) => {
    l.elipse(5, 6, 3.5, 3.5, color).elipse(10, 6, 3.5, 3.5, color);
    for (let i = 0; i < 6; i++) l.rect(2 + i, 8 + i, 12 - i * 2, 1, color);
    l.rect(4, 4, 2, 2, brillo);
  };
  icono('corazon', corazon(0xd8432f, 0xffb0a0));
  icono('corazon_vacio', corazon(0x8d7a66, 0xa89580));
  icono('madera', (l) => {
    for (const [x, y] of [[1, 9], [7, 9], [4, 4]]) l.rect(x, y, 8, 5, 0x8b5a36).rect(x, y, 8, 1, 0xa9784a).elipse(x + 7, y + 2, 1.5, 2, 0xd9b07a);
  });
  icono('pieza', (l) => {
    l.elipse(7.5, 7.5, 5, 5, 0xc9ccd4);
    for (const [x, y] of [[6, 1], [6, 12], [1, 6], [12, 6], [3, 3], [10, 3], [3, 10], [10, 10]]) l.rect(x, y, 3, 3, 0xc9ccd4);
    l.elipse(7.5, 7.5, 2, 2, 0x55565f);
  });
  icono('pila', (l) => {
    l.rect(6, 1, 4, 2, 0xc9ccd4).rect(4, 3, 8, 12, 0x3f8a4a).rect(4, 3, 8, 3, 0xf2c94c).rect(5, 4, 1, 10, 0x8fd08a);
  });
  icono('sol', (l) => {
    l.elipse(7.5, 7.5, 3.5, 3.5, 0xf2c94c).rect(6, 6, 2, 2, 0xfff2b0);
    for (const [x, y] of [[7, 1], [7, 13], [1, 7], [13, 7], [3, 3], [11, 3], [3, 11], [11, 11]]) l.rect(x, y, 2, 2, 0xf29c38);
  });
  icono('luna', (l) => {
    for (let y = 2; y < 14; y++) {
      for (let x = 2; x < 14; x++) {
        if ((x - 7.5) ** 2 + (y - 7.5) ** 2 <= 30 && (x - 10.5) ** 2 + (y - 5.5) ** 2 > 20) l.px(x, y, 0xcfdcf2);
      }
    }
  });
}

mkdirSync(SALIDA, { recursive: true });

hoja('jugador', {
  piel: 0xf2c39b, pelo: 0x8a4a26, ropa: 0x3f6fb5, camisa: 0xe9e4d8, pantalon: 0x4d4460, botas: 0x5c3c24,
  cinto: 0x3d2718, mochila: 0xb07d48, bufanda: 0xd8432f,
});

const verde = { zombie: true, piel: 0x9dbd6e, ojo: 0xff3b30, botas: 0x3a2c28 };
const palido = { ...verde, piel: 0xa9b8a0, ojo: 0xffd23f };
const oliva = { ...verde, piel: 0x8aa35c };
// Tu personaje, si lo atraparon en otra partida.
hoja('z_yo', {
  zombie: true, piel: 0x9dbd6e, ojo: 0xff3b30, pelo: 0x8a4a26, ropa: 0x3f6fb5, camisa: 0xe9e4d8,
  pantalon: 0x4d4460, botas: 0x5c3c24, cinto: 0x3d2718, mochila: 0xb07d48, bufanda: 0xd8432f,
});
// Elías, el barquero.
hoja('elias', {
  piel: 0xd9a47a, pelo: 0x8d919c, ropa: 0xc0564a, camisa: 0xe9e4d8, pantalon: 0x34425f, botas: 0x2c2a30,
  gorro: 'lana', lana: 0x2f5e8a, barba: 0xb9bcc4,
});
hoja('z_vecino', { ...verde, pelo: 0x5a3a30, ropa: 0x8c8f86, pantalon: 0x55463a });
hoja('z_granjero', { ...oliva, pelo: 0x8a7a4a, ropa: 0xb0493c, pantalon: 0x3f4a63, peto: 0x4a6491, gorro: 'paja' });
hoja('z_lenador', { ...oliva, pelo: 0x4a2a20, ropa: 0x8f3029, camisa: 0x26262c, pantalon: 0x4a5548, gorro: 'lana', lana: 0x3f5a3a, barba: 0x4a2a20 });
hoja('z_oficinista', { ...palido, pelo: 0x3d3a40, ropa: 0x55606e, camisa: 0xe9e4d8, corbata: 0x8f3029, pantalon: 0x3d4050, gafas: true });
hoja('z_enfermera', { ...palido, pelo: 0x8a4a30, ropa: 0x8fc4c0, pantalon: 0x6f9a97, gorro: 'cofia', cruz: true });
hoja('z_policia', { ...verde, pelo: 0x2a242c, ropa: 0x2f4470, pantalon: 0x26324f, gorro: 'policia', placa: true, cinto: 0x1c1c22 });
hoja('z_obrero', { ...verde, pelo: 0x3d2718, ropa: 0xe8872c, camisa: 0x55565f, pantalon: 0x55565f, gorro: 'casco', cinto: 0xf1ead8 });
hoja('z_pescador', { ...oliva, pelo: 0x6a6a70, ropa: 0xd9a521, pantalon: 0x4a5548, botas: 0x26323a, gorro: 'lana', lana: 0xa35a4a, barba: 0x8d919c });
hoja('z_anciana', { ...palido, pelo: 0xc9ccd4, ropa: 0x8a5a8c, pantalon: 0x5d5069, falda: true, delantal: 0xe9e4d8, gorro: 'mono', gafas: true });
hoja('z_marinero', { ...verde, pelo: 0x3d2718, ropa: 0xe9e4d8, camisa: 0x34568a, manga: 0x34568a, pantalon: 0x34425f, gorro: 'marinero' });
suelos();
vegetacion();
utileria();
edificios();
iconos();
interiores();
suelosDecorados();
bordes();
mobiliario();
vehiculos();
recuerdos();
personas();

const HOJAS = ['suelos', ...hojasHechas];
const imagenes = [...hechos.keys()].filter((n) => !HOJAS.includes(n) && !n.startsWith('ui_')).sort();
writeFileSync(
  new URL('../src/imagenes.ts', import.meta.url),
  `// Generado por tools/sprites.mjs. No editar.\nexport const IMAGENES = [\n${imagenes.map((n) => `  '${n}',\n`).join('')}];\n`,
);

// Opcional: hoja de muestra con todo, para revisar el arte de un vistazo.
if (process.argv[2]) {
  const muestra = new Lienzo(520, 1400).rect(0, 0, 520, 1400, 0x6aa843);
  let x = 4;
  let y = 4;
  let alto = 0;
  for (const [nombre, l] of hechos) {
    if (nombre === 'bloque' || hojasHechas.includes(nombre) || /^(borde|orilla|bordillo)/.test(nombre)) continue;
    if (x + l.w > 516) {
      x = 4;
      y += alto + 4;
      alto = 0;
    }
    muestra.pegar(l, x, y);
    x += l.w + 4;
    alto = Math.max(alto, l.h);
  }
  writeFileSync(process.argv[2], muestra.png(3));
}
console.log(`${hechos.size} sprites en public/sprites`);
