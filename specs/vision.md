# Visión

## Qué queremos

Que alguien entre a la web de OT Web y vea, en 3D, **nuestro estudio de noche,
con los cuatro adentro trabajando**. Que se note que somos personas y no un
template. Que al bajar, el sitio le cuente qué hacemos.

Y que ande rápido, también en el teléfono.

La vara de calidad es [basement.studio](https://basement.studio). De ellos se
toma el oficio —la luz horneada, la penumbra con charcos de luz, la entrada en
líneas, las vistas que recorre la cámara— y no el lugar: el estudio es nuestro.

---

## Decidido

### La escena es la portada, no un juego

Se descartó el recorrido con WASD que existía antes. Nadie maneja un personaje:
los cuatro son **parte del decorado**, cada uno haciendo algo en su lugar.

*Por qué:* un portfolio no es un videojuego. La navegación libre obliga a
optimizar todo el espacio porque el visitante puede mirar a cualquier lado, y
suma controles, colisiones y estados que no aportan a lo que el sitio tiene que
comunicar.

### El scroll no maneja la cámara

Scroll común y corriente: la escena ocupa la primera pantalla, y abajo el
contenido del sitio en HTML normal.

*Por qué:* es lo que hace el sitio responsive de verdad. El contenido en HTML se
adapta con CSS de toda la vida, Google puede indexarlo, y como la escena vive
solo en la portada se puede **frenar el render en cuanto sale del viewport**.
Con la cámara atada al scroll eso sería imposible y el teléfono quemaría batería
mientras la persona lee.

La cámara sí se mueve por otras razones (ver [`escena.md`](escena.md)), pero no
por el scroll.

### En el teléfono se ve y se escucha, no se toca

La escena 3D y su ambiente sonoro van completos en móvil. Lo que no va es la
interacción: nada de hover ni de clics sobre los puestos. Eso queda para
computadora. Hay una excepción: el pool (2026-12-18) y RUTA 12 (2026-12-20) se tocan con el
dedo ([`pool.md`](pool.md), [`ruta.md`](ruta.md)); la inspección sigue siendo sólo de escritorio.

*Por qué:* la mayoría del tráfico entra desde el teléfono, y ahí es donde más
importa que la portada impresione. Degradar la imagen sería degradar justo lo
que se ve más. La interacción, en cambio, en una pantalla táctil es incómoda de
todos modos.

*Consecuencia:* como el teléfono renderiza la escena completa, el presupuesto de
[`rendimiento.md`](rendimiento.md) deja de ser una recomendación y pasa a ser un
requisito.

### El espacio es nuestro estudio, armado en Blender

*Decidido por Fabricio el 2026-11-28*: "reemplazala". Desde el 29 es un loft de
esquina, de noche y con lluvia: cocina, oficina y estar, el pool, la PC gamer,
una biblioteca de nichos iluminados y la ciudad por los ventanales. Ver
[`escena.md`](escena.md#el-estudio-es-la-portada).

*Por qué dejó de ser la cabaña comprada:* el modelo de catálogo había que
acomodarlo en código, mueble por mueble, y la gente lo atravesaba sin que se
viera hasta abrir el sitio. El estudio se arma, se chequea y se hornea en
Blender con scripts, y lo puede tocar cualquiera con Blender abierto —la
modeladora incluida—. La cabaña se retiró del código el 2026-12-15 (`?cabana`
ya no existe).

### Cada uno hace algo distinto, y no siempre lo mismo

**En el estudio cada uno está en lo suyo**: uno teclea en la isla, otro mira la
tele en el sillón, otro está en la PC gamer y otro se hace un café, de
espaldas. Sumar otro puesto es sumar un Empty con su pose y que
`armar-cuarto.py` le construya el mueble. Lo que sigue en esta sección es la
cabaña.

Hay **cuatro puestos para cuatro personas**, y quién ocupa cada uno **se sortea
en cada carga**. Los puestos describen el lugar y la pose, nunca a la persona:

| puesto | qué hace | dónde |
|---|---|---|
| mesa | sentado, tecleando | planta baja |
| living | sentado en el sillón, tomando un café | planta baja |
| baranda | de pie con el celular | altillo |
| altillo | sentado al escritorio, trabajando | altillo |

*Por qué se puede sortear:* los cuatro modelos salen de Rodin con el Mixamo
Standard Skeleton, o sea el mismo esqueleto de 65 huesos con los mismos nombres.
Una animación de Mixamo no guarda geometría, sólo qué hace cada hueso, así que
las cuatro poses son **cuatro archivos compartidos** en `public/models/poses/`
en vez de dieciséis, y el navegador los baja una sola vez para todos.

*Por qué el del celular va de pie:* Mixamo no tiene ninguna animación de alguien
sentado con el teléfono. Los 34 resultados con celular son todos de pie. Antes
que forzar una pose que quede rara, se cambió la idea.

*Por qué ya no queda ninguno vacío:* eran cinco lugares para cuatro personas, y
el que quedaba libre se sorteaba, así que había cargas en las que la vista de
Servicios enfocaba un rincón sin nadie. Se sacó el de la cocina —que además no
lo veía ninguna de las tres vistas— y su café se mudó al living.

*Por qué el del café está sentado:* estuvo de pie un rato, porque `pose-cafe`
era "Drinking" de Mixamo, que está hecha parada —cadera en y 0,866—. Se
reemplazó por **`Sitting Drinking`**, que sienta a 0,440: exactamente la altura
del almohadón del sillón sobre el piso. Hay que recortarla, eso sí, porque el
clip entero arranca parado y se sienta a los cuatro segundos.

*El del teléfono sigue de pie*, y ése no tiene arreglo: Mixamo no tiene ninguna
animación de mirar el celular sentado. Los 34 resultados con celular son todos
de pie.

### La landing nueva reemplaza todo

No convive con la anterior. La landing clásica de `main` y el portfolio jugable
de `fabri` quedaron retirados del código.

### Lo que se decidió el 2026-12-20

Fabri le pidió a la sesión coordinadora que decidiera lo que seguía abierto en
[`pendientes.md`](pendientes.md). Cada punto se puede volver a abrir:

- **Las texturas quedan como están.** Con PS1 se leen con el téxel más
  cercano en un búfer de unos 540 de alto (hoy 720, ver [`escena.md`](escena.md#el-look-es-ps1)): subirles la resolución o volver a
  publicar los normal maps no se ve y se paga en placa. El contexto del estudio va
  en 19,4 de 32 MB (el tope es por contexto; los proyectos son otro, de 10,0), y
  ese margen queda para el teléfono, a dpr 2.
- **Los modelos siguen en git plano.** El paquete pesaba 468 MB al decidirlo; hoy, 519 MiB (`git count-objects -vH`). Git LFS no
  achica lo que ya está, complica el `git archive` con que se publica en
  Vercel y tiene cupo de descarga; reescribir con `git filter-repo` rompe los
  clones de los cuatro. Se revisa si pasa de 1 GB, el tamaño que GitHub
  recomienda no superar.
- **El mail queda a la vista, como `mailto:`.** Un estudio quiere que le
  escriban; ofuscarlo con JS le complica copiarlo a quien sí escribe, y el
  correo ya filtra el spam. Un formulario pediría backend.
- **El grado PS1 va sin ACES, a propósito.** El punto 7 del QA del 2026-09-25,
  que la pasada final no aplicaba tone mapping, se cerró en dos tiempos: el
  tono `media` trae ACES desde el 2026-12-12, y el grado PS1 lo saca para no
  llevar lo saturado al blanco. Ver [`imagen.md`](imagen.md).

---

## Abierto

**Los encuadres ya no están abiertos.** Desde el 2026-12-17 son los planos
cercanos que eligió Fabri el 2026-12-12 —el juego (a)—, más tres rincones:
gamer, pool y la cocina, a la que desde el 2026-12-18 también se viaja. Ver [`camaras.md`](camaras.md).
Las tres vistas de antes se eligieron mirándolas,
con `scripts/ver-vistas.py` (se fue con la cabaña, el 2026-12-15): abre el mismo modelo en Blender, para la cámara en
el mismo punto y saca una foto, con cubos de color donde caen las personas y los
objetos que no están en el `.glb`. Eso destrabó lo que antes necesitaba ojos
humanos, porque las herramientas de los agentes no ven el WebGL.

**Qué pasa con el portfolio jugable.** El código se retiró de esta rama. Falta
decidir si se archiva, si vuelve como página aparte o si se abandona.

---

## No decidido a propósito

**Qué del NEA tiene el estudio.** La cabaña nevada no decía nada de Chaco ni de
Corrientes; el estudio dice algo: hay mate en las mesas, en la cocina y en el
living, y por los ventanales se ve el río con el puente Chaco–Corrientes. Si
tiene que decir más de nosotros, es en los objetos.
