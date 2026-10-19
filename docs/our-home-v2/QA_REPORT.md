# Our Home 3D — QA report

**Date:** 19 October 2026 (Asia/Bangkok)

**Scope:** Current local working tree; no push or deployment was performed.

**Runtime:** Angular standalone + Three.js 0.180.0; Node.js 22.23.3; Playwright 1.62.1; Chromium 151.0.7922.34.

## Gate results

| Gate | Result | Evidence |
| --- | --- | --- |
| A — Reference audit | **PASS** | Six source WebP references and hashes remain intact; manifest validates 226 objects, six rooms, nine main fixtures and 18 actions. |
| B — Spatial integrity | **PASS** | Six zones and portals validate; E2E confirms room navigation, overview minimap, exterior/focus views and one retained connected-house instance. |
| C — Visual fidelity | **PARTIAL** | Warm colors, softer key and fill light, room curtains, oak furniture, veined leaves, woven fabric, a floral rug and quilted duvet maps add visible material detail. The authored geometry is still much simpler and more low-poly than the six approved illustrations; photorealistic fidelity is not achieved. See the current comparisons and contact sheet. |
| D — Lighting | **PARTIAL** | All nine main fixtures have on/off captures and each pair changes visible pixels. Warm fill, ACES tone mapping and VSM shadows improve the room light, but photometric accuracy has not been calibrated against the baked source art on a target display. |
| E — UX and performance | **PASS WITH LIMITS** | Unit contracts pass 44/44; the final Our Home E2E run passes 29 tests with five project-specific skips. Static artwork remains available while Three.js builds. No physical-device FPS, GPU/memory profile or 20-cycle route/resource-leak check has been run. |
| F — Release | **LOCAL ARTIFACT PASS; LIVE RELEASE NOT RUN** | Production Pages artifact built and verified locally. No push or deploy was performed, so the latest model is not confirmed live. |

## Verification matrix

| Check | Result |
| --- | --- |
| `npm test` | **PASS** — 44/44 tests. |
| `npm run check:scripts` | **PASS**. |
| `npm run check:house-manifest` | **PASS** — 226 objects across six rooms; 17 light/environment sources including nine main fixtures; 18 mapped actions; six hashed references. |
| `npm run our-home:visual-qa` | **PASS** — six room comparisons, eight overview angles, four interaction lamp states, nine main-fixture on/off pairs and two mobile views. Bedroom capture waits for both duvet color and height maps. |
| `npx playwright test e2e/our-home.spec.ts --workers=1 --reporter=line` | **PASS** — 29 passed, five project-specific skips, 34 total (16.9 minutes). |
| `npm run build:pages` | **PASS** — production Pages artifact and integrated verification succeeded under `/hung-quynh-our-story/`; 1,520 references checked, letter hash verified, new Our Home textures present, original-resolution memory photos excluded. |
| `git diff --check` | **PASS** after the final documentation update. |

The production build reports the existing component stylesheet budget warnings for LOVE TREASURE (19.99 kB vs 12 kB) and LOVE FIGHT (19.09 kB vs 12 kB). No new dependency was added. The Our Home lazy chunk is 228.96 kB raw / 58.40 kB estimated transfer; the shared Three.js chunk is 581.21 kB raw / 121.89 kB estimated transfer.

## Visual evidence

- Six current renders: `screenshots/render/our-home-final-{entrance,living,kitchen,study,bedroom,balcony}.png`
- Source/current side-by-side and 50% overlays: `screenshots/compare/`
- Contact sheet: `screenshots/compare/reference-vs-3d-contact-sheet.webp`
- Eight overview angles: `screenshots/overview/overview-{0,45,90,135,180,225,270,315}deg.png`
- Nine fixture on/off pairs and contact sheet: `screenshots/lighting/fixture-*.webp`, `fixtures-on-off-contact-sheet.webp`
- Mobile renders: `screenshots/mobile/`

Visible-pixel changes in the latest nine fixture pairs were: ENT-L01 4.378%, ENT-L02 0.963%, ENT-L03 0.599%, LIV-L01 12.792%, LIV-L02 5.047%, KIT-L01 5.563%, STU-L01 17.590%, BED-L01 6.955%, BAL-L01 5.714%. These numbers show that each fixture state changes the render; they do not measure photometric accuracy.

## Rendering and performance notes

- The renderer uses ACES filmic tone mapping at 1.20 exposure, environment intensity 0.25, warm hemisphere fill (1.0 by day, 0.9 at night), directional key light (1.50 by day, 0.84 at night), a separate warm window bounce and a low-intensity cool rim. VSM soft-shadow maps are 1024×1024 desktop / 768×768 compact; DPR is capped at 1.5 desktop / 1.25 compact.
- Static room meshes are batched by compatible geometry attributes and material, while instanced foliage and interactive objects retain their behavior. Camera transitions render once per frame instead of drawing an extra pre-transition frame.
- The model uses original Three.js geometry, local Canvas textures and local WebP material maps. The 384×384 upholstery bump map is about 52 KB; the 512×512 rose floral rug diffuse/height pair is about 175 KB; the 512×512 quilted duvet diffuse/height pair is about 119 KB. The four approved gallery thumbnails load when their dialog opens. All material URLs are base-aware and locally served; no external model, texture URL or new package was added.
- The local route is `http://127.0.0.1:4200/our-home/`. A successful local build does not prove GitHub Pages deployment or a physical-device experience.
- All content included in GitHub Pages is public. The route has no authentication; local progress is not access control.

## Remaining work

The user requested a more vivid and realistic model with color and lighting closer to the approved pictures. This pass improves material texture, shape, light and shadow, but the result remains a handcrafted low-poly interpretation rather than a photorealistic match. Gate C needs higher-detail authored 3D assets and per-room light calibration; hidden surfaces still require artistic inference. Physical-device profiling and final visual sign-off also remain outstanding. Push and deployment were not authorized.
