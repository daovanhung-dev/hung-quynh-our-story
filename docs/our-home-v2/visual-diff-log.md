# Our Home 3D visual difference log

**Reviewed:** 19 October 2026, local working tree
**Reference set:** six approved 1024×1024 storybook renders in `public/our-home/rooms/`
**Current captures:** `screenshots/render/our-home-final-*.png` and `screenshots/compare/`

The reference files are stylized 2.5D renders with light baked into the pixels. The current scene is a rotatable Three.js house. The notes below compare the current reference camera views; they do not claim that hidden geometry can be recovered from the source pictures.

| Room | Visible improvements in current render | Remaining visual differences |
|---|---|---|
| Entrance | Closed paneled door, terracotta roof tiles, chimney courses, translucent window glass with warm interior lamps, porch light, path stones, and colored flower groups. Ivy leaves and flower heads have more varied silhouettes. | The source has a much denser garden, finer roof and timber variation, more detailed window curtains, and a richer stone path. The current flower beds still read as repeated low-poly clusters. |
| Living | Five wall frames, a console picture, pink sofa, cushions, draped throw, vinyl player on the coffee table, shelf books and plants, vase flowers, and warm practical lights. Upholstery has rounded padded geometry and a local woven-fabric bump texture. A rose/ivory floral rug now uses a woven color map with a matching height map. | Sofa folds and textile relief remain simpler; the artwork and shelf props are less varied than the source. A dark opening behind the sofa remains visually abrupt in this focus view. The source has denser console decor and finer rug details. |
| Kitchen | L-shaped counters, divided daylit window, four-pane sunlight patch, warm pendant, sink and faucet, tiled backsplash, hanging pans, fridge note, table settings, and sill plants. | Countertop clutter, cabinet joinery, stove/hood, pottery, and tableware have fewer small forms and softer material variation than the source. The source sunlight also wraps more broadly across the room. |
| Study | Night window, curtains, desk, journal, lamp, corkboard, shelves, reading chair, rug, plants, and warmer local light. | The reference has denser book and paper clutter, richer chair/blanket shapes, and more detailed shelf objects. The desk lamp illuminates the model, but wall and fabric bounce are less nuanced than the baked source light. |
| Bedroom | Layered bed, padded mattress and pillows, quilt stitches, dresser, pink keepsake box, bedside lamp, wall prints, shelves, plants on the window sill, and a blush quilted-cotton map with matching height relief on the duvet. | The source duvet has softer, more natural folds; the macrame, headboard, dresser accessories, and plant arrangement remain simplified. The new quilting brings visible texture but does not yet reproduce the softness of the baked source light and fabric. |
| Balcony | Dusk city view, crescent, railing, lounge chair, clock table, lantern, flowers, and fairy-light points. | The skyline is still a flat texture plane with less depth and silhouette variation than the source panorama. The railing, foliage, wicker texture, and light spill remain sparse. |

## Shared rendering notes

- The render uses ACES tone mapping at 1.18 exposure, warm hemisphere fill at 1.3, directional fill at 1.15, VSM shadows, material textures, and real point-light fixtures with separate on/off states.
- A generated 384×384 rose upholstery texture is used as a bump map on selected padded fabric objects. Generated 512×512 diffuse and height maps add a floral weave to the living/bedroom rugs and subtle quilting to the bedroom duvet. Procedural leaf textures add color gradients and veins to room foliage. These maps supplement 3D geometry; none is used as a flat room image.
- The local QA captures cover six room comparisons, eight overview rotations, four room-lamp interaction states, nine fixture on/off pairs, and two mobile views. Pixel-change ratios confirm that fixtures affect the render; they do not measure photometric accuracy.
- Visual fidelity remains **PARTIAL**. The source pictures are substantially denser and more art-directed than the hand-built geometry. More authored high-detail models, finer textile folds, and calibrated per-room lighting are still needed for a close match.
