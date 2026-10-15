# Our Home 3D — baseline audit

## Snapshot

- Repository: `daovanhung-dev/hung-quynh-our-story`
- Branch and source revision: `main`, `86a79bd18f32`
- Local verification date: 15 October 2026 (Asia/Bangkok)
- Runtime: Angular standalone, Three.js `0.180.0`, Node `v22.23.3`, npm `10.9.9`
- Route: `/our-home`; GitHub Pages project path: `/hung-quynh-our-story/`
- Original workspace state before this task: the repository was at `main` with no tracked changes and the owner-supplied plan `docs/tasks/OUR_HOME_3D_UNIFIED_HOUSE_CODEX_LUNA_PLAN.md` was untracked. That plan has been left unchanged.

## Current implementation

| Area | Observed state at baseline |
| --- | --- |
| Room model | Each selected room is a separate `THREE.Group`; changing rooms disposes and rebuilds the model. There is no shared floor plan, shared wall owner or physical room portal. |
| Exterior | Entrance is a complete small cottage diorama rather than the front of the same interior house. |
| Camera | `OrbitControls` can rotate the selected room diorama. It does not navigate a connected house. |
| Lighting | One active room lamp is controlled at a time. Reference glow is baked into the source artwork; the runtime does not have the light registry proposed in the plan. |
| Interactions | Six rooms expose three HTML actions apiece (18 total), independent of WebGL raycasting. The checks below confirm all 18 still respond. |
| Fallback and content | WebP/SVG/CSS fallback, four selected memories, five letters, music gesture gate, two time zones, local progress and reduced-motion behavior are present. |

## Browser baseline

The existing screenshots cover every room at 390×844 and 1440×900. All 12 local room captures reported WebGL `ready`, each room exposed exactly three HTML actions, and the page had no failed asset requests or uncaught page errors.

| Viewport | Captures |
| --- | --- |
| Mobile 390×844 | [Entrance](screenshots/baseline/mobile-390-entrance.png), [Living](screenshots/baseline/mobile-390-living.png), [Kitchen](screenshots/baseline/mobile-390-kitchen.png), [Study](screenshots/baseline/mobile-390-study.png), [Bedroom](screenshots/baseline/mobile-390-bedroom.png), [Balcony](screenshots/baseline/mobile-390-balcony.png) |
| Desktop 1440×900 | [Entrance](screenshots/baseline/desktop-1440-entrance.png), [Living](screenshots/baseline/desktop-1440-living.png), [Kitchen](screenshots/baseline/desktop-1440-kitchen.png), [Study](screenshots/baseline/desktop-1440-study.png), [Bedroom](screenshots/baseline/desktop-1440-bedroom.png), [Balcony](screenshots/baseline/desktop-1440-balcony.png) |
| GitHub Pages, mobile 390×844 | [Welcome/entrance](screenshots/baseline/live-390-our-home.png), [Living](screenshots/baseline/live-390-living.png) |

The direct Pages route was loaded in a real browser during baseline capture and rendered the Angular route through the repository's SPA fallback. At the time of the later HTTP check, `/` returned 200 and `/our-home` returned HTTP 404 while serving the same 5,524-byte fallback HTML. The HTTP status is therefore not evidence that the client route is absent; the fallback page must be allowed to boot. The live and local living scene crops at the same mobile viewport measured mean absolute channel difference `0.001787`; 83 of 407,376 channel values differed (`0.0204%`).

Current local verification found the dev server on IPv6 loopback `http://[::1]:4200/our-home`; the route returned 200. A direct Playwright pass clicked all 18 room actions, observed the expected navigation/dialog/music-player result for each, and recorded zero page errors or failed requests.

## Existing test snapshot

- `npm run check:scripts`: passed.
- `node --test test/our-home-content.test.mjs`: 9/9 passed.
- `npx playwright test e2e/our-home.spec.ts --reporter=line`: 24 passed, 2 skipped, and 2 desktop timeouts while running four workers. Each timed-out desktop case passed when rerun by itself with one worker; this is recorded as a parallel-load timeout, not a reproduced product failure.
- The Phase 1 manifest checks added in this task are recorded in [REFERENCE_ASSET_AUDIT.md](REFERENCE_ASSET_AUDIT.md).

## Scope boundary

This phase only captures and validates the current experience and the six reference images. No production Angular/Three.js source, room artwork, SVG fallback, generated memory index, route, static-host configuration or deployment workflow was changed. A local build was not used as deployment evidence. No commit, push or deploy was performed.
