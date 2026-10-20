# October 20 — Rose garden design and QA

## Experience

1. `/events` → the single `october-20-2026` card → lazy `/october-20` route.
2. The original Vietnamese letter appears first. The reader can enter the garden only after loading the letter; the garden can reopen it without recreating the scene.
3. The garden is a fixed Three.js orthographic diorama: a rounded soil plinth and stone path lead to an intentionally empty double bench. No character or guitar model is loaded or shipped. The pavilion has a tiled roof, lattice windows and timber details; bundled bamboo uses custom leaves and soft wind motion, and roses use hand-built layered petals. A lotus pond, wooden bridge, low fence, lanterns, birds, butterflies and the exact `Khu vườn tình yêu của Hùng và Quỳnh` sign complete the scene.
4. Roses use layered procedural petals, sepals, stems and leaves. A stable seeded layout targets 452 roses for desktop and 166 for compact/mobile layouts. Reusable instanced geometry keeps draw calls practical; three rose detail tiers reduce petal detail with distance.
5. The bench and its picking target remain, with a quiet message about sitting together there. The locally stored memory photos are not used by the 20/10 models; their original media stays on its existing routes.
6. Seven Vietnamese hotspot actions have matching HTML buttons. The empty bench opens its waiting message; the letter box returns to the original letter; other hotspots open a keyboard-dismissible dialog and restore focus. Users can reset/orbit/zoom the fixed scene, see an overview, and switch lantern lighting.
7. The former discovery list is replaced by a short love note about Hùng wanting to stay together and build Quỳnh a garden in the future.
8. The local track starts from the garden entry gesture. Browsers use the original AAC/M4A when supported and otherwise select a locally generated MP3 fallback. HTML controls let the visitor pause and resume it; route teardown pauses playback and releases both sources. UI state follows actual media events, failed playback explains the likely cause and keeps a retry action, and development logs include the media URL and browser error/readiness details.

## Technical boundaries

- Angular standalone lazy route with Three.js already in the dependency graph; no new dependency, backend, database or storage.
- The Sparrow from CodeLove 3D Models is included locally under the MIT license; bamboo is CC0 and the butterfly is CC BY 4.0. Runtime loads only these garden fauna models through Three.js `GLTFLoader`, Meshopt and Draco decoders, with attribution and license copies in `public/october-20/models/`. No human or guitar model is included in the static artifact.
- The WebGL scene is created after the garden CTA. Reopening the letter pauses the render loop while preserving the camera; route teardown disposes controls, events, animation, textures, geometry, materials and renderer.
- The first camera view frames the garden, with “Xem toàn cảnh” available for the full diorama. The camera uses orthographic projection with orbit, zoom and polar-angle bounds. It has no build or object-placement mode.
- `prefers-reduced-motion` disables ambient motion; the manual pause control also pauses it. Device pixel ratio is capped, bloom is omitted, and the static local SVG artwork is used if WebGL cannot start.
- `public/content/october-20-letter.md` remains byte-for-byte unchanged (11,004 bytes, 61 newline characters; SHA-256 `7a3d15846f84080398baab89f3744ad15f5fa2a3d6b1811e5093425210285bbb`). The page fetches it with `new URL(..., document.baseURI)` for GitHub Pages project paths and renders text safely without `innerHTML`.
- Garden music URLs resolve against `document.baseURI` for GitHub Pages. The supplied file used fragmented DASH packaging, so its AAC packets were stream-copied into a standalone M4A container (no audio re-encoding); an MP3 version provides a fallback for browsers without AAC decoding. The artifact verifier requires both, and E2E confirms playback time advances on both the M4A and fallback MP3 paths.
- The 20/10 garden does not load or display couple photos. Approved memory images remain unchanged and available to their existing routes.

## Acceptance and verification

- [x] One event card and one lazy `/october-20` route; CTA is “Xem khu vườn của chúng ta”.
- [x] Original letter hash/byte count is covered by the focused contract test and Pages artifact verifier.
- [x] Seven unique hotspot IDs, deterministic clear rose beds, empty-bench picking, camera limits, teardown, reduced motion, fauna licensing and no build mode are covered by focused tests.
- [x] `/events` → letter → scene → camera controls and all seven actions → reopen letter → return to the same garden; local music starts at entry and turns off and on from the visitor controls.
- [x] Direct route refresh at `/october-20` and at production `/hung-quynh-our-story/october-20`, including the letter fetch and garden entry; WebGL fallback, reduced motion, and no horizontal overflow at 390×844 and 360×740.
- [x] Visual review at 1440×900, 1366×768, 390×844 and 360×740 confirms the bench remains clear in the garden composition.
- [x] `npm test` passes 57/57; `npm run check:scripts` passes; `npm run build:pages` succeeds. The Pages verifier checks 1,520 asset references, byte-perfect letters, absence of all removed character/guitar GLBs, the remaining fauna models and both garden audio formats.
- [x] October 20 E2E passes in desktop and mobile projects (10 passed, 2 skipped by viewport-specific test guards). It confirms the bench dialog, no character model requests, music playback/fallback, reduced-motion behavior, WebGL fallback and no horizontal overflow.
- [x] Screenshots reviewed at 1440×900, 1366×768, 390×844 and 360×740; the bench is empty and the path and garden layout remain clear.
- [ ] Full-repository E2E is not fully green on this checkout: 150 passed, 17 skipped, 7 failed. The failures are in non-October-20 Miss You/Museum cases; examples include a Miss You playback button that remains “Tạm dừng nhạc”, Museum visitor pool expected as 30 but rendered as 12, and a mobile help-button locator matching two controls. October 20 cases all passed.

Run Playwright with an output directory outside the workspace so the existing `test-results/` content remains untouched. The E2E suite is serialized because the project exercises multiple GPU-heavy Three.js scenes:

```bash
npm run test:e2e -- --output=/tmp/october-20-playwright-artifacts
```

GitHub Pages remains public. A successful local build verifies the static artifact; it does not indicate deployment.
