# Contenido

## Qué queremos

Que alguien entre, vea el estudio, y al bajar entienda en treinta segundos qué
hace OT Web y por qué contratarnos.

La escena impresiona. El contenido convence.

---

## Decidido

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
el estudio, y al bajar el hero sube con un barrido de líneas. Después sigue
el panel. La marca y Contacto ya no van
en el hero ni en una barra del panel: están en la barra fija de arriba
(`sitio/Barra.tsx`), con el menú de la escena al centro. Ver
[camaras.md](camaras.md#el-menú). Se probó abrir con el
hero arriba y, el mismo día, abrir parado en el hero con el estudio encima: a
Fabri no le gustó ninguna.

El estudio queda `sticky` y el panel sube encima y se queda ahí mientras se lee.
El panel se clava hasta el final de `<main>`; el `<footer>` va afuera, para que
un lector de pantalla lo tome como pie del sitio, y `main` termina con una copia
invisible del pie, que mide lo mismo aunque el texto se parta (43 px, 58 en 360 px
de ancho). El pie va encima, pegado abajo de `#estudio`. Sin la copia el panel se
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

**El barrido al bajar** (2026-12-21, `sitio/disolucion.ts`). Un frente de
líneas de monitor con un filo verde sigue el scroll en los dos sentidos. La
franja negra se adelanta al borde del hero para que no se vea el corte. Con
`prefers-reduced-motion` sólo queda el fundido. Reemplaza la
~~desintegración en cuadrados del 2026-12-20~~ para evitar los destellos
aleatorios sobre el estudio sin cambiar la cámara ni los materiales.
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
al terminar el barrido, no cuando el hero llega arriba. El contenido, a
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
| `team.ts` | los cuatro: nombre, rol, bio, formación, skills, acento, rutas de modelo |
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

### Lo que hicimos es un carrusel con lente (2026-12-01)

Los proyectos eran tarjetas con borde y tres párrafos cada una, más dos franjas
de imagen con texto: la sección se leía pesada y, con cada proyecto nuevo, iba a
ser más larga. Ahora es un carrusel que no crece con la cantidad de obras: una
tira de portadas que una **lente de vidrio** dobla contra los costados, con un
filo de color en el borde. El centro queda derecho y nítido. Debajo, la ficha
del proyecto que está al centro —número, nombre, categoría y una línea—.

**Cada proyecto se prueba en la página** (2026-12-21). Debajo del carrusel,
en lugar de la mano y el texto general, va una única demo navegable. Al costado
se cuenta qué necesitaba el cliente, qué hicimos, por qué y con qué. Una pista
explica la pantalla que se está usando. En celular el caso se lee debajo.
Quedan Repuestos Requena, mobot y CADAMA. El sistema privado de Requena
no muestra su dirección ni ofrece «Ver el sitio», ni siquiera sin JavaScript.
Los enlaces públicos son para mobot y CADAMA.

~~La demo sólo se abría en una ventana~~ (2026-12-03). Ahora tocar una tarjeta
o pulsar Enter lleva a la ficha. Las flechas y la tira cambian el producto y el
relato juntos. Se pausa el avance automático al llegar a la demo para poder
leer y escribir sin perder el trabajo. Se carga sólo la maqueta elegida cuando
se acerca a la vista. «Ampliar demo» lleva la misma instancia a un `<dialog>`
nativo. Escape devuelve el foco y se puede seguir donde se estaba. Cambiar de
producto sí reinicia el ejemplo. La página puede seguir desplazándose al llegar
al borde de una lista dentro de la demo.

**Equipo y contacto** (2026-12-21). La presentación de los cuatro programadores
del NEA se lee sólo en Quiénes somos. El mapa crece un poco y el timelapse
queda como única vista del cowork. Hablemos abre WhatsApp o un borrador de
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
  - **Una maqueta**, si el proyecto tiene `maqueta` en `projects.ts`: pantallas
    de su sistema dibujadas en código con datos inventados. Hoy, Repuestos
    Requena (`carrusel/maquetas/requena.ts`, con los datos de
    `data/maquetas/requena.ts`): Conversaciones, Presupuestos IA, Panel del día
    y Auditoría, en el tema claro del CRM. Y CADAMA
    (`carrusel/maquetas/cadama.ts`, con `data/maquetas/cadama.ts`): inicio,
    catálogo, producto, carrito lateral y pago, con los colores de la tienda.
    Y mobot (`carrusel/maquetas/mobot.ts`, con `data/maquetas/mobot.ts`): la
    grilla de unidades de una torre, el pipeline, la bandeja con la
    conversación y el resumen de la IA, y el inicio con «Mi día», en el tema
    oscuro del sistema. Sus leads, asesores y la torre son inventados: las
    capturas del sistema tienen contactos reales de WhatsApp. Se dibujan en una vista lógica de 1040 × 638, la proporción del hueco
    debajo de la barra.
  - **Capturas**, si no: `images`, recortadas tipo cover y pegadas arriba.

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
arrastrando. `scripts/ver-demos.mjs` prueba una conversación, una reserva,
una compra simulada, la ampliación y los enlaces de contacto. Usar el build
servido por `scripts/servir-con-csp.mjs` para verificar también los headers.

### Honestidad en las métricas

`caseStudies.ts` describe las necesidades del negocio y cómo se atendieron.
**No se inventan números de uso.** Si un proyecto no
tiene métricas verificables, no muestra métricas.

---

### La maqueta del CRM de Requena (2026-12-18)

En la ficha de Repuestos Requena va una versión
chica del CRM que se puede manejar: el visitante entiende el producto
tocándolo, no leyéndolo. Lleva el rótulo **Demo · datos ficticios** y los datos
salen de `src/data/maquetas/requena.ts`, inventados de punta a punta: las
capturas del sistema real tienen clientes, teléfonos y empleados de verdad y
no se usan.

- **Dónde:** `src/sitio/maquetas/requena/`. Entra con `lazy()` desde
  `VentanaProyecto.tsx` en un chunk aparte cuando se ve la ficha.
- **Qué se puede hacer:** cuatro vistas (Conversaciones, Presupuestos IA, Panel
  del día, Auditoría). En Conversaciones: abrir un chat lo marca leído, se
  escribe y se manda, `/` o el rayo abren las respuestas rápidas, la IA
  sugiere una respuesta, la etapa se cambia y el embudo se corre, y tocar el
  embudo filtra. Los mensajes auditados se marcan Bien / Para corregir, en el
  chat y en la Auditoría (es el mismo estado). Al contestarle, el cliente
  escribe y responde una vez por chat; cada 16 s entra un mensaje nuevo solo.
- **El look es el del sistema, no el del sitio:** tema claro, `system-ui`,
  azul `#1f6feb`. Se lee como una captura del producto adentro de la ficha.
- **Todo en memoria:** un `useReducer` (`estado.ts`, con tests). Nada sale a la
  red y cambiar de proyecto lo reinicia.
- **El ancho lo mide un `ResizeObserver`, no la pantalla:** debajo de 640 px la
  barra de íconos pasa abajo y Conversaciones muestra la bandeja o el chat, con
  un botón para volver.
- **Con movimiento reducido no entra nada solo.** Lo que responde a lo que hace
  el visitante sigue andando.
- **Escape con el menú de respuestas rápidas abierto cierra el menú, no la
  ventana.**

### La maqueta de la tienda de CADAMA (2026-12-20)

En la ficha de CADAMA va una versión chica de la tienda que se puede usar
de punta a punta, con el mismo rótulo **Demo · datos ficticios**. Las catorce
prendas, sus precios, talles agotados y ventas salen de
`src/data/maquetas/cadama.ts`; los costos de envío también son inventados, y
la dirección y el WhatsApp del local no aparecen.

- **Dónde:** `src/sitio/maquetas/cadama/`, con `lazy()` desde
  `VentanaProyecto.tsx`, en su propio chunk como la de Requena.
- **Las fotos son siluetas.** No hay fotos de la ropa: cada prenda es una
  silueta de su color sobre el mismo color lavado (`dibujo.ts`, caminos SVG
  de 100 × 120 que usan igual el canvas del carrusel y la demo). El sello y la
  portada floral de la demo son los WebP del frontend de la tienda, en
  `public/img/proyectos/cadama/`. La tarjeta sigue dibujándose en canvas.
- **Qué se puede hacer:** buscar ("vestidos" encuentra "Vestido", sin
  tildes), recorrer las categorías y las ofertas, ordenar (más nuevo, más
  vendido, precio) y filtrar por stock, talle, precio y color, con los filtros
  puestos en chips que se sacan de a uno. En la ficha se elige color y talle
  —los agotados están tachados y no se pueden tocar— y la cantidad, y se ven
  las medidas del talle. El carrito lateral dice cuánto falta para el envío
  gratis, en general y en Gran Resistencia. La compra calcula el envío por
  código postal, el 10% de la transferencia y el total, y termina en una
  confirmación que avisa que no se cobró nada.
- **El look es el de la tienda, no el del sitio:** bordó, rosa y crema, títulos
  con serifa. Las letras de la tienda no se bajan: va la de reserva.
- **Todo en memoria:** el carrito es un reducer y los filtros y el orden son
  funciones puras (`estado.ts`, con tests). Cambiar de proyecto lo reinicia.
- **El ancho lo deciden container queries**, no la pantalla: en el teléfono el
  buscador baja a su renglón, las categorías se deslizan y la compra va en una
  columna.
- **Escape con el carrito o los filtros abiertos cierra el cajón, no la
  ventana.**

### La maqueta de mobot (2026-12-20)

En la ficha de mobot va una versión chica del CRM inmobiliario, oscura como
el sistema, con el rótulo **Demo · datos ficticios**. El desarrollo (Torre
Ribera, dos torres de 72 unidades), los tres asesores, los doce leads y sus
teléfonos salen de `src/data/maquetas/mobot.ts`, el mismo archivo que dibuja la
tarjeta del carrusel. Los nombres de las capturas del sistema real no se usan:
son contactos de verdad.

- **Dónde:** `src/sitio/maquetas/mobot/`, con `lazy()` desde
  `VentanaProyecto.tsx`, en su propio chunk como las otras dos.
- **Arranca en el inventario**, que es lo que vende el producto: la grilla por
  piso de cada torre, el filtro por ambientes y el buscador de unidad. Tocar
  una unidad abre su ficha: se reserva 72 horas para un lead —primero el que
  la consultó—, y una reservada se vende o se libera, pero **no se reserva dos
  veces**. Reservar pasa al lead a Reserva y lo marca caliente; liberar lo
  devuelve a Negociación.
- **El resto del equipo trabaja al mismo tiempo:** cada 18 segundos otro
  asesor reserva o vende una unidad, la celda titila y aparece el aviso. Si el
  visitante ya la tocó, se salta. Con movimiento reducido o la pestaña oculta,
  no pasa.
- **Pipeline:** cinco columnas con su cuenta al día; las tarjetas se arrastran
  de una a otra o se mueven con su selector, que es lo que se usa con teclado
  y en el teléfono. Se filtra por nombre, asesor y temperatura.
- **Leads:** la bandeja con sus filtros (por responder, míos, sin asignar,
  calientes), el chat, el resumen de la IA y su sugerencia, que llena la caja
  sin mandarla. Contestarle a un lead nuevo lo pasa a Contactado y te lo
  asigna; la primera vez, el lead contesta solo. Al costado, asesor,
  temperatura y la unidad que consultó, que lleva al inventario.
- **Inicio:** los números salen del estado, así que cambian con lo que se hace;
  las tareas se tachan, y la actividad anota cada reserva, venta y cambio de
  etapa.
- **Todo en memoria:** un reducer (`estado.ts`, con tests). Cambiar de proyecto
  lo reinicia.
- **Escape con la ficha de una unidad abierta la cierra y devuelve el foco a
  la celda; en el teléfono, con un chat abierto, vuelve a la lista.** Reservar
  saca el botón que tenía el foco, y la ficha lo toma: si no, el foco caía
  fuera de la maqueta y Escape cerraba la ventana entera.

## Abierto

**Los fondos de futuros proyectos.** Repuestos Requena, mobot y CADAMA
tienen su maqueta y su demo. Para cada nuevo proyecto se elige otra maqueta
en `carrusel/maquetas/`, o capturas en `public/img/proyectos/<id>/01.webp`,
`02.webp`… —1440 × 950, de la misma proporción que la tarjeta— con sus rutas
en `images`. El carrusel las rota sin tocar código.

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
