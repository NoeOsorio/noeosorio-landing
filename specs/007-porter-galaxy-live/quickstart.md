# Quickstart: validate the live galaxy

1. `npm ci && npm run dev`, then open `/porter-galaxy`.
2. Hero at 1440×900 and 390×844: the whole galaxy, names readable, dots moving within 3 s, no window frame or video.
3. Scroll: the traffic path lights up with the LIVE TRAFFIC card tied to it. Next, one red PAYMENTS Pod appears with the CRASHLOOPBACKOFF card. It recovers to green and the card reads Running. The page ends on the closing with "View code".
4. DevTools rendering: emulate `prefers-reduced-motion: reduce`. You should see a still galaxy, the two cards as content and the closing.
5. Launch Chrome with `--disable-webgl`. You should see the still image, the cards and the closing.
6. `npm run build`. In `dist/.vite/manifest.json`, `three` appears only in the porter-galaxy chunk. Its compressed size is about 200 KB or less.
7. WebKit at 390×844, DPR 3: layer memory is 250 MB or less.
8. Compare the screenshots with Paper "Porter Galaxy: versión simple".
