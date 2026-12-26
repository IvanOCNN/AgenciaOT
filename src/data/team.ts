import { t } from '../idioma'

import type { CharacterAction } from '../scene/CharacterModel'

/**
 * Los clips hechos a medida de un cuerpo, por acción de puesto: los escribe
 * `scripts/secuencias-mpfb.py`. Quien tiene uno no usa la pose compartida de
 * esa acción, ni su ajuste, ni lo que ella lleva en la mano: el clip trae sus
 * cosas (`cosasDeClip.ts`). Ver specs/personajes.md.
 */
export type ClipsPropios = Partial<Record<CharacterAction, string>>

export interface TeamMember {
  id: string
  name: string
  /** Nombre completo, para el panel de detalle */
  fullName: string
  subtitle: string
  role: string
  bio: string
  /** En qué se especializa. Lo que estudia cada uno no va: pedido de Iván, 2026-12-26. */
  specialties: string[]
  location?: string
  skills?: string[]
  modelPath: string
  /** Las poses compartidas. */
  clipPaths?: string[]
  /** Los clips que son sólo de este cuerpo. */
  clips?: ClipsPropios
  /**
   * Textura de color, en KTX2 para que llegue comprimida a la placa. Sale del
   * WebP de al lado con `scripts/texturas-gente-ktx2.mjs`.
   */
  texturePath?: string
  /**
   * Mapa de normales, el que hornea `scripts/hornear-normales.py`.
   *
   * Devuelve el relieve que la malla perdió al decimarse. Hoy no lo usa
   * nadie: los PS1 llevan el volumen pintado.
   */
  normalPath?: string
  /** Mapa de rugosidad, el que entrega Rodin junto al albedo. */
  roughnessPath?: string
  /** Cuánto mide parado y calzado, en metros: lo suyo más la suela. Sin dato, `ALTURA`. */
  altura?: number
  /** true mientras el modelo 3D propio siga en producción */
  modelPending?: boolean
  /** Foto real, para el panel de detalle */
  photo: string
  socials: {
    email?: string
    github?: string
    linkedin?: string
    twitter?: string
  }
  accentColor?: string
}

/** La altura de quien no dice la suya. */
export const ALTURA = 1.75

/**
 * Las poses, las mismas para los cuatro: comparten los nombres de hueso. El
 * sufijo del archivo nombra el clip (ver `CLIP_ALIASES` en `clips.ts`).
 *
 * Las hace `scripts/poses-mpfb.py`, a mano y en bucle cerrado. Cada una se
 * baja y se espera antes de revelar: si un puesto pide otra,
 * `lugares.test.ts` avisa.
 */
const POSES = [
  // En la isla, tecleando.
  '/models/poses/pose-tipeando.glb',
  // En el sillón, mirando la tele con el mate.
  '/models/poses/pose-viendo.glb',
  // De pie en la espresso: la derecha en el portafiltro, la izquierda con la taza bajo el pico.
  '/models/poses/pose-cafe.glb',
  // En la PC gamer: la derecha en el mouse, la izquierda en WASD.
  '/models/poses/pose-jugando.glb',
]

