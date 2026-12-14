import type { Mount } from '../../home/useMount'
import type { ProjectData } from '../types'
import { takeFlight, playFlight, cancelFlight } from '../cardFlight'
import { COPY, REPO, POD, NODE, POSE } from './data'
import type { Vec3 } from './cluster'
import type { GalaxyScene } from './scene'
import './galaxy.css'

// The story of Porter Galaxy: four scenes, one screen each (native scroll snap), a sticky stage, and the galaxy of a simulated cluster
// drawn live in WebGL on the stage. Arriving at a scene plays its transition by time (one rAF tween of the story value, stopped at the end).
// Layout is read on load and on resize; the frame only writes transform, opacity and visibility. The words and names render at once;
// the scene (and three with it) loads after, from a lazy import.

const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const S = (p: number, a: number, b: number) => cl((p - a) / (b - a))

function bez(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const X = (t: number) => ((ax * t + bx) * t + cx) * t, Y = (t: number) => ((ay * t + by) * t + cy) * t, dX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 6; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= (X(t) - x) / d }
    if (t < 0 || t > 1) { let lo = 0, hi = 1; t = x; for (let i = 0; i < 24; i++) { if (X(t) < x) lo = t; else hi = t; t = (lo + hi) / 2 } }
    return Y(t)
  }
}
const EO = bez(0.23, 1, 0.32, 1), EIO = bez(0.77, 0, 0.175, 1)

// Where the story's beats sit on the track (0..1). The hero rests first, then each moment dwells, then the closing.
const B = {
  hero: .08, namesOut: [.06, .12] as const,
  traffic: { lit: [.10, .18] as const, card: [.12, .17] as const, litOut: [.36, .40] as const, cardOut: [.37, .39] as const },
  fail: { fail: [.38, .44] as const, card: [.39, .44] as const, recover: [.62, .66] as const, cardOut: [.76, .78] as const, off: [.78, .82] as const },
  end: [.87, .94] as const, namesEnd: .76,
}
// Phone layout is the same query the stylesheet uses, so the scene and the CSS never disagree.
const POR_Q = '(max-width: 760px), (max-aspect-ratio: 1/1), (max-width: 1100px)'
// Stands in for the canvas when WebGL is not there: the hero, drawn by scripts/porter-still.mjs.
const STILL_D = '/projects/porter-galaxy/still-d.webp', STILL_M = '/projects/porter-galaxy/still-m.webp'

function rng(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 } }

const SCENES = 4
// Where the story rests in each scene: hero, traffic, failing (red), closing. The failing scene then recovers by itself to FAIL_OK.
const REST = [0, .25, .52, 1] as const
const FAIL_OK = .70
const TWEEN_MS = 900, HOLD_MS = 1800

interface NameBox { el: HTMLElement; a: Vec3; kind: 'hub' | 'ns'; id: string; w: number; h: number }

