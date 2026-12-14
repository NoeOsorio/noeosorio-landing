# Implementation Plan: Porter Galaxy in scenes by swipe

**Branch**: `noe-605-porter-galaxy-live` | **Date**: 2026-12-13 | **Spec**: [spec.md](./spec.md)

## Summary

Root cause: the page treats scroll as a scrubber. Every scroll pixel runs script that moves a damped story value across a long sticky track, and each frame composites five full-screen layers. On a phone that means short swipes barely move the story, it arrives late, and frames drop. The fix changes the driver, not the look: native scroll snap gives one screen per scene (the browser scrolls, on its compositor), a time-based tween plays the story between resting points, and the sky, stars and galaxy are drawn in one opaque WebGL layer while the site star field stops drawing under it.

## Technical Context

Vanilla TS mount (`src/projects/porter-galaxy/`), three@0.187 in the lazy scene chunk, React shell only for the site frame. No new dependencies. Targets: iOS Safari 17+, Chrome, Safari desktop.

## Constitution Check

- I Real: no copy or numbers change. Pass.
- II Done is what a visitor sees: verified at 1440, 768, 390 in Chromium and WebKit, graded by reviewers who did not build it. Pass.
- III Paper first: scenes keep the approved Paper look (same poses, cards, names); only how you move between them changes, which Noe approved in chat. Motion code loads emil-design-eng first. Pass.
- IV No slop: no new copy. Pass.
- VII Nothing broken: footer and links unchanged; snapping scoped to this page. Pass.
- VIII Fast: this change exists for it. Pass.

## Design

### Scenes and resting points (galaxy.mount.ts)

The story function `frame(p)` and the beat table `B` stay. Four resting points on p:

| Scene | Rest p | Notes |
|---|---|---|
| hero | 0 | |
| traffic | 0.25 | lit path, live card and tie fully in |
| failing | 0.52, then 0.70 after a 1.8 s hold | red Pod and card, then recovery plays by itself (Running, 8) |
| closing | 1 | |

- Track: four snap sections, each one viewport (`100lvh` measured through the existing `.lvh` probe), sticky stage unchanged. `scroll-snap-align: start; scroll-snap-stop: always` on each.
- While mounted, the mount adds `pg-snap` to `<html>`: `html.pg-snap { scroll-snap-type: y mandatory }` and `html.pg-snap .home-close { scroll-snap-align: end }` so the footer is reachable. Removed in the cleanup, so other pages never snap.
- Scene index on scroll: `round((scrollY - top) / step)` clamped 0..3, read in the passive scroll listener (no layout reads there: `top` and `step` come from `layout()`). When it changes, start a tween from the current p to the scene's rest p.
- Tween: 900 ms, ease-in-out `cubic-bezier(0.77, 0, 0.175, 1)` (explanatory motion, per emil-design-eng the longer duration is allowed for this kind); interruptible (a new target restarts from the current p). The failing scene schedules the recovery tween (0.52 to 0.70, 900 ms) after a 1.8 s hold; leaving the scene cancels it. The old damped `tick` and the `moving` class logic go.
- Reduced motion: no tween; p jumps to the rest point (fades in `frame` already step under reduce), recovery still happens after the hold.
- Still (no WebGL): same driver, same p.
- Desktop: identical, wheel and trackpad snap natively.

### One layer (scene.ts, galaxy.mount.ts, galaxy.css)

- Renderer `alpha: false`; the scene draws first a full-screen sky (the `.world` gradients: three soft glows and the radial night, same colors and positions, every glow fading to zero before the edges) and the stars (about `vw*vh*0.00035` points, two tints, a few bigger, fixed in screen space, deterministic seed), then the galaxy. Two draw calls added.
- When the scene boots, `.world` (CSS sky + star canvas) is hidden; it stays for the no-WebGL still path.
- GL pixel ratio: `min(devicePixelRatio, 2)` on desktop, `min(devicePixelRatio, 1.5)` in the phone and tablet layout. Names and cards are DOM and stay sharp.
- Context loss: the sky and stars are rebuilt with the scene, nothing extra.

### Site star field (StarField)

- `ProjectPage` gets an optional `ownSky?: boolean`; Porter Galaxy sets it. The shell passes it to `StarField`, which then draws only while the footer (`.home-close`) intersects the viewport (IntersectionObserver), and redraws once when it enters. Other pages unchanged.

## Must not break (from 007)

Whole galaxy always visible with real names; names avoid nodes and lines; cards and ties; Pod labels hidden on phone and tablet; reduced motion; no-WebGL still; context restore up to 3 times; one canvas and one context after 5 language toggles; zero canvases away; rAF stops when hidden; memory under 250 MB at 390 3x; no middle dot; three only in the scene chunk; route-meta plugin needs the index chunk facade (no static import of scene.ts or cluster.ts from the mount).

## Files

- `src/projects/porter-galaxy/scene.ts`: opaque renderer, sky and star draws, DPR by layout.
- `src/projects/porter-galaxy/galaxy.mount.ts`: snap sections, scene index, tween, failing hold, `html.pg-snap` on and off, hide `.world` when the scene runs.
- `src/projects/porter-galaxy/galaxy.css`: snap sections, `html.pg-snap` rules.
- `src/projects/types.ts`, `src/projects/porter-galaxy/index.ts`, `src/projects/ProjectShell.tsx`, `src/home/sections/StarField.tsx`, `src/home/sections/star-field.mount.ts`: `ownSky`.

## Verification

`quickstart.md`: frame timings before and after (Chromium 4x slow at 390, WebKit iPhone 13, desktop 1440), swipe walk in both engines with screenshots of each resting scene, lifecycle and context scripts from 007 re-run, memory at 390 3x, reduced motion and no-WebGL captures, then independent reviewers (fluid, clarity, fidelity to the current build). Preview deploy to the same channel. Real iPhone: Noe.

## Execution

Three Sonnet agents in parallel on disjoint files: A scene.ts; B galaxy.mount.ts plus galaxy.css; C the `ownSky` files. Opus reviews each diff, then builds, measures and runs reviewers. The emil-design-eng skill is loaded for the motion work (agent B).

## Bigger redesign (not in this change)

Names and ties drawn in the GL layer too would remove the last per-frame DOM writes; only worth it if the phone still drops frames after this.