/** Los cuatro, PS1 hechos a mano en Blender. Ver specs/personajes.md, "El estilo PS1". */
export const team: TeamMember[] = [
  {
    id: 'ivan',
    name: 'Ivan',
    fullName: 'Ivan O. Connor',
    subtitle: t('Fundador', 'Founder', 'Fundador'),
    role: t('Desarrollador full-stack · Producto', 'Full-stack developer · Product', 'Desenvolvedor full-stack · Produto'),
    bio: t(
      'Arma el producto de punta a punta, del esquema de la base de datos al último detalle de la interfaz.',
      'Builds products end to end, from the database schema to the finest details of the interface.',
      'Desenvolve o produto de ponta a ponta, do esquema do banco de dados aos últimos detalhes da interface.',
    ),
    specialties: [t('Producto de punta a punta', 'End-to-end product', 'Produto de ponta a ponta'), 'Interfaces', t('Modelado de datos', 'Data modeling', 'Modelagem de dados')],
    location: 'Corrientes, Argentina',
    skills: ['Java 21', 'Spring Boot', 'React', 'TypeScript', 'PostgreSQL', 'Three.js'],
    // MPFB, como Fabricio: de la suela a la punta del pelo, 1,77 de cuerpo y 1,7 cm de suela.
    modelPath: '/models/ivan-ps1/ivan-idle.glb',
    texturePath: '/models/ivan-ps1/ivan-textura.ktx2',
    clipPaths: POSES,
    altura: 1.801,
    // El de la isla en el reparto fijo: tipea contra el escritorio de 74 cm.
    clips: { trabajar: '/models/poses/ivan/pose-trabajar.glb' },
    photo: '/team/ivan.webp',
    socials: {
      github: 'https://github.com/IvanOCNN',
    },
    accentColor: '#38BDF8',
  },
  {
    id: 'fabricio',
    name: 'Fabricio',
    fullName: 'Fabricio Thompson',
    subtitle: t('Fundador', 'Founder', 'Fundador'),
    role: t('Desarrollador full-stack · Backend y datos', 'Full-stack developer · Back end and data', 'Desenvolvedor full-stack · Back-end e dados'),
    bio: t(
      'Trabaja en todas las capas del sistema, con el backend y los datos como base. Se ocupa de que lo que sale a producción se mantenga en pie.',
      'Works across the stack, with back-end development and data at the core, and keeps systems running reliably in production.',
      'Trabalha em todas as camadas do sistema, com back-end e dados como base, e cuida da estabilidade das aplicações em produção.',
    ),
    specialties: [t('Backend', 'Back end', 'Back-end'), t('Bases de datos', 'Databases', 'Bancos de dados'), t('Estabilidad en producción', 'Production reliability', 'Estabilidade em produção')],
    location: 'Chaco, Argentina',
    skills: ['Java 21', 'Spring Boot', 'Node.js', 'PostgreSQL', 'Docker', 'React'],
    // De la suela a la punta del pelo, como sale de Blender: 1,75 de cuerpo, 1,7 cm de
    // suela y el pelo. Así el sitio no lo escala y las poses le quedan a medida.
    modelPath: '/models/fabricio-ps1/fabricio-idle.glb',
    texturePath: '/models/fabricio-ps1/fabricio-textura.ktx2',
    clipPaths: POSES,
    altura: 1.799,
    // En el sillón se ceba un mate: trae el mate, el termo y el chorro. En la cocina se hace
    // un cortado, rodea la isla y lo toma sentado: trae el portafiltro, el pocillo y la lechera.
    clips: { viendo: '/models/poses/fabricio/pose-viendo.glb', cafe: '/models/poses/fabricio/pose-cafe.glb' },
    photo: '/team/fabricio.webp',
    socials: {
      github: 'https://github.com/fabrithompson',
      linkedin: 'https://www.linkedin.com/in/fabriciothompson/',
    },
    accentColor: '#10B981',
  },
  {
    id: 'joaquin',
    name: 'Joaquín',
    fullName: 'Joaquín Brocal',
    subtitle: t('Co-fundador', 'Co-founder', 'Cofundador'),
    role: t('Desarrollador full-stack · DevOps', 'Full-stack developer · DevOps', 'Desenvolvedor full-stack · DevOps'),
    bio: t(
      'Se ocupa de la infraestructura: que cada versión se pruebe, se publique y quede funcionando sin cortes.',
      'Runs the infrastructure, making sure every release is tested, shipped and kept up and running.',
      'Cuida da infraestrutura: que cada versão seja testada, publicada e continue funcionando sem interrupções.',
    ),
    specialties: [t('Infraestructura', 'Infrastructure', 'Infraestrutura'), 'CI/CD', t('Contenedores y deploys', 'Containers and deployments', 'Contêineres e implantações')],
    location: 'Chaco, Argentina',
    skills: ['Docker', 'CI/CD', 'Railway', 'Cloudflare', 'PostgreSQL', 'TypeScript'],
    // MPFB, como Fabricio: de la suela a la punta del pelo, 1,80 de cuerpo y 1,5 cm de ojota.
    modelPath: '/models/joaquin-ps1/joaquin-idle.glb',
    texturePath: '/models/joaquin-ps1/joaquin-textura.ktx2',
    clipPaths: POSES,
    altura: 1.837,
    // El del sillón en el reparto fijo: ceba y toma mate, como Fabricio.
    clips: { viendo: '/models/poses/joaquin/pose-viendo.glb' },
    photo: '/team/joaquin.webp',
    socials: {
      github: 'https://github.com/JoaBrocal',
      linkedin: 'https://www.linkedin.com/in/brocal-joaqu%C3%ADn-45193041a/',
    },
    accentColor: '#F59E0B',
  },
  {
    id: 'nilo',
    name: 'Danilo',
    fullName: 'Danilo Agustín Benitez',
    subtitle: t('Co-fundador', 'Co-founder', 'Cofundador'),
    role: t('Desarrollador full-stack · Frontend y APIs', 'Full-stack developer · Front end and APIs', 'Desenvolvedor full-stack · Front-end e APIs'),
    bio: t(
      'Trabaja en todo el recorrido del producto, de la API a la pantalla que usa el cliente.',
      'Works on every part of the product, from the API to the screen the customer uses.',
      'Trabalha em todas as etapas do produto, da API à tela que o cliente usa.',
    ),
    specialties: [t('Frontend', 'Front end', 'Front-end'), 'APIs', t('Integración', 'Integration', 'Integração')],
    location: 'Chaco, Argentina',
    skills: ['React', 'TypeScript', 'Node.js', 'Java', 'PostgreSQL', 'Tailwind'],
    // MPFB, como Fabricio: de la suela a la punta del pelo, 1,73 de cuerpo y 1,7 cm de suela.
    modelPath: '/models/nilo-ps1/nilo-idle.glb',
    texturePath: '/models/nilo-ps1/nilo-textura.ktx2',
    clipPaths: POSES,
    altura: 1.768,
    // El de la PC gamer en el reparto fijo: la mano en el mouse, que viaja con el clip.
    clips: { jugando: '/models/poses/nilo/pose-jugando.glb' },
    photo: '/team/nilo.webp',
    socials: {
      github: 'https://github.com/DaniloAgustinBenitez',
      linkedin: 'https://www.linkedin.com/in/danilo-agustin-benitez-50a1742a7/',
    },
    accentColor: '#A855F7',
  },
]
