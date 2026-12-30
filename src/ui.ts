// Interfaz en HTML por encima del juego: inicio, marcador, minimapa, pausa y final.
import type Phaser from 'phaser';
import { esSolido, type Region } from './map.ts';
import { META, type Objetivo } from './objetivos.ts';
import { SECRETOS, type Secreto } from './secretos.ts';
import type { Linea } from './prologo.ts';
import { borrarPartida, leerPartida } from './guardado.ts';
import { reloj } from './rules.ts';
import { callar, callarVoz, hablar } from './audio.ts';
import { DESENLACES, ESCENAS, desenlace, escena, escenasVistas, finalesVistos, objetosVistos, tieneLibro, type Desenlace, type EscenaId, type FinalId } from './finales.ts';

export interface DatosHud {
  region: number;
  lugar: string;
  dia: number;
  hora: number;
  min: number;
  minutos: number;
  limite: number;
  deNoche: boolean;
  vida: number;
  energia: number;
  madera: number;
  secretos: string[];
  llave: boolean;
  radio: boolean;
  /** Lo que está diciendo Nora, o nada. */
  mensaje: string;
  enPantalla: { x: number; y: number };
  piezas: { icono: string; tienes: number; total: number } | null;
  /** Cuenta atrás de la sirena del bosque. */
  sirena: string | null;
  modo: 'sigilo' | 'caminar' | 'correr';
  oculto: boolean;
  perseguido: boolean;
  objetivos: Objetivo[];
  accion: string | null;
  aviso: string;
  /** Solo en el exterior: sirve para dibujar el minimapa. */
  mapa: { region: Region; x: number; y: number; abierto: boolean; elias?: { x: number; y: number }; cazadores: { x: number; y: number }[] } | null;
}

export interface Informe {
  numero: number;
  total: number;
  nombre: string;
  intro: string;
  objetivos: Objetivo[];
  /** Queda en pausa hasta que se cierre el informe. */
  escena: Phaser.Scene;
}

export interface Final {
  final: FinalId;
  escenas: EscenaId[];
  /** Sustituye al texto del final. */
  texto?: string;
  dia: number;
  region: number;
  secretos: number;
}

const REGIONES = ['Valle', 'Bosque', 'Ciudad', 'Ciénaga', 'Puerto'];
const CONTROLES = [
  ['WASD / flechas', 'Moverte'],
  ['Shift', 'Correr (hace ruido)'],
  ['C', 'Sigilo (sin ruido)'],
  ['E', 'Usar, entrar, esconderte, talar'],
  ['R', 'Descansar 8 horas'],
  ['Q', 'Mapa grande'],
  ['N', 'Pedir pista a Nora'],
  ['M', 'Sonido'],
  ['Esc', 'Pausa'],
];
const icono = (nombre: string, extra = '') => `<img class="icono ${extra}" src="sprites/ui_${nombre}.png" alt="">`;
const controles = () =>
  `<dl class="controles">${CONTROLES.map(([t, d]) => `<dt><kbd>${t}</kbd></dt><dd>${d}</dd>`).join('')}</dl>`;

let juego: Phaser.Game;
let guardar = () => {};
let menu: 'titulo' | 'informe' | 'dialogo' | 'pausa' | 'final' | null = 'titulo';
/** Lo que se enseña al pulsar Jugar, si la escena ya lo pidió. */
let pendiente: (() => void) | null = null;
let saltarDialogo = () => {};
let encontrados: string[] = [];
let temporizadorLogro = 0;
let enPausa: Phaser.Scene[] = [];
let finalDesde = 0;
let vidaAnterior = 3;
let claveMapa = '';
const fondoMapa = document.createElement('canvas');

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Cambia el contenido solo si es distinto: el marcador se llama en cada cuadro. */
const escritos = new Map<string, string>();
function poner(id: string, html: string) {
  if (escritos.get(id) === html) return;
  escritos.set(id, html);
  $(id).innerHTML = html;
}

