# Tasks: Porter Galaxy in scenes by swipe

**Input**: [plan.md](./plan.md), [spec.md](./spec.md). No unit tests; checks are observable.

## Phase 1: Build (parallel, disjoint files)

- [x] T001 [P] [US2] One opaque layer in `src/projects/porter-galaxy/scene.ts`: `alpha:false`, full-screen sky (the `.world` gradients from `galaxy.css`) and screen-space stars drawn before the galaxy, GL pixel ratio 1.5 cap in the portrait layout, 2 on desktop; everything disposed in `dispose()`. Done when: build passes, and a screenshot at 1440 and 390 shows the same sky and stars as today with the `.world` layer hidden.
- [x] T002 [P] [US1] Scenes by swipe in `src/projects/porter-galaxy/galaxy.mount.ts` and `galaxy.css`: four snap sections, `html.pg-snap` while mounted, footer snap end, scene index from scroll, 900 ms interruptible tween to rest points (0, .25, .52, 1), failing hold 1.8 s then recovery to .70, reduced motion jumps, still path same driver, `.world` hidden once the scene boots. Done when: at 390x844 one swipe per scene reaches the footer in four gestures, each scene settles within 1 s, and another project page scrolls freely.
- [x] T003 [P] [US2] `ownSky` in `src/projects/types.ts`, `src/projects/porter-galaxy/index.ts`, `src/projects/ProjectShell.tsx`, `src/home/sections/StarField.tsx`, `src/home/sections/star-field.mount.ts`: the site star field draws only while the footer is on screen for pages with `ownSky`. Done when: a CPU profile while scrolling Porter Galaxy shows no star-field drawing, and the footer still shows its stars; other project pages unchanged.

## Phase 2: Verify (Opus and reviewers)

- [x] T004 Build, typecheck, three only in the scene chunk, no middle dot.
- [x] T005 Frame timings before and after (quickstart step 2) and memory at 390 3x.
- [x] T006 Swipe walk captures in WebKit and Chromium, 390 and 1440; lifecycle, context, reduced motion, no-WebGL.
- [x] T007 Independent reviewers: fluid, clarity, fidelity to the current build.
- [ ] T008 Preview deploy to `porter-galaxy-vivo`, Linear NOE-605 updated with evidence, Ask Human kept for the iPhone walk.
