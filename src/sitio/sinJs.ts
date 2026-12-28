import { projects } from '../data/projects'
import { contact, proceso, services } from '../data/services'
import { team } from '../data/team'
import { stack } from '../data/stack'

/**
 * El sitio sin JavaScript: lo que va en el `<noscript>` de `index.html`. Lo
 * escribe el build (`vite.config.ts`) desde `src/data/`, así no se repite a
 * mano. Sin escena ni scripts; el estilo va en un `<style>` propio, que la CSP
 * permite, y usa las fuentes y colores del CSS del sitio cuando está.
 */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** Sólo enlaces web: un `javascript:` en los datos no llega al href. */
const enlace = (url: string) => (/^https?:\/\//i.test(url) ? esc(url) : '#')

const ESTILO = `
.sin-js{position:relative;z-index:1;max-width:46rem;margin:0 auto;padding:3rem 1.25rem 4rem;color:#f2f2f0;background:#050505;font:15px/1.7 var(--font-mono,ui-monospace,monospace)}
.sin-js h1,.sin-js h2,.sin-js h3{font-family:var(--font-display,"Helvetica Neue",Arial,sans-serif);font-weight:800;text-transform:uppercase;line-height:1;margin:0}
.sin-js h1{font-size:clamp(2.2rem,8vw,3.6rem)}
.sin-js h2{font-size:1.5rem;margin-top:3rem;padding-top:1rem;border-top:1px solid rgba(242,242,240,.12)}
.sin-js h3{font-size:1.05rem;margin-top:1.75rem}
.sin-js p{margin:.6rem 0;color:rgba(242,242,240,.75)}
.sin-js ul{margin:.5rem 0;padding-left:1.1rem;color:rgba(242,242,240,.75)}
.sin-js small{display:block;color:#00e5a0;font-size:11px;letter-spacing:.2em;text-transform:uppercase}
.sin-js a{color:#00e5a0}
.sin-js .aviso{margin-top:3rem;font-size:12px;color:rgba(242,242,240,.5)}
`

export function htmlSinJs(intro: string): string {
  const servicios = services
    .map(
      (s) => `<h3>${esc(s.title)}</h3><p>${esc(s.description)} ${esc(s.detail)}</p><ul>${s.incluye.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`,
    )
    .join('')
  const pasos = proceso.map((p) => `<li><strong>${esc(p.titulo)}.</strong> ${esc(p.texto)}</li>`).join('')
  const obras = projects
    .map((p) => {
      const nombre = p.url ? `<a href="${enlace(p.url)}" rel="noopener">${esc(p.name)}</a>` : esc(p.name)
      return `<h3>${nombre}</h3><small>${esc(p.category)}</small><p>${esc(p.description)}</p><p>${esc(p.stack.join(' · '))}</p>`
    })
    .join('')
  const gente = team
    .map((m) => `<h3>${esc(m.fullName)}</h3><small>${esc(m.subtitle)} · ${esc(m.role)}</small><p>${esc(m.bio)}</p><p>${esc(m.specialties.join(' · '))}</p>`)
    .join('')
  return [
    `<style>${ESTILO.trim()}</style>`,
    `<main class="sin-js">`,
    `<h1><img src="/img/marca.webp" width="80" alt="OT Web"></h1><p>${esc(intro)}</p>`,
    `<h2>Servicios</h2>${servicios}<h3>Cómo trabajamos</h3><ul>${pasos}</ul>`,
    `<p>Con qué trabajamos: ${esc(stack.map((l) => l.nombre).join(', '))}.</p>`,
    `<h2>Lo que hicimos</h2>${obras}`,
    `<h2>Quiénes somos</h2>${gente}`,
    `<h2>Hablemos</h2><p><a href="${enlace(contact.whatsapp)}">WhatsApp</a> · <a href="${enlace(contact.gmail)}">Escribir en Gmail</a> · <a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a></p>`,
    `<p><a href="${enlace(contact.linkedin)}" rel="noopener">LinkedIn</a> · <a href="${enlace(contact.instagram)}" rel="noopener">Instagram</a> · <a href="${enlace(contact.repositorio)}" rel="noopener">Repositorio</a></p>`,
    `<p class="aviso">La portada es una escena 3D del estudio y necesita JavaScript.</p>`,
    `</main>`,
  ].join('\n')
}

const desescapar = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

/** Cambia el `<noscript>` de `index.html` por el generado; la bajada es la descripción de la página. */
export function conSinJs(html: string): string {
  const intro = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? ''
  const nuevo = `<noscript>\n${htmlSinJs(desescapar(intro))}\n</noscript>`
  return html.replace(/<noscript>[\s\S]*?<\/noscript>/, () => nuevo)
}