function montar() {
  const raiz = document.createElement('div');
  raiz.id = 'ui';
  raiz.innerHTML = `
    <div id="velo"></div>
    <section id="estado" class="caja">
      <div id="ruta"></div>
      <div id="lugar"></div>
      <div id="vida"></div>
      <div class="barra" id="energia"><i></i><span></span></div>
      <div id="inventario"></div>
      <div id="modo"></div>
    </section>
    <aside id="lateral">
      <section class="caja">
        <div id="reloj"></div>
        <div class="barra" id="plazo"><i></i><span></span></div>
      </section>
      <canvas id="minimapa" width="216" height="126"></canvas>
    </aside>
    <section id="objetivos" class="caja"></section>
    <div id="centro">
      <div id="logro" class="caja"></div>
      <div id="aviso" class="caja"></div>
    </div>
    <div id="accion" class="caja"></div>
    <div id="radio" class="caja"></div>
    <div id="atajos">Esc pausa · Q mapa · N radio · H ayuda</div>
    <div id="transicion"></div>
    <div id="menu"></div>`;
  document.body.append(raiz);
}

// ---------- Menús ----------

function mostrarMenu(html: string, clase: string) {
  const caja = $('menu');
  caja.className = clase;
  caja.innerHTML = `<div class="caja panel">${html}</div>`;
  // Sin desplazar: si el menú no cabe, se empieza leyendo por arriba.
  caja.querySelector('button')?.focus({ preventScroll: true });
}

function cerrarMenu() {
  menu = null;
  $('menu').className = '';
  $('menu').innerHTML = '';
}

function boton(id: string, al: () => void) {
  $(id).addEventListener('click', al);
}

function titulo() {
  menu = 'titulo';
  const partida = leerPartida();
  const botones = partida
    ? `<button id="jugar">Continuar · ${REGIONES[partida.estado.region]}, día ${reloj(partida.estado.minutos).dia}</button>
       <button id="nueva">Nueva partida</button>`
    : '<button id="jugar">Jugar</button>';
  mostrarMenu(
    `<h1>WORLD-Z</h1>
     <p>El país está infectado y van a bombardearlo.<br>
     Cruza 5 regiones hasta las balizas del puerto. No puedes matarlos: <b>que no te vean</b>.</p>
     ${botones}
     ${tieneLibro() ? '<button id="galeria">Cuaderno del farero</button>' : ''}
     ${controles()}`,
    'titulo',
  );
  if (tieneLibro()) boton('galeria', () => cuaderno('titulo', titulo));
  boton('jugar', () => {
    cerrarMenu();
    if (pendiente) pendiente();
    else juego.scene.resume('juego');
  });
  if (partida) {
    boton('nueva', () => {
      mostrarMenu(
        `<h2>¿Nueva partida?</h2><p>Se borrará la partida guardada.</p>
         <button id="no">No, volver</button><button id="si">Sí, empezar</button>`,
        'titulo',
      );
      boton('no', titulo);
      boton('si', reiniciar);
    });
  }
}

/** Todo lo conseguido en cualquier partida. Solo se abre si encontraste el libro. */
function cuaderno(clase: string, volver: () => void) {
  const lista = (todos: Desenlace[], vistos: string[]) =>
    `<ul class="coleccion finales">${todos
      .map((d, i) =>
        vistos.includes(d.id)
          ? `<li><b>${i + 1}. ${d.titulo}</b><p>${d.texto}</p></li>`
          : `<li class="oculto"><b>${i + 1}. ???</b><p>${d.pista}</p></li>`,
      )
      .join('')}</ul>`;
  const objetos = objetosVistos();
  mostrarMenu(
    `<h2>Cuaderno del farero</h2>
     <h3>Finales ${finalesVistos().length}/${DESENLACES.length}</h3>
     ${lista(DESENLACES, finalesVistos())}
     <h3>Escenas extra ${escenasVistas().length}/${ESCENAS.length}</h3>
     ${lista(ESCENAS, escenasVistas())}
     <h3>Objetos perdidos ${objetos.length}/${SECRETOS.length}</h3>
     <ul class="coleccion">${SECRETOS.map((x) => tarjeta(x, objetos.includes(x.id))).join('')}</ul>
     <button id="volver">Volver</button>`,
    clase,
  );
  boton('volver', volver);
}

const casilla = (o: Objetivo) =>
  `<li class="${o.hecho ? 'hecho' : ''} ${o.extra ? 'extra' : ''}"><i>${o.hecho ? '✔' : o.extra ? '★' : ''}</i>${o.texto}</li>`;

function mostrarInforme(i: Informe) {
  menu = 'informe';
  mostrarMenu(
    `<small>Región ${i.numero} de ${i.total}</small>
     <h2>${i.nombre}</h2>
     <p>${i.intro}</p>
     <p class="meta"><b>Meta:</b> ${META}</p>
     <ul class="lista">${i.objetivos.map(casilla).join('')}</ul>
     <p class="nota">★ Extra opcional: recupera la vida${i.numero < i.total ? ' y acorta 6 h el viaje' : ''}.</p>
     <button id="adelante">Adelante</button>`,
    'informe',
  );
  boton('adelante', () => seguirJugando(i.escena));
}

