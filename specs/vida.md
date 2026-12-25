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

### Las pantallas (`pantallasVivas.ts` y `pantallas/`)

*Pedido de Fabri el 2026-12-17:* que lo que se ve en las computadoras quede
"como en basement, más lindo: un reproductor de música, código, cosas así".
Hasta ese día eran renglones de bloques de color, un cubo de alambre y un
reproductor con los colores de otro.

*Y el 2026-12-18:* "que lo que se ve en las pantallas de equipo sea realista,
sea que se vea el Visual Studio Code, que se vea un agente trabajando o que se
vea Spotify corriendo, lo que sea, pero que ande".

**Cada pantalla tiene la forma del programa que todos conocen**, para que se
reconozca de lejos: el editor con su barra de actividad, su explorador y su
barra de estado azul, ahora acompañado por un agente en el panel derecho; el
reproductor con la columna negra, una carátula grande, controles y botón verde;
el programa de diseño con su marco gris y la selección azul; la notebook del
escritorio vacío muestra un video inventado del Paraná. **Todo se dibuja en el lienzo:
ni una imagen ni un logo de nadie**, y los nombres que aparecen son nuestros o
inventados. Lo que se diseña, se programa y se publica en ellas es OT Web.

| azulejo | dónde | qué muestra | qué se mueve | se redibuja |
|---|---|---|---|---|
| 0 | iMac de la isla, la de quien trabaja | el programa de diseño, con la portada de OT armándose: capas, mesa de trabajo, propiedades | un cursor elige piezas (recuadro, tiradores, medida), el de "Nilo" mira, el botón cambia de color | 12/s |
| 1 | iMac de al lado | las métricas del sitio | la curva de visitas corre, los números suben, "en vivo" late | 6/s |
| 2 | iMac de enfrente | el reproductor: biblioteca, lista "Trasnoche", seis temas y la carátula de lo que suena, dibujada en 80 × 80 (río, puente, ruta o vinilo), controles, avance y volumen | pasa de tema, cambia la tapa, la barra avanza y el ecualizador late a 120 por minuto | 12/s |
| 3 | iMac de adelante en Equipo | el editor: árbol del proyecto, pestañas, migas, `reparto.ts`, `vida.ts` y `lugares.ts` de verdad (`codigo.ts`), minimapa, barra de estado azul y lateral del agente (`terminal.ts`) | se teclea y cambia el archivo; el agente lee, busca, edita con diff en rojo y verde y corre pruebas, en tres conversaciones inventadas | 12/s |
| 4 | MacBook de la isla | bloqueada: el río de noche, la hora, la contraseña | la hora, desde las 23:47 | 1/s |
| 5 | MacBook del escritorio vacío | video de "Archivo Litoral": el puente sobre el Paraná al caer la noche, título, controles y tres sugerencias (`video.ts`) | autos cruzan el puente, destellos sobre el agua y avance del reproductor en bucle | 6/s |
| 6 | PC gamer | RUTA 12, carreras de noche con lluvia, en seudo 3D | la ruta, la curva, los rivales, la lluvia, el tablero | 12/s |
| 7 | la tele del living | `tele.ts`, sin cambios; con `?vida=no`, el Pong | | 12/s |

**Lo que Fabri pidió ver va donde se ve.** Desde Inicio y desde Equipo dan a la
cámara las pantallas 2, 3 y 5; las otras tres de la isla miran para el otro
lado. Ahí van el reproductor, el editor con el agente, y el video.

**El atlas pasa de 1024 × 256 a 1536 × 384**, con los mismos 4 × 2 azulejos
(384 × 192 cada uno) y UV. Los monitores 2, 3 y 5 se dibujan a resolución
nativa para que haya más espacio entre columnas y queden más detalles del código
y las carátulas. Las otras apps reutilizan un lienzo de trabajo de 256 × 128
en RAM, con ampliación por vecindad, y la tele conserva su lienzo de 256 × 160.
Se conservan anisotropía y mipmaps para las vistas lejanas y de canto; al ampliar,
el filtro es de vecino más cercano. El costo calculado del atlas RGBA8 con toda
la cadena de mipmaps es 3,00 MiB, 1,67 MiB más que el anterior (tope de esta
revisión: 3 MiB extras). Las carátulas y el fondo del video se cachean en
lienzos 2D de RAM que no se suben como texturas independientes. Con la base
medida de 25,4 MB por contexto, la suma calculada es 27,1 MB; queda por medir
la VRAM real y los tiempos de dibujo en la escena integrada.

