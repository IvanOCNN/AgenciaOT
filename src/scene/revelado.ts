import { useLayoutEffect, useRef } from 'react'
import { Mesh, MeshBasicMaterial, Vector2 } from 'three'
import type { Material, Object3D } from 'three'
import { escalaBufer } from './bufer'

/**
 * Cómo entra la escena.
 *
 * Primero está el contorno —la cabaña dibujada en líneas sobre el oscuro— y
 * cuando el modelo llega, sus superficies entran **en bloques pegados a la
 * pared**: el lugar se va dibujando en píxeles gruesos que muestran dónde da la
 * luz, antes de que exista una sola textura. Después un frente barre desde el
 * centro de la pantalla hacia afuera cambiando esos bloques por el render de
 * verdad, y recién ahí entran los objetos y la gente.
 *
 * **Los bloques van en coordenadas del mundo, no de pantalla.** Es la
 * diferencia entre que se peguen a las paredes —siguiendo la perspectiva, más
 * chicos a lo lejos, revelando el relieve del lugar— y que floten por encima
 * como una nube. La primera versión los hizo en pantalla y se veía exactamente
 * así: una nube.
 *
 * **Y van modulados por la luz real del fragmento.** El brillo de cada bloque
 * sale de la luminancia que ese píxel va a tener cuando la escena esté
 * iluminada. Por eso el plano previo ya muestra el pozo de luz de la estufa y
 * la sombra bajo la escalera, en vez de ser ruido parejo. Es lo que hace que se
 * lea como el lugar y no como una textura encima.
 *
 * **En la cabaña no hay `discard` en ningún momento, y eso importa.** La primera
 * versión descartaba los fragmentos que el frente no había alcanzado.
 * Funcionaba, pero un `discard` **desactiva el early-Z** de la GPU —la
 * optimización que evita sombrear píxeles que después quedan tapados— y en un
 * interior, con paredes detrás de paredes, eso se paga en cada cuadro. Pintar
 * en vez de descartar da un efecto mejor y sale más barato.
 *
 * **El estudio entra distinto.** Su plano no es `cuarto.glb` pintado de negro:
 * es la obra sola, que viaja con las líneas en `cuarto-contorno.glb` y lleva
 * los cuadraditos (`materialPlano`). El estudio de verdad no se dibuja hasta que
 * el frente arranca y entra con `aparece`: así en la carga no se ve un solo
 * mueble. Esos dos modos sí usan `discard`, pero sólo mientras dura la entrada.
 */

/* ── El barrido ─────────────────────────────────────────────────────────── */

/** Lado del cuadradito del frente que barre, en píxeles CSS. */
const MOSAICO = 14

/**
 * Cuánto se adelantan o atrasan esos cuadraditos respecto del frente.
 *
 * En 0 el frente sería un círculo perfecto expandiéndose, que se lee como una
 * transición de PowerPoint. Con desorden cada uno espera su turno y el borde se
 * deshace en el mosaico que es la gracia del efecto.
 */
const DESORDEN = 0.55

/** En cuánto frente un bloque pasa de plano a render. Bajo, corta seco. */
const SUAVIZADO = 0.28

/* ── Los cuadraditos de la superficie ───────────────────────────────────── */

/**
 * **Cuadraditos que se encienden en olas.**
 *
 * Esto pasó por dos versiones equivocadas antes de llegar acá, y las dos
 * fallaron por el mismo malentendido.
 *
 * La primera era un ruido por celda que derivaba despacio sobre la pared: los
 * bloques estaban pero se movían como una textura arrastrándose, sin frente.
 * Fabricio lo corrigió —"los cuadraditos son en olas, se mueven en ondas"— y
 * yo leí "líneas" en la corrección, así que la segunda versión reemplazó los
 * bloques por franjas. Tampoco era: mandó la captura de basement y ahí se ve
 * claro que **la ola está hecha de cuadraditos**. Las líneas son otra cosa —el
 * contorno de la arquitectura, que se hornea aparte en `hornear-contorno.mjs`.
 *
 * Lo que quedó: una onda que viaja en diagonal por la superficie y va
 * encendiendo bandas de bloques a su paso. La ola decide **dónde** está la
 * banda; un hash por celda decide **cuáles** de esa zona prenden, y eso es lo
 * que deshace la banda en cuadraditos sueltos en vez de una franja sólida.
 */

