import Phaser from 'phaser';
import * as R from './rules.ts';
import {
  CASILLA, INICIO, REGIONES, esEdificio, esSolido, oculta, puerta, tapaVista,
  type Grande, type Objeto, type Region, type Suelo, BARRERA_X, CAMINO_Y, TORRE, esCruce
} from './map.ts';
import { PUESTOS, SIRENA, pasoTapado } from './horda.ts';
import { ELIAS } from './elias.ts';
import { PLANOS, crearHogar, crearInterior, salidaDe } from './interiors.ts';
import { RAPIDEZ, aturdir, nuevoCerebro, oir, pensar, type Cerebro } from './ai.ts';
import { pasoLibre, ruta } from './path.ts';
import { IMAGENES } from './imagenes.ts';
import { ambiente, cargarSonidos, latido, sonar, callarVoz, hablar } from './audio.ts';
import type { Sonido } from './sonidos.ts';
import { ui } from './ui.ts';
import { abrirPaso, anotarCambio, aplicarCambios, borrarPartida, guardarPartida, leerPartida, type Estado, type Partida } from './guardado.ts';
import { NOTICIAS, objetivosPrologo } from './prologo.ts';
import { CARTEL_FARO, CARTEL_LIA, CONSEJOS, CUADERNO, LLEGADA, PISTA_FARO, PRIMER_CONTACTO, URGENTES, pista, type Consejo } from './radio.ts';
import { ELIAS_A_BORDO, anotarFinales, anotarObjetos, caido, guardarLibro, tieneLibro, desenlace, escenasAlEmbarcar, finalAlEmbarcar, guardarCaido, type EscenaId, type FinalId } from './finales.ts';
import { SECRETOS, secretoDe } from './secretos.ts';
import { ATAJO_MINUTOS, nuevoAvance, objetivosDe, type Avance } from './objetivos.ts';

type Sprite = Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
type Direccion = 'abajo' | 'izquierda' | 'derecha' | 'arriba';

interface Zombie {
  sprite: Sprite;
  mente: Cerebro;
  /** Siguiente punto del rodeo cuando no puede ir en línea recta. */
  rodeo?: R.Punto;
  recalcular: number;
  marca: Phaser.GameObjects.Text;
  /** Te vio meterte en el armario. */
  delatado?: boolean;
  /** Si es de la horda, cuál es su puesto. */
  puesto?: number;
  /** Milisegundos hasta su próximo gemido. */
  gemido: number;
}

interface Datos {
  estado?: Partial<Estado>;
  /** Solo para la escena de interior. */
  casa?: Region;
  lugar?: string;
  /** Coordenadas del edificio en el que estás. */
  edificio?: string;
  exterior?: Juego;
  seguidores?: Zombie[];
  sigilo?: boolean;
}

interface Companero {
  sprite: Sprite;
  marca: Phaser.GameObjects.Text;
  vida: number;
  /** Milisegundos sin que puedan volver a morderlo. */
  protegido: number;
  quejido: number;
  rodeo?: R.Punto;
  recalcular: number;
}

interface Accion {
  texto: string;
  hacer: () => void;
}

const APERTURA = Math.PI / 2;
const DIRECCIONES: Direccion[] = ['abajo', 'izquierda', 'derecha', 'arriba'];
type Animacion = 'quieto' | 'andar' | 'sigilo' | 'perseguir';

/** Qué zombies se ven en cada región, de oeste a este. */
const ZOMBIES_POR_REGION = [
  ['z_granjero', 'z_vecino', 'z_anciana'],
  ['z_lenador', 'z_vecino', 'z_granjero'],
  ['z_oficinista', 'z_policia', 'z_enfermera', 'z_vecino', 'z_anciana', 'z_obrero'],
  ['z_pescador', 'z_lenador', 'z_vecino'],
  ['z_marinero', 'z_obrero', 'z_pescador', 'z_policia'],
];
const ZOMBIES_HOSPITAL = ['z_enfermera', 'z_enfermera', 'z_oficinista'];
const PERSONAJES = ['jugador', 'elias', 'z_yo', ...new Set([...ZOMBIES_POR_REGION.flat(), ...ZOMBIES_HOSPITAL])];
/** Posición de cada suelo en la hoja `suelos.png`. */
const CUADRO_SUELO: Record<Suelo, number[]> = {
  pasto: [0, 1, 0, 1, 2], tierra: [3, 4], cultivo: [5], asfalto: [6], barro: [8],
  arena: [9], agua: [10], muelle: [12], puente: [13], puente_roto: [14], madera: [15], baldosa: [16],
  acera: [17], cebra: [18], hojarasca: [19, 20],
};
/** Cuál invade a cuál en la unión de dos suelos: el número mayor pone el fleco. */
const RANGO: Partial<Record<Suelo, number>> = { pasto: 5, hojarasca: 5, barro: 3, arena: 2, tierra: 1, cultivo: 1 };
const CON_FLECO = new Set<Suelo>(['pasto', 'hojarasca', 'barro', 'arena']);
const PASOS: Record<Suelo, Sonido> = {
  pasto: 'paso_pasto', hojarasca: 'paso_pasto', cultivo: 'paso_pasto', tierra: 'paso_tierra', arena: 'paso_tierra',
  madera: 'paso_madera', muelle: 'paso_madera', puente: 'paso_madera', puente_roto: 'paso_madera',
  asfalto: 'paso_duro', acera: 'paso_duro', cebra: 'paso_duro', baldosa: 'paso_duro', barro: 'paso_barro', agua: 'paso_barro',
};
const VOLUMEN_PASO: Record<R.Modo, number> = { sigilo: 0.12, caminar: 0.35, correr: 0.65 };
const LADOS = [['n', 0, -1], ['s', 0, 1], ['e', 1, 0], ['o', -1, 0]] as const;

export class Juego extends Phaser.Scene {
  private estado!: Estado;
  /** La partida que se está cargando, si la hay. */
  private cargada: Partida | null = null;
  private sinGuardar = 0;
  /** Cierra el hueco del bosque mientras la horda esté delante. Solo frena al jugador. */
  private muro?: Phaser.Physics.Arcade.StaticGroup;
  /** Elías caminando contigo (fuera). */
  private elias?: Companero;
  /** Elías herido, dentro de su palafito. */
  private eliasEsperando?: Sprite;
  private sirenaArranca = 0;
  private sirenaResto = 0;
  private sirenaSuena = 0;
  private region!: Region;
  private jugador!: Sprite;
  private zombies: Zombie[] = [];
  private solidos!: Phaser.Physics.Arcade.StaticGroup;
  private bloques = new Map<string, Phaser.Physics.Arcade.Sprite>();
  private imagenes = new Map<string, Phaser.GameObjects.Image>();
  private suelos = new Map<string, Phaser.GameObjects.Image>();
  private agua: Phaser.GameObjects.Image[] = [];
  private golpes = new Map<string, number>();
  private teclas!: Record<string, Phaser.Input.Keyboard.Key>;
  private conos!: Phaser.GameObjects.Graphics;
  private ondas!: Phaser.GameObjects.Graphics;
  private ruidoTalando = 0;
  private noche!: Phaser.GameObjects.Rectangle;

  private datos!: Datos;
  private grupo!: Phaser.Physics.Arcade.Group;
  private escondido = false;
  private distanciaPaso = 0;
  private pausaGemido = 0;
  private sirenaDada = false;
  private entradaEn = 0;
  private sigilo = false;
  private invulnerable = 0;
  private aviso = '';
  private mensaje = '';
  private mensajeResto = 0;
  private avisoResto = 0;
  private terminado = false;
  private viajando = false;

  constructor(clave = 'juego') {
    super(clave);
  }

  init(datos: Datos) {
    this.datos = datos;
    // Sin casa ni estado es el arranque: se recupera lo guardado.
    this.cargada = !datos.casa && !datos.estado ? leerPartida() : null;
    // Dentro de un edificio se comparte el mismo estado que fuera.
    this.estado = datos.casa
      ? (datos.estado as Estado)
      : { region: 0, minutos: R.HORA_INICIO * 60, energia: 100, vida: 3, madera: 0, avance: nuevoAvance(),
          // Sin estado previo es una partida nueva: empieza en casa.
          prologo: !datos.estado, noticia: false, hachaMano: false, radio: false, oidos: [], secretos: [], elias: 'sin_ver', llave: false,
          ...datos.estado, ...this.cargada?.estado };
  }

  preload() {
    cargarSonidos(this);
    this.load.spritesheet('suelos', 'sprites/suelos.png', { frameWidth: CASILLA, frameHeight: CASILLA });
    for (const p of PERSONAJES) {
      this.load.spritesheet(p, `sprites/${p}.png`, { frameWidth: 40, frameHeight: 60 });
    }
    for (const nombre of IMAGENES) this.load.image(nombre, `sprites/${nombre}.png`);
  }

