import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  type Material,
  type Scene
} from 'three';
import type { GardenHotspotId } from './garden-interactions';
import { GardenInteractionPicker } from './garden-interactions';
import { createGardenFauna, GARDEN_BUTTERFLY_STARTS, GARDEN_SPARROW_STARTS, type GardenFaunaRuntime } from './garden-fauna';
import { addBambooFoliage, type BambooLeafMotion } from './garden-bamboo';
import { createRoseGarden, type RoseGardenResult } from './rose-model';

export interface RoseGardenWorldOptions {
  readonly mobile: boolean;
  readonly seed?: number;
}

export interface RoseGardenWorldResult {
  readonly roses: RoseGardenResult;
  readonly fauna: GardenFaunaRuntime;
  readonly water: Mesh;
  readonly ripple: Mesh;
  readonly butterflies: Group;
  readonly butterflyTarget: Mesh;
  readonly lanternGlow: PointLight;
  readonly lanternMesh: Mesh;
  readonly keyLight: DirectionalLight;
  readonly fillLight: HemisphereLight;
  readonly setNight: (enabled: boolean) => void;
  readonly isNight: () => boolean;
  readonly dispose: () => void;
}

const palette = {
  soil: 0x966949,
  turf: 0x78966d,
  turfLight: 0x8ba575,
  leaf: 0x527653,
  wood: 0x8c5b3c,
  woodLight: 0xba8356,
  cream: 0xf6e7c8,
  stone: 0xd8c9a9,
  water: 0x77c8cc
} as const;

function roundedRectangle(width: number, height: number, radius: number): Shape {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

function roundedSolid(width: number, depth: number, thickness: number, radius: number): ExtrudeGeometry {
  const geometry = new ExtrudeGeometry(roundedRectangle(width, depth, radius), {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    curveSegments: 5
  });
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

function addMesh<T extends BufferGeometry>(
  scene: Scene,
  geometry: T,
  material: Material,
  position: readonly [number, number, number],
  scale: readonly [number, number, number] = [1, 1, 1],
  rotation: readonly [number, number, number] = [0, 0, 0],
  name?: string
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rotation);
  mesh.name = name ?? '';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  scene.add(mesh);
  return mesh;
}

function box(scene: Scene, size: readonly [number, number, number], position: readonly [number, number, number], color: number, rotation: readonly [number, number, number] = [0, 0, 0], roughness = 0.78): Mesh {
  return addMesh(scene, new BoxGeometry(...size), new MeshStandardMaterial({ color, roughness }), position, [1, 1, 1], rotation);
}

function cylinder(scene: Scene, radiusTop: number, radiusBottom: number, height: number, position: readonly [number, number, number], color: number, rotation: readonly [number, number, number] = [0, 0, 0], segments = 8): Mesh {
  return addMesh(scene, new CylinderGeometry(radiusTop, radiusBottom, height, segments), new MeshStandardMaterial({ color, roughness: 0.76 }), position, [1, 1, 1], rotation);
}

function textTexture(lines: readonly string[], background: string, foreground: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 320;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, background);
    gradient.addColorStop(1, '#fff1d7');
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = 'rgba(126, 74, 51, .52)';
    context.lineWidth = 10;
    context.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
    context.fillStyle = foreground;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = 'bold 56px Georgia, serif';
    context.fillText(lines[0] ?? '', canvas.width / 2, 122);
    context.font = '36px Georgia, serif';
    context.fillText(lines[1] ?? '', canvas.width / 2, 221);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = 'srgb';
  texture.anisotropy = 4;
  return texture;
}

function addPlatform(scene: Scene): void {
  const baseMaterial = new MeshStandardMaterial({ color: palette.soil, roughness: 0.92 });
  const soilMaterial = new MeshStandardMaterial({ color: 0x9b704f, roughness: 0.94 });
  const turfMaterial = new MeshStandardMaterial({ color: palette.turf, roughness: 0.96 });
  const base = addMesh(scene, new BoxGeometry(11.7, 0.64, 12.45), baseMaterial, [0, -0.47, 0], [1, 1, 1], [0, 0, 0], 'garden-earth-cutaway-base');
  base.castShadow = true;
  base.receiveShadow = true;
  const soil = addMesh(scene, roundedSolid(11.45, 12.2, 0.5, 0.52), soilMaterial, [0, -0.55, 0], [1, 1, 1], [0, 0, 0], 'rounded-earth-layer');
  soil.castShadow = true;
  soil.receiveShadow = true;
  const turf = addMesh(scene, new ShapeGeometry(roundedRectangle(11.16, 11.92, 0.45)), turfMaterial, [0, 0.055, 0], [1, 1, 1], [-Math.PI / 2, 0, 0], 'soft-lawn-top');
  turf.receiveShadow = true;

  box(scene, [11.72, 0.13, 0.14], [0, -0.72, 6.05], 0x76533d);
  box(scene, [11.72, 0.13, 0.14], [0, -0.72, -6.05], 0x76533d);
}