/**
 * Lado del cuadradito sobre la pared, en metros.
 *
 * **Fijo en el mundo, como en basement**: más grande cerca y más chico lejos.
 * Medido sobre su captura, una pared a media distancia los muestra de unos
 * 9 px y el piso pegado a la cámara de unos 33. Estuvo en 0,012 corregido
 * por distancia para que midiera siempre 5 px **del búfer**, y con el búfer
 * PS1 de 240 eso daba 22 px de pantalla, parejos en todo el cuadro.
 */
const CELDA = 0.07

/**
 * Entre cuántos píxeles CSS puede medir, para que no se vuelva polvo a lo lejos
 * ni tres bloques gigantes contra la cámara. Afuera de este rango el lado se
 * duplica o se parte por octavas.
 */
const CELDA_MIN_PX = 4
const CELDA_MAX_PX = 36

/**
 * Hacia dónde viaja la ola, en el plano de la superficie.
 *
 * En diagonal y no por un eje: en diagonal la banda cruza la pared en un
 * barrido que se lee como avance, mientras que por un eje coincide con los
 * tablones y parece que la textura se corre.
 */
const DIR_OLA: [number, number] = [0.78, 0.63]

/** Cuántos metros mide una cresta de la ola sobre la superficie. */
const LARGO_OLA = 2.6

/** A qué velocidad viaja la ola sobre la superficie, en metros por segundo. */
const VELOCIDAD_OLA = 1.35

/**
 * Cuánto se le corre la fase de la ola a cada celda, en radianes.
 *
 * Deshace la cresta en cuadraditos sueltos sin dejar ninguna celda fija. En 2π
 * se pierde la ola y queda ruido.
 */
const DESFASE_CELDA = 2.2

/** Cuántos metros mide una mancha de cuadraditos: agrupa el efecto y deja claros. */
const LARGO_NUBE = 3.2

/** El gris más bajo de un cuadradito. El resto se reparte por celda, para que
    dos vecinos no caigan en el mismo tono y se fusionen. */
const PISO_GRIS = 0.28

/** En cuántos escalones se corta el brillo. Pocos y los vecinos coinciden. */
const ESCALONES = 7

/**
 * El techo del gris de los bloques, en luz lineal. Con la luz y los escalones,
 * el más encendido queda en 5/7 de esto: 0,21, o 0,50 en pantalla.
 *
 * Era blanco, y los bloques salían en gris claro. En la captura de basement
 * son una grisalla oscura —entre 0,08 y 0,45 en pantalla— y lo único blanco son
 * las líneas.
 */
const GRIS_MAX = 0.3

/**
 * Todo lo que la entrada anima, en un solo objeto.
 *
 * Se mete en cada shader por referencia, así mover el barrido es
 * escribir un número y no recorrer el árbol material por material. Y por lo
 * mismo no vive en estado de React: son sesenta cambios por segundo, y ninguno
 * tiene por qué provocar un re-render.
 */
export const entrada = {
  /** El frente, de 0 (todo plano) a 1 (todo render). */
  progreso: { value: 0 },
  /** Tamaño del framebuffer en píxeles, que es la unidad de gl_FragCoord. */
  resolucion: { value: new Vector2(1, 1) },
  /** Píxeles del búfer por píxel CSS: los tamaños del efecto se escriben en CSS. */
  escala: escalaBufer,
  /** Segundos desde que arrancó, para que los manchones deriven. */
  tiempo: { value: 0 },
  /** Opacidad de las líneas del contorno durante la carga. */
  contorno: { value: 1 },
  /**
   * La entrada ya corrió.
   *
   * Vive acá, fuera de React, para que **sobreviva a un remonte**. StrictMode
   * monta, desmonta y vuelve a montar el árbol en desarrollo; con este dato
   * dentro del componente la intro se reproducía dos veces y parecía que la
   * página cargaba dos veces al apretar F5.
   */
  terminado: false,
}

/** Al final de main(), cuando gl_FragColor ya tiene el color definitivo. */
const ANCLA_SALIDA = '#include <dithering_fragment>'

/** En el vertex: acá `transformed` ya pasó por morph y skinning. */
const ANCLA_VERT = '#include <project_vertex>'

