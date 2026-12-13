import { wallet } from '../../home/data/wallet'
import type { Lang } from '../types'

// Shared facts (price, note, button, link, platforms) come from the wallet, the one source for every project card.
const card = wallet.projects.find((p) => p.id === 'porter-galaxy')!
const pitch = card.pitch

export const REPO = pitch.cta![1]

export interface GalaxyCopy {
  head: string
  price: string
  note: string
  plat: string
  cta: string
  metaTitle: string
  metaDescription: string
}

export const COPY: Record<Lang, GalaxyCopy> = {
  es: {
    head: 'Mira tu clúster de Kubernetes como una galaxia viva.',
    price: 'Código abierto', note: 'Gratis',
    plat: 'Para cualquier clúster de Kubernetes, en el navegador.',
    cta: 'Ver código',
    metaTitle: 'Porter Galaxy: tu clúster de Kubernetes como una galaxia | Noé Osorio',
    metaDescription: 'Dibuja todo el clúster de Kubernetes en 3D y se actualiza en vivo. Dos vistas de un mismo grafo: cómo llega el tráfico y dónde corre cada Pod. Gratis, de código abierto.',
  },
  en: {
    head: pitch.head,
    price: pitch.price, note: pitch.note,
    plat: 'For any Kubernetes cluster, in the browser.',
    cta: pitch.cta![0],
    metaTitle: 'Porter Galaxy: your Kubernetes cluster as a living galaxy | Noé Osorio',
    metaDescription: `${card.text} ${pitch.price}, ${pitch.note.toLowerCase()}.`,
  },
}
