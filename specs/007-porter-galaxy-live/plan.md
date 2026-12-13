# Implementation Plan: Porter Galaxy, a live galaxy instead of a recording

**Branch**: `noe-605-porter-galaxy-live` | **Date**: 2026-12-13 | **Spec**: [spec.md](./spec.md) | **Linear**: NOE-605

**Input**: Feature specification from `specs/007-porter-galaxy-live/spec.md`

## Summary

The page's centerpiece is a recording: the app's interface inside a window frame, scrubbed by scroll, plus a second recording as the hero. That design choice is the root cause. A video of a product reads as a capture, whatever surrounds it. The fix replaces both recordings with the galaxy itself, drawn live in the page by a small WebGL scene. The scene ports the app's own node and line rendering from NoeOsorio/porter-galaxy, so it looks like Porter Galaxy and not like a generic star field. It runs over a fixed simulated cluster and follows the approved Paper design, "Porter Galaxy: versión simple": the whole galaxy always in view, names on what matters, two moments with a card each, then the closing.

The smallest root fix is that replacement, and nothing else on the page changes its job. A bigger idea, a shared "live product scene" module reused by other project pages, is left out. It would buy nothing today, because no other page needs 3D.

## Technical Context

**Language/Version**: TypeScript 5.7, React 19 shell. The project page itself is a vanilla `Mount` function, like every other project page.

**Primary Dependencies**: adds `three` (pinned to an exact version, 0.170.x or newer). Only the core pieces this scene needs are used: WebGLRenderer, PerspectiveCamera, InstancedBufferGeometry, ShaderMaterial, and `LineSegments2` / `LineSegmentsGeometry` / `LineMaterial` from three's addons. There is no React Three Fiber, no postprocessing and no bloom pass.

**Storage**: N/A.

**Testing**: no unit tests (constitution II). The proof is real-browser runs at 1440, 768 and 390, Chromium and WebKit, compared against the Paper frames and graded by reviewers who did not build it.

**Target Platform**: Firebase Hosting, evergreen desktop browsers, and iOS Safari.

**Project Type**: web page inside an existing site.

**Performance Goals**: 60 fps while scrolling on a 2020-era laptop and a recent iPhone. Draw calls stay under about 8 per frame.

**Constraints**: iPhone peak memory of about 250 MB or less at 390×844, DPR 3 (the stricter of the two budgets on record). The new code adds at most about 200 KB compressed, loaded only on /porter-galaxy. Reduced motion must be respected.

**Scale/Scope**: one page. About 300 nodes and about 350 lines.

## Constitution Check

| Principle | How this plan meets it |
|---|---|
| I. Real, never invented | The cluster is plainly a demo, with plausible names in the style of the app's own demo data. No claim about a real system. Copy stays first person and factual. |
| II. Done is what a visitor sees | The acceptance bar is in the spec. Verification is real-browser runs plus independent reviewers (see Verification). No unit tests. |
| III. Design in Paper first | Paper "Porter Galaxy: versión simple" was approved by Noe on 2026-12-13. Motion work loads emil-design-eng first. Reduced motion is covered by FR-011. |
| IV. No AI slop | No middle dot, no numbering and no vendor names. The cards are one glass surface each, with no box inside. Nothing is repeated on screen. |
| V. Built for 1000 items | N/A. Not a collection. |
| VI. Brand fidelity | Lime #D6F35C stays the button color. The scene uses Porter Galaxy's own palette. Stated reason: it is that product's identity, and the page already uses it. |
| VII. Nothing broken ships | The repository link, served meta and preview image are kept. Links are checked before publishing. |
| VIII. Accessible and fast | The canvas is `aria-hidden`. Names and cards are real text. The WebGL code loads only on this route. The page drops about 32 MB of video. |
| IX. One source of truth | All copy lives in `data.ts` (ES and EN). Shared facts come from the wallet. The cluster lives in one module. |

Gate: **pass**. No violations to justify.

## Root cause, invariants, and what must not break

- **Root cause**: the page shows recordings of the product (one inside a window frame, with captions). It is fixed by removing the recordings, not by restyling them.
- **Must not break**:
  - The card-flight entrance (`takeFlight('porter-galaxy')`, sheet class `gx-mat`).
  - The served title, description, canonical URL and `/og/porter-galaxy.png`.
  - The ES and EN copy and the language switch, which remounts with `first: false`.
  - Reduced motion.
  - The shell contract: the mount returns a cleanup that undoes everything.
  - The iPhone memory budget.
  - Other pages' bundles: `three` must not enter any other chunk.

## Design of the change

### The scene (`src/projects/porter-galaxy/scene.ts`, new)

This file is ported from the app's `NodeInstances.tsx`, `EdgeSegments.tsx` and `TopologyScene.tsx`, rewritten as plain three with no React.

