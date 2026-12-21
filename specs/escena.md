# La escena

> **La portada es el estudio**: ver
> [El estudio es la portada](#el-estudio-es-la-portada). La cabaña A-frame,
> portada hasta el 2026-11-28, se retiró del código el 2026-12-15. Su historia
> entera —el modelo, la luna, los muebles de terceros, sus medidas— está en
> `git show dbb7a91:specs/escena.md`.

## Qué queremos

Un loft de esquina de noche, en un octavo piso, visto **siempre desde
adentro**: ladrillo, hormigón y madera, con cocina, oficina y estar, y los
cuatro trabajando cada uno en lo suyo. Por los ventanales, la ciudad
lloviendo: el río, el puente Chaco–Corrientes y el centro.

La escena vive de los charcos de luz cálida de cada lámpara sobre un cuarto
oscuro, con la ciudad detrás del vidrio mojado. De basement se toma el oficio
—la luz horneada, los charcos, un cartel que brilla— y no el lugar.

---

## Decidido

### Las sombras son manchas, y es a propósito

No hay una sola sombra dinámica: el `<Canvas>` no lleva `shadows`. Está medido
que se pagan dos veces. La sombra del espacio viene horneada en el atlas.

Pero la gente no está horneada, y sin ninguna sombra las personas se leen
calcadas encima del piso en vez de paradas sobre él. Así que cada una lleva
**un degradado radial oscuro pegado al suelo** (`Integrante.tsx`): un
cuadrilátero por persona, cuatro en toda la escena. No sigue la forma del
cuerpo ni se mueve con la luz; a cambio no cuesta un segundo pase de render. A
la distancia a la que se ve la gente, la diferencia entre esto y una sombra de
verdad es mucho menor que la diferencia entre esto y nada.

### El look es PS1

*Decidido por Fabri el 2026-12-17*, con tres referencias de personajes de la
época: el estudio 3D va con temática PlayStation y la luz acompaña. **El look
PS1 viene prendido**; `?sinps1` devuelve el de basement, que se describe más
abajo y sigue entero en el código. Las perillas y las medidas de la imagen están
en [`imagen.md`](imagen.md#el-look-ps1-2026-12-17).

- **El búfer conserva la proporción del canvas.** `tamanoPs1` en `ps1.ts`
  limita el alto a 768 y el área según la memoria del formato de color.
  Con cuatro bytes por píxel, a 1366 × 768 se conserva el detalle nativo.
  Tanto en 1600 × 900 como en 1920 × 1080 el estudio se dibuja a 1365 × 768.
  El escalado conserva el píxel marcado. Con `?ps1=360` se puede comparar con
  una división entera de la pantalla.
  - *Primero fue 360.* Se probaron 240, 288 y 360 en 1080 (216, 270 y 360): a
    216 la gente no se lee. Fabri lo vio publicado y lo pidió más nítido: se
    probaron 360, 480 y 540. 480 no divide a 1080 en un entero y el píxel sale
    desparejo (`?entero=no` lo deja ver); a 540 la gente y las pantallas se
    leen y el escalón sigue a la vista. El 2026-12-20 pasó a 720: con 540, un
    monitor de 1440 daba 480 (×3), menos que uno de 1080. En 1080 y 900 no cambia.
- **Color de 15 bits con media trama**: 32 niveles y Bayer 4×4 en la grilla del
  píxel gordo, al 50% (`?tramaps1=1` es la entera): a 540 la entera se leía
  como grano en los oscuros. El halo, el grado y la trama se toman al centro de
  ese píxel.
- **Un grado propio en vez del tono**: exposición, hombro sobre el canal más
  alto, saturación y contraste (`gradoPs1` en `Post.tsx`). ACES lleva lo
  saturado al blanco, y acá lo saturado es el punto.
- **La luz horneada en bandas** (`inyectarLuzPs1`, en `luzPorZonas.ts`): ver
  "La luz PS1" en [`imagen.md`](imagen.md#la-luz-ps1).
- **Niebla de distancia**: de 6 a 26 m hacia el azul de la noche, con la
  `<fog>` de three, que ya pagaban todos los materiales. El vidrio y los conos
  son `ShaderMaterial` y no la llevan: la ciudad no se empaña.
- **Las texturas del estudio sin filtrar**, como las de la gente. Eligen el
  mipmap medio nivel más fino (`SESGO_RESTO`, `?mip=`): de lejos los pósters y
  los carteles se leen; a -1 la letra chica se rompe. El piso, al revés, medio
  nivel más grueso (`?sesgo=`), por sus juntas.
- **Los vértices en la grilla**, como antes.

**La textura afín existe pero viene apagada** (`?afin=0.4`, de 0 a 1). Se
probó entera: el piso son triángulos de varios metros, y los tablones cambian de
dirección en cada uno. Quieto se lee como PS1; con la cámara viajando, nada.

### Antes: el look de basement, hoy `?sinps1`

*Decidido por Fabricio el 2026-10-13*, con capturas de basement al lado: "un
estilo a esto debe quedar el renderizado y calidad". La escena vuelve a
dibujarse **a resolución completa**, con texturas filtradas y antialias FXAA en
la pasada final. Lo retro quedaba en la trama de puntos de `Post`.

*Cambiado por Fabri el 2026-12-12*, mirando láminas: el estudio va **sin trama
y con el tono `media`**. La trama cuantizaba todo el cuadro y se leía como
grano; en la referencia sólo la llevan el vidrio y los conos de luz. Las
medidas y las perillas están en [`imagen.md`](imagen.md).

Con PS1 a 240 px de alto, como fue hasta el 2026-12-17, todo lo que se medía
en píxeles del búfer salía cuatro veces más grande en pantalla: los cuadraditos
de la entrada medían 22 px contra los 9 de basement.

**Cuesta nada medible.** Medido el 2026-10-13, todavía con la cabaña: build de
producción, GTX 1050 Ti, 1600×900, 60 fps con y sin PS1, 3,1-3,2 ms de render.
Con la CPU ×4, 47 fps en los dos casos: el cuello eran las 185 llamadas de
dibujo, no los píxeles.

**La perilla es `ALTO_PS1`, en `ps1.ts`**: el alto al que apunta el búfer. Para
probar sin tocar código, `?ps1=360`; `?sinps1` o `?ps1=0` lo apagan. Lo que
hacía el efecto antes del 2026-12-17:

*Decidido el 2026-09-25 y vigente hasta el 2026-10-13.* PlayStation, en
`ps1.ts`, `Post.tsx` y `nitidez.ts` (que ya no existe: hoy la anisotropía se
pone en `Cuarto.tsx`):

- **La resolución de la consola.** La escena se dibuja a **240 px de alto** —la
  PlayStation era 320×240; acá se estira a lo ancho de la pantalla— y `Post` la
  agranda con `Nearest`: cada píxel de consola es un bloque duro. El menú y los
  carteles son HTML y siguen nítidos.
- **Color de 15 bits con trama.** 32 niveles por canal —los 5 bits de la
  consola— con Bayer 4×4, y la trama va en la grilla de los píxeles gordos, no
  de la pantalla.
- **Los vértices tiemblan.** Se redondean a la grilla de píxeles en el shader
  (`project_vertex`, parcheado una vez al importar): la consola no tenía
  precisión de subpíxel y la geometría saltaba al mover la cámara. Se ve con el
  paralaje del mouse.
- **Texturas sin suavizar**, con el téxel más cercano. **Con mipmaps, aunque la
  consola no los tenía**: allá las texturas casi siempre se agrandaban; acá, a
  240 de alto, lo lejano las achica, y sin mipmaps las telas
  hervían de ruido.
- **Sin normal maps.** La consola iluminaba por vértice. Leídos sin filtro,
  hacían un granulado blanco sobre las sillas y el sillón.

**El mapeo afín se dejó de perilla.** Es la textura que se deforma sin
perspectiva, lo más reconocible de la PS1 en un plano quieto. Pero depende del
tamaño de los triángulos, y una pared son triángulos de varios metros: se
dobla como papel. La consola lo disimulaba subdividiendo la geometría, y eso
acá sería rehacer el modelo. `?afin=` lo prende para mirarlo.

**Lo que se midió en píxeles se escribe en píxeles CSS.** Los shaders que
trabajan en `gl_FragCoord` dentro del estudio leen `escalaBufer`: píxeles
del búfer por píxel CSS. Lo escribe `Post`, y `Entrada` cuando no hay pasada
final (`?sinpost`). Así un número dice lo mismo con PS1 o sin él, mientras
entre en un píxel del búfer.

### La nitidez a lo lejos era anisotropía

*Vale con `?sinps1`.* Con PS1, que viene prendido desde el 2026-12-17, las
texturas van sin anisotropía a propósito (`texturaPs1`, en `ps1.ts`): ver
[El look es PS1](#el-look-es-ps1).

*"Lo de cerca se ve bien y lo de lejos se empasta"* tenía una causa concreta: la
anisotropía estaba puesta **sólo en la textura de las caras**, en
`CharacterModel`, y no en el espacio — que es el piso y las paredes, o sea la
mayor parte de los píxeles y justo las superficies que se ven en ángulo
rasante. Sin ella la GPU salta de nivel de mip demasiado pronto y el veteado de
los tablones se convierte en una mancha marrón a tres metros.

Se aplicaba a todo lo que trae un `.glb`, desde `nitidez.ts` (hoy ese archivo no
existe); con `?sinps1` el estudio la pone en `Cuarto.tsx` (8). **No cuesta memoria**: no cambia el tamaño de la textura,
cambia cuántas muestras toma al leerla.

La otra mitad del arreglo sí cuesta: la resolución subió de 0,65 a 0,8, un 51%
más de píxeles. Hoy está en 1 —ver `RESOLUCION` en `CabinScene`—, y medido el 2026-10-13
no es lo que frena: con la CPU lenta el cuadro se va en las llamadas de dibujo.

### Lo que se sienta manda sobre el mueble, y no al revés

**El cero de una pose sentada de Mixamo es el piso, no el asiento.** Se midió
sobre la malla ya deformada: en `pose-sentado` el vértice más bajo del cuerpo
cae en y 0,000 y la cadera en 0,513. O sea que los pies siguen apoyados y el
asiento es implícito.

Esto costó dos vueltas. Anclando la cadera al almohadón —que parecía lo
correcto— todo el cuerpo bajaba con ella y los cinco centímetros que hay entre
la cadera y la cola se los comía el sillón: se veía como alguien hundido en el
mueble. La regla que queda es que **el ancla de un puesto va al piso**, y lo que
se acomoda es el mueble.

**La tapa de un escritorio va a la altura de la mano más baja, no del
promedio.** `medir-pose.mjs` imprime el punto medio de las manos, y con ese
número una queda por encima y la otra adentro de la madera: en `pose-tipeando`
la izquierda cae en 0,675 y la derecha en 0,699. Y se teclea con los codos
altos —el codo queda más arriba que la mano—, así que con la tapa bajo la mano
todo el brazo pasa por encima del borde y no hay nada que cruzar. En el estudio
la mesa se construye desde la pose: ver
[El estudio es la portada](#el-estudio-es-la-portada).

**Y los objetos chicos no existen a esta distancia.** Un teléfono de 7 x 15 cm
mide tres píxeles: la pose del que mira el celular se leía como alguien con las
manos vacías. Vale para elegir poses —mejor una que no pida objeto— y, cuando no
hay otra, para elegir el objeto: una tableta de 11" con la pantalla encendida sí
se ve.

### El encuadre se calcula, no se adivina

Cada vista mira a un Empty del modelo —`vista_inicio`, `vista_servicios`,
`vista_equipo`— y se para a una `distancia`, `altura` y `giro` de ahí. No hay
coordenadas del mundo escritas a mano: el punto sale del modelo.
`miraHorneada`, que imprime `armar-cuarto.py`, sólo sirve para que la escena
abra encuadrada antes de que el estudio termine de cargar.

*Por qué:* un modelo puede estar en cualquier parte del espacio y con cualquier
escala, y moverse en Blender. Adivinar coordenadas es frágil.

**Cuidado:** las anclas se buscan dentro del objeto llamado `estudio`
(`NOMBRE_ESPACIO`, en `anclas.ts`), no en toda la escena. La caja de la escena
completa la infla cualquier cosa de más —con la cabaña fue la grilla de debug,
de 40 × 40— y la cámara se va lejísimos. Ya nos pasó.

### La cámara salta entre lugares fijos

**Seis lugares**, en `lugaresCuarto` (`estudio.ts`): inicio, servicios y
equipo, que abren su sección del sitio —elegir "Equipo" lleva la cámara a la
isla y no a un ancla de scroll—, y desde el 2026-12-17 tres rincones, gamer,
pool y cocina, que abren la de Inicio. Qué encuadra cada uno, el criterio y las
medidas, en [`camaras.md`](camaras.md).

Eran cinco, uno por sección, y el resultado era un desfile de primeros planos a
dos metros y medio de un mueble: todos parecidos y ninguno mostrando el lugar.
Tres vistas bien separadas cuentan mucho más que cinco pegadas.

La vista inicial mira el estudio desde la pared del frente, pasada la
biblioteca, baja y con 58° (hasta el 2026-12-18 era 60°, desde el rincón de la
biblioteca y con la cocina en cuadro), con la ciudad de fondo. Es lo que da profundidad y deja ver el piso, las paredes
y la ciudad de una sola vez, como en la referencia. Las otras son planos
cercanos: la persona a 330 px por metro o más.

Mirar a lo ancho de un interior, o apuntar a una baranda, deja la cámara contra
una pared o mirando al techo. Con la cabaña nos pasó dos veces.

**El FOV es de cada lugar** desde el 2026-12-17 (`Lugar.fov`): 58° en Inicio,
38–55 en los planos cercanos; antes eran 75 fijos. Cerrar el ángulo acerca a la
persona sin meter la cámara entre los muebles.

**En un teléfono en vertical el estudio va en una franja 16:9** (2026-12-18):
el lienzo es apaisado, centrado en la pantalla, y se ve el mismo encuadre que en
la PC. Antes el FOV se abría hasta 100° y aun así cortaba los costados; el
pedido fue verlo igual que en la computadora. `Lugar.parado` quedó en los datos
pero ya no se aplica; ver `specs/camaras.md`.

**El viaje entre lugares** dura según los metros, de 0,85 a 1,35 s, arranca y
llega quieto y va en arco por encima de los muebles, por debajo de las vigas;
la cámara se inclina un poco hacia donde gira. A la cocina también se viaja:
del 2026-12-17 al 18 fue una cámara fija y se entraba cortando. El primer
cuadro no se anima, para que la escena abra ya encuadrada. Con `prefers-reduced-motion`, todo es corte.

*Por qué así y no un recorrido libre:* controlamos exactamente qué se ve en cada
plano.

### El lugar lo elige quien mira, no el scroll

*3 de septiembre de 2026.*

El menú mueve la cámara, como siempre. Lo nuevo es que la escena **publica**
dónde está parada —`publicarSeccion`, en `sitio/seccionActiva.ts`— y el sitio
usa eso para decidir qué mostrar al bajar.

Se probó lo contrario, que el scroll fuera llevando la cámara de una vista a la
otra, y se descartó: convertía el espacio en un riel en vez de un índice.

**La barra del sitio también elige lugar** (2026-09-25). Publicaba la sección y
la escena no la escuchaba: con "Equipo" elegido abajo, la cámara y el menú de
arriba seguían en Inicio, y tocar "Inicio" arriba no hacía nada porque ya era el
lugar de la escena. `CabinScene` escucha `escucharSeccion` y se mueve; hay una
sola fuente de verdad.

### El menú de arriba

A la derecha, Inicio, Servicios y Equipo, y desde el 2026-12-17, separados, los
rincones Gamer, Pool, Cocina y Estante. Va centrado en la barra fija del sitio, con las
letras de la landing (`MenuLugares.tsx`); se recorre también con Tab y las
flechas. Hasta el 2026-12-17 fue una ventana de menú de PS1, con un cursor ▶ en
el elegido y el cartel escrito de a una letra, y su rayado de abajo era el de ese
panel. Ver [`camaras.md`](camaras.md#el-menú). A la
izquierda vivía el logo, que
apuntaba a `/ot-logo-reverse.svg` —borrado en `ab1b5b0`— y se veía como imagen
rota con el `alt` al lado; después, el rótulo de dónde estás parado
(`lugar.detalle`), que se sacó el 2026-12-03 porque sobraba a la vista; volvió
el 2026-12-17 como un cartel al elegir un lugar, y se sacó otra vez el
2026-12-20. El lector de
pantalla lo anuncia al cambiar de lugar.
Inicio pasó a la lista porque sin el logo no quedaba forma de volver desde el
teclado. Mientras carga, el menú es invisible **e `inert`**: antes se podía
tabular a botones que no se veían.

**El rayado del panel es el de basement, medido** (2026-10-13): una raya de
1 px CSS cada 8, subiendo hacia la derecha, gris al 5% y sin oscurecer lo de
atrás. Sobre una pared a 19 de 255 la de ellos sube a 47-51 y la nuestra a 53.
La anterior prendía 3 píxeles de cada 9 —con PS1, 2 de cada 4 del búfer— con
un 40% de negro entre rayas y la raya en 0,44, y se leía como una plancha
blanca tapando el lugar: era el tono, no la escala. El borde bajó de 0,6 a 0,4.
Con PS1 a 240 de alto, como era entonces, un píxel del búfer medía casi 4 CSS
y la raya no podía ser más fina: caía a uno cada 4, el período de antes con la
mitad de grosor.

### La cámara acompaña al mouse

Encima del lugar fijo hay un **paralaje suave**: la cámara se corre unos
centímetros hacia donde mirás y vuelve sola. No es cámara libre —el plano sigue
siendo el mismo— pero alcanza para que la escena se sienta viva en lugar de una
foto. Es lo que hace la referencia.

El desvío se aplica **perpendicular a la mirada**, no en ejes del mundo: así
funciona igual desde cualquier ángulo del espacio. Desde el 2026-12-17 son
**7 cm y sólo de costado** (eran 18, y 60% de eso hacia arriba): de cerca lo
que cuenta son los píxeles que corre a la persona, y subir y bajar una cámara
baja hamaca el piso. Encima, quieta, la cámara se balancea como una de mano:
1,2 cm y 0,25°. En todos los lugares, la cocina incluida.

### Los encuadres se ajustan a ojo, no a mano

`?ajustar` da control de cámara con el mouse y muestra en vivo los tres números
que lleva cada `Lugar` —`distancia`, `altura` y `giro`— para pegar en
`lugaresCuarto` y dejar ese lugar donde lo pusiste.

*Por qué existe:* afinar encuadres a ciegas no funciona. Quien mira la pantalla
ajusta en segundos lo que estimar a ojo no acierta nunca.

### No hay puntos flotantes sobre las cabezas

Los tuvimos y los sacamos, por dos razones:

- **Ensuciaban el plano.** La referencia no marca a nadie con un globo: deja que
  el espacio hable.
- **Costaban caro.** Eran siete `<Html>` con `occlude`, y `occlude` es un raycast
  por elemento y por frame contra toda la geometría: en la cabaña, 64.000
  triángulos. Era la causa principal del lag.

La navegación vive en el selector de lugares, que además es el menú del sitio.

### Los personajes son decorado

Nadie los controla. Cada uno tiene su animación en bucle y su lugar fijo. Ver
[`personajes.md`](personajes.md).

> **Estuvo vacía del 2026-10-13 al 2026-11-11**, mientras se hacían unos
> nuevos. Volvieron los v2 para mostrar el sitio: ver
> [`personajes.md`](personajes.md#antes-vuelven-los-v2-para-mostrar). Los
> puestos, las anclas y las poses se habían quedado, y se ocuparon solos.

> **Estuvo vacía del 2026-09-21 al 25**, mientras se intentaba rehacer a los
> cuatro desde las fotos. Volvieron los v2: ver
> [`personajes.md`](personajes.md#antes-vuelven-los-v2). Los puestos no se
> tocaron en ningún momento y se ocuparon solos.

### La velocidad de cada pose sale de cuánto dura su clip

*21 de septiembre de 2026.*

Las siete poses corrían todas a 0,55 de la velocidad de Mixamo, un número único
elegido mirando las largas. **Los clips no duran ni parecido:**

```
telefono  11,80 s      recostado   5,15 s      viendo      2,17 s
tipeando   8,25 s      sentado     3,52 s      durmiendo   0,87 s
cafe       7,62 s
```

Catorce veces entre el más largo y el más corto. Con un factor común, el que
duerme —0,87 s— repetía su ciclo **cada 1,6 segundos**: eso no es alguien
durmiendo en un sillón, es alguien jadeando. Una persona dormida respira cada
cuatro o cinco segundos, así que `durmiendo` pasó a 0,20 y su ciclo a 4,4 s.

El resto se queda en 0,55. El más corto que sigue es `viendo`, de 2,17 s, que a
0,55 da 3,9 s de ciclo — bien para alguien sentado y despierto.

Esa tabla es de los clips de Mixamo. `telefono`, `sentado` y `recostado` se
retiraron, y las que se ven hoy salen de `poses-mpfb.py` con su propia
duración:

```
cafe      5,00 s      jugando     5,00 s      viendo      6,00 s
tipeando  5,00 s      durmiendo   0,87 s  (Mixamo)
```

Va en `VELOCIDAD_POR_POSE`, en `CharacterModel.tsx`, que lista sólo las
excepciones.

Del 2026-12-12 al 2026-12-18 `tipeando` y `telefono` iban recortados
([los recortes](personajes.md#los-recortes)): `tipeando` dura 1,87 s y su
ciclo, a 0,55, eran 3,4 s.

Desde el 2026-12-18 las cuatro de los puestos son de `scripts/poses-mpfb.py`:
bucles cerrados de 5 s (`cafe`, `tipeando`, `jugando`) y 6 s (`viendo`), sin
recorte. A 0,55 dan unos 10 s por vuelta. Ver
[las poses a mano](personajes.md#las-poses-a-mano).

### Lo que la variación de las poses ya hace, para que nadie lo rehaga

Medido y revisado el 2026-09-21, porque *"se ven rígidos"* venía sonando a que
faltaba todo, y no es así:

- **Hay fundido entre poses.** `fadeIn(0.25)` y `fadeOut(0.25)`, y la primera
  pose entra sin fundido y ya aplicada con `mixer.update(0)`, para que no exista
  el cuadro en pose de reposo.
- **Hay variación por persona.** Cada uno arranca en un punto al azar de su clip
  y a una velocidad entre 0,9 y 1,1 de la suya. Sin eso, los dos que tipean
  tecleaban sincronizados como un espejo. Sólo en las poses compartidas: un clip
  propio cuenta algo y arranca en su principio (ver `specs/personajes.md`). Y
  hasta el 2026-12-20 el punto al azar se ponía antes del `reset()`, que vuelve
  el tiempo a cero: no se aplicaba nunca.
- **Los bucles cierran limpios.** Comparando el primer y el último fotograma de
  cada pista de rotación en los siete clips, la diferencia es **0,0° en los
  siete**. No hay salto al repetir: la rigidez no viene de ahí.

**Lo que falta es material.** Cada persona tiene exactamente un clip y lo repite
para siempre; el más largo dura 21 segundos ya ralentizado. Se arregla bajando
un segundo clip por puesto de Mixamo —una variante de la misma actividad— y
alternando entre los dos: el camino del cambio de pose con fundido ya está hecho
y andando, sólo hay que darle a qué cambiar.

**Para esto no hacen falta CC5 ni iClone.** Traen su propio esqueleto
`CC_Base_*`, y las siete poses apuntan a 52 huesos `mixamorig*` por nombre
exacto: abrirían un problema de remapeo para resolver algo que Mixamo ya tiene
resuelto y gratis.

---

## Abierto

**La pantalla de carga ya no existe como pantalla: la espera es el
espectáculo.** Negro, el espacio dibujado en líneas blancas, ondas finas de
cuadrados grises sobre las superficies y un frente que barre desde el centro
para dejar ver el estudio completo. Antes había un cartel que
latía diciendo "ENCENDIENDO LA CABAÑA", y eso era una pantalla de carga de las
de siempre puesta delante de la que sí queremos mostrar.

**Va en blanco y negro, y eso es una decisión.** Todo lo que se ve antes de que
el barrido empiece —el fondo del <html>, la cortina del DOM, el fondo del
canvas, las líneas del contorno y los bloques— está en negro, gris y blanco
puros. Antes estaba teñido con el azulado de la marca (`#070d16`, `#dce8f5`) y
el efecto era otro: el wireframe se leía como una escena nocturna a medio
dibujar en vez de un plano técnico, y el paso del hueco al wireframe se notaba
como **dos cargas seguidas** porque el fondo ya tenía color. El color entra
recién con el barrido. Detrás del plano, la noche ya tiene la luz definitiva.

**Se llegó a sacar entera y se volvió atrás el mismo día**, el 2026-09-03. Se
entendió mal un pedido: lo que había que sacar era la pantalla previa, no ésta.
Queda anotado porque el error costó una vuelta completa —desmontar los
componentes, sacar el preload del contorno, quitar el mínimo de carga— y todo
eso hubo que rehacerlo.

**Y el contorno se volvió a sacar, por el mismo malentendido**, también el
2026-09-03: quedó anotado como que "sobraban las líneas". No sobraban. Lo que
estaba mal es que las dos mitades del efecto entraban **separadas en el
tiempo**, y así ninguna de las dos se leía como lo que la spec pide.

El motivo era de peso, literalmente: con la cabaña, el contorno eran 218 KB
contra 3,79 MB del modelo con textura. Colgado de su propia carga, aparecía
mucho antes y se veían las líneas solas un buen rato; los bloques llegaban
recién cuando terminaba de bajar el modelo. Primero una cosa y después la otra,
cuando tienen que leerse como una sola imagen.

**Hoy el contorno trae las dos mitades.** `cuarto-contorno.glb` lleva las
aristas y la obra que pinta los cuadraditos, 38 KB, y monta de entrada
(`!escenaLista`, en `CabinScene`): líneas y bloques entran en el mismo cuadro
sin esperar a `cuarto.glb`. El preload del contorno está en `index.html`, y es
necesario: si esos 38 KB llegaran tarde, sería el contorno el que haría esperar
a todo lo demás. La gente monta con `cuartoListo` y queda invisible hasta el
barrido. El detalle, en [la entrada del estudio](#el-estudio-es-la-portada).

**Las aristas del espacio se hornean, no se sacan en vivo.** Sacárselas con
`EdgesGeometry` en el navegador le costaba a la cabaña entre 510 y 700 ms de
hilo principal.

**Las ondas del plano.** Los cuadrados de 7 cm quedan fijos en cada cara de la
obra. Se encienden enteros, cada uno con su desfase y su nivel de gris. El
patrón se curva en los ejes de la superficie. En la pared forma arcos y en el
piso se ve más tendido por la perspectiva. El vidrio queda limpio.
El contorno usa su propia resolución y líneas con
bordes suavizados. El plano se retira sobre la imagen final, después de
`Post`, para que el estilo PS1 se aplique sólo al estudio.

**Antecedente de la cabaña, 2026-10-13.** El reclamo:
"un segundo donde no se ve la cabaña y se ven líneas", los píxeles "muy grandes
a comparación de la referencia" y el rastro del cursor "mal optimizado y
replicado". Medido sobre la captura y arreglado en `revelado.ts`, `Entrada.tsx`
y `Contorno.tsx`:

- **Los cuadraditos tienen lado fijo en el mundo, 7 cm**, como allá: unos 9 px
  en una pared a media distancia y más de 30 en el piso pegado a la cámara. Sólo
  se duplican o se parten por octavas fuera de 4 a 36 px CSS. Antes medían 5 px
  **del búfer**, parejos en todo el cuadro: con PS1, 22 de pantalla.
- **Son una grisalla oscura**: el techo es 0,3 lineal y, con la luz y los
  escalones, el más encendido queda en 0,21, 0,50 en pantalla. Eran blancos y
  salían gris claro; en la referencia lo único blanco
  son las líneas y el rastro.
- **De canto se apagan.** Una pared vista casi de perfil estiraba la celda en
  una barra; ahora se mide cuán de frente se ve con el jacobiano y se apaga.
- **El rastro del cursor es una textura.** Eran catorce posiciones comparadas
  contra cada fragmento —catorce distancias por píxel— y cada una sellaba un
  cuadrado de 18 px del búfer cada 14, 80 y 60 de pantalla con PS1: se veían
  sellos repetidos. Ahora `Entrada` dibuja
  el trazo en un lienzo de 192 px de ancho que se oscurece solo, y cada celda
  lo lee **una vez y en su centro**, así prende entera o no prende.
- **Las líneas se cortaban en guiones** porque caen sobre la pared, a su misma
  profundidad, y un tramo ganaba y otro perdía. Van 0,3% más cerca de la cámara.
- **Y las borra el frente.** Se apagaban todas juntas a mitad del barrido, así
  que el centro ya en color tenía el wireframe entero encima. Ahora cada línea
  desaparece donde entra el color, con el mismo frente que el espacio.

**El rastro del cursor se sacó el 2026-12-09**, por pedido de Fabricio: "que se
saquen los puntos blancos al mover el cursor". Los cuadraditos y las líneas
quedan.

### El estudio es la portada

*Abierto el 2026-11-27, portada desde el 2026-11-28* ("reemplazala"). Pedido de
Fabricio: un espacio propio hecho en Blender, "parecido al de basement", con
cambios de cámara, los objetos que ya teníamos —sillón, mesa ratona, cafetera,
taza, mate, Mac, PC, sillas de trabajo— y los cuatro trabajando; que se pueda
tocar en Blender si algo sale mal, y que ande rápido con los trucos de allá.
Desde el 2026-12-15 es la única portada: ver **La cabaña se retiró**, más
abajo.

Lo que trababa a la cabaña era que **se armaba en código**: cada mueble se
corría a mano contra un modelo comprado, y un traspaso no se veía hasta abrir
el sitio. Acá todo se arma en Blender, donde se ve.

```bash
node scripts/preparar-cuarto.mjs        # gente con poses, en algo que Blender abre
blender --background --factory-startup --python scripts/ajustar-poses.py # sólo si cambió un cuerpo, una pose o un recorte;
node scripts/preparar-cuarto.mjs        #   y después preparar de nuevo, con el ajuste adentro
blender --background --factory-startup --python scripts/ciudad.py        # la ciudad de los ventanales; sólo si cambió
blender --background --factory-startup --python scripts/armar-cuarto.py
blender blender/salida/cuarto/cuarto.blend --background --python scripts/hornear-cuarto.py
node scripts/publicar-cuarto.mjs        # -> public/models/escena/cuarto.<hash>.glb
node scripts/hornear-contorno.mjs   # el plano en líneas de la carga
```

La vuelta entera son unos diez minutos en la 1050 Ti: armar y chequear, dos y
medio; hornear, tres y medio; publicar, uno y medio la primera vez.

Para tocar algo a mano: abrir `blender/salida/cuarto/cuarto.blend`, mover,
guardar, y correr `chequear-traspaso.py` sobre él antes de hornear. **Ojo:
`armar-cuarto.py` lo pisa**; lo que se toque a mano y se quiera conservar va
al script.

**El espacio.** Desde el 2026-11-29 es un loft de esquina de 16 × 10 m, con
cocina, oficina y estar, y la ciudad por los ventanales: ver
[la tercera vuelta](#la-tercera-vuelta-un-loft-y-la-ciudad-afuera). Arrancó
como un cuarto de 11 × 9 con una pared de tablas y una barra de café. De
basement se toma el oficio —charcos de luz cálida, un cartel que brilla, la luz
horneada— y no el lugar.

**Los muebles son propios.** Desde el 2026-12-12 no queda en el estudio ni una
pieza de terceros: las once que venían de `public/models/objetos/` se
modelaron de nuevo en `scripts/propios/`, y `armar-cuarto.py` y `cocina.py`
llaman a su `construir()` en vez de importar un `.glb`.

| carpeta | piezas | cómo se colocan |
|---|---|---|
| `propios/living/` | sillón, mesa ratona, puff | se arman en el origen; `puesta()` las lleva a su lugar |
| `propios/juego/` | mesa de pool, silla gamer, set gamer | `construir(nombre, lugar, giro, col)` |
| `propios/cafe/` | espresso, cafetera de filtro, taza, mate con termo, reloj | en el origen, mirando a -Y; `puesta()` |

Las tres devuelven la lista de sus objetos; las de `juego/`, con un Empty
primero. `propia()` y `puesta()`, en `armar-cuarto.py`, les ponen `ot_propia`
—el nombre del mueble al que pertenece cada malla— y lo que cada una pida de
`ot_resolucion` o `ot_tolerancia`. No llevan `ot_mueble`, que era lo que miraba
`adelgazar()` (hoy sacado): ya vienen con los triángulos justos, 46.600 entre todas. Las
texturas que repiten van a `texturas.py` como las demás —el paño del pool
(`pano`), el acero cepillado de la espresso (`acero_cepillado`), el cuero de la
silla gamer (`cuero`) y la chapa perforada del calientatazas
(`chapa_perforada`)—; sus tamaños están en
[Las texturas son PS1](#las-texturas-son-ps1). En la silla, las franjas rojas van con
el mismo cuero teñido: el horneado parte por material y las dos comparten
azulejo, una sola malla y una sola textura. El cuero viene contrastado porque tiñe casi negro y sin brillo horneado el
grano es lo único que lo dice. La laca de la cocina, el esmalte de la heladera
y el de la espresso fueron lisos hasta el 2026-12-17; ahora llevan `metal`. El
plástico sigue liso.
La pantalla del set gamer es `setup_pantalla`: como las de
los monitores, es un azulejo de las pantallas vivas y hornea su resplandor (6 W).
**La torre va a la izquierda del monitor** (+X, `TORRE` en `setup_gamer.py`):
del otro lado, la de *inicio*, que mira casi de canto desde -X, la tenía justo
delante de la pantalla viva. Sigue con el frente y sus ventiladores hacia -X,
así que desde *inicio* se ven los dos.

**El mueble de trabajo se construye desde la pose.** Se mide a los cuatro en
todos los cuadros de `tipeando` y recién ahí se hacen la mesa, el teclado y la
silla: la tapa bajo la mano más baja de los cuatro, el asiento bajo la cola más
baja, el respaldo detrás de la espalda más atrasada. Es la regla de
[Lo que se sienta manda](#lo-que-se-sienta-manda-sobre-el-mueble-y-no-al-revés),
sin adivinar números. Medido con los v2: tapa a 60,2 cm y asiento a 34,1 —la
pose de Mixamo sienta bajo—, y la mano más baja de cada uno queda entre 0,3 y
0,7 cm sobre las teclas. Desde el 2026-12-12 cada cuerpo va con su propio
esqueleto y [el ajuste](personajes.md#las-poses-son-de-otro-cuerpo) deja lo más
bajo de las manos de los cuatro a 64,0 cm: la tapa queda a 62,6, el asiento a
32,7 y la rodilla más alta (56,8) pasa 3,3 cm por debajo de la tapa.

**`chequear-traspaso.py` prueba a cada uno en cada puesto**, porque se
sortean, y dice qué parte del cuerpo entra cuántos centímetros en qué mueble.
Con el monitor, la notebook, el mate y la taza de verdad sobre las mesas, **ninguno de los 16
casos atraviesa nada**. **Las paredes no las miraba**: un mueble adentro del
ladrillo daba OK. Pasó el 2026-12-12 con el set gamer, que quedó 13 cm
adentro del frente con la pantalla tapada, por alejarlo de las manos midiendo
con la caja del monitor: la caja de un objeto girado dice de más (17 cm ahí).
Las medidas se toman de los vértices, y lo que va contra una pared se compara
con la pared. Desde el 2026-12-12 son cuatro chequeos, y
`informe.txt` trae los cuatro: cada uno en cada puesto contra los muebles (16
casos), cada uno contra su propio cuerpo y contra lo que lleva en la mano, en
cada pose (12), cada par de puestos con cualquiera de los cuatro en cada uno
(6), y los muebles de cada puesto contra las paredes (4). Los 38 dan OK.
Probado con un control: subir un teclado 2 cm y correr un respaldo 8 cm los
marca a los dos, en su puesto y en ningún otro.

**El de las paredes** (`chequear_paredes`) toma todo lo que no es obra a menos
de 1,5 m en planta de cada puesto y lo prueba punto por punto —los vértices y
una grilla de 3 cm sobre las caras grandes— contra el ladrillo, los pilares y
el hormigón; marca lo que entra más de 4 mm. **Mira sólo eso**: lo que está
lejos de un puesto —el pool, el reloj en su pilar— no lo prueba, y un mueble
entero del otro lado de una pared tampoco, porque ningún punto suyo cae
adentro. Con los controles: el set gamer
3 cm hacia el frente da `MAL` (la carcasa del monitor, 2,1 cm adentro de
`pared_frente`), y la mesa corrida un metro, sobre un pilar, también. La
primera pasada encontró uno de verdad: la mesada de la cocina entraba 1 cm en
un pilar del fondo.

**Los puestos son Empties** —`puesto_isla`, `puesto_sillon`, `puesto_gamer`,
`puesto_cafe`—, con el mueble colgado. El
sitio lee de ahí la posición y el giro de cada persona (`girarConElAncla` en
`estudio.ts`): moverlo en Blender mueve a la persona en la web. Un Empty sin
hijos resuelve como un punto en `resolverAncla`; antes daba null.

**El truco de basement: la luz no se calcula, se pinta.** `hornear-cuarto.py`
copia todo lo quieto en coordenadas del mundo, le arma un UV propio y hornea
con Cycles la luz directa y la rebotada. Bajaba de polígonos lo que venía de
catálogo —la San Remo traía 48.000 triángulos—; las piezas propias ya nacen
livianas y pasan enteras. En el navegador no hay ni una luz para
el cuarto: `Cuarto.tsx` pasa cada material a `MeshBasicMaterial`, que
multiplica texturas. Las únicas luces son las de la gente, que no está horneada
porque se mueve. Al principio color y luz iban juntos en una sola imagen; desde
la tercera vuelta
[van por separado](#la-tercera-vuelta-un-loft-y-la-ciudad-afuera).

*Contra la cabaña, como dato de cuánto se ganó al cambiar de portada:*

| | cabaña (hasta el 2026-12-15) | estudio |
|---|---|---|
| llamadas de dibujo del espacio | ~185 | **15** |
| triángulos | 71.000 | **137.960** |
| peso del .glb | 1,4 MB más 3 de objetos | **5,70 MB** |
| luces que calcula la placa | 4 | 0 (11 para la gente) |

Los triángulos pasan el presupuesto de 80.000 del espacio —94.600 son lo
chico: muebles, sillas, plantas, la cocina—, pero el cuadro entero, con los
cuatro, dibuja 263.576: abajo de los 350.000. Medido el 2026-12-12, con los
muebles propios; con los de catálogo eran 13 llamadas, 159.351 y 6,1 MB.

**Cuánto se adelgaza va por tamaño**, en `adelgazar()`: lo de menos de medio
metro baja a 800 triángulos y aguanta cualquier recorte, porque mide pocos
píxeles; lo mediano a 6.000, sin bajar del 20%; lo de más de dos metros a
10.000, **sin bajar del 40%**. Con el pool al 39% el colapso abrió las troneras
y se veía el piso a través de la mesa. Desde que los muebles son propios no le
queda a quién adelgazar —las piezas propias pasan enteras—; el camino
(`adelgazar()` y lo que lo rodeaba) ya no está en `hornear-cuarto.py`.

**El horneado sale con granulado y se limpia solo.** `use_denoising` de Cycles
vale para los renders, no para `bake`: con 64 muestras el piso salía manchado
como granito. Se pasa por el denoiser (OIDN) armando el compositor a mano —en
Blender 5 es `compositing_node_group`, no `scene.node_tree`— y **hay que
apagarlo después**: si queda prendido, cualquier render que siga devuelve el
atlas en vez de la escena.

**Lo que no está y hay que decidir:**

- **Zonas señalables.** Las de la cabaña (`Destinos`) se retiraron con ella.
  Desde el 2026-12-20 hay otras, cajas invisibles que llevan a cada lugar al
  tocarlas (`zonas.ts`, `ZonasLugar.tsx`): ver [`camaras.md`](camaras.md).
- **Las luces de la gente** (`CuartoLuces`) están puestas a ojo.
- **El camino de catálogo de `hornear-cuarto.py`** (`ot_mueble`,
  `uv_propio`, `adelgazar`) se sacó del script; `soldar` se queda, que lo usa
  `proyectar_plano`.

**La cabaña se retiró el 2026-12-15.** Se fueron `?cabana` y todo lo que sólo
ella usaba: su modelo, su contorno y su atlas de luz; los muebles de terceros
de `public/models/objetos/` (quedan sólo los propios, de la inspección:
`espresso-ot.glb` y, desde el 2026-12-20, los del estante y los pósters) y su paso en `preparar-cuarto.mjs`; `Cabin`, `Luna`, `Exterior`,
`Objetos`, `Destinos` y `Pantallas`; sus scripts de preparar y hornear; y los
créditos del pie. Su historia está en `git show dbb7a91:specs/escena.md`.

`index.html` precarga `cuarto.<hash>.glb` —el nombre lo pone `vite.config.ts`,
ver [`deploy.md`](deploy.md#caché)— y `cuarto-contorno.glb`.

**La entrada tiene su plano.** `hornear-cuarto.py` exporta aparte la obra sola
—paredes, piso, techo, vigas, ventanales con sus marcos, el conducto, la
cocina, la biblioteca, las tapas de las mesas: la lista es `OBRA`— en
`cuarto-obra.glb`, y `node scripts/hornear-contorno.mjs` le saca las
aristas y guarda con ellas los triángulos de la obra: 38 KB en
`cuarto-contorno.glb`. **Sin rayar** (2026-12-09): el plano lleva sólo las
líneas que el espacio tiene, y la obra en negro es lo que tapa las de atrás y
lleva los cuadraditos mientras `cuarto.glb` baja. Durante la carga no se ve
ningún mueble ni persona: el estudio entra con el frente. El detalle está en
[`rendimiento.md`](rendimiento.md#la-entrada). `Contorno.tsx` lo
dibuja. Los vidrios quedan negros durante la carga. La ciudad y la lluvia se
ven al mismo tiempo que los marcos de los ventanales, en el mismo barrido.

Hay que volver a correrlo cada vez que `hornear-cuarto.py` exporta la obra.

**La vista de inicio no va pegada a la pared.** Estuvo a 40 cm del frente y el
paralaje del mouse —18 cm— barría esa pared de lado a lado: en la carga parecía
que la cámara saltaba. Un metro adentro de la esquina ya se lee como lo que es.

#### La segunda vuelta: cada uno en lo suyo

*Pedido de Fabricio el 2026-11-28.* Uno en el sillón mirando la tele, otro en
la PC gamer, otro de espaldas haciéndose un café y uno en la isla; iMacs de
verdad, dos con MacBook al lado; pantallas con código que se mueve y un
reproductor de música; el pool contra la esquina pero con lugar para jugar; y
el estante lleno de cosas nuestras.

**Cuatro puestos, cuatro poses.** Cada `puesto_*` lleva su pose en `ot_pose`, y
`chequear-traspaso.py` prueba a cada persona en cada puesto **con la pose de ese
puesto**. El sitio lee la acción de `puestosCuarto`, en `estudio.ts`, que tiene
que decir lo mismo.

| puesto | pose | cómo se acomoda |
|---|---|---|
| `puesto_isla` | `tipeando` | la mesa, el teclado y la silla se hacen a la medida de la pose, como antes; las otras tres mesas quedan con la silla corrida |
| `puesto_sillon` | `viendo` | el asiento, el respaldo y el frente del sillón **se miden tirando rayos** contra el modelo; gana el tope más exigente entre la espalda, las pantorrillas y los talones, y se hunde lo que haga falta para que los pies pisen la alfombra, hasta 5,8 cm, que es lo que cede un almohadón |
| `puesto_gamer` | `jugando` | la silla gamer va a su escala real, así que la persona sube a la silla (asiento a 52,3 cm) y la mesa (81,1 cm), el teclado del set y un apoyapiés (21,6 cm) se hacen a esa altura; detrás de las teclas el set sube hacia el monitor, así que se aleja de las manos lo que pida el chequeo, y si contra la pared no le queda lugar, el que se corre es el puesto y la mesa sale más honda. Con el set propio no hace falta ninguna de las dos cosas (0,0 cm y 0,0 cm) y su fondo queda 0,9 cm delante del ladrillo: el informe lo dice |
| `puesto_cafe` | `cafe` | de pie frente a la espresso, a la mitad de la máquina y con las manos 3 cm antes |

**Desde el 2026-12-19 los muebles tienen medidas reales y fijas**, y cada
clip propio se hace contra ellos (ver [el reparto fijo](personajes.md#el-reparto-fijo-cada-uno-en-su-puesto-con-su-clip)).
Lo de la tabla de arriba queda para las poses compartidas.

| puesto | medidas |
|---|---|
| `puesto_isla` | escritorio de 74 cm, asiento a 46; la cadera 22 cm detrás del borde (`medida_del_puesto`) |
| `puesto_gamer` | mesa de 75 × 60; la silla 2 cm atrás y 5 cm más baja por el pistón (asiento a 47); apoyabrazos 6 cm más bajos; apoyapiés de 10 cm, 52 cm adelante; mouse inalámbrico, sin cable |
| `puesto_sillon` y `puesto_cafe` | en su lugar fijo, sin medirse contra la pose |
| `banqueta_1`, la del medio de la isla de la cocina | corrida 40 cm de la tapa (`BANQUETA_CORRIDA`, en `cocina.py`) y girada para que una pata quede al frente: ahí se sienta quien hizo el café, de espaldas a la isla |

**El chequeo de traspasos cuenta el reparto fijo.** `armar-cuarto.py` sigue
probando a los cuatro en los cuatro puestos, pero sólo suma como `MAL` a quien
le toca ese puesto (`REPARTO`, espejo de `REPARTO_FIJO` en `reparto.ts`), con
su clip propio. Los demás pares salen con `--` y *fuera del reparto*: usan la
pose compartida, hecha contra los muebles de antes, y sólo se ven con
`?reparto=`, que es de desarrollo. Entre puestos se mide con quien le toca a
cada uno. Sin reparto (`ot_puesto`), todo cuenta como antes.

El pistón de `silla_gamer.py` (`baja`) baja todo menos la estrella y las
ruedas: el caño entra en la base.

Desde el 2026-12-18 `cafe` y `jugando` son poses propias, hechas contra estos
muebles: en la espresso la derecha agarra el portafiltro y la izquierda tiene la
taza bajo el pico; en la PC gamer, la derecha en el mouse y la izquierda en
WASD. Ver [las poses a mano](personajes.md#las-poses-a-mano). Hasta ese día
`puesto_cafe` usaba `pose-telefono.glb` con una tableta en la mano, y la PC
gamer, `tipeando`.

**El chequeo daba traspasos que no existían.** Con los muebles de catálogo
—el sillón, la silla gamer— marcaba pies veinte centímetros adentro del sillón
que en la foto estaban delante. Esas mallas no cierran, y "la normal de la cara
más cercana mira para afuera" se equivoca. Ahora un vértice está adentro sólo
si además lo rodea el mueble: cinco de seis rayos, uno por eje, chocan con él.

**Con los v3 la PC gamer no entraba.** El mueble se hace para el peor caso de
cada medida, y las manos más bajas (las de Fabricio, a 62,0 cm de la raíz)
quedan sólo 5,3 cm arriba de la rodilla más alta (la de Joaquín, 56,7). Ahí
tienen que entrar el vidrio, el teclado mecánico del set y algo de aire. La mesa
ahora sube lo que pidan las rodillas —4 mm de aire bajo un vidrio de 5 mm— en
vez de los 2 cm fijos de antes, que con los cuerpos nuevos dejaban un muslo
adentro de la tapa o las teclas adentro de una mano. Además, Nilo lleva los pies
más atrás que los otros: la silla gamer va 13 cm detrás de la cadera y no 10, y
la estrella de las sillas de la isla está girada 36° para que una pata apunte
entre los pies.

**Las computadoras y el estante se modelan en Blender**, en `scripts/utileria.py`:
monitor de 24" de bisel fino, teclado en cuña, mouse y notebook de 13",
tocadiscos, vinilos con tapas inventadas, pato de goma, joystick,
una consola portátil genérica, el peluche de Kaneki, cubo Rubik y suculentas.
El cartel `</>` se retiró al dejar sólo piezas inspeccionables en la biblioteca.

La notebook de las mesas 1 y 3 va a la izquierda del monitor y de cara a la silla:
el giro sale de dónde está, `atan2(x, f)`, unos 36°. Hasta el 2026-12-20 iba a
−25°, 61° corrida, y a Iván le daba la espalda casi de perfil. Él tipea en el
teclado suelto, que no se movió.

**Lo que cuelga de las paredes** (pedido de Fabri del 2026-12-18) se arma en
`scripts/colgados.py`: los pósters y el neón del logo.

- **El neón.** Sobre la heladera decía "OT WEB" en letras que brillaban; a
  Fabri le quedaba feo. Ahora va el logo, sin una letra: los dos triángulos de
  `Marca.tsx` en chapa pintada, separados 3 cm del ladrillo con bulones, y
  sobre cada uno su caño de vidrio de 22 mm doblado siguiendo el borde —tres
  vueltas en el grande, una en la astilla—, con las esquinas en arco, grampas,
  el manguito negro donde se juntan los electrodos y el cable al
  transformador. Mide 1,15 m de alto. La luz que le tira al cuarto es como la
  de antes: un área de 30 W (eran 32).
- **Los pósters** son siete y salen todos de una sola imagen, `posters`, de
  512 × 512: cada uno toma su rectángulo (`POSTERS`, en `texturas.py`) y no se
  repite. Cada uno va en su marco a inglete —nogal, grafito, blanco o latón—
  con el papel hundido 14 mm. Los de los pilares y el del machón llevan una luz
  de cuadro de latón: sin ella quedaban a oscuras entre dos ventanales. Los de
  Michael Jackson y Soda Stereo también la llevan.
  - **Dos son propios, de programación**. El bucle diario y "OT" en binario
    usan Taragüí, la letra pixel del estudio. El certificado amarillo se retiró
    de la pared y del inventario. Las láminas se dibujan en
    `scripts/posters/lamina.html` y los saca `scripts/posters.mjs` con el
    navegador, llevando cada píxel al color más cercano de la paleta del
    póster: sin eso el borde de la letra queda suavizado.
  - **Cinco son de artistas y son imágenes de terceros**: The Beatles, Michael
    Jackson, Nirvana, Justin Bieber y la tapa del primer disco de Soda Stereo.
    Los eligió y los mandó Fabri el 2026-12-18 (Soda, el 2026-12-20), sabiendo
    que no son propias; los originales están en
    `origen/posters/`. Es la única excepción a "todo propio": el de Bieber se
    había ido el 2026-12-17 con el resto de lo que nombraba a terceros, y
    volvió por este pedido. Van recortados a 128 × 192 y en 24 colores con
    trama, con el negro levantado a 0,16: un póster de fondo negro en un rincón
    se leía como un agujero en la pared. El de Michael Jackson, con fondo azul
    marino casi negro, se veía oscuro igual: va con el negro a 0,26 y con su luz
    de cuadro, como los de los pilares (pedido de Fabri del 2026-12-19). Soda
    va cuadrada, de 256 × 256 en la lámina y 84 cm en la pared: es el más grande.
  - Dónde van: Soda Stereo en el paño de ladrillo entre los dos pilares del
    frente, sobre una estantería baja de nogal con libros, discos y un potus
    (`estante_frente`); el bucle de café centrado sobre la mesa gamer; Michael
    Jackson junto al pool, donde iba un cuadro; Nirvana, The Beatles y el
    binario en los pilares del fondo; Bieber en el machón de al lado del sillón.
  - En ese paño iban antes cuatro de programación —"Hola, mundo", el 404, los
    atajos y el grafo de git— y en el de al lado de la biblioteca un cuadro
    abstracto que el pilar tapaba desde el pool. Fabri los sacó el 2026-12-20:
    eran "cuatro cuadros juntos sin motivo".

**El reloj es un regulador gótico** (2026-12-20, elegido por Fabri). Cuelga del
pilar de la izquierda de la puerta, el que se ve desde el pool, con la base a
1,55 m. Mide 1,09 m de alto y 0,40 de ancho, y es diseño propio en ese estilo:

- La caja es alta y angosta, de roble casi negro (`roble_oscuro`).
- Abajo tiene gotas torneadas. La puerta de vidrio tiene un arco ojival y un
  trébol calado, y detrás se ven el fondo de terciopelo y el péndulo de latón.
- Arriba van la esfera clara con números romanos (IIII en el 4) y agujas caladas
  clavadas en las 10:09, columnas torneadas a los lados y de remate un frontón
  con rosetón, crestería y tres pináculos.

Se arma en `propios/cafe/reloj.py`. El péndulo va suelto (`ot_suelto`, nodo
`suelto_pendulo`) para que el sitio lo haga oscilar: ver `specs/vida.md`.

**Los libros y las tapas de disco**, el mismo día. Los libros son de tela gastada,
en tonos apagados, y el lomo viene de tres maneras: dos filetes dorados, una
etiqueta oscura o una faja clara. Las tapas inventadas se imprimen a cuatro
tintas de una paleta, con una composición —un sol suizo, bandas, un retrato a dos
tintas o anillos—, el título en renglones y el círculo gastado del disco. Antes
eran un degradé al azar con una figura y se leían como relleno (`libros`, en
`mobiliario.py`; `tapa_de_disco`, en `utileria.py`).

**Los objetos de la biblioteca, sueltos** (2026-12-20, para la inspección). El
tocadiscos, el pato, la consola, la cámara y el rubik salen además como
`.glb` propios en `public/models/objetos/estante-<id>.glb`, cada uno con su
`.json` de caja y triángulos. Se hacen con `scripts/objetos-estante.py`, que usa
los mismos constructores y nombres que `biblioteca()`, y se empacan con
`scripts/propios/cafe/empacar-objeto.mjs`. Cada uno lleva una textura de 512² con color, oclusión y
una luz suave de arriba; el metal va a 0. Están en metros, apoyados en y 0, y el
frente mira a +Z, como la espresso. Al sacarlos aparecieron dos errores de los
constructores, que valían también para el estudio: la pantalla de la consola
estaba hundida en el cuerpo inclinado, y la lente de la cámara era un disco
gris sin vidrio. Después la inspección marcó tres más, que se arreglaron en sus
constructores: el brazo y la cápsula del tocadiscos flotaban sobre el disco y las
perillas apenas tocaban la tapa; el rubik tenía astillas donde las pegatinas, al ras,
peleaban con la cara del núcleo, y ahora son 26 piezas biseladas con ranura; los
ojos del pato eran discos chatos sueltos de la curva y ahora apoyan en la cabeza,
con su brillo. El estudio los tiene desde el horneado del 2026-12-20.

Los siete pósters también salen sueltos, como `poster-<cual>.glb`, con
`scripts/posters-sueltos.mjs`. Usan el marco, el ancho y el perfil de
`posters()`, pero el papel no sale de la lámina horneada: se toma la imagen
original a 1024 px del lado largo, y los de programación se capturan de
`lamina.html` a 8×. El marco va pintado en una franja de la misma textura.
Además de la caja, el `.json` dice dónde va cada uno en el estudio:
`posicion`, en coordenadas de three, que es (x, z, −y) de Blender, y
`rotacionY`. La luz de cuadro no viaja con el póster, porque es del estudio.

`objetos-estante.py` también saca, a 1024², el mate de Equipo (sólo el mate),
la cafetera de goteo y una taza de latte nueva (`propios/cafe/taza_latte.py`).
La taza es de gres carbón moteado y tiene plato y cucharita. La rosetta es una
imagen dibujada con numpy, que la espuma lee por su propio UV, `arte`. La taza
va en el lugar de la taza roja de la barra, que en el estudio sigue igual. Los
lugares salen de `cuarto.blend`: la matriz de una pieza de cada objeto.

Los dos pósters de antes, `poster_ot` y el `poster_hola` de letras en relieve
sobre un degradé casi negro, se fueron.

**Las computadoras, a nivel basement** (pedido de Fabri del 2026-12-17). Los
iMac de colores con su pera blanca se leían de juguete. Ahora cada mesa tiene un
monitor de 24" de bisel fino —7 mm de vidrio negro alrededor de la imagen—,
gabinete grafito con una joroba atrás y un pie de chapa de aluminio que baja
inclinado hacia una base chata, con su bisagra. La imagen mide lo mismo que
antes (52,8 × 29,7) y su centro sigue a 31 cm de la mesa: el encuadre de las
cámaras y el contenido de las pantallas no cambian. Los nombres tampoco:
`imac_<n>_pantalla` y `macbook_<n>_pantalla` son los que conoce
`pantallasVivas.ts`, aunque ya no sean de Apple. La notebook tiene bisel fino,
bisagra y base en cuña; el teclado de mesa es una cuña de 6 a 11 mm y el mouse,
bajo y liso sobre una base gris. **Las teclas se leen porque son textura**: en
el atlas un píxel es un centímetro y una tecla mide 1,9, así que el teclado y la
base de la notebook llevan `teclados`, una imagen PS1 de 256 × 128 que no se
repite, con teclas negras sobre grafito en el de mesa —blancas se quemaban bajo la
campana de la isla— y negras en un cajón plata, con trackpad, en la otra
(`TECLADOS`, en `texturas.py`, dice dónde cae cada uno). Sin marcas.

**Dos mates y dos cafés en todo el estudio** (mismo pedido): el mate en la mesa
de al lado de la que trabaja y en la mesa ratona del living; el café en la mesa
de quien trabaja y junto a la espresso. El termo y el mate son los de Fabri,
sacados de sus fotos: termo de acero negro mate, recto, de 8,6 cm de diámetro,
con asa lateral, cuello roscado y cebadora con el pico rojo; mate negro de copa
con pie y virola alta de alpaca, cincelada con una greca. Sin los stickers que
tiene el de verdad.

**Nada es negro de verdad** (2026-12-18): con la luz PS1, una superficie de
menos de 0,03 en un rincón con poca luz se lee como un agujero. El vidrio del
anafe, de los hornos y de la mesa gamer va a 0,045 (`VIDRIO_NEGRO`, en
`cocina.py`), las hornallas a 0,2 —fundición, se ven contra el vidrio—, el
grafito de los monitores a 0,22 y el mouse a 0,09. Lo oscuro se lee como
penumbra; el resto lo hace la luz PS1, que ya no corta a 0 lo que tiene algo de
luz (ver `specs/imagen.md`).

**Lo tapado no se hornea negro.** El vidrio bajo una hornalla, el escritorio
bajo un teclado, el gabinete bajo el vidrio de un monitor no reciben luz: el
horneado los dejaba negros. Nadie los ve, salvo con PS1: los vértices se corren
a la grilla del búfer chico, y una pieza a 2 mm de otra pierde el z-buffer a
ratos. Las hornallas vistas de lejos eran discos negros. `hornear-cuarto.py`
toma por vacío todo téxel con menos de 0,02 de AO (`TAPADO`) y `rellenar` le
pone el borde vecino.

**El pool tiene juego de verdad**: 1,45 m contra cada pared (`JUEGO_POOL`), lo
que pide un taco de 1,47 echado atrás. No se adelgaza y se lleva unas cinco
veces los píxeles del atlas: su `ot_resolucion` de 2,2 agranda sus islas de UV
por eje antes de empacar, y el área crece con el cuadrado.

**Las pantallas son una sola imagen de 4 × 2 azulejos** —cuatro monitores, dos
notebooks, el monitor gamer y la tele del living— y en el sitio la dibuja `pantallasVivas.ts`:
desde el 2026-12-18, programas que se reconocen, dibujados con su letra pixel, Taragüí —un editor
con explorador y código de verdad, un reproductor de música, un programa de diseño, las métricas, una
terminal con un agente de IA trabajando, una notebook bloqueada y RUTA 12 en la gamer—; ver
[`vida.md`](vida.md#las-pantallas-pantallasvivasts-y-pantallas). **Responde
al mouse**: moverlo acelera la escritura y hace saltar el ecualizador. Una
textura y una llamada de dibujo para las ocho. Ninguna lleva logo ni imagen de
terceros: la forma de cada programa, dibujada acá. El material va adelantado
con `polygonOffset`: sin eso, de lejos, el vidrio del monitor la tapaba en cuñas.

#### La tercera vuelta: un loft, y la ciudad afuera

*Pedido de Fabricio el 2026-11-28 y 29:* "agregale mejor definición al lugar,
se ve muy horrible"; macetas lindas en vez de los árboles; afuera, "una ciudad
linda lloviendo"; mejores lámparas, sillas y texturas; sacar del estante lo que
no sirve; cocina, estar y oficina, más espaciado; y **todo hecho en Blender**.

**El lugar.** Un loft de esquina de 16 × 10 m y 3,9 de alto, de ladrillo y
hormigón, con ventanales de fábrica en dos frentes: el fondo (+Y) y la derecha
(+X). Tres zonas. La **cocina**, en la esquina del fondo a la izquierda: una L
de muebles verdes con mesada de terrazo, la bacha bajo la ventana, anafe y
campana, torre de horno, heladera de las redondeadas e isla con banquetas. La
**oficina**, en el medio: la isla de cuatro escritorios. El **estar**, contra
los ventanales de la derecha: el sillón, la tele de tubo sobre un aparador y la
alfombra. Al frente quedan el pool y la PC gamer —en el medio de esa pared, que es
donde la vista de inicio la alcanza: con ella en la esquina, quien caía ahí en
el sorteo no salía en ninguna vista—; contra la izquierda, la biblioteca. El que se hace el café está en la mesada del fondo, mirando la
ciudad.

**Quién modela qué.** Todo sale de las herramientas de modelado de Blender
—tornos, tubos sobre curvas, cáscaras con espesor, subdivisión, biseles— y
queda en `cuarto.blend` como objetos comunes, con sus modificadores, para
seguir a mano. Un agente maneja Blender por su API de Python, no hay otra
forma; lo que cambió es qué se le pide: antes cajas y conos, ahora lo que
haría quien modela.

| script | qué hace |
|---|---|
| `taller.py` | las herramientas y los dos tipos de material |
| `texturas.py` | las texturas PS1 que se repiten: piso, ladrillo, hormigón, madera, metal, tela, cuero, paño, azulejo, terrazo, acero, chapa y las alfombras |
| `obra.py` | piso, paredes, ventanales, techo, conducto, rieles de focos |
| `cocina.py` | la cocina entera |
| `mobiliario.py` | silla de oficina, banquetas, lámparas, biblioteca, tele, puerta, cuadros |
| `plantas.py` | monstera, ficus, strelitzia, lengua de suegra, potus, cactus, hoja por hoja |
| `utileria.py` | las computadoras y lo del estante |
| `propios/` | los once muebles que eran de terceros: `living/`, `juego/`, `cafe/` |
| `ciudad.py` | la ciudad, aparte |

**La biblioteca es de nichos**, como la de basement: nogal, una luz cálida
escondida arriba de cada nicho que le lava el fondo, y **una cosa por nicho**.
Hay siete columnas y tres filas abiertas. Abajo se inspeccionan el tocadiscos
y la cámara. El pato queda en el centro. Arriba, Kaneki, la consola
y el Rubik. Cada uno conserva su ancla y su malla con luz por vértice.
El aumento se fija en `biblioteca()` salvo el de Kaneki, que se toma de
`objetos.ts` al publicar. La base se mide
después de girar y escalar el conjunto. La estantería baja bajo Soda Stereo
es otro mueble. La espresso, la cafetera de filtro y el mate de la mesa
también salen como mallas independientes con su luz por vértice.

**Las plantas** reemplazan a las esferas verdes sobre un cono. Cada hoja es una
malla con nervio, pliegue y caída. Se ven de los dos lados: su material lleva
`ot_doble` y en el sitio son la malla `hojas`, dibujada sin descartar caras.

**Las vistas** de `VISTAS`, en `armar-cuarto.py`, dejan en el .glb los
`vista_*` de los que cuelgan algunos lugares del sitio. Sus cámaras, con 75°,
son las de `?camaras=antes`, y el informe imprime los números de
`LUGARES_ANTES`: desde el 2026-12-17 los lugares del sitio se calibran en el
navegador, relativos a los puestos y con su FOV (ver [`camaras.md`](camaras.md)).
Un encuadre probado en Blender ya no es el del sitio.

##### El color y la luz van por separado

Es de donde sale la definición. Con todo en un atlas, un píxel era un
centímetro y medio: de cerca se veía lavado, y subir el atlas no alcanzaba.

- **Las superficies grandes** toman su color de una textura chica que **se
  repite**: cuatro píxeles por centímetro a cualquier distancia. Son las mallas
  `sup_<textura>`, con dos UV: el de la textura, que se arma solo proyectando
  en caja (`uv_caja`), y el del atlas.
- **El atlas guarda la luz** de todo, más el tinte de esas superficies y el
  color de lo chico (`props`, `hojas`), que no tiene textura propia.

Las texturas son PS1 desde el 2026-12-17: ver
[Las texturas son PS1](#las-texturas-son-ps1), abajo. Un material con textura
se hace con `T.sup(nombre, textura, tinte)`; uno liso, con `T.mat`. Roble,
nogal y hierro negro son la misma `madera` o `metal` con otro tinte: el tinte
va al atlas, así que no cuesta otra llamada de dibujo. Una malla puede mezclar los dos tipos —el mate, cuero
con virola lisa—: el UV de la textura se arma con el primer material que tenga
una, no con el primero de la lista.

**La luz se guarda dividida por 4** (`ESCALA_LUZ`): cerca de una lámpara pasa
de 1 y un PNG no llega. El sitio la multiplica de vuelta en
`lightMapIntensity`, que además lleva un π: three divide por π el `lightMap` de
un `MeshBasicMaterial`. Son seis atlas, uno por zona, y viajan como `baseColor` de
materiales `luz_<zona>` sin mallas —el formato no tiene dónde poner un mapa de
luz—; el shader elige con el atributo `_ZONA_LUZ`. Ver `src/scene/luzPorZonas.ts`
y [`rendimiento.md`](rendimiento.md).

**Qué anota cada objeto**, para el horneado:

| propiedad | qué hace |
|---|---|
| `ot_quitar` | las caras que nadie ve (`'+y-z'`): en Blender el objeto sigue cerrado, que es lo que pide el chequeo de traspaso; al hornear se sacan |
| `ot_resolucion` | por cuánto se agrandan sus islas de UV, por eje, antes de empacar: 2 son cuatro veces los píxeles |
| `ot_propia` | es de una pieza de `propios/`: dice a qué mueble pertenece la malla |
| `ot_tolerancia` | cuánto puede hundirse un cuerpo en ella sin que el chequeo lo marque: los almohadones del sillón, 6 cm |
| `ot_mueble`, `ot_pieza`, `ot_entero` | las del camino de catálogo, que ya no existe en el script: qué `.glb` era, qué copia y si se adelgazaba |
| `ot_sin_choque` | no cuenta para el traspaso |

##### Hornear: lo que costó

**Mil objetos sueltos eran veinte minutos por pasada.** Cycles arranca de cero
con cada objeto que hornea. Juntándolos antes en una malla por textura, las dos
pasadas —la luz a 384 muestras (192 hasta el 2026-12-17) y el color— tardan cuatro minutos y medio.

**Las islas de UV se comían el atlas.** Cada isla paga su margen, por chica que
sea, y había 27.700: las paredes y el piso quedaban apretados en un tercio de
la imagen. `hornear-cuarto.py -- --islas` dice quién las hace. Eran los muebles
de catálogo, por tres motivos, y los tres se arreglaron:

- Un `.glb` trae **los vértices partidos** en cada costura de UV y en cada
  arista dura: la malla es un montón de pedazos sueltos y el desplegado da una
  isla por pedazo. Se sueldan antes (`soldar`); el pool pasó de 5.600 a 850.
  De yapa, el adelgazado deja de abrir agujeros.
- Lo chico y enredado —las patas de la cafetera, las letras de un póster— se
  proyecta de plano (`proyectar_plano`): una isla por pieza.
- El margen entre islas es de 4 píxeles, **medido como fracción del atlas**
  (`margin_method='FRACTION'`). Con el método de fábrica, `SCALED`, Blender
  multiplica el margen por la escala de las islas: se pedían 2 y salían 7 u 8.
- `pack_islands` con `CONCAVE` **a veces deja una isla afuera del cuadrado**:
  el 2026-12-19, una alfombra del estar hasta u = 1,026, y `publicar-cuarto.mjs`
  frenó con "no cae en ninguna zona". `meter_en_el_atlas` achica la zona entera
  hasta que entra (esa vez, a 0,976) y lo anota en el registro del horneado.

Quedaron 12.900. El mueble que trae un UV propio sin caras encimadas lo
conservaba (`uv_propio`, del camino de catálogo, ya sacado).

**Una letra del póster se llevaba medio atlas.** `proyectar_plano` mira cada
pieza de frente, así que los cantos de una letra quedan de perfil: sin área en
el UV. Sueltos de la cara eran una isla propia, y `average_islands_scale`, que
iguala píxeles por metro, la agrandaba sin tope: una media luna que ocupaba el
45% de la imagen, con todo lo demás apretado alrededor. Ahora la pieza se
suelda antes de proyectar y los cantos quedan en la isla de la cara. Para ver
si vuelve a pasar, mirar `cuarto-luz.png`: una isla vacía y enorme se ve sola.

**Las hiladas de ladrillo siguen de una pieza a la otra.** Lo que no tiene veta
—ladrillo, azulejo, hormigón, tela— toma el UV de su textura de las
coordenadas del mundo (`uv_del_mundo`, al copiar), no de cada pieza: antes cada
machón tenía su propio corrimiento y las juntas no coincidían.

**Un metal se hornea negro**: no tiene color difuso. Acá todo es pintura mate
—el brillo no se hornea—, así que `sin_metal` pone el metal en cero antes.

**Se limpia la luz sola**, antes de multiplicarla por el color: pasar el
denoiser sobre las dos juntas borroneaba las texturas de los muebles.

##### Lo suelto lleva la luz en los vértices

**Lo que mueve una pose no se hornea con el cuarto.** El termo del living,
los portafiltros de la Sanremo y el mouse gamer llevan `ot_suelto`. Si
entraran al atlas, la luz quedaría pintada donde estaban, y una pose que los
levanta dejaría su sombra en la mesada. El mate del living ya no está: lo
tiene en la mano quien mira la tele. La taza roja de la mesada (`taza_barra`)
no la mueve nadie, pero va suelta para poder esconderla: el clip del café trae
su propia taza, y quedaban dos a 40 cm en la misma mesada: `REEMPLAZA` la
esconde mientras el clip la lleva.

`hornear-cuarto.py` los saca del atlas y los esconde mientras hornea el
cuarto, así no dejan sombra. Después hornea cada uno en sus vértices, con el
cuarto alrededor, y hace las mismas cuentas que el atlas:

    luz × color × (1 − AO_FUERZA × (1 − ao)) + emite, dividido por ESCALA_LUZ

Por eso no quedan ni más claros ni más oscuros que lo de al lado. Son mallas
chicas y van sin denoiser, a 1024 muestras.

- Lo quieto (el termo, los portafiltros) va en `cuarto.glb` como
  `suelto_<nombre>`, con material `suelto`.
- Lo que lleva una mano (`ot_suelto_mano`: el mouse) va sólo en
  `sueltos.glb`. De ahí lo toma `poses-mpfb.py`.
- El sitio dibuja el material `suelto` con `materialSuelto()` (`luzPorZonas.ts`):
  la luz de los vértices, con la misma luz PS1 que el resto.
- `publicar-cuarto.mjs` saca el color de los vértices de todo menos de lo
  suelto, y lo guarda en 16 bits: es luz en lineal, y con 8 lo oscuro sale a
  escalones.

**`vColor` puede llegar como vec4.** Con el color en 16 bits three lo declara
con alfa, y `vec4( vColor, 1.0 )` no compila. Lo suelto desaparecía sin un
error en pantalla; sólo un aviso de WebGL en consola. Se lee `vColor.rgb`.

**Lo que mueve la mano no es un mueble.** `chequear-traspaso.py` no prueba
contra lo que lleva `ot_suelto_mano`: lo mide con la mano, por `EN_LA_MANO`.

##### Las texturas son PS1

*Pedido de Fabri el 2026-12-17:* temática PS1 en todo el sitio, con texturas
de alta calidad y el mejor rendimiento. Las de antes eran ruido FFT de 512 y
1024 px: limpias, pero se leían generadas —todos los ladrillos el mismo
rectángulo— y a 3 o 4 px por centímetro no tenían nada de consola.

**Se pintan píxel a píxel y se llevan a una paleta.** `texturas.py` dibuja
cada tabla, ladrillo, azulejo o esquirla por separado, con su tono, su canto
con luz arriba y su sombra abajo, y el desgaste en el dibujo: clavos, nudos,
rayones, despuntes, salitre, pasadores con su chorreadura, óxido. Al final
cada una va a su paleta de 5 a 14 colores elegidos a mano, con una trama
Bayer suave, como el CLUT de la consola. El ruido FFT queda sólo para la nube
de fondo, nunca para el dibujo.

| textura | px | se repite cada | px por cm | lo usan |
|---|---|---|---|---|
| `piso` (tablas de roble de 16 cm) | 256 | 2,56 m | 1 | el piso |
| `ladrillo` | 256 | 2,4 m | 1,07 | paredes, machones, antepechos |
| `alfombra` (las dos, no se repite) | 256 × 512 | — | ~0,7 | kilim del living, grafito de la oficina |
| `teclados` (los dos, no se repite) | 256 × 128 | — | 4,4 | el teclado de mesa, la base de la notebook |
| `posters` (los ocho, no se repite; la arma `posters.mjs`) | 512 × 512 | — | 2 a 3,5 | los pósters |
| `hormigon` (un paño de encofrado) | 128 | 1,5 m | 0,85 | pilares, dinteles, techo, vigas |
| `madera` (chapa, se tiñe) | 128 | 1,2 m | 1,07 | roble, nogal, el pool |
| `azulejo` (de subte, 16 × 8 cm) | 128 | 1,28 m | 1 | la cocina |
| `piedra` (terrazo) | 128 | 0,8 m | 1,6 | las mesadas |
| `metal` (hierro pintado, se tiñe) | 64 | 0,5 m | 1,28 | el hierro negro, la chapa, el conducto, la laca de la cocina, la heladera, el esmalte de las cafeteras |
| `tela` (se tiñe) | 64 | 0,32 m | 2 | sillón, almohadones, puff, sillas, macetas de mimbre |
| `cuero` (se tiñe) | 64 | 0,32 m | 2 | la silla gamer, el mate |
| `pano` (se tiñe) | 64 | 0,5 m | 1,28 | el pool |
| `acero_cepillado` | 64 | 0,4 m | 1,6 | la espresso y la de filtro |
| `chapa_perforada` | 64 | 0,16 m | 4 | el calientatazas |

**La fuente es el PNG, y se toca a mano.** Viven en `origen/texturas/`, se
versionan y pesan 1 a 40 KB cada una. `armar-cuarto.py` las carga de ahí (si
falta alguna, la pinta) y las copia a `blender/salida/cuarto/texturas/`, de
donde publica el sitio. Para retocar una: abrir el PNG en Blender (Texture
Paint) o en cualquier editor de píxeles, **sin suavizar y sin salirse de la
paleta**, guardar y volver a armar y hornear. Para pintarlas de nuevo desde el
código —lo que pisa los retoques—:

```bash
"C:/Program Files/Blender Foundation/Blender 5.3/5.3/python/bin/python.exe" scripts/texturas.py [nombre…]
```

Usa el Python de Blender sin abrir Blender: no ocupa la placa. Imprime la
media de cada una: las que se tiñen tienen que quedar cerca de la media con
que se calculó su tinte —0,84 en general, 0,74 el cuero, 0,82 el metal—; las demás, cerca de las de antes (piso
0,48 / 0,35 / 0,23), o el horneado cambia de tono.

**Cierran sin costura** porque todo lo que se dibuja da la vuelta por los
bordes (`Lienzo`), los cortes de cada hilada suman el ancho justo y las hebras
de la madera vuelven a su altura. La trama Bayer es de 4 × 4 y todos los lados
son múltiplos de 4.

**Sin filtrar con PS1.** El `.glb` las trae con lineal y mipmaps; el téxel más
cercano lo pone `sinLuz`, en `Cuarto.tsx`, con `texturaPs1` cuando PS1 está
prendido, que es la omisión. Con `?sinps1` se agrandan con lineal. En Blender
el nodo va en `Closest`, así que la foto de la vista muestra lo mismo que el
sitio.

**Van en UASTC, no en ETC1S.** ETC1S trabaja por bloques de 4 × 4 con dos
colores por bloque: a una textura de paleta corta le corría los colores y le
manchaba el borde de cada píxel. Las catorce juntas son unos 0,4 MB en el `.glb`.

**Lo liso que pasó a tener textura.** La laca de la cocina, la heladera y el
esmalte de las cafeteras eran color plano en el atlas: ahora son `metal`
teñido —la piel de naranja de la pintura, rayones, algún golpe—, y el hierro
negro, la chapa y el conducto dejan de usar el hormigón con sus pasadores.
Siguen lisos lo chico (libros, macetas, hojas, monitores, el termo), que en el atlas
mide pocos téxeles y no se ve de cerca.

**Los parantes de los ventanales, más gruesos.** Con PS1 a 360 de alto, los de
3 cm se cortaban en guiones: la cuadrícula pasó a 5 cm y el marco a 7. El
horneado, de 192 a 384 muestras: la luz en bandas de la pasada final
agrandaba el ruido de los oscuros, sobre todo en el techo.

##### Las texturas en KTX2, sin instalar nada

Un PNG o un WebP se descomprimen enteros en la placa, a 4 bytes por píxel; KTX2
llega comprimido a la GPU, a 1. `publicar-cuarto.mjs` codifica con
`ktx2-encoder` —el codificador de Basis en wasm, una dependencia de
desarrollo—, así que **no hace falta KTX-Software**, que era lo que tenía
frenado el atlas en 1536. El atlas va en UASTC, casi sin pérdida: sus degradés
en lo oscuro son justo donde ETC1S hace bloques. La ciudad, en ETC1S. Lo
codificado se guarda en `blender/salida/cuarto/ktx/`. Desde el 2026-12-17 las
texturas que se repiten también van en UASTC: ver
[Las texturas son PS1](#las-texturas-son-ps1).

##### La ciudad y la lluvia

`ciudad.py` modela la ciudad en Blender y la saca como **un panorama**: 266
edificios con las ventanas prendidas cada una a su manera —un solo sombreador,
que saca de la posición a qué edificio pertenece cada punto—, techos y calles
mojados, carteles de neón, el río y **el puente Chaco–Corrientes** con sus dos
torres. El estudio está en un octavo piso: por el fondo se ve el río; por la
derecha, el centro.

**Por qué un panorama y no edificios en el sitio.** Detrás de un vidrio
empañado la ciudad se ve borrosa, y nítida sólo a través de cada gota. Eso pide
leer el fondo como imagen, con más o menos desenfoque, y no dibujarlo. Es una
textura y una llamada de dibujo.

En Blender el panorama es el fondo del mundo, así los renders ya muestran la
ciudad y entra su resplandor. En el sitio lo dibuja el vidrio (`lluvia.ts`): un
shader que, por cada píxel del vidrio, calcula hacia dónde se mira y lee el
panorama. Encima van dos capas de gotas que bajan a los tirones y dejan estela,
gotitas quietas que nacen y se van, y la lluvia que cae afuera. Empañado se lee
un nivel de mip borroso; por donde pasó el agua, el nítido; y cada gota tuerce
la mirada como una lente.

- **`LAT` está en dos lados** y tiene que coincidir: `ciudad.py` y `lluvia.ts`.
  Es la franja de alturas del panorama, de -35° a 45°.
- **`ciudad.py` comprueba el rumbo antes de sacar la foto**: pone una esfera
  verde hacia +Y y mira que caiga a un cuarto del ancho. Es la cuenta que hace
  el shader; si Blender cambia la convención, avisa ahí y no en pantalla.
- **De lejos las gotas se apagan**: miden menos que un píxel y sólo hacían
  ruido blanco sobre los vidrios del fondo.
- **Una gotita sin radio destellaba.** Al nacer y al morir el radio vale 0, y
  `smoothstep` con los dos bordes iguales no está definido: la celda entera se
  volvía gota por un cuadro. Ahora se pregunta antes, y los `smoothstep` van
  siempre con el borde menor primero.
- **La lluvia que cae no se repite.** La fila de cada raya crece con el tiempo y
  el azar pierde precisión con números grandes: a los cinco minutos había 16
  rayas distintas por columna. El índice se envuelve en 256 antes del azar.
- **Se saca a 4096 × 1024 y viaja a 2048 × 512**: entera eran 5,3 MB de placa
  contra 1,3, y detrás del vidrio mojado no se nota.

##### Las pantallas estaban espejadas y de cabeza

Dos errores que se tapaban con renglones de código, que se leen igual de
cualquier lado, y saltaron con un marcador. Un plano que mira a +Y tiene la x
al revés para quien lo mira de frente; `azulejo()` ya no se fía del UV que trae
la pantalla y lo arma desde dónde está cada vértice. Y un `CanvasTexture` nace
con `flipY` prendido, al revés que las texturas de un glTF: cada pantalla
mostraba el azulejo de la otra fila. El azulejo 7 ahora es la tele: un Pong.

##### La luz se junta en charcos

*Elegido por Fabri el 2026-12-14, mirando láminas de cinco variantes.*

Hasta acá el cuarto estaba parejo: la ciudad, el reflector de la calle, el
mundo y los rieles de focos lo llenaban todo, y las lámparas no se distinguían.
Ahora **el relleno queda en 5%** (`RELLENO` en `armar-cuarto.py`) y la luz de
cada puesto la pone su lámpara. Las luces de relleno van marcadas
(`luz(..., relleno=True)` en `taller.py`, que les pone `ot_relleno`), y
`T.atenuar(relleno, lamparas)` las escala al final de `luces()`; el mundo
entra con el relleno.

| variante | relleno | lámparas | mediana del interior, inicio / servicios / equipo | casi negro |
|---|---|---|---|---|
| A, la de antes | 1 | 1 | 26 / 43 / 31 | 27–47 % |
| B | ⅓ | ×1,25 | 26 / 34 / 32 | 35–48 % |
| C | 0,05 | ×1,6 | 28 / 32 / 37 | 35–44 % |
| **D, la elegida** | **0,05** | **1** | **20 / 23 / 26** | **48–58 %** |

*Luma 0–255 sobre la captura del sitio, sin el vidrio (`ver-imagen.mjs --mascara`
y `medir-imagen.mjs --sin vidrio`). basement, en su living: 9 y 83%.*

**Subir las lámparas para compensar no oscurece.** B y C pasaron casi iguales
a A: la luz media del atlas quedó en 0,09 en las tres, porque lo que bajaba el
relleno lo subían las lámparas. Los charcos sí se marcaban más (el p90 de
*equipo* sube de 98 a 128), pero el cuarto no se apagaba. Sólo D, sin
compensar, baja la media a 0,069. El atlas que toca el tope de 4 no se movió:
0,31 % en A y en D.

Para comparar otra luz sin tocar la de siempre:

```
blender cuarto.blend --background --python scripts/hornear-cuarto.py -- --relleno 6.6 --lamparas 1.25 --nombre b
node scripts/publicar-cuarto.mjs --variante b      # public/models/escena/cuarto-b.glb, no se versiona
```

y el sitio la abre con `?horneado=b`. Los factores van sobre lo que trae
`cuarto.blend`, que ya tiene el relleno al 5%: 6,6 lo deja en un tercio y 20
lo devuelve al de antes. `scripts/ver-luz.py` saca las fotos de
Cycles de cada variante desde las `cam_*`, para calibrar antes de hornear.

**Los conos.** Bajo las campanas de la isla, la lámpara de pie y la del pool
va un cono abierto (`cono_de_luz` en `taller.py`, desde `mobiliario.py`): una
malla que no se hornea (`hide_render`, material `cono`, fuera del chequeo de
paredes). El UV lleva todo: u elige el color de la paleta de brillos, v va de
la boca (0) a la punta (1). En el sitio (`conos.ts`) es un punteado Bayer de
un punto por píxel CSS —`gl_FragCoord` dividido por `escalaBufer`, y uno por
píxel del búfer con PS1— que se espesa hacia el piso y se ralea de perfil, sin
mezcla ni escritura de profundidad. Ojo: el glTF da vuelta la v, así que en
three vale 1 en la boca y 0 en la punta.
Aparece con la ciudad desde el primer cuadro de color.
**Los de las campanas de la isla no llegan a la tapa** (`corta` en
`mobiliario.colgante`, `CONO_ISLA` en `armar-cuarto.py`): desde *equipo* la línea
a la cara de quien se sienta pasa a 17 cm del eje del cono, a 1,25–1,36 m, y un
cono entero la tapaba siempre, por angosto que fuera. Se cortan a 1,48 m y el
último cuarto se esfuma (`esfuma` en `taller.cono_de_luz`: un tercer anillo con
la v de vuelta en 0), así no terminan en un borde en el aire. El charco sobre la
mesa y en el piso lo sigue poniendo el atlas. Un segundo cono, de la
lámpara de pie hacia el techo, se probó y se sacó: tapaba la ventana.

**Cerca de la lente se apagan** (2026-12-20): la densidad va de 0 a los 2 m de la
cámara a entera a los 3,6. Desde *equipo*, que mira desde 1,8 m, el cono de la
campana de adelante, a 1,3–2,6 m de la cámara, le punteaba la cara a quien se
sienta; ahora le queda, a lo sumo, un cuarto de los puntos, y no le llega a la cara. Los planos de lejos no cambian, y en un viaje la cámara ya no atraviesa
una cortina de puntos.

**El halo.** Lo que brilla lleva una fuerza por color de la paleta (`FUERZAS`
en `taller.py`), que viaja en el material `brilla` como `ot_fuerzas`.
`Cuarto.tsx` arma con eso una paleta flotante y lineal.
Lo que pasa de 1,6 en el canal más alto (`umbral`) dispara el
halo: `bloom.ts`, a la mitad del tamaño CSS del canvas —mide lo mismo con
cualquier dpr—, umbral y dos vueltas de desenfoque separable, y se suma en luz
lineal antes del tono. La tele y los acentos más oscuros no llegan al umbral.
Con `?sinpost` no hay halo, y las fuerzas tampoco se aplican. `?bloom=solo` muestra sólo el halo.

**El tono no tiene que cambiar el color de lo que brilla.** ACES corre el rojo
al naranja (de 4° a 31° de tono con ×3) y el ámbar al amarillo pálido. Con el
halo, `Post.tsx` mezcla hacia un tono que conserva la proporción entre
canales donde el color está saturado y es brillante: el rojo queda en 10°, el
ámbar en 22°, y el gris no cambia.

**La gente.** No está horneada, así que tiene luces propias (`CuartoLuces`).
Con el relleno bajo pasaron a poco ambiente (0,1) y hemisférica (0,2), y en
cada puesto la lámpara que tiene al lado como luz dominante, más el azul de su
pantalla. Las caras no quedaron más oscuras que antes: se comparó a ojo,
porque según la carga cambia quién se sienta en cada puesto y una caja fija
no mide la misma cara.

En la gamer el rojo de la gente es un rebote, no una lámpara: la luz va contra
la pared y casi en el piso (0,2 m, intensidad 1,2), bajo la mesa, donde la tira
LED baña el piso. A 0,9 m y con 3 estaba a 30 cm de las manos, y la mano de
Nilo parecía encendida (2026-12-19). El rojo del rincón lo pone el horneado.

**La ciudad del vidrio va al 60 %** (`uBrillo` en `lluvia.ts`): con el cuarto
más oscuro, al 100 % los ventanales encandilaban.

| perilla | qué hace |
|---|---|
| `?ciudad=1` | la ciudad entera; de 0 a 1 |
| `?conos=no` | sin conos |
| `?bloom=no`, `?bloom=solo` | sin halo; sólo el halo |
| `?umbral=`, `?halo=` | desde dónde brilla y cuánto se suma |
| `?gente=antes` | la luz pareja de antes sobre la gente |
| `?horneado=b` | otro horneado, `cuarto-b.glb` |

**Una pantalla de lámpara no es un monitor.** El bucle que pone el brillo azul
frente a cada `*_pantalla` también se lo ponía a las pantallas de las
lámparas; ahora saltea `lampara_*` y `colgante_*`.

##### Medido (2026-12-01)

*Build de producción, GTX 1050 Ti, 1600 × 900, vista de inicio.*

| | segunda vuelta | 2026-11-29 | ahora |
|---|---|---|---|
| llamadas de dibujo del espacio | 3 | 13 | **13** |
| triángulos del espacio | 107.393 | 157.115 | **159.351** |
| memoria de video en texturas | 19,1 MB | 19,5 MB | **15,5 MB** |
| `cuarto.glb` | 2,1 MB | 5,9 MB | **6,1 MB** |
| atlas adentro de un triángulo | | 14% | **32%** |

El cuadro entero, con los cuatro: **60 fps**, 0,8 ms de render de los 16,6 del
cuadro —4,6 con la CPU cuatro veces más lenta—, 23 llamadas de dibujo y
284.967 triángulos. Del `.glb`, 2,8 MB son el atlas de luz, 1 MB las ocho
texturas y 0,14 la ciudad; el resto es geometría. La memoria bajó por la gente,
que ahora va en KTX2 (ver [`personajes.md`](personajes.md#la-textura-de-color-viaja-en-ktx2)).

El `.glb` además dejó de llevar los colores por vértice que Blender exporta y
ningún material lee (1,2 MB de búfer), cuantiza las posiciones a 16 bits —con
14 el paso era de 1 mm y la pantalla de la MacBook quedaba a 0,09 de su
vidrio— y las superficies se dibujan de una sola cara.

---

## Trampas

**Lo que se suma en el navegador no recibe la luz horneada.** No proyecta
sombra ni recibe el rebote de las paredes, y se nota. Se disimula dándole luz
propia a esa zona —una lámpara de escritorio, un monitor encendido—, que además
queda mejor. Es lo que hace `CuartoLuces` con la gente.

**Y al revés: ocultar un mueble no borra su huella.** El piso que había debajo
quedó impreso **negro** en el atlas, y apagar la malla en el sitio deja el
negro ahí. Lo que la escena no dibuja tiene que salir antes de hornear. Y antes
de reemplazar algo apoyado en el piso sin rehornear, mirá qué mide lo que sacás:
lo nuevo tiene que tapar esa huella.

**La caja de un modelo puede mentir sobre su forma.** Un modelo puede venir
girado adentro de su propio archivo: escalarlo por la caja lo deja más chico y
en diagonal, y estirar un eje no lo estira, lo **corta en romboide**, porque la
escala del grupo va en los ejes del mundo y no en los del objeto. Se gira
**antes** de escalar. Si un objeto no llena lo que su caja dice, mirale los
vértices antes de tocar la escala.

**Con un mueble girado, la caja tampoco es el mueble.** `desde: 'tope'` apoya
sobre la caja envolvente, no sobre la tapa: un offset que cae dentro de la caja
puede quedar en el aire, al costado. Y `Box3.setFromObject` sin `precise` corre
el centro de un objeto girado —con la cabaña, 7 cm en un sillón a 45°—. Lo que
va sobre un mueble girado se mide sobre sus vértices.

**three no lee `KHR_materials_pbrSpecularGlossiness`.** Un modelo así entra con
los valores por omisión de glTF —blanco, metálico y sin su textura—, con un
solo "Unknown extension" en consola. `preparar-objeto.mjs` lo convierte con
`metalRough()`.

**Un material metálico sin mapa de entorno se dibuja negro.** La escena no
carga HDRI —el `Environment` de drei lo baja de un CDN ajeno—, así que un metal
no tiene nada que reflejar. Si el metal es un error del asset, se arregla ahí:
`preparar-objeto.mjs --sin-metal`. Si es de verdad, necesita su propio entorno.

**Cambiar el `envMap` por otro de distinto tamaño recompila el programa, y en
el cuadro.** Si un reflejo se captura después, se compila desde el principio
con uno negro del mismo tamaño.

**Un ventanal que da a la nada se nota igual.** Aunque toda la acción pase
adentro, un vidrio sin nada detrás se lee como un rectángulo negro y la escena
como una caja cerrada. Lo que se ve por el vidrio se paga.

**Un dibujo sobre una captura se calibra antes de llevarlo al mundo.** Se
renderiza la misma vista al tamaño de la captura, se ajusta con algo de
posición conocida y recién ahí se tiran rayos. Sin calibrar, un lugar marcado
así erró por 1,3 m: la captura era la vista recortada.

**Un giro conserva el sentido.** Una pieza con la mano cambiada —una L con el
brazo corto del otro lado— no se arregla girándola: hay que espejarla, y three
invierte solo las caras cuando la escala da determinante negativo.

**El simplificador se come lo largo y fino.** `adelgazar-objeto.mjs` mide el
error contra el lado más largo de cada malla; topearlo contra el más corto es lo
que salva un taco de pool. Si simplificás por otro lado, acordate.

**Un modelo CC-BY lleva crédito donde lo ve quien ve el modelo.** Título,
autor, fuente, licencia y que está modificado. Un README no alcanza.

**Lo que sale del azar en render va con semilla**, no con `Math.random()`: en
render no es puro y React lo marca, y de paso sale siempre igual al depurar.

**Una partícula con mezcla aditiva desaparece contra un fondo claro**: suma
luz sobre lo que ya está casi en blanco. Contra uno oscuro brilla. Si tiene que
leerse en los dos, mezcla normal.

**Las poses de sentado asumen altura de silla estándar.** Un puff o un sillón
muy bajo dejan al personaje flotando.

**Apoyarse tiene el mismo problema que sentarse.** `Leaning On A Wall` de Mixamo
asume una pared vertical a la altura del hombro; contra una baranda a la cintura
queda flotando.

---

## Cómo trabajar la escena

```
pnpm run dev
```

Tres modos, por query string:

| | qué hace |
|---|---|
| `/` | la escena como la ve cualquiera |
| `/?ajustar` | cámara libre con el mouse, y en pantalla los números de cada `Lugar` |
| `/?debug` | overlay con las medidas reales: la caja del espacio, dónde cae el ancla de cada lugar y cada puesto, y el rendimiento |

Ese overlay está en HTML **a propósito**. Cuando la pestaña no es la activa,
`document.visibilityState` vale `hidden`, el navegador congela
`requestAnimationFrame` y react-three-fiber ni siquiera monta el árbol 3D: el
canvas existe, no hay errores, y no se dibuja nada. Un agente que intente
diagnosticar en esa situación se vuelve loco. El DOM, en cambio, se lee siempre.

En desarrollo las medidas además se postean a `/__diagnostico`, que las escribe
en `diagnostico.txt` en la raíz. Es la forma de que alguien que no puede ver la
pantalla trabaje con datos reales en vez de suposiciones.

Para medir sin abrir el navegador, `pnpm run medir` imprime la caja de cada
malla del estudio publicado en coordenadas del mundo; con un `.glb` y un filtro
de nombre, mide ése.

### Termo de la mesa y bombilla de Equipo

El cuarto `2453a1be31` conserva el horneado anterior y reemplaza a Suzanne
por el peluche de Kaneki de 4.480 triángulos. `kaneki-estante.py` le da luz
en Blender y `extraer-termo-equipo.mjs` reutiliza los índices de malla y
nodos de Suzanne para `suelto_kaneki` y `ancla_kaneki`. Se conserva un solo
peluche en la fila superior. La ubicación y la escala se toman de
`objetos.ts`. El ancla `ancla_mate_equipo` queda en el eje de la copa.
Se mueve junto con el mate 9 cm hacia −X y 11 cm hacia +Z en glTF para
que la cámara de Equipo tenga línea de vista a los dos recipientes. La bombilla queda dentro de la virola y el termo
de la mesa es una malla aparte, `suelto_termo_equipo`, con origen de
inspección en `ancla_termo_equipo`. El atlas sigue usando el primer canal
de UV. El segundo y el atributo `_termo_pared` se conservan en la malla de respaldo.
En el sitio, `montarTermoMesa` reemplaza esa pieza por una instancia de
`prop-termo.glb` en el eje del cilindro y le aplica la impresión de Equipo.
Si falla la descarga queda la pieza horneada. La bombilla sigue los mismos
siete centros de la ficha en su plano local (`propios/cafe/bombilla.json`),
con 12° de inclinación y un arco de radio 59 mm sólo en los dos segmentos
de la boquilla. El tubo entra en la yerba junto al borde interno. El margen
medido en Blender es de 0,55 mm en el cuarto y 0,54 mm en la ficha.

Para reproducir el ajuste puntual se necesita el GLB original
`cuarto.de9ee07f24.glb` de `5848957`, extraído con `git archive`.
Ejecutar `node scripts/extraer-termo-equipo.mjs src/scene/cuarto-publicado.json <salida> <glb-original> blender/salida/kaneki/kaneki.json`
y publicar el GLB y el manifiesto juntos. Los índices y la agrupación
dependen de ese horneado. En el siguiente horneado partir de `armar-cuarto.py` para
incluir el ancla y la bombilla corregida. `hornear-cuarto.py` conserva
el termo en el atlas al iluminarlo y lo separa al exportar. El publicador
preserva los atributos de las caras laterales. Comprobar el resultado
con `node scripts/ver-stickers-termo.mjs` sin repetir la extracción manual.
