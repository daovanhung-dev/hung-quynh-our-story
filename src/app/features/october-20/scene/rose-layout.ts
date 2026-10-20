export interface RosePlant {
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly yaw: number;
  readonly red: boolean;
  readonly variant: number;
  readonly detail: 0 | 1 | 2;
  readonly tone: number;
}

interface PlantingBed {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

const PLANTING_BEDS: readonly PlantingBed[] = [
  { minX: -5.0, maxX: -2.1, minZ: -5.25, maxZ: 5.15 },
  { minX: 2.1, maxX: 5.0, minZ: -1.9, maxZ: 5.15 },
  { minX: -2.0, maxX: 2.0, minZ: -5.25, maxZ: -4.35 },
  { minX: -5.0, maxX: -0.75, minZ: 4.45, maxZ: 5.2 },
  { minX: 0.75, maxX: 5.0, minZ: 4.45, maxZ: 5.2 }
];

function makeSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4_294_967_296;
  };
}

function insideEllipse(x: number, z: number, centerX: number, centerZ: number, rx: number, rz: number): boolean {
  return ((x - centerX) / rx) ** 2 + ((z - centerZ) / rz) ** 2 < 1;
}

function canPlant(x: number, z: number, plants: readonly RosePlant[]): boolean {
  if (Math.abs(x) < 0.84 && z > 0.8) return false;
  if (insideEllipse(x, z, -3.75, -3.45, 1.95, 1.8)) return false;
  if (insideEllipse(x, z, 3.65, -3.55, 2.0, 1.55)) return false;
  if (insideEllipse(x, z, 0, -2.55, 1.55, 1.28)) return false;
  if (insideEllipse(x, z, 0, 0.3, 1.35, 0.9)) return false;
  return plants.every((plant) => Math.hypot(plant.x - x, plant.z - z) > 0.205);
}

export function createRoseLayout(count: number, seed = 20_102_026): RosePlant[] {
  const random = makeSeededRandom(seed);
  const plants: RosePlant[] = [];
  let attempts = 0;
  while (plants.length < count && attempts < count * 280) {
    attempts += 1;
    const bed = PLANTING_BEDS[Math.floor(random() * PLANTING_BEDS.length)];
    const x = bed.minX + random() * (bed.maxX - bed.minX);
    const z = bed.minZ + random() * (bed.maxZ - bed.minZ);
    if (!canPlant(x, z, plants)) continue;
    const detail: RosePlant['detail'] = z > 1.9 ? 0 : z > -2.2 ? 1 : 2;
    plants.push({
      x,
      z,
      detail,
      scale: 0.76 + random() * 0.38,
      yaw: random() * Math.PI * 2,
      red: random() < 0.67,
      variant: Math.floor(random() * 5),
      tone: random()
    });
  }
  return plants;
}
