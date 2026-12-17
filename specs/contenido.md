# Contenido

## Qué queremos

Que alguien entre, vea la cabaña, y al bajar entienda en treinta segundos qué
hace OT Web y por qué contratarnos.

La escena impresiona. El contenido convence.

---

## Decidido

### La estructura: el contenido depende de dónde estés parado

```
[ la cabaña ]     elegís un lugar en el menú o tocando la zona
     ↓ scroll
inicio     → la presentación del estudio
servicios  → qué hacemos
equipo     → quiénes somos
     ↓
Lo que hicimos + Hablemos      cierran siempre
```

La cabaña queda `sticky` y el panel sube encima y se queda ahí mientras se lee.
**Lo que el scroll no hace es mover la cámara**: la vista la elegís vos, y lo
que aparece al bajar es el contenido de *ese* lugar. Se probó al revés —que el
scroll fuera llevando la cámara de una vista a la otra— y no era lo pedido: la
cabaña es el índice, no un riel.

**Al bajar, la cabaña se cierra como un ojo** (2026-10-13). El panel que sube es
el párpado de abajo, y uno de arriba baja al mismo ritmo, con el mismo borde
verde: los dos se encuentran en el medio de la pantalla. Antes se cerraba sólo
desde abajo. El párpado es un `div` dentro del `<header>` que entra con
`transform`; donde hay `animation-timeline: scroll()` lo mueve el CSS en el
compositor, al mismo cuadro que el panel, y si no lo mueve `sitio/parpado.ts`.
Con el ojo cerrado la escena deja de dibujar: el aviso de `publicarActo` ahora
llega cuando el panel cruza la mitad, no cuando llega arriba. El contenido, a
su vez, entra de a poco: cada bloque con `data-revela` aparece al entrar en
pantalla, ver `sitio/revelar.ts`.

Las tres secciones están siempre en el DOM y sólo se muestra la elegida, para
que el contenido siga siendo indexable — **una vez que corre el JS**: `#root`
llega vacío. Para lo que no ejecuta JS, `index.html` trae un `<noscript>` con
nombre, servicios y equipo; si cambian `services.ts` o `team.ts`, hay que
tocarlo a mano.

**Accesibilidad, lo que se arregló el 2026-09-25:** el timelapse de Equipo tiene
botón de pausa (WCAG 2.2.2: lo que se mueve solo más de cinco segundos se tiene
que poder frenar) y arranca pausado con `prefers-reduced-motion`; las imágenes
grandes y el video llevan `width`/`height` para que el panel no salte al cargar;
el menú de la escena dejó de ser un `<header>` adentro de otro; las dos
navegaciones tienen nombre; y las fotos del equipo van sin `alt`, porque el
botón ya dice el nombre y se leía dos veces. El puente es `sitio/seccionActiva.ts`:
la escena publica el id, el sitio lo lee. No importa nada de three, o el bundle
principal se llevaría la librería entera y se perdería el corte de `lazy()`.

### El contenido va en HTML, no en la escena

Todo el texto es HTML normal.

*Por qué:* es lo que hace el sitio responsive de verdad y lo que permite que
Google entienda a qué nos dedicamos. Si todo fuera 3D no habría nada que
indexar. Para una empresa que vende software, eso no es un detalle.

### Los datos están separados de la vista

Todo el contenido vive en `src/data/`, sin lógica de presentación:

| archivo | qué tiene |
|---|---|
| `team.ts` | los cuatro: nombre, rol, bio, formación, skills, acento, rutas de modelo |
| `projects.ts` | fichas: nombre, cliente, categoría, descripción, features, stack |
| `caseStudies.ts` | el relato de cada proyecto: problema, solución, por qué |
| `services.ts` | la oferta |
| `creditos.ts` | los modelos 3D de terceros, para el pie de `?cabana`; el estudio es todo propio |

`stack.ts` —tecnologías con íconos de simpleicons.org— se borró el 2026-09-25:
no lo importaba nadie y obligaba a la CSP a permitir ese dominio.

*Por qué:* el contenido lo escriben personas, la vista la escribe quien esté
programando, y cambiar un texto no debería obligar a tocar un componente.

Por lo mismo, `projects.ts` guarda el ícono como **string con el nombre**, no
como componente importado: qué librería lo dibuje es decisión de la vista.