/**
 * Acá vivía una guarda que preguntaba por `#include <beginnormal_vertex>`,
 * suponiendo que su presencia garantizaba que existiera `objectNormal`.
 *
 * **No lo garantiza, y por eso se fue.** `MeshBasicMaterial` trae ese include
 * igual que un material que sombrea, sólo que expandido no declara la variable.
 * La guarda dejaba pasar materiales que después no compilaban. Ya no hace falta
 * ninguna: la normal se deriva en el fragment y no se le pide nada al material.
 */

/**
 * **La normal ya no viaja desde el vertex, y era un bug esperando.**
 *
 * Acá se calculaba `vNorCuad` a partir de `objectNormal`, que es una variable
 * que **sólo existe en los materiales que sombrean**. La guarda de `inyectar`
 * preguntaba por `#include <beginnormal_vertex>` para asegurarse… y resulta que
 * `MeshBasicMaterial` **también trae ese include**, sólo que expandido no
 * declara nada. O sea que la guarda no protegía de nada.
 *
 * En pantalla eso es el shader que no compila:
 *
 *     ERROR: 'objectNormal' : undeclared identifier
 *
 * y el objeto directamente no se dibuja. Dejó de ser hipotético en cuanto la
 * cabaña pasó a `MeshBasicMaterial` con el horneado, que es justamente lo que
 * queríamos: el revelado tiene que andar sobre materiales básicos.
 *
 * Ahora la normal se saca en el fragment, de las derivadas de la posición del
 * mundo. Es la normal **geométrica** de la cara —la que quiere el triplanar,
 * que trabaja por superficie y no por vértice— y no depende de que el material
 * declare nada.
 */
const DECL_VERT = /* glsl */ `
varying vec3 vPosCuad;
`

const VERT = /* glsl */ `
  vPosCuad = (modelMatrix * vec4(transformed, 1.0)).xyz;
`

/** Lo que el fragment necesita declarar. */
const DECL_FRAG = /* glsl */ `
varying vec3 vPosCuad;
uniform float uTiempo;
uniform vec2 uResolucion;
uniform float uEscala;

float hashCuad(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

float ruidoCuad(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hashCuad(i), hashCuad(i + vec2(1.0, 0.0)), f.x),
    mix(hashCuad(i + vec2(0.0, 1.0)), hashCuad(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
`

/** Lo mismo más el frente que barre, que es lo único que falta declarar. */
const cabeceraFrag = () => `${DECL_FRAG}uniform float uProgreso;`

/**
 * Los números del efecto que se calibran mirándolo.
 *
 * `luzPiso` y `luzTecho` dicen cuánto depende el brillo del bloque de la luz
 * que hay en ese píxel: es lo que hace que el plano previo muestre el pozo de
 * la estufa y la sombra bajo la escalera en vez de ser ruido parejo. El piso no
 * puede ser muy bajo, y eso costó descubrirlo: esta escena es de noche —la
 * madera anda entre 0,05 y 0,15 de luminancia— así que con un piso chico casi
 * todas las celdas caían redondeadas a cero al escalonar, y el plano quedaba
 * con cuatro bloques sobre la mesa iluminada y nada más.
 */
interface Ajustes {
  luzPiso: number
  luzTecho: number
  /** Dónde empieza y dónde termina de encenderse una celda. */
  umbral: [number, number]
}

/**
 * Deja `brilloCuad` en 0..1. Va al final, con gl_FragColor ya resuelto.
 */
