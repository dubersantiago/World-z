// Sintetiza todos los sonidos del juego como WAV en public/sounds.
// Uso: npm run sonidos
// Atención: sobrescribe los WAV. Si cambias alguno por una grabación, no vuelvas a ejecutarlo.
import { writeFileSync, mkdirSync } from 'node:fs';

const SALIDA = new URL('../public/sounds/', import.meta.url);
const HZ = 22050;
const TAU = Math.PI * 2;

let semilla = 5;
const ruido = () => {
  semilla = (semilla * 1664525 + 1013904223) % 4294967296;
  return (semilla / 4294967296) * 2 - 1;
};

/** `f(t)` devuelve la muestra en el segundo `t`. */
function onda(segundos, f) {
  return Float32Array.from({ length: Math.round(segundos * HZ) }, (_, i) => f(i / HZ));
}

function grave(s, corte) {
  const a = 1 - Math.exp((-TAU * corte) / HZ);
  let y = 0;
  return s.map((x) => (y += a * (x - y)));
}
const agudo = (s, corte) => {
  const bajos = grave(s, corte);
  return s.map((x, i) => x - bajos[i]);
};

/** Sube en `ataque` segundos y luego se apaga. */
const golpe = (t, ataque, caida) => Math.min(1, t / ataque) * Math.exp(-t / caida);

/** Seno cuya frecuencia puede variar con el tiempo. */
function tono(segundos, frecuencia, volumen = () => 1, forma = Math.sin) {
  let fase = 0;
  return onda(segundos, (t) => {
    fase += (TAU * frecuencia(t)) / HZ;
    return forma(fase) * volumen(t);
  });
}
const sierra = (fase) => ((fase / TAU) % 1) * 2 - 1;
const cuadrada = (fase) => (Math.sin(fase) > 0 ? 1 : -1);

/** Suma capas colocadas en distintos momentos: [segundo, muestras, volumen]. */
function mezclar(...capas) {
  const largo = Math.max(...capas.map(([t, s]) => Math.round(t * HZ) + s.length));
  const salida = new Float32Array(largo);
  for (const [t, s, v = 1] of capas) {
    const desde = Math.round(t * HZ);
    for (let i = 0; i < s.length; i++) salida[desde + i] += s[i] * v;
  }
  return salida;
}

const hechos = [];
function guardar(nombre, muestras, pico = 0.8) {
  const max = muestras.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-6);
  const datos = Buffer.alloc(44 + muestras.length * 2);
  datos.write('RIFF', 0);
  datos.writeUInt32LE(36 + muestras.length * 2, 4);
  datos.write('WAVEfmt ', 8);
  datos.writeUInt32LE(16, 16);
  datos.writeUInt16LE(1, 20);
  datos.writeUInt16LE(1, 22);
  datos.writeUInt32LE(HZ, 24);
  datos.writeUInt32LE(HZ * 2, 28);
  datos.writeUInt16LE(2, 32);
  datos.writeUInt16LE(16, 34);
  datos.write('data', 36);
  datos.writeUInt32LE(muestras.length * 2, 40);
  muestras.forEach((x, i) => datos.writeInt16LE(Math.round((x / max) * pico * 32767), 44 + i * 2));
  writeFileSync(new URL(`${nombre}.wav`, SALIDA), datos);
  hechos.push(nombre);
}

/** Funde el final sobre el principio para que el bucle no haga clic. */
function bucle(nombre, muestras, pico) {
  const n = HZ / 2;
  const salida = muestras.slice(0, muestras.length - n);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    salida[i] = salida[i] * k + muestras[salida.length + i] * (1 - k);
  }
  guardar(nombre, salida, pico);
}

const crujido = (segundos, corteBajo, corteAlto, caida) =>
  agudo(grave(onda(segundos, (t) => ruido() * golpe(t, 0.004, caida)), corteAlto), corteBajo);

mkdirSync(SALIDA, { recursive: true });

// ---------- Pasos ----------
guardar('paso_pasto', crujido(0.12, 900, 4000, 0.035), 0.5);
guardar('paso_tierra', crujido(0.1, 200, 1600, 0.025), 0.6);
guardar('paso_duro', mezclar([0, crujido(0.07, 1500, 6000, 0.012)], [0, tono(0.07, () => 160, (t) => golpe(t, 0.002, 0.018)), 0.5]), 0.55);
guardar('paso_madera', mezclar([0, tono(0.1, (t) => 140 - t * 300, (t) => golpe(t, 0.003, 0.028))], [0, crujido(0.06, 600, 2500, 0.01), 0.5]), 0.6);
guardar('paso_barro', mezclar([0, crujido(0.18, 80, 700, 0.05)], [0.03, tono(0.1, (t) => 90 + t * 900, (t) => golpe(t, 0.01, 0.03)), 0.25]), 0.65);