El contador de vueltas del monitor gamer usa el idioma de la página, igual
que RUTA 12 al jugar. Taragüí incluye los acentos y la cedilla del portugués
para que los dos juegos mantengan el mismo ancho de letra.

**La letra es Taragüí a 8 px**, una pixel propia: cada píxel suyo cae en uno
del lienzo y no hay borroneo. Fue la letra de la landing hasta que ésta volvió
a la suya (2026-12-17); desde entonces es sólo de las pantallas y vive aparte:
la arma `scripts/pantallas/fuente-pixel.mjs` en `public/fonts/pantallas/`, y
`esperarLetra`, en `pincel.ts`, la carga con `FontFace` sin pasar por el CSS.
El lienzo no escribe nada hasta que llega —si no llega, escribe con la de
reserva—; lo que ella no tiene —✓ ● ⏸ ⏭ ⎇— son íconos dibujados a mano, y lo
que traen los archivos y ella no, un `?`.

**Con el look PS1 se lee la forma, no la letra.** En el búfer chico ninguna
pantalla deja leer palabras; lo que se entiende es la curva verde de las
métricas, la tapa amarilla del disco, la ruta con el auto rojo, el código en
renglones de colores. Por eso cada app tiene **una forma grande y un acento
fuerte sobre fondo oscuro**: la barra azul del editor, el verde del
reproductor, la curva de las métricas, los renglones rojo y verde del diff. La
letra se gana de cerca: en
`ver-pantallas.mjs` y en el atlas ampliado se leen las etiquetas y el código.

**De basement se tomó la idea, no la técnica.** Su pantalla grande es una
escena aparte que se renderiza a un `WebGLRenderTarget` de 1024² cada cuadro,
con un shader de tubo (curvatura, barrido, una sola tinta naranja); las demás
son videos. Acá no entra: una escena por pantalla son llamadas y megas de
placa, y los videos, descargas. De ellos vale: **texto corto en mayúsculas,
mucho contraste, una paleta corta y algo que siempre se mueve un poco.**

**Sigue siendo una sola textura, y late a 12 por segundo.** En cada pulso
(`PASO`) se redibujan las pantallas que tocan —`CADA` dice cada cuántos
pulsos— y el lienzo se sube a la placa una vez. **Todas en el mismo pulso, a
propósito:** desfasarlas repartiría el dibujo entre cuadros, pero el lienzo se
sube entero cada vez que algo cambia, y desfasado se subiría en casi todos los
cuadros. El atlas anterior costaba 1,7 ms de promedio y 4,1 en el peor, unos
0,35 ms por cuadro; medido en desarrollo con `window.__pantallasCosto`
(2026-12-18). La revisión de carátulas, video y editor respeta el mismo pulso;
su costo todavía no está medido en navegador.

| 2026-12-17, 1050 Ti, 1600 × 900, Blender abierto por otra sesión | antes | ahora |
|---|---|---|
| fps | 60,1 | 60,1 |
| fps con la CPU 4 veces más lenta | 60 a 60,1 | 59,1 a 60,1 |
| ms de render (CPU ×4), tres corridas | 3,2 · 4,0 · 4,7 | 3,9 · 3,9 · 6,3 |
| memoria de video, la escena | 14,3 MB | 13,9 MB |
| llamadas | 29 | 29 |

| 2026-12-18, misma máquina, Blender abierto por otra sesión | `fabri` sin estas pantallas | con ellas |
|---|---|---|
| fps | — | 60,2 |
| fps con la CPU 4 veces más lenta | 52,5 · 38,3 | 51,6 · 50,2 · 50,6 |
| ms de render (CPU ×4) | 6,4 · 12,6 | 8,1 · 8,8 · 9,1 |
| memoria de video, el estudio | — | 19,0 MB de 32 |
| llamadas | 38 | 38 |