  create() {
    // Phaser reutiliza la escena al reiniciar, así que el estado se limpia aquí.
    this.zombies = [];
    this.bloques.clear();
    this.imagenes.clear();
    this.suelos.clear();
    this.agua = [];
    this.golpes.clear();
    this.escondido = false;
    this.distanciaPaso = 0;
    this.pausaGemido = 0;
    // La sirena suena una vez, al empezar el último día.
    this.sirenaDada = R.reloj(this.estado.minutos).dia >= R.DIAS_LIMITE;
    this.sigilo = this.datos.sigilo ?? false;
    this.invulnerable = 0;
    this.ruidoTalando = 0;
    this.terminado = false;
    this.viajando = false;
    this.aviso = '';
    this.mensaje = '';
    this.mensajeResto = 0;
    this.muro = undefined;
    this.elias = undefined;
    this.eliasEsperando = undefined;
    this.sirenaArranca = 0;
    this.sirenaResto = 0;

    this.crearAnimaciones();
    const casa = this.datos.casa;
    this.region = casa ?? REGIONES[this.estado.region]();
    this.solidos = this.physics.add.staticGroup();
    let tocones: { x: number; y: number }[] = [];
    if (!casa) {
      if (this.estado.avance.abierto) abrirPaso(this.region);
      tocones = aplicarCambios(this.region, this.estado.avance.cambios, '');
    }
    this.dibujarRegion();
    for (const t of tocones) this.add.image(...this.centro(t.x, t.y), 'tocon').setDepth(1);

    this.conos = this.add.graphics().setDepth(1);
    this.ondas = this.add.graphics().setDepth(2);
    const salida = casa && salidaDe(casa);
    const [ix, iy] = salida ? this.centro(salida.x, salida.y - 1)
      : this.cargada ? [this.cargada.jugador.x, this.cargada.jugador.y] : this.centro(INICIO.x, INICIO.y);
    if (this.cargada) this.sigilo = this.cargada.sigilo;
    this.jugador = this.crearPersonaje(ix, iy, 'jugador');
    this.physics.add.collider(this.jugador, this.solidos);
    if (!casa && this.region.paso.tipo === 'sirena' && !this.estado.avance.abierto) {
      this.muro = this.physics.add.staticGroup();
      for (const y of [CAMINO_Y, CAMINO_Y + 1]) {
        (this.muro.create(...this.centro(BARRERA_X, y), 'bloque') as Phaser.Physics.Arcade.Sprite).setVisible(false);
      }
      this.physics.add.collider(this.jugador, this.muro);
    }
    this.grupo = this.physics.add.group();
    this.crearZombies();
    this.physics.add.collider(this.grupo, this.solidos);
    if (casa?.elias && (this.estado.elias === 'sin_ver' || this.estado.elias === 'herido')) {
      this.eliasEsperando = this.crearPersonaje(...this.centro(casa.elias.x, casa.elias.y), 'elias', this.grupo);
      this.eliasEsperando.setData('direccion', 'abajo').setImmovable(true).play('elias-quieto-abajo');
    }
    if (!casa && this.estado.elias === 'siguiendo') this.crearElias(this.cargada?.elias);

    const ancho = this.region.ancho * CASILLA;
    const alto = this.region.alto * CASILLA;
    this.physics.world.setBounds(0, 0, ancho, alto);
    this.cameras.main.fadeIn(500);
    if (casa) this.encuadrar();
    else this.cameras.main.setBounds(0, 0, ancho, alto).startFollow(this.jugador, true, 0.1, 0.1);
    this.noche = this.add.rectangle(0, 0, ancho, alto, 0x0a1038).setOrigin(0).setDepth(1e6).setAlpha(0);

    if (!casa) {
      this.events.off(Phaser.Scenes.Events.WAKE, this.alVolver, this);
      this.events.on(Phaser.Scenes.Events.WAKE, this.alVolver, this);
    }

    this.teclas = this.input.keyboard!.addKeys(
      'W,A,S,D,UP,LEFT,DOWN,RIGHT,SHIFT,C,E,R,M,N',
    ) as Record<string, Phaser.Input.Keyboard.Key>;

    this.time.addEvent({
      delay: 600,
      loop: true,
      callback: () => this.agua.forEach((a) => a.setFrame(a.frame.name === '10' ? 11 : 10)),
    });

    if (!casa) {
      this.actualizarHud('caminar'); // el marcador ya lleno detrás del informe
      const hogar = this.estado.prologo ? this.region.grandes.find((g) => g.hogar) : undefined;
      if (hogar) {
        const p = puerta(hogar);
        this.jugador.setPosition(...this.centro(p.x, p.y));
        this.cameras.main.centerOn(this.jugador.x, this.jugador.y);
        this.entrar(hogar, true);
      } else if (this.cargada) {
        this.invulnerable = 2000; // un respiro al volver
        this.cameras.main.centerOn(this.jugador.x, this.jugador.y);
        ui.esperar(this);
      } else this.informar();
    } else if (casa.hogar && this.estado.prologo) {
      const { noticia, hachaMano, radio } = this.estado;
      if (!noticia) this.senalarTele();
      this.actualizarHud('caminar');
      // Si ya habías hecho algo (partida cargada), no se repite el despertar.
      if (noticia || hachaMano || radio) ui.esperar(this);
      else ui.prologo(this, () => sonar(this, 'emision', 0.7), () => this.saltarPrologo());
    } else if (this.datos.seguidores?.length) this.perseguidoresEntran(this.datos.seguidores);
    else this.avisar(`${casa.nombre}. Sal por la alfombra roja.`, 4000);
  }

  private informar() {
    ui.informe({
      numero: this.estado.region + 1,
      total: REGIONES.length,
      nombre: this.region.nombre,
      intro: this.region.intro,
      objetivos: this.objetivos(),
      escena: this,
    });
  }

  // ---------- Comienzo ----------

  /** Un signo parpadea sobre la tele hasta que la mires. */
  private senalarTele() {
    for (const [clave, textura] of this.region.aspecto) {
      if (textura !== 'tv_noticias') continue;
      const [x, y] = clave.split(',').map(Number);
      const [cx, cy] = this.centro(x, y);
      const marca = this.add
        .text(cx, cy - 30, '!', { fontSize: '20px', fontStyle: 'bold', color: '#ffd23f', stroke: '#2a1a24', strokeThickness: 4 })
        .setOrigin(0.5)
        .setDepth(1e5)
        .setName('marca-tele');
      this.tweens.add({ targets: marca, y: cy - 36, duration: 450, yoyo: true, repeat: -1 });
    }
  }

  private verNoticias() {
    sonar(this, 'emision', 0.6);
    ui.dialogo(NOTICIAS, 'tv_noticias', this, () => {
      this.estado.noticia = true;
      this.children.getByName('marca-tele')?.destroy();
    });
  }

  private cogerHacha(x: number, y: number) {
    this.quitar(x, y);
    this.estado.hachaMano = true;
    sonar(this, 'caja', 0.6);
    this.avisar('Coges tu hacha. Sirve para talar árboles.');
  }

  private saltarPrologo() {
    Object.assign(this.estado, { noticia: true, hachaMano: true, radio: true });
    this.estado.avance.avisados.push('noticia', 'hachaMano', 'radio');
    this.salir();
  }

  // ---------- Guardado ----------

  guardar() {
    const fuera = this.datos.casa ? this.datos.exterior! : this;
    if (this.terminado || this.viajando || fuera.terminado) return;
    this.sinGuardar = 0;
    guardarPartida({
      estado: this.estado,
      sigilo: this.sigilo,
      elias: fuera.elias && { x: fuera.elias.sprite.x, y: fuera.elias.sprite.y, vida: fuera.elias.vida },
      jugador: { x: fuera.jugador.x, y: fuera.jugador.y },
      zombies: fuera.zombies.map((z) => ({
        x: z.sprite.x, y: z.sprite.y, aspecto: z.sprite.texture.key, mirada: z.mente.mirada, puesto: z.puesto,
      })),
    });
  }

  // ---------- Radio ----------

  private transmitir(texto: string) {
    this.mensaje = texto;
    this.mensajeResto = 9000;
    sonar(this, 'radio'); // a tope: tiene que oírse sobre el ambiente
    hablar(this);
  }

  /** Nora habla al llegar a una región y cuando pasa algo, cada cosa una sola vez. */
  private escucharRadio(delta: number) {
    this.mensajeResto -= delta;
    const e = this.estado;
    if (!e.radio || e.prologo) return;
    const libre = this.mensajeResto <= 0;

    const llegada = `llegada${e.region}`;
    if (libre && !this.datos.casa && !e.oidos.includes(llegada)) {
      e.oidos.push(llegada);
      this.transmitir(LLEGADA[e.region]);
      return;
    }

    const ocurre: Record<Consejo, boolean> = {
      faro: !this.datos.casa && this.faltaElCuaderno(),
      persigue: this.zombies.some((z) => z.mente.estado === 'perseguir'),
      ultimaVida: e.vida === 1,
      mordido: e.vida === 2,
      yo: this.zombies.some((z) => z.sprite.texture.key === 'z_yo' && Phaser.Math.Distance.BetweenPoints(z.sprite, this.jugador) < 250),
      visto: this.zombies.some((z) => z.mente.estado === 'alerta'),
      ultimoDia: R.reloj(e.minutos).dia >= R.DIAS_LIMITE,
      cansado: e.energia < 25,
      noche: R.esDeNoche(e.minutos),
      dentro: !!this.datos.casa && this.zombies.length > 0,
      siguiendo: !!this.elias,
    };
    for (const [id, pasa] of Object.entries(ocurre) as [Consejo, boolean][]) {
      if (!pasa || e.oidos.includes(id) || (!libre && !URGENTES.includes(id))) continue;
      e.oidos.push(id);
      this.transmitir(CONSEJOS[id]);
      return;
    }
  }

  /** En el puerto, con el portón ya abierto y sin el cuaderno. */
  private faltaElCuaderno() {
    return this.estado.region === REGIONES.length - 1 && this.estado.avance.abierto && !tieneLibro();
  }

  private cogerRadio(x: number, y: number) {
    this.region.aspecto.set(`${x},${y}`, 'mesa');
    this.imagenes.get(`${x},${y}`)!.setTexture('mesa');
    this.estado.radio = true;
    sonar(this, 'radio');
    ui.dialogo(PRIMER_CONTACTO, 'retrato_nora', this);
  }

  // ---------- Finales ----------

  /** Has llegado a las balizas. Malherido, eliges si subes. */
  private llegar() {
    if (this.estado.vida > 1) return this.embarcar();
    this.viajando = true;
    this.physics.pause();
    ui.eleccion(
      'Las balizas',
      'El barco está listo. La herida arde: a bordo podrías contagiar a otros.',
      [
        ['Subir y ocultar la herida', () => this.embarcar()],
        ['Quedarme a encender las balizas', () => this.terminar('guardian', [], this.conElias('guardian'))],
      ],
      this,
    );
  }

  /** En los finales con mordiscos, Elías solo se menciona si lo salvaste. */
  private conElias(final: 'dentro' | 'guardian') {
    return this.estado.elias === 'salvado' ? `${desenlace(final).texto} ${ELIAS_A_BORDO}` : undefined;
  }

  private embarcar() {
    const e = this.estado;
    const final = finalAlEmbarcar({ vida: e.vida, salvado: e.elias === 'salvado' });
    const escenas = escenasAlEmbarcar({ dia: R.reloj(e.minutos).dia, secretos: e.secretos });
    this.terminar(final, escenas, final === 'dentro' ? this.conElias('dentro') : undefined);
  }

  private caer() {
    // Si fue dentro de un edificio, deambulará por la puerta.
    const cuerpo = this.datos.casa ? this.datos.exterior!.jugador : this.jugador;
    guardarCaido({ region: this.estado.region, x: this.col(cuerpo.x), y: this.col(cuerpo.y) });
    this.terminar('zombie');
  }

