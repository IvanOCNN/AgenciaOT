# La vista de inspección: un objeto del estudio, de cerca y aislado

Fabri pidió el 2026-12-11 llegar al nivel de basement, con capturas de su
cafetera de frente y de perfil, sola sobre negro y con su ficha al costado. El
2026-12-14 dijo que se haga. La fase 1 fue **un objeto, la espresso, sólo en
escritorio y detrás de `?inspeccion`**. La fase 2 (2026-12-20, pedida por Fabri
de viva voz) suma **el estante**: una señal en Pool lleva a la biblioteca, y ahí
hoy se pueden inspeccionar seis piezas. Desde la fase 2 está
**prendida por omisión**; `?inspeccion=no` la apaga.

Las capturas de referencia están en
`blender/salida/referencia/pedido-2026-12-11/` (2-cafetera-frente.png,
3-cafetera-perfil.png). basement se estudió por cómo se comporta, no por su
código: ningún valor de acá sale de ellos.

---

## Qué hace

1. **Hover.** Sobre la cafetera de filtro aparece una etiqueta pegada al cursor con su
   nombre y `[clic]`, y el cursor pasa a mano. El primer hover pide el modelo
   suelto (`cafetera-filtro.glb`): **en la carga no se baja nada**.
2. **Clic.** El modelo suelto sale de donde está la cafetera en la mesada y
   vuela a la cámara con un resorte, en arco. Se para a la izquierda, en el
   medio de lo que no tapa la ficha, ocupando el 72% de la altura de la
   pantalla —o del ancho libre, si la ventana es angosta—, un poco de costado
   y con la tapa a la vista.
3. **El resto baja a negro**, sin redibujar nada: un velo encima del búfer de
   la escena. Cuando el negro es total, el estudio directamente no se dibuja.
4. **Girar.** Arrastrando con el mouse, o con las flechas desde la ficha. El
   giro sigue a la mano con un resorte. Los pósters, el mate y el termo
   dan vueltas completas sobre ambos ejes. En los demás objetos la
   inclinación se limita a ±0,7 rad.
5. **La ficha**, a la derecha: nombre, qué es, una lista etiqueta/valor y una
   nota. Los datos están en `src/data/objetos.ts`.
6. **Cerrar**: Esc, el botón, un clic afuera del objeto, la rueda o el scroll
   de la página. Vuelve con el mismo resorte, y al volver la luz del estudio
   entra mientras viaja.

## El estante

1. **La señal.** En Pool, la biblioteca entera queda marcada: un contorno fino
   relleno de rayas diagonales finas y transparentes, y `[Ir al estante]` con
   la letra del menú sobre la punta que se ve (la otra queda fuera de cuadro).
   Es la forma de la referencia de Fabri (`11.png`, basement), con nuestras
   letras. Es HTML: el contorno es un polígono de SVG cuyas cuatro esquinas
   (`senalEstante.esquinas`, en `estudio.ts`) se proyectan en cada cuadro, sin
   fondo, así no tapa la escena. Lleva tocar el texto o la biblioteca misma:
   el contorno no recibe el puntero —taparía el paralaje y lo que tenga
   adelante—, el clic lo toma una caja invisible en la escena (`ZonaSenal`) que
   respeta lo que se cruce, como la de los objetos. Entra cuando la cámara llegó
   a Pool y se va apenas viaja.
2. **El lugar Estante.** Tocar la señal lleva la cámara, con el viaje de
   siempre, a la biblioteca de frente y entera (`lugarEstante`, en
   `estudio.ts`). También se llega por el menú superior. Se vuelve con «◂ Volver al inicio» abajo a la
   izquierda, con Esc (si no hay nada abierto) o eligiendo cualquier lugar del
   menú. Esc vuelve sólo con el estudio a la vista: no si se mantiene apretada
   para cerrar la ficha, ni si viene de un proyecto abierto abajo, de un campo
   de texto o del juego de pool. `volverA` en el `Lugar` dice a dónde.
