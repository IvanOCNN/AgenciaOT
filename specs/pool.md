# El pool: jugar en la mesa del estudio

Fabri pidió el 2026-12-18 poder jugar al pool tocando la mesa del estudio: un
pool en 2D, visto desde arriba, con el taco, la línea de lo que va a hacer la
bola y contra otra persona. La mecánica es la del género; el juego es nuestro:
la mesa, las bolas, el taco y la letra son del estudio, sin nombre, marca ni
piezas de ningún juego existente.

---

## Qué hace

1. **Elegir Pool en el menú superior.** Sólo allí se puede jugar. La mesa de pool del estudio tiene una caja invisible
   encima. Con el cursor arriba, mano; al tocarla —clic o dedo— aparece el
   botón **Jugar al pool** donde se tocó. Se va con Esc, con un toque en otro
   lado o al mover la página. El juego se carga al entrar a Pool.
2. **Jugar.** El juego tapa la pantalla entera y **la escena 3D deja de
   dibujar** (`frameloop` en `never`): queda el último cuadro debajo y los 60
   fps son del juego.
3. **Elegir contra quién.** *2 jugadores*, por turnos en el mismo dispositivo,
   o *contra la compu*. Al terminar: revancha (saca el otro) o cambiar de modo.
4. **Salir.** El botón de arriba o Esc vuelven al estudio. La partida queda
   como estaba: al volver a la mesa sigue.

El botón «Jugar al pool» tiene fondo negro al 65 % y foco visible.
Queda abajo a la izquierda hasta tocar la mesa. Adentro, las flechas giran
el taco (con Mayúscula, fino) y
cambian la fuerza, Enter o espacio tiran, Tab da vueltas entre los botones del
juego y Esc sale. Los avisos se leen en una región `aria-live`, y mientras
se juega el resto del sitio (`#root`) queda `inert`. Al cerrar, el foco vuelve al
botón que lo abrió o, si ya no está —el flotante se desmonta al abrir—, al
botón de teclado, que siempre está (`src/juegos/foco.ts`; vale para RUTA 12).

Si el juego tarda en bajar se ve *Cargando el pool…* (Esc también sale); si no
baja, se cierra solo y el estudio sigue.

El juego usa el idioma de la página (español, inglés o portugués de Brasil)
desde la invitación hasta la revancha. El marcador, las instrucciones, los
avisos de falta y el resultado se traducen con `t` de `src/idioma.ts`. El
lienzo y la región `aria-live` comparten el aviso de cada turno. Las claves de
los modos y grupos siguen en español. En pantallas angostas el aviso se
reparte en renglones para que se lea quién recibe la blanca tras una falta.

## Cómo se juega

**Apuntar.** Se arrastra desde cerca de la blanca: el taco apunta en sentido
contrario al desplazamiento desde el agarre. Así, agarrar la blanca por un
borde no desvía el tiro. La fuerza es el largo del arrastre —a fondo con 110 a 220 px
CSS, según la pantalla— y se ve en una barra de vúmetro, al costado o abajo.
Al soltar se toma la última posición del puntero. Soltar casi sin arrastrar
no tira, y un `pointercancel` (el
sistema que se queda con el gesto) tampoco. Igual con mouse y con dedo: son
eventos de puntero, con el lienzo en `touch-action: none`, y manda el primer
dedo que agarró.

**La guía** se ve desde que empieza el apuntado, incluso antes de arrastrar.
Muestra la línea de la blanca hasta la primera
bola o banda, la bola fantasma donde toca, hacia dónde sale la bola tocada y
hacia dónde sigue la blanca (a 90°, porque no hay efecto). Si lo primero que
toca sería falta, se pinta de rojo.

**Las reglas** (`reglas.ts`), una bola ocho simplificada:

- Saque desde la cocina (el primer cuarto de la mesa), con la blanca en mano.
- La mesa arranca abierta. La primera bola que cae sin falta reparte: esa
  familia para quien la metió, la otra para el otro.
- Quien mete una de las suyas sigue; si no, pasa el turno.
- **Falta**: meter la blanca, no tocar ninguna bola, tocar primero una del
  otro, la 8 con la mesa abierta o, con las propias limpias, cualquiera que no
  sea la 8. El otro pone la blanca donde quiera.
- La 8 en el saque vuelve al punto del pie (si entró también la blanca, la
  falta corre igual). Después, meterla habiendo limpiado las propias y sin
  falta, gana; antes de tiempo o con falta, pierde.

Quedan afuera a propósito: cantar la tronera, la banda obligatoria después del
toque y el efecto de la blanca.

## La física

`fisica.ts`, sin React ni DOM, en unidades de mesa: el paño mide 1000 × 500
(la de verdad, 1,98 × 0,99 m, así que una unidad son unos 2 mm) y la bola tiene
radio 11.

- **Paso fijo de 1/480 s.** A fondo (1700 u/s) una bola avanza 3,5 unidades
  por paso: lejos de atravesar otra. El juego corre los pasos que tocan por
  cuadro, con tope de 0,1 s si la pestaña se trabó.
- **Choque entre bolas**: masas iguales, impulso sobre la línea de centros,
  rebote 0,96. **Vuelve atrás hasta el toque exacto** antes de chocar: el paso
  las encuentra ya metidas una en otra, y con la línea de centros de ese
  momento un corte salía varios grados torcido y la compu erraba tiros que
  había calculado bien.
- **Bandas**: seis segmentos cortados en las bocas; sus puntas redondean las
  bocas solas. Rebote 0,78.
- **Paño**: frena con una desaceleración fija (230 u/s²) más un poco
  proporcional a la velocidad. Por debajo de 3 u/s, quieta.