  private acostarse() {
    ui.eleccion(
      '¿Quedarte?',
      'Podrías dejarlo todo y esperar aquí. No habrá otra oportunidad de salir.',
      [
        ['No, tengo que salir', () => {}],
        ['Sí, me quedo', () => this.terminar('quedo')],
      ],
      this,
    );
  }

  // ---------- Objetos perdidos ----------

  private dibujarSecretos() {
    for (const [clave, id] of this.region.secretos) {
      if (this.estado.secretos.includes(id)) continue;
      const [x, y] = clave.split(',').map(Number);
      const [cx, cy] = this.centro(x, y);
      const objeto = this.add.image(cx, cy, secretoDe(id).textura).setDepth(y * CASILLA + 10);
      // Un destello de vez en cuando: se ve incluso entre el maíz.
      const brillo = this.add.star(cx + 7, cy - 10, 4, 2, 7, 0xfff6a0).setDepth(y * CASILLA + CASILLA + 2).setAlpha(0);
      this.tweens.add({ targets: brillo, alpha: 1, angle: 90, duration: 350, yoyo: true, repeat: -1, repeatDelay: 1600 });
      this.imagenes.set(`secreto:${clave}`, objeto);
      this.imagenes.set(`brillo:${clave}`, brillo as unknown as Phaser.GameObjects.Image);
    }
  }

  private recoger(clave: string) {
    const id = this.region.secretos.get(clave)!;
    this.estado.secretos.push(id);
    anotarObjetos(this.estado.secretos);
    for (const tipo of ['secreto', 'brillo']) this.imagenes.get(`${tipo}:${clave}`)?.destroy();
    this.imagenes.delete(`secreto:${clave}`);
    this.imagenes.delete(`brillo:${clave}`);
    sonar(this, 'secreto', 0.8);
    ui.hallazgo(secretoDe(id), this.estado.secretos.length, SECRETOS.length, this);
  }

  update(_t: number, delta: number) {
    const t = this.teclas;
    if (this.terminado) return;
    if (Phaser.Input.Keyboard.JustDown(t.M)) this.sound.mute = !this.sound.mute;
    if (this.viajando) return;

    if (Phaser.Input.Keyboard.JustDown(t.C)) this.sigilo = !this.sigilo;
    if (Phaser.Input.Keyboard.JustDown(t.E)) this.accion()?.hacer();
    if (Phaser.Input.Keyboard.JustDown(t.R)) this.descansar();
    if (Phaser.Input.Keyboard.JustDown(t.N) && this.estado.radio && !this.estado.prologo) {
      this.transmitir(this.faltaElCuaderno() ? PISTA_FARO : pista(this.estado.region, this.objetivos()));
    }
    if (this.viajando) return; // E acaba de cambiar de escena

    const modo = this.moverJugador(delta);
    this.controlarHorda(delta);
    this.moverElias(delta);
    this.moverZombies(delta, modo);
    this.transparentarCopas();
    this.invulnerable = Math.max(0, this.invulnerable - delta);
    if (this.invulnerable > 0 && Math.floor(this.invulnerable / 120) % 2 === 0) this.jugador.setTint(0xff6a6a);
    else this.jugador.clearTint();

    this.noche.setAlpha(R.esDeNoche(this.estado.minutos) ? (this.datos.casa ? 0.25 : 0.45) : 0);
    if (this.datos.casa) this.encuadrar();
    else this.ajustarCamara();
    this.sinGuardar += delta;
    if (this.sinGuardar > 2000) this.guardar();
    this.avisoResto -= delta;
    this.escucharRadio(delta);
    this.revisarObjetivos();
    this.actualizarHud(modo);
    this.sonarEntorno();

    if (R.hayBombardeo(this.estado.minutos)) this.terminar(this.estado.region === REGIONES.length - 1 ? 'cerca' : 'tarde');
    else if (!this.terminado && this.jugador.x >= this.region.metaX * CASILLA) this.completarRegion();
    else if (!this.terminado && this.region.objetos[this.col(this.jugador.y)]?.[this.col(this.jugador.x)] === 'salida') {
      this.cruzarPuerta();
    }
  }

  // ---------- Edificios ----------

  private encuadrar() {
    const camara = this.cameras.main;
    const ancho = this.region.ancho * CASILLA;
    const alto = this.region.alto * CASILLA;
    camara.setZoom(Math.max(1, Math.min(2, (camara.width - 480) / ancho, (camara.height - 190) / alto)));
    camara.centerOn(ancho / 2, alto / 2);
  }

  /** Zona muerta proporcional a la ventana: dentro de ella el mapa no se mueve. */
  private ajustarCamara() {
    const camara = this.cameras.main;
    const ancho = Math.round(camara.width * 0.3);
    if (camara.deadzone?.width !== ancho) camara.setDeadzone(ancho, Math.round(camara.height * 0.3));
  }

  /** El edificio cuya puerta tiene delante el jugador. */
  private puertaCercana(): Grande | undefined {
    const x = this.col(this.jugador.x);
    const y = this.col(this.jugador.y);
    return this.region.grandes.find((g) => esEdificio(g.tipo) && puerta(g).y === y && Math.abs(puerta(g).x - x) <= 1);
  }

  private entrar(g: Grande, silencio = false) {
    if (!esEdificio(g.tipo)) return;
    const edificio = `${g.x},${g.y}`;
    if (!g.interior) {
      g.interior = g.hogar ? crearHogar() : crearInterior(g.tipo, g.conPieza, g.variante, g.secreto, g.elias);
      if (tieneLibro()) this.vaciarFaro(g.interior);
      aplicarCambios(g.interior, this.estado.avance.cambios, edificio);
      if (g.hogar) this.vaciarHogar(g.interior);
    }
    g.interior.paso = this.region.paso;
    const id = `${g.x},${g.y}`;
    if (!this.estado.avance.visitados.includes(id)) this.estado.avance.visitados.push(id);
    const seguidores = this.zombies
      .filter((z) => z.mente.estado === 'perseguir' && z.mente.sinVer < 600)
      .filter((z) => Phaser.Math.Distance.BetweenPoints(z.sprite, this.jugador) < 220)
      .slice(0, 2);
    if (!silencio) sonar(this, 'puerta', 0.8);
    this.viajando = true;
    this.entradaEn = this.game.loop.time;
    this.scene.launch('interior', {
      casa: g.interior, edificio, estado: this.estado, lugar: this.region.nombre, exterior: this, seguidores, sigilo: this.sigilo,
    } satisfies Datos);
    this.scene.sleep();
  }

  /** De casa no se sale sin saber qué pasa ni sin el hacha. */
  private cruzarPuerta() {
    const falta = !this.estado.noticia ? 'Estás en cuarentena. Primero mira qué pasa en la tele.' : !this.estado.hachaMano ? 'No salgas sin tu hacha.' : !this.estado.radio ? 'Coge la radio: será tu única ayuda.' : '';
    if (!this.region.hogar || !falta) return this.salir();
    this.jugador.y = this.col(this.jugador.y) * CASILLA - 2;
    this.avisar(falta);
  }

  /** El cuaderno ya es tuyo: en el faro queda la mesa. */
  private vaciarFaro(dentro: Region) {
    for (const [clave, textura] of dentro.aspecto) if (textura === 'libro') dentro.aspecto.set(clave, 'mesa');
  }

  private cogerLibro(x: number, y: number) {
    guardarLibro();
    this.vaciarFaro(this.region);
    this.imagenes.get(`${x},${y}`)!.setTexture('mesa');
    sonar(this, 'secreto', 0.8);
    ui.dialogo(CUADERNO, 'libro', this);
  }

  /** Lo que ya te llevaste de casa no vuelve a aparecer. */
  private vaciarHogar(casa: Region) {
    for (const [clave, textura] of casa.aspecto) {
      const [x, y] = clave.split(',').map(Number);
      if (textura === 'hacha_apoyada' && this.estado.hachaMano) casa.objetos[y][x] = null;
      if (textura === 'radio' && this.estado.radio) casa.aspecto.set(clave, 'mesa');
    }
  }

  private salir() {
    sonar(this, 'puerta', 0.8);
    this.viajando = true;
    this.scene.wake('juego', { sigilo: this.sigilo });
    this.scene.stop();
  }

  private alVolver(_sistema: Phaser.Scenes.Systems, datos: { sigilo: boolean }) {
    this.input.keyboard!.resetKeys();
    this.viajando = false;
    this.sigilo = datos.sigilo;
    this.invulnerable = 1000;
    this.cameras.main.fadeIn(400);
    if (this.estado.elias === 'siguiendo' && !this.elias) this.crearElias();
    if (this.estado.prologo) {
      this.estado.prologo = false;
      this.informar();
      return;
    }
    // Si tardas en salir, los que te perseguían te pierden la pista.
    if (this.game.loop.time - this.entradaEn < 4000) return;
    for (const z of this.zombies) {
      if (z.mente.estado === 'perseguir') Object.assign(z.mente, { estado: 'buscar', t: 0, duracion: 3500, sospecha: 0 });
    }
  }

  /** Los que te vieron entrar llegan por la puerta poco después. */
  private perseguidoresEntran(seguidores: Zombie[]) {
    this.avisar('¡Te siguen! Escóndete en un armario.', 5000);
    this.time.delayedCall(2500, () => {
      const salida = salidaDe(this.region);
      for (const fuera of seguidores) {
        this.datos.exterior!.quitarZombie(fuera);
        const z = this.crearZombie(salida.x, salida.y, -Math.PI / 2, fuera.sprite.texture.key);
        oir(z.mente, this.jugador);
        // Se quedan en el edificio: la próxima vez estarán al fondo.
        this.region.durmientes.push(this.rincon());
      }
    });
  }

  /** La casilla libre más alejada de la salida. */
  private rincon() {
    const salida = salidaDe(this.region);
    let mejor = { x: salida.x, y: salida.y - 1 };
    let lejos = 0;
    this.region.objetos.forEach((fila, y) =>
      fila.forEach((_, x) => {
        const d = Math.hypot(x - salida.x, y - salida.y);
        if (d > lejos && !esSolido(this.region, x, y)) {
          lejos = d;
          mejor = { x, y };
        }
      }),
    );
    return mejor;
  }