3. **Los objetos.** Sin cruces ni zonas de clic flotantes. La caja 3D recibe
   el puntero y muestra el nombre. Con Tab se ve el nombre encima del objeto
   enfocado. Un clic en la pieza o Enter en el botón abre la vista de
   inspección: el objeto vuela a la cámara, el resto a negro y la ficha al
   costado: `Cerrar [Esc]` arriba, el nombre, una tabla de etiqueta y valor
   (tipo, creador, año…) y una nota con humor, con algunas palabras en negrita
   (`**así**` en `objetos.ts`). El panel es negro entero: nada de la escena se
   transparenta detrás de la tabla. El estante tiene el pato de goma, el peluche
   de Ken Kaneki, el cubo de Rubik, la consola portátil, el tocadiscos
   y la cámara de rollo.

**Quién se toca dónde.** Un objeto con `donde` se toca sólo en ese lugar.
Los demás quedan disponibles fuera de Estante (`disponible`, en
`objetos.ts`). La cafetera no se ofrece desde el estante, ni el pato desde la
cocina.

**En viaje no se toca nada.** Ni la caja ni las marcas responden mientras la
cámara viaja: los objetos pasan por debajo del cursor sin que nadie los busque.
`CamaraLugares` deja en `llegada` si ya llegó.

**Las cajas tienen 20 cm de lado como mínimo** (en el celular, el nicho entero). El cubo mide 6 cm y desde el
estante son 16 px: imposible de acertar.

**Memoria.** Cada modelo se pide con el primer hover o foco, como la cafetera.
Al cambiar de lugar, cuando lo que volaba ya volvió, se sueltan los modelos de
los otros lugares y su textura sale de la placa. Así las texturas de la cafetera y
las del estante nunca suman juntas; la geometría, que pesa poco, queda en la
caché de `useGLTF` para no volver a bajarla.

**De dónde sale el lugar de cada uno.** Blender exporta un `ancla_<id>`
para la altura de la base de cada pieza. El vuelo arranca centrado sobre
los límites horizontales reales de la malla. Tanto el teclado como el puntero
esperan a que termine el regreso para abrir otra pieza. La caja y el botón usan la
misma distribución de siete columnas y tres filas abiertas (15 huecos libres) que `biblioteca()`, verificada contra
las seis anclas del GLB en `objetos.test.ts`. La malla `suelto_<id>` se
oculta sólo cuando se dibuja el modelo de inspección y vuelve al aterrizar
o desmontar la vista. Durante la descarga se sigue viendo la original.
Cada pieza tiene una escala de exhibición (`aumento`) de entre 1,1 y 4,5.
La caja, el foco y el inicio del vuelo respetan esa escala. El modelo se
acerca a su tamaño de ficha durante el viaje. En Blender se apoya el
vértice inferior sobre la madera, incluido el cuerpo del pato.
Los objetos móviles reciben luz por vértice. Se excluyen del horneado de
sombras sobre los muebles para que al levantarlos no quede la silueta fija.

**Cinco modelos sueltos** salen de los mismos constructores que usa
`biblioteca()` (`utileria.pato`, `mobiliario.camara`…), con una sola
textura pintada de 512², como el piloto de la espresso, en
`public/models/objetos/estante-<id>.glb`. Los genera `objetos-estante.py`.

**El peluche de Ken Kaneki** ocupa el nicho superior derecho de la biblioteca
en el lugar de Suzanne (`enElEstante(0, 3)`). Su antiguo nicho junto al pato
queda vacío. Se ve sentado, con el pelo en mechones de fieltro,
un ojo gris y otro rojo. La pieza de 36 cm se muestra a escala 1,22 en el
estante. El modelo de inspección se abre casi de frente, permite girarlo
360° y se carga sólo al pasar el puntero o enfocar su botón. Se hizo en
Blender tomando como referencia las dos fotos de Fabri. La luz de la copia
del estante está horneada en los vértices y el bordado usa su propio mapa
de 192 × 192. La ficha conserva los 14.574 triángulos y el atlas de 512.

## Los pósters

