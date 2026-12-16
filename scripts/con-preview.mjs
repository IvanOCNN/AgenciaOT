/**
 * Corre un comando contra un build servido en el momento: levanta `vite preview`
 * sobre la carpeta dada, le pasa la dirección en `URL` y lo apaga al terminar.
 *
 *   pnpm exec vite build --outDir blender/salida/luz/dist
 *   node scripts/con-preview.mjs blender/salida/luz/dist -- node scripts/ver-imagen.mjs --mascara
 *
 * Sirve para medir con un build propio sin pisar `dist/` ni el puerto de otro:
 * el puerto es el primero libre desde 4187 y no queda ningún servidor colgado.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { preview } from 'vite'

const [carpeta, ...resto] = process.argv.slice(2)
const comando = resto.slice(resto.indexOf('--') + 1)
if (!carpeta || !resto.includes('--') || comando.length === 0) throw new Error('uso: con-preview.mjs <carpeta> -- <comando…>')
if (!existsSync(`${carpeta}/index.html`)) throw new Error(`${carpeta} no tiene un build: corré antes vite build --outDir ${carpeta}`)

const servidor = await preview({ build: { outDir: carpeta }, preview: { port: 4187, open: false }, logLevel: 'warn' })
const url = servidor.resolvedUrls?.local[0]
if (!url) throw new Error('el preview no dio una dirección')
console.log(`[con-preview] ${carpeta} en ${url}`)

const hijo = spawn(comando[0], comando.slice(1), { stdio: 'inherit', env: { ...process.env, URL: url } })
const codigo = await new Promise((listo) => hijo.on('exit', (c) => listo(c ?? 1)))
await servidor.close()
process.exit(codigo)
