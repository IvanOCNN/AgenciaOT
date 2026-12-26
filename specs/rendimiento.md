# Rendimiento

Esta es la spec más importante del repo. El sitio tiene que verse muy bien **y**
andar rápido en un teléfono, y esas dos cosas tiran para lados opuestos.

Todo lo de acá está medido. Las fechas importan: si un número tiene meses,
volvé a medirlo antes de confiar.

---

## Tercera pasada de personajes y estudio (2026-12-20)

En Chromium con foco y GTX 1050 Ti, a 1600 × 900 y DPR 1,
`medir-fps.mjs` registró 60 FPS durante seis segundos, 36 llamadas y
168.380 triángulos por cuadro. El estudio dibuja a 1365 × 768.
En la prueba de 1366 × 768 de `medir-vram.mjs --notebook`, el contexto
del estudio usó 15,4 MB de texturas y 10,0 MB de búferes. El de proyectos
usó 7,3 MB. La medición recorre los seis lugares, el filtro, los cuadros
y la estantería. El límite de 32 MB se aplica por contexto.

## Segunda pasada de personajes (2026-12-20)

Con manos y ropa en relieve, la portada a 1366 × 768 en GTX 1050 Ti
dio 60,1 FPS (362 cuadros en 6 s), 36 llamadas, 165.846 triángulos por
cuadro y 1,3 ms de despacho. Iván tiene 12.159 triángulos, Fabricio 12.891,
Joaquín 12.255 y Nilo 14.485. Cada uno conserva un atlas de 1024² con
11 niveles de mipmap y una llamada de dibujo.

## Presupuesto

Lo que la escena completa no debería superar:

| recurso | objetivo | por qué |
|---|---|---|
| Triángulos en escena | **< 350.000** | los cuatro personajes más el espacio. Hoy **261.976** con el estudio (2026-12-15) |
| Triángulos por personaje | **< 65.000** | son *skinned*: se recalculan por frame |
| Triángulos del espacio | **< 80.000** | geometría estática, más barata. El estudio tiene **131.610**: se pasa, y no se nota —ver abajo— |
| Peso total de assets | **< 20 MB** | referencia: basement resuelve todo en 21,5 MB |
| Memoria de video, texturas y búferes | **< 32 MB** | es lo que tira el `Context Lost`. **Decisión de Fabri del 2026-12-14**: cuenta también los búferes y sube a 32 cuando se vio que la escena ya ocupaba 37,6. Con las texturas PS1 iba en **25,2 MB** (2026-12-17); el contexto del estudio, el 2026-12-20, en **20,9 MB** —ver abajo—. Lo que quede libre es para los objetos héroe |
| FPS en escritorio | **60** | llegamos (GTX 1050 Ti): 60 con 0,8 ms de render |
| Draw calls | **< 60** | hoy **36** en Inicio con el estudio (2026-12-20; eran 29 el 2026-12-17). Con la cabaña eran 193, y era lo que frenaba con CPU lenta |

Estado actual (2026-12-20), con el estudio: 36 llamadas en Inicio y 131.610 triángulos del espacio en el `.glb`, y
unos 31.000 por persona. La cabaña, que se retiró el 2026-12-16, tenía 63.914
triángulos, 193 llamadas y 358.901 triángulos por cuadro.

