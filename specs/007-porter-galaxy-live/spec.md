# Feature Specification: Porter Galaxy, a live galaxy instead of a recording

**Feature Branch**: `noe-605-porter-galaxy-live`

**Created**: 2026-12-13

**Status**: Draft

**Linear**: NOE-605 (child of NOE-558)

**Approved design**: Paper file "noeosorio.com — Product Engineer & Org Psychology", page "Porter Galaxy: versión simple" (desktop: hero, tráfico en vivo, Pod caído, cierre; phone: hero, Pod caído).

**Input**: Noe, 2026-12-13: Porter Galaxy "es la más chafa de las otras, se siente como captura de pantalla… no se siente demo vivo". He chose "a live galaxy with scroll". The first proposal (camera close-ups, six beats) was "muy complejo para demo" and "no se entiende ni madres". The simple version (the whole galaxy always in view, everything named, two moments, cards tied to what they explain) was approved: "sí, sigue con la spec y el plan".

## What is wrong today

The middle of /porter-galaxy is a 10 MB screen recording of the app, scrubbed by scroll inside a rounded window frame. The frame shows the app's own interface (tabs, legend, error badge), and six captions fade in and out under it. A second recording plays as the hero background. Together they weigh about 32 MB. A visitor watches a video of a product, not the product, and the captions read like slides. The other project pages draw their product live (Kanji's ink, the Whiteboard board).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The hero is the galaxy, alive (Priority: P1)

A visitor opens /porter-galaxy and sees Porter Galaxy's galaxy drawn live: the ring of namespaces with their Pods, the Internet and Ingress at the top, and traffic visibly moving along the lines. Every part that matters carries its real name. The headline, "Open source, free" and "View code" sit beside it (desktop) or above it (phone).

**Why this priority**: it alone fixes the complaint. Without scrolling, the visitor sees a live demo, not a capture.

**Independent Test**: open the page at 1440 and 390 wide and wait 3 seconds without scrolling. Something moves at a glance, every label is readable, and nothing looks like an app screen or a video.

**Acceptance Scenarios**:

1. **Given** a desktop at 1440×900, **When** the page loads, **Then** the galaxy fills the right side, the words sit on the left as in Paper, and Internet, Ingress and the eight namespace names (SHOP, AUTH, SEARCH, DATA, PAYMENTS, MEDIA, MONITORING, MAIL) are readable next to what they name.
2. **Given** the same screen, **When** 3 seconds pass, **Then** traffic dots visibly travel from Internet to the Pods. Nobody would say "nothing moves".
3. **Given** a phone at 390×844, **When** the page loads, **Then** the words are on top and the whole galaxy below them is in view, with no element cut by the screen edge.
4. **Given** the visitor arrives from a card on the home or /portfolio, **When** the page opens, **Then** the card's night grows into the page as today, and the galaxy appears over it.

---

### User Story 2 - Live traffic, explained by a card (Priority: P1)

As the visitor scrolls, the galaxy turns a little (never zooming into an area) and the path Internet → Load balancer → Ingress → PAYMENTS lights up with traffic running along it. A glass card, tied by a thin line to that path, says what the visitor is looking at.

**Why this priority**: it shows the first thing the product is for (how traffic reaches workloads) in a way a non-expert understands.

**Independent Test**: scroll to the traffic moment at 1440 and 390 and compare with the Paper frame "Escritorio, tráfico en vivo".

**Acceptance Scenarios**:

1. **Given** the traffic moment, **Then** the whole galaxy is still in view, the lit path is clearly brighter than every other line, and its dots move.
2. **Given** the traffic moment, **Then** the card shows: eyebrow "LIVE TRAFFIC", title "Follow a request to the Pods that answer it.", and the route "Internet → Load balancer → Ingress → payments-api". Its line ends on the lit path.
3. **Given** a phone, **Then** the card sits below the galaxy and its line rises to the path. The card never covers the lit path.

---

### User Story 3 - A failing Pod, seen and recovered live (Priority: P1)

Scrolling on, one Pod in PAYMENTS turns red and blinks while the others dim a little. Its card shows the state the app shows. Then the Pod returns to green in place and the same card flips to "Running". No new screen is added for the recovery.

**Why this priority**: it shows the second thing the product is for (seeing failures at a glance) and proves the view is live.

**Independent Test**: scroll through the failing-Pod moment at 1440 and 390 and compare with the Paper frames "Escritorio, Pod caído" and "Teléfono, Pod caído".

**Acceptance Scenarios**:

1. **Given** the failing-Pod moment, **Then** exactly one Pod is red, larger than its neighbors and blinking, inside the PAYMENTS group, and the PAYMENTS name is next to it.
2. **Given** that moment, **Then** the card shows the eyebrow "CRASHLOOPBACKOFF", the title "Spot a failing Pod the moment it breaks.", and Pod payments-api-7f9c4, Restarts 7, Node worker-3. Its line ends on the red Pod.
3. **Given** the visitor keeps scrolling, **Then** the Pod turns green with a short pulse, and the card's state reads "Running" with Restarts 8.

---

### User Story 4 - Closing (Priority: P2)