- **Troneras**: cae la bola cuyo centro entra en el radio de una de las seis.
  La que se escapa de la mesa por una boca cae en la más cercana.

## La compu

`ia.ts`. Para cada bola suya y cada tronera busca el tiro de bola fantasma,
descarta los tapados, los cortes de más de ~72° y los que entran de costado a
una tronera del medio, prueba los diez mejores **en la física de verdad** y se
queda con el que la deja seguir sin falta. Con bola en mano prueba lugares
detrás de cada bola, mirando a cada tronera. Después le suma un error normal:
0,7° de ángulo y 6% de fuerza, para que se le pueda ganar. Piensa unos 20 ms;
después mueve la blanca, gira el taco y lo carga en 1,5 s, para que se vea.

## El dibujo

`dibujo.ts`, en un búfer chico estirado por un entero de píxeles del
dispositivo (`vista.ts`): ~320 de alto, así que en un 1600 × 900 cada píxel
del juego son 3 de pantalla. Todo a mano, sin antialias: discos de renglones,
líneas punteadas, una trama de dos verdes para el paño y la letra Taragüí a 8
px, cargada aparte con `FontFace` como *Taragui Pool* para no depender de las
pantallas. La paleta es la de `pantallas/pincel.ts`; el paño y la madera, los
de la mesa del estudio un punto más oscuros. Parado, la mesa va girada 90°.
La mesa se dibuja una vez por tamaño de pantalla en un lienzo aparte y después
se copia: la trama del paño son miles de píxeles sueltos.

Las 16 bolas también se dibujan una sola vez en un lienzo transparente por
radio en píxeles. Cada una tiene una silueta circular, sombra desplazada,
luz arriba a la izquierda, un borde oscuro y un brillo de lámpara. Las rayas
y el sombreado quedan dentro de la silueta. Por cuadro se copia un recorte
por bola, a coordenadas enteras, conservando el aspecto pixelado.

Alrededor de la mesa no hay negro: está el piso del estudio visto desde
arriba, tablas de madera a lo largo de la mesa con juntas y vetas, y la sombra
de la mesa casi debajo. La luz sale de las tres lámparas que cuelgan sobre el
paño y se apaga hacia los bordes en cinco escalones trameados con un Bayer de
2 × 2, como la luz en bandas del estudio. Las tablas y la luz van en el mismo
lienzo guardado que la mesa: no se pagan por cuadro. Arriba y abajo, una
franja oscura deja leer el marcador y el aviso sobre la madera.

El taco tiene punta de tiza, virola, madera clara y culata oscura; se va hacia
atrás con la fuerza y en el golpe vuelve a la bola en 90 ms. Las manos no
están: el taco solo se lee bien a este tamaño.

El sonido es sintetizado (`sonido.ts`): el clac entre bolas, la banda, la bola
que cae y el taco, con tope de tres por cuadro. Respeta el silencio de
`audio/sfx.ts`.

## Dónde vive

| archivo | qué hace |
|---|---|
| `src/juegos/pool/abierto.ts` | si se está jugando y dónde se ofreció; la mesa en el estudio; la carga perezosa |
| `src/juegos/pool/ZonaPool.tsx` | la caja sobre la mesa, dentro del canvas |
| `src/juegos/pool/OfertaPool.tsx` | el botón "Jugar al pool", con `src/juegos/Oferta.tsx`, sólo desde Pool (`specs/camaras.md`); la caja se pregunta si algo la tapa con `src/juegos/tapada.ts`. Los dos los comparte RUTA 12 (`specs/ruta.md`) |
| `src/juegos/pool/JuegoPool.tsx` | el juego: el lienzo, los punteros, el teclado y el HTML de encima |
| `src/juegos/pool/motor.ts` | la partida: fases, turnos, el golpe, la compu animada |
| `src/juegos/pool/fisica.ts` · `reglas.ts` · `guia.ts` · `ia.ts` | lo puro, con sus tests |
| `src/juegos/pool/vista.ts` · `dibujo.ts` · `sonido.ts` | pantalla y parlante |
| `scripts/ver-pool.mjs` | capturas de escritorio y celular, y los fps jugando |

Sólo `abierto.ts`, `ZonaPool.tsx` y `OfertaPool.tsx` entran en la carga
inicial (unos 3 KB). El juego es un trozo aparte de 30 KB (12 KB comprimido)
que se baja con el primer hover o toque de la mesa.

**La mesa no tiene ancla en `cuarto.glb`**: está horneada junto con todo, así
que su caja sale de `armar-cuarto.py` (`POOL` = (5,37, -2,86) de Blender, sin
giro) y de `mesa_pool.py` (2,36 × 1,38 × 0,86), en `MESA_EN_EL_ESTUDIO`. Si la
mesa se mueve en Blender, hay que moverla ahí. Como en la inspección, la caja
pregunta si algo del estudio la tapa antes de ofrecer.

## Parámetros

```
?pool=no   sin la entrada al pool
```

## Lo que se midió (2026-12-18, GTX 1050 Ti, 1600 × 900)

- El estudio, con la caja puesta: 60,1 fps, 30 llamadas, 159.121 triángulos
  (`medir-fps.mjs` contra `vite preview`). La caja no se dibuja.
- Jugando: 60 fps (`ver-pool.mjs`), con la escena 3D en pausa.
- Una partida entera de la compu contra la compu termina en unos 40 tiros; el
  test de `motor.test.ts` juega tres.

## Pendiente

- **Jugar en línea contra otra persona.** Necesita un servidor que reparta
  las partidas y haga de árbitro, y su propia revisión de seguridad. Anotado
  en [`pendientes.md`](pendientes.md).
- Que Fabri lo juegue y diga cuánto error le quiere a la compu.
