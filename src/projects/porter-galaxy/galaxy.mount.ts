import type { Mount } from '../../home/useMount'
import type { ProjectData } from '../types'
import { takeFlight, playFlight, cancelFlight } from '../cardFlight'
import { COPY, REPO } from './data'
import type { Vec3 } from './cluster'
import type { GalaxyScene } from './scene'
import './galaxy.css'

// The scroll story of Porter Galaxy: a tall track, a sticky stage, and the galaxy of a simulated cluster drawn live in WebGL on the stage.
// One rAF drives one damped scroll value and stops when it settles. Layout is read on load and on resize; the frame loop only writes
// transform, opacity and visibility. The words and names render at once; the scene (and three with it) loads after, from a lazy import.

const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const S = (p: number, a: number, b: number) => cl((p - a) / (b - a))

function rng(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 } }

const TRACK_SCREENS = 6
// Names that stay while the hero is on screen; the moments of slice 2 take over after this.
const NAMES_OFF = .1

interface NameBox { el: HTMLElement; a: Vec3; kind: 'hub' | 'ns'; w: number; h: number }

export const mountGalaxy: Mount<ProjectData> = (root, { lang, first }, { reduce }) => {
  const ac = new AbortController()
  const { signal } = ac
  const C = COPY[lang]
  let disposed = false
  root.classList.toggle('rm', reduce)

  // ---------- Writes that skip what did not change ----------
  const last = new WeakMap<Element, Record<string, string>>()
  function put(e: HTMLElement | SVGElement, key: 'transform' | 'opacity' | 'visibility', v: string) {
    let m = last.get(e)
    if (!m) { m = {}; last.set(e, m) }
    if (m[key] === v) return
    m[key] = v
    e.style[key] = v
  }

  const icon = {
    k8s: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 3.5v6.3M12 14.2v6.3M3.9 8l5.7 2.7M14.4 13.3l5.7 2.7M4.4 17l5.5-3.2M14.1 10.2l5.5-3.2"/>',
    web: '<circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.8" ry="8.5"/><path d="M3.5 12h17"/>',
  }

  root.innerHTML = `<div class="track"><div class="stage">
  <div class="world"><canvas class="stars" aria-hidden="true"></canvas></div>
  <canvas class="gl" aria-hidden="true"></canvas>
  <div class="names" aria-hidden="true"></div>
  <div class="intro"><p class="nm">Porter Galaxy</p><h1>${C.head}</h1><p class="meta"><span>${C.price}, ${C.note.toLowerCase()}</span><span class="pl"><svg viewBox="0 0 24 24" aria-hidden="true">${icon.k8s}</svg>Kubernetes</span><span class="pl"><svg viewBox="0 0 24 24" aria-hidden="true">${icon.web}</svg>Web</span></p><a class="gbtn" href="${REPO}" target="_blank" rel="noopener">${C.cta}</a></div>
  <div class="end"><h2>${C.price}</h2><p>${C.plat}</p><a class="gbtn" href="${REPO}" target="_blank" rel="noopener">${C.cta}</a></div>
</div></div>
<section class="rmcta"><div class="in"><h2>${C.price}</h2><p>${C.plat}</p><a class="gbtn" href="${REPO}" target="_blank" rel="noopener">${C.cta}</a></div></section>`
  const q = <E extends Element>(s: string) => root.querySelector(s) as E
  const el = {
    track: q<HTMLElement>('.track'), stage: q<HTMLElement>('.stage'), stars: q<HTMLCanvasElement>('.stars'), gl: q<HTMLCanvasElement>('.gl'),
    names: q<HTMLElement>('.names'), intro: q<HTMLElement>('.intro'), end: q<HTMLElement>('.end'),
  }
  // Built once the scene is ready: a name is only useful where the camera can place it.
  let names: NameBox[] = []
  function buildNames(anchors: GalaxyScene['anchors']) {
    el.names.innerHTML = `<span class="hub">Internet</span><span class="hub">Ingress</span>${anchors.ns.map((n) => `<span class="ns">${n.name}</span>`).join('')}`
    names = [
      ...[...el.names.querySelectorAll<HTMLElement>('.hub')].map((e, i): NameBox => ({ el: e, a: i === 0 ? anchors.internet : anchors.ingress, kind: 'hub', w: 0, h: 0 })),
      ...[...el.names.querySelectorAll<HTMLElement>('.ns')].map((e, i): NameBox => ({ el: e, a: anchors.ns[i].pos, kind: 'ns', w: 0, h: 0 })),
    ]
  }

  let scene: GalaxyScene | null = null
  let raf = 0, sizeRaf = 0, prev = 0
  let target = 0, ps = 0
  let vw = innerWidth, vh = innerHeight, top = 0, range = 1
  // Hooks for the moments (slice 2): called with the damped progress every frame, after the scene camera moved.
  const progressHooks: ((p: number, scene: GalaxyScene) => void)[] = []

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
    el.stage.style.height = vh + 'px'
    el.track.style.height = (vh * TRACK_SCREENS) + 'px'
    top = el.track.getBoundingClientRect().top + scrollY
    range = Math.max(1, el.track.offsetHeight - vh)
    names.forEach((n) => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight })
    scene?.resize(vw, vh)
  }

  // ---------- The frame ----------
  function placeNames() {
    if (!scene) return
    const por = vw / vh < 1
    names.forEach((n) => {
      const pt = scene!.project(n.a)
      let x: number, y: number
      if (n.kind === 'hub') {
        // Beside the node: Internet to its right, Ingress to its left, clear of the lines that fan out below.
        const ing = n.el.textContent === 'Ingress'
        x = ing ? pt.x - n.w - 16 : pt.x + 16; y = pt.y - n.h / 2 - (ing ? 12 : 0)
      } else {
        x = pt.x - n.w / 2; y = pt.y - n.h / 2
        if (por) x = cl(x, 6, vw - n.w - 6)
      }
      put(n.el, 'transform', `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`)
      put(n.el, 'visibility', pt.visible ? 'visible' : 'hidden')
    })
  }

  function frame(p: number) {
    const io = reduce ? 0 : S(p, .004, .04)
    put(el.intro, 'opacity', (1 - io).toFixed(3)); put(el.intro, 'visibility', io >= 1 ? 'hidden' : 'visible')
    el.names.classList.toggle('on', !!scene && (reduce || p < NAMES_OFF))
    const eo = reduce ? 0 : S(p, .9, .96)
    put(el.end, 'opacity', eo.toFixed(3)); put(el.end, 'visibility', eo > 0 ? 'visible' : 'hidden')
    if (!scene) return
    scene.setProgress(p)
    placeNames()
    progressHooks.forEach((h) => h(p, scene!))
  }

  // ---------- One rAF, one damped scroll value ----------
  function readScroll() { target = reduce ? 0 : cl((scrollY - top) / range) }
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
    if (reduce) { ps = target; frame(ps); return }
    if (raf) return
    root.classList.add('moving')
    prev = performance.now()
    raf = requestAnimationFrame(tick)
  }
  if (!reduce) addEventListener('scroll', kick, { passive: true, signal })

  // Resize: only a real change rebuilds what depends on it; the small height changes of a phone's address bar do not.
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
  stars(); layout(); readScroll(); ps = target; frame(ps)
  document.fonts.ready.then(() => { if (!disposed) { layout(); frame(ps) } })

  import('./scene').then(({ createScene }) => {
    if (disposed) return
    try {
      scene = createScene(el.gl, { portrait: vw / vh < 1, reduce })
    } catch {
      // No WebGL: the night stays and the names stay hidden. The still-image fallback comes in a later slice.
      scene = null
      return
    }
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
  }).catch(() => { /* the chunk did not load: the words stay */ })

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
    root.classList.remove('rm', 'moving')
    root.replaceChildren()
  }
}