function seguirJugando(escena: Phaser.Scene) {
  pendiente = null;
  cerrarMenu();
  escena.scene.resume();
  escena.input.keyboard?.resetKeys();
}

/** Lo que se ve al despertar, antes de poder moverte. */
function mostrarPrologo(escena: Phaser.Scene, empezar: () => void, saltar: () => void) {
  menu = 'informe';
  mostrarMenu(
    `<small>Día 1 · 07:00</small>
     <h2>Cuarentena</h2>
     <p>Llevas tres semanas sin salir de casa. Las ventanas están tapiadas y la calle, en silencio.</p>
     <p>Esta mañana la tele se ha encendido sola.</p>
     <button id="despertar">Levantarse</button>
     <button id="saltar">Saltar la introducción</button>`,
    'informe',
  );
  boton('despertar', () => {
    seguirJugando(escena);
    empezar();
  });
  boton('saltar', () => {
    seguirJugando(escena);
    saltar();
  });
}

const tarjeta = (s: Secreto, hallado: boolean) =>
  hallado
    ? `<li><img src="sprites/${s.textura}.png" alt=""><div><b>${s.nombre}</b><p>${s.texto}</p></div></li>`
    : `<li class="oculto"><img src="sprites/${s.textura}.png" alt=""><div><b>???</b></div></li>`;

function pausar() {
  guardar();
  menu = 'pausa';
  enPausa = juego.scene.getScenes(true);
  enPausa.forEach((s) => s.scene.pause());
  juego.sound.pauseAll();
  menuPausa();
}

function menuPausa() {
  mostrarMenu(
    `<h2>Pausa</h2>
     <button id="seguir">Continuar</button>
     <button id="sonido">Sonido: ${juego.sound.mute ? 'no' : 'sí'}</button>
     ${tieneLibro() ? `<button id="coleccion">Cuaderno del farero · objetos en esta partida: ${encontrados.length}</button>` : ''}
     <button id="inicio">Guardar y volver al inicio</button>
     <button id="reiniciar">Empezar de nuevo</button>
     ${controles()}`,
    'pausa',
  );
  boton('seguir', reanudar);
  boton('inicio', () => {
    guardar();
    alInicio();
  });
  if (tieneLibro()) boton('coleccion', () => cuaderno('pausa', menuPausa));
  boton('sonido', () => {
    juego.sound.mute = !juego.sound.mute;
    menuPausa();
    $('sonido').focus();
  });
  boton('reiniciar', () => {
    mostrarMenu(
      `<h2>¿Empezar de nuevo?</h2><p>Perderás la partida actual.</p>
       <button id="no">No, volver</button><button id="si">Sí, reiniciar</button>`,
      'pausa',
    );
    boton('no', menuPausa);
    boton('si', reiniciar);
  });
}

function reanudar() {
  cerrarMenu();
  juego.sound.resumeAll();
  for (const s of enPausa) {
    s.scene.resume();
    s.input.keyboard?.resetKeys();
  }
}

/** Cierra la partida en curso y vuelve a montar la escena. */
function recargar() {
  cerrarMenu();
  pendiente = null;
  encontrados = [];
  vidaAnterior = 0;
  $('logro').textContent = '';
  callar();
  juego.sound.stopAll();
  juego.scene.stop('interior');
  juego.scene.stop('juego');
}

function reiniciar() {
  borrarPartida();
  recargar();
  juego.scene.start('juego', {});
}

/** La portada, con la partida guardada detrás esperando a Continuar. */
function alInicio() {
  recargar();
  titulo();
  juego.scene.start('juego', {});
}