function addStonePath(scene: Scene): void {
  const stoneColors = [0xe4d7bb, 0xcab99c, 0xf0e4cc, 0xd4c5aa];
  for (let index = 0; index < 18; index += 1) {
    const progress = index / 17;
    const z = 5.05 - progress * 4.45;
    const x = Math.sin(progress * Math.PI * 1.25) * 0.24;
    const width = index % 4 === 0 ? 0.84 : 0.68;
    const stone = addMesh(scene, roundedSolid(width, 0.48 + (index % 3) * 0.06, 0.075, 0.12),
      new MeshStandardMaterial({ color: stoneColors[index % stoneColors.length], roughness: 0.9 }),
      [x, 0.045, z], [1, 1, 1], [0, 0, (index % 2 ? 1 : -1) * 0.08], `path-stone-${index + 1}`);
    stone.receiveShadow = true;
  }
  const steppingMaterial = new MeshStandardMaterial({ color: 0xb6a080, roughness: 0.9 });
  for (const side of [-1, 1]) {
    for (let index = 0; index < 10; index += 1) {
      const z = 4.95 - index * 0.42;
      const x = side * (0.93 + Math.sin(index * 1.1) * 0.14);
      addMesh(scene, new SphereGeometry(0.095 + (index % 3) * 0.02, 7, 5), steppingMaterial, [x, 0.105, z], [1.45, 0.42, 0.85]);
    }
  }
}

