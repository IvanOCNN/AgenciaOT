# Pendientes

La cola de trabajo de la escena. **Se va de a una**, y cada punto que se cierra
se borra de acá y se escribe donde corresponda: si define cómo es la escena, va
a [`escena.md`](escena.md); si define el pipeline de personajes, a
[`personajes.md`](personajes.md); si es una decisión de producto, a
[`vision.md`](vision.md).

La referencia de todo esto sigue siendo basement.studio.

*Puesta al día el 2026-12-20.* La remodelación del 2026-12-09 está hecha: todo
es propio, el pie no tiene créditos de terceros, el estudio tiene texturas PS1 y
los cuatro son MPFB, revisados en cuatro rondas en frío. Lo que se cerró se
borró de acá; lo que se decidió ese día está en
[`vision.md`](vision.md#lo-que-se-decidió-el-2026-12-20).

---

## En curso

Pedido de Fabri del 2026-12-20, en su sesión:

- **Tres encuadres que tapan a la gente:** las lámparas de la cocina a
  Fabricio en la cafetera, la trama del cono de luz a la cara de Iván desde
  *equipo*, y el respaldo de la silla gamer al brazo de Nilo.

---

## Necesita a Fabri

- **Mirarlo con ojos.** Todas las capturas las sacaron agentes con
  Playwright. Falta recorrerlo en su máquina y en un teléfono:
  - la entrada corriendo, su ritmo y cuánto dura el plano;
  - la cámara en movimiento: el balanceo, la inclinación de los viajes y el
    corte a la cocina se midieron en cuadros sueltos;
  - en el teléfono, la lluvia, que es el shader más pesado, y la luz en
    charcos con los dos búferes del halo;
  - lo que llevan en la mano —taza, mate, termo—: si algo queda torcido o
    metido entre los dedos, se corrige en `DeMano.tsx` y `enLaMano.ts`;
  - el café de Fabricio, el mate de Joaquín y el gato, que se ajustaron en
    cuadros sueltos.
- **La placa en un teléfono de verdad.** El tope es de 32 MB (Fabri,
  2026-12-14) y el estudio va en 19,4 a 1600×900 y dpr 1, con los seis lugares
  recorridos (`medir-vram.mjs`). A dpr 2 los búferes se cuadruplican. Ver
  [`rendimiento.md`](rendimiento.md#la-memoria-de-video-con-los-búferes-2026-12-14).
- **Jugar el pool** y decir cuánto error le quiere a la compu (`errorAngulo`,
  en `ia.ts`).
- **Jugar RUTA 12** y decir si es fácil o difícil: lo ajustan `BASES` y
  `CENTRIFUGA`, en `ruta/carrera.ts` ([`ruta.md`](ruta.md)).
- **El dominio.** Mientras no haya uno, la tarjeta de compartir no sale en
  WhatsApp ni LinkedIn: necesita una URL absoluta. Qué tocar cuando exista, en
  [`deploy.md`](deploy.md#lo-que-todavía-no-está). Hoy el sitio está en
  https://ot-web-gold.vercel.app.
- **La analítica.** No hay ninguna. La recomendación es Vercel Web Analytics:
  no usa cookies ni pide banner. Pide prenderla en el panel de Vercel y sumar
  su origen a la CSP, así que es un cambio de seguridad y espera el OK de Fabri.
- **El tatuaje del antebrazo de Nilo.** Hace falta un primer plano para
  pintarlo.
- **El filete claro bajo las vigas del techo de inicio.** Se fue con el
  horneado por zonas del 2026-12-16; Fabri decide si vuelve, como luz de
  verdad.
- **La ficha de la espresso** (ver [`inspeccion.md`](inspeccion.md)): que Fabri
  revise los textos y decida si la perilla se va.

**Decidido:** el reloj gótico casi no se lee desde Pool. Fabri decidió dejarlo
así (2026-12-20).

---

## Abierto, sin decisión de por medio

1. **La inspección, lo que falta**
   ([`inspeccion.md`](inspeccion.md#lo-que-no-está-resuelto)):
   - que la espresso y los objetos del estante salgan del horneado como nodo
     propio, con un `ancla_*` cada uno, para que no se vea el de abajo mientras
     el suelto vuela;
   - que la gente tape la caja del hover;
   - más objetos: monitores y teclados, una planta.
2. **Las zonas señalables del estudio.** Hoy a cada lugar se llega por el menú;
   tocar una zona del cuarto no lleva a ningún lado, salvo la mesa de pool, el
   monitor de la PC gamer y el estante de Pool.
3. **Sin JS hay un resumen, no el sitio.** El `<noscript>` de `index.html`
   repite a mano lo que dicen `services.ts` y `team.ts`. Lo de verdad es
   prerenderizar el HTML en el build.
4. **Jugar al pool en línea contra otra persona.** Pide un servidor que arme
   las partidas y haga de árbitro, con su propia revisión de seguridad: RLS
   para que cada uno vea sólo sus partidas, CORS sin `*`, límite de pedidos y
   nada de datos personales. Hoy el sitio no tiene backend, y no se arranca
   sin el dominio ([`pool.md`](pool.md)).
5. **El estudio no tiene horneados los arreglos de constructores** del
   tocadiscos, el Rubik y el pato. Ya están en los modelos sueltos; el cuarto
   los toma en el próximo horneado.
6. **Reservas menores del gato:** la pata fina al lamerse de costado, y que en
   la vista de inicio se ve chico ([`gato.md`](gato.md)).

`sfx.ts` no es código muerto: espera la decisión del sonido (ver
[`contenido.md`](contenido.md)).