function teclado(e: KeyboardEvent) {
  const tecla = e.key.toLowerCase();
  if (menu === 'dialogo') {
    // Que la misma pulsación no llegue después al juego.
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (tecla === 'escape') saltarDialogo();
    else if (tecla === 'enter' || tecla === ' ' || tecla === 'e') $('siguiente').click();
    return;
  }
  if (menu) {
    const botones = [...$('menu').querySelectorAll('button')];
    const actual = botones.indexOf(document.activeElement as HTMLButtonElement);
    const paso = ['arrowdown', 's', 'arrowright'].includes(tecla) ? 1 : ['arrowup', 'w', 'arrowleft'].includes(tecla) ? -1 : 0;
    if (paso) botones[(actual + paso + botones.length) % botones.length]?.focus();
    else if ((tecla === 'enter' || tecla === ' ') && !e.repeat) {
      // Evita saltarse la pantalla final por una tecla que ya venías pulsando.
      if (menu !== 'final' || performance.now() - finalDesde > 900) botones[Math.max(0, actual)]?.click();
    } else if (tecla === 'escape' && menu === 'pausa') reanudar();
    else return;
    e.preventDefault();
    return;
  }
  if (tecla === 'escape' || tecla === 'h') pausar();
  else if (tecla === 'q') $('minimapa').classList.toggle('grande');
}

// ---------- Marcador ----------

function dibujarMapa(m: NonNullable<DatosHud['mapa']>) {
  const lienzo = $<HTMLCanvasElement>('minimapa');
  const r = m.region;
  const clave = `${r.nombre}|${m.abierto}`;
  const k = lienzo.width / r.ancho;

  if (clave !== claveMapa) {
    claveMapa = clave;
    fondoMapa.width = lienzo.width;
    fondoMapa.height = lienzo.height;
    const c = fondoMapa.getContext('2d')!;
    const colores: Record<string, string> = {
      agua: '#3d83bd', puente_roto: '#d8432f', tierra: '#d9ab74', asfalto: '#55565f', cebra: '#55565f',
      acera: '#a9aab0', arena: '#e5cf98', barro: '#6f5c3f', hojarasca: '#3f6a30', muelle: '#9c6d44',
      puente: '#d9ab74', cultivo: '#8b5a36',
    };
    for (let y = 0; y < r.alto; y++) {
      for (let x = 0; x < r.ancho; x++) {
        const o = r.objetos[y][x];
        let color = colores[r.suelo[y][x]] ?? '#6aa843';
        if (o === 'arbol' || o === 'pino') color = '#2f5e30';
        else if (o === 'porton' || r.aspecto.get(`${x},${y}`) === 'torre') color = '#d8432f';
        else if (o === 'cerca' || o === 'roca') color = '#4a4048';
        else if (o === 'edificio' || (esSolido(r, x, y) && r.suelo[y][x] !== 'agua' && r.suelo[y][x] !== 'puente_roto')) color = '#4a4048';
        c.fillStyle = color;
        c.fillRect(Math.floor(x * k), Math.floor(y * k), Math.ceil(k), Math.ceil(k));
      }
    }
    // La salida, al este.
    c.fillStyle = '#ffb020';
    c.fillRect((r.metaX - 1) * k, 0, 3, lienzo.height);
  }

  const c = lienzo.getContext('2d')!;
  c.drawImage(fondoMapa, 0, 0);
  const punto = (x: number, y: number, color: string, radio: number) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x * k, y * k, radio, 0, Math.PI * 2);
    c.fill();
  };
  for (const z of m.cazadores) punto(z.x, z.y, '#ff3b30', 3);
  const faro = !tieneLibro() && r.grandes.find((g) => g.tipo === 'faro');
  if (faro && Math.floor(performance.now() / 400) % 2) punto(faro.x + 1.5, faro.y + 1.5, '#fff6a0', 4);
  if (r.paso.tipo === 'barca') punto(m.abierto ? 50.5 : 48.5, 21, '#ffb020', 3.5);
  if (m.elias) punto(m.elias.x, m.elias.y, '#5fd0ff', 3.5);
  punto(m.x, m.y, '#2a1a24', 4.5);
  punto(m.x, m.y, '#ffffff', 3);
}

/** Los paneles se transparentan cuando el personaje queda debajo. */
function apartar({ x, y }: DatosHud['enPantalla']) {
  for (const panel of document.querySelectorAll('#estado, #objetivos, #lateral, #radio')) {
    const r = panel.getBoundingClientRect();
    panel.classList.toggle('tapando', x + 24 > r.left && x - 24 < r.right && y + 16 > r.top && y - 56 < r.bottom);
  }
}

