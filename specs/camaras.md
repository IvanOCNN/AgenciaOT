# Cámaras: que la gente se vea grande

## Qué queremos

Que quien entra vea **personas**, no un cuarto con figuras chicas adentro. Es el
frente "cámaras" del pedido de Fabri del 2026-12-11 ("cómo se ven los personajes
y cómo se muestran"), con basement.studio como vara; y desde el 2026-12-17, que
la cámara se mueva **con carácter de juego de PS1**, sin marear.

Medido a 1600 × 900 (2026-12-12): en la referencia la persona principal ocupa
entre el 21 y el 47% del alto del cuadro, unos **330 px por metro**. Con las
vistas de antes —75° fijos y cámaras a 3,7–8,6 m— ocupaba el 24% y se veía a
**140–151 px por metro**.

---

## Decidido

### Los encuadres cercanos son lo de siempre (2026-12-17)

Fabri eligió el juego (a) el 2026-12-12, mirando las láminas de
`scripts/ver-camaras.mjs`, y el 2026-12-17 pidió integrarlo: el horneado por
zonas ya está y aguanta los planos cercanos. Las vistas viven en
`lugaresCuarto` (`estudio.ts`). (b) y (c) se borraron; `?camaras=antes` deja
las tres de antes (`LUGARES_ANTES`, en `encuadres.ts`) para comparar, sin
mantenerlas calibradas.

### Siete lugares, tres secciones y cuatro rincones

| lugar | qué encuadra | persona principal, 1600 × 900 |
|---|---|---|
| **Inicio** | el estudio desde la pared del frente, pasada la biblioteca, a 1,3 m y con 58°; la cocina queda afuera | la que más ocupa, ~190 px/m |
| **Servicios** | el sillón de tres cuartos, desde al lado de la tele | sillón, 349 px/m |
| **Equipo** | la isla de frente, desde arriba de los monitores, con la cocina atrás | isla, 379 px/m |
| **Gamer** | quien juega, de perfil, con el pool, el estar y la ciudad atrás | gamer, 405 px/m |
| **Pool** | la mesa desde el lado del estar, con quien juega y la biblioteca al fondo | nadie: el pool está libre |
| **Cocina** | desde el lado del estar, a 1,6 m y con lente largo: la barra, las banquetas y quien se hace el café | café, 402 px/m sentado |
| **Estante** | la biblioteca de frente, también accesible desde Pool | vista de objetos |

Las tres primeras abren su sección del sitio. Los **rincones** abren la de
Inicio (`seccion: 'inicio'`): el sitio esconde todo si le publican una sección
que no conoce, y si otra vía publica Inicio la cámara se queda en el rincón
donde está.

*Por qué estos rincones:* son los lugares del estudio con algo propio que
mirar y que ninguna sección mostraba de cerca. Gamer sale del Inicio de (b),
que ya estaba calibrado; Pool y Cocina se calibraron el 2026-12-17.

**Pool, del lado del estar y no desde el rincón.** Desde la esquina de los
ventanales se veía el estudio entero detrás de la mesa —el mejor plano de los
dos—, pero la cámara quedaba a 13 cm de la pared y el viaje desde Gamer le
pasaba por encima a quien juega. Del lado del estar la recta no cruza el puesto.

### Equipo mira desde más arriba

Hasta el 2026-12-19 la cámara iba 35 cm sobre el punto que mira. Desde ahí, a
quien trabaja en la isla los brazos se le perdían detrás de la laptop, y el
monitor de adelante le tapaba medio cuerpo. Ahora va 95 cm arriba y mira 10 cm
más abajo, y se le ven los antebrazos y las manos sobre el teclado. La cocina
de fondo sigue entrando.

Desde el 2026-12-20, además, los conos de luz se apagan cerca de la lente
(ver "Los conos" en [`escena.md`](escena.md)). Desde esta altura, el cono de la
campana de adelante quedaba entre la cámara y la cara de quien se sienta, y se
la punteaba entera.

### Gamer mira por encima del respaldo

En ventanas casi cuadradas se amplía el campo vertical para conservar el
ancho de Gamer (aspecto mínimo 1,65) y del estante (1,72). A 1100 × 1000
las seis piezas tienen que quedar dentro del lienzo y accesibles por teclado.

Hasta el 2026-12-20 la cámara iba a 1,3 m, por detrás y a la izquierda de quien
juega. Desde ahí, el respaldo de la silla gamer le tapaba el brazo y el hombro.
Ahora va a 2 m. En horizontal la mirada se desplaza 55 cm hacia la PC
para incluir el cuadro de código sobre el monitor. El respaldo queda por debajo del hombro, y detrás siguen
el pool, el estar y la ciudad. Más cerca no se podía, porque la pared está a
86 cm del puesto.

### La cocina se alcanza viajando

Del 2026-12-17 al 18 fue una cámara fija de survival horror, alta en la esquina,
a la que se entraba y de la que se salía cortando. A Fabri no le gustó el corte:
desde el 2026-12-18 se llega viajando, con paralaje y balanceo, como a las
demás. El plano también cambió. Desde el 2026-12-20 va del lado del estar, a
1,6 m de alto, a 5,1 m del punto que mira y con 38° (lente largo). Entran la
barra con sus tres banquetas, la heladera, los ventanales y quien se hace el
café. Los globos cuelgan por encima de su cabeza. Con el giro de 0,49 rad
la heladera deja libre el centro de la cafetera de filtro para el clic.

*Por qué bajó (2026-12-20):* desde 3,2 m los globos, a 1,75–1,98 m, caían a la
altura de la cara de quien está parado en la espresso. Mirarlo 50 cm más abajo
(2026-12-19) no alcanzó: con el reloj clavado en la espresso (`?clip=12`), el
globo del medio le seguía tapando media cara. Desde 1,6 m los globos quedan por
encima de la cabeza, y sentado en la banqueta entra con los pies. A cambio, la
barra le tapa la cintura cuando está parado detrás.

*Por qué se dejó la esquina (2026-12-18):* el viaje desde Equipo subía de 1,3 a 3,1 m (hoy arranca a 1,8) y a
mitad de camino cruza la altura de las dos lámparas negras del escritorio. No
las tocaba —quedaba a 35 cm—, pero una pantalla negra a esa distancia tapaba
medio cuadro. Ningún otro punto de la esquina las alejaba a más de 42 cm, y un
viaje en grúa, que sube primero y después avanza, las dejaba igual en cuadro,
vistas de arriba. Desde el 2026-12-20 la cámara de la cocina va a 1,6 m y a
más de 1,5 m de esa fila, y los viajes los chequea `encuadres.test.ts`.

*Y por qué topar el arco:* el viaje de Pool a la cocina son 10,5 m, y el arco de
0,18 m por metro lo subía a la altura de las vigas del techo, a 3,48. Ver
`TECHO_DEL_ARCO`, más abajo.

`Lugar.fija` sigue existiendo —se entra cortando y ahí no se mueve nada—, pero
hoy ningún lugar lo usa.

### El movimiento

| | antes | ahora |
|---|---|---|
| paralaje de costado | 18 cm | 7 cm |
| paralaje vertical | 60% del anterior | nada |
| viaje | 1,6 s | de 0,85 a 1,35 s, según los metros |
| balanceo quieta | — | 1,2 cm y 0,25° |
| inclinación en la curva | — | 1,2° en la mitad del viaje |
| a una cámara fija (`fija`, hoy ninguna) | — | corte |

Todo en `MOVIMIENTO` y `BALANCEO`, en `encuadres.ts`; lo aplica
`CamaraLugares.tsx`.

**Por qué 7 cm:** lo que se ve no son centímetros sino píxeles. A 150 px por
metro, 18 cm corren a la persona 27 px; a 400 serían 72, que ya es manejar la
cámara. 7 cm deja los mismos 27 px. Y sólo de costado, porque con la cámara
baja y horizontal subirla y bajarla hamaca la línea del piso.

**El viaje dura según lo que recorre** (`duracionDelViaje`): de la isla al
sillón son 3 m y de la biblioteca al pool 14. Con una duración fija el corto se
arrastra o el largo vuela. Va por la misma Bézier de siempre, que sube 0,18 m
por metro hacia la mitad (`ALTO_ARCO`), con el punto de control **topado a
3,25 m** (`TECHO_DEL_ARCO`): las vigas del techo están a 3,48, y la curva no
pasa nunca del control. Tampoco baja de la recta entre las dos cámaras.

**La cámara de mano.** Quieta, deriva de costado y de alto y se ladea apenas, en
tres senos de 7,3, 5,1 y 9,7 s que no coinciden: no se nota el ciclo. En un
viaje se inclina hacia donde gira, como un travelling sobre rieles, más en la
mitad y nada en las puntas. Los números están debajo de lo que marea; el que
hace falta subir para que "se note más" es el de la inclinación, no el balanceo.

**Con `prefers-reduced-motion`** no hay viaje, balanceo ni paralaje: cada cambio
de lugar es un corte.

### El FOV es de cada lugar

`Lugar.fov`, vertical y en grados; sin el campo, 75. **Lo lleva
`CamaraLugares`** con el mismo reloj y la misma curva que la posición, porque
es el que sabe cuánto dura cada viaje; en un corte llega de golpe.
`FovAdaptable` quedó sólo para `?ajustar`, donde no hay `CamaraLugares`.

*Por qué cerrar el ángulo en vez de acercarse:* para 330 px por metro con 75°
la cámara tiene que estar a 1,78 m de la persona, adentro de los muebles y con
la cara deformada por el gran angular. Con 40° alcanza con 3,75 m.

### Con la pantalla parada

En vertical por debajo de 900 px se usa todo el ancho y se deja visible el comienzo del texto bajo la escena. `Lugar.parado` reemplaza el ancla, la distancia, la altura, el giro o el FOV cuando
la ventana es más alta que ancha. Ahí `fov` son los grados que entran **de
costado**. Si cambia el ancla del primero, trae su propio `miraHorneada`.

*Por qué existe:* apaisado la persona puede ir en un tercio del cuadro; parado,
con 26–36° de costado, ese tercio queda afuera. Gamer parado mira a la persona,
e **Inicio parado** se acerca a la isla: desde la biblioteca la gente quedaba a
54 px por metro y la mitad del cuadro era techo y piso; ahora, 113.

### El criterio

En **Servicios, Equipo y Gamer**, la persona principal a **330 px por metro o
más** sobre la captura de 1600 × 900. Cámara baja —entre 1,1 y 1,3 m— y casi
horizontal, salvo Equipo (1,8 m desde el 2026-12-19) y Gamer (2 m desde el
2026-12-20), que miran por encima de un monitor y de un respaldo.

Ninguna cámara fuera del cuarto ni a menos de **0,3 m** de una malla o de una
persona, con el paralaje en cada punta, y ningún viaje entre dos vistas a menos
de 17 cm de nada (el plano cercano corta a 10, más los 7 del paralaje), mirado
cada 10 cm, apaisado y parado. Los cortes a una cámara fija no se miran: no hay viaje. Lo chequea
`src/scene/encuadres.test.ts` contra el `cuarto.<hash>.glb` publicado.

### Los encuadres cuelgan de los puestos

Cada uno mira a un punto escrito como **corrimiento desde un `puesto_*` o una
`vista_*` del `.glb`**, y la cámara se para a una distancia, altura y giro de ese
punto. Si al rehornear un puesto se corre unos centímetros, la cámara se corre
con él y el test vuelve a medir el aire contra el modelo nuevo. El giro es del
mundo, no del puesto: si un puesto **rota**, hay que recalibrar.

`armar-cuarto.py` sigue dejando los `vista_*` y sus `VISTAS` son las cámaras de
`?camaras=antes`: el informe imprime esos números para `LUGARES_ANTES`, no para
`lugaresCuarto`.

### El menú

El logo de la izquierda queda en el mismo lugar desde la entrada al estudio
hasta el final de la landing. Va sin texto en celular y escritorio, igual
que el casete de [Música](contenido.md). Ambos siguen en la portada sin WebGL.
Tocar el logo sube al estudio y vuelve al encuadre de Inicio, incluso desde
los rincones que ya muestran el contenido de Inicio. En el menú del celular
también cierra el diálogo. La música sigue como estaba. Sin WebGL se vuelve
a la portada plana con Inicio elegido.

Por debajo de 900 px la barra reúne la marca, el casete y las dos líneas que
abren el menú. El botón conserva su nombre accesible. El diálogo de pantalla
completa destaca la vista activa e incluye el control de efectos del estudio
y los juegos. Elegir un lugar cierra el menú y vuelve a la escena con el
movimiento de cámara habitual. Proyectos y Contacto llevan al contenido.
Escape devuelve el foco al botón.

En escritorio, `MenuLugares.tsx`: las tres secciones y, separados por una raya, los rincones,
con las letras de la landing —JetBrains Mono a 11 px en caja alta— y una sombra
suave para leerse sobre cualquier vista. Se recorre con Tab o con las flechas.
El detalle del lugar ("El estar, con la tele") sólo lo anuncia el lector de
pantalla: al viajar sólo cambia el estado activo del botón, y no se superponen
carteles ni títulos emergentes al estudio. Hubo un cartel que lo mostraba 2,8 s
al elegir y un `title` al pasar el mouse: Iván los sacó el 2026-12-20, porque
sobraban. En Equipo se oculta la malla de conos punteados para despejar la
cocina. Las lámparas conservan la luz horneada.

**Va centrado en la barra fija del sitio** (`sitio/Barra.tsx`, 2026-12-18):
la escena lo monta ahí con un portal, y así sigue a mano al
bajar a la landing. En escritorio, sobre el estudio la barra es transparente
y se ven el logo, el menú y el casete. Al bajar toma fondo y suma Contacto. Desde la
landing, una sección además baja a su contenido y un rincón sube al estudio.
Reemplaza a la barra que tenía el panel, que repetía las tres secciones.

*Cambiado por Fabri el 2026-12-17*: fue una ventana de menú de PS1, con cursor
▶ y el cartel escrito de a una letra; el PS1 queda sólo en el render 3D.

### Tocar una zona lleva a su lugar (2026-12-20)

Además del menú, se llega tocando el estudio: el sillón lleva a Servicios, los
escritorios a Equipo, y la barra a Cocina.
Habla como la señal `[Ir al estante]`: con el mouse encima, la mano y una
etiqueta corta pegada a la flecha (`[Ir a Servicios]`), en la misma letra.
Las etiquetas de navegación, incluida la señal del estante, llevan el texto
crema y una sombra oscura suave sobre cada glifo, sin placa ni borde. Los
botones conservan su contorno de foco visible al navegar con teclado.

Son cajas invisibles (`zonas.ts`, `ZonasLugar.tsx`) que envuelven cada
mueble con lo que tiene encima: la lámpara del pool, la silla y la torre de la
gamer. Cero llamadas de dibujo; `?zonas=ver` las muestra en líneas.
`scripts/ver-zonas.mjs` pasa el cursor por cada una desde cada lugar y toca
el sillón y la mesa; con `--objetos`, por cada póster y objeto en cuadro, y
cuenta dónde se ve a la vez la etiqueta de una zona. El 2026-12-20 no hubo
ninguno: desde ningún lugar una zona le gana a algo que se mira de cerca.

- **Lo que ya tiene su acción gana.** La mesa que ofrece jugar, el monitor de
  RUTA 12, lo que se mira de cerca, los pósters y la señal del estante llevan
  `userData.conAccion` en la pieza o en un grupo padre. Si el rayo cruza uno delante de la caja o adentro, la
  zona no pone la mano ni hace nada. Uno detrás (un póster en la pared del
  fondo) no cuenta: el toque quedaría sin dueño.
- **Pool y Gamer se eligen sólo desde el menú superior.** Sólo en cada vista
  se habilita su juego. El botón único queda abajo a la izquierda o junto
  al toque, con fondo negro al 65 %. Estante también figura arriba.
- **Un toque, una cosa.** Con una oferta abierta, tocar una zona sólo la
  cierra; un arrastre de más de 8 px mueve la página y no lleva a ningún lado.
  Con el dedo no hay etiqueta: quedaría colgada después de arrastrar.
- **Desde un lugar no está la suya**, y desde el estante no hay ninguna: se
  vuelve con su botón. Tampoco andan mientras la cámara viaja, con algo abierto
  para mirar o con un juego en pantalla, ni si algo del estudio las tapa.

### Cómo se calibra

```
pnpm exec vite build --outDir blender/salida/x/dist
node scripts/con-preview.mjs blender/salida/x/dist -- node scripts/ver-lugares.mjs
node scripts/con-preview.mjs blender/salida/x/dist -- node scripts/ver-camaras.mjs   # antes y ahora, con medidas
node scripts/con-preview.mjs blender/salida/x/dist -- node scripts/ver-camaras.mjs plano \
  prueba=puesto_cafe:-4.1,1.62,1.46:-5.9,1.0,-3.3:38:30 --parado                   # un encuadre suelto
```

El modo `plano` recibe la cámara y el punto en coordenadas del mundo, saca la
captura, dice cuánto ocupa cada persona e imprime el encuadre ya relativo al
puesto, listo para `estudio.ts`. No hace falta recompilar: usa `?medir#plano=…`.

`?medir` vuelca en `#medir-camara` (DOM, JSON) la caja en píxeles de cada
persona, el porcentaje del alto y los píxeles por metro, medidos sobre la malla
ya deformada por la pose. El gato va aparte, en `gato`, con la matriz de la
cámara (`vista`): ver [`gato.md`](gato.md). `?ajustar` sigue andando y muestra también el FOV.

---

**Inicio no muestra la cocina** (pedido de Fabri del 2026-12-18: "en el render
inicial, saca la mesa de la cocina, que no se vea"). Desde el rincón de la
biblioteca la isla de la cocina, con sus tres banquetas, ocupaba el cuarto
izquierdo del cuadro. No se movió ningún mueble —la isla es parte de la
secuencia del café—: se movió la cámara. Ahora sale de la pared del frente, 2,2
m más adentro, y mira 8° más a la derecha, con 58° en vez de 60°: la isla queda
a 85° de la cámara y el borde izquierdo del cuadro a 75° en 16:9 y a 82° en
21:9. Entran los escritorios, el estar, el pool y la PC gamer, con tres de los
cuatro; quien hace el café queda afuera, y se lo ve en Equipo y en Cocina.
Inicio parado no cambió: ya miraba a los escritorios desde más cerca.

## Medidas

Píxeles por metro sobre la persona principal y porcentaje del alto del cuadro,
medidos con `?medir` el 2026-12-17 (`ver-camaras.mjs`, antes y ahora en la
misma corrida). La persona de cada puesto se sortea en cada carga: la medida es
del puesto.

| vista | persona | 1600 × 900 antes | 1600 × 900 ahora | 390 × 844 antes | 390 × 844 ahora |
|---|---|---|---|---|---|
| inicio | la que más ocupa | 154 · 28% | 194 · 27% (2026-12-18; era 129 · 25%) | 54 · 10% | 113 · 20% |
| servicios | sillón | 150 · 26% | 349 · 60% | 92 · 16% | 228 · 40% |
| equipo | isla | 143 · 24% | 379 · 65%, con brazos y manos (2026-12-19; era 409 · 64%; pies fuera) | 87 · 16% | 271 · 49% |
| gamer | gamer | — | 405 · 54%, con el brazo libre (2026-12-20; era 451 · 75%) | — | 211 · 35% |
| pool | gamer, al fondo | — | 119 · 18% | — | 74 · 12% (cortada) |
| cocina | café | — | 402 · 63% sentado; en la espresso, 223 · 44% (2026-12-20; era 323 · 52%) | — | 135 · 28% |

**fps y memoria** (2026-12-17, GTX 1050 Ti, 1600 × 900, Blender cerrado): 60 fps
y 30,7 de 32 MB, igual que antes. Los encuadres no agregan nada que dibujar: 28
llamadas y 173.541 triángulos en Inicio, antes y ahora. Con la cocina viajando
(2026-12-18, Blender cerrado): 60 fps en la portada, en el viaje a la cocina y
quieta ahí, y yendo y volviendo de Equipo.

### Lo que se nota al acercarse

Recorte de Servicios (b), a 420 px por metro (2026-12-12): la cara de la gente
v3 mide unos 95 px de ancho y su textura no llegaba; la trama de puntos se veía
sobre todo, y la luz horneada dejaba una costura en el borde del sillón. El
horneado por zonas y la gente PS1 cambiaron las dos cosas: falta volver a
mirarlo de cerca.

---

## Abierto

**La carga con el Inicio nuevo.** El plano en líneas se calibró desde la vista
de antes; el de ahora (2026-12-18) sale de otro lugar, sin la cocina, con 58°,
y parado desde otro más. Sin comparar contra la captura de referencia.


**El balanceo y la inclinación, en una pantalla de verdad.** Se midieron en
números y en tiras de cuadros, no mirándolos en movimiento. Tampoco en un
teléfono; el paralaje ahí sigue al dedo.

**Pool sin nadie.** No hay puesto en la mesa: el plano es del lugar, con quien
juega en la PC al fondo. Si algún día hay una pose de pool, el plano ya está.

**Fabricio v2 de cerca.** El sorteo decide quién cae en cada puesto; no se buscó
a propósito la captura con él en primer plano.
