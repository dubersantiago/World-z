import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SECRETOS } from './secretos.ts';
import { INICIO, REGIONES, esEdificio, esSolido, puerta, type Region } from './map.ts';
import { crearHogar, crearInterior, salidaDe } from './interiors.ts';

/** Casillas a las que se llega andando; el paso de la región cuenta como abierto. */
function alcanzables(r: Region, x0: number, y0: number) {
  const vistas = new Set<string>();
  const cola = [[x0, y0]];
  while (cola.length) {
    const [x, y] = cola.pop()!;
    if (x < 0 || y < 0 || x >= r.ancho || y >= r.alto || vistas.has(`${x},${y}`)) continue;
    const paso = r.objetos[y][x] === 'tronco' || r.objetos[y][x] === 'porton' || r.suelo[y][x] === 'puente_roto';
    if (!paso && esSolido(r, x, y)) continue;
    vistas.add(`${x},${y}`);
    cola.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return vistas;
}

test('cada objeto perdido aparece una sola vez y se puede alcanzar', () => {
  const puestos: string[] = [];
  for (const crear of REGIONES) {
    const r = crear();
    const fuera = alcanzables(r, INICIO.x, INICIO.y);
    for (const [clave, id] of r.secretos) {
      assert.ok(fuera.has(clave), `${id} inalcanzable`);
      assert.ok(Number(clave.split(',')[0]) < r.metaX, `${id} está pasada la meta`);
      puestos.push(id);
    }
    for (const g of r.grandes) {
      if (!g.secreto || !esEdificio(g.tipo)) continue;
      const dentro = crearInterior(g.tipo, g.conPieza, g.variante, g.secreto);
      const salida = salidaDe(dentro);
      const [clave, id] = [...dentro.secretos][0];
      assert.ok(alcanzables(dentro, salida.x, salida.y - 1).has(clave), `${id} inalcanzable`);
      assert.ok(fuera.has(`${puerta(g).x},${puerta(g).y}`));
      puestos.push(id);
    }
  }
  assert.deepEqual(puestos.sort(), SECRETOS.map((s) => s.id).sort());
});

test('solo el valle tiene tu casa, y desde su puerta se llega al camino', () => {
  REGIONES.forEach((crear, i) => {
    const r = crear();
    const hogares = r.grandes.filter((g) => g.hogar);
    assert.equal(hogares.length, i === 0 ? 1 : 0);
    if (i === 0) assert.ok(alcanzables(r, INICIO.x, INICIO.y).has(`${puerta(hogares[0]).x},${puerta(hogares[0]).y}`));
  });
});

test('en tu casa se llega a la tele, la radio, el hacha y la salida', () => {
  const casa = crearHogar();
  const salida = salidaDe(casa);
  const libres = alcanzables(casa, salida.x, salida.y - 1);
  for (const textura of ['tv_noticias', 'radio', 'hacha_apoyada']) {
    const [clave] = [...casa.aspecto].find(([, t]) => t === textura)!;
    const [x, y] = clave.split(',').map(Number);
    assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => libres.has(`${x + dx},${y + dy}`)), textura);
  }
});
