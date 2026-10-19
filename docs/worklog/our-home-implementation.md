# Our Home implementation worklog

## PHASE 0 — Baseline and scope

- Date: 2026-10-13 (Asia/Bangkok)
- Branch: `main`
- Baseline commit: `40d35ea feat(miss-you): implement autoplay functionality for music player with manual fallback`
- Initial worktree: one existing user change, `?? docs/tasks/HUNG_QUYNH_OUR_HOME_IMPLEMENTATION_PLAN.md`; kept in place and unchanged.
- Requested outcome: implement the P0 Our Home experience at `/our-home` from the supplied plan.
- In scope: lazy route, six rooms, room hotspots and navigation, room copy and five letters, real memory photos through `MemoryService` and `PhotoViewerComponent`, Vietnam/Japan clocks, validated local progress, skip-able finale, reduced motion, responsive and keyboard support, focused contract/E2E coverage, Pages build verification.
- Out of scope: P1/P2 polish, private hosting or backend, copying/changing Miss You content, changes to Museum/LOVE FIGHT, an Event Hub card (Hùng chose a direct link), commit, push, deploy, and QR creation (not authorized for now).
- Baseline asset gap: no Our Home artwork or curated photo IDs existed. The repo already had five public music tracks with Hùng's public-use approval recorded in the 2026-10-10 Miss You worklog, but the initial Our Home implementation did not connect them. The initial version added six project-authored SVG room illustrations, a four-photo selection, and a gesture-gated room music player. Hùng approved the welcome, five letters, final message, the original scenes, and four selected photos for public release. No Hùng voice recording was supplied.
- Photo source: use a deterministic slice of existing `MemoryService.getAllImageMedia()`; do not copy source media or edit generated memory files.
- Route impact: `/our-home` and its lazy route registration. `AppComponent` hides the shared footer only while the `/our-home` chunk is loading, then restores it after navigation; a local CLS probe showed this removes a footer shift without changing other routes. Event Hub content, Museum, LOVE FIGHT, Miss You, and GitHub Pages configuration are unchanged.

### Baseline commands

| Command | Result | Notes |
| --- | --- | --- |
| `node --version` | PASS | `v22.23.3`, meets project requirement. |
| `npm ci` | PASS | Installed lockfile dependencies; npm reported 11 audit advisories (3 moderate, 5 high, 3 critical). No audit fix was applied. |
| `npm run check:scripts` | PASS | All listed script syntax checks passed. |
| `npm test` before `npm ci` | BLOCKED | `heic-convert` was absent from `node_modules`; no tests ran. |
| `npm test` after `npm ci` | PASS | 26 tests passed, 0 failed. Media preparation generated variants for 349 images. |
| `npm run build:pages` | PASS | Build and artifact verification passed; 1520 asset references verified, letter hash intact, no original images deployed. Two existing component CSS budget warnings were reported for LOVE TREASURE and LOVE FIGHT. |

### Baseline source map and risks

- Route ownership: `src/app/app.routes.ts`; standalone lazy pages; no existing Our Home feature.
- Shared frame: `src/app/app.component.ts`; keep current header/footer behavior.
- Memory integration: `MemoryService.getAllImageMedia()` returns generated responsive media; `PhotoViewerComponent` supplies native dialog, keyboard, swipe, focus restore, and cleanup.
- Date precedent: `features/miss-you/days-apart.ts` uses IANA time zones; Our Home will use independent Japan/Vietnam clock logic.
- Pages: base href `/hung-quynh-our-story/`, static `404.html` fallback and artifact verifier are already in place; no Pages configuration changes are needed.
- Main risks: all static content and media in Pages are public; the existing public music catalog is available only after a user gesture, and no Hùng voice recording exists; generated media preparation is CPU intensive and may rewrite ignored output. Production deployment remains unapproved.

### Baseline verification evidence

- Initial `git status --short` showed only the untracked plan file.
- `npm run check:scripts`: exit 0.
- `npm test`: exit 0 after dependencies were installed; 26/26 passing.
- `npm run build:pages`: exit 0; artifact verifier reported `Static artifact OK: 1520 asset references verified; letter hash verified; no original images deployed.`
- Generated `src/app/generated/memories.generated.ts` had no diff after the baseline build.