Los siete de `posters()` en `armar-cuarto.py` —Soda Stereo, King of Pop,
Nirvana, The Beatles, Justin Bieber y los dos nuestros (`while (1)`,
y `0x4F 0x54`)— se miran de cerca como la cafetera:
desde cualquier lugar del menú donde se vean, pasándoles por encima. Pedido de
Fabri del 2026-12-20: grandes, nítidos, enmarcados y de frente.

- **El modelo** lo hace `posters-sueltos.mjs` (la sesión de texturas): el mismo
  marco y las mismas medidas que el horneado, pero el papel sale de la imagen
  original a 1024 px del lado largo y no de la lámina de 512. Su `.json` dice
  dónde va (`posicion`, el medio del .glb) y hacia dónde mira (`rotacionY`), y
  `objetos.test.ts` chequea que `objetos.ts` diga lo mismo. La luz de cuadro
  no viaja con él: es del estudio.
- **Abierto va de frente** y admite vueltas completas en ambos ejes. El dorso del marco también tiene geometría. En Gamer sólo queda el bucle de café y código centrado en la pared.
- **Los datos son nuestros**: banda, año, medidas y marco, verificables; las
  notas, en nuestra voz. De los artistas no se copia ningún texto: las imágenes
  son las que eligió Fabri (los originales no están en este repo).
- **Cuatro en la placa, como mucho** (`TOPE_PEDIDOS`, en `estado.ts`). Los
  pósters se tocan desde cualquier lugar, así que cambiar de lugar ya no los
  suelta: el cursor que pasa por los siete los pediría todos. Se queda con los
  últimos cuatro pedidos —volver a pasarle por encima a uno lo lleva al
  final— y suelta el resto recién cuando no hay nada abierto ni volando.
- **De costado, el centro engaña**: desde Pool, Soda se ve muy de canto y con
  el paralaje un póster angosto se corre de su centro. El cursor lo encuentra
  igual —la caja recibe todo el póster—, pero los scripts aceptan `PUNTO=x,y`.
- Con algo abierto o volando, **la mesa de pool no se toca**: arrastrar un
  póster por delante del paño ofrecía jugar.

## La cafetera, el mate, el termo y el latte

La bombilla del mate conserva un tramo recto inclinado 12° desde la yerba
hasta la boquilla. Sólo se curva la punta. Queda apoyada por dentro de la
virola con medio milímetro de margen para la cuantización. La vista inicial
muestra el contacto de costado y el giro manual sigue libre. En el sillón la mano usa la
misma malla y las mismas UV. Ver el ajuste de los dedos en [personajes](personajes.md).

Los dos termos usan el mismo cilindro negro mate de 48 lados. La tapa
escalonada lleva una banda estriada y un borde liso que rodea una cavidad.
En el centro de la tapa asoma la base redondeada del pico rojo. El tubo
recto e inclinado termina en un labio circular con el interior en sombra.
La ficha se abre un poco desde arriba para ver la salida del agua.
La impresión recorre los 240 mm de pared lisa, del pie al hombro,
sin recortar la fila inferior. La misma geometría de `prop-termo.glb`
ocupa el lugar del termo de referencia de la mesa. Mientras llega el archivo se ve el
termo horneado y se puede entrar al estudio aunque la descarga falle. Cada inspección mantiene la impresión
del objeto que se tocó, incluso después de visitar el otro puesto.

La lámina de `origen/texturas/lamina-stickers-termo.png` se reparte en dos
WebP sin pérdida de 512 × 512, uno por lugar. Equipo lleva Boca, Messi,
AFA, Libertadores, Playadito, Fernet y Love Mate. Joaquín lleva al Diego,
Cerati, AC/DC, The Beatles, Gardel, Back to the Future y Deadpool. El
termo conserva su negro mientras llega la impresión.

La cafetera de goteo de la ficha conserva la franja naranja continua
sin emblemas en el esmalte. Tiene dos jarras, placas, controles
y paneles esmaltados. El mate tiene una base cerrada y la bombilla
entra por la yerba, por dentro de la virola. El termo abre la misma
ficha desde la mesa de Equipo y desde la mano izquierda de Joaquín
en Servicios. El blanco y el origen de regreso siguen a `prop_termo`
durante la cebada. En la mesa, dos cilindros independientes impiden
que el mínimo de 20 cm haga que los dos objetos se tapen al hacer clic.