// ---------- Acciones ----------
guardar('hacha', mezclar(
  [0, crujido(0.14, 700, 5000, 0.02)],
  [0, tono(0.22, (t) => 190 - t * 420, (t) => golpe(t, 0.002, 0.05)), 0.9],
));
guardar('arbol_cae', mezclar(
  ...Array.from({ length: 14 }, (_, i) => [i * 0.045 + (ruido() + 1) * 0.012, crujido(0.09, 500, 3500, 0.015), 0.3 + i * 0.03]),
  [0.62, crujido(0.6, 40, 500, 0.16), 1.6],
  [0.62, tono(0.5, (t) => 75 - t * 60, (t) => golpe(t, 0.005, 0.13))],
));
guardar('caja', mezclar(
  [0, tono(0.25, (t) => 220 + Math.sin(t * 90) * 40 + t * 500, (t) => golpe(t, 0.02, 0.09), sierra), 0.25],
  [0.2, crujido(0.12, 300, 2500, 0.025)],
), 0.6);
guardar('comer', mezclar(...[0, 0.13, 0.27].map((t) => [t, crujido(0.09, 500, 2800, 0.022)])), 0.55);
guardar('pieza', mezclar(...[523, 659, 784, 1047].map((f, i) => [i * 0.09, tono(0.4, () => f, (t) => golpe(t, 0.005, 0.12))])), 0.6);
guardar('martillo', mezclar(...[0, 0.24, 0.48, 0.66].flatMap((t) => [
  [t, crujido(0.08, 900, 5000, 0.012)],
  [t, tono(0.12, () => 320, (x) => golpe(x, 0.002, 0.025)), 0.8],
])));
guardar('porton', mezclar(
  [0, agudo(tono(0.9, (t) => 70 + Math.sin(t * 23) * 12, (t) => Math.min(1, t / 0.1) * Math.max(0, 1 - t / 0.9), sierra), 300)],
  ...[0.1, 0.35, 0.82].map((t) => [t, tono(0.25, () => 610, (x) => golpe(x, 0.002, 0.07), cuadrada), 0.18]),
), 0.6);
guardar('puerta', mezclar(
  [0, tono(0.28, (t) => 300 - t * 350 + Math.sin(t * 130) * 25, (t) => golpe(t, 0.03, 0.09), sierra), 0.2],
  [0.24, crujido(0.14, 60, 900, 0.03)],
), 0.6);
guardar('armario', mezclar(
  [0, tono(0.2, (t) => 420 + t * 500 + Math.sin(t * 160) * 30, (t) => golpe(t, 0.03, 0.07), sierra), 0.18],
  [0.18, crujido(0.1, 100, 1200, 0.02)],
), 0.55);
guardar('descanso', mezclar(...[392, 330, 262].map((f, i) => [i * 0.3, tono(0.9, () => f, (t) => golpe(t, 0.06, 0.3))])), 0.5);

// ---------- Zombies ----------
/** Voz ronca: una sierra temblorosa filtrada, con aire. */
function gemido(segundos, desde, hasta, temblor) {
  const sobre = (t) => Math.sin((Math.PI * Math.min(t, segundos)) / segundos) ** 0.7;
  const voz = tono(segundos, (t) => desde + ((hasta - desde) * t) / segundos + Math.sin(t * temblor) * desde * 0.07, sobre, sierra);
  const aire = onda(segundos, (t) => ruido() * sobre(t) * (0.6 + 0.4 * Math.sin(t * temblor * 2)));
  return mezclar([0, grave(grave(voz, 700), 1100)], [0, agudo(grave(aire, 1400), 300), 0.25]);
}
guardar('gemido1', gemido(1.1, 95, 72, 31), 0.7);
guardar('gemido2', gemido(0.8, 130, 90, 47), 0.7);
guardar('gemido3', gemido(1.4, 70, 105, 23), 0.7);
guardar('mordida', mezclar([0, gemido(0.4, 210, 130, 90)], [0.05, crujido(0.2, 300, 3000, 0.04), 1.4]), 0.85);
guardar('sospecha', mezclar([0, tono(0.14, () => 370, (t) => golpe(t, 0.01, 0.06))], [0.1, tono(0.22, () => 494, (t) => golpe(t, 0.01, 0.09))]), 0.4);
guardar('alerta', mezclar(
  [0, tono(0.45, () => 440, (t) => golpe(t, 0.004, 0.14), cuadrada), 0.4],
  [0, tono(0.45, () => 466, (t) => golpe(t, 0.004, 0.14), cuadrada), 0.4],
  [0, crujido(0.2, 1000, 6000, 0.05), 0.6],
), 0.55);
const latido = (t) => tono(0.18, (x) => 66 - x * 120, (x) => golpe(x, 0.006, 0.045));
guardar('latido', mezclar([0, latido()], [0.19, latido(), 0.7], [0.72, new Float32Array(1)]), 0.85);