## PHASES 1–13 — Local implementation and QA

- Date completed: 2026-10-14 (Asia/Bangkok).
- Local P0 route, interaction, storage, accessibility, asset-fallback, and test work is implemented. Hùng approved the welcome, five letters, final message, original SVG art, and four selected photos. Phase 14 production actions remain deferred because Hùng chose direct-link sharing and did not authorize publishing.

| Requirement | Implementation | Evidence/result |
| --- | --- | --- |
| Typed rooms, actions, progress, and content | `src/app/features/our-home/models/our-home.model.ts`; `content/room-map.content.ts`, `house-copy.content.ts`, `letters.content.ts` | Contract tests confirm six rooms, 18 unique in-bounds hotspots, known payloads, five letter IDs, and final-letter content. The approved letters and finale are shown without draft warnings. |
| Six house scenes with honest fallback | `public/our-home/rooms/*.svg`; `components/house-scene.component.ts/.scss`; `public/our-home/README-assets.md` | Six original, locally served SVGs, 1.9–2.25 KB each (12,368 bytes total); no external references or scripts. The current room loads directly; after idle, one adjacent room gets a base-aware `rel=prefetch` image hint. The 800:520 artwork, stage, and hotspot coordinates stay aligned at every target width; E2E verifies all load and that controls continue when requests fail. |
| Lazy route and scene shell | `src/app/app.routes.ts`; `our-home.page.ts/.scss` | Direct `/our-home` browser flow passes. The latest production output contains a lazy `our-home-page` chunk (80.31 KB raw; estimated 19.03 KB transfer after idle prefetch and the contrast adjustment). No Three.js or Phaser import was added to that route. |
| Entrance and free navigation | `room-map.content.ts`; `components/room-navigation.component.ts`; page intro handlers | First visit darkens the entrance, the greeting fades the overlay, then entry opens the living room. Reduced motion skips the wake animation. The skip path remains available; all rooms can be selected directly, touch swipes move to adjacent rooms, and left/right arrows move among focused room controls. Scene art fades and slides in after each load. |
| Memory gallery and photo viewer | `content/photo-selection.ts`; `our-home.page.ts` | Uses four explicit existing IDs from the relationship-start date, without copying source photos, and reuses `PhotoViewerComponent`. Hùng approved IDs 3745, 7226, 7230, and 7235 (elevator and photo-booth couple portraits) for public release. Failed image requests show a fallback. |
| Kitchen, study, lights, and clocks | `house-copy.content.ts`; `services/house-time.*`; `components/two-clocks.component.ts` | Tea and lamp interactions, Japan date, IANA Japan/Vietnam clocks and mood boundaries are covered by unit/E2E checks. No study timetable or weather is fabricated. |
| Five letters, replayable gift, and local progress | `content/letters.content.ts`; `components/final-gift.component.ts`; `services/our-home-progress.service.ts` | All five approved letters reopen; gift is available at 0/5, highlights after 4/5 without locking, animates the lid and five light particles, and includes replay/home/Event Hub/timeline actions. Storage schema, duplicate/unknown IDs, refresh, blocked storage, and reset behavior are covered. |
| Accessibility and small-screen behavior | `house-scene.component.scss`; `house-dialog.component.ts`; page/component styles | Keyboard, Escape, roving arrow navigation, focus trapping/restoration, backdrop dismissal, 200% text scaling, reduced motion, safe-area dialog sizing, no horizontal overflow, adjacent-room touch swipe and non-overlapping >=44 px hotspots pass. Uncollected stamp text uses the shared muted-text token; its measured contrast is 5.31:1 against the paper surface. Hotspots have a soft slow glow; letters unfold, tea steams, the pillow gives a one-shot hug, and the finale sends five hearts. Those effects stop under reduced motion. The desktop matrix covers 320, 360, 375, 390, 768, 1024, 1366, and 1440 px, and also verifies the art/stage ratio; mobile runs the interaction flows separately. A 320 px visual audit found and fixed the prior 4:3 mobile crop plus several hotspot/object mismatches. |
| Automated verification and Pages artifact | `test/our-home-content.test.mjs`; `e2e/our-home.spec.ts` | Results below. Production artifact includes all six SVGs at `dist/our-story/our-home/rooms/`. |