  quitarZombie(zombie: Zombie) {
    zombie.sprite.destroy();
    zombie.marca.destroy();
    this.zombies = this.zombies.filter((z) => z !== zombie);
  }

  private esconderse() {
    this.escondido = true;
    sonar(this, 'armario', 0.8);
    this.jugador.setVisible(false);
    for (const z of this.zombies) {
      z.delatado =
        z.mente.estado === 'perseguir' &&
        z.mente.sinVer < 250 &&
        Phaser.Math.Distance.BetweenPoints(z.sprite, this.jugador) < 150;
    }
    this.avisar(this.zombies.some((z) => z.delatado) ? '¡Te vieron meterte!' : 'Escondido.');
  }

  private salirDelArmario() {
    this.escondido = false;
    sonar(this, 'armario', 0.6);
    this.jugador.setVisible(true);
    for (const z of this.zombies) z.delatado = false;
  }

  // ---------- Jugador y zombies ----------

  private moverJugador(delta: number): R.Modo {
    const t = this.teclas;
    if (this.escondido) {
      this.jugador.setVelocity(0, 0);
      return 'sigilo';
    }
    const dx = Number(t.D.isDown || t.RIGHT.isDown) - Number(t.A.isDown || t.LEFT.isDown);
    const dy = Number(t.S.isDown || t.DOWN.isDown) - Number(t.W.isDown || t.UP.isDown);

    let modo: R.Modo = this.sigilo ? 'sigilo' : 'caminar';
    if (t.SHIFT.isDown && this.estado.energia > 0) modo = 'correr';

    let rapidez = R.VELOCIDAD[modo] * (this.estado.energia > 0 ? 1 : 0.6);
    if (this.sueloEn(this.jugador.x, this.jugador.y) === 'barro') rapidez *= 0.65;
    const direccion = new Phaser.Math.Vector2(dx, dy).normalize().scale(rapidez);
    this.jugador.setVelocity(direccion.x, direccion.y);
    this.jugador.setAlpha(this.estaOculto(modo) ? 0.6 : 1);
    const andando = direccion.x !== 0 || direccion.y !== 0;
    const animacion = modo === 'sigilo' ? 'sigilo' : andando ? 'andar' : 'quieto';
    this.animar(this.jugador, direccion.x, direccion.y, animacion, modo === 'sigilo' && !andando);
    this.jugador.anims.timeScale = modo === 'correr' ? 1.6 : 1;

    // El tiempo y el cansancio avanzan según la distancia recorrida.
    const casillas = (this.jugador.body.speed * delta) / 1000 / CASILLA;
    this.estado.minutos += casillas * R.MINUTOS_POR_CASILLA;
    this.estado.energia = Math.max(0, this.estado.energia - casillas * R.CANSANCIO_POR_CASILLA[modo]);

    this.distanciaPaso += casillas * CASILLA;
    if (this.distanciaPaso > (modo === 'correr' ? 34 : 24)) {
      this.distanciaPaso = 0;
      const suelo = this.sueloEn(this.jugador.x, this.jugador.y);
      if (suelo) sonar(this, PASOS[suelo], VOLUMEN_PASO[modo], 0.12);
      if (modo !== 'sigilo') this.polvo(suelo);
    }
    return modo;
  }

  private polvo(suelo: Suelo | undefined) {
    const color = suelo === 'barro' ? 0x54462f : suelo === 'pasto' || suelo === 'hojarasca' ? 0xa9d977 : 0xf2e4c4;
    const mota = this.add
      .circle(this.jugador.x + Phaser.Math.Between(-6, 6), this.jugador.y + 5, 3, color, 0.8)
      .setDepth(this.jugador.depth - 1);
    this.tweens.add({ targets: mota, y: mota.y - 8, scale: 2, alpha: 0, duration: 380, onComplete: () => mota.destroy() });
  }

  private moverZombies(delta: number, modo: R.Modo) {
    const alcance = R.esDeNoche(this.estado.minutos) ? 130 : 190;
    const jugador = { x: this.jugador.x, y: this.jugador.y };
    // La sirena tapa cualquier ruido.
    const ruido = this.sirenaResto <= 0 && this.jugador.body.speed > 0 ? R.RUIDO[modo] : 0;
    const oculto = this.estaOculto(modo);
    const tapa = (x: number, y: number) => tapaVista(this.region, this.col(x), this.col(y));
    const vista = this.cameras.main.worldView;
    this.conos.clear();
    this.dibujarRuido(ruido, delta);

    for (const z of this.zombies) {
      const s = z.sprite;
      const m = z.mente;
      const yo = { x: s.x, y: s.y };
      const antes = m.estado;
      pensar(m, {
        yo,
        jugador,
        aLaVista: !this.escondido && R.enCono(yo, m.mirada, jugador, alcance, APERTURA) && R.lineaLibre(yo, jugador, tapa),
        oculto,
        modo,
        alcance,
        ruido,
        delta,
        azar: Math.random,
        puntoLibre: () => this.puntoLibre(yo),
      });
      this.caminar(z, delta);
      this.marcar(z);
      this.voz(z, antes, delta);

      if (
        s.x > vista.x - alcance && s.x < vista.right + alcance &&
        s.y > vista.y - alcance && s.y < vista.bottom + alcance
      ) {
        this.dibujarCono(z, alcance, tapa);
      }

      const distancia = Phaser.Math.Distance.BetweenPoints(s, this.jugador);
      const alcanzado = !this.escondido || z.delatado;
      if (alcanzado && distancia < 22 && this.invulnerable === 0 && m.estado !== 'aturdido') {
        if (this.escondido) this.salirDelArmario();
        aturdir(m);
        this.herir();
      }
    }
  }

  // ---------- La horda y la sirena ----------

  private encenderSirena() {
    const paso = this.region.paso;
    if (paso.tipo !== 'sirena') return;
    const tienes = this.estado.avance.piezas.length;
    if (tienes < paso.pilas) return this.avisar(`La sirena no tiene corriente: faltan pilas (${tienes}/${paso.pilas}).`);
    if (this.sirenaArranca > 0 || this.sirenaResto > 0) return this.avisar('Ya está en marcha.');
    this.sirenaArranca = SIRENA.arranque;
    this.estado.avance.sirena = true;
    this.estado.minutos += R.MINUTOS_POR_GOLPE;
    sonar(this, 'martillo', 0.6);
    this.avisar('La sirena está arrancando. ¡Apártate!', 4000);
  }

  private controlarHorda(delta: number) {
    if (!this.muro || this.estado.avance.abierto) return;
    const torre = new Phaser.Math.Vector2(...this.centro(TORRE.x, TORRE.y + 1));

    if (this.sirenaArranca > 0) {
      this.sirenaArranca -= delta;
      if (this.sirenaArranca <= 0) {
        this.sirenaResto = SIRENA.dura;
        this.sirenaSuena = 0;
      }
    } else if (this.sirenaResto > 0) {
      this.sirenaResto -= delta;
      this.sirenaSuena -= delta;
      if (this.sirenaSuena <= 0) {
        this.sirenaSuena = 4000;
        sonar(this, 'sirena', Math.max(0.25, 1 - Phaser.Math.Distance.BetweenPoints(this.jugador, torre) / 1600));
      }
      if (this.sirenaResto <= 0) this.avisar('La sirena se apaga. La horda volverá.', 4000);
    }

    this.zombies.forEach((z, i) => {
      const m = z.mente;
      if (m.estado === 'perseguir' || m.estado === 'alerta' || m.estado === 'aturdido') return;
      if (this.sirenaResto > 0) {
        if (z.puesto === undefined && Phaser.Math.Distance.BetweenPoints(z.sprite, torre) > SIRENA.alcance) return;
        // Cada uno a un sitio distinto al pie de la torre.
        const destino = { x: torre.x + ((i % 3) - 1) * 24, y: torre.y + (i % 2) * 20 };
        if (Phaser.Math.Distance.BetweenPoints(z.sprite, destino) > 48) oir(m, destino);
      } else if (z.puesto !== undefined) {
        const [x, y] = this.centro(...PUESTOS[z.puesto]);
        if (Phaser.Math.Distance.Between(z.sprite.x, z.sprite.y, x, y) > 20) oir(m, { x, y });
        else if (m.estado !== 'quieto' || m.duracion < 1e9) Object.assign(m, { estado: 'quieto', t: 0, duracion: 1e9, base: Math.PI });
      }
    });

    // Cruzar la barrera deja el paso resuelto.
    if (this.jugador.x > (BARRERA_X + 1) * CASILLA + 8) {
      this.estado.avance.abierto = true;
      this.sirenaArranca = this.sirenaResto = 0;
      this.muro.clear(true, true);
      return;
    }
    const tapado = pasoTapado(this.zombies.filter((z) => z.puesto !== undefined).map((z) => z.sprite));
    for (const b of this.muro.getChildren()) (b.body as Phaser.Physics.Arcade.StaticBody).enable = tapado;
    const enElHueco = this.jugador.x > BARRERA_X * CASILLA - 16 && this.col(this.jugador.y) >= CAMINO_Y && this.col(this.jugador.y) <= CAMINO_Y + 1;
    if (tapado && enElHueco) this.avisar('La horda tapa el paso. Habrá que atraerlos lejos.');
  }

  // ---------- Elías ----------

  private hablarElias() {
    const e = this.estado;
    const retrato = '<img class="retrato" src="sprites/retrato_elias.png" alt="">';
    const tienes = e.avance.piezas.length;
    const darLlave = () => {
      e.llave = true;
      this.avisar('Tienes la llave de la barca.', 4000);
    };
    if (tienes >= ELIAS.medicinas) {
      ui.eleccion('Elías', `${retrato}<br>¿Eso son vendas? Cúrame y voy contigo. Camino despacio, te lo advierto.`, [
        ['Curarlo y llevarlo', () => this.curarElias()],
        ['Coger la llave y dejarlo', darLlave],
      ], this);
    } else {
      e.elias = 'herido';
      ui.eleccion('Elías', `${retrato}<br>Soy Elías. La barca está donde el camino llega al canal. Con esta pierna no llego: me harían falta una venda y antibiótico, los guardaba en otros dos palafitos.`, [
        ['Voy a buscarlos', () => {}],
        [e.llave ? 'Ya tengo la llave. Adiós' : 'Dame la llave, tengo que irme', darLlave],
      ], this);
    }
  }