**La rama Triangular de Rodin es la que rompe el presupuesto.** El primer Iván
salió por ahí: 250.000 triángulos en un archivo de 21,7 MB, más que todos los
assets del sitio juntos. Con `Keep Quads 18.000` quedó en 31.822 y 2,33 MB —
siete veces menos geometría y nueve veces menos archivo, por un solo botón del
diálogo. Ver [`personajes.md`](personajes.md#trampas).

---

## Medido

### Las texturas PS1 (2026-12-17)

Las texturas que se repiten pasan de 512 y 1024 px en ETC1S a 64–256 px en
UASTC, pintadas con paleta corta; se suma `metal`, que toman el hierro, la
chapa, la laca de la cocina, la heladera y el esmalte de las cafeteras. Ver
[`escena.md`](escena.md#las-texturas-son-ps1). Build de producción, GTX 1050 Ti,
1600 × 900, con Blender cerrado:

| | fps | ms de render | llamadas | triángulos | texturas | memoria total | `.glb` |
|---|---|---|---|---|---|---|---|
| antes | 60,1 | 0,7 | 28 | 173.541 | 17,0 MB | 30,7 MB | 5,57 MB |
| después | **60,1** | 0,6 | **29** | 173.317 | **11,5 MB** | **25,2 MB** | **4,43 MB** |

La llamada de más es `sup_metal`. Las trece texturas juntas pesan unos 220 KB
en el `.glb`; la diferencia grande es la memoria: un UASTC de 256 px ocupa 64
KB en la placa y uno ETC1S de 1024 ocupaba 1 MB. Los seis atlas de luz no
cambian de lado ni de densidad (`medir-texeles.mjs`: inicio 41, servicios 67,
equipo 71 téxeles por metro). El horneado pasa de 192 a 384 muestras: 5 min 40
en vez de 4 y medio.

Los triángulos por cuadro dependen de quién cae en cada puesto; el del espacio
es el mismo, 136.136.

### El cuarto definitivo con los muebles de personajes (2026-12-19)

Un solo horneado con todo junto: los muebles a medida de personajes (la isla a
74 cm, la gamer, el living, la barra del café y la banqueta corrida 40 cm), la
tapa única de las cuatro mesas de la isla de trabajo y el póster de Michael
Jackson más claro y con su luz de cuadro. `cuarto.fa1a0a2a0a.glb`: 4,66 MB, 25
llamadas y 123.398 triángulos en el archivo. En Inicio, GTX 1050 Ti, 1600 × 900:
60,1 fps con Blender cerrado, 0,8 ms de render, 30 llamadas, 151.303 triángulos y 19,4 + 10,0 MB de
memoria de video. Traspasos: "Nadie atraviesa nada", 36 OK; los pares fuera
del reparto salen con `--`. Lo casi negro, de 0,0 a 0,1% en cada lugar. El
contorno de la carga sale igual: la tapa de la mesa está en `OBRA` pero no en el plano.

Se volvió a hornear el mismo día por la taza roja de la mesada, que ahora va
suelta (`suelto_taza_barra`) para que el clip del café la esconda:
`cuarto.42fdb0bd1f.glb`, 4,69 MB y 26 llamadas en el archivo, una más por la
taza. En Inicio no cambia nada: 60,1 fps, 0,6 ms de render, 30 llamadas y
19,4 + 10,0 MB. "Nadie atraviesa nada", 35 OK.

Y otra vez por la tira LED roja de la mesa gamer, que en el canto cruzaba la
panza de Nilo y con el halo se leía como un tajo: pasó bajo el vidrio, metida
8 cm y mirando al piso. `cuarto.e33a64c48d.glb`, 4,68 MB. En Inicio: 60 fps,
0,7 ms, 30 llamadas, 19,4 + 10,0 MB. "Nadie atraviesa nada", 35 OK.

Y por el soporte de los auriculares, que al lado del mouse quedaba entre la
cámara gamer y la mano de Nilo: pasó a la izquierda del teclado, delante de la
torre. `cuarto.dbcf1ddc97.glb`, 4,68 MB. En Inicio: 60 fps, 0,9 ms, 30 llamadas,
19,4 + 10,0 MB. "Nadie atraviesa nada".

Y ahí, desde la cámara gamer, quedaban junto a la cara de Nilo: ahora cuelgan de
un gancho bajo el vidrio, a su izquierda, y desde esa cámara no se ven.
`cuarto.2290ada4da.glb`, 4,68 MB. En Inicio: 60 fps, 1,2 ms, 30 llamadas,
19,4 + 10,0 MB. "Nadie atraviesa nada".

La notebook de Iván, girada para darle la cara (2026-12-20): `cuarto.94bfebc5ff.glb`,
4,69 MB. En Inicio: 60 fps, 1,3 ms, 32 llamadas, 19,4 + 10,0 MB. "Nadie atraviesa nada".

El cuadro de la biblioteca, con moldura en vez de caja: `cuarto.3ac3a426b1.glb`, 4,69 MB.
En Inicio: 60 fps, 1 ms, 32 llamadas, 19,4 MB. "Nadie atraviesa nada".

Soda Stereo sobre una estantería baja, en lugar de cuatro pósters y el cuadro:
`cuarto.bf47cbcb95.glb`, 4,87 MB, 130.644 triángulos (eran 123.314: los libros). En
Inicio: 60 fps, 1,5 ms, 32 llamadas, 19,4 MB. Los traspasos sólo marcan la pierna de
Fabricio en la banqueta (0,4 cm), que viene de los personajes y no de este cambio.

El regulador gótico con el péndulo suelto, y los libros, las tapas, la consola y la
cámara retocados: `cuarto.84e989d1fc.glb`, 5,00 MB, 137.216 triángulos y 27 llamadas en
el archivo. En Inicio: 60 fps, 0,9 ms, 33 llamadas, 19,4 MB. El péndulo suma un nodo
suelto de 204 triángulos. Los traspasos siguen marcando sólo la pierna de Fabricio en
el café.

El tocadiscos, el Rubik y el pato arreglados, también en el estudio:
`cuarto.166ab45ce2.glb`, 5,02 MB, 139.292 triángulos y 27 llamadas en el archivo. En
Inicio: 60 fps, 1 ms, 35 llamadas; el contexto del estudio, 20,9 de 32 MB. Nadie
atraviesa nada.

### Estante y resolución de notebook (2026-12-20)

El estudio `cuarto.03c3de39b5.glb` pesa 5,12 MB y trae 34 primitivas.
Las seis piezas del estante, las dos cafeteras y el mate se pueden ocultar
durante el vuelo. El chequeo de Blender no detectó traspasos.

En Inicio, Chromium con foco y GTX 1050 Ti, 361 cuadros en seis segundos
por prueba. A 1366 × 768 (`medir-fps.mjs --notebook`) y 1600 × 900 se
midieron 60 FPS, 36 llamadas y 143.181 triángulos por cuadro. El despacho
llevó 1,1 y 1,2 ms respectivamente. Con `medir-vram.mjs --notebook`, el
contexto del estudio llegó a 25,4 MB (15,4 de texturas y 10 de búferes)
tras recorrer las vistas y abrir objetos. Proyectos usó 7,3 MB aparte.

### El neón del logo y los pósters (2026-12-18)

El logo en neón en lugar del cartel "OT WEB", once pósters enmarcados y el
Inicio sin la cocina. Ver
[`escena.md`](escena.md#el-estudio-es-la-portada) y [`camaras.md`](camaras.md).
Build de producción, GTX 1050 Ti, 1600 × 900, con Blender cerrado, en Inicio:

| | fps | ms de render | llamadas | triángulos | texturas | contextos | `.glb` |
|---|---|---|---|---|---|---|---|
| antes | 60,1 | 0,9 | 38 | 157.813 | 13,5 MB | 19,0 + 9,2 MB | 4,52 MB |
| después | **60,1** | 1,0 | **31** | 149.893 | 13,9 MB | **19,4 + 9,2 MB** | **4,68 MB** |

Los once pósters son una sola textura, `posters`, de 512 × 512 en UASTC: 154 KB
en el `.glb`, 0,35 MB en la placa y una llamada más, `sup_posters` (22
triángulos). Las llamadas y los triángulos de Inicio bajan porque el encuadre
nuevo deja la cocina afuera, no porque el cuarto tenga menos: el `.glb` trae
123.670 triángulos. Lo casi negro no cambia en ningún lugar (0,0 a 0,1%).

**Los traspasos no cambian**: 40 OK y los dos de antes, de la silla gamer
(Joaquín 0,7 cm en el apoyabrazos, Nilo 0,9 cm en el asiento), que ya venían de
`fabri`. Lo colgado va marcado `ot_sin_choque`.

Ojo al armar después de juntar una rama: `armar-cuarto.py` toma a la gente de
`blender/salida/cuarto/personajes/`, que no se versiona. Con la de antes, el
informe decía "no tiene la pose cafe" dieciséis veces. Primero
`node scripts/preparar-cuarto.mjs`.

### Las manchas negras (2026-12-18)

La luz PS1 con piso en el escalón de abajo, el grado con pie, los materiales
más oscuros subidos y el horneado que rellena lo tapado. Ver
[`imagen.md`](imagen.md) y [`escena.md`](escena.md#el-estudio-es-la-portada).
Build de producción, GTX 1050 Ti, 1600 × 900:

| | fps | ms de render | llamadas | texturas | contextos | `.glb` |
|---|---|---|---|---|---|---|
| antes | 60,1 | 0,7 | 30 | 13,5 MB | 19,0 + 9,2 MB | 4,41 MB |
| después | **60,1** | 0,7 | 30 | 13,5 MB | 19,0 + 9,2 MB | **4,50 MB** |

El `.glb` crece 90 KB: lo tapado ya no es negro liso y comprime peor. El
después se midió con Blender cerrado; el antes, con uno de otra sesión abierto.
**Lo casi negro** (los tres canales debajo de 20 de 255, en las 22 tomas de
`ver-cerca.mjs`) baja en todas: la cocina de 4,4 a 0,7%, el gamer de 13,8 a
3,0%, el pool de 12,1 a 3,1%, la mesa de lejos de 12,2 a 6,0%. Lo que queda es
sombra de verdad —bajo las mesas— y lo que es negro, como el termo.

### Las computadoras, el termo y los mates (2026-12-17)

Monitores de bisel fino, notebooks y teclados con las teclas en una textura
nueva, `teclados` (256 × 128, UASTC, 8 KB); el termo y el mate de Fabri; dos
mates y dos cafés en vez de cuatro y cuatro. Ver
[`escena.md`](escena.md#el-estudio-es-la-portada). Build de producción, GTX
1050 Ti, 1600 × 900:

| | fps | ms de render | llamadas | texturas | contextos | `.glb` |
|---|---|---|---|---|---|---|
| antes | 60,1 | 0,9 | 29 | 11,8 MB | 14,3 + 9,2 MB | 4,43 MB |
| después | **60,1** | 0,9 | **30** | 11,9 MB | 14,3 + 9,2 MB | **4,41 MB** |

La llamada de más es `sup_teclados`. El `.glb` trae 131.702 triángulos; los
por cuadro dependen de quién cae en cada puesto. El después se midió con
Blender cerrado; el antes, con un Blender de otra sesión abierto, que no movió
los fps.

### El horneado por zonas (2026-12-15)

El atlas de luz único, de 2048, pasa a **seis atlas, uno por zona**, con el AO
multiplicado adentro al hornear. Es para los planos cercanos (los de `?camaras=a` hasta el 2026-12-17; hoy, los del sitio):
con un atlas para todo, el sillón de servicios tenía 56 téxeles por metro a
menos de 5 m y cada téxel ocupaba 7 píxeles.

**Las zonas.** Cortan la planta por x = −3,6 y x = 3,6 (cocina, centro, ala
del estar) y por y = −2,2 e y = 0,2; lo que pasa de 2,7 m de alto es techo. Lo
que mide más de 2,4 m —piso, paredes, vigas— se corta por esos planos y cada
pedazo va a su zona; lo demás va entero a la zona de su centro, para que una
costura de luz no le cruce el medio.

| zona | atlas | téxeles por metro | uso del atlas | qué la ve de cerca |
|---|---|---|---|---|
| estar | 1024 | 81 | 41–56% | servicios de (a) |
| oficina | 1024 | 71 | | equipo de (a) |
| cocina | 1024 | 51 | | el fondo de equipo |
| gamer | 512 | 42 | | inicio |
| pool | 512 | 38 | | inicio |
| techo | 512 | 19 | | todas, siempre de lejos |

El uso del atlas va de 41 a 56% según la zona. `hornear-cuarto.py -- --zonas`
da la tabla sin hornear.

**Téxeles por metro, por vista de (a)** (`scripts/medir-texeles.mjs`, mediana de
lo que se ve; entre paréntesis, a menos de 5 m):

| vista | antes | después | píxeles por téxel a menos de 5 m |
|---|---|---|---|
| inicio | 43 (43) | 41 (49) | 5,0 → 4,6 |
| servicios | 43 (56) | **70 (91)** | 7,1 → 4,4 |
| equipo | 43 (44) | **70 (71)** | 11,1 → 6,9 |

En servicios la tela pasa de 69 a 113 y la madera de 66 a 105; en equipo, la
madera de 61 a 98. Inicio queda igual: lo lejano del techo y el hormigón bajan
(hormigón de 43 a 21), lo cercano sube.

**Lo que cuesta:**

| | fps | ms de render | llamadas | triángulos | texturas | memoria total |
|---|---|---|---|---|---|---|
| un atlas de 2048 | 60 | 0,9 | 28 | 264.024 | 15,6 MB | 29,4 MB |
| seis por zona | 60,1 | 0,9 | 28 | **261.976** | **15,3 MB** | **29,0 MB** |

Tres de 1024 y tres de 512 en BC7 ocupan 5,25 MB contra los 5,3 del de 2048. El
`.glb` del estudio baja de 5,77 a 5,57 MB.

**Las llamadas no suben porque la zona va por vértice.** Cortar cada malla por
zona daba una llamada por pedazo. En lugar de eso, cada vértice lleva
`_ZONA_LUZ` (un byte) y el shader elige el atlas con él: `luzPorZonas.ts`
inyecta seis `sampler2D` y un `flat varying int`, y muestrea con `textureGrad`
para que el mip no salte en el borde entre zonas. `revelado.ts` pisa
`onBeforeCompile` y `customProgramCacheKey`; `MaterialPorZonas` los encadena con
un accessor para sobrevivir.

**El manifiesto.** `publicar-cuarto.mjs` deja en `ot_luz`, en los extras de la
escena y en `cuarto-publicado.json`, las zonas (nombre, lado, material) y el
canal de UV de cada malla. Los atlas viajan dentro del `.glb` como `baseColor`
de materiales `luz_<zona>` que nadie usa. Van después de `meshopt`: el
`quantize` de gltf-transform limpia los materiales sin uso y los borraba.
`luzPorZonas.test.ts` comprueba que el `.glb` y el manifiesto digan lo mismo.

**En Blender**, la zona viaja en la u del canal `Horneado`, corrida 2 por zona;
`publicar` la pasa a `_ZONA_LUZ` y devuelve la u a 0..1.

**El AO, adentro.** Una pasada de AO de 0,35 m que oscurece hasta un 60%: sólo
agrega el contacto, porque la luz indirecta ya trae su sombra. No había texturas
de AO aparte, así que no se liberan los 2 MB que se esperaban: el ahorro es el
de los atlas.

**Las costuras del sillón se fueron.** Los guiones negros del borde de los
almohadones y la cuña oscura de la tela contra el piso salían de dos lados:

- **Las caras de abajo.** La base del sillón y el revés de una tapa se
  horneaban negras, y el filtrado las corría a la cara de al lado. Ninguna
  cámara baja de 1,2 m: las caras que miran al piso desde abajo de 0,8 m van a
  una colección `Sombras`, que tapa la luz igual pero no se hornea ni se exporta.
  Son 2.048 triángulos menos.
- **El margen.** Cycles rellena el margen con su propio método. Ahora se hornea
  con margen 0 y el hueco se llena con una dilatación de 8 píxeles más un
  empuje y tirón (*push-pull*), antes del denoise y otra vez después de juntar
  luz, color y AO. Si no, el denoise lee el negro de afuera de la isla.

**Las vigas, más oscuras.** En el atlas de 2048, la cara de abajo de las vigas
salía con un filete casi blanco, vista de costado desde inicio. No era su luz:
el atlas tiene ahí entre 8 y 69 sobre 255, como el techo. Era el mip, que de
costado mezclaba las islas de al lado. Con los atlas por zona, la viga queda
del tono del techo.

**Lo que se probó y no anduvo:**

- **Atlas rectangulares.** Con la u apretada y sin rotar, el uso bajaba a
  12–18%. Con `udim_source='ORIGINAL_AABB'` pasaba del 100%: las islas se
  pisaban. Quedaron cuadrados y potencia de dos, que además es lo que necesita
  el mip.
- **Margen de 4 píxeles.** Usaba del 18 al 42% del atlas. Con 2 píxeles,
  `margin_method='FRACTION'` (margen / lado) y `shape_method='CONCAVE'`, del 41
  al 56%.

`ZONAS`, los bordes y `AO_FUERZA` están arriba de `hornear-cuarto.py`.

### El carrusel de Lo que hicimos (2026-12-01)

**Retirado el 2026-12-25**: ya no hay un segundo contexto WebGL en la página. Lo de
abajo queda como registro.

Va en **su propio contexto WebGL**, aparte del de la escena, y sólo dibuja
mientras se ve; la escena para cuando el panel la tapa, así que no corren los
dos a la vez. Lo que ocupa mientras está montado:
el búfer de la tira, topado en 3 millones de píxeles (11,4 MB); el lienzo, a 2x
como mucho y sin MSAA (~12 MB en una vista de 1440 × 518 a 2x); el texto de
cada portada, del tamaño de la tarjeta en pantalla y con mipmaps (~3,2 MB cada
uno en esa vista, 5,8 MB con el tope de 1280 de ancho: crece con cada
proyecto); y los fondos que rotan, al 80% del tamaño de la tarjeta
(`ESCALA_FONDO`) y **sin mipmaps** (~1,5 MB cada uno a dpr 2): en la placa,
**uno por proyecto**, el que se ve, y otro sólo desde 0,1 s antes de su
fundido hasta que termina (`ANTICIPO`, en `motor.ts`). Los proyectos cambian a
un tercio de período uno del otro y esa ventana dura 0,7 s: las de dos
proyectos seguidos no se pisan. Hoy tienen fondos Requena, mobot y CADAMA.

**Medido el 2026-12-18** (1440 × 900, scroll hasta el carrusel y 14 s): a dpr 1,
11,2 MB; a dpr 2, 33,9 MB con el búfer en 4 millones, arriba del tope de 32, y
**30,1 MB** al bajarlo a 3 millones. Es una foto: durante un fundido hay un
fondo más en la placa (~3,3 MB a dpr 2) y el pico roza el tope. Otro proyecto
con fondos lo pasa: ahí hay que bajar `PORTADA_MAXIMA` o el dpr del carrusel.

**Medido el 2026-12-20, con CADAMA** (misma vista, el pico de 14 s mirando cada
200 ms): con dos fondos por proyecto y mipmaps, **36,3 MB** a dpr 2. Bajar
`PORTADA_MAXIMA` o el dpr ablandaba la letra de todas las tarjetas en una
pantalla 2x, así que se cedió en los fondos: sin mipmaps —se ven a 1:1 en la
tarjeta del centro y van oscurecidos— y el segundo sólo cerca del fundido.
Quedó en **30,9 MB** de pico a dpr 2 (28,5 en reposo) y 10,9 a dpr 1.

**Con mobot, el mismo día:** 35,5 MB de pico. Con tres proyectos con fondos,
el anticipo de 0,4 s hacía que los fundidos de dos proyectos seguidos se
pisaran (1 s de ventana contra 0,75 de separación). Sacarle los mipmaps al
texto no era opción: en la entrada las tarjetas se aplastan al 16% de alto y
titilaría. Se bajó el anticipo a 0,1 s y los fondos al 80% de la tarjeta —van
oscurecidos debajo del texto; a la mitad, la letra chica de una maqueta se
borraba—. Quedó en **29,8 MB** de pico a dpr 2 (28,3 en reposo) y 11,2 a dpr 1.
Desde el 2026-12-21 quedan tres portadas, todas con fondos.

Los fondos que esperan turno no están en la placa. Las maquetas se dibujan
cuando les toca, y las capturas quedan decodificadas en memoria común. Se sube
uno por cuadro, con `initTexture`, salvo el primero de cada proyecto al
arrancar. Hornear una portada entera por fondo eran ~3,2 MB por imagen y por
proyecto, sin tope.

El 2026-12-18 las tarjetas se agrandaron y el texto tenía que quedar nítido.
Antes el lienzo llevaba MSAA a 1,5x (~27 MB, para rectángulos derechos que no
lo necesitan) y el búfer, de 2,4 millones, salía a menos de 1x en una pantalla
de 1440: el centro se veía lavado. Ahora la tira se dibuja derecho en la
pantalla y el búfer sólo se ve donde la lente dobla, así que puede quedar por
debajo de la pantalla sin que se note. Falta medirlo en un teléfono junto a la
escena, que es donde un `Context Lost` duele.

### La memoria de video, con los búferes (2026-12-14)

Fabri puso el tope en **24 MB contando texturas y búferes**, y lo subió a **32**
cuando el medidor nuevo dio 37,6: los 24 se habían elegido con un número que no
veía la pasada final. `medir-vram.mjs`
contaba sólo lo que se reserva con `texStorage2D`, y three reserva los render
targets con `texImage2D` y datos nulos, y la profundidad en un renderbuffer:
no veía ningún búfer. Ahora cuenta los tres, y separa cada contexto WebGL.

| contexto | texturas | búferes | total |
|---|---|---|---|
| la escena | 15,6 MB | **22,0 MB** | **37,6 MB** |
| el carrusel de Lo que hicimos | sin medir | 9,2 MB | 9,2 MB |

Los 22 MB de búferes de la escena, a 1600×900 y dpr 1:

- la pasada final, en media flotante: **11,0 MB**;
- su profundidad, un renderbuffer de 24 bits: **5,5 MB**;
- el halo, dos de 800×450: **5,5 MB**.

**Bajada a 29,4 MB** (13,7 de búferes) sin que cambie la imagen:

- la pasada final y el halo, de RGBA media flotante a **R11G11B10** flotante
  (`formatoDeLuz.ts`): 4 bytes por téxel en vez de 8; nadie lee el alfa. La
  pasada final queda en 5,5 MB y el halo en 2,75. Pide `EXT_color_buffer_float`;
  sin ella, media flotante como antes. `?bufer=medio` vuelve a lo de antes para
  comparar: en el techo y el piso, que no se mueven, la diferencia media es de
  0,1 a 0,3 sobre 255, y con el contraste por cuatro no se ve un escalón;
- el lienzo, **sin profundidad**: sólo recibe el cuadro plano de la pasada
  final. No entraba en la cuenta, pero se reservaba igual. Con `?sinpost` la
  vuelve a tener;
- la profundidad de la pasada final queda en 24 bits: con 16, las líneas del
  contorno pelearían el z-buffer.

60 fps, 28 llamadas y 0,8 ms, como antes.

El búfer del carrusel era entonces la tira topada en 2,4 millones de píxeles,
9,2 MiB; desde el 2026-12-18 es el de la lente, topado en 4 millones (unos 15
MiB, ver el apartado del carrusel), y esta medida no se volvió a correr. Sus portadas no entran: se suben cuando el panel
se ve, y la medida no baja hasta ahí. El tope vale por contexto, porque cada
uno tiene su memoria y su `Context Lost`: `medir-vram.mjs` sale con error si
alguno se pasa.

La pasada final y su profundidad estaban desde antes del halo; las cuentas
anteriores (los "21 MB") no las veían. **A dpr 2 los búferes cuadruplican**: en
un teléfono es donde hay que mirar el tope, y queda en
[`pendientes.md`](pendientes.md).

### Cuero, chapa perforada y la torre al otro lado (2026-12-14)

*Mismas condiciones que la de abajo: build de producción, Blender parado, GTX
1050 Ti, 1600×900 a dpr 1, vista de inicio.*

| | fps | ms de render | llamadas | triángulos | texturas en la placa |
|---|---|---|---|---|---|
| Resolución completa | 60,1 | 0,8 | 28 | 264.024 | 15,6 MB |
| CPU ×4 | 60 | 4,3 | 28 | 264.024 | |

**Dos llamadas más, de 16 a 18 en el espacio:** cada textura que se repite es
una malla aparte (`sup_cuero`, 2.656 triángulos de la silla gamer, y
`sup_chapa_perforada`, 12 de la espresso). Las dos son de 4 px por cm: el
cuero, 256 px para 64 cm, pesa 26 KB en el `.glb`; la chapa, 64 px para 16 cm,
1 KB. En la placa suman 0,1 MB. Los 160 triángulos de más salen de los conos de
la isla y del set gamer rearmado. El `.glb` pasó de 5,45 a **5,51 MB**.

Una primera medida dio 53 fps: había arrancado un Blender de otra sesión en el
medio. Con Blender parado vuelve a 60. Antes de medir, `tasklist | grep -i blender` tiene que salir vacío.

### La luz en charcos, con conos y halo (2026-12-14)

*Build de producción con sólo el preview corriendo y Blender parado, GTX 1050
Ti, 1600×900 a dpr 1, vista de inicio. `medir-fps.mjs` y `medir-vram.mjs`.*

| | fps | ms de render | llamadas | triángulos | texturas en la placa |
|---|---|---|---|---|---|
| Resolución completa | 60,2 | 0,6 | 26 | 263.864 | 15,5 MB |
| CPU ×4 | 60,2 | 2,9 | 26 | 263.864 | |

La luz nueva está en [`escena.md`](escena.md#la-luz-se-junta-en-charcos).
**Una llamada más, la de los conos:** una sola malla `cono` para todas las
lámparas, 288 triángulos, que no se dibuja hasta que termina la entrada.

**El halo son dos búferes de media resolución** en RGBA de 16 bits: a
1600×900, 800×450×8 bytes cada uno, **5,5 MB** entre los dos. Hasta el 2026-12-14 `medir-vram.mjs`
no los veía —tampoco el búfer de la pasada final—: contaba texturas, no render
targets. Son cinco pasadas de pantalla completa a un cuarto de los píxeles
(umbral, y desenfoque horizontal y vertical dos veces) y no movieron el
render; la pasada final lee el halo una vez por píxel, no en cada una de las
nueve lecturas de FXAA. Los búferes van a la mitad del tamaño CSS: a dpr 2
pesan lo mismo que a dpr 1. La paleta de brillos con fuerzas es una textura flotante de 48×4: nada.

`cuarto.glb` bajó de 5,70 a **5,45 MB**: con casi nada de relleno el atlas de
luz tiene más zonas oscuras parejas, y comprime mejor.

### Los muebles propios (2026-12-12)

*Build de producción con sólo el preview corriendo y Blender parado, GTX 1050
Ti, 1600×900 a dpr 1, vista de inicio. `medir-fps.mjs` y `medir-vram.mjs`.*

| | fps | ms de render | llamadas | triángulos | texturas en la placa |
|---|---|---|---|---|---|
| Resolución completa | 60 | 0,5 | 25 | 263.576 | 15,5 MB |
| CPU ×4 | 60 | 2,0 | 25 | 263.576 | |

Las once piezas que eran de terceros se modelaron de nuevo
([`escena.md`](escena.md#el-estudio-es-la-portada)) y el estudio salió más
liviano: **137.960 triángulos contra 159.351**, y `cuarto.glb` de 6,1 a
5,70 MB. Las propias suman 46.600 triángulos sin pasar por el adelgazador; las
de catálogo, adelgazadas, pesaban más y se veían peor.

**Dos llamadas más, de 13 a 15 en el espacio:** el paño del pool y el acero
cepillado de la espresso son texturas que repiten, y cada una es una malla
`sup_`. Son de 256 px —23 y 25 KB en KTX2—: la placa pasó de 24 a 25 reservas y
el total no se mueve de 15,5 MB.

**La portada bajaba cinco modelos de la cabaña sin dibujarlos.**
`precargarEquipo` esperaba el sofá, la mesa ratona, el mate, el reloj y la
cafetera de `public/models/objetos/` también en el estudio: 660 KB en el camino
crítico para nada. Desde entonces sólo con `?cabana`, hasta que se retiró. Los
hitos de carga no se volvieron a medir.

### El atlas aprovechado y la gente en KTX2 (2026-12-01)

*Mismo build, placa y tamaño que abajo.*

| | fps | ms de render | llamadas | triángulos | texturas en la placa |
|---|---|---|---|---|---|
| Resolución completa | 60,1 | 0,8 | 23 | 284.967 | 15,5 MB |
| CPU ×4 | | 4,6 | 23 | 284.967 | |

**La gente ya va en KTX2.** Sus cuatro texturas de color eran WebP de 512 que
subían descomprimidos, 1,33 MB cada uno con mipmaps; en KTX2 UASTC llegan a la
placa como BC7 y son 0,33. El total bajó de 19,5 a 15,5 MB con las mismas 24
reservas. Se paga en la descarga —905 KB contra 209— y no se nota: a 9 Mbps la
escena toma color entre 11,1 y 12,4 s, contra 11,0 a 11,5 con WebP. Ver
[`personajes.md`](personajes.md#la-textura-de-color-viaja-en-ktx2).

**El atlas usa el doble de píxeles con la misma medida.** Del 2048² sólo el
14% caía adentro de algún triángulo: el margen entre islas salía de 7 u 8
píxeles y una letra del póster se llevaba casi la mitad —ver
[`escena.md`](escena.md#hornear-lo-que-costó)—. Ahora es el 32%, y la luz
tiene 1,5 veces más definición: el piso pasó de 3,6 a 2,4 cm por téxel y lo
chico de 2,5 a 1,65. El `.glb` subió de 5,9 a 6,1 MB, porque un atlas lleno
comprime peor.

### El estudio, loft con ciudad (2026-11-29)

*Build de producción con sólo el preview corriendo, GTX 1050 Ti, 1600×900 a
dpr 1, vista de inicio. `medir-fps.mjs` y `medir-vram.mjs`.*

| | fps | ms de render | llamadas | triángulos | texturas en la placa |
|---|---|---|---|---|---|
| Resolución completa | 59,9 | 0,7 | 23 | 282.731 | 19,5 MB |
| CPU ×4 | 60,1 | 3,3 | 23 | 282.731 | |

**El espacio duplica su presupuesto de triángulos y el cuadro sale en 0,7 ms.**
Confirma lo de siempre: lo que cuesta son las llamadas, no los triángulos. Son
13 mallas quietas, cada una con uno o dos muestreos de textura y ninguna luz.

**Adónde va la placa**, sobre 15,5 MB (2026-12-01):

| | MB |
|---|---|
| el atlas de luz, 2048² en KTX2 | 5,3 |
| las ocho texturas de superficie, en KTX2 | 5,9 |
| la gente, cuatro KTX2 de 512 | 1,3 |
| las pantallas, que se dibujan en un lienzo | 1,7 |
| la ciudad, 2048 × 512 en KTX2 | 1,3 |

Entera —4096 × 1024— la ciudad eran 5,3 y el total daba 23,5: se achicó
porque detrás del vidrio mojado no se nota. Con la gente en WebP la fila decía
5,6, en MB decimales; en las unidades del resto eran 5,3.

**KTX2 es lo que dejó subir la definición.** El atlas de 2048 sin comprimir son
21 MB; por eso antes viajaba a 1536. Se codifica con `ktx2-encoder`, en wasm:
no hace falta instalar KTX-Software. Ver
[`escena.md`](escena.md#las-texturas-en-ktx2-sin-instalar-nada).

### Con los v2 de vuelta (2026-11-11)

*Build de producción con sólo el preview corriendo, la misma placa, 1600×900 a
dpr 1, vista de inicio.*

| | fps | ms de render | llamadas | triángulos |
|---|---|---|---|---|
| Resolución completa | 60,1 | 2,5 | 193 | 358.901 |
| CPU ×4 | 59 | 13,8 | 193 | 358.901 |

Contra la medida sin ellos de abajo, los cuatro suman 8 llamadas, 128.512
triángulos y 5,4 MB de placa. Los 59 fps con CPU ×4 contra los 46,9 de
octubre, ahora con más cosas, apoyan la sospecha de abajo: aquello era el
servidor de desarrollo al lado.

**La placa se pasaba por la gente**, que entonces subía en WebP sin comprimir.
Desde el 2026-12-01 va en KTX2: ver arriba.

### Sin PS1 y sin personajes (2026-10-13)

*Build de producción, misma placa y mismo tamaño que abajo, vista de inicio, con
el servidor de desarrollo corriendo al lado. Entonces PS1 era opcional, con
`?ps1`, y apuntaba a 240 de alto; hoy viene prendido y apunta a 720 (`ALTO_PS1`; fue 360 y 540).*

| | fps | ms de render | llamadas | triángulos |
|---|---|---|---|---|
| A resolución completa, con FXAA | 60 | 3,2 | 185 | 230.389 |
| Con `?ps1` (240 px de alto) | 60,1 | 3,1 | 185 | 230.389 |
| Resolución completa, CPU ×4 | 46,9 | 18,7 | 185 | 230.389 |
| `?ps1`, CPU ×4 | 47,6 | 18,5 | 185 | 230.389 |

**Los píxeles no se notan; las llamadas, sí.** Dibujar 1600×900 en vez de
427×240 no mueve la aguja, ni con la CPU lenta: ahí el cuadro se va en
despachar 185 llamadas. Los triángulos bajaron 125 mil con los cuatro cuerpos
afuera, y las 9 llamadas que faltan contra las 194 de septiembre también son
de ellos: cada uno era su malla y su sombra. Los 47 fps con CPU ×4 contra los
54 de septiembre —y los 60 que se le habían medido a PS1— no son de este
cambio, porque con y sin PS1 dan lo mismo: conviene volver a medirlos sin el
servidor de desarrollo al lado.

El FXAA son nueve lecturas por píxel en la pasada que ya existía. MSAA sobre el
búfer de media flotante habría costado unos 70 MB de placa.

### Con foco, por fin (2026-09-25)

*Build de producción, Chromium manejado por Playwright —pestaña única y al
frente, así que `requestAnimationFrame` no se congela—, GTX 1050 Ti con ANGLE
D3D11, 1600×900 a dpr 1, los cuatro personajes puestos.*

| vista | fps | p99 del cuadro | llamadas | triángulos | ms de render |
|---|---|---|---|---|---|
| Inicio | 60 | 16,8 ms | 240 | 355.571 | 3,5 |
| Inicio, mouse moviéndose | 60 | 16,8 ms | 240 | 355.571 | 3,7 |
| Servicios | 60 | 16,8 ms | 118 | 237.118 | 2,3 |
| Equipo | 60 | 16,8 ms | 231 | 347.140 | 3,5 |
| Viajes de cámara | 60 | 16,8 ms | — | — | 2,7-3,3 |

Cero cuadros de más de 25 ms en todo el recorrido. **En esta placa el cuello no
existe.** Con la CPU emulada cuatro veces más lenta —una notebook de gama media—
cambia: Inicio 53 fps, Equipo **41**, el render sube a 16-18 ms y hay cuadros de
33 ms cada pocos segundos. Ahí sí manda **despachar 240 llamadas de dibujo**: con
CPU lenta dibujar pasa a ser casi todo el cuadro.

**La carga, en cambio, tiene un problema serio: los shaders.** Se compilan **83
programas** y el hilo principal queda trabado ~3,3 s en dos tandas: 1,8 s cuando
arranca el color (gente y objetos se hacen visibles y compilan de golpe) y 1,2 s
cuando la entrada cierra (`limpiarRevelado` recompila todo sin el efecto). Con
la CPU ×4, 7,9 s y una sola tarea de 2,6 s. Medido con un perfil de CPU: el
tiempo se va en `getUniforms`, que es donde three espera que el driver termine
de linkear.

A 9 Mbps: wireframe a los 0,9 s, color a los 7,8 s, 8,76 MB en 163 pedidos.

**Memoria de video en texturas: ~190 MB**, casi diez veces el presupuesto. La
cabaña no va en KTX2 como decía esta spec: es WebP (`EXT_texture_webp`), ~46 MB
descomprimida. La mesa de pool sola son 41 MB —31 texturas de 512², la mayoría
de bolas de 6 cm—, el atlas de luz 22 y la gente otros ~22.

### Los shaders se compilan en paralelo

*2026-09-25, mismo equipo. `node scripts/medir-carga.mjs`.*

| | antes | después |
|---|---|---|
| 9 Mbps: hilo trabado en total | 2.447 ms | **1.168 ms** |
| 9 Mbps: la peor tarea | 1.248 ms | **261 ms** |
| CPU ×4: la peor tarea | 2.041 ms | **366 ms** |

Tres cambios, y hacen falta los tres:

- **`Precompilar`, antes del barrido.** Con todo montado, `gl.compileAsync`
  manda a compilar la escena entera en paralelo (`KHR_parallel_shader_compile`)
  y el barrido espera a que avise. `compile` recorre también lo invisible, así
  que la gente y los objetos que esperan ocultos entran en la tanda.
- **Las variantes de después, compiladas de antemano.** Cerrar la entrada
  cambia la llave de todos los materiales y three recompilaba todo en ese
  cuadro: la tarea de 1,2 s. `conMaterialesLimpios` (en `revelado.ts`) cambia
  por un instante cada material por su versión final, se compila, y se
  devuelven; al cerrar, three encuentra los programas hechos.
- **Nada se muestra sin su shader.** La cabaña, cada objeto y cada persona
  quedan ocultos hasta que `useCompilado` avisa. Lo que llega tarde —los
  muebles del altillo, que ahora montan con la escena a la vista— compila sin
  trabar a nadie.

**Hay que compilar con un búfer puesto, y es una trampa.** La escena se dibuja
en el render target de `Post`, y three arma otro programa según el destino: a
un búfer, sin tone mapping y en espacio lineal. Compilado con la pantalla como
destino, cada programa salía distinto del que se usa y se tiraba. `compilar.ts`
pone un búfer de 1×1 mientras compila.

**Y cada objeto con su `<Suspense>`.** Los dieciocho colgaban de uno solo: el
sillón y las mesas esperaban al último mueble del altillo, y los del altillo se
pedían al montar, así que `precargarAltillo()` no cambiaba nada. Ahora los del
altillo montan con `escenaLista`, cuando se piden.

Lo que queda en las tareas largas es el parseo de los `.glb` y la subida de
texturas a la placa, que ocurre la primera vez que se dibujan.

### La memoria de video: de 151 a 21 MB

*2026-09-25. Medido con `scripts/medir-vram.mjs`, que intercepta las reservas
de textura en WebGL y descuenta las que se borran.*

| | antes | después |
|---|---|---|
| Texturas en la placa | **151 MB** | **21 MB** |
| `cabana.glb` | 1.518 KB | 1.382 KB |
| Objetos, juntos | ~3,6 MB | ~2,9 MB |
| Atlas de luz | 476 KB | 205 KB |

Tres cambios:

1. **Achicar para PS1.** A 240 de alto, como era entonces, una textura de 1024
   no aportaba nada:
   la cabaña va a 512, los objetos a 256 (la mesa de pool a 512, por el
   atlas), la gente a 512 y el atlas de luz a 1024.
2. **KTX2** (`scripts/texturas-ktx2.mjs`): viaja comprimida y llega
   comprimida a la placa —en ésta, BC7, 1 byte por téxel contra 4—. Los
   normal maps no se publican: con PS1 no se dibujan, y la cabaña tampoco
   publica rugosidad ni metal, porque el horneado la pasa a material sin luz.
3. **Nada se sube dos veces.** `useTexture` sube la textura apenas carga;
   configurarla después —espacio de color, `flipY`— la subía otra vez. El atlas
   y la gente se configuran ahora en su `onLoad`.

**Y así se baja menos que antes, no más.** KTX2 solo agrandaba la descarga
—estos WebP son chicos y un normal en UASTC pesa 342 KB—; achicado primero,
el total baja.

Las trampas de este cambio, que fallan sin avisar:

- **El `KTX2Loader` necesita el renderer antes de parsear.** Sin
  `detectSupport(gl)` no sabe a qué transcodificar y la textura no carga. Lo
  hace `prepararKTX2` al crearse el `<Canvas>`; por eso las precargas de
  objetos ya no corren al importar el módulo sino desde ahí.
- **La compresión por bloques pide múltiplos de 4.** Una de 512×341 —la madera
  de la cabaña, que era de 758×505— no sube y sale negra. El script lleva cada
  eje a potencia de 2: las UV van de 0 a 1, la proporción no importa.
- **`prune` borra el `TEXCOORD_1` del atlas de luz**, porque ningún material de
  glTF lo nombraba: lo usaba el horneado de la cabaña, ya retirado. Sin `keepAttributes:
  true` la cabaña salía negra. `publicar-cuarto.mjs` lo lleva por lo mismo.

**Los `.glb` publicados ya no sirven de entrada para los otros scripts**:
`adelgazar-objeto`, `atlas-materiales` y `preparar-objeto` pasan las texturas
por sharp, que no lee KTX2. Para volver a procesar algo se parte de su versión
WebP —en git, en el commit `501e0f0`— o de `origen/`, y `texturas-ktx2.mjs` va
al final.

### Menos llamadas y menos memoria en los objetos

*2026-09-25.*

| | antes | después |
|---|---|---|
| Llamadas de dibujo, vista de inicio | 240 | **194** |
| Mesa de pool: llamadas | 21 | **5** |
| Mesa de pool: memoria de video | 41,2 MB | **17,4 MB** |
| Objetos: memoria de video | ~103 MB | **78,5 MB** |
| CPU ×4, vista de inicio | 53 fps | 54 fps |

**Las 16 bolas del pool eran 16 materiales con una textura de 512² cada una.**
`scripts/atlas-materiales.mjs` pone sus colores en un atlas de 1024×512 —cada
celda recorta sólo la mitad de la textura que las UV usan—, les da un solo
material y las funde en una malla. Con celdas de 128×64 las bolas se veían
blandas de cerca y con costuras oscuras: al achicar se mezcla el negro que hay
entre las islas de UV. Con 256×128 no se distinguen del original.

**Y en los demás objetos, lo que ya compartía material se funde.**
`scripts/juntar-objeto.mjs`: el sillón de 15 a 3, la mesa en L de 18 a 4, el
setup de 35 a 32. Los nombres de las piezas se pierden, así que **no servía para
la cabaña**, cuyas mallas se buscaban por nombre.

**Con la CPU lenta mejoraba poco.** La cabaña seguía siendo unas 150 llamadas
de las 194, y dibujar era el 85% del cuadro. Lo resolvió el estudio, con 18.

### La carga: 33 MB de deploy y 10 s hasta ver la escena

*18 de septiembre de 2026, build de producción, red emulada a 9 Mbps con 70 ms
de latencia. Los hitos se miden mirando los píxeles, con `medir-hitos.mjs`.*

| | antes | después |
|---|---|---|
| `dist/` | 33 MB | **14 MB** |
| Bytes en la carga de la portada | 11,82 MB | **10,57 MB** |
| Escena con color | 10.321 ms | **7.918 ms** |
| Triángulos por cuadro | 441.395 | **355.107** |
| ms de render | 3,8 | **2,9** |

**17,1 MB del deploy eran archivos que no pide nadie.** Los `.fbx` de Mixamo y
Rodin seguían en `public/` después de que todo pasara a glTF, y Vite copia esa
carpeta entera a `dist/`: más de la mitad del sitio publicado era fuente muerta.
Fueron a `origen/`, que es donde va lo que no se sirve, y el 2026-12-26 salieron del repo.

**El lightmap de la cabaña llegaba último.** `cabana-luz.webp` son 476 KB y no
lo pide nadie hasta que `<Cabin>` monta, o sea cuando la cabaña ya bajó y se
parseó — con el caño lleno de gente y objetos. Llegaba a los **8,2 s**, con la
cabaña a la vista y sin su luz todo ese rato. Con el preload en `index.html`
llega a **380 ms**. El decodificador de Draco, igual: de 7,9 s a 216 ms.

> **El preload de una imagen lleva `crossorigin` igual que los .glb.** Se probó
> sin, razonando que una `<img>` no es una petición CORS, y el archivo se bajó
> **dos veces**: 476 KB a los 403 ms y otros 476 a los 8.659. El ImageLoader de
> three pide en modo CORS y el navegador cachea por modo. Es la misma trampa que
> ya está documentada para `as="fetch"`, con otro disfraz.

**Y los objetos del altillo bloqueaban la portada.** Los siete de la vista de
Equipo —1,4 MB— se esperaban antes de revelar, y no están en el encuadre con el
que abre la página. Sacarlos de la espera no alcanzó: `Objetos.tsx` los pedía
igual desde un `useGLTF.preload` a nivel de módulo, que corre al importar. **El
camino crítico no lo decidía `precarga.ts` sino ese bloque.** Se piden ahora
desde `precargarAltillo()`, cuando la entrada terminó.

**Los objetos traían geometría de catálogo.** `adelgazar-objeto.mjs` sobre los
más pesados: 259.813 → 168.207 triángulos, 35% menos, sin que se note a la
distancia a la que se ven.

| objeto | antes | después |
|---|---|---|
| sofá | 36.666 | 15.000 |
| setup gamer | 32.392 | 19.142 |
| mesa de pool | 24.842 | 14.560 |
| cafetera | 19.472 | 5.000 |
| silla gamer | 18.060 | 7.057 |
| reloj | 16.040 | 2.998 |

La cafetera Sanremo y el mate no bajan: tienen la malla partida en piezas
sueltas y `simplify` toca su techo de error antes que el objetivo.

> **Las llamadas de dibujo seguían en 240**, contra un presupuesto de 60, y
> quedaron así a propósito. `cabana.glb` tenía 98 primitivas con sólo 15
> materiales, y a primera vista `join` las bajaba a quince — pero las mallas
> de la cabaña se llamaban por su nombre desde `muebles.ts`, las anclas y los
> tests, y juntarlas los borraba. Juntar primitivas **dentro** de cada malla es
> seguro y no gana nada: ninguna repite material internamente (medido, 0).
> Mientras dibujar sea el 17% del cuadro y los fps estén en el techo, el costo
> de romper eso no se paga.

### Amueblar la planta baja: qué costó

*14 de septiembre de 2026, con `node scripts/medir-fps.mjs` sobre el build de
producción, ventana enfocada, GTX 1050 Ti.*

Entraron el juego de comedor —mesa y siete sillas—, la mesa de pool, dos
alfombras y una notebook. Son 1,5 MB más de assets y unos 57 mil triángulos.

```
fps               60.2 ✔
llamadas/cuadro   257
triángulos/cuadro 451.231
ms de render      2,3 de 16,6 del cuadro  (14%)
```

**Dibujar es el 14% del cuadro y los fps están clavados en el techo de la
pantalla**, así que hoy sobra margen: el cuello no es la geometría. Los dos
números que quedaron por encima del presupuesto de arriba —triángulos y llamadas
de dibujo— vienen de antes de esta tanda y conviene leerlos como lo que son: una
tabla escrita cuando la escena tenía cuatro objetos, no una alarma.

Lo que sí se cuidó, porque es gratis: la mesa de pool bajó de 159.328 triángulos
a 24.842, las ocho sillas se deduplicaron en una sola malla de 3.060 —son la
misma silla siete veces— y se les sacaron los cuatro regatones a cada una, que
eran 32 llamadas de dibujo por piezas de un centímetro.

### Los polígonos del personaje no eran el problema

*30 de agosto de 2026, misma máquina y misma sesión.*

| modelo | triángulos | FPS |
|---|---|---|
| Iván, modelo viejo | 250.000 | 17,3 |
| Fabricio, modelo nuevo | 63.014 | 19,1 |

**Cuatro veces menos geometría movió el framerate un 10%.** Toda la hipótesis de
"bajemos polígonos y anda" era falsa.

### Dónde estaba el costo real

Hookeando `drawElements` sobre el canvas, con Iván en pantalla:

```
500.778 triángulos por frame
11 draw calls
```

Ese número es **el doble exacto** de los 250.000 del modelo. La escena dibujaba
el personaje dos veces por frame.

La causa era **`<ContactShadows>`**, la sombra suave del piso: re-renderiza la
escena completa a una textura en cada cuadro. No eran las sombras del `<Canvas>`
—el selector nunca las tuvo activadas— sino ese componente.

Con solo 11 draw calls, el problema tampoco era la cantidad de objetos.

### El personaje se dibujaba cinco veces

*31 de agosto de 2026.*

El FBX de Rodin trae los cinco LOD del cuerpo entero en el mismo archivo y
nada elegía uno: se dibujaban los cinco, superpuestos.

| | antes | después |
|---|---|---|
| Triángulos de Fabricio | 63.014 | **32.524** |
| Mallas *skinned* por frame | 5 | **1** |

Las mallas *skinned* no son sólo geometría: cada una recalcula sus vértices
contra el esqueleto en cada frame. Cuatro de esas cinco cuentas no se veían.

Esto también corrige el número de arriba: **los 63.014 con los que veníamos
comparando eran la suma de los cinco LOD**, no el costo de un personaje. La
comparación contra el modelo viejo de 250.000 medía otra cosa de la que
creíamos. Ver [`personajes.md`](personajes.md#las-manos-tenían-dedos-de-más).

### Las texturas de la cabaña, ya retirada

*31 de agosto de 2026, sobre el .glb comprado.*

| | original | 1024 + meshopt | **+ KTX2** |
|---|---|---|---|
| Archivo | 19,04 MB | 11,68 MB | **3,79 MB** |
| VRAM en texturas | ~138 MB | ~54 MB | **~10 MB** |
| Triángulos | 63.914 | 63.914 | 63.914 (sin tocar) |

**Trece veces menos memoria de video que el original.** KTX2 es lo que hace la
diferencia: la textura viaja comprimida *y* llega comprimida a la GPU. Un PNG de
1024x1024 ocupa 5,59 MB de VRAM; el mismo en ETC1S, 699 KB.

Los normal maps van en **UASTC** y no en ETC1S: son datos, no color, y con
compresión de color se ensucian.

Cinco texturas venían en 2048×2048, a 22,4 MB de memoria de video cada una. El
caso más absurdo: `t_magazine`, la revista de la mesa ratona, ocupaba **más
memoria de video que toda la geometría de la cabaña**.

Bajarlas a 1024 cortó la VRAM un 61%.

### La escena deja de dibujar cuando sale de pantalla

Como la portada 3D vive solo arriba, no hay razón para seguir gastando GPU
mientras la persona lee el contenido de abajo.

`usePausarFueraDeVista` usa un `IntersectionObserver` y pone el `<Canvas>` en
`frameloop="never"` en cuanto la escena se va de vista. Vuelve a `"always"` 200 px
antes de que asome, para que la primera imagen no aparezca recién cuando ya está
en pantalla.

**Pero la portada es `sticky` y nunca se va de vista**, así que en la práctica
la apaga el otro aviso: `publicarActo`, que manda el sitio cuando el panel la
tapa. El cierre por cuadraditos restaurado el 2026-12-21 llega a negro al 70%
del alto de la pantalla. Con `?ojo` los párpados se encuentran al 50% como
desde el 2026-10-13. La disolución es un lienzo 2D de aproximadamente 56 filas,
actualizado sólo al cambiar el avance del scroll o el tamaño. A 1440 × 900
son 90 × 57 píxeles de lienzo, estirados por CSS sobre el estudio. Ver
[`contenido.md`](contenido.md).

En el teléfono esto es la diferencia entre un sitio usable y uno que quema
batería. Y solo es posible porque el scroll **no** maneja la cámara: si la
moviera, el canvas tendría que renderizar todo el tiempo.

El timelapse de Equipo también se reproduce sólo mientras está a la vista.
El MP4 mide 960 × 540, dura 13,02 s y pesa 1,93 MB (medido con `ffprobe`
el 2026-12-21). Se repite con `loop`, usa `preload="none"` y un observador
lo pausa fuera de pantalla. Respeta la pausa manual y el arranque pausado
con movimiento reducido.

### Fuga de memoria en los personajes

`CharacterModel` clonaba la textura en cada montaje (`loadedMap.clone()`), lo
que fuerza a subir una textura nueva a la GPU, y nunca la liberaba. Unos 21 MB
por cada cambio de personaje. Arreglado: ahora hace `dispose()` al desmontar.

---

## Trampas

Cosas que ya nos costaron tiempo. No las repitan.

**`<ContactShadows>` sin `frames`.** Redibuja todo por frame. Si hace falta, va
`frames={1}` y `resolution={256}`.

**`shadows` en el `<Canvas>`.** Duplica el trabajo de geometría. En esta escena
la luz se resuelve con luces y materiales emisivos.

**`<Environment preset>` de drei.** Descarga un HDRI de un CDN externo. Si no
responde, el `<Suspense>` no resuelve nunca, el canvas queda **negro y sin un
solo error en consola**. Perdimos un buen rato ahí.

**Componentes de medición dentro del `<Suspense>`.** No se montan hasta que la
carga termina. Si algo se cuelga, el medidor tampoco corre y no te enterás de
nada. Van afuera.

**three ordena los opacos por `material.id` antes que por distancia.** Lo que
se crea primero se dibuja primero, esté adelante o atrás. El campo de afuera
—un disco de 130 m con `MeshStandardMaterial` y cuatro luces— se creaba antes
que la cabaña y se sombreaba entero debajo del piso, que después lo tapaba. Va
con `renderOrder={1}`: dibujado después, el piso ya está en el búfer de
profundidad y esos píxeles se descartan antes de sombrearlos.

**El GLB "converted" de Fab.** Fab ofrece el mismo modelo dos veces: el original
y uno reconvertido por ellos. El reconvertido pesaba **11 MB más** por el mismo
contenido. Bajen siempre el de la lista original.

**`gltf-transform` con estas texturas.** Los comandos `resize`, `optimize` y
`etc1s` fallan con `colourspace: parameter space not set`: es sharp, la librería
de imágenes que usan por dentro, que no digiere el espacio de color de este
modelo. Renormalizar las texturas no alcanza, el error persiste.

Se resolvió esquivando sharp:

- **Redimensionar:** extraer con `gltf-transform copy` a `.gltf`, redimensionar
  aparte y reempaquetar.
- **KTX2:** [`scripts/texturas-ktx2.mjs`](../scripts/texturas-ktx2.mjs), que
  llama a `ktx` directo y arma el `.glb` con la API de gltf-transform.

```bash
node scripts/texturas-ktx2.mjs entrada.glb salida.glb
```

Necesita [KTX-Software](https://github.com/KhronosGroup/KTX-Software) 4.4+ en el
PATH. En Windows no está en winget: se baja el instalador del release oficial.

---

## Lo que falta hacer

En orden de impacto esperado:

La cola ordenada está en [`pendientes.md`](pendientes.md).
Lo de rendimiento, en corto:

1. Decidir qué pasa en teléfonos de gama baja, con métricas.
2. **La placa a dpr 2.** La escena ocupa 29,0 MB a dpr 1; los búferes crecen
   con los píxeles, y en un teléfono hay que medirlos.

---

## Cómo medir

**Triángulos y texturas de un archivo:**

```bash
pnpm dlx @gltf-transform/cli inspect public/models/escena/cuarto.<hash>.glb
```

Para FBX, un script con el `FBXLoader` de three recorriendo la escena y sumando
`geometry.index.count / 3`.

**Lo que se dibuja de verdad por frame:** hookear `gl.drawElements` y
`gl.drawArrays` sobre el canvas y contar durante un segundo. Es la única forma
de saber si algo se está dibujando dos veces.

**FPS:** contar frames con `requestAnimationFrame`. **Con la ventana enfocada**,
o el número no vale nada. `scripts/medir-fps.mjs` lo hace con su propio
navegador.

**La carga:** `scripts/medir-carga.mjs [url] [mbps] [latencia] [cpu]` da los
hitos, las tareas largas del hilo principal y cuántos shaders se compilan.

**La memoria de video:** `scripts/medir-vram.mjs [url]` suma lo que se reserva
en la placa, recorriendo las tres vistas. Contar por los archivos miente: un
WebP chico se descomprime entero y una textura sin uso nunca se sube.

**La resolución de la luz horneada:** `node scripts/medir-texeles.mjs [archivo.glb]`
da los téxeles por metro de lo que se ve desde cada lugar de `estudio.ts`, sin
navegador. Sin argumento, mide el estudio publicado.

---

## Peso del bundle

*31 de agosto de 2026.*

| | antes | después |
|---|---|---|
| Bundle inicial | 1,27 MB (364 KB gzip) | **207 KB (66 KB gzip)** |
| Chunk del 3D | — | 1,08 MB (302 KB gzip) |

three.js y sus amigos son casi todo el peso. Si viajaran con el código del
sitio, el texto no aparecería hasta terminar de bajarlos.

*2026-09-25:* el chunk del 3D había crecido a 1,22 MB (347 KB gzip). Sin el
cargador de FBX —ya no queda ningún `.fbx`— baja a **1,17 MB (332 KB gzip)**.

`Portada.tsx` carga la escena con `lazy()`, así el contenido se lee enseguida y
el estudio llega cuando llega. Mientras tanto se muestra la cortina en el espacio
que la escena va a ocupar, para que no haya salto de layout.

---

## La entrada

### El plano descubre el estudio completo

El primer cuadro en color ya tiene el aspecto definitivo. El plano en blanco
y negro se dibuja aparte, con su propia profundidad. Un único frente de
cuadraditos lo retira desde el centro. Así se ven juntos el cuarto, el equipo,
la ciudad tras los vidrios, las luces y las sombras. Ningún material del
estudio cambia de transparencia ni de programa cuando termina la entrada.

Las aristas blancas se suavizan a la escala de la pantalla, sin la trama ni
el filtro de píxeles muertos de la escena PS1. La onda se calcula en el centro
de cada cuadrado sobre la obra. Conserva el ritmo de las dos ondas originales,
el desfase de cada celda y los cinco grises. La curva depende de la superficie
para que la perspectiva se lea también en el piso. En las caras verticales,
la cresta empieza en 0,54 y aporta la mitad del brillo antes de modularlo
por celda. Así los claros de la onda dejan suficientes cuadrados encendidos
para seguir el arco entre ventanales. Aclarar sólo los grises dejaba grupos
aislados. En piso y techo la cresta sigue empezando en 0,67 y cada celda
conserva toda su variación. La escala de gris lineal es 0,48 en las paredes
y 0,30 en las caras horizontales. Las crestas avanzan aunque la red tarde.
Con movimiento reducido quedan quietas y se omite el barrido.

La precarga y el plano avanzan en paralelo. Se espera al montaje y la
compilación de los integrantes y a la subida de las texturas del cuarto.
La descarga de un cuerpo por sí sola no garantiza que esté en su puesto y
con la primera pose puesta. El fallo de un modelo queda aislado.

El plano tiene un mínimo de 2,1 s desde que se monta y el barrido dura
0,64 s, con un paso máximo de 50 ms por cuadro. Si el contorno falla o no
llega en 12 s a la vista se omite, sin mostrar el estudio a medio preparar. Si falta
un personaje una vez preparado el cuarto, se esperan sus archivos mientras
haya progreso. Tras 20 s visibles sin un byte, se omiten sólo los pendientes
para que la portada se pueda usar y no aparezcan después del barrido.

**Medición en Chromium y GTX 1050 Ti.** A 1920 × 1080, el plano entero
con su propia profundidad llevaba el contexto del estudio a 35,7 MB de
pico. Dibujando por franjas en la misma textura de un canal y con profundidad
de 16 bits, el pico bajó a 31,3 MB. Cada franja usa hasta 1,5 MiB. La
proyección y el reloj son los mismos en todo el cuadro. Por encima del área
de Full HD se reduce la resolución del plano conservando su proporción.

`scripts/probar-entrada.mjs` demora la textura de Iván al menos 9,5 s. En la
espera comprueba que los cuadrados de las paredes y el piso se muevan y que la
máscara siga sin vidrios ni cuerpos. Con `?entrada=0.5` tienen
que verse ambos y quedar líneas blancas en los bordes. También comprueba el
cierre sin líneas en móvil con movimiento reducido cuando se habilita el menú.

### Cómo entraba el estudio con su primer plano propio (2026-12-09)

Pedido de Fabricio, mirando basement: sacar los puntos blancos del cursor, que
en la carga no se vea ningún objeto ni modelo, y que las líneas no sean una
cuadrícula "porque sí" sino el seguimiento del espacio. Lo que sigue más abajo
es la historia de la cabaña, que se retiró el 2026-12-16. Antes de separar
el plano del render del estudio, la entrada funcionaba así.

- **El plano es un archivo aparte y chico.** `cuarto-contorno.glb` (38 KB) trae
  tres mallas: `contorno`, las aristas de la obra; `obra`, sus triángulos; y
  `vidrios`. La obra va en negro con los cuadraditos (`materialPlano`) y tapa
  las líneas de atrás; el vidrio, negro y sin trama. Monta de entrada, sin
  esperar a `cuarto.glb`, y abre la cortina: el plano se ve mientras bajan los
  6,4 MB del estudio.
- **Sin rayado.** La grilla de 50 cm se fue: quedan las aristas que el espacio
  tiene —marcos, vigas, pilares, cocina, biblioteca— y el conducto, que al ser
  redondo usa un umbral de 10° (`UMBRAL_DE`). Las tapas de las mesas, que son
  mobiliario, quedan fuera (`FUERA_DEL_PLANO`). 1.629 segmentos.
- **El estudio no se dibuja hasta que el frente arranca.** `Cuarto` lo deja
  invisible mientras `entrada.progreso` es 0 y sus materiales entran en modo
  `aparece`: detrás del frente, opacos y enteros; delante, descartados. El plano
  hace lo contrario. Así ningún mueble tapa una línea, que era lo que se veía:
  siluetas negras de sillas y de la mesa de pool sobre la grilla.
- **El `discard` vuelve, pero acotado.** Lo usan `aparece` y `plano`, sólo
  mientras dura la entrada; `limpiarRevelado()` lo saca. Con el estudio oculto
  durante el plano no hay nada que sombrear de más, y el barrido son 0,9 s.
- **Los cuadraditos del plano no siguen la luz.** La obra es negra y no tiene
  atlas, así que el brillo va fijo (`BLOQUES_PLANO`). Para recuperar "dónde da
  la luz" habría que publicar la obra con una luz chica propia.
- **Las texturas se suben de a una durante el plano** (`gl.initTexture`, una por
  cuadro). Todas juntas en el primer cuadro del barrido eran un tirón.
- **El rastro del cursor se sacó entero**: el lienzo, su textura y la lectura
  por fragmento. Lo que más abajo habla de él es historia.

Medido en desarrollo con `scripts/ver-entrada.mjs`: el frente arranca a los
4,0 s y la entrada cierra a los 5,2, igual que antes.

### La cabaña, como entraba

*31 de agosto de 2026. La cabaña ya no está; queda como historia.*

La portada baja **12,16 MB** de modelos, y eso con dos de los cuatro personajes
puestos. Antes aparecía todo junto y de golpe. Ahora la carga no se tapa: **se
muestra**, en tres tiempos.

**1. El oscuro.** El `<Canvas>` abre en `#070d16`, el mismo color que ya pintan
el `<html>` y la cortina de `Portada`. No hay pantalla de carga sobre el canvas:
la única que queda cubre la bajada del chunk de JS, y es del mismo tono, así que
el pasaje no se ve.

**2. El contorno.** La cabaña dibujada en líneas blancas, con la cámara ya en su
lugar. Son 176 KB contra los 1,54 MB del modelo con textura, así que llega mucho
antes: el wireframe se sostiene mientras el resto todavía baja. Eso no es un
detalle de implementación, es el efecto.

El contorno se rehace con `pnpm run hornear:contorno`, y va **después** de
`comprimir-cabana.mjs` (script retirado con la cabaña): lee el `.glb` que se publica, no uno intermedio. Hay
que rehacerlo cada vez que cambia `OCULTAR` — el que estuvo publicado un tiempo
dibujaba en líneas los palets del altillo y los papeles de la mesa, muebles que
la escena ya no muestra.

**Y una parte de esas líneas no son aristas del modelo: están trazadas.** La
cáscara interior de la cabaña son **179 triángulos para todo** —cuatro planos
enormes— así que `EdgesGeometry` no tiene de dónde sacar nada y el wireframe
salía siendo muebles flotando en el vacío, con las paredes, el piso y el techo
en negro. El detalle de los tablones vive sólo en la textura.

Así que `hornear-contorno.mjs` se lo dibuja: toda cara grande se raya cada 50 cm
**en dos direcciones** —los dos ejes del suelo si es horizontal, alturas más el
eje horizontal que no es el suyo si es vertical— y el segmento se recorta al
volumen construido, para que el plano no se escape por el deck. Son las líneas
de un plano de arquitecto, no aristas.

**Rayar en una sola dirección no alcanzaba para que se leyera la superficie.**
Las verticales salían con tablones y nada más: una pared quedaba como un rayado
horizontal, sin forma de saber dónde terminaba ni a qué distancia estaba. Un
plano cruza las dos direcciones, y es el cruce lo que lo hace leer — con la
grilla completa la pared tiene fugas que van al punto de vista y el ojo la ubica
sola en el espacio.

> **Y la caja del recorte era la de los muebles, no la del cuarto.** Los números
> salían de `lugares.ts` —la unión de las cajas de los muebles: dónde hay cosas,
> no hasta dónde llega el edificio—. Medido: **`sm_walls` tenía 118 caras
> grandes y aportaba cero segmentos**, o sea una pared entera del A-frame sin
> una línea. En pantalla, un lado del encuadre cubierto de cuadraditos sin nada
> debajo.

La cáscara **de afuera** aporta sus aristas pero no se raya (`SIN_RAYAR`). El
A-frame tiene dos pieles separadas por el espesor del muro, y rayando las dos
aparecían dos grillas encimadas y corridas entre sí: el doble de líneas, moiré
en lo escorzado y el plano vuelto una malla sólida. Desde adentro esa pared no
se ve nunca.

**3. El revelado.** El render real se come el contorno en cuadraditos, desde el
centro de la pantalla hacia afuera. Cada bloque entra apagado y toma su color en
los cuadros siguientes.

**Y el contorno se va con ella.** Al terminar la intro no queda nada encima del
render: ni las líneas ni los cuadritos. Estuvo al revés durante un tiempo —el
plano seguía dibujado sobre la cabaña iluminada, como un plano de arquitecto
encima de la foto— y con las dos cosas a la vista Fabricio lo decidió así:
"sacar cuando tiene color los cuadraditos y las líneas". El plano es de la
**carga**, y su gracia es que termina.

**El plano dibuja la cabaña y nada más.** No lleva los muebles, ni los objetos,
ni la gente: "las líneas no las pongas en los objetos, sólo en la geometría de
la cabaña". Antes entraba todo, y la estufa sola aportaba 2.455 segmentos —más
que el techo y las vigas juntos— con la arquitectura perdida en el medio. Con
la lista reducida a paredes, vigas, techo, piso, escalera y baranda quedan
**12.339 segmentos en 176 KB**.

**Y una parte de esas líneas no son aristas del modelo: están trazadas.** La
cáscara interior de la cabaña son **179 triángulos para todo** —cuatro planos
enormes— así que `EdgesGeometry` no tiene de dónde sacar nada: el detalle de
los tablones vive sólo en la textura. Sin esto el wireframe era una escalera
flotando en el vacío, con las paredes, el piso y el techo en negro.

El rayado está descrito arriba. Lo que vale repetir es el recorte: **cada
segmento se recorta al volumen construido**, aristas incluidas. Sin él
`sm_porch` —que es el piso de la planta baja **y** el deck, hasta x 7,29—
dibuja medio jardín alrededor del cuarto.

**Y el paso del rayado dejó de ser el del tablón.** Eran 28 cm para que sobre la
cabaña ya pintada las líneas acompañaran el veteado en vez de pelearse con él —
un argumento que valía cuando el plano se quedaba encima del render. Hoy
`CONTORNO_RESIDUAL` es 0: el plano se va entero con el color y nunca llega a
convivir con la madera, así que lo único que importa es cómo se lee solo sobre
el negro. A 28 cm, con las dos direcciones rayadas, no se leía: era una malla
sólida, con las líneas del piso cada 25 px a cuatro metros y más juntas todavía
en lo escorzado. Medio metro deja el negro entre línea y línea, que es donde se
ven los cuadraditos.

**Lo que puebla el lugar aparece con el color, no antes.** La gente, los
muebles y los objetos no se dibujan en líneas ni en bloques: entran cuando el
barrido los alcanza. Dos cosas hubo que arreglar para eso. Una, sacarles las
líneas propias que `agregarAristas` les colgaba. La otra es más sutil: un
material transparente **escribe profundidad igual que uno opaco**, así que
mientras el barrido dibujaba a la gente con alfa 0 seguían tapando todo lo de
atrás — eran siluetas negras con forma de persona comiéndose el plano. Se
resuelve apagándoles `depthWrite` mientras dura la entrada y devolviéndolo
después, junto con `transparent`.

**Al terminar se recompila el shader.** `limpiarRevelado()` deja todo con su
material de siempre. No es prolijidad: la versión que se saca tenía un
`discard`, y un `discard` **desactiva el early-Z** de la GPU —la optimización
que evita sombrear píxeles que después quedan tapados—. En un interior, con
paredes detrás de paredes, eso se paga en cada cuadro para siempre. Lo caro que
también se va es el triplanar por fragmento.

**Ojo con el caché de programas de three, que acá muerde.** La llave por omisión
es `material.onBeforeCompile.toString()`: el **texto** del callback. Si dos
variantes comparten ese texto y se distinguen sólo por variables capturadas en
el closure, three reusa el programa ya compilado y el GLSL nuevo no llega nunca
a la placa. En pantalla eso es que no pasa nada, sin un solo error. Se resuelve
con `customProgramCacheKey`, que en `revelado.ts` devuelve el modo.


La gente empieza a bajar apenas hay cabaña, no cuando el revelado termina: son
12,16 MB, y esperar al final los hacía aparecer cinco segundos tarde.

### Cómo está hecho el revelado

No hay dos renders ni un pase de postproceso, y **no hay `discard`**. Cuando la
cabaña llega, sus superficies se pintan como **plano de arquitecto**: fondo casi
negro con bloques encima. Después un frente barre desde el centro cambiando ese
plano por el render de verdad.

Los bloques tienen tres propiedades que costaron encontrar:

**Van en coordenadas del mundo, no de pantalla.** Es la diferencia entre que se
peguen a las paredes —siguiendo la perspectiva, más chicos a lo lejos— y que
floten por encima como una nube. La primera versión los hizo en pantalla y se
veía exactamente así.

**Y miden 7 cm en la pared, con tope en la pantalla** (2026-10-13). El tamaño
pasó por 18 cm, 7 y 1,2. Con 1,2 cm y una octava que los llevaba siempre a 5 px
del búfer salían parejos en todo el cuadro, y con PS1 eran 22 px de pantalla:
"muy grandes a comparación de la referencia". Medida la captura de basement,
allá crecen con la perspectiva —unos 9 px en una pared a media distancia, 33
en el piso de adelante—, así que `CELDA` vuelve a 7 cm fijos y la octava sólo
actúa fuera de `CELDA_MIN_PX` y `CELDA_MAX_PX`, 4 a 36 px CSS. Los 7 cm de antes
no eran esto: primero sin octava, con bloques enormes contra la cámara, y
después con una que los llevaba a 12 px en todo el cuadro.

**Van modulados por la luz real del fragmento**, con un factor **acotado a 1**.
Por eso el plano previo ya muestra el pozo de luz de la estufa y la sombra bajo
la escalera. Con un factor mayor que 1 la nieve —luminancia 0,9— saturaba todos
los bloques a la vez y el campo entero quedaba blanco.

> **El rastro del cursor se sacó el 2026-12-09.** Lo que sigue hasta "En
> escalones" queda como historia de por qué estaba hecho así.

**Se encienden cerca del cursor**, y lo que se enciende son **las mismas celdas
de la pared**: el rastro no tiene grilla propia. La tuvo —una de 14 px pegada a
la pantalla— y por ahí pasaba una franja blanca sólida en vez de un reguero de
cuadraditos: catorce marcas de 44 px de lado puestas cada 26 px se solapan y
tapan todo, y encima el trazo no seguía la perspectiva del cuarto como sí lo
hace el resto del efecto. Ahora la forma del rastro se mide en pantalla pero
**a quién enciende lo decide la celda del mundo**.

**Y el rastro es una textura, no una lista de posiciones** (2026-10-13). Eran
catorce marcas comparadas contra cada fragmento: catorce distancias por píxel,
y cada marca un cuadrado de 18 px del búfer puesto cada 14 —con PS1, 80 y 60 de
pantalla—, que se leía como sellos repetidos. `Entrada` dibuja el trazo en un
lienzo de 192 px de ancho que se oscurece un poco por cuadro y se sube como
textura sólo mientras tiene algo; cada celda lo lee **una vez y en su centro**,
llevado a la pantalla con la inversa del jacobiano, así prende entera o no
prende.

**Y se decide celda por celda contra su propio hash, no con un umbral fijo.**
Con el umbral fijo prendía siempre la misma proporción de celdas en todo el
ancho de la marca, así que el trazo tenía densidad pareja hasta el borde y se
leía como **un sello cuadrado**, sólo que agujereado — con los cuatro lados
rectos. Comparando el hash contra la fuerza, el centro prende casi todo y hacia
afuera cada vez menos: el reguero se desgrana en el borde y se deshace solo a
medida que envejece.

> Por lo mismo la caída del rastro volvió a ser suave, al revés de lo que decía
> el código. El corte duro estaba para que no fuera un degradado, y lo
> conseguía: lo que quedaba era el sello. La suavidad ya no pinta un degradado
> porque de ahí sale la *probabilidad* de que una celda prenda, y el grano se la
> come.

> **Y esa comparación necesita una guarda de fuerza.** `step(edge, x)` vale 1
> cuando `x >= edge`, así que con el cursor lejos —fuerza 0— toda celda cuyo
> hash diera 0 prendía en **blanco puro y para siempre**. Eran unos trescientos
> trazos blancos clavados en la pantalla, repartidos por toda la cabaña, que al
> lado de los cuadraditos que laten se leían como cuadritos estáticos.
>
> Costó encontrarlo porque no se parecía a lo que era: sobrevivía a apagar el
> contorno, a apagar el dither de la pasada final y a bajarle el techo de brillo
> al efecto, y el brillo máximo de un cuadradito —5/7 en lineal, 0,86 en
> pantalla, con el gris de entonces; desde el 2026-10-13 es 0,21— no puede dar
> blanco puro. El único camino que llega a 1,0 es el
> cursor. Se resolvió preguntándole a la escena qué objeto caía en esos píxeles
> (`window.__quePasaEn`, en `Diagnostico.tsx`) en vez de seguir suponiendo.
>
> El hash da cero seguido desde que la celda mide 1,2 cm: las celdas se numeran
> hasta unas 1.150 por eje, el `dot` del hash llega al orden de 90.000 y el
> `sin()` de un argumento así ya no tiene precisión en float32.

**Con el cursor quieto no queda nada.** El lienzo se apaga solo en
`RASTRO_VIDA` y se dibuja sólo cuando el mouse se movió, así que los cuadritos
blancos existen mientras la mano anda. Antes quedaba un cuño fijo bajo el
puntero, y uno en el centro de la pantalla al cargar la página: el puntero
arranca ahí aunque nadie lo haya tocado. Ahora el primer movimiento no se
dibuja —es el salto del centro a donde está el mouse—, ni uno de más del 20% del
ancho, que es el mouse saliendo y entrando del canvas. Medido sobre el plano
congelado, con la versión de marcas: 146 píxeles casi blancos al cargar, 1.072
moviendo el mouse, 79 un segundo y medio después de frenar.

**Cuánto del efecto es estático se puede medir**, y conviene: se capturan tres
instantes del plano congelado y se cuentan los píxeles claros que aparecen en
los tres. Con el bug daba 3.088 de 3.088 —el 100 %—; ahora quedan 307, que son
la luna por el ventanal.

> **Y el rastro va al final del todo, después de la luz y de los escalones.**
> Estaba antes de la modulación por luz, así que su blanco pleno se multiplicaba
> por el mismo factor que todo lo demás: de noche esta escena anda en 0,05 a
> 0,15 de luminancia, o sea que el reguero salía por 0,45 y **quedaba del mismo
> gris que los cuadraditos de fondo**. El efecto estaba escrito y no se veía, y
> el comentario del código decía que el blanco pleno era para el cursor mientras
> la línea siguiente lo apagaba.

**El ruido tiene tres capas, y hacen falta las tres.** La **ola**, que decide
dónde está la banda que avanza; un **hash por celda**, que deshace la banda en
cuadraditos sueltos en vez de una franja; y una **nube** lenta de 3,2 m, que
agrupa el efecto en manchas y deja el resto de la pared limpio. Sin la tercera
la ola barre la superficie entera de punta a punta y los cuadraditos salen
parejos por todos lados.

**Y cada celda se lleva su propio gris**, aparte de todo eso. Sin eso las celdas
vecinas caen en el mismo escalón, se fusionan, y en vez de píxeles quedan
manchones sólidos con borde de escalera.

**Los números se calibran midiendo la captura, no a ojo.** El histograma de
luminancia de un cuadro del plano dice en una línea lo que la mirada discute:

| estado | qué decía la medición |
|---|---|
| umbral 0,58 – 0,88 | **19,12 %** de la pantalla encendida, y **13,75 % en una sola franja de gris**: los cuadraditos eran todos del mismo tono, se fusionaban en manchones y las líneas del contorno quedaban debajo sin leerse |
| **umbral 0,68 – 0,90**, con nube y gris por celda | **9,99 %** encendido, repartido en cinco tonos: cuadraditos sueltos y las líneas por encima, que es el reparto de la referencia |

Se mide con `scripts/ver-entrada.mjs` y `?entrada=0`, que clava el barrido y
deja sacar la captura sin pelear con los tiempos de carga.

Y el reparto de la modulación por luz importa igual. Con el piso en 0,30 y el
techo en 0,52, los cuadraditos se juntaban **todos contra los bordes del
cuadro** —las paredes laterales, donde pega la estufa— y el centro de la escena
quedaba vacío: ahí la luminancia es 0,02, el brillo no llegaba ni al primer
escalón y la celda encendida se redondeaba a cero. Se leía como si el efecto
fuera un marco alrededor de la pantalla. Con 0,42 y 0,38 el relieve se sigue
leyendo y una celda de un rincón oscuro ya existe.

El código está en `revelado.ts`, inyectado con `onBeforeCompile`. Todo se mueve
desde un solo objeto, `entrada`, fuera de React: son unos 115 cuadros seguidos y
ninguno tiene por qué provocar un re-render.

> **Trampa cara.** En `onBeforeCompile` los `#include` todavía no están
> expandidos. Una guarda `shader.vertexShader.includes('objectNormal')` da falso
> siempre y desactiva la inyección en todos los materiales, sin un solo error en
> consola. Hay que preguntar por `'#include <beginnormal_vertex>'`.

### Las aristas se hornean

*De acá hasta «Si el estudio no llega», los números son de la cabaña, ya
retirada; el camino es el mismo para el estudio. `cuarto-obra.glb` también se
lee con `dequantize()`.*

`EdgesGeometry` sobre la cabaña cuesta **entre 510 y 700 ms de hilo principal**
—medido con `scripts/medir-contorno.mjs`, con el JIT caliente y cinco corridas—
y no baja con el umbral, porque el costo es recorrer los 63.914 triángulos y no
cuántas aristas sobreviven. Medio segundo de freeze justo cuando tiene que
arrancar la animación es lo único que el efecto no puede pagar.

Así que se calcula una vez con `pnpm run hornear:contorno`. El umbral elegido es
60°, que se queda con la arquitectura y tira la malla:

| umbral | segmentos | gzip |
|---|---|---|
| 25° | 53.742 | 257 KB |
| 40° | 41.282 | 222 KB |
| **60°** | **21.192** | **129 KB** |
| 75° | 19.602 | 113 KB |

### La cámara arranca donde va

El ancla de un lugar sólo se puede resolver con la cabaña ya en la escena, y la
cabaña llega 350 ms después del contorno. Sin nada más, el wireframe se dibujaba
con la cámara en su posición de fábrica, **mirando al campo en vez de al
interior**. Por eso `lugarInicial` lleva `miraHorneada`: el mismo punto, medido
de antemano. Cuando el ancla resuelve da lo mismo y no se ve ningún salto.

### Tres trampas que costaron caro

**`dequantize()` antes de leer posiciones.** `cabana.glb` viaja con
`KHR_mesh_quantization`: sus posiciones son enteros y la escala que los devuelve
a metros vive en el nodo. Leer `accessor.getArray()` sin deshacer eso da
coordenadas de cientos de miles. El contorno horneado daba una caja de
X −238.187..199.100 y en pantalla aparecía diminuto al lado del origen.
La comprobación es comparar las cajas de los dos archivos: tienen que coincidir.

**Un `.glb` de líneas no trae `Mesh`.** Con `mode: LINES` el GLTFLoader devuelve
un `LineSegments`, que hereda de `Line` y **no** de `Mesh`. Un `traverse` que
busca `instanceof Mesh` no encuentra nada y el contorno no se dibuja nunca, sin
un solo error en consola.

**El `preload` necesita `crossorigin`.** El `FileLoader` de three pide con
`fetch()`, que usa modo `cors` aunque el archivo sea del mismo origen. Sin el
atributo el preload queda en `no-cors`, no coincide, y el navegador **baja los
archivos dos veces**. Con él, `cabana.glb` arranca a los 43 ms en vez de esperar
a que bootee el JS. Se comprueba con `performance.getEntriesByType('resource')`:
tiene que haber una entrada por archivo, con `initiatorType: "link"`.

> Ojo al medir esto: con la pestaña en segundo plano r3f no monta el árbol 3D, el
> loader nunca pide nada, y la doble descarga **no aparece**. Hay que medirlo con
> la pestaña activa o el resultado miente.

### Si el estudio no llega

A los 12 segundos a la vista (`ESPERA_MAXIMA` en `CabinScene.tsx`) se abre la cortina
aunque no haya llegado nada: sin eso, una red cortada dejaría la pantalla en
negro sobre un sitio que por lo demás anda. Si el `.glb` falla con un error, la
portada pasa a `PortadaPlana`.

**El barrido, en cambio, espera al estudio.** Hasta el 2026-12-18 la espera
también daba el estudio por cargado y arrancaba el revelado: con 4 Mbps el
barrido corría a los 12 s sobre nada y quedaban unos 8 s de azul liso, con los
huecos negros de los ventanales, hasta que el `.glb` llegaba (a los 22 s). Ahora
el plano en líneas sigue en pantalla hasta entonces y el barrido corre sobre el
estudio de verdad. Se ve con `LENTO=1 node scripts/mouse-en-carga.mjs`, que saca
una captura por segundo.

**Si el .glb cuelga sin fallar** —una conexión que se queda quieta, no un 404—
no hay error que atrapar y el plano en líneas quedaba para siempre: sin menú, sin
pool y con la resolución de la carga. `cargaColgada.ts` cuenta los pedazos del
estudio que llegan (un aviso en el `onProgress` del cargador de `useGLTF`) y,
cada segundo con la pestaña a la vista, cuántos van sin un byte nuevo. Pasados
45 s a la vista y con 20 s quieta, `CabinScene` pasa a `PortadaPlana`, la
misma de cuando no hay WebGL: el nombre, qué hacemos y el resto del sitio entero.

**No es un reloj, y por la trampa de abajo.** A 1 Mbps el estudio terminó de
bajar a los 87 s, sin colgarse: un tope de 60 s lo habría tirado a la portada
plana justo antes de llegar. Mientras lleguen bytes se espera lo que haga falta,
y con la pestaña oculta no cuenta, porque el navegador no baja nada. Apenas
el .glb terminó de bajar (lo dice Resource Timing) se deja de vigilar: parsear,
transcodificar el KTX2 y armar los atlas no avisan progreso y no son la red. Lo
que sí puede engañarla es un servidor que tarde más de 20 s en mandar el primer
byte; y si el estudio llega justo después de pasar a plano, queda la plana hasta
recargar. Medido con
`scripts/carga-colgada.mjs`: con el .glb colgado pasa a plano entre los 45 y
los 50 s; con `MBPS=1` no pasa nunca y entra el estudio.

**Y lo que espera a la cabaña tiene que esperarla de verdad.** Hasta el
2026-09-25, `useAncla` se rendía a los 24 intentos (6 s) aunque la cabaña no
estuviera, y el respaldo era la caja de **la escena entera**, luna incluida. La
cámara se iba a y 21,3 —diecinueve metros sobre el techo— y como el ancla ya
estaba "resuelta", no volvía nunca. En pantalla: la luna sobre el campo, para
siempre, sin un error. Pasaba con 4 Mbps, un 4G común: la cabaña llegaba a los
14 s. `useCaja` tenía lo mismo con los carteles. Ahora ninguno cuenta intentos
mientras no hay cabaña, y lo que llega con la entrada ya cerrada —la cabaña
incluida— entra sin el shader de la intro. Verificado a 4 y a 2 Mbps.

Y quien pidió `prefers-reduced-motion` no ve la intro: la escena ya está puesta.

## Estudio y ropa PS1 del 21 de diciembre

En la GTX 1050 Ti, Chromium con foco, 1600 × 900 y DPR 1, la muestra de
`medir-fps.mjs` dio 360 cuadros en 6 segundos, 37 llamadas, 188.844
triángulos por cuadro y 1,1 ms de render en la vista inicial.

A 1366 × 768, tras recorrer los seis lugares, la cafetera, el estante y
los pósters, `medir-vram.mjs --notebook` midió 18,4 MB de texturas y
10,0 MB de búferes para el contexto del estudio. El total de 28,4 MB
queda bajo el presupuesto de 32 MB por contexto. Los proyectos usan
otro contexto de 7,0 MB. La memoria de las mallas queda fuera de esta
medición de texturas y búferes.
