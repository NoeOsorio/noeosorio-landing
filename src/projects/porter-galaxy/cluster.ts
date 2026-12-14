// The simulated cluster the galaxy draws. Fixed and deterministic (seeded), the same layout as the approved Paper frames.
// It is a plain demo: plausible namespaces, no claim about any real system. No three here, so it can be read without the scene.

export type Vec3 = [number, number, number]
export type Kind = 'internet' | 'lb' | 'ingress' | 'service' | 'workload' | 'pod'

export interface ClusterNode { id: number; kind: Kind; ns: number; pos: Vec3; size: number }
export interface ClusterLine { from: number; to: number; color: string; active: boolean }

// The app's own palette. `body` is the disc, `halo` the darker tone of its glow.
export const PALETTE: Record<Kind | 'failing' | 'pending', { body: string; halo: string }> = {
  internet: { body: '#00d4ff', halo: '#0088dd' },
  lb: { body: '#f472b6', halo: '#ec4899' },
  ingress: { body: '#a78bfa', halo: '#7c3aed' },
  service: { body: '#38bdf8', halo: '#0284c7' },
  workload: { body: '#fb923c', halo: '#ea580c' },
  pod: { body: '#5bffb0', halo: '#00cc66' },
  failing: { body: '#ff4d4d', halo: '#ff2020' },
  pending: { body: '#fde68a', halo: '#f59e0b' },
}

export const NS_NAMES = ['shop', 'auth', 'search', 'data', 'payments', 'media', 'monitoring', 'mail'] as const
export const R = 300
const PAYMENTS = NS_NAMES.indexOf('payments')

let seed = 7
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296

export const nodes: ClusterNode[] = []
export const lines: ClusterLine[] = []
const add = (kind: Kind, ns: number, size: number, pos: Vec3) => (nodes.push({ id: nodes.length, kind, ns, pos, size }), nodes.length - 1)
const link = (from: number, to: number, color: string, active: boolean) => lines.push({ from, to, color, active })

export const internet = add('internet', -1, 13, [0, 150, -R - 40])
export const lb = add('lb', -1, 11, [0, 70, -R - 10])
export const ingress = add('ingress', -1, 14, [0, 34, -R * 0.92])
link(internet, lb, PALETTE.internet.body, true)
link(lb, ingress, PALETTE.lb.body, true)

// Per namespace: three services along the ring, each with a workload (Deployment) and its pods. The pods sit on a short arc beyond the
// Deployment, away from the ring centre, with a clear gap between them (about one pod diameter), so a close-up can count them.
const serviceOf = new Map<number, number>() // workload id to service id
const podsOf = new Map<number, number[]>() // workload id to pod ids
const payments: { service: number; workload: number }[] = []
const POD_SIZE = 3.2, ARC_R = 32, ARC_STEP = 0.52
NS_NAMES.forEach((_, k) => {
  const a0 = (k / NS_NAMES.length) * Math.PI * 2 - Math.PI / 2 + 0.18
  const nw = 3
  rnd() // keeps the sequence of the earlier layouts
  for (let w = 0; w < nw; w++) {
    const a = a0 + (w - (nw - 1) / 2) * 0.24
    const ux = Math.cos(a), uz = Math.sin(a) // outward, along the ring's radius
    const svc = add('service', k, 6, [ux * R * 0.9, 14, uz * R * 0.9])
    link(ingress, svc, PALETTE.lb.body, rnd() > 0.85)
    const wl = add('workload', k, 7.5, [ux * R, 8, uz * R])
    link(svc, wl, PALETTE.service.body, true)
    serviceOf.set(wl, svc)
    const np = k === PAYMENTS && w === 0 ? 5 : 3 + Math.floor(rnd() * 3)
    const mine: number[] = []
    for (let p = 0; p < np; p++) {
      const th = (p - (np - 1) / 2) * ARC_STEP // angle on the arc, 0 = straight out from the Deployment
      const out = R + Math.cos(th) * ARC_R, side = Math.sin(th) * ARC_R // outward and along the ring
      const id = add('pod', k, POD_SIZE, [ux * out - uz * side, 5 + (rnd() - 0.5) * 3, uz * out + ux * side])
      link(wl, id, PALETTE.pod.body, true)
      mine.push(id)
    }
    podsOf.set(wl, mine)
    if (k === PAYMENTS) payments.push({ service: svc, workload: wl })
  }
})

const lineIndex = new Map<string, number>()
lines.forEach((l, i) => lineIndex.set(l.from + '-' + l.to, i))
const L = (a: number, b: number) => lineIndex.get(a + '-' + b)!

// The path that lights up: Internet, load balancer, Ingress, the first payments service, its workload, its pods. Ordered line indexes.
export const litService = payments[0].service
export const litWorkload = payments[0].workload
export const litPath: number[] = [
  L(internet, lb), L(lb, ingress), L(ingress, litService), L(litService, litWorkload),
  ...podsOf.get(litWorkload)!.map((p) => L(litWorkload, p)),
]
// The Pod that fails: the middle one of the lit payments Deployment, so its siblings and its owner are the ones the first moments show.
export const failingPod = podsOf.get(litWorkload)![2]

// Where each name sits: a point just outside the ring, in the direction of the group's pods.
export const anchors = {
  internet: nodes[internet].pos,
  ingress: nodes[ingress].pos,
  ns: NS_NAMES.map((name, k): { name: string; pos: Vec3 } => {
    let x = 0, z = 0
    nodes.forEach((n) => { if (n.kind === 'pod' && n.ns === k) { x += n.pos[0]; z += n.pos[2] } })
    const m = Math.hypot(x, z)
    // SHOP sits right behind Ingress, so its name goes outward and up, clear of the lines that fan out from there.
    if (name === 'shop') return { name, pos: [(x / m) * R * 1.3, 75, (z / m) * R * 1.3] }
    return { name, pos: [(x / m) * R * 1.22, 0, (z / m) * R * 1.22] }
  }),
}

// What each tie line ends on: the payments-api service (the end of the route on the traffic card) and the failing Pod.
export const targets: { traffic: Vec3; failing: Vec3 } = {
  traffic: nodes[litService].pos,
  failing: nodes[failingPod].pos,
}