function addHouse(scene: Scene): void {
  const x = -3.72;
  const z = -3.45;
  const deck = box(scene, [3.22, 0.2, 2.75], [x, 0.14, z], 0x76543c);
  deck.receiveShadow = true;
  for (let plank = 0; plank < 8; plank += 1) {
    box(scene, [3.12, 0.035, 0.31], [x, 0.255, z - 1.14 + plank * 0.32], plank % 2 ? 0x9c714d : 0x8c6243);
  }
  box(scene, [1.32, 0.16, 0.38], [x, 0.29, z + 1.52], 0x79533a);
  box(scene, [1.2, 0.055, 0.28], [x, 0.385, z + 1.49], 0xb18155);

  box(scene, [2.55, 1.42, 0.14], [x, 0.98, z - 1.08], 0xf3dfbd);
  box(scene, [0.12, 1.72, 2.42], [x - 1.38, 1.08, z + 0.03], 0xe7cfae);
  box(scene, [0.12, 1.72, 2.42], [x + 1.38, 1.08, z + 0.03], 0xe7cfae);
  // A paneled entrance and timber lattice give the small pavilion a lived-in house shape.
  box(scene, [0.94, 1.26, 0.055], [x, 1.02, z - 1.168], 0x875a3e);
  box(scene, [0.77, 1.08, 0.025], [x, 1.06, z - 1.205], 0x624637);
  box(scene, [0.69, 0.035, 0.02], [x, 1.55, z - 1.224], 0xbd9366);
  box(scene, [0.69, 0.035, 0.02], [x, 0.59, z - 1.224], 0xbd9366);
  const doorKnob = new Mesh(new SphereGeometry(0.035, 10, 8), new MeshStandardMaterial({ color: 0xd4ad68, metalness: 0.35, roughness: 0.4 }));
  doorKnob.position.set(x + 0.27, 1.0, z - 1.245);
  scene.add(doorKnob);
  const windowGlass = new MeshStandardMaterial({ color: 0x657568, roughness: 0.5, metalness: 0.06 });
  for (const side of [-1, 1]) {
    const outerX = x + side * 1.455;
    box(scene, [0.035, 0.82, 0.9], [outerX, 1.34, z - 0.02], 0x596c5b);
    for (const offset of [-0.49, 0.49]) box(scene, [0.07, 0.94, 0.07], [outerX + side * 0.025, 1.34, z - 0.02 + offset], 0x78533d);
    for (const height of [0.88, 1.8]) box(scene, [0.07, 0.075, 1.05], [outerX + side * 0.025, height, z - 0.02], 0x78533d);
    for (const offset of [-0.17, 0.17]) box(scene, [0.045, 0.78, 0.045], [outerX + side * 0.055, 1.34, z - 0.02 + offset], 0xa47752);
    box(scene, [0.045, 0.045, 0.91], [outerX + side * 0.055, 1.34, z - 0.02], 0xa47752);
    const pane = box(scene, [0.025, 0.025, 0.24], [outerX + side * 0.07, 1.34, z - 0.02], 0x81917b);
    pane.material = windowGlass;
  }
  for (const postX of [-1.48, 1.48]) {
    for (const postZ of [-1.2, 1.15]) {
      const post = box(scene, [0.14, 2.18, 0.14], [x + postX, 1.28, z + postZ], 0x79523b);
      post.castShadow = true;
      for (const trimY of [0.38, 2.12]) {
        cylinder(scene, 0.115, 0.115, 0.055, [x + postX, trimY, z + postZ], 0xb08359, [0, 0, 0], 8);
      }
    }
  }
  box(scene, [3.4, 0.18, 0.18], [x, 2.37, z - 1.22], 0x79523b);
  box(scene, [3.4, 0.18, 0.18], [x, 2.37, z + 1.18], 0x79523b);
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      const bracket = box(scene, [0.48, 0.075, 0.075], [x + side * 1.27, 2.21, z + front * 1.03], 0x8a5b3c, [0, 0, side * 0.43]);
      bracket.castShadow = true;
    }
  }

  // Open front, soft curtains, and the warm tea table make the pavilion feel inhabited.
  const curtainMaterial = new MeshStandardMaterial({ color: 0xffedd8, roughness: 0.91, side: DoubleSide });
  for (const side of [-1, 1]) {
    const curtain = addMesh(scene, new PlaneGeometry(0.55, 1.55), curtainMaterial, [x + side * 1.05, 1.33, z + 1.08]);
    curtain.rotation.y = side * 0.06;
    curtain.castShadow = true;
  }
  box(scene, [0.82, 0.12, 0.5], [x, 0.78, z + 0.02], 0x91623f);
  for (const legX of [-0.31, 0.31]) cylinder(scene, 0.032, 0.045, 0.53, [x + legX, 0.48, z + 0.02], 0x795137, [0, 0, 0], 7);
  for (const cupX of [-0.18, 0.18]) {
    cylinder(scene, 0.067, 0.082, 0.105, [x + cupX, 0.895, z + 0.02], 0xf6ead3, [0, 0, 0], 12);
    cylinder(scene, 0.051, 0.051, 0.012, [x + cupX, 0.952, z + 0.02], 0x80503b, [0, 0, 0], 12);
  }
  const lamp = addMesh(scene, new SphereGeometry(0.13, 12, 9), new MeshStandardMaterial({ color: 0xffd992, emissive: 0xffa938, emissiveIntensity: 1.0, roughness: 0.3 }), [x, 1.93, z + 0.72]);
  const pavilionLight = new PointLight(0xffc879, 1.2, 4.2, 2);
  pavilionLight.position.copy(lamp.position);
  scene.add(pavilionLight);

  const roofRidgeY = 3.12;
  const tileGeometry = new BoxGeometry(0.36, 0.12, 0.43);
  const tileColors = [0xb44b3a, 0xc05a44, 0xa94337, 0xca6950];
  const tileMaterial = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.63 });
  const tiles = new InstancedMesh(tileGeometry, tileMaterial, 80);
  const tileObject = new Object3D();
  const tileColor = new Color(0xffffff);
  // Repeated roof tiles share geometry and draw calls, with four warm kiln tones.
  let tileNumber = 0;
  for (const side of [-1, 1]) {
    for (let row = 0; row < 5; row += 1) {
      const offset = 0.18 + row * 0.28;
      const y = roofRidgeY - offset * 0.63;
      for (let column = 0; column < 8; column += 1) {
        const tileX = x + side * offset;
        const tileZ = z - 1.44 + column * 0.41;
        tileObject.position.set(tileX, y, tileZ);
        tileObject.rotation.set(0, 0, side * 0.56);
        tileObject.updateMatrix();
        tiles.setMatrixAt(tileNumber, tileObject.matrix);
        tileColor.setHex(tileColors[tileNumber % tileColors.length]);
        tiles.setColorAt(tileNumber, tileColor);
        tileNumber += 1;
      }
    }
  }
  tiles.count = tileNumber;
  tiles.name = 'terracotta-roof-tiles-instanced';
  tiles.castShadow = true;
  tiles.computeBoundingSphere();
  scene.add(tiles);
  const leftRoof = box(scene, [1.82, 0.16, 3.45], [x - 0.76, 2.69, z], 0xa94437, [0, 0, 0.55]);
  const rightRoof = box(scene, [1.82, 0.16, 3.45], [x + 0.76, 2.69, z], 0xb54c3e, [0, 0, -0.55]);
  leftRoof.castShadow = rightRoof.castShadow = true;
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const finial = addMesh(scene, new SphereGeometry(0.14, 8, 6), new MeshStandardMaterial({ color: 0x9b4539, roughness: 0.68 }),
        [x + side * 1.57, 2.24, z + end * 1.58], [1.25, 0.8, 0.75], [0, 0, side * 0.3]);
      finial.castShadow = true;
    }
  }
  box(scene, [0.2, 0.2, 3.52], [x, roofRidgeY, z], 0x8c4439);
  for (let column = 0; column < 8; column += 1) {
    const cap = cylinder(scene, 0.105, 0.105, 0.46, [x, 3.11, z - 1.44 + column * 0.41], 0x9d4539, [0, 0, Math.PI / 2], 8);
    cap.castShadow = true;
  }
}

