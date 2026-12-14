# Feature Specification: Porter Galaxy in scenes by swipe

**Feature Branch**: `noe-605-porter-galaxy-live` (amends `specs/007-porter-galaxy-live`, Linear NOE-605)

**Created**: 2026-12-13

**Status**: Approved by Noe in chat («sí, dale con escenas por deslizón»)

**Input**: Noe on his iPhone: «no pude hacer scroll porque tarda muchísimo en cambiar como de escena. No está fluido. Hay que optimizarlo.» He rejected only trimming weight («siento que no es lo más óptimo… hay algo mejor») and approved: each scene is one screen with native snap, arriving plays the scene by itself, one drawn layer.

## What we found (evidence)

- The story is scrubbed by script on every scroll pixel across about 4 screens of sticky track, with a 130 ms damped follow. A swipe moves the story a little and late.
- Five full-screen layers are composited each frame on the phone: the site star field (a 2D canvas redrawn on every scroll even though this page covers it), the page's own star canvas over a CSS gradient sky, a transparent WebGL canvas blended over them, the SVG tie layer, and a glass card that re-blurs the live canvas.
- In Safari's engine at iPhone 13 size on the Mac: 52 fps scrolling; Chrome at 390 px with the processor slowed 4x: 28 fps, p95 frame 33 ms. A real iPhone was not measurable from here.

## User Scenarios & Testing

### User Story 1 - One swipe, one scene (Priority: P1)

A visitor on a phone swipes once and lands on the next scene, whole, without stutter: hero, live traffic, the failing Pod (it fails, then recovers on its own), closing. Then the footer.

**Independent Test**: on the preview at 390x844 (touch, Safari engine and Chrome), one swipe per scene reaches the footer in 4 swipes; each scene settles within 1 s of the swipe.

**Acceptance Scenarios**:

1. **Given** the hero, **When** the visitor swipes up once, **Then** the page stops exactly at the traffic scene and the line, card and lit path animate in by themselves in under 1 s.
2. **Given** the traffic scene, **When** one swipe, **Then** the failing scene: the Pod turns red with its card, holds about 2 s, then recovers to green and Running 8 without any further scroll.
3. **Given** the failing scene, **When** one swipe, **Then** the closing («Open source», «View code») centered over the whole galaxy.
4. **Given** the closing, **When** one swipe, **Then** the site footer, scrolled normally.
5. **Given** any scene, **When** swiping back up, **Then** the previous scene plays back to its resting state.
6. **Given** a fast flick, **Then** it still stops at the next scene, never skipping one.

### User Story 2 - Smooth on the phone (Priority: P1)

The page draws one layer for the sky, stars and galaxy, so frames hold on a phone.

**Independent Test**: frame timings during the four transitions at 390x844 in both engines, compared with the numbers above.

### User Story 3 - Desktop the same (Priority: P2)

Wheel and trackpad move one scene per gesture at 1440x900; the look of every scene matches today's build.

### Edge Cases

- Reduced motion: scenes change without camera motion (fades only), the recovery still happens as a state change.
- No WebGL: the still and the cards follow the same scenes.
- Language switch, leaving and coming back, hidden tab, lost GL context: same as 007 (one canvas, no leaks, loop stops when hidden, context restores).
- Snapping must not leak to other pages: leaving Porter Galaxy restores normal scroll on the site.
- iOS toolbar showing or hiding must not change which scene is shown.
- Arriving at the failing scene again replays fail then recover.

## Requirements

### Functional Requirements

- **FR-001**: The story has four scenes, each one screen, and the page snaps to them natively; a single gesture can move at most one scene.
- **FR-002**: Reaching a scene plays its transition by time (under 1 s), not by scroll distance; swiping back plays it back.
- **FR-003**: The failing scene plays fail, holds about 2 s, then recovers by itself.
- **FR-004**: After the closing scene the footer scrolls normally; other pages never snap.
- **FR-005**: Sky gradient, stars and galaxy are drawn in one opaque layer; the site star field is not drawn while this page covers the screen.
- **FR-006**: The idle orbit keeps going, at a reduced frame rate when nothing changes.
- **FR-007**: Everything 007 guarantees stays: whole galaxy visible with real names, cards and ties, reduced motion, no-WebGL still, context restore, lifecycle, no middle dot.

## Success Criteria

- **SC-001**: Four swipes take a visitor from the hero to the footer on a phone; each scene is settled within 1 s.
- **SC-002**: At 390x844 with the processor slowed 4x, transitions run at 45 fps or more (was 28), and in Safari's engine at 58 fps or more (was 52).
- **SC-003**: Memory at 390 px, 3x stays under 250 MB (was 79 MB plus about 10 MB of GL buffer).
- **SC-004**: Reviewers who did not build it score the phone flow 8 or more on «se siente fluido» and «se entiende», and the desktop scenes match the current build.
- **SC-005**: Noe can swipe through it on his iPhone without it feeling stuck (his walkthrough, Gate B).

## Assumptions

- Glass blur on the cards stays as designed in Paper (not changed here).
- Same branch and ticket as 007; production still waits for Noe's yes and a merge to main.
