import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aturdir, nuevoCerebro, oir, pensar, type Cerebro, type Percepcion } from './ai.ts';
import { pasoLibre, ruta } from './path.ts';

const base: Percepcion = {
  yo: { x: 0, y: 0 }, jugador: { x: 120, y: 0 }, aLaVista: false, oculto: false,
  modo: 'caminar', alcance: 190, ruido: 0, delta: 100, azar: () => 0.5, puntoLibre: () => ({ x: 40, y: 0 }),
};

function durante(c: Cerebro, ms: number, cambios: Partial<Percepcion> = {}) {
  for (let t = 0; t < ms; t += base.delta) pensar(c, { ...base, ...cambios });
}

test('no detecta al instante: primero se pone alerta', () => {
  const c = nuevoCerebro(base.yo, 0);
  durante(c, 100, { aLaVista: true });
  assert.equal(c.estado, 'alerta');
  durante(c, 1500, { aLaVista: true });
  assert.equal(c.estado, 'perseguir');
});

test('en sigilo se tarda más en ser descubierto', () => {
  const caminando = nuevoCerebro(base.yo, 0);
  const sigiloso = nuevoCerebro(base.yo, 0);
  durante(caminando, 900, { aLaVista: true });
  durante(sigiloso, 900, { aLaVista: true, modo: 'sigilo' });
  assert.equal(caminando.estado, 'perseguir');
  assert.equal(sigiloso.estado, 'alerta');
});

test('oculto no se le ve', () => {
  const c = nuevoCerebro(base.yo, 0);
  durante(c, 3000, { aLaVista: true, oculto: true });
  assert.equal(c.sospecha, 0);
});

test('esconderse delante de quien persigue no sirve de cerca', () => {
  const c = nuevoCerebro(base.yo, 0);
  durante(c, 2000, { aLaVista: true });
  durante(c, 500, { aLaVista: true, oculto: true, jugador: { x: 60, y: 0 } });
  assert.equal(c.sinVer, 0);
});

test('si te pierde busca y al final se rinde', () => {
  const c = nuevoCerebro(base.yo, 0);
  durante(c, 2000, { aLaVista: true });
  durante(c, 5200);
  assert.equal(c.estado, 'buscar');
  durante(c, 3600);
  assert.notEqual(c.estado, 'buscar');
  assert.equal(c.sospecha, 0);
});

test('un ruido lo atrae y aturdido no oye', () => {
  const c = nuevoCerebro(base.yo, 0);
  oir(c, { x: 90, y: 30 });
  assert.equal(c.estado, 'investigar');
  aturdir(c);
  oir(c, { x: 90, y: 30 });
  assert.equal(c.estado, 'aturdido');
});

test('la ruta rodea un muro y avisa si no hay paso', () => {
  const muro = (x: number, y: number) => x === 2 && y < 3;
  const libre = (x: number, y: number) => x >= 0 && x < 6 && y >= 0 && y < 5 && !muro(x, y);
  const camino = ruta({ x: 0, y: 0 }, { x: 4, y: 0 }, libre);
  assert.deepEqual(camino.at(-1), { x: 4, y: 0 });
  assert.ok(camino.every((p) => !muro(p.x, p.y)));
  assert.deepEqual(ruta({ x: 0, y: 0 }, { x: 9, y: 9 }, libre), []);
});

test('el paso recto tiene en cuenta el ancho del cuerpo', () => {
  const solido = (x: number, y: number) => x > 40 && x < 60 && y > 5;
  assert.equal(pasoLibre({ x: 0, y: 0 }, { x: 100, y: 0 }, solido), false);
  assert.equal(pasoLibre({ x: 0, y: -20 }, { x: 100, y: -20 }, solido), true);
});
