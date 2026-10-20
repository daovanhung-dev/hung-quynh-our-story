import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
  type Scene
} from 'three';
import type { GardenInteractionPicker } from './garden-interactions';
import { createRoseLayout, type RosePlant } from './rose-layout';

export interface RoseGardenOptions {
  readonly mobile: boolean;
  readonly seed?: number;
}

export interface RoseGardenResult {
  readonly count: number;
  readonly redCount: number;
  readonly pinkCount: number;
}

const RED_ROSE_COLORS = [0xb91c49, 0x9f163d, 0xd43a62, 0xc22751, 0x8c173b];
const PINK_ROSE_COLORS = [0xf4b4c4, 0xe7829e, 0xf8cbd4, 0xd96989, 0xffe4df];
function makePetalGeometry(width: number, length: number, curl: number): BufferGeometry {
  const rows = 7;
  const columns = 5;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const along = row / rows;
    const spread = Math.pow(Math.sin(Math.PI * along), 0.58) * (0.54 + along * 0.46);
    for (let column = 0; column <= columns; column += 1) {
      const across = column / columns * 2 - 1;
      const edgeCurl = Math.pow(Math.abs(across), 1.55) * curl * along * along;
      positions.push(
        across * width * spread,
        0.018 + Math.sin(Math.PI * along) * 0.055 + along * 0.02 + edgeCurl,
        along * length
      );
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const b = a + columns + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeLeafGeometry(): BufferGeometry {
  const rows = 6;
  const columns = 4;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const along = row / rows;
    const width = Math.sin(Math.PI * along) * 0.092;
    for (let column = 0; column <= columns; column += 1) {
      const across = column / columns * 2 - 1;
      positions.push(across * width, Math.sin(Math.PI * along) * (0.018 + Math.abs(across) * 0.022), (along - 0.5) * 0.37);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const b = a + columns + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function placePetal(
  mesh: InstancedMesh,
  slot: number,
  plant: RosePlant,
  ringIndex: number,
  ringCount: number,
  radius: number,
  height: number,
  tilt: number,
  scale: number,
  toneColor: number
): void {
  const theta = plant.yaw + Math.PI * 2 * ringIndex / ringCount + (plant.variant - 2) * 0.035;
  const radial = radius * plant.scale;
  const position = new Vector3(plant.x + Math.sin(theta) * radial, 0.23 + height * plant.scale, plant.z + Math.cos(theta) * radial);
  const rotation = new Object3D();
  rotation.rotation.set(tilt + (plant.variant - 2) * 0.045, theta, (plant.variant - 2) * 0.025, 'YXZ');
  rotation.position.copy(position);
  const petalScale = plant.scale * scale * (0.94 + plant.tone * 0.1);
  rotation.scale.set(petalScale, petalScale, petalScale);
  rotation.updateMatrix();
  mesh.setMatrixAt(slot, rotation.matrix);
  const base = new Color(0xffffff);
  const shade = 0.84 + plant.tone * 0.16 + (plant.variant - 2) * 0.012;
  base.setHex(toneColor).multiplyScalar(shade);
  mesh.setColorAt(slot, base);
}

export function createRoseGarden(scene: Scene, picker: GardenInteractionPicker, options: RoseGardenOptions): RoseGardenResult {
  const count = options.mobile ? 166 : 452;
  const plants = createRoseLayout(count, options.seed ?? 20_102_026);
  const redPlants = plants.filter((plant) => plant.red);
  const pinkPlants = plants.filter((plant) => !plant.red);

  const outerPetal = makePetalGeometry(0.115, 0.19, 0.073);
  const middlePetal = makePetalGeometry(0.092, 0.16, 0.052);
  const innerPetal = makePetalGeometry(0.068, 0.118, 0.032);
  const leafGeometry = makeLeafGeometry();
  const stemGeometry = new CylinderGeometry(0.013, 0.024, 0.47, 5);
  const calyxGeometry = new SphereGeometry(0.083, 7, 5);
  const petalMaterial = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.54, metalness: 0.015, side: 2 });
  const leafMaterial = new MeshStandardMaterial({ color: 0x70976a, roughness: 0.76, side: 2 });
  const stemMaterial = new MeshStandardMaterial({ color: 0x597e56, roughness: 0.82 });
  const calyxMaterial = new MeshStandardMaterial({ color: 0x567b50, roughness: 0.82 });
  const pickMaterial = new MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false, side: 2 });
  const pickGeometry = new SphereGeometry(0.22, 7, 5);
  const object = new Object3D();

  const detailSets: readonly { readonly minDetail: number; readonly maxDetail: number; readonly outer: number; readonly middle: number; readonly inner: number }[] = [
    { minDetail: 0, maxDetail: 0, outer: 9, middle: 5, inner: 3 },
    { minDetail: 1, maxDetail: 1, outer: 7, middle: 4, inner: 2 },
    { minDetail: 2, maxDetail: 2, outer: 6, middle: 0, inner: 0 }
  ];

  for (const colorGroup of [
    { rosePlants: redPlants, id: 'rose-red' as const, colors: RED_ROSE_COLORS },
    { rosePlants: pinkPlants, id: 'rose-pink' as const, colors: PINK_ROSE_COLORS }
  ]) {
    const { rosePlants, id, colors } = colorGroup;
    const pick = new InstancedMesh(pickGeometry, pickMaterial, rosePlants.length);
    pick.name = `${id}-picking-proxies`;
    pick.userData['interactionId'] = id;
    rosePlants.forEach((plant, index) => {
      object.position.set(plant.x, 0.38, plant.z);
      object.scale.set(1, 1, 1);
      object.updateMatrix();
      pick.setMatrixAt(index, object.matrix);
    });
    pick.count = rosePlants.length;
    pick.computeBoundingSphere();
    scene.add(pick);
    picker.register(pick, id);

    for (const detail of detailSets) {
      const levelPlants = rosePlants.filter((plant) => plant.detail === detail.minDetail && plant.detail <= detail.maxDetail);
      if (!levelPlants.length) continue;
      const outer = new InstancedMesh(outerPetal, petalMaterial, levelPlants.length * 10);
      const middle = new InstancedMesh(middlePetal, petalMaterial, levelPlants.length * Math.max(1, detail.middle));
      const inner = new InstancedMesh(innerPetal, petalMaterial, levelPlants.length * Math.max(1, detail.inner));
      outer.name = `${id}-petals-lod-${detail.minDetail}-outer`;
      middle.name = `${id}-petals-lod-${detail.minDetail}-middle`;
      inner.name = `${id}-petals-lod-${detail.minDetail}-inner`;
      outer.userData['interactionId'] = id;
      middle.userData['interactionId'] = id;
      inner.userData['interactionId'] = id;
      let outerSlot = 0;
      let middleSlot = 0;
      let innerSlot = 0;
      const detailColors = colors;

      for (const plant of levelPlants) {
        const toneColor = detailColors[plant.variant];
        const outerCount = detail.outer + (plant.variant === 4 ? 1 : 0);
        for (let petal = 0; petal < outerCount; petal += 1) {
          placePetal(outer, outerSlot, plant, petal, outerCount, 0.015, 0.405, -0.29, 0.95 + plant.variant * 0.025, toneColor);
          outerSlot += 1;
        }
        for (let petal = 0; petal < detail.middle; petal += 1) {
          placePetal(middle, middleSlot, plant, petal, detail.middle, 0.012, 0.425, -0.68, 0.77 + plant.variant * 0.02, toneColor);
          middleSlot += 1;
        }
        for (let petal = 0; petal < detail.inner; petal += 1) {
          placePetal(inner, innerSlot, plant, petal, detail.inner, 0.005, 0.438, -0.96, 0.56 + plant.variant * 0.018, toneColor);
          innerSlot += 1;
        }

      }

      outer.count = outerSlot;
      middle.count = middleSlot;
      inner.count = innerSlot;
      for (const mesh of [outer, middle, inner]) {
        mesh.computeBoundingSphere();
        if (mesh.count) {
          scene.add(mesh);
          picker.register(mesh, id);
        }
      }
    }
  }

  const stemInstanced = new InstancedMesh(stemGeometry, stemMaterial, plants.length);
  stemInstanced.name = 'rose-stems-instanced';
  const calyxInstanced = new InstancedMesh(calyxGeometry, calyxMaterial, plants.length);
  calyxInstanced.name = 'rose-calyx-instanced';
  const leafCapacity = plants.reduce((total, plant) => total + (plant.detail === 0 ? 4 : 3), 0);
  const leafInstanced = new InstancedMesh(leafGeometry, leafMaterial, leafCapacity);
  leafInstanced.name = 'rose-leaves-instanced';
  let stemSlot = 0;
  let calyxSlot = 0;
  let leafSlot = 0;

  // The flower heads are generated in the batch pass below; stems and foliage are shared across both colors.
  // This pre-pass creates their instance matrices before adding the meshes to the scene.
  for (const plant of plants) {
    object.position.set(plant.x, 0.235, plant.z);
    object.rotation.set(0, plant.yaw, 0);
    object.scale.set(plant.scale, plant.scale, plant.scale);
    object.updateMatrix();
    stemInstanced.setMatrixAt(stemSlot, object.matrix);
    stemSlot += 1;

    const centerY = 0.23 + 0.405 * plant.scale;
    object.position.set(plant.x, centerY - 0.038, plant.z);
    object.rotation.set(0, 0, 0);
    object.updateMatrix();
    calyxInstanced.setMatrixAt(calyxSlot, object.matrix);
    calyxSlot += 1;

    const leafCount = plant.detail === 0 ? 4 : 3;
    for (let leafIndex = 0; leafIndex < leafCount; leafIndex += 1) {
      const side = leafIndex % 2 === 0 ? 1 : -1;
      const heightOffset = 0.13 + Math.floor(leafIndex / 2) * 0.1;
      object.position.set(plant.x, 0.19 + heightOffset * plant.scale, plant.z);
      object.rotation.set(side * 0.14, plant.yaw + leafIndex * 2.18, -side * 0.25);
      object.scale.set(plant.scale, plant.scale, plant.scale);
      object.updateMatrix();
      leafInstanced.setMatrixAt(leafSlot, object.matrix);
      leafSlot += 1;
    }
  }
  stemInstanced.count = stemSlot;
  calyxInstanced.count = calyxSlot;
  leafInstanced.count = leafSlot;
  for (const mesh of [stemInstanced, calyxInstanced, leafInstanced]) {
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }

  scene.userData['roseCount'] = plants.length;
  scene.userData['roseRedCount'] = redPlants.length;
  scene.userData['rosePinkCount'] = pinkPlants.length;

  // The temporary batch geometries and materials are attached to the scene and disposed with it.
  return { count: plants.length, redCount: redPlants.length, pinkCount: pinkPlants.length };
}

