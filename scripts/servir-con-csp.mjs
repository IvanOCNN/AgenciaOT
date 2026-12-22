/**
 * Sirve dist/ con los headers de vercel.json, para probar la CSP en local:
 * `pnpm run preview` no los manda y ahí todo anda aunque la CSP lo bloquee.
 *
 *   pnpm run build
 *   node scripts/servir-con-csp.mjs [dist] [puerto]
 *
 * CSP_EXTRA suma fuentes a script-src, para probar qué destraba qué.
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const [raiz = 'dist', puerto = '4190'] = process.argv.slice(2)
const base = path.resolve(raiz)
const cfg = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' }
const extra = process.env.CSP_EXTRA ?? ''

http
  .createServer((req, res) => {
    let url
    try {
      url = decodeURIComponent(req.url.split('?')[0])
    } catch {
      return void res.writeHead(400).end()
    }
    let f = path.resolve(base, '.' + url)
    // Nada fuera de dist/.
    if (f !== base && !f.startsWith(base + path.sep)) return void res.writeHead(403).end()
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(base, 'index.html')
    for (const h of cfg.headers.find((h) => h.source === '/(.*)').headers) {
      let v = h.value
      if (h.key === 'Content-Security-Policy' && extra) v = v.replace("script-src 'self'", `script-src 'self' ${extra}`)
      // HSTS en localhost obligaría al navegador a pedir https.
      if (h.key !== 'Strict-Transport-Security') res.setHeader(h.key, v)
    }
    res.setHeader('Content-Type', tipos[path.extname(f)] ?? 'application/octet-stream')
    fs.createReadStream(f)
      .on('error', () => res.destroy())
      .pipe(res)
  })
  .listen(Number(puerto), '127.0.0.1', () => console.log(`http://localhost:${puerto}/`, extra || '(CSP de vercel.json)'))