### Implemented room actions

| Room | Hotspots / actions |
| --- | --- |
| Entrance | door → living, nameplate copy, mailbox copy |
| Living room | photo gallery, sofa comfort copy, record-player playlist using the existing public `MUSIC_TRACKS` catalog |
| Kitchen | tea reveal, refrigerator note, two-plate copy |
| Study | desk lamp toggle, encouragement copy, window copy |
| Bedroom | five-letter chooser, pillow reveal, night-lamp toggle |
| Balcony | moon reveal, two clocks, empty-chair copy |

### Approved photo set

These four approved IDs make up the gallery selection; all are from 2026-01-04 (the configured relationship start date). A temporary contact sheet was used locally to inspect the full 15-image date group; it was kept outside the repository and removed after review.

| ID | Selected image |
| --- | --- |
| `2026-01-04-img-3745` | Couple portrait in an elevator |
| `2026-01-04-img-7226` | Themed photo-booth portrait |
| `2026-01-04-img-7230` | Wider elevator portrait |
| `2026-01-04-img-7235` | Playful photo-booth pose |

The selector excludes the two pre-relationship solo photos and avoids the ring closeups. Hùng approved this selection for public release.

### Final verification

| Command | Result | Notes |
| --- | --- | --- |
| `npm test` | PASS | 35 tests passed, 0 failed after adding the contrast contract for uncollected stamp labels. |
| `npx playwright test e2e/our-home.spec.ts --reporter=line` | PASS | Final route-suite run: 28 passed, 2 skipped across desktop/mobile. The skips are the desktop copy of touch-only swipe and mobile copy of the desktop viewport matrix. It covers keyboard/touch entry, one-room idle prefetch with base-path resolution, reduced motion, swipe and arrow navigation, minute-boundary and visibility-return clock updates, hotspot glow, tea/pillow/letter/gift motion, music lifecycle, and the 800:520 stage/art ratio across the viewport matrix. |
| `npm run check:scripts` | PASS | Re-run after the static-host font-path fix; all repository script syntax checks passed. |
| `npm run build:pages` | PASS | Rebuilt after the final contrast adjustment. Static-host preparation rewrites HTML and emitted CSS before making the 404 fallback; artifact verification rejects remaining root-relative font URLs. Production base path retained; 1520 references, letter hash intact, no original images deployed, and all six Our Home SVG files present. |
| `npm run verify:artifact` | PASS | The final `npm run build:pages` ran the verifier; 1520 references, letter hash intact, no original images deployed, and the six room SVGs present. |
| `git diff --check` | PASS | No whitespace errors. |
| `npm run test:e2e -- --reporter=line` | PARTIAL | Final full run after prefetch and contrast updates: 135 passed, 15 failed, 12 skipped (162 total, 4 workers). All 30 Our Home desktop/mobile cases passed apart from the two expected project-specific skips. Failures are in Miss You, Museum, Origami/Unsaid, and LOVE FIGHT; the baseline comparison and serial reruns below classify recurring and load-sensitive results. |

The latest full E2E run's 15 failures were: Miss You reduced-motion (desktop/mobile); Museum Event Hub entry (desktop/mobile), photo catalog (desktop/mobile), audio/HUD (desktop/mobile), dialogue bubbles (desktop/mobile), visitor/texture budget (desktop), and mobile-control sizing (mobile); Origami reduced-motion (desktop); and Event Hub → LOVE FIGHT navigation (desktop/mobile). No Our Home test failed. A baseline comparison on untouched commit `40d35ea` ran the same 18 selected test/project cases in a temporary detached worktree using its own `ng serve` and the existing generated media. Baseline reported 15 failed and 3 skipped; the current tree reported 12 failed, 3 passed, and 3 skipped in that selected run. That comparison established that recurring Miss You, Museum, and LOVE FIGHT failures predate Our Home, but it did not cover every pair in this latest full run. After earlier full runs, the additional Museum Event Hub mobile, LOVE FIGHT Event Hub mobile, and LOVE TREASURE Enter-key hold desktop pairs passed in serial reruns across both projects (6/6 passes). The Origami reduced-motion pair from the latest full run also passed when rerun serially (2/2). These results vary with full-suite load; the isolated route suite remains green.