// ---------- Finales ----------
guardar('victoria', mezclar(...[[523, 0], [659, 0.16], [784, 0.32], [1047, 0.5], [784, 0.74], [1047, 0.9]].map(
  ([f, t]) => [t, tono(0.55, () => f, (x) => golpe(x, 0.01, 0.2))],
)), 0.65);
guardar('derrota', mezclar(...[220, 207, 175, 110].map((f, i) => [i * 0.32, grave(tono(0.8, () => f, (t) => golpe(t, 0.03, 0.3), sierra), 900)])), 0.65);
guardar('bomba', mezclar(
  [0, tono(1.1, (t) => 1500 - t * 1000, (t) => t / 1.1), 0.25],
  [1.1, crujido(2.6, 20, 700, 0.6), 2],
  [1.1, tono(1.6, (t) => 55 - t * 20, (t) => golpe(t, 0.005, 0.5))],
), 0.95);
guardar('sirena', tono(4, (t) => 520 + 230 * Math.sin((TAU * t) / 2 - Math.PI / 2), (t) => Math.min(1, t * 3, (4 - t) * 2), sierra).map((x) => x * 0.5), 0.4);

// ---------- Ambientes en bucle ----------
const viento = (segundos, corte, fuerza) =>
  grave(onda(segundos, (t) => ruido() * (0.6 + 0.4 * Math.sin((TAU * t) / 6))), corte).map((x) => x * fuerza);

const pajaros = [1.1, 1.3, 4.0, 7.2, 7.35, 7.5, 10.4].map((t, i) => [
  t, tono(0.11, (x) => 2400 + (i % 3) * 500 + Math.sin(x * 120) * 350 + x * 2000, (x) => golpe(x, 0.015, 0.04)), 0.12,
]);
bucle('ambiente_dia', mezclar([0, viento(12.5, 500, 1)], ...pajaros), 0.45);

const grillos = tono(12.5, () => 4200, (t) => (Math.sin(TAU * 14 * t) > 0.3 && t % 1.1 < 0.55 ? 0.07 : 0));
const buho = [3.0, 3.45, 9.1].map((t) => [t, tono(0.4, () => 340, (x) => golpe(x, 0.08, 0.14)), 0.2]);
bucle('ambiente_noche', mezclar([0, viento(12.5, 250, 1)], [0, grillos], ...buho), 0.45);

const crujidos = [2.2, 5.7, 9.3].map((t) => [t, tono(0.5, (x) => 130 + Math.sin(x * 60) * 30, (x) => golpe(x, 0.1, 0.15), sierra), 0.04]);
bucle('ambiente_interior', mezclar([0, viento(12.5, 140, 1)], ...crujidos), 0.3);

const olas = grave(onda(12.5, (t) => ruido() * (0.25 + 0.75 * Math.max(0, Math.sin((TAU * t) / 4)) ** 2)), 800);
const gaviotas = [2.4, 2.8, 8.6].map((t) => [t, tono(0.3, (x) => 1500 - x * 1400, (x) => golpe(x, 0.04, 0.1), sierra), 0.05]);
bucle('ambiente_mar', mezclar([0, olas], ...gaviotas), 0.5);

const ranas = [0.8, 1.1, 3.6, 5.9, 6.15, 8.4, 11.0].map((t, i) => [
  t, tono(0.22, () => 180 + (i % 3) * 60, (x) => golpe(x, 0.02, 0.08) * (Math.sin(TAU * 35 * x) > 0 ? 1 : 0.1), cuadrada), 0.07,
]);
bucle('ambiente_cienaga', mezclar([0, viento(12.5, 300, 1)], ...ranas), 0.45);