const bloques = ({ luzPiso, luzTecho, umbral }: Ajustes) => /* glsl */ `
  // Triplanar: cada cara usa los dos ejes del mundo más paralelos a ella, así
  // los bloques no se estiran en las paredes inclinadas del techo a dos aguas.
  // La normal de la cara, sacada de cómo cambia la posición del mundo entre
  // píxeles vecinos. No hace falta que el material declare nada.
  vec3 nCuad = abs(normalize(cross(dFdx(vPosCuad), dFdy(vPosCuad))));
  vec2 uvCuad =
    (nCuad.y > max(nCuad.x, nCuad.z)) ? vPosCuad.xz :
    (nCuad.x > nCuad.z)               ? vPosCuad.zy :
                                        vPosCuad.xy;

  // **La celda vive en la pared, no en la pantalla.** De eso depende que los
  // cuadraditos se peguen a la superficie —siguiendo la perspectiva, más chicos
  // a lo lejos, revelando el relieve— en vez de flotar por encima como una
  // nube, que es lo que pasó la primera vez que se hicieron en pantalla.
  //
  // **El lado es fijo en metros, y sólo se corrige en los extremos.** Así la
  // perspectiva se lee como en la referencia. Donde la celda mediría menos de
  // CELDA_MIN_PX o más de CELDA_MAX_PX el lado se duplica o se parte por
  // octavas, para que dos caras vecinas caigan en el mismo escalón y la trama
  // se encuentre en la esquina en vez de cortarse.
  float pixelCuad = max(fwidth(uvCuad.y), 1e-5);
  float pxFijoCuad = ${CELDA.toFixed(3)} / pixelCuad / uEscala;
  float octavaCuad = clamp(
    0.0,
    ceil(log2(${CELDA_MIN_PX.toFixed(1)} / pxFijoCuad)),
    floor(log2(${CELDA_MAX_PX.toFixed(1)} / pxFijoCuad))
  );
  float ladoCuad = ${CELDA.toFixed(3)} * exp2(clamp(octavaCuad, -6.0, 8.0));

  // Cuántos píxeles CSS mide la celda. Sólo se sale del rango en superficies
  // casi de canto, donde fwidth miente. Ahí la celda no llega a un píxel, queda
  // congelada y se ve como un puntito blanco clavado en la pantalla: hay que
  // apagarla, no se puede dibujar.
  float pxCeldaCuad = ladoCuad / pixelCuad / uEscala;
  float legibleCuad = smoothstep(1.5, 3.5, pxCeldaCuad);

  // Y de canto la celda se estira en una barra, que no se lee como píxel.
  // 2·det / (|dx|² + |dy|²) vale 1 si la pared se ve de frente y tiende a 0
  // de canto.
  vec2 dxCanto = dFdx(uvCuad);
  vec2 dyCanto = dFdy(uvCuad);
  float frontalCuad = 2.0 * abs(dxCanto.x * dyCanto.y - dyCanto.x * dxCanto.y)
    / max(dot(dxCanto, dxCanto) + dot(dyCanto, dyCanto), 1e-12);
  legibleCuad *= smoothstep(0.25, 0.5, frontalCuad);

  vec2 celdaCuad = floor(uvCuad / ladoCuad);
  // El valor se toma del **centro** de la celda, no del píxel: así el cuadradito
  // entero sube y baja junto y se lee como un bloque, no como un degradado.
  vec2 centroMundoCuad = (celdaCuad + 0.5) * ladoCuad;

  // **La ola.** Una onda que viaja por la superficie en diagonal. No es ruido
  // que deriva —eso fue lo anterior y se leía como una textura moviéndose— sino
  // un frente: los bloques se encienden en bandas que cruzan la pared.
  // El grano de cada celda entra en la fase, no como sumando: así desmenuza la
  // cresta sin dejar celdas prendidas o apagadas para siempre.
  float faseCuad =
    dot(centroMundoCuad, vec2(${DIR_OLA[0].toFixed(3)}, ${DIR_OLA[1].toFixed(3)}))
      * ${(6.2831853 / LARGO_OLA).toFixed(4)}
    - uTiempo * ${VELOCIDAD_OLA.toFixed(3)}
    + hashCuad(celdaCuad) * ${DESFASE_CELDA.toFixed(3)};

  // Dos crestas encimadas, de largos que no son múltiplos entre sí. Con una
  // sola la ola se repite cada dos metros y medio y el ojo le agarra el ritmo
  // enseguida; con la segunda, más larga y corrida, nunca cae dos veces igual.
  float olaCuad =
    (0.5 + 0.5 * sin(faseCuad)) * 0.62 + (0.5 + 0.5 * sin(faseCuad * 0.41 + 1.7)) * 0.38;

  // Una nube que agrupa el efecto en manchas y deja claros entre ellas. Deriva
  // rápido: lenta, los claros quedan plantados en el mismo lugar toda la intro.
  float nubeCuad = ruidoCuad(centroMundoCuad * ${(1 / LARGO_NUBE).toFixed(3)} + uTiempo * 0.22);

  // Sin hash suelto: el grano ya entró por la fase, y sumarlo clavaría celdas.
  float mezclaCuad = olaCuad * 0.62 + nubeCuad * 0.38;
  float brilloCuad = smoothstep(${umbral[0].toFixed(2)}, ${umbral[1].toFixed(2)}, mezclaCuad);

  // Cada cuadradito con su propio gris: si no, dos vecinos caen en el mismo tono
  // y se leen como una mancha con borde de escalera.
  brilloCuad *= ${PISO_GRIS.toFixed(2)} + ${(1 - PISO_GRIS).toFixed(2)} * hashCuad(celdaCuad + 19.7);

  // Y lo más importante: modulado por la luz que ese píxel va a tener. Es lo
  // que hace que el plano previo muestre el pozo de luz de la estufa y la
  // sombra bajo la escalera —el relieve del lugar— en vez de una nube pareja.
  //
  // El factor nunca pasa de 1: sólo puede apagar bloques, nunca encender de
  // más. La primera versión multiplicaba por 0.22 + 1.5 * luz, y sobre la nieve
  // —que tiene luminancia 0,9— saturaba todos los bloques a la vez: el campo
  // entero se pintaba del color del bloque encendido y quedaba una nube blanca.
  float luzCuad = clamp(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);

  // La raíz levanta las zonas oscuras: de noche la escena tiene luminancia 0,05
  // a 0,15, y un factor lineal dejaba los bloques al cuarto de su brillo — se
  // veían como manchas sucias en vez de píxeles. Elevando a 0.4 un 0,05 se
  // convierte en 0,32. El piso es bajo —0,12— a propósito: con un piso alto
  // los bloques aparecían también en los rincones sin luz y cubrían la pantalla
  // entera. Así se concentran donde hay algo que mostrar, que es lo que hace
  // que se lea el relieve del lugar.
  // **El total nunca llega a 1, o sea a blanco puro.** Si llegara, en pantalla
  // competiría con las líneas del contorno —que también son blancas— hasta
  // borrarlas. En la referencia el reparto es claro: las líneas son lo blanco y
  // los bloques la grisalla.
  //
  // Los dos números salen de la interfaz Ajustes, y ahí está el porqué.
  brilloCuad *= ${luzPiso.toFixed(2)} + ${luzTecho.toFixed(2)} * pow(luzCuad, 0.5);

  // Se apaga donde la celda no se puede dibujar: ver legibleCuad.
  brilloCuad *= legibleCuad;

  // En escalones, para que se lean como píxeles y no como un degradado sucio.
  brilloCuad = floor(clamp(brilloCuad, 0.0, 1.0) * ${ESCALONES.toFixed(1)}) / ${ESCALONES.toFixed(1)};

  // A grisalla.
  vec3 planoCuad = vec3(brilloCuad * ${GRIS_MAX.toFixed(2)});
`

