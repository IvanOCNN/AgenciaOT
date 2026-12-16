import { Color } from 'three'

/**
 * La tele del living, prendida: un canal que cambia de plano cada tanto. Un
 * partido, el noticiero, una película en el mar, un documental. Cada plano
 * tiene su color, y `luzTele` lo lleva para teñir lo que tiene enfrente.
 * Ver `specs/vida.md`.
 */

const AZ = 256
const ALTO = 160

type Escena = 'partido' | 'noticiero' | 'ocaso' | 'montes'

/** Los planos, en orden, con lo que duran en segundos y desde dónde arranca la cámara. */
const PLANOS: { escena: Escena; dura: number; desde: number }[] = [
  { escena: 'partido', dura: 11, desde: 0 },
  { escena: 'partido', dura: 8, desde: 40 },
  { escena: 'noticiero', dura: 9, desde: 0 },
  { escena: 'ocaso', dura: 12, desde: 0 },
  { escena: 'partido', dura: 9, desde: 90 },
  { escena: 'montes', dura: 10, desde: 0 },
  { escena: 'noticiero', dura: 7, desde: 30 },
]
const CICLO = PLANOS.reduce((s, p) => s + p.dura, 0)

/** El color que echa cada escena sobre el cuarto, en lineal. */
const TINTE: Record<Escena, Color> = {
  partido: new Color(0.22, 0.5, 0.26),
  noticiero: new Color(0.22, 0.36, 0.85),
  ocaso: new Color(0.95, 0.5, 0.25),
  montes: new Color(0.25, 0.5, 0.6),
}

/** Lo que la tele echa ahora sobre el cuarto: color e intensidad, de 0 a 1. */
export const luzTele = { color: new Color().copy(TINTE.partido), fuerza: 1 }