La textura usa una copia de las coordenadas y del color de los vértices.
Las posiciones originales y los índices se conservan para que las mediciones
de manos sigan siendo válidas.

Del mismo pedido: la cafetera de goteo de la mesada izquierda de la cocina
(desde Cocina), el mate de la mesa del rincón (desde Equipo, con la yerba y la
bombilla) y una taza de latte con rosetta (desde Cocina, en la barra). Los
modelos los hizo la sesión de texturas, a 1024², y su `.json` dice dónde van,
como el de los pósters: `objetos.test.ts` comprueba sus dimensiones y posiciones.

- **El mate y la taza se presentan desde arriba** (`presentacion`): lo que hay
  que ver es la yerba y la rosetta. El mate, a tres cuartos, como la
  referencia de Fabri (`19.png`).
- **La taza no es la de la barra.** En el estudio sigue la taza roja y lisa;
  la que vuela es la de latte. El corte queda tapado por el vuelo —la suelta
  sale corrida hacia la cámara y gana desde el primer cuadro— y la ficha lo
  cuenta como chiste: el dibujo dura lo que tarda en enfriarse. Si un horneado
  pone la rosetta en la barra, la nota se cambia.
- **El mate tiene dos renglones**, como la referencia: tipo y nombre
  científico. La cuenta de cebados no tiene un número que se pueda verificar,
  así que va en la nota y sin número.

### En el celular, el estante y el termo

Pedido de Iván del 2026-12-21. En móvil la vista Estante se abre desde el menú,
se conserva al rotar el dispositivo y **sus seis objetos se tocan**. En
Servicios se toca el termo que Joaquín tiene en la mano. Los pósters, la
cafetera, el mate, la taza, el termo de la mesa de Equipo y la señal de Pool
siguen disponibles sólo en escritorio. La lista es `enCelular`, en `objetos.ts`.

- **La zona es el nicho.** Con la biblioteca entera en 390 px, los 20 cm del
  mínimo de escritorio son 13 px. Fuera de escritorio cada caja mide 66 cm de
  lado (`ZONA_NICHO`), unos 44 px, y llega hasta el frente del mueble para que
  los laterales no la tapen. La del termo pasa de 5 a 13 cm de radio.
- **Con el teléfono parado la ficha es una hoja** desde el borde de abajo, de
  hasta el 52% del alto, con el nombre y «Cerrar» fijos arriba. Con poco
  texto crece hasta donde empieza el bloque de abajo (`#contenido`), con tope en
  el 70%: más baja, el título del sitio asomaba detrás y se veía doble. Va en el `body`:
  dentro del estudio la taparía el hero. Acostado sigue siendo el panel de la
  derecha, de 400 px o la mitad del ancho.
- **El objeto se centra en lo que la ficha deja libre.** La ficha mide cuánto
  del lienzo tapa y lo deja en `inspeccion.tapado`; `encuadre` lo usa en los
  dos ejes. Corrido hacia arriba se lo vería desde abajo —el tocadiscos quedaba
  de canto—, así que se inclina ese mismo ángulo.
- **Nada cruza el plano de corte.** La lente se abre hasta 100° parada, y el
  cubo de 6 cm quedaba a menos de 10 cm de la cámara, con las caras cortadas.
  `escalaSinCorte` lo aleja y lo agranda por igual: en pantalla ocupa lo mismo.
- **El dedo gira el objeto y no mueve la página**: con algo abierto el lienzo
  lleva `touch-action: none`. Un toque afuera cierra, con 12 px de tolerancia
  en lugar de 5. No hay etiqueta con el nombre, ni `[Esc]`, ni «Volver al
  inicio»: se vuelve por el menú.

## Dónde vive

