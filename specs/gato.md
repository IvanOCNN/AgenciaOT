# El gato del estudio

Fabri lo pidió el 2026-12-20, de voz: "un gato que se esté moviendo por las
zonas, independiente, que se mueva y que se lama". Esta spec dice cómo está
hecho, por dónde anda, qué hace en cada parada y cómo se comprueba que no
atraviesa nada.

**Decidido el 2026-12-20.** El gato es propio, hecho entero en Blender con el
look PS1 de la gente. Recorre el estudio por un camino fijo con cinco
paradas. Arranca caminando y sólo se lame cuando lo acarician. `?gato=no` lo saca.

---

## Acariciar al gato

Se toca el cuerpo visible con mouse o dedo. Un arrastre, un mueble
interpuesto, un juego o la ficha de otro objeto no lo activan. El primer
toque conserva su posición y rumbo, lo lleva a sentado y reproduce una
sola vez los 4,4 s de aseo. Después se levanta solo y retoma la marcha
desde el mismo punto. Si estaba descansando, da por terminada esa pausa.
Un segundo toque permite interrumpir el gesto y volver a la pose anterior.

Sólo el primer toque reproduce un maullido real de 1,31 s. Usamos el cuarto
maullido de [Felis silvestris catus meows](https://commons.wikimedia.org/wiki/File:Felis_silvestris_catus_meows.ogg),
de Tobias Puderer. El fragmento y su adaptación se distribuyen bajo
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Se recortó
desde 6,76 s, con filtro pasaaltos de 115 Hz y fundidos en los extremos.
El MP3 mono de 44,1 kHz y 128 kbps incluye los créditos en sus metadatos.
El lamido termina en silencio. Interrumpir la caricia, cambiar
de cámara (incluso por corte), perder visibilidad, inspeccionar o silenciar
los juegos corta el sonido. Volver a verlo o quitar el silencio no lo inicia,
incluso si se lo acarició en silencio.

~~Se repetía un ronroneo de cuatro segundos mientras se veía al gato.~~
Parecía un ventilador y volvía a arrancar al volver a Inicio. El navegador precarga el MP3 local al montar el gato.
El toque habilita Web Audio y se decodifica una sola vez. Si entretanto
se cancela la caricia, la grabación no arranca tarde. Para probar la ida y la vuelta se
ejecuta `node scripts/con-preview.mjs dist -- node scripts/gato/ver-caricia.mjs`.
Con `<carpeta> --corte` prueba además los cambios inmediatos de cámara al
pedir movimiento reducido. En ambos casos se va a Cocina y se vuelve a
Inicio durante la caricia para comprobar que el audio no vuelva a empezar.

## El modelo

Un atigrado arena, con hocico claro, medias blancas, ojos grandes y cola alta.
El cuello se ensancha hacia el pecho y comparte el giro entre la cabeza y el
tronco. Tiene 1.168 triángulos y una textura de 256 × 256 con mechones, franjas
y luces pintados en el atlas. Pesa 19,5 KiB de malla (Draco), 78 KiB de textura
(KTX2 UASTC) y 158 KiB de clips (meshopt).

Todo sale de tres scripts, en orden y en una sola instancia de Blender:

```bash
blender --background --factory-startup --python scripts/gato/modelar-gato.py   # -> origen/gato/gato.blend y gato-textura.png
blender origen/gato/gato.blend --background --python scripts/gato/animar-gato.py
blender origen/gato/gato.blend --background --python scripts/gato/publicar-gato.py  # -> public/models/gato-ps1/
blender origen/gato/gato.blend --background --python scripts/gato/ver-gato.py -- caminar:0.5  # una vista, para mirar
```

**La malla se arma por piezas** (cuerpo, cabeza, orejas, patas y cola), de anillos
que siguen el perfil de un gato. Cada pieza tiene su
lugar en el atlas. Se modela media y se espeja, salvo la cola. El
pelaje se pinta a partir de la posición del cuerpo en reposo. El atigrado de los
flancos, las marcas de las mejillas, los anillos de la cola y los brillos de
los ojos se mantienen sobre la piel al caminar y lamerse.

El antebrazo es más grueso que el de un gato de verdad, un 20% desde el codo a la
muñeca: al lamerse, con el codo doblado, el tubo fino se leía como un palito
pegado al pecho.

**Los párpados son una cáscara.** Las caras de la cabeza alrededor de cada ojo,
copiadas 3 mm hacia afuera y pintadas con el ojo cerrado, cuelgan del hueso
`parpados`. Escalado a cero quedan adentro de la cabeza. En uno tapan los ojos:
así duerme, al final de `acostarse` los va cerrando, y despierto parpadea
(`PARPADEOS`, en `animar-gato.py`): una vez en `parado`, una en `sentarse`, tres en `sentado` y
una en `lamerse`, cerrados 0,17 s. Lamiéndose, además, cierra los ojos durante
la pasada por la cara (de 3,0 a 3,9 s). Caminando no parpadea, porque el clip dura
1 s y parpadearía en cada paso. Al estirarse cierra los ojos mientras sostiene.
Un valor intermedio no entorna el ojo: escalada a medias, la cáscara queda
adentro de la cabeza. Por eso la rampa de `acostarse` sólo la hace aparecer al
final. Con 3 mm de separación
el ajuste de vértices del PS1 no las cruza con la cara (ver AGENTS.md).

**Los dos archivos llevan todos los huesos.** El cuerpo (`gato.glb`) y los clips
(`gato-clips.glb`) se exportan con los controles incluidos: si el cuerpo pierde
`raiz`, que no deforma, las pistas de `cadera` quedan relativas a un hueso que
no está, y el gato aparece tirado de costado con las patas sueltas. Pasó
en la primera prueba en el sitio. Las pistas de los controles (`ik_*`, `polo_*`)
sí se sacan de los clips: no mueven ningún vértice y eran la cuarta parte del
archivo.

## Los clips

Son ocho, todos propios. Se animan con IK de dos huesos en cada pata y se hornean
a 30 cuadros por segundo:

| clip | dura | da la vuelta | qué hace |
|---|---|---|---|
| `caminar` | 1,0 s | sí | paso lateral de gato: avanza 30 cm por ciclo, la cola arriba |
| `parado` | 3,0 s | sí | respira, mueve las orejas y la punta de la cola, parpadea |
| `sentarse` | 1,4 s | no | de parado a sentado; al revés, se levanta |
| `sentado` | 4,0 s | sí | la cola enroscada al costado, parpadea |
| `lamerse` | 4,4 s | sí | la cabeza girada y ladeada hacia la pata: seis lengüetazos y una pasada por la cara, con los ojos cerrados |
| `acostarse` | 1,6 s | no | de sentado a echado; cierra los ojos al final |
| `durmiendo` | 6,0 s | sí | en bollo, las manos dobladas bajo el pecho, la cabeza gacha y torcida, los ojos cerrados |
| `estirarse` | 2,8 s | no | el pecho al piso con los codos doblados y el anca arriba; amasa con una mano y la otra |

**Lamerse se tiene que leer desde la cámara.** La cabeza baja a la pata, y no al
revés: la boca se calcula con la cabeza ya inclinada y la muñeca se acerca
hasta donde llega el brazo (`alcanzable`, en `animar-gato.py`). Antes, la pata
apuntaba a una boca que no alcanzaba y se quedaba a medio camino.

De frente, la mano quedaba detrás de la cabeza y no se leía nada. Ahora la
cabeza gira hacia la mano derecha (20° el cuello y 26° más la cabeza) y se ladea
14°, también durante la pasada por la cara: la boca sale al costado y la
mano la sigue, y de frente se ven las dos al lado del pecho.

**Estirada del todo, la pata de adelante parecía un palo.** La mano iba más
lejos de lo que llega el brazo, así que la IK la dejaba recta. Ahora el pecho
baja más, la mano queda a su alcance y el codo se dobla cerca del piso, con el
antebrazo plano.

Las acciones de Blender 5 tienen slots: para ver un clip hay que poner la acción
**y** su slot (`action_slot = act.slots[0]`), o la armadura no se mueve. Al
final de `animar-gato.py` las restricciones de IK quedan apagadas. Si no, mandan
sobre lo horneado y las vistas de `ver-gato.py` mienten.

**Echado es en bollo.** La primera versión dormía con las manos estiradas
adelante y la cabeza levantada, con los ojos abiertos. La revisión en frío lo
leyó como un gato agazapado, a punto de saltar.

## Por dónde anda (`src/scene/gato/recorrido.ts`)

**Todo es función del tiempo.** `estadoDelGato(horario, t)` devuelve dónde
está, hacia dónde mira y qué clips suenan con qué peso. No guarda estado: se
prueba sin WebGL y el sitio no acumula errores. `Gato.tsx` sólo lo pone en la
escena.

**El camino es una curva cerrada** (`CAMINO`): rectas entre esquinas, cada
esquina redondeada por un arco. El rumbo nunca salta y el gato no gira en el
lugar. Da la vuelta al estudio por el frente del gamer, el puff del pool, el
claro de arriba de la mesa ratona, el borde de la alfombra grande y la entrada
de la cocina, sin entrar. Son 28,5 m.

**Cinco paradas**, cada una sobre una recta:

| parada | dónde (three) | qué hace |
|---|---|---|
| gamer | 1,08, 3,39 | se sienta, se echa, duerme 6 s y se levanta |
| pool | 3,64, 1,88 | mira hacia la ciudad y sigue |
| living | 5,15, −1,3 | se sienta de cara al centro del estudio y se levanta |
| cocina | −3,47, −2,81 | se estira junto a la barra |
| inicio | −1,52, 2,51 | mira un instante a cámara y sigue |

La vuelta dura 125,1 s. Camina el 78 % del tiempo y reparte los otros 27 s
entre las cinco paradas. Cada visita arranca a la salida de Inicio
(`salidas[ARRANQUE]`, 113,7 s), con unos 11 s de marcha hasta la zona gamer.

**Desde Inicio se veía chico.** Es la vista con que abre el sitio, y la medida
dio entre 23 y 45 px de alto a 1600 × 900, porque la vuelta pasa lejos de esa
cámara (living, pool, gamer). No se agrandó: la escala es la de un gato de
verdad al lado de las sillas. Se le agregó una parada en el tramo que pasa más
cerca, entre los escritorios y la gamer. Sale de ahí hacia la gamer, que
también se ve desde Inicio, donde duerme seis segundos.

`scripts/gato/medir-gato.mjs` lo mide con `?medir` (el gato va aparte de la
gente, en `gato`) y proyecta la vuelta entera con la cámara de esa medida:
cuánto tiempo cae en el cuadro y de qué alto en cada parada. Con `--sin-sitio`
reusa la última medida, para probar una parada sin abrir el navegador. La
proyección no sabe de muebles que tapen y agranda un 30% la caja.

**Cada parada se ve desde su vista.** La revisión en frío marcó que el gato
casi no se encontraba. En el pool se fundía con la pata de la mesa, y en la
cocina quedaba cortado contra el borde o tapado por Fabricio. Por eso el pool
está a la vista, de frente al puff, y la cocina está en la esquina de abajo a
la derecha de la vista Cocina, afuera de la barra.

**Los pies no patinan.** Camina a 0,30 m/s, que es un `PASO` por ciclo de
`caminar`, y arranca y frena en 0,6 s con aceleración pareja. Mientras acelera,
el ciclo del clip avanza con la distancia recorrida y no con el reloj. Entre un
clip y el siguiente hay un fundido de 0,25 s, y las transiciones al revés
(levantarse) son el mismo clip corrido hacia atrás.

**El hueco de abajo de la mesa ratona no le alcanza.** Entre la mesa ratona y la
tele hay 85 cm, y un gato rígido de 70 cm, cola incluida, necesita 87 para dar
la vuelta. La primera versión entraba ahí y rozaba la mesa en la vuelta. Ahora
gira en el claro de arriba, entre la mesa y el sillón.

**Las alfombras suben 1,2 cm** (`ALFOMBRAS`, `altoDelPiso`): sin eso, el gato
camina con las patas metidas en la del living. Sube de a poco en un borde de
16 cm.

## Que no atraviese nada

Son tres comprobaciones, de la más rápida a la más fiel:

1. **El plano** (`node scripts/gato/ver-recorrido.mjs`). Rasteriza el estudio
   publicado en una grilla de 4 cm con lo que hay entre el piso y 42 cm
   (`piso.ts`). El cuerpo del gato es una cápsula sobre su rumbo, de la cola a
   la nariz (42 cm atrás, 28 adelante, 8,5 de ancho), y se prueba cada 2 cm
   de la curva. Dibuja `blender/salida/gato/recorrido.png`: rojo lo ocupado,
   azul la gente y la cocina, magenta lo que choca.
2. **El test** (`gato.test.ts`). Hace lo mismo contra el `.glb` publicado: si un
   mueble se corre, CI se entera. Además prueba que todo el camino tenga piso,
   que no pase a menos de un radio de ningún puesto con gente (`GENTE`) ni entre
   a la cocina de atrás de la barra, donde camina Fabricio (`COCINA`). También
   prueba que cada parada tenga lugar para el gato estirado y que las alfombras
   de `recorrido.ts` sean las del estudio.
3. **Blender, vértice por vértice**:

   ```bash
   node scripts/gato/muestras-del-gato.mjs 0.1  # el estudio sin comprimir y 1252 muestras de la vuelta
   blender --background --factory-startup --python scripts/gato/chequear-gato.py
   ```

   En cada muestra pone al gato con su clip y su segundo, y prueba cada vértice
   con la regla de `chequear-traspaso.py`. En las 1.252 muestras del paseo
   autónomo se registraron cero cruces.
   Para comprobar que el chequeo mira, `MUESTRAS=otro.json` prueba otras
   muestras. Un gato puesto adrede en la mesa ratona da "cabeza 3,0 cm
   adentro".

`recorrido.test.ts` prueba la lógica pura: que la curva cierre y el rumbo no
salte, que no pase de la velocidad sin patinar, que el ciclo de `caminar`
avance un `PASO` por vuelta, que los pesos sumen uno y que cada transición
termine donde empieza la siguiente. `caricia.test.ts` interrumpe cada tramo,
incluida la siesta, y comprueba que se lama una vez y siga sin saltos.

## En el sitio (`src/scene/gato/Gato.tsx`)

Se carga como la gente PS1: `PersonajeGLTFLoader` para el cuerpo,
`OptionalGLTFLoader` para los clips y `TexturaLoader` para el KTX2. Lleva el
mismo material, con `LUZ_PROPIA_PS1` de color propio, y aparece con el barrido
de la entrada (`revelarMateriales`). Va en su propio `<Suspense>`, así la gente
no lo espera. La descarga arranca después de la de la gente (`precargarGato`):
son 256 KiB que no tienen que demorarla. Con `?sinps1` lleva el material común,
como la gente.

El mezclador no avanza solo. En cada cuadro, cada acción recibe el segundo y el
peso que dice el horario, y `mixer.update(0)` los aplica. `topear` limita el
avance del reloj para que el gato no salte al volver a la pestaña.

Lleva una mancha de sombra como la de la gente, estirada a lo largo del cuerpo.

**Lo que cuesta**, medido el 2026-12-20 con `medir-fps.mjs` y `medir-vram.mjs`
contra el build: 60 fps con y sin gato, 2 llamadas y unos 850 triángulos más
por cuadro, y la memoria de video pasa de 19,4 a 19,5 MB de 32. Los fps se
volvieron a medir el 2026-12-20, con párpados y parpadeo: 60 con y sin gato.

## Perillas

```
?gato=no    sin gato
?gato=113   fija el segundo para capturas (6, siesta en gamer, 29, pool,
            49, living, 87, cocina y 113, inicio)
```

Con `ver-cerca.mjs --extra gato=113 --toma nombre=desde:hacia` se mira de cerca.

## Lo que falta

- La cola no se dobla al girar: el cuerpo es rígido sobre su rumbo. En los
  arcos más cerrados (17 cm de radio) se nota poco.