function actualizar(d: DatosHud) {
  apartar(d.enPantalla);
  $('transicion').className = '';
  encontrados = [...d.secretos];
  poner('ruta', REGIONES.map((n, i) => `<b class="${i < d.region ? 'hecha' : i === d.region ? 'aqui' : ''}" title="${n}"></b>`).join(''));
  poner('lugar', d.lugar);
  poner('vida', [0, 1, 2].map((i) => icono(i < d.vida ? 'corazon' : 'corazon_vacio')).join(''));

  const energia = $('energia');
  energia.style.setProperty('--v', `${d.energia}%`);
  energia.classList.toggle('baja', d.energia < 25);
  poner('energia', `<i></i><span>Energía ${Math.ceil(d.energia)}</span>`);

  poner(
    'inventario',
    `${icono('madera')}<span>${d.madera}</span>` +
      (d.secretos.length ? `${icono('secreto')}<span>${d.secretos.length}${tieneLibro() ? `/${SECRETOS.length}` : ''}</span>` : '') +
      (d.piezas ? `${icono(d.piezas.icono)}<span>${d.piezas.tienes}/${d.piezas.total}</span>` : '') +
      (d.llave ? icono('llave') : '') +
      (d.radio ? `${icono('radio')}<kbd>N</kbd>` : ''),
  );
  const modo = { sigilo: 'Sigilo', caminar: 'Caminando', correr: 'Corriendo' }[d.modo];
  poner('modo', `<span class="chip ${d.modo}">${modo}</span>${d.oculto ? '<span class="chip oculto">Oculto</span>' : ''}${d.sirena ? `<span class="chip sirena">${d.sirena}</span>` : ''}`);

  const dos = (n: number) => String(n).padStart(2, '0');
  poner('reloj', `${icono(d.deNoche ? 'luna' : 'sol')}<span>Día ${Math.min(d.dia, d.limite)} · ${dos(d.hora)}:${dos(d.min)}</span>`);
  const queda = Math.max(0, d.limite * 1440 - d.minutos);
  const plazo = $('plazo');
  plazo.style.setProperty('--v', `${(queda / (d.limite * 1440)) * 100}%`);
  plazo.classList.toggle('urgente', queda <= 1440);
  poner('plazo', `<i></i><span>Bombas en ${Math.floor(queda / 1440)} d ${Math.floor((queda % 1440) / 60)} h</span>`);

  poner(
    'objetivos',
    `<p class="meta"><small>Meta</small>${META}</p><h3>Objetivos de la región</h3><ul class="lista">${d.objetivos.map(casilla).join('')}</ul>`,
  );
  poner('aviso', d.aviso);
  poner('radio', d.mensaje ? `<img src="sprites/retrato_nora.png" alt=""><p>${d.mensaje}</p>` : '');
  poner('accion', d.accion ? `<kbd>E</kbd> ${d.accion}` : '');

  const velo = $('velo');
  velo.classList.toggle('perseguido', d.perseguido);
  velo.classList.toggle('escondido', d.oculto);
  if (d.vida < vidaAnterior) {
    velo.classList.remove('herido');
    void velo.offsetWidth; // reinicia la animación
    velo.classList.add('herido');
  }
  vidaAnterior = d.vida;

  $('minimapa').style.display = d.mapa ? '' : 'none';
  if (d.mapa) dibujarMapa(d.mapa);
}