function azar(semilla: number) {
  let s = semilla >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Una sierra de cerros: alturas fijas, suavizadas. */
function sierra(semilla: number, n: number) {
  const r = azar(semilla)
  const crudo = Array.from({ length: n }, () => r())
  return crudo.map((_, i) => (crudo[(i + n - 1) % n] + 2 * crudo[i] + crudo[(i + 1) % n]) / 4)
}
const SIERRAS = [sierra(3, 24), sierra(11, 20), sierra(29, 16)]

// Once por lado, más o menos donde juega cada uno.
const JUGADORES = (() => {
  const r = azar(41)
  return Array.from({ length: 16 }, (_, i) => ({
    x: 30 + r() * 340,
    y: 48 + r() * 100,
    equipo: i % 2,
    f: 0.2 + r() * 0.3,
    fase: r() * 6.28,
  }))
})()

function planoEn(t: number) {
  let resto = ((t % CICLO) + CICLO) % CICLO
  for (const p of PLANOS) {
    if (resto < p.dura) return { ...p, tau: resto }
    resto -= p.dura
  }
  return { ...PLANOS[0], tau: 0 }
}

function partido(g: CanvasRenderingContext2D, x0: number, y0: number, tau: number, desde: number, t: number) {
  // La cámara de la transmisión sigue la pelota, de un lado al otro.
  const pelota = 200 + Math.sin((desde + tau) * 0.16) * 120 + Math.sin((desde + tau) * 0.41) * 20
  const cam = Math.max(0, Math.min(144, pelota - AZ / 2))
  // La tribuna, oscura, con puntitos de gente.
  g.fillStyle = '#10141a'
  g.fillRect(x0, y0, AZ, 34)
  const r = azar(7)
  for (let k = 0; k < 140; k++) {
    // Los tres sorteos antes de saltear: si no, al cruzar un borde cambia el resto.
    const px = r() * 400 - cam
    const color = ['#3b4250', '#59606d', '#7b2b2b', '#6b8fb0'][Math.floor(r() * 4)]
    const py = 6 + r() * 24
    if (px < 0 || px > AZ) continue
    g.fillStyle = color
    g.fillRect(x0 + px, y0 + py, 2, 2)
  }
  // La cancha, cortada a franjas como cualquier pasto de estadio. Se corre de a
  // dos franjas: así cada una conserva su verde.
  for (let k = -1; k < 14; k++) {
    const x = k * 30 - (cam % 60)
    g.fillStyle = Math.abs(k) % 2 ? '#2e7a34' : '#378a3c'
    g.beginPath()
    g.moveTo(x0 + Math.max(0, x), y0 + 34)
    g.lineTo(x0 + Math.min(AZ, x + 30), y0 + 34)
    g.lineTo(x0 + Math.min(AZ, x + 36), y0 + ALTO)
    g.lineTo(x0 + Math.max(0, x + 6), y0 + ALTO)
    g.fill()
  }
  g.strokeStyle = 'rgba(235, 240, 235, 0.8)'
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(x0, y0 + 38.5)
  g.lineTo(x0 + AZ, y0 + 38.5)
  const medio = 200 - cam
  if (medio > -40 && medio < AZ + 40) {
    g.moveTo(x0 + medio, y0 + 38)
    g.lineTo(x0 + medio + 8, y0 + ALTO)
    g.moveTo(x0 + medio + 39, y0 + 104)
    g.ellipse(x0 + medio + 5, y0 + 104, 34, 18, 0, 0, Math.PI * 2)
  }
  g.stroke()
  for (const j of JUGADORES) {
    const x = j.x + Math.sin(t * j.f + j.fase) * 14 + (pelota - 200) * 0.35 - cam
    const y = j.y + Math.cos(t * j.f * 0.8 + j.fase) * 6
    if (x < -3 || x > AZ) continue
    g.fillStyle = 'rgba(0, 0, 0, 0.35)'
    g.fillRect(x0 + x, y0 + y + 5, 3, 1)
    g.fillStyle = j.equipo ? '#9fd3f5' : '#e5463b'
    g.fillRect(x0 + x, y0 + y, 2, 5)
  }
  g.fillStyle = '#ffffff'
  g.fillRect(x0 + pelota - cam, y0 + 100 + Math.sin((desde + tau) * 0.5) * 30, 2, 2)
  // El marcador de la transmisión.
  g.fillStyle = 'rgba(8, 10, 16, 0.85)'
  g.fillRect(x0 + 8, y0 + 8, 92, 13)
  g.fillStyle = '#e8ecf2'
  g.font = 'bold 9px sans-serif'
  g.fillText(`OTW 1-0 RES  ${67 + Math.floor(t / 60) % 23}'`, x0 + 12, y0 + 18)
}

function noticiero(g: CanvasRenderingContext2D, x0: number, y0: number, tau: number, desde: number, t: number) {
  const fondo = g.createLinearGradient(x0, y0, x0 + AZ, y0 + ALTO)
  fondo.addColorStop(0, '#0b2350')
  fondo.addColorStop(1, '#1d56a8')
  g.fillStyle = fondo
  g.fillRect(x0, y0, AZ, ALTO)
  // Las luces del estudio de televisión, desenfocadas detrás.
  const r = azar(13)
  for (let k = 0; k < 9; k++) {
    g.fillStyle = `rgba(150, 190, 255, ${0.06 + r() * 0.08})`
    g.beginPath()
    g.arc(x0 + r() * AZ, y0 + r() * 90, 8 + r() * 14, 0, Math.PI * 2)
    g.fill()
  }
  // El conductor: habla, y se le mueve apenas la cabeza.
  const cx = x0 + 128 + (desde ? -50 : 0)
  const cabeza = Math.sin(t * 1.7) * 0.8 + Math.sin(t * 0.6) * 0.6
  g.fillStyle = '#1b2030'
  g.beginPath()
  g.ellipse(cx, y0 + 132, 52, 44, 0, Math.PI, 0)
  g.fill()
  g.fillStyle = '#e8e8ec'
  g.beginPath()
  g.moveTo(cx - 10, y0 + 88)
  g.lineTo(cx + 10, y0 + 88)
  g.lineTo(cx, y0 + 108)
  g.fill()
  g.fillStyle = '#8a2a35'
  g.fillRect(cx - 2, y0 + 92, 4, 16)
  g.fillStyle = '#c4957a'
  g.fillRect(cx - 6, y0 + 74, 12, 14)
  g.beginPath()
  g.ellipse(cx + cabeza, y0 + 62, 13, 16, cabeza * 0.02, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#2a1d17'
  g.beginPath()
  g.ellipse(cx + cabeza, y0 + 52, 14, 9, 0, Math.PI, 0)
  g.fill()
  // El zócalo con el titular, y el cintillo que corre debajo.
  g.fillStyle = '#c8102e'
  g.fillRect(x0, y0 + 112, AZ, 16)
  g.fillStyle = '#ffffff'
  g.font = 'bold 10px sans-serif'
  g.fillText('LLUVIAS EN TODO EL NORDESTE', x0 + 10, y0 + 124)
  g.fillStyle = '#f2f2f2'
  g.fillRect(x0, y0 + 128, AZ, 12)
  g.fillStyle = '#1a1a1a'
  g.font = '8px sans-serif'
  const cintillo = 'CORRIENTES 24° · RESISTENCIA 25° · EL PARANÁ EN 3,10 M · MAÑANA MEJORA'
  // Vuelve a entrar recién cuando salió entero por la izquierda.
  const vuelta = g.measureText(cintillo).width + AZ
  g.fillText(cintillo, x0 + AZ - (((tau + desde) * 16) % vuelta), y0 + 137)
  g.fillStyle = '#c8102e'
  g.fillRect(x0 + 8, y0 + 8, 38, 11)
  g.fillStyle = '#ffffff'
  g.font = 'bold 8px sans-serif'
  g.fillText('EN VIVO', x0 + 11, y0 + 16)
}

function ocaso(g: CanvasRenderingContext2D, x0: number, y0: number, tau: number, t: number) {
  // Un paneo lento: el sol baja apenas mientras dura el plano.
  const horizonte = y0 + 98
  const cielo = g.createLinearGradient(x0, y0, x0, horizonte)
  cielo.addColorStop(0, '#2a1a44')
  cielo.addColorStop(0.6, '#b4503c')
  cielo.addColorStop(1, '#f0a04a')
  g.fillStyle = cielo
  g.fillRect(x0, y0, AZ, horizonte - y0)
  const sx = x0 + 160 - tau * 1.2
  const sy = horizonte - 10 + tau * 0.5
  const halo = g.createRadialGradient(sx, sy, 2, sx, sy, 60)
  halo.addColorStop(0, 'rgba(255, 220, 160, 0.9)')
  halo.addColorStop(1, 'rgba(255, 160, 80, 0)')
  g.fillStyle = halo
  g.fillRect(x0, y0, AZ, horizonte - y0)
  g.fillStyle = '#ffe2b0'
  g.beginPath()
  g.arc(sx, sy, 12, Math.PI, 0)
  g.fill()
  const mar = g.createLinearGradient(x0, horizonte, x0, y0 + ALTO)
  mar.addColorStop(0, '#4a2638')
  mar.addColorStop(1, '#120a16')
  g.fillStyle = mar
  g.fillRect(x0, horizonte, AZ, y0 + ALTO - horizonte)
  // El reflejo del sol en el agua: rayitas que titilan despacio.
  for (let k = 0; k < 16; k++) {
    const y = horizonte + 2 + k * 3.6
    const ancho = (22 - k) * (0.6 + 0.4 * Math.sin(t * 1.1 + k * 1.9))
    g.fillStyle = `rgba(255, 200, 130, ${0.55 - k * 0.03})`
    g.fillRect(sx - ancho / 2 + Math.sin(t * 0.7 + k) * 2, y, ancho, 1)
  }
  // Un velero, a contraluz.
  const bx = x0 + 40 + tau * 2
  g.fillStyle = '#140b14'
  g.fillRect(bx, horizonte + 4, 18, 3)
  g.beginPath()
  g.moveTo(bx + 8, horizonte + 3)
  g.lineTo(bx + 8, horizonte - 18)
  g.lineTo(bx + 18, horizonte + 2)
  g.fill()
}

function montes(g: CanvasRenderingContext2D, x0: number, y0: number, tau: number) {
  const cielo = g.createLinearGradient(x0, y0, x0, y0 + 110)
  cielo.addColorStop(0, '#08172a')
  cielo.addColorStop(1, '#3a6d78')
  g.fillStyle = cielo
  g.fillRect(x0, y0, AZ, ALTO)
  g.fillStyle = 'rgba(235, 240, 230, 0.9)'
  g.beginPath()
  g.arc(x0 + 196 - tau * 0.4, y0 + 30, 7, 0, Math.PI * 2)
  g.fill()
  // Tres cordones, del más lejano al más cercano: el cercano se corre más.
  const tonos = ['#2c5560', '#1b3a45', '#0d1e26']
  SIERRAS.forEach((alturas, capa) => {
    const corrido = tau * (1 + capa * 1.6)
    const base = y0 + 84 + capa * 22
    const paso = (AZ + 80) / (alturas.length - 1)
    g.fillStyle = tonos[capa]
    g.beginPath()
    g.moveTo(x0, y0 + ALTO)
    for (let k = 0; k < alturas.length; k++) {
      const x = k * paso - 40 - (corrido % paso)
      const h = alturas[(k + Math.floor(corrido / paso)) % alturas.length]
      g.lineTo(x0 + Math.max(0, Math.min(AZ, x)), base - Math.max(0, h - 0.15) * (80 - capa * 18))
    }
    g.lineTo(x0 + AZ, y0 + ALTO)
    g.fill()
    // La niebla que queda entre un cordón y el otro.
    g.fillStyle = 'rgba(160, 200, 205, 0.07)'
    g.fillRect(x0, base - 6, AZ, 10)
  })
}

/** Dibuja la tele en el azulejo que arranca en (x0, y0). */
export function dibujarTele(g: CanvasRenderingContext2D, x0: number, y0: number, t: number) {
  const p = planoEn(t)
  g.save()
  g.beginPath()
  g.rect(x0, y0, AZ, ALTO)
  g.clip()
  if (p.escena === 'partido') partido(g, x0, y0, p.tau, p.desde, t)
  else if (p.escena === 'noticiero') noticiero(g, x0, y0, p.tau, p.desde, t)
  else if (p.escena === 'ocaso') ocaso(g, x0, y0, p.tau, t)
  else montes(g, x0, y0, p.tau)
  // El tubo: líneas, las esquinas que se oscurecen y el brillo que respira.
  g.fillStyle = 'rgba(0, 0, 0, 0.18)'
  for (let k = 0; k < ALTO; k += 3) g.fillRect(x0, y0 + k, AZ, 1)
  const vineta = g.createRadialGradient(x0 + AZ / 2, y0 + ALTO / 2, ALTO * 0.45, x0 + AZ / 2, y0 + ALTO / 2, AZ * 0.62)
  vineta.addColorStop(0, 'rgba(0, 0, 0, 0)')
  vineta.addColorStop(1, 'rgba(0, 0, 0, 0.55)')
  g.fillStyle = vineta
  g.fillRect(x0, y0, AZ, ALTO)
  const respira = 0.03 * Math.sin(t * 5.3) * Math.sin(t * 2.1)
  g.fillStyle = respira > 0 ? `rgba(255, 255, 255, ${respira})` : `rgba(0, 0, 0, ${-respira})`
  g.fillRect(x0, y0, AZ, ALTO)
  g.restore()

  // Al cortar, la luz cambia de color de golpe, como en una tele de verdad.
  luzTele.color.copy(TINTE[p.escena])
  luzTele.fuerza = 0.85 + respira * 3 + (p.escena === 'noticiero' ? 0.1 : 0)
}