The production build reported only the same two component CSS warnings seen at baseline: LOVE TREASURE (19.99 KB against a 12 KB budget) and LOVE FIGHT (19.09 KB against a 12 KB budget). The new Our Home scene stylesheet is below budget and produced no new CSS warning. The final Our Home lazy chunk is 80.31 KB raw / 19.03 KB estimated transfer; initial bundles are 292.34 KB raw / 78.29 KB estimated transfer. The six scene SVGs total 12,368 bytes; the largest is 2,251 bytes. The player uses existing MP3s and loads no audio in the initial route.

### Local performance probe

A temporary Playwright `PerformanceObserver` probe on Chromium through `ng serve` at 390×844 measured LCP 1.05 s and CLS 0.019 after the route-aware footer loading state. Before that state, CLS was 0.215; the large shift source was the shared footer appearing before the lazy page and moving below the viewport. The remaining CLS entries came from the welcome/control/scene layout during rendering.

A first 4G-throttled artifact probe exposed a real deployment-path issue: font URLs in the HTML's inline critical CSS still pointed to `/fonts/`, although emitted external CSS was already rewritten. `scripts/prepare-static-host.mjs` now rewrites root-relative font URLs in both HTML and emitted styles before copying the prepared HTML to `404.html`, and `scripts/verify-static-artifact.mjs` checks that neither HTML nor CSS contains root-relative font URLs. The final artifact was tested in Chromium at 390×844 with cache disabled, 150 ms RTT, 1.6 Mbps down, and 750 Kbps up, with gzip enabled for HTML/CSS/JS/SVG. After the base-aware idle-prefetch implementation, the rerun measured LCP at 1.888 s and CLS at 0.01975; the living-room art response completed about 344 ms after skipping the welcome, and all four selected gallery images decoded by 5.449 s from navigation. The correct Pages-style server returned the expected 404 document for the direct route while serving real scene/gallery assets under `/hung-quynh-our-story/`; Angular rendered the route with no failed asset requests or page errors. A separate 320 px visual audit confirmed the full artwork remains visible and hotspots align with the named objects. A separate real-media smoke loaded the first catalog MP3 only after the Play click, received HTTP 200 under the Pages base path, decoded 215.2 seconds of duration, and closed/released the audio element after Escape. These are local Chromium measurements, not a Lighthouse run, physical-device test, or evidence from live GitHub Pages.

### Follow-up 2.5D visual pass (2026-10-14)

After comparing the first implementation with the supplied reference, the initial SVG scenes read as flat front views. This follow-up replaces them in the primary path with six original isometric cutaway dioramas and keeps each original SVG as a local error fallback. The square WebPs are 1024 × 1024 at quality 82 and total 666,956 bytes; each is below 136 KB. They were generated with the built-in image-generation tool from the provided bedroom image as a camera/style reference, with distinct room prompts for the cottage entrance, living room, kitchen, study, bedroom, and balcony. No image service is called at runtime, and the feature still has no 3D/game engine dependency.

The scene stage and art now use a square ratio. The 18 hotspot positions were realigned to visible objects. The entrance greeting is positioned over the darkened house scene, and the scene appears before navigation, progress, and utility controls so the home is visible in the first mobile viewport. WebP artwork loads at high priority and falls back to SVG, then to the existing CSS scene if both files fail. `verify-static-artifact.mjs` now requires all twelve local room assets in the Pages output.

| Follow-up verification | Result | Evidence |
| --- | --- | --- |
| `npm test` | PASS | 35 tests passed, 0 failed; the art contract checks actual WebP signatures and a total image budget below 800 KB. |
| `npx playwright test e2e/our-home.spec.ts --reporter=line` | PASS | 28 passed, 2 expected desktop/mobile skips. It additionally checks that the entrance stage intersects the first viewport. The 320–1440 px hotspot matrix passes with the square stage. |
| `npm run check:scripts` | PASS | Static-host and artifact scripts parse successfully. |
| `npm run build:pages` | PASS | Production build retained `/hung-quynh-our-story/`; verifier checked 1520 memory references, the letter hash, and all six WebP scenes plus six SVG fallbacks. The Our Home lazy chunk is 81.44 KB raw / 19.13 KB estimated transfer. |
| 4G artifact probe at 390 × 844 | PASS | Cache disabled, 150 ms RTT, 1.6 Mbps down / 750 Kbps up, gzip. Direct route received the expected 404 fallback document and Angular rendered `/hung-quynh-our-story/our-home`. LCP candidate (H1) was 2.084 s, CLS was 0.00022, entrance WebP transferred 135,670 bytes and completed at 3.249 s from navigation; no failed requests or page errors. |
| 320 × 780 browser layout audit | PASS | Stage spans y=250–548, and the complete welcome card plus both buttons fit inside the stage. |

