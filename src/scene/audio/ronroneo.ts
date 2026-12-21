export const FRECUENCIA_CARICIA = 32000
const vuelta = 2 * Math.PI

function rampa(t: number, inicio: number, fin: number) {
  const u = Math.max(0, Math.min(1, (t - inicio) / (fin - inicio)))
  return u * u * (3 - 2 * u)
}

// Un formante refuerza los armónicos cercanos a su frecuencia. Al abrir y
// cerrar la boca se desplazan los formantes, independientemente de la nota.
function resonador(ancho: number) {
  const r = Math.exp(-Math.PI * ancho / FRECUENCIA_CARICIA)
  let anterior = 0, previo = 0
  return (entrada: number, hz: number) => {
    const coef = 2 * r * Math.cos(vuelta * hz / FRECUENCIA_CARICIA)
    const y = entrada + coef * anterior - r * r * previo
    const salida = (1 - r) * (y - previo)
    previo = anterior
    anterior = y
    return salida
  }
}

/** Una sola vocalización y una respiración corta, con los dos extremos en silencio. */
export function crearSintesisCaricia() {
  const onda = new Float32Array(2.45 * FRECUENCIA_CARICIA)
  const primero = resonador(320)
  const segundo = resonador(460)
  const tercero = resonador(620)
  const garganta = resonador(150)
  const pecho = resonador(86)
  let semilla = 371
  function ruido() {
    semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0
    return semilla / 2147483648 - 1
  }

  let fase = 0, temblor = 0
  function maullido(t: number) {
    // «M-ia-u». Arranca nasal, se abre con el acento y baja hasta
    // quebrarse un poco al soltar el aire.
    const vocal = rampa(t, .09, .25)
    const abierta = rampa(t, .22, .46)
    const cierre = rampa(t, .58, 1.08)
    const hz = 360 + 210 * rampa(t, .04, .29) + 37 * rampa(t, .36, .48)
      - 158 * rampa(t, .45, .94) - 96 * rampa(t, .91, 1.23)
    temblor += .012 * (ruido() - temblor)
    fase += vuelta / FRECUENCIA_CARICIA * (hz + (90 + 56 * cierre) * temblor
      + 7 * Math.sin(31 * t + 1.3 * Math.sin(9 * t)))
    // Armónicos acotados para evitar el filo de los pulsos al abrir la boca.
    let voz = 0, amplitud = 1
    for (let k = 1; k <= 10; k++) {
      voz += amplitud * Math.sin(k * fase)
      amplitud *= .69
    }
    const aire = voz + (.11 + .19 * cierre) * ruido()
    const f1 = primero(aire, 405 + 235 * vocal + 590 * abierta - 770 * cierre)
    const f2 = segundo(aire, 3060 - 910 * abierta - 1010 * cierre)
    const f3 = tercero(aire, 4190 - 570 * abierta - 650 * cierre)
    const intensidad = rampa(t, 0, .105) * (.37 + .63 * vocal)
      * (1 - .38 * rampa(t, .4, .85)) * (1 - rampa(t, .78, 1.23))
    return intensidad * (.08 * voz + .34 * f1 + vocal * (.28 * f2 + .095 * f3))
  }

  const fin = (onda.length - 1) / FRECUENCIA_CARICIA
  let respiracion = 0, fuerza = .8, ritmo = 26
  function ronronear(t: number) {
    // Soplos irregulares sobre dos resonancias graves. Cada pulso cambia
    // de fuerza y separación a medida que se agota la respiración.
    respiracion += ritmo / FRECUENCIA_CARICIA
    if (respiracion >= 1) {
      respiracion -= 1
      fuerza = .8 + .15 * ruido()
      ritmo = 27 - 3 * (t - .82) + 1.5 * ruido()
    }
    // Cada soplo nace y se extingue sin saltos entre pulsos.
    const pulso = fuerza * Math.sin(Math.PI * respiracion) ** 6
    const soplo = ruido() * (.17 + .88 * pulso) + .12 * pulso
    const ronroneo = pecho(soplo, 103 + 12 * Math.sin(5 * t)) + .58 * garganta(soplo, 235)
    return rampa(t, .82, 1.21) * (1 - rampa(t, 1.69, fin)) * ronroneo
  }

  // Preparar de a poco entre cuadros. Si llega el toque antes, completar
  // sólo las muestras pendientes sin volver a calcular el principio.
  let i = 0
  function avanzar(cantidad: number) {
    const hasta = Math.min(i + cantidad, onda.length)
    for (; i < hasta; i++) {
      const t = i / FRECUENCIA_CARICIA
      if (t < 1.23) onda[i] = maullido(t)
      if (t >= .82) onda[i] += ronronear(t)
    }
    return i === onda.length
  }
  return {
    preparar(plazo: IdleDeadline) {
      while (plazo.timeRemaining() > 2) {
        if (avanzar(512)) return true
      }
      return false
    },
    terminar() {
      avanzar(onda.length)
      return onda
    },
  }
}
