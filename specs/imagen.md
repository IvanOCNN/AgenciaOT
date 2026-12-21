# La imagen: cómo se mide y qué perillas tiene la pasada final

Fabri pidió el 2026-12-11 llegar al nivel de basement. El relevamiento de ese
día midió que **no es resolución**: su búfer y el nuestro miden lo mismo. Lo
nuestro se ve granulado porque `Post.tsx` cuantiza todo el cuadro a 24 niveles
con una trama Bayer, y se ve chato porque el cuadro es mucho más claro y parejo
que el suyo.

Esta spec deja escrito cómo se mide eso, la línea de base y las perillas.

**Decidido el 2026-12-12: sin trama y con el tono `media`.** Fabri lo eligió
mirando las láminas de las tres vistas en cinco variantes. Reemplaza la trama
de puntos que Fabricio había decidido el 2026-10-13. Es la omisión del estudio;
`?trama=1&tono=no` devuelve la imagen de antes.

---

## Qué se mide y con qué

Tres scripts. Los tres van contra `pnpm run preview`, nunca contra `dev`.

```bash
pnpm build && pnpm preview --port 4181
URL=http://localhost:4181/ node scripts/ver-imagen.mjs --tira 10 --mascara
node scripts/ver-imagen.mjs --medir      # medidas.txt y medidas.json
node scripts/ver-imagen.mjs --laminas    # lamina-<vista> y recortes-<vista>
URL=http://localhost:4181/ node scripts/medir-peso.mjs
```

**`scripts/medir-imagen.mjs`** mide una captura, entera y por regiones
(`--region nombre=x,y,ancho,alto`):

| columna | qué es |
|---|---|
| media, med, p10, p90 | luma Rec. 709 sobre los valores de pantalla, de 0 a 255 |
| <25 %, >200 % | qué parte del cuadro es casi negra o casi blanca |
| ruido | desvío del residuo: la captura menos ella misma desenfocada (gaussiano, sigma 2 px) |
| ac1 … ac8 | autocorrelación del residuo a 1 … 8 píxeles, promedio de horizontal y vertical |
| pico2 | `ac2 − (ac1 + ac3) / 2`: cuánto sobresale el lag 2 de sus vecinos |

**La trama se lee en `pico2`, no en `ac2` solo.** Una trama de período 2 da una
autocorrelación que alterna de signo (−0,2 · +0,45 · −0,25 · +0,45): `pico2`
queda entre +0,5 y +0,9. Una textura sin trama da una curva que baja pareja
(0,4 · 0,15 · 0,05) y `pico2` queda en cero. `ac2` solo no alcanza: la veta de
la madera ya tiene 0,1 a 0,2 por su cuenta.

Además: `--movimiento` toma una tira de capturas seguidas y dice qué parte del
cuadro cambia de una a la otra (un canal se mueve más de 2/255), y `--comparar`
da la diferencia entre dos capturas; con `--quietos tira…` compara sólo donde
esa tira no cambia nunca.

**El vidrio no se separa por color.** Es malva (r ≥ b > g) y el techo también:
una máscara por tono agarra el techo y pierde la ciudad. Lo dice la escena:
`?mascara` la pinta por clases —vidrio en rojo, pantallas en verde, gente en
azul, con lo que lleva en la mano— y `medir-imagen.mjs --mascara m.png --sin
vidrio,pantallas,gente` saca lo que se pida. `--margen 10` ensancha la máscara:
la gente no posa igual en dos cargas. Para una captura ajena, `--excluir
x,y,ancho,alto`.

**`scripts/ver-imagen.mjs`** saca las tres vistas en cada variante, la tira, la
máscara y el plano de la carga, y arma las láminas. Las regiones de piso y pared
donde se mide la trama están en su tabla `MEDIDAS`; si se mueve una cámara, se
mueven ahí.

**`scripts/medir-peso.mjs`** suma los bytes que cruzan la red en una carga en
frío, sin caché, hasta 20 s después de abrir.

Lo que no mide ninguno: fps y memoria de placa. Eso es `medir-fps.mjs` y
`medir-vram.mjs`, con la placa libre.

---

## La línea de base

Medida el 2026-12-12 sobre `fabri` (6232445), 1600 × 900, dpr 1: **el look de
antes**, con trama y sin tono. En las tablas de más abajo, "antes" es esto.

### Luma

| vista | | media | mediana | p10 | p90 | <25 | >200 | ruido |
|---|---|---|---|---|---|---|---|---|
| inicio | cuadro entero | 47,1 | 42 | 18 | 80 | 18,9% | 0,4% | 7,87 |
| inicio | sin vidrio | 42,5 | 40 | 17 | 69 | 21,4% | 0,3% | 7,66 |
| servicios | cuadro entero | 61,0 | 61 | 27 | 88 | 8,0% | 0,2% | 8,03 |
| servicios | sin vidrio | 55,2 | 52 | 24 | 86 | 10,9% | 0,0% | 7,86 |
| equipo | cuadro entero | 55,9 | 49 | 19 | 91 | 13,0% | 1,2% | 8,86 |
| equipo | sin vidrio | 51,8 | 45 | 18 | 84 | 14,8% | 1,1% | 8,75 |

