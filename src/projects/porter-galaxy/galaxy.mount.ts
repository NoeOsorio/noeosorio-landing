import type { Mount } from '../../home/useMount'
import type { ProjectData } from '../types'
import { takeFlight, playFlight, cancelFlight } from '../cardFlight'
import { COPY, REPO, POD, NODE } from './data'
import type { Vec3 } from './cluster'
import type { GalaxyScene } from './scene'
import './galaxy.css'

// The scroll story of Porter Galaxy: a tall track, a sticky stage, and the galaxy of a simulated cluster drawn live in WebGL on the stage.
// One rAF drives one damped scroll value and stops when it settles. Layout is read on load and on resize; the frame loop only writes
// transform, opacity and visibility. The words and names render at once; the scene (and three with it) loads after, from a lazy import.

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
  hero: .12, namesOut: [.1, .16] as const,
  traffic: { lit: [.16, .24] as const, card: [.18, .235] as const, litOut: [.42, .47] as const, cardOut: [.43, .45] as const },
  fail: { fail: [.46, .52] as const, card: [.47, .525] as const, recover: [.70, .74] as const, cardOut: [.82, .84] as const, off: [.84, .88] as const },
  end: [.88, .95] as const, namesEnd: .84,
}
// Phone layout is the same query the stylesheet uses, so the scene and the CSS never disagree.
const POR_Q = '(max-width: 760px), (max-aspect-ratio: 1/1), (max-width: 1100px)'
// Stands in for the canvas when WebGL is not there: the hero, drawn by scripts/porter-still.mjs.
const STILL_D = '/projects/porter-galaxy/still-d.webp', STILL_M = '/projects/porter-galaxy/still-m.webp'

function rng(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 } }

