# Personajes

De una foto real a un personaje animado en la web. Todo el recorrido está
verificado: se hizo entero para Fabricio y funcionó.

> **Estado hoy (2026-12-20).** Los cuatro que se ven son PS1, hechos a mano en
> Blender sobre MPFB: `public/models/<nombre>-ps1/` (`<nombre>-idle.glb`,
> `-textura.ktx2` y `-textura.webp`). Ver [El estilo PS1](#el-estilo-ps1-los-cuatro-rehechos-a-mano)
> y [Los cuatro sobre MPFB](#los-cuatro-sobre-mpfb). Los de antes —`ivan-v3/`,
> `joaquin-v3/`, `nilo-v3/` y `fabricio-v2/`—, los clips de Mixamo y los PS1
> anteriores a MPFB **se sacaron el 2026-12-26 del repo y de su historial**:
> [Mixamo no deja repartir los archivos](#mixamo-se-usa-no-se-reparte). Lo que
> más abajo los nombra es historia: `?gente=v3` y `--v3` ya no existen.
> El recorrido de abajo, de las fotos a Rodin y Mixamo, es la historia de
> cómo se llegó; ya no es el camino.

**Ninguno de los pasos pide saber modelado 3D.** Son tres páginas web y copiar
archivos a una carpeta.

---

## Qué queremos

Que los cuatro se reconozcan. Que tengan dedos que se muevan, porque las poses
son todas de manos: teclear, sostener una taza, mirar el teléfono. Y que pesen
poco.

---

## Decidido

### Las fotos van directo a Rodin

**No pasar la foto por Gemini para que "genere" a la persona.** Gemini no copia
una cara: genera a alguien inspirado en ella. Para cuando llega a Rodin ya es
otra persona, y el modelo sale con cara genérica.

Gemini sirve para *reproducir* la misma cara en cuatro vistas consistentes, no
para crearla.

> **Esta regla se rompió y se pagó.** Los tres modelos v3 salieron de láminas
> generadas con IA, y el 2026-09-21 se midió el daño: a Fabricio le cambió la
> cara entera, a los tres les bajó la saturación de la piel y a todos les dejó
> la cuarta parte de los píxeles de cara que ya tenía la foto. Está medido en
> [La cara se pierde en la lámina, no en Rodin](#la-cara-se-pierde-en-la-lámina-no-en-rodin).
> La lámina sigue haciendo falta para el fondo, la pose y las manos — pero la
> cara tiene que salir de la foto.

### La sesión de fotos

Cinco tomas por persona:

- Frente, perfil, tres cuartos y espalda, **de cuerpo entero**
- **Un primer plano de la cara**, de frente

Condiciones:

- **Pose T**: brazos estirados a los costados, a la altura de los hombros, con
  las palmas hacia abajo, y piernas apenas abiertas. *Pedido de la modeladora el
  2026-11-11*: Mixamo riggea mejor en T y respeta la malla de los dedos. Antes
  esta spec pedía pose A, y los v2 salieron así.
- **Manos abiertas, con los dedos estirados y aire entre dedo y dedo.** Es la
  condición que falló en los cuatro y la que más caro sale.
- Cuerpo entero con los pies, sin recortes.
- Fondo liso y claro.
- Luz pareja, sin sombras marcadas. Nunca sol directo ni contraluz: la sombra
  queda pintada en la textura y no se saca más.
- Cámara a la altura del pecho, a dos o tres metros. De cerca el celular deforma
  la cara.
- La ropa que quieran tener puesta en el modelo, porque queda cocinada.
- **Anteojos: no van.** Decidido por Fabricio el 2026-09-21. Vale para los
  cuatro y para **todas** las tomas, la de cara incluida: una foto con anteojos
  y otra sin ellos son dos frentes que no coinciden, y Rodin tiene que inventar
  cuál gana.
- **El primer plano va a la altura de los ojos**, no desde abajo. Es la toma que
  le da identidad al modelo —ver
  [La cara se pierde en la lámina](#la-cara-se-pierde-en-la-lámina-no-en-rodin)—
  y la única que entra a Rodin con resolución de cara de verdad.

**Sobre las manos, que es lo único que ya falló cuatro de cuatro veces.** No
alcanza con "abiertas": Rodin reconstruye lo que ve como superficie continua, y
dos dedos que se tocan en la foto salen de una sola pieza. A 18.000 quads no hay
geometría para volver a partirlos, y ningún rig los separa después.

- Que se vea **fondo entre dedo y dedo**, no sólo la sombra del hueco.
- **Las manos lejos del muslo y del torso.** Si la mano apoya contra el jean, la
  mano y el pantalón salen fundidos.
- **Una toma extra de cada mano**, de cerca, palma al frente y dedos abiertos.
  Son dos fotos más por persona, y son las que deciden todas las poses del sitio.
- Nada de puños, bolsillos, ni objetos en la mano.

Al salir de Rodin, antes de gastar un minuto en Mixamo:

```bash
node scripts/verificar-rig.mjs <modelo>.fbx
blender --background --factory-startup --python scripts/ver-manos.py -- <modelo>.glb
```

Si los dedos no llegan al 9% de la malla, la foto no sirvió y hay que repetirla
antes de seguir.

### Las cuatro vistas van como archivos separados

Si se le pasa a Rodin una lámina con las cuatro vistas en una sola imagen,
**interpreta que son cuatro personas distintas** y genera cuatro figuras
separadas. Ya nos pasó y costó un crédito.

Hay que recortarla en cuatro PNG y subirlos uno por uno. El slider **Direction**
sirve para indicarle qué ángulo es cada uno.

### Configuración de Rodin

*Verificado recorriendo la interfaz el 30 de agosto de 2026.*

| dónde | qué |
|---|---|
| Pestaña | **3D**. No "Avatar": eso es ChatAvatar y genera solo caras |
| Imágenes | el **+** de "Image to 3D" acepta varias |
| Thinking Effort | el selector que dice `High`. Es tiempo de cómputo (4 a 80 s), **no** cantidad de polígonos |
| Presets → Geometry | `Creative` corrige proporciones, dejarlo. `Micro` agrega detalle de superficie, para web no hace falta |

**En la pantalla de generación no hay ningún control de polígonos.** Aparece al
apretar **Confirm**, en un diálogo:

- **Keep Quads**, por defecto **18.000** — es la opción que usamos. Unos 36.000
  triángulos, y la topología quad deforma mejor en codos, rodillas y dedos.
- **Triangular**, rango 20.000 a 2.000.000, por defecto **1.000.000**. Si van
  por acá, bajen el slider antes de confirmar.

En **Material**, activar **De-light** (saca la luz cocinada en la textura, que
la pone la escena) y **Face Restore**.

Para exportar, en el panel **Pack**: tildar **LOD**. El formato salta solo a
`.fbx` y los demás se deshabilitan, porque el LOD solo sale en FBX. Nos sirve:
es lo que sube a Mixamo.

**Lo que ese tilde deja adentro del archivo:** cinco mallas del cuerpo entero,
`model_LOD0` a `model_LOD4`, cada una la mitad de la anterior. **Nada elige una
sola**: si se cargan y ya, three las dibuja a las cinco, superpuestas en el
mismo lugar. Ver [las manos con dedos de más](#las-manos-tenían-dedos-de-más).

### Configuración de Mixamo

*Verificado contando los huesos de los cuatro modelos viejos.*

**Skeleton LOD: `Standard Skeleton (65)`.** Es el único con los cinco dedos.

Este fue el error que arrastramos meses:

| | huesos | dedos |
|---|---|---|
| Standard Skeleton | **65** | los cinco |
| Thumb + Index | 41 | dos |
| Index only | 33 | uno |
| No Fingers | 25 | ninguno |

Iván y Fabricio se habían riggeado con 25, Joaquín con 33 y Nilo con 41.
Ninguno tenía el completo, y por eso las manos eran bloques.

Las animaciones de Mixamo **sí mueven los dedos** cuando el rig los tiene: el
clip de tipeo de Fabricio trae 30 pistas de dedos.

### Las animaciones

Una por integrante, la de su puesto. Se bajan en **FBX sin skin**, salvo la
primera —que sirve de modelo base y va **con skin**—.

| quién | animación de Mixamo |
|---|---|
| Fabricio | `Typing` |
| Nilo | `Drinking` |
| Iván | `Texting While Standing` |
| Joaquín | sentado con laptop |

**Mixamo no tiene a nadie sentado con el teléfono.** Los 34 resultados con
celular son de pie. Por eso Iván quedó de pie.

### Nombres de archivo

El proyecto deduce el nombre del clip del sufijo: `fabricio-idle.fbx` registra
el clip como `idle`. Los alias aceptados están en `CLIP_ALIASES`, en
`CharacterModel.tsx`.

### Lo que no se marca en un relevamiento

Lo decidió Fabri el 2026-12-20, después de cuatro rondas de relevamiento en
las que volvía a salir: se deja como se ve hoy y no se arregla.

- **El flequillo de Iván va como en sus fotos**, aunque desde la cámara del
  equipo le caiga sobre los ojos. Se mantiene la forma de
  [El pelo](#el-pelo-la-silueta-de-las-fotos-en-mechones): los mechones en
  ola (`ondas=0.5`) y la raya a su derecha, con el flequillo en diagonal.
- **La piel y la ropa de los cuatro, como salen hoy.** La piel del cuerpo va
  lisa, sin vello ni poros. La ropa va de color parejo, sin trama de tela,
  con los estampados que lleva cada uno (ver
  [La ropa y las zapatillas](#la-ropa-y-las-zapatillas-medidas)). Con PS1 se
  leen con el téxel más cercano, como el resto del estudio (`texturaPs1`, de
  `ps1.ts`, que usa `CharacterModel.tsx`). La decisión es no tocar eso: ni sumarles detalle ni
  pixelarlas más que al resto.

---

## Medido

Fabricio, hecho con este recorrido el 30 de agosto de 2026:

| | modelo viejo | modelo nuevo |
|---|---|---|
| Triángulos en el archivo | 250.000 | **63.014** |
| Triángulos que se dibujan | 250.000 | **32.524** |
| Peso | 10,7 MB | **4,99 MB** |
| Huesos de dedos | 0 | **160** |
| Dedos por mano | ninguno | los cinco |

Los 63.014 del archivo son la suma de los cinco LOD; lo que se dibuja es uno
solo, `model_LOD0`, que son 32.524:

```
model_LOD0   32.524      model_LOD3    4.065
model_LOD1   16.263      model_LOD4    2.031
model_LOD2    8.131
```

El clip de tipeo: 16,5 segundos, 53 pistas, **30 de ellas de dedos**.

El FBX declara 273 huesos, no 65: el "65" de Mixamo cuenta huesos de
deformación, y el archivo suma nodos auxiliares. No es un problema.

---

## Iván, Joaquín y Nilo v3, de Meshy (retirados)

**Pedido de Fabricio el 2026-11-28**: "podés rigear nuevamente con los archivos
de los chicos". Los tres salen de **una sola foto** cada uno, la de cuerpo
entero de frente, sin lámina ni vistas generadas. Fabricio quedó v2 hasta que
llegaron sus fotos, el 2026-12-17: de ahí salió directo su PS1.

El recorrido, entero:

1. **Meshy v7, imagen a 3D**, con pose T y 30.000 polígonos de objetivo
   (`meshy_v7_image_to_3d` por el conector de Higgsfield, 38 créditos cada uno).
   Sale un `.glb` con una malla y una textura de color de 2048 en JPEG.
2. **`para-mixamo.py`** lo pasa a FBX con la textura adentro, parado en el piso
   y centrado. Queda en `blender/salida/personajes-nuevos/`.
3. **Mixamo**, auto-rig con `Standard Skeleton (65)` y simetría; se baja en FBX
   binario, pose T, con skin. Va a `origen/modelos/<quien>-v3/<quien>-idle.fbx`.
4. **`pasar-personajes.py -- --solo <quien>-idle`** deja en
   `public/models/<quien>-v3/` el `.glb` con Draco y la textura en WebP de
   512, que saca del FBX. Y la pasa a KTX2 al lado con
   `texturas-gente-ktx2.mjs`; si Blender no encuentra `node`, avisa
   `FALTA EL KTX2` y hay que correrlo a mano. El sitio baja el `.ktx2`; el WebP
   queda como fuente, y `preparar-accurig.mjs` lo sigue leyendo.

| | triángulos | huesos | `.glb` | WebP | KTX2 |
|---|---|---|---|---|---|
| Iván | 31.073 | 65 | 429 KB | 67 KB | 258 KB |
| Joaquín | 31.019 | 33 | 327 KB | 60 KB | 243 KB |
| Nilo | 30.998 | 33 | 355 KB | 54 KB | 248 KB |

Los tres juntos son 1,3 MB contra los 0,7 MB de sus v2: la malla de Meshy viene
partida en cientos de islas de UV y Draco tiene más vértices que guardar.

**Se parecen; las manos no.** Las caras y la ropa salen de la foto y se
reconocen. Los dedos vienen pegados: `verificar-rig.mjs` mide que son entre el
3,1% y el 3,5% de la malla, contra el 9% de una mano con los cinco separados.
Mixamo lo notó y a Joaquín y Nilo les armó el esqueleto de 33 huesos aunque el
selector decía 65. Las poses les mueven el cuerpo entero; los dedos quedan
quietos. Para dedos de verdad hace falta otra generación, no otro rig.

### La textura de color viaja en KTX2

*2026-12-01.* Un WebP se descomprime entero en la placa: 512² con mipmaps son
**1,33 MB por persona**. El KTX2 llega comprimido —BC7 en esta máquina, un byte
por téxel— y ocupa **0,33 MB**, en MB de 1.048.576 bytes como los cuenta
`medir-vram.mjs`. Sobre el build, con el estudio y los cuatro: **19,5 MB con
WebP, 15,5 con KTX2**, las mismas 24 reservas. La gente se ve igual: las capturas de `ver-lugares.mjs` con una y con
otra, ampliadas, difieren en 1 a 3 niveles de 255 en promedio.

**Se paga en la descarga:** 905 KB entre los cuatro contra 209 del WebP
(Fabricio, que sigue v2, 157 contra 28). Con la red a 9 Mbps la escena toma
color igual: entre 11,0 y 11,5 s con WebP, entre 11,1 y 12,4 con KTX2, tres
vueltas alternadas cada una con `medir-hitos.mjs`. El transcodificador de Basis
ya lo bajaba el estudio, así que no suma.

**UASTC y no ETC1S.** ETC1S pesaría como el WebP, 50 a 73 KB, pero el atlas de
Meshy son cientos de islas de pocos píxeles y ETC1S mezcla el color de las
vecinas: contra el WebP da entre 34 y 39 dB, y UASTC entre 40 y 46. En la cara
se ve como costuras.

**Cómo se carga:** `TexturaLoader`, en `cargadores.ts`, usa el `ktx2` compartido
y no otro `KTX2Loader`. Baja los bytes apenas se pide, así que la precarga
arranca sin renderer, y transcodifica recién cuando el `<Canvas>` corrió
`prepararKTX2`. Una comprimida no admite `flipY`: el `.ktx2` ya sale con la V
como la quiere el glTF, y `contenido.test.ts` revisa en la cabecera que traiga
mipmaps y vaya en sRGB, que si faltan no tira error: la ropa titila o la cara
sale lavada.

**La textura sigue en 512, como la de los v2.** A 1024 serían 1,33 MB de placa
por persona en KTX2, 4 MB más entre los cuatro; con WebP eran 5,33 cada uno. El
tope de [`rendimiento.md`](rendimiento.md) es 24, texturas y búferes juntos.

### Mixamo devuelve el rig en la unidad que recibe

Las poses traen la traslación de **cada hueso** en centímetros, con la armadura
a escala 0,01: así venían los v2. A Mixamo los v3 le llegaron en metros, y en
metros volvieron. Sin corregirlo, la primera pose los dejaba **cien veces más
grandes** —medido: el sentado medía 106 m de alto— y `armar-cuarto.py` se caía
midiendo el sillón. `pasar-personajes.py` ahora los pasa a centímetros al
convertir (`a_centimetros`): huesos y malla por 100, armadura por 0,01.

### Los pies juntos en la foto quedan pegados en el rig

Nilo está con los pies juntos en su foto, y Mixamo le pesó parte del zapato
derecho al pie izquierdo (vértices con 0,58 a un lado y 0,34 al otro). Parado
no se nota; sentado tecleando, con los pies abiertos, ese pedazo queda estirado
entre los dos y barre el piso **bajo el centro de la silla**: en el chequeo del
estudio, pie adentro de las cinco patas de la silla de la isla, la girara como
la girara. `pasar-personajes.py` ahora corre `separar_pies` en los v3: cada
vértice de pantorrilla y pie se queda con los huesos de su lado, y el peso del
otro pasa al hueso gemelo. Los muslos no se tocan: en la entrepierna sí van los
dos.

### Trampas chicas

- **La vista previa de Mixamo los muestra blancos.** La textura está igual
  adentro del FBX que devuelve; no hay que volver a subirla.
- **El FBX con textura adentro rompía `verificar-rig.mjs`**: el `FBXLoader`
  pide una imagen y en Node no hay DOM. Ahora tiene una imagen muda.
- **`-v3/` se cachea un año como `immutable`**, igual que `-v2/`
  (`vercel.json`). Si se rehace un modelo, va a `-v4/`.
- Los `-v2/` de los tres se sacaron de `public/`; están en el historial.

## Antes: vuelven los v2, para mostrar

**Pedido de Fabricio el 2026-11-11**: "volver a poner los modelos en su sitio,
quiero ver cómo queda todo para mostrar y qué cosas debemos solucionar". Se
revirtió `eb7e679`: los cuatro `public/models/<quien>-v2/` son los mismos bytes
de antes, `team.ts` les vuelve a apuntar y vuelve la precarga de Draco en
`index.html`. Al ser los mismos bytes, la regla `immutable` de `-v2/` no sirve
nada viejo.

Los nuevos siguen pendientes, y cuando lleguen van con otra ruta: ver abajo.

## Antes: la cabaña vacía, para hacer unos nuevos

*Del 2026-10-13 al 2026-11-11.*

**Decidido por Fabricio el 2026-10-13**: "eliminame los pj, quiero hacer unos
nuevos mejor hechos". Se hizo igual que el 2026-09-21: `team.ts` deja a los
cuatro con `modelPath: ''` y `modelPending: true`, y `reparto.ts` no planta a
nadie. Salieron los cuatro `public/models/<quien>-v2/`; vuelven con un
`git revert` si hiciera falta.

Lo que **queda**, porque no es de las personas:

- **Las tres poses** de `public/models/poses/` y `clipPaths: POSES`. Son del
  Standard Skeleton (65) de Mixamo y le sirven a cualquier modelo nuevo
  riggeado igual.
- **Los puestos y las anclas**: medidas de muebles. Y el código que monta a
  la gente —`Integrante`, su sombra de contacto, `CharacterModel`—, que espera
  modelos.
- **`origen/modelos/fabricio-v2/`**, el FBX fuente.
- **El cargador de Draco**, en `cargadores.ts`. Lo que se sacó es su precarga
  en `index.html`: sin cuerpos no lo usa nadie y eran 279 KB.

**Los nuevos van con otra ruta** (`-v3/` o la que sigue): `vercel.json` cachea
`/models/*-v2/` un año como `immutable`, y esa regla hay que extenderla a la
ruta nueva. Con la precarga de Draco vuelve el `<link>` que quedó comentado en
`index.html`.

## Antes: vuelven los v2

**Decidido por Fabricio el 2026-09-25: vuelven los cuatro modelos v2.** Las
vueltas nuevas —v3 y las que siguieron— salieron todas peor, con otros dedos y
otras caras, y los v2 "estaban bien aunque tengan dedos raros". El recorrido
nuevo desde las fotos queda en pausa, no descartado: lo que está escrito abajo
sigue valiendo el día que se retome.

Se restauraron de `e8ebc7c^` los cuatro `public/models/<quien>-v2/` y las siete
poses de `public/models/poses/`, y `team.ts` volvió a apuntarles. Son los mismos
bytes que ya se servían, así que la regla `immutable` de `vercel.json` para
`/models/*-v2/` no sirve nada viejo. **Si alguna vez se reemplaza un modelo, va
con otra ruta** (`-v3/`): con la misma, quien ya visitó el sitio lo sigue viendo
un año.

`contenido.test.ts` ahora comprueba que cada ruta de `team.ts` exista en
`public/`: una ruta rota no tira error, el integrante simplemente no aparece.

**Fabricio viajaba con los cinco LOD de Rodin**: 443 KB contra ~200 de los
otros tres, para dibujar uno solo. `pasar-personajes.py` ahora deja sólo
`model_LOD0` y lee los `.fbx` de `origen/modelos/`, donde viven desde
`d1be930`. Se regeneró desde su FBX —recuperado del historial a
`origen/modelos/fabricio-v2/`— y quedó en **199 KB**. Antes de publicarlo se
comparó contra el anterior en el navegador, con la misma pose en el mismo
instante: los mismos 18.033 vértices, los mismos 65 huesos, las mismas matrices
de ligado y la misma caja deformada.

Va con la misma ruta aunque `vercel.json` cachea `-v2/` un año como `immutable`,
y es a propósito: el contenido es equivalente, así que quien tenga el viejo en
caché ve lo mismo, sólo que bajó más.

### Cuando estuvieron afuera (2026-09-21 a 2026-09-25)

`team.ts` los tenía con `modelPath: ''` y `modelPending: true`, y `reparto.ts`
filtra por eso, así que la cabaña se dibujaba vacía.

Lo que salió del repo y volvió con esta restauración (lo de `origen/` sigue en
el historial):

```
public/models/<quien>-v2/   los cuatro publicados
public/models/poses/        los siete clips de Mixamo
origen/modelos/<quien>-v2/  los .fbx de Mixamo
origen/modelos/poses/       los .fbx de las poses
origen/texturas/            las texturas de Rodin en JPEG
origen/accurig/             los .obj preparados para AccuRig
```

Todo eso está en el historial de git y vuelve con un `git revert`.

Lo que **no** está en git y se movió a `OT-WEB-respaldo-personajes/`, fuera del
proyecto: `origen/rodin/`, `origen/horneado/`, `origen/laminas/` y el export de
Iván v4. Son 669 MB de material pagado en créditos. Está ahí para no quemarlo
por error; el día que sobre, se borra a mano.

### Por qué se rehace, y qué sí sirve de todo esto

El día 2026-09-21 se midieron tres cosas y las tres siguen valiendo para el
recorrido nuevo:

1. **La identidad se pierde en la lámina, no en Rodin.** Está abajo, con los
   números. La cara tiene que salir de la foto.
2. **Los dedos de más los ponía nuestro decimado, no Rodin.** La malla densa
   trae cinco dedos limpios. Ya está arreglado en `hornear-normales.py`.
3. **Las herramientas de verificación son lo único que no se tira**:
   `verificar-rig.mjs`, `ver-manos.py`, `ver-caras.py`, `comparar-caras.mjs` y
   `preparar-texturas-v3.mjs`. Son las que convierten "no se parece" en un
   número.

Lo que queda por debajo de esta línea es el recorrido y sus trampas, que se
pagaron caro y no conviene volver a descubrir.

### En Pack va `Base Model` sin `LOD`

La spec decía tildar LOD porque parecía la única forma de que saliera `.fbx`,
pero con Base Model el `.fbx` está igual de disponible. De los cinco LOD
dibujamos uno solo, así que el resto es archivo al pedo: el export de Iván pasó
de 16.401 KB con LOD a **890 KB** con Base Model.

Los archivos que deja Rodin son `base.fbx` (el que va a Mixamo), más
`base_basic_pbr` y `base_basic_shaded`, que son la misma malla con materiales
que Mixamo descarta.

---

## Las manos tenían dedos de más

*31 de agosto de 2026.*

De cerca, tecleando, a Fabricio se le contaban más de cinco dedos por mano. No
era el rig: el esqueleto es el correcto y tiene los cinco.

**Se estaban dibujando los cinco LOD a la vez.** El pack LOD de Rodin trae
`model_LOD0` a `model_LOD4` —el cuerpo entero, cinco veces, cada una la mitad
de la anterior— y `CharacterModel` las cargaba todas sin elegir ninguna. Las
cinco quedan en el mismo lugar, con el mismo esqueleto y la misma animación.

En un torso no se nota: cinco superficies casi iguales, una encima de la otra.
En las manos sí. Ahí la geometría es fina y los dedos están a milímetros, así
que las siluetas de las mallas gruesas no coinciden con las de la fina y
asoman por al lado. El ojo lee esos bordes como dedos.

Se resuelve dejando visible sólo la de mejor calidad, `model_LOD0`, en
`CharacterModel.tsx`. De paso, el personaje pasa de 63.014 triángulos
dibujados a 32.524, y de cinco mallas *skinned* —que se recalculan por
frame— a una.

**No hace falta borrar los otros LOD del archivo.** Sirven el día que haya que
bajar detalle en teléfonos: ya están, y elegir otro es cambiar cuál queda
visible.

---

## Las manos siguen mal, y esta vez no es el rig

*19 de septiembre de 2026.*

Fabricio pidió rehacer el rig de los cuatro: fallas de textura, y dedos de más
en unos y de menos en otros. **El rig no era el problema.** Los cuatro pasan
todo lo que se les puede pedir a un esqueleto: 65 huesos, 40 de dedos, los cinco
dedos de cada mano, nomenclatura `mixamorig:` y los 52 huesos que piden las
poses. Y deforma: curvándoles los dedos en Blender, la piel acompaña.

Lo que está mal es **la malla**. Cuánta geometría se lleva la mano, medido sobre
los `.glb` que se publican:

| | dedos | cómo se ve al cerrar el puño |
|---|---|---|
| Fabricio | **11,3%** | cinco dedos separados, lee como puño |
| Joaquín | 6,1% | los cinco, con membrana hasta media falange |
| Iván | 6,0% | igual que Joaquín, meñique corto |
| Nilo | **5,6%** | una masa: no se distingue un dedo |

Es el mismo diagnóstico que ya estaba escrito para los modelos viejos —*"hay que
regenerarlos, no re-riggearlos"*— sólo que también les toca a los v2. **Decidido
el 2026-09-19: se regeneran los cuatro en Rodin.**

`verificar-rig.mjs` ahora mide esto y lo marca como problema por debajo del 9%, y
`ver-manos.py` renderiza las dos manos en reposo y cerrando el puño. En reposo
una mano fusionada y una buena se parecen; el puño las separa.

### Dos cosas que parecían el problema y no lo eran

Quedan escritas para que nadie las vuelva a perseguir.

**El atlas no sangra.** La sospecha era que las islas UV terminaban contra el
fondo negro sin padding y que al mipmapear ese negro se metía adentro de la piel.
Rasterizando las islas y midiendo anillo por anillo, el de 1 px afuera tiene el
mismo negro que el interior —37,7% contra 37,3% en Fabricio—, o sea que Rodin
dilata bien. No hay costuras que arreglar.

**No hay basura adentro de los `.glb`.** Abriéndolos en Blender aparece una
`Icosphere` de 80 triángulos y 2 m en los cuatro. No está en el archivo:
parseando el JSON del GLB son 71 nodos, 65 huesos más las mallas. Es un
artefacto del importador, no algo que se publique.

### Por qué se ven "de PS1" sin serlo

No es la resolución: son 1024×1024 y a cuatro metros sobran. Es que **no hay
normal map ni roughness map**, así que es albedo plano con el sombreado ya
cocinado por el De-light de Rodin y la luz del cuarto no tiene de qué agarrarse.
Y el negro de la ropa de Fabricio es RGB 0,0,0 literal en el 36% de su atlas: un
negro puro no devuelve luz en ninguna iluminación, y la ropa queda sin un
pliegue.

El plan de look PS1 que vivía en `origen/accurig/README.md` se dio de baja el
mismo día. El recorrido nuevo saca de Rodin **una geometría densa** y fabrica acá
la liviana, para tener de dónde hornear el normal; está en la sección 5 de ese
archivo.

## Rodin Gen-2.5, recorriendo la interfaz de nuevo

*19 de septiembre de 2026, rehaciendo a Fabricio.*

La interfaz cambió respecto de lo que documentó la spec el 30 de agosto. Lo
que sigue está verificado haciendo el modelo entero de punta a punta.

### Qué cuesta y qué no

Esto cambia cómo conviene trabajar, porque permite iterar casi gratis:

| paso | costo |
|---|---|
| Generar la geometría | **0,5 crédito** |
| `Redo` sobre esa geometría | **gratis** — lo dice la propia interfaz |
| `Confirm` de geometría | cuesta, y fija el conteo de polígonos |
| Generar y confirmar el material | incluido en lo anterior |

**Mirá las manos en la vista previa antes de confirmar.** El `Redo` gratis es
la red de seguridad: si los dedos salieron fusionados, se rehace sin pagar.

### `Creative` no viene puesto, aunque diga "Use Recommended"

El panel de Presets arranca con `Use Recommended` tildado en verde y **ninguno
de los chips de Geometry activo**. Hay que apretar `Creative` a mano; recién
ahí se pinta de violeta y aparece su tooltip, *"Creative corrects
proportions"*. Al tocarlo, el tilde verde pasa a una cruz roja: es esperable,
sólo dice que la configuración ya no es la recomendada.

Los otros chips que ofrece: `Micro` —*"enhances surface detail"*—, `Detailed`
—con un slider de nivel, *"improves surface relief and geometric bump"*—,
`Symmetric` y `Soft`. Para esta corrida quedaron todos apagados a propósito:
el objetivo eran los dedos, y tocar varias variables a la vez impide saber
cuál sirvió.

### El badge verde de cada miniatura es `Remix`, no la dirección

Abre un editor de imagen con IA —`Back-view`, `Side-view`, `Clay`,
`Replace`—, que **genera vistas inventadas**. No es lo que queremos: es
exactamente el camino que convierte a la persona en otra. La dirección de
cada imagen se elige pasando el mouse por la franja de colores que aparece
bajo `Direction`, ya en la pantalla del resultado.

### El diálogo de polígonos, esta vez al revés

Sigue apareciendo al apretar `Confirm`, con `Triangular` pintado de violeta y
`Keep Quads` como secundario. La spec avisaba de no caer en `Triangular` por
inercia; **con el pipeline nuevo es justo el que queremos**, porque esa malla
densa es la fuente del normal map. El slider viene en `1M` y así se dejó.

### Lo que Rodin entrega hoy

El `.zip` pesa 118 MB y trae bastante más que la malla:

```
base.fbx               31 MB    1.000.000 triángulos, 499.996 vértices, 1,9 m
base_basic_pbr.fbx     39 MB    la misma malla con materiales, Mixamo la descarta
base_basic_shaded.fbx  35 MB    idem
texture_diffuse.png             el albedo
texture_normal.png              **normal de superficie, ya horneado por Rodin**
texture_roughness.png           **roughness**
texture_metallic.png
```

**Los mapas de normal y roughness son nuevos y resuelven medio problema.** El
diagnóstico decía que los personajes se ven planos porque no hay relieve ni
variación de brillo; Rodin ahora los entrega sin pedir nada.

El export crudo vive en `origen/rodin/` y **no se versiona** —113 MB— porque
es material de trabajo. A la web va sólo el resultado liviano.

### Medido, Fabricio v3

```
densa      1.000.000 triángulos    origen/rodin/base.fbx
liviana       30.000 triángulos    origen/horneado/fabricio-liviano.fbx   1,0 MB
normal          2048 px            origen/horneado/fabricio-normal.png
horneado        22,6 s
```

Los dos normal maps capturan cosas distintas y conviene tenerlo claro: el de
Rodin trae el detalle fino de superficie, y el horneado acá trae **el relieve
que se perdió al bajar de un millón a treinta mil**. En el render de prueba,
las costuras del jean, los bolsillos y los pliegues de la remera no están en
la geometría: los pone el mapa horneado.
### Tres de cuatro, y lo que cambió al repetirlo

*20 de septiembre de 2026: Iván y Nilo, con el mismo recorrido que Fabricio.*

```
Fabricio   1.000.000 → 30.000 triángulos
Iván         500.000 → 30.000
Nilo         500.000 → 30.000
```

**El diálogo de polígonos no siempre aparece.** A Fabricio le salió y se eligió
`Triangular` en 1M; a los otros dos el `Confirm` pasó de largo y confirmó solo,
igual en Triangular pero en 500.000. Para hornear sobre 30.000 la diferencia no
se ve —siguen siendo dieciséis veces el objetivo— pero si se quiere paridad hay
que mirar ese slider en cada uno. Se mide antes de seguir:

```bash
blender --background --factory-startup --python scripts/hornear-normales.py -- <densa>.fbx
```

**El cartel de "Subscribe to unlock Multi-Image Fuse to 3D" es publicidad.**
Aparece en el contenedor del botón esté como esté la cuenta, y también con una
sola imagen cargada. No bloquea nada: subir tres vistas funciona.

**Guardar los presets borra las imágenes cargadas.** El `Save` del panel de
Presets deja el panel de Image to 3D vacío. Conviene dejar los presets como se
quieren y recién después subir las imágenes.

**Una generación puede fallar y cobrarse igual.** Salió *"Unable to generate
related content, please try uploading other materials"* con las vistas de Nilo,
y el crédito se descontó lo mismo. Al reintentar con exactamente las mismas
imágenes anduvo: era transitorio, no la entrada.

### La lámina de vistas se parte con un script

Las tres láminas —una por integrante— salieron de generar las vistas con IA a
partir de las fotos. `scripts/partir-lamina.py` las separa en un archivo por
vista, que es como Rodin las quiere. **Ojo con lo que eso implica en la cara:**
la lámina de Fabricio le cambió la estructura del rostro respecto de sus fotos
reales. Es el mismo aviso que ya estaba escrito para Gemini, y vale igual acá.
### El decimado se llevaba la cara

*20 de septiembre de 2026. Lo vio Fabricio mirando los tres modelos.*

Decimar parejo reparte los triángulos por superficie, y la cabeza es poca
superficie. Sobre Fabricio, con 30.000 de presupuesto, quedaba en **5.378
triángulos**: la nariz facetada, los labios aplanados en planos rectos y un ojo
convertido en una púa triangular. La persona pasaba a ser otra.

**El normal map no lo arregla.** Devuelve relieve de superficie —los pliegues
de la ropa, las costuras del jean— pero la identidad de una cara está en la
silueta y las proporciones, y eso es geometría.

Ahora el decimado lleva un grupo de vértices que protege la cabeza, con un
degradado entre el 15% y el 26% del alto para que no quede una costura en el
cuello. Mismo total, otra distribución:

```
            antes            ahora
Fabricio    5.378 (17,9%)    17.329 (57,8%)
Iván                         18.060 (60,2%)
Nilo                         18.032 (60,1%)
```

El cuerpo se queda con unos 12.000 y no se nota: son superficies suaves de
ropa, y lo que pierden lo devuelve el mapa horneado.

**El peso del grupo va al revés de lo que parece.** En Decimate, peso alto
significa *más* colapso. Poner la cabeza en 1 y el cuerpo en 0 —o usar
`invert_vertex_group`— la deja intacta y el archivo se va a 130.000 triángulos.
La cabeza va en 0,5 y el cuerpo en 1.
## Trampas

**Las manos de los modelos viejos están fusionadas.** No tienen dedos
separados en la geometría, así que el Skeleton de 65 huesos no los salvaría.
Hay que regenerarlos, no re-riggearlos.

**Los polígonos se bajan antes de riggear, nunca después.** Bajarlos sobre una
malla con esqueleto rompe los pesos de los huesos. Por eso el límite se pone en
Rodin, al confirmar la geometría.

**Generar la textura en 8K deja el mínimo de exportación en 4K.** Si querés
poder exportar en 2K, generá en HD.

**Los marcos de anteojos finos se derriten.** A 18.000 quads no hay geometría
para representarlos y se fusionan con la cara. Marco grueso, o sin anteojos.

**Confirmar la geometría cuesta créditos.** Revisá las manos de cerca antes.

**El diálogo de polígonos está en `Confirm` del panel Geometry, no en Pack.**
Cuando ese panel ya está en gris, la geometría está confirmada y el conteo no se
cambia sin rehacerla. El `Confirm` que queda a la vista es el de Material, que
es otra cosa: desbloquea las texturas.

**Al elegir Quad Mesh, Rodin insiste con un cartel**: *"Confirm via Triangular
for more details"*, con `Triangular` pintado de violeta y `Keep Quads` como si
fuera el secundario. Hay que apretar **Keep Quads**. Así terminó Iván en
250.000 triángulos la primera vez.

**Rehacer la geometría obliga a rehacer Mixamo.** El rig vive pegado a la malla,
no se trasplanta. Y conviene bajar la textura de nuevo: si el reexport cambia
las UV, la anterior deja la cara en el lugar equivocado.

**Convertir el FBX de Mixamo a `.glb` no funciona.** Lo intentamos para
quedarnos con un solo LOD y bajar el peso: el `GLTFExporter` de three exporta
mal la malla con esqueleto porque glTF no tiene el concepto de `bindMatrix`, y
el personaje entra a la escena hecho un bollo. No es `gltf-transform` —el
export crudo sale igual de roto—, así que no vale la pena volver a intentarlo
por ese lado. El peso se arregla en Rodin, al confirmar la geometría.

Y si alguna vez se hace pasar un personaje por `gltf-transform`: ni `weld()` ni
`quantize()` sobre una malla con esqueleto. El primero fusiona vértices y se
lleva los pesos de hueso en las costuras; el segundo normaliza las posiciones y
compensa con la transformación del nodo, que el skinning ignora.

---

## El material: reciben la luz del cuarto

Los personajes usan `MeshStandardMaterial` con la textura de color de Rodin y
`metalness` 0. Desde los v3 acepta además **normal map y roughness map**, los
dos opcionales: los v2 no los tienen y siguen andando igual.

Dos cosas que hay que saber para que no salgan mal:

**Normal y roughness van en `NoColorSpace`, no en sRGB.** Guardan datos, no un
color que alguien vaya a mirar: un normal map lleva una dirección en sus tres
canales. Marcado como sRGB, three le aplica la curva de gamma al leerlo y las
normales salen torcidas — el relieve queda plano o dado vuelta, sin un solo
error en consola.

**Con roughness map, `roughness` pasa de 0,82 a 1.** three **multiplica** el
número por el canal del mapa, así que dejar el 0,82 de siempre lo apagaría
casi por completo. Sin mapa sigue en 0,82, alto porque la textura de Rodin ya
trae el sombreado pintado.

Antes era `MeshBasicMaterial`, o sea **unlit**. Tenía sentido cuando el personaje
se veía sobre un fondo plano: salía limpio, sin degradés ni brillos, con el look
de la textura y nada más.

Adentro de un cuarto iluminado el argumento se da vuelta. Un personaje que no
reacciona a la luz no comparte el espacio con lo que lo rodea: la madera se tiñe
de naranja con la estufa y él no, y el ojo lo lee como una calcomanía pegada
encima de la escena.

`roughness` alto y `metalness` cero porque la textura de Rodin ya trae el
sombreado pintado; lo único que se agrega es que la luz del ambiente lo alcance.

## Trampas del rig

**`frustumCulled` va en `false`.** El bounding sphere de un `SkinnedMesh` se
calcula sobre la pose de bind, no sobre la animada. Sentado ocupa otro volumen, y
con la cámara cerca three lo descarta por fuera del frustum: el personaje
desaparece de golpe. Son cinco mallas por personaje, no vale la pena el recorte.

**La textura necesita `anisotropy`.** Sin ella la cara se pone pastosa apenas se
la mira de costado, que es justo como se ve a alguien sentado a una mesa.

## Cómo verificar un FBX antes de meterlo

```bash
node scripts/medir-personaje.mjs origen/modelos/fabricio-v2/fabricio-idle.fbx
```

Dice triángulos, altura, huesos, si el esqueleto trae los cinco dedos y qué
animaciones incluye. Los cuatro niveles de esqueleto de Mixamo se ven iguales
desde afuera y el error recién aparece en pantalla.

Estado de Fabricio, medido el 31 de agosto de 2026:

```
5 mallas, 63.014 triángulos   (los cinco LOD; se dibuja uno, 32.524)
alto 189,7 (el FBX de Mixamo viene en centímetros)
65 huesos · 40 de dedos · Index, Middle, Pinky, Ring, Thumb
```

El clip de tipeo dura 16,47 s y anima 30 de esos 40 huesos de dedos. **Los 10
que quedan quietos son las puntas**, que Mixamo nunca anima: son huesos hoja, no
tienen nada colgando. No es un defecto del modelo.

## Sentar a alguien a hacer algo

Una animación de Mixamo asume un mundo. "Typing" está hecha para un escritorio a
cierta altura y a cierta distancia del cuerpo, y ese escritorio no es el nuestro.
Si no se acomoda, las manos atraviesan la mesa.

**El personaje no se puede mover para arreglarlo.** La altura de sus manos la fija
la animación; levantarlo para que lleguen a la mesa lo deja flotando sobre la
silla. **Se mueve el mueble**, desde `MOVER` en `Cabin.tsx` (la cabaña se retiró el 2026-12-15; hoy el estudio se mueve en Blender).

El paso previo es medir la pose:

```bash
node scripts/medir-pose.mjs \
  public/models/fabricio-v2/fabricio-idle.fbx \
  public/models/fabricio-v2/fabricio-tipeando.fbx
```

Reproduce el mismo cálculo que la escena —escala a `targetHeight` sobre la caja
de la pose de bind, y el mismo apoyo en el piso— así que los números salen ya en
metros y se restan directamente de la posición del mueble.

Para Fabricio tecleando, medido el 31 de agosto de 2026:

```
cadera            y 0,497        el alto de un asiento
manos             y 0,687   z 0,450
```

Con el ancla en la base de la silla (2,205 · 0,33 · 0,71) las manos caían en
(1,987 · 1,017 · 1,160), contra una tapa de mesa a 1,12 y una laptop que empieza
en Z 1,52: **10 cm por debajo de la mesa y 36 cm corto**. Encima `mirarA`
apuntaba a la laptop, que está corrida respecto de la silla, y lo dejaba girado
27 grados tecleando en diagonal al aire.

La mesa bajó 12 cm y la laptop se corrió hasta debajo de las manos. Ahora se
sienta derecho (`rotacionY: 0`), que es como se sienta cualquiera a un
escritorio.

### Correr la laptop no alcanzaba: había que girarla

*31 de agosto de 2026.*

Con la laptop ya movida seguía sin cerrar: se la veía **de costado** y las
manos tecleaban al aire, al lado del teclado.

Faltaba la rotación. La laptop del modelo comprado viene girada **59° respecto
de la mesa** —así queda linda en la foto de catálogo—, y `MOVER` sólo traslada.
Girada, el teclado no mira a nadie: apunta a un costado, y ninguna posición la
arregla. Va en `ROTAR`, en `Cabin.tsx` (de la cabaña, ya retirada).

El centro de la caja de la laptop coincide con su pivote, así que **girarla no
la mueve**: el delta de `MOVER` es la resta entre dónde caen las manos y dónde
está la laptop de fábrica.

```
manos            2,198 · 1,015 · 1,158     ancla de la silla + la pose
laptop de origen 1,644 · 1,264 · 1,798     el .glb sin tocar
delta            0,556 ·-0,120 ·-0,610
```

El delta en Y no sale de esa resta: es **el mismo que el de la mesa**, para que
la laptop baje con ella y siga apoyada encima en vez de hundirse o flotar.

**El ángulo hay que mirarlo, no deducirlo.** Con `ROTAR` en 0 la laptop quedaba
al revés —la pantalla contra Fabricio y el teclado del otro lado— y él tecleaba
por encima de la tapa. Va en `Math.PI`. Para elegir el corrimiento en Z sirve
saber dónde cae cada parte: con la laptop apoyada, la pantalla promedia
z 1,35 y el teclado z 1,16, y las yemas de la pose llegan a z 1,24 a 1,28. Si
la bisagra queda antes que las yemas, los dedos atraviesan la pantalla.

**Antes de bajar un mueble, fijate qué tiene arriba y qué tiene al lado.** La
mesa se llevó la laptop, el velador y los papeles. Y hubo que confirmar que el
respaldo de la silla —que llega a y 1,25, más alto que la tapa nueva— cae en
Z 0,35 a 0,50, fuera de la mesa, que arranca en Z 0,79. Si el respaldo hubiera
estado del otro lado, la atravesaría.

---

## Las poses son de otro cuerpo

*11 y 12 de diciembre de 2026.* Pedido de Fabricio: "que los personajes no
atraviesen objetos, ni a ellos mismos", y después "mejorar las proporciones,
bugs, manos".

> **Historia.** Esto es de los clips de Mixamo, antes de MPFB. `telefono` ya no
> está; hoy las poses las hace `poses-mpfb.py` y de Mixamo no queda ninguna.

Las poses de `public/models/poses/` eran clips de Mixamo que compartían los
cuatro. **Cada clip trae el esqueleto con que se bajó**: además del giro guarda
el lugar de cada hueso, o sea el largo de cada brazo, cada pierna y la columna
de ese cuerpo. `tipeando` y `telefono` son de Fabricio; `viendo`, de otro.
Aplicada entera a otro cuerpo, la pose lo estira. Lo que le cambia a cada uno,
en unidades del hueso, que acá son casi centímetros (el brazo, del hombro a la
muñeca; la pierna, de la cadera al tobillo; la columna, de la cadera a la
cabeza):

```
                    brazo   pierna   columna
tipeando  Iván       +2,6     -7,9     +14,1
          Joaquín    +8,7     -9,6     +17,2
          Nilo      +12,2     -1,7      +3,6
viendo    Iván       -1,5     +5,5      -4,4
          Fabricio   -4,2    +13,4     -18,4
          Joaquín    +4,5     +3,7      -1,2
          Nilo       +8,0    +11,7     -14,8
```

`telefono` da lo mismo que `tipeando`. Eran las proporciones raras —Nilo con
12 de brazo de más, Iván y Joaquín con las piernas 8 y 10 más cortas— y eran
los traspasos: con la pose entera, **7 de los 12 casos** (cuatro
cuerpos, tres poses) se atravesaban a sí mismos; el peor, el antebrazo de Nilo
10,5 cm adentro del torso.

### La regla: de la pose, los giros y dónde está la cadera

`pistaDePose`, en `poses.ts`: los giros se aplican todos; el lugar, **sólo el de
la cadera**, que dice dónde está parado o sentado; la escala nunca. Cada cuerpo
se queda con su esqueleto y sus proporciones.

Antes se probó quedarse también con el largo de brazos y piernas de la pose
—propios sólo el cuello, los hombros y los dedos—, que deja a los cuatro con
las manos en el mismo lugar sin calcular nada. Se descartó: es justamente lo
que deforma.

Con su propio esqueleto las manos y los pies de cada uno caen en otro lugar que
en la pose: la suela de Joaquín, 8 cm bajo el piso; las muñecas de Nilo en el sillón,
23 cm arriba de donde las pone la pose. Eso lo devuelve **el ajuste**.

### El ajuste: un giro por miembro y un corrimiento de cadera

`src/data/ajustes-de-pose.json`, por modelo y por pose:

```
giros    un giro fijo (x, y, z, w) que se suma después del de cada clave, en
         los tres huesos de cada brazo (Arm, ForeArm, Hand) y de cada pierna
         (UpLeg, Leg, Foot)
cadera   un vector (x, y, z) que se le suma a la pista de la cadera
```

Lo escribe `scripts/ajustar-poses.py` y no se toca a mano. Sale de cero cada
vez, de dos de las tres copias de cada personaje que deja `preparar-cuarto.mjs`:
`personajes/referencia/` (la pose sin tocar, con su esqueleto: dónde quiere las
cosas) y `personajes/sin-ajuste/` (la regla, sin ajuste: dónde caen). La
tercera, `personajes/<id>.glb`, lleva el ajuste adentro y es la que usan
`armar-cuarto.py` y el chequeo.

Cada miembro se resuelve por mínimos cuadrados sobre todos los cuadros del clip
a la vez: seis números (un giro en el primer hueso y otro en el segundo) que
llevan la muñeca o el tobillo a su meta con el giro más chico posible, y un
tercero que deja la mano o el pie mirando como en la pose. Qué meta, depende de
qué toca:

**Sentado, el pie vuelve a donde lo apoya la pose.** La suela a la altura de la
de la pose, la rodilla a la altura de la suya —es la que pasa bajo la mesa— y
nada se va al costado. Con otro largo de pierna, lo que cede es dónde pisa,
hacia adelante: Iván estira los pies 22 cm y Joaquín 27. Hacia atrás no, que
abajo del asiento está la silla. Tres cosas que salieron mal antes de llegar
ahí: con la rodilla libre subía 6 cm y quedaba adentro de la mesa; con los
pesos parejos hay dos salidas igual de buenas y cada pierna elegía la suya, o
se cruzaban; y arrancando de cero una pierna no encontraba la buena, así que se
arranca de siete lugares y gana la mejor.

**De pie, sube la cadera** hasta que las suelas pisan donde pisan las de la
pose: Iván 6,8 cm, Joaquín 8,0, Nilo 1,4, Fabricio nada.

**Con un teclado abajo, las manos vuelven a donde la pose las pone**, con lo
más bajo de cada mano a la misma altura en los cuatro: 64,0 cm, la media de la
pose sin tocar. Antes iban de 60,3 a 64,9 y la mesa se hacía para la más baja:
el de la más alta tecleaba 4,6 cm en el aire. Y el que no llega con sus brazos
**se arrima**: la cadera avanza hasta que el brazo no tenga que estirarse más
que en la pose y un 12%. Nilo, 13,5 cm; Joaquín, 2,5.

**Sobre la pierna, la mano baja hasta apoyarse en la propia**: se pone encima
del eje de su muslo y baja hasta que le quedan 2 mm de aire. Si el brazo no
llega tan lejos, apoya más cerca de la cadera, sin pasar del primer tercio del
muslo. Y si para eso tiene que irse más de 15 cm hacia la cadera, el brazo no
llega al muslo: **las dos manos van a la panza**, la muñeca un 85% de `Spine` a
`Spine1` y a 16 cm del medio, 4 cm delante de la camisa, con la palma contra
la panza, los dedos hacia el medio y abajo, y el codo colgando del hombro (`Panza`,
en `ajustar-poses.py`). Hoy sólo le pasa a Nilo.

**Y lo que quede hundido, se corre.** Se prueba el cuerpo contra sí mismo y
contra lo que lleva en la mano, y el codo o la muñeca que entra en algo se
aleja del eje de ese hueso, hasta 15 cm.

Cuánto giraba cada uno, como mucho, con aquellos clips (`telefono` se retiró):

| | `tipeando` | `viendo` | `telefono` |
|---|---|---|---|
| Iván | 34,4° | 17,6° | 2,5° |
| Fabricio | 4,0° | 19,0° | 2,7° |
| Joaquín | 34,7° | 17,8° | 4,8° |
| Nilo | 24,8° | 77,5° | 32,4° |

Con eso **los 12 casos dan sin traspasos**, y el estudio entero también: ver
[los tres chequeos](escena.md#el-estudio-es-la-portada).

**Nilo en el sillón es el límite, y es del rig.** Medido en `viendo`, sin
ajuste:

| | brazo + antebrazo | muslo | hombro sobre la cadera |
|---|---|---|---|
| Iván | 27,3 + 27,1 cm | 37,7 | 52,9 |
| Fabricio | 30,9 + 24,8 | 36,7 | 54,4 |
| Joaquín | 25,1 + 24,4 | 39,9 | 47,9 |
| Nilo | 20,2 + 24,2 | 39,4 | 58,8 |

Sentado derecho, la muñeca de Nilo no alcanza el muslo en ningún lado: llega a
unos 43 cm y el muslo está 51 más abajo. Con la mano sobre la pierna le quedaba
sobre la ingle, agarrada al borde de la camisa. Es lo mismo que lo obliga a
arrimarse 13,5 cm para teclear. Un brazo de 20 cm contra 25 a 31 de los otros,
y un hombro 6 cm más alto y 6 más afuera que el de Iván, dicen que la
articulación del hombro quedó alta y abierta en Mixamo.

Ahora apoya las manos en la panza. Ni siquiera el ombligo le queda cómodo: la
muñeca ahí está a 43 cm del hombro, el brazo entero estirado; por eso va más
arriba y son los dedos los que bajan. Los dedos vienen curvados de la pose, de
agarrarse las rodillas, y el ajuste no toca los dedos: de cerca parece que se
agarra la camisa. Con los dedos más hacia abajo (dos por cada uno hacia el
medio) parecía que se agarraba el cinturón.

Lo que se probó y se sacó: inclinarle el tronco (con 30° queda encorvado; con
15° el cálculo no cierra; repartido en tres vértebras hasta 24°, las manos
siguen en la cadera) y acostar la mano para que los dedos apunten a la rodilla
(queda peor, y a Fabricio le giraba `viendo` 72°). El arreglo de fondo es
volver a riggearlo; el apoyabrazos del sillón está a 1,3 m.

### Cómo se sabe que el sitio muestra lo que se chequeó

El chequeo corre en Blender y el sitio arma el clip en three: son dos caminos.
La regla está una sola vez, en `poses.ts`; `clipsDePose.ts` la aplica sobre un
clip de three y `poseParaBlender.ts` sobre un `.glb`, y los tests comparan los
dos pista por pista.

```bash
node scripts/preparar-cuarto.mjs
blender --background --factory-startup --python scripts/ajustar-poses.py [-- ivan nilo]
node scripts/preparar-cuarto.mjs        # otra vez, con el ajuste adentro
blender --background --factory-startup --python scripts/ajustar-poses.py -- --comprobar
```

`--comprobar` no calcula nada: arma la pose como promete la tabla y la compara
con `personajes/<id>.glb`, midiendo cada hueso con un metro de palanca para que
un giro distinto en la mano o en el pie también se vea. Da **0,00 mm** en los 12
casos; con un giro cambiado 2° a mano en la tabla, 39,1 mm si es el antebrazo y
34,7 si es la mano, y sale con error. Corrido dos veces, el ajuste da la misma
tabla byte a byte.

Lo que `--comprobar` dice es que `personajes/` se armó con esta tabla. **No dice
que la tabla esté al día**: si cambia un cuerpo, una pose o un recorte hay que
volver a correr el ajuste, y eso no lo avisa nadie.

**Un clip arranca en su primera clave, con recorte o sin él.** Las poses de
Mixamo empiezan en 1/60 s, no en cero. Blender las llevaba a cero y el sitio
sólo a las recortadas: `viendo` duraba 1/60 s más en el sitio. Y cuál es la
primera clave se busca entre todas las pistas del archivo, no entre las que
cada cuerpo usa, o cada cuerpo arrancaría en otro lado.

### Trampas

**Un recorte tira la pista que no tiene claves adentro.** Mixamo guarda lo que
no cambia —el lugar de cada hueso, la escala, algunos giros— con dos claves,
una en cada punta del clip. `AnimationUtils.subclip` y cualquier recorte por
tiempo se quedan sin ninguna y tiran la pista sin avisar. Con el recorte viejo
de `tipeando` la clave del final caía adentro por casualidad; con el nuevo, no,
y cada cuerpo volvía a su esqueleto sin que nadie lo hubiera decidido. El
síntoma fue un ajuste de 0,0° para los cuatro y las manos de Nilo 8,9 cm sobre
el teclado. `recortar` y `copiarPose` se quedan con la última clave de antes
(`claveAntesDelRecorte`).

**La pista de la cadera está en los ejes del glTF.** Blender importa con Z
arriba y el archivo guarda Y arriba: un corrimiento medido en Blender va a la
tabla como (x, z, -y). Sin eso, `--comprobar` daba 135 mm: lo que Nilo se
arrimaba, aplicado hacia arriba.

**En Blender, una acción que no mueve un hueso lo deja donde lo dejó la
anterior.** three devuelve a su lugar lo que el clip nuevo no anima. Las poses
se ponen con `poner_accion`, en `chequear-traspaso.py`.

### Los recortes

`RECORTES`, en `poses.ts`, en cuadros a 30 por segundo. Lo que sigue es de los
clips de Mixamo y queda como historia: `telefono` se retiró.

- **`tipeando`, 59 a 115.** El clip dura 8,25 s (el FBX original, 16,47: el
  `.glb` va al doble de velocidad). La mano derecha va al mouse de 0 a 1,3 s y
  de 4,8 a 6,3 s, y teclea de 1,37 a 4,0 y de 6,33 a 7,8. Fabricio había pedido
  "que sólo teclee": el recorte es el tramo más largo sin mouse, 1,87 s, que a
  0,55 de velocidad son 3,4 s de ciclo. Con el recorte anterior, 120 a 268, la
  costura saltaba 14,6 cm y había dos idas al mouse por vuelta. Ésta también
  saltaba, y se empalma: ver [el bucle empalma](#el-bucle-del-tecleo-empalma).
- **`telefono`, 35 a 268.** Al principio saca el teléfono del bolsillo y al
  final lo guarda: la mano cruza la cadera. En el medio lo sostiene con las dos.
- **`cafe`, 120 a 239.** `Sitting Drinking` arranca parado y se sienta; la
  cadera se estabiliza en el cuadro 120. La pose no está en el repo hoy.

Los bordes caen medio cuadro corridos: los tiempos del `.glb` son de 32 bits y
el cuadro 35 vale 34,9999988. `telefono` arranca en el 35,5 y `tipeando`
incluye el 115. Es igual en los dos caminos, y es lo que se midió.

Después del recorte la cadera vuelve a las horizontales del primer cuadro del
clip entero: en `cafe` camina antes de sentarse y quedaba a 2,41 m del sillón.
Cuál es la vertical se deduce (`ejeVertical`): en los FBX es Y; en los `.glb`,
que pasaron por Blender, es -Z.

### El bucle del tecleo empalma

Cada 3,4 s el clip vuelve del cuadro 115 al 59, y el cuerpo saltaba. Medido en
las cabezas de los huesos, entre la última clave y la primera:

| cm | yemas | antebrazos | cabeza | torso |
|---|---|---|---|---|
| Iván | 4,95 | 3,48 | 4,55 | 1,50 |
| Fabricio | 5,66 | 3,61 | 5,05 | 1,57 |
| Joaquín | 2,41 | 3,51 | 4,52 | 1,41 |
| Nilo | 3,52 | 3,40 | 5,05 | 1,69 |

Lo peor, el dedo medio derecho de Iván y la cabeza. Entre dos claves seguidas
las yemas se mueven 1,2 a 1,6 cm (la mediana) y 3,7 como mucho: el salto es un
tirón que no está en ningún otro lado del clip. **Ningún par de cuadros
coincide**: buscando entre todos los recortes sin mouse, el mejor salta 2,4 cm
y dura 0,78 s; con el largo de éste, ninguno baja de 5.

Así que el recorte lleva **`empalme: 15`**: los últimos 15 cuadros se funden,
con un peso que sube suave (smoothstep), hacia los 15 de antes del cuadro 59,
leídos en el clip entero. La última clave es la primera y la vuelta no se ve.
Los giros se mezclan normalizados y con el signo de la clave propia; los
lugares, en línea recta. Como el ajuste de cada cuerpo es un giro que se
multiplica después y un corrimiento fijo de la cadera, da lo mismo empalmar
antes o después de ajustar.

Después: **0,00 cm** en todos los huesos de los cuatro, y el paso más grande
entre claves sigue en 3,7 cm, así que el empalme no mete un movimiento rápido.
El ajuste se volvió a correr con el empalme: sólo cambió `tipeando` (Joaquín se
arrima 2,5 cm en lugar de 4,0).

Va en `empalmar`, en `poses.ts`, y lo usan los dos caminos. Los tests piden que
la última clave sea la primera en el sitio y en Blender, en cada cuerpo, y que
el empalme no lea antes del archivo ni llegue a la mitad del recorte.

### Lo que queda

- El rig de Nilo: el hombro 59 cm sobre la cadera y un brazo de 44 cm, 20 de
  ellos arriba. Rehacerlo en Mixamo lo deja apoyar las manos en los muslos y
  teclear sin arrimarse 13,5 cm. Ver [Nilo en el sillón](#el-ajuste-un-giro-por-miembro-y-un-corrimiento-de-cadera).
- Los pies de Nilo: ver [los pies juntos](#los-pies-juntos-en-la-foto-quedan-pegados-en-el-rig).

---

## La cara se pierde en la lámina, no en Rodin

*21 de septiembre de 2026.*

El diagnóstico que traía esta spec era que **Rodin regulariza hacia una cabeza
genérica**, y sobre esa idea ya se habían descartado, con evidencia, el
decimado, el normal map, AccuRIG y la resolución de la foto de entrada. Está
mal. Medido con `ver-caras.py` y `comparar-caras.mjs`, **los tres problemas de
la cara pasan en el mismo paso, y ese paso es la lámina generada con IA**. Rodin
reproduce con fidelidad lo que le dan.

### Lo medido

Por cada integrante: la foto real, la lámina que se partió en tres vistas, y el
render del `.fbx` liviano con su albedo puesto.

```
                  píxeles de cara    saturación de la mejilla
Fabricio  foto        454×544              0,375
          lámina      248×230              0,337
          modelo         —                 0,346

Iván      foto        476×553              0,368
          lámina      206×207              0,296
          modelo         —                 0,300

Nilo      foto        386×464              0,608
          lámina      179×184              0,313
          modelo         —                 0,359
```

**La saturación del modelo es la de la lámina, no la de la foto.** En los tres
casos la caída ocurre entre la foto y la lámina, y de la lámina al modelo el
número se queda quieto o sube un poco. Nilo es el caso extremo: 0,608 a 0,313,
la mitad, antes de que Rodin vea nada. El De-light no lava la piel; la lámina sí.

**La lámina le deja a la cara la cuarta parte de los píxeles que ya tenía la
foto.** Son tres figuras de cuerpo entero en una imagen de 2752×1536: a cada
cara le tocan unos 200 píxeles de lado. La foto del celular, con la persona sola
en cuadro, le daba 450. Por eso darle a Rodin un primer plano en alta resolución
no arregló nada: el primer plano era una vista más contra tres que mandaban.

**Y a Fabricio la lámina directamente le cambió la cara.** No es un parecido
peor: es otra persona —otra nariz, otros labios, otro mentón, ojos claros donde
los tiene oscuros—. El modelo v3 la reproduce con exactitud, que es justamente
la prueba de que Rodin hizo bien su trabajo. La lámina de Iván sí lo conserva, y
su modelo se le parece. La de Nilo lo conserva pero le saca los rulos y lo
envejece, y el modelo arrastra las dos cosas.

Es el aviso que esta misma spec ya tenía escrito para Gemini —*"no copia una
cara: genera a alguien inspirado en ella"*— y que se pasó por alto al empezar a
generar láminas.

### Lo que no era

**La geometría de la cabeza está bien.** Después de proteger la cabeza en el
decimado son 17.329 triángulos en Fabricio, y el render de malla gris muestra
nariz, labios, párpados y mentón limpios, sin facetas. La cabeza no se regulariza
hacia nada: está esculpida con detalle, sólo que de la persona equivocada.

**El atlas tampoco es el cuello de botella.** La cabeza se lleva entre el 7,7% y
el 8,7% del UV, que sobre un atlas de 4096 son unos 960×960 píxeles de cabeza. Hay
lugar de sobra; lo que falta es información de entrada.

### Qué hacer

**La corrección es aguas arriba de Rodin y no cuesta un solo crédito probarla.**
La lámina tiene que seguir existiendo —resuelve el fondo, la pose, la ropa
pareja y las manos separadas, que es para lo que se hizo— pero **la cara tiene
que salir de la foto**, no del generador. Antes de pagar la próxima generación se
mira la tira con `comparar-caras.mjs`: si la cara de la lámina no es la de la
foto, no hay reconstrucción 3D que la devuelva.

### Las dos herramientas

```bash
blender --background --factory-startup --python scripts/ver-caras.py -- <modelo>.fbx
```

Deja dos renders de la cabeza con el mismo encuadre: `-textura.png`, el albedo
plano sin una sola luz, que es la cara *pintada*; y `-malla.png`, gris con
`cavity`, que es la cara *esculpida*. Mirarlas juntas dice cuál de las dos falló,
que son arreglos distintos. Imprime además qué parte del atlas se lleva la cabeza.

Va con el transformador de vista en `Standard`. **Con el AgX que Blender trae de
fábrica el número miente**: AgX es una curva de cine que desatura al subir el
brillo, así que le restaba saturación a la piel por su cuenta y el lavado se
contaba dos veces. Medido con AgX, Iván daba 0,197; con `Standard`, 0,300.

```bash
node scripts/comparar-caras.mjs tira.png foto.jpg#0.40,0.30,0.20,0.14#foto ...
```

Pega las caras una al lado de la otra al mismo alto e imprime, por cada una, los
píxeles nativos y la saturación de la mejilla. **Las fotos de iPhone hay que
pasarlas a JPG primero**: sharp lee la cabecera del HEIC y dice bien el tamaño,
pero al decodificar revienta con `bad seek`. El script lo detecta y escribe el
comando que las convierte.

---

## Character Creator 5 y Headshot 3: evaluados, y no hacen falta todavía

*21 de septiembre de 2026.*

La idea era buena: Headshot ajusta un modelo paramétrico de cabeza humana a una
foto en vez de reconstruir geometría libre, así que no puede derivar hacia otra
persona. **Pero resuelve un problema que este proyecto no tiene.** La geometría
de la cabeza ya está bien; lo que entra mal es la imagen. Headshot alimentado con
la misma lámina daría la misma cara equivocada, sólo que con topología de
Reallusion.

Lo que se averiguó, por si se vuelve:

**Está instalado y es trial.** Character Creator v5.13 y Headshot v3.11, los dos
en versión de prueba (`CC5TRIAL`, `HSP3CC5TRIAL`), registrados el 2026-09-20 a
nombre de Fabri. Un trial de Reallusion dura 30 días:
el reloj corre hasta alrededor del 2026-10-20.

**Se puede automatizar, pero no desde acá.** La API existe y es la que usa el
propio script de lote de Reallusion, en
`Bin64/OpenPlugin/HeadShot3Kit/scripts/BatchGenHead.py`:

```python
hs = RLPy2.Headshot3.GetInterface()
hs.CenerateCharacter(imagen, RLPy2.EHSBodyType.Neutral, False, presets, skins, masks)
```

(el nombre del método viene con la errata de fábrica, `Cenerate`). El problema es
dónde va el script: CC5 carga los plugins de `Bin64/OpenPlugin`, que está bajo
`Program Files` y **pide permisos de administrador para escribir**. Sin eso queda
el camino manual, `Script > Load Python` desde la interfaz.

**El esqueleto no es el obstáculo que parecía.** La preocupación era que CC5
exporta como `CC_Base_*` y las poses piden `mixamorig*`. No hace falta remapear
nada: el recorrido ya pasa por Mixamo, que **construye** el esqueleto sobre una
malla sin rig. Lo que saldría de CC5 entraría a Mixamo igual que hoy sale de
Rodin, y los nombres los pone Mixamo.

**Lo que sí sería trabajo de verdad** es que la cabeza de Headshot viene con su
propia topología, sus UV y su textura de piel, que no son las del cuerpo de
Rodin. Pegarlas pide coser el cuello y convivir con dos materiales y un salto de
tono en la costura.

**Conclusión: no se compra ni se gasta el trial todavía.** Primero se prueba la
corrección barata —que la cara de la lámina sea la de la foto— y se mide con
`comparar-caras.mjs`. Si con la cara correcta a la entrada el modelo todavía no
se parece, ahí sí Headshot es el próximo paso y este apunte tiene lo necesario
para arrancarlo.

**`AI Studio` de Reallusion no se evaluó y no parece el camino.** Es una
aplicación Electron aparte (`Program Files/Reallusion/AI Studio`), no un plugin
de CC5, y su versión es de 2025-07. Generar imágenes con IA es exactamente el
paso que introdujo el problema.

---

## Las texturas v3 a la web: qué le toca a cada mapa

*21 de septiembre de 2026.*

Los v3 salen de Rodin con tres mapas en PNG y **unos 15 MB por persona**. El
paso a la web está en `scripts/preparar-texturas-v3.mjs`, que los deja en
`public/models/<quien>-v3/`. No es el mismo script que
`preparar-texturas-gente.mjs`: aquél resuelve un defecto de los v2 —texturas
que Rodin entregaba como JPEG muy comprimido, con la grilla de bloques
dibujada encima— que en los v3 no existe.

```
            origen        web
albedo      3.301 KB       72 KB    WebP con pérdida, q90
normal     10.313 KB      779 KB    WebP SIN pérdida
roughness     897 KB       33 KB    WebP, un solo canal
```

### El lado es 1024 y sale de una medición

`ver-caras.py` dice qué parte del atlas se lleva la cabeza: entre 7,7% y 8,7%
en los tres. Sobre 1024, eso son unos **290 px de cabeza**; sobre 2048, 585.

Hoy alcanza con 1024, y la razón es la de la sección de la lámina: **la imagen
que generó esa textura le dio a la cara 200 px de lado.** Por encima de eso no
hay información, sólo interpolación. El día que la cara entre a Rodin con
resolución de verdad, este número pasa a 2048 y es cambiar una constante.

### El normal map no puede ir con pérdida, y no es cuestión de calidad

Barriendo el normal de Fabricio a 1024 y midiendo el ángulo medio entre la
normal original y la comprimida:

```
q80     79 KB   2,08°        q98    228 KB   1,48°
q90    124 KB   1,71°        q100   257 KB   1,44°
q95    178 KB   1,55°        sin pérdida   779 KB   0,00°
```

De q80 a q100 el archivo se triplica y el error baja medio grado: **se clava en
1,44° y no pasa de ahí.** No es la cuantización. El WebP con pérdida convierte a
YUV con el croma a la mitad de resolución, y en un normal map el croma *son* las
componentes X e Y del vector: lo que se tira se tira antes de que la calidad
entre en juego. Por eso no hay término medio — o sin pérdida, o el mapa no
sirve.

Ese ángulo lo mide el propio script en cada corrida y avisa si pasa de 0,5°, que
es lo que pasaría si alguien le saca el `lossless`.

### Lo que falta, y ya está escrito

**779 KB de normal por persona es el 88% de su peso de texturas**, y como RGBA
son 5,3 MB de VRAM cada uno. La respuesta de verdad es **KTX2 con UASTC**, que
viaja comprimido y además *llega comprimido a la GPU* en vez de descomprimirse.
`scripts/texturas-ktx2.mjs` ya lo hace y ya manda los normales por `uastc`; lo
único que falta es tener `ktx` en el PATH —KTX-Software de Khronos—, que hoy no
está instalado en esta máquina.

*2026-12-01:* ya no hace falta `ktx`. `ktx2-encoder`, en las dependencias de
desarrollo, codifica en wasm; lo usan `publicar-cuarto.mjs` y
`texturas-gente-ktx2.mjs`.

### No se versionan todavía

Los `.webp` no están en el repo: los modelos v3 no están riggeados, así que
`team.ts` no los referencia y serían 2,6 MB de binarios que nadie baja. El
script los regenera en segundos. Cuando los v3 entren a la escena, se agregan
`normalPath` y `roughnessPath` en `src/data/team.ts` —`CharacterModel` ya los
acepta, los dos opcionales— y ahí sí se versionan.

---

## La segunda vuelta de láminas: la cara vuelve, las manos no

*21 de septiembre de 2026, con fotos nuevas y láminas regeneradas.*

Se rehicieron las tres láminas a partir de fotos nuevas, y se sumó por primera
vez **un primer plano de la cara de cada uno** —los cuatro, Joaquín incluido—.
Medido con `comparar-caras.mjs`:

```
                píxeles de cara      saturación de la mejilla
Fabricio  foto      1095×1484              0,332
          lámina     198× 207              0,306
Iván      foto      1379×1826              0,318
          lámina     187× 207              0,307
Nilo      foto      1470×2093              0,404
          lámina     171× 207              0,371
```

**La lámina dejó de robar la cara.** Las tres son ahora la persona: Fabricio
tiene su nariz y sus ojos oscuros, a Iván se le reconoce el ceño y el mentón, y
a Nilo hasta el lunar de la mejilla. Y la piel dejó de lavarse: la caída de
saturación pasó de ser de la mitad —Nilo iba de 0,608 a 0,313 en la vuelta
anterior— a menos del 10%. El de Iván coincide con la foto casi al píxel: RGB
150 115 104 contra 151 115 103.

**Pero la lámina sigue dando 200 px de cara, y eso no lo arregla regenerarla.**
Son tres figuras de cuerpo entero en 2752×1536: el formato mismo le pone el
techo. De ahí que la foto de cara entre como **cuarta vista**, con sus 1100 a
1470 px, que es más de lo que el atlas puede guardar (la cabeza se lleva unos
960 px de lado sobre 4096).

**Esta vez la cuarta vista sí puede servir.** La vez anterior no ayudó porque
las tres láminas traían la cara de otra persona y le ganaban por mayoría a la
única foto de cerca. Ahora las cuatro vistas coinciden en quién es, así que el
primer plano no contradice: sólo agrega resolución.

### Las manos, que siguen siendo el filtro

Mirando las manos **en la lámina**, que es lo que va a ver Rodin:

| | manos en la lámina |
|---|---|
| Iván | **bien** — cinco dedos con fondo entre medio, en las dos |
| Nilo | justo — separados, pero con huecos finos |
| Fabricio | **mal** — una paleta de dos o tres dedos fundidos |

**Y regenerar la lámina no lo va a arreglar.** El generador no inventa dedos que
no ve: la foto de cuerpo de Fabricio los tiene cerrados y pegados, sin fondo
entre medio, así que no hay de dónde sacarlos. Es el mismo callejón que la spec
ya describe para Rodin, un paso antes. Lo que lo arregla es **volver a sacar la
foto de frente con los dedos abiertos**, o las dos tomas de mano de cerca que
pide la sesión de fotos.

### Estado de la entrada, al 2026-09-21

```
            cuerpo    cara      manos     listo para Rodin
Iván          sí       sí        sí            SÍ
Nilo          sí       sí        justo         sí, mirando la vista previa
Fabricio      sí       con anteojos  no        no
Joaquín       no       sí         —            no
```

Dos cosas puntuales por resolver:

- **El primer plano de Fabricio es el único con anteojos puestos**, y la
  decisión es que no van. Hay que repetirlo sin ellos; son diez segundos.
- **Joaquín tiene cara y no tiene cuerpo.** Le faltan frente, perfil y espalda.

Las vistas sueltas que se le suben a Rodin se arman así, y no se versionan:

```bash
blender --background --factory-startup --python scripts/partir-lamina.py -- \
    ~/Downloads/CompletoIvan.jpg ivan --salida origen/laminas
```

Dejan `<nombre>-frente.png`, `-perfil.png` y `-espalda.png`; el recorte de la
foto de cara va al lado como `<nombre>-cara.png`.

---

## Los dedos de más eran del decimado, no de Rodin

*21 de septiembre de 2026, sobre Iván v4.*

Fabricio los vio en el modelo terminado: *"Ivan salió con 2 dedos de más en la
mano izquierda"*. **Rodin no los generó.** Renderizando la misma mano en la
malla densa y en la liviana, con el mismo encuadre:

```
            vértices a 13 cm de la punta del dedo
densa                      5.752
liviana (antes)               86     ← 1,5% de la densa
liviana (ahora)            3.291
```

En la densa la mano tiene cinco dedos limpios y separados. En la liviana quedaba
un muñón facetado: los dedos pasaban a ser prismas de cuatro caras con pliegues
duros entre medio, y esos pliegues de lejos se leen como un dedo más. Es el
mismo síntoma que ya tuvo este proyecto con los cinco LOD superpuestos, llegando
por otro camino.

### Por qué pasaba

**El decimado protegía la cabeza y nada protegía las manos.** Sobre Iván con
45.000 de presupuesto, el reparto era:

```
              antes            ahora
cabeza     28.003 (62,2%)   18.770 (41,7%)
dos manos      sin medir    14.119 (31,4%)
```

Un decimado reparte los triángulos por área, y una mano es **mucha forma en muy
poca superficie**: dos manos son unos pocos centímetros cuadrados contra el
metro y medio del cuerpo. Sin grupo de vértices que las frene se las lleva
puestas, y la cabeza protegida se quedaba con casi dos tercios del presupuesto.

### El arreglo

`hornear-normales.py` ahora protege también las manos, con el mismo mecanismo
del grupo de vértices. Las encuentra sin rig y sin adivinar: **en pose A o T, el
punto más lejano en X de cada lado es la punta de un dedo**, y de ahí sale un
radio. Protección plena hasta 13 cm —la mano entera— y degradado hasta 20, para
que la costura caiga en la muñeca.

El peso es **0,22, más bajo que el 0,5 de la cabeza**, o sea que protege más. Y
cuesta poco en absoluto, justamente porque el área es chica: la cabeza bajó de
28.003 a 18.770 triángulos y sigue por encima de los 17.329 que la spec ya daba
por buenos en Fabricio.

El script ahora imprime los dos números —cabeza y manos— en cada corrida, así el
reparto se ve sin tener que renderizar nada.

**Esto se mira antes de riggear.** `ver-manos.py` pide esqueleto, y en este punto
del recorrido todavía no hay: la malla liviana sale sin huesos y recién después
pasa por Mixamo. El chequeo de acá se hace sobre la malla sola.

---

## El estilo PS1: los cuatro rehechos a mano

*2026-12-16. Piloto con Iván, detrás de `?gente=ps1` (hoy son la omisión y ese parámetro ya no existe). Segunda vuelta el mismo
día: la cara pasó de pintada a foto (ver "La cara es la foto"). El 2026-12-17,
con el sí de Fabri, Joaquín y Nilo (ver "Joaquín y Nilo"); ese mismo día,
Fabricio desde sus fotos y la luz pintada para los cuatro (ver "Fabricio, desde
sus fotos" y "La luz va pintada"). Esa tarde, Iván, Joaquín y Nilo con el
mismo método, desde su v3 (ver "Iván, Joaquín y Nilo, desde su v3").*

Los v3 de Meshy se reconocen, pero se ven generados: 30.000 triángulos de
superficie blanda, una textura de foto (2048 de origen, 512 en el sitio) y manos que nunca terminan de
cerrar. La idea es lo contrario: **pocos polígonos puestos a propósito y el
detalle pintado**, como un juego de PlayStation. La fuente de cada uno es un
`.blend` en `origen/personajes/`, editable a mano; los scripts son la
herramienta, no el resultado.

### Lo que se aprendió de basement

Se leyó su repo (`basementstudio/website-2k25`, sin licencia: se estudia, no se
copia) y la captura `blender/salida/referencia/2026-12-11/b-people.png`.

- **Triángulos.** Cada persona son unos 2.200: cuerpo 1.062, cabeza 484, brazos
  642; con pelo y anteojos, hasta 2.900. Todos comparten un solo `BatchedMesh`.
- **Textura.** El cuerpo, 1024² en WebP de 18 KB; los brazos, 512². Las caras
  van aparte, en un atlas de 2048² con 16 caras de 512 px: **la cara es una
  foto pintada sobre una cabeza de 484 triángulos**, y cada persona elige la
  suya corriendo la UV. Un morph por cara ajusta la forma.
- **Filtrado.** Lineal con anisotropía 16. El grano viene de la pasada final,
  no de la textura; su shader de gente no tiene vértices temblando ni trama.
- **Luz.** Un `ShaderMaterial` propio con una luz direccional falsa y una
  puntual por persona; nada de PBR.
- **Rig y animación.** 65 huesos propios (no Mixamo), cuatro dedos por mano, IK.
  Diez clips de 1,4 a 4,7 s horneados a una textura de matrices a 25 cuadros,
  sin mezcla entre clips. El teléfono y la historieta son mallas en el mismo
  esqueleto.

Sirve como vara de **presupuesto** (2.000 triángulos alcanzan para que alguien
se lea entero a esa distancia) y como prueba de que **la cara es una foto sobre
una cabeza simple, no se modela**. No se toma su atlas de caras —son cuatro—
y de su luz propia se toma una parte: ver "La cara es la foto".

### Lo que hacía PS1 de verdad

Pocos polígonos (un protagonista, 500 a 1.500), texturas chicas —128 o 256 de
lado, de 4 u 8 bits con paleta— **sin filtrar**: se ve el téxel. Sin normal
maps ni brillo: el volumen y las sombras van pintados en el color. Las caras,
pintadas en la textura, a veces con dos o tres versiones. Los vértices
saltaban al píxel entero y la textura se deformaba con la perspectiva; eso ya
lo hace el look PS1 para todo el sitio (`src/scene/ps1.ts`), que viene
prendido: `?sinps1` lo saca.

### El estilo, en números

| | por persona |
|---|---|
| triángulos | **6.000 a 8.000** desde el 2026-12-17 (Iván, 7.134; Joaquín, 6.220; Nilo, 6.101; Fabricio, de sus fotos, unos 7.300); los primeros PS1, armados con anillos, tenían 1.500 a 2.000 |
| textura | **una de 1024²**, color solo, con la luz pintada: la cabeza se lleva un tercio |
| filtrado | el téxel más cercano, como todo el sitio, con el PS1 que viene prendido; con `?sinps1`, lineal, como basement |
| material | uno: una llamada de dibujo por persona, como hoy |
| mapas | sin normal ni roughness |
| huesos | el esqueleto Mixamo de su v3, mismos nombres: sirven las poses y los ajustes |

**Las proporciones salen del v3**, no de una plantilla: la malla nueva se arma
con anillos sobre los huesos y el radio de cada anillo se mide contra la
superficie del v3. Así Iván tiene el alto, el ancho de hombros y el largo de
brazo que ya tenía, y las poses caen en el mismo lugar.

**Las manos tienen cinco dedos**, cada uno con un anillo de cuatro vértices por
falange en los huesos de Mixamo: teclear, la taza y el teléfono necesitan dedos
que se doblen. Una mano son 184 triángulos. basement usa cuatro; acá el
pulgar y el índice se leen en `tipeando` y conviene no perderlos.

**La cara es la del v3, que salió de la foto**, simétrica como en basement: las
dos mitades del cuerpo comparten las UV, así que media cara alcanza. Ver "La
cara es la foto".

**La ropa es la del v3**, plana —la remera de un tono, el short de dos—, y
brazos y piernas son piel lisa. **Salvo los pies**: el v3 está descalzo, y en el PS1 Iván lleva
zapatillas bajas oscuras con medias blancas, que se leen mejor y no piden
modelar dedos de pie.

### Cómo se ve con PS1 y con `?sinps1`

El PS1 viene prendido y suma lo de siempre: el búfer apunta a 540 de alto
(`ALTO_PS1`, redondeado a un entero de pantalla: a 900 de alto queda en 450),
los vértices van al píxel y la textura se lee con el téxel más cercano. La cara
se vuelve de consola. Con `?sinps1` va filtrada, como en basement, y la foto
de la cara se lee sin escalones. El material recibe la luz
del cuarto, pero una parte de su color se ve igual con cualquier luz: ver "La
cara es la foto".

### Las herramientas

```
blender --background --factory-startup --python scripts/modelar-ps1.py -- ivan
blender --background origen/personajes/ivan.blend --python scripts/textura-ps1.py
blender --background origen/personajes/ivan.blend --python scripts/publicar-ps1.py
```

- **`modelar-ps1.py`** arma el `.blend` de cero desde el FBX del v3: medio
  cuerpo con anillos (torso de 12 lados, brazos de 6, piernas de 8, cabeza de
  12), las manos, las zapatillas y el pelo en mechones; pesos rígidos por anillo
  (mitad y mitad en las articulaciones); costuras, UV y el material. El espejo
  se aplica al final y la malla queda con la simetría en X de edición prendida.
  **Pisa el `.blend`**: una vez que alguien lo toca a mano, no se corre más.
- **`textura-ps1.py`** hornea el color del v3 a la textura sin Cycles:
  para cada téxel busca su punto en la malla nueva, tira un rayo hasta el v3 y
  lee su textura (en la cara, de frente). La piel y el pelo quedan tal cual; la
  ropa pasa por la paleta (k-medias) y un filtro que borra téxeles sueltos. Escribe `<quien>-textura.png` al lado del
  `.blend`. También pisa: si se pinta a mano, no se corre más.
- **`publicar-ps1.py`** exporta a `public/models/<quien>-ps1/` igual que
  `pasar-personajes.py` (centímetros, Draco, sin animaciones) y deja la textura
  en WebP; `texturas-gente-ktx2.mjs` la pasa a KTX2.

### Trampas

**Un peso antes del primer hueso caía en el último.** `carpa()` reparte
entre los huesos de una cadena; el ruedo de la remera, a 0,99 m, quedaba debajo
de la cadera (1,00) y el bucle lo mandaba al último tramo: seguía al cuello. Lo
encontró el chequeo del cuarto, porque en la silla gamer la espalda se metía
3,1 cm en el almohadón. Si un pedazo del cuerpo hace algo raro al posar, mirar
primero sus pesos.

**Mixamo lleva el lado en el medio del nombre.** El espejo de Blender da vuelta
los grupos de vértices sólo si el lado está en una punta (`Hand.L`); con
`mixamorig:LeftHand` la mitad derecha seguía al brazo izquierdo y se estiraba
en varillas al animar. Por eso el espejo se aplica y los grupos se renombran a
mano.

**El v3 tiene cáscaras adentro.** Ojos, el cuero cabelludo bajo el pelo, la
remera bajo el short: un rayo que sale del hueso pega primero en ésas. Para la
cabeza y el torso los rayos van de afuera hacia adentro.

**El punto más cercano del v3 no es el de enfrente.** Muestrear con el más
cercano a secas traía el azul del short al muslo y una mancha a la panza. El
color se toma por la normal.

### La cara es la foto

*2026-12-17, segunda vuelta del piloto.*

La primera vuelta tenía la cara pintada a mano a 256: con la luz del estudio
quedaba casi lisa y en los planos de `?camaras=a` no se leía. Fabri pasó las
capturas de basement como vara, y ahí **el cuerpo es simple y la cara es una
foto**. Se rehizo así:

- **La cara sale del v3, que salió de las fotos.** `textura-ps1.py` la proyecta
  de frente (`hacia_la_foto`): con la normal de una cabeza de 276 triángulos los
  ojos caían corridos. Las fotos originales ya no están en la máquina; el v3 de
  Iván las conserva bien (ver "La cara se pierde en la lámina").
- **1024² y la cabeza se lleva un tercio del atlas** (`DENSIDAD` de 7): unos
  230.000 téxeles de 650.000. Media cara alcanza, como en basement.
- **Los rasgos, marcados en la textura.** La foto del v3 es pálida y a 50 px de
  alto se borraba: `marcar()` sube el detalle fino (×2,2) y el contraste con la
  piel (×1,25), sólo en la piel de la cara.
- **La ropa plana y la piel lisa.** La remera de un tono, el short de dos;
  brazos y piernas, piel pareja (el v3 traía vello en manchas).
- **El flequillo, cuatro mechones anchos** que caen a un costado, del tono del
  pelo de la cabeza. Seis finos iguales se leían como una fila de dientes.
- **Con el téxel más cercano**, como el resto del estudio con el PS1 que viene
  prendido; con `?sinps1`, filtrada como basement.
- **Menos sombreado.** El material de un PS1 lleva su color como emisión:
  `LUZ_PROPIA_PS1` (`?propia=` lo prueba) se ve igual con cualquier luz y el
  resto la recibe del cuarto, así que no se suma brillo. Hasta el 2026-12-17
  valía 0,25: con 0,35 y 0,6 la remera clara se quemaba y la cara se lavaba;
  con 0 la mitad de la cara queda en sombra. Desde que la luz va pintada vale
  0,6 (ver "La luz va pintada").

**El contraste no se pudo medir limpio.** Se probó el percentil 5 contra la
mediana dentro de una caja en la piel de la cara: mezcla el sombreado con los
rasgos (sin luz propia da más "contraste" porque media cara está oscura) y en
la isla la caja se iba al fondo. El nivel se eligió mirando las capturas.

**La cara mide unos 50 px de alto** en el sillón (352 px/m) y en la isla
(409 px/m): la de basement, en planos parecidos, también. Con PS1, a 900 de
alto, son unos 25 píxeles del búfer (de 450).

### Joaquín y Nilo

*2026-12-17, con el mismo recorrido que Iván. Retirado esa tarde, con los
anillos de los tres: ver "Iván, Joaquín y Nilo, desde su v3".*

**Lo que cambia de uno a otro vive en `scripts/ps1_ropa.py`**: la manga
(corta o larga), el largo de la pierna (short o pantalón), los pies (las
zapatillas pintadas de Iván, que en el v3 está descalzo, o lo que trae el v3),
cuántos tonos se queda cada prenda, cuánto se marcan los rasgos y los mechones
del pelo. Los dos scripts lo leen; la geometría de todo lo demás es la misma.

- **Joaquín**: remera con el estampado y short. La remera va con la foto tal
  cual (`tonos` 0): aplanada a pocos tonos, el amarillo de la cara del
  estampado se perdía en el crema, y es lo que más lo identifica. Los rasgos
  se marcan menos (×1,5 y ×1,1): tiene barba de unos días y la nariz se volvía
  un agujero. El pelo es lacio y corto: cuatro mechones de flequillo y dos en
  la nuca; los costados ya los da la cabeza, y un mechón ahí se abría como una
  oreja.
- **Nilo**: camisa de manga larga y pantalón ancho, con los zapatos del v3. El
  flequillo es recto y termina arriba de los anteojos, y los costados le tapan
  las orejas: un casco, como en las fotos. Los anteojos son los del v3,
  pintados en la cara.

**A los dos les faltaban dedos.** Se riggearon en Mixamo con un solo dedo por
mano (33 huesos; Iván tiene 65). `modelar-ps1.py` les injerta el pulgar, el
medio, el anular y el meñique de Iván, puestos en su mano y a su escala
(`injertar_dedos`). Las poses son clips de Mixamo con los cinco dedos, así que
en el PS1 los dedos de los dos ahora se doblan; en el v3 no.

### Fabricio, desde sus fotos

*2026-12-17, segunda vuelta.* La primera salió de anillos, como los otros
tres, con la cabeza proyectada de sus fotos. Fabri la vio en producción y no
se parecía: cara chata y roja, cuello largo y fino, la musculosa con flecos
blancos, manos de garra y zapatillas de caja. **Se rehízo retocando su malla
de Rodin en lugar de armar una de cero**, y el color sale entero de sus fotos.

```
blender --background --factory-startup --python scripts/modelar-de-fotos.py -- fabricio
blender --background origen/personajes/fabricio.blend --python scripts/textura-de-fotos.py
blender --background origen/personajes/fabricio.blend --python scripts/publicar-ps1.py
```

`modelar-ps1.py` y `textura-ps1.py` se niegan a correr con él
(`metodo='fotos'` en `ps1_ropa.py`).

**La forma, `modelar-de-fotos.py`.** Parte de
`origen/modelos/fabricio-v2/fabricio-t.fbx` (su v2 en T, con los pesos de
Mixamo) y lo importa como `modelar-ps1.py`: a metros y con los ejes de Iván.

- **Lo suelto y los pies, afuera.** Las piezas que no tocan el cuerpo y todo
  lo que queda debajo de `corte_pies` se borran: ahí van las zapatillas nuevas.
- **La cara.** Rodin le pegó los anteojos a la cara: la frente salía tanto
  como la punta de la nariz y había un plano de vidrio encima de los ojos. De
  las cejas para arriba la cara se limita a `frente` (en y, con una curva de
  0,9·x² hacia los costados), los ojos se hunden 7 mm y los párpados se
  alisan: si no, sus rayas se veían a través del vidrio.
- **Piernas y brazos con músculo.** Debajo del short, el v2 tenía el jean;
  en los brazos, la manga. Cada corte se lleva por altura al ancho y al fondo
  de la tabla (`piernas`, `brazo`), con una rampa de 4 cm desde la axila.
  Hasta el 2026-12-17 sólo se achicaba y los brazos quedaban como fideos: Fabri
  lo pidió corpulento, armado pero normal. Ahora también engorda, hasta
  `ENGORDE_MAXIMO` (×1,7). La tabla pide hombro de 15 cm, bíceps de 13, el antebrazo de 10
  bajo el codo y la muñeca de 6; la pantorrilla, de 13,6.
- **El decimado cuida cara y cuello**, hasta `triangulos` (5.220; sin las
  manos de Rodin y con las nuevas, el cuerpo queda en 6.181). Un
  grupo de vértices en el decimado no es una lista de protegidos: con peso 0 el
  vértice queda trabado y con 1 decima libre. Invertido, la cabeza
  quedaba entera y el resto se deshacía. Lo que se cuida va con `cuidar`
  (0,3) y lo demás con 1; y entre una prueba y otra hace falta `dg.update()`
  antes de contar triángulos.
- **Las manos son modeladas** (tercera vuelta, el mismo día). Las de Rodin
  tenían dos dedos cortos de más y huesos más largos que los dedos, que pasaban
  entre dos: con cualquier pose se cerraban en garra. `esqueleto_de_mano` pone
  los huesos con las medidas de la mano de quien mide 1,86 m hasta `HeadTop_End` (`NUDILLOS`, `FALANGES`,
  `PULGAR`, a escala de su altura) y `coser_manos` corta el antebrazo con un
  plano 5 cm antes de la muñeca (`CORTE`) y cose ahí, en la misma malla, una
  palma de anillos de diez que arranca del contorno del corte, se ensancha a
  los nudillos y se redondea sobre ellos. Cada dedo son anillos de seis con la
  yema redonda (`GROSOR`), con el peso repartido en cada nudillo; nacen
  adentro de la palma. La muñeca dobla en los primeros anillos: el peso pasa
  del antebrazo a la mano de a poco. Son unos 1.080 triángulos las dos.
- **El pelo, también.** El de la foto, pintado sobre el cráneo liso, era un
  casco sin forma. `pelo` arma una cáscara sobre el cuero, por columnas
  alrededor de la cabeza: el borde a la altura de `pelo.borde` (de 1,795 m
  adelante a 1,645 en la punta de la nuca), un volumen que crece con la altura
  (los costados quedan al ras, rapados; arriba despega 2 cm), mechones sueltos
  arriba y un borde de puntas desparejas en dos filas: largas en el flequillo,
  que se peina un poco a un costado, y cortas en el resto. Una pollera hacia
  adentro tapa el hueco del borde. Cada mechón es un triángulo solo: el
  material es de dos caras. 461 triángulos.
- **Zapatillas y anteojos, aparte.** Las zapatillas son 18 secciones con la
  suela, la capellada de superelipse, la punta levantada y las puntas cerradas;
  siguen a `Foot` y `ToeBase`. Los anteojos son tubos cuadrados: los vidrios
  curvados hacia atrás, de 3 × 4 mm y gris verdoso (no negro puro, que se leía
  como un antifaz), apoyados 7 mm delante de la cara, el puente sobre la
  nariz y las patillas 4 mm afuera de la cabeza; siguen a `Head`. Los mide
  `anteojos` en las fotos.
- **Las costuras de UV van por región** (parte del cuerpo y lado, según la
  normal), y la cara es una sola isla. Cada región tiene su densidad
  (`DENSIDAD`): la cara 9 veces el promedio, el cráneo 1,6, las manos 1,6, el
  pelo 2. El
  atlas se usa al 61% (la primera vuelta, al 32%) y la cabeza tiene 138.000 téxeles.

**El color, `textura-de-fotos.py`.**

- **Cuatro fotos**: frente, los dos perfiles y espalda. Cada una dice hacia
  dónde va su u (`eje`) y a qué lado mira (`mira`). El cuerpo se registra con
  una recta; **la cabeza, por puntos** (`cabeza_v`): coronilla, cejas, ojos,
  nariz, boca, mentón y base del cuello, medidos con una grilla. La foto de
  frente tiene la cabeza inclinada y una recta no alcanzaba. En la de frente
  también se miden el borde de arriba y de abajo de los anteojos: así los
  pintados caen en los de verdad.
- **Cada téxel pesa cada foto** por (n·mira)³ y sólo si la foto lo ve: un
  rayo hasta la cámara contra el propio cuerpo. La pared (poco color y clara)
  no cuenta. El vidrio de su ojo izquierdo trae un reflejo verde: ahí se lee el
  otro ojo, espejado.
- **Brazos, manos y piernas van con piel lisa** (el 40% de la mediana
  de los brazos en la foto y el 60% de la del cuello; `piel`, si la foto no
  muestra brazos). De las fotos traían piso y pared: las fotos de cuerpo
  entero no registran bien un brazo en T.
- **La ropa se pinta.** La camiseta de verdad tiene marcas, y el sitio no las
  lleva. `musculosa` dibuja la sisa en curva, el escote, los paneles de los
  costados y los vivos blancos de 1,2 cm con su línea del medio; el número
  sale de `estampados-ps1.mjs` (el 23 adelante; OT y el 23 atrás).
- **La cara**: el detalle fino se marca ×1,45 (`detalle_cara`), porque
  proyectada y filtrada se lavaba; los ojos y la boca, ×1,4 más contra un
  desenfoque ancho (`contraste_rasgos`), porque en el sitio la cara mide unos
  30 píxeles. La boca baja de saturación y debajo del
  mentón se funde con el cuello. Las patillas de los anteojos de la foto
  quedaban pintadas al costado de la cara: en esa franja, lo oscuro toma la
  piel de alrededor. Y la piel de la cara se lleva al tono de los brazos,
  porque salía más rosada; con la luz ya pintada, la de frente toma el matiz
  del brazo de frente y queda un 18% más oscura (`OSCURECER_CARA`), porque mira a las lámparas y
  en el sitio se aclaraba más que el brazo.
- **El pelo modelado** toma el tono del pelo de las fotos, más oscuro y menos
  rojizo, con sus luces acotadas (sin el brillo ni la piel que asoma), y vetas
  que salen de la coronilla.
- **La luz va pintada**, como en los otros: oclusión con doce rayos, una luz
  de arriba y una caída hacia abajo. A la piel de la foto se le pinta sólo la
  oclusión, porque la foto ya trae su luz.

**Las fotos no están en el repo.** Son de una persona: viven en
`blender/fotos/fabricio/`, que no se versiona. Sin ellas,
`textura-de-fotos.py` no corre; el `.png` que dejó sí está.

**La postura es suya.** En el sillón el clip de Mixamo lo dejaba derecho como
un muñeco, y tecleando, con los hombros arriba. `POSTURA`, en
`ajustar-poses.py`, le suma por pose giros de columna, cuello y clavículas, y
un corrimiento de cadera: en el sillón se sienta 22 cm más atrás, contra el
respaldo, echado: la espalda baja 12° atrás y la alta 6° encorvada hacia
adelante. Con toda la columna echada atrás los hombros quedaban lejos: las
manos se iban a la cadera con los codos abiertos, en jarra. Encorvado, los
brazos caen al costado y las manos descansan en la falda. Tecleando, baja las
clavículas 7°. Esos giros van a la tabla con los demás.
Recostado, la mano tiene que ir más atrás para apoyar en el muslo
(`PANZA_ATRAS_RECOSTADO`, 30 cm): con el tope de siempre se iba a la panza.
Con `codo_en_el_muslo` el codo se pide un antebrazo atrás de la muñeca y apenas
afuera (`CODO_AFUERA`), y la mano se corre `MANO_ADENTRO` del eje del muslo hacia adentro, a la falda.

**Dos trampas del v2 de Rodin**, que no tienen los de Meshy:

- **Viene en centímetros**, con el esqueleto a 0,01. `publicar-ps1.py` cuenta
  con metros: la cadera quedaba a 93 m en el `.glb`, el ajuste de poses la
  corría 80 m y doblaba piernas y brazos 90° para compensar. `a_metros()`
  aplica la escala al importar.
- **Los ejes de reposo no son los de Mixamo en T.** Al subirle los brazos de
  la A a la T, a la mano y los dedos les quedó el giro de reposo hasta 41°
  torcido, y las poses son giros locales: el mismo clip los dobla para otro
  lado. `igualar_ejes()` (`ejes='ivan'`) les pone a todos los huesos el eje de
  Iván, antes de armar la malla.

### Iván, Joaquín y Nilo, desde su v3

*2026-12-17, cuarta vuelta.* Los tres salían de anillos con la cara de la
foto proyectada. Se rehicieron con el método de Fabricio, pero desde su v3 de
Meshy (`base='v3'` en `ps1_ropa.py`): ya trae la cara, el pelo, la ropa y
el color. En las fotos de cuerpo entero la cara mide 70 a 100 px, menos de lo
que el v3 ya tiene. Las manos, el músculo y las zapatillas salen como en Fabricio.

```
blender --background --factory-startup --python scripts/modelar-de-fotos.py -- ivan
blender --background origen/personajes/ivan.blend --python scripts/textura-de-fotos.py
blender --background origen/personajes/ivan.blend --python scripts/publicar-ps1.py
```

**Van los tres en orden.** `textura-de-fotos.py` borra al terminar el color
del v3 y su copia (pesaban 9 MB en el `.blend`): para volver a pintar, primero
se modela. `modelar-ps1.py` y `textura-ps1.py` ya no tienen a quién armar:
se niegan a correr con los cuatro (`metodo='fotos'`). `modelar-de-fotos.py` usa
sus funciones.

**La forma.**

- **El FBX del v3 viene partido** en las costuras de UV, en 4.677 piezas. Se
  suelda antes de buscar piezas sueltas, o se borraba casi todo.
- **Lo de adentro, fuera** (`sin_capas`). El v3 trae capas: el cuerpo bajo la
  ropa, el cuero bajo el pelo, el jean dentro de la camisa. Al decimar
  asomaban y tapaban la oclusión pintada: manchas en la remera y en la nuca.
  Una cara queda sólo si desde alguna dirección de afuera es lo primero que
  se ve: 120 repartidas en la esfera, sin las de abajo y empinadas. Se mira su
  centro y cerca de cada esquina, de frente y no de refilón. Desde abajo no: por ahí se veía el jean
  dentro de la camisa de Nilo, y al decimar el ruedo se acortaba y lo dejaba
  afuera.
- **Los bordes de la ropa se cuidan al decimar**: donde el color del v3 salta
  entre dos vértices vecinos (la remera contra el short) y donde termina una
  prenda suelta (el ruedo).
- **La cara se mide en el v3**: la coronilla (`HeadTop_End`) corre las alturas
  de Fabricio, y la punta de la nariz da el plano de la cara.

**El color** (`main_v3`).

- **Del v3, por cercanía y no por su UV.** Llevar la UV del v3 a través del
  decimado no sirve: un triángulo colapsado junta dos islas y pinta pedazos de
  otro lado. `modelar-de-fotos.py` guarda una copia del v3 soldado y sin
  decimar. Cada téxel tira un rayo desde 1,2 cm afuera por su normal y toma el
  color de lo que toca. Si no toca nada, como un triángulo grande que puentea
  dos prendas, prueba desde 6 cm; si tampoco, toma el punto más cercano.
- **La piel, lisa y de un tono**: el de los brazos de frente, mezclado con el
  del cuello. Se elige por el color sólo en las piernas y bajo el short: en el
  torso, la remera clara con sombra o el estampado amarillo pasaban por piel.
  El brazo es piel desde `piel_desde`, donde termina la manga. De un tatuaje
  (`tatuajes`) queda la tinta: lo bastante más oscuro que la piel.
- **Las marcas de terceros, fuera** (`marcas`): cada caja toma la tela de
  alrededor. Van después de la piel, para no tocar la que cae en la caja. Lo
  que Meshy copió donde no iba sale igual: la carita de Joaquín estaba también
  en la espalda, y a Iván le dejó una mancha azul ahí.
- **La cara, los rasgos y la luz, como en Fabricio**, y el matiz de la cara al
  del brazo. El cuello que cae en el torso va con la cara: si no, hay un corte
  en el cuello de la camisa.

**Cada uno.**

- **Iván**: remera gris, short azul y las zapatillas blancas de Fabricio; en
  las fotos está descalzo. La cara es la del v3, que ya se reconoce: su primer
  plano no hizo falta.
- **Joaquín**: la remera con la carita amarilla, sin el texto de abajo ni la
  etiqueta. Short negro, sin el logo. Ojotas: el pie liso y la suela pintada,
  porque las del v3 salían sucias. El tatuaje del antebrazo izquierdo queda.
- **Nilo**: camisa azul arremangada, jean claro ancho y los zapatos del v3.
  Los anteojos son los del v3: unos modelados encima flotaban delante de la
  cara.

**Lo que no se pudo.** La tira de las ojotas de Joaquín casi no se ve: los pies
del v3 son chicos y torcidos. El tatuaje del antebrazo de Nilo no está en el
v3, y no se inventó uno.

### La luz va pintada

*2026-12-17, para los cuatro* (Fabricio, en `textura-de-fotos.py`). La vara son los juegos de la época: el volumen,
los pliegues y la oclusión van en el dibujo. `pintar_luz()` en
`textura-ps1.py`:

- **Oclusión**: diez rayos por téxel (uno de cada cuatro, y se rellena) contra
  el cuerpo en reposo, hasta 25 cm. Salen 2 cm afuera: con pocos polígonos la
  normal suavizada mira a la cara vecina y el rayo se tapaba solo, en manchas.
- **Una luz de arriba y de frente**, simétrica porque el cuerpo es espejado, y
  abajo un poco más oscuro.
- **En la cara, la mitad, y sólo oscurece**: la foto ya trae su luz, y
  aclararla la lavaba. En lo demás aclara hasta un 5%, sin quemar lo blanco.
- **Colores saturados** (×1,3), sólo en la ropa: la piel saturada se volvía naranja.
- **Costuras** (`detalles()`, `detalles` en `ps1_ropa.py`): una banda más
  oscura en el cuello y los bordes de manga y remera, y a Nilo la tira de
  botones de la camisa, al medio, que el espejo no rompe.

Con la luz en la textura, `LUZ_PROPIA_PS1` sube a **0,6**: la del cuarto
asienta al cuerpo y no le lava la cara. Contra 0,25 se nota poco: en el sillón
la cara queda menos en sombra; en la isla, igual. Ahí la cara de Iván se ve
pálida y fría con cualquier valor: es la luz del cuarto sobre la isla, no el
material, y la maneja la pasada final.

### Los PS1 son los únicos

Desde el 2026-12-17 el sitio los usa en lugar de los v3 (lo decidió Fabri).
Hasta el 2026-12-26 `?gente=v3` mostraba los de antes. Los ajustes de pose van
por `modelPath`, en `ajustes-de-pose.json`.

### Mixamo se usa, no se reparte

Adobe deja usar sus animaciones gratis en un proyecto, comercial o no, pero no
distribuir los archivos sueltos. En un repo que se va a poder ver, un clip de
Mixamo se baja suelto. Por eso no se versiona ninguno: ni en `public/`, ni en
`origen/`, ni como acción adentro de un `.blend`, que fue donde aparecieron los
últimos. Las poses se hacen a mano, con `poses-mpfb.py` y `secuencias-mpfb.py`.
Que los huesos se llamen `mixamorig*` no trae nada de Mixamo: es el rig
`mixamo` de MPFB, con esos nombres.

### Medido

*Iván, 2026-12-17, GTX 1050 Ti, 1600 × 900, contra `pnpm run preview`.*

| | v3 | PS1 |
|---|---|---|
| triángulos | 31.073 | **1.596** |
| `.glb` | — | 32 KB |
| textura | 512², KTX2 | **1024²**, KTX2 de 518 KB (WebP sin pérdida de 348 KB) |

Por partes: cuerpo 680, cabeza 276, cada mano 184, los pies 140 y el pelo, en
once mechones, el resto.

| sitio | fps | llamadas | triángulos por cuadro | VRAM |
|---|---|---|---|---|
| v3 (hoy `?gente=v3`) | 60,1 | 28 | 261.976 | 29,0 MB |
| Iván PS1 | 60,2 | 28 | 232.499 | 30,0 MB |
| Iván PS1 con el look PS1 (entonces `?ps1`; hoy la omisión) | 60,1 | 28 | 232.499 | — |

**Con tres en 1024² no entra.** La textura de Iván sube 1 MB contra su v3 de
512; con Joaquín y Nilo igual, los tres PS1 medían **32,0 MB de 32**. Ellos dos van
en **1024 × 512**: el mismo ancho y la mitad de alto, con el téxel cuadrado (las
islas se estiran en v antes de acomodarlas y no se giran). La cabeza de cada
uno queda en unos 90.000 a 100.000 téxeles; la de Iván tiene 230.000; en pantalla la cara
mide unos 50 px de alto y no se ve la diferencia. Iván sigue en 1024², como se
aprobó.

*Los tres, 2026-12-17, mismo equipo y mismo servidor.*

| | Joaquín | Nilo |
|---|---|---|
| triángulos | 1.530 | 1.529 |
| `.glb` | 32 KB | 32 KB |
| textura | 1024 × 512, KTX2 de 313 KB | 1024 × 512, KTX2 de 288 KB |

| sitio | fps | llamadas | triángulos por cuadro | VRAM |
|---|---|---|---|---|
| v3 (hoy `?gente=v3`) | 60,2 | 28 | 261.976 | 29,0 MB |
| los tres PS1 (hoy la omisión) | 60,1 | 28 | 173.541 | **30,7 MB** |
| los tres PS1 con el look PS1 (entonces `?ps1`; hoy la omisión) | 60 | 28 | 173.541 | — |

Fabricio seguía v2 en los dos casos.

*Los cuatro, con la luz pintada, 2026-12-17, mismo equipo y mismo servidor,
con Blender cerrado.*

| | Fabricio |
|---|---|
| triángulos | 1.602 (los parches del número, 48) |
| `.glb` | 33 KB |
| textura | 1024 × 512, KTX2 de 331 KB |

Con la luz pintada las texturas pesan más en KTX2 (Iván, 750 KB; Joaquín, 371;
Nilo, 396): hay más detalle que comprimir. En la placa miden lo mismo.

| sitio | fps | llamadas | triángulos por cuadro | VRAM |
|---|---|---|---|---|
| v3 (`?gente=v3`) | 60,1 | 28 | 261.976 | 29,0 MB |
| los cuatro PS1 (la omisión) | 60,1 | 28 | 142.639 | **31,0 MB** |
| los cuatro PS1 con el look PS1 (entonces `?ps1`; hoy la omisión) | 60 | 28 | 142.639 | — |

Entra con 1 MB de aire. Un quinto cuerpo, o Iván en 1024² con otra textura más,
ya no: el próximo que suba va a 1024 × 512, o baja Iván. (Fabricio subió a
1024² al salir de sus fotos: la medición de abajo es la que vale.)

*Fabricio de fotos, 2026-12-17, mismo equipo, contra `vite preview`. La
tercera vuelta, con manos y pelo modelados y músculo.*

| | Fabricio |
|---|---|
| triángulos | **7.942** (cuerpo 6.181 con las manos, pelo 461, zapatillas 936, anteojos 364) |
| `.glb` | 79 KB |
| textura | **1024²**, KTX2 de 800 KB (WebP sin pérdida de 363 KB) |

| sitio | fps | llamadas | triángulos por cuadro | VRAM |
|---|---|---|---|---|
| los cuatro PS1, Fabricio de fotos | 60,1 | 29 | 148.755 | 14,9 MB de la escena, 9,2 de proyectos |

*Iván, Joaquín y Nilo desde su v3, 2026-12-17, mismo equipo, contra `vite preview`.*

| | Iván | Joaquín | Nilo |
|---|---|---|---|
| triángulos | 7.134 (zapatillas 936) | 6.220 | 6.101 |
| `.glb` | 76 KB | 79 KB | 73 KB |
| textura | 1024², KTX2 de 967 KB | 1024², KTX2 de 900 KB | 1024², KTX2 de 964 KB |

| sitio | fps | llamadas | triángulos por cuadro | VRAM |
|---|---|---|---|---|
| los cuatro PS1 de fotos | 60,1 | 29 | 163.555 | 16,3 MB de la escena, 9,2 de proyectos |

Los cuatro en 1024² entran con aire: el tope de 1024 × 512 de abajo era de
antes de que `medir-vram.mjs` contara por contexto. Las poses, a 0,00 mm, y
nadie atraviesa nada en el cuarto.

`medir-vram.mjs` cuenta desde `949d690` por contexto: los 31,0 MB de arriba
no se comparan con éstos. En la escena, la textura de Fabricio en 1024² suma
unos 0,7 MB contra la de 1024 × 512.

El ajuste de poses: tres poses, nadie se atraviesa, `--comprobar` 0,00 mm con
los cuatro cuerpos. El chequeo del cuarto con los cuatro PS1 en los cuatro
puestos: nadie atraviesa nada.

Para que ajustar a uno no borre el ajuste de otro, `preparar-cuarto.mjs` escribe
también `vigentes.json` con todos los cuerpos que el sitio puede mostrar, y
`ajustar-poses.py` conserva el de cada uno:

```
node scripts/preparar-cuarto.mjs
blender --background --factory-startup --python scripts/ajustar-poses.py -- ivan
node scripts/preparar-cuarto.mjs
blender --background --factory-startup --python scripts/ajustar-poses.py -- --comprobar
```

`?gente=antes` muestra a la gente con la luz pareja de antes (`luz.ts`).

El `.ktx2` de un PS1 va sin RDO y con la calidad UASTC más alta: la cara entera
cabe en unos pocos cientos de píxeles y el RDO le corre los rasgos.

---

## Los cuatro sobre MPFB

*2026-12-18. Empieza por Fabricio; Iván, Joaquín y Nilo esperan su OK.* Fabri
pidió que cada uno quede igual a sus fotos y medido: altura, contextura, cara,
pelo, ropa, zapatillas y manos. Con un cuerpo retocado de Rodin no se llegaba:
cada arreglo de la cara rompía otra cosa, y las manos nunca cerraban. Ahora el
cuerpo sale de **MakeHuman**, que es anatomía de verdad con medidas que se
pueden mover, y todo lo demás se mide en las fotos.

### De dónde sale y con qué licencia

- **MPFB 2.0.18**, la extensión de MakeHuman para Blender, bajada de
  extensions.blender.org. Su código es GPL-3. Sólo corre en Blender: en el
  sitio no hay una línea de MPFB, y lo que publicamos es nuestro modelo, no
  su código.
- **Los assets del sistema, CC0**: `makehuman_system_assets_cc0.zip`, de
  files.makehumancommunity.org. Incluyen la malla base, los targets, la piel y
  los ojos. Se usa sólo eso. Los assets de la comunidad tienen otras licencias y
  no entran.
- Lo demás es nuestro: el pelo, la ropa, los anteojos, las zapatillas, la taza
  y el mate se arman por código en `vestir-gente.py` y `poses-mpfb.py`. Los
  tatuajes y los estampados son PNG propios, en `origen/personajes/`.

Las fotos de cada uno están en `blender/fotos/<quien>/` y **no se versionan**:
son fotos de personas.

### El recorrido

```
blender --background --python scripts/calce-cara.py -- fabricio      (lo que imprime va a gente_mpfb.py)
blender --background --python scripts/armar-gente.py -- fabricio fabricio-cara.blend
blender --background --python scripts/vestir-gente.py -- fabricio
blender --background --python scripts/hornear-gente.py -- fabricio
blender --background origen/personajes/fabricio.blend --python scripts/publicar-ps1.py
```

Las medidas de cada uno están en `gente_mpfb.py`. Los cuatro scripts las leen
de ahí y no tienen números propios de nadie.

1. **`armar-gente.py`, el cuerpo.** Aplica los macros de MakeHuman (sexo,
   edad, músculo, peso, proporciones) y los targets de la cara, y escala a la
   altura sin pelo. Usa el esqueleto `mixamo` de MPFB, con sus pesos, para que
   los nombres de hueso sean los que leen las poses del sitio.
2. **`vestir-gente.py`, encima del cuerpo.** El pelo, los anteojos, la
   musculosa, el short, las medias y las zapatillas, en alta.
3. **`hornear-gente.py`, al cuerpo de pocos polígonos.** Pinta cada pieza, la
   reduce, despliega todo en un atlas de 1024² y hornea en Cycles el color con
   la luz pintada, como los PS1 de antes. Con `--alta` deja sólo el pintado en
   alta, para revisar.
4. **`publicar-ps1.py`, al sitio.** Aplica el detalle de manos y vestuario
   en la copia de exportación antes de unir las piezas.

### Detalle de los cuatro en la exportación

El archivo editable y su PNG siguen siendo el punto de partida. Cada
publicación parte de esa base para que el relieve no se acumule.
`detalle_manos.py` subdivide aristas interiores de un mismo dedo e interpola
UV y pesos. Redondea los cantos de los dedos y da volumen al dorso de los
nudillos y a las puntas, con un eje propio para el pulgar. Las zonas de
apoyo quedan libres. `detalle_vestuario.py` trabaja respecto del esqueleto
en reposo para perfilar bíceps, antebrazos, rodillas y gemelos.

La ropa se subdivide una vez. El pliegue de cintura, axila y pernera
tiene hasta 7 mm de relieve. La misma función marca la luz de la cresta
y la sombra inferior en el atlas de 1024². La camisa de Nilo suma una
tapeta con botones y su jean se pliega en la rodilla y el tobillo. La
musculosa conserva los vivos y las remeras conservan los estampados.
El relieve y el color viajan con una sola malla y un solo material.

### Tatuajes de Fabricio

Los dos dibujos del antebrazo van en **el derecho**. La espada corre por
el lado del codo, con la punta hacia la muñeca. Del lado del pulgar están
la abeja y las líneas que siguen por el dorso de la mano. En el cuello,
«Purpose» baja letra por letra a la derecha y la daga cae desde atrás de
la oreja izquierda. El dibujo del hombro se conserva en la piel de base.

`node scripts/estampados-ps1.mjs` dibuja las máscaras de tinta a partir de
trazos propios. Al publicar `origen/personajes/fabricio.blend`, Blender
las ubica en la piel en reposo según los huesos y las pasa al mismo atlas
de 1024². Así el dibujo cruza las costuras de las UV y acompaña la muñeca
sin otra malla ni otro material. Para retocarlo alcanza con regenerar las
máscaras y ejecutar `publicar-ps1.py` sobre ese archivo.

### Movimiento de los cinco clips propios

Después del ajuste de suelas, ejecutar una sola vez
`node scripts/movimiento-natural.mjs <poses-base> <salida-nueva>`.
Los originales con los pies corregidos están en `public/models/poses` del
commit `4cbeac0`. Copiar de la salida a esa misma estructura de carpetas
únicamente los cinco GLB generados. Para rehacerlos desde cero, la entrada
es el resultado de las secuencias con sus objetos y pies ya ajustados.

Con esas cinco poses y los cuerpos PS1 ya publicados, aplicar una sola vez
`node scripts/agarre-cafe.mjs public/models/poses/fabricio/pose-cafe.glb blender/salida/cafe-ajustado.glb`
y `node scripts/agarre-mate.mjs public blender/salida/mates-ajustados`.
Reemplazar el café de Fabricio y los dos `pose-viendo.glb` por esas salidas.
Al regenerar el mouse, pasar el original recién comprimido por
`node scripts/apoyo-mouse.mjs public/models/objetos/prop-mouse.glb blender/salida/mouse-ajustado.glb`
y publicar la salida como `prop-mouse.glb`. Repetir la preparación del cuarto
y los controles de contacto después de copiar los archivos.

Iván mira el teclado y relee en la pausa. Nilo acompaña las curvas con
la cabeza. Ambos levantan los dedos en las pulsaciones existentes.
Fabricio sigue el café y relaja la mano libre al caminar. Joaquín desvía
la mirada entre cebadas. La respiración reparte la flexión entre las
vértebras y devuelve la orientación del pecho antes de llegar a los brazos.
Los dos clips del mate estiran el tiempo cerca de 5,55 s en todas las
pistas a la vez. Conservan la duración, los agarres y la unión del bucle.
`gestos.test.ts` mide giro y variación de velocidad en segundos reales.

Al comprobar el ajuste, `ajustar-poses.py -- --comprobar` lee
`propios.json`. Para cada clip propio compara la animación directa, igual
que el sitio. Para el resto aplica la tabla de poses compartidas.
`ver-manos.py` usa por omisión los cuatro archivos de `preparar-cuarto.mjs`
y despeja la animación en la copia de prueba antes de flexionar los dedos.

### La cara se calza contra la foto

`calce-cara.py` busca los targets de la cara que llevan los rasgos de MakeHuman
al lugar donde están en una foto de frente:

```
blender --background --python scripts/calce-cara.py -- fabricio [--json puntos.json]
```

En la foto se marcan a mano las pupilas, las comisuras, el borde de los labios,
el fondo y las aletas de la nariz y el mentón, y el contorno de la cara se lee
fila por fila, de la piel al fondo (`calce` en `gente_mpfb.py`). En el modelo,
los mismos puntos salen de la malla: los labios y las orejas son grupos de
MakeHuman; la nariz, lo que mueve su target de subir. Todo se mide en
distancias entre pupilas, desde el medio de los ojos y con su línea derecha:
así no importa el tamaño de la foto ni lo inclinada que esté la cabeza.

Cada target es lineal en los vértices: se lee una vez cuánto mueve cada uno y
el calce es por cuadrados mínimos con topes, de 0 a 0,8 por target (los ojos,
0,35: con las pupilas como vara, correrlos achica todo lo demás). Lo de perfil
—la profundidad de la nariz, de la boca y del mentón— la foto de frente no lo
ve, y queda del calce de antes, contra las fotos de perfil.

Fabricio, contra una selfie de 1280 × 720 con 113,6 px entre pupilas: 2,4 mm
de error medio; la cara de MakeHuman sin tocar daba 7,6. La de antes salía de
una foto de cuerpo entero con 47 px entre pupilas, y le daba los cachetes
inflados y una boca chica (`mouth-scale-horiz-decr` 0,9): la boca de la selfie
mide 0,93 distancias entre pupilas.

Trampas:

- **Una selfie es de cerca.** A 45 cm, el contorno de la cara, unos 7 cm detrás
  de los ojos, sale un 13% más chico que ellos. Sin perspectiva el calce
  achicaba la cara para cerrar los bordes. El calce prueba distancias, y la
  misma perspectiva va en la proyección de la foto sobre la cara (`distancia`
  en `en_la_foto`).
- **Y desde abajo.** La de Fabricio, 15°: lo de adelante sube. Lo mismo que
  `inclinacion` en la foto de cuerpo entero de antes.
- **Una selfie puede salir espejada.** La de Fabricio tenía el flequillo hacia
  el otro lado que en las fotos de cuerpo entero. Se usa dada vuelta; la
  original no se toca.
- **La línea de los ojos no está derecha.** `giro` la endereza en la proyección
  de la foto.

El color de la cara es la foto proyectada. Antes se borra el marco de los
anteojos, que va modelado, y los reflejos de los vidrios, y el hueco se rellena
con la piel de al lado. El resto de la piel es la textura CC0 de MakeHuman,
teñida al tono de la mejilla de la misma foto: así cara y cuello empalman.

**El marco se borra por su dibujo, medido columna por columna.** Los bordes de
cada vidrio son la fila más oscura de cada columna de la foto, y los polígonos
de `marco.lentes` pasan por ahí: con 5 px de error el borde de abajo quedaba
pintado en la cara. Probar a buscarlo por color no sirvió: el gris del marco es
el mismo que el pelo de las sienes y el de la sombra de la nariz, y se llevaba
media cara. El vidrio, además, oscurece la piel de atrás y quedaban ojeras
grises: `tinte` aclara lo de adentro de cada lente con la razón de luz entre
una mejilla adentro y otra afuera, pareja en los tres canales (por canal se iba
al rojo). Los reflejos y las almohadillas de la nariz van en `cajas`, que se
rellenan con la piel de al lado y se alisan.

**El pelo nace donde nace en la foto.** Si el modelo lo hace nacer más arriba,
el pelo de la foto queda pintado en la frente, como una sombra bajo el
flequillo. El borde del frente (`pelo.borde`, de −62° a +46°) se midió en la
selfie: en cada columna, la primera fila oscura arriba de las cejas, pasada a
metros y a ángulo. Un mechón baja a 3 cm sobre su ceja derecha; en el medio la
frente llega a 5,5 cm. El frente del pelo toma además lo claro y lo oscuro de
la foto (`pelo_foto`), en los dos tonos de siempre; lo claro de la foto (la
pared, la frente) no cuenta como pelo, o el costado salía con rayas claras.

### El pelo: la silueta de las fotos, en mechones

- **Primero la forma de afuera.** La silueta se mide en el perfil (el promedio
  de los dos) y en la foto de frente. El pelo se arma como un domo que llena
  esa silueta y se pone en la cabeza con sus propias medidas: dónde nace en
  cada ángulo (`borde`), cuánto volumen tiene y cuánto cuelgan las puntas.
- **Después, lo que lo hace pelo.** Sobre una grilla gruesa de 48 × 10, los
  mechones van de a uno o dos, cada uno de largo distinto y corrido un poco
  hacia afuera. Sin eso parecía un casco.
- **Los mechones llegan a la coronilla** (`mechas_arriba`) y las puntas de
  adelante cuelgan hasta 3,4–3,6 cm, así que el flequillo queda desparejo. Hasta
  el 2026-12-19, Iván y Joaquín iban en grupos de tres que se apagaban arriba,
  con puntas de 1–2 cm: un casco con el flequillo cortado a regla. Las vetas son
  más finas (20 alrededor) y el tono claro, más claro. **El corrimiento tiene un
  tope**: con `mechas` en 0,3 o más, dos columnas vecinas quedan tan desparejas
  que la cara de entre ellas mira para adentro, el sitio no la dibuja y queda una
  rendija oscura en la coronilla o en la sien. Joaquín va con 0,24 e Iván con
  0,26.
- **La coronilla no sale en estrella**, en los cuatro: el apagado y el ruido
  corren para cualquiera, y Fabricio y Nilo los toman en su próximo horneado.
  Las columnas se juntan en un punto, y sus corrimientos y vetas, que salen de
  ahí, se leían como rayos desde arriba. En el último 30% del alto el
  corrimiento se apaga del todo, y cerca de la coronilla (a menos de 6 cm) las
  vetas se funden con un ruido sin dirección, de poco contraste: con el de las
  vetas salía una roseta oscura.
- **El tono claro de las vetas de Fabricio es `#3a2a1e`**, cerca del de
  los otros tres. Con `#1b130d` su pelo caía entero en un solo escalón de la
  luz PS1 y el relevamiento lo leyó como un casquete negro. Ahora se lee
  castaño muy oscuro, con mechones. Ya tiene la coronilla nueva.
- **El flequillo de Iván va en ola** (`ondas=0.5`): cada mechón sale la mitad
  de distinto respecto de sus vecinos. Visto desde arriba, eran dientes.
- **La raya va a su derecha** (a -26° y -28° en `borde`): ahí el borde sube a
  5–5,6 cm sobre los ojos y del otro lado baja a 2,2–3,2, así que el flequillo
  cae en diagonal y no corta la frente en una línea. **La nuca cuelga más y
  más despareja**: puntas de 3,4 a 3,6 cm entre 150° y 180° en Iván, y de 3,8
  a 4 en Joaquín. A Joaquín el borde de atrás le termina en la nuca, 10 cm
  bajo los ojos. Con 12,5 cm el corte quedaba debajo del cuello de la remera y
  se leía como una línea recta; ahora las puntas caen sobre la piel.
- **La nuca tiene una segunda capa** (`capas`, en `vestir-gente.py`): una tira
  de mechones más cortos que nace 4 a 4,5 cm sobre el borde, desde 105° hacia
  atrás. Va 4 mm afuera de la cáscara, se abre a 7 mm en las puntas y mete el
  canto de arriba 3 mm adentro para que no se vea. Joaquín, con el pelo más
  oscuro, la lleva más afuera y más larga: nace a 5,5 cm, desde 100°, sale 8
  mm y mide 5 cm. Con la de Iván, en él casi no se distinguía. Con una sola
  cáscara, la nuca parecía un casco cortado a tijera. Son unos 80 triángulos
  más por cabeza, así que el tope del pelo de los dos sube de 1.100 a 1.200.
- **La raya de Iván está pintada** (`raya`, en `mat_pelo`): una línea del
  color del cuero cabelludo, 3 cm a su derecha y 13 cm hacia atrás desde la
  frente. Con 10 cm, la máscara de arriba la recortaba a una mancha corta. Va
  en nodos y no en los vértices, porque entre dos columnas del pelo hay más de
  un centímetro. Del tono del pelo no se veía. Pintada también donde el pelo
  no mira arriba, bajaba por el flequillo hasta la frente: por eso sólo va
  donde la normal sube más de 0,35. `ancho` es el semiancho: la línea se apaga
  en línea recta hasta esa distancia del medio. Con 6 mm (12 de punta a punta)
  y color de piel, el revisor la leyó como una calva; con 3,5 mm y al 80%,
  como una mancha. Va con 4 mm (unos 8 de punta a punta y 4 a media
  intensidad), entera, y un tono entre el pelo y la piel (`#86604f`).
- **El rapado de los costados y la nuca está pintado en la piel.** Es una
  franja oscura bajo el borde, con un degradé. Al principio no se veía con el
  pelo puesto, y no era culpa de la textura: las puntas de los mechones bajan
  hasta 2,2 cm más que el borde y tapaban la franja. Ahora la franja se mide
  desde la punta más baja.

Para que el degradé no salga escalonado, la cabeza se subdivide antes de
pintar (`afinar`).

### El surco de los dedos, pintado

Con los dedos juntos —el asa del pocillo, el mouse— la mano se leía como un
bloque, una manopla, aunque la malla tiene los cinco dedos: tipeando, con los
dedos abiertos, se ven bien. Ni los pesos ni abrir los dedos lo arreglaban
(en el mouse, abiertos hasta 24°, desde la cámara se tapan igual). Lo que lo
arregla es la textura: `surco_de_dedos`, en `hornear-gente.py`, oscurece la piel
en el costado de cada falange que mira al dedo de al lado, cada vez más hacia el
lomo, y en el pliegue de la palma donde nace cada falange. Así, juntos, entre
dedo y dedo queda una línea oscura. Va sutil (`SURCO`): que se lean los dedos,
no dedos dibujados. La última falange no tiene hueso de punta, así que sigue la
dirección de la anterior. La palma se toma del lado del pulgar: con el dedo vecino
solo, el meñique, que mira al anular al revés que los otros, tenía el pliegue en el
dorso.

### La ropa y las zapatillas, medidas

Las alturas de la ropa se miden en las fotos, en metros desde el piso: dónde
va la cintura y el ruedo del short, el escote y la sisa de la musculosa, y el
largo de los cordones. La musculosa lleva el 23 adelante, OT y el 23 atrás, y
**ninguna marca**. Las zapatillas tienen suela de 3 cm, puntera y cordones.

`altura` en `team.ts` es la del modelo entero, de la suela a la punta del
pelo: el sitio escala el cuerpo para que su caja mida eso. Fabricio mide 1,75,
con la suela llega a 1,767 y el objetivo con pelo es 1,799. Con 1,767 el sitio
lo achicaba un 1,8% y las poses no le quedaban a medida: la cadera caía 1 cm.

El sitio y Blender paran a cada uno a su `altura`: `preparar-cuarto.mjs` deja `alturas.json`, y lo leen `ajustar-poses.py` y `armar-cuarto.py`.
Quien no dice la suya va a `ALTURA`, que es 1,75.

### Las poses, a mano

`poses-mpfb.py` arma las cuatro poses de los puestos sobre el esqueleto
`mixamo` de MPFB, medidas contra los muebles del estudio. No hay clips de
Mixamo. Brazos y piernas van con IK y polo hacia objetivos puestos sobre los
muebles; el tronco, la cabeza y los dedos, con giros. Después se hornea cuadro
por cuadro.

```
blender --background --factory-startup --python scripts/poses-mpfb.py [-- cafe sillon isla gamer]
```

| puesto | clip | qué hace |
|---|---|---|
| `puesto_cafe` | `cafe`, 5 s | de pie en la espresso: la derecha en el portafiltro, la izquierda con la taza bajo el pico |
| `puesto_sillon` | `viendo`, 6 s | recostado 27°, mirando la tele: el mate en la izquierda delante del pecho, que una vez por vuelta sube hasta que la bombilla llega a los labios; la derecha, boca abajo a mitad del muslo |
| `puesto_isla` | `tipeando`, 5 s | sentado, con las dos manos en el teclado |
| `puesto_gamer` | `jugando`, 5 s | la derecha en el mouse, la izquierda en WASD |

Cada clip es un bucle cerrado: el último cuadro es igual al primero, así que
`RECORTES` queda vacío.

**Las poses se miden contra el cuarto publicado, no contra cualquier
`cuarto.blend`.** `poses-mpfb.py` lee `blender/salida/cuarto/cuarto.blend`, que
no se versiona. El de este worktree era de otra corrida: el sillón estaba
18 cm corrido y la mesa gamer, 1,6 cm, contra el `cuarto.7750a73014.glb` del
sitio. Para saber si un `cuarto.blend` es el publicado, sus `puesto_*` tienen
que caer donde los del `.glb`.

Tampoco alcanza con volver a correr `armar-cuarto.py`: arma los muebles a la
medida de la gente y sus poses. Con las nuevas, la mesa gamer sube 8,6 cm, las
de la isla bajan 3,8 y los mouse se corren. Rearmar el cuarto es hornearlo y
publicarlo de nuevo. Hasta entonces, la gente nueva se chequea metiéndola en
el `cuarto.blend` publicado, en lugar de la de antes.

En `ajustar-poses.py` cambiaron tres cosas:

- `POSTURA` quedó vacía. La de Fabricio era para su cuerpo de Rodin.
- `SOBRE_LA_PIERNA` también quedó vacío: ninguna mano baja sola al muslo. En
  `viendo` la derecha ya apoya, y con los dedos caídos por el costado del muslo
  ese paso la levantaba 5 cm.
- Ya no hay nada que se sostenga con las dos manos, así que cada mano se corre
  por su cuenta.

El chequeo de `poses-mpfb.py` es más estricto que el del cuarto: cuenta
cualquier traspaso por encima de cero, contra los muebles, contra el propio
cuerpo y entre la mano y lo que lleva. Lo peor de cada pose:

| | muebles | sí mismo | mano y objeto |
|---|---|---|---|
| café | **8,5 mm** | 0 | 0 |
| sillón | 0,4 mm | 0,5 mm | 0 |
| isla | 0 | 0 | 0 |
| gamer | 0,5 mm | 0 | 0 |

Medido contra el `cuarto.blend` del cuarto publicado. Contra el de antes, el
peor era 1,9 mm; en ese cuarto la espresso y la isla eran otras.

**Los 4,3 mm de la isla eran un dedo calibrado arriba.** Los dedos se
asientan en t = 0, y ahí el índice izquierdo estaba en medio de un golpe:
quedaba calibrado levantado y, apoyado, se hundía 4 mm en el teclado en todo
el bucle. Ahora los dedos se calibran quietos (`quietos`, en la isla y en la
gamer) y los golpes empiezan después.

**El agarre del mate** lo hacen `agarrar` y `envolver`:
- El mate apoya en la palma a 1 mm, con el eje a lo ancho de la mano.
- Cada dedo se cierra entero hasta tocar, y después falange por falange, de
  la base a la punta, mientras haya aire.
- El pulgar cierra del otro lado. Se prueban lugares a lo largo de los dedos
  y del eje, y queda el que más abraza.

Los cuatro dedos dan de 85 a 112° alrededor, y el pulgar, 157°, cruzado
sobre el borde como en el video de referencia. Antes el mate quedaba a
1,6 cm de la palma y el pulgar, al aire.

**Los dedos en el teclado van apoyados.**
- La muñeca va a 2 cm de las teclas (en la gamer, 2,5) y dobla hasta 25°.
  Iván en la isla, a 6 mm (`MUNECA_SOBRE`, en `Tipear`): a 2 cm los dedos
  caían a pique, como en un piano, y desde la cámara del equipo las manos
  se leían flotando sobre el teclado.
- Iván, además, para de teclear (`pausa`, de 2,75 a 4,5 s del clip de 5): se
  echa atrás unos 6° y levanta un poco la vista, como quien piensa lo que
  sigue. En la segunda ronda se leía igual en cualquier momento.
- La curva base de los dedos es del 60 al 75% de la de antes.
- Cada golpe sube un dedo 7° desde el nudillo y lo devuelve a la tecla. Si
  en vez de eso se estira el dedo, con la mano inclinada la yema baja en
  lugar de subir.
- En la gamer, A y D se alternan y W va en toques cortos: 15 toques en 5 s,
  con una pausa. El pulgar queda quieto en la barra: estirarlo lo baja.

**El sillón se rehizo.** En la primera versión el brazo izquierdo quedaba casi
recto y el mate, en el regazo, y se leía como una mano sobre la panza. Ahora:

- el codo va de 104 a 114° y la muñeca dobla hasta 28°;
- la mano queda a 4,5 cm o más del tronco y los muslos;
- el tronco está a 26 o 27° de la vertical y el cuello dobla hasta 16°;
- la derecha va hacia la rodilla y por afuera, lejos de la ingle.

### La raíz de Mixamo

**Un esqueleto de MPFB está parado en z, y los de Mixamo, acostados.** En un
FBX de Mixamo la armadura viene girada 90° en x y los huesos, -90°: en el
`.glb` la raíz trae ese giro y la altura de la cadera va en -z. En MPFB la
raíz no gira y la altura va en y. En el mundo es la misma cadera, pero el clip
guarda la cadera en los ejes de la raíz de su propio esqueleto. Así, una pose
hecha en MPFB dejaba a Iván, Joaquín y Nilo girados 90°, y `ajustar-poses.py`
buscaba las manos 23 cm bajo el piso.

Por eso todos usan la raíz de Mixamo:

- `exportar_clip`, en `poses-mpfb.py`, gira la armadura 90° y los huesos -90°
  antes de exportar. El chequeo del clip pide la altura de la cadera en -z.
- `publicar-ps1.py` hace lo mismo con el modelo (`raiz_de_mixamo`), y la
  malla se corrige para que en el mundo no se mueva nada. Un esqueleto que ya
  viene girado no se toca.

Con eso las poses y los cuerpos hablan de la misma cadera, y el sitio no tiene que hacer nada.

### Lo que llevan en la mano

La taza, el mate y el mouse gamer son `.glb` propios, en
`public/models/objetos/`; los deja `poses-mpfb.py`. La taza y el mate van en la
izquierda, y el mouse en la derecha. Cuelgan del hueso de esa mano
(`DeMano.tsx`). Sus medidas en `enLaMano.ts` (`TAZA`, `MATE`, `RATON`) son la
caja de cada `.glb` en los ejes del hueso. `chequear-traspaso.py` usa la misma
caja en `EN_LA_MANO`, y `enLaMano.test.ts` avisa si dejan de coincidir.

**El mouse lo mueve la mano.** Antes era parte del mueble y la mano lo
atravesaba al apuntar. Ahora es del cuarto (`ot_suelto_mano`) y no se hornea en
el atlas: `hornear-cuarto.py` le deja la luz en los vértices en `sueltos.glb`,
y `poses-mpfb.py` lo toma de ahí.

- **Mano y mouse son una sola pieza.** En la pose de jugar el mouse se corre
  sobre el pad (`PUNTERIA`), y los nudillos y el giro de la mano salen de
  dónde está.
- **Así apunta:** un tirón de 0,2 s hacia cada punto, cada 0,7 s, dentro de
  7 × 5 cm, con una corrección fina mientras espera. Al correrse gira con
  radio de codo (`CODO`, 30 cm). Dos clics por vuelta, justo después de
  llegar.
- **La caja va derecha con el mouse, no con la mano.** La mano va inclinada,
  y una caja en sus ejes se metía 1,4 cm en el pad. `RATON` lleva `giro`
  (x, y, z, w): el `.glb` está en los ejes del mouse, que van así girados en
  la mano. `EN_LA_MANO` lo lleva como quinto elemento.
- **Medido:** entre el pad y el mouse hay de 0,0 a 0,0 mm en toda la vuelta, y
  le sobran 27 mm de pad. La mano dentro del mouse da 0,0 mm.
- **Se dibuja como lo suelto del cuarto**, con su material `suelto` y la luz
  horneada, lo lleve quien lo lleve. La taza y el mate se iluminan como quien
  los lleva.

- **Se iluminan como quien los lleva.** En un PS1, parte de su color no
  depende de la luz (`LUZ_PROPIA_PS1`), igual que en el cuerpo.
- **Se precargan con la gente** (`COSAS_DE_MANO` en `precarga.ts`), pero
  sólo las de quien usa la pose compartida de su puesto (`conCompartidas`).
  Quien tiene un clip propio no baja la taza ni el mate de la pose compartida:
  trae los suyos en el clip. Usan el cargador tolerante: si un archivo falla, la
  mano queda vacía y la persona igual se ve.

La tableta de `telefono` se fue con esa pose.

### Los clips propios: una secuencia por cuerpo y por puesto

Una pose compartida no alcanza para cebar un mate: el termo, el mate y el
chorro se mueven con las dos manos, y cada cuerpo los agarra a su medida.
`scripts/secuencias-mpfb.py` arma una secuencia contra el cuarto de verdad
(`blender/salida/cuarto/cuarto.blend`) y la deja en
`public/models/poses/<quien>/pose-<accion>.glb`.

- **Se declara por acción**, en `ps1.clips` de `team.ts`
  (`viendo: '/models/poses/fabricio/pose-viendo.glb'`). Quien tiene uno no
  baja la pose compartida de esa acción, ni su ajuste, ni lo que ella lleva en
  la mano.
- **Va tal cual**: velocidad 1, sin recorte, sin cadera quieta y sin
  `ajustes-de-pose`. El clip ya está hecho contra ese cuerpo.
- **Las cosas viajan en el clip.** Cada una es un nodo `prop_<nombre>` con
  lugar, giro y escala por cuadro, en los ejes del modelo
  (`scripts/pistas-de-props.mjs`). `CharacterModel` crea el nodo antes de que
  el mixer enlace —si no, la pista queda muerta sin un error— y le cuelga
  `public/models/objetos/prop-<nombre>.glb`. El chorro se esconde con escala
  casi cero.
- **Lo del cuarto que reemplazan se esconde** mientras alguien las usa
  (`REEMPLAZA`, en `cosasDeClip.ts`): si no, se verían dos termos. Se anota
  recién cuando la cosa está montada (`CosaDeClip`): si su `.glb` falla, el
  termo del cuarto sigue a la vista y no se queda sin ninguno.
- **Arranca en cero o en `arranca`** (Joaquín, 6,4 s). La pose compartida
  arranca en un punto sorteado. Se fija el tiempo después del `reset()` y se
  aplica la pose antes del primer dibujo, también si React repite el montaje.
  Sólo se funden dos acciones distintas del mismo cuerpo.
- **Al volver a la pestaña** los huesos y las cosas avanzan juntos como máximo
  0,1 s por cuadro, con el mismo `topear` de `vida.ts`. Con `?vida=no` pasa el
  tiempo entero. El mixer de cada cuerpo recibe un solo avance por cuadro.
- **Blender ve lo mismo que el sitio**: `preparar-cuarto.mjs` pone el clip
  propio en lugar de la pose compartida (`copiarPosePropia`), y el chequeo
  del cuarto lo mide así.
- **La precarga los pide sola**: baja el clip y, apenas llega, los modelos de
  las cosas que mueve (`bajarConSusCosas`, en `precarga.ts`). Los nombres
  salen de los nodos del clip, sin lista a mano.
- **Para mirarlo**: `?reparto=sillon:fabricio` fija quién va dónde, y
  `ver-cerca.mjs --solo sillon,sillon-costado --reparto sillon:fabricio`.
  `?clip=12.6` clava los clips propios en ese segundo, sin avanzar: la captura
  se compara con el render de Blender del mismo momento
  (`ver-cerca.mjs --solo cafe-manos --extra clip=12.6`).
  Ojo: un segundo más largo que el clip se queda en su último cuadro
  (`Math.min`). Los clips de la isla y de la gamer duran 5 s y el del sillón
  14: un relevamiento con `?clip` 7, 11 y 30 veía a Iván y a Nilo idénticos
  y los dio por congelados. Hay que elegir momentos dentro de cada clip.
  `--toma nombre=x,y,z:x,y,z` saca una toma suelta, desde y hacia, sin
  sumarla a la lista.

**Trampa:** el `.glb` de una cosa salía con su lugar del cuarto adentro, y el
clip lo corría otra vez: quedaba 7 m afuera, sin un error. Poner la identidad
en `matrix_world` no alcanza, porque el exportador lee lo evaluado. Se exporta
una copia suelta del objeto (`exportar_prop`).

#### El mate en el sillón

Hecho mirando un video de alguien cebando en un sillón (no se versiona). 14 s
en bucle (Joaquín, 26: ver más abajo):

1. Sentado derecho, sin apoyar la espalda, las rodillas abiertas. El mate en
   la derecha, a la altura del pecho; el termo parado en el almohadón, a su
   izquierda, al lado de la cadera (`TERMO_EN`, 19 cm adelante de ella: a 30
   quedaba en el borde, como colgado delante de la rodilla), con la mano en el
   asa. Eso es en el clip de Fabricio. Con el codo alto y abierto
   (`CODO_PARADO`), la pausa se leía como la mano en la cintura, en jarras.
   Joaquín lo deja junto a la rodilla, 28 cm adelante y 33 cm al costado, y
   lleva el codo 10 cm bajo la muñeca y pegado al cuerpo: el brazo baja al
   termo. Entre las piernas, como se toma en un sillón, el termo chocaba con
   el mate y con el brazo derecho cuando el mate sube a la boca y cuando el
   termo vuelve de cebar. Y con la mano del lado de afuera del termo, para que
   se vea, el brazo no llegaba al asa. El revisor le dio "Casi": ya no se lee
   en jarras, pero la mano queda detrás del termo y no se ve que lo agarre.
2. Levanta el termo por el asa y lo inclina delante de la panza, como una
   pava: el pico sobre el mate, el codo afuera. Dónde y cuánto va **por
   quien** (`CEBADO` y `CEBADO_DE`, en `Mate`). Los de siempre son los del clip
   de Fabricio (`poses/fabricio/pose-viendo.glb`): el mate
   a 23 cm sobre la cadera, 27 cm adelante y al medio; el termo acostado del
   todo (94°), como en el video, y el pico a 4,8 cm de la boca del mate.
   **Joaquín**, el del sillón en el sitio, tiene los suyos: el mate a 20 cm
   sobre la cadera, 36 cm adelante y al medio; el termo a
   72°, y el pico a 7,5 cm; y el codo del termo 16 cm bajo la muñeca y 36
   cm afuera (`CODO_CEBA`), no 5 cm arriba y 45 afuera: alto, la manga y el
   costado de la remera se estiraban en una punta, como un ala. Con los de siempre, en *servicios*, que lo
   muestra de frente en el centro, pasaba esto: el codo le subía a la cara y
   el antebrazo se la tapaba; el termo era una barra azul sobre la remera; y
   la mano tapaba el pico, así que el chorro no se veía. De frente el termo
   sigue cruzando el pecho, porque la cámara lo mira por delante y
   adelantarlo solo no lo saca de encima. Si se rehace el clip de Fabricio,
   hay que mirar su cebado antes de darle los valores de Joaquín.
3. Ceba (sale el chorro), endereza y lo vuelve a parar en el almohadón.
4. Sube el mate y toma, con la bombilla en la boca. Lo baja.

- **El asa del termo es un agarre de gancho**: los dedos la rodean sin entrar
  en el cuerpo del termo. Se busca en una grilla de ganchos y corrimientos
  (`agarrar_asa`), y queda en `agarres-<quien>.json`.
- **Joaquín, el del sitio, lo toma del cuerpo** (`AGARRE='cuerpo'`,
  `agarrar_cuerpo`). Con el agarre de gancho, desde la cámara del sillón el
  asa o el termo tapaban los dedos y el revisor veía una mano apoyada, no
  cerrada.
  - Girar el asa hacia la cámara sólo la mostraba vacía, con el puño
    flotando arriba.
  - Con el termo parado y los dedos hacia afuera, el brazo se metía 10 cm en
    el torso.
  - Ahora la palma va contra el termo, a 23 cm de la base, y los dedos lo
    envuelven del lado de la cámara: hacia adelante cuando está parado y por
    arriba cuando ceba (`HACIA_PARADO` y `HACIA_CEBA`, los dos (0, -1, 0)).
  - El asa queda del lado de la muñeca, que al cebar mira al pecho. Del lado
    opuesto a la palma colgaba abajo, como un aro suelto.
  - La luz horneada del termo es la de estar parado en el cuarto y gira con
    él: tomado así, la cara sin luz quedaba hacia la cámara y el termo se veía
    casi negro. `bandas_del_termo` la empareja hacia el percentil 85, con un
    20% de la de antes para que no quede plano.
  - Las bandas de acero llevan material propio (`termo_acero`, gris 0,26; con 0,40 salía blanco), que
    el sitio dibuja con el trato de quien lo lleva. Pintadas sobre la luz del
    cuarto, aun 2,3 veces más claras que el cuerpo, caían en el mismo escalón
    de la luz PS1 que el azul y no se leían. El pie mide 2,6 cm. El anillo va en el pie de la tapa, de 27,6 a 29 cm (el cuerpo
    termina a 27,5), arriba de la mano: a 23 cm la mano lo tapaba.
  - Tomado más abajo, a 10 cm, el brazo no llegaba al termo en 287 de los
    420 cuadros.
  - El termo es más ancho que el mate, así que el pulgar se prueba también
    abierto (`cruces` en `poses-mpfb.agarrar`) y queda a -60°. Con los cruces
    de siempre quedaba 30 mm adentro.
- **El mate es un 40% más grande** que el de `poses-mpfb.py`
  (`ESCALA_MATE`, 9,8 cm): con 7 cm la mano lo tapaba entero y en el sitio
  sólo se veía la bombilla. Con 8,4, desde la cámara del living, dos revisores
  que no sabían qué hacía Joaquín lo confundieron con la mano. El agarre se
  guarda por tamaño (`mate_1.4` en `agarres-<quien>.json`): con el de otro
  mate, la mano quedaba 14 mm adentro. **Cambiar `ESCALA_MATE` obliga a
  rehacer los dos clips del sillón**, el de Joaquín y el de Fabricio
  (`?reparto=sillon:fabricio`): `prop-mate.glb` es uno solo y lleva la escala
  en el nodo, así que el clip que no se rehace queda con el mate de otro
  tamaño y la mano adentro.
- **Joaquín ceba con el mate adelante y en el medio** (`ALTO_CEBA` 0,15,
  `ADELANTE_CEBA` 0,38, `LADO_CEBA` 0). Más abajo y a su izquierda, contra la
  panza, el torso lo tapaba y no se veía dónde caía el agua. A 20 cm de alto,
  el termo acostado y el antebrazo le tapaban la cara desde el living, y en
  la tercera ronda se leyó "toma del termo". Así de abajo, el brazo no llega
  sentado contra el respaldo: se inclina hacia el mate 2,2 veces lo de
  siempre (`SE_INCLINA`, unos 13°), y recién se endereza cuando el mate sube
  a la boca.
- **La copa permanece vertical y con rumbo fijo** en los dos clips del sillón,
  tanto al cebar como al tomar y al bajar la mano. La inclinación de la pose
  de entrada se reemplaza al generar los GLB con `sorbo-mate.mjs`. Joaquín
  empieza a los 6,4 s de su vuelta de 26 s, con el mate subiendo. Toma de
  7,7 a 9,3 s y de 13,6 a 16 s. En el segundo sorbo baja más el mentón.
  La pose alternativa de Fabricio tiene un sorbo de 7,7 a 10,3 s.
- **El termo mide 36 cm con el pico, como uno de un litro.** En la segunda
  ronda se leyó "grande para la mano", pero achicarlo cambia el agarre y el
  cebado de los dos clips. Las "manos de manopla" son de escala: a 352 px por
  metro, un dedo de 1,8 cm son 6 px de pantalla y 4 del búfer PS1.
- **El cebador** se modela en Blender con una base roja redondeada en
  el hueco de la tapa y un tubo inclinado. El centro de la boca circular
  coincide con el origen del chorro de los dos clips.
- **El chorro tiene 1,6 mm de radio** (`hacer_chorro`). El pico va inclinado
  39° y el agua cae vertical. Al proyectar las cuatro esquinas sobre la boca,
  el radio máximo a 240 Hz es de 3,08 mm para Joaquín y 2,20 mm para
  Fabricio. Ambos quedan dentro del conducto de 3,5 mm de radio.
- **El mate publicado sale de la ficha**. `hacer_mate_de_calabaza` queda como
  referencia para generar la pose inicial. `mate-de-mano.mjs` conserva todas
  las caras de la copa, la yerba, la virola y la bombilla de `mate-equipo.glb`.
  Usa la misma textura en WebP a 512², con una escala uniforme de 0,83.
  `sorbo-mate.mjs` ajusta el agarre de ambos clips del sillón. El índice
  se abre a la altura de la virola, el medio y el anular rodean el cono y
  el meñique queda debajo del pie. Se resuelve el codo derecho conservando
  las longitudes del brazo. El codo baja hacia el costado y la muñeca
  acompaña la copa hasta que la punta de la bombilla llega al labio.
  `verificar-sorbo.mjs` mide la orientación en toda la vuelta a 60 Hz,
  la distancia al labio durante los sorbos (0,52 a 1,17 mm) y el contacto
  del agua con la yerba (97 muestras de chorro formado por clip).
- **El termo de la escena y de la mano** comparte el mismo cuerpo negro
  y el pico rojo. Sólo varían las siete calcomanías de cada uno.
- **El termo tiene fondo.** En el cuarto apoya en la mesa y no tenía: un
  agujero de 40 mm de radio en la base. Levantado para cebar, de costado se
  veía la remera a través y el termo parecía metido en la panza. Del glTF
  viene con los vértices partidos y el borde no cierra una vuelta, así que
  `holes_fill` no tapaba nada: `medir_termo` arma el disco aparte, con los
  puntos del borde en z 0, y lo pone mirando abajo. Partido, también da borde
  la costura de la pared con el chaflán, a 3,5 mm: tomarla torcía el disco.

| chequeo | |
|---|---|
| contra los muebles | 0,0 mm |
| las cosas en el cuerpo | 0,0 mm |
| la mano adentro de lo que agarra | 0,0 mm |
| una cosa en otra (mate y termo) | 0,0 mm |
| contra sí mismo | 0,0 mm |

El mate de mano tiene 7.008 triángulos, el termo 6.200 y el chorro 8.

### El reparto fijo: cada uno en su puesto, con su clip

Desde el 2026-12-19 nadie se sortea: **el café es de Fabricio, la PC gamer de
Nilo, el sillón de Joaquín y la isla de Iván** (`REPARTO_FIJO`, en
`reparto.ts`). Cada uno tiene un clip hecho contra ese cuerpo y esos muebles,
así que se ve bien desde cualquier cámara. Las poses compartidas siguen para
`?reparto=`, que va primero y gana.

| quién | puesto | clip | segundos | cosas | lo más hundido |
|---|---|---|---|---|---|
| Fabricio | café | `poses/fabricio/pose-cafe.glb` | 50,4, vuelta completa | portafiltro, pocillo, lechera, café, cortado y dos chorros | 1,8 mm, la mano en el mango del portafiltro |
| Nilo | gamer | `poses/nilo/pose-jugando.glb`, 51 KB | 5 | el mouse | 1,0 mm, el muslo en la tela del asiento |
| Joaquín | sillón | `poses/joaquin/pose-viendo.glb` | 26, y arranca en 6,4 | mate, termo, chorro | 0,0 mm |
| Iván | isla | `poses/ivan/pose-trabajar.glb` | 5 | — | 0,0 mm |

*2026-12-19, GTX 1050 Ti, 1600 × 900, contra el sitio compilado y con Blender
cerrado, todavía con el cuarto publicado de antes.* **60 fps**, 39 llamadas y
159.791 triángulos por cuadro. VRAM del estudio: 13,5 MB de texturas y 5,5 de
búferes, **19,0 de 32 MB**.

Fabricio conserva su clip del sillón para `?reparto=sillon:fabricio`.

#### Fabricio en la cocina: el cortado

Las manos y el pocillo, mirando un video de alguien haciendo un café en una
máquina de dos grupos (no se versiona; de ahí salen sólo posturas). Contra la
máquina y la isla de verdad. **Dura 50,4 s y cierra en la máquina**.

1. **Traba el portafiltro** (0 a 2,1 s). Lo trae de frente con la derecha, lo
   sube al grupo del medio y lo gira 38° hasta trabarlo. El mango, por arriba
   y al sesgo.
2. **Pone el pocillo** bajo el pico con la izquierda, del asa (hasta 4,2 s), y
   aprieta el botón con el índice derecho (4,5 a 4,8 s).
3. **Cae el café** (5,2 a 8 s): dos hilos del pico al pocillo, y el café
   sube adentro. Espera con la izquierda en la cintura, mirando.
4. **Saca el pocillo** y lo sostiene delante (9,3 a 10,9 s).
5. **Le pone leche** (8,5 a 15,9 s). La derecha toma la lechera del asa, en
   el puño, la lleva sobre el pocillo, la vuelca 58° y corta el café: un hilo
   blanco, y la mancha clara se abre sobre el café. La devuelve a la bandeja.
6. **Rodea la isla** (14,8 a 23 s) con el pocillo adelante, los codos
   pegados para pasar entre la isla y la heladera, con dos giros.
7. **Se sienta en `banqueta_1`** (23,6 a 26,6 s), de espaldas a la isla y de
   cara al estudio, con los pies en el aro.
8. **Toma un sorbo** (27,8 s), con el codo abajo y adelante, y lo baja delante
   del pecho, con la derecha sobre el muslo. Al inclinar el pocillo se vacía.
9. **Se levanta** (35,4 a 38,8 s), apoya ambos pies y sale de la banqueta.
10. **Vuelve a la máquina** (38,8 a 47,6 s). Avanza de frente con los pasos
    intercambiados. Recoge el codo al pasar entre la heladera y la isla y
    levanta el pocillo para librar el portafiltro.
11. **Retira el portafiltro** hasta el cuadro de arranque (50,4 s).
    El clip publicado lleva `bucle: 0` y las transformaciones de cuerpo,
    manos y objetos coinciden al cerrar.

- **La primera visita a Cocina arranca el circuito**. Antes de entrar,
  Fabricio respira y mira a los costados en un ciclo de 12 s con los
  pies y agarres fijos. El primer clic funde la espera y la preparación
  durante 250 ms. Cambiar de vista o volver a tocar Cocina conserva el
  tiempo de la animación. `?clip=` sigue fijando el cuadro de prueba.
- **Generación**. El clip de 35,4 s de Blender es la entrada del proceso.
  Después de `movimiento-natural.mjs` y `agarre-cafe.mjs` se ejecuta
  `node scripts/circuito-cafe.mjs <agarre.glb> <circuito.glb>`.
  El regreso conserva el pocillo relativo a la mano izquierda y resuelve
  codos y rodillas por cinemática inversa. Antes de publicar se ajustan las
  suelas con `apoyar-pies.mjs` y se verifican los apoyos a 60 Hz.
- **Sentado, las rodillas van sobre los tobillos.** Los pies apoyaban en el aro
  a 36° del frente y el polo de cada rodilla la llevaba 10 cm afuera: rodillas
  a 37 cm, tobillos a 19, y de frente las piernas se leían en X. Ahora cada pie
  va a `AL_ARO` (45°), al ancho de la cadera, y la rodilla queda encima: 30 y
  23 cm. La pelvis termina en `PELVIS_SENTADO` (-1°) y no en -6, que lo echaba
  contra un respaldo que no hay: los hombros quedan 2 cm delante de la cadera.
  Cómo llega la cadera al fondo, más abajo.
- **La musculosa va pegada también a los costados** (`pegada_costado`, 1).
  A medias, sentado, el paño blanco se despegaba detrás de la cola como una
  aleta y lo hacía ver echado atrás.
- **Se sienta de una vez, en el medio del asiento.** La cola caía a 12 cm del
  eje de la banqueta y se deslizaba 9,5 cm: se leía encaramado en el borde y
  después corriéndose atrás. Ahora cae a 6 cm (`MEDIO`) y llega al fondo en
  0,75 s. Para eso los dos pies suben al aro mientras apoya, el derecho
  primero (de u 0,34 a 0,48, y el izquierdo de 0,38 a 0,52): con un pie en el
  piso y la cola en el medio, el muslo de esa pierna entraba 11 a 18 mm en el
  borde del asiento, y `despejar` no podía subir la cadera porque esa pierna
  no llegaba al piso. Subir sólo el derecho pasaba el traspaso al muslo
  izquierdo.
- **La mano libre va suelta, no en garra.** El rig abre los dedos 32° del índice
  al meñique en reposo, y con 10 a 18° de doblez la derecha se leía tiesa y
  abierta al andar. `SUELTA` los dobla en cascada (del índice al meñique, cada
  uno más) y los junta; el pulgar va a lo largo del índice, cruzado y girado
  como lo encontró una grilla contra el costado del índice: quedaba a 7 cm,
  adelante, y la mano hacía una C; ahora a 4. Al andar la mano cuelga a 9 cm
  del hombro y no a 7,5, que la hacía rozar el muslo como agarrándolo. Sentado
  (`EN_EL_MUSLO`), anular y meñique siguen la curva del medio.
- **En las esquinas frena.** En las rectas iba derecho (cuerpo ±4°, pies ±3°
  contra el rumbo), pero doblaba las esquinas a 0,91 m/s, en un radio de 50 cm:
  90° en un paso y medio, y el pie apoyado quedaba 25 a 44° cruzado contra el
  rumbo; de arriba, las piernas se montaban. El radio no puede crecer: la
  esquina de la isla queda a 28 cm. Ahora `caminar.Camino` va más despacio en
  las curvas (`FRENA`, 0,35: 0,76 m/s en la esquina y 1,18 en las rectas) y el
  pie, con el talón arriba, gira sobre la planta hacia su pisada siguiente
  (`PIVOTA`, 0,4). Frenar más (0,55) bajaba el cruce sólo a 25° y dejaba las
  rectas a 1,5 m/s, apurado. El tronco se inclina hacia adentro de la curva lo
  que pide la vuelta (la velocidad por el giro, contra la gravedad: unos 6° en
  las esquinas), con tope en `INCLINA_CURVA` (5°), repartido en las tres
  vértebras: la cabeza va unos 3 cm hacia adentro. Lo que falta: el pie que
  apoya justo antes de doblar apunta ya hacia la salida (34°).

- **La lechera tiene asa, y el asa mira hacia él.** Sin asa no había por dónde
  tomarla: entre los mangos de los grupos quedan 26 cm, y una mano de costado
  metía el antebrazo en el mango vecino (14 mm) y los dedos en la bandeja
  (13 mm); por arriba, el pulgar quedaba adentro de la boca. Con el asa
  adelante la mano entra de frente, en puño, y no cruza nada.
- **Por dónde llega la mano al asa se busca** (`llegar_al_asa`): una grilla de
  corridas y de formas de los dedos, y queda la que pasa más lejos de la
  lechera y de la máquina. Va a `agarres-<quien>.json` como `lechera_llega`;
  si cambia la lechera, el asa o el lugar, hay que borrarla junto con
  `lechera`.
- **De colgar, la mano sube primero delante suyo** y recién ahí va al asa.
  Derecho cortaba el borde de la bandeja (11,6 mm).
- **La lechera se gira 40° al volcar** (`rumbo_jarra`): se prueba de 0° a 90° y
  queda el giro que menos dobla la muñeca, 43°. De frente eran 73°.
- **El pocillo se recibe a 9 cm a su izquierda** del grupo (`RECIBE_EN`): sobre
  el eje, la mano que vuelca pegaba en el mango trabado (16,8 mm).
- **Mide 5,2 cm de alto**: bajo el pico quedan 6,2. **Es verde por fuera**, asa
  incluida, y de loza en el labio y adentro (`ESMALTE_POCILLO`, el verde de las
  tazas del estudio). Blanco entero, desde la cocina era un bloque que la luz
  quemaba y el asa no se distinguía. La forma no cambió: el agarre sigue valiendo.
- **El pocillo se toma del asa** (`pinzar`): el índice va en el agujero hacia
  adelante, el pulgar arriba del asa y la mano al costado, con la palma hacia
  la loza. Antes eran dos yemas apoyadas en el asa y la mano colgaba encima de
  la taza. Se busca al aire, desde tres giros de la mano, y queda en
  `agarres-<quien>.json` como `taza`; si cambia el pocillo o el asa, hay que
  borrarla. En Fabricio el índice queda a 9 mm del centro del agujero: más
  rodea el asa que pasa por ella. Pesándolo más en la búsqueda llega a 4 mm,
  pero esa mano gira, y al soltar la taza el antebrazo entra en el grupo de la
  izquierda (17,7 mm).
  - **El medio, el anular y el meñique van sueltos, en abanico** (`BASE_I`).
    Cerrados del todo, el revisor leía un puño bajo la taza.
  - **Sentado, el codo va detrás de la mano** (`ALINEA_CODO`, `ALINEA_BAJA`),
    para que el antebrazo siga a la mano como en quien sostiene un pocillo de
    verdad. Fabri veía la muñeca antinatural. Con el codo clavado al costado,
    la muñeca doblaba 83° en el sorbo y 41° entre sorbos, y ningún giro del asa
    la bajaba de 69°. Con el codo justo sobre la línea de los dedos la muñeca
    va derecha, pero el codo sube al hombro, como un ala. Con el codo 12 cm
    más abajo dobla 18 a 21°: 12° de extensión y 14 a 16° hacia el meñique.
    Caminando no se alinea: el codo bajo entraba 2,6 cm en el torso.
  - **En el sorbo, el asa va adonde menos dobla la muñeca** (`RUMBO_SORBO`,
    de -165 a 165°; queda en -45°). Antes iba fija en -15°, para que el asa
    asomara hacia la cámara de la cocina, y eso doblaba la muñeca. Con -35°,
    el codo pegado tapaba el pocillo; con el codo atrás de la mano ya no lo
    tapa.
  - **Sentado, entre sorbos, el asa va adonde menos dobla la muñeca**
    (`girar_taza` con todos los rumbos; queda en -15°). Antes se probaba sólo
    adelante (de -75 a -15°), para que desde el living no se viera la mano
    arriba de la boca, como un pellizco.
  - **El giro del asa en la espera se elige al empezar**, cuando trae el
    pocillo al costado (`girar_taza` con varias horas). Con la vuelta, se
    miraba también ahí: la muñeca llegaba a doblar 161°.
  - **El asa mide 15 × 16 mm** (`ASA_TAZA`): con 10 × 12 el agujero dejaba
    14 mm y el índice no entraba.
  - **El índice cruza hacia adelante.** Hacia el cuerpo, el pulgar quedaba
    abajo y el antebrazo daba en el pecho (3,3 cm).
  - **Sobre la boca sólo cuenta lo que queda encima de ella.** Si contaba la
    mano entera, el optimizador la bajaba hasta meterla bajo la base.
  - **Bajo el pico el asa mira a su izquierda** (`ASA_BAJO`), apenas hacia la
    máquina, y el antebrazo llega desde el hombro. Con el asa hacia él, el
    antebrazo cruzaba la cadera (2,4 cm, con la ropa).
  - **La mano entra y sale del asa a lo largo del índice** (`indice_taza`, en
    `fuera`), con los dedos quietos: abren afuera y cierran antes de entrar.
    Si abrían adentro, o la mano salía hacia el costado, el índice se metía
    en el asa (2,9 mm).
  - **La taza espera a 15 cm adelante**: a 30, la mano entraba 2,1 cm en la
    máquina al volver; a 20, daba en el mango del portafiltro. **Y se lleva a
    32 cm**: a 40, antes de salir la mano daba en el mango del grupo de la
    izquierda.
- **El portafiltro del clip reemplaza al del grupo del medio**
  (`portafiltro: ['suelto_portafiltro_1']`, en `REEMPLAZA`). Los otros dos
  siguen en el cuarto.
- **Sentarse**: la pelvis se echa adelante hasta 13° a mitad de camino y
  termina 6° atrás; la espalda acompaña y se endereza con cada sorbo.

| chequeo | |
|---|---|
| contra los muebles | 0,0 mm |
| las cosas en el cuerpo | 0,0 mm |
| la mano adentro de lo que agarra | 1,8 mm, en el mango del portafiltro, a los 2,3 s |
| una cosa en otra | 0,0 mm |
| contra sí mismo | 0,5 mm, un muslo contra el otro al salir caminando |
| con la ropa puesta (`[vestido]`) | nada atraviesa nada |
| el informe del cuarto (`armar-cuarto.py`) | *Nadie atraviesa nada* |

Lo peor de cada articulación: codos 135° y 147°; muñecas 57° (la izquierda,
con el pocillo en la boca) y 47° (la derecha, volcando); rodillas 118° sentado;
cuello 26° y cabeza 39°.

Con el clip puesto, 60 cuadros por segundo (dos pasadas de 20 s, 1.201
cuadros cada una, 30 llamadas y 151.303 triángulos por cuadro) y 19,4 MB de
los 32 en la placa, con Blender cerrado.

**La ropa abulta, y las secuencias miden el cuerpo desnudo.** El primer clip
pasaba su chequeo con 2,0 mm y el del cuarto, que mide el modelo publicado
con la ropa, lo dio `MAL`: el short colgaba 4,5 cm bajo el muslo y cruzaba el
asiento, el antebrazo derecho entraba 3,1 cm en la musculosa con la mano en
el muslo y 2,3 con el codo pegado en el mango. Desde ahí `secuencias-mpfb.py`
termina con `chequear_vestido`: cuelga del mismo esqueleto el cuerpo
publicado (`blender/salida/cuarto/personajes/<quien>.glb`, que hay que tener
al día con `preparar-cuarto.mjs`), lo corre lo que mide la suela y lo mide
contra los muebles y contra sí mismo con las tolerancias del cuarto. Dice
cada par con sus segundos, y contra una tabla, cuánto queda bajo la tapa: lo
hundido en un asiento de 4 cm no pasa de 2 y no dice cuánto falta subir.
`--sin-vestido` lo saltea. Lo que cambió en el café:

- **Sentado, la cadera va 4,5 cm más arriba** (`TELA`): lo que apoya en la
  banqueta es el short. La mano derecha descansa a 8 mm del short y no de la
  piel (`TELA_ARRIBA`, 1,5 cm), más cerca de la rodilla y con el codo abierto.
- **El codo derecho en el mango se abre 16 cm** en vez de 10, y los dos codos
  cuelgan 2 cm más afuera.
- **El paso es más ancho**: 10,5 cm del medio a cada tobillo (`ANDANDO`), no
  8,8. La mano que cuelga se abre con el muslo sin estirar el brazo.
- **En la versión original, la izquierda iba a la cintura** (`en_cintura`, de
  5,9 a 10,6 s). Con los dos brazos colgando cinco segundos, desde la cocina
  el relevamiento lo leyó como un maniquí. Apoyarse en la mesada no se puede:
  delante de la máquina quedan 1,1 cm. La muñeca va 27 cm afuera del medio
  (`CINTURA`), sobre la musculosa: a 24, los dedos se metían 3 cm en la tela.
  - **Los dedos siguen al antebrazo, con la palma en la cadera**
    (`CINTURA_SIGUE`). Fabri veía la muñeca rara. Con los dedos fijos adelante
    y abajo, la muñeca se desviaba 75° hacia el pulgar, fuera de lo que da una
    muñeca. Ahora lo que queda es extensión: 32 a 39°, con 8° de desviación.
  - **La mano va 20 cm sobre la articulación y 4 cm adelante.** Antes iba a
    12 cm y 5 cm atrás. Sólo con los dedos siguiendo, la mano quedaba sobre la
    cola. Con los dedos sin ir nunca hacia atrás, o con el codo adelante, la
    desviación volvía a 44 a 59°. A 12 cm y al costado, el revisor la leía
    colgando contra la cadera, "no una jarra". A 20 cm el codo se abre (121°)
    y se lee apoyada en la cintura.
- **Medimos las dos muñecas de los cuatro, en todo el clip**
  (`scripts/medir-munecas.mjs`): flexión y desviación contra el reposo. Fuera de
  rango, con más de unos 35° de desviación o 70° de flexión, sólo quedaban la
  cintura de Fabricio y el termo de Joaquín. Lo que sigue arriba de 35° es un
  instante: la derecha de Fabricio llega a 38° hacia el pulgar a los 17,8 s,
  en las dos décimas en que suelta la jarrita y la mano baja; Joaquín llega a
  40° hacia el meñique en la subida del termo.
- **Sentado, entre sorbos, el pocillo va delante de la panza**
  (`DESCANSA_DELANTE` 28 cm y 24 cm sobre la cadera; elige el alto entre
  `DESCANSA_ALTOS`). Antes iba a 38 cm y 15 de alto, sobre la rodilla, y
  mirándolo con la cabeza gacha, en la tercera ronda se leyó "derrumbado". La
  muñeca dobla 41° en vez de 24.
- **Sentado va derecho** (`ESPINA_SENTADO`: 1,5, 2 y 1,5°; antes 6, 6 y 4) y
  **no mira el pocillo antes de alzarlo**: va de mirar el estudio a mirar al
  frente. Encorvado 16° y con la cabeza gacha, desde la cámara de la cocina,
  que lo ve desde arriba, se le tapaba la cara.
- **La cabeza acompaña al cuerpo al ir a sentarse.** Fabri la veía girar raro.
  Medida cuadro a cuadro de 20 a 31 s, a los 24 s saltaba 60° en una décima, y
  a los 27,7 pasaba de un hombro al otro (de -52° a +52°) en un cuadro.
  Eran tres cosas:
  - `mirar` dejaba el giro clavado en el tope del cuello. Un punto que
    pasaba por detrás lo cambiaba de lado; ahora, pasado el tope, la cabeza
    vuelve al frente a medida que el punto queda más atrás.
  - Caminando miraba 1,3 s adelante en el camino: rodeando la isla iba a 57°
    del pecho y volvía en un segundo. Ahora mira 1 s adelante y un 40% hacia
    el frente del cuerpo (`ADELANTA_MIRADA`, `MIRA_AL_FRENTE`).
  - Ya sentado, la banqueta que miraba queda casi debajo de los ojos: sin
    rumbo, le giraba la cabeza 27° y la volvía en una décima. El giro de costado
    se apaga hacia la vertical.

  Ahora no pasa de 43° contra el pecho (al volver a la máquina) ni de 84°/s.
- **Y mira por encima del hombro, hacia la isla** (`vistazo`, de 6,5 a 9,9 s):
  el pecho se vuelve 26° (`VUELVE_PECHO`) y la cabeza va a la banqueta donde
  después se sienta. En la segunda ronda, de espaldas a la cámara de la cocina
  y mirando la taza los cinco segundos, se leía "parado e inmóvil, no se
  entiende qué hace". Que no se vea la máquina es del encuadre: la tapan él y
  las lámparas.
- **Un muslo contra el otro se perdona lo mismo que el resto, 1,2 cm**
  (`TOLERANCIA_ENTRE_MUSLOS`, en `chequear-traspaso.py`). Las dos piernas del
  short se pisaban 2,3 cm al girar y se perdonaba hasta 2,5. Abrir el paso no
  servía (1,7 cm lo bajó 2 mm: a 17 cm de la ingle el muslo casi no se corre),
  y ceñir sólo lo que cuelga, tampoco (de 2,3 a 1,9): lo que se pisaba era la
  holgura junto a la entrepierna. Ahora el short va ceñido por la cara de
  adentro del muslo, arriba (`holgura_adentro`, 4 mm) y en lo que cuelga
  (`adentro`), y nadie atraviesa nada con 1,2.
- **Sentado, lo que cuelga derecho queda como una tabla.** La musculosa colgaba
  recta desde los omóplatos; sentado, la espalda era una placa detrás de la
  cola y el panel blanco del costado, un triángulo suelto. `colgar` acepta
  `pega`: por ángulo, cuánto vuelve la tela al cuerpo en vez de caer recta. La
  musculosa la pega atrás del todo y a los costados a medias (`pegada`); el
  frente sigue cayendo derecho, como el de verdad. Los pesos no cambian de
  regla: el faldón copia los del vértice del cuerpo más cercano
  (`tejer_falda`), y pegado a la cola ese vértice es de la cola y no del aire
  de atrás. El short tiene 720 triángulos y no 420: con menos, cada pierna era
  un prisma.
- **Un short ancho, sentado, abre dos alas al costado de cada muslo.** El de
  Joaquín (ruedo a 65,5 cm y 16 mm de holgura) caía recto por afuera y por
  atrás. En *servicios*, que lo muestra de frente en el centro del cuadro, eran
  dos placas marrones; era el defecto más visible después de la tira roja de
  la gamer. `adentro` no alcanza, porque por afuera pega 0 y por atrás 0,3.
  `afuera` pega todo el contorno: con 0,8 quedaba un ala chica de un lado; con
  1,0 la pierna abraza el muslo. La boca de la pernera adelantada seguía
  ancha, como una campana: con `afuera` en 1,0 lo que le daba ancho era la
  holgura, que bajó de 16 a 10 mm. El revisor le dio "Casi": se lee como un
  short, aunque más corto, porque ceñido deja ver más muslo; y el ruedo es
  un borde recto y duro.

**El chequeo del cuarto no cuenta lo que el clip lleva en la mano.** El
portafiltro del grupo del medio sigue en el cuarto de Blender, y la mano que
lo agarra daba 1,4 cm adentro de `sanremo_mango_1`. `preparar-cuarto.mjs`
lee de cada clip propio sus cosas y anota en `personajes/reemplaza.json` lo
que `REEMPLAZA` esconde; `armar-cuarto.py` se lo cuelga a cada uno
(`ot_reemplaza`) y `probar`, en `chequear-traspaso.py`, saca esos sueltos
(`ot_suelto`) de los muebles de esa pose.

El clip pesa 137 KB con sus siete cosas: 1.063 cuadros de 156 pistas. El
portafiltro tiene 282 triángulos, el pocillo 296, la lechera 212, y entre el
café, la mancha de leche y los chorros, 120.

**El chequeo del cuarto mide lo que se ve.** `preparar-cuarto.mjs` le pasa a
Blender el clip propio en lugar de la pose compartida de su acción —el
`trabajar` de Iván reemplaza a `tipeando`: antes, por el nombre del archivo,
no la reemplazaba y el chequeo medía la compartida— y anota cuáles son
propios en `personajes/propios.json`. A un clip propio el chequeo no le
cuelga la cosa de la pose compartida (`EN_LA_MANO`): el mate de Joaquín va en
la derecha y la caja de la compartida, en la izquierda, le entraba en el
torso. Y sólo cuenta como `MAL` el par del reparto fijo; el resto sale con
`--`. Con eso el informe del 2026-12-19 pasó de 8 casos a *Nadie atraviesa
nada*; los 8 eran poses compartidas contra los muebles nuevos (la silla de la
isla a 46 cm, la gamer a 47) y el mate de la compartida.

**Los muebles tienen medidas reales y fijas**, y las poses se hacen contra
ellos (ver [el estudio](escena.md#la-segunda-vuelta-cada-uno-en-lo-suyo)). Antes era al revés: el mueble
salía de la pose compartida, y la isla quedaba con una mesa de 52 cm y un
asiento de 31.

#### Nilo en la PC gamer

Sentado hacia el borde de la silla, derecho, metido en el juego. La derecha en
el mouse y la izquierda en WASD.

- **La mesa es de 75 × 60** y la silla baja 5 cm por el pistón (asiento a
  47 cm). A 52 las rodillas pasaban la tapa.
- **Un apoyapiés bajo, de 10 cm, adelante.** Más alto no arreglaba nada: el
  traspaso era la corva contra el frente del asiento. Lo que lo arregla es
  correr la cadera hacia adelante hasta que las pantorrillas libran el asiento,
  y volver a sentarlo (`asentar_todo`, en `Jugar`).
- **La panza libra la mesa por 11,5 mm** echando el tronco 4° atrás. Se busca
  de a 1° hasta dejar 10 mm, midiendo en 0 y 2,5 s; los picos de la jugada se
  imprimen aparte (`la panza en los picos`): 13,5 mm metido (1,75 s), 10,7
  en el choque (3,7 s) y 12,1 suelto (4,25 s). El chequeo de la secuencia
  recorre igual el clip entero, un cuadro de cada tres, contra todos los
  muebles.
- **El mouse va en la mano.** Es un `prop_mouse` que viaja en el clip, y el
  del cuarto lleva `ot_suelto='mouse'`. El mouse es inalámbrico: el cable
  quedaba tirado donde estaba y la mano lo tocaba.
- **La mano agarra el mouse con la palma**: los nudillos a 5,5 cm del frente y
  los dedos curvados de la punta.
- Codos entre 108° y 138°; muñecas entre 8° y 23°.
- **La jugada tiene ritmo** (`ritmo` y `METE`, en `Jugar`): en lo tenso, con
  el pico a 1,75 s, se mete en la pantalla (Spine1 8°, Spine2 5°, y los
  hombros suben); después se suelta y cae un poco atrás. En la segunda ronda
  de relevamiento, sin esto, estaba igual en cualquier momento y desde la
  cámara de la gamer se leía como una estatua. Además se ladea de un lado y
  del otro, una vez por vuelta (`CURVA`, 4° en Spine2 y la mitad en Spine1):
  es decorativo, como quien dobla con el auto, y no sigue la ruta de la
  pantalla, que tiene curvas de 48 a 125 s. Con eso solo, dos revisores lo
  vieron "parejo, sin reacción": a los 3,5 s hay un choque (`respingo`), se
  echa atrás de golpe, con los hombros arriba, y vuelve despacio en 0,8 s.
  La mirada sigue en la pantalla: con la cara 10 cm más alta, giraba hacia la
  cámara y parecía que miraba afuera.

**El mouse no va en `REEMPLAZA`.** El cuarto horneado no lo trae: lo que lleva
una mano (`ot_suelto_mano`) sale sólo en `sueltos.glb`, de donde lo toma
`poses-mpfb.py`, así que en la mesa hay un solo mouse, el del clip. Con otro
en el puesto (`?reparto=gamer:…`) la pose compartida trae el suyo.

#### Joaquín con el mate

**El termo, con la muñeca en rango.** Fabri veía las muñecas antinaturales.
Al cebar, la izquierda se desviaba 62 a 67° hacia el meñique. Ahora va de 29°
mientras vierte y llega a 40° en la subida. Son dos cambios:
- La mano toma el termo 22° más arriba (`HACIA_CEBA` 0, -1, 0,4). Es lo que
  más bajaba la muñeca: de los cuatro giros que se probaron, el único que la
  llevaba por debajo de 25°.
- El codo va detrás de la mano y 10 cm afuera (`ALINEA_CEBA`). Justo detrás
  de la mano, el antebrazo entraba 6 cm en el torso al subir y al volver el
  termo; a 6 cm afuera, 1,8 cm.

El revisor dio "Casi": el codo más recogido le parece más creíble, y lo que
falta es la inclinación del termo, que ya estaba así.

La misma secuencia que la de Fabricio, a su medida: ceba, toma y vuelve a
cebar. Al cebar la muñeca izquierda se dobla hasta 99° para inclinar el termo.
Bajar el mate a las rodillas la llevó a 105°, así que quedó a la altura de la
panza. El revisor le dio "Casi": se lee que ceba, con el chorro entre el pico
y el mate. Queda esto: el termo sigue cruzando la remera en diagonal. El codo
casi horizontal y la punta de tela de la manga se fueron bajando el codo
(`CODO_CEBA`); la muñeca dobla 75° en vez de 59°, y el revisor dice que el
antebrazo cruza el pecho algo recto.

#### Iván en la isla

Tipea en el escritorio de 74 cm, sentado a 46, con la espalda contra el
respaldo. Codos de 115° a 129°; muñecas de 15° a 23°.

- **Las corvas libran el asiento por 4,1 mm.** La silla de la isla tiene el
  frente redondeado; se corre la cadera atrás y se vuelve a sentar, igual que
  en la gamer.
- **No lleva nada en la mano**: es el único clip propio sin `prop_`. Los tests
  de `cosasDeClip` y `clipsDePose` lo saben (`SIN_COSAS`).

### El rincón gamer, a la medida de Fabricio

**Quien posa está descalzo.** `fabricio_alto` (`fabricio-cuerpo.blend`) es el
cuerpo de MPFB sin ropa, y el del sitio tiene zapatillas: la suela bajaba
1,4 cm del pie desnudo y se metía en el apoyapiés. `SUELA` (1,5 cm) es el
aire que deja `poses-mpfb.py` bajo cada pie. Por ahora sólo está en la pose
de jugar. Rehacer las otras contra el cuarto nuevo no anduvo:

- el café pierde el alcance de la taza;
- el sillón no se puede medir, porque el respaldo nuevo está más bajo
  (`medir_sillon`);
- con la isla, la mesa baja 5 cm por vuelta y no converge.

~~El sitio no escala a Fabricio.~~ El cuerpo publicado mide 1,805 m en reposo
en Three y `altura` es 1,799 m. El sitio lo escala por 0,9967.

**En la pose de jugar, los cuatro van a la medida del autor.** El set gamer y
el apoyapiés se arman con la pose de Fabricio, así que `ajustar-poses.py`
(`A_SU_MEDIDA`) pone a los demás a su altura:

- las suelas, a donde pisa la suya;
- cada mano, a la altura de la suya (`por_lado`).

Con la media de las dos manos, la izquierda bajaba hasta la altura de la que
está en el mouse y se metía 6 mm en las teclas.

| | antes | ahora |
|---|---|---|
| chequeo del cuarto | 15 casos | **2 de 42** |

Quedan dos, y los dos son de cuerpos viejos que se rehacen en MPFB:

- **Joaquín** apoya el brazo izquierdo 0,7 cm en la almohadilla del
  apoyabrazos.
- **Nilo** hunde el muslo derecho en la espuma del asiento hasta 0,9 cm dentro
  de la bandeja de abajo. No se ve: queda dentro del almohadón.

### Fabricio, medido

| | antes (Rodin retocado) | MPFB |
|---|---|---|
| triángulos | — | **7.202** |
| `.glb` | 79 KB | 107 KB |
| textura | 1024², KTX2 de 818 KB | 1024², KTX2 de 1.072 KB (WebP sin pérdida de 678 KB) |

Por partes: cuerpo 3.943, pelo 912, short 419, musculosa 700, zapatillas 652,
anteojos 404 y ojos 172.

*2026-12-18, GTX 1050 Ti, 1600 × 900, contra el sitio compilado y con Blender
cerrado.* **60,2 fps**, 33 llamadas y 158.947 triángulos por cuadro. VRAM:
13,5 MB de texturas y 5,5 de búferes, **19,0 de 32 MB** en el contexto de la
escena.

### Iván, Joaquín y Nilo sobre MPFB

El mismo recorrido que Fabricio. Las medidas de cada uno están en
`gente_mpfb.py`.

| quién | triángulos | `.glb` | KTX2 | `altura` | descalzo | calzado |
|---|---|---|---|---|---|---|
| Iván | 7.014 | 102 KB | 1.131 KB | 1,801 | 1,77 | zapatillas grises y medias, suela de 1,7 cm |
| Joaquín | 7.068 | 105 KB | 1.112 KB | 1,837 | 1,80 | ojotas negras, 1,5 cm |
| Nilo | 7.343 | 107 KB | 997 KB | 1,768 | 1,73 | zapatillas oscuras, 1,7 cm |

Los 52 huesos se llaman igual que los de Fabricio. Cada uno es una malla con un
material.

La ropa es toda propia y sin marcas:

- **Iván**: remera gris de cuello redondo y short azul.
- **Joaquín**: remera blanca con una carita propia (`joaquin-frente.png`),
  short negro, ojotas y un tatuaje genérico en el antebrazo.
- **Nilo**: camisa azul marino con cuello, botones y mangas arremangadas; jean
  claro ancho; anteojos de marco fino.

**El pecho de Nilo es de hombre** (2026-12-20). Con el peso (0,52), el
pectoral de MakeHuman quedaba como una masa redonda y baja, con el pecho de
arriba hundido: medido de perfil, caía 2,7 cm de su punto más adelantado a
1,35 m de alto, y el de Fabricio, 0,8. La camisa colgaba de ahí y se leía como
el pecho de una mujer. Para no tocar los macros, que también mueven la cara,
lleva targets del torso: más músculo en el pectoral, el volumen hacia arriba,
sin punta y un poco menos de contorno (`gente_mpfb.py`). El pectoral queda como
una placa que nace de la clavícula, con el mismo ancho de pecho (64,8 cm).

Con ese pecho quedó un agujerito sin área en la camisa, sobre el pectoral
derecho, más abajo que la V, y `cuello_camisa`, que tomaba el borde más bajo
como fondo de la V, armaba el cuello alrededor de él: la camisa salía sin
cuello. Ahora busca el fondo de la V en el medio.

Prendas nuevas en `vestir-gente.py`: `remera` (que también hace la camisa),
`cuello_camisa`, `pantalon` y `ojotas`.

**La cara sale del retrato del sitio.** `public/team/<quien>.webp` está en gris:
se proyecta y se colorea con el tono de piel medido en una foto de cuerpo.
Las fotos se leen de `blender/fotos/` y no se copian a ningún lado.

**La piel que la ropa tapa de cerca no se dibuja** (`bajo_la_ropa`, en
`hornear-gente.py`). Un rayo hacia afuera de cada vértice busca la remera, la
camisa, la musculosa, el short o el jean a menos de 3 cm, a más de 1,5 cm de sus
bordes.
Con el brazo levantado para cebar, la piel del hombro atravesaba la manga de
Joaquín y se veían manchas de piel sobre la remera; en la gamer, con los
hombros hacia adelante, la espalda de Nilo tapaba la camisa entera. Cerca
de un puño o de un ruedo la piel queda, o se vería el hueco.

Lo mismo con el pantalón bajo la camisa o la remera (`sin_lo_tapado`): la
cintura del jean no se dibuja donde la tapa la camisa. Atrás la camisa cuelga
a más de 3 cm de la cola, y sentado la cola la atravesaba: junto al ruedo se
veía un serrucho de jean sobre la espalda de Nilo. En las caras que miran
hacia atrás el rayo busca hasta 6 cm (`ALCANCE_SOBRE_EL_JEAN`). Adelante no:
sentado, la camisa se abre en V y sin el jean de abajo quedaba un hueco entre
las piernas. Quedan tres puntitos junto al ruedo de atrás, contra el respaldo
de la gamer.

**El short negro de Fabricio, de un solo tono, sentado y de costado era un
bloque.** `mat_short` lo aclara donde la tela mira adelante en reposo, que
sentado es arriba del muslo, y lo oscurece atrás y en la corva. Le suma la
costura de afuera de cada pierna y la del ruedo. Con `luz` en `#33343b` el
revisor lo veía gris carbón, frío contra la luz de la cocina: va en `#242428`,
que se sigue leyendo negro. La silueta no cambió: sigue siendo un tubo recto
que cuelga del muslo.

Los tres puntitos de Nilo contra el respaldo de la gamer no se ven desde
ninguna cámara del sitio: el respaldo tapa la espalda entera.

**El jean de Nilo es claro, y de un solo tono queda plano** bajo el LED rojo de
la gamer. `mat_jean` lo gasta al frente del muslo y la rodilla (`gastado`) y lo
oscurece a los costados y en la corva (`pliegue`), con la normal de la pierna.
En Blender se lee; en el sitio, con el LED y la luz en bandas, apenas: la
pierna que cae al piso sigue siendo un tubo claro.

**La luz de la pantalla de la gamer está en la pantalla** (`LucesDePuesto`,
en `Cuarto.tsx`, a 0,8 m delante del puesto). A 0,46 m quedaba a unos 25 cm de
la cara de Nilo, que juega inclinado: le quemaba el frente del pelo y la
frente, y el revisor lo leyó como una vincha celeste. Desde la pantalla, con
2,5 en vez de 1,4, la cara sigue azulada y el pelo queda oscuro.

**Cada cara de la ropa mira para afuera** (`orientar`, en `hornear-gente.py`).
El sitio no dibuja la cara de atrás de un triángulo, y Blender sí: la camisa de
Nilo tenía 1.098 caras al revés —la espalda entera— y en Blender se veía
perfecta. En la gamer salía hecha jirones, con la botonera a la vista desde
atrás. `recalc_face_normals` no alcanza: el cuello doblado es el mismo paño
dado vuelta, y con un solo sentido para toda la prenda o el cuello o la camisa
quedan al revés. `orientar` separa la prenda en paños —lo que queda entre
dobleces de más de 120°— y da vuelta el que mira hacia la piel.
`hornear-gente.py -- <quien> --orientar` lo hace sobre el archivo de origen que
ya hay, sin volver a hornear. Para verlo como el sitio, el render de Blender va
con `show_backface_culling`.

Trampas:

- **El retrato está sacado de cerca.** Las orejas y la coronilla salen chicas,
  y agrandarlas por las marcas daba caras anchas. Se corrigió a mano.
- **El calce estira lo que no puede explicar.** A Joaquín la frente le llegaba
  a un cráneo de 13,3 cm: se topó.
- **Agrandar el casco de pelo por un factor da un hongo.** El pelo es el cráneo
  más un espesor, no el cráneo por un número.
- **El escote subía por la garganta.** Sólo el frente del escote se inclina con
  el cuello.

### Control de los modelos publicados (2026-12-20)

Se decodificaron los 54 GLB de `public/`, con 18 animaciones y 158.470 claves.
`team.test.ts` controla los índices, los valores finitos, los tiempos crecientes,
los giros normalizados y los pesos de cada vértice, incluida la ropa. Los
cuatro PS1 tienen 52 huesos con peso y pistas de giro para las 30 falanges,
los pies y las puntas. En los cuerpos anteriores, Joaquín y Nilo sólo tienen
articulado el índice de cada mano. No hay que exigirles el rig de los PS1.

**Apoyo de los clips propios.** Se corrige en Blender con giros de muslo,
pierna y pie. La cadera y todo lo que está por encima, las cosas, las puntas
y los tiempos quedan como en la secuencia original. En la isla y el sillón
cuentan los 12 mm de alfombra y en la gamer los 96 mm del apoyapiés. En el
café hay que respetar el vuelo de cada paso y medir contra el aro al sentarse.

Antes del ajuste, con `AnimationMixer` y los cinco clips propios, a 30 muestras por segundo,
se midió el mínimo en Y de los vértices cuyo peso mayor corresponde al pie o
a la punta, sumando el alto de cada `puesto_*` de `cuarto.166ab45ce2.glb`.
Son alturas respecto de Y = 0, en mm, redondeadas. En la gamer hay apoyapiés.

| Clip | Izquierdo | Derecho |
|---|---:|---:|
| Iván, isla | 16 | 19 |
| Joaquín, sillón | 12 | 12 |
| Nilo, gamer | 96 | 93 |
| Fabricio, sillón | 16 | 13 |
| Fabricio, café (mínimo durante la secuencia) | −23 | −22 |

En el primer cuadro del café ambos pies estaban a −6 mm. Subir el cuerpo
también habría desplazado las manos y el portafiltro.

**Después del ajuste, en los GLB finales.** `pies.test.ts` mide a 60 muestras
por segundo, incluidas las mitades entre claves. Cuenta también la pantorrilla
porque parte de la suela tiene ahí su mayor peso. En Iván, por ejemplo, mirar
sólo pie y punta deja afuera el punto más bajo del zapato derecho. Alturas
mínimas en mm sobre Y = 0 con `cuarto.03c3de39b5.glb`:

| Clip | Izquierdo | Derecho | Superficie |
|---|---:|---:|---|
| Iván, isla | 12,37 | 12,38 | Alfombra |
| Joaquín, sillón | 12,36 | 12,31 | Alfombra |
| Nilo, gamer | 96,45 | 96,40 | Apoyapiés |
| Fabricio, sillón | 12,39 | 12,21 | Alfombra |
| Fabricio, café | 0,16 | 0,16 | Piso |

El café empieza a 0,28 y 0,30 mm. Hasta que sube a la banqueta, siempre hay
un pie a menos de 1,8 mm del piso. Sentado, desde 25,16 s, quedan entre 0,21 y
0,44 mm sobre el aro. La punta cuelga por delante. Para medir el contacto,
`scripts/pies.ts` tira rayos hacia arriba desde las aristas de la cara
superior del aro publicado, cada 2 mm como máximo, contra el calzado deformado.

Para rehacerlo, después de exportar con `secuencias-mpfb.py`, correr
`node scripts/apoyar-pies.mjs <carpeta-temporal-vacía> [ruta-a-blender]`.
Three mide el cuerpo publicado a su escala y `apoyar-pies.py` resuelve en
Blender la rodilla y el tobillo conservando la orientación del pie. Se vuelve
a medir hasta que el calzado apoya. Copiar los clips resultantes de cada
subcarpeta a `public/models/poses/<quien>/` y correr
`pnpm exec vitest run src/scene/pies.test.ts src/scene/clipsDePose.test.ts src/data/team.test.ts`.
El ajuste y la recompresión sin volver a cuantizar las demás pistas sumaron 30.992 bytes
entre los cinco archivos. Al comparar las 815 pistas con las originales sólo
cambiaron 24 giros de piernas y pies.

En el control original, cada cinco muestras se compararon los vértices que coinciden en
reposo en la malla vestida. La mayor separación fue 0,35 mm en Nilo. Esta
prueba no detecta la piel que atraviesa la ropa ni los cruces con los muebles.

`clipsDePose.test.ts` compara el final de cada clip propio con su punto de
vuelta, incluidos los objetos. Los cuatro bucles compartidos de MPFB cierran
también.

### Lo que queda

Lo de acá sigue abierto. Los perfiles y la mandíbula, que salen más blandos que
en las fotos, son de forma: no entran en lo que Fabri decidió dejar (ver
[Lo que no se marca en un relevamiento](#lo-que-no-se-marca-en-un-relevamiento)).

- **El short de Fabricio, sentado y visto de costado**, ya tiene forma por el
  sombreado, pero la silueta sigue siendo un tubo recto (el revisor: "Casi").
  Haría falta afinar la pierna hacia el ruedo en `vestir-gente.py` y volver a
  chequear los clips con la ropa puesta.
- **El agarre del pocillo, sentado, se lee mejor pero no del todo** (el
  revisor: "Casi"). Con el asa hacia el living la mano queda al costado de la
  taza; el asa, blanca contra la loza blanca, se ve como un aro chico. El
  índice queda a 9 mm del centro del agujero: más rodea el asa que pasa por
  ella.
- **La lechera no está en el cuarto**: aparece con el clip del café. Con otro
  en la cocina (`?reparto=cafe:…`) no hay lechera en la bandeja.
- ~~El desfase de las poses compartidas no anda~~. Se fija después de
  `reset()` (ver *Los clips propios*).
- **El pelo de Fabricio, de costado y de 3/4, sigue leyéndose como un casco**:
  de frente la silueta está despeinada (`mechas_arriba`), pero de costado es
  una cúpula con el borde parejo. Lo que falta es volumen asimétrico y un borde
  de frente menos recto.
- **El pelo de Iván, Joaquín y Nilo es un casco liso.** Con 912 triángulos se
  lee como pelo oscuro abultado, no como rulos.
- **Los perfiles de Nilo y de Iván** salen más blandos que en las fotos, y sus
  pupilas quedan 4,5 mm altas.
- El jean de Nilo no tiene pierna adentro: si una pose levanta mucho el ruedo,
  se vería el hueco.
- **El cuarto se rearmó para esta gente**: de 15 casos quedan 2, de Joaquín y
  Nilo (ver *El rincón gamer*). Las poses del café, el sillón y la isla
  siguen siendo las de antes del rearmado.
- **La suela en las poses compartidas.** El cálculo original dejaba la
  zapatilla 1,4 cm dentro del piso. Hay que arreglar `medir_sillon` y el
  café contra el cuarto nuevo, y cortar la vuelta de la isla. Para los clips
  propios, ver las alturas medidas en el control de los modelos publicados.
- **El OK de Fabri**, con las capturas al lado de sus fotos. Después, Iván,
  Joaquín y Nilo por el mismo camino, cada uno con su ropa: Iván con remera
  gris y short azul; Joaquín con remera blanca con la carita, short negro y
  ojotas; Nilo con camisa azul marino arremangada, jean claro ancho y
  anteojos.
- Las poses se hicieron con el cuerpo de Fabricio. Con los otros tres las
  sigue acomodando `ajustar-poses.py`, que tiene que volver a pasar cuando
  cada uno tenga su cuerpo MPFB.
- La mandíbula de perfil sale más llena y más blanda que en las fotos.
- El borde de las medias sale dentado, y el atlas usa más o menos la mitad
  del espacio.
- La taza mide 5 cm de alto, y la mano del mouse lo agarra en garra y no lo
  mueve.
- Los portafiltros de los costados siguen en el cuarto; el del medio y el
  termo los reemplazan los de los clips (ver *Los clips propios*).

## Tercera pasada de los cuatro

Al publicar cada cuerpo, `detalle_retrato.py` trabaja las facciones, los ojos
y la silueta del pelo. `detalle_vestuario.py` pinta pliegues y terminaciones.
`detalle_apoyos.py` separa las articulaciones, los talones, las punteras y
los materiales del calzado. La pintura se extiende por fuera del borde UV
para que los niveles reducidos de textura no tomen el fondo.

En el café, el hombro derecho acompaña el paso y despeja el short al girar
y al subir la rodilla. Los dos controles son complementarios. En Blender,
`revisar-cuadros.py` usa los obstáculos del estudio y las regiones del cuerpo.
En los GLB, `auditar-contactos.mjs` distingue falanges, manos, prendas y
objetos en los tiempos reales de las pistas. Un corte entre dos superficies
en una costura no indica por sí solo que se vea piel por fuera de la prenda.

`detalle_mangas.py` da holgura en las sisas de Fabricio y la clavícula de
Joaquín. Al final de la generación, `agarre-cafe.mjs` corrige los giros de
doce falanges y `agarre-mate.mjs` ajusta los sorbos de los dos clips del
sillón. `apoyo-mouse.mjs` levanta la cola del mouse de Nilo bajo la palma
y afina los laterales junto a los botones sin mover la base del pad.

## Retratos, ropa y agarres del 21 de diciembre

El perfil de cada corte se construye en `cabello_ps1.py` a partir del
volumen, la raya, el nacimiento y la dirección de los mechones. La
parte alta se ajusta a la altura usada al calibrar las manos. Las patillas
y la nuca quedan unidas a la cabeza. El color se pinta en el atlas del
personaje. Se conserva un material por cuerpo.

La camisa de Nilo tiene una botonera continua y un frente más recto.
Los ribetes y las sisas de Fabricio tienen espesor. En las remeras de
Iván y Joaquín se corrigieron los pliegues del pecho y los dobladillos.
Los hombros, las mangas y la flexión de los codos se ajustan sobre el
cuerpo vestido antes de comprimirlo.

Los cuatro moldes se pintan en milímetros sobre el cuerpo en reposo con
`tejidos_ps1.py`. La distancia al borde se mide en 3D y se transfiere
al atlas por coordenadas baricéntricas en `detalle_vestuario.py`. Se
extiende un téxel de margen alrededor de cada isla antes de comprimir.
El relieve acompaña la flexión con los mismos huesos del cuerpo.

- Nilo usa camisa azul con canesú, bolsillo, botones y puños doblados,
  y jean con costura a contratono. La espalda cubre el omóplato al jugar.
- Iván usa una remera gris jaspeada de manga raglán azul.
- Joaquín conserva la carita en una remera cruda con puños y cuello de
  punto y una línea de color del estampado.
- Fabricio lleva el 23 adelante y atrás, tejido deportivo perforado,
  paneles laterales y short a juego. El vivo acompaña al hombro al beber.

`corte_remera.py` y `corte_basquet.py` trabajan después de
`detalle_mangas.py`. El cuello tiene una vuelta interior. Los pesos de
la musculosa se interpolan sobre la piel debajo del borde.
`agarre-mouse.mjs` acerca pulgar y meñique a los flancos del mouse
manteniendo el clic y la orientación de la muñeca.

El ajuste final de los dos clips del sillón se calcula sobre las mallas
de referencia de `71f8449` con `ajuste-contacto-mate.mjs`. Al cambiar
una falange fija a una pista animada se interpola el giro. Se verifica el
resultado en las mallas publicadas con `auditar-contactos.mjs`. Las cifras
de cruces en apartados anteriores corresponden a las versiones de cada
prueba, no al clip del circuito completo.

En las cuatro prendas se eliminan las etiquetas con las iniciales del estudio,
también las de los pantalones. Se conservan el 23 de Fabricio y la carita
de Joaquín. El short del sillón tiene ruedos cerrados, con espesor y sombra.
La camisa de Nilo cae desde los hombros sin el volumen añadido sobre la
columna que compensaba el antiguo puño de la manga izquierda.

En la camisa de Nilo, el puño toma el giro del brazo. El tramo hasta
el codo se cierra con el anillo del corte de piel, copiando posiciones,
pesos y UV del mismo atlas. El puño no acompaña el giro del mouse.

La V de la camisa tiene una vuelta interior hasta el pecho que impide ver
el fondo entre el cuello y la piel. Al adelantar el hombro para jugar,
la tela detrás de la manga forma un pliegue suave para que el reflejo
rojo de la PC no parezca un corte. En la cintura, los costados del jean
quedan debajo de la camisa al sentarse. Los tres ajustes se hacen en
`detalle_mangas.py` antes de exportar el cuerpo de Nilo.

En Inicio hay que mirar los cinco segundos completos de `jugando`, en
especial la inclinación hacia la pantalla y el respingo. El canesú y la
botonera acompañan el mismo tramo del torso a cada altura. La camisa no
debe quedar anclada a la cintura mientras avanzan los hombros.
`camisa.test.ts` mide a 60 Hz dos franjas centrales de la prenda en el GLB
publicado, de 1,33 a 1,36 m en reposo. Al moverse el pecho más de 1 cm,
la tela debe desplazarse menos de 5 mm respecto de `Spine2`. En los 196
vértices de esas franjas, el máximo bajó de 34,36 a 3,69 mm.

Al exportar cada cuerpo se generan primero el GLB, el WebP sin pérdida
y el KTX2 con mipmaps en un directorio temporal. Blender instala los tres
en `public` una vez comprobada la codificación. Si falla la compresión se
conservan los archivos del personaje anterior.

### La pausa de la extracción

En la cocina publicada, `circuito-cafe.mjs` sustituye la mano en la
cintura. La pose original elevaba el codo izquierdo por encima del
hombro y doblaba el brazo sobre sí mismo. Se conserva el giro del
torso, se deja descansar el brazo al costado y se anticipa el alcance
con una flexión del antebrazo antes de volver a tomar el pocillo.

### Las suelas de Fabricio

`detalle_apoyos.py` distingue las dos zapatillas y medias por sus islas de
geometría. Cada zapatilla completa sigue a `Foot`. El talón antes recibía
hasta un 72 % de peso de la pantorrilla. La media pasa de pie a pierna a lo
largo de 55 mm desde el tobillo. `ToeBase` permanece en el rig y las
animaciones para mantener su compatibilidad, sin doblar la punta.

Pasar el circuito completo a `apoyar-pies.mjs` como tercer argumento.
La marcha fija una huella por apoyo, despega de punta y contiene el giro
de los tobillos. Al sentarse, las suelas apoyan en el aro de la banqueta.
También hay que recalcular el apoyo del sillón alternativo al cambiar el
calzado. `pies.test.ts` verifica los 32 pasos, la altura, la inclinación,
el patinaje y la rigidez de la suela a 60 Hz. Al muestrear los 50,4 s
del circuito a 120 Hz se midieron 4,53° de inclinación máxima de la
punta hacia arriba y 0,93 mm de desplazamiento máximo en un apoyo.
En la ida y la vuelta el brazo derecho se abre por fuera del muslo.
A la vuelta se espera a que la mano pase el borde de la isla antes de
separarla del pantalón.

### Las perneras de Fabricio

El ribete rodea las dos rodillas al caminar, sentarse en la banqueta y
recostarse en el sillón. El short es más largo que el de Joaquín. El corte
de piel subía en zigzag dentro de la tela y, al doblar la rodilla, la
pantorrilla cruzaba el ruedo. Por eso `corte_basquet.py` termina primero
los pliegues y recién después llama a `cerrar_short` de `detalle_mangas.py`.

`pernera_basquet` corta la piel a 56 cm en reposo, redondea la hilera
vecina para evitar una punta oscura y reparte la flexión de la corva entre
muslo y pantorrilla. El doblez vuelve 4 mm hacia adentro. El forro copia
posición y pesos de la orilla de piel, y toma sus UV del paño oscuro
delantero para que la franja blanca lateral termine en el ribete.

El GLB de Fabricio tiene 17.879 triángulos y pesa 165.832 bytes. El WebP
generado fue idéntico y se conservó el KTX2. En Blender 5.3, a 30 Hz,
el control local sobre el GLB descomprimido recorrió 1.513 cuadros de
`cafe` y 421 de `viendo` sin cruces en las perneras ni con las manos.
Los 182 triángulos del forro y los 216 del doblez conservaron área en
la malla y en las UV.

### Controles sobre los cuerpos publicados

- `revisar-cuadros.py -- --actualizar` comprueba 3.017 cuadros a 30 Hz en
  Blender contra los muebles y las partes de cuerpo definidas en el control.
- `node scripts/auditar-contactos.mjs public --regresion --intermedios=3`
  recorre las cinco pistas a su ritmo nativo con tres pasos extra por
  intervalo, 16.853 muestras. Comprueba las manos contra prendas, objetos
  y cabeza. Entre los segundos 6 y 8 de la extracción también exige que
  el codo quede al menos 12 cm por debajo del hombro y que la flexión
  del brazo izquierdo no supere los 90°. En cada sorbo la bombilla debe quedar a 2 mm o menos de la
  superficie de la cara sin cortarla. El punto más cercano medido fue
  0,52 mm en Joaquín y 0,81 mm en la variante de Fabricio.

### Mano izquierda al cebar en el sillón

`sorbo-mate.mjs` ajusta la muñeca de Joaquín y reparte el cierre del
medio y del meñique entre sus dos primeras falanges. La palma y cada uno
de los cinco dedos deben mantenerse a 2 mm o menos del cilindro durante
todo el clip, incluso al levantar y bajar el termo. La mayor separación
medida en las 6.241 muestras fue de 1,61 mm.

En el reparto alternativo Fabricio sujeta el asa con el índice y el medio.
Al cebar, el codo gira hasta 12° alrededor del eje que une el hombro con
la muñeca. La mano conserva su orientación y posición en cada clave.
Este movimiento evita que el antebrazo cruce la palma. En las 3.361
muestras los dos dedos se mantuvieron a menos de 1,76 mm del asa.
En ambos clips se conservan las pistas del mate, el termo y el agua.

En el sillón, `--regresion` comprueba estos apoyos y los cruces de la
muñeca izquierda en cada clave y al menos tres veces por intervalo. Un
cruce entre la palma y el antebrazo falla aunque las caras compartan un
vértice. También se comprueba el antebrazo contra el asa y el cilindro
del termo. Los dos clips pasaron sin cruces de muñeca ni de manos con
objetos. En Blender 5.3 el control a 30 Hz sobre los 1.202 cuadros del
sillón tampoco encontró traspasos de cuerpo o muebles.
