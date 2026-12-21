/**
 * El tamaño del búfer en el que se dibuja la escena, que con el look PS1 no es
 * el del canvas. Lo escribe `Post` y lo leen los shaders que trabajan en
 * `gl_FragCoord` dentro del estudio. El plano de la entrada tiene su propia resolución.
 */
export const bufer = { ancho: 1, alto: 1 }

/**
 * Cuántos píxeles del búfer hay por píxel CSS. Es un uniform compartido por
 * referencia, para medir en píxeles de pantalla. Lo escribe `Post`, o
 * `Entrada` si no hay pasada final.
 *
 * 1 a resolución completa, menos de 1 con PS1. Sin esto lo que se mide en
 * `gl_FragCoord` crecía junto con los píxeles de consola: 5 px del búfer de 240
 * eran 22 de pantalla.
 */
export const escalaBufer = { value: 1 }
