---
description: "Tasks for Porter Galaxy, a live galaxy instead of a recording"
---

# Tasks: Porter Galaxy, a live galaxy instead of a recording

**Input**: `specs/007-porter-galaxy-live/` (spec.md, plan.md, research.md, data-model.md, quickstart.md)

**Tests**: none. The constitution says no unit tests. Each task has an observable done-check instead.

**Approved design**: Paper "Porter Galaxy: versión simple". Reference stills are in the session scratchpad and were rendered from the same layout.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [ ] T001 Add `three` and `@types/three` at exact versions to `package.json` and the lock file (`npm i -E three @types/three`). Done when `npm ls three` shows one exact version.
- [ ] T002 [P] Copy `scripts/perf/layer-peak.mjs` unchanged from branch `noe-558-passport-mobile` (commit f6c7b81). Done when the file exists and `node scripts/perf/layer-peak.mjs --help` or a dry run starts.

## Phase 2: Foundational

- [ ] T003 [US1] Create `src/projects/porter-galaxy/cluster.ts`: the deterministic simulated cluster from data-model.md. It holds:
  - The nodes, lines and namespace anchors.
  - The namespaces in this order: shop, auth, search, data, payments, media, monitoring, mail, with payments at the front.
  - The lit path to payments-api.
  - The failing Pod.

  It is the same layout as the approved stills, ported from the scratchpad `frames.html`. Done when `tsc --noEmit` passes.
- [ ] T004 [US1] Create `src/projects/porter-galaxy/scene.ts`. It is a plain three scene ported from the app's NodeInstances, EdgeSegments and TopologyScene, as plan.md describes, and holds:
  - The instanced halo and body discs, with the halo additive.
  - Faint ring-light sprites.
  - `LineSegments2` for all lines, plus the lit path.
  - The traffic dots.
  - The orbit camera with `setViewOffset`.
  - DPR capped at 2. Antialias only when DPR is below 2.
  - A visibility-gated loop.
  - The API: `project(anchor)`, `setProgress(p)`, `setMoment()` and `dispose()`.

  Done when `tsc --noEmit` passes.

## Phase 3: User Story 1, hero alive (P1) MVP

- [ ] T005 [US1] Rewrite `src/projects/porter-galaxy/galaxy.mount.ts` around the existing skeleton: the track and sticky stage, one damped scroll value, transform-only writes, the card-flight entrance and the cleanup.
  - Render the words immediately, then call `import('./scene')`.
  - Place the Internet, Ingress and namespace names from `scene.project()`.
  - Remove the list, window, video, captions and constellation.
- [ ] T006 [P] [US1] Rewrite `src/projects/porter-galaxy/galaxy.css`:
  - Remove the window, list, plate, tag and constellation styles.
  - Add the stage canvas, the names (Geist Mono 13px, tracking .18em, and the Internet/Ingress style), and the hero layout matching Paper at 1440 and 390.
- [ ] T007 [US1] Update `src/projects/porter-galaxy/data.ts`:
  - Remove `t`, `hd`, `hdm`, `HERO` and `podRows`.
  - Keep the meta and hero copy.
- [ ] T008 [US1] Delete the 12 files in `src/projects/porter-galaxy/assets/` (recordings and posters). Done when `git status` shows them deleted and the build passes.

**Checkpoint**: at 1440 and 390 the hero shows the whole galaxy alive with names, matching the Paper hero.

## Phase 4: User Stories 2 and 3, the two moments (P1)

- [ ] T009 [P] [US2] [US3] Add the card copy to `data.ts` (ES and EN): LIVE TRAFFIC with its title and route, and CRASHLOOPBACKOFF with its title, rows and the Running state.
- [ ] T010 [US2] [US3] In `scene.ts`, add the moment states:
  - The lit path brightness and its dots.
  - The failing Pod going red, larger and blinking, then recovering with a green pulse.
  - The other Pods dimming while it fails.
- [ ] T011 [US2] [US3] In `galaxy.mount.ts` and `galaxy.css`, add:
  - The two glass cards and the SVG tie lines that follow their targets' projected points.
  - The scroll ranges for hero, traffic, failing Pod and closing.
  - The card flip to Running.
  - The phone layout with the card below the galaxy and the line rising.
- [ ] T012 [US4] Build the closing: the galaxy recentered and slightly pulled back, with "Open source", the platform line and "View code" from `data.ts`.

**Checkpoint**: a full scroll matches the four desktop and two phone Paper frames.

## Phase 5: Robustness (P2)

- [ ] T013 [US5] Reduced motion: one drawn frame, or the still, with names; the cards stacked as content; the closing. Nothing animates.
- [ ] T014 [US5] No-WebGL fallback:
  - Add `scripts/porter-still.mjs` to render `assets/still-d.webp` and `assets/still-m.webp` headless from the scene.
  - Show the stills when context creation fails.
- [ ] T015 Make resize and rotation, hidden tabs, off-screen pauses, the language remount and cleanup (dispose and context loss) all work.
- [ ] T016 Check `public/og/porter-galaxy.png`. If it shows the old window or recording, regenerate it at 1200×630 from the new hero.

## Phase 6: Verification (Opus and independent reviewers)

- [ ] T017 Run `tsc --noEmit` and `vite build`. The manifest must show `three` only in the porter-galaxy chunk. Report its compressed size (budget about 200 KB).
- [ ] T018 Take Chromium and WebKit screenshots of each moment at 1440, 768 and 390, and set them side by side with Paper.
- [ ] T019 Record the hero for 5 s and a full scroll, and save both recordings.
- [ ] T020 Run `layer-peak.mjs` on production and on the preview in the same run, and add the WebGL drawing buffer to the numbers.
- [ ] T021 Run the independent reviewers: clarity, live-or-capture, design fidelity and code. Minimum 8/10 each, at most two rounds.
- [ ] T022 Deploy the preview channel, then update Linear NOE-605 with the link, the evidence and the step still pending: the walkthrough on Noe's iPhone.

## Dependencies

T001 → T003 → T004 → T005. T006, T007 and T008 go with T005. Phase 4 depends on Phase 3. T009 is in parallel with T010. T011 depends on T009 and T010. Phase 5 depends on Phase 4. Phase 6 comes last.

## Execution

- Sonnet agents implement in three slices:
  - Phase 2 and 3.
  - Phase 4.
  - Phase 5.
- Opus reviews each diff and runs Phase 6.
- Each agent loads the emil-design-eng skill before writing motion code.
- A commit after each slice, with NOE-605 in the message, followed by a push.
