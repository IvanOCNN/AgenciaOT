# Contenido

## Qué queremos

Que alguien entre, vea el estudio, y al bajar entienda en treinta segundos qué
hace OT Web y por qué contratarnos.

La escena impresiona. El contenido convence.

---

## Decidido

El globo junto a la marca abre el selector de idioma en celular y escritorio.
La landing se muestra desde el primer render en el primer idioma compatible
del navegador (español, inglés o portugués). Si ninguno coincide, usa español.
El selector permite fijar cualquiera de los tres en este navegador o volver
a Automático. Cambiar de idioma recarga el sitio para sincronizar también
los datos de la escena y el trazado del titular. Sin almacenamiento, la
elección se conserva en la URL. El HTML sin JavaScript sigue en español.
Los demás idiomas se abren con Google Translate en otra pestaña a pedido.
Sólo se comparte la dirección pública sin parámetros ni fragmentos.
El original queda abierto. La traducción alcanza el texto HTML, sin cambiar
imágenes, videos ni texturas del estudio.

En teléfono vertical se ve primero la cámara y debajo el título de la sección. Servicios y Equipo abren con su propio encabezado, sin repetir la presentación de Inicio.

### La estructura: el contenido depende de dónde estés parado

```
[ el estudio ]    lo primero que se ve; elegís un lugar en el menú o tocando la zona
     ↓ scroll
[ el hero ]       "Agencia de desarrollo de software": sube y tapa el estudio
     ↓ scroll
inicio     → la presentación del estudio y Lo que hicimos
servicios  → qué hacemos
equipo     → quiénes somos
     ↓
Hablemos                      cierra siempre
```