const TRACK_SCREENS = 6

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

  root.innerHTML = `<div class="track"><div class="stage">
  <div class="world"><canvas class="stars" aria-hidden="true"></canvas></div>
  <canvas class="gl" aria-hidden="true"></canvas>
  <div class="names" aria-hidden="true"></div>
  <svg class="ties" aria-hidden="true"><path class="tie live" pathLength="1"/><path class="tie fail" pathLength="1"/></svg>
  <div class="card live"><p class="eb"><i></i><span>${C.card.live.eyebrow}</span></p><h2>${C.card.live.title}</h2><p class="route">${C.card.live.route}</p></div>
  <div class="card fail"><p class="eb"><i></i><span class="ebt">${C.card.fail.eyebrow}</span></p><h2>${C.card.fail.title}</h2>
    <dl class="rows"><div><dt>${C.card.fail.pod}</dt><dd>${POD}</dd></div><div><dt>${C.card.fail.restarts}</dt><dd class="rs">7</dd></div><div><dt>${C.card.fail.node}</dt><dd>${NODE}</dd></div></dl>
    <p class="mini"><span>${POD}</span><span><b class="rs">7</b> ${C.card.fail.restartsUnit}</span></p></div>
  <div class="intro"><p class="nm">Porter Galaxy</p><h1>${C.head}</h1><p class="meta"><span>${C.price}, ${C.note.toLowerCase()}</span><span class="pl"><svg viewBox="0 0 24 24" aria-hidden="true">${icon.k8s}</svg>Kubernetes</span><span class="pl"><svg viewBox="0 0 24 24" aria-hidden="true">${icon.web}</svg>Web</span></p><a class="gbtn" href="${REPO}" target="_blank" rel="noopener">${C.cta}</a></div>
  <div class="end"><h2>${C.price}</h2><p>${C.plat}</p><a class="gbtn" href="${REPO}" target="_blank" rel="noopener">${C.cta}</a></div>
</div></div>`
  const q = <E extends Element>(s: string) => root.querySelector(s) as E
  const el = {
    track: q<HTMLElement>('.track'), stage: q<HTMLElement>('.stage'), stars: q<HTMLCanvasElement>('.stars'), gl: q<HTMLCanvasElement>('.gl'),
    names: q<HTMLElement>('.names'), intro: q<HTMLElement>('.intro'), end: q<HTMLElement>('.end'),
    live: q<HTMLElement>('.card.live'), fail: q<HTMLElement>('.card.fail'), tieL: q<SVGPathElement>('.tie.live'), tieF: q<SVGPathElement>('.tie.fail'),
    ebt: q<HTMLElement>('.ebt'), rs: [...root.querySelectorAll<HTMLElement>('.card.fail .rs')],
  }
  // Built once the scene is ready: a name is only useful where the camera can place it.
  let names: NameBox[] = []
  function buildNames(anchors: GalaxyScene['anchors']) {
    el.names.innerHTML = `<span class="hub">Internet</span><span class="hub">Ingress</span>${anchors.ns.map((n) => `<span class="ns">${n.name}</span>`).join('')}`
    names = [
      ...[...el.names.querySelectorAll<HTMLElement>('.hub')].map((e, i): NameBox => ({ el: e, a: i === 0 ? anchors.internet : anchors.ingress, kind: 'hub', id: i === 0 ? 'internet' : 'ingress', w: 0, h: 0 })),
      ...[...el.names.querySelectorAll<HTMLElement>('.ns')].map((e, i): NameBox => ({ el: e, a: anchors.ns[i].pos, kind: 'ns', id: anchors.ns[i].name, w: 0, h: 0 })),
    ]
  }

  let scene: GalaxyScene | null = null
  let still: HTMLImageElement | null = null // the no-WebGL fallback: a picture of the hero, under the same cards
  let raf = 0, sizeRaf = 0, prev = 0
  let target = 0, ps = 0
  let vw = innerWidth, vh = innerHeight, top = 0, range = 1, por = false
  interface Box { l: number; t: number; w: number; h: number }
  const box: { live: Box; fail: Box } = { live: { l: 0, t: 0, w: 0, h: 0 }, fail: { l: 0, t: 0, w: 0, h: 0 } }
  let running = false

  function stars() {
    const c = el.stars
    c.width = vw; c.height = vh
    const g = c.getContext('2d')!, r = rng(29)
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
    el.stage.style.height = vh + 'px'
    el.track.style.height = (vh * TRACK_SCREENS) + 'px'
    top = el.track.getBoundingClientRect().top + scrollY
    range = Math.max(1, el.track.offsetHeight - vh)
    names.forEach((n) => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight })
    // Cards: right of the galaxy on desktop, under it on the phone. Their boxes are read here, never in the frame.
    ;(['live', 'fail'] as const).forEach((k) => {
      const c = el[k]
      c.style.left = ''; c.style.top = ''
      const w = c.offsetWidth, h = c.offsetHeight
      if (por) box[k] = { l: 16, t: vh - 24 - h, w, h }
      else {
        const l = Math.min(Math.round(vw * .677), vw - w - 24), t = Math.round(vh * .52 - h / 2)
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
  const podRadius = (fail: number, rec: number) => 4.2 * (1 + 2.6 * fail - 1.3 * fail * rec)

  function placeNames(p: number, lab: { t: number; edge: number }) {
    if (!scene) return
    const out = S(p, B.namesOut[0], B.namesOut[1])
    names.forEach((n) => {
      const pt = scene!.project(n.a)
      let x: number, y: number
      if (n.kind === 'hub') {
        // Beside the node: Internet to its right, Ingress to its left, clear of the lines that fan out below.
        const ing = n.id === 'ingress'
        x = ing ? pt.x - n.w - 16 : pt.x + 16; y = pt.y - n.h / 2 - (ing ? 12 : 0)
      } else {
        x = pt.x - n.w / 2; y = pt.y - n.h / 2
      }
      // After the hero only the names the moments talk about stay; on the phone that is also all the room there is.
      if (n.id === 'payments') {
        y += 16
        // While a card points into this group, the name steps aside to the left of the line or the Pod it points at.
        if (lab.t > 0) x += Math.min(0, lab.edge - n.w - x) * lab.t
      }
      const keep = n.kind === 'hub' || n.id === 'payments'
      put(n.el, 'transform', `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`)
      put(n.el, 'opacity', (keep ? 1 : 1 - out).toFixed(3))
      put(n.el, 'visibility', pt.visible && (keep || !por) ? 'visible' : 'hidden')
    })
  }

  // A tie line from a card to its target, ending at the target's edge. Desktop: out of the card's left edge, level, then a short
  // diagonal. Phone: up from the card's top. With reduced motion it only fades.
  function tie(path: SVGPathElement, b: Box, tg: Vec3, draw: number, r3: number) {
    const pt = scene!.project(tg), r = (r3 ? radiusPx(tg, r3) : 0) + 3
    let sx: number, sy: number, mx = 0, my = 0
    if (por) { sx = cl(pt.x, b.l + 24, b.l + b.w - 24); sy = b.t; mx = sx; my = sy }
    else { sy = b.t + b.h / 2; mx = Math.min(b.l - 24, pt.x + 90); my = sy; sx = b.l }
    const dx = pt.x - mx, dy = pt.y - my, len = Math.hypot(dx, dy) || 1
    const ex = pt.x - (dx / len) * r, ey = pt.y - (dy / len) * r
    putAttr(path, 'd', por ? `M${sx.toFixed(1)} ${sy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}` : `M${sx} ${sy}H${mx.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`)
    put(path, 'opacity', reduce ? draw.toFixed(3) : draw > 0 ? '1' : '0')
    put(path, 'strokeDashoffset', reduce ? '0' : (1 - draw).toFixed(3))
  }

  // The still follows the same camera story as the scene (mirrors scene.ts), with a transform only.
  function stillPose(p: number) {
    const e1 = reduce ? (p >= .16 ? 1 : 0) : EIO(S(p, .12, .2)), e2 = reduce ? (p >= .88 ? 1 : 0) : EIO(S(p, .84, .92))
    const tx = por ? 0 : vw * (-(-.19 + .31 * e1) * (1 - e2) - .19), ty = por ? -vh * .15 * e1 * (1 - e2) : vh * .15 * e2
    return `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${(1 / (1 + .1 * e2)).toFixed(4)})`
  }

  function frame(p: number) {
    const io = S(p, .004, .04)
    put(el.intro, 'opacity', (1 - io).toFixed(3)); put(el.intro, 'visibility', io >= 1 ? 'hidden' : 'visible')
    el.names.classList.toggle('on', !!scene && p < B.namesEnd)
    const eo = EO(S(p, B.end[0], B.end[1]))
    put(el.end, 'opacity', eo.toFixed(3)); put(el.end, 'visibility', eo > 0 ? 'visible' : 'hidden')
    put(el.end, 'transform', `translate3d(-50%,${reduce ? '0' : ((1 - eo) * 12).toFixed(1)}px,0)`)
    // The moments: the path lights up, then one Pod fails (the rest step back) and recovers.
    const T = B.traffic, F = B.fail
    const lit = EO(S(p, ...T.lit)) * (1 - S(p, ...T.litOut))
    const rec = S(p, ...F.recover), fail = S(p, ...F.fail) * (1 - S(p, ...F.off))
    // Cards come in with their moment (ease-out, from a small rise) and leave over a shorter stretch. With reduced motion: opacity only.
    const in1 = EO(S(p, ...T.card)) * (1 - S(p, ...T.cardOut))
    const in2 = EO(S(p, ...F.card)) * (1 - S(p, ...F.cardOut))
    const rise = (v: number) => `translate3d(0,${reduce ? '0' : ((1 - v) * 12).toFixed(1)}px,0)`
    put(el.live, 'opacity', in1.toFixed(3)); put(el.live, 'visibility', in1 > 0 ? 'visible' : 'hidden'); put(el.live, 'transform', rise(in1))
    put(el.fail, 'opacity', in2.toFixed(3)); put(el.fail, 'visibility', in2 > 0 ? 'visible' : 'hidden'); put(el.fail, 'transform', rise(in2))
    // The failing card flips to Running when the Pod recovers.
    const run = rec > .5
    if (run !== running) {
      running = run
      el.fail.classList.toggle('ok', run)
      el.tieF.classList.toggle('ok', run)
      el.ebt.textContent = run ? C.card.fail.running : C.card.fail.eyebrow
      el.rs.forEach((n) => { n.textContent = run ? '8' : '7' })
    }
    if (still) put(still, 'transform', stillPose(p))
    if (!scene) { put(el.tieL, 'opacity', '0'); put(el.tieF, 'opacity', '0'); return }
    scene.setMoment({ lit, fail, recover: rec, dim: S(p, ...F.fail) * (1 - rec) })
    scene.setProgress(p)
    const pr = podRadius(fail, rec)
    // The PAYMENTS name steps left of whatever the active card points at (the failing Pod, or on the phone the lit path).
    const lab = { t: 0, edge: 0 }
    if (por) {
      const onFail = in2 >= in1
      lab.t = Math.max(in1, in2)
      lab.edge = scene.project(onFail ? scene.targets.failing : scene.targets.traffic).x - 16 - (onFail ? radiusPx(scene.targets.failing, pr) : 0)
    } else {
      lab.t = in2
      lab.edge = scene.project(scene.targets.failing).x - radiusPx(scene.targets.failing, pr) - 12
    }
    placeNames(p, lab)
    if (in1 > 0) tie(el.tieL, box.live, scene.targets.traffic, in1, 0); else put(el.tieL, 'opacity', '0')
    if (in2 > 0) tie(el.tieF, box.fail, scene.targets.failing, in2, pr); else put(el.tieF, 'opacity', '0')
    // With no loop running (reduced motion) a changed frame has to be drawn by hand.
    if (reduce) scene.renderOnce()
  }

  // ---------- One rAF, one damped scroll value ----------
  function readScroll() { target = cl((scrollY - top) / range) }
  function tick(now: number) {
    raf = 0
    const dt = Math.min(64, now - prev)
    prev = now
    const d = target - ps
    if (Math.abs(d) < .00004) { ps = target; frame(ps); root.classList.remove('moving'); return }
    ps += d * (1 - Math.exp(-dt / 130))
    frame(ps)
    raf = requestAnimationFrame(tick)
  }
  function kick() {
    if (disposed) return
    readScroll()
    if (reduce) {
      // No damping with reduced motion: the story follows the scroll one to one, once per frame.
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; ps = target; frame(ps) })
      return
    }
    if (raf) return
    root.classList.add('moving')
    prev = performance.now()
    raf = requestAnimationFrame(tick)
  }
  addEventListener('scroll', kick, { passive: true, signal })

  // Resize and rotation: only a real change rebuilds what depends on it; the small height changes of a phone's address bar do not.
  let sizeW = innerWidth, sizeH = innerHeight
  addEventListener('resize', () => {
    if (sizeRaf) return
    sizeRaf = requestAnimationFrame(() => {
      sizeRaf = 0
      if (innerWidth === sizeW && Math.abs(innerHeight - sizeH) < 140) return
      sizeW = innerWidth; sizeH = innerHeight
      stars(); layout(); readScroll(); ps = target; frame(ps)
    })
  }, { signal })

  // ---------- The scene: loaded after the words, run only while the stage is on screen and the tab is visible ----------
  let inView = true
  function gate() {
    if (!scene) return
    if (inView && !document.hidden) scene.start(); else scene.stop()
  }
  // No WebGL, or the scene could not load: a still of the hero stands in, with the same cards over it.
  function showStill() {
    if (still || disposed) return
    scene?.dispose(); scene = null
    names = []; el.names.replaceChildren(); el.names.classList.remove('on')
    el.gl.style.display = 'none'
    const img = new Image()
    img.className = 'still'; img.alt = ''; img.decoding = 'async'; img.setAttribute('aria-hidden', 'true')
    still = img
    img.src = por ? STILL_M : STILL_D
    el.stage.insertBefore(img, el.gl)
    readScroll(); ps = target; frame(ps)
  }
  stars(); layout(); readScroll(); ps = target; frame(ps)
  document.fonts.ready.then(() => { if (!disposed) { layout(); frame(ps) } })

  import('./scene').then(({ createScene }) => {
    if (disposed) return
    try {
      por = matchMedia(POR_Q).matches
      scene = createScene(el.gl, { portrait: por, reduce })
    } catch {
      scene = null
      showStill()
      return
    }
    el.gl.addEventListener('webglcontextlost', (e) => { e.preventDefault(); showStill() }, { signal })
    buildNames(scene.anchors)
    layout()
    readScroll(); ps = target
    frame(ps)
    scene.renderOnce()
    if (reduce) return
    const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; gate() }, { threshold: 0 })
    io.observe(el.stage)
    signal.addEventListener('abort', () => io.disconnect())
    document.addEventListener('visibilitychange', gate, { signal })
    gate()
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

  return () => {
    disposed = true
    ac.abort()
    cancelAnimationFrame(raf); cancelAnimationFrame(sizeRaf)
    root.getAnimations({ subtree: true }).forEach((a) => a.cancel())
    scene?.dispose(); scene = null
    root.classList.remove('moving')
    root.replaceChildren()
  }
}