| archivo | qué hace |
|---|---|
| `src/data/objetos.ts` | los objetos: ficha, modelo, lugar en el estudio, caja y ancla |
| `src/scene/inspeccion/Inspeccion.tsx` | dentro del canvas: la caja que recibe el cursor, la escena suelta, las luces, el vuelo y el arrastre |
| `src/scene/inspeccion/Ficha.tsx` | HTML: la etiqueta del cursor, los botones de teclado y la ficha |
| `src/scene/inspeccion/movimiento.ts` | la cuenta pura: resorte, oscuridad, luz del vuelo y encuadre |
| `src/scene/inspeccion/estado.ts` | lo que comparten la escena, `Post` y la ficha, fuera de React; el tope del giro y de los pedidos |
| `src/scene/inspeccion/Marcas.tsx` | la señal de Pool, las marcas de los objetos y la vuelta, en HTML |
| `src/scene/inspeccion/proyeccion.ts` | dónde cae cada señal en el lienzo; `Inspeccion` las mueve en cada cuadro |
| `src/scene/inspeccion/activa.ts` | si está prendida (`?inspeccion=no` la apaga), las consultas de escritorio y de teléfono parado, y `ANCHO_FICHA` (400 px) |
| `src/scene/inspeccion/filas.ts` | las filas de la ficha, a partir de los datos del objeto |
| `src/scene/inspeccion/foco.ts` | devolver el foco a la marca o al botón cuando deja de estar `inert` |
| `src/scene/inspeccion/useMedia.ts` | el hook que sigue una media query (escritorio, movimiento reducido) |
| `src/scene/estudio.ts` | `lugarEstante` y `senalEstante` |
| `src/scene/llegada.ts` | si la cámara ya llegó: lo escribe `CamaraLugares` |
| `src/scene/Post.tsx` | el velo y la escena suelta, entre la escena y el halo |
| `scripts/ver-inspeccion.mjs` | capturas del recorrido entero (`--video`, `--quieto`) |
| `scripts/medir-inspeccion.mjs` | peso en frío, llamadas y fps cerrada y abierta; un póster con `LUGAR` y `PUNTO` |
| `public/models/objetos/poster-*.glb` | los pósters sueltos, con su `.json`: los hace `posters-sueltos.mjs` |
| `scripts/ver-estante.mjs` | capturas de Pool, la señal, el estante, un objeto abierto y la vuelta |

## Cómo se dibuja

**Una escena aparte, no la del estudio.** El objeto suelto y sus luces viven
en una `Scene` propia (un portal de r3f). `Post` la dibuja con la misma cámara
sobre el búfer de la escena, después del velo y antes del halo, así que el
tono, la viñeta y el halo la tratan como al resto de la imagen. Si las luces
fueran a la escena del estudio alumbrarían a la gente, que sí tiene luz.

**La profundidad.** Hasta la mitad del vuelo el objeto se dibuja contra la
profundidad del estudio: al despegar lo tapa lo que tenga adelante (el que se
hace el café). Pasada la mitad se borra la profundidad y queda delante de todo,
aunque la cámara tenga una pared a menos de un metro.

**El velo va adelante del vuelo.** Al ir, el negro llega al 100% cuando el
objeto hizo el 45% del camino. Al volver es al revés: la luz entra
del 5% al 80% del regreso. Como son dos curvas, el velo las sigue con un
resorte corto (`seguirVelo`): sin eso, cerrar a mitad del vuelo hacía saltar el
negro de 0,74 a 0,26 en un cuadro.

**Durante el vuelo** se esconde la pieza del estudio. La máquina y sus
portafiltros quedan a cargo de la animación de Fabricio. La cafetera de filtro, el mate y la taza también tienen malla
propia. Los pósters comparten material y geometría con el estudio. El
primer 20% de su recorrido apaga la pared, luego vuela el modelo detallado.
Al cerrar se invierte la secuencia para que no aparezcan dos cuadros.

**La caja que recibe el cursor** es un `Mesh` con material invisible: el rayo
la encuentra y no cuesta una llamada. r3f sólo tira el rayo contra lo que tiene
manejadores, así que la caja atravesaba paredes: con el cursor encima, cada
120 ms se tira un rayo contra el estudio (`tapada`), sin contar el vidrio ni
los conos, y si algo queda delante no hay etiqueta ni clic. La gente no está
en ese rayo: el que se hace el café, parado delante, la sigue disparando. El clic comprueba la visibilidad aunque el cursor no se haya movido al llegar.