The follow-up is recorded in a local commit after the original feature commit `a451568`; it has not been pushed or deployed. The published Pages version had not been checked at that point.

### Follow-up: rotatable 3D rooms (2026-10-14)

After the 2.5D pass, Hùng clarified that he wanted the house to feel like a game scene and asked for a model he could rotate through a full 360°. He explicitly allowed free libraries. The route now builds each of its six rooms from original low-poly Three.js geometry: floor, cutaway walls, furniture, lamps, frames, clocks, plants and room-specific objects. Existing `three@0.180.0` was already a project dependency for Museum, so no package was installed. `OrbitControls` is used from the official Three.js addon with unrestricted horizontal orbit, bounded vertical tilt, zoom, 45° buttons, and a reset button. Dragging rotates the view; raycasting opens a room action when its actual 3D object is touched. The three accessible room actions remain visible below the scene for keyboard use and when an object is turned away. The scene does not autoplay or run a continuous animation loop, and it falls back to the existing WebP → SVG → CSS art if WebGL or artwork is unavailable. Old 2D hotspot coordinates were removed from room data because the camera now projects anchors from the 3D models.

Three.js carries the MIT license; the production artifact includes Angular's generated `3rdpartylicenses.txt`. No external model, texture, or runtime asset URL was added. See the [OrbitControls documentation](https://threejs.org/docs/pages/OrbitControls.html) and the [Three.js license](https://github.com/mrdoob/three.js/blob/dev/LICENSE).

| Verification | Result | Evidence |
| --- | --- | --- |
| `npx ng build --configuration development --base-href /hung-quynh-our-story/` | PASS | Angular compiled the standalone route, procedural room builder, Three.js controls and template. |
| `npm run build:pages` | PASS | Production static build and artifact verifier passed: `/hung-quynh-our-story/` base path, 1,520 asset references, letter hash, no original images. Existing CSS budget warnings remain limited to LOVE TREASURE and LOVE FIGHT. Initial output is 292.59 KB raw / 78.35 KB estimated transfer; Our Home route chunk is 118.82 KB / 28.15 KB, plus the shared Three.js chunk at 545.68 KB / 113.54 KB. |
| Manual Chromium preview at 390 × 844 | PASS | WebGL status `ready`; camera changed from 0° to 45° and reset to 0°; dragging moved the view; clicking the sofa in the 3D scene opened its dialog; the accessible tea action worked. No page errors or failed requests occurred. |
| Forced WebGL failure with room images blocked | PASS | Existing CSS fallback appeared and the room action buttons remained usable. |
| `git diff --check` | PASS | No whitespace errors. |
| Automated tests | NOT RUN | Existing Our Home unit/E2E contracts were updated for the 3D scene but were not run in this follow-up. |

The browser preview is a local Chromium emulation, not a physical-device check. A successful local build does not establish that GitHub Pages has deployed the 3D version.

### Follow-up: visual-detail pass for the 3D rooms (2026-10-14)

Hùng asked for the six models to show the objects in the approved room references more accurately and completely. The procedural builder now composes each room from denser, room-specific geometry: the entrance has a tiled gable roof, timbered doorway, windows, porch, mailbox, path and flower beds; the living room has framed pictures, a layered sofa and throw, record player, book shelves, armchair and patterned rug; the kitchen has an L-shaped counter, sink and faucet, tiled backsplash, stove and hood, hanging utensils, fridge note and two place settings; the study has night window and curtains, a pinned corkboard, desk journal, task lamp, shelves and reading corner; the bedroom has a layered quilted bed, three pillows, dresser, keepsake box, shelves, prints and pouf; and the open balcony has a dusk skyline, crescent, wicker chair, round clock table, flowers and a fairy-lit shrub.