### Los acentos por integrante

Cada uno tiene su color, definido en `team.ts`:

| | |
|---|---|
| Iván | `#38BDF8` |
| Fabricio | `#10B981` |
| Joaquín | `#F59E0B` |
| Nilo | `#A855F7` |

Se usan en la ficha de cada uno y deberían mandar también en la luz de su rincón
de la cabaña.

### La consola: el sitio en clave PlayStation 1 (2026-12-17)

El sitio entero toma el aire de una consola de fin de los 90: pantallas de
memoria, menús de BIOS, bloques y marcos. Inspirado en el género, **no en un
producto**: nada de logos, nombres, textos ni la disposición de la pantalla de
memoria de ninguna consola real.

**La tipografía es propia: Taragüí.** Una pixel dibujada en una grilla —
mayúsculas de 5×7, minúsculas de 5 con ascendentes y descendentes de 2— que
`scripts/fuente-pixel.mjs` arma como TTF a mano (sin dependencias: cada glifo es
el contorno de sus píxeles soldados) y empaqueta como WOFF 1 con el zlib de
Node: 4 KB en `public/fonts/taragui/`. Cubre ASCII, el español entero, comillas,
rayas, €, flechas, ▶ ■ y bloques y marcos (█ ▓ ▒ ░ ─ │ ═ ║ y esquinas). El eme
son 8 píxeles suyos (1024 unidades, 128 por píxel), así que **a 16, 24 o 32 px
cada píxel cae entero**; los tamaños grandes se redondean a múltiplos de 8 con
`round()` (`tam-pixel [--tam:…]` en `index.css`). Los acentos de las
mayúsculas suben hasta 1,25 em: con menos interlineado tocan el renglón de arriba.
Para cambiar un glifo se toca su grilla en el script y se vuelve a correr.

| dónde | qué |
|---|---|
| Títulos, menús, rótulos, botones, números | **Taragüí**, nunca por debajo de 16 px |
| Párrafos | **JetBrains Mono** a 14 px: la pixel se lee bien en un menú, no en diez renglones |
| La ficha de inspección de la escena | **Helvena**, que queda sólo para eso |

Las tres van servidas por nosotros con `font-display: swap`. `index.html`
precarga Taragüí, que es la del arranque y el titular.

Los tamaños salen de una escala de cinco roles —título, subtítulo, texto, CTA y
rótulo— definida una sola vez en `src/index.css` (`--tipo-*` y las clases
`tipo-*`); `tipo-menu` queda lista para el menú de la escena.