**El mismo clic no reabre.** Cerrar con un clic afuera pasa en el `pointerup`,
y r3f dispara después el `onClick` de la caja si estaba bajo el puntero. La
caja ignora los clics de los 400 ms siguientes a un cierre.

**Los shaders se compilan al primer hover**, con `compilar` y el destino de
`Post`: compilar contra la pantalla arma otro programa, y abrir recompilaba en
el cuadro.

**Si el modelo no baja** (sin red, un 404), un `ModelBoundary` cierra la vista y
el estudio sigue: sin él, el error tiraba la escena entera.

## La luz del objeto suelto

No lleva el atlas del estudio: lleva tres luces direccionales pegadas a la
cámara y un piso de ambiente, sobre `MeshStandardMaterial` con la textura de
color, rugosidad 0,55 y sin metal. Los valores, en unidades de π (con 1 una
cara de frente muestra la textura tal cual):

| luz | color | fuerza | desde (cámara mira a -Z) |
|---|---|---|---|
| piso | `#d9dde6` | 0,3 | — |
| principal | `#fff1de` | 1,25 | arriba a la izquierda, adelante |
| relleno | `#b9c8ff` | 0,22 | de la derecha, a la altura |
| contra | `#ffffff` | 1,0 | atrás a la derecha, apenas arriba |

**Por qué así.** La textura ya trae la oclusión y la forma pintadas; la
sesión del piloto anotó que con tres luces fuertes queda oscura, porque la luz
cuenta la oclusión dos veces. Con el piso a 0,5 todo se leía blanco y plano; a
0,3 la principal dibuja el volumen y el lateral se separa del frente. La contra
venía de arriba y quemaba la tapa: bajó a casi horizontal. Se calibró mirando
`3-ficha.png` y `4-girada.png` de `ver-inspeccion.mjs` contra las dos capturas
de Fabri.

**En la mesada tiene la luz del estudio.** Con las luces enteras desde el
primer cuadro, al despegar era una calcomanía blanca sobre la cocina en
penumbra. Las luces arrancan al 22% (`LUZ_EN_LA_MESADA`) y llegan al 100% a los
seis décimos del vuelo.

## Accesible

- **Teclado.** Por cada objeto de los lugares del menú hay un botón «Mirar de
  cerca: …», invisible hasta que tiene el foco (abajo a la izquierda). En el
  estante las marcas ya son esos botones, y la señal de Pool también se alcanza
  con Tab: las que no se ven quedan `inert`, fuera del Tab. Al entrar al
  estante el foco cae en «Volver al inicio»; al
  cerrar una ficha vuelve a la marca que la abrió apenas deja de estar `inert`
  (`foco.ts`). El menú anuncia el lugar nuevo con su `aria-live`. Enter abre; el foco pasa a
  «Cerrar», las flechas giran, Esc cierra y el foco vuelve al botón. Las
  teclas se escuchan en la ventana: arrastrar en el canvas le saca el foco a
  la ficha, y sin eso las flechas y el Tab se escapaban.
- **Lector de pantalla.** La ficha es un `dialog` con `aria-modal`, rotulado
  por el nombre y descrito por la línea de qué es y la nota; los datos son una
  lista de definiciones. Tab no sale de la ficha: el estudio está a oscuras.
- **`prefers-reduced-motion`.** Sin vuelo: el objeto aparece frente a la cámara
  y vuelve a su lugar de un cuadro al otro, y la ficha entra sin fundido.

## Cuándo está

Siempre salvo con `?inspeccion=no`, en el estudio, con la pasada final (no con
`?sinpost`: la escena suelta la dibuja `Post`) y recién con la escena a la
vista. En escritorio —puntero fino y 1024 px o más—, todos los objetos; fuera
de ahí, sólo los de `enCelular`. Si la ventana deja de ser escritorio con un
objeto de otro lugar abierto, la vista se desmonta y todo vuelve a cero.

