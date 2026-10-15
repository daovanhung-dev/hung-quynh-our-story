# Our Home 3D floor plan

This is the coordinate map currently used by `house-layout.content.ts`. Units are scene units, not measured metres. `+Z` points toward the front porch; `+Y` is up.

| Zone | Center `(x, y, z)` | Footprint `(width, depth)` | Notes |
|---|---:|---:|---|
| Entrance | `(0, 0, 6.25)` | `(4.8, 2.5)` | Front porch and facade of the same house root |
| Study | `(-6.4, 0, 2.5)` | `(6.4, 5)` | West room, north of bedroom |
| Living | `(0, 0, 2.5)` | `(6.4, 5)` | Center-front room |
| Kitchen | `(6.4, 0, 2.5)` | `(6.4, 5)` | East room; garden adjoins its rear edge |
| Bedroom | `(-6.4, 0, -2.5)` | `(6.4, 5)` | West-rear room |
| Balcony | `(0, 0, -2.5)` | `(6.4, 5)` | Rear-center outdoor room |

## Portal graph

| Portal | Connected zones | Shared wall | Opening |
|---|---|---|---|
| `entrance-living` | Entrance ↔ Living | `wall-entrance-front` | Front door |
| `study-living` | Study ↔ Living | `wall-study-living` | Hinged door |
| `living-kitchen` | Living ↔ Kitchen | `wall-living-kitchen` | Arch |
| `study-bedroom` | Study ↔ Bedroom | `wall-study-bedroom` | Hinged door |
| `bedroom-balcony` | Bedroom ↔ Balcony | `wall-bedroom-balcony` | Sliding glass |
| `living-balcony` | Living ↔ Balcony | `wall-living-balcony` | Sliding glass |

Each wall is emitted once by the structure builder. Portal and window cutouts are segmented into that wall's geometry. The entrance-facing shared wall is 3.18 units high to meet the front gable; the remaining walls use the 4-unit house wall height. This is a deliberate exception to keep the porch facade below the gable roof.

## View visibility

- `focus` and `reference` show one room, its floor cell and focus plinth, plus its two non-camera-facing walls. The entrance reference view shows the entry gable; room reference views hide the main roof so furniture remains visible.
- `overview` shows all rooms, interior walls, floor cells, continuous foundation and rear garden with the roof cut away.
- `exterior` shows the roof, exterior and interior walls, porch and rear garden.

Room interiors are transformed by their zone group. The shared floor, walls, portals, roof, garden and focus plinths are owned by `house-structure`; room-specific furniture remains under the corresponding zone group.
