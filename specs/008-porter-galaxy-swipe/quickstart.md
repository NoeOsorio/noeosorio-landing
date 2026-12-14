# Quickstart: verify scenes by swipe

Scripts live in the session scratchpad (`pg/`): `perf-wk.cjs` (WebKit iPhone 13 fps), `perf-cpu.cjs` (Chromium 390 3x, CPU 4x, fps and profile), `perf2.cjs` (load and hitches), `s3-life.mjs` (lifecycle), `s4-ctx.mjs` (context loss), `layer-peak.mjs` (memory).

1. `npm run build && npx vite preview` (or the preview channel).
2. Frame timings: run the three perf scripts against the build, compare with research.md.
3. Swipe walk at 390x844 (touch, WebKit and Chromium) and 1440x900 (wheel): one gesture per scene, screenshot each resting scene and the footer; the failing scene captured at red and after recovery.
4. Snap does not leak: navigate to another project page and scroll freely.
5. Re-run lifecycle and context scripts; memory at 390 3x.
6. Reduced motion and no-WebGL captures.
