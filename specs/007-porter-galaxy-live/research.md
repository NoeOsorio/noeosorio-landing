# Research: Porter Galaxy, a live galaxy

## Rendering approach
- **Decision**: Plain `three`, dynamically imported inside the page's mount. The app's own instanced disc and halo shaders and `LineSegments2` are ported.
- **Rationale**: The page must look like Porter Galaxy. The app's shaders are short and framework-free once React Three Fiber is removed. Every other project page is a vanilla `Mount`.
- **Alternatives considered**:
  - React Three Fiber, as the app uses it. Rejected: a second render model inside a vanilla mount, plus extra weight.
  - Canvas 2D. Rejected: it cannot turn a 3D ring convincingly at 60 fps with halos.
  - Pre-rendered video. Rejected: that is the problem being fixed.

## Glow without bloom
- **Decision**: Additive halo layer (the app's glow fragment), no postprocessing.
- **Rationale**: A bloom pass needs a chain of full-screen render targets, and at DPR 2 or 3 on an iPhone that is tens of MB.
- **What was compared** (2026-12-13, the hero and failing-Pod frames, side by side):
  - The approved Paper stills were rendered with a low bloom (strength 0.55).
  - With bloom off and an additive halo at 2.6× the node size, the nodes read the same. The ring loses its soft green haze.
- **Decision for implementation**: additive halo plus one soft "ring light" layer under each namespace group (a few large, faint radial sprites, one draw call) to bring back the haze.
  - Slice 1 compares it side by side with the Paper frames.
  - If it still reads flatter, fall back to a half-resolution bloom. Its render targets are counted in the memory budget and reported.
- **Alternatives considered**: full-resolution UnrealBloomPass, as in the stills. Rejected for memory.

## Labels and cards
- **Decision**: DOM text positioned by projecting 3D anchors each frame, with transform-only writes. SVG for the tie lines.
- **Rationale**: Real, accessible and crisp text. It matches the site's fonts and makes the ES/EN switch trivial.
- **Alternatives considered**: text drawn in WebGL. Rejected: blurry, inaccessible and heavier.

## Fallback stills
- **Decision**: Two WebP stills rendered headless from the same scene and committed.
- **Rationale**: They are deterministic and match the live scene exactly.

## Memory measurement
- **Decision**: Use `scripts/perf/layer-peak.mjs`, from branch noe-558-passport-mobile (commit f6c7b81).
  - It runs Chromium's LayerTree at 390×844, DPR 3, mobile, walking the page in 250 px steps.
  - Production and this branch are measured in the same run with the same Chromium build. The difference is what counts, because absolute numbers change between builds.
  - Budget: no higher than the home's production peak in that run.
- **WebGL is not in LayerTree.** Add the canvas's GPU memory explicitly:
  - drawing buffer = width × height × DPR² × 4 bytes for color, plus depth.
  - With MSAA, multiply the color by the number of samples.
  - On phones the plan caps DPR at 2 and turns antialias off when DPR is 2 or more.
- **Final gate**: a walkthrough on Noe's iPhone in Safari (/essay used to crash there although headless Chromium was fine). This step needs Noe.