**El hero va después del estudio** (2026-12-18, `sitio/Hero.tsx`): al abrir se ve
el estudio, y al bajar el hero sube mientras el estudio se deshace en
cuadraditos. Desde el 2026-12-21 el titular queda sin bajada debajo. Después
sigue el panel. La marca y Contacto ya no van
en el hero ni en una barra del panel: están en la barra fija de arriba
(`sitio/Barra.tsx`), con el menú de la escena al centro. Ver
[camaras.md](camaras.md#el-menú). Se probó abrir con el
hero arriba y, el mismo día, abrir parado en el hero con el estudio encima: a
Fabri no le gustó ninguna.

El estudio queda `sticky` y el panel sube encima y se queda ahí mientras se lee.
En Inicio, Contacto sigue al recorrido en el flujo normal para que no tape
los botones de navegación al mover el foco. En Servicios y Equipo el panel
se clava hasta el final de `<main>`. El `<footer>` va afuera, para que
un lector de pantalla lo tome como pie del sitio, y `main` termina con una copia
invisible del pie, que mide lo mismo. El pie (`sitio/Pie.tsx`) es el logo y, a
la derecha, **Repositorio**: el enlace a AgenciaOT, la copia pública del código
(2026-12-28; antes era sólo el logo). El logo, igual que el de la barra, lleva
al inicio del estudio y conserva el nombre accesible.
En la portada plana y en la versión sin JavaScript también se muestra el
símbolo y se conserva el nombre accesible en el título.
El pie va encima, pegado abajo de `#estudio`. Sin la copia el panel se
despega antes y, como Contacto mide menos que una pantalla, se ve.
**Lo que el scroll no hace es mover la cámara**: la vista la elegís vos, y lo
que aparece al bajar es el contenido de *ese* lugar. Se probó al revés —que el
scroll fuera llevando la cámara de una vista a la otra— y no era lo pedido: la
cabaña es el índice, no un riel.

**El titular del hero se traza al pasar el mouse** (2026-12-20,
`sitio/trazado.ts`): cerca del cursor el relleno se va y queda el contorno en
puntos, con tres recuadros que lo enmarcan y dicen sus coordenadas. Sale del
"Vector Wordmark" de Originkit, que hacía del texto una imagen en WebGL; acá el
titular sigue siendo HTML, con su letra y su color, y se calan dos capas con
`mask-image`. Los puntos se dibujan una vez, al primer hover, y el relleno se
borra encima para que no se vean los cruces de Helvena. En reposo no hay
máscara ni cuadros; sin mouse o con movimiento reducido, no hay efecto.

**Al bajar, el estudio se deshace en cuadraditos** (2026-12-20,
`sitio/disolucion.ts`): es la entrada al revés, y va con el look PS1. Se lo
comen desde abajo, por donde sube el hero, y uno de cada tres se prende en verde
justo antes de irse. Es un lienzo de un píxel por cuadradito, unos 56 por alto
de pantalla, que el CSS estira sin suavizar. Cada cuadradito se va siempre en
el mismo momento y vuelve al subir. Lo lleno va por delante del borde del hero
y con `prefers-reduced-motion` se funde a negro. El 2026-12-21 se probó un
~~frente de líneas de monitor con filo verde~~ y Fabri pidió recuperar los
cuadraditos tal como estaban en `c567abd`.
Termina en `CIERRE`, al 70% de una pantalla, y ahí la escena deja de dibujar. Al
50%, lo que tardaba el ojo, quedaba un rato de pantalla negra antes del título.

Reemplaza al cierre como un ojo, que a Iván no le gustaba. **El ojo sigue con
`?ojo` para comparar**; cuando se decida, se borran `parpado.ts`, `Curva.tsx` y
sus reglas de `index.css`. Los dos párrafos que siguen son de ese cierre.

**Al bajar, la cabaña se cierra como un ojo** (2026-10-13). El panel que sube es
el párpado de abajo, y uno de arriba baja al mismo ritmo, con el mismo borde
verde: los dos se encuentran en el medio de la pantalla. Antes se cerraba sólo
desde abajo. El párpado es un `div` dentro del `<header>` que entra con
`transform`; donde hay `animation-timeline: scroll()` lo mueve el CSS en el
compositor, al mismo cuadro que el panel, y si no lo mueve `sitio/parpado.ts`.

**El filo de cada párpado es una curva** (2026-12-18, `sitio/Curva.tsx`): hasta
ahí eran dos bordes rectos y se leía como una persiana, no como un ojo. Cada
uno lleva un SVG de medio alto que el scroll aplasta en Y: crece hasta el
primer cuarto y después vale 1 − avance, así las dos curvas se tocan siempre en
los costados y al cerrar quedan planas. El trazo verde se apaga en el último
15%: aplastado del todo quedaba en puntitos. Con la pantalla parada la curva
va al 150% de ancho, con las puntas afuera, porque si no el ojo salía más alto
que ancho.

Cuando ya no se ve, la escena deja de dibujar: el aviso de `publicarActo` llega
al terminar la disolución, no cuando el hero llega arriba. El contenido, a
su vez, entra de a poco: cada bloque con `data-revela` aparece al entrar en
pantalla, ver `sitio/revelar.ts`.

Las tres secciones están siempre en el DOM y sólo se muestra la elegida, para
que el contenido siga siendo indexable — **una vez que corre el JS**: `#root`
llega vacío. Para lo que no ejecuta JS —un buscador que no renderiza, alguien con
JS apagado— el `<noscript>` de `index.html` trae el sitio en HTML estático:
servicios y cómo trabajamos, los proyectos, el equipo y el correo. Lo escribe el
build desde `src/data/` (`sitio/sinJs.ts`, cargado por el plugin `sin-js` de
`vite.config.ts`), así no se toca a mano. La bajada es la `description` de la
página. Sin scripts; el estilo va en un `<style>` propio, que la CSP permite
(`style-src 'unsafe-inline'`), y toma las fuentes del CSS del sitio. Con JS el
`<noscript>` no se parsea: no cuesta nada ni duplica el `<main>`.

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
| `team.ts` | los cuatro: nombre, rol, bio, especialidades, skills, acento, rutas de modelo |
| `projects.ts` | fichas: nombre, cliente, categoría, descripción, features, stack |
| `caseStudies.ts` | el relato de cada proyecto: problema, solución, por qué |
| `services.ts` | la oferta |
| `objetos.ts` | lo que se puede inspeccionar en el estudio y su ficha ([`inspeccion.md`](inspeccion.md)) |
| `maquetas/` | datos de ejemplo para Repuestos Requena, mobot y CADAMA |

`stack.ts` —tecnologías con íconos de simpleicons.org— se borró el 2026-09-25:
no lo importaba nadie y obligaba a la CSP a permitir ese dominio. Lo mismo
`creditos.ts` —los modelos 3D de terceros del pie de `?cabana`—, que se fue el
2026-12-15 con la cabaña: el estudio es todo propio.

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

### La tipografía: dos familias y un acento

*Cambiado el 21 de septiembre de 2026. El recorrido anterior —Bebas Neue, después
Cook Conthic para el titular— quedó en el historial.*

*El 2026-12-17 se probó una interfaz de consola —fuente pixel propia, ventanas
de marco doble, arranque tipo BIOS— y se volvió atrás el mismo día: Fabri la
vio publicada y el PS1 queda sólo en el render 3D. Está en el historial, en el
PR #26.*

| dónde | qué |
|---|---|
| Titulares, números y el hero | **Helvena**, variable 400–900, de Envato Elements |
| Todo lo demás | **JetBrains Mono**: bajadas, listas, rótulos y botones |

**El archivo de Helvena no está en este repo**: su licencia no deja repartirlo.
Acá tampoco están su `@font-face` ni su `preload`; lo que sigue es lo del sitio.

Las dos van **servidas por nosotros**, en `public/fonts/`, con `font-display:
swap`. Helvena lleva además un `preload` en el `index.html` porque es la del
titular de la portada: sin él, el primer cuadro sale en la fallback y salta.
**Si cambia la fuente del titular, cambia esa línea**: Bebas y Cook Conthic
quedaron precargándose después de dejar de usarse.

Los tamaños salen de una escala de cinco roles —título, subtítulo, texto, CTA y
rótulo— definida una sola vez en `src/index.css` (`--tipo-*` y las clases
`tipo-*`). Quedan afuera a propósito el titular del hero, la firma de
contacto y los nombres sobre las fotos del equipo.

**El hero no tiene imagen ni fondo.** Se sacaron la grilla que derivaba, la
banda verde que la barría y la foto de los chips, porque eran lo que lo hacía
leer como una plantilla. Queda el titular a todo el ancho y el logo en grande
detrás, dibujado en vector (`src/sitio/Marca.tsx`): el `marca.webp` es de 313
px y ampliado se pixela.

**Se fue Inter.** Es la tipografía por defecto de media web y era la mitad de por
qué la página parecía una plantilla. La otra mitad eran las tarjetas con esquinas
redondeadas y borde gris: **no queda ni un radio en el sitio**, lo que separa es
una línea de 1 px, y servicios y equipo pasaron de grilla de tarjetas a filas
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

### Lo que hicimos son tarjetas que se apilan (2026-12-25)

Pedido de Iván, con basement.studio de referencia: cada proyecto muestra una
imagen grande a la izquierda y, al lado, qué es, de qué tipo y su nombre. Al
bajar, el proyecto queda clavado bajo el título y **el siguiente sube y lo
tapa** (*sticky stacking*). Reemplaza al carrusel y a la demo con capturas.

- **Es `position: sticky` y nada más** (`Presentacion.tsx`): sin JS de scroll. El
  título se clava bajo la barra y mide `--alto-proyectos`; las tarjetas, debajo.
  La imagen es 16:9 y se recorta si la ventana es baja, para que la tarjeta entre
  entera. Con menos de 600 px de alto no se clavan: pasan de largo.
- **Una tarjeta más alta que la siguiente no asoma**: cada una lleva abajo una
  franja negra. Un ancestro con `overflow: hidden` o una grilla en la lista
  romperían el `sticky`.
- **Con Tab** la tarjeta enfocada se lleva a donde se la ve entera; el navegador
  da por visible a una clavada aunque esté tapada.

**La página de cada proyecto** (`FichaProyecto.tsx`). A la izquierda, fijos,
cliente, año, tipo, el relato y los otros proyectos; a la derecha las imágenes,
**dos a la mitad y una entera**, y de nuevo (`vaEntera`; si la última queda sola,
va entera). En el celular, todo en una columna. Es un `<dialog>` a pantalla
completa y va en la dirección (`#proyecto-mobot`): Atrás vuelve a la lista en el
mismo lugar y el enlace se puede compartir.

- **Sin enlace al sitio** por ahora: Requena es privado. `url` sigue en los datos.
- **El año no se inventa**: los tres son de 2026 (lo dijo Iván); `year` es opcional
  y sin él no hay renglón.
- **Las imágenes** son `gallery`, en `projects.ts`; la primera es la de la lista:
  el frente del local en Requena, la portada de la tienda en CADAMA y la torre en
  mobot. **Las pantallas de mobot y Requena, siempre con datos ficticios.**
  Las de Requena (2026-12-25) son las de su CRM tal cual, sin tocar la interfaz:
  corre una copia de su frontend con la API respondida en local por datos
  inventados y sin salida a la red. Las capturas originales no se publican.
- **Con el mouse o el foco encima**, la imagen de la lista pasa por todas las del
  proyecto, y al salir vuelve la primera (`ImagenesQueRotan.tsx`). **La segunda
  aparece al toque** y las que siguen, cada 3 s: con 3 s de entrada no se entendía
  que había más. La segunda se baja junto con la primera; las demás, recién ahí, y
  la que no llegó se saltea. En el celular no
  hay hover: queda la primera. Con menos movimiento, cambian sin fundido.

**Se prueba también en `dev`**: StrictMode monta dos veces, y el `close` del primer
montaje llegaba tarde y cerraba la página apenas se abría. En el build no pasaba.

`scripts/ver-proyectos.mjs` lo recorre y lo comprueba en cinco tamaños.

### Antes: un carrusel con lente (2026-12-01 al 2026-12-25)

**Ya no se muestra.** El código (`src/sitio/carrusel/`, `VentanaProyecto.tsx`,
`Recorrido.tsx`, `src/sitio/maquetas/`) sigue en el repo sin usarse.

Los proyectos eran tarjetas con borde y tres párrafos cada una, más dos franjas
de imagen con texto: la sección se leía pesada y, con cada proyecto nuevo, iba a
ser más larga. Ahora es un carrusel que no crece con la cantidad de obras: una
tira de portadas que una **lente de vidrio** dobla contra los costados, con un
filo de color en el borde. El centro queda derecho y nítido. Debajo, la ficha
del proyecto que está al centro —número, nombre, categoría y una línea—.

**Cada proyecto se prueba en la página** (2026-12-21). Debajo del carrusel,
en lugar de la mano y el texto general, va una única demo navegable. Al costado
se cuenta qué necesitaba el cliente, qué hicimos, por qué y con qué. Una pista
explica la pantalla que se está usando. En celular el caso se lee debajo. Por debajo de 768 px las capturas originales arrancan en Detalle, centradas en la zona relevante. Completa encaja toda la captura y Zoom + muestra el tamaño original. Al ampliar se conservan pantalla y escala. Cerrar devuelve el foco al control de apertura. Se pueden desplazar con el dedo y recorrer desde los controles marcados o el selector de pantallas.
Quedan Repuestos Requena, mobot y CADAMA. El sistema privado de Requena
no muestra su dirección ni ofrece «Ver el sitio», ni siquiera sin JavaScript.
Los enlaces públicos son para mobot y CADAMA.

~~La demo sólo se abría en una ventana~~ (2026-12-03). Ahora tocar una tarjeta
o pulsar Enter lleva a la ficha. Las flechas y la tira cambian el producto y el
relato juntos. Se pausa el avance automático al llegar a la demo para poder
explorar las capturas. El recorrido se monta cuando
se acerca a la vista. «Ampliar demo» lleva la misma instancia a un `<dialog>`
nativo. Escape devuelve el foco y se puede seguir donde se estaba. Cambiar de
producto sí reinicia el ejemplo. La página puede seguir desplazándose al llegar
al borde de la captura ampliada.

**Equipo y contacto** (2026-12-21). La presentación de los cuatro programadores
se lee sólo en Quiénes somos. El timelapse es la vista del cowork y
va después de las fotos y la terminal, antes de «Desde Argentina» y su mapa.
**La ficha de cada uno dice su rol, qué hace y sus especialidades, no qué
estudia** (Iván, 2026-12-26): con las carreras en curso quedaba poco profesional.
**El sitio dice Argentina y no Chaco, Corrientes ni el NEA** (Iván, 2026-12-25):
nombrar las provincias daba a entender que sólo trabajamos ahí. El
video se reproduce en bucle mientras está a la vista, con su botón de pausa.
Hablemos abre WhatsApp o un borrador de
Gmail dirigido al estudio desde la cuenta del visitante. También se ofrece el
correo para quien use otro cliente. Los destinos salen de `data/services.ts`
y están disponibles en el HTML sin JavaScript.

Cómo está hecho, en `src/sitio/carrusel/`:

- **Las tarjetas** miden un tercio del ancho en la compu, hasta 760 px, y el
  80% en el celular (2026-12-18; antes, 20,5% hasta 470 y 64%). El carrusel
  mide de alto `min(84vw, 30rem)` en el celular y `min(32vw, 64vh, 48rem)`
  desde `sm`; si la vista es baja, la tarjeta se achica para entrar.
  `anchoTarjeta`, en `portadas.ts`, lo usan el motor y el respaldo.
- **La tira se dibuja dos veces.** Derecho en la pantalla, a su resolución, y
  en un búfer que se agranda por cada lado un 40% del alto de la vista, porque
  la lente trae contenido de afuera del borde; un cuadro a pantalla completa
  muestrea ese búfer deformado y lo pinta encima sólo donde la lente dobla. Sin
  ese margen, los costados salen estirados o vacíos. Antes todo pasaba por el
  búfer, topado en 2,4 millones de píxeles y a 1,5x como mucho: en una pantalla
  de 1440 salía a menos de 1x y el texto del centro se veía lavado.
- **Nítidas al píxel.** La tarjeta mide en pantalla un número entero de
  píxeles, con la misma paridad que la vista, y su portada se dibuja de ese
  tamaño: quieta en el centro, cada píxel de la portada cae en uno de la
  pantalla. Si la tarjeta cambia de tamaño, el motor la redibuja.
- **La lente** es una elipse girada 65° que sólo deforma del 58% de su radio
  para afuera, con doce muestras por píxel en el borde para la dispersión.
  Crece con la vista apaisada, y lo justo para que las esquinas de la tarjeta
  del centro no lleguen a donde dobla: en el celular, con la tarjeta al 80%, le
  corría el texto.
- **Se recorre** arrastrando, con la rueda horizontal, con las flechas del
  teclado (Inicio vuelve al primero) o con los botones de la ficha. Tocar una
  tarjeta la trae al centro y baja a su ficha. Al soltar sigue de largo y se imanta a la
  tarjeta más cercana. Quieta 1,8 s, deriva sola; se frena con el foco del
  teclado y al llegar a la demo, pero no con el mouse encima de las portadas.
- **La rueda vertical no la toma.** El original sí, pero ahí el carrusel es la
  página entera; acá encima del carrusel la rueda tiene que seguir bajando.
- **Entra con la sección**: suben las tarjetas escalonadas, crecen y aparece la
  lente. Con `prefers-reduced-motion` no hay entrada, deriva ni inercia.
- **Sin WebGL**, una tira de portadas quietas con scroll, con el primer fondo.
- **Las portadas son dos capas** dibujadas en canvas 2D (`portadas.ts`). Arriba,
  el texto en un lienzo transparente: la barra, número, nombre en Helvena,
  categoría y lo que hace. Debajo, el fondo, oscurecido —parejo, y más donde va
  el texto— para que se lea encima. Un fondo sale de una de dos fuentes:
  - Una maqueta dibujada en código si se configura `maqueta`. Ninguno de los tres proyectos actuales usa esta opción.
  - **Capturas** de los productos originales mediante `images`, recortadas tipo cover y pegadas arriba.

  Sin ninguna de las dos, queda sólo la tipográfica.
- **Los fondos rotan** cada 3 s, con un fundido de 0,6 s y el texto quieto
  encima. Cada proyecto cambia un tercio de período después del anterior, para
  que no cambien todos en el mismo cuadro. Con un solo fondo o con
  `prefers-reduced-motion` no rotan; con el carrusel fuera de vista o con la
  ventana del proyecto abierta, el reloj de los fondos se frena. Cada tarjeta es
  un `ShaderMaterial` que mezcla dos fondos y pone el texto encima, en sRGB
  como el canvas 2D.
- **El motor entra con `import()`**: el bundle principal no se lleva three. Su
  ciclo se apaga cuando el carrusel no se ve —incluida la pestaña oculta o
  otra sección elegida— y al desmontar devuelve el contexto WebGL.

**Servicios, con el mismo criterio** (2026-12-01). Eran cuatro tarjetas con
párrafo y lista, tres imágenes sueltas, un recuadro de "Cómo lo construimos" y
los pasos en cajas dentro de otra caja. Ahora los servicios son filas con el
nombre en grande que se abren de a una —vienen todas cerradas, con una flecha hacia abajo que se da vuelta al abrir— y muestran
el párrafo y "Qué incluye". "Cómo trabajamos" son tres columnas con el número
calado, sin cajas; "Cómo lo construimos" quedó dentro de Construcción. Cierra
"Lo que entregamos", que antes estaba en Inicio como "Cómo entregamos", con la
terminal vieja. Los títulos se acortaron a "Integraciones" y "Mantenimiento"
para que entren en grande, y salieron las imágenes que ya no se usaban: entre
ellas una de código que firmaba pedidos a la API de TikTok, que no tenía nada
que hacer en la página de un estudio.

**La tira del stack** (2026-12-20). Entre "Cómo trabajamos" y "Lo que
entregamos" corre una tira con los logos de las herramientas con que trabajamos, sin
nombres: de borde a borde de la pantalla, desvanecida a los costados, y se
frena con el mouse. Los nombres los lee el lector de pantalla y salen al pasar
el mouse; la versión sin JavaScript los lista. Son dieciséis, sacados del stack
de los proyectos y de los skills del equipo. Los logos son de Simple Icons
(CC0), que no tiene ni OpenAI ni Playwright; `scripts/logos-stack.mjs` copia
los que se usan a un sprite, `src/data/stack.svg`, y sus nombres a
`src/data/stack.ts`, y es donde se suma o se saca uno. Los caminos no van en el
JS: eran 9 kB comprimidos de más en el bundle inicial; el sprite se importa con
`?url`, sale con hash y se cachea para siempre. Lleva dos copias de la lista y corre media tira
por vuelta, así empalma sin salto; con movimiento reducido queda quieta y en
renglones (`data-deco`: si no, la regla general la dejaría corrida a la mitad).

`scripts/ver-carrusel.mjs` saca capturas en escritorio y celular, quieto y
arrastrando. `scripts/ver-demos.mjs` prueba los recorridos con capturas,
el zoom, la ampliación y los enlaces de contacto. Usar el build
servido por `scripts/servir-con-csp.mjs` para verificar también los headers.

### Honestidad en las métricas

`caseStudies.ts` describe las necesidades del negocio y cómo se atendieron.
**No se inventan números de uso.** Si un proyecto no
tiene métricas verificables, no muestra métricas.

---

### Recorridos con capturas originales

Desde el 2026-12-25 las capturas se ven quietas en la página de cada proyecto; lo
de los botones encima vale sólo para `Recorrido.tsx`, que ya no se muestra.

Las tres fichas de proyecto usan WebP en public/img/recorrido, con datos de
prueba. Requena se captura desde su frontend con respuestas locales ficticias.
De mobot se ven cinco pantallas (2026-12-21): la portada con la torre, la
sección de desarrolladoras y la bandeja de consultas salen de su página pública,
a 1600 × 1025; el inventario, con la 4C reservada, y Leads —la lista, el chat de
WhatsApp y la ficha— salen del frontend del CRM con respuestas locales
ficticias, como Requena. Cuentan una sola historia: Lucía pregunta por la 4C,
Ana se la reserva y la torre la muestra en naranja. Reemplazan a los cuatro estados de la torre, que eran casi la
misma imagen. Las del panel con contadores en cero o contactos de prueba no se
usan. Su portada en el carrusel rota tres: torre, edificio e inventario. La tienda
corresponde al frontend de CADAMA con productos de prueba.

Recorrido.tsx vincula las pantallas con botones sobre los controles originales.
En caseStudies.ts cada destino tiene centro, ancho y alto en porcentajes.
También hay botones de texto para el teclado y las pantallas chicas, y zoom
para leer los detalles. El visitante puede recorrer los pasos capturados.
Nunca se envían mensajes, reservas ni compras. Las maquetas anteriores se
conservan como referencia fuera del recorrido.

### Música del estudio

El casete de la barra reproduce **Paraná, 3 AM**, un instrumental original
para el estudio de 85 segundos. El MP3 se sirve desde el sitio y pesa 1,37 MB.
Al entrar está en silencio y sólo
se descarga al tocar el casete. El botón se pone verde al sonar. Otro toque
pausa y el siguiente retoma desde ese punto. Al terminar vuelve al principio.

Se puede navegar por el menú y recorrer el sitio sin interrumpir el tema.
Al ocultar la pestaña se pausa y al volver retoma si estaba sonando.
Los efectos del gato y los juegos conservan su propio control en el menú móvil.

## Abierto

**Las imágenes definitivas y el año de cada proyecto.** Las pasa Iván; van en
`gallery` y `year`, en `projects.ts`. Ver
[`capturas-de-proyectos.md`](capturas-de-proyectos.md).

---

## Trampas

**El audio no puede arrancar solo.** Política de autoplay: hace falta un gesto
de la persona. Un botón de sonido apagado por defecto, y el audio arranca con
ese clic.

**No mezclar contenido con presentación.** Si un archivo de `src/data/` empieza
a importar algo de React o de una librería de UI, algo se hizo mal.
