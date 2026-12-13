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
- **Rationale**: A bloom pass needs a chain of full-screen render targets, and at DPR 2 or 3 on an iPhone that is tens of MB. The design stills were checked with and without bloom. The halo alone reads close to the app.
- **Alternatives considered**: UnrealBloomPass, used in the design stills at a low strength. Rejected for memory.

## Labels and cards
- **Decision**: DOM text positioned by projecting 3D anchors each frame, with transform-only writes. SVG for the tie lines.
- **Rationale**: Real, accessible and crisp text. It matches the site's fonts and makes the ES/EN switch trivial.
- **Alternatives considered**: text drawn in WebGL. Rejected: blurry, inaccessible and heavier.

## Fallback stills
- **Decision**: Two WebP stills rendered headless from the same scene and committed.
- **Rationale**: They are deterministic and match the live scene exactly.

## Memory measurement
- **Decision**: Reuse the method used for PR 14 (requested from that session). It runs WebKit at 390×844, DPR 3, against a budget of 250 MB or less.
