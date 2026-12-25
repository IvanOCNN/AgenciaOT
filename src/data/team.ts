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
  /** Carrera y casa de estudios */
  education: string
  location?: string
  skills?: string[]
  modelPath: string
  /** Animaciones sueltas (FBX de Mixamo bajados "Without Skin"). */
  clipPaths?: string[]
  /** Los clips que son sólo de este cuerpo. Los v3 no tienen. */
  clips?: ClipsPropios
  /**
   * Textura de color, en KTX2 para que llegue comprimida a la placa. Sale del
   * WebP de al lado con `scripts/texturas-gente-ktx2.mjs`.
   */
  texturePath?: string
  /**
   * Mapa de normales, el que hornea `scripts/hornear-normales.py`.
   *
   * Devuelve el relieve que la malla perdió al decimarse. Es opcional
   * porque los modelos v2 no lo tienen: se agregó con los v3.
   */
  normalPath?: string
  /** Mapa de rugosidad, el que entrega Rodin junto al albedo. */
  roughnessPath?: string
  /**
   * La versión PS1, rehecha a mano en Blender, la que se ve siempre; `?gente=v3` muestra la de antes.
   * Ver specs/personajes.md, "El estilo PS1".
   */
  ps1?: { modelPath: string; texturePath: string; altura?: number; clips?: ClipsPropios }
  /**
   * Cuánto mide parado y calzado, en metros; sin dato, `ALTURA`. Los v3 van
   * todos a 1,75; los de MPFB, a lo que mide cada uno más la suela.
   */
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
 * Las poses, las mismas para los cuatro: comparten los nombres de hueso de
 * Mixamo. El sufijo del archivo nombra el clip (ver `CLIP_ALIASES` en `clips.ts`).
 *
 * Las cuatro de los puestos las hace `scripts/poses-mpfb.py`, a mano y en bucle
 * cerrado; `durmiendo` es de Mixamo. Cada una se baja y se espera antes de
 * revelar: si un puesto pide otra, `lugares.test.ts` avisa. Las de Mixamo que
 * ya no están —teléfono, sentado, recostado— quedan en el historial de git.
 */
const POSES = [
  // En la isla, tecleando.
  '/models/poses/pose-tipeando.glb',
  '/models/poses/pose-durmiendo.glb',
  // En el sillón, mirando la tele con el mate.
  '/models/poses/pose-viendo.glb',
  // De pie en la espresso: la derecha en el portafiltro, la izquierda con la taza bajo el pico.
  '/models/poses/pose-cafe.glb',
  // En la PC gamer: la derecha en el mouse, la izquierda en WASD.
  '/models/poses/pose-jugando.glb',
]

