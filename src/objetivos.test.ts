import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nuevoAvance, objetivosDe } from './objetivos.ts';
import { REGIONES, esEdificio } from './map.ts';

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

test('el hacha está en una sola cabaña del bosque', () => {
  const especiales = REGIONES[1]().grandes.filter((g) => esEdificio(g.tipo) && g.conPieza);
  assert.equal(especiales.length, 1);
  assert.equal(especiales[0].tipo, 'cabana');
});
