import { PS1 } from './ps1'

/**
 * El look de la pasada final (`Post.tsx`): **sin trama y con el tono `media`**.
 * Lo eligió Fabri el 2026-12-12 mirando las láminas; hasta ese día era la trama
 * Bayer a 24 niveles y sin tono. Las medidas de cada cosa: `specs/imagen.md`.
 *
 *   ?trama=1      la trama de antes; `?trama=0` la saca donde viene prendida
 *   ?tono=no      sin tono; también `suave`, `media` y `fuerte`
 *   ?sinfxaa      sin el antialias, para comparar
 *   ?mascara      vidrio en rojo, pantallas en verde y gente en azul, para medir
 *
 * `?trama=1&tono=no` es la imagen de antes. Para probar un
 * ajuste sin recompilar, sobre un tono:
 *   &exposicion=0.9  &gamma=1.2  &vineta=0.3
 *
 * El tono ya lleva ACES: con `?aces` al lado no cambia nada.
 */
const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null

export interface Tono {
  /** Multiplica la luz antes de todo. */
  exposicion: number
  /** Exponente sobre la luz: más de 1 hunde los medios y deja las luces. */
  gamma: number
  /** Cuánto se apagan las esquinas, de 0 a 1. */
  vineta: number
}

/**
 * Los tres preajustes, calibrados sobre nuestras capturas (2026-12-12).
 *
 * El atlas guarda la luz dividida por 4 y la escena vive en el tercio oscuro:
 * ACES a exposición 1 le hunde la mediana a la mitad, así que los números de
 * otro sitio no sirven acá. Los tres comparten la exposición que deja la
 * mediana de `suave` donde estaba sin tono; la gamma es la que baja los medios
 * y sostiene las luces. Las medidas de cada uno: `specs/imagen.md`.
 */
export const TONOS: Record<string, Tono> = {
  suave: { exposicion: 1.8, gamma: 1.0, vineta: 0.15 },
  media: { exposicion: 1.8, gamma: 1.1, vineta: 0.3 },
  fuerte: { exposicion: 1.8, gamma: 1.25, vineta: 0.45 },
}

/**
 * Este tono es el del look de basement (`?sinps1`). El look PS1, la omisión
 * desde el 2026-12-17, lleva su trama y su propio grado (`gradoPs1` en
 * `Post.tsx`), salvo que la URL pida un tono.
 */
const LOOK_NUEVO = !PS1.activo

/** Un número de la URL, acotado: una gamma en 0 da NaN hasta con la mezcla en cero. */
const numero = (nombre: string, porOmision: number, minimo: number, maximo: number) => {
  const pedido = q?.get(nombre)
  const n = pedido ? Number(pedido) : NaN
  return Number.isFinite(n) ? Math.min(maximo, Math.max(minimo, n)) : porOmision
}

const pedido = q?.get('tono') ?? ''
const porOmision = LOOK_NUEVO && pedido !== 'no' ? TONOS.media : undefined
const preajuste = Object.hasOwn(TONOS, pedido) ? TONOS[pedido] : porOmision

/** El tono de la pasada, o `null` si no lleva: `?tono=no`, o PS1 sin pedirlo. */
export const TONO: Tono | null = preajuste
  ? {
      exposicion: numero('exposicion', preajuste.exposicion, 0, 8),
      gamma: numero('gamma', preajuste.gamma, 0.2, 4),
      vineta: numero('vineta', preajuste.vineta, 0, 1),
    }
  : null

/** La trama Bayer de antes. Apagada en el look nuevo; `?trama=1` y `?trama=0` mandan. */
export const TRAMA = q?.get('trama') === '1' || (q?.get('trama') !== '0' && !LOOK_NUEVO)

/** `?sinfxaa` lo saca. */
export const FXAA = !q?.has('sinfxaa')

/** `?mascara`: la escena pintada por clases, para `scripts/medir-imagen.mjs`. */
export const MASCARA = q?.has('mascara') ?? false

/**
 * Cuánto del tono y del sin-trama se aplica según el progreso de la entrada.
 *
 * El plano de la carga queda como siempre: hasta la mitad del barrido no entra
 * nada, y de ahí al final entra de a poco, junto con el color.
 */
export function mezclaDeTono(progreso: number) {
  const t = Math.min(1, Math.max(0, (progreso - 0.5) / 0.5))
  return t * t * (3 - 2 * t)
}