export const mountGalaxy: Mount<ProjectData> = (root, { lang, first }, { reduce }) => {
  const ac = new AbortController()
  const { signal } = ac
  const C = COPY[lang]
  let disposed = false

  // ---------- Writes that skip what did not change ----------
  const last = new WeakMap<Element, Record<string, string>>()
  function put(e: HTMLElement | SVGElement, key: 'transform' | 'opacity' | 'visibility' | 'strokeDashoffset', v: string) {
    let m = last.get(e)
    if (!m) { m = {}; last.set(e, m) }
    if (m[key] === v) return
    m[key] = v
    e.style[key] = v
  }
  function putAttr(e: Element, name: string, v: string) {
    let m = last.get(e)
    if (!m) { m = {}; last.set(e, m) }
    if (m['@' + name] === v) return
    m['@' + name] = v
    e.setAttribute(name, v)
  }

  const icon = {
    k8s: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 3.5v6.3M12 14.2v6.3M3.9 8l5.7 2.7M14.4 13.3l5.7 2.7M4.4 17l5.5-3.2M14.1 10.2l5.5-3.2"/>',
    web: '<circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.8" ry="8.5"/><path d="M3.5 12h17"/>',
  }

  root.innerHTML = `<div class="lvh" aria-hidden="true"></div><div class="track"><div class="stage">
  <div class="world"><canvas class="stars" aria-hidden="true"></canvas></div>
  <canvas class="gl" aria-hidden="true"></canvas>
  <div class="names" aria-hidden="true"></div>
  <svg class="ties" aria-hidden="true"><defs>
    <linearGradient id="pg-tie-live" class="grad live" gradientUnits="userSpaceOnUse"><stop offset="0" stop-opacity="0"/><stop offset=".2" stop-opacity="1"/><stop offset="1" stop-opacity=".9"/></linearGradient>
    <linearGradient id="pg-tie-fail" class="grad fail" gradientUnits="userSpaceOnUse"><stop offset="0" stop-opacity="0"/><stop offset=".2" stop-opacity="1"/><stop offset="1" stop-opacity=".9"/></linearGradient></defs>
    <path class="tie live" pathLength="1"/><circle class="ring live" r="3.5"/><path class="tie fail" pathLength="1"/><circle class="ring fail" r="3.5"/></svg>
  <div class="card live"><p class="eb"><i></i><span>${C.card.live.eyebrow}</span></p><h2>${C.card.live.title}</h2><p class="route">${C.card.live.route}</p></div>
  <div class="card fail"><p class="eb"><i></i><span class="ebt">${C.card.fail.eyebrow}</span></p><h2>${C.card.fail.title}</h2>
    <dl class="rows"><div><dt>${C.card.fail.pod}</dt><dd>${POD}</dd></div><div><dt>${C.card.fail.restarts}</dt><dd class="rs">7</dd></div><div><dt>${C.card.fail.node}</dt><dd>${NODE}</dd></div></dl>
    <p class="mini"><span>${POD}</span><span><b class="rs">7</b> ${C.card.fail.restartsUnit}</span></p></div>
  <div class="intro"><p class="nm">Porter Galaxy</p><h1>${C.head}</h1><p class="meta"><span>${C.price}, ${C.note.toLowerCase()}</span><span class="pl"><svg viewBox="0 0 24 24" aria-hidden="true">${icon.k8s}</svg>Kubernetes</span><span class="pl"><svg viewBox="0 0 24 24" aria-hidden="true">${icon.web}</svg>Web</span></p><a class="gbtn" href="${REPO}" target="_blank" rel="noopener">${C.cta}</a></div>
  <div class="end"><h2>${C.price}</h2><p>${C.plat}</p><a class="gbtn" href="${REPO}" target="_blank" rel="noopener">${C.cta}</a></div>
</div>${'<div class="snap" aria-hidden="true"></div>'.repeat(SCENES)}</div>`
  const q = <E extends Element>(s: string) => root.querySelector(s) as E
  const el = {
    track: q<HTMLElement>('.track'), world: q<HTMLElement>('.world'), snaps: [...root.querySelectorAll<HTMLElement>('.snap')], stage: q<HTMLElement>('.stage'), stars: q<HTMLCanvasElement>('.stars'), gl: q<HTMLCanvasElement>('.gl'),
    names: q<HTMLElement>('.names'), intro: q<HTMLElement>('.intro'), end: q<HTMLElement>('.end'),
    live: q<HTMLElement>('.card.live'), fail: q<HTMLElement>('.card.fail'), tieL: q<SVGPathElement>('.tie.live'), tieF: q<SVGPathElement>('.tie.fail'), ringL: q<SVGCircleElement>('.ring.live'), ringF: q<SVGCircleElement>('.ring.fail'),
    gradL: q<SVGLinearGradientElement>('.grad.live'), gradF: q<SVGLinearGradientElement>('.grad.fail'),
    ebt: q<HTMLElement>('.ebt'), rs: [...root.querySelectorAll<HTMLElement>('.card.fail .rs')],
  }
  // Built once the scene is ready: a name is only useful where the camera can place it.
  let names: NameBox[] = []
  // The names of what each card points at (payments-api, the failing Pod), shown with their card.
  let tags: { el: HTMLElement; w: number; h: number; key: 'traffic' | 'failing' }[] = []
  function buildNames(anchors: GalaxyScene['anchors']) {
    el.names.innerHTML = `<span class="hub">Internet</span><span class="hub">Ingress</span>${anchors.ns.map((n) => `<span class="ns">${n.name}</span>`).join('')}<span class="tag">payments-api</span><span class="tag">${POD}</span>`
    const tg = [...el.names.querySelectorAll<HTMLElement>('.tag')]
    tags = [{ el: tg[0], w: 0, h: 0, key: 'traffic' }, { el: tg[1], w: 0, h: 0, key: 'failing' }]
    const g = scene!.groups
    groupIdx = anchors.ns.map((_, k) => g.flatMap((v, i) => (v === k ? [i] : [])))
    names = [
      ...[...el.names.querySelectorAll<HTMLElement>('.hub')].map((e, i): NameBox => ({ el: e, a: i === 0 ? anchors.internet : anchors.ingress, kind: 'hub', id: i === 0 ? 'internet' : 'ingress', w: 0, h: 0 })),
      ...[...el.names.querySelectorAll<HTMLElement>('.ns')].map((e, i): NameBox => ({ el: e, a: anchors.ns[i].pos, kind: 'ns', id: anchors.ns[i].name, w: 0, h: 0 })),
    ]
  }

  let scene: GalaxyScene | null = null
  let create: typeof import('./scene').createScene | null = null
  let still: HTMLImageElement | null = null // the no-WebGL fallback: a picture of the hero, under the same cards
  let raf = 0, sizeRaf = 0, idleT = 0, smallT = 0, holdT = 0, holdOn = false
  // The scene we are in, the story value now, where it is heading, and the tween between (all by time, never by scroll distance).
  let idx = -1, ps = 0, goal = 0
  let tw: { from: number; to: number; t0: number } | null = null
  let vw = innerWidth, vh = innerHeight, top = 0, step = 1, por = false
  interface Box { l: number; t: number; w: number; h: number }
  const box: { live: Box; fail: Box } = { live: { l: 0, t: 0, w: 0, h: 0 }, fail: { l: 0, t: 0, w: 0, h: 0 } }
  let running = false
  const probe = q<HTMLElement>('.lvh') // as tall as the largest the viewport gets (Safari's toolbar away), so the track never changes with the toolbar

  function stars() {
    const c = el.stars, d = Math.min(devicePixelRatio || 1, 2)
    c.width = Math.round(vw * d); c.height = Math.round(vh * d)
    const g = c.getContext('2d')!, r = rng(29)
    g.scale(d, d)
    const n = Math.round(vw * vh * .00035)
    for (let i = 0; i < n; i++) {
      const x = r() * vw, y = r() * vh, a = .15 + r() * .5, big = r() > .92
      g.fillStyle = r() > .5 ? `rgba(190,212,255,${a})` : `rgba(255,244,225,${a})`
      g.beginPath(); g.arc(x, y, big ? 1.3 : .6, 0, 7); g.fill()
    }
  }

  // ---------- Layout: every layout read happens here ----------
  function layout() {
    vw = innerWidth; vh = innerHeight
    por = matchMedia(POR_Q).matches
    const lv = Math.max(vh, probe.offsetHeight || vh)
    el.stage.style.height = vh + 'px'
    el.track.style.height = (lv * SCENES) + 'px'
    el.snaps.forEach((e, i) => { e.style.top = (i * lv) + 'px'; e.style.height = lv + 'px' })
    top = el.track.getBoundingClientRect().top + scrollY
    step = lv
    names.forEach((n) => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight })
    tags.forEach((t) => { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight })
    // Cards: right of the galaxy on desktop, under it on the phone. Their boxes are read here, never in the frame.
    ;(['live', 'fail'] as const).forEach((k) => {
      const c = el[k]
      c.style.left = ''; c.style.top = ''
      const w = c.offsetWidth, h = c.offsetHeight
      if (por) box[k] = { l: 16, t: vh - 24 - h, w, h }
      else {
        const l = Math.min(Math.round(vw * .677), vw - w - 48), t = Math.round(vh * .52 - h / 2)
        c.style.left = l + 'px'; c.style.top = t + 'px'
        box[k] = { l, t, w, h }
      }
    })
    if (still) { const s = por ? STILL_M : STILL_D; if (!still.src.endsWith(s)) still.src = s }
    scene?.resize(vw, vh, por)
  }

  // ---------- The frame ----------
  // A cluster point as CSS pixels, and the length of a 3D radius there, so labels and lines can stay clear of a Pod.
  const radiusPx = (tg: Vec3, r3: number) => { const a = scene!.project(tg), b = scene!.project([tg[0] + r3, tg[1], tg[2]]); return Math.hypot(b.x - a.x, b.y - a.y) }
  // The failing Pod's disc, in cluster units: it grows while it fails, as the scene draws it.
  const podRadius = (fail: number, rec: number) => 5.04 * (1 + 3.6 * fail - 1.8 * fail * rec)
  const SERVICE_R = 7.2 // the payments-api service disc, in cluster units

  // What the frame decided, kept so the idle orbit can move the names and lines on its own frames without a scroll.
  const st = { p: 0, in1: 0, in2: 0, d1: 0, d2: 0, pr: podRadius(0, 0) }

  // ---------- Names and lines, kept clear of nodes, lines and each other ----------
  interface Rect { x0: number; y0: number; x1: number; y1: number }
  const ptsPx: { x: number; y: number }[] = []
  function projectAll() {
    const pts = scene!.pts
    for (let i = 0; i < pts.length; i++) { const q = scene!.project(pts[i]); (ptsPx[i] ||= { x: 0, y: 0 }).x = q.x; ptsPx[i].y = q.y }
  }
  let groupIdx: number[][] = []
  const inRect = (x: number, y: number, r: Rect) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1
  const rectsHit = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0

  function placeNames(p: number, segs: number[][]) {
    if (!scene) return
    const out = S(p, B.namesOut[0], B.namesOut[1])
    const taken: Rect[] = []
    const hubs = names.filter((n) => n.kind === 'hub').map((n) => ({ n, pt: scene!.project(n.a) }))
    // No name may sit on the Internet to Ingress line, nor (while the traffic card shows) on the lit line down to payments-api.
    const obst: number[][] = [...segs]
    if (hubs.length === 2) obst.push([hubs[0].pt.x, hubs[0].pt.y, hubs[1].pt.x, hubs[1].pt.y])
    const idxNear = (pt: { x: number; y: number }) => { const r: number[] = []; ptsPx.forEach((q, i) => { if (Math.hypot(q.x - pt.x, q.y - pt.y) < 90) r.push(i) }); return r }
    const tagPts = tags.map((t) => ({ t, pt: scene!.project(t.key === 'traffic' ? scene!.targets.traffic : scene!.targets.failing), a: t.key === 'traffic' ? st.in1 : st.in2 }))
    const trafficPt = tagPts[0] ? tagPts[0].pt : null
    if (trafficPt && hubs.length === 2 && st.in1 > 0) obst.push([hubs[1].pt.x, hubs[1].pt.y, trafficPt.x, trafficPt.y])
    // The ring each tie ends on, and the node inside it, are not for names to sit on.
    segs.forEach((sg) => { if (sg.length > 6) taken.push({ x0: sg[4] - sg[6] - 12, y0: sg[5] - sg[6] - 12, x1: sg[4] + sg[6] + 12, y1: sg[5] + sg[6] + 12 }) })
    const rc = scene.project([0, 0, 0])
    // Cluster centres, once: the fan of lines out of Ingress runs to them, so no hub name sits in the fan.
    const cen = groupIdx.map((idx) => { let x = 0, y = 0; idx.forEach((i) => { x += ptsPx[i].x; y += ptsPx[i].y }); return { x: x / (idx.length || 1), y: y / (idx.length || 1) } })
    if (hubs.length === 2) cen.forEach((cn) => obst.push([hubs[1].pt.x, hubs[1].pt.y, cn.x, cn.y]))
    const free = (r: Rect, e = 6) => !(r.x0 < e || r.x1 > vw - e || r.y0 < 70 || r.y1 > vh - e) && !taken.some((t) => rectsHit(r, t)) && !ptsPx.some((q) => inRect(q.x, q.y, r)) &&
      !obst.some((sg) => { const l = Math.hypot(sg[2] - sg[0], sg[3] - sg[1]), c = Math.max(2, Math.ceil(l / 6)); for (let t = 0; t <= c; t++) { if (inRect(sg[0] + (sg[2] - sg[0]) * t / c, sg[1] + (sg[3] - sg[1]) * t / c, r)) return true } return false })
    // Beside its node: Internet to its right; Ingress above and to its left, out of the fan below it. Other sides when the ring is turned.
    hubs.forEach(({ n, pt }) => {
      const ing = n.id === 'ingress'
      const c = ing ? [[-n.w - 8, -n.h - 10], [10, -n.h - 12], [-n.w - 18, -n.h / 2 - 6], [-n.w / 2, -n.h - 22]] : [[16, -n.h / 2], [-n.w - 16, -n.h / 2], [-n.w / 2, -n.h - 14], [16, -n.h / 2 + 10]]
      let at = c[0]
      // The fan is for the other names to avoid, not Ingress's own: test it without the lines from its own node.
      for (const o of c) { if (free({ x0: pt.x + o[0] - 3, y0: pt.y + o[1] - 3, x1: pt.x + o[0] + n.w + 3, y1: pt.y + o[1] + n.h + 3 })) { at = o; break } }
      const x = cl(pt.x + at[0], 6, vw - n.w - 6), y = pt.y + at[1]
      put(n.el, 'transform', `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`)
      put(n.el, 'opacity', '1')
      put(n.el, 'visibility', pt.visible ? 'visible' : 'hidden')
      taken.push({ x0: x - 3, y0: y - 3, x1: x + n.w + 3, y1: y + n.h + 3 })
    })
    // Names for what a card points at: up and to the right of the node with a 16px gap, or the free side nearest to that.
    tagPts.forEach(({ t, pt, a }) => {
      // The lines that run into the target from Ingress, from the group's own nodes nearby, are not for a name to sit on either.
      const fan: number[][] = []
      if (hubs.length === 2) idxNear(pt).forEach((i) => fan.push([hubs[1].pt.x, hubs[1].pt.y, ptsPx[i].x, ptsPx[i].y]))
      obst.push(...fan)
      const g = (t.key === 'failing' ? radiusPx(scene!.targets.failing, st.pr) : radiusPx(scene!.targets.traffic, SERVICE_R)) + 16
      const o = [[g, -t.h - g * .45], [-t.w - g, -t.h - g * .45], [g, g * .35], [-t.w - g, g * .35], [g, -t.h / 2], [-t.w - g, -t.h / 2], [-t.w / 2, -t.h - g], [-t.w / 2, g]]
      // Each side is tried as it falls, then shifted in from the screen edge, so a name is never cut.
      const fit = (d: number[]) => [cl(pt.x + d[0], 16, vw - t.w - 16) - pt.x, d[1]]
      o.push(...o.map(fit))
      let at = fit([-t.w - 12, g * .4]) // nowhere clear: under and left of the node, off the line that leaves it, on the dark halo
      for (const d of o) { if (free({ x0: pt.x + d[0] - 3, y0: pt.y + d[1] - 3, x1: pt.x + d[0] + t.w + 3, y1: pt.y + d[1] + t.h + 3 }, 16)) { at = d; break } }
      obst.length -= fan.length
      put(t.el, 'transform', `translate3d(${(pt.x + at[0]).toFixed(1)}px,${(pt.y + at[1]).toFixed(1)}px,0)`)
      put(t.el, 'opacity', a.toFixed(3))
      put(t.el, 'visibility', pt.visible && a > 0 && !por ? 'visible' : 'hidden')
      if (a > 0 && !por) taken.push({ x0: pt.x + at[0] - 12, y0: pt.y + at[1] - 12, x1: pt.x + at[0] + t.w + 12, y1: pt.y + at[1] + t.h + 12 })
    })
    names.forEach((n) => {
      if (n.kind !== 'ns') return
      const keep = n.id === 'payments'
      put(n.el, 'opacity', (keep ? 1 : 1 - out).toFixed(3))
      if (!keep && por) { put(n.el, 'visibility', 'hidden'); return }
      if (!keep && out >= 1) { put(n.el, 'visibility', 'hidden'); return }
      const idx = groupIdx[names.indexOf(n) - 2] // the two hubs come first
      if (!idx || !idx.length) return
      // Outside its own cluster: out along the ring's outward direction, past the outermost node and 14px more. If something is there
      // (a node, a line, another name, the edge of the screen), turn it a little around the cluster until nothing is.
      let cx = 0, cy = 0
      idx.forEach((i) => { cx += ptsPx[i].x; cy += ptsPx[i].y })
      cx /= idx.length; cy /= idx.length
      const th0 = Math.atan2(cy - rc.y, cx - rc.x)
      let best: Rect | null = null, fallback: Rect | null = null
      for (let k = 0; k < 14 && !best; k++) {
        const d = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.28
        const ux = Math.cos(th0 + d), uy = Math.sin(th0 + d)
        let m = 0
        idx.forEach((i) => { m = Math.max(m, (ptsPx[i].x - cx) * ux + (ptsPx[i].y - cy) * uy) })
        const sup = Math.abs(ux) * n.w / 2 + Math.abs(uy) * n.h / 2
        const ex = cx + ux * (m + 14 + sup), ey = cy + uy * (m + 14 + sup)
        const pd = keep ? 12 : 3 // PAYMENTS stays 12px off the red Pod and its line
        const r: Rect = { x0: ex - n.w / 2 - pd, y0: ey - n.h / 2 - pd, x1: ex + n.w / 2 + pd, y1: ey + n.h / 2 + pd }
        if (!fallback) fallback = r
        if (!free(r)) continue
        best = r
      }
      // Nowhere clear next to a Pod and its line: left of the line, just below the Pod, 12px off both.
      const tg = [...segs].reverse().find((sg) => sg.length > 6)
      if (!best && keep && tg) {
        const w = n.w + 24, h = n.h + 24, x1 = tg[4] - 12, y0 = tg[5] + tg[6] + 6
        fallback = { x0: x1 - w, y0, x1, y1: y0 + h }
      }
      let r = best || fallback!
      if (!best) { const w = r.x1 - r.x0, dx = cl(r.x0, 6, vw - w - 6) - r.x0; r = { x0: r.x0 + dx, x1: r.x1 + dx, y0: r.y0, y1: r.y1 } }
      taken.push(r)
      put(n.el, 'transform', `translate3d(${((r.x0 + r.x1 - n.w) / 2).toFixed(1)}px,${((r.y0 + r.y1 - n.h) / 2).toFixed(1)}px,0)`)
      put(n.el, 'visibility', 'visible')
    })
  }

  // A tie line from a card to its target: one straight line that fades in from the card, ends on a small ring just outside the target.
  // Desktop: out of the card's left edge, from whichever of three heights keeps clear of the most nodes (it keeps its choice unless another is
  // clearly better, so it does not jump). Phone: straight down from the card's top. With reduced motion it only fades.
  const startIdx = new Map<SVGPathElement, number>()
  const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1
    const t = cl(((px - ax) * dx + (py - ay) * dy) / l2)
    return Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
  }
  function tie(path: SVGPathElement, ring: SVGCircleElement, grad: SVGLinearGradientElement, b: Box, tg: Vec3, draw: number, alpha: number, r3: number): number[] {
    const pt = scene!.project(tg), nr = radiusPx(tg, r3)
    let sx: number, sy: number
    // Start points to choose from: along the card's left edge on desktop, along its top edge (leaning away from the Pods) on the phone.
    const cands: number[][] = por
      ? [0, -40, -80, -120, 40, 80, 120].map((d) => [cl(pt.x + d, b.l + 24, b.l + b.w - 24), b.t])
      : [.12, .3, .5, .7, .88].map((f) => [b.l, b.t + b.h * f])
    const score = cands.map(([cx, cy]) => {
      let m = 1e9
      for (let i = 0; i < ptsPx.length; i++) {
        const q = ptsPx[i]
        if (Math.hypot(q.x - pt.x, q.y - pt.y) < nr + 36) continue
        m = Math.min(m, segDist(q.x, q.y, cx, cy, pt.x, pt.y))
      }
      return m
    })
    let cur = startIdx.get(path) ?? (por ? 0 : 2)
    const best = score.indexOf(Math.max(...score))
    if (score[best] > score[cur] + 8) cur = best
    startIdx.set(path, cur)
    sx = cands[cur][0]; sy = cands[cur][1]
    const dx = pt.x - sx, dy = pt.y - sy, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len
    const ec = nr + 6.5 // the ring's centre, off the target's edge
    const rx = pt.x - ux * ec, ry = pt.y - uy * ec, lx = rx - ux * 3.5, ly = ry - uy * 3.5
    const ll = Math.max(1, len - ec - 3.5)
    putAttr(path, 'd', `M${sx.toFixed(1)} ${sy.toFixed(1)}L${lx.toFixed(1)} ${ly.toFixed(1)}`)
    // The gradient runs along the line: clear at the card, full 32px in, a touch softer at the target.
    putAttr(grad, 'x1', sx.toFixed(1)); putAttr(grad, 'y1', sy.toFixed(1)); putAttr(grad, 'x2', lx.toFixed(1)); putAttr(grad, 'y2', ly.toFixed(1))
    putAttr(grad.children[1], 'offset', Math.min(.5, 32 / ll).toFixed(3))
    putAttr(ring, 'cx', rx.toFixed(1)); putAttr(ring, 'cy', ry.toFixed(1))
    // It draws in with its card, and leaves by fading with the card: it never retracts.
    put(path, 'opacity', alpha.toFixed(3))
    put(path, 'strokeDashoffset', reduce ? '0' : (1 - draw).toFixed(3))
    put(ring, 'opacity', (reduce ? alpha : alpha * S(draw, .7, 1)).toFixed(3))
    return [sx, sy, lx, ly, pt.x, pt.y, nr]
  }

  // Names and lines, from what the last frame decided and the camera as it is now.
  function overlay() {
    if (!scene || disposed) return
    const { p, in1, in2, pr, d1, d2 } = st
    projectAll()
    const segs: number[][] = []
    if (in1 > 0) segs.push(tie(el.tieL, el.ringL, el.gradL, box.live, scene.targets.traffic, d1, in1, SERVICE_R)); else { put(el.tieL, 'opacity', '0'); put(el.ringL, 'opacity', '0'); startIdx.delete(el.tieL) }
    if (in2 > 0) segs.push(tie(el.tieF, el.ringF, el.gradF, box.fail, scene.targets.failing, d2, in2, pr)); else { put(el.tieF, 'opacity', '0'); put(el.ringF, 'opacity', '0'); startIdx.delete(el.tieF) }
    placeNames(p, segs)
  }

  // The still follows the same camera story as the scene (mirrors scene.ts, same POSE), with a transform only.
  function stillPose(p: number) {
    const e1 = reduce ? (p >= .12 ? 1 : 0) : EIO(S(p, .08, .16)), e2 = reduce ? (p >= .82 ? 1 : 0) : EIO(S(p, .78, .86))
    let tx = 0, ty = 0
    if (por) { const P = POSE.portrait, mm = P.m + cl((vw / vh - 0.5) * 0.32, 0, 0.1); ty = -vh * ((P.h * (1 - e1) + mm * e1) * (1 - e2) + P.c * e2 - P.h) }
    else { const P = POSE.desktop; tx = -vw * ((P.hx + (P.mx - P.hx) * e1) * (1 - e2) - P.hx); ty = -vh * ((P.hy * (1 - e2) + P.cy * e2) - P.hy) }
    return `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${(1 / (1 + POSE.endZoom * e2)).toFixed(4)})`
  }

  function frame(p: number) {
    const io = S(p, .004, .04)
    put(el.intro, 'opacity', (1 - io).toFixed(3)); put(el.intro, 'visibility', io >= 1 ? 'hidden' : 'visible')
    el.names.classList.toggle('on', !!scene && p < B.namesEnd)
    const eo = EO(S(p, B.end[0], B.end[1]))
    put(el.end, 'opacity', eo.toFixed(3)); put(el.end, 'visibility', eo > 0 ? 'visible' : 'hidden')
    put(el.end, 'transform', `translate3d(-50%,${reduce ? '0' : ((1 - eo) * 12).toFixed(1)}px,0)`)
    // The moments: the path lights up, then one Pod fails (the rest step back) and recovers. The Pod turns red before its card is readable.
    const T = B.traffic, F = B.fail
    const lit = EO(S(p, ...T.lit)) * (1 - S(p, ...T.litOut))
    const rec = S(p, ...F.recover), fail = S(p, ...F.fail) * (1 - S(p, ...F.off))
    // Cards come in with their moment (ease-out, from a small rise) and leave over a shorter stretch. With reduced motion: opacity only.
    const in1 = EO(S(p, ...T.card)) * (1 - S(p, ...T.cardOut))
    const in2 = EO(S(p, ...F.card)) * (1 - S(p, ...F.cardOut))
    const d1 = EO(S(p, ...T.card)), d2 = EO(S(p, ...F.card))
    const rise = (v: number) => `translate3d(0,${reduce ? '0' : ((1 - v) * 12).toFixed(1)}px,0)`
    put(el.live, 'opacity', in1.toFixed(3)); put(el.live, 'visibility', in1 > 0 ? 'visible' : 'hidden'); put(el.live, 'transform', rise(in1))
    put(el.fail, 'opacity', in2.toFixed(3)); put(el.fail, 'visibility', in2 > 0 ? 'visible' : 'hidden'); put(el.fail, 'transform', rise(in2))
    // The failing card flips to Running when the Pod recovers.
    const run = rec > .5
    if (run !== running) {
      running = run
      ;[el.fail, el.tieF, el.ringF, el.gradF].forEach((e) => e.classList.toggle('ok', run))
      el.ebt.textContent = run ? C.card.fail.running : C.card.fail.eyebrow
      el.rs.forEach((n) => { n.textContent = run ? '8' : '7' })
    }
    if (still) put(still, 'transform', stillPose(p))
    if (!scene) { put(el.tieL, 'opacity', '0'); put(el.tieF, 'opacity', '0'); put(el.ringL, 'opacity', '0'); put(el.ringF, 'opacity', '0'); return }
    scene.setMoment({ lit, fail, recover: rec, dim: S(p, ...F.fail) * (1 - rec) })
    scene.setProgress(p)
    st.p = p; st.in1 = in1; st.in2 = in2; st.d1 = d1; st.d2 = d2; st.pr = podRadius(fail, rec)
    overlay()
    // With no loop running (reduced motion) a changed frame has to be drawn by hand.
    if (reduce) scene.renderOnce()
  }

  // ---------- Scenes: scroll only picks the scene; the story between scenes plays by time ----------
  // After 2 s with no motion the scene's loop drops to 30 frames a second.
  function wake() {
    if (!scene || reduce) return
    scene.setIdle(false)
    clearTimeout(idleT)
    idleT = window.setTimeout(() => scene?.setIdle(true), 2000)
  }
  function endTween() { tw = null; root.classList.remove('moving') }
  function tick(now: number) {
    raf = 0
    if (!tw || disposed) return
    const k = cl((now - tw.t0) / TWEEN_MS)
    ps = tw.from + (tw.to - tw.from) * EIO(k)
    frame(ps)
    if (k >= 1) { ps = tw.to; endTween(); afterArrive(); return }
    raf = requestAnimationFrame(tick)
  }
  // Heads for p (from wherever the story is now, so a new target mid-tween never jumps). instant or reduced motion: it just lands.
  function moveTo(to: number, instant: boolean) {
    goal = to
    cancelAnimationFrame(raf); raf = 0
    if (instant || reduce || Math.abs(to - ps) < 1e-4) { endTween(); ps = to; frame(ps); afterArrive(); return }
    wake()
    root.classList.add('moving')
    tw = { from: ps, to, t0: performance.now() }
    raf = requestAnimationFrame(tick)
  }
  // The failing scene: once it has arrived the Pod stays red a moment, then recovers by itself. Leaving the scene cancels the wait.
  function afterArrive() {
    if (idx !== 2 || goal !== REST[2]) return
    if (holdOn) return // already waiting for this arrival: resize jitter must not postpone the recovery
    holdOn = true
    holdT = window.setTimeout(() => { holdOn = false; if (!disposed && idx === 2) moveTo(FAIL_OK, false) }, HOLD_MS)
  }
  function goScene(i: number, instant: boolean) {
    idx = i
    clearTimeout(holdT); holdOn = false
    moveTo(REST[i], instant)
  }
  // The scroll listener reads no layout: top and step come from layout(). It only turns the scroll position into a scene number.
  const sceneAt = () => cl(Math.round((scrollY - top) / step), 0, SCENES - 1)
  function onScroll() {
    if (disposed) return
    wake()
    const i = sceneAt()
    if (i !== idx) goScene(i, false)
    snap()
  }
  // Snapping holds only through the four scenes. Going down past the closing scene it lets go, so the footer (taller than a phone's
  // screen) scrolls freely; going back up it returns as soon as the story is on screen again, so the closing scene is never skipped.
  let lastY = scrollY
  function snap() {
    const y = scrollY, end = top + (SCENES - 1) * step
    const on = y <= end + 2 || (y < lastY && y < top + SCENES * step)
    if (y > end + 2 && y > lastY) document.documentElement.classList.remove('pg-snap')
    else if (on) document.documentElement.classList.add('pg-snap')
    lastY = y
  }
  addEventListener('scroll', onScroll, { passive: true, signal })

  // Resize and rotation. A new width or a big height change rebuilds everything at once; the small height changes of a phone's toolbar
  // re-measure after a short pause, so the stage follows the visible height without redrawing on every frame of the toolbar's move.
  let sizeW = innerWidth, sizeH = innerHeight
  // The scene stays, and its story lands on its resting point with no tween (a recovered failing scene stays recovered).
  const refit = (withStars: boolean) => { if (withStars && !scene) stars(); layout(); moveTo(goal, true) }
  addEventListener('resize', () => {
    if (sizeRaf) return
    sizeRaf = requestAnimationFrame(() => {
      sizeRaf = 0
      const w = innerWidth, h = innerHeight
      if (w === sizeW && h === sizeH) return
      const big = w !== sizeW || Math.abs(h - sizeH) >= 140
      sizeW = w; sizeH = h
      clearTimeout(smallT)
      // Small change (a toolbar): re-measure only. A tween in flight keeps going (its own frames redraw), an idle story is redrawn in place.
      if (big) refit(true); else smallT = window.setTimeout(() => { layout(); if (!tw) frame(ps) }, 140)
    })
  }, { signal })

  // ---------- The scene: loaded after the words, run only while the stage is on screen and the tab is visible ----------
  let inView = true, lostCtx = false, rebuilds = 0, listening = false
  function gate() {
    if (!scene) return
    if (inView && !document.hidden) scene.start(); else scene.stop()
  }
  // No WebGL, or the scene could not load: a still of the hero stands in, with the same cards over it.
  function showStill() {
    if (still || disposed) return
    try { scene?.dispose() } catch { /* the context is already gone */ }
    scene = null
    names = []; tags = []; el.names.replaceChildren(); el.names.classList.remove('on')
    el.gl.style.display = 'none'
    el.world.style.display = ''
    stars()
    const img = new Image()
    img.className = 'still'; img.alt = ''; img.decoding = 'async'; img.setAttribute('aria-hidden', 'true')
    still = img
    img.src = por ? STILL_M : STILL_D
    el.stage.insertBefore(img, el.gl)
    frame(ps)
  }
  // Makes the scene on the current canvas and wires it to the page. False when WebGL is not there.
  function boot(): boolean {
    if (!create) return false
    try {
      por = matchMedia(POR_Q).matches
      scene = create(el.gl, { portrait: por, reduce, pose: POSE })
    } catch {
      scene = null
      return false
    }
    el.gl.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lostCtx = true; showStill() }, { signal })
    el.gl.addEventListener('webglcontextrestored', () => rebuild(), { signal })
    buildNames(scene.anchors)
    scene.onFrame(overlay)
    el.world.style.display = 'none' // the canvas draws the sky and the stars itself
    layout()
    frame(ps)
    scene.renderOnce()
    wake()
    gate()
    return true
  }
  // After a lost context comes back (or the tab returns to a lost one): a new canvas, a new scene, and the still goes away.
  function rebuild() {
    if (disposed || !create || rebuilds >= 3) return
    rebuilds++
    try { scene?.dispose() } catch { /* already gone */ }
    scene = null
    const nc = document.createElement('canvas')
    nc.className = 'gl'; nc.setAttribute('aria-hidden', 'true')
    el.gl.replaceWith(nc); el.gl = nc
    still?.remove(); still = null
    lostCtx = false
    if (!boot()) showStill()
  }
  stars(); layout()
  goScene(sceneAt(), true) // a reload mid-page starts in the scene it is on, with no tween
  document.fonts.ready.then(() => { if (!disposed) { layout(); onScroll(); frame(ps) } })

  import('./scene').then(({ createScene }) => {
    if (disposed) return
    create = createScene
    if (!boot()) { showStill(); return }
    const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; gate() }, { threshold: 0 })
    io.observe(el.stage)
    signal.addEventListener('abort', () => io.disconnect())
    if (!listening) {
      listening = true
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { gate(); return }
        if (lostCtx || scene?.lost()) rebuild(); else gate()
      }, { signal })
    }
  }).catch(() => showStill())

  // ---------- Entrance ----------
  const flight = first && !reduce ? takeFlight('porter-galaxy') : null
  if (reduce && first) { const f = takeFlight('porter-galaxy'); if (f) cancelFlight(f) }
  if (flight) {
    // The card's night grows into this page and the stage appears over it.
    el.stage.style.opacity = '0'
    playFlight(flight, { sheetClass: 'gx-mat', stage: el.stage, signal })
  } else if (first && !reduce) {
    el.stage.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'ease' })
    el.intro.animate([{ translate: '0 12px' }, { translate: '0 0' }], { duration: 640, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
  }

  // Last, so nothing above can throw after this and leave mandatory snapping on the whole site.
  snap()

  return () => {
    disposed = true
    ac.abort()
    cancelAnimationFrame(raf); cancelAnimationFrame(sizeRaf)
    clearTimeout(idleT); clearTimeout(smallT); clearTimeout(holdT); holdOn = false
    document.documentElement.classList.remove('pg-snap')
    root.getAnimations({ subtree: true }).forEach((a) => a.cancel())
    try { scene?.dispose() } catch { /* already gone */ }
    scene = null
    root.classList.remove('moving')
    root.replaceChildren()
  }
}