// Aviso de emergencia: dos tonos sobre estática.
const pitido = tono(0.32, () => 853, (t) => Math.min(1, t / 0.01) * Math.min(1, (0.32 - t) / 0.02));
const estatica = agudo(onda(1.5, (t) => ruido() * golpe(t, 0.02, 0.8)), 1800);
guardar('emision', mezclar([0, estatica, 0.25], [0.2, pitido, 0.35], [0.62, pitido, 0.35], [1.04, pitido, 0.35]), 0.6);

// Campanillas al encontrar un objeto perdido.
guardar('secreto', mezclar(...[1047, 1319, 1568, 2093].map((f, i) => [i * 0.09, tono(0.5, () => f, (t) => golpe(t, 0.005, 0.14)), 0.3])), 0.6);

// Chasquido de radio antes de que hable Nora.
const chisporroteo = agudo(onda(0.45, (t) => ruido() * golpe(t, 0.01, 0.14)), 1400);
guardar('radio', mezclar([0, chisporroteo, 0.35], [0.05, tono(0.08, () => 1200, (t) => golpe(t, 0.005, 0.03)), 0.3]), 0.5);

// La voz de Nora: sílabas sin palabras, estrechadas como por una radio.
function resonar(s, frecuencia, q) {
  const w = (TAU * frecuencia) / HZ;
  const alfa = Math.sin(w) / (2 * q);
  const [a0, a1, a2] = [1 + alfa, -2 * Math.cos(w), 1 - alfa];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return s.map((x) => {
    const y = (alfa * x - alfa * x2 - a1 * y1 - a2 * y2) / a0;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    return y;
  });
}

const VOCALES = [[800, 1400], [500, 1900], [350, 2200], [600, 1000], [400, 900]];
function murmullo(segundos) {
  const capas = [];
  for (let t = 0.18, i = 0; t < segundos - 0.25; i++) {
    const dura = 0.09 + (ruido() + 1) * 0.04;
    const [f1, f2] = VOCALES[Math.floor((ruido() + 1) * 2.5) % VOCALES.length];
    const base = 215 + ruido() * 35;
    const cuerda = tono(dura, (x) => base * (1 + 0.06 * Math.sin(x * 20)), (x) => Math.min(1, x / 0.015) * Math.min(1, (dura - x) / 0.03), sierra);
    capas.push([t, resonar(cuerda, f1, 6)], [t, resonar(cuerda, f2, 9), 0.6]);
    t += dura + (i % 4 === 3 ? 0.16 : 0.02); // pausas entre "palabras"
  }
  const voz = agudo(grave(mezclar(...capas), 3200), 350);
  const tope = voz.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-6);
  const fritura = agudo(onda(segundos, () => ruido()), 2000);
  // Saturada, con estática y algún corte.
  return onda(segundos, (t) => {
    const i = Math.round(t * HZ);
    const corte = Math.sin(t * 9.7) * Math.sin(t * 4.3) > 0.82 ? 0.15 : 1;
    const habla = Math.tanh((2.5 * (voz[i] ?? 0)) / tope) * corte;
    return habla + fritura[i] * 0.05 * Math.min(1, t / 0.05) * Math.min(1, (segundos - t) / 0.15);
  });
}
[2.2, 2.6, 3].forEach((segundos, i) => guardar(`voz${i + 1}`, murmullo(segundos), 0.6));

// El quejido de Elías y el motor de su barca.
guardar('quejido', tono(0.6, (t) => 190 - t * 90 + Math.sin(t * 40) * 6, (t) => golpe(t, 0.06, 0.25), sierra), 0.35);
const petardeo = onda(2.2, (t) => (Math.sin(TAU * (14 + t * 6) * t) > 0.3 ? 1 : 0.15) * Math.min(1, t / 0.2) * Math.min(1, (2.2 - t) / 0.6));
guardar('motor', grave(onda(2.2, (t) => (ruido() * 0.5 + Math.sin(TAU * 70 * t)) * petardeo[Math.round(t * HZ)]), 500), 0.6);

writeFileSync(
  new URL('../src/sonidos.ts', import.meta.url),
  `// Generado por tools/sonidos.mjs. No editar.\nexport const SONIDOS = [\n${hechos.map((n) => `  '${n}',\n`).join('')}] as const;\n\nexport type Sonido = (typeof SONIDOS)[number];\n`,
);
console.log(`${hechos.length} sonidos en public/sounds`);
