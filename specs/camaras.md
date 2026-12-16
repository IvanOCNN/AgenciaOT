# Cámaras: que la gente se vea grande

## Qué queremos

Que quien entra vea **personas**, no un cuarto con figuras chicas adentro. Es el
frente "cámaras" del pedido de Fabri del 2026-12-11 ("cómo se ven los personajes
y cómo se muestran"), con basement.studio como vara.

Medido a 1600 × 900 (2026-12-12): en la referencia la persona principal ocupa
entre el 21 y el 47% del alto del cuadro, unos **330 px por metro**. En lo
nuestro, con 75° fijos y cámaras a 3,7–8,6 m, ocupa el 24% y se ve a
**140–151 px por metro**.

**Nada de esto está en producción.** Todo va detrás de `?camaras=a|b|c`; sin la
perilla el sitio es el de siempre, y hay un test que lo sostiene.

**Fabri eligió (a)** el 2026-12-12, mirando las láminas. Falta que el horneado
aguante los planos cercanos para que pase a ser lo que se ve sin perilla.

---

## Decidido

### Va el juego (a)

Lo eligió Fabri el 2026-12-12 con las láminas de `scripts/ver-camaras.mjs`.
*Inicio* sigue mostrando el estudio entero, con los cuatro adentro —más bajo y
con 60° en vez de 75—, y *Servicios* y *Equipo* pasan a ser planos cercanos:
347 y 395 px por metro. Es el que menos cambia el sitio: mismas tres vistas,
mismo menú, y la portada sigue siendo el estudio.

(b) y (c) quedan en `encuadres.ts` hasta que (a) se integre, por si hace falta
volver a comparar; después se borran.

### El criterio

En **Servicios** y **Equipo**, la persona principal a **330 px por metro o más**
sobre la captura de 1600 × 900: 2,7 m visibles de alto o menos a su distancia.
Cámara baja —entre 1,1 y 1,3 m, la altura de los ojos de alguien sentado— y casi
horizontal.

Ninguna cámara a menos de **0,3 m** de una malla ni de una persona, con el
paralaje en cada punta, y ningún viaje entre dos vistas a menos de 17 cm de
nada (el plano cercano de la cámara corta a 10, más los 7 del paralaje), mirado
cada 10 cm. Lo chequea
`src/scene/encuadres.test.ts` contra el `cuarto.glb` que haya.

### El FOV es de cada lugar

`Lugar.fov`, vertical y en grados; sin el campo, los 75 de siempre.
`FovAdaptable` lo lleva de un lugar a otro durante el viaje, con el mismo reloj
y la misma curva que la cámara.

*Por qué cerrar el ángulo en vez de acercarse:* para 330 px por metro con 75°
la cámara tiene que estar a 1,78 m de la persona, adentro de los muebles y con
la cara deformada por el gran angular. Con 40° alcanza con 3,75 m.

**Con la pantalla parada la cuenta es la que ya había:** el FOV se abre hasta
que entren de costado los mismos grados que dice el lugar, con el tope de 100.
Con 75 da exactamente lo de antes.

### Parado, un lugar puede traer otro encuadre

`Lugar.parado` pisa el ancla, la distancia, la altura, el giro o el FOV cuando
la ventana es más alta que ancha. Ahí `fov` son los grados que entran **de
costado**.

*Por qué existe:* apaisado la persona puede ir en un tercio del cuadro; parado,
con 26–36° de costado, ese tercio queda afuera. Se probó primero con un solo
número ("ancho mínimo") y no alcanzaba: el plano de la PC gamer dejaba a la
persona fuera de la pantalla.

### El movimiento, también detrás de la perilla

| | hoy | con `?camaras=` |
|---|---|---|
| paralaje de costado | 18 cm | 7 cm |
| paralaje vertical | 60% del anterior | nada |
| viaje | 1,6 s | 1,25 s |

**Por qué hoy son 18 cm** (`CamaraLugares.tsx`): con 45 el gesto dejaba de
leerse como una cámara que respira y pasaba a ser una cámara que alguien maneja;
cruzar la pantalla movía el plano casi un metro. 18 era el punto donde se nota
si lo buscás y no si no.

**Por qué 7 con los encuadres cercanos:** lo que se ve no son centímetros sino
píxeles. A 150 px por metro, 18 cm corren a la persona 27 px; a 400 serían 72,
que es otra vez manejar la cámara. 7 cm deja los mismos 27 px. Y sólo de
costado, porque con la cámara baja y horizontal subirla y bajarla hamaca la
línea del piso.

El viaje se acorta un poco, por pedido; el arco (0,18 por metro) no cambia.

### Los encuadres cuelgan de los puestos

Cada uno mira a un punto escrito como **corrimiento desde un `puesto_*` o una
`vista_*` del `.glb`**, y la cámara se para a una distancia, altura y giro de ese
punto. Si al rehornear un puesto se corre unos centímetros, la cámara se corre
con él y el test vuelve a medir el aire contra el modelo nuevo.

El giro es del mundo, no del puesto: si un puesto **rota**, hay que recalibrar.

### Cómo se calibra

```
pnpm build && pnpm preview --port 4182
URL=http://localhost:4182/ node scripts/ver-camaras.mjs            # las láminas
URL=http://localhost:4182/ node scripts/ver-camaras.mjs plano \
  prueba=puesto_sillon:4.6,1.15,-0.6:7.1,0.85,-2.3:40 --parado     # un encuadre suelto
```

El modo `plano` recibe la cámara y el punto en coordenadas del mundo, saca la
captura, dice cuánto ocupa cada persona e imprime el encuadre ya relativo al
puesto, listo para `encuadres.ts`. No hace falta recompilar: usa
`?medir#plano=…`.

`?medir` vuelca en `#medir-camara` (DOM, JSON) la caja en píxeles de cada
persona, el porcentaje del alto y los píxeles por metro, medidos sobre la malla
ya deformada por la pose. `?ajustar` sigue andando y muestra también el FOV.

---

## Los tres juegos

| | Inicio | Servicios | Equipo | extra |
|---|---|---|---|---|
| **a** | el estudio entero, a 1,25 m y con 60° | el sillón de tres cuartos, desde al lado de la tele | de frente por sobre los monitores, con la cocina atrás | — |
| **b** | la PC gamer de perfil, con la ciudad atrás | la persona y el sillón, más de frente | por sobre el hombro, con la PC gamer al fondo | **Estudio**: la vista general de (a) |
| **c** | plano medio de la oficina: la isla y la PC gamer | de perfil, a lo largo del sillón | de costado, con las pantallas a la vista | — |

### Qué deja de verse

**(a)** *Inicio*: casi nada; entran los cuatro. Se pierde techo y piso de primer
plano, y la persona del café queda contra el borde izquierdo. *Servicios*: la
planta grande, la lámpara de pie (queda el borde) y el frente de la tele, que se
ve de atrás. *Equipo*: la biblioteca y medio cartel de OT WEB, la segunda fila
de sillas y la alfombra.

**(b)** *Inicio* deja de mostrar el estudio: al entrar se ve una persona y,
lejos, el estar. La isla, la cocina y el cartel de OT WEB sólo aparecen yendo a
**Estudio**, que es un cuarto botón en el menú y no tiene contenido propio (abre
el de Inicio). *Servicios*: la tele, la alfombra y la lámpara. *Equipo*: la cara
—se ve la nuca y el hombro— y la cocina.

**(c)** *Inicio*: la cocina, quien se hace el café, la biblioteca y el cartel
(quedan detrás de la cámara). *Servicios*: la cara de frente y la tele.
*Equipo*: la cocina y el cartel; al fondo queda el estar.

En los tres, el teléfono parado muestra a la persona entera y casi nada del
lugar.

### Medidas

Píxeles por metro sobre la persona principal y porcentaje del alto del cuadro
que ocupa, medidos con `?medir` el 2026-12-12:

| vista | persona | pantalla | hoy | a | b | c |
|---|---|---|---|---|---|---|
| servicios | sillón | 1600 × 900 | 151 px/m · 23,8% | 347 px/m · 54,2% | 419 px/m · 67,4% | 375 px/m · 58,7% |
| servicios | sillón | 390 × 844 | 91 px/m · 15,3% | 225 px/m · 38,6% | 288 px/m · 50,8% | 256 px/m · 41,3% |
| equipo | isla | 1600 × 900 | 140 px/m · 23,8% | 395 px/m · 69,5% (no entera) | 453 px/m · 69,7% | 435 px/m · 69,8% (no entera) |
| equipo | isla | 390 × 844 | 85 px/m · 15,9% | 270 px/m · 50,9% | 310 px/m · 51,3% | 296 px/m · 55,1% |

En Inicio no hay una persona principal; la que más ocupa:

| pantalla | hoy | a | b | c |
|---|---|---|---|---|
| 1600 × 900 | gamer: 153 px/m · 27,3% | cafe: 130 px/m · 25,4% | gamer: 445 px/m · 73,3% | isla: 215 px/m · 33,5% |
| 390 × 844 | isla: 54 px/m · 9,6% | isla: 59 px/m · 10,1% | gamer: 219 px/m · 36,9% | isla: 199 px/m · 35,5% |

El FOV vertical en 390 × 844 queda en 53° en Servicios y Equipo (hoy, 100).

La persona de cada vista se sortea en cada carga, así que entre una captura y
otra cambia quién está sentado; la medida es del puesto. "No entera" en Equipo
son los pies debajo del escritorio, fuera del cuadro.

### Lo que se nota al acercarse

Recorte de Servicios (b), a 420 px por metro
(`blender/salida/camaras/recortes-servicios-b.png`):

- **La cara** mide unos 95 px de ancho. La textura de 512² para todo el cuerpo
  no llega: la boca y los ojos son manchas.
- **La trama** de puntos se ve sobre todo, la piel incluida.
- **La luz horneada** deja una costura de píxeles negros en el borde del sillón
  y una cuña oscura donde la tela toca el piso.
- El piso aguanta mejor de lo previsto: se ve blando, no en bloques.

---

## Abierto

**No se integra hasta que el horneado lo aguante.** Con el atlas de luz de hoy
los planos cercanos muestran las costuras; hace falta el horneado por zonas y el
reempaque de la cabeza de la gente (frentes 8 y 11 del plan).

**La carga con el Inicio de (a).** El plano en líneas se calibró desde la vista
de hoy; (a) mira lo mismo desde más abajo y con 60°. Sin comparar contra la
captura de referencia.

**Fabricio v2 de cerca.** El sorteo decide quién cae en cada puesto; no se buscó
a propósito la captura con él en primer plano.

**Los dedos y la pose del sillón** (las manos sobre las piernas) se ven más.
Sin evaluar.

**El paralaje en el teléfono** sigue al dedo como antes; con 7 cm casi no se
nota. Sin probar en un teléfono de verdad.

**fps.** No se midió: una sola placa y Blender horneando. Los encuadres no
agregan nada que dibujar; `?medir` sí cuesta, y sólo corre con la perilla.

### Al integrar

- (a) pasa a `lugaresCuarto`, en `estudio.ts`, con su `fov` y su `parado`, y
  `MOVIMIENTO_CERCA` a ser el movimiento de siempre. Se van `?camaras=`, (b),
  (c) y el test "sin la perilla todo queda como estaba".

- `escena.md`: "El FOV va en 75 grados" pasa a ser por lugar; el párrafo del
  paralaje, a 7 cm y sólo de costado; "Las cámaras de Blender usan los 75° del
  sitio" deja de ser cierto.
- `scripts/armar-cuarto.py`: `VISTAS` y `FOV = 75` son los de hoy. O pasan a
  escribirse como (a), relativos a los puestos y con su FOV, o el informe deja
  de imprimir números para `estudio.ts`.
- `AGENTS.md`: sumar `?camaras=` y `?medir` a los parámetros de URL, y
  `encuadres.ts`, `MedirCamara.tsx` y `ver-camaras.mjs` a la estructura.
- `pendientes.md`: integrar (a), y que depende del horneado.
- `vision.md`: en "Los encuadres ya no están abiertos", que son los de (a) y
  cuándo se eligieron.
