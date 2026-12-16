# La vida del estudio: lo poco que se mueve solo

Fabri pidió el 2026-12-11 llegar al nivel de basement y nombró "el movimiento
simple y lindo que tienen". El relevamiento midió que en basement cambia entre
el 0,10% y el 0,34% de los píxeles de un cuadro al otro: **poco movimiento, y
bien elegido**. Esta spec dice qué se mueve solo en el estudio, cuánto, cómo se
mide y con qué perillas.

**Decidido el 2026-12-14** (frente 5 del plan, "vida"): autos en el puente y en
las avenidas, ventanas de la ciudad que se apagan, la tele del living con un
canal prendido, las demás pantallas a ritmo de persona y un tope al paso de
tiempo. Todo en código, sin tocar Blender. `?vida=no` devuelve lo de antes.

---

## Qué se mueve

### La ciudad del vidrio (`lluvia.ts`)

El panorama es una foto: `ciudad.py` lo renderiza una vez. Lo que se mueve se
dibuja encima, en el mismo shader del vidrio, con la geometría de la ciudad de
`ciudad.py` y no a ojo. **Si cambia la ciudad, cambian los números de acá.**

**Autos.** Seis carriles, dos por calle:

| calle | de dónde sale | velocidad | cada cuánto | se ve en |
|---|---|---|---|---|
| el puente | `PUENTE` de `ciudad.py`, tablero a `RIO + 35` | 10–11 m/s | 95–110 m, 55–60% ocupado | servicios, equipo |
| la avenida y = 17 | borde del baldío de atrás, hacia −x | 8–9 m/s | 80–90 m, 40% | los costados |
| la avenida x = 17 | borde del baldío de atrás, hacia −y | 8,5–9 m/s | 85–95 m, 40% | los costados |

Las avenidas son las dos que bordean el baldío de atrás nuestro: del lado de la
cámara no hay edificios, así que se ven enteras. Las calles de entre medio no:
desde 27 m de alto, una casa de 7 a 16 m tapa la calle de atrás, y un auto
pintado ahí se vería a través de ella. Se maneja por la derecha: las colas rojas
se alejan, los faros vienen.

Cada auto son dos luces a 0,75 m del eje. Se ensanchan hasta un texel del
panorama (no se afinan a nada de lejos) y con lo empañado del vidrio, con la
misma luz repartida: empañado, el pico baja. Cada fragmento suma el auto más
cerca y sus dos vecinos: de lejos y empañados los halos se pisan, y con uno solo
se cortaban en seco. Entran y salen en los últimos 40 m de cada punta, no se
dibujan más abajo de la franja del panorama (`LAT`) y la intensidad baja con la
distancia, entre 0,35 y 1.

**Ventanas.** Dieciocho ventanas prendidas de verdad del panorama, elegidas por
`scripts/ventanas-ciudad.mjs`, que escribe `ventanasCiudad.ts`: busca manchas
cálidas, chicas y rodeadas de oscuro en la textura del tamaño con que viaja (2048
× 512) y se queda con la mejor de cada franja, repartidas a lo ancho de lo que
dan los ventanales. No son cuadrados puestos encima: el vidrio oscurece ese
rectángulo del panorama.

- Cada una tiene su ciclo, de 55 a 140 s. Las pares viven prendidas y se apagan
  un rato (25 a 55% del ciclo); las impares, al revés.
- Apagar es instantáneo. La mitad prende como un tubo: dos parpadeos en 0,3 s.
- Apagada deja el 12% de su luz, y empañada se saca en proporción al
  desenfoque: si no, quedaba el halo de una ventana que ya no está.

Con 18 ventanas sale un cambio cada 3 s en toda la ciudad; en una vista, uno
cada diez o veinte segundos.

### La tele del living (`tele.ts`)

Antes, un Pong. Ahora un canal: un partido (con la cámara de la transmisión que
sigue la pelota), el noticiero con su zócalo y el cintillo que corre, un ocaso
en el mar con un velero y un documental de cerros con niebla. Siete planos de 7
a 12 s, en un ciclo de 66 s, con corte seco entre uno y otro. Encima, el tubo:
líneas cada 3 px, viñeta y un brillo que respira un 3%.

Cada escena tiene su color (`TINTE`) y `luzTele` lo lleva, con la fuerza del
cuadro. **Todavía no tiñe nada:** la luz que podría usarlo es la de la tele en
`LucesDePuesto`, en `Cuarto.tsx`, que alumbra a quien está en el sillón. Es un
renglón por cuadro, pendiente.

### Las otras pantallas (`pantallasVivas.ts`)

A ritmo de persona:

| pantalla | antes | ahora |
|---|---|---|
| el código que se escribe | 60 px/s parejo, hasta ×7,7 con el mouse | de a ratos, 34 px/s de pico, hasta ×2,5 |
| la tapa del disco | cambiaba de color, 12°/s | una por pantalla, fija |
| el ecualizador | 3 a 12 rad/s, salta 22 px con el mouse | a la mitad de ritmo, 8 px |
| el modelo 3D | 0,8 rad/s | 0,3 rad/s, como un visor |
| la terminal | un renglón cada 1,5 s | cada 2,4 s |