- **Nodes**: one instanced geometry drawn twice, halo first and body second, with the app's billboard vertex shader and its body and glow fragment shaders. The glow layer uses additive blending in place of a bloom pass. That gives the same soft light with no extra render targets, which protects iPhone memory.
- **Lines**: one `LineSegments2` for all lines. The dim lines are darkened instead of made transparent, as the app does. A second `LineSegments2` draws the lit traffic path, wider and cyan.
- **Traffic dots**: one small instanced layer of white discs moving along the lit path, plus a slower trickle along other active lines in the hero.
- **Failing Pod**: per-instance attributes for color, radius and blink, patched in place. The blink and pulse are uniforms driven by time, as in the app.
- **Camera**: one perspective camera on a fixed orbit around the galaxy's center. Scroll drives only a small orbit angle and a gentle screen offset, through `setViewOffset`, so the galaxy sits right of the words on desktop and centered under them on the phone. There is never a zoom into one area (FR-003).
- **Renderer**:
  - `alpha: true`. The page's night stays a CSS background, so the canvas never paints the sky.
  - DPR capped at 2. Antialias stays on only when DPR is below 2; at higher density the pixels already hide the edges, and MSAA buffers cost memory on iOS.
  - A faint "ring light" layer under each namespace group brings back the soft haze the approved stills had (they used a low bloom). It is compared side by side with Paper in slice 1. A half-resolution bloom is the fallback if it reads flatter, with its memory counted (see research.md).
  - The canvas is sized to the sticky stage.
  - The loop runs only while the stage is on screen and the tab is visible (IntersectionObserver plus `visibilitychange`).
  - On cleanup it calls `dispose()` on every geometry and material, then `renderer.dispose()` and `forceContextLoss()`.

### The cluster (`src/projects/porter-galaxy/cluster.ts`, new)

A seeded, deterministic layout. It is the same shape as the approved frames: Internet, a load balancer and Ingress above the back of the ring, and eight namespaces around the ring, with payments at the front. Each namespace has 3–4 services and workloads and 5–11 Pods. It exports the nodes, the lines, the lit path (Internet → payments-api), the failing Pod and the anchor points for names. The frames in Paper were drawn from this same layout, so code and design match.

### Names and cards (DOM, in `galaxy.mount.ts`)

- **Names**: Internet, Ingress and the eight namespace names are absolutely placed text. Each frame projects its 3D anchor to the screen and writes only `transform`. It is the same "write only what changed" helper the page already has.
- **Cards**: two glass cards (LIVE TRAFFIC, CRASHLOOPBACKOFF) built from `data.ts`. Each one fades and rises in for its scroll range. One SVG layer draws each card's tie line from the card's edge to its target's projected point, updated per frame.
  - On the phone the card sits below the galaxy and its line rises.
  - The failing-Pod card swaps its state text from CrashLoopBackOff, Restarts 7, to Running, Restarts 8 at the recovery point. The red dot turns green.

### Scroll story (in `galaxy.mount.ts`)

The page keeps the current proven skeleton: a tall track, a sticky stage, one damped scroll value and one rAF that stops when it settles. The difference is that the scene keeps a slow clock running for the moving dots while the page is visible. The scroll ranges are:

- **Hero**: words and names, the galaxy alive.
- **Live traffic**: the path lights up and the card enters.
- **Failing Pod**: the Pod turns red, then recovers inside the same range, and the card flips.
- **Closing**: the galaxy recenters, pulls back a little, and the closing copy appears.

The track shrinks from 14 screens to about 6, because there is less story.

### Removed

- All 12 files in `src/projects/porter-galaxy/assets/` (videos and posters, about 32 MB).
- The Pod list markup and its morph.
- The window frame.
- The six captions.
- The `HERO` coordinates and `podRows` in `data.ts`.
- The old `t` and `hd` copy.

### Fallback and reduced motion

- **No WebGL** (context creation fails): the page shows `still-d.webp` or `still-m.webp`, two stills of the hero frame (about 60–80 KB each), rendered once from the same scene by `scripts/porter-still.mjs` and committed. The cards and closing show as plain content below.
- **Reduced motion**: the page draws one frame of the scene (or shows the still) with names in place. It shows the two cards and the closing as stacked content (the existing `.rm` and `.rmcta` pattern). Nothing animates.

### Loading

`galaxy.mount.ts` renders the words, names and cards immediately. It then calls `import('./scene')`, which pulls in `three`, so the hero copy is never blocked. The import lives only under `src/projects/porter-galaxy/`, so Vite keeps `three` in this route's lazy chunk. Verification confirms that with the build manifest.

## Files touched

- **`package.json` and the lock file**: add `three` and `@types/three` at exact versions.
- **`src/projects/porter-galaxy/cluster.ts`**: new. The simulated cluster.
- **`src/projects/porter-galaxy/scene.ts`**: new. The renderer, nodes, lines, dots, camera, `project()`, `setMoment()` and `dispose()`.
- **`src/projects/porter-galaxy/galaxy.mount.ts`**: rewritten around the same skeleton: the track and stage, names, cards, tie lines, scroll moments, fallback, reduced motion, entrance and cleanup.
- **`src/projects/porter-galaxy/galaxy.css`**:
  - Removes the window, list, plate, tag and constellation styles.
  - Adds names, glass cards, tie lines and the phone layout.
