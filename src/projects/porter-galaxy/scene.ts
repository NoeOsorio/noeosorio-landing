import {
  WebGLRenderer, Scene, PerspectiveCamera, Vector3, Color, PlaneGeometry, InstancedBufferGeometry, InstancedBufferAttribute,
  ShaderMaterial, Mesh, AdditiveBlending, DynamicDrawUsage, OrthographicCamera, BufferGeometry, BufferAttribute, Points,
} from 'three'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { nodes, lines, litPath, failingPod, PALETTE, R, anchors, targets, type Vec3 } from './cluster'
import type { POSE as PoseT } from './data'  // type only: the mount hands the values in, so this chunk shares no module with the page

// Porter Galaxy drawn live: the app's own billboard discs and line segments over the fixed cluster in cluster.ts. Plain three, no
// postprocessing: the soft light is an additive halo layer plus a few large "ring light" sprites. Draw calls: ring light, lines, lit path,
// halo, bodies, traffic dots (6). The loop only runs between start() and stop(); the mount gates it with the page's visibility.

export interface Moment {
  lit: number // 0..1, brightness of the path Internet to the payments Pods (line and its dots)
  fail: number // 0..1, the failing payments Pod turns red, larger and blinking
  recover: number // 0..1, after fail: it settles back to green and keeps a little extra size
  dim: number // 0..1, the other Pods step back while one fails
}

export interface GalaxyScene {
  // Where the names sit (cluster units). The mount builds the names from this, so cluster.ts stays inside the lazy chunk.
  anchors: typeof anchors
  // The two things a card's tie line points at.
  targets: typeof targets
  // Every node's position, so the mount can keep a tie line clear of the dense parts.
  pts: Vec3[]
  // The namespace of each node (-1 for Internet, the load balancer and Ingress): the mount keeps each name clear of its own cluster.
  groups: number[]
  // Runs on every drawn frame, after the camera is placed and before the draw: the mount moves names and lines with the idle orbit here.
  onFrame(cb: (() => void) | null): void
  // After a while with no scroll the loop drops to 30 frames a second; the idle motion stays.
  setIdle(idle: boolean): void
  lost(): boolean
  resize(w: number, h: number, portrait?: boolean): void // portrait defaults to w < h; the mount passes its own layout query
  // Scroll progress 0..1 across the track: a small orbit angle and a gentle screen offset, never a zoom.
  setProgress(p: number): void
  setMoment(m: Partial<Moment>): void
  // Paints Pods in a state of their own, apart from the story's failing Pod: red and blinking (failing) or pale amber (pending, being created).
  mark(marks: Record<number, 'failing' | 'pending'>): void
  // Optional camera override: looks at `target` from `dist` away, `yaw` radians around the vertical axis (0 = from +z, the front of the ring) and
  // `pitch` radians above the horizon. `shift` moves the picture on screen as fractions of the width and height (right and down are positive).
  // While set, the pose, the scroll orbit and the idle drift are off; null returns to the normal camera. Nothing else in the scene changes.
  setView(v: { target: Vec3; dist: number; yaw: number; pitch: number; shift?: [number, number]; focus?: number; reach?: number } | null): void
  // A 3D anchor (cluster units) to CSS pixels inside the canvas. `visible` is false when it falls behind the camera.
  project(anchor: Vec3): { x: number; y: number; visible: boolean }
  start(): void
  stop(): void
  renderOnce(): void
  dispose(): void
}