El vidrio ocupa el 10,7% del cuadro en inicio, el 29,5% en servicios y el 11,8%
en equipo, y es más claro que el resto: sacarlo baja la media entre 4 y 6
puntos. Las pantallas son el 0,2%, 0,03% y 1,0%; la gente, el 1,3%, 0,7% y 0,3%.

Las capturas del 2026-12-01 (`blender/salida/lugar-*.png`) dan lo mismo: media
47,4 · 60,9 · 56,2.

La referencia, con el mismo script y el cuadro entero:

| captura | media | mediana | p10 | p90 | <25 |
|---|---|---|---|---|---|
| `1-living.webp` (basement) | 16,8 | 9 | 1 | 42 | 82,6% |
| `2-cafetera-frente.png` | 14,7 | 0 | 0 | 31 | 89,7% |
| `3-cafetera-perfil.png` | 10,7 | 0 | 0 | 49 | 86,2% |
| `4-cubo.png` | 10,5 | 0 | 0 | 41 | 88,0% |

En `1-living.webp` el residuo tiene `ac4` +0,29 y `ac2` −0,13: su tramado es de
período 4 y está en vidrios y conos, no en lo opaco. Es WebP con pérdida, así
que su ruido fino no se compara con el nuestro.

### Trama

| vista | región | pico2 | ac1 | ac2 | ac4 | ruido |
|---|---|---|---|---|---|---|
| inicio | piso | +0,54 | −0,14 | +0,35 | +0,30 | 4,03 |
| inicio | pared | +0,52 | −0,04 | +0,42 | +0,38 | 4,28 |
| servicios | piso | +0,69 | −0,23 | +0,44 | +0,43 | 4,14 |
| servicios | pared | +0,87 | −0,37 | +0,49 | +0,52 | 3,97 |
| equipo | piso | +0,81 | −0,33 | +0,46 | +0,47 | 4,08 |
| equipo | pared | +0,69 | −0,21 | +0,45 | +0,43 | 4,16 |

Con el residuo contra un desenfoque de sigma 4 da +0,49 en piso y +0,57 en
pared de servicios: coincide con el +0,52 a +0,63 del relevamiento.

### Movimiento

Diez capturas seguidas por vista. Qué parte del cuadro cambia:

| vista | de un cuadro al otro | alguna vez en la tira | sin vidrio | sin vidrio, pantallas ni gente |
|---|---|---|---|---|
| inicio | 2,95% | 7,85% | 0,89% | 0,11% |
| servicios | 5,43% | 15,36% | 0,49% | 0,00% |
| equipo | 2,65% | 7,20% | 0,48% | 0,00% |

**Hoy se mueven la lluvia, las pantallas y la gente, y nada más.** El 0,11% de
inicio está pegado al puesto gamer. Las capturas de Playwright no salen a
intervalo fijo: sirve para comparar una tira con otra, no como velocidad.

### Peso de descarga en frío

**11,29 MB en 35 pedidos.** Modelos 8,83 (`cuarto.glb` solo, 6,37), código 1,26,
imágenes 1,11, fuentes 0,07. El tope de `rendimiento.md` es 20 MB. Son los
bytes que manda `vite preview`; en producción el código viaja con brotli y pesa
algo menos.

---

## El look y sus perillas

Viven en `src/scene/tono.ts` y las aplica `Post.tsx`, todas por `#ifdef`, en la
misma pasada: ni una llamada ni un búfer de más.

```
(nada)        sin trama y con tono media: lo que ve la gente
?trama=1      la trama Bayer de antes; ?trama=0 la saca donde viene prendida
?tono=no      sin tono; también suave, media y fuerte
?sinfxaa      sin el antialias, para comparar
?mascara      la escena por clases, para medir (no es un look)
```

Sobre un tono, para probar un ajuste sin recompilar: `&exposicion=1.8`,
`&gamma=1.1`, `&vineta=0.3` (acotados a 0–8, 0,2–4 y 0–1).

*Desde el 2026-12-17 todo esto es `?sinps1`: la omisión es el look PS1, más
abajo.* **El look nuevo es del estudio, que es donde se calibró.** La cabaña (`?cabana`, retirada el 2026-12-15)
y el look PS1 (entonces `?ps1`, que vive de su trama de 4×4) quedaban como
estaban, salvo que la URL pidiera otra cosa: medido, PS1 daba luma media 47,0
contra 46,9 de antes. `?sinpost` saca la pasada entera: queda el ACES de three a exposición 1,
más oscuro que `media`, sin trama ni FXAA. El tono ya
trae ACES: `?aces` sólo hace algo donde no hay tono (`?tono=no`, la cabaña, PS1).

