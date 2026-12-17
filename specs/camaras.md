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

### Seis lugares: tres secciones y tres rincones

| lugar | qué encuadra | persona principal, 1600 × 900 |
|---|---|---|
| **Inicio** | el estudio entero desde la biblioteca, a 1,25 m y con 60° | la que más ocupa, ~130 px/m |
| **Servicios** | el sillón de tres cuartos, desde al lado de la tele | sillón, 349 px/m |
| **Equipo** | la isla de frente, por sobre los monitores, con la cocina atrás | isla, 409 px/m |
| **Gamer** | quien juega, de perfil, con el pool, el estar y la ciudad atrás | gamer, 451 px/m |
| **Pool** | la mesa desde el lado del estar, con quien juega y la biblioteca al fondo | nadie: el pool está libre |
| **Cocina** | cámara fija de esquina y desde arriba; quien se hace el café | café, 222 px/m |

Las tres primeras abren su sección del sitio. Los **rincones** abren la de
Inicio (`seccion: 'inicio'`): el sitio esconde todo si le publican una sección
que no conoce, y la barra del panel, al elegir Inicio, deja la cámara en el
rincón donde está.

*Por qué estos rincones:* son los tres lugares del estudio con algo propio que
mirar y que ninguna sección mostraba de cerca. Gamer sale del Inicio de (b),
que ya estaba calibrado; Pool y Cocina se calibraron el 2026-12-17.

**Pool, del lado del estar y no desde el rincón.** Desde la esquina de los
ventanales se veía el estudio entero detrás de la mesa —el mejor plano de los
dos—, pero la cámara quedaba a 13 cm de la pared y el viaje desde Gamer le
pasaba por encima a quien juega. Del lado del estar la recta no cruza el puesto.

### La cámara fija de la cocina

`Lugar.fija`: una cámara de survival horror. Alta en la esquina, mirando hacia
abajo, con la planta de primer plano tapando un borde. **Se entra y se sale
cortando**, sin viaje, y ahí no hay paralaje ni balanceo: es el único plano
quieto del sitio, y el corte es el lenguaje de esas cámaras. Un viaje hasta ahí
además cruzaría la isla y las lámparas colgantes.

### El movimiento

| | antes | ahora |
|---|---|---|
| paralaje de costado | 18 cm | 7 cm |
| paralaje vertical | 60% del anterior | nada |
| viaje | 1,6 s | de 0,85 a 1,35 s, según los metros |
| balanceo quieta | — | 1,2 cm y 0,25° |
| inclinación en la curva | — | 1,2° en la mitad del viaje |
| a una cámara fija | — | corte |

Todo en `MOVIMIENTO` y `BALANCEO`, en `encuadres.ts`; lo aplica
`CamaraLugares.tsx`.

**Por qué 7 cm:** lo que se ve no son centímetros sino píxeles. A 150 px por
metro, 18 cm corren a la persona 27 px; a 400 serían 72, que ya es manejar la
cámara. 7 cm deja los mismos 27 px. Y sólo de costado, porque con la cámara
baja y horizontal subirla y bajarla hamaca la línea del piso.

**El viaje dura según lo que recorre** (`duracionDelViaje`): de la isla al
sillón son 3 m y de la biblioteca al pool 14. Con una duración fija el corto se
arrastra o el largo vuela. Va por la misma Bézier de siempre, que sube 0,18 m
por metro hacia la mitad (`ALTO_ARCO`).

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

**Con la pantalla parada** el FOV se abre hasta que entren de costado los mismos
grados que dice el lugar, con el tope de 100.

### Parado, un lugar puede traer otro encuadre

`Lugar.parado` pisa el ancla, la distancia, la altura, el giro o el FOV cuando
la ventana es más alta que ancha. Ahí `fov` son los grados que entran **de
costado**. Si cambia el ancla del primero, trae su propio `miraHorneada`.

*Por qué existe:* apaisado la persona puede ir en un tercio del cuadro; parado,
con 26–36° de costado, ese tercio queda afuera. Gamer parado mira a la persona,
e **Inicio parado** se acerca a la isla: desde la biblioteca la gente quedaba a
54 px por metro y la mitad del cuadro era techo y piso; ahora, 113.

### El criterio

En **Servicios, Equipo y Gamer**, la persona principal a **330 px por metro o
más** sobre la captura de 1600 × 900. Cámara baja —entre 1,1 y 1,3 m— y casi
horizontal, salvo la fija.

