import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DESENLACES, DIA_PRIMER_BARCO, ESCENAS, escenasAlEmbarcar, finalAlEmbarcar } from './finales.ts';
import { BARRERA_X, CAMINO_Y, INICIO, REGIONES, TORRE, esSolido, puerta, type Region } from './map.ts';
import * as R from './rules.ts';
import { pista } from './radio.ts';
import { nuevoAvance, objetivosDe } from './objetivos.ts';

test('hay ocho finales y cuatro escenas, sin repetirse', () => {
  assert.equal(new Set(DESENLACES.map((d) => d.id)).size, 8);
  assert.equal(new Set(ESCENAS.map((d) => d.id)).size, 4);
  assert.equal(new Set([...DESENLACES, ...ESCENAS].map((d) => d.titulo)).size, 12);
});

test('al embarcar sale un solo final, decidido por los mordiscos y por Elías', () => {
  assert.equal(finalAlEmbarcar({ vida: 3, salvado: true }), 'pasaje');
  assert.equal(finalAlEmbarcar({ vida: 2, salvado: false }), 'quedado');
  assert.equal(finalAlEmbarcar({ vida: 1, salvado: true }), 'dentro');
  assert.equal(finalAlEmbarcar({ vida: 1, salvado: false }), 'dentro');
});

test('lo recogido suma escenas, no cambia el final', () => {
  assert.deepEqual(escenasAlEmbarcar({ dia: 6, secretos: [] }), []);
  assert.deepEqual(escenasAlEmbarcar({ dia: DIA_PRIMER_BARCO, secretos: ['oso'] }), ['oso', 'primero']);
  const todo = ['botella', 'oso', 'gnomo1', 'gnomo2', 'gnomo3', 'gnomo4', 'gnomo5'];
  assert.deepEqual(escenasAlEmbarcar({ dia: 3, secretos: todo }), ['nora', 'oso', 'gnomo', 'primero']);
});

test('hay pista para cada objetivo obligatorio', () => {
  for (let region = 0; region < REGIONES.length; region++) {
    const lista = objetivosDe(region, nuevoAvance(), 0);
    for (const o of lista.filter((x) => !x.extra)) {
      const texto = pista(region, [o]);
      assert.ok(!texto.endsWith(o.texto), `${region}:${o.id} sin pista propia`);
    }
  }
});

// ---------- ¿Da tiempo? ----------

type P = [number, number];

function distancias(r: Region, de: P) {
  const d = new Map<string, number>([[`${de}`, 0]]);
  const cola: P[] = [de];
  for (let i = 0; i < cola.length; i++) {
    const [x, y] = cola[i];
    for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as P[]) {
      if (a < 0 || b < 0 || a >= r.ancho || b >= r.alto || d.has(`${a},${b}`) || esSolido(r, a, b)) continue;
      d.set(`${a},${b}`, d.get(`${x},${y}`)! + 1);
      cola.push([a, b]);
    }
  }
  return d;
}

const ordenes = <T>(l: T[]): T[][] =>
  l.length < 2 ? [l] : l.flatMap((e, i) => ordenes([...l.slice(0, i), ...l.slice(i + 1)]).map((o) => [e, ...o]));

/** Casillas del camino más corto pasando por lo imprescindible, sin contar interiores. */
function recorrido(r: Region, indice: number) {
  const antes: P = [BARRERA_X - 1, CAMINO_Y];
  const puertas = (tipo: string) =>
    r.grandes.filter((g) => g.tipo === tipo && g.conPieza).map((g): P => [puerta(g).x, puerta(g).y]);
  const paradas: P[] =
    indice === 1 ? [...puertas('cabana'), [TORRE.x, TORRE.y + 1]]
      : indice === 2 ? [[45, 18], ...puertas('hospital'), ...puertas('gasolinera')]
        : indice === 3 ? r.grandes.filter((g) => g.conPieza || g.elias).map((g): P => [puerta(g).x, puerta(g).y])
        : indice === 4 ? [...puertas('bodega'), [29, 25]]
          : [[20, 19], [30, 19], [40, 19]]; // árboles junto al camino
  const desde = new Map<string, Map<string, number>>();
  const d = (a: P, b: P) => {
    if (!desde.has(`${a}`)) desde.set(`${a}`, distancias(r, a));
    return desde.get(`${a}`)!.get(`${b}`) ?? Infinity;
  };
  const corto = Math.min(
    ...ordenes(paradas).map((orden) => {
      let aqui: P = [INICIO.x, INICIO.y];
      return [...orden, antes].reduce((suma, p) => {
        const paso = d(aqui, p);
        aqui = p;
        return suma + paso;
      }, 0);
    }),
  );
  return corto + r.metaX - antes[0];
}

test('da tiempo de sobra a llegar, y a coger el primer barco cumpliendo los extras', () => {
  const casillas = REGIONES.reduce((s, crear, i) => s + recorrido(crear(), i), 0);
  // Ocho horas de talar, registrar y andar por dentro de edificios.
  const andando = casillas * R.MINUTOS_POR_CASILLA + 8 * 60;
  const llegada = (viaje: number) => R.reloj(R.HORA_INICIO * 60 + andando + 4 * viaje).dia;
  assert.ok(llegada(R.MINUTOS_VIAJE) <= R.DIAS_LIMITE - 1, 'sin extras no queda ni un día de margen');
  assert.ok(llegada(R.MINUTOS_VIAJE - 6 * 60) <= DIA_PRIMER_BARCO);
});