function addBamboo(scene: Scene): Group {
  const fallback = new Group();
  fallback.name = 'built-in-bamboo-fallback';
  const caneMaterial = new MeshStandardMaterial({ color: 0x7d9654, roughness: 0.78 });
  const nodeMaterial = new MeshStandardMaterial({ color: 0x99a56a, roughness: 0.72 });
  const clusters = [{ x: -4.98, z: 0.2 }, { x: 4.94, z: 0.28 }, { x: -4.82, z: 4.7 }];
  const allLeaves: BambooLeafMotion[] = [];
  clusters.forEach((cluster, clusterIndex) => {
    const grove = new Group();
    grove.name = `fallback-bamboo-grove-${clusterIndex + 1}`;
    grove.position.set(cluster.x, 0, cluster.z);
    fallback.add(grove);
    for (let cane = 0; cane < 5; cane += 1) {
      const height = 2.35 + (cane % 3) * 0.38;
      const angle = cane * 1.27;
      const x = Math.cos(angle) * (0.12 + cane * 0.035);
      const z = Math.sin(angle) * (0.12 + cane * 0.035);
      const trunk = new Mesh(new CylinderGeometry(0.034, 0.06, height, 9), caneMaterial);
      trunk.position.set(x, 0.08 + height / 2, z);
      trunk.rotation.set(Math.sin(angle) * 0.08, 0, Math.cos(angle) * 0.07);
      trunk.castShadow = true;
      grove.add(trunk);
      for (let node = 1; node < 5; node += 1) {
        const nodeRing = new Mesh(new CylinderGeometry(0.061, 0.061, 0.04, 9), nodeMaterial);
        nodeRing.position.set(x, 0.08 + height * node / 5, z);
        grove.add(nodeRing);
      }
    }
    allLeaves.push(...addBambooFoliage(grove, clusterIndex));
  });
  fallback.userData['bambooLeafMotions'] = allLeaves;
  scene.add(fallback);
  return fallback;
}

function addPondAndBridge(scene: Scene, picker: GardenInteractionPicker, register: (mesh: Object3D, id: GardenHotspotId) => void): { water: Mesh; ripple: Mesh; bridgeTarget: Mesh } {
  const center: [number, number, number] = [3.63, 0.085, -3.62];
  const shoreline = addMesh(scene, new CircleGeometry(1, 64), new MeshStandardMaterial({ color: 0xa5a176, roughness: 0.96 }), center, [2.02, 1.57, 1], [-Math.PI / 2, 0, 0], 'lotus-pond-bank');
  shoreline.position.y = 0.072;
  shoreline.receiveShadow = true;
  const waterMaterial = new MeshPhysicalMaterial({ color: palette.water, roughness: 0.25, metalness: 0.06, clearcoat: 0.7, clearcoatRoughness: 0.18, side: DoubleSide });
  const water = addMesh(scene, new CircleGeometry(1, 64), waterMaterial, center, [1.82, 1.37, 1], [-Math.PI / 2, 0, 0], 'turquoise-lotus-pond');
  water.position.y = 0.11;
  water.receiveShadow = true;
  const ripple = addMesh(scene, new RingGeometry(0.34, 0.39, 48), new MeshBasicMaterial({ color: 0xecfbef, transparent: true, opacity: 0.38, side: DoubleSide }),
    [3.05, 0.125, -3.48], [1, 1, 1], [-Math.PI / 2, 0, 0], 'slow-water-ripple');
  ripple.visible = false;

  const shoreRocks = new MeshStandardMaterial({ color: 0xc1b39a, roughness: 0.88 });
  for (let index = 0; index < 19; index += 1) {
    const angle = index / 19 * Math.PI * 2;
    const x = center[0] + Math.cos(angle) * (1.78 + (index % 3) * 0.08);
    const z = center[2] + Math.sin(angle) * (1.29 + (index % 2) * 0.08);
    const rock = addMesh(scene, new SphereGeometry(0.14 + (index % 3) * 0.015, 8, 6), shoreRocks, [x, 0.13, z], [1.18, 0.5, 0.78]);
    rock.castShadow = true;
  }

  const lilyMaterial = new MeshStandardMaterial({ color: 0x5f9671, roughness: 0.72, side: DoubleSide });
  const lilyPositions: readonly [number, number, number][] = [[3.05, 0.14, -4.0], [4.12, 0.14, -3.15], [4.35, 0.14, -4.05], [2.9, 0.14, -3.02]];
  for (const [index, lily] of lilyPositions.entries()) {
    const leaf = addMesh(scene, new CircleGeometry(0.26, 9), lilyMaterial, lily, [1.4, 0.82, 1], [-Math.PI / 2, 0, index * 0.36]);
    leaf.rotation.z += 0.55;
    const centerMesh = addMesh(scene, new SphereGeometry(0.085, 9, 6), new MeshStandardMaterial({ color: 0xf3c365, roughness: 0.65 }), [lily[0], 0.19, lily[2]], [1, 0.55, 1]);
    void centerMesh;
    for (let petal = 0; petal < 7; petal += 1) {
      const angle = petal / 7 * Math.PI * 2;
      addMesh(scene, new SphereGeometry(0.12, 8, 5), new MeshStandardMaterial({ color: index % 2 ? 0xffe7ef : 0xf6bfd0, roughness: 0.55 }),
        [lily[0] + Math.cos(angle) * 0.12, 0.195, lily[2] + Math.sin(angle) * 0.12], [0.58, 0.38, 1.45], [-Math.PI / 2, 0, angle]);
    }
  }

  for (let index = 0; index < 10; index += 1) {
    const x = 2.53 + index * 0.235;
    const archY = 0.31 + Math.sin(index / 9 * Math.PI) * 0.20;
    const plank = box(scene, [0.21, 0.105, 0.74], [x, archY, -3.58], index % 2 ? 0x93633f : 0xb1794f, [0, 0, 0]);
    plank.receiveShadow = true;
  }
  for (const side of [-1, 1]) {
    for (let post = 0; post < 5; post += 1) {
      const x = 2.58 + post * 0.47;
      const archY = 0.58 + Math.sin(post / 4 * Math.PI) * 0.20;
      cylinder(scene, 0.045, 0.055, 0.42, [x, archY, -3.58 + side * 0.32], 0x805239, [0, 0, 0], 7);
    }
    for (let segment = 0; segment < 8; segment += 1) {
      const x = 2.64 + segment * 0.29;
      const archY = 0.75 + Math.sin((segment + 0.25) / 8 * Math.PI) * 0.17;
      box(scene, [0.33, 0.075, 0.07], [x, archY, -3.58 + side * 0.32], 0x9f6946, [0, 0, 0.08]);
    }
  }
  const bridgeTarget = addMesh(scene, new SphereGeometry(0.9, 10, 7), new MeshBasicMaterial({ colorWrite: false, transparent: true, opacity: 0, depthWrite: false }), [3.62, 0.5, -3.58]);
  bridgeTarget.name = 'bridge-water-picking-target';
  register(bridgeTarget, 'bridge-water');
  picker.register(bridgeTarget, 'bridge-water');
  return { water, ripple, bridgeTarget };
}

