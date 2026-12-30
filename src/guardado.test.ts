import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPaso, anotarCambio, aplicarCambios, borrarPartida, guardarPartida, leerPartida, type Partida } from './guardado.ts';
import { nuevoAvance } from './objetivos.ts';
import { REGIONES, esSolido } from './map.ts';

const almacen = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => almacen.get(k) ?? null,
    setItem: (k: string, v: string) => almacen.set(k, v),
    removeItem: (k: string) => almacen.delete(k),
  },
});

const partida: Partida = {
  estado: {
    region: 2, minutos: 900, energia: 50, vida: 2, madera: 8, avance: nuevoAvance(),
    prologo: false, noticia: true, hachaMano: true, radio: true, oidos: ['noche'], secretos: ['oso'],
    elias: 'sin_ver', llave: false,
  },
  jugador: { x: 100, y: 200 },
  sigilo: true,
  zombies: [{ x: 1, y: 2, aspecto: 'z_vecino', mirada: 0 }],
};

test('lo guardado vuelve igual y se puede borrar', () => {
  guardarPartida(partida);
  assert.deepEqual(leerPartida(), partida);
  borrarPartida();
  assert.equal(leerPartida(), null);
});

test('una partida rota o de otra versión se ignora', () => {
  for (const basura of ['', '{', '{"v":0}', JSON.stringify({ ...partida, v: 99 })]) {
    almacen.set('worldz.partida', basura);
    assert.equal(leerPartida(), null);
  }
});

test('una partida de la versión 1 se conserva; el bosque se reinicia', () => {
  almacen.set('worldz.partida', JSON.stringify({ ...partida, v: 1 }));
  assert.deepEqual(leerPartida(), partida);
  const bosque = { ...partida, estado: { ...partida.estado, region: 1 } };
  almacen.set('worldz.partida', JSON.stringify({ ...bosque, v: 1 }));
  const leida = leerPartida()!;
  assert.equal(leida.estado.madera, 8);
  assert.deepEqual(leida.zombies, []);
  assert.notDeepEqual(leida.jugador, partida.jugador);
});

test('se rehacen las cajas y los árboles de cada lugar', () => {
  const r = REGIONES[0]();
  const arbol = r.objetos.flatMap((f, y) => f.map((o, x) => ({ o, x, y }))).find((c) => c.o === 'arbol')!;
  const cambios = [anotarCambio('', arbol.x, arbol.y, 'tala'), anotarCambio('', 27, 13, 'caja'), anotarCambio('3,4', 1, 1, 'caja')];
  assert.deepEqual(aplicarCambios(r, cambios, ''), [{ x: arbol.x, y: arbol.y }]);
  assert.equal(r.objetos[arbol.y][arbol.x], null);
  assert.equal(r.objetos[13][27], 'caja_abierta');
  assert.notEqual(r.objetos[1][1], 'caja_abierta');
});

test('con el paso resuelto se cruza en todas las regiones', () => {
  for (const crear of REGIONES) {
    const r = crear();
    abrirPaso(r);
    if (r.paso.tipo === 'barca') continue; // se cruza en la barca, no a pie
    // El camino tiene dos carriles: en la ciudad un auto ocupa uno.
    for (let x = 40; x < r.metaX; x++) assert.ok(!esSolido(r, x, 20) || !esSolido(r, x, 21), `${r.nombre} ${x}`);
  }
});
