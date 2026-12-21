/**
 * Atlas del peluche del estante. Correr con node antes de peluche-kaneki.py.
 * La cara se borda de frente en milímetros. Los paños de abajo se reutilizan
 * en cada mechón, manga y pierna para que los puntos se lean de cerca.
 */
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'

const dir = 'blender/salida/kaneki'
await mkdir(dir, { recursive: true })
let semilla = 137
function azar() {
  semilla = (1664525 * semilla + 1013904223) >>> 0
  return semilla / 4294967296
}

function repetir(n, dibujar) {
  return Array.from({ length: n }, (_, i) => dibujar(i)).join('')
}

function ojo(rojo) {
  const hilos = rojo
    ? ['#ef4338', '#a4122b', '#ff9e6d', '#c72a2d', '#ff7357']
    : ['#8192a6', '#475167', '#b3bcc4', '#6c7381', '#3e4550']
  const borde = rojo ? '#6e1321' : '#222533'
  const negro = '#1c1921'
  return `<g transform="translate(${rojo ? 40 : -40} 48) scale(${rojo ? 1 : -1} 1)">
    <path d="M-18 6 Q-17 -16 0 -18 Q14 -19 22 -6 Q15 18 0 19 Q-14 18 -18 6"
      fill="#9e5d4a" opacity=".5" transform="translate(0 1.4)"/>
    <path d="M-18 4 C-21 -16 5 -26 23 -5 Q15 18 0 18 Q-13 18 -18 4"
      fill="${rojo ? '#362834' : '#eee6e0'}" stroke="${negro}" stroke-width="2.4"/>
    <circle cy="1" r="17.6" fill="${negro}"/>
    <circle cy="1" r="15.5" fill="url(#${rojo ? 'rubi' : 'pizarra'})"/>
    ${repetir(106, i => `<path d="M0 ${6.4 + azar() * 2} L0 ${13.6 + azar() * 1.8}"
        transform="translate(0 1) rotate(${i * 360 / 106})"
        stroke="${hilos[i % 5]}" stroke-width=".68" opacity=".8"/>`)}
    <circle cy="1" r="14.6" fill="none" stroke="${borde}" stroke-width=".9" stroke-dasharray="2 .35"/>
    ${rojo ? `
      <circle cy="1" r="10.7" fill="none" stroke="#781c32" stroke-width="2.2" stroke-dasharray="8 1 2 2"/>
      <circle cy="1" r="8.4" fill="#f64b33" stroke="#ffa473" stroke-width=".85"/>
      ${repetir(8, i => `<path transform="translate(0 1) rotate(${45 * i + 12})"
        d="M0 8 L-1 11.5 L1.7 13 L1 11 L2.6 10 Z" fill="#451121"/>`)}
      <circle cy="1" r="5.5" fill="#9f1929" stroke="#ff7e52" stroke-width="1"/>
      <circle cy="1" r="3.1" fill="#2e1522"/>
      <path d="M-2 -4 L1 1 L0 6 L-1 2 L-5 1 L-1 0 Z" fill="#241326"/>`
    : `<ellipse cy=".4" rx="9.1" ry="11" fill="#14151d"/>
       <path d="M-11 9 Q-5 17 7 13" fill="none" stroke="#b8c0c9" stroke-width="1.6"/>`}
    <path d="M-20.5 -3 C-17 -22 7 -29 26 -10 L24 -7 L27 -7 L19 -2
        Q11 -16 -2 -15 Q-13 -15 -20.5 -3" fill="${negro}"/>
    <path d="M-19 -8 C-8 -24 13 -20 22 -8" fill="none" stroke="#423642"
      stroke-dasharray=".7 .8" stroke-width="2.6"/>
    <path d="M-19 -16 Q-14 -22 -6 -21 Q-13 -19 -18 -14 Z" fill="#472c29"/>
    <g fill="#fffaf1" transform="scale(${rojo ? 1 : -1} 1)">
      <ellipse cx="-8.1" cy="7.9" rx="4.5" ry="3.9" transform="rotate(-25 -8.1 7.9)"/>
      <path d="M-18 -1 L-10 -2 L-4 -.2 L-11 1.2 L-17 .6 Z"/>
      <circle cx="-6" cy="-3.3" r="1.75"/>
      <ellipse cx="7.3" cy="-7" rx="2" ry="2.4"/>
      <circle cx="10.1" cy="-3.4" r=".95"/>
    </g>
    <path d="M-21 -29 Q-6 -43 16 -37 Q2 -37 -16 -26 Z" fill="#36242a"/>
    <path d="M-19 -29 Q-6 -40 11 -37" stroke="#604040" stroke-width="1.8"
      stroke-dasharray=".8 .8" fill="none"/>
  </g>`
}

