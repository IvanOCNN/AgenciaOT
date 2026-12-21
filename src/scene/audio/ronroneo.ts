// Cuatro segundos, una inspiración y una espiración. Los 104 pulsos y
// todas las modulaciones terminan en su fase de partida para cerrar el audio.
export function sintetizarRonroneo(muestrasPorSegundo: number) {
  const n = muestrasPorSegundo * 4
  const onda = new Float32Array(n)
  const vuelta = 2 * Math.PI
  // Aire filtrado por dos resonancias. La semilla fija permite verificar
  // la unión del bucle y la amplitud del mismo sonido en el navegador.
  const lento = 1 - Math.exp(-vuelta * 74 / muestrasPorSegundo)
  const rapido = 1 - Math.exp(-vuelta * 370 / muestrasPorSegundo)
  const escala = Math.sqrt(muestrasPorSegundo / 8000)
  let semilla = 371
  let pecho = 0
  let boca = 0
  for (let i = 0; i < n; i++) {
    const t = vuelta * i / n
    const aire = Math.sin(t) + .13 * Math.sin(2 * t)
    const fase = 104 * t - 4.4 * Math.cos(t) + .12 * Math.sin(9*t) + .06 * Math.sin(23*t)
    const fuerza = (.18 + .73 * Math.abs(aire)) * (1 + .14 * aire + .042 * Math.sin(15*t))
    // Resonancia de garganta. Los parciales medios dejan oír el pulso en
    // parlantes chicos aunque éstos no reproduzcan la fundamental a 26 Hz.
    const grave = .33 * Math.sin(fase) + .44 * Math.sin(2*fase + .3)
    const garganta = .42 * Math.cos(3*fase) + .36 * Math.cos(4*fase + .4)
      + .27 * Math.cos(5*fase + .8) + .17 * Math.cos(6*fase + 1.2)
    semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0
    const ruido = semilla / 2147483648 - 1
    boca += rapido * (ruido - boca)
    pecho += lento * (boca - pecho)
    const pulso = .5 + .5 * Math.cos(fase + .25 * Math.sin(27 * t))
    const borde = Math.min(1, Math.min(i, n - 1 - i) / (.035 * muestrasPorSegundo))
    const soplo = (boca - pecho) * escala * (.14 + 1.15 * pulso * pulso) * borde
    onda[i] = .9 * Math.tanh(fuerza * (.23 * grave + .19 * garganta + soplo))
  }
  return onda
}