  private curarElias() {
    Object.assign(this.estado, { elias: 'siguiendo', llave: true, minutos: this.estado.minutos + 60 });
    this.eliasEsperando?.destroy();
    this.eliasEsperando = undefined;
    sonar(this, 'comer', 0.7);
    this.avisar('Elías se levanta. Sal y él te seguirá. La llave es tuya.', 5000);
  }

  /** Aparece donde se quedó, o a tu lado. */
  private crearElias(donde?: { x: number; y: number; vida: number }) {
    const x = donde?.x ?? this.jugador.x + 20;
    const y = donde?.y ?? this.jugador.y + 6;
    const sprite = this.crearPersonaje(x, y, 'elias', this.grupo);
    sprite.setData('direccion', 'abajo');
    const marca = this.add
      .text(x, y - 52, '', { fontSize: '14px', color: '#ff8a80', stroke: '#2a1a24', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(1e5);
    this.elias = { sprite, marca, vida: donde?.vida ?? ELIAS.vida, protegido: 2000, quejido: ELIAS.quejidoCada, recalcular: 0 };
  }

  private quitarElias() {
    this.elias?.sprite.destroy();
    this.elias?.marca.destroy();
    this.elias = undefined;
  }

  /** Te sigue despacio; sus quejidos atraen y los zombies lo pueden morder. */
  private moverElias(delta: number) {
    const e = this.elias;
    if (!e) return;
    const s = e.sprite;
    e.protegido -= delta;
    e.quejido -= delta;
    e.recalcular -= delta;

    const solido = (x: number, y: number) => esSolido(this.region, this.col(x), this.col(y));
    let objetivo: R.Punto | undefined = this.jugador;
    if (Phaser.Math.Distance.BetweenPoints(s, this.jugador) <= ELIAS.cerca) objetivo = undefined;
    else if (!pasoLibre(s, this.jugador, solido)) {
      if (e.recalcular <= 0 || !e.rodeo || Phaser.Math.Distance.BetweenPoints(s, e.rodeo) < 4) {
        const camino = ruta(
          { x: this.col(s.x), y: this.col(s.y) },
          { x: this.col(this.jugador.x), y: this.col(this.jugador.y) },
          (x, y) => x >= 0 && y >= 0 && x < this.region.ancho && y < this.region.alto && !esSolido(this.region, x, y),
        );
        e.recalcular = 400;
        const siguiente = camino[0];
        e.rodeo = siguiente && { x: this.centro(siguiente.x, siguiente.y)[0], y: this.centro(siguiente.x, siguiente.y)[1] };
      }
      objetivo = e.rodeo;
    }

    if (objetivo) {
      const angulo = Math.atan2(objetivo.y - s.y, objetivo.x - s.x);
      s.setVelocity(Math.cos(angulo) * ELIAS.velocidad, Math.sin(angulo) * ELIAS.velocidad);
      this.animar(s, s.body.velocity.x, s.body.velocity.y, 'andar');
    } else {
      s.setVelocity(0, 0);
      this.animar(s, 0, 0, 'quieto');
    }
    e.marca.setText('♥'.repeat(e.vida)).setPosition(s.x, s.y - 52);

    if (e.quejido <= 0) {
      e.quejido = ELIAS.quejidoCada;
      sonar(this, 'quejido', 0.7, 0.1);
      const onda = this.add.circle(s.x, s.y, ELIAS.ruido).setStrokeStyle(2, 0xff8a80, 0.6).setDepth(2);
      this.tweens.add({ targets: onda, alpha: 0, duration: 700, onComplete: () => onda.destroy() });
      for (const z of this.zombies) {
        if (Phaser.Math.Distance.BetweenPoints(z.sprite, s) < ELIAS.ruido) oir(z.mente, s);
      }
    }

    for (const z of this.zombies) {
      if (e.protegido > 0 || z.mente.estado === 'aturdido' || Phaser.Math.Distance.BetweenPoints(z.sprite, s) >= 22) continue;
      aturdir(z.mente);
      e.vida--;
      e.protegido = 3000;
      sonar(this, 'mordida', 0.7);
      if (e.vida > 0) {
        this.avisar('¡Han alcanzado a Elías! Otro mordisco y lo pierdes.', 4000);
        continue;
      }
      this.estado.elias = 'perdido';
      this.quitarElias();
      this.avisar('Elías no se levanta. Tienes la llave: sigue.', 5000);
      return;
    }
  }

  // ---------- La barca ----------

  private zarpar() {
    if (!this.estado.llave) return this.avisar('El motor pide una llave. La tiene Elías, en su palafito.', 4000);
    if (!this.elias) return this.cruzar(false);
    if (Phaser.Math.Distance.BetweenPoints(this.elias.sprite, this.jugador) < ELIAS.embarca) return this.cruzar(true);
    ui.eleccion('La barca', 'Elías viene rezagado.', [
      ['Esperarlo', () => {}],
      ['Zarpar sin él', () => this.cruzar(false)],
    ], this);
  }

  private cruzar(conElias: boolean) {
    if (conElias) this.estado.elias = 'salvado';
    else if (this.elias) this.estado.elias = 'perdido';
    this.quitarElias();
    this.estado.avance.abierto = true;
    this.estado.minutos += 30;
    sonar(this, 'motor', 0.8);
    this.cameras.main.fadeIn(1400);
    this.jugador.setPosition(...this.centro(BARRERA_X + 3, CAMINO_Y));
    this.cameras.main.centerOn(this.jugador.x, this.jugador.y);
    this.imagenes.get('barca')?.setX((BARRERA_X + 2) * CASILLA);
    this.avisar(conElias ? 'Cruzáis los dos. Elías se queda arreglando el motor: irá por el río al puerto.' : 'Cruzas solo. La otra orilla queda atrás.', 6000);
  }

  private voz(z: Zombie, antes: Cerebro['estado'], delta: number) {
    const estado = z.mente.estado;
    const cerca = 1 - Phaser.Math.Distance.BetweenPoints(z.sprite, this.jugador) / 420;
    if (estado === 'perseguir' && antes !== 'perseguir') {
      sonar(this, 'alerta', 0.7);
      sonar(this, 'gemido2', 0.9, 0.1);
    } else if (estado === 'alerta' && (antes === 'quieto' || antes === 'vagar')) {
      sonar(this, 'sospecha', 0.6);
    }
    z.gemido -= delta * (estado === 'perseguir' ? 3 : 1);
    if (z.gemido > 0 || cerca <= 0 || this.pausaGemido > 0) return;
    sonar(this, `gemido${Phaser.Math.Between(1, 3)}` as Sonido, cerca * 0.6, 0.15);
    z.gemido = Phaser.Math.Between(4000, 10000);
    this.pausaGemido = 900;
  }

  /** Ambiente según el lugar y la hora, latido si te persiguen y sirena el último día. */
  private sonarEntorno() {
    this.pausaGemido -= this.game.loop.delta;
    const lugar: Sonido[] = ['ambiente_dia', 'ambiente_dia', 'ambiente_dia', 'ambiente_cienaga', 'ambiente_mar'];
    ambiente(
      this,
      this.datos.casa ? 'ambiente_interior' : R.esDeNoche(this.estado.minutos) ? 'ambiente_noche' : lugar[this.estado.region],
    );
    latido(this, this.zombies.some((z) => z.mente.estado === 'perseguir'));
    if (!this.sirenaDada && R.reloj(this.estado.minutos).dia >= R.DIAS_LIMITE) {
      this.sirenaDada = true;
      sonar(this, 'sirena', 0.8);
      this.avisar('Sirenas: es el último día antes del bombardeo.', 5000);
    }
  }

  /** Mueve al zombie hacia su destino, rodeando los obstáculos. */
  private caminar(z: Zombie, delta: number) {
    const s = z.sprite;
    const m = z.mente;
    const rapidez = RAPIDEZ[m.estado];
    z.recalcular -= delta;

    if (rapidez === 0) {
      s.setVelocity(0, 0);
      z.rodeo = undefined;
      this.animar(s, Math.cos(m.mirada), Math.sin(m.mirada), 'quieto');
      return;
    }

    const solido = (x: number, y: number) => esSolido(this.region, this.col(x), this.col(y));
    let objetivo: R.Punto = m.destino;
    if (!pasoLibre(s, m.destino, solido)) {
      const llegoAlRodeo = z.rodeo && Phaser.Math.Distance.BetweenPoints(s, z.rodeo) < 4;
      if (z.recalcular <= 0 || !z.rodeo || llegoAlRodeo) {
        const camino = ruta(
          { x: this.col(s.x), y: this.col(s.y) },
          { x: this.col(m.destino.x), y: this.col(m.destino.y) },
          (x, y) => x >= 0 && y >= 0 && x < this.region.ancho && y < this.region.alto && !esSolido(this.region, x, y),
        );
        z.recalcular = 400 + Math.random() * 200;
        // Ataja hasta la casilla siguiente si cabe en línea recta.
        const centros = camino.slice(0, 2).map((c) => {
          const [x, y] = this.centro(c.x, c.y);
          return { x, y };
        });
        z.rodeo = centros[1] && pasoLibre(s, centros[1], solido) ? centros[1] : centros[0];
      }
      // Sin camino posible: se queda donde está y busca.
      if (!z.rodeo) {
        m.destino = { x: s.x, y: s.y };
        s.setVelocity(0, 0);
        return;
      }
      objetivo = z.rodeo;
    }

    if (Phaser.Math.Distance.BetweenPoints(s, objetivo) < 3) {
      s.setVelocity(0, 0);
      return;
    }
    m.mirada = Math.atan2(objetivo.y - s.y, objetivo.x - s.x);
    s.setVelocity(Math.cos(m.mirada) * rapidez, Math.sin(m.mirada) * rapidez);
    this.animar(s, s.body.velocity.x, s.body.velocity.y, m.estado === 'perseguir' ? 'perseguir' : 'andar');
  }

  private puntoLibre(desde: R.Punto): R.Punto {
    const solido = (x: number, y: number) => esSolido(this.region, this.col(x), this.col(y));
    for (let i = 0; i < 8; i++) {
      const [x, y] = this.centro(
        this.col(desde.x) + Phaser.Math.Between(-4, 4),
        this.col(desde.y) + Phaser.Math.Between(-4, 4),
      );
      if (x > 0 && y > 0 && x < this.region.ancho * CASILLA && y < this.region.alto * CASILLA && pasoLibre(desde, { x, y }, solido)) {
        return { x, y };
      }
    }
    return { ...desde };
  }

  /** El cono se corta en muros y árboles: lo que ves es lo que el zombie ve. */
  private dibujarCono(z: Zombie, alcance: number, tapa: (x: number, y: number) => boolean) {
    const { x, y } = z.sprite;
    const puntos = [new Phaser.Math.Vector2(x, y)];
    for (let i = 0; i <= 20; i++) {
      const angulo = z.mente.mirada - APERTURA / 2 + (APERTURA * i) / 20;
      const dx = Math.cos(angulo);
      const dy = Math.sin(angulo);
      let d = 0;
      while (d < alcance && !tapa(x + dx * (d + 8), y + dy * (d + 8))) d += 8;
      puntos.push(new Phaser.Math.Vector2(x + dx * d, y + dy * d));
    }
    const estado = z.mente.estado;
    const color = estado === 'perseguir' ? 0xff3b30 : ['alerta', 'investigar', 'buscar'].includes(estado) ? 0xffd23f : 0xffffff;
    this.conos.fillStyle(color, color === 0xffffff ? 0.13 : 0.22).fillPoints(puntos, true);
  }

  /** ? mientras sospecha (se va llenando), ! cuando te persigue. */
  private marcar(z: Zombie) {
    const { estado, sospecha } = z.mente;
    let texto = '';
    if (estado === 'perseguir') texto = '!';
    else if (estado === 'alerta') texto = `?${'▮'.repeat(Math.ceil(sospecha * 4))}`;
    else if (estado === 'investigar' || estado === 'buscar') texto = '?';
    z.marca.setText(texto).setColor(estado === 'perseguir' ? '#ff3b30' : '#ffd23f');
    z.marca.setPosition(z.sprite.x, z.sprite.y - 56);
  }

  /** Anillo alrededor del jugador: hasta dónde se oye lo que hace. */
  private dibujarRuido(ruido: number, delta: number) {
    this.ruidoTalando = Math.max(0, this.ruidoTalando - delta);
    const radio = this.ruidoTalando > 0 ? R.RUIDO_TALAR : ruido;
    this.ondas.clear();
    if (radio > 0) this.ondas.lineStyle(2, 0xffffff, 0.35).strokeCircle(this.jugador.x, this.jugador.y, radio);
  }

  private herir() {
    this.estado.vida--;
    sonar(this, 'mordida');
    this.invulnerable = 2000;
    this.cameras.main.shake(200, 0.01);
    if (this.estado.vida <= 0) this.caer();
    else this.avisar('¡Te mordieron! Corre y escóndete.');
  }

  /** `rumbo` es el vector hacia donde mira; si es nulo, conserva la última dirección. */
  private animar(s: Sprite, x: number, y: number, animacion: Animacion, parado = false) {
    s.setDepth(s.y + 9);
    if (x !== 0 || y !== 0) {
      const direccion: Direccion =
        Math.abs(x) > Math.abs(y) ? (x < 0 ? 'izquierda' : 'derecha') : y < 0 ? 'arriba' : 'abajo';
      s.setData('direccion', direccion);
    }
    const clave = `${s.texture.key}-${animacion}-${(s.getData('direccion') as Direccion) ?? 'abajo'}`;
    s.anims.play(clave, true);
    // Agachado y sin moverse se queda en el primer cuadro.
    if (parado) s.anims.pause(s.anims.currentAnim!.frames[0]);
    else if (s.anims.isPaused) s.anims.resume();
  }

  /** Vuelve translúcido lo alto que esté tapando al jugador. */
  private transparentarCopas() {
    const { x, y, depth } = this.jugador;
    for (const img of this.imagenes.values()) {
      if (img.displayHeight <= CASILLA) continue;
      const tapa =
        img.depth > depth &&
        Math.abs(img.x - x) < img.displayWidth / 2 &&
        img.depth - y < img.displayHeight;
      img.setAlpha(tapa ? 0.45 : 1);
    }
  }

  // ---------- Acciones ----------

  /** Lo que haría la tecla E ahora mismo. */
  private accion(): Accion | null {
    if (this.escondido) return { texto: 'Salir del armario', hacer: () => this.salirDelArmario() };
    const edificio = this.puertaCercana();
    if (edificio && esEdificio(edificio.tipo)) {
      const nombre = edificio.hogar ? 'Tu casa' : PLANOS[edificio.tipo].nombre;
      return { texto: `Entrar: ${nombre}`, hacer: () => this.entrar(edificio) };
    }
    const px = this.col(this.jugador.x);
    const py = this.col(this.jugador.y);
    const cercanas: { x: number; y: number; d: number }[] = [];
    for (let y = py - 1; y <= py + 1; y++) {
      for (let x = px - 1; x <= px + 1; x++) {
        const [cx, cy] = this.centro(x, y);
        cercanas.push({ x, y, d: Phaser.Math.Distance.Between(this.jugador.x, this.jugador.y, cx, cy) });
      }
    }
    cercanas.sort((a, b) => a.d - b.d);
    const buscar = (...objetos: Objeto[]) =>
      cercanas.find(({ x, y }) => objetos.includes(this.region.objetos[y]?.[x]!));

    const hallazgo = cercanas.find(({ x, y }) => this.imagenes.has(`secreto:${x},${y}`));
    if (hallazgo) return { texto: 'Recoger', hacer: () => this.recoger(`${hallazgo.x},${hallazgo.y}`) };
    const mio = (textura: string) =>
      cercanas.find(({ x, y }) => this.region.objetos[y]?.[x] === 'mueble' && this.region.aspecto.get(`${x},${y}`) === textura);
    if (this.eliasEsperando && Phaser.Math.Distance.BetweenPoints(this.eliasEsperando, this.jugador) < 56) {
      return { texto: 'Hablar con Elías', hacer: () => this.hablarElias() };
    }
    if (!this.estado.avance.abierto && cercanas.some(({ x, y }) => esCruce(this.region, x, y))) {
      return { texto: 'Subir a la barca', hacer: () => this.zarpar() };
    }
    if (this.region.paso.tipo === 'sirena' && !this.estado.avance.abierto && mio('torre')) {
      return { texto: 'Encender la sirena', hacer: () => this.encenderSirena() };
    }
    const libro = mio('libro');
    if (libro) return { texto: 'Coger el cuaderno', hacer: () => this.cogerLibro(libro.x, libro.y) };
    if (mio('cartel_faro')) return { texto: 'Leer el cartel', hacer: () => ui.dialogo(CARTEL_FARO, 'cartel_faro', this) };
    if (mio('cartel_lia')) return { texto: 'Leer el cartel', hacer: () => ui.dialogo(CARTEL_LIA, 'retrato_lia', this) };
    if (this.region.hogar) {
      const hacha = mio('hacha_apoyada');
      if (hacha) return { texto: 'Coger el hacha', hacer: () => this.cogerHacha(hacha.x, hacha.y) };
      if (mio('tv_noticias')) return { texto: 'Ver las noticias', hacer: () => this.verNoticias() };
      const radio = mio('radio');
      if (radio) return { texto: 'Coger la radio', hacer: () => this.cogerRadio(radio.x, radio.y) };
      if (this.estado.prologo && this.estado.noticia && cercanas.some(({ x, y }) => this.region.objetos[y]?.[x] === 'cama')) {
        return { texto: 'Acostarte', hacer: () => this.acostarse() };
      }
    }

    if (cercanas.some(({ x, y }) => this.region.suelo[y]?.[x] === 'puente_roto')) {
      return { texto: 'Reparar el puente', hacer: () => this.repararPuente() };
    }
    if (buscar('porton')) return { texto: 'Abrir el portón', hacer: () => this.abrirPorton() };
    if (buscar('armario')) return { texto: 'Esconderte', hacer: () => this.esconderse() };
    const caja = buscar('caja');
    if (caja) return { texto: 'Abrir la caja', hacer: () => this.abrirCaja(caja.x, caja.y) };
    const arbol = buscar('arbol', 'pino');
    if (arbol) return { texto: 'Talar', hacer: () => this.talar(arbol.x, arbol.y) };
    return null;
  }

  /** Un golpe de hacha: cansa, gasta tiempo y hace ruido. Devuelve cuántos lleva. */
  private golpear(clave: string): number {
    if (this.estado.energia < R.CANSANCIO_POR_GOLPE) {
      this.avisar('Estás agotado. Descansa con R.');
      return 0;
    }
    this.estado.energia -= R.CANSANCIO_POR_GOLPE;
    this.estado.minutos += R.MINUTOS_POR_GOLPE;
    const golpes = (this.golpes.get(clave) ?? 0) + 1;
    this.golpes.set(clave, golpes);
    sonar(this, 'hacha', 0.8, 0.08);
    this.tweens.add({ targets: this.imagenes.get(clave), angle: { from: -7, to: 0 }, duration: 150 });
    this.ruidoTalando = 400;
    for (const z of this.zombies) {
      if (Phaser.Math.Distance.BetweenPoints(z.sprite, this.jugador) < R.RUIDO_TALAR) {
        oir(z.mente, this.jugador);
      }
    }
    return golpes;
  }

  private talar(x: number, y: number) {
    if (this.golpear(`${x},${y}`) < R.GOLPES_ARBOL) return;
    sonar(this, 'arbol_cae', 0.9);
    this.quitar(x, y);
    this.estado.avance.cambios.push(anotarCambio('', x, y, 'tala'));
    this.add.image(...this.centro(x, y), 'tocon').setDepth(1);
    this.estado.madera += R.MADERA_POR_ARBOL;
    this.avisar(`+${R.MADERA_POR_ARBOL} de madera`);
  }

  private abrirCaja(x: number, y: number) {
    const clave = `${x},${y}`;
    const avance = this.estado.avance;
    const lugar = this.datos.casa ? this.region.nombre : 'calle';
    const especial = this.region.cajasConPieza.has(clave);
    this.region.objetos[y][x] = 'caja_abierta';
    avance.cambios.push(anotarCambio(this.datos.edificio ?? '', x, y, 'caja'));
    this.imagenes.get(clave)!.setTexture('caja_abierta');
    sonar(this, 'caja', 0.7);
    sonar(this, especial ? 'pieza' : 'comer', 0.7);
    this.estado.minutos += R.MINUTOS_POR_GOLPE;
    avance.cajas[lugar] = (avance.cajas[lugar] ?? 0) + 1;

    if (!especial) {
      this.estado.energia = Math.min(100, this.estado.energia + R.COMIDA_ENERGIA);
      this.avisar(`Comida enlatada: +${R.COMIDA_ENERGIA} de energía.`);
    } else if (this.region.paso.tipo === 'barca') {
      avance.piezas.push(lugar);
      this.avisar(`Encontraste medicinas para Elías (${avance.piezas.length}/${ELIAS.medicinas}).`);
    } else if (this.region.paso.tipo === 'sirena') {
      avance.piezas.push(lugar);
      this.avisar(`Encontraste una pila (${avance.piezas.length}/2).`);
    } else {
      avance.piezas.push(lugar);
      this.avisar('Encontraste una pieza del mecanismo.');
    }
  }

  private abrirPorton() {
    const paso = this.region.paso;
    if (paso.tipo !== 'porton') return;
    const tienes = this.estado.avance.piezas.length;
    if (tienes < paso.piezas) {
      this.avisar(`Faltan piezas: ${tienes}/${paso.piezas}. Revisa las cajas.`);
      return;
    }
    this.estado.minutos += 60;
    sonar(this, 'porton', 0.7); // suena a la vez que el aviso de objetivo
    this.quitarTodos('porton');
    this.estado.avance.abierto = true;
    this.avisar('Portón abierto.');
  }

  private repararPuente() {
    const paso = this.region.paso;
    if (paso.tipo !== 'puente') return;
    if (this.estado.madera < paso.madera) {
      this.avisar(`Necesitas ${paso.madera} de madera para reparar el puente.`);
      return;
    }
    this.estado.madera -= paso.madera;
    this.estado.minutos += 120;
    this.region.suelo.forEach((fila, y) =>
      fila.forEach((suelo, x) => {
        if (suelo !== 'puente_roto') return;
        fila[x] = 'puente';
        this.suelos.get(`${x},${y}`)!.setFrame(CUADRO_SUELO.puente[0]);
        this.quitarBloque(`${x},${y}`);
      }),
    );
    sonar(this, 'martillo');
    this.estado.avance.abierto = true;
    this.avisar('Puente reparado.');
  }

  private descansar() {
    if (this.estado.prologo) {
      this.avisar('No es momento de dormir.');
      return;
    }
    if (this.datos.casa && this.zombies.length > 0) {
      this.avisar('No puedes descansar con zombies dentro.');
      return;
    }
    if (this.zombies.some((z) => z.mente.estado === 'perseguir')) {
      this.avisar('No puedes descansar mientras te persiguen.');
      return;
    }
    this.estado.minutos += R.MINUTOS_DESCANSO;
    this.estado.energia = 100;
    sonar(this, 'descanso', 0.8);
    this.cameras.main.fadeIn(800);
    this.avisar('Descansaste 8 horas.');
  }

  private completarRegion() {
    const siguiente = this.estado.region + 1;
    if (siguiente === REGIONES.length) {
      this.llegar();
      return;
    }
    this.viajando = true;
    this.physics.pause();
    const viaje = R.MINUTOS_VIAJE - (this.estado.avance.avisados.includes('extra') ? ATAJO_MINUTOS : 0);
    ui.transicion(`Viajas ${viaje / 60} horas hacia la siguiente región...`);
    this.cameras.main.fadeOut(1200);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.restart({
        estado: {
          ...this.estado,
          region: siguiente,
          avance: nuevoAvance(),
          minutos: this.estado.minutos + viaje,
          vida: Math.min(3, this.estado.vida + 1),
        },
      } satisfies Datos);
    });
  }

