# Our Home 3D — reference asset audit

## Source files

All six original references are readable 1024×1024 WebP images in sRGB with three channels and no alpha. The extraction script recomputes SHA-256 and fails if a source changes size, format or color space. The entrance source is archived under `assets/` for reproducibility and is not served by the public site; the entrance scene uses its SVG artwork at runtime. Full byte counts and hashes are in [source-image-metadata.json](source-image-metadata.json).

The plan itself records the key fidelity limit: one baked 2.5D image cannot determine hidden geometry, physical dimensions or exact lighting from every camera angle. Gate A therefore inventories visible details and prepares camera-reference comparisons; it cannot prove a physically exact 100% reconstruction for unseen views.

| Room | Source | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| Entrance | [entrance-isometric.webp](../../assets/our-home/reference-images/entrance-isometric.webp) (source only) | 135,370 | `d878a3eb22603d911a23b4f037eaf1887cbc31ae6d33a95bd0fc432291c67f8c` |
| Living | [living-isometric.webp](../../public/our-home/rooms/living-isometric.webp) | 111,098 | `003e74104b52ddcfdff92ea9b285c0a2150f3f85c384a69b6bc23eab7296758b` |
| Kitchen | [kitchen-isometric.webp](../../public/our-home/rooms/kitchen-isometric.webp) | 99,020 | `e5fcf26ad5818a5ebbafc51ed29524ae65ebdac215789fcae76af4ac11263d9a` |
| Study | [study-isometric.webp](../../public/our-home/rooms/study-isometric.webp) | 110,522 | `c7ad2257c36c36751c210829c610b00393c4b06ebd7d9996c2dba3fc788ec434` |
| Bedroom | [bedroom-isometric.webp](../../public/our-home/rooms/bedroom-isometric.webp) | 95,444 | `10b161b7bb5f767dee2d920eb0484693ae7fab7dfc9e39255aff3e2c92406a06` |
| Balcony | [balcony-isometric.webp](../../public/our-home/rooms/balcony-isometric.webp) | 115,502 | `119817ad2a2fa82b58a3ad418e4f92814881b81eb8392863803288cca520a9f4` |

## Crops and inventory

[reference-regions.json](reference-regions.json) is the editable source for manual pixel regions. It uses top-left origin and `[left, top, right, bottom]` coordinates. Crops add 32px of padding and clamp to the 1024px source bounds. Object crops are high-quality WebP; fixture masks and falloff guides are PNG. The originals are never rewritten.

The generated [object-manifest.json](object-manifest.json) contains 226 individually identified source records:

| Room | Records |
| --- | ---: |
| Entrance | 26 |
| Living | 41 |
| Kitchen | 49 |
| Study | 40 |
| Bedroom | 37 |
| Balcony | 33 |

Each record has source path and bbox, visible count with observed/estimated/uncertain evidence, material layers, base-color direction, visible-detail notes, inferred/uncalibrated 3D status, lighting note, interaction mapping where present and crop path. Repeated hero items that can be separated reliably have their own IDs: five living wall frames, four stove controls, two chairs and two place settings, five bed pillows, two clocks and five balcony fairy bulbs. Dense leaves, blossoms, small book rows and overlapping pottery remain grouped with the count basis called out; their hidden surfaces are not guessed.

The six contact sheets each include the full source and every object/light crop:

- [Entrance contact sheet](screenshots/contact-sheets/entrance-reference-contact-sheet.webp)
- [Living contact sheet](screenshots/contact-sheets/living-reference-contact-sheet.webp)
- [Kitchen contact sheet](screenshots/contact-sheets/kitchen-reference-contact-sheet.webp)
- [Study contact sheet](screenshots/contact-sheets/study-reference-contact-sheet.webp)
- [Bedroom contact sheet](screenshots/contact-sheets/bedroom-reference-contact-sheet.webp)
- [Balcony contact sheet](screenshots/contact-sheets/balcony-reference-contact-sheet.webp)

The inventory captures the large forms and distinct decor visible in each reference. A visual pass estimates that at least about 95% of clearly recognizable object groups have a manifest row; this is an expert review estimate, not a computed object detector score. The denominator cannot be counted exactly because blossoms, leaves, book spines and overlapping small objects merge at the source resolution. Those cases are explicitly grouped or marked estimated/uncertain rather than called exact.

## Light and environment evidence

[light-manifest.json](light-manifest.json) separates nine main fixtures from decorative and environmental sources. Each source includes a fixture crop, broader light-region crop, approximate emissive mask, approximate falloff guide, palette sample, light spec and mask overlay. Masks and palette values are visual aids derived from the baked image; they are not original light passes, physical measurements or a reconstructed global-illumination solution. Kelvin values are art-direction estimates.

| Room | Main fixtures | Other visible sources |
| --- | --- | --- |
| Entrance | `ENT-L01` porch sconce; `ENT-L02` and `ENT-L03` interior window lamps | Two window-lamp silhouettes are partly occluded; their exact geometry is estimated. |
| Living | `LIV-L01` tripod floor lamp; `LIV-L02` console lamp | `LIV-C01` and `LIV-C02` candles; `LIV-E01` is a bright shelf ornament whose exact type is uncertain. |
| Kitchen | `KIT-L01` rose pendant | `KIT-SUN01` is daylight and window bounce baked into the artwork. |
| Study | `STU-L01` brass desk lamp | `STU-MOON01` is an environmental full moon, not a room fixture. |
| Bedroom | `BED-L01` bedside globe lamp | `BED-MOON01` is an environmental full moon. |
| Balcony | `BAL-L01` wall-shelf lantern | `BAL-L02-CLUSTER` contains five separately masked visible fairy bulbs; `BAL-SKY01` is the crescent moon/environment. |

## Explicit discrepancies and unresolved details

- The plan describes three hanging kitchen pans. The source crop shows two distinct pan silhouettes. The manifest records two and leaves the third-pan claim unresolved; it does not fabricate another pan.
- The bedroom has five visible pillows when the partly occluded ivory pillow, two rose pillows, textured cream pillow and flower pillow are counted separately. This updates the plan's approximate count of four based on direct crop inspection.
- The living reference has five wall frames and one separate framed picture leaning on the console. These counts are kept separate.
- One rounded bright shelf ornament in the living room and two small desk shapes in the study have uncertain exact object identities; both are retained with explicit uncertainty notes.
- Room backs, physical dimensions, true material roughness and true source-light energy cannot be uniquely recovered from one baked 2.5D image. Those transforms remain `to_calibrate` for the later owner-approved phases.

## Reproduce and validate

```bash
node scripts/our-home/extract-reference-details.mjs \
  --input public/our-home/rooms \
  --regions docs/our-home-v2/reference-regions.json \
  --output docs/our-home-v2/screenshots/crops
npm run check:house-manifest
node --test test/our-home-manifest.test.mjs
```

`sourcePath` in `reference-regions.json` can point to an archived source outside the default `--input` folder; this is used for entrance. `check:house-manifest` verifies all six source hashes, unique IDs, bbox bounds, hero coverage, generated crop/mask/contact-sheet files, the nine main-fixture roster, uncertainties and exact parity between the manifest's 18 hotspot mappings and `room-map.content.ts`.