Ninguna cámara fuera del cuarto ni a menos de **0,3 m** de una malla o de una
persona, con el paralaje en cada punta, y ningún viaje entre dos vistas a menos
de 17 cm de nada (el plano cercano corta a 10, más los 7 del paralaje), mirado
cada 10 cm, apaisado y parado. Los cortes no se miran: no hay viaje. Lo chequea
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

`MenuLugares.tsx`: una ventana de menú de PS1 —vidrio azul de noche, borde
claro, bisel de un píxel y sombra dura— con las tres secciones y, separados,
los rincones. El elegido lleva un cursor ▶ que parpadea; bajo el mouse o el
foco aparece quieto. Se recorre con Tab o con las flechas. Al elegir un lugar,
un cartel debajo escribe su nombre y su detalle de a una letra mientras la cámara viaja, y se va a los
2,8 s; al abrir la página no, para no tapar la entrada. El parpadeo lleva
`data-deco`: con movimiento reducido queda quieto y no desaparece.

Los estilos son locales (Tailwind): si la interfaz PS1 del sitio define otros,
este menú tiene que tomarlos.

### Cómo se calibra

```
pnpm exec vite build --outDir blender/salida/x/dist
node scripts/con-preview.mjs blender/salida/x/dist -- node scripts/ver-lugares.mjs
node scripts/con-preview.mjs blender/salida/x/dist -- node scripts/ver-camaras.mjs   # antes y ahora, con medidas
node scripts/con-preview.mjs blender/salida/x/dist -- node scripts/ver-camaras.mjs plano \
  prueba=puesto_cafe:-3.6,3.1,-2.6:-5.9,0.95,-4.1:52:40:fija --parado              # un encuadre suelto
```

El modo `plano` recibe la cámara y el punto en coordenadas del mundo, saca la
captura, dice cuánto ocupa cada persona e imprime el encuadre ya relativo al
puesto, listo para `estudio.ts`. No hace falta recompilar: usa `?medir#plano=…`.

`?medir` vuelca en `#medir-camara` (DOM, JSON) la caja en píxeles de cada
persona, el porcentaje del alto y los píxeles por metro, medidos sobre la malla
ya deformada por la pose. `?ajustar` sigue andando y muestra también el FOV.

---

## Medidas

Píxeles por metro sobre la persona principal y porcentaje del alto del cuadro,
medidos con `?medir` el 2026-12-17 (`ver-camaras.mjs`, antes y ahora en la
misma corrida). La persona de cada puesto se sortea en cada carga: la medida es
del puesto.

| vista | persona | 1600 × 900 antes | 1600 × 900 ahora | 390 × 844 antes | 390 × 844 ahora |
|---|---|---|---|---|---|
| inicio | la que más ocupa | 154 · 28% | 129 · 25% | 54 · 10% | 113 · 20% |
| servicios | sillón | 150 · 26% | 349 · 60% | 92 · 16% | 228 · 40% |
| equipo | isla | 143 · 24% | 409 · 64% (pies fuera) | 87 · 16% | 271 · 49% |
| gamer | gamer | — | 451 · 75% | — | 211 · 35% |
| pool | gamer, al fondo | — | 119 · 18% | — | 74 · 12% (cortada) |
| cocina | café | — | 222 · 45% | — | 129 · 28% |

**fps y memoria** (2026-12-17, GTX 1050 Ti, 1600 × 900, Blender cerrado): 60 fps
y 30,7 de 32 MB, igual que antes. Los encuadres no agregan nada que dibujar: 28
llamadas y 173.541 triángulos en Inicio, antes y ahora.

### Lo que se nota al acercarse

Recorte de Servicios (b), a 420 px por metro (2026-12-12): la cara de la gente
v3 mide unos 95 px de ancho y su textura no llegaba; la trama de puntos se veía
sobre todo, y la luz horneada dejaba una costura en el borde del sillón. El
horneado por zonas y la gente PS1 cambiaron las dos cosas: falta volver a
mirarlo de cerca.

---

## Abierto

**La carga con el Inicio nuevo.** El plano en líneas se calibró desde la vista
de antes; el de ahora mira lo mismo desde más abajo y con 60°, y parado desde
otro lugar. Sin comparar contra la captura de referencia.

**El balanceo y la inclinación, en una pantalla de verdad.** Se midieron en
números y en tiras de cuadros, no mirándolos en movimiento. Tampoco en un
teléfono; el paralaje ahí sigue al dedo.

**Pool sin nadie.** No hay puesto en la mesa: el plano es del lugar, con quien
juega en la PC al fondo. Si algún día hay una pose de pool, el plano ya está.

**Fabricio v2 de cerca.** El sorteo decide quién cae en cada puesto; no se buscó
a propósito la captura con él en primer plano.
