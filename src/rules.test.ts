import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIAS_LIMITE, MADERA_POR_ARBOL, enCono, hayBombardeo, lineaLibre, reloj } from './rules.ts';
import { INICIO, REGIONES, esEdificio, esSolido, puerta, type Region, type TipoEdificio, BARRERA_X, CAMINO_Y, esCruce } from './map.ts';
import { PLANOS, crearInterior, planoDe, salidaDe, variantesDe } from './interiors.ts';

test('el reloj cuenta días y horas', () => {
  assert.deepEqual(reloj(1440 + 90), { dia: 2, hora: 1, min: 30 });
});

test('el bombardeo empieza justo al terminar el último día', () => {
  assert.equal(hayBombardeo(DIAS_LIMITE * 1440 - 1), false);
  assert.equal(hayBombardeo(DIAS_LIMITE * 1440), true);
});

test('el cono ve delante y no detrás', () => {
  const ojo = { x: 0, y: 0 };
  assert.equal(enCono(ojo, 0, { x: 50, y: 0 }, 100, Math.PI / 2), true);
  assert.equal(enCono(ojo, 0, { x: -50, y: 0 }, 100, Math.PI / 2), false);
  assert.equal(enCono(ojo, 0, { x: 150, y: 0 }, 100, Math.PI / 2), false);
});

test('un obstáculo corta la vista', () => {
  const muro = (x: number) => x > 40 && x < 60;
  assert.equal(lineaLibre({ x: 0, y: 0 }, { x: 100, y: 0 }, muro), false);
  assert.equal(lineaLibre({ x: 0, y: 0 }, { x: 30, y: 0 }, muro), true);
});

/** Casillas alcanzables desde el inicio. Los árboles cuentan como paso porque se pueden talar. */
function alcanzables(r: Region, abierto: boolean, inicio = INICIO) {
  // En el bosque el hueco está abierto en el mapa: lo tapa la horda (ver horda.test.ts).
  const horda = (x: number, y: number) => r.paso.tipo === 'sirena' && x === BARRERA_X && (y === CAMINO_Y || y === CAMINO_Y + 1);
  const barrera = (x: number, y: number) =>
    r.suelo[y][x] === 'puente_roto' || r.objetos[y][x] === 'porton' || horda(x, y) || esCruce(r, x, y);
  const arbol = (x: number, y: number) => r.objetos[y][x] === 'arbol' || r.objetos[y][x] === 'pino';
  const vistos = new Set([`${inicio.x},${inicio.y}`]);
  const cola = [[inicio.x, inicio.y]];
  while (cola.length) {
    const [x, y] = cola.shift()!;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= r.ancho || ny >= r.alto || vistos.has(`${nx},${ny}`)) continue;
      const libre = barrera(nx, ny) ? abierto : arbol(nx, ny) || !esSolido(r, nx, ny);
      if (!libre) continue;
      vistos.add(`${nx},${ny}`);
      cola.push([nx, ny]);
    }
  }
  return [...vistos].map((c) => c.split(',').map(Number));
}

for (const crear of REGIONES) {
  const r = crear();

  test(`${r.nombre}: se llega a la puerta de todos los edificios`, () => {
    const zona = new Set(alcanzables(r, true).map(([x, y]) => `${x},${y}`));
    for (const g of r.grandes) {
      if (!esEdificio(g.tipo)) continue;
      assert.ok(zona.has(`${puerta(g).x},${puerta(g).y}`), `${g.tipo} en ${g.x},${g.y}`);
    }
  });

  test(`${r.nombre}: la salida se alcanza solo tras abrir el paso`, () => {
    const llega = (abierto: boolean) => alcanzables(r, abierto).some(([x]) => x >= r.metaX);
    assert.equal(llega(false), false);
    assert.equal(llega(true), true);
  });

  test(`${r.nombre}: hay recursos para abrir el paso`, () => {
    const zona = alcanzables(r, false);
    if (r.paso.tipo === 'puente') {
      const arboles = zona.filter(([x, y]) => r.objetos[y][x] === 'arbol' || r.objetos[y][x] === 'pino');
      assert.ok(arboles.length * MADERA_POR_ARBOL >= r.paso.madera);
    }
    if (r.paso.tipo === 'porton') {
      const cerca = new Set(zona.map(([x, y]) => `${x},${y}`));
      const piezas = [...r.cajasConPieza].filter((c) => {
        const [x, y] = c.split(',').map(Number);
        return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => cerca.has(`${x + dx},${y + dy}`));
      });
      const dentro = r.grandes.filter((g) => g.conPieza && cerca.has(`${puerta(g).x},${puerta(g).y}`));
      assert.ok(piezas.length + dentro.length >= r.paso.piezas);
    }
  });
}

for (const tipo of Object.keys(PLANOS) as TipoEdificio[]) {
  for (let v = 0; v < variantesDe(tipo); v++) test(`interior ${tipo} ${v}: bien formado y todo se alcanza`, () => {
    const r = crearInterior(tipo, true, v);
    assert.ok(planoDe(tipo, v).every((fila) => fila.length === r.ancho));
    const salida = salidaDe(r);
    assert.ok(salida.x > 0);
    assert.equal(r.objetos[salida.y - 1][salida.x], null, 'la entrada está ocupada');
    const zona = new Set(alcanzables(r, false, { x: salida.x, y: salida.y - 1 }).map(([x, y]) => `${x},${y}`));
    const alLado = (x: number, y: number) =>
      [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => zona.has(`${x + dx},${y + dy}`));

    let armarios = 0;
    r.objetos.forEach((fila, y) =>
      fila.forEach((o, x) => {
        if (o === 'armario') armarios++;
        if (o === 'armario' || o === 'caja') assert.ok(alLado(x, y), `${o} en ${x},${y}`);
      }),
    );
    assert.ok(armarios > 0);
    assert.equal(r.cajasConPieza.size, 1);
    r.objetos.forEach((fila, y) =>
      fila.forEach((o, x) => {
        if (o === null) assert.ok(zona.has(`${x},${y}`), `suelo aislado en ${x},${y}`);
        if (o === 'mueble') assert.ok(r.aspecto.has(`${x},${y}`));
      }),
    );
    for (const d of r.durmientes) {
      assert.ok(zona.has(`${d.x},${d.y}`));
      assert.ok(Math.hypot(d.x - salida.x, d.y - salida.y) >= 4, 'zombie pegado a la puerta');
    }
  });

  test(`interior ${tipo}: las variantes son todas distintas`, () => {
    const planos = Array.from({ length: variantesDe(tipo) }, (_, v) => planoDe(tipo, v).join('\n'));
    assert.equal(new Set(planos).size, planos.length);
  });
}