El cursor sigue titilando a 1 Hz, como el de un editor.

### El tope del paso de tiempo (`vida.ts`)

Al volver a la pestaña, three entrega de una todo el tiempo que estuvo afuera.
Sin tope, la lluvia, los autos y las pantallas saltaban a donde estarían.
**Ningún paso cuenta más de 0,1 s**: lo que sobra se pierde y todo sigue de
donde estaba. La lluvia recibe el reloj de three por `lluvia.tiempo.value` —así
lo escribe `Cuarto.tsx`— y devuelve el topeado; las pantallas topean su `dt`.
Con `?vida=no` no hay tope.

---

## Cuánto se mueve

Medido el 2026-12-14 con `ver-imagen.mjs --tira 10 --mascara --variantes
omision,sinvida:vida=no` y `medir-imagen.mjs --movimiento --margen 10`, contra
`pnpm preview`, las dos en la misma corrida. Parte del cuadro que cambia de una
captura a la siguiente:

| vista | sin vidrio, `?vida=no` | sin vidrio, con vida | sin vidrio ni gente, `?vida=no` | con vida |
|---|---|---|---|---|
| inicio | 0,83% | 0,74% | 0,11% | 0,11% |
| servicios | 0,32% | 0,37% | 0,03% | 0,05% |
| equipo | 0,32% | 0,31% | 0,16% | 0,15% |

**Servicios y equipo quedan en la franja de basement (0,1 a 0,5%). Inicio no, y
no por la vida:** la gente es más del 0,6% de esa vista, con y sin vida. Fuera
del vidrio la vida sólo cambia las pantallas, y cambian lo mismo que antes: lo
que se ganó en ritmo se lo come que la tele ahora tiene imagen. Entre dos cargas
la gente no posa igual y las cifras bailan unas centésimas. Las capturas de
Playwright no salen a intervalo fijo: sirve para comparar una tira con otra.

El vidrio no entra en la cuenta: la lluvia ya lo cambia entero en cada cuadro.
Los autos y las ventanas se ven en los videos de `ver-vida.mjs`, no en esta
tabla.

**Costo:** 60 fps, 26 llamadas y 263.864 triángulos, iguales con y sin vida. Ni
una textura nueva: los autos y las ventanas son cuentas del shader del vidrio
(18 rectángulos y 6 carriles de tres autos por fragmento), y la tele se dibuja en el mismo
lienzo de 1024 × 320 de las pantallas.

---

## Cómo se mira

```bash
pnpm build && pnpm preview --port 4183
URL=http://localhost:4183/ node scripts/ver-vida.mjs --vista servicios --nombre despues
URL=http://localhost:4183/ node scripts/ver-vida.mjs --vista servicios --nombre antes --consulta vida=no
# la tele de cerca, contra pnpm run dev: lee el lienzo de las pantallas
URL=http://localhost:5173/ node scripts/ver-vida.mjs --tele --segundos 70
```

`--recorte x,y,ancho,alto` corta el video; el puente en servicios está en
`600,230,260,200`. Para ver dónde cae cada auto y cada ventana sin esperar: un
build con los autos multiplicados por diez y `apagada()` en 1, comparado contra
el normal.

---

## Perillas

| perilla | dónde | qué hace |
|---|---|---|
| `?vida=no` | URL | todo como antes, sin tope de tiempo |
| `TOPE` | `vida.ts` | el paso de tiempo más largo, 0,1 s |
| `carril(…)` | `lluvia.ts`, `autos()` | cada carril: dónde, velocidad, hueco, cuánto ocupado, color |
| `FARO`, `COLA` | `lluvia.ts` | el color y la fuerza de las luces de los autos |
| `CUANTAS` | `ventanas-ciudad.mjs` | cuántas ventanas cambian; hay que volver a correrlo |
| `apagada()` | `lluvia.ts` | el ciclo de cada ventana |
| `PLANOS`, `TINTE` | `tele.ts` | qué pasa la tele, cuánto dura cada plano y su color |
| `RITMO` | `pantallasVivas.ts` | las velocidades de las otras pantallas |

**Si se rehace la ciudad**, `ciudad.png` cambia y las ventanas elegidas ya no
caen sobre ventanas: `node scripts/ventanas-ciudad.mjs
blender/salida/cuarto/ciudad.png`. Si se mueven el puente o las calles, los
carriles de `autos()`.

---

## Lo que falta

1. **Que la tele tiña el sillón:** en `LucesDePuesto`, la luz de la tele toma
   `luzTele.color` y `luzTele.fuerza` en cada cuadro.
2. **Bajar el movimiento de la gente en inicio**, que es lo que la deja fuera de
   la franja. Es de la sesión de poses, no de esta.
3. Medir los fps en una placa más chica que la GTX 1050 Ti: el vidrio prueba 18
   ventanas y 18 autos por fragmento y cubre un tercio del cuadro.
