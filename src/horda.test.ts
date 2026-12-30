import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PUESTOS, pasoTapado } from './horda.ts';
import { CASILLA, INICIO, REGIONES, TORRE, esSolido } from './map.ts';

const enPixeles = ([x, y]: [number, number]) => ({ x: (x + 0.5) * CASILLA, y: (y + 0.5) * CASILLA });

test('la horda en sus puestos tapa el paso; si se va, queda libre', () => {
  assert.equal(pasoTapado(PUESTOS.map(enPixeles)), true);
  assert.equal(pasoTapado([enPixeles(PUESTOS[0])]), false);
  assert.equal(pasoTapado(PUESTOS.map(([x, y]) => enPixeles([x - 12, y - 14]))), false);
});

test('en el bosque los puestos están libres y se llega al pie de la torre', () => {
  const r = REGIONES[1]();
  for (const [x, y] of PUESTOS) assert.equal(esSolido(r, x, y), false, `${x},${y}`);
  assert.equal(r.aspecto.get(`${TORRE.x},${TORRE.y}`), 'torre');
  const vistas = new Set<string>();
  const cola = [[INICIO.x, INICIO.y]];
  while (cola.length) {
    const [x, y] = cola.pop()!;
    if (x < 0 || y < 0 || x >= r.ancho || y >= r.alto || vistas.has(`${x},${y}`) || esSolido(r, x, y)) continue;
    vistas.add(`${x},${y}`);
    cola.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  assert.ok(vistas.has(`${TORRE.x},${TORRE.y + 1}`));
});
