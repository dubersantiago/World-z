import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nuevoAvance, objetivosDe } from './objetivos.ts';
import { BARRERA_X, REGIONES, esEdificio } from './map.ts';
import { crearInterior } from './interiors.ts';

test('cada región tiene objetivos principales y un solo extra al final', () => {
  for (let r = 0; r < REGIONES.length; r++) {
    const lista = objetivosDe(r, nuevoAvance(), 0);
    assert.ok(lista.length >= 3);
    assert.equal(lista.filter((o) => o.extra).length, 1);
    assert.ok(lista.at(-1)!.extra);
    assert.ok(lista.every((o) => !o.hecho));
  }
});

test('gastar la madera en el puente no deshace el objetivo', () => {
  const avance = nuevoAvance();
  assert.equal(objetivosDe(0, avance, 12)[0].hecho, true);
  avance.abierto = true;
  assert.equal(objetivosDe(0, avance, 0)[0].hecho, true);
});

test('las piezas cuentan según de dónde salen', () => {
  const avance = nuevoAvance();
  avance.piezas.push('Hospital');
  const lista = objetivosDe(2, avance, 0);
  assert.deepEqual(lista.filter((o) => o.hecho).map((o) => o.id), ['hospital']);
});

test('los extras se pueden cumplir con los edificios que hay', () => {
  const cuantos = (region: number, tipo: string) => REGIONES[region]().grandes.filter((g) => g.tipo === tipo).length;
  assert.ok(cuantos(1, 'cabana') >= 3);
  assert.ok(cuantos(3, 'palafito') >= 3);
  assert.ok(cuantos(2, 'tienda') >= 3);
});

test('las dos pilas están en cabañas a este lado de la barrera', () => {
  const conPila = REGIONES[1]().grandes.filter((g) => esEdificio(g.tipo) && g.conPieza);
  assert.equal(conPila.length, 2);
  assert.ok(conPila.every((g) => g.tipo === 'cabana' && g.x < BARRERA_X));
});

test('salvar a Elías no se cumple solo por cruzar', () => {
  const avance = nuevoAvance();
  avance.abierto = true;
  const salvar = (estado: 'herido' | 'salvado') => objetivosDe(3, avance, 0, estado).find((o) => o.id === 'salvar')!.hecho;
  assert.equal(salvar('herido'), false);
  assert.equal(salvar('salvado'), true);
});

test('en la ciénaga hay dos palafitos con medicinas y otro con Elías, antes del canal', () => {
  const palafitos = REGIONES[3]().grandes.filter((g) => g.tipo === 'palafito' && g.x < BARRERA_X);
  assert.equal(palafitos.filter((g) => g.conPieza).length, 2);
  assert.equal(palafitos.filter((g) => g.elias && !g.conPieza).length, 1);
});

test('el faro está en el puerto, pasado el portón y antes de las balizas, con el cuaderno dentro', () => {
  const puerto = REGIONES[4]();
  const faro = puerto.grandes.find((g) => g.tipo === 'faro')!;
  assert.ok(faro.x > BARRERA_X && faro.x + faro.ancho < puerto.metaX);
  assert.ok([...crearInterior('faro').aspecto.values()].includes('libro'));
});
