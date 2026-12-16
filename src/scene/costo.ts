/**
 * Lo que costó dibujar **la escena**, no el quad final.
 *
 * **Sin esto el diagnóstico miente, y mintió.** `renderer.info` se reinicia al
 * empezar cada `render()`, y en esta escena hay dos por cuadro: primero la
 * escena entera a un búfer, después el quad de pantalla completa que la copia
 * con la trama de puntos. Para cuando el diagnóstico lee los contadores, lo
 * único que quedó anotado es el quad — y por eso `diagnostico.txt` decía
 * **"llamadas / cuadro 1, triángulos/cuadro 2"** con la cabaña, cuatro personas
 * y todos los objetos puestos. Un número así no es sospechoso: es imposible, y
 * aun así estuvo ahí sin que nadie lo mirara dos veces.
 *
 * `Post` lo escribe entre las dos pasadas, que es el único momento en que el
 * dato existe, y `Diagnostico` lo lee. Vive fuera de React porque se escribe
 * sesenta veces por segundo y ningún cuadro tiene por qué provocar un render.
 *
 * Va en su propio archivo y no dentro de `Post.tsx` por una regla de lint que
 * tiene razón: un módulo que exporta un componente y además una constante rompe
 * el refresco rápido de Vite.
 */
export const costoEscena = {
  llamadas: 0,
  triangulos: 0,
  /**
   * Milisegundos que tardaron las dos pasadas de `gl.render`.
   *
   * **Es la medición que parte el problema en dos.** Un cuadro lento puede
   * serlo por lo que se dibuja o por todo lo demás —las animaciones de cuatro
   * esqueletos, los `useFrame`, React, el recolector de basura—, y desde afuera
   * los dos casos se ven igual: pocos fps. Con este número el diagnóstico dice
   * cuál de los dos es, y deja de haber que adivinar.
   *
   * No mide el trabajo de la GPU, que es asíncrono: mide lo que le cuesta al
   * hilo principal armar y despachar el cuadro. Igual sirve, porque si la GPU
   * se atrasa el `render` siguiente termina bloqueando acá.
   */
  ms: 0,
}

/**
 * Colgado de `window` para poder medirlo desde afuera.
 *
 * **Es lo que hace medible el pendiente más viejo del proyecto.** Estos números
 * se escriben sesenta veces por segundo entre las dos pasadas de `gl.render`, y
 * hasta ahora la única forma de leerlos era el overlay de `?debug` y que alguien
 * mirara la pantalla sin tocar nada. Con esto, `scripts/medir-fps.mjs` maneja su
 * propio navegador —con foco garantizado, que es la mitad del problema— y los
 * lee cuadro a cuadro.
 *
 * Son tres números y una referencia: no cuesta nada, y el día que algo vaya
 * lento en producción se puede preguntar desde la consola.
 */
if (typeof window !== 'undefined') {
  ;(window as unknown as Record<string, unknown>).__costoEscena = costoEscena
}
