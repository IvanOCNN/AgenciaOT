import { describe, expect, it } from 'vitest'
import { projects } from './projects'
import { caseStudies } from './caseStudies'
import { conGente, team, todasLasVersiones } from './team'
import { services, contact } from './services'

/**
 * Que el contenido esté completo.
 *
 * La ficha que acompaña a la demo lee el relato y la pista inicial por id.
 * Cada proyecto publicado tiene que traer las dos cosas.
 */

describe('proyectos', () => {
  it('los ids no se repiten', () => {
    const ids = projects.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('sólo publica las tres demos y reserva los enlaces para los sitios públicos', () => {
    const ids = projects.map((p) => p.id)
    expect(ids).toEqual(['repuestos-requena', 'mobot', 'cadama'])
    expect(Object.keys(caseStudies).sort()).toEqual([...ids].sort())
    expect(projects.filter((p) => p.url).map((p) => p.id)).toEqual(['mobot', 'cadama'])
    for (const p of projects) {
      if (p.url) expect(new URL(p.url).protocol).toBe('https:')
    }
  })

  it('cada caso de estudio está completo', () => {
    // Las tres partes del relato se renderizan siempre juntas: si falta una,
    // queda un título con el cuerpo vacío debajo.
    for (const p of projects) {
      const caso = caseStudies[p.id]
      expect(caso.problem, `${p.id} sin problema`).toBeTruthy()
      expect(caso.solution, `${p.id} sin solución`).toBeTruthy()
      expect(caso.why, `${p.id} sin por qué`).toBeTruthy()
      expect(caso.screens[caso.initial], `${p.id} sin pista inicial`).toBeDefined()
      for (const [titulo, pista, zonas] of Object.values(caso.screens)) {
        for (const [id, medidas] of Object.entries(zonas)) {
          expect(caso.screens[id]).toBeDefined()
          expect(medidas.every(n => n > 0 && n <= 100)).toBe(true)
        }
        expect(titulo).toBeTruthy()
        expect(pista).toBeTruthy()
      }
    }
  })

  it('cada proyecto se puede presentar', () => {
    for (const p of projects) {
      expect(p.name, `${p.id} sin nombre`).toBeTruthy()
      expect(p.tagline, `${p.id} sin bajada`).toBeTruthy()
      expect(p.description, `${p.id} sin descripción`).toBeTruthy()
      expect(p.stack.length, `${p.id} sin stack`).toBeGreaterThan(0)
    }
  })

  it('cada proyecto tiene imágenes con texto alternativo, y existen en public/', () => {
    const enPublic = new Set(Object.keys(import.meta.glob('/public/img/**/*')).map((k) => k.slice(7)))
    for (const p of projects) {
      expect(p.gallery.length, `${p.id} sin imágenes`).toBeGreaterThan(2)
      for (const { src, alt } of p.gallery) {
        expect(enPublic.has(src), src).toBe(true)
        expect(alt, src).toBeTruthy()
      }
    }
  })
})

describe('equipo', () => {
  it('los ids no se repiten', () => {
    const ids = team.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('cada ficha dice rol y especialidades, y no qué estudia', () => {
    for (const m of team) {
      expect(m.role).toBeTruthy()
      expect(m.specialties.length, `${m.id} sin especialidades`).toBeGreaterThan(1)
      expect(`${m.role} ${m.bio} ${m.specialties.join(' ')}`).not.toMatch(/UNNE|UTN|carrera|tecnicatura|técnico|ingenier/i)
    }
  })

  it('quien tiene modelo tiene también textura y foto', () => {
    // Un FBX de Mixamo viene sin color: sin `texturePath` el integrante se
    // dibuja gris y parece un error de carga.
    for (const m of team) {
      if (!m.modelPath || m.modelPending) continue
      expect(m.texturePath, `${m.id} sin textura`).toBeTruthy()
      expect(m.photo, `${m.id} sin foto`).toBeTruthy()
    }
  })

  it('la textura de color de cada uno va en KTX2', () => {
    // Un WebP anda igual, pero sube descomprimido: 1,4 MB de placa por persona
    // contra 0,35, y el tope son 20. Se pasa con `scripts/texturas-gente-ktx2.mjs`.
    const sinComprimir = todasLasVersiones().filter((m) => m.texturePath && !m.texturePath.endsWith('.ktx2'))
    expect(sinComprimir.map((m) => m.id)).toEqual([])
  })

  it('cada .ktx2 de la gente trae mipmaps y va en sRGB', () => {
    // Ninguna de las dos tira error: sin mipmaps la ropa titila de lejos, y
    // sin sRGB la cara sale lavada. Se leen de la cabecera: en el byte 40 la
    // cantidad de niveles; en el 48, dónde arranca el DFD, que 14 bytes más
    // adentro dice la función de transferencia.
    const archivos = import.meta.glob<string>('/public/models/*/*-textura.ktx2', {
      query: '?url&inline',
      import: 'default',
      eager: true,
    })
    for (const m of todasLasVersiones()) {
      if (!m.texturePath?.endsWith('.ktx2')) continue
      const base64 = archivos[`/public${m.texturePath}`].split(',')[1]
      const ktx = new DataView(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer)
      const niveles = ktx.getUint32(40, true)
      const transferencia = ktx.getUint8(ktx.getUint32(48, true) + 14)
      expect(niveles, `${m.id}: niveles`).toBeGreaterThan(1)
      expect(transferencia, `${m.id}: 2 es sRGB`).toBe(2)
    }
  })

  it('cada archivo que nombra el equipo existe en public/', () => {
    // Una ruta rota no tira error: el integrante no aparece y listo.
    const rutas = todasLasVersiones().flatMap((m) =>
      [m.modelPath, m.texturePath, m.normalPath, m.roughnessPath, m.photo, ...(m.clipPaths ?? []), ...Object.values(m.clips ?? {})].filter(
        (r): r is string => Boolean(r),
      ),
    )
    const enPublic = new Set(Object.keys(import.meta.glob('/public/**/*')).map((k) => k.slice(7)))
    expect(rutas.filter((r) => !enPublic.has(r))).toEqual([])
  })
})

describe('archivos que el HTML pide', () => {
  const enPublic = new Set(Object.keys(import.meta.glob('/public/**/*')).map((k) => k.slice(7)))
  const faltan = (texto: string, patron: RegExp) =>
    [...texto.matchAll(patron)].map((m) => m[1]).filter((r) => !r.startsWith('/src/') && !enPublic.has(r))

  it('index.html no pide nada que no exista', () => {
    // Pasó con la tarjeta de compartir y el logo del JSON-LD: se borraron y
    // el HTML los siguió pidiendo sin que nada fallara.
    const html = Object.values(
      import.meta.glob<string>('/index.html', { query: '?raw', import: 'default', eager: true }),
    )[0]
    // Atributos y también el JSON-LD, que nombra sus archivos con `"clave": "url"`.
    const rutas = /(?:(?:href|src|content)="|": ")(?:https:\/\/agenciaot\.com)?(\/[^"#?]+\.\w+)"/g
    expect(faltan(html, rutas)).toEqual([])
  })

  it('los componentes no piden nada que no exista', () => {
    const fuentes = import.meta.glob<string>('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true })
    const rotas = Object.entries(fuentes).flatMap(([archivo, texto]) =>
      faltan(texto, /(?:src|href|poster)="(\/[^"#?{}]+\.\w+)"/g).map((r) => `${archivo}: ${r}`),
    )
    expect(rotas).toEqual([])
  })
})

describe('la gente por omisión', () => {
  it('son los PS1 donde los hay, y ?gente=v3 vuelve a los de antes', () => {
    for (const m of team) if (m.ps1) expect(m.modelPath).toBe(m.ps1.modelPath)
    expect(team.filter((m) => m.ps1)).toHaveLength(4)
    expect(conGente(team, 'v3')).toBe(team)
  })
})

describe('servicios y contacto', () => {
  it('cada servicio dice qué incluye', () => {
    for (const s of services) {
      expect(s.title).toBeTruthy()
      expect(s.detail, `${s.title} sin detalle`).toBeTruthy()
      expect(s.incluye.length, `${s.title} sin lista`).toBeGreaterThan(0)
    }
  })

  it('Gmail abre un borrador para el estudio y WhatsApp usa el número internacional', () => {
    expect(contact.email).toMatch(/^[^@\s]+@[^@\s]+\.[^@\s]+$/)
    const gmail = new URL(contact.gmail)
    expect(gmail.origin).toBe('https://mail.google.com')
    expect(gmail.searchParams.get('view')).toBe('cm')
    expect(gmail.searchParams.get('to')).toBe(contact.email)
    expect(contact.whatsapp).toMatch(/^https:\/\/wa\.me\/549\d{10}$/)
  })
})