function addBench(scene: Scene, register: (mesh: Object3D, id: GardenHotspotId) => void, picker: GardenInteractionPicker): void {
  const wood = new MeshStandardMaterial({ color: 0x916343, roughness: 0.72 });
  const paleWood = new MeshStandardMaterial({ color: 0xc09262, roughness: 0.72 });
  const seat = box(scene, [1.95, 0.15, 0.49], [0, 0.66, 0.28], 0x976845);
  seat.castShadow = seat.receiveShadow = true;
  for (let plank = 0; plank < 4; plank += 1) {
    box(scene, [1.91, 0.055, 0.1], [0, 0.77, 0.1 + plank * 0.12], plank % 2 ? 0xb18355 : 0x9c6d48);
  }
  for (const side of [-1, 1]) {
    for (const legZ of [-0.1, 0.58]) {
      const leg = box(scene, [0.13, 0.55, 0.13], [side * 0.76, 0.39, legZ], 0x72513b);
      leg.castShadow = true;
    }
    box(scene, [0.16, 0.15, 0.85], [side * 0.88, 1.02, 0.28], 0x79563e);
    const arm = addMesh(scene, new SphereGeometry(0.12, 9, 6), paleWood, [side * 0.84, 1.08, 0.26], [1, 0.45, 2.2]);
    arm.castShadow = true;
  }
  for (let slat = 0; slat < 6; slat += 1) {
    const back = box(scene, [0.25, 0.6, 0.11], [-0.77 + slat * 0.308, 1.18, -0.015], slat % 2 ? 0x9c704b : 0xb1835b, [0, 0, -0.05]);
    back.castShadow = true;
  }
  for (const side of [-1, 1]) {
    box(scene, [0.14, 0.1, 0.69], [side * 0.75, 0.98, 0.32], 0xd1aa70);
  }
  const target = addMesh(scene, new BoxGeometry(2.25, 2.2, 1.55), new MeshBasicMaterial({ colorWrite: false, transparent: true, opacity: 0, depthWrite: false }), [0, 1.08, 0.43]);
  target.name = 'double-bench-picking-target';
  register(target, 'bench');
  picker.register(target, 'bench');
  void wood;
}

function addLetterBox(scene: Scene, picker: GardenInteractionPicker, register: (mesh: Object3D, id: GardenHotspotId) => void): void {
  const x = -1.75;
  const z = 1.38;
  const post = box(scene, [0.105, 0.8, 0.105], [x, 0.44, z], 0x76513a);
  post.castShadow = true;
  const body = box(scene, [0.69, 0.55, 0.5], [x, 0.9, z], 0x9e413b);
  body.castShadow = true;
  const roof = addMesh(scene, new ConeGeometry(0.52, 0.28, 4), new MeshStandardMaterial({ color: 0xb85648, roughness: 0.72 }), [x, 1.29, z], [1, 0.8, 0.72], [0, Math.PI / 4, 0]);
  roof.castShadow = true;
  box(scene, [0.37, 0.19, 0.045], [x, 0.99, z + 0.27], 0xf5d59a);
  const slot = box(scene, [0.28, 0.035, 0.025], [x, 1.15, z + 0.27], 0x57382e);
  slot.castShadow = false;
  const target = addMesh(scene, new BoxGeometry(0.98, 1.44, 0.91), new MeshBasicMaterial({ colorWrite: false, transparent: true, opacity: 0, depthWrite: false }), [x, 0.98, z]);
  target.name = 'letter-box-picking-target';
  register(target, 'letter-box');
  picker.register(target, 'letter-box');
}