  // ---------- Mapa ----------

  private dibujarRegion() {
    const r = this.region;
    for (let y = 0; y < r.alto; y++) {
      for (let x = 0; x < r.ancho; x++) {
        const suelo = r.suelo[y][x];
        const variantes = CUADRO_SUELO[suelo];
        let cuadro = variantes[(x * 7 + y * 13) % variantes.length];
        if (suelo === 'asfalto' && y === 20) cuadro = 7; // línea central de la carretera
        const img = this.add.image(...this.centro(x, y), 'suelos', cuadro).setDepth(0);
        this.suelos.set(`${x},${y}`, img);
        if (suelo === 'agua') this.agua.push(img);
        this.dibujarBordes(x, y);

        if (esSolido(r, x, y)) this.ponerBloque(x, y);
        const objeto = r.objetos[y][x];
        if (objeto && objeto !== 'edificio') {
          // Los objetos altos sobresalen hacia arriba desde la base de su casilla.
          const base = (y + 1) * CASILLA;
          const obj = this.add
            .image(x * CASILLA + CASILLA / 2, base, this.textura(objeto, x, y))
            .setOrigin(0.5, 1)
            .setDepth(objeto === 'salida' ? 1 : base); // la alfombra va en el suelo
          this.imagenes.set(`${x},${y}`, obj);
        }
      }
    }

    for (const a of r.adornos) {
      // Los de pared van justo por delante de ella; los del suelo, debajo de todo.
      this.add.image(...this.centro(a.x, a.y), a.textura).setDepth(a.enPared ? (a.y + 1) * CASILLA + 1 : 0.5);
    }

    for (const g of r.grandes) {
      const base = (g.y + g.alto) * CASILLA;
      const img = this.add
        .image((g.x + g.ancho / 2) * CASILLA, base, g.tipo)
        .setOrigin(0.5, 1)
        .setDepth(base);
      this.imagenes.set(`grande:${g.x},${g.y}`, img);
    }

    this.dibujarSecretos();
    if (this.datos.casa) return;
    this.dibujarFaro();
    if (r.paso.tipo === 'barca') {
      const x = (BARRERA_X + (this.estado.avance.abierto ? 2 : 1)) * CASILLA;
      const base = (CAMINO_Y + 1) * CASILLA;
      this.imagenes.set('barca', this.add.image(x, base, 'barca').setOrigin(0.5, 1).setDepth(base));
    }
    if (this.estado.region === REGIONES.length - 1) {
      for (let y = 4; y < r.alto; y += 8) {
        const [cx] = this.centro(r.metaX + 2, y);
        const base = (y + 1) * CASILLA;
        const baliza = this.add.image(cx, base, 'baliza').setOrigin(0.5, 1).setDepth(base);
        const luz = this.add.circle(cx, base - 46, 14, 0xffb020, 0.5).setDepth(base);
        this.tweens.add({ targets: [luz], alpha: 0, scale: 1.8, duration: 700, yoyo: true, repeat: -1 });
        this.imagenes.set(`baliza:${y}`, baliza);
      }
    } else {
      const base = 20 * CASILLA;
      this.add.image((r.metaX - 2) * CASILLA, base, 'senal').setOrigin(0.5, 1).setDepth(base);
    }
  }