const cara = `<g transform="scale(${512 / 200} ${272 / 120})">
  <rect width="200" height="120" fill="url(#piel)"/>
  <g transform="translate(100 0)" stroke-linecap="round">
    ${[-1, 1].map(s => `<g transform="scale(${s} 1)">
      <ellipse cx="60" cy="72" rx="24" ry="12" fill="url(#rubor)"/>
      <path d="M54 73 l2 -3 M59 74 l2 -3.2 M64 73 l2 -3" stroke="#d68077" stroke-width="1.3" opacity=".75"/>
      <path d="M87 25 Q83 98 14 115" fill="none" stroke="#b17467" stroke-width="1.4" opacity=".45"/>
      <path d="M85.8 25 Q81.8 96 14 114" fill="none" stroke="#ffdec2" stroke-width="1.4" stroke-dasharray="2 1.5"/>
      <path d="M2.1 90 Q5.1 87 8.2 91" fill="none" stroke="#b47c63" stroke-width="3"/>
      <path d="M2.1 89 Q5.1 86 8.2 90" fill="none" stroke="#402426" stroke-width="2.3"/>
    </g>`).join('')}
    ${ojo(false)}${ojo(true)}
    <path d="M-1 70 l1.5 1" stroke="#653b32" stroke-width="2.4"/>
    <path d="M-1.7 70 l1.3 -.3" stroke="#ffe0bf" stroke-width=".8"/>
    <path d="M-92 -18 H92 L93 61 L82 39 L74 48 L65 23 L57 12 L45 9 L39 3
      L25 19 L18 10 L10 17 L2 8 L-11 24 L-21 11 L-27 18 L-34 10 L-46 27
      L-54 20 L-67 30 L-80 52 L-91 65 Z" opacity=".34" fill="#763749" filter="url(#sombra)"/>
  </g>
</g>`

function gradiente(id, colores, horizontal = false) {
  return `<linearGradient id="${id}" x2="${horizontal ? 1 : 0}" y2="${horizontal ? 0 : 1}">
    ${colores.map((c, i) => `<stop offset="${i / (colores.length - 1)}" stop-color="${c}"/>`).join('')}
  </linearGradient>`
}

const defs = `<defs>
  <filter id="sombra" x="-20%" y="-25%" width="140%" height="150%">
    <feGaussianBlur stdDeviation="5.2"/>
  </filter>
  ${gradiente('piel', ['#d49882', '#edba9c', '#f7ccad', '#f9d2b3', '#f5c6a4', '#e3a789', '#d6917b'])}
  ${gradiente('rubi', ['#781328', '#ea2838', '#ff784f'])}
  ${gradiente('pizarra', ['#262634', '#566274', '#a8abb0'])}
  ${gradiente('nieve', ['#a4a2b7', '#d4d7e7', '#eeeef5', '#fbfaf9', '#e8eaf5', '#cdd0e1', '#a19db1'], true)}
  ${gradiente('gorro', ['#e9e9f4', '#d2d5e4', '#bfc1d6', '#a7a3bd'])}
  ${gradiente('abrigo', ['#16131f', '#242235', '#323243', '#252331', '#13131d'])}
  ${gradiente('manga', ['#161622', '#303044', '#222230', '#151624'])}
  ${gradiente('bota', ['#161726', '#222438', '#1e2035', '#121220'])}
  ${gradiente('borde', ['#171524', '#474557', '#282735', '#262532', '#403e4f', '#15141b'])}
  <radialGradient id="rubor"><stop stop-color="#ee866e" stop-opacity=".74"/><stop offset="1" stop-color="#ff8d76" stop-opacity="0"/></radialGradient>
  <radialGradient id="puno"><stop stop-color="#ffdabc"/><stop offset=".8" stop-color="#f1bf9c"/><stop offset="1" stop-color="#d89978"/></radialGradient>
</defs>`