function addLantern(scene: Scene, picker: GardenInteractionPicker, register: (mesh: Object3D, id: GardenHotspotId) => void): { mesh: Mesh; glow: PointLight } {
  const x = 1.76;
  const z = 1.32;
  cylinder(scene, 0.055, 0.075, 0.48, [x, 0.29, z], 0x80603e, [0, 0, 0], 8);
  const lanternFrame = new MeshStandardMaterial({ color: 0x75523d, roughness: 0.62, metalness: 0.18 });
  const glass = new MeshStandardMaterial({ color: 0xffdc99, emissive: 0xffaf3b, emissiveIntensity: 1.05, roughness: 0.32, transparent: true, opacity: 0.94 });
  box(scene, [0.3, 0.08, 0.3], [x, 0.62, z], 0x79563d);
  const lightBody = addMesh(scene, new BoxGeometry(0.23, 0.29, 0.23), glass, [x, 0.81, z]);
  for (const side of [-1, 1]) box(scene, [0.04, 0.36, 0.04], [x + side * 0.14, 0.8, z], 0x6b4936);
  for (const side of [-1, 1]) box(scene, [0.28, 0.035, 0.28], [x, 0.99 + side * 0.17, z], 0x75523d);
  const cap = addMesh(scene, new ConeGeometry(0.25, 0.25, 4), lanternFrame, [x, 1.18, z], [1, 0.78, 1], [0, Math.PI / 4, 0]);
  cap.castShadow = true;
  const glow = new PointLight(0xffcf78, 1.0, 4.5, 1.7);
  glow.position.set(x, 0.88, z);
  scene.add(glow);
  const target = addMesh(scene, new SphereGeometry(0.53, 9, 7), new MeshBasicMaterial({ colorWrite: false, transparent: true, opacity: 0, depthWrite: false }), [x, 0.84, z]);
  target.name = 'garden-lantern-picking-target';
  register(target, 'lantern');
  picker.register(target, 'lantern');
  return { mesh: lightBody, glow };
}

function addFence(scene: Scene): void {
  const wood = new MeshStandardMaterial({ color: 0x9c704b, roughness: 0.83 });
  for (const side of [-1, 1]) {
    for (let index = 0; index < 8; index += 1) {
      const z = -0.3 + index * 0.69;
      const post = addMesh(scene, new BoxGeometry(0.11, 0.64, 0.11), wood, [side * 5.12, 0.33, z]);
      post.castShadow = true;
      addMesh(scene, new BoxGeometry(0.09, 0.09, 0.71), wood, [side * 5.12, 0.27, z + 0.33]);
      addMesh(scene, new BoxGeometry(0.09, 0.09, 0.71), wood, [side * 5.12, 0.48, z + 0.33]);
    }
  }
  for (let index = 0; index < 8; index += 1) {
    const x = -4.88 + index * 1.39;
    if (Math.abs(x) < 1.1) continue;
    addMesh(scene, new BoxGeometry(0.11, 0.61, 0.11), wood, [x, 0.31, 5.25]);
    addMesh(scene, new BoxGeometry(1.42, 0.09, 0.09), wood, [x + 0.67, 0.25, 5.25]);
    addMesh(scene, new BoxGeometry(1.42, 0.09, 0.09), wood, [x + 0.67, 0.47, 5.25]);
  }
}

function addGardenSign(scene: Scene): void {
  const board = box(scene, [2.38, 0.86, 0.15], [0, 0.77, 5.36], 0x83583f);
  board.castShadow = true;
  for (const side of [-1, 1]) {
    cylinder(scene, 0.045, 0.06, 0.98, [side * 0.88, 0.48, 5.36], 0x745039, [0, 0, 0], 7);
  }
  const texture = textTexture(['Khu vườn tình yêu', 'của Hùng và Quỳnh'], '#f0dfbf', '#784b3b');
  const sign = addMesh(scene, new PlaneGeometry(2.17, 0.71), new MeshBasicMaterial({ map: texture, toneMapped: false }), [0, 0.78, 5.442]);
  sign.name = 'vietnamese-love-garden-sign';
}

function addGardenLights(scene: Scene): void {
  for (const side of [-1, 1]) {
    for (let index = 0; index < 3; index += 1) {
      const x = side * (1.15 + index * 0.48);
      const z = 3.8 - index * 1.55;
      cylinder(scene, 0.033, 0.05, 0.42, [x, 0.25, z], 0x74523b, [0, 0, 0], 7);
      const lantern = addMesh(scene, new SphereGeometry(0.12, 10, 7), new MeshStandardMaterial({ color: 0xffe5b0, emissive: 0xffbf5a, emissiveIntensity: 0.75, roughness: 0.3 }), [x, 0.55, z], [1, 1.2, 1]);
      lantern.castShadow = false;
    }
  }
}