At the end the galaxy pulls back, whole and alive, under "Open source", "For any Kubernetes cluster, in the browser." and "View code".

**Independent Test**: scroll to the end and compare with "Escritorio, cierre". "View code" opens the repository in a new tab.

---

### User Story 5 - Reduced motion (Priority: P2)

A visitor with reduced motion sees the hero with the galaxy still (one drawn frame, names in place), then the two cards as plain content and the closing. Nothing moves, and no information is lost.

**Independent Test**: turn reduced motion on in the browser and read the page top to bottom.

### Edge Cases

- **The browser cannot draw 3D** (no WebGL, or it fails): the page shows a still image of the hero frame with the same names, and the cards and closing as plain content. The page never shows an empty night.
- **The tab is hidden or the page is scrolled past**: the galaxy stops drawing until it is visible again.
- **Resize or rotation**: the galaxy, the names and the card lines are placed again for the new size. Small height changes from a phone's address bar do not rebuild anything.
- **Fast scroll from the top to the end**: the page lands on the closing without stale cards or lines left on screen.
- **Language switch (ES/EN)**: all copy comes from the page's data in both languages. The namespace names, Pod name and states stay as they are in Kubernetes (not translated).
- **Leaving the page**: the 3D drawing and its memory are released.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The page MUST draw the galaxy live, in the page, with Porter Galaxy's own look: round nodes with a soft halo, thin connecting lines, and the app's colors (traffic #00D4FF, load balancer #F472B6, ingress #A78BFA, services #38BDF8, workloads #FB923C, Pods #5BFFB0, failing Pod #FF4D4D).
- **FR-002**: The cluster shown MUST be a fixed, simulated cluster: Internet, a load balancer, an Ingress, and eight namespaces (shop, auth, search, data, payments, media, monitoring, mail), each with a few services, workloads and Pods. It is the same on every visit.
- **FR-003**: The whole galaxy MUST stay in view at every scroll position. Scroll may turn it slightly and move it on screen, but never zoom into one area.
- **FR-004**: Internet, Ingress and each namespace MUST carry its name next to what it names, readable at 1440 and 390. Names follow the galaxy as it turns.
- **FR-005**: Traffic dots MUST move along the lines continuously while the page is visible, in the hero and in the traffic moment.
- **FR-006**: The page MUST have exactly two explaining moments with a card each (live traffic, failing Pod), with the copy listed in User Stories 2 and 3. Each card MUST be tied by a thin line to the exact thing it explains.
- **FR-007**: The failing Pod MUST turn red, grow and blink, then recover to green in place, and its card's state MUST change with it.
- **FR-008**: The old recording, its captions, the window frame and the app's interface MUST be gone, and their video and poster files removed from the repository.
- **FR-009**: Headline, meta line, buttons, closing copy and card copy MUST come from the page's data file (ES and EN). Facts shared with the home card (price, note, repository link) MUST keep coming from the wallet.
- **FR-010**: The card-flight entrance from the home and /portfolio, the page's served title, description, canonical URL and preview image MUST keep working.
- **FR-011**: Reduced motion MUST show a still galaxy with names, the cards as plain content and the closing (User Story 5).
- **FR-012**: When 3D drawing is not available, the page MUST fall back to a still image of the hero frame plus the cards and closing as content.
- **FR-013**: The page MUST stop drawing while hidden or off screen, and release its drawing resources when left.
- **FR-014**: No vendor names, no middle dot, no numbering, and nothing said twice on one screen.

### Key Entities

- **Simulated cluster**: a fixed set of named nodes (Internet, load balancer, ingress, services, workloads, Pods) grouped by namespace, with the lines between them. One Pod in payments is the failing Pod.
- **Moment**: a scroll range with what lights up, which card shows, and where its line ends.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Two reviewers who did not build it, shown the hero for 5 seconds, both say it is a live view of a cluster and not a video or a screenshot.
- **SC-002**: A reviewer who does not know Kubernetes can say, after one scroll through, what the two cards are about (traffic reaching Pods, a Pod failing and coming back).
- **SC-003**: The page's media weight drops by at least 30 MB against today (about 32 MB of recordings removed), and the added drawing code adds no more than about 200 KB compressed, loaded only on this page.
- **SC-004**: Scrolling stays smooth on a 2020-era laptop and an iPhone: no visible stutter in a recorded scroll at 60 Hz.
- **SC-005**: iPhone peak memory for the page stays within the site's budget (about 250 MB at the iPhone test size), measured in WebKit, not only Chromium.
- **SC-006**: At 1440, 768 and 390 wide, every frame matches its Paper frame in layout: the galaxy whole, names readable, cards beside the galaxy (desktop) or below it (phone), nothing clipped.

## Assumptions

- The galaxy is a fixed demo cluster, not connected to any real cluster.
- The simulated names (payments-api-7f9c4, worker-3) are illustrative and plausible, like the app's own demo data; they claim nothing about a real system.
- The home card for Porter Galaxy is not changed.
- The second view (where each Pod runs), visitor-driven rotation and the other project pages are out of scope.
- Motion work loads the emil-design-eng skill first.
