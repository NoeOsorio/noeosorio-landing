import type { ProjectPage } from '../types'
import { COPY } from './data'
import { mountGalaxy } from './galaxy.mount'

// Porter Galaxy: the galaxy of a simulated cluster, drawn live in WebGL, with a short scroll story over it.
const page: ProjectPage = {
  id: 'porter-galaxy',
  tone: 'dark',
  ownSky: true,
  ogImage: '/og/porter-galaxy.png',
  meta: {
    es: { title: COPY.es.metaTitle, description: COPY.es.metaDescription },
    en: { title: COPY.en.metaTitle, description: COPY.en.metaDescription },
  },
  mount: mountGalaxy,
}

export default page
