# Our Home 3D — QA report

**Date:** 19 October 2026 (Asia/Bangkok)

**Scope:** Current local working tree; no push or deployment was performed.

**Runtime:** Angular standalone + Three.js 0.180.0; Node.js 22.23.3; Playwright 1.62.1; Chromium 151.0.7922.34.

## Gate results

| Gate | Result | Evidence |
| --- | --- | --- |
| A — Reference audit | **PASS** | Six source WebP references and hashes remain intact; manifest validates 226 objects, six rooms, nine main fixtures and 18 actions. |
| B — Spatial integrity | **PARTIAL** | The manifest and unit contracts confirm six room zones, six portals and 18 actions. The current E2E run includes failures in camera/control interactions and delayed scene availability, so the full shared-house interaction gate is not signed off. |
| C — Visual fidelity | **PARTIAL** | Warmer light, veined foliage, rounded upholstery, a woven upholstery bump map, floral rug color/height maps, and quilted duvet maps add visible material detail. The hand-built geometry remains simpler and more low-poly than the approved illustrations; photorealistic fidelity is not achieved. Hidden geometry still requires artistic inference. See the updated room comparisons and contact sheet. |
| D — Lighting | **PARTIAL** | All nine main fixtures have on/off captures and every pair changes visible pixels. Warm fill, ACES tone mapping and cached VSM shadows improve the room light. Physical light values and falloff have not been calibrated against the source art on a target display. |
| E — UX and performance | **PARTIAL** | Unit/contract tests pass. The latest Our Home E2E run has 21 passes, 8 failures and 5 project-specific skips; the failures include missing scene/control selectors during route startup or view changes. No physical-device FPS, GPU/memory profile or 20-cycle route/resource-leak check has been run. |
| F — Release | **LOCAL ARTIFACT PASS; LIVE RELEASE NOT RUN** | Production Pages artifact built and verified locally. No push or deploy was performed, so the latest model is not confirmed live. |

## Verification matrix

| Check | Result |
| --- | --- |
| `npm test` | **PASS** — 44/44 tests. |
| `npm run check:scripts` | **PASS**. |
| `npm run check:house-manifest` | **PASS** — 226 objects across six rooms; 17 light/environment sources including nine main fixtures; 18 mapped actions; six hashed references. |
| `npm run our-home:visual-qa` | **PASS** — six room comparisons, eight overview angles, four interaction lamp states, nine main-fixture on/off pairs and two mobile views. The capture waits for the new rug and duvet color maps to finish loading. |
| `npx playwright test e2e/our-home.spec.ts --workers=1 --reporter=line` | **PARTIAL** — 21 passed, 8 failed, 5 skipped (34 total, 8.6 minutes). A serial rerun of the welcome-state case also failed while waiting for `.scene-stage`; trace inspection shows the stage appears after that assertion times out. |
| `npx ng build --configuration development` | **PASS**. |
| `npm run build:pages` | **PASS** — production build and integrated artifact verification succeeded under `/hung-quynh-our-story/`; 1,520 references checked, letter hash verified, new Our Home textures present, original-resolution memory photos excluded. |
| `git diff --check` | **PASS** after the final documentation update. |

The production build reports the existing component stylesheet budget warnings for LOVE TREASURE (19.99 kB vs 12 kB) and LOVE FIGHT (19.09 kB vs 12 kB). No new dependency was added. The Our Home lazy chunk is 219.24 kB raw / 56.10 kB estimated transfer; the shared Three.js chunk is 578.44 kB raw / 121.41 kB estimated transfer.

## Visual evidence

- Six current renders: `screenshots/render/our-home-final-{entrance,living,kitchen,study,bedroom,balcony}.png`
- Source/current side-by-side and 50% overlays: `screenshots/compare/`
- Contact sheet: `screenshots/compare/reference-vs-3d-contact-sheet.webp`
- Eight overview angles: `screenshots/overview/overview-{0,45,90,135,180,225,270,315}deg.png`
- Nine fixture on/off pairs and contact sheet: `screenshots/lighting/fixture-*.webp`, `fixtures-on-off-contact-sheet.webp`
- Mobile renders: `screenshots/mobile/`

Visible-pixel changes in the latest nine fixture pairs were: ENT-L01 3.705%, ENT-L02 0.731%, ENT-L03 0.538%, LIV-L01 10.752%, LIV-L02 4.451%, KIT-L01 8.770%, STU-L01 16.953%, BED-L01 6.514%, BAL-L01 6.369%. These numbers show that each fixture state changes the render; they do not measure photometric accuracy.

## Rendering and performance notes

- The renderer uses ACES filmic tone mapping at 1.18 exposure, warm hemisphere fill at 1.3 and directional fill at 1.15, 512×512 VSM soft shadows (six blur samples desktop, four compact), and a capped DPR of 1.5 desktop / 1.25 compact.
- Static room meshes are batched by compatible geometry attributes and material, while instanced foliage and interactive objects retain their behavior. Camera transitions render once per frame instead of drawing an extra pre-transition frame.
- The model uses original Three.js geometry, local Canvas textures and local WebP material maps. The 384×384 upholstery bump map is about 52 KB; the 512×512 rose floral rug diffuse/height pair is about 178 KB; the 512×512 quilted duvet pair is about 121 KB. All material URLs are base-aware and locally served. No external model, texture URL, or new package was added; Three.js is already a project dependency under its MIT license.
- The local route is `http://127.0.0.1:4200/our-home/`. A successful local build does not prove GitHub Pages deployment or a physical-device experience.
- All content included in GitHub Pages is public. The route has no authentication; local progress is not access control.

## Remaining work

The user requested a more vivid, realistic model with color and lighting close to the approved images. This pass improves tactile materials, lighting, shadows and foliage, but the result remains a handcrafted low-poly interpretation rather than a photorealistic match. To close Gate C, the scene needs higher-detail authored 3D assets and per-room lighting calibration; hidden surfaces will still require artistic inference. Physical-device profiling and final visual sign-off also remain outstanding. Push and deployment were not authorized.