  /** La linterna del faro sigue girando: se ve desde lejos. */
  private dibujarFaro() {
    const faro = this.region.grandes.find((g) => g.tipo === 'faro');
    if (!faro) return;
    const x = (faro.x + faro.ancho / 2) * CASILLA;
    const y = (faro.y + faro.alto) * CASILLA - 136;
    const haz = this.add.graphics({ x, y }).setDepth(1e6 + 1);
    // Dos capas por lado: más fuerte en el centro, para que también se vea de día sobre la arena.
    for (const giro of [0, Math.PI]) {
      haz.fillStyle(0xffffff, 0.28).slice(0, 0, 230, giro - 0.2, giro + 0.2).fillPath();
      haz.fillStyle(0xffd34d, 0.4).slice(0, 0, 230, giro - 0.08, giro + 0.08).fillPath();
    }
    const brillo = this.add.circle(x, y, 15, 0xffe27a, 0.6).setDepth(1e6 + 1);
    this.tweens.add({ targets: brillo, alpha: 0.15, scale: 1.7, duration: 700, yoyo: true, repeat: -1 });
    this.tweens.add({ targets: haz, angle: 360, duration: 5000, repeat: -1 });
  }

  private textura(objeto: Objeto, x: number, y: number): string {
    const propio = this.region.aspecto.get(`${x},${y}`);
    if (propio) return propio;
    // Una pared muestra su cara solo si debajo hay habitación.
    if (objeto === 'pared') {
      const debajo = this.region.objetos[y + 1];
      return debajo && debajo[x] !== 'pared' && debajo[x] !== 'salida' ? 'pared' : 'pared_techo';
    }
    const vertical = objeto === 'cerca' && this.region.objetos[y + 1]?.[x] === 'cerca';
    return vertical ? 'cerca_v' : objeto;
  }

  private dibujarBordes(x: number, y: number) {
    const suelo = this.region.suelo[y][x];
    for (const [lado, dx, dy] of LADOS) {
      const vecino = this.region.suelo[y + dy]?.[x + dx];
      if (!vecino || vecino === suelo) continue;
      let textura = '';
      if (suelo === 'agua') {
        if (vecino !== 'puente' && vecino !== 'puente_roto') textura = `orilla_${lado}`;
      } else if ((suelo === 'asfalto' || suelo === 'cebra') && vecino === 'acera') {
        textura = `bordillo_${lado}`;
      } else if (CON_FLECO.has(vecino) && RANGO[suelo] !== undefined && RANGO[vecino]! > RANGO[suelo]!) {
        textura = `borde_${vecino}_${lado}`;
      }
      if (textura) this.add.image(...this.centro(x, y), textura).setDepth(0.2);
    }
  }

  private ponerBloque(x: number, y: number) {
    const bloque = this.solidos.create(...this.centro(x, y), 'bloque') as Phaser.Physics.Arcade.Sprite;
    this.bloques.set(`${x},${y}`, bloque.setVisible(false));
  }

  private quitarBloque(clave: string) {
    this.bloques.get(clave)?.destroy();
    this.bloques.delete(clave);
  }

  private quitar(x: number, y: number) {
    const clave = `${x},${y}`;
    this.region.objetos[y][x] = null;
    this.imagenes.get(clave)?.destroy();
    this.imagenes.delete(clave);
    this.quitarBloque(clave);
  }

