# Our Home 3D — QA report

**Date:** 15 October 2026 (Asia/Bangkok)
**Scope:** Current local working tree; this is not a production deployment report.
**Runtime:** Angular standalone + Three.js 0.180.0; Node.js 22.23.3; Playwright 1.62.1; Chromium 151.0.7922.34.

## Gate results

| Gate | Result | Evidence |
| --- | --- | --- |
| A — Reference audit | **PASS** | Six source WebP files remain unchanged; 226 object records, nine primary light records, crop sheets and reference hashes are present. See `REFERENCE_ASSET_AUDIT.md` and `npm run check:house-manifest`. |
| B — Spatial integrity | **PASS** | One persistent house root contains six zones and six traversable portals. Contract tests verify graph connectivity, one owner per shared wall and valid window openings. Playwright verifies the same house instance across room and view changes. |
| C — Interior fidelity | **FAIL** | The six reference renders, side-by-side views and 50% overlays are in `screenshots/compare/`. The current model is a simplified low-poly reconstruction; furniture shape, materials, light falloff, plant density and composition visibly differ from the detailed source art. High-fidelity approval has not been reached. |
| D — Lighting | **PARTIAL / FAIL** | The evidence manifest lists nine primary fixtures and separates decorative/environment light. Study and bedroom lamp on/off captures show their toggles work. A before/after review for all nine fixtures is missing. Realtime shadow maps are disabled in the current renderer performance setting. |
| E — UX and performance | **PARTIAL** | Desktop/mobile, room navigation, minimap, fallback, keyboard, dialogs, reduced motion, audio gesture and viewport checks pass in E2E. A target-device FPS, memory and resource-leak benchmark has not been run. |
| F — Release | **NOT RUN** | No push or deploy was performed. The public Pages build still serves its previous published version. |

## Verification matrix

| Check | Result |
| --- | --- |
| `npm test` | **PASS** — 41/41 tests. |
| `npm run check:scripts` | **PASS**. |
| `npm run check:house-manifest` | **PASS** — 226 records across six rooms, 17 light/environment records (nine primary fixtures), 18 mapped actions and six hashed references. |
| `npx playwright test e2e/our-home.spec.ts --workers=1 --reporter=line` | **PASS** — 28 passed, four skipped; 4.9 minutes. Desktop-only cases are skipped in the mobile project, and vice versa. |
| `npm run our-home:visual-qa` | **PASS** — captured six 1024px room comparisons, eight overview rotations, four study/bedroom lamp states and two mobile views. |
| `npm run build:pages` | **PASS** — production build and integrated artifact verification succeeded. The artifact checked 1,520 asset references, verified the letter hash and excluded original-resolution memory photos. |
| `npm run verify:artifact` | **PASS** — standalone verification after the final build; 1,520 references checked. |
| `git diff --check` | **PASS**. |

The build reports existing SCSS budget warnings for Love Treasure (19.99 kB vs 12 kB) and Love Fight (19.09 kB vs 12 kB); neither is part of Our Home.

## Visual artifacts

- Six room renders: `screenshots/render/our-home-final-{entrance,living,kitchen,study,bedroom,balcony}.png`
- Side-by-side and 50% overlays: `screenshots/compare/`
- Contact sheet: `screenshots/compare/reference-vs-3d-contact-sheet.webp`
- Eight overview captures: `screenshots/overview/overview-{0,45,90,135,180,225,270,315}deg.png`
- Lamp states: `screenshots/lighting/`
- Mobile captures: `screenshots/mobile/`

These images confirm the connected layout and camera coverage. They also show that the current interior is still visually much simpler than the references. The 2.5D source images do not contain enough depth information to recover exact hidden geometry or physically exact light values; unresolved surfaces remain inferred.

## Route and static artifact

- Local development route: `http://localhost:4200/our-home/` returned HTTP 200.
- Public route: `https://daovanhung-dev.github.io/hung-quynh-our-story/our-home` returned HTTP 404, then GitHub Pages' fallback HTML booted the Angular route in Chromium. The 3D scene reached `ready` with no page errors. This is the already-published site, not the current local changes.
- Pages base path remains `/hung-quynh-our-story/`. The local production artifact builds and verifies under that base path.
- GitHub Pages is static hosting. Any image or model included in a future deployment will be public; the app has no access control.

## Performance, lifecycle and remaining release work

- The Our Home lazy chunk is 189.33 kB raw / 48.21 kB estimated transfer size in the final production build.
- The renderer currently disables realtime shadow maps. This reduces render work but leaves dynamic cast shadows unavailable; the room lamp point lights and emissive materials remain active.
- FPS on physical desktop/mobile devices, GPU and memory use, the 20-cycle route/resource-leak check, full nine-fixture before/after comparison, top-down/night/roof-on/roof-off views and visual owner sign-off are **NOT RUN**.
- Gate C must be brought to an acceptable visual match and Gate D completed before calling the 3D redesign finished. Push and deploy require separate authorization.