Canvas textures are generated locally for the roof tiles, wall art, windows, rugs and city view. The camera target is chosen per room so the taller entrance and open balcony fit the square stage. Once the welcome flow is complete, its card no longer obscures the entrance. Room swaps now dispose of unique geometries, materials and their textures without repeatedly disposing shared cached materials. The existing three room actions and hotspot IDs remain available.

| Verification | Result | Evidence |
| --- | --- | --- |
| `npm run build:pages` | PASS | Production Pages build and artifact verifier completed with the expected `/hung-quynh-our-story/` base, 1,520 memory references and unchanged letter hash. Our Home lazy chunk is 145.21 KB raw / 36.43 KB estimated transfer; shared Three.js chunk is 545.68 KB / 113.47 KB. The only emitted CSS budget warnings are the existing LOVE FIGHT and LOVE TREASURE styles. Media preparation generated variants for 349 images; no stale variants were removed, and the generated memory index left no tracked diff. |
| Manual Chromium preview at 390 × 844 | PASS | All six models reached WebGL `ready`, exposed three room actions, and produced no page errors or failed requests. The 45° rotate control updated the view to 45°. The completed welcome card is absent when revisiting the entrance. Each room was captured and visually inspected. |
| `git diff --check` | PASS | No whitespace errors. |
| Automated tests | NOT RUN | No unit or E2E suite was run for this visual pass. |

The new 3D preview is a local Chromium emulation, not a physical-device check. A read-only check of the previously published Pages site found the root URL returned HTTP 200. The direct `/our-home` route returned the expected GitHub Pages `404.html` fallback with HTTP 404, then Angular rendered the Our Home page and WebGL scene (`ready`) without page errors. That public site predates this local visual-detail pass; the changes below are not deployed.

### Phase 14 publication gate and remaining work

- Phase 14 status: Hùng approved the welcome, five letters, final message, original SVG scenes, and four selected photos. He chose to share a direct link, so no Event Hub card was added. Existing public music catalog tracks are available in the Our Home player under the earlier public-use approval record. The initial implementation and 3D follow-ups are committed locally; the visual-detail pass has not been pushed or deployed. No voice recording is included.
- The record-player uses the existing five-track public catalog, whose public-use approval is recorded in the existing Miss You worklog. It requires a play gesture, uses `preload="none"`, persists mute preference, and pauses/releases the source when its dialog or route closes. No Hùng voice recording is included. There is no new Event Hub card. The project remains a static public site; browser-local progress is not access control, and any shipped asset/content is public.
- P1/P2 are deferred: character/chibi animation, real voice, seasonal themes, mini-game, and shareable room query state. No backend or new dependency was added; Our Home reuses the project's existing Three.js dependency.
- The implementation plan file was user-provided and remains unchanged. No push or deployment of the visual-detail pass was made. The existing public site is reachable at `https://daovanhung-dev.github.io/hung-quynh-our-story/`; its `/our-home` browser route uses the static-host fallback and renders client-side. A local Pages build does not prove the new visual-detail pass has been deployed.

### Editing and rollback notes

- Hùng can revise the copy in `content/house-copy.content.ts` and `content/letters.content.ts`, change the approved photo IDs in `content/photo-selection.ts`, and replace project-owned art under `public/our-home/rooms/` while preserving the square stage and hotspot-safe composition.
- To add a room, update `HouseRoomId`, `room-map.content.ts`, add primary and fallback scene art, update the asset contract and the E2E room matrix, then rerun the documented checks.
- To revert this implementation after it is committed, use `git revert <commit-sha>`. The supplied plan remains outside that commit; retain or separately edit this worklog as desired.

### Follow-up: warmer, more detailed 3D presentation (2026-10-19)

Hùng clarified that the 3D house should feel vivid and approach the colors and lighting in the approved room images. This pass improved the existing handcrafted model without adding a new runtime dependency or external asset: warmer ACES lighting, cached soft VSM shadows, more visible plaster/wood/fabric textures, fuller foliage, layered sofa cushions and a draped throw. The source reference WebPs and their hashes remain unchanged. Static mesh batching now preserves instanced plants and keeps interactive meshes separate; camera transitions draw once per frame. Desktop shadows use a 512×512 map with six blur samples (four on compact viewports) to retain the soft look at lower cost.

