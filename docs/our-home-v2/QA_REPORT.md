# Our Home 3D — QA report

**Date:** 19 October 2026 (Asia/Bangkok)

**Scope:** Current local working tree; no push or deployment was performed.

**Runtime:** Angular standalone + Three.js 0.180.0; Node.js 22.23.3; Playwright 1.62.1; Chromium 151.0.7922.34.

## Gate results

| Gate | Result | Evidence |
| --- | --- | --- |
| A — Reference audit | **PASS** | Six source WebP references and hashes remain intact; manifest validates 226 objects, six rooms, nine main fixtures and 18 actions. |
| B — Spatial integrity | **PASS** | The connected house keeps six room zones and six traversable portals. Contract tests and E2E confirm the shared house instance, portal visibility, navigation and all 48 room/viewport combinations. |
| C — Visual fidelity | **PARTIAL** | Warmer color, textured materials, fuller plants, rounded/separated upholstery, roof detail and fixture glow bring the render closer to the references. The hand-built model is still visibly simpler and more low-poly than the detailed source illustrations; photorealistic fidelity is not achieved. Hidden geometry cannot be recovered from the 2.5D reference renders alone. See the six comparisons and contact sheet. |
| D — Lighting | **PARTIAL** | All nine main fixtures have on/off captures and every pair changes visible pixels. Warm fill, ACES tone mapping and cached VSM shadows improve the room light. Physical light values and falloff have not been calibrated against the source art on a target display. |
| E — UX and performance | **PARTIAL** | Unit and full Our Home E2E suites pass; the desktop viewport matrix covers 320–1440 px. No physical-device FPS, GPU/memory profile or 20-cycle route/resource-leak check has been run. |
| F — Release | **NOT RUN** | Production Pages artifact built locally and verified. No push or deploy was performed, so this report does not establish that the latest model is live. |

## Verification matrix

| Check | Result |
| --- | --- |
| `npm test` | **PASS** — 44/44 tests. |
| `npm run check:scripts` | **PASS**. |
| `npm run check:house-manifest` | **PASS** — 226 objects across six rooms; 17 light/environment sources including nine main fixtures; 18 mapped actions; six hashed references. |
| `npm run our-home:visual-qa` | **PASS** — six room comparisons, eight overview angles, four interaction lamp states, nine main-fixture on/off pairs and two mobile views. |
| `npx playwright test e2e/our-home.spec.ts --workers=1 --reporter=line` | **PASS** — 29 passed, 5 skipped, 0 failed; 7.8 minutes. The skips are project-specific desktop/mobile cases. |
| Desktop camera and viewport regressions | **PASS** — connected-house camera test and 8-size × 6-room viewport test pass individually; the viewport case now has a 180-second allowance for software WebGL. |
| `npm run build:pages` | **PASS** — production build and integrated artifact verification succeeded under `/hung-quynh-our-story/`; 1,520 references checked, letter hash verified, original-resolution memory photos excluded. |
| `git diff --check` | **PASS**. |

The production build reports the existing component stylesheet budget warnings for LOVE TREASURE (19.99 kB vs 12 kB) and LOVE FIGHT (19.09 kB vs 12 kB). No new dependency was added. The Our Home lazy chunk is 210.03 kB raw / 53.40 kB estimated transfer; the shared Three.js chunk is 578.44 kB raw / 121.38 kB estimated transfer.

## Visual evidence

- Six current renders: `screenshots/render/our-home-final-{entrance,living,kitchen,study,bedroom,balcony}.png`
- Source/current side-by-side and 50% overlays: `screenshots/compare/`
- Contact sheet: `screenshots/compare/reference-vs-3d-contact-sheet.webp`
- Eight overview angles: `screenshots/overview/overview-{0,45,90,135,180,225,270,315}deg.png`
- Nine fixture on/off pairs and contact sheet: `screenshots/lighting/fixture-*.webp`, `fixtures-on-off-contact-sheet.webp`
- Mobile renders: `screenshots/mobile/`

Visible-pixel changes in the nine fixture pairs were: ENT-L01 4.452%, ENT-L02 0.821%, ENT-L03 0.514%, LIV-L01 12.489%, LIV-L02 4.886%, KIT-L01 11.810%, STU-L01 17.789%, BED-L01 7.494%, BAL-L01 6.529%. These numbers show that each fixture state changes the render; they do not measure photometric accuracy.

## Rendering and performance notes

- The renderer uses ACES filmic tone mapping, warm hemisphere/directional fill, 512×512 VSM soft shadows (six blur samples desktop, four compact), and a capped DPR of 1.5 desktop / 1.25 compact.
- Static room meshes are batched by compatible geometry attributes and material, while instanced foliage and interactive objects retain their behavior. Camera transitions render once per frame instead of drawing an extra pre-transition frame.
- The model and its textures are generated from original Three.js geometry and local Canvas textures. No external model, texture URL, or new package was added; Three.js is already a project dependency under its MIT license.
- The local route is `http://127.0.0.1:4200/our-home/`. A successful local build does not prove GitHub Pages deployment or a physical-device experience.
- All content included in GitHub Pages is public. The route has no authentication; local progress is not access control.

## Remaining work

The user requested a more vivid and realistic model. This pass improves materials, lighting, shadows, foliage and scene performance, but the result remains a cozy, handcrafted low-poly interpretation rather than a photorealistic match. To close Gate C, the scene needs higher-detail authored 3D assets and richer texture maps based on approved references; hidden surfaces will still require artistic inference. Physical-device profiling and final visual sign-off also remain outstanding. Push and deployment were not authorized.