const VS = `attribute vec3 aOffset; attribute vec3 aColor; attribute float aRadius; attribute float aOpacity; attribute float aBlink; attribute vec2 aBreath; uniform float uBreath; uniform float uBlinkDepth;
varying vec2 vUv; varying vec3 vColor; varying float vAlpha; uniform float uScale; uniform float uTime;
void main(){
  vec4 mv = modelViewMatrix * vec4(aOffset, 1.0);
  float br = 1.0 + uBreath * 0.06 * sin(uTime * aBreath.y + aBreath.x) * step(0.5, aBreath.y);
  mv.xy += position.xy * aRadius * 2.0 * uScale * br;
  gl_Position = projectionMatrix * mv;
  vUv = uv; vColor = aColor;
  vAlpha = aOpacity * mix(1.0, 1.0 - uBlinkDepth * (0.5 - 0.5 * sin(uTime * 7.0)), aBlink);
}`
const BODY = `varying vec2 vUv; varying vec3 vColor; varying float vAlpha;
void main(){ float d = length(vUv - 0.5) * 2.0; if (d > 1.0) discard; vec3 col = mix(vColor, vec3(1.0), 0.32 * pow(1.0 - d, 2.2)); gl_FragColor = vec4(col, vAlpha * smoothstep(1.0, 0.93, d));
#include <colorspace_fragment>
}`
const GLOW = `uniform float uGlow; varying vec2 vUv; varying vec3 vColor; varying float vAlpha;
void main(){ float d = length(vUv - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vColor, vAlpha * uGlow * pow(1.0 - d, 1.6));
#include <colorspace_fragment>
}`