const panos = `
  <rect y="272" width="108" height="144" fill="url(#nieve)"/>
  <rect x="108" y="272" width="76" height="144" fill="url(#gorro)"/>
  <path d="M19 279 Q12 343 22 410 M90 278 Q83 353 92 404 M143 276 L144 413"
    fill="none" stroke="#aaaac2" stroke-width="2"/>
  <path d="M21 279 Q14 343 24 410 M88 278 Q81 353 90 404 M146 276 L147 413"
    fill="none" stroke="#f3f3ff" stroke-width="1.7" stroke-dasharray="4 2"/>
  ${repetir(130, () => `<path d="M${10 + azar() * 160} ${280 + azar() * 120} l-1 8"
    stroke="#fafbff" opacity=".2" stroke-width="1.4"/>`)}
  <rect x="184" y="272" width="196" height="144" fill="url(#abrigo)"/>
  <path d="M282 282 V407 M246 300 L258 354 L248 397 M318 300 L306 354 L316 397"
    stroke="#100f19" stroke-width="6" fill="none"/>
  <path d="M246 300 L258 354 L248 397 M318 300 L306 354 L316 397 M193 285 V406 M371 285 V406"
    fill="none" stroke="#595768" stroke-width="1.6" stroke-dasharray="3 2"/>
  <path d="M280 284 V399 M284 286 V399" stroke="#777786" stroke-width="2.5" stroke-dasharray="2 2"/>
  <path d="M195 324 L221 347 L238 324 M369 324 L343 347 L326 324"
    fill="none" stroke="#161422" stroke-width="7"/>
  <path d="M195 321 L221 344 L238 321 M369 321 L343 344 L326 321"
    fill="none" stroke="#545365" stroke-width="1.5"/>
  <rect x="380" y="272" width="132" height="144" fill="url(#manga)"/>
  <rect x="380" y="366" width="132" height="50" fill="#171522"/>
  <path d="M380 375 H512 M380 388 H512" stroke="#e1dfde" stroke-width="6"/>
  <path d="M380 361 H512 M380 398 H512 M384 278 V361" stroke="#575664" stroke-width="2" stroke-dasharray="3 2"/>
  <rect y="416" width="128" height="96" fill="#363541"/>
  <path d="M7 417 V510 M121 417 V510 M0 489 H128" stroke="#1d1b26" stroke-width="4"/>
  <path d="M10 417 V510 M118 417 V510 M0 485 H128" stroke="#5d5a66" stroke-width="1.6" stroke-dasharray="3 2"/>
  <path d="M0 497 H128 M0 503 H128" stroke="#efebe2" stroke-width="3"/>
  <rect x="128" y="416" width="96" height="96" fill="url(#bota)"/>
  <path d="M128 443 H224 M128 481 H224 M176 481 V512" stroke="#12131c" stroke-width="4"/>
  <path d="M128 444 H224 M128 479 H224 M178 481 V509" stroke="#494658" stroke-width="1.4" stroke-dasharray="3 1.5"/>
  <rect x="224" y="416" width="88" height="96" fill="url(#puno)"/>
  <path d="M232 464 H304" stroke="#d69773" stroke-width="1.8" stroke-dasharray="3 2"/>
  <rect x="312" y="416" width="152" height="44" fill="url(#borde)"/>
  <rect x="312" y="460" width="152" height="52" fill="#201e2d"/>
  ${repetir(49, i => `<path d="M${316 + i * 3} 464 v42" stroke="#353243" stroke-width="1.4"/>`)}
  <path d="M312 425 H464 M312 451 H464 M312 470 H464 M312 501 H464" stroke="#807c8c" stroke-width="1.8" stroke-dasharray="4 2"/>
  <rect x="464" y="416" width="48" height="32" fill="#b9bdc8"/>
  <rect x="464" y="448" width="48" height="32" fill="#100f19"/>
  <rect x="464" y="480" width="48" height="32" fill="#de9474"/>
`

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"
  viewBox="0 0 512 512">${defs}${cara}${panos}</svg>`
const pixeles = await sharp(Buffer.from(svg)).resize(512).removeAlpha().raw().toBuffer()

// Cada bloque de UASTC repite la misma trama de 4 px. En las pasadas alternas
// cambia la inclinación de los hilos para formar la espiga.
const fibra = Array.from({ length: 16 }, () => (azar() + azar() - 1) * 14)
for (let y = 0; y < 512; y++) {
  for (let x = 0; x < 512; x++) {
    const punto = (x + (x & 4 ? y : -y)) & 3
    const trama = [6, 0, -5, 1][punto]
    const pelo = fibra[(x & 3) + 4 * (y & 3)]
    const valor = (trama + pelo) * (y < 272 ? 0.74 : 1)
    for (let k = 0; k < 3; k++) {
      const i = 3 * (512 * y + x) + k
      pixeles[i] = Math.max(0, Math.min(255, Math.round(pixeles[i] + valor)))
    }
  }
}
await sharp(pixeles, { raw: { width: 512, height: 512, channels: 3 } })
  .png().toFile(`${dir}/bordado.png`)