/** La de la entrada: el brillo pegado a dónde da la luz. */
const BLOQUES = bloques({
  // Piso y techo juntos deciden si una celda de un rincón oscuro llega al primer
  // escalón. Muy separados, el efecto queda sólo contra los bordes del cuadro.
  luzPiso: 0.42,
  luzTecho: 0.38,
  // Enciende cerca de un octavo de las celdas. Más abierto tapa las líneas.
  umbral: [0.62, 0.86],
})

/**
 * La del plano del estudio, que es negro: no hay luz del fragmento que la
 * module, así que el brillo va fijo y da los mismos cinco grises de arriba.
 */
const BLOQUES_PLANO = bloques({ luzPiso: 0.8, luzTecho: 0, umbral: [0.6, 0.86] })

/**
 * El frente que barre: deja en `pasoCuad` 0 donde todavía es plano y 1 donde
 * ya es render. Lo comparten la cabaña, lo que la puebla y las líneas.
 */
const frente = (suavizado: number) => /* glsl */ `
  vec2 mosaicoCuad = floor(gl_FragCoord.xy / (${MOSAICO.toFixed(1)} * uEscala));
  float ruidoMosaico = hashCuad(mosaicoCuad);

  vec2 centroCuad = uResolucion * 0.5;
  float distCuad = length(gl_FragCoord.xy - centroCuad) / max(length(centroCuad), 1.0);

  // El 0.15 de más es para que al final del recorrido no quede ningún bloque
  // sin revelar: sin eso, la esquina con el ruido más alto queda justo en cero.
  float frenteCuad =
    uProgreso * (1.0 + ${DESORDEN.toFixed(2)} + 0.15)
    - distCuad
    - ruidoMosaico * ${DESORDEN.toFixed(2)};

  float pasoCuad = clamp(frenteCuad / ${suavizado.toFixed(2)}, 0.0, 1.0);
`