// The sky: the same picture the CSS `.world` background paints (night radial plus three closest-side glows, composited in sRGB like CSS),
// computed per pixel in CSS pixels so it matches at any size. A little noise dither hides banding.
const SKY_VS = `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`
const SKY_FS = `uniform vec2 uSize; uniform float uPr;
vec3 glow(vec3 col, vec2 p, vec2 c, vec3 rgb, float a){
  vec2 r = vec2(min(c.x, uSize.x - c.x), min(c.y, uSize.y - c.y));
  float t = clamp(length((p - c) / r), 0.0, 1.0);
  return mix(col, rgb, a * (1.0 - t));
}
void main(){
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uPr - gl_FragCoord.y) / uPr;
  vec2 c0 = vec2(0.5, 0.36) * uSize;
  float t = clamp(length((p - c0) / (vec2(1.2, 0.9) * uSize)), 0.0, 1.0);
  vec3 a = vec3(13.0, 20.0, 32.0) / 255.0, b = vec3(9.0, 13.0, 21.0) / 255.0, e = vec3(5.0, 7.0, 11.0) / 255.0;
  vec3 col = t < 0.42 ? mix(a, b, t / 0.42) : mix(b, e, (t - 0.42) / 0.58);
  col = glow(col, p, vec2(0.80, 0.76) * uSize, vec3(95.0, 240.0, 176.0) / 255.0, 0.06);
  col = glow(col, p, vec2(0.12, 0.80) * uSize, vec3(150.0, 90.0, 255.0) / 255.0, 0.05);
  col = glow(col, p, vec2(0.66, 0.20) * uSize, vec3(70.0, 120.0, 255.0) / 255.0, 0.06);
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(col + (n - 0.5) / 255.0, 1.0);
}`
const STAR_VS = `attribute vec3 aColor; attribute float aAlpha; attribute float aSize; uniform float uPr; varying vec3 vColor; varying float vAlpha;
void main(){ vColor = aColor; vAlpha = aAlpha; gl_PointSize = aSize * 2.0 * uPr + 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const STAR_FS = `varying vec3 vColor; varying float vAlpha;
void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vColor, vAlpha * (1.0 - smoothstep(0.6, 1.0, d))); }`

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (x: number) => x * x * (3 - 2 * x)

interface Layer { mesh: Mesh; geo: InstancedBufferGeometry; mat: ShaderMaterial; off: Float32Array; col: Float32Array; rad: Float32Array; op: Float32Array; blink: Float32Array; breath: Float32Array }

export function createScene(canvas: HTMLCanvasElement, opts: { portrait: boolean; reduce: boolean; pose: typeof PoseT }): GalaxyScene {
  const devDpr = window.devicePixelRatio || 1
  const prFor = (por: boolean) => Math.min(devDpr, por ? 1.5 : 2)
  let pr = prFor(opts.portrait)
  // MSAA buffers cost memory on iOS; at density 2 the pixels already hide the edges.
  // One opaque layer: the sky and the stars are drawn here too, so the browser blends nothing under or over this canvas.
  const renderer = new WebGLRenderer({ canvas, alpha: false, antialias: pr < 2, powerPreference: 'high-performance' })
  renderer.setPixelRatio(pr)
  renderer.setClearColor(0x05070f, 1)
  const scene = new Scene()
  const camera = new PerspectiveCamera(42, 1, 1, 5000)

  const disposables: { dispose(): void }[] = []

  // ---------- Sky and stars: their own scene, drawn first, no depth ----------
  const skyScene = new Scene()
  const skyCam = new OrthographicCamera(0, 1, 0, 1, -1, 1) // CSS pixels, y down
  const skyGeo = new PlaneGeometry(2, 2)
  const skyMat = new ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: { uSize: { value: [1, 1] }, uPr: { value: pr } }, depthTest: false, depthWrite: false, toneMapped: false })
  const skyMesh = new Mesh(skyGeo, skyMat)
  skyMesh.frustumCulled = false; skyMesh.renderOrder = 0
  skyScene.add(skyMesh)
  const starMat = new ShaderMaterial({ vertexShader: STAR_VS, fragmentShader: STAR_FS, uniforms: { uPr: { value: pr } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
  let starGeo: BufferGeometry | null = null
  let starsW = 0, starsH = 0
  const starPts = new Points(new BufferGeometry(), starMat)
  starPts.frustumCulled = false; starPts.renderOrder = 1
  skyScene.add(starPts)
  disposables.push(skyGeo, skyMat, starMat, { dispose() { starGeo?.dispose(); starPts.geometry.dispose() } })
  // Stars are generated once per width, over a tall field, so a phone toolbar changing the height never moves them (the extra is just off screen).
  function buildStars(w: number, viewH: number) {
    if (w === starsW && viewH <= starsH) return
    const h = Math.max(viewH, Math.round(w * 2.2))
    starsW = w; starsH = h
    let seed = 29 // deterministic, same look on every load
    const r = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    const n = Math.round(w * h * 0.00035)
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), al = new Float32Array(n), sz = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      pos[i * 3] = r() * w; pos[i * 3 + 1] = r() * h
      al[i] = 0.15 + r() * 0.5
      sz[i] = r() > 0.92 ? 1.3 : 0.6
      const warm = r() > 0.5
      col.set(warm ? [190 / 255, 212 / 255, 1] : [1, 244 / 255, 225 / 255], i * 3)
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('aColor', new BufferAttribute(col, 3))
    g.setAttribute('aAlpha', new BufferAttribute(al, 1)); g.setAttribute('aSize', new BufferAttribute(sz, 1))
    starPts.geometry.dispose()
    starGeo = g
    starPts.geometry = g
  }
  const quad = new PlaneGeometry(1, 1)
  disposables.push(quad)

  // ---------- Billboard layers (one draw call each) ----------
  function layer(n: number, glow: boolean, uScale: number, uGlow: number, additive: boolean, order: number): Layer {
    const geo = new InstancedBufferGeometry()
    geo.index = quad.index
    geo.setAttribute('position', quad.getAttribute('position'))
    geo.setAttribute('uv', quad.getAttribute('uv'))
    const off = new Float32Array(n * 3), col = new Float32Array(n * 3), rad = new Float32Array(n), op = new Float32Array(n), blink = new Float32Array(n), breath = new Float32Array(n * 2)
    const attrs: [string, Float32Array, number][] = [['aOffset', off, 3], ['aColor', col, 3], ['aRadius', rad, 1], ['aOpacity', op, 1], ['aBlink', blink, 1], ['aBreath', breath, 2]]
    attrs.forEach(([name, arr, size]) => { const a = new InstancedBufferAttribute(arr, size); a.setUsage(DynamicDrawUsage); geo.setAttribute(name, a) })
    geo.instanceCount = n
    const mat = new ShaderMaterial({
      vertexShader: VS, fragmentShader: glow ? GLOW : BODY,
      uniforms: { uScale: { value: uScale }, uGlow: { value: uGlow }, uTime: { value: 0 }, uBreath: { value: opts.reduce ? 0 : 1 }, uBlinkDepth: { value: 0.4 } },
      transparent: true, depthWrite: !glow && !additive, toneMapped: false,
      ...(additive ? { blending: AdditiveBlending } : {}),
    })
    const mesh = new Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = order
    scene.add(mesh)
    disposables.push(geo, mat)
    return { mesh, geo, mat, off, col, rad, op, blink, breath }
  }
  const touch = (l: Layer) => { (['aColor', 'aRadius', 'aOpacity', 'aBlink', 'aOffset', 'aBreath'] as const).forEach((k) => { l.geo.getAttribute(k).needsUpdate = true }) }

  const N = nodes.length
  const c = new Color()
  const NODE_K = 1.2 // nodes lead: bodies and halos a little larger than the raw cluster sizes
  const baseRad = nodes.map((n) => n.size * NODE_K)
  const baseOp = nodes.map(() => 1)

  // Halo first (additive, darker tone), body on top.
  const halo = layer(N, true, 2.6, 1.3, true, 1)
  const body = layer(N, false, 1, 1, false, 2)
  nodes.forEach((n, i) => {
    halo.off.set(n.pos, i * 3); body.off.set(n.pos, i * 3)
    c.set(PALETTE[n.kind].halo); halo.col.set([c.r, c.g, c.b], i * 3)
    c.set(PALETTE[n.kind].body); body.col.set([c.r, c.g, c.b], i * 3)
    halo.rad[i] = body.rad[i] = n.size * NODE_K
    if (n.kind === 'pod') { const ph = Math.random() * 6.283, w = 6.283 / (2.5 + Math.random() * 1.5); halo.breath.set([ph, w], i * 2); body.breath.set([ph, w], i * 2) }
    halo.op[i] = body.op[i] = 1
  })
  touch(halo); touch(body)

  // Ring light: a few very large soft sprites under each group, the haze the approved stills had. One draw call.
  const ringSpots: { p: Vec3; r: number; a: number }[] = []
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2 + 0.05
    ringSpots.push({ p: [Math.cos(a) * R * 1.03, -6, Math.sin(a) * R * 1.03], r: 72, a: 0.34 })
  }
  const ring = layer(ringSpots.length, true, 1, 1, true, 0)
  c.set('#00cc66')
  ringSpots.forEach((s, i) => { ring.off.set(s.p, i * 3); ring.col.set([c.r, c.g, c.b], i * 3); ring.rad[i] = s.r; ring.op[i] = s.a })
  touch(ring)

  // ---------- Lines ----------
  const res = { w: 1, h: 1 }
  function lineSet(list: { from: number; to: number; color: string; k: number }[], width: number, opacity: number) {
    const pos = new Float32Array(list.length * 6), cols = new Float32Array(list.length * 6)
    list.forEach((l, i) => {
      pos.set([...nodes[l.from].pos, ...nodes[l.to].pos], i * 6)
      c.set(l.color); cols.set([c.r * l.k, c.g * l.k, c.b * l.k, c.r * l.k, c.g * l.k, c.b * l.k], i * 6)
    })
    const geo = new LineSegmentsGeometry(); geo.setPositions(pos); geo.setColors(cols)
    const mat = new LineMaterial({ linewidth: width, vertexColors: true, transparent: true, opacity, depthWrite: false, toneMapped: false })
    const mesh = new LineSegments2(geo, mat)
    mesh.frustumCulled = false
    scene.add(mesh)
    disposables.push(geo, mat)
    return { mesh, mat, geo }
  }
  // The connections are quiet threads behind the nodes: 1px, dim. Ingress to a service is the faintest (inactive ones barely there),
  // Internet to Ingress a bit stronger. Inactive lines are darkened, not made transparent, as in the app.
  const allLines = lineSet(lines.map((l, i) => ({ from: l.from, to: l.to, color: l.color, k: i < 2 ? 0.4 : nodes[l.from].kind === 'ingress' ? (l.active ? 0.2 : 0.025) : 0.28 })), 1, 1)
  allLines.mesh.renderOrder = 0
  const lit = lineSet(litPath.map((i) => ({ from: lines[i].from, to: lines[i].to, color: '#00d4ff', k: 1 })), 3, 0)
  lit.mesh.renderOrder = 0
  lit.mesh.visible = false

  // ---------- Traffic dots: small white discs moving along active lines toward the Pods ----------
  type Dot = { line: number; phase: number; speed: number; lit: boolean }
  const dots: Dot[] = []
  let ds = 21
  const dr = () => (ds = (ds * 1664525 + 1013904223) % 4294967296) / 4294967296
  lines.forEach((l, i) => { if (l.active) for (let k = 0; k < 2; k++) dots.push({ line: i, phase: k / 2 + dr() * 0.4, speed: 0.12 + dr() * 0.1, lit: false }) })
  litPath.forEach((i) => { for (let k = 0; k < 4; k++) dots.push({ line: i, phase: k / 4 + dr() * 0.1, speed: 0.42, lit: true }) })
  const dotLayer = layer(dots.length, false, 1, 1, false, 3)
  dotLayer.mat.depthWrite = false
  c.set('#ffffff')
  dots.forEach((_, i) => { dotLayer.col.set([c.r, c.g, c.b], i * 3); dotLayer.rad[i] = dots[i].lit ? 3.2 : 2.2 })
  touch(dotLayer)
  // The failing Pod gets its own two instances drawn last with no depth test, so it is never behind a neighbour or under the glow.
  const hotHalo = layer(1, true, 3.6, 1.6, true, 5)
  const hotBody = layer(1, false, 1, 1, false, 6)
  hotHalo.mat.depthTest = false; hotBody.mat.depthTest = false; hotBody.mat.depthWrite = false
  hotHalo.mesh.visible = hotBody.mesh.visible = false

  // ---------- Moment state ----------
  const m: Moment = { lit: 0, fail: 0, recover: 0, dim: 0 }
  let momentDirty = true
  let marks: Record<number, 'failing' | 'pending'> = {}
  const failIdx = failingPod
  // Close-ups: with the camera near, halos shrink and thin out so each disc is crisp and separate, the ring haze goes away, the failing Pod
  // grows less, and (with `focus`) everything beyond that radius from the view target fades out, with the lines that touch it.
  let near = 0
  const nodeFade = new Float32Array(N).fill(1)
  // With `reach`, the request arrives as a short stub into the lit Service: Internet to Ingress is hidden and Ingress to Service starts
  // `reach` of the way from the Service, so no long line crosses the picture. Line index to its visible start (null: hidden).
  const litStart = new Map<number, Vec3 | null>()
  const lineK = lines.map((l, i) => (i < 2 ? 0.4 : nodes[l.from].kind === 'ingress' ? (l.active ? 0.2 : 0.025) : 0.28))
  function applyView() {
    near = view ? 1 - clamp((view.dist - 250) / 250) : 0
    const F = view?.focus
    for (let i = 0; i < N; i++) {
      if (!view || !F) { nodeFade[i] = 1; continue }
      const p = nodes[i].pos, d = Math.hypot(p[0] - view.target[0], p[1] - view.target[1], p[2] - view.target[2])
      nodeFade[i] = 1 - smooth(clamp((d - F) / (0.3 * F)))
    }
    halo.mat.uniforms.uScale.value = 2.6 - 0.9 * near
    halo.mat.uniforms.uGlow.value = 1.3 - 0.4 * near
    hotHalo.mat.uniforms.uScale.value = 3.6 - 2.2 * near
    hotHalo.mat.uniforms.uGlow.value = 1.6 - 1.0 * near
    ring.mat.uniforms.uGlow.value = 1 - 0.97 * near
    // A line that touches a faded node collapses to a point (dark lines would still show against the sky); the rest keep their tone.
    const cols = new Float32Array(lines.length * 6), pos = new Float32Array(lines.length * 6)
    lines.forEach((l, i) => {
      const f = Math.min(nodeFade[l.from], nodeFade[l.to]), k = lineK[i]
      c.set(l.color); cols.set([c.r * k, c.g * k, c.b * k, c.r * k, c.g * k, c.b * k], i * 6)
      pos.set([...nodes[l.from].pos, ...(f < 0.5 ? nodes[l.from].pos : nodes[l.to].pos)], i * 6)
    })
    allLines.geo.setPositions(pos); allLines.geo.setColors(cols)
    dots.forEach((_, i) => { dotLayer.rad[i] = (dots[i].lit ? 3.2 : 2.2) * (1 - 0.5 * near) })
    dotLayer.geo.getAttribute('aRadius').needsUpdate = true
    ;[halo, body, hotHalo, hotBody].forEach((l) => { l.mat.uniforms.uBlinkDepth.value = 0.4 - 0.32 * near })
    litStart.clear()
    if (view?.reach != null) {
      litPath.forEach((li) => {
        const l = lines[li]
        if (nodes[l.to].kind === 'service') {
          const a = nodes[l.from].pos, b = nodes[l.to].pos, k = view!.reach!
          litStart.set(li, [b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k, b[2] + (a[2] - b[2]) * k])
        } else if (nodes[l.to].kind === 'lb' || nodes[l.to].kind === 'ingress') litStart.set(li, null)
      })
    }
    const lp = new Float32Array(litPath.length * 6)
    litPath.forEach((li, i) => {
      const l = lines[li], st = litStart.get(li)
      lp.set([...(st === null ? nodes[l.to].pos : st ?? nodes[l.from].pos), ...nodes[l.to].pos], i * 6)
    })
    lit.geo.setPositions(lp)
    momentDirty = true
  }
  function applyMoment() {
    momentDirty = false
    const red = m.fail * (1 - m.recover)
    for (let i = 0; i < N; i++) {
      const n = nodes[i]
      let r = baseRad[i], o = baseOp[i]
      if (n.kind === 'pod') o *= 1 - 0.5 * m.dim * (1 - near)
      o *= nodeFade[i]
      if (i === failIdx) {
        r *= 1 + (3.6 - 2.4 * near) * (m.fail - 0.5 * m.fail * m.recover)
        o = nodeFade[i]
        c.set(PALETTE.pod.body); const g = { r: c.r, g: c.g, b: c.b }
        c.set(PALETTE.failing.body); body.col.set([g.r + (c.r - g.r) * red, g.g + (c.g - g.g) * red, g.b + (c.b - g.b) * red], i * 3)
        c.set(PALETTE.pod.halo); const h = { r: c.r, g: c.g, b: c.b }
        c.set(PALETTE.failing.halo); halo.col.set([h.r + (c.r - h.r) * red, h.g + (c.g - h.g) * red, h.b + (c.b - h.b) * red], i * 3)
        halo.op[i] = 1 + 1.2 * m.fail
        halo.blink[i] = body.blink[i] = red > 0.5 ? 1 : 0
        const hot = m.fail > 0.01
        hotHalo.mesh.visible = hotBody.mesh.visible = hot
        if (hot) {
          hotHalo.off.set(n.pos, 0); hotBody.off.set(n.pos, 0)
          c.set(PALETTE.pod.body); const g2 = { r: c.r, g: c.g, b: c.b }
          c.set(PALETTE.failing.body); hotBody.col.set([g2.r + (c.r - g2.r) * red, g2.g + (c.g - g2.g) * red, g2.b + (c.b - g2.b) * red], 0)
          c.set(PALETTE.pod.halo); const h2 = { r: c.r, g: c.g, b: c.b }
          c.set(PALETTE.failing.halo); hotHalo.col.set([h2.r + (c.r - h2.r) * red, h2.g + (c.g - h2.g) * red, h2.b + (c.b - h2.b) * red], 0)
          hotHalo.rad[0] = hotBody.rad[0] = r; hotHalo.op[0] = 1 + 0.6 * m.fail; hotBody.op[0] = 1
          hotHalo.blink[0] = hotBody.blink[0] = red > 0.5 ? 1 : 0
          touch(hotHalo); touch(hotBody)
        }
        if (hot) { halo.op[i] = 0; body.op[i] = 0; halo.rad[i] = body.rad[i] = 0; continue }
        halo.op[i] = o
      } else {
        halo.op[i] = o
        const mk = marks[i], pal = PALETTE[mk ?? n.kind]
        c.set(pal.body); body.col.set([c.r, c.g, c.b], i * 3)
        c.set(pal.halo); halo.col.set([c.r, c.g, c.b], i * 3)
        halo.blink[i] = body.blink[i] = mk === 'failing' ? 1 : 0
        if (mk === 'failing') { r *= 1.5; halo.op[i] = o * 1.6 }
      }
      body.rad[i] = halo.rad[i] = r
      body.op[i] = o
    }
    touch(halo); touch(body)
    lit.mat.opacity = 0.8 * m.lit
    lit.mesh.visible = m.lit > 0.01
  }

  // ---------- Camera: a fixed orbit, scroll only nudges the angle and the view offset ----------
  let W = 1, H = 1, portrait = opts.portrait, progress = 0
  const eye = new Vector3(), look = new Vector3(), tmp = new Vector3()
  // Idle orbit: the whole galaxy turns once in about 135 s on top of the scroll orbit. It runs in the hero and the closing; in the moments it
  // unwinds to the angle the cards were laid out for (by the shortest way), so a card never points at a Pod that has drifted behind the ring.
  const TAU = Math.PI * 2, OMEGA = TAU / 135
  let spinS = 0, spinN = 0, gSpin = 1
  let view: { target: Vec3; dist: number; yaw: number; pitch: number; shift?: [number, number]; focus?: number; reach?: number } | null = null
  function placeCamera() {
    if (view) {
      const cp = Math.cos(view.pitch)
      camera.fov = portrait ? 58 : 42
      look.set(view.target[0], view.target[1], view.target[2])
      eye.set(look.x + view.dist * Math.sin(view.yaw) * cp, look.y + view.dist * Math.sin(view.pitch), look.z + view.dist * Math.cos(view.yaw) * cp)
      camera.position.copy(eye); camera.lookAt(look)
      const sh = view.shift
      if (sh) camera.setViewOffset(W, H, -sh[0] * W, -sh[1] * H, W, H); else camera.clearViewOffset()
      camera.aspect = W / H
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      return
    }
    // Hero, then the two moments (galaxy to the left on desktop, lower on the phone, so a card has room), then the closing.
    // With reduced motion the camera does not travel: it cuts between the three set-ups, and never drifts.
    const e1 = opts.reduce ? (progress >= 0.12 ? 1 : 0) : smooth(clamp((progress - 0.08) / 0.08))
    const f = opts.reduce ? e1 : smooth(clamp((progress - 0.38) / 0.08))
    const e2 = opts.reduce ? (progress >= 0.82 ? 1 : 0) : smooth(clamp((progress - 0.78) / 0.08))
    gSpin = opts.reduce ? 0 : 1 - e1 * (1 - e2)
    camera.fov = portrait ? 58 : 42
    // On the phone layout the ring fills about 92% of the width on a phone, and a tablet or a small landscape window sits closer, up to what fits in height.
    const k = (portrait ? clamp(Math.min(0.98, 0.484 / (W / H)), 0.62, 1.05) : 1.15) * (1 + opts.pose.endZoom * e2) // a little room at the sides for the names
    const D = portrait ? [0, 1300 * k, 690 * k] : [0, 580 * k, 940 * k]
    // In the moments the ring turns so the payments group comes toward the card: nothing sits between the card and what it points at.
    const O = portrait ? opts.pose.orbit.portrait : opts.pose.orbit.desktop
    const a = (O[0] * e1 + (O[1] - O[0]) * f) * (1 - e2) + gSpin * (spinS - TAU * spinN)
    eye.set(D[0] * Math.cos(a) + D[2] * Math.sin(a), D[1], -D[0] * Math.sin(a) + D[2] * Math.cos(a))
    look.set(0, portrait ? 120 : 0, 0)
    camera.position.copy(eye); camera.lookAt(look)
    // The galaxy sits right of the words on desktop, under them on the phone. POSE says where, as fractions of the stage.
    if (portrait) {
      const P = opts.pose.portrait
      const m = P.m + clamp((W / H - 0.5) * 0.32, 0, 0.1) // a tablet is shorter in proportion: the moments need the galaxy higher, clear of the card
      camera.setViewOffset(W, H, 0, H * ((P.h * (1 - e1) + m * e1) * (1 - e2) + P.c * e2), W, H)
    } else {
      const P = opts.pose.desktop
      camera.setViewOffset(W, H, W * (P.hx + (P.mx - P.hx) * e1) * (1 - e2), H * (P.hy * (1 - e2) + P.cy * e2), W, H)
    }
    camera.aspect = W / H
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  // ---------- Loop ----------
  let raf = 0, running = false, last = 0, clock = 0, lastDraw = 0, idle = false
  let hook: (() => void) | null = null
  const dpos = (a: Vec3, b: Vec3, t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  function draw(dt: number) {
    clock += dt
    if (dt > 0) {
      if (gSpin >= 0.999) { spinS += dt * OMEGA; spinN = Math.round(spinS / TAU) } else if (gSpin <= 0.001) { spinS = 0; spinN = 0 }
      placeCamera()
    }
    halo.mat.uniforms.uTime.value = body.mat.uniforms.uTime.value = clock
    if (momentDirty) applyMoment()
    dots.forEach((d, i) => {
      const l = lines[d.line], t = (d.phase + clock * d.speed) % 1
      const st = litStart.get(d.line)
      const p = dpos(st ?? nodes[l.from].pos, nodes[l.to].pos, t)
      dotLayer.off.set(p, i * 3)
      const fade = Math.sin(Math.PI * t)
      dotLayer.op[i] = (st === null ? 0 : 1) * (d.lit ? m.lit : 0.95 * Math.min(nodeFade[l.from], nodeFade[l.to])) * Math.pow(fade, 0.5 + 5 * near)
    })
    dotLayer.geo.getAttribute('aOffset').needsUpdate = true
    dotLayer.geo.getAttribute('aOpacity').needsUpdate = true
    hook?.()
    renderer.autoClear = true
    renderer.render(skyScene, skyCam)
    renderer.autoClear = false
    renderer.render(scene, camera)
  }
  function loop(now: number) {
    raf = 0
    if (!running) return
    raf = requestAnimationFrame(loop)
    if (idle && now - lastDraw < 30) return // idle: 30 frames a second
    lastDraw = now
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    draw(dt)
  }

  const api: GalaxyScene = {
    anchors,
    targets,
    pts: nodes.map((n) => n.pos),
    groups: nodes.map((n) => n.ns),
    onFrame(cb) { hook = cb },
    setIdle(v) { idle = v },
    lost() { return renderer.getContext().isContextLost() },
    resize(w, h, por) {
      W = Math.max(1, Math.round(w)); H = Math.max(1, Math.round(h))
      portrait = por ?? W / H < 1
      const npr = prFor(portrait)
      if (npr !== pr) { pr = npr; renderer.setPixelRatio(pr); skyMat.uniforms.uPr.value = starMat.uniforms.uPr.value = pr }
      renderer.setSize(W, H, false)
      skyMat.uniforms.uSize.value = [W, H]
      skyCam.right = W; skyCam.bottom = H; skyCam.updateProjectionMatrix()
      buildStars(W, H)
      res.w = W; res.h = H
      ;[allLines.mat, lit.mat].forEach((mat) => mat.resolution.set(W, H))
      placeCamera()
      if (!running) draw(0)
    },
    setProgress(p) { progress = clamp(p); placeCamera() },
    setView(v) { view = v; applyView(); placeCamera(); if (!running) draw(0) },
    mark(next) { marks = next; momentDirty = true; if (!running) draw(0) },
    setMoment(next) {
      let changed = false
      ;(Object.keys(next) as (keyof Moment)[]).forEach((k) => { const v = clamp(next[k] ?? 0); if (m[k] !== v) { m[k] = v; changed = true } })
      if (changed) momentDirty = true
    },
    project(anchor) {
      tmp.set(anchor[0], anchor[1], anchor[2]).project(camera)
      return { x: (tmp.x + 1) / 2 * W, y: (1 - tmp.y) / 2 * H, visible: tmp.z > -1 && tmp.z < 1 }
    },
    start() {
      if (running || opts.reduce) return
      running = true; last = lastDraw = performance.now()
      raf = requestAnimationFrame(loop)
    },
    stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0 },
    renderOnce() { draw(0) },
    dispose() {
      api.stop()
      hook = null
      scene.clear()
      disposables.forEach((d) => d.dispose())
      renderer.dispose()
      try { renderer.forceContextLoss() } catch { /* already gone */ }
    },
  }
  return api
}
