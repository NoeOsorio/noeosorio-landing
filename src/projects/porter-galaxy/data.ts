import { wallet } from '../../home/data/wallet'
import type { Lang } from '../types'

// Shared facts (price, note, button, link, platforms) come from the wallet, the one source for every project card.
const card = wallet.projects.find((p) => p.id === 'porter-galaxy')!
const pitch = card.pitch

export const REPO = pitch.cta![1]

// Pod and node names stay as they are in Kubernetes; only the labels are translated.
export const POD = 'payments-api-7f9c4', NODE = 'worker-3'
// Where the galaxy sits on the stage, as fractions of the stage. The scene and the still (no WebGL) both read these so they never disagree.
// Desktop: x is the view offset (negative moves the galaxy right), y likewise (negative moves it down). Phone and tablet: `up` moves it up.
export const POSE = {
  desktop: { hx: -0.2, mx: 0.12, hy: -0.05, cy: -0.21 },
  portrait: { h: -0.09, m: 0.08, c: -0.08 },
  // Camera angle (radians) in the traffic moment and in the failing moment: payments turns toward the card.
  orbit: { desktop: [-1.0, -1.0], portrait: [-0.95, -0.95] } as { desktop: [number, number]; portrait: [number, number] },
  endZoom: 0.03,
}

export interface CardCopy {
  live: { eyebrow: string; title: string; route: string }
  fail: { eyebrow: string; running: string; title: string; pod: string; restarts: string; node: string; restartsUnit: string }
}

export interface GalaxyCopy {
  head: string
  price: string
  note: string
  plat: string
  cta: string
  card: CardCopy
  metaTitle: string
  metaDescription: string
}

export const COPY: Record<Lang, GalaxyCopy> = {
  es: {
    head: 'Mira tu clúster de Kubernetes como una galaxia viva.',
    price: 'Código abierto', note: 'Gratis',
    plat: 'Para cualquier clúster de Kubernetes, en el navegador.',
    cta: 'Ver código',
    card: {
      live: { eyebrow: 'TRÁFICO EN VIVO', title: 'Sigue una petición hasta los Pods que la responden.', route: 'Internet → Balanceador → Ingress → payments-api' },
      fail: { eyebrow: 'CRASHLOOPBACKOFF', running: 'RUNNING', title: 'Ve un Pod que falla en cuanto se rompe.', pod: 'Pod', restarts: 'Reinicios', node: 'Nodo', restartsUnit: 'reinicios' },
    },
    metaTitle: 'Porter Galaxy: tu clúster de Kubernetes como una galaxia | Noé Osorio',
    metaDescription: 'Dibuja todo el clúster de Kubernetes en 3D y se actualiza en vivo. Dos vistas de un mismo grafo: cómo llega el tráfico y dónde corre cada Pod. Gratis, de código abierto.',
  },
  en: {
    head: pitch.head,
    price: pitch.price, note: pitch.note,
    plat: 'For any Kubernetes cluster, in the browser.',
    cta: pitch.cta![0],
    card: {
      live: { eyebrow: 'LIVE TRAFFIC', title: 'Follow a request to the Pods that answer it.', route: 'Internet → Load balancer → Ingress → payments-api' },
      fail: { eyebrow: 'CRASHLOOPBACKOFF', running: 'RUNNING', title: 'Spot a failing Pod the moment it breaks.', pod: 'Pod', restarts: 'Restarts', node: 'Node', restartsUnit: 'restarts' },
    },
    metaTitle: 'Porter Galaxy: your Kubernetes cluster as a living galaxy | Noé Osorio',
    metaDescription: `${card.text} ${pitch.price}, ${pitch.note.toLowerCase()}.`,
  },
}