**Sin perillas es exactamente la variante que se eligió.** La captura de la
omisión contra la de `?trama=0&tono=media` que se usó en las láminas, donde nada
anima: cero píxeles distintos en servicios y equipo; en inicio, el 0,1% difiere
en 1 o 2 de 255, junto al puesto gamer.

**`?trama=1&tono=no` es la imagen de antes, comprobado de dos maneras.** El
shader, resueltos los `#ifdef`, difiere del anterior en cuatro uniforms sin
usar y una variable temporal, con y sin `ACES` y `PS1`. Y su captura contra la
del build anterior, donde nada anima (sin vidrio, pantallas ni gente, con 10 px
de margen): en servicios y en equipo, **cero píxeles distintos** sobre el 62% y el
82% del cuadro; en inicio, una docena sobre 1,17 millones, que en la corrida en
que se ubicaron estaban junto al puesto gamer.

**Actualización del plano.** El trazo y las ondas se componen sobre el estudio
ya procesado. Cada celda que se retira deja ver el tono, la trama y el halo
definitivos, incluso durante la primera mitad del barrido.

**Medición anterior.** El tono y el sin-trama entraban con el color:
hasta la mitad del barrido no se aplica nada y de ahí al final entran de a poco
(`mezclaDeTono`). O sea que el plano sigue llevando la trama de siempre. Con
`?entrada=0` y `?entrada=0.5`, antes, la omisión y `?tono=fuerte` miden igual: luma media 29,4 y 30,2, p90 98 y 74, ruido 26,5 y
19,5. Los cuadraditos derivan con el tiempo, así que dos capturas del plano
nunca son idénticas píxel a píxel: se comparan las medidas.

### Sin trama

| vista | región | pico2 | ac1 | ac2 | ruido |
|---|---|---|---|---|---|
| inicio | piso | −0,07 | +0,39 | +0,12 | 2,48 |
| inicio | pared | −0,08 | +0,52 | +0,26 | 2,95 |
| servicios | piso | −0,04 | +0,32 | +0,19 | 2,45 |
| servicios | pared | −0,05 | +0,20 | +0,06 | 1,90 |
| equipo | piso | −0,06 | +0,25 | +0,05 | 2,29 |
| equipo | pared | −0,04 | +0,37 | +0,18 | 2,39 |

La firma de la trama desaparece en las seis regiones (`pico2` de +0,5…+0,9 a
−0,04…−0,08) y el ruido fino baja de 4,1 a 2,4. El criterio que se había
escrito, **`ac2` menor que 0,1, se cumple en dos de seis**: en las otras queda
entre 0,12 y 0,26, y es la textura —la curva baja pareja desde `ac1`—, no un
patrón. La luma no se mueve.

El ruido es blanco, fijo por píxel y triangular, de un paso de los 255: no
titila y no modula con la luz. La trama se fue de **todo** el
cuadro, vidrio incluido: `Post` no sabe qué píxel es vidrio. Devolverla sólo al
vidrio, a los conos y al neón es del frente de luz, y va en el material de cada
uno.

### El tono

| | exposición | gamma | viñeta |
|---|---|---|---|
| suave | 1,8 | 1,0 | 0,15 |
| media | 1,8 | 1,1 | 0,30 |
| fuerte | 1,8 | 1,25 | 0,45 |

**Calibrados sobre nuestras capturas.** El atlas guarda la luz dividida por 4 y
la escena vive en el tercio oscuro del rango: ACES a exposición 1 le hunde la
mediana de 40 a 22. La exposición 1,8 es la que deja la mediana de `suave` donde
estaba; después la gamma baja los medios y sostiene las luces. La viñeta
apaga las esquinas hasta ese tanto y no toca el centro.

Sin trama y sin contar el vidrio (`media` es la omisión):

| vista | variante | media | mediana | p10 | p90 | <25 |
|---|---|---|---|---|---|---|
| inicio | antes | 42,5 | 40 | 17 | 69 | 21,4% |
| inicio | suave | 42,5 | 35 | 9 | 81 | 34,7% |
| inicio | media | 34,3 | 26 | 8 | 68 | 48,0% |
| inicio | fuerte | 25,2 | 16 | 6 | 51 | 67,5% |
| servicios | antes | 55,2 | 52 | 24 | 86 | 10,9% |
| servicios | suave | 62,3 | 57 | 15 | 114 | 18,8% |
| servicios | media | 51,2 | 43 | 11 | 99 | 28,1% |
| servicios | fuerte | 39,5 | 29 | 8 | 81 | 42,9% |
| equipo | antes | 51,8 | 45 | 18 | 84 | 14,8% |
| equipo | suave | 55,8 | 42 | 10 | 110 | 23,7% |
| equipo | media | 46,4 | 31 | 8 | 95 | 38,9% |
| equipo | fuerte | 36,5 | 20 | 7 | 77 | 57,5% |

