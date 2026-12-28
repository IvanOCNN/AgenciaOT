import indexHtml from '../../index.html?raw'
import { describe, expect, it } from 'vitest'
import { projects } from '../data/projects'
import { contact, services } from '../data/services'
import { team } from '../data/team'
import { conSinJs, htmlSinJs } from './sinJs'

describe('el sitio sin JavaScript', () => {
  const html = htmlSinJs('Bajada & <más>')

  it('trae los servicios, los proyectos, el equipo y el correo', () => {
    for (const s of services) expect(html).toContain(s.title)
    for (const p of projects) expect(html).toContain(p.name)
    for (const m of team) expect(html).toContain(m.fullName)
    expect(html).toContain(`href="mailto:${contact.email}"`)
    expect(html).toContain(`href="${contact.whatsapp}"`)
    expect(html).toContain(`href="${contact.repositorio}"`)
    expect(html).toContain(`href="${contact.gmail.replaceAll('&', '&amp;')}"`)
  })

  it('no enlaza el CRM privado y conserva las dos visitas públicas', () => {
    expect(html).toContain('<h3>Repuestos Requena</h3>')
    for (const p of projects.filter((p) => p.url)) expect(html).toContain(`href="${p.url}"`)
  })

  it('escapa el texto y no trae scripts', () => {
    expect(html).toContain('Bajada &amp; &lt;más&gt;')
    expect(html).not.toMatch(/<script/i)
  })

  it('reemplaza el noscript de index.html con la descripción como bajada', () => {
    const index = indexHtml
    expect(index).toMatch(/<noscript><\/noscript>/)
    const listo = conSinJs(index)
    expect(listo.match(/<noscript>/g)).toHaveLength(1)
    expect(listo).toContain('<main class="sin-js">')
    expect(listo).toContain('Estudio de desarrollo argentino')
    expect(listo).toContain('<div id="root"></div>')
  })
})