const BARRIDO = /* glsl */ `
  ${frente(SUAVIZADO)}

  // Detrás del frente, el render y nada más: ni un resto de tinta encima. Lo
  // que el barrido ya pasó tiene que verse igual que cuando la entrada termine,
  // o el final de la intro se nota como un cambio de color.
  gl_FragColor.rgb = mix(planoCuad, gl_FragColor.rgb, pasoCuad);
`

/**
 * La otra mitad del barrido: lo que **puebla** el lugar en vez de ser el lugar.
 *
 * La cabaña, antes de que el frente la alcance, se dibuja como bloques: es una
 * superficie que ya está ahí y se está revelando. La gente y los objetos no —
 * ellos todavía **no existen**, y pintarlos como bloques los hace aparecer de
 * golpe como manchas blancas sobre el plano en negro. Fue exactamente lo que se
 * vio: "aparecen de una, la idea es que aparezcan cuando se colorea".
 *
 * Así que para ellos el frente no cambia el color: cambia la **presencia**.
 * Antes de que pase no se ven, y cada pedazo entra en el mismo instante en que
 * el barrido lo alcanza. Es lo que hace la referencia — su wireframe es sólo el
 * espacio, y la gente, el perro y el arcade aparecen todos juntos cuando entra
 * el color.
 *
 * Se hace con alfa y no con `discard` por lo que ya está explicado arriba: un
 * `discard` apaga el early-Z de la GPU y en un interior eso se paga en cada
 * cuadro, para siempre.
 */
// Corta más seco que el de la cabaña: una persona medio transparente se lee
// como un fantasma, no como algo que está apareciendo.
const BARRIDO_MATERIA = /* glsl */ `
  ${frente(SUAVIZADO * 0.5)}
  gl_FragColor.a *= pasoCuad;
`

/**
 * El estudio no se revela: **aparece** con el frente, entero y opaco. Antes del
 * frente no está —ni un mueble tapando las líneas— y lo que se ve es el plano
 * de `materialPlano`. El `discard` dura lo que la entrada: al cerrar, el
 * material vuelve a su shader y el early-Z con él.
 */
const BARRIDO_APARECE = /* glsl */ `
  ${frente(SUAVIZADO)}
  if (pasoCuad < 0.5) discard;
`

/** El plano de la carga: negro con sus cuadraditos, y se va donde entra el color. */
const BARRIDO_PLANO = /* glsl */ `
  ${frente(SUAVIZADO)}
  if (pasoCuad >= 0.5) discard;
  gl_FragColor.rgb = planoCuad;
`

/**
 * El barrido en las líneas del contorno: **se borran donde entra el color.**
 *
 * Antes se apagaban todas juntas con una sola opacidad, que bajaba recién a
 * mitad del barrido. El centro ya estaba en color con el wireframe entero
 * encima, y se leía como una cabaña que no terminaba de cargar.
 */