`fuerte` es lo más cerca de la referencia que se llega **sólo con tono**:
mediana 16 a 29 contra 9, y 43 a 68% de casi negros contra 83%. El resto no es
de la pasada final: es de la luz horneada.

---

## Vuelto a medir con el estudio rehorneado

El 2026-12-12 `fabri` avanzó a a9e7462 (poses nuevas y `cuarto.glb` rehorneado)
y se repitieron las capturas: **no cambia nada de lo anterior**. Sin vidrio,
cuadro entero:

| vista | variante | media | mediana | p10 | p90 | <25 |
|---|---|---|---|---|---|---|
| inicio | antes | 42,3 | 40 | 17 | 69 | 21,7% |
| inicio | media (la omisión) | 34,3 | 25 | 8 | 68 | 48,4% |
| servicios | antes | 55,1 | 52 | 24 | 86 | 10,7% |
| servicios | media (la omisión) | 51,0 | 43 | 11 | 99 | 28,3% |
| equipo | antes | 51,9 | 45 | 18 | 84 | 15,1% |
| equipo | media (la omisión) | 46,6 | 31 | 8 | 96 | 39,1% |

El pico de trama en piso y pared pasa de +0,47…+0,86 a −0,03…−0,10, y el ruido
fino de 4,1 a 2,5. Sin perillas sigue siendo la variante elegida: cero píxeles
distintos en servicios; en inicio y equipo, menos del 0,004% por encima de
2/255. El peso en frío queda en 11,28 MB en 35 pedidos.

Las capturas y las láminas de esta pasada: `blender/salida/imagen/a9e7462/`.

## Con la luz en charcos (2026-12-14)