**La paleta**, en `@theme`: el negro de siempre de fondo, el verde `#00E5A0` de
acento y tres azules de consola — `consola` (#060a1c) para los paneles,
`consola-barra` (#1d2c8f) para las barras de título y `consola-borde` (#5b6cf0)
para los marcos. Contrastes medidos (WCAG 2):

| par | contraste |
|---|---|
| crema sobre negro / sobre consola | 18,7 / 17,5:1 |
| crema sobre barra (y sobre la barra con el mouse, #2a3cb0) | 10,4 / 7,9:1 |
| crema/70 y crema/60 sobre consola | 8,7 / 6,6:1 |
| crema/60 sobre negro (pie, rótulos) | 6,7:1 |
| verde sobre consola / sobre negro | 11,9 / 12,7:1 |
| tinta sobre verde (lo elegido, el botón de mail) | 12,3:1 |
| marco sobre consola / sobre negro (borde, pide 3:1) | 4,5 / 4,9:1 |
| acentos del equipo sobre consola | de 5,0 (Nilo) a 9,2:1 |

**Las piezas** (`index.css`, capa `components`): `ventana` (marco doble y fondo
de consola) con su `ventana-barra` y la `trama` de puntos; `bisel` y
`bisel-verde`, botones con luz arriba a la izquierda que se invierten al
apretarlos; `sel`, el cursor ▶ de lo elegido —siempre ocupa su lugar para no
mover el texto, se ve sobre lo activo, abierto, apretado, con el mouse o con el
foco, y va con `aria-hidden` para no cambiar el nombre del botón: los scripts de
capturas buscan los botones por nombre exacto—; y `bloques`, la grilla de
celdas de memoria de "Qué incluye" y "Lo que hace". En la barra, la sección
elegida va invertida, tinta sobre verde, como el renglón marcado de un menú.

**La carga es un arranque.** `Cortina.tsx` dejó de ser negro mudo: mientras baja
la escena muestra un chequeo de consola propio —"OT·WEB", procesador, memoria
que cuenta hasta 8192K, video, mate cebado y una barra de bloques—. No alarga
nada: aparece mientras ya se carga y, si la escena llega antes, se va. **Sale a
negro puro**: al abrirse se apaga el texto en tres saltos y después la cortina en
cinco, así que el wireframe de la entrada sigue empezando sobre negro. Lo mueve
todo el CSS (`.arranque`); cada renglón aparece a su hora contada desde que
arrancó la página, y por eso al montarse por segunda vez —primero en `Portada`,
después en `CabinScene`— sigue donde iba en vez de empezar otra vez. Con menos
movimiento aparece entera y quieta.

**El cursor** es pixel y propio: flecha, mano y barra de texto, en SVG dentro de
`index.css` (salen de `scripts/cursores-pixel.mjs`), con el del sistema de
respaldo. La CSP ya permite `data:` en `img-src`.

**Nada se funde.** Los bloques con `data-revela` aparecen con un recorte que
baja a saltos (`steps()`), como una pantalla que se dibuja; la ventana del
proyecto se abre como un tubo, de una raya al centro hacia afuera; la barra de
Servicios entra en seis saltos. Todo es `clip-path` o `transform`, sin `filter`
animado. Con `prefers-reduced-motion` no hay ninguno.

*Antes, del 2026-09-21 al 2026-12-17:* Helvena en los titulares y JetBrains en
todo lo demás, líneas de 1 px como único separador.

**El hero no tiene imagen ni fondo.** Se sacaron la grilla que derivaba, la
banda verde que la barría y la foto de los chips, porque eran lo que lo hacía
leer como una plantilla. Queda el titular a todo el ancho y el logo en grande
detrás, dibujado en vector (`src/sitio/Marca.tsx`): el `marca.webp` es de 313
px y ampliado se pixela.

**Se fue Inter.** Es la tipografía por defecto de media web y era la mitad de por
qué la página parecía una plantilla. La otra mitad eran las tarjetas con esquinas
redondeadas y borde gris: **no queda ni un radio en el sitio** —salvo el tubo de
la terminal—, y servicios y equipo pasaron de grilla de tarjetas a filas
numeradas a todo el ancho.

El fondo baja a negro puro —el mismo con el que ya arrancaba la carga— y el verde
`#00E5A0` queda como único acento. Encima de todo va una capa de grano al 7%, que
ata el HTML con el render pixelado del canvas en vez de dejarlos como dos capas
de mundos distintos.

La referencia fue [basement.studio](https://basement.studio), **como vara de
energía y no como plantilla**: nada de copiarles elementos. Lo que se trajo es lo
que hace que una página de estudio no parezca un template, y engancha con algo
que ya estaba en el repo — el pedido de que la entrada se lea como un plano
técnico.

### Lo que hicimos es un carrusel con lente (2026-12-01)

Los proyectos eran tarjetas con borde y tres párrafos cada una, más dos franjas
de imagen con texto: la sección se leía pesada y, con cada proyecto nuevo, iba a
ser más larga. Ahora es un carrusel que no crece con la cantidad de obras: una
tira de portadas que una **lente de vidrio** dobla contra los costados, con un
filo de color en el borde. El centro queda derecho y nítido. Debajo, la ficha
del proyecto que está al centro —número, nombre, categoría y una línea—. Las
dos franjas se juntaron en una sola frase: "No reemplazamos a quien atiende,
factura o vende."

**El proyecto se abre en una ventana** (2026-12-03). Tocar una tarjeta, Enter
con el foco en el carrusel o "Ver el proyecto" en la ficha abren
`VentanaProyecto.tsx`: descripción, el problema, qué hicimos, por qué así, lo
que hace, el stack y el enlace al sitio si lo hay, con flechas para pasar de
uno a otro. Antes "Ver el caso" desplegaba todo debajo de la ficha y en el
teléfono había que scrollear mucho para pasarlo. Es un `<dialog>` nativo —el
foco queda adentro y Escape cierra—; en el teléfono ocupa la pantalla y se
scrollea sola, sin mover la página de atrás. Mientras está abierta, el carrusel
no deriva.

Cómo está hecho, en `src/sitio/carrusel/`:

- **Dos pasadas de three.** La tira plana se dibuja en un búfer 44% más grande
  que la vista por cada lado, porque la lente trae contenido de afuera del
  borde; un cuadro a pantalla completa lo muestrea deformado. Sin ese margen,
  los costados salen estirados o vacíos.
- **La lente** es una elipse girada 65° que sólo deforma del 58% de su radio
  para afuera, con doce muestras por píxel en el borde para la dispersión.
- **Se recorre** arrastrando, con la rueda horizontal, con las flechas del
  teclado (Inicio vuelve al primero) o con los botones de la ficha. Tocar una
  tarjeta la trae al centro y abre su proyecto. Al soltar sigue de largo y se imanta a la
  tarjeta más cercana. Quieta 1,8 s, deriva sola; se frena con el mouse encima
  o con el foco.
- **La rueda vertical no la toma.** El original sí, pero ahí el carrusel es la
  página entera; acá encima del carrusel la rueda tiene que seguir bajando.
- **Entra con la sección**: suben las tarjetas escalonadas, crecen y aparece la
  lente. Con `prefers-reduced-motion` no hay entrada, deriva ni inercia.
- **Sin WebGL**, una tira de portadas quietas con scroll.
- **Las portadas se dibujan** en un canvas 2D (`portadas.ts`) mientras no haya
  capturas: nombre en Taragüí, categoría y lo que hace, sobre la consola. Si un proyecto tiene
  `image` en `projects.ts`, va la captura.
- **El motor entra con `import()`**: el bundle principal no se lleva three. Su
  ciclo se apaga cuando el carrusel no se ve —incluida la pestaña oculta o
  otra sección elegida— y al desmontar devuelve el contexto WebGL.

**Servicios, con el mismo criterio** (2026-12-01). Eran cuatro tarjetas con
párrafo y lista, tres imágenes sueltas, un recuadro de "Cómo lo construimos" y
los pasos en cajas dentro de otra caja. Ahora los servicios son filas con el
nombre en grande que se abren de a una —la primera viene abierta— y muestran
el párrafo y "Qué incluye". "Cómo trabajamos" son tres columnas con el número
calado, sin cajas; "Cómo lo construimos" quedó dentro de Construcción. Cierra
"Lo que entregamos", que antes estaba en Inicio como "Cómo entregamos", con la
terminal vieja. Los títulos se acortaron a "Integraciones" y "Mantenimiento"
para que entren en grande, y salieron las imágenes que ya no se usaban: entre
ellas una de código que firmaba pedidos a la API de TikTok, que no tenía nada
que hacer en la página de un estudio.

`scripts/ver-carrusel.mjs` saca capturas en escritorio y celular, quieto y
arrastrando, contra `pnpm run preview`.

### Honestidad en las métricas

`caseStudies.ts` tiene un campo `metrics` opcional, y está vacío a propósito
donde no hay datos medidos. **No se inventan números de uso.** Si un proyecto no
tiene métricas verificables, no muestra métricas.

---

## Abierto

**El texto de cada sección.** Los datos están, falta la redacción de la landing
en sí: el titular, la bajada, los llamados a la acción.

**Las capturas de los proyectos.** El carrusel vive de la imagen y las
portadas tipográficas son un puente. Con una captura por proyecto en
`public/img/` y su ruta en `image`, el carrusel la usa sin tocar código.

**Qué se hace con el ambiente sonoro.** `scene/audio/sfx.ts` tiene efectos
sintetizados con Web Audio, sin archivos. Falta decidir si la cabaña suena
—fuego crepitando, viento afuera— y con qué.

**El botón de sonido.** Si hay audio, hace falta uno visible y apagado por
defecto. El navegador no deja sonar nada hasta que la persona toca la pantalla:
la consola del juego viejo llegó a escupir 178 avisos de `AudioContext was not
allowed to start` por no respetar eso.

---

## Trampas

**El audio no puede arrancar solo.** Política de autoplay: hace falta un gesto
de la persona. Un botón de sonido apagado por defecto, y el audio arranca con
ese clic.

**No mezclar contenido con presentación.** Si un archivo de `src/data/` empieza
a importar algo de React o de una librería de UI, algo se hizo mal.