export function barrerLineas(shader: { uniforms: Record<string, unknown>; fragmentShader: string }) {
  shader.uniforms.uResolucion = entrada.resolucion
  shader.uniforms.uEscala = entrada.escala
  shader.uniforms.uProgreso = entrada.progreso
  shader.fragmentShader = shader.fragmentShader
    .replace(
      'void main() {',
      `uniform vec2 uResolucion;
uniform float uEscala;
uniform float uProgreso;
float hashCuad(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
void main() {`,
    )
    .replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
  ${frente(SUAVIZADO * 0.5)}
  gl_FragColor.a *= 1.0 - pasoCuad;`,
    )
}

/** Materiales tocados por el barrido, para poder destocarlos al final. */
const tratados = new Set<Material>()

/**
 * Cómo venía un material antes de que lo tocáramos, para devolverlo igual.
 *
 * El modo materia necesita `transparent` prendido para que el alfa del barrido
 * signifique algo, y eso hay que devolverlo cuando la entrada termina: dejarlo
 * puesto cambia el orden en que three dibuja y saca esos objetos del pase opaco
 * para siempre, que es un costo que no tienen por qué pagar.
 *
 * **Y también `depthWrite`, que es lo que tenía a la gente agujereando el
 * plano.** Un material transparente escribe profundidad igual que uno opaco, así
 * que mientras el barrido los dibujaba con alfa 0 —invisibles— seguían tapando
 * todo lo que estuviera detrás. En pantalla eso no era nada: eran **siluetas
 * negras con forma de persona** comiéndose las líneas del wireframe, que es
 * justo lo contrario de lo que el efecto quiere. Fabricio lo marcó como "que no
 * aparezcan los personajes cuando está renderizándose en negro".
 */
const transparenciaPrevia = new Map<Material, { transparente: boolean; profundidad: boolean }>()

/**
 * Qué le toca a un material.
 *
 * `espacio` es la cabaña durante la entrada: bloques y barrido. `materia` es lo
 * que la puebla, que aparece con el frente en vez de revelarse. `aparece` es el
 * estudio, opaco y entero detrás del frente; `plano`, la obra que lo reemplaza
 * mientras tanto. `nada` lo deja como vino, que es donde terminan todos cuando
 * la entrada cierra.
 */
type Modo = 'espacio' | 'materia' | 'aparece' | 'plano' | 'nada'

/**
 * Le dice a three que este material cambió de shader, aunque la función no.
 *
 * **Es una trampa que ya costó media tarde.** three cachea los programas
 * compilados y la llave por omisión es `this.onBeforeCompile.toString()` — el
 * **texto** del callback. El nuestro es siempre el mismo: lo que cambia entre
 * un modo y otro son variables capturadas en el closure, que no salen en el
 * texto. Con dos modos que comparten la llave, three encuentra la repetida,
 * reusa el programa ya compilado y el GLSL nuevo no llega nunca a la placa. En
 * pantalla eso es que **no pasa nada**, sin un solo error.
 *
 * Con el modo en la llave, cada uno compila el suyo.
 */
const llaveDeModo = (modo: Modo) => () => `revelado:${modo}`

function inyectar(material: Material, modo: Modo) {
  material.customProgramCacheKey = llaveDeModo(modo)

  if (modo === 'nada') {
    material.onBeforeCompile = () => {}
    const previa = transparenciaPrevia.get(material)
    if (previa) {
      material.transparent = previa.transparente
      material.depthWrite = previa.profundidad
    }
    material.needsUpdate = true
    return
  }

  if (modo === 'materia') {
    transparenciaPrevia.set(material, {
      transparente: material.transparent,
      profundidad: material.depthWrite,
    })
    material.transparent = true
    material.depthWrite = false
  }

  material.onBeforeCompile = (shader) => {
    if (!shader.fragmentShader.includes(ANCLA_SALIDA)) return
    if (!shader.vertexShader.includes(ANCLA_VERT)) return

    shader.uniforms.uTiempo = entrada.tiempo
    shader.uniforms.uResolucion = entrada.resolucion
    shader.uniforms.uEscala = entrada.escala
    shader.uniforms.uProgreso = entrada.progreso

    const cabecera = cabeceraFrag()

    // El espacio se revela cambiando de bloques a render; lo que lo puebla, de
    // no estar a estar. Los bloques sólo hacen falta para lo primero.
    const salida =
      modo === 'materia'
        ? BARRIDO_MATERIA
        : modo === 'aparece'
          ? BARRIDO_APARECE
          : modo === 'plano'
            ? BLOQUES_PLANO + BARRIDO_PLANO
            : BLOQUES + BARRIDO

    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${DECL_VERT}\nvoid main() {`)
      .replace(ANCLA_VERT, `${VERT}\n${ANCLA_VERT}`)

    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${cabecera}\nvoid main() {`)
      .replace(ANCLA_SALIDA, `${ANCLA_SALIDA}\n${salida}`)
  }

  // Los materiales del .glb ya se compilaron cuando llegamos acá.
  material.needsUpdate = true
}

/**
 * Le enseña la entrada a todo lo que cuelgue de un objeto.
 *
 * Los bloques son **de la carga y nada más**. Cuando la entrada cierra no queda
 * nada encima del render, que es lo que
 * pidió Fabricio —"sacar cuando tiene color los cuadraditos y las líneas"— y lo
 * que además ahorra, para el resto de la sesión, el triplanar en cada
 * fragmento de la escena.
 *
 * Lo que llega tarde —alguien cuyo modelo demoró— no recibe nada: el barrido ya
 * pasó y aplicárselo lo dejaría plantado en gris.
 */
export function revelarMateriales(raiz: Object3D, como: boolean | 'aparece' = false) {
  const modo: Modo = como === true ? 'materia' : como === false ? 'espacio' : como
  // Lo que llega con la entrada cerrada no lleva nada, la cabaña tampoco: con la
  // red lenta llega después y se quedaba con el shader de la intro para siempre.
  if (entrada.terminado) return

  raiz.traverse((o: Object3D) => {
    if (!(o instanceof Mesh)) return

    for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!material) continue

      if (tratados.has(material)) continue
      tratados.add(material)
      inyectar(material, modo)
    }
  })
}

/**
 * El revelado, para lo que se arma con JSX en vez de venir de un archivo.
 *
 * `Detalles` y `DeMano` construyen sus cosas con primitivas y declaran el
 * material en el JSX, así que no hay un `Object3D` que pasarle a
 * `revelarMateriales`: hay que esperar al ref. Sin esto quedaban afuera del
 * barrido y se veían **a todo color sobre el blanco y negro de la carga** —el
 * mate, el termo y la pizza encendidos antes que el cuarto donde están.
 *
 * Es `useLayoutEffect` por lo mismo que en `CharacterModel`: si corriera después
 * del pintado, habría un cuadro con el color puesto.
 *
 * **No les dibuja líneas.** Las tuvo, y se fueron con el resto: el plano de la
 * carga es de la cabaña y nada más — "las líneas no las pongas en los objetos,
 * sólo en la geometría de la cabaña". Lo que puebla el lugar no se dibuja
 * primero en contorno: **aparece con el color**, junto con la gente.
 *
 * Ojo con qué se cuelga de esto: un material sin normales —`MeshBasicMaterial`,
 * el de las pantallas— no puede llevar el barrido, y `inyectar` lo deja pasar
 * de largo. Esas cosas se muestran recién cuando la entrada termina.
 */
export function useRevelar<T extends Object3D>(comoMateria = false) {
  const ref = useRef<T>(null)

  useLayoutEffect(() => {
    if (!ref.current) return
    revelarMateriales(ref.current, comoMateria)

  })

  return ref
}

/**
 * Termina la entrada.
 *
 * Los materiales pasan a su versión sin nada de todo esto, que le saca a cada
 * fragmento el frente y el triplanar para el resto de la sesión. Los
 * programas ya están compilados de antes: ver `compilar.ts`.
 */
/**
 * Corre `hacer` con cada material tratado cambiado por su versión de después de
 * la entrada, y los devuelve en seguida. Sirve para compilar esos programas por
 * adelantado: al cerrar la intro, three los encuentra hechos y no traba el hilo.
 *
 * Todo pasa en la misma tarea, así que ningún cuadro llega a ver el cambio.
 */
export function conMaterialesLimpios<T>(raiz: Object3D, hacer: () => T): T {
  const clones = new Map<Material, Material>()
  const limpio = (m: Material) => {
    if (!tratados.has(m)) return m
    let c = clones.get(m)
    if (!c) {
      c = m.clone()
      // Misma llave que `inyectar(m, 'nada')`: es lo que hace que el programa se reuse.
      c.customProgramCacheKey = llaveDeModo('nada')
      c.onBeforeCompile = () => {}
      const previa = transparenciaPrevia.get(m)
      if (previa) {
        c.transparent = previa.transparente
        c.depthWrite = previa.profundidad
      }
      clones.set(m, c)
    }
    return c
  }

  const puestos: [Mesh, Mesh['material']][] = []
  raiz.traverse((o) => {
    if (!(o instanceof Mesh)) return
    puestos.push([o, o.material])
    o.material = Array.isArray(o.material) ? o.material.map(limpio) : limpio(o.material)
  })
  try {
    return hacer()
  } finally {
    for (const [o, m] of puestos) o.material = m
  }
}

/**
 * El material de la obra durante la carga: lo que tapa las líneas de atrás y
 * lleva los cuadraditos. No entra a `tratados`: se va con el contorno.
 */
export function materialPlano() {
  const m = new MeshBasicMaterial({ color: '#000000', fog: false, toneMapped: false })
  inyectar(m, 'plano')
  return m
}

export function limpiarRevelado() {
  entrada.terminado = true
  for (const material of tratados) inyectar(material, 'nada')
  tratados.clear()
}

/** La entrada, asomada al navegador: la lee scripts/ver-entrada.mjs. Sólo en dev. */
if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.defineProperty(window, '__entrada', {
    get: () => ({ estado: entrada, tratados: tratados.size }),
    configurable: true,
  })
}