/** Los cuatro con sus cuerpos de antes; el sitio usa `team`. */
export const equipo: TeamMember[] = [
  {
    id: 'ivan',
    name: 'Ivan',
    fullName: 'Ivan O. Connor',
    subtitle: t('Fundador', 'Founder', 'Fundador'),
    role: t('Full-Stack Developer', 'Full-Stack Developer', 'Desenvolvedor full-stack'),
    bio: t(
      'Técnico recibido. Arma el producto de punta a punta, del schema de la base al último detalle de la interfaz.',
      'A qualified IT technician, he builds products end to end, from the database schema to the finest details of the interface.',
      'Formado em informática, desenvolve o produto de ponta a ponta, do esquema do banco de dados aos últimos detalhes da interface.',
    ),
    education: t('Técnico en Informática — UNNE (recibido)', 'IT Technician — UNNE (graduated)', 'Técnico em Informática — UNNE (concluído)'),
    location: 'Corrientes, Argentina',
    skills: ['Java 21', 'Spring Boot', 'React', 'TypeScript', 'PostgreSQL', 'Three.js'],
    // v3: Meshy desde una foto + auto-rig de Mixamo, 31.073 triángulos.
    // Ver specs/personajes.md, "Los v3 salen de Meshy".
    modelPath: '/models/ivan-v3/ivan-idle.glb',
    clipPaths: POSES,
    texturePath: '/models/ivan-v3/ivan-textura.ktx2',
    // MPFB, como Fabricio: de la suela a la punta del pelo, 1,77 de cuerpo y 1,7 cm de suela.
    ps1: {
      modelPath: '/models/ivan-ps1/ivan-idle.glb',
      texturePath: '/models/ivan-ps1/ivan-textura.ktx2',
      altura: 1.801,
      // El de la isla en el reparto fijo: tipea contra el escritorio de 74 cm.
      clips: { trabajar: '/models/poses/ivan/pose-trabajar.glb' },
    },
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
    role: t('Full-Stack Developer', 'Full-Stack Developer', 'Desenvolvedor full-stack'),
    bio: t(
      'Backend y datos como base, full-stack en la práctica. Se ocupa de que lo que sale a producción se mantenga en pie.',
      'With a background in back-end development and data, he works across the stack and keeps systems running reliably in production.',
      'Com experiência em back-end e dados, trabalha em todas as camadas do sistema e cuida da estabilidade das aplicações em produção.',
    ),
    education: t(
      'Tecnicatura en Programación — UTN FRRE (en curso)',
      'Programming degree — UTN FRRE (in progress)',
      'Curso superior de Programação — UTN FRRE (em andamento)',
    ),
    location: 'Chaco, Argentina',
    skills: ['Java 21', 'Spring Boot', 'Node.js', 'PostgreSQL', 'Docker', 'React'],
    // Modelo nuevo: Rodin con Keep Quads + Mixamo Standard Skeleton (65).
    // 63.014 triangulos contra los 250.000 del anterior.
    modelPath: '/models/fabricio-v2/fabricio-idle.glb',
    clipPaths: POSES,
    texturePath: '/models/fabricio-v2/fabricio-textura.ktx2',
    // De la suela a la punta del pelo, como sale de Blender: 1,75 de cuerpo, 1,7 cm de
    // suela y el pelo. Así el sitio no lo escala y las poses le quedan a medida.
    ps1: {
      modelPath: '/models/fabricio-ps1/fabricio-idle.glb',
      texturePath: '/models/fabricio-ps1/fabricio-textura.ktx2',
      altura: 1.799,
      // En el sillón se ceba un mate: trae el mate, el termo y el chorro. En la cocina se hace
      // un cortado, rodea la isla y lo toma sentado: trae el portafiltro, el pocillo y la lechera.
      clips: { viendo: '/models/poses/fabricio/pose-viendo.glb', cafe: '/models/poses/fabricio/pose-cafe.glb' },
    },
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
    role: t('Full-Stack · DevOps', 'Full-Stack · DevOps', 'Full-stack · DevOps'),
    bio: t(
      'Cuarto año de Ingeniería en Sistemas. Su terreno es la infraestructura: CI/CD, contenedores y deploys que no se caen.',
      'A fourth-year systems engineering student, he specializes in infrastructure, from CI/CD and containers to reliable deployments.',
      'Está no quarto ano de Engenharia de Sistemas. Sua especialidade é infraestrutura, com foco em CI/CD, contêineres e implantações confiáveis.',
    ),
    education: t(
      'Ingeniería en Sistemas de Información — UTN FRRE (4.º año)',
      'Information Systems Engineering — UTN FRRE (4th year)',
      'Engenharia de Sistemas de Informação — UTN FRRE (4º ano)',
    ),
    location: 'Chaco, Argentina',
    skills: ['Docker', 'CI/CD', 'Railway', 'Cloudflare', 'PostgreSQL', 'TypeScript'],
    // v3: Meshy desde una foto + auto-rig de Mixamo, 31.019 triángulos.
    // Ver specs/personajes.md, "Los v3 salen de Meshy".
    modelPath: '/models/joaquin-v3/joaquin-idle.glb',
    clipPaths: POSES,
    texturePath: '/models/joaquin-v3/joaquin-textura.ktx2',
    // MPFB, como Fabricio: de la suela a la punta del pelo, 1,80 de cuerpo y 1,5 cm de ojota.
    ps1: {
      modelPath: '/models/joaquin-ps1/joaquin-idle.glb',
      texturePath: '/models/joaquin-ps1/joaquin-textura.ktx2',
      altura: 1.837,
      // El del sillón en el reparto fijo: ceba y toma mate, como Fabricio.
      clips: { viendo: '/models/poses/joaquin/pose-viendo.glb' },
    },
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
    role: t('Full-Stack Developer', 'Full-Stack Developer', 'Desenvolvedor full-stack'),
    bio: t(
      'Suma en todo el recorrido del producto, de la API a la pantalla, mientras termina la tecnicatura.',
      'While finishing his programming degree, he works on every part of the product, from the API to the user interface.',
      'Enquanto conclui o curso de Programação, trabalha em todas as etapas do produto, da API à interface.',
    ),
    education: t(
      'Tecnicatura en Programación — UTN FRRE (en curso)',
      'Programming degree — UTN FRRE (in progress)',
      'Curso superior de Programação — UTN FRRE (em andamento)',
    ),
    location: 'Chaco, Argentina',
    skills: ['React', 'TypeScript', 'Node.js', 'Java', 'PostgreSQL', 'Tailwind'],
    // v3: Meshy desde una foto + auto-rig de Mixamo, 30.998 triángulos.
    // Ver specs/personajes.md, "Los v3 salen de Meshy".
    modelPath: '/models/nilo-v3/nilo-idle.glb',
    clipPaths: POSES,
    texturePath: '/models/nilo-v3/nilo-textura.ktx2',
    // MPFB, como Fabricio: de la suela a la punta del pelo, 1,73 de cuerpo y 1,7 cm de suela.
    ps1: {
      modelPath: '/models/nilo-ps1/nilo-idle.glb',
      texturePath: '/models/nilo-ps1/nilo-textura.ktx2',
      altura: 1.768,
      // El de la PC gamer en el reparto fijo: la mano en el mouse, que viaja con el clip.
      clips: { jugando: '/models/poses/nilo/pose-jugando.glb' },
    },
    photo: '/team/nilo.webp',
    socials: {
      github: 'https://github.com/DaniloAgustinBenitez',
      linkedin: 'https://www.linkedin.com/in/danilo-agustin-benitez-50a1742a7/',
    },
    accentColor: '#A855F7',
  },
]

/** Quien tiene versión PS1 pasa a usarla; los demás quedan como están. */
function aPs1(m: TeamMember): TeamMember {
  if (!m.ps1) return m
  // Sin normal ni rugosidad: el PS1 lleva el volumen pintado.
  return { ...m, ...m.ps1, normalPath: undefined, roughnessPath: undefined }
}

/** El equipo según `?gente=`: los cuerpos PS1 donde los haya; con `v3`, los de antes. */
export function conGente(lista: TeamMember[], gente: string | null): TeamMember[] {
  return gente === 'v3' ? lista : lista.map(aPs1)
}

/** Cada cuerpo que el sitio puede mostrar, con las versiones PS1 aparte: para los tests. */
export function todasLasVersiones(lista: TeamMember[] = equipo): TeamMember[] {
  return [...lista, ...lista.filter((m) => m.ps1).map(aPs1)]
}

const gente = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('gente')

export const team = conGente(equipo, gente)