El horneado bajó el relleno al 5% y se sumaron conos, halo y la ciudad al 60%
(ver [`escena.md`](escena.md#la-luz-se-junta-en-charcos)). **El tono queda en
`media`**: Fabri eligió mirando las láminas con ese tono, y no se volvió a
tocar. Sin vidrio, cuadro entero:

| vista | variante | media | mediana | p10 | p90 | <25 |
|---|---|---|---|---|---|---|
| inicio | antes | 35,3 | 26 | 8 | 69 | 47,3% |
| inicio | ahora | 30,1 | 20 | 7 | 57 | 58,5% |
| inicio | ahora, sin halo ni conos | 29,2 | 20 | 7 | 55 | 59,4% |
| servicios | antes | 51,9 | 43 | 11 | 101 | 27,4% |
| servicios | ahora | 36,6 | 23 | 8 | 86 | 53,2% |
| servicios | ahora, sin halo ni conos | 35,9 | 23 | 8 | 81 | 53,7% |
| equipo | antes | 46,6 | 31 | 8 | 98 | 39,9% |
| equipo | ahora | 42,8 | 26 | 7 | 103 | 48,2% |
| equipo | ahora, sin halo ni conos | 40,2 | 25 | 7 | 90 | 49,8% |

La mediana baja de 26–43 a 20–26 y el p90 casi no se mueve: lo que se apagó es
el relleno, no las lámparas. basement sigue más abajo (9 y 83%). El halo sólo
toca lo que brilla: sube el p90 de *equipo* de 90 a 103 y deja la mediana.

**El halo y el tono que conserva el color** viven en `Post.tsx` y se apagan con
`?bloom=no`; las perillas de la luz están en `src/scene/luz.ts`.

**El plano de la carga no cambió.** El mismo build, con el horneado nuevo y con
el anterior (copiado como `cuarto-z.glb` y abierto con `?horneado=z`), en
`ver-entrada.mjs` a los 4 s: con `?entrada=0` luma media 23,6 contra 23,8,
p90 77 contra 78 y ruido 27,8 en los dos; con `?entrada=0.5`, 25,4 contra 27,4
y p90 62 contra 68, que es la mitad del cuarto que ya entró con la luz nueva.
En esa versión los conos se dibujaban al final y el halo entraba con `mezclaDeTono`, que
a mitad del barrido vale cero. Los números de la entrada más arriba se sacaron
de otra forma y no se comparan con estos.

## El look PS1 (2026-12-17)

*Decidido por Fabri el 2026-12-17*: el estudio 3D con temática PlayStation y
una luz que acompañe (la landing HTML queda como estaba). **Es la omisión**; `?sinps1` devuelve la imagen de
arriba, comprobado: sus medidas son las mismas cifras que el build anterior sin
perillas. Qué hace cada pieza y por qué: [`escena.md`](escena.md#el-look-es-ps1).

```
(nada)            PS1 con R11G11B10 a 16:9, 768 líneas en 768, 900 y 1080, 720 en 1440. 15 bits con media trama, luz en bandas
?sinps1           el look de basement: tono media, sin trama, FXAA
?ps1=360          otro alto objetivo del búfer; ?ps1=0 lo apaga
?entero=no        el búfer al alto pedido, con el píxel desparejo
?tramaps1=1       la trama de 15 bits entera; viene a 0,5
?mip=-0.5         el mipmap de las texturas del estudio, menos el piso; 0, como antes
?bandas=5         escalones de la luz por unidad; 0 la deja continua
?satluz=1.6       cuánto tiñen las lámparas
?sombra=no        sin el azul en lo oscuro
?niebla=6,26      la niebla, en metros; ?niebla=no
?afin=0.4         la textura afín, apagada por omisión
&exposicion=1.3 &contraste=1.15 &saturacion=1.3   el grado
```

### La luz PS1

El horneado es suave y realista; la consola, no. Sin re-hornear, el shader del
estudio (`inyectarLuzPs1`) cambia la luz que lee del atlas, no el color de la
superficie:

- **El matiz de la luz se satura ×1,6**, así cada lámpara tiñe lo que alumbra:
  el living queda naranja bajo su lámpara y el puesto gamer, rojo.
- **El brillo cae en cinco escalones por unidad**, contados en raíz cuadrada para
  que haya más escalones abajo, donde vive la noche. **Cada escalón tiene un
  tramo suave** del 36% en el medio: con el corte seco, el ruido del horneado
  cruzaba los bordes y el techo se llenaba de manchas azules y marrones. Se
  probó primero así y se veía roto.
- **Lo oscuro se corre al azul**, hasta un 60% en el escalón más bajo: la
  sombra pintada de las referencias.
- **El escalón de abajo tiene piso**: el brillo nunca baja del 75% del que
  trae el horneado, contado en raíz (`PISO_BANDA`): en luz, el 56%. Sin piso, todo lo de menos de medio escalón
  valía 0, y en el sitio publicado las computadoras de la mesa vistas de
  espaldas, el anafe y el bajo mesada se veían como manchas de negro muerto
  (2026-12-18). Arriba no cambia nada: ahí el escalón ya da más.

Después, en `Post`, el grado: exposición 1,3, un hombro sobre el canal más alto
que deja a las lámparas pasarse sin lavarse a blanco, saturación 1,3 y
contraste 1,15 sobre 0,3 —recto arriba de 0,3 y, abajo, una curva que llega a 0
en 0: recto, lo de menos de 0,04 se cortaba a negro—. Sin ACES, que lleva lo saturado al blanco. El halo se
calcula al tamaño del búfer chico y se lee al centro del píxel gordo: brilla en
bloques, como el resto.

### Medido

Luma con `ver-imagen.mjs --medir`, 1600 × 900 (búfer de 300), contra la
omisión de antes:

| vista | mediana antes | mediana PS1 | <25 antes | <25 PS1 |
|---|---|---|---|---|
| inicio | 21 | 34 | 54,8% | 28,6% |
| servicios | 33 | 42 | 40,5% | 22,5% |
| equipo | 28 | 39 | 44,8% | 26,8% |

**PS1 es más claro que el tono `media`**, y a propósito: con bandas y contraste,
la escena hundida de antes se volvía un negro con manchas. Queda cerca del PS1
viejo sin luz nueva (`?ps1=288` de antes: 36, 46 y 42). La trama se ve en las
autocorrelaciones: `ac4` negativo y `ac6` positivo en piso y pared, el período
de 4 de la Bayer, que sin PS1 no está.

**Rendimiento**, build de producción, GTX 1050 Ti, 1600 × 900, con dos Blender
de otras sesiones abiertos: **60,1 fps** con PS1, sin PS1 y con `?afin=1`; 28
llamadas, 173.541 triángulos, 1,3 ms de render. Ninguna pieza se puede medir por
separado a 60 fps: con PS1 se dibujan seis veces menos píxeles y no hay FXAA.

**Memoria de placa** (`medir-vram.mjs`): **19,4 MB** con PS1 (17,0 de texturas y
2,4 de búferes) contra 30,7 de antes y de `?sinps1`. El búfer de la escena y el
halo pasan de 1600 × 900 a 533 × 300.

### Más nítido: 540 (2026-12-17, a la tarde)

Fabri lo vio publicado a 360 y lo pidió más nítido. Con 540 y media trama, a
1600 × 900 (búfer de 450) y con las cámaras nuevas de `camaras.md`, mediana de
luma 34 / 56 / 65 contra 23 / 50 / 57 de `?sinps1`. Con Blender cerrado: **60
fps**, 29 llamadas, 142.415 triángulos, 1 ms de render; **17,3 MB** de placa
(11,8 de texturas y 5,5 de búferes) contra 25,6 de `?sinps1`.

### Los pósters de lejos (2026-12-20)

Fabri pidió leer mejor de lejos los cuadros, los pósters y cada sector. Seis
candidatos en los seis lugares a 1920 × 1080: el mipmap medio nivel y un nivel
más fino (`?mip=-0.5`, `?mip=-1`), el primero con un cuarto de trama, el
primero con mezcla entre mipmaps, y el búfer a 720 sin entero (×1,5). Quedó
`?mip=-0.5`: el póster amarillo de *pool*, el de *servicios* y el papel de la
mesa de *equipo* pasan de mancha a renglones; a -1 se rompe la letra chica del
cartel de la cocina. El cuarto de trama no se distingue de la media, y el ×1,5
mejora menos con el píxel desparejo. Un revisor en frío lo aprobó: en la cocina
y en *equipo* la junta del ladrillo queda más fina, sin moiré en las capturas
quietas. `ALTO_PS1` pasó a 720, que sólo cambia 1440 (de 480 a 720). Con
Blender abierto (de otra sesión): **60 fps**, 32 llamadas, 1 ms de render; la
placa en **19,4 MB** de 32, igual que antes.

### Resolución y costo del cuadro PS1

~~Dividir siempre por un entero~~ dejaba sólo 800 × 450 en 1600 × 900
y 960 × 540 en 1920 × 1080. En ambos casos ahora se dibuja la geometría
a 1365 × 768. La escala automática parte del límite de 768 líneas, el
área de 1366 × 768 y el tamaño CSS, sin multiplicar por el DPR. Si el
divisor entero conserva al menos el 90% del detalle por eje, se prefiere
el píxel parejo (1280 × 720 en 2560 × 1440). En los demás casos algunas
filas y columnas se repiten al ampliar. El color, la trama y el halo
comparten el centro de cada píxel de escena. Con `?ps1=540` se pueden
comparar los tamaños anteriores en 900 y 1080.

Presupuesto por contexto, en unidades de 1.048.576 bytes como en
`medir-vram.mjs`. Se reservan 21 MB para texturas. El último recorrido
de notebook midió 15,4 MB ([rendimiento](rendimiento.md)), y se deja
margen para los cuatro pedidos pesados de [inspección](inspeccion.md).
La cuenta de los búferes incluye color, profundidad de 4 bytes y dos
halos. Si el total a tamaño completo supera 8 MB, cada halo usa la mitad
de cada eje redondeada al entero más cercano. En media flotante se reduce el área
objetivo al 10/16 porque cada píxel con halo reducido pasa de 10 a 16
bytes en promedio.

| 1600 × 900 y 1920 × 1080 | escena | cada halo | búferes calculados |
|---|---|---|---|
| R11G11B10 | 1365 × 768 | 683 × 384 | 10,00 MB |
| RGBA16F | 1080 × 607 | 540 × 304 | 10,01 MB |

Son cuentas de `ps1.test.ts` con las dimensiones de `buferPs1`. Los
límites automáticos se aplican sin un alto explícito en la URL. Como
antes, `?ps1=` con un número permite excederlos para comparar.
Con R11G11B10 la escena procesa 2,91 veces los píxeles de antes a 900
y 2,02 veces a 1080. La pasada final sigue al tamaño del canvas. **Sin
medir en navegador** tras este cambio quedan VRAM total, FPS, legibilidad
de pósters y movimiento de las caras. Para comparar, usar la misma pose
con `?clip=12.6` y alternar `&muertos`, en particular ojos y anteojos.

### La grilla y las texturas en movimiento

En la ficha el modelo detallado mantiene los vértices sin redondear.
Así dos superficies a décimas de milímetro, como las pegatinas del Rubik,
mantienen su profundidad al girar. Se conservan el búfer de consola, la
trama y los 15 bits. También se evita redondear las mallas con esqueleto
(`USE_SKINNING`). Así las caras y los dedos animados conservan la posición
proyectada. En los objetos rígidos se aplica un cuarto de la corrección
al punto de grilla más cercano, hasta 1/8 de píxel por eje. Se busca evitar
que se crucen superficies próximas o desaparezcan triángulos finos.

En una notebook de 1366 × 768 con R11G11B10 se mantienen los 1366 × 768.
Al reducir el halo se promedian las cuatro muestras después del umbral para que
un LED chico siga iluminando. Así se reserva memoria para la geometría
y las texturas de inspección sin sumar pasadas.

La grilla de los vértices sigue el ancho y el alto enteros del búfer de
`Post`, también al girar el teléfono o cambiar el tamaño de la ventana.
Antes se fijaba al cargar la página y podía quedarse en 540 al pasar a 450.
El shader recibe las dos medidas por un uniform compartido y redondea desde
el borde del búfer, incluso con dimensiones impares. Con `?sinpost` usa los
píxeles del canvas y con cámara ortográfica no ajusta los vértices.

Al alejarse, `texturaPs1` usa filtrado trilineal para evitar que un solo
téxel oscuro aparezca y desaparezca en la ropa o la piel. Puede leer
cuatro téxeles en cada uno de dos niveles donde antes leía uno por nivel.
Se conservan los sesgos del piso y del resto, el téxel más cercano al
ampliar y la cadena original de mipmaps. Sin mipmaps se mantiene el
téxel más cercano también al reducir. No agrega pasadas ni búferes.

### Los píxeles muertos (2026-12-18)

Fabri vio puntos negros sueltos en el estudio y en la gente. **No son NaN ni un
cero del shader**: tienen el color de lo que queda detrás, madera oscura o el
azul que la luz PS1 le pone a lo oscuro. Salen de dos lados, y los dos están
igual con `?sinps1`, `?ps1=0` y `?bandas=0`:

- **Grietas de un píxel entre piezas que se tocan.** La más visible es la cruz
  donde se juntan las cuatro mesas de la isla, que desde *equipo* es una fila
  de puntos en diagonal. Es geometría del cuarto: entre dos tapas que apoyan
  borde con borde se ve lo de abajo. Desde el 2026-12-19 las cuatro mesas
  llevan una sola tapa (`mesa_tapa_1`, en `oficina()`): esa cruz ya no existe.
- **Rayas oscuras de textura leídas sin filtro** (las juntas de los tablones,
  algunas gotas del vidrio): de lejos cada píxel agarra un téxel y la raya sale
  salteada.

En la versión medida el 2026-12-18, con PS1, un píxel del búfer más oscuro que `PUNTO_SUELTO`
(0,2, en luz lineal) veces **cada uno de sus ocho vecinos** toma el color del más
oscuro de ellos. Con un solo vecino oscuro queda: un ojo de dos píxeles, la punta
de una línea, el marco de unos anteojos, el texto de las pantallas, la veta de
la madera y los parantes no cambian. Son ocho lecturas más por píxel del búfer
chico. `?muertos` lo apaga, para comparar.

La primera versión, del mismo día, borraba de más: bastaba con ser 0,4 veces
más oscuro que siete de los ocho. Simulada sobre capturas de cerca de los cuatro
(`ver-cerca.mjs`, tomas `*-gente` con `--semilla 7`), se comía tres píxeles
del marco de los anteojos de quien está en el sillón; y con los ocho vecinos pero
todavía en 0,4 se iba la pupila de quien está en la isla, que es un píxel solo y
está en 0,3 de la piel. Los muertos de verdad quedan casi todos debajo de 0,2.
Con la regla de 0,2 las cuatro caras salían igual con y sin `?muertos`.

Se miden con `scripts/medir-muertos.mjs`, que cuenta los puntos casi negros de
no más de 6 píxeles de pantalla —un píxel del búfer son 4—, con el vecindario
claro, y con `--marcar` los pinta de rojo. En los seis lugares, a 1600 × 900,
con `ver-lugares.mjs` y `QUERY=?muertos` para el antes:

| lugar | antes | después |
|---|---|---|
| inicio | 9 | 0 |
| servicios | 7 | 0 |
| equipo | 33 | 0 |
| gamer | 19 | 1 |
| pool | 115 | 1 |
| cocina | 12 | 0 |

Un par de píxeles muertos juntos no lo saca el filtro ni lo cuenta la medida: es
el precio de no tocar los ojos. El antes cambia de una corrida a otra porque la
gente se reparte distinto en cada carga. Medido con Blender abierto: **60 fps**,
1,2 ms de render, 38 llamadas, y la placa en 19,0 MB de 32.

#### Los que el filtro no ve (2026-12-20)

Fabri volvió a ver muchos. La medida de arriba cuenta solo puntos casi negros,
de luma menor que 24, y de un solo píxel del búfer, que es lo mismo que saca
`Post`: con ella, `main` daba de 0 a 5 por lugar. Los que se veían eran otros:
puntos de uno o dos píxeles del búfer, la mitad o menos de oscuros que todo
lo de alrededor, a cualquier luma. Contados así, en los seis lugares y en dos
momentos de cada uno, separando con `?mascara` la gente, el vidrio y el resto:

| lugar | vidrio antes → después | resto (sueltos + pares) | gente |
|---|---|---|---|
| inicio | 21–26 → 1–3 | 48 → 49 | 4–8 |
| servicios | 165–149 → 29–21 | 53 → 37 | 5–7 |
| equipo | 71–73 → 0–1 | 169 → 156 | 0–2 |
| gamer | 51–57 → 1–4 | 52 → 66 | 4–8 |
| pool | 0 → 0 | 69 → 47 | 0–1 |
| cocina | 51–63 → 4 | 59 → 48 | 8–9 |

- **Las gotas del vidrio, la mayoría.** Una gota limpia el empañado y deja ver
  la ciudad nítida, más oscura que el velo. Se apagaban recién cuando medían
  menos de un píxel, y en el medio quedaban de uno o dos. Ahora cada gota se
  apaga según su radio en pantalla: a los 2,5 píxeles empieza a apagarse y a 1
  ya no se ve (`aLaVista`, en `lluvia.ts`). De cerca siguen las gotas grandes y
  las estelas.
- **Las juntas del piso.** Son una raya de un téxel. Con el téxel más cercano y
  el mipmap redondeado caían más finas que un píxel y salían en guiones. El piso
  elige el mip medio nivel más grueso (`SESGO_MIP`, en `luzPorZonas.ts`;
  `?sesgo=` lo prueba). Solo el piso: a los pósters les borraba el dibujo. De
  cerca las juntas quedan tenues.
- **El resto es detalle de verdad**: el texto de las pantallas, las teclas, los
  frascos de la cocina, el canto de un monitor de espaldas.
- **El cuadro de al lado de la biblioteca**, el peor caso desde *pool*, se veía casi negro.
  Su tela estaba a 1 mm del frente de una caja de hierro maciza: con PS1, a 10 m,
  el hierro le ganaba el z-buffer en manchas. Primero pasó a una moldura con la
  tela hundida 1,4 cm, como los pósters; el mismo día Fabri lo cambió por la tapa
  de Soda Stereo, en el paño de al lado, que el pilar no tapa (ver `escena.md`).
- **La gente no tiene muertos**: lo que cuenta son ojos, la carita de una remera
  y el hueco entre dedos, igual antes y después.

Medido con Blender cerrado: **60 fps**, 0,8 ms de render, 32 llamadas, 19,4 MB de placa.

#### Filtro con la grilla nueva

`Post` lee el centro y los vecinos con `texelFetch` en posiciones enteras
del búfer, repitiendo el borde. Si el centro tiene hasta 0,20 veces la
luma lineal del vecino más oscuro, toma su color. Entre 0,20 y 0,25 la
corrección se desvanece con `smoothstep` para evitar un salto en movimiento.
Si algún vecino deja la relación en 0,25 o más se descarta el relleno total.
Para los píxeles muy oscuros (luma lineal inferior a 0,025) se leen además
las 16 posiciones del perímetro de 5 × 5. Cuando más de la mitad son
suficientemente claras, el centro recibe hasta el 28 % del tono de fondo.
Se limita la contribución de neones y ventanas. Esto atenúa pares y
huecos de un trazo discontinuo sin borrar líneas enteras.
`?muertos` sigue desactivando el filtro. El control reproducible es
`node scripts/con-preview.mjs dist -- node scripts/ver-puntos.mjs <carpeta> 1600 900`.
Mide dos cuadros por lugar con el detector histórico. Los candidatos
también incluyen detalles oscuros intencionales como biseles y letras.

En la prueba del 21 de diciembre, doce capturas de 1600 × 900 dieron
6 candidatos frente a 276 en la partida de referencia. Se encontraron
en Cocina, Gamer e Inicio. A 1366 × 768 se contaron 6 en doce capturas.
El instante de la animación, el paralaje y la mirada de la cámara cambian
la muestra. El recuento no exige borrar pequeños rasgos del dibujo.

### Lo que no convence

- **Los parantes de los ventanales se cortan en guiones**: son más finos que un
  píxel de 300. La sesión de texturas los engrosa en `obra.py`.
- **La gente se lee más clara que el estudio**, sobre todo las remeras blancas:
  su luz la decide `CharacterModel.tsx`, que no se tocó.
- La niebla casi no se nota en el estudio, que mide menos de 26 m.

## Lo que queda

1. **La trama en vidrio y neón.** Los conos ya son un punteado; el resto sigue
   sin trama.
2. La trama ya no se retira: es parte del look PS1, que es la omisión.

## Lo que cuesta

Medido el 2026-12-12 con el look nuevo y los muebles propios, en la GTX 1050 Ti
a 1600 × 900 y con la placa libre: **60,1 fps**, 1 ms de render, 25 llamadas,
263.576 triángulos y 15,5 MB de texturas, sin render targets nuevos. Lo mismo
que sin tono: el `pow` y la curva de ACES no se notan.

El 2026-12-14, con conos y halo: **60,2 fps**, 0,6 ms de render, 26 llamadas y
263.864 triángulos. El halo suma dos render targets de media resolución, 5,5 MB
a 1600×900; ver [`rendimiento.md`](rendimiento.md#la-luz-en-charcos-con-conos-y-halo-2026-12-14).

## Lo que no se probó

- Un teléfono real y una pantalla de 10 bits.
- El tono y el sin-trama pedidos a mano sobre PS1 y `?cabana` se abrieron una
  vez: compilan y dibujan sin errores en consola. No se miraron con cuidado.