  private quitarTodos(objeto: Objeto) {
    this.region.objetos.forEach((fila, y) =>
      fila.forEach((o, x) => {
        if (o === objeto) this.quitar(x, y);
      }),
    );
  }

  // ---------- Utilidades ----------

  private crearPersonaje(x: number, y: number, textura: string, grupo?: Phaser.Physics.Arcade.Group): Sprite {
    const s = (grupo ? grupo.create(x, y, textura) : this.physics.add.sprite(x, y, textura)) as Sprite;
    // El punto (x, y) del sprite son sus pies: ahí van la colisión y la vista.
    s.setOrigin(0.5, 50 / 60).setDepth(y + 9).setCollideWorldBounds(true);
    s.body.setSize(18, 14).setOffset(11, 43);
    return s;
  }

  private crearAnimaciones() {
    if (this.anims.exists('jugador-quieto-abajo')) return;
    for (const p of PERSONAJES) {
      // La hoja tiene una fila por animación y dirección, con 6 columnas.
      const especial: Animacion = p === 'jugador' ? 'sigilo' : 'perseguir';
      const animaciones: [Animacion, number, number][] = [
        ['quieto', 2, p === 'jugador' ? 2 : 1.5],
        ['andar', 6, p === 'jugador' ? 11 : 7],
        [especial, 6, p === 'jugador' ? 8 : 12],
      ];
      animaciones.forEach(([animacion, cuadros, velocidad], i) => {
        DIRECCIONES.forEach((direccion, fila) => {
          const inicio = (i * 4 + fila) * 6;
          this.anims.create({
            key: `${p}-${animacion}-${direccion}`,
            frames: this.anims.generateFrameNumbers(p, { start: inicio, end: inicio + cuadros - 1 }),
            frameRate: velocidad,
            repeat: -1,
          });
        });
      });
    }
  }

  private crearZombies() {
    if (this.datos.casa) {
      for (const d of this.region.durmientes) this.crearZombie(d.x, d.y, -Math.PI / 2);
      return;
    }
    if (this.cargada?.zombies.length) {
      for (const z of this.cargada.zombies) {
        const nuevo = this.crearZombie(this.col(z.x), this.col(z.y), z.mirada, z.aspecto);
        nuevo.sprite.setPosition(z.x, z.y);
        nuevo.puesto = z.puesto;
      }
      return;
    }
    while (this.zombies.length < this.region.zombies) {
      // Lejos del inicio para dar un respiro al empezar.
      const x = Phaser.Math.Between(14, this.region.metaX - 3);
      const y = Phaser.Math.Between(1, this.region.alto - 2);
      if (esSolido(this.region, x, y) || oculta(this.region, x, y)) continue;
      this.crearZombie(x, y, Math.random() * Math.PI * 2);
    }
    if (this.region.paso.tipo === 'sirena' && !this.estado.avance.abierto) {
      PUESTOS.forEach(([x, y], i) => (this.crearZombie(x, y, Math.PI).puesto = i));
    }
    this.crearCaido();
  }

  /** Tu personaje de una partida anterior, donde cayó (nunca junto a la salida de casa). */
  private crearCaido() {
    const c = caido();
    if (c?.region !== this.estado.region) return;
    const x0 = Phaser.Math.Clamp(c.x, 14, this.region.metaX - 3);
    for (let d = 0; d < 8; d++) {
      for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
        const [x, y] = [x0 + dx, c.y + dy];
        if (x < 14 || y < 1 || y >= this.region.alto - 1 || esSolido(this.region, x, y)) continue;
        this.crearZombie(x, y, Math.PI, 'z_yo');
        return;
      }
    }
  }

  private aspectoZombie(): string {
    const grupo = this.datos.casa && this.region.nombre === 'Hospital' ? ZOMBIES_HOSPITAL : ZOMBIES_POR_REGION[this.estado.region];
    return Phaser.Utils.Array.GetRandom(grupo);
  }

  private crearZombie(x: number, y: number, mirada: number, aspecto = this.aspectoZombie()): Zombie {
    const [cx, cy] = this.centro(x, y);
    const sprite = this.crearPersonaje(cx, cy, aspecto, this.grupo);
    const marca = this.add
      .text(cx, cy - 56, '', { fontFamily: 'monospace', fontSize: '18px', fontStyle: 'bold', stroke: '#2a1a24', strokeThickness: 4 })
      .setOrigin(0.5)
      .setDepth(2e6);
    const mente = nuevoCerebro({ x: cx, y: cy }, mirada);
    const zombie: Zombie = { sprite, mente, recalcular: 0, marca, gemido: Phaser.Math.Between(500, 8000) };
    this.zombies.push(zombie);
    return zombie;
  }

  private col(pixeles: number): number {
    return Math.floor(pixeles / CASILLA);
  }

  private centro(x: number, y: number): [number, number] {
    return [x * CASILLA + CASILLA / 2, y * CASILLA + CASILLA / 2];
  }

  private sueloEn(x: number, y: number): Suelo | undefined {
    return this.region.suelo[this.col(y)]?.[this.col(x)];
  }

  private estaOculto(modo: R.Modo): boolean {
    return this.escondido || (modo !== 'correr' && oculta(this.region, this.col(this.jugador.x), this.col(this.jugador.y)));
  }

  private avisar(texto: string, duracion = 2500) {
    this.aviso = texto;
    this.avisoResto = duracion;
  }

  private objetivos() {
    const e = this.estado;
    return e.prologo ? objetivosPrologo(e.noticia, e.hachaMano, e.radio) : objetivosDe(e.region, e.avance, e.madera, e.elias);
  }

  /** Anuncia cada objetivo la primera vez que se cumple. */
  private revisarObjetivos() {
    const avisados = this.estado.avance.avisados;
    for (const o of this.objetivos()) {
      if (!o.hecho || avisados.includes(o.id)) continue;
      avisados.push(o.id);
      sonar(this, 'pieza', 0.6);
      if (!o.extra) {
        ui.logro(`Objetivo cumplido: ${o.texto.replace(/ \(.*\)$/, '')}`);
        continue;
      }
      this.estado.vida = 3;
      const ultima = this.estado.region === REGIONES.length - 1;
      ui.logro(ultima ? 'Objetivo extra: vida completa' : 'Objetivo extra: vida completa y el viaje dura 6 h menos');
    }
  }

  /** Posición del jugador en la ventana, para apartar lo que lo tape. */
  private enPantalla(): R.Punto {
    const { worldView, zoom } = this.cameras.main;
    return { x: (this.jugador.x - worldView.x) * zoom, y: (this.jugador.y - worldView.y) * zoom };
  }

  /** Lo que llevas reunido para abrir el paso, si la región lo pide. */
  private marcadorPiezas() {
    const paso = this.region.paso;
    const { abierto, piezas } = this.estado.avance;
    if (paso.tipo === 'puente' || abierto || (paso.tipo === 'sirena' && !paso.pilas)) return null;
    if (paso.tipo === 'barca') {
      const pendiente = this.estado.elias === 'sin_ver' || this.estado.elias === 'herido';
      return pendiente ? { icono: 'medicina', tienes: piezas.length, total: ELIAS.medicinas } : null;
    }
    return paso.tipo === 'sirena'
      ? { icono: 'pila', tienes: piezas.length, total: paso.pilas }
      : { icono: 'pieza', tienes: piezas.length, total: paso.piezas };
  }

  private actualizarHud(modo: R.Modo) {
    const e = this.estado;
    const { dia, hora, min } = R.reloj(e.minutos);
    const cazadores = this.zombies.filter((z) => z.mente.estado === 'perseguir');
    ui.actualizar({
      region: e.region,
      lugar: this.datos.casa ? `${this.datos.lugar} › ${this.region.nombre}` : this.region.nombre,
      dia, hora, min,
      minutos: e.minutos,
      limite: R.DIAS_LIMITE,
      deNoche: R.esDeNoche(e.minutos),
      vida: e.vida,
      energia: e.energia,
      madera: e.madera,
      secretos: e.secretos,
      llave: e.llave && this.region.paso.tipo === 'barca' && !e.avance.abierto,
      radio: e.radio && !e.prologo,
      mensaje: this.mensajeResto > 0 ? this.mensaje : '',
      enPantalla: this.enPantalla(),
      piezas: this.marcadorPiezas(),
      sirena: this.sirenaArranca > 0 ? `Sirena en ${Math.ceil(this.sirenaArranca / 1000)} s`
        : this.sirenaResto > 0 ? `Sirena ${Math.ceil(this.sirenaResto / 1000)} s` : null,
      modo,
      oculto: this.estaOculto(modo),
      perseguido: cazadores.length > 0,
      objetivos: this.objetivos(),
      accion: this.accion()?.texto ?? null,
      aviso: this.avisoResto > 0 ? this.aviso : '',
      mapa: this.datos.casa
        ? null
        : {
            region: this.region,
            x: this.jugador.x / CASILLA,
            y: this.jugador.y / CASILLA,
            abierto: e.avance.abierto,
            elias: this.elias && { x: this.elias.sprite.x / CASILLA, y: this.elias.sprite.y / CASILLA },
            cazadores: cazadores.map((z) => ({ x: z.sprite.x / CASILLA, y: z.sprite.y / CASILLA })),
          },
    });
  }

  private terminar(final: FinalId, escenas: EscenaId[] = [], texto?: string) {
    this.terminado = true;
    ambiente(this, null);
    latido(this, false);
    callarVoz();
    const sonido = final === 'zombie' ? 'derrota' : ['cerca', 'tarde', 'quedo'].includes(final) ? 'bomba' : 'victoria';
    sonar(this, sonido);
    anotarFinales([final, ...escenas]);
    anotarObjetos(this.estado.secretos);
    borrarPartida();
    this.physics.pause();
    this.anims.pauseAll();
    this.actualizarHud('caminar');
    ui.final({ final, escenas, texto, secretos: this.estado.secretos.length, dia: Math.min(R.reloj(this.estado.minutos).dia, R.DIAS_LIMITE), region: this.estado.region });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.anims.resumeAll());
  }
}

/** Guarda desde la escena en la que estés: la de fuera o un interior. */
export function guardarAhora(juego: Phaser.Game) {
  const dentro = juego.scene.isActive('interior') || juego.scene.isPaused('interior');
  (juego.scene.getScene(dentro ? 'interior' : 'juego') as Juego).guardar();
}