The current model still reads as a cozy low-poly interpretation and does not yet match the detailed reference illustrations at high fidelity. The source images are 2.5D, so hidden surfaces need artistic inference. A later fidelity pass needs authored high-detail 3D models and richer texture maps. Physical-device performance and final visual sign-off remain outstanding.

| Requirement | Implementation | Evidence/result |
| --- | --- | --- |
| Richer color, materials and light | `components/house-scene.component.ts`, `components/create-unified-house.ts`, `components/house-3d-room.ts` | ACES filmic tone mapping, warm hemisphere/key light, VSM soft shadows, textured plaster/wood/fabric, double-sided woven cloth, fuller plants, rounded sofa cushions and throw. All nine main fixtures have before/after captures. |
| Keep rotation and room changes responsive | `components/house-scene.component.ts`, `components/create-unified-house.ts`, `components/house-3d-room.ts` | Compatible static meshes batch by geometry signature; instanced foliage is excluded from plain-mesh batching; camera updates render once per frame. The 8-width × 6-room desktop matrix passes. |
| Lighting and content contracts | `content/house-lights.content.ts`; `test/house-lights-content.test.mjs`; `test/house-layout.test.mjs`; `e2e/our-home.spec.ts` | Nine fixture on/off pairs show changed pixels; 226 object records and nine primary fixtures validate. |
| Visual QA evidence | `scripts/our-home/capture-visual-qa.mjs`; `docs/our-home-v2/screenshots/` | Captured six room comparisons, eight overview rotations, four room-lamp interactions, nine fixture pairs and two mobile views. `docs/our-home-v2/QA_REPORT.md` records the gate status and known limits. |

| Verification | Result | Evidence |
| --- | --- | --- |
| `npm test` | PASS | 44/44 tests. |
| `npm run check:scripts` | PASS | All script syntax checks passed. |
| `npm run check:house-manifest` | PASS | 226 objects, six rooms, nine main fixtures and 18 mapped actions. |
| `npm run our-home:visual-qa` | PASS | Six comparisons, eight rotations, nine fixture pairs and two mobile captures. The nine on/off changed-pixel ratios range from 0.514% to 17.789%. |
| `npx playwright test e2e/our-home.spec.ts --workers=1 --reporter=line` | PASS | 29 passed, 5 skipped, 0 failed; 7.8 minutes. |
| `npm run build:pages` | PASS | 1,520 artifact references checked, required letter hash intact, source photos excluded. Existing CSS budget warnings remain limited to LOVE TREASURE and LOVE FIGHT. |
| `git diff --check` | PASS | No whitespace errors before the final documentation update. |

The work remains local on `main`. The current direct local route is `http://127.0.0.1:4200/our-home/`. Hùng's supplementary plan file was left untouched and excluded from the commit. No push or deployment was performed. The Pages site is static and public; no application authentication was added.

### Follow-up: richer textile surfaces and current verification (2026-10-19)

Hùng reiterated that the 3D model should feel vivid and realistic, with colors and lighting close to the approved room images. This follow-up adds local 512×512 diffuse and height maps for the rose/ivory floral rugs and blush quilted duvet, while retaining the 384×384 rose upholstery bump map and procedural leaf color/vein maps. The generated rug and duvet map pairs are 178 KB and 121 KB combined; all five material assets total about 351 KB. The capture script waits for the diffuse maps before it records the source comparisons, so the evidence reflects the finished materials.

The new materials add visible textile detail in the living and bedroom renders. A final light pass raises warm fill and exposure (hemisphere 1.3, directional 1.15, ACES exposure 1.18), and scales the duvet quilting down. These refinements do not close the main geometry gap: furniture shapes and small decor remain much simpler than the approved 2.5D illustrations. Gate C stays partial. The latest E2E run also needs follow-up: 21 passed, 8 failed and 5 project-specific cases skipped; failures include stage/control selectors unavailable during route startup or camera changes. A serial rerun of the welcome-state case reproduced its timeout. The trace shows the stage appears after the assertion expires, so this run is not recorded as a pass.

