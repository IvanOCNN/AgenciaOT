# scripts/

Las herramientas que arman, publican y miden el estudio y la gente. Rutas
relativas a esta carpeta.

- **`.py`: son de Blender 5.3.** Se corren con
  `blender --background --factory-startup --python scripts/<x>.py [-- args]`.
  Si `blender` no está en el PATH, usá la ruta completa al ejecutable. Las bibliotecas (sin comando propio) las importa otro script.
- **`.mjs`: se corren con `node scripts/<x>.mjs`.** Los que abren el sitio
  usan Playwright y van contra un build servido con `pnpm run preview` o con
  `con-preview.mjs`, **no contra `dev`**: ahí la escena no corre ni se mide
  bien ([AGENTS.md](../AGENTS.md#una-limitación-que-conviene-saber)).
- **El orden de cada recorrido no se repite acá**: está en las specs que se
  enlazan en cada sección. Cada script trae su comando y sus opciones en el
  encabezado.

## El estudio en Blender

Orden y comandos: [`specs/escena.md`](../specs/escena.md#el-estudio-es-la-portada).

| script | qué hace |
|---|---|
| `preparar-cuarto.mjs` | deja la gente con sus poses en algo que Blender abre; paso previo de `armar-cuarto.py` |
| `ajustar-poses.py` | el giro de brazos y piernas y el corrimiento de cadera de cada cuerpo en cada pose; escribe `src/data/ajustes-de-pose.json` |
| `ciudad.py` | la ciudad de los ventanales, como panorama |
| `ventanas-ciudad.mjs` | elige las ventanas de la ciudad que se prenden y escribe `src/scene/ventanasCiudad.ts` |
| `armar-cuarto.py` | arma el estudio entero (pisa el `.blend`) y avisa si algo atraviesa algo |
| `chequear-traspaso.py` | prueba cada personaje en cada puesto contra muebles, paredes y vecinos |
| `hornear-cuarto.py` | hornea la luz por zonas y exporta el estudio |
| `publicar-cuarto.mjs` | comprime, pasa a KTX2 y deja `public/models/escena/cuarto.<hash>.glb` |
| `hornear-contorno.mjs` | el plano en líneas de la entrada (`pnpm run hornear:contorno`) |
| `ver-luz.py` | fotos de Cycles con otro reparto de luz, para calibrar antes de hornear |
| `texturas.py` | las texturas PS1 que se repiten (piso, ladrillo, madera…); la fuente es el PNG de `origen/texturas/` |
| `posters.mjs` | arma la lámina de pósters `origen/texturas/posters.png` (con `posters/lamina.html`) |
| `posters-sueltos.mjs` | los pósters sueltos para la inspección, en `public/models/objetos/` |

Bibliotecas que usa `armar-cuarto.py` (no se corren solas):

| script | qué trae |
|---|---|
| `taller.py` | las herramientas de modelado: biseles, tornos, tubos, materiales `sup` y de color |
| `obra.py` | el loft: ladrillo, hormigón, ventanales |
| `mobiliario.py` | muebles y lámparas |
| `utileria.py` | los objetos que no salen de catálogo |
| `cocina.py` | la cocina, con la espresso de `propios/cafe/` |
| `colgados.py` | los pósters enmarcados y el neón del logo |
| `plantas.py` | las plantas y sus macetas, hoja por hoja |
| `objetos-estante.py` | los objetos de la biblioteca de pool, sueltos para la inspección (se corre aparte; ver su encabezado) |

## Muebles propios (`propios/`)

Cada pieza es un módulo con `construir(...)`; `armar-cuarto.py` los llama.
Cada carpeta tiene su `vista_previa` / `vista-previa` para mirarla sola y en el
cuarto, sin tocar el estudio.

| script | qué hace |
|---|---|
| `propios/cafe/espresso.py`, `filtro.py`, `taza.py`, `mate.py`, `reloj.py` | la espresso, la cafetera de filtro, la taza, el mate con su termo y el reloj de pared |
| `propios/cafe/calcos.py`, `cafe_comun.py` | los calcos dibujados de la espresso; paleta y formas compartidas |
| `propios/cafe/espresso_objeto.py`, `taza_latte.py` | la espresso y la taza de latte como objetos sueltos para la inspección |
| `propios/cafe/hornear_objeto.py` | pinta una sola textura de color a un objeto suelto (el piloto: la espresso) |
| `propios/cafe/laminas_objeto.py` | láminas de comparación del piloto de la espresso |
| `propios/cafe/empacar-objeto.mjs` | deja un objeto suelto listo para el sitio (meshopt, KTX2 o WebP) |
| `propios/cafe/vista_previa.py` | cada pieza del café sola y en el estudio |
| `propios/juego/mesa_pool.py`, `silla_gamer.py`, `setup_gamer.py` | la mesa de pool, la silla gamer y el setup gamer |
| `propios/juego/comun.py`, `__init__.py` | lo que comparten las tres piezas |
| `propios/juego/vista_previa.py`, `desde_inicio.py` | las piezas solas, en el cuarto y desde la cámara de Inicio |
| `propios/juego/revisar.py` | lo que la vista previa no muestra: caras al revés, mallas que no cierran |
| `propios/living/sillon.py`, `mesa_ratona.py`, `puff.py`, `blando.py` | el sillón, la mesa ratona, el puff y los almohadones |
| `propios/living/comun.py` | materiales, mallas con costuras, colocar y medir |
| `propios/living/vista-previa.py` | las piezas del living solas, en el estudio o medidas (`--medir`) |

## Publicación y compresión de assets

Políticas y números: [`specs/rendimiento.md`](../specs/rendimiento.md).

| script | qué hace |
|---|---|
| `texturas-ktx2.mjs` | pasa las texturas de un `.glb` a KTX2 |
| `texturas-gente-ktx2.mjs` | pasa las texturas de color de la gente de WebP a KTX2 |
| `preparar-objeto.mjs` | baja las texturas de un objeto recién salido de Rodin o Sketchfab |
| `adelgazar-objeto.mjs` | le baja triángulos a un objeto ya publicado |
| `juntar-objeto.mjs` | funde las piezas que comparten material |
| `atlas-materiales.mjs` | junta en una malla las piezas que sólo se distinguen por la textura |
| `og-image.mjs` | la tarjeta para compartir el link y el logo del JSON-LD, en `public/` |

## Personajes

Recorrido vigente (cuerpos PS1 sobre MPFB):
[`specs/personajes.md`](../specs/personajes.md#los-cuatro-sobre-mpfb). El estilo
y sus herramientas:
[`specs/personajes.md`](../specs/personajes.md#el-estilo-ps1-los-cuatro-rehechos-a-mano).
Las poses compartidas y su ajuste:
[`specs/personajes.md`](../specs/personajes.md#las-poses-son-de-otro-cuerpo).

**Cuerpos sobre MPFB** (el recorrido de hoy)

| script | qué hace |
|---|---|
| `gente_mpfb.py` | las medidas de cada uno; los demás las leen de acá |
| `calce-cara.py` | calza la cara de MakeHuman contra la foto de frente |
| `armar-gente.py` | el cuerpo sobre MPFB |
| `vestir-gente.py` | pelo, anteojos, ropa y calzado en alta |
| `hornear-gente.py` | al cuerpo de pocos polígonos, con textura y luz pintada |
| `estampados-ps1.mjs` | dibuja estampados de ropa y máscaras de tatuajes |
| `tatuajes_fabricio.py` | al publicar, envuelve el antebrazo derecho y proyecta la tinta en mano y cuello |
| `publicar-ps1.py` | genera y controla cuerpo y texturas en una carpeta temporal de `blender/salida/` y los instala en `public/models/<quien>-ps1/` |
| `tejidos_ps1.py` | pinta cada molde en milímetros y deposita trama, apliques, costuras y estampas en el atlas ya existente |
| `detalle_mangas.py`, `corte_remera.py`, `corte_basquet.py` | ajustan caída y holgura en el cuerpo y cierran los bordes de cuello, sisas y mangas antes de unir las piezas |
| `detalle_retrato.py`, `cabello_ps1.py` | perfil de la cara, nacimiento, patillas y mechones individuales de cada retrato |
| `detalle_manos.py`, `detalle_vestuario.py` | en la copia de exportación, dan relieve a los dedos, los brazos, las piernas y los pliegues de la ropa |
| `movimiento-natural.mjs` | gestos y ritmo de los cinco clips propios a partir de los originales con los pies ajustados |
| `poses-mpfb.py` | las poses de los puestos, a mano sobre el esqueleto de MPFB |
| `secuencias-mpfb.py` | lo que cada uno hace con las cosas, en bucle (cebar mate…) |
| `apoyar-pies.mjs`, `pies.ts`, `apoyar-pies.py` | medir y ajustar con Blender las suelas de los clips propios contra el piso y el aro de la banqueta |
| `caminar.py` | cuentas de caminata para las secuencias (biblioteca, sin Blender) |
| `pistas-de-props.mjs` | suma a un clip las pistas de lo que se usa en él (mate, termo, taza) |

**Cuerpos PS1 de fotos y de v3** (el método anterior, del que parten los de hoy)

| script | qué hace |
|---|---|
| `modelar-de-fotos.py` | retoca el v2/v3 hasta el PS1: cara, extremidades, manos, UV |
| `textura-de-fotos.py` | pinta su textura: cara de las fotos, ropa y luz |
| `ps1_ropa.py` | lo que lleva puesto cada uno; lo leen los dos de arriba |
| `modelar-ps1.py`, `textura-ps1.py` | los PS1 a anillos desde el v3, y su textura |
| `fabricio-en-t.py` | pasa el v2 de Fabricio a pose T, de referencia de forma |

**Rodin, Meshy y Mixamo** (los v2 y v3, que ya no están)

Quedan como referencia del recorrido, igual que `modelar-ps1.py` y
`fabricio-en-t.py`: los `.fbx` que leen no están en este repo.

| script | qué hace |
|---|---|
| `partir-lamina.py` | parte una lámina de vistas en un archivo por vista |
| `hornear-normales.py` | de la malla densa de Rodin a la liviana, con normal map |
| `para-mixamo.py` | pasa un `.glb` en pose T a FBX para Mixamo |
| `preparar-accurig.mjs` | saca la malla desnuda que AccuRig necesita |
| `pasar-personajes.py` | de FBX a glTF comprimido (Draco, centímetros) |
| `preparar-personajes.mjs` | comprime los `.glb` de la gente con meshopt |
| `preparar-texturas-gente.mjs` | saca el bloqueo de JPEG a las texturas v2 |
| `preparar-texturas-v3.mjs` | deja las tres texturas de un v3 listas para la web |

**Mirar y verificar** (ver
[`specs/personajes.md`](../specs/personajes.md#cómo-verificar-un-fbx-antes-de-meterlo))

| script | qué hace |
|---|---|
| `verificar-rig.mjs` | si un rig sirve para las poses que ya hay |
| `medir-personaje.mjs` | triángulos, alto, dedos y animaciones de un FBX |
| `medir-pose.mjs` | dónde cae cada parte del cuerpo durante una animación |
| `medir-munecas.mjs` | flexión y desviación de las muñecas en un clip |
| `ver-manos.py` | las manos en reposo y cerrando el puño |
| `ver-caras.py` | la cara: textura por un lado, geometría por el otro |
| `comparar-caras.mjs` | caras una al lado de la otra, midiendo cuánto se lavó la piel |

## El gato (`gato/`)

Orden y comandos: [`specs/gato.md`](../specs/gato.md#el-modelo).

| script | qué hace |
|---|---|
| `gato/modelar-gato.py` | malla PS1, rig y textura (pisa el `.blend`) |
| `gato/animar-gato.py` | los clips, con IK en las patas |
| `gato/publicar-gato.py` | exporta a `public/models/gato-ps1/` |
| `gato/comprimir-clips.mjs` | saca claves que sobran y pasa los clips a meshopt |
| `gato/ver-gato.py` | el gato desde cinco lados, o un clip en un segundo |
| `gato/ver-recorrido.mjs` | dibuja el recorrido sobre el plano del estudio |
| `gato/muestras-del-gato.mjs` | el estudio sin comprimir y dónde está el gato en cada muestra |
| `gato/chequear-gato.py` | avisa si el gato atraviesa algún mueble (usa lo anterior) |
| `gato/medir-gato.mjs` | cuánto se ve el gato desde Inicio, en píxeles |

## Pantallas (`pantallas/`)

| script | qué hace |
|---|---|
| `pantallas/fuente-pixel.mjs` | arma Taragüí, la fuente pixel de las pantallas, en `public/fonts/pantallas/` |

## Verificación con navegador

Playwright contra un build servido. Lo más cómodo:
`node scripts/con-preview.mjs <carpeta-del-build> -- node scripts/ver-<x>.mjs`.
Dejan capturas en `blender/salida/` (no se versiona).

| script | qué mira | spec |
|---|---|---|
| `ver-lugares.mjs` | una foto de cada lugar, apaisada y parada | [camaras](../specs/camaras.md) |
| `ver-camaras.mjs` | los lugares de hoy contra `?camaras=antes` | [camaras](../specs/camaras.md) |
| `ver-cerca.mjs` | cada sector de cerca, con tomas sueltas posibles | |
| `ver-zonas.mjs` | las zonas señalables, desde cada lugar | [camaras](../specs/camaras.md) |
| `ver-menu-juegos.mjs` | menú, enlaces y acceso a Estante en nueve anchos y un juego por vista | [camaras](../specs/camaras.md) |
| `ver-imagen.mjs` | la pasada final: variantes, tira de movimiento, máscara | [imagen](../specs/imagen.md) |
| `ver-entrada.mjs` | graba la entrada y saca capturas a tiempos exactos | |
| `probar-entrada.mjs` | demora una textura y comprueba la ciudad y los personajes a mitad del barrido, además del móvil con movimiento reducido | |
| `ver-vida.mjs` | lo que se mueve solo, con y sin `?vida=no` | [vida](../specs/vida.md) |
| `ver-pantallas.mjs` | cada pantalla de cerca | |
| `ver-inspeccion.mjs` | el hover, el vuelo y la ficha de un objeto | [inspeccion](../specs/inspeccion.md) |
| `ver-estante.mjs` | llegada, teclado, clic en las siete piezas y giro del peluche | [inspeccion](../specs/inspeccion.md) |
| `ver-grilla.mjs` | tamaño de la grilla enviado a WebGL al redimensionar y rotar | [imagen](../specs/imagen.md) |
| `ver-pool.mjs` | el pool: botón, menú, saque, vuelta | [pool](../specs/pool.md) |
| `ver-ruta.mjs` | RUTA 12: señal, menú, carrera, vuelta | [ruta](../specs/ruta.md) |
| `ver-idiomas-juegos.mjs` | Pool y RUTA 12 en español, inglés y portugués, con teclado y pantalla táctil | [pool](../specs/pool.md) y [ruta](../specs/ruta.md) |
| `ver-proyectos.mjs` | «Lo que hicimos»: las tarjetas que se apilan y la página de cada proyecto, en cinco tamaños | [contenido](../specs/contenido.md) |
| `ver-carrusel.mjs` | el carrusel de antes, que ya no se muestra | |
| `ver-demos.mjs` | capturas interactivas, zoom, ampliación y contacto en escritorio, tablet y celular | [contenido](../specs/contenido.md) |
| `mouse-en-carga.mjs` | cursor sobre el estudio mientras carga; una captura por segundo | |
| `carga-colgada.mjs` | qué hace la portada si el estudio no llega | |

## Medición

Números y presupuestos: [`specs/rendimiento.md`](../specs/rendimiento.md).
Los de red y fps van contra `pnpm run preview` (no `dev`).

| script | qué mide |
|---|---|
| `con-preview.mjs` | levanta `vite preview` sobre una carpeta, corre un comando con `URL` y lo apaga |
| `servir-con-csp.mjs` | sirve `dist/` con los headers de `vercel.json` ([deploy](../specs/deploy.md#la-csp-línea-por-línea)) |
| `medir-fps.mjs` | fps de la portada con foco, a 1600 × 900 o a 1366 × 768 con `--notebook` |
| `medir-carga.mjs` | cuándo se ve la portada, tareas largas y shaders compilados |
| `medir-hitos.mjs` | cuándo aparece el wireframe y cuándo toma color, con la red a 9 Mbps |
| `medir-peso.mjs` | bytes que bajan en frío, sin caché |
| `medir-vram.mjs` | memoria de texturas y búferes en WebGL, también a 1366 × 768 con `--notebook` |
| `medir-inspeccion.mjs` | lo que cuesta la vista de inspección |
| `medir-imagen.mjs` | claridad, grano y trama de una captura |
| `medir-muertos.mjs` | puntos negros sueltos de una captura, con `--escala 2` para analizar la grilla PS1 a 1600 × 900 y `--region x,y,ancho,alto` para excluir HTML |
| `medir-texeles.mjs` | téxeles por metro de luz horneada desde cada vista |
| `medir-modelo.mjs` | la caja de cada malla de un `.glb` en metros (`pnpm run medir`) |
| `mirar-referencia.mjs` | estudia la entrada de basement: qué descarga y cómo |

### Contactos y recorrido

- `node scripts/auditar-contactos.mjs public` mide manos, prendas y objetos en los cinco clips propios. Se puede filtrar por `fabricio/cafe` y pedir `--json`. `--intermedios=3` agrega tres muestras entre claves. `--regresion` devuelve un error ante cruces de manos con la cabeza, objetos o prendas. También verifica que la bombilla llegue a menos de 2 mm de la cara en cada sorbo sin atravesarla.
  En `joaquin/viendo` y `fabricio/viendo`, `--regresion` agrega como mínimo tres muestras por intervalo y comprueba el antebrazo izquierdo contra la palma y el termo. Exige un máximo de 2 mm entre el cilindro y cada apoyo de Joaquín (palma y cinco dedos) y entre el asa y los dos apoyos de Fabricio (índice y medio).
- `blender -b blender/salida/cuarto/cuarto.blend -P scripts/revisar-cuadros.py -- --actualizar` recarga en memoria los cuerpos preparados con `preparar-cuarto.mjs` y recorre los clips a 30 Hz contra cuerpo y muebles.
- `node scripts/con-preview.mjs dist -- node scripts/ver-recorrido.mjs` prueba las fichas de mate y termo desde Equipo y Servicios, la continuidad del café al cambiar de cámara, el regreso a la máquina y el giro completo del cuadro.
- Tras generar los movimientos, aplicar `agarre-cafe.mjs` y `circuito-cafe.mjs` en ese orden. Después de `agarre-mate.mjs` aplicar `ajuste-contacto-mate.mjs` a las dos poses del sillón sobre los cuerpos de referencia indicados por el script. Para terminar el café ejecutar `node scripts/apoyar-pies.mjs <salida> <blender> <circuito.glb>` sobre la salida de `circuito-cafe.mjs`, con las suelas rígidas ya publicadas. La variante sin circuito sirve para ajustar el resto de las poses. Ejecutar `apoyo-mouse.mjs` sobre el mouse recién comprimido y `agarre-mouse.mjs` sobre el clip original de Nilo jugando. Cada script documenta las rutas de entrada y salida al inicio.
- `cabello_ps1.py` construye el pelo durante la publicación de cada personaje.
- `blender -b --factory-startup --python-exit-code 1 -P scripts/mate-inspeccion.py -- --salida <directorio>` corrige la bombilla del mate de inspección publicado usando `mate-inspeccion-glb.mjs`. Conserva el atlas. Publicar el GLB y el JSON de la salida después del lote de objetos. La cafetera se genera con `propios/cafe/filtro_inspeccion.py`.
- `node scripts/imprimir-termos.mjs --generar` reparte las 14 figuras de `origen/texturas/lamina-stickers-termo.png` en `public/img/termo-mesa.webp` y `public/img/termo-mano.webp`. `node scripts/ver-stickers-termo.mjs blender/salida/termos` verifica las dos impresiones, las cuatro instancias, el cambio de ficha, el pico y la tapa.
- Con `node scripts/con-preview.mjs dist -- node` se pueden ejecutar también `scripts/gato/ver-caricia.mjs` (mouse, sonido, toque y reanudación) y `scripts/ver-letreros.mjs` (rótulos y apertura de juegos).
- Para el mate del sillón, ejecutar `node scripts/mate-de-mano.mjs` luego de publicar el de inspección. Para reproducir el ajuste del agarre, extraer con `git archive db6895d` las dos poses `public/models/poses/{fabricio,joaquin}/pose-viendo.glb` y ejecutar `node scripts/sorbo-mate.mjs <public extraído> <salida>` una sola vez sobre esas poses. Copiar los dos clips a sus respectivas carpetas. Comprobar con `node scripts/verificar-sorbo.mjs` y `auditar-contactos.mjs`.
- Para el peluche, ejecutar `node scripts/peluche-kaneki.mjs`, luego en Blender `peluche-kaneki.py` y `kaneki-estante.py`, en ese orden. El encabezado de cada script incluye los comandos de exportación. Conservar `blender/salida/kaneki/` hasta publicar el cuarto.
- `node scripts/termo-cebador.mjs [ruta a Blender]` modela el termo de la mano, mesa e inspección. Verifica las aristas del GLB comprimido antes de publicarlo. Para rehacer sólo el agua ejecutar `blender -b --factory-startup -P scripts/secuencias-mpfb.py -- --solo-chorro`. Comprobar el pico, el paso del agua y las estrías con `node scripts/ver-stickers-termo.mjs blender/salida/termo`.
- `extraer-termo-equipo.mjs` separa el termo, apoya la bombilla en la virola y sustituye a Suzanne por Kaneki en el horneado de referencia. El perfil común de mesa, ficha y mano está en `propios/cafe/bombilla.json` (radio y altura en metros, inclinación en grados). Ver [escena](../specs/escena.md).
- `node scripts/con-preview.mjs dist -- node scripts/ver-puntos.mjs <carpeta> [ancho alto]` mide dos cuadros de cada vista con el detector histórico de píxeles.
