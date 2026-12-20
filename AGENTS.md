# AGENTS.md — cómo trabajar en este repo

Este archivo es lo primero que tiene que leer cualquier agente de IA que abra el
proyecto. Explica qué estamos construyendo, dónde está cada cosa y qué reglas no
se negocian.

---

## Qué es esto

La landing y el portfolio de **OT Web**, un estudio de software de
Chaco y Corrientes, Argentina. Cuatro integrantes: Iván, Fabricio, Joaquín y
Nilo.

**No es un sitio común.** La portada es una escena 3D: nuestro estudio de
noche, con los cuatro adentro trabajando, armado y horneado en Blender. Abajo,
el contenido del sitio en HTML normal. Desde el 2026-12-17 los cuatro
son PS1, rehechos a mano en Blender al estilo de basement; los v3 de Iván, Joaquín y Nilo (de Meshy,
riggeados en Mixamo) quedan detrás de `?gente=v3`. Desde ese mismo día el estudio 3D
tiene el look PS1 —búfer chico, 15 bits con trama, luz en bandas— y la landing
HTML queda con su estilo de siempre; `?sinps1` devuelve el render de basement: ver
[`specs/escena.md`](specs/escena.md#el-look-es-ps1). Ver [`specs/personajes.md`](specs/personajes.md). Hasta el 2026-11-28 la portada era una cabaña A-frame comprada;
se retiró del código el 2026-12-15.

**El estudio se toca en Blender, no en código.** Los scripts, en orden, y cómo
chequear que nadie atraviese un mueble están en
[`specs/escena.md`](specs/escena.md#el-estudio-es-la-portada). Todos sus
muebles son propios —los once que eran de terceros se rehicieron en
`scripts/propios/`—; desde el 2026-12-15 no hay modelos ni créditos de terceros.
La única excepción son cinco pósters de artistas que eligió Fabri el
2026-12-18 y el 2026-12-20: son imágenes de terceros (`origen/posters/`).

La referencia de calidad es [basement.studio](https://basement.studio). No para
copiarla — el espacio es completamente distinto — sino como vara de qué nivel de
render y de peso hay que alcanzar.

---

## Antes de tocar nada: leé las specs

El proyecto se maneja con **desarrollo guiado por especificación**. Las specs
son la fuente de verdad; el código se deriva de ellas, no al revés.

| spec | de qué trata |
|---|---|
| [`specs/README.md`](specs/README.md) | cómo funciona este sistema |
| [`specs/vision.md`](specs/vision.md) | a dónde queremos llegar y qué ya se decidió |
| [`specs/rendimiento.md`](specs/rendimiento.md) | **presupuestos medidos y trampas conocidas** |
| [`specs/escena.md`](specs/escena.md) | el estudio, la cámara, la luz |
| [`specs/personajes.md`](specs/personajes.md) | el pipeline de Rodin a Mixamo |
| [`specs/contenido.md`](specs/contenido.md) | las secciones del sitio |
| [`specs/imagen.md`](specs/imagen.md) | el look de la pasada final y cómo se mide una captura |
| [`specs/vida.md`](specs/vida.md) | lo que se mueve en el estudio y cuánto |
| [`specs/gato.md`](specs/gato.md) | el gato: el modelo, sus clips, su recorrido y que no atraviese nada |
| [`specs/inspeccion.md`](specs/inspeccion.md) | mirar un objeto de cerca: el vuelo y la ficha |
| [`specs/pool.md`](specs/pool.md) | el pool que se juega tocando la mesa: física, reglas, la compu |
| [`specs/ruta.md`](specs/ruta.md) | RUTA 12, el juego de carreras de Nilo que se juega tocando su monitor |
| [`specs/camaras.md`](specs/camaras.md) | los lugares del estudio, cómo se mueve la cámara y el menú |
| [`specs/deploy.md`](specs/deploy.md) | **dónde se publica y por qué cada header** |
| [`specs/pendientes.md`](specs/pendientes.md) | **la cola de trabajo, en orden** |

Si vas a cambiar algo que una spec define, **actualizá la spec en el mismo
commit**. Una spec que miente es peor que no tenerla.

---

## Reglas del proyecto

**Gestor de paquetes: pnpm.** Siempre. `pnpm install`, `pnpm add`, `pnpm dlx`.
Nunca npm ni yarn. El lockfile canónico es `pnpm-lock.yaml`.

**Idioma: español.** Comentarios, mensajes de commit, documentación y
conversación. El código (nombres de variables y funciones) en inglés cuando sea
lo natural del ecosistema.

**Commits: sin atribución de IA.** Nada de `Co-Authored-By`, ni menciones a
Claude, Copilot o similares. Cada commit figura como autoría del desarrollador.

**Mensajes de commit:** una línea en presente que diga qué cambia para el
usuario, no qué archivos se tocaron. Después, un cuerpo que explique el *por
qué*. Mirá el historial reciente para el tono.

**Seguridad, presente en todo cambio de backend o API:** RLS para que cada
usuario acceda solo a sus filas, CORS restrictivo sin `*` en producción, y
headers (CSP, HSTS, X-Content-Type-Options, X-Frame-Options).

---

## Comandos

```bash
pnpm install       # instalar
pnpm run dev       # servidor de desarrollo
pnpm run build     # tsc -b && vite build
pnpm run lint      # eslint
pnpm run test      # vitest
pnpm exec tsc -b --noEmit    # solo chequeo de tipos
```

Los cuatro corren en CI (`.github/workflows/ci.yml`) en cada push y cada PR.

**Qué se testea y qué no.** La escena es WebGL y eso no se prueba con Vitest;
lo que sí se prueba es la lógica pura y, sobre todo, **que los nombres de
nombres que usa el código —`puesto_*`, `vista_*`— existan en el estudio
publicado** (`estudio.test.ts`, `encuadres.test.ts`). Ese caso importa porque
falla en silencio: un ancla que apunta a un mueble renombrado devuelve `null`,
la cámara se queda mirando al campo y no hay un solo error en consola.

Ojo con una trampa al escribir esos tests: el GLTFLoader **no** usa el nombre
crudo del archivo, lo pasa por `PropertyBinding.sanitizeNodeName`. En el `.glb`
un nombre como `sm_cushion.006` (de la cabaña de antes) es `sm_cushion006` en la escena. Comparar
contra el nombre crudo marca como rotas anclas que andan perfecto.

**Parámetros de URL para desarrollo:**

```
?ajustar  cámara libre con el mouse, y en pantalla los números para `lugaresCuarto`, en `estudio.ts`;
          con &desde=x,y,z&hacia=x,y,z (metros de Blender) arranca ahí: ver-cerca.mjs
?debug    las medidas de la escena, sin tocar la cámara
?sinpost  sin la pasada final: queda el ACES de three, sin tono ni trama ni FXAA
?trama=1  la trama de puntos; con PS1 viene puesta (?trama=0 la saca), con ?sinps1 no
?tono=no  sin tono; también suave, media (la omisión con ?sinps1) y fuerte
?entrada=0  clava el barrido en ese progreso y no lo avanza nunca
?sinps1   sin el look PS1, que viene prendido: el de basement, con su tono y su FXAA
?ps1=360  el búfer PS1 apuntando a otro alto; la perilla fija es ALTO_PS1 (720: 540 en 1080); ?ps1=0 lo apaga
?entero=no  el búfer al alto pedido aunque el píxel no sea un entero de pantalla
?tramaps1=1 la trama de 15 bits entera; viene a la mitad
?afin=0.4 la textura afín de la consola, de 0 a 1; viene apagada
?sesgo=0.5  cuánto más grueso elige el piso su mipmap con PS1 (0, como antes); ver specs/imagen.md
?mip=-0.5   lo mismo para el resto de las texturas del estudio: negativo, más fino (0, como antes)
?niebla=6,26  dónde empieza y dónde tapa la niebla PS1, en metros; ?niebla=no la saca
?bandas=5 escalones de la luz PS1 (0, continua); ?satluz=1.6 cuánto tiñen las lámparas; ?sombra=no
?contraste=1.15  el grado PS1, con &saturacion=1.3 y &exposicion=1.3
?aces     ACES en la pasada final; sólo hace algo donde no hay tono
?ciudad=1   la ciudad del vidrio entera; viene al 60%
?conos=no   sin los conos de luz bajo las lámparas
?bloom=no   sin el halo de lo que brilla; ?bloom=solo muestra sólo el halo
?bufer=medio  la pasada final y el halo en media flotante, como antes de R11G11B10
?camaras=antes  las tres vistas de antes del 2026-12-17: 75°, 18 cm de paralaje, sin rincones
?medir      mide a la gente en px por metro; con #plano=… calibra un encuadre: ver specs/camaras.md
?gente=antes  la gente con la luz pareja de antes
?gente=v3    Iván, Joaquín y Nilo v3, los de Meshy; la omisión son los PS1
?reparto=sillon:fabricio  quién va en cada puesto (cafe, gamer, sillon, isla); gana sobre el
          reparto fijo, y quien no tiene clip propio ahí usa la pose compartida
?clip=12.6   clava los clips propios en ese segundo, para comparar con el render de Blender
?propia=0.25  cuánto de su color se ve sin luz (la omisión, 0,25)
?horneado=b  otro horneado del estudio, cuarto-b.glb, para comparar luces
?vida=no    como antes del 2026-12-14: sin autos ni ventanas, la tele con el Pong y sin tope de tiempo
?inspeccion=no  sin mirar de cerca los objetos (la espresso, los pósters y el estante, desde Pool); viene prendida, sólo en escritorio
?pool=no    sin la entrada al pool, que viene prendida: tocar la mesa ofrece jugar
?zonas=ver  las zonas que llevan a cada lugar (el sillón, los escritorios…), en líneas: ver specs/camaras.md
?ruta=no    sin la entrada a RUTA 12, el juego de la PC gamer: tocar el monitor ofrece jugar
?gato=no    sin el gato; ?gato=112 lo clava en ese segundo de su vuelta: ver specs/gato.md
?muertos    con PS1, deja los píxeles muertos que `Post` rellena: ver specs/imagen.md
```

**`?entrada=` es para calibrar el plano de la carga.** Los cuadraditos se juzgan
contra la captura de referencia, y sin esto cada número había que mirarlo en la
ventana de tres segundos y medio que el wireframe está en pantalla — una ventana
que además se corre sola según lo que tarde la red. Con el progreso clavado, el
tiempo sigue corriendo y lo único que no avanza es el frente: se saca la captura
cuando uno quiere y se comparan dos ajustes uno al lado del otro. `?entrada=0` es el plano entero; `?entrada=0.5`, el barrido por la mitad.

Va de la mano con `window.__entrada`, que en desarrollo expone el estado del
efecto —progreso, contorno, cuántos materiales tienen el shader inyectado— y es
lo que lee `scripts/ver-entrada.mjs` para poder decir, junto a cada captura, en
qué punto se sacó. Una captura negra y una captura donde el efecto directamente
no se inyectó se ven exactamente igual.

---

## Estructura

```
src/
  App.tsx              monta la escena
  main.tsx
  index.css

  scene/               todo lo 3D
    CabinScene.tsx     canvas, luz, cámara, encuadre
    Cuarto.tsx         el estudio, horneado en Blender; la portada
    luzPorZonas.ts     la luz horneada por zonas: el shader y los atlas
    estudio.ts         sus puestos y sus lugares (tres secciones y tres rincones)
    encuadres.ts       cómo se mueve la cámara y sus cuentas; las vistas de ?camaras=antes
    CamaraLugares.tsx  lleva la cámara y el FOV de un lugar a otro: viaje, corte, balanceo
    MenuLugares.tsx    el menú de lugares, con estética PS1
    MedirCamara.tsx    lo que mide ?medir
    lluvia.ts          el vidrio de los ventanales: la ciudad y la lluvia
    pantallasVivas.ts  las pantallas del estudio, dibujadas en vivo en un lienzo
    pantallas/         una app por pantalla: editor, reproductor, diseño, métricas, agente, juego;
                       su letra, Taragüí, en public/fonts/pantallas/ (scripts/pantallas/fuente-pixel.mjs)
    vida.ts            el reloj de lo que se mueve, con su tope de paso
    tele.ts            lo que pasa en la tele del living
    ventanasCiudad.ts  las ventanas de la ciudad que se prenden y apagan
    inspeccion/        la vista de inspección: el vuelo, la ficha, el estado
    gato/              el gato: su recorrido (función pura del tiempo), el piso y el componente
    CharacterModel.tsx un integrante con su rig y sus clips
    poses.ts           qué se le hace a una pose compartida: recortes, pistas, ajuste
    clipsDePose.ts     eso mismo sobre un clip de three: lo que muestra el sitio
    poseParaBlender.ts y sobre un .glb: lo que recibe el chequeo de traspasos
    enLaMano.ts        las medidas de lo que llevan en la mano
    ModelBoundary.tsx  aísla la falla de carga de un modelo
    audio/sfx.ts       efectos sintetizados con Web Audio

  juegos/pool/         el pool en 2D que se abre al tocar la mesa; se carga perezoso
  juegos/ruta/         RUTA 12, las carreras de la PC gamer; se abre al tocar el monitor o desde Gamer

  data/                contenido, sin lógica
    team.ts            los cuatro: datos, rutas de modelo, acentos
    objetos.ts         lo que se puede inspeccionar y su ficha
    ajustes-de-pose.json  los giros de brazos y piernas y el corrimiento de
                       cadera de cada cuerpo en cada pose; lo escribe
                       scripts/ajustar-poses.py, no se toca a mano
    projects.ts        fichas de proyectos
    caseStudies.ts     el relato de cada uno
    services.ts        la oferta

public/models/
  escena/cuarto.<hash>.glb  el estudio, con la luz horneada adentro; el
                       nombre lo pone publicar-cuarto.mjs y lo lee
                       src/scene/cuarto-publicado.json
  objetos/             la espresso de la inspección (espresso-ot.glb)
  poses/               clips de Mixamo, compartidos por los integrantes
  <nombre>-v3/         el cuerpo de antes (`?gente=v3`; Fabricio, -v2/); un
                       modelo rehecho va a la ruta siguiente, por la caché
  <nombre>-ps1/        el cuerpo PS1, hecho a mano en Blender, el que se ve siempre;
                       se rehace en la misma ruta, por eso caché de un día
  gato-ps1/            el gato: cuerpo, clips y textura (scripts/gato/)
```

**Convención de nombres de modelos.** El proyecto deduce el nombre del clip del
sufijo del archivo: `fabricio-idle.fbx` registra el clip como `idle`. Los alias
aceptados están en `CLIP_ALIASES`, en `src/scene/clips.ts`.

---

## Lo que ya se probó y no funcionó

Esto existe para que nadie repita el camino largo. El detalle está en
[`specs/rendimiento.md`](specs/rendimiento.md).

**Bajar polígonos no arregla el framerate.** Pasamos un personaje de 250.000 a
63.000 triángulos y los FPS subieron de 17,3 a 19,1. El costo estaba en otro
lado.

**`<ContactShadows>` redibuja la escena entera por frame.** Con un personaje de
250.000 triángulos, medimos 500.778 triángulos dibujados por frame: el doble
exacto. Si necesitás sombra de contacto, va con `frames={1}`.

**Las sombras dinámicas se pagan dos veces.** No uses `shadows` en el `<Canvas>`
de esta escena; la luz del estudio va horneada.

**`<Environment preset>` de drei descarga un HDRI de un CDN externo.** Si no
responde, el `<Suspense>` no resuelve nunca y el canvas queda negro sin ningún
error en consola.

**Un componente que mide la escena no puede ir dentro del `<Suspense>`.** No se
monta hasta que la carga termine, así que nunca llega a medir.

**El FBX de Rodin trae cinco LOD del cuerpo entero, y se dibujaban los cinco.**
Superpuestos en el mismo lugar. En las manos las siluetas de las mallas gruesas
asoman por al lado de la fina y se leen como dedos de más. Se deja visible sólo
`model_LOD0`.

**En `onBeforeCompile` los `#include` todavía no están expandidos.** three los
resuelve después. Preguntar por una variable que declara un chunk —por ejemplo
`shader.vertexShader.includes('objectNormal')`— da falso siempre, y una guarda
así desactiva la inyección en **todos** los materiales sin un solo error. Hay que
preguntar por el include: `'#include <beginnormal_vertex>'`.

**Un `discard` desactiva el early-Z.** Es la optimización que evita sombrear
píxeles que después quedan tapados; en un interior, con paredes detrás de
paredes, se paga en cada cuadro y para siempre. Si hace falta ocultar algo,
pintarlo sale más barato que descartarlo. La entrada del estudio lo usa, pero
sólo mientras dura: al cerrar, `limpiarRevelado()` devuelve el shader de siempre.

**Modular un efecto por la luminancia del fragmento satura sobre lo blanco.** La
nieve tiene luminancia 0,9: cualquier factor mayor que 1 la lleva al tope y la
superficie entera se pinta del color del efecto. El multiplicador tiene que
quedar acotado a 1 y sólo poder apagar.

**Un `.glb` con `mode: LINES` no trae `Mesh`.** El GLTFLoader devuelve un
`LineSegments`, que hereda de `Line` y no de `Mesh`. Un `traverse` que busca
`instanceof Mesh` no encuentra nada y no se dibuja nada, sin un solo error en
consola.

**Leer `accessor.getArray()` de un modelo cuantizado da basura.** un `.glb`
cuantizado (`KHR_mesh_quantization`): sus posiciones son enteros y la escala que las
devuelve a metros vive en el nodo. Hay que pasarle `dequantize()` al documento
antes de leer, o salen coordenadas de cientos de miles.

**`pnpm run preview` no manda los headers de `vercel.json`.** La CSP no se
prueba ahí: el estudio salía negro en Vercel por un `'unsafe-eval'` que faltaba
y en local andaba. `scripts/servir-con-csp.mjs` sirve `dist/` con esos headers.

**`<link rel="preload" as="fetch">` sin `crossorigin` baja el archivo dos
veces.** El `FileLoader` de three pide con `fetch()`, que va en modo `cors`
aunque el origen sea el mismo, y un preload sin el atributo queda en `no-cors`:
no coincide y no se reusa. Ojo al medirlo: con la pestaña en segundo plano el
loader nunca llega a pedir nada y la doble descarga no aparece.

**Lo que espera al estudio no puede rendirse antes de que llegue.** `useAncla`
se rendía a los 6 s y tomaba de respaldo la caja de la escena entera, luna
incluida: con 4 Mbps la cámara quedaba 19 m sobre el techo, para siempre, sin un
error. Sin estudio no se cuentan intentos.

**El simplificador mide el error contra el lado más largo de cada malla.** En
algo largo y fino —un taco de pool— eso borra la sección entera y quedan las
puntas sueltas. `adelgazar-objeto.mjs` ya lo topea; si simplificás por otro lado,
acordate.

**`prune` de gltf-transform borra el `TEXCOORD_1`.** Ningún material de glTF
lo nombra —lo usaba el atlas de luz de la cabaña de antes— así que lo toma por
sobrante y el modelo sale negro. Siempre `keepAttributes: true`.

**Un `.glb` con KTX2 no se puede parsear antes de que exista el renderer.**
`KTX2Loader` necesita `detectSupport(gl)` para saber a qué transcodificar; sin
eso la textura no carga y el objeto sale blanco. Las precargas corren desde el
`onCreated` del `<Canvas>`.

**Un tamaño en píxeles de `gl_FragCoord` no es un tamaño en pantalla.** Con PS1
a 240 de alto (hoy `ALTO_PS1` es 720) cada píxel del búfer eran cuatro de pantalla: los
cuadraditos de la entrada salían de 22 px contra los 9 de basement. Lo que se
mide mirando la referencia va en píxeles CSS, multiplicado por `escalaBufer`.

**Una línea apoyada sobre una pared se corta en guiones.** Está a la misma
profundidad que el triángulo y cada tramo gana o pierde el z-buffer por azar.
`Contorno.tsx` la acerca 0,3% a la cámara.

**Un efecto que suma un delta corre dos veces en desarrollo.** StrictMode
invoca los efectos dos veces; `MOVER`, en el `Cabin.tsx` de la cabaña, sumaba el corrimiento de
nuevo y en `pnpm run dev` los muebles quedaban desplazados **el doble** que en
producción. Medir la escena en desarrollo daba números que no eran los del
sitio.

**Hornear mil objetos sueltos son veinte minutos por pasada.** Cycles arranca
de cero con cada objeto. `hornear-cuarto.py` los junta antes en una malla por
zona y las tres pasadas (luz, AO y color).

**Un `.glb` trae los vértices partidos, y desplegarlo así da miles de islas de
UV.** Cada isla paga su margen en el atlas, por chica que sea: el pool solo daba
5.600 y las paredes quedaban sin píxeles. Se sueldan antes de desplegar;
`hornear-cuarto.py -- --islas` dice quién las hace.

**El `quantize` de gltf-transform borra los materiales que nadie usa.** Los
atlas por zona viajan como `baseColor` de materiales `luz_<zona>` sin mallas:
van después de `meshopt` o desaparecen.

**`revelado.ts` pisa `onBeforeCompile` y `customProgramCacheKey`.** Un material
que inyecta su propio shader los encadena con un accessor, como
`MaterialPorZonas`.

**Un atlas de luz rectangular o con `udim_source='ORIGINAL_AABB'` no
empaqueta.** Usaba del 12 al 18% del espacio, o pasaba del 100% con las islas
pisadas. Cuadrado y en potencia de dos.

**ETC1S arruina una textura de paleta corta.** Codifica bloques de 4 × 4 con
dos colores cada uno: corre los colores y mancha el borde del píxel. Las
texturas PS1 del estudio van en UASTC; la fuente editable es el PNG de
`origen/texturas/`.

**Un material metálico se hornea negro.** No tiene color difuso. Antes de
hornear, el metal va a cero.

**Un plano que mira a +Y tiene la x al revés para quien lo mira.** Las
pantallas salían espejadas; y un `CanvasTexture` nace con `flipY` prendido, al
revés que las texturas de un glTF. Las dos cosas se tapaban con renglones de
código, que se leen igual de cualquier lado.

**three divide por π el `lightMap` de un `MeshBasicMaterial`.** Y el atlas del
estudio guarda la luz dividida por 4: `lightMapIntensity` lleva las dos cosas.

**El margen de `pack_islands` no está en píxeles.** Con el `margin_method` de
fábrica, `SCALED`, Blender lo multiplica por la escala de las islas: se pedían 2
píxeles y salían 7 u 8. Para un margen fijo, `FRACTION`.

**Una isla de UV sin área se infla hasta comerse el atlas.** Proyectar de frente
deja los cantos de perfil, y si están sueltos de la cara son una isla de área
cero que `average_islands_scale` agranda sin tope: una letra de un póster se
llevaba el 45% de la imagen. Soldar antes de proyectar.

**Una pose compartida trae el esqueleto con que se bajó.** Además del giro, cada
clip de Mixamo guarda el lugar de cada hueso: aplicado entero, a otro cuerpo le
cambia el largo de brazos, piernas y columna (a Nilo, 12 cm de brazo de más). De
la pose se toman sólo los giros y el lugar de la cadera (`pistaDePose`). Con su
propio esqueleto las manos y los pies caen en otro lado: eso lo devuelve
`ajustar-poses.py`, y hay que volver a correrlo si cambia un cuerpo, una pose o
un recorte. Ver
[`specs/personajes.md`](specs/personajes.md#las-poses-son-de-otro-cuerpo).

**`AnimationUtils.subclip` tira la pista que no tiene claves en el recorte.**
Mixamo guarda lo que no cambia con una clave en cada punta del clip: un recorte
por el medio no encuentra ninguna y la pista desaparece, sin un error. Las manos
de Nilo quedaban 8,9 cm arriba del teclado. `recortar`, en `clipsDePose.ts`, se
queda con la clave de antes.

**La pista de la cadera de un `.glb` está en los ejes del glTF, no en los de
Blender.** Blender importa con Z arriba: un corrimiento medido ahí va al archivo
como (x, z, -y). Sin eso, lo que Nilo se arrimaba a la mesa salía hacia arriba.

**En Blender, una acción que no mueve un hueso lo deja donde lo dejó la
anterior.** three devuelve a su lugar lo que el clip nuevo no anima; Blender no.
Medir `tipeando` después de `viendo` daba traspasos que el sitio no tiene. Las
poses se ponen con `poner_accion`, en `chequear-traspaso.py`.

**Un `?raw` en Windows trae los CRLF.** El editor de las pantallas lee
archivos del sitio con `?raw`, y cada renglón terminaba en un `\r` que la
fuente no tiene: salía un `?` al final de cada uno, sin un error. `resaltar`,
en `pantallas/codigo.ts`, los saca. Lo mismo vale para un test que busca un
renglón con `$`.

**Con PS1, dos planos a milímetros se cruzan de lejos.** El ajuste de vértices
redondea la posición en pantalla y no la profundidad: cada plano se tuerce por
su lado, y a 10 m un píxel del búfer son 4 cm. Las pantallas, a 2 mm del vidrio
del monitor, salían tapadas por cuñas negras que giraban con la cámara ("como
un reloj"); con `?sinps1` no pasaba. Lo que va apoyado sobre otra cosa lleva
`polygonOffset`, como el material `pantallas` en `Cuarto.tsx`.

**Un lienzo que escribe antes de que llegue la fuente escribe con otra.** El
`fillText` no espera a Taragüí: con la fuente todavía bajando, el lienzo usa la
de reserva, borrosa, y la textura queda así hasta el próximo redibujo.
`esperarLetra`, en `pantallas/pincel.ts`, no escribe nada hasta que llega y
después redibuja todo.

**Ningún recorte de un clip de Mixamo cierra solo el bucle.** El tecleo saltaba
de 2,4 a 5,7 cm al reiniciar, y ningún par de cuadros coincide. Un recorte con
`empalme` funde su final con los cuadros de antes del principio (`empalmar`, en
`poses.ts`), para el sitio y para Blender. Ojo: `recortar` tiene que cortar
`nueva.values` y no `pista.values`, o el empalme se pierde sin un error. Si
cambia un recorte, hay que volver a correr el ajuste.

---

## Una limitación que conviene saber

**Un agente no puede ver ni medir esta escena si la pestaña no está activa.**

Cuando la pestaña del navegador está en segundo plano, `document.visibilityState`
vale `hidden`, y con eso el navegador congela `requestAnimationFrame`.
React-three-fiber entonces **ni siquiera monta el árbol 3D**: el canvas existe y
tiene tamaño, el contexto WebGL está vivo, los assets se descargan, no hay un
solo error… y no se dibuja nada. Ni el color de fondo.

Diagnóstico rápido antes de perder horas:

```js
document.visibilityState   // 'hidden' → la escena no corre, no es tu código
```

Traer la ventana al frente no alcanza: la pestaña además tiene que ser **la
activa** de esa ventana.

**Con un navegador propio sí se puede.** Los scripts con Playwright
(`ver-lugares.mjs`, `ver-camaras.mjs`, `ver-pantallas.mjs`, `medir-fps.mjs`, `medir-hitos.mjs`) abren una pestaña única y
al frente, dibujan con la placa de verdad y sacan capturas. Contra `pnpm run
preview` para medir; contra `dev` sólo para mirar.

Por eso `CabinScene` vuelca las medidas en un **overlay HTML** con `?debug`: el
DOM se lee siempre, aunque no se dibuje un solo píxel. Y en desarrollo las
postea a `/__diagnostico`, que las escribe en `diagnostico.txt` en la raíz.

**Si agregás diagnóstico, ponelo en el DOM, no en `console.log`.**

Para juzgar cómo se ve algo, pedile una captura a la persona.