| Verification | Result | Evidence |
| --- | --- | --- |
| `npm test` | PASS | 44/44 unit and content-contract tests, including WebP signatures and size limits for rug and duvet maps. |
| `npm run check:scripts` | PASS | Script syntax checks passed after adding deterministic texture-load waits to visual QA. |
| `npm run check:house-manifest` | PASS | 226 objects, six rooms, nine primary fixtures and 18 mapped actions. |
| `npm run our-home:visual-qa` | PASS | Six room comparisons, eight rotations, four interaction lamp states, nine fixture pairs and two mobile views. Fixture changed-pixel ratios range from 0.538% to 16.953%. |
| `npx ng build --configuration development` | PASS | Development Angular build completed with the updated 3D materials. |
| `npm run build:pages` | PASS | Production Pages artifact and verifier passed; 1,520 references checked, letter hash intact, generated texture files present and original-resolution memory photos excluded. |
| `npx playwright test e2e/our-home.spec.ts --workers=1 --reporter=line` | PARTIAL | 21 passed, 8 failed and 5 skipped; the welcome-state failure also reproduces in isolation. |
| `git diff --check` | PASS | No whitespace errors after final documentation edits. |

The production Our Home lazy chunk is 219.24 KB raw / 56.10 KB estimated transfer; the shared Three.js chunk is 578.44 KB / 121.41 KB. Existing stylesheet budget warnings remain limited to LOVE TREASURE and LOVE FIGHT. The work remains local on `main`; the supplied plan file and generated Playwright `test-results/` directory are not part of the intended commit. No push or deploy was performed.


### Follow-up: Blender connected-house model (2026-10-19)

Implemented the user-approved Blender plan with Blender 4.5.14 LTS. The Blender build script constructs one connected house scene with a shared root, six room zones, shell, floors, roof, portals, room-specific furnishings, 226 manifest asset IDs, 18 hotspot anchors and nine light fixtures. The editable source is 91.3 MiB under assets/; the runtime connected-house.glb is 8.3 MiB with Draco compression and punctual lights under public/. GLB node extras carry room, asset, portal, hotspot and fixture IDs so the Angular route maps existing actions without recreating room geometry procedurally. GLTFLoader and a locally copied Draco decoder load the scene once into the existing houseRoot; WebP/SVG fallback art remains available.

Visual QA exposed two export/render issues and they were corrected before the final captures: procedural wood ColorRamp output had lost its albedo in GLB, so wood colors now export as base-color factors; the room point lights were too strong for references whose light falloff is baked into the WebPs, so their contribution and the global mood lighting were reduced. Room rugs now sit above floor slabs; living-room frames, shelf, books, plants and glow orb are authored against the calibrated wall plane. The six final room renders, eight overview angles, nine fixture pairs and two mobile views are in docs/our-home-v2/screenshots/. Visual fidelity remains partial: the handcrafted low-poly forms are visibly simpler than the 2.5D illustrations, and hidden surfaces remain inferred. The current limitations are recorded in docs/our-home-v2/QA_REPORT.md.

| Verification | Result | Evidence |
| --- | --- | --- |
| npm run check:house-manifest | PASS | 226 records across six rooms; nine fixtures; 18 mapped actions; six source hashes preserved. |
| npm run check:scripts | PASS | All JavaScript scripts parse. |
| npx tsc --noEmit -p tsconfig.app.json | PASS | Angular application types compile with the GLTF/Draco loader shims. |
| npm run our-home:visual-qa | PASS | Six comparisons, eight overview angles, four lamp interaction states, nine fixture pairs and two mobile views. Fixture on/off captures changed 8.246%–43.813% of pixels. |
| Focused Our Home E2E matrix | PASS | 8 passed, 2 project-specific skips; one GLB request, retained instance, navigation, hotspot/lighting actions, fallback, mobile and reduced-motion behavior. |
| npm test | PASS | 44/44 tests. |
| npm run build:pages and npm run verify:artifact | PASS | 1,520 references and letter hash verified; compressed GLB and local Draco decoder included; Blender source excluded. Existing CSS budget warnings remain limited to LOVE FIGHT and LOVE TREASURE. |
| git diff --check | PASS | No whitespace errors before this worklog entry. |

The local build does not prove that GitHub Pages has deployed the model. At the time these checks were recorded, no push or deployment had been performed. The supplied implementation plan and pre-existing test-results/ files were left unchanged.