- **`src/projects/porter-galaxy/data.ts`**:
  - Removes `t`, `hd`, `hdm`, `HERO` and `podRows`.
  - Adds the card copy (ES and EN). The namespace and Pod names stay untranslated.
- **`src/projects/porter-galaxy/index.ts`**: the comment is updated. The meta is unchanged.
- **`src/projects/porter-galaxy/assets/`**: the 12 recording and poster files are deleted. `still-d.webp` and `still-m.webp` are added.
- **`scripts/porter-still.mjs`**: new. Renders the two fallback stills headless from `cluster.ts` and `scene.ts`.
- **`scripts/perf/layer-peak.mjs`**: brought over from branch noe-558-passport-mobile, unchanged.
- **`public/og/porter-galaxy.png`**: regenerated from the new hero still if the current one shows the old recording or window.

Not touched: the home, the wallet, `registry.ts`, `routes.tsx`, `ProjectShell.tsx`, `cardFlight.ts` and other pages.

## Channels

A single web page. It ships to production on noeosorio.com, desktop and phone, after Noe's yes and the merge to main. The preview channel comes first.

## Safety

No keys, no data writes, no new permissions and no spending. The only outward-facing actions are:

- Deploying the preview channel.
- Deploying production after Noe's explicit yes, from main after the PR merges.

## Verification (end to end, replaces unit tests)

1. **Build floor**: `tsc --noEmit` and `vite build` pass. The build manifest shows `three` only in the porter-galaxy chunk. Report the chunk's compressed size (budget about 200 KB).
2. **Frames vs. Paper**: Playwright screenshots of hero, live traffic, failing Pod (red and recovered) and closing at 1440×900, 768×1024 and 390×844, in Chromium and WebKit. They are compared side by side with the Paper frames.
3. **Motion is visible**: a 5-second recording of the hero without scrolling, plus a full scroll recording at each size. Check with the question "would anyone say nothing moves?".
4. **Reduced motion and no-WebGL**: screenshots with `prefers-reduced-motion: reduce`, and with WebGL disabled.
5. **Memory**:
   - Run `scripts/perf/layer-peak.mjs` (brought over from noe-558-passport-mobile) on production and on this branch, in the same run with the same Chromium build.
   - Add the WebGL drawing buffer, which LayerTree does not count.
   - The page must stay at or under the home's production peak in that run.
   - Then walk the page in Safari on Noe's iPhone. This needs Noe.
6. **Independent reviewers** (subagents that did not build it, given the outputs and the spec's bar, not our conclusion):
   - Clarity for someone who does not know Kubernetes (SC-002).
   - "Live or capture?" on a 5-second hero (SC-001).
   - Design fidelity against Paper and the anti-slop rules.
   - Code quality (dispose paths, no leaks, no per-frame layout reads).

   Each lens scores out of 10, with a minimum of 8. Two design rounds at most, then Noe decides.
7. **Links**: "View code" and the header and footer links resolve.
8. **Preview**: deploy to a preview channel and send Noe the link. Production comes only after his yes and the merge to main.

## Order of delivery (each slice works end to end)

1. **Scene + hero**: the cluster, the scene, the names and the hero with traffic dots. The old recordings are removed in the same slice, so nothing half-old ships. Verify at all three sizes.
2. **Moments**: the live-traffic card, the failing Pod with recovery and its card, the closing, and the tie lines.
3. **Robustness**: reduced motion, the no-WebGL fallback and its stills, the resize and rotation path, cleanup, and the memory and size checks.

## Execution

- Every slice is implemented by Sonnet subagents (Agent tool, `model: "sonnet"`), briefed with the task, the files, this plan and the Paper frames.
- Slice 1 is one agent, because the scene and mount share their API.
- In slice 2, the card and tie-line work (CSS plus DOM) and the scene's moment states (`scene.ts`) can run in parallel, because their files do not overlap.
- Slice 3 is one agent.
- Opus reviews every diff against this plan, then runs the verification above and the independent reviewers.
- Motion code is written only after loading the emil-design-eng skill.

## Project Structure

### Documentation (this feature)

```text
specs/007-porter-galaxy-live/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
└── tasks.md            # next step, /speckit-tasks
```

### Source Code

```text
src/projects/porter-galaxy/
├── index.ts            # unchanged contract
├── data.ts             # copy ES and EN, cards
├── cluster.ts          # new: simulated cluster
├── scene.ts            # new: WebGL scene, loaded lazily
├── galaxy.mount.ts     # rewritten scroll story
├── galaxy.css
└── assets/still-d.webp, still-m.webp
scripts/porter-still.mjs
```

**Structure Decision**: keep the established per-project folder and `Mount` contract. Only two modules are new, and they stay inside the project folder.

## Complexity Tracking

None. No constitution violations.
