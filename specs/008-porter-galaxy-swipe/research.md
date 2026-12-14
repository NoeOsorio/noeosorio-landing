# Research: Porter Galaxy in scenes by swipe

- **Decision**: native CSS scroll snap, mandatory, with `scroll-snap-stop: always`. **Rationale**: the browser scrolls and stops on its own thread, smooth on iOS; one gesture, one scene. **Alternatives**: JS wheel/touch hijacking (fights iOS momentum, breaks accessibility); keep scrubbing with a shorter track (still scroll-pixel driven, Noe rejected trimming).
- **Decision**: time tween between resting points. **Rationale**: a scene plays whole and on time regardless of how far the finger moved. **Alternatives**: scroll-timeline CSS (not in iOS Safari for this, and the scene is WebGL).
- **Decision**: opaque WebGL with the sky and stars inside. **Rationale**: removes the blended transparent canvas and two background layers. **Alternatives**: keep CSS sky under a transparent canvas (the current cost).
- **Decision**: StarField paused while the page owns the sky. **Rationale**: it redrew on every scroll behind a covering stage. **Alternatives**: removing it on this page (then the footer would lose its stars).
- **Measured before** (preview 7ea6df0): WebKit iPhone 13: 52 fps; Chromium 390x844 3x, CPU 4x: 28 fps, p95 33 ms; desktop 1440 M1 Pro: 60 fps.
