# Pendientes

La cola de trabajo de la escena. **Se va de a una**, y cada punto que se cierra
se borra de acá y se escribe donde corresponda: si define cómo es la escena, va
a [`escena.md`](escena.md); si define el pipeline de personajes, a
[`personajes.md`](personajes.md).

La referencia de todo esto sigue siendo basement.studio.

---

## La remodelación (2026-12-09)

Pedido de Fabricio: todo propio, el pie sin créditos de terceros y la textura de
cada mueble y cada sector a la altura de basement, cuidando el rendimiento. En
orden:

1. **La entrada.** Hecha: ver [`rendimiento.md`](rendimiento.md#la-entrada).
   Falta que Fabricio la mire corriendo en su máquina.
2. **Las once piezas ajenas del estudio, rehechas.** Hecho el 2026-12-12: sofá,
   mesa ratona, puff, mesa de pool, silla y setup gamer, reloj, las dos
   cafeteras, la taza y el mate, en `scripts/propios/<grupo>/`, un módulo por
   pieza con `construir(nombre)`.
3. **Integrar.** Hecho el 2026-12-12: no queda un `poner()`, el estudio se
   horneó de nuevo y `informe.txt` da los 38 casos en OK, con un cuarto
   chequeo —los muebles de cada puesto contra las paredes—. Ver
   [`escena.md`](escena.md#el-estudio-es-la-portada).
4. **Sacar los créditos.** Hecho el 2026-12-15, con el retiro de `?cabana`:
   se fueron `creditos.ts`, el pie y la tabla del README. El camino de catálogo
   de `hornear-cuarto.py` sigue sin uso: ver [`escena.md`](escena.md).
5. **Texturas** y 6. **la torre del set gamer**: hechos el 2026-12-14, ver
   [`escena.md`](escena.md#el-estudio-es-la-portada).
7. **La espresso suelta** (`espresso-ot.glb`) la usa desde el 2026-12-14 la
   vista de inspección ([`inspeccion.md`](inspeccion.md)), detrás de
   `?inspeccion`. Falta, para la fase 2:
   - que Fabri revise los textos de la ficha y decida si la perilla se va;
   - un `ancla_espresso` vacío en `cuarto.glb`, en la base de la máquina
     (three `[-5.62, 0.92, -4.67]`, giro 0), para no depender del número de
     `objetos.ts`; y un `ancla_*` por cada objeto que se sume;
   - la espresso horneada como nodo propio, para esconderla mientras vuela
     (hoy queda debajo);
   - que la gente tape la caja del hover;
   - más objetos: monitores y teclados, el pool, los pósters, una planta, una
     taza.
8. **Rehacer el rig de Nilo** en Mixamo, con la cuenta de Fabri. Tiene el
   hombro 59 cm sobre la cadera y 6 cm más afuera que Iván, y un brazo de 44 cm
   con 20 arriba (los otros, de 25 a 31). Por eso sentado no llega a los muslos
   —hoy apoya las manos en la panza, con los dedos curvados de la pose— y se
   arrima 13,5 cm para teclear. Con el rig nuevo las manos irían solas a los
   muslos ([`personajes.md`](personajes.md)).

---

## El pool (2026-12-18)

El pool en 2D se juega desde el 2026-12-18 ([`pool.md`](pool.md)): dos en el
mismo dispositivo o contra la compu. Queda afuera:

1. **Jugar en línea contra otra persona.** Pide un servidor que arme las
   partidas, haga de árbitro (la física corre en los dos lados y tiene que dar
   lo mismo, o la corre uno solo) y guarde lo mínimo. Lleva su propia revisión
   de seguridad: RLS para que cada uno vea sólo sus partidas, CORS sin `*`,
   límite de pedidos y nada de datos personales. Hoy el sitio no tiene backend.
2. **Que Fabri lo juegue** y diga cuánto error le quiere a la compu
   (`errorAngulo` en `ia.ts`).

## Del QA del 2026-09-25

Salen de una revisión completa con el sitio andando: build de producción,
navegador con foco, red emulada a 9, 4 y 2 Mbps y CPU ×4. Los números están en
[`rendimiento.md`](rendimiento.md#con-foco-por-fin-2026-09-25). Lo que se pudo
arreglar sin decidir nada ya está arreglado —la cámara en el cielo con red
lenta, los tacos, el mate, la mesa ratona, el cartel cortado, el logo roto, la
barra desincronizada, el campo sombreado bajo el piso—; esto es lo que queda, en
orden. **Los números no se reusan**: identifican el punto aunque se cierren los
de al lado.

Cerrados después: el 2 (la tarjeta de compartir y el logo, ver
[`deploy.md`](deploy.md)), el 3 (los shaders ya no traban la carga) y el 5 (un
`<Suspense>` por objeto), los dos en
[`rendimiento.md`](rendimiento.md#los-shaders-se-compilan-en-paralelo); el 9
(se bajan sólo las tres poses que usan los puestos, y un test avisa si falta
una), el 14 (caché de `/draco/`, en [`deploy.md`](deploy.md)) y el 12 (el FOV
se abre en vertical, en [`escena.md`](escena.md)); el 10 (se fue el FBX, y el
KTX2 ya se usa) y el 11 (Fabricio sin los LOD de más, en
[`personajes.md`](personajes.md)); y el 4: la memoria de video bajó de 151 a
21 MB, ver [`rendimiento.md`](rendimiento.md#la-memoria-de-video-de-151-a-21-mb).

### Crítico

1. **Falta el dominio.** El mail ya es el de la empresa y se sacó todo lo que
   apuntaba a `otweb.com`, que era de otro. Mientras no haya dominio, la
   tarjeta de compartir **no sale** en WhatsApp ni LinkedIn: necesita una URL
   absoluta. Qué hay que tocar cuando exista, en
   [`deploy.md`](deploy.md#lo-que-todavía-no-está). El sitio ya tiene
   dirección, https://ot-web-gold.vercel.app (ver
   [`deploy.md`](deploy.md#plataforma)): la prueba en teléfono se puede hacer
   ahí.

### Medio

7. **La pasada final no aplica tone mapping.** three no lo aplica al dibujar a
   un render target y `Post.tsx` no lo hace a mano: todo lo que pasa de 1 —el
   fuego, la luna, el atlas ×5— se recorta seco, los `toneMapped={false}` no
   hacen nada y `?sinpost` (con ACES) no es comparable. **Para decidirlo
   mirando:** `?aces` aplica ACES en la pasada final. Si gana, se deja fijo; si
   no, se declara `NoToneMapping` y se deja escrito. *En el estudio quedó
   resuelto el 2026-12-12:* el tono `media` ya trae ACES
   ([`imagen.md`](imagen.md)); esto vale para el look PS1, que es la
   omisión, y para `?tono=no`.
13. **El `<footer>` va dentro de `<main>`**, así que un lector de pantalla no
    lo toma como pie del sitio. Se probó sacarlo y **no conviene**: el panel
    de contenido es `sticky` y su tope es el final de `main`; con el pie
    afuera se despega 90 px antes y detrás de "Hablemos" asoma otra parte del
    panel. Arreglarlo pide mover el `sticky` a otro contenedor. Lo demás de
    este punto se cerró: ver [`contenido.md`](contenido.md).
15. **Sin JS hay un resumen, no el sitio.** El `<noscript>` de `index.html`
    tiene nombre, servicios y equipo, pero repite a mano lo que dicen
    `services.ts` y `team.ts`. Lo de verdad es prerenderizar el HTML en el
    build.

### Bajo

- La tapa de la mesa del comedor devuelve la luna como una mancha blanca, como
  mojada: su mapa de rugosidad llega muy bajo. Es de look: se decide mirando.

Cerrados: el contorno se desmonta al terminar la entrada; la entrada deja de
calcular el cursor cuando nadie lo lee y con `prefers-reduced-motion` el fondo
llega a la noche; la clave con punto de `MOVER` y un test que comprueba que
existan en el modelo todas las anclas de los objetos y los nombres de
`OCULTAR`, `MOVER` y `ROTAR`; `stack.ts` y el script `optimize:models`, que
estaban muertos. `sfx.ts` y `DeMano.tsx` **no** son código muerto: el primero
espera la decisión del sonido (ver `contenido.md`) y el segundo es lo que
sostiene la taza y el teléfono si un puesto vuelve a usar esas poses. Los
créditos estaban bien: la cafetera y el reloj salen de Rodin, y la cabaña era
una compra con licencia que no pedía atribución.

---

## El estudio, ahora portada

*Abierto el 2026-11-28.* El estudio reemplazó a la cabaña; ver
[`escena.md`](escena.md#el-estudio-es-la-portada). Cierra el punto 8 del QA —las
185 llamadas de dibujo eran de la cabaña; el estudio son 15— y deja al 6 sin
objeto, que era sólo de la cáscara de la cabaña. El 2026-11-29 pasó a ser un
loft con cocina, estar y oficina, y la ciudad con lluvia por los ventanales; el
atlas ya va en KTX2 a 2048, y desde el 2026-12-01 la gente también. Lo que
queda, en orden:

1. **Mirarlo con ojos.** Las capturas las sacó un agente con Playwright; falta
   que alguien lo recorra en su máquina y en el teléfono, y diga qué se ve mal.
   En el teléfono, sobre todo la lluvia: es el único shader pesado del cuarto.
   Y la cámara: el balanceo, la inclinación de los viajes y el corte a la
   cocina (2026-12-17) se midieron en cuadros sueltos, no mirándolos moverse.
2. ~~La caché de `cuarto.glb`~~: desde el 2026-12-14 lleva el hash en el
   nombre, ver [`deploy.md`](deploy.md#caché). Falta mirar el header con
   `curl -I` en el primer deploy.
3. **Las zonas señalables** del estudio (`Destinos`): hoy se vuelve por el menú.
4. ~~Retirar el código de la cabaña~~: hecho el 2026-12-15. `objetos/` no se
   mudó a `origen/`: el armado del estudio no lo lee (sólo el paso `actual` de
   `propios/cafe/vista_previa.py`, que compara contra los de terceros).
5. **La luz en charcos, en un teléfono.** Se eligió y se midió en escritorio
   (ver [`escena.md`](escena.md#la-luz-se-junta-en-charcos)): falta ver en un
   teléfono los dos búferes del halo y sus cinco pasadas. Los conos de la
   isla ya no tapan la cara en *equipo*: se cortan a 1,48 m.
6. **La placa en un teléfono.** El tope es de 32 MB (Fabri, 2026-12-14) y la
   escena va en 29,4 a 1600×900 y dpr 1; a dpr 2 los búferes cuadruplican.
   Medirla en un teléfono de verdad. Ver
   [`rendimiento.md`](rendimiento.md#la-memoria-de-video-con-los-búferes-2026-12-14).
7. ~~El horneado por zonas~~: hecho el 2026-12-16, seis atlas en vez de uno
   (`luzPorZonas.ts`, [`rendimiento.md`](rendimiento.md)). **Abierto:** que
   Fabri decida si el filete claro bajo las vigas del techo de inicio vuelve,
   como luz de verdad.

## El recorrido nuevo de los personajes

**PS1, desde el 2026-12-17.** Iván, Joaquín y Nilo están rehechos a mano en
Blender, al estilo de basement, y desde el 2026-12-17 son la gente del sitio; los v3, con `?gente=v3` —ver
[`personajes.md`](personajes.md)—. Falta:

- ~~Fabricio PS1~~: hecho el 2026-12-17, desde sus fotos, con manos y pelo
  modelados, 1024² y 14,9 de 32 MB en la escena —ver
  [`personajes.md`](personajes.md#fabricio-desde-sus-fotos)—.
- ~~Iván, Joaquín y Nilo con el método de Fabricio~~: hechos el 2026-12-17,
  desde su v3, con manos modeladas y músculo —ver
  [`personajes.md`](personajes.md#iván-joaquín-y-nilo-desde-su-v3)—.
- **Los cuatro sobre MPFB** (2026-12-18). Fabricio ya está, con poses nuevas
  y la taza y el mate en la mano; falta el OK de Fabri. Después, Iván, Joaquín
  y Nilo por el mismo camino —ver
  [`personajes.md`](personajes.md#los-cuatro-sobre-mpfb)—.
- **El tatuaje del antebrazo de Nilo**: su v3 no lo trae. Hace falta un primer
  plano del tatuaje para pintarlo.

Lo de abajo es el camino de antes, con Meshy y Rodin.

*Abierto el 2026-09-21, en pausa del 25 al 2026-10-13.* Desde el 2026-11-28
Iván, Joaquín y Nilo son v3 de Meshy, desde una sola foto —ver
[`personajes.md`](personajes.md#iván-joaquín-y-nilo-v3-de-meshy-hoy-gentev3)—.
Lo que les falta son **dedos separados**: los tres los traen pegados (resuelto en los PS1 del
2026-12-17, que también suman a Fabricio). Para rehacer un v3, el orden
que ya se sabe que funciona con Rodin:

1. **Las fotos.** Cuerpo entero de frente, perfil y espalda, más un primer plano
   de la cara a la altura de los ojos. **Sin anteojos** y **con aire entre dedo
   y dedo** — es la condición que falló en todos los intentos anteriores y la
   que más caro sale. Joaquín no tiene ninguna foto de cuerpo.
2. **La lámina**, si se usa, sólo para el fondo, la pose y la ropa pareja: la
   cara sale de la foto. Se controla con `comparar-caras.mjs` **antes** de pagar
   el crédito de Rodin.
3. **Rodin** con `Creative`, `High`, De-light y Face Restore. Mirar las manos en
   la vista previa antes de confirmar: el `Redo` es gratis y el `Confirm` no.
4. **Hornear** con `hornear-normales.py`, que ahora protege cabeza *y* manos.
   Mirar los dos números que imprime.
5. **Verificar** con `verificar-rig.mjs` y `ver-caras.py` antes de riggear.
6. **Riggear** en Mixamo con `Standard Skeleton (65)`, que es el único con los
   cinco dedos.
7. **Publicar**: `preparar-texturas-v3.mjs` y devolverle a `team.ts` las rutas y
   `modelPending: false`.

---

## Verificaciones que necesitan ojos

Un agente sí puede ver el WebGL si maneja su propio navegador: los scripts con
Playwright (`ver-lugares.mjs`, `medir-fps.mjs`) abren una pestaña única y al
frente. Lo que sigue necesita el juicio de alguien, no una captura:

- **La orientación de lo que se lleva en la mano.** El teléfono y la taza cuelgan
  del hueso de la mano y su giro sale de medir los ejes del hueso, no de
  probarlo. Si quedan torcidos o metidos entre los dedos se corrige con dos
  números en `DeMano.tsx`.
- **La entrada contra basement, en movimiento.** Se rehízo el 2026-10-13
  midiendo una captura quieta —ver [`escena.md`](escena.md#abierto)—; falta
  mirarla corriendo: cuánto dura el plano y el ritmo de la ola. El 2026-12-09
  se sacaron el rastro del cursor y el rayado, y el estudio dejó de verse
  durante la carga: falta que Fabricio lo mire en su máquina.

---

## Decisiones que necesitan que alguien las tome

Salen de la auditoría del 2026-09-03, salvo la primera, que la abrió el paso a
resolución completa del 2026-10-13. Todo lo que se podía cerrar sin decidir ya
está cerrado; esto no, porque la respuesta no está en el código.

- **Las texturas, ahora que el PS1 es más nítido.** *Escrito sin PS1; desde el
  2026-12-17 vuelve a venir prendido, con el búfer cerca de 540: la pregunta
  sigue, con menos peso.* Se achicaron para 240 px de alto —la
  cabaña a 512 y los objetos a 256— y los normal maps dejaron de publicarse. A
  resolución completa se nota de cerca. Recuperarlos acerca la calidad a
  basement y se paga en memoria de video, que con el estudio y la gente en
  KTX2 está en 15,5 MB contra un presupuesto de 20: hay lugar. Ver
  [`escena.md`](escena.md#antes-el-look-de-basement-hoy-sinps1).

- **Los modelos en git plano.** El `.git` pesa **155 MB** y cada `.fbx`
  re-exportado suma para siempre. Hay tres caminos: Git LFS de acá en adelante
  (frena la sangría, no achica el historial), reescribir con `git filter-repo`
  (achica de verdad y rompe los clones de los cuatro), o mover los modelos a un
  bucket. Borrar del working tree, que ya se hizo, **no achica el `.git`**.
- **El mail en texto plano.** `Contacto.tsx` lo muestra como `mailto:` a la
  vista y los scrapers lo levantan directo. O se ofusca con JS, o se pasa a un
  formulario —que además daría métricas de conversión, hoy inexistentes—. Es
  una decisión de producto, no técnica.
- **La analítica.** No hay ninguna: no sabemos si alguien entra al sitio ni si
  llega al mail. Y sin datos reales de dispositivo, la decisión de qué hacer en
  gama baja se toma a ciegas.
- **El dominio.** Ver el punto 1 del QA.

---

## Lo que quedó abierto de antes

Los dos puntos que había acá se cerraron sin que nadie los borrara: los
personajes eran GLB con Draco —1 MB entre los cuatro, no 14,5— y la cabaña ya
se dibuja con `MeshBasicMaterial` y el atlas horneado (`horneado.ts`). Las
cuatro luces siguen prendidas porque las usan la gente, los objetos y el campo;
el QA de arriba dice cuánto cuestan.