export const ui = {
  iniciar(instancia: Phaser.Game, alGuardar: () => void) {
    juego = instancia;
    guardar = alGuardar;
    // Al cerrar o cambiar de pestaña, si hay partida en marcha.
    const alSalir = () => {
      if (menu !== 'titulo' && menu !== 'final') guardar();
    };
    window.addEventListener('pagehide', alSalir);
    document.addEventListener('visibilitychange', () => document.hidden && alSalir());
    montar();
    window.addEventListener('keydown', teclado, true);
    titulo();
  },
  /** Presenta una región. Si aún está la portada, espera a que se pulse Jugar. */
  informe(i: Informe) {
    i.escena.scene.pause();
    if (menu === 'titulo') pendiente = () => mostrarInforme(i);
    else mostrarInforme(i);
  },
  /** Una partida cargada no arranca hasta pulsar Continuar. */
  esperar(escena: Phaser.Scene) {
    escena.scene.pause();
    const seguir = () => seguirJugando(escena);
    if (menu === 'titulo') pendiente = seguir;
    else seguir();
  },
  /** La tarjeta del comienzo; como el informe, espera a la portada. */
  prologo(escena: Phaser.Scene, empezar: () => void, saltar: () => void) {
    escena.scene.pause();
    const ver = () => mostrarPrologo(escena, empezar, saltar);
    if (menu === 'titulo') pendiente = ver;
    else ver();
  },
  /** Conversación línea a línea con el juego en pausa. */
  dialogo(lineas: Linea[], imagen: string, escena: Phaser.Scene, al?: () => void) {
    escena.scene.pause();
    menu = 'dialogo';
    let i = 0;
    const terminar = () => {
      callarVoz();
      seguirJugando(escena);
      al?.();
    };
    saltarDialogo = terminar;
    const pintar = () => {
      mostrarMenu(
        `<img class="retrato" src="sprites/${imagen}.png" alt="">
         <div><b>${lineas[i].quien}</b><p>${lineas[i].texto}</p>
         <button id="siguiente">${i < lineas.length - 1 ? 'Siguiente (E)' : 'Cerrar (E)'}</button>
         <small>Esc para saltar</small></div>`,
        'dialogo',
      );
      boton('siguiente', () => (++i < lineas.length ? pintar() : terminar()));
      // La primera línea de Nora sale como «Radio»: aún no sabes quién es.
      if (['Nora', 'Radio'].includes(lineas[i].quien)) hablar(escena);
      else callarVoz();
    };
    pintar();
  },
  hallazgo(s: Secreto, cuantos: number, total: number, escena: Phaser.Scene) {
    escena.scene.pause();
    menu = 'informe';
    mostrarMenu(
      `<small>Objeto perdido${tieneLibro() ? ` ${cuantos}/${total}` : ''}</small>
       <img class="retrato" src="sprites/${s.textura}.png" alt="">
       <h2>${s.nombre}</h2><p>${s.texto}</p>
       <button id="guardar">Guardar</button>`,
      'informe',
    );
    boton('guardar', () => seguirJugando(escena));
  },
  /** Aviso breve de objetivo cumplido. */
  logro(texto: string) {
    $('logro').textContent = `✔ ${texto}`;
    clearTimeout(temporizadorLogro);
    temporizadorLogro = window.setTimeout(() => ($('logro').textContent = ''), 3500);
  },
  actualizar,
  /** Texto a pantalla completa mientras viajas. Se quita con el siguiente marcador. */
  transicion(texto: string) {
    $('transicion').textContent = texto;
    $('transicion').className = 'visible';
  },
  /** Una decisión con el juego en pausa. */
  eleccion(titulo: string, texto: string, opciones: [string, () => void][], escena: Phaser.Scene) {
    escena.scene.pause();
    menu = 'informe';
    mostrarMenu(
      `<h2>${titulo}</h2><p>${texto}</p>${opciones.map(([t], i) => `<button id="op${i}">${t}</button>`).join('')}`,
      'informe',
    );
    opciones.forEach(([, hacer], i) =>
      boton(`op${i}`, () => {
        seguirJugando(escena);
        hacer();
      }),
    );
  },
  final(f: Final) {
    pantallaFinal(f);
    finalDesde = performance.now();
  },
};

function pantallaFinal(f: Final) {
  menu = 'final';
  const principal = desenlace(f.final);
  const retrato = (nombre?: string) => (nombre ? `<img class="retrato" src="sprites/${nombre}.png" alt="">` : '');
  const extras = f.escenas.map(escena);
  const bueno = ['pasaje', 'quedado', 'dentro', 'guardian'].includes(f.final);
  const libro = tieneLibro();
  mostrarMenu(
    `${libro ? '<small>Tu final</small>' : ''}<h2>${principal.titulo}</h2>${retrato(principal.retrato)}<p>${f.texto ?? principal.texto}</p>
     ${libro && extras.length ? '<h3>Escenas extra</h3>' : ''}
     ${extras.map((d) => `<div class="epilogo">${retrato(d.retrato)}<p><b>${d.titulo}.</b> ${d.texto}</p></div>`).join('')}
     <p class="marcas">Región <b>${f.region + 1}/5</b> · día <b>${f.dia}</b>${
       libro
         ? ` · objetos <b>${f.secretos}/${SECRETOS.length}</b><br>
     finales <b>${finalesVistos().length}/${DESENLACES.length}</b> · escenas <b>${escenasVistas().length}/${ESCENAS.length}</b>`
         : ''
     }</p>
     <button id="otra">Jugar de nuevo</button>
     ${libro ? '<button id="galeria">Abrir el cuaderno</button>' : ''}
     <button id="inicio">Volver al inicio</button>`,
    `final ${bueno ? 'victoria' : f.final === 'zombie' ? 'derrota' : 'bomba'}`,
  );
  boton('otra', reiniciar);
  boton('inicio', alInicio);
  if (libro) boton('galeria', () => cuaderno('final bomba', () => pantallaFinal(f)));
}