## Lo que cuesta

Medido el 2026-12-14 con `medir-inspeccion.mjs` y `medir-vram.mjs` contra
`vite preview`, a 1600 × 900, en Equipo. **Los fps se midieron con Blender
horneando en otra sesión**: valen como piso, no como medida limpia.

| | cerrada | abierta |
|---|---|---|
| fps | 60,1 | 60,0 |
| llamadas | 23 | 1 |
| ms de render | 0,8 | 0,3 |

| | |
|---|---|
| peso en frío | 0 KB: la espresso no se pide hasta el hover |
| el modelo | 877 KB, del hover a abierta 1,5 s en local |
| texturas en la placa | +1,33 MB al abrir; `medir-vram.mjs` da 15,5 MB de texturas antes |
| render targets | ninguno nuevo |
| tope de placa | 32 MB, texturas más búferes (Fabri, 2026-12-14); la escena va en 29,4 MB (ver [`rendimiento.md`](rendimiento.md)) y abrir suma 1,33 MB de texturas y ningún búfer: cabe |

Durante el vuelo suma 2 llamadas a las del estudio: el velo y el objeto.

**El estante**, medido el 2026-12-20 igual, contra el build, sin Blender
abierto:

| | cerrada | abierta |
|---|---|---|
| fps (Suzanne, pato) | 60,1 | 60,0 / 60,1 |
| llamadas | 15 | 1 |
| ms de render | 0,6–0,8 | 0,2 |

| | |
|---|---|
| los modelos | de 150 a 216 KB cada uno, de 340 a 4.028 triángulos, textura de 512² en UASTC; del hover a abierto, 1,5 s en local |
| peso en frío | 0 KB: cada uno se pide al pasarle por encima |
| el peor caso | los seis pedidos y uno abierto: 1 MB menos que la espresso abierta, porque al entrar al estante se suelta la espresso |
| placa | el estudio en 14,2 MB de texturas y 5,5 de búferes: 19,7 de 32 MB |

**Los pósters, la cafetera, el mate y la taza**, medidos el 2026-12-20 igual,
contra el build y sin Blender abierto:

| | cerrada | abierta | el modelo | del hover a abierto |
|---|---|---|---|---|
| King of Pop, desde Pool | 60,1 fps, 22 llamadas | 60,1 fps, 1 | 562 KB | 1,5 s |
| la taza, desde Cocina | 60,0 fps, 31 llamadas | 60,0 fps, 1 | 751 KB | 1,5 s |
| el mate, desde Equipo | 60,1 fps, 37 llamadas | 60,0 fps, 1 | 580 KB | 1,5 s |

| | |
|---|---|
| los ocho pósters, de a uno, y Soda abierto | quedan cuatro y suman 1,42 MB de texturas sobre Pool sin nada pedido |
| placa | 15,3 MB de texturas y 5,5 de búferes: 20,8 de 32 MB |
| el peor caso, sin medir | cuatro de 1024² pedidos en Cocina (espresso, cafetera, taza y un póster): unos 1,4 MB cada uno en la placa, 5,6 MB; con el estudio, unos 25 de 32 |

## La cocina

La máquina de espresso y los portafiltros son parte de la animación de Fabricio. Entre las dos cafeteras, sólo la de filtro ofrece inspección. La taza y el mate conservan sus fichas.

## Lo que no está resuelto

- **La gente no tapa la caja.** Las personas pueden quedar delante de un objeto clicable; las paredes y los muebles sí la tapan.
- **Al cerrar con el cursor encima**, la etiqueta vuelve con el siguiente
  movimiento, no en el mismo cuadro.
- **Los textos de la ficha** los escribió la sesión: Fabri los tiene que ver.
  Los del estante están chequeados (el pato en *The Pragmatic Programmer*,
  Suzanne con 500 caras desde 2002, el número de Dios de 2010), pero la voz es
  de la sesión.
- **Sumar objetos** es un renglón en `objetos.ts` más un modelo suelto con su
  textura, como el piloto de la espresso.