function addPavilionTrellis(scene: Scene): void {
  const x = -2.12;
  const z = -1.35;
  const timber = new MeshStandardMaterial({ color: 0x9a6946, roughness: 0.8 });
  for (const xOffset of [-0.9, 0.9]) {
    box(scene, [0.11, 2.1, 0.11], [x + xOffset, 1.08, z], 0x906342);
  }
  for (let beam = 0; beam < 6; beam += 1) {
    box(scene, [0.08, 0.08, 1.98], [x - 0.9 + beam * 0.36, 2.08, z], beam % 2 ? 0x986847 : 0x875a3f);
  }
  box(scene, [2.05, 0.09, 0.12], [x, 2.13, z], 0x875a3f);
  const vine = new MeshStandardMaterial({ color: 0x68865a, roughness: 0.84 });
  for (let leaf = 0; leaf < 28; leaf += 1) {
    const vx = x - 0.92 + (leaf % 14) * 0.14;
    const vy = 1.0 + (leaf % 4) * 0.25;
    const vz = z + (leaf % 3 - 1) * 0.12;
    const foliage = addMesh(scene, new SphereGeometry(0.16, 7, 5), vine, [vx, vy, vz], [1.4, 0.34, 0.66], [0, leaf * 0.43, 0.2]);
    foliage.name = 'bamboo-frond';
    foliage.castShadow = true;
  }
  void timber;
}

function addPondGrasses(scene: Scene): void {
  const reedMaterial = new MeshStandardMaterial({ color: 0x81975a, roughness: 0.85 });
  for (let index = 0; index < 12; index += 1) {
    const angle = index / 12 * Math.PI * 2;
    const x = 3.63 + Math.cos(angle) * 2.13;
    const z = -3.62 + Math.sin(angle) * 1.57;
    if (index % 2 === 0) {
      const reed = addMesh(scene, new ConeGeometry(0.035, 0.74 + (index % 4) * 0.08, 5), reedMaterial, [x, 0.4, z], [1, 1, 1], [Math.cos(angle) * 0.2, 0, Math.sin(angle) * 0.2]);
      reed.castShadow = true;
    }
  }
}

function addDistantRiceClumps(scene: Scene): void {
  const gold = new MeshStandardMaterial({ color: 0xc8a45e, roughness: 0.84 });
  const green = new MeshStandardMaterial({ color: 0x6d8959, roughness: 0.9 });
  for (const [x, z] of [[-4.72, 2.8], [4.75, 1.2], [-4.76, -1.45], [2.8, 4.9], [-2.5, 4.9]] as const) {
    for (let stalk = 0; stalk < 5; stalk += 1) {
      const angle = stalk * Math.PI * 0.4;
      const mesh = addMesh(scene, new ConeGeometry(0.036, 0.62 + (stalk % 3) * 0.1, 5), stalk % 3 ? green : gold,
        [x + Math.cos(angle) * 0.12, 0.36, z + Math.sin(angle) * 0.12], [1, 1, 1], [Math.sin(angle) * 0.22, 0, Math.cos(angle) * 0.18]);
      mesh.castShadow = true;
    }
  }
}

function addButterflies(scene: Scene, register: (mesh: Object3D, id: GardenHotspotId) => void, picker: GardenInteractionPicker): { group: Group; target: Mesh } {
  const group = new Group();
  group.name = 'summer-butterflies';
  const wingShape = new Shape();
  wingShape.moveTo(0, 0);
  wingShape.bezierCurveTo(0.08, 0.27, 0.43, 0.42, 0.44, 0.14);
  wingShape.bezierCurveTo(0.46, -0.02, 0.21, -0.12, 0, 0);
  const wingGeometry = new ShapeGeometry(wingShape);
  const wingColors = [0xfff6e7, 0xffc8d5, 0xffe0a0];
  for (let index = 0; index < 3; index += 1) {
    const butterfly = new Group();
    butterfly.name = `butterfly-${index + 1}`;
    const butterflyStart = GARDEN_BUTTERFLY_STARTS[index];
    butterfly.position.set(butterflyStart[0], butterflyStart[1], butterflyStart[2]);
    const wingMaterial = new MeshStandardMaterial({ color: wingColors[index], roughness: 0.49, side: DoubleSide, emissive: wingColors[index], emissiveIntensity: 0.035 });
    const left = new Mesh(wingGeometry, wingMaterial);
    left.position.x = -0.025;
    left.rotation.y = -0.09;
    const right = new Mesh(wingGeometry, wingMaterial);
    right.scale.x = -1;
    right.position.x = 0.025;
    right.rotation.y = 0.09;
    butterfly.add(left, right);
    const body = new Mesh(new CylinderGeometry(0.026, 0.035, 0.28, 6), new MeshStandardMaterial({ color: 0x76523a, roughness: 0.85 }));
    body.rotation.x = Math.PI / 2;
    body.position.y = -0.04;
    butterfly.add(body);
    butterfly.userData['wings'] = [left, right];
    group.add(butterfly);
  }
  scene.add(group);
  const target = addMesh(scene, new SphereGeometry(0.5, 8, 6), new MeshBasicMaterial({ colorWrite: false, transparent: true, opacity: 0, depthWrite: false }), GARDEN_BUTTERFLY_STARTS[0]);
  target.name = 'butterfly-picking-target';
  register(target, 'butterfly');
  picker.register(target, 'butterfly');
  return { group, target };
}

