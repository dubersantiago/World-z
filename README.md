# World-Z

RPG de supervivencia y sigilo. Hay que cruzar un país infectado hasta los puertos
con balizas antes de que bombardeen la región. No se mata zombies: se huye, se
esconde y se avanza en silencio.

## Ejecutar

    npm install
    npm run dev     # abre http://localhost:5173
    npm test
    npm run build

## Controles

- WASD o flechas: moverse
- Shift: correr (hace ruido y cansa más)
- C: activar o desactivar el sigilo (no hace ruido)
- E: entrar a un edificio, esconderse en un armario, talar, revisar cajas, reparar puentes, abrir portones, hablar, subir a la barca
- R: descansar 8 horas
- M: activar o quitar el sonido
- N: pedir una pista por la radio
- Q: mapa grande
- Esc o H: pausa y ayuda
- Enter: aceptar en los menús

## Reglas

- El tiempo avanza al caminar, talar, buscar, descansar y viajar (12 horas entre regiones).
- Límite: 6 días.
- Arbustos, maizales y juncos ocultan si no corres.
- Las cajas dan comida (energía) o piezas.
- Al cambiar de región se recupera 1 de vida. Las piezas no se conservan.

## Zombies y sigilo

- La detección no es instantánea: primero sale `?` con una barra; al llenarse sale `!` y te persiguen.
- Cuanto más cerca, antes te descubren. En sigilo tardas el doble; corriendo, mucho menos.
- El cono es lo que ven: muros, árboles y rocas lo cortan.
- El anillo blanco muestra hasta dónde se oye tu ruido. En sigilo no hay anillo.
- Si te pierden, van al último sitio donde te vieron, buscan y se rinden.
- Tras morderte quedan aturdidos 1,5 segundos.
- La lógica está en `src/ai.ts` y los rodeos en `src/path.ts`.

## Edificios

- Se entra con E frente a la puerta y se sale pisando la alfombra roja.
- Dentro hay cajas, muebles, armarios y a veces zombies. Fuera, el mundo queda en pausa.
- Un zombie que te persigue y te ve entrar te sigue (dos como máximo) y se queda en el edificio.
- En el armario no te ven, salvo que te hayan visto meterte.
- Solo se puede descansar dentro si no hay zombies.
- Ciudad: hay una pieza en el hospital y otra en la gasolinera. Puerto: una en cada bodega.
- Cada tipo tiene muebles y adornos propios; se configuran en `ESTILOS`, en `src/interiors.ts`.
- Los edificios del mismo tipo tienen planos distintos (hasta 6, contando reflejos); se editan en `src/interiors.ts`.

## Guardado

La partida se guarda sola en el navegador (`localStorage`) cada 2 segundos, al pausar y al cerrar
la pestaña. Se borra al terminar o al empezar de nuevo. Se conservan el mapa de la región, tu
posición y los zombies; desde dentro de un edificio, reapareces en su puerta.

## Comienzo

Empiezas en cuarentena en tu casa. Hay que ver las noticias, coger el hacha y la radio, y salir.
Se puede saltar. Los textos están en `src/prologo.ts`.

## Radio

Nora habla al llegar a cada región y la primera vez que pasa algo (te ven, te muerden, anochece...).
Con N da una pista del objetivo que falte. Todo en `src/radio.ts`.
Su voz es un murmullo sintetizado (`voz1` a `voz3`), sin palabras.

## Finales

Cada partida tiene **un solo final** (ocho en total) y, si subes al barco, puede sumar **escenas extra**
(cuatro) según lo recogido. Se definen en `src/finales.ts`.

La galería no se ve al principio: hay que encontrar **el cuaderno del farero**, en el faro del puerto
(pasado el portón, antes de las balizas). Desde entonces queda en la portada y en la pausa, con los
finales, las escenas y los objetos de todas las partidas.
El final al embarcar depende de tus mordiscos y de si salvaste a Elías. Si te atrapan, en la
siguiente partida tu personaje anda como zombie por la región donde cayó.

## Objetos perdidos

Hay 10 escondidos (un recuerdo y un gnomo por región), algunos dentro de edificios.
La colección se ve en el cuaderno del farero. Se editan en `src/secretos.ts` y se colocan en `src/map.ts`.

## Objetivos

- Meta general: llegar a las balizas antes del bombardeo.
- Cada región tiene objetivos obligatorios y uno extra (★): recupera la vida y acorta 6 horas el viaje.
- En la ciénaga Elías espera herido en un palafito. Curarlo (2 medicinas en otros dos) es opcional:
  camina despacio, sus quejidos atraen y dos mordiscos lo dejan atrás. Basta su llave para cruzar.
- En el bosque una horda tapa el paso: hay que buscar 2 pilas en las cabañas, encender la sirena
  de la torre y cruzar mientras están lejos. La sirena tapa tu ruido, pero te siguen viendo.
- Se definen en `src/objetivos.ts`.

## Regiones

| # | Región | Para salir |
|---|--------|------------|
| 1 | Valle Sereno | Reparar el puente (12 de madera) |
| 2 | Bosque de Umbría | Encender la sirena y esquivar la horda (2 pilas) |
| 3 | Ciudad Ferrán | 3 piezas para el portón |
| 4 | La Ciénaga | La barca de Elías; salvarlo (2 medicinas) es opcional; el barro frena |
| 5 | Puerto Aurora | 3 piezas y llegar a las balizas |

## Estructura

- `src/rules.ts`: reglas y números de balance.
- `src/map.ts`: las cinco regiones.
- `src/game.ts`: escena de Phaser.
- `src/horda.ts` y `src/elias.ts`: la horda del bosque y el barquero de la ciénaga.
- `src/ui.ts` y `src/ui.css`: menús, marcador y minimapa.
- `tools/sprites.mjs`: dibuja el pixel art en `public/sprites`.
- `src/imagenes.ts`: lista de imágenes, generada por `npm run sprites`.

## Sprites

`npm run sprites` regenera los PNG y **sobrescribe** los que hayas editado a mano.

## Sonidos

`npm run sonidos` sintetiza los WAV de `public/sounds` y **sobrescribe** los que hayas
cambiado por grabaciones propias. La lista queda en `src/sonidos.ts`.