Con la CPU frenada ya no se llega a 60, con las pantallas nuevas o sin ellas:
es de lo que entró al estudio ese día (38 llamadas contra 29), no del lienzo, y
con Blender abierto las corridas se mueven más que la diferencia.

`?vida=no` deja las apps y apura el tecleo (16 pulsaciones por segundo contra 8)
y el ecualizador, y la tele vuelve al Pong.

**Para mirarlas:**

```bash
pnpm exec vite build --outDir blender/salida/pantallas/dist
node scripts/con-preview.mjs blender/salida/pantallas/dist -- node scripts/ver-pantallas.mjs --salida blender/salida/pantallas/despues
# el lienzo entero, plano: contra pnpm run dev
URL=http://localhost:5173/ node scripts/ver-pantallas.mjs --solo 99 --lienzo
```

`ver-pantallas.mjs` no tiene tomas escritas: lee del `.glb` publicado dónde
está cada azulejo y hacia dónde mira, y pone la cámara de `?ajustar` enfrente.
En desarrollo, `window.__pantallasDetalle` expone el atlas nativo; el
diagnóstico `__pantallas` sigue devolviendo la imagen de 1024 × 256 para
conservar el recorte de la tele de los scripts anteriores.

**La pantalla va adelantada, por el ajuste de vértices PS1.** Fabri, el
2026-12-18: "si te ponés en inicio y te ponés a ver las computadoras, aparecen
en negro como un reloj moviéndose, tapando todos los píxeles". El plano de la
pantalla está a 2 mm del vidrio negro del monitor; el look PS1 redondea la
posición en pantalla de cada vértice sin tocar su profundidad, cada plano se
tuerce por su lado y, de lejos —donde un píxel del búfer son 4 cm—, se cruzan:
el vidrio ganaba en cuñas que giraban con el paralaje. Con `?sinps1` no pasaba.
El material `pantallas` lleva `polygonOffset` (`Cuarto.tsx`), que lo acerca
en proporción a su pendiente, que es justo de lo que depende el error.

**Lo que queda:**
- Desde la vista Gamer la pantalla del juego no se ve: la tapan quien juega y
  la torre (ver la entrega de la sesión "juego"). Se ve de costado y en
  `ver-pantallas.mjs`.
- La tele es 4:3 y el azulejo 16:10: el canal se ve un poco angosto. Es de `tele.ts`.

### El gato (`gato/`)

Desde el 2026-12-20 un gato da vueltas por el estudio, se para, se lame y duerme
en el gamer. Usa el mismo reloj topado. Tiene su propia spec:
[`gato.md`](gato.md).

### El tope del paso de tiempo (`vida.ts`)

Al volver a la pestaña, three entrega de una todo el tiempo que estuvo afuera.
Sin tope, la lluvia, los autos y las pantallas saltaban a donde estarían.
**Ningún paso cuenta más de 0,1 s**: lo que sobra se pierde y todo sigue de
donde estaba. La lluvia recibe el reloj de three por `lluvia.tiempo.value` —así
lo escribe `Cuarto.tsx`— y devuelve el topeado; las pantallas topean su `dt`.
Con `?vida=no` no hay tope.

### El péndulo del reloj (`pendulo.ts`)

El regulador gótico del pilar de la puerta tiene un péndulo de verdad. Va suelto
en el `.glb`, con la luz en los vértices como el termo, y `colgarPendulo` lo mete
en un grupo con el origen en la punta de arriba de la varilla. Se balancea en el
plano de la pared, unos 4° para cada lado (`AMPLITUD`), con el período de un
péndulo de 40 cm: 1,27 s. Toma el reloj topeado de `vida.ts`. Con `?vida=no`
queda quieto. Las agujas no se mueven: están horneadas en las 10:09.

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
lienzo de las pantallas (de 1024 × 320 entonces; 1024 × 256 desde el
2026-12-17, y 1536 × 384 en esta revisión).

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
| `RITMO` | `pantallasVivas.ts` | el tecleo del editor y el ecualizador |
| `CADA` | `pantallasVivas.ts` | cada cuánto se redibuja cada pantalla |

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