function addBirds(scene: Scene): Group {
  const flock = new Group();
  flock.name = 'two-swallows';
  const bodyMaterial = new MeshStandardMaterial({ color: 0x4c5652, roughness: 0.74 });
  const wingMaterial = new MeshStandardMaterial({ color: 0x5d625d, roughness: 0.78, side: DoubleSide });
  for (let index = 0; index < 2; index += 1) {
    const bird = new Group();
    const birdStart = GARDEN_SPARROW_STARTS[index];
    bird.position.set(birdStart[0], birdStart[1], birdStart[2]);
    const body = new Mesh(new SphereGeometry(0.105, 8, 6), bodyMaterial);
    body.scale.set(1.45, 0.6, 0.72);
    const leftWing = new Mesh(new ConeGeometry(0.12, 0.45, 3), wingMaterial);
    leftWing.position.set(-0.22, 0.035, 0);
    leftWing.rotation.z = Math.PI / 2;
    const rightWing = new Mesh(new ConeGeometry(0.12, 0.45, 3), wingMaterial);
    rightWing.position.set(0.22, 0.035, 0);
    rightWing.rotation.z = -Math.PI / 2;
    bird.add(body, leftWing, rightWing);
    bird.userData['wings'] = [leftWing, rightWing];
    flock.add(bird);
  }
  scene.add(flock);
  return flock;
}

export function createRoseGardenWorld(scene: Scene, picker: GardenInteractionPicker, options: RoseGardenWorldOptions): RoseGardenWorldResult {
  scene.background = new Color(0xf5dfd1);
  scene.fog = new FogExp2(0xf5dfd1, 0.0085);
  const fillLight = new HemisphereLight(0xfff3de, 0x7f9678, 1.65);
  fillLight.name = 'warm-garden-hemisphere';
  scene.add(fillLight);
  const keyLight = new DirectionalLight(0xffe9c5, 2.2);
  keyLight.name = 'late-summer-sun';
  keyLight.position.set(-5.5, 10, 7.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(options.mobile ? 512 : 768, options.mobile ? 512 : 768);
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 9;
  keyLight.shadow.camera.bottom = -8;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 25;
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.radius = 5;
  scene.add(keyLight);
  const fill = new DirectionalLight(0xffb6bd, 0.48);
  fill.position.set(5, 5, -6);
  scene.add(fill);

  addPlatform(scene);
  addFence(scene);
  addHouse(scene);
  addPavilionTrellis(scene);
  const bambooFallback = addBamboo(scene);
  addDistantRiceClumps(scene);
  addStonePath(scene);
  addBench(scene, (mesh, id) => picker.register(mesh, id), picker);
  const pond = addPondAndBridge(scene, picker, (mesh, id) => picker.register(mesh, id));
  addPondGrasses(scene);
  addLetterBox(scene, picker, (mesh, id) => picker.register(mesh, id));
  const lantern = addLantern(scene, picker, (mesh, id) => picker.register(mesh, id));
  addGardenLights(scene);
  addGardenSign(scene);
  const butterflies = addButterflies(scene, (mesh, id) => picker.register(mesh, id), picker);
  const birds = addBirds(scene);
  const fauna = createGardenFauna(butterflies.group, birds, butterflies.target, bambooFallback);
  const roses = createRoseGarden(scene, picker, { mobile: options.mobile, seed: options.seed });

  // A few shaded rose-toned pavers lead the eye from the pavilion into the central path.
  const borderStone = new MeshStandardMaterial({ color: 0xcbb99d, roughness: 0.92 });
  for (let index = 0; index < 7; index += 1) {
    const x = -1.22 + index * 0.39;
    if (Math.abs(x) < 0.55) continue;
    addMesh(scene, new SphereGeometry(0.16, 8, 5), borderStone, [x, 0.105, 0.98 - (index % 2) * 0.15], [1.3, 0.38, 0.82]);
  }
  let night = false;
  const setNight = (enabled: boolean) => {
    night = enabled;
    const sky = new Color(enabled ? 0x5a6374 : 0xf5dfd1);
    scene.background = sky;
    scene.fog = new FogExp2(enabled ? 0x5a6374 : 0xf5dfd1, enabled ? 0.011 : 0.0085);
    fillLight.intensity = enabled ? 0.85 : 1.65;
    keyLight.intensity = enabled ? 0.72 : 2.2;
    keyLight.color.setHex(enabled ? 0xb5c5ea : 0xffe9c5);
    lantern.glow.intensity = enabled ? 3.0 : 1.0;
    lantern.glow.distance = enabled ? 6.4 : 4.5;
    const glass = lantern.mesh.material as MeshStandardMaterial;
    glass.color.setHex(enabled ? 0xffd778 : 0xffdc99);
    glass.emissiveIntensity = enabled ? 2.2 : 1.05;
  };

  let disposed = false;
  return {
    roses,
    fauna,
    water: pond.water,
    ripple: pond.ripple,
    butterflies: butterflies.group,
    butterflyTarget: butterflies.target,
    lanternGlow: lantern.glow,
    lanternMesh: lantern.mesh,
    keyLight,
    fillLight,
    setNight,
    isNight: () => night,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      fauna.dispose();
    }
  };
}

