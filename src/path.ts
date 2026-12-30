// Búsqueda de caminos en la cuadrícula, para que los zombies rodeen obstáculos.
import { lineaLibre, type Punto } from './rules.ts';

/** Ruta más corta entre casillas (sin contar la de partida). Vacía si no hay forma de llegar. */
export function ruta(desde: Punto, hasta: Punto, libre: (x: number, y: number) => boolean, limite = 1500): Punto[] {
  const clave = (p: Punto) => `${p.x},${p.y}`;
  const previo = new Map<string, Punto | null>([[clave(desde), null]]);
  const cola = [desde];

  for (let i = 0; i < cola.length && i < limite; i++) {
    const actual = cola[i];
    if (actual.x === hasta.x && actual.y === hasta.y) {
      const camino: Punto[] = [];
      for (let p = actual; previo.get(clave(p)); p = previo.get(clave(p))!) camino.unshift(p);
      return camino;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const siguiente = { x: actual.x + dx, y: actual.y + dy };
      if (previo.has(clave(siguiente)) || !libre(siguiente.x, siguiente.y)) continue;
      previo.set(clave(siguiente), actual);
      cola.push(siguiente);
    }
  }
  return [];
}

/** ¿Cabe un cuerpo en línea recta de `a` a `b`? Comprueba sus cuatro esquinas. */
export function pasoLibre(a: Punto, b: Punto, solido: (x: number, y: number) => boolean): boolean {
  return [[-9, -7], [9, -7], [-9, 7], [9, 7]].every(([dx, dy]) =>
    lineaLibre({ x: a.x + dx, y: a.y + dy }, { x: b.x + dx, y: b.y + dy }, solido),
  );
}
