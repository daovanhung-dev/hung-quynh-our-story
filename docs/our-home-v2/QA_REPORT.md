# Our Home 3D — QA report

**Date:** 19 October 2026 (Asia/Bangkok)

**Scope:** Current local working tree at verification time, before the subsequently authorized commit and push; no deployment had been performed.

**Runtime:** Angular standalone + Three.js 0.180.0; Blender 4.5.14 LTS; Node.js 22.23.3; Playwright 1.62.1; Chromium 151.0.7922.34.

## Gate results

| Gate | Result | Evidence |
| --- | --- | --- |
| A — Reference audit | **PASS** | Six source WebP references and hashes remain intact; manifest validates 226 objects, six rooms, nine main fixtures and 18 actions. |
| B — Spatial integrity | **PASS** | One Blender-authored GLB root contains the connected house, six room zones, six portals, named assets, hotspot anchors and nine fixtures. E2E confirms one GLB request and one retained runtime instance during navigation and camera changes. |
| C — Visual fidelity | **PARTIAL** | Six updated 1024×1024 room renders and eight overview angles were visually reviewed against the references. Blender materials and room-specific geometry are closer in color and placement, but the authored geometry remains visibly simpler than the illustrations; hidden surfaces are inferred. Exact 100% fidelity is not achieved. |
| D — Lighting | **PARTIAL** | All nine fixture toggles change visible pixels and have on/off captures. Color and intensity were tuned against the baked references, but this is not photometric calibration on a target display. |
| E — UX and performance | **PASS WITH LIMITS** | Unit contracts pass 44/44; the focused Our Home E2E matrix passes 8 cases with two project-specific skips. Fallback, navigation, interaction, mobile and reduced-motion behavior pass. No physical-device FPS/GPU/memory profiling or repeated-route leak check was run. |
| F — Release | **LOCAL ARTIFACT PASS; LIVE RELEASE NOT RUN** | Production Pages artifact built and verified locally. No push or deploy was performed, so the new model is not confirmed live. |

## Verification matrix

| Check | Result |
| --- | --- |
| `npm test` | **PASS** — 44/44 tests. |
| `npm run check:scripts` | **PASS**. |
| `npm run check:house-manifest` | **PASS** — 226 objects across six rooms; 17 light/environment sources including nine fixtures; 18 mapped actions; six hashed references; Blender source and Draco-compressed GLB present. |
| `npm run our-home:visual-qa` | **PASS** — six room comparisons, eight overview angles, four interaction-lamp states, nine fixture pairs and two mobile views. The nine fixture pairs changed 8.246%–43.813% of pixels. |
| Focused `npx playwright test e2e/our-home.spec.ts --workers=1` | **PASS** — 8 passed, 2 project-specific skips. Covered one GLB request, one retained model instance, room navigation, hotspots, fixture toggles, static fallback, mobile views, reduced motion and accessibility controls. |
| `npm run build:pages` | **PASS** — production Pages artifact and integrated verifier succeeded under `/hung-quynh-our-story/`; 1,520 references checked, letter hash verified, local Draco decoder included, Blender source excluded. |
| `npm run verify:artifact` | **PASS** — connected-house GLB and Draco decoder verified; no `.blend` or original photos deployed. |
| `git diff --check` | **PASS** before this report update. |

## Visual evidence

- Six current renders: `screenshots/render/our-home-final-{entrance,living,kitchen,study,bedroom,balcony}.png`
- Source/current side-by-side and 50% overlays: `screenshots/compare/`
- Contact sheet: `screenshots/compare/reference-vs-3d-contact-sheet.webp`
- Eight overview angles: `screenshots/overview/overview-{0,45,90,135,180,225,270,315}deg.png`
- Nine fixture on/off pairs and contact sheet: `screenshots/lighting/fixture-*.webp`, `fixtures-on-off-contact-sheet.webp`
- Mobile renders: `screenshots/mobile/`

Visible-pixel changes in the current fixture pairs were: ENT-L01 17.825%, ENT-L02 11.311%, ENT-L03 8.246%, LIV-L01 39.294%, LIV-L02 35.047%, KIT-L01 43.795%, STU-L01 39.841%, BED-L01 43.813%, BAL-L01 39.009%. These show that each fixture state changes the render; they do not measure photometric accuracy.

## Model and rendering notes

- Editable source: `assets/our-home/connected-house.blend` (48,678,642 bytes), built with Blender 4.5.14 LTS. Runtime model: `public/our-home/models/connected-house.glb` (3,688,896 bytes), with one scene root, Draco mesh compression and punctual lights.
- `GLTFLoader` loads the GLB once into the existing `houseRoot`; local `DRACOLoader` assets are copied from the locked Three.js package. Asset, room, portal, hotspot and fixture IDs are exported as node metadata. The 226 inventory records include semantic anchors; interaction nodes remain separate while compatible geometry is batched.
- Static room WebP/SVG fallbacks remain available. Materials use local Blender-authored colors; unsupported procedural wood color ramps were removed from GLB export so wood albedo stays correct. Point lights are scaled to a restrained contribution because the source light glows are baked into the reference images.
- The renderer uses ACES tone mapping at 0.95 exposure and 0.12 environment intensity, with softer room moods and VSM shadows. DPR remains capped at 1.5 desktop / 1.25 compact.
- The local source images remain unchanged. The `.blend` file is not in `public/` or the Pages artifact. No external model/texture URL or new package was added.
- The static site is public and has no application authentication; browser-local progress is not access control.

## Remaining work

The connected Blender model is a hand-authored low-poly interpretation, not an exact or photorealistic copy of the six 2.5D images. Fine furniture forms, baked light falloff and unseen surfaces remain approximations. Gate C stays partial; a higher-detail asset pass and per-room visual calibration would be needed to get closer. Physical-device profiling, final user visual sign-off, push and deployment remain outstanding.
