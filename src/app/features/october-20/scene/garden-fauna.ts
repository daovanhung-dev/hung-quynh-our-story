import {
  AnimationMixer,
  Box3,
  Group,
  Mesh,
  Vector3,
  type Object3D
} from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { addBambooFoliage, type BambooLeafMotion } from './garden-bamboo';

const BUTTERFLY_FILE = 'october-20/models/butterfly-rukh3d.gltf';
const SPARROW_FILE = 'october-20/models/sparrow-microsoft.glb';
const BAMBOO_FILE = 'october-20/models/quaternius-bamboo.glb';

export const GARDEN_BUTTERFLY_STARTS = [
  [-2.12, 1.34, 1.42],
  [2.12, 1.48, 1.28],
  [3.18, 1.3, -1.55]
] as const;

export const GARDEN_SPARROW_STARTS = [
  [-0.95, 1.52, -1.48],
  [1.55, 1.72, -1.62]
] as const;

const BUTTERFLY_LOOPS = [
  { radiusX: 0.42, radiusZ: 0.48, speed: 0.56 },
  { radiusX: 0.48, radiusZ: 0.52, speed: 0.5 },
  { radiusX: 0.36, radiusZ: 0.42, speed: 0.61 }
] as const;

const SPARROW_LOOPS = [
  { radiusX: 0.9, radiusZ: 0.62, speed: 0.24 },
  { radiusX: 0.82, radiusZ: 0.7, speed: 0.2 }
] as const;

function offsetWave(time: number, frequency: number, phase: number, amplitude: number, cosine = false): number {
  const wave = cosine ? Math.cos : Math.sin;
  return (wave(time * frequency + phase) - wave(phase)) * amplitude;
}

function butterflyFlightPosition(
  start: readonly [number, number, number],
  loop: (typeof BUTTERFLY_LOOPS)[number],
  index: number,
  elapsedSeconds: number
): Vector3 {
  const time = elapsedSeconds * loop.speed;
  const phase = index * 2.1;
  return new Vector3(
    start[0]
      + offsetWave(time, 0.73, phase, loop.radiusX * 0.62)
      + offsetWave(time, 1.31, phase * 0.63, loop.radiusX * 0.24, true),
    start[1]
      + offsetWave(elapsedSeconds, 1.45, phase, 0.09)
      + offsetWave(elapsedSeconds, 0.47, phase * 0.45, 0.025, true),
    start[2]
      + offsetWave(time, 0.84, phase, loop.radiusZ * 0.62, true)
      + offsetWave(time, 1.23, phase * 1.2, loop.radiusZ * 0.22)
  );
}

function sparrowFlightPosition(
  start: readonly [number, number, number],
  loop: (typeof SPARROW_LOOPS)[number],
  index: number,
  elapsedSeconds: number
): Vector3 {
  const time = elapsedSeconds * loop.speed;
  const phase = index * 1.7;
  return new Vector3(
    start[0]
      + offsetWave(time, 0.62, phase, loop.radiusX * 0.72)
      + offsetWave(time, 1.12, phase * 0.58, loop.radiusX * 0.18, true),
    start[1]
      + offsetWave(elapsedSeconds, 1.28, phase, 0.06)
      + offsetWave(elapsedSeconds, 0.39, phase * 0.7, 0.025, true),
    start[2]
      + offsetWave(time, 0.78, phase, loop.radiusZ * 0.72, true)
      + offsetWave(time, 1.17, phase * 0.54, loop.radiusZ * 0.18)
  );
}

interface ButterflyRig {
  readonly root: Group;
  readonly mixer: AnimationMixer;
  readonly index: number;
}

interface BirdRig {
  readonly root: Group;
  readonly leftWing?: Object3D;
  readonly rightWing?: Object3D;
  readonly leftWingRest?: readonly [number, number, number];
  readonly rightWingRest?: readonly [number, number, number];
  readonly index: number;
}

interface BambooRig {
  readonly root: Group;
  readonly leaves: readonly BambooLeafMotion[];
  readonly index: number;
}

export interface GardenFaunaRuntime {
  readonly ready: Promise<void>;
  readonly update: (deltaSeconds: number, elapsedSeconds: number) => void;
  readonly dispose: () => void;
}

function smoothAngle(current: number, target: number, alpha: number): number {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + difference * alpha;
}

function positionModel(model: Object3D, desiredSpan: number): void {
  const bounds = new Box3().setFromObject(model);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const span = Math.max(size.x, size.y, size.z, 0.001);
  const scale = desiredSpan / span;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  model.traverse((object) => {
    if (object instanceof Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
}

function createButterflyInstances(
  gltf: GLTF,
  container: Group,
  count: number
): ButterflyRig[] {
  const actionClip = gltf.animations.find((clip) => clip.name === 'metarig|3') ?? gltf.animations[0];
  const butterflies: ButterflyRig[] = [];

  for (let index = 0; index < count; index += 1) {
    const root = new Group();
    root.name = `rukh3d-butterfly-${index + 1}`;
    const start = GARDEN_BUTTERFLY_STARTS[index % GARDEN_BUTTERFLY_STARTS.length];
    root.position.set(start[0], start[1], start[2]);
    root.rotation.y = Math.PI * 0.5;
    const model = SkeletonUtils.clone(gltf.scene);
    positionModel(model, 0.28);
    root.add(model);
    container.add(root);

    const mixer = new AnimationMixer(model);
    if (actionClip) {
      mixer.clipAction(actionClip).play();
      mixer.update(index * 0.37);
    }
    butterflies.push({ root, mixer, index });
  }

  return butterflies;
}

function pose(object: Object3D): readonly [number, number, number] {
  return [object.rotation.x, object.rotation.y, object.rotation.z];
}

function createSparrowInstances(gltf: GLTF, container: Group, count: number): BirdRig[] {
  const birds: BirdRig[] = [];
  for (let index = 0; index < count; index += 1) {
    const root = new Group();
    root.name = `microsoft-sparrow-${index + 1}`;
    const start = GARDEN_SPARROW_STARTS[index % GARDEN_SPARROW_STARTS.length];
    root.position.set(start[0], start[1], start[2]);
    root.rotation.y = Math.PI * 0.5;
    const model = SkeletonUtils.clone(gltf.scene);
    positionModel(model, 0.4);
    root.add(model);
    container.add(root);

    const leftWing = model.getObjectByName('sparrow L UpperArm');
    const rightWing = model.getObjectByName('sparrow R UpperArm');
    birds.push({
      root,
      leftWing,
      rightWing,
      leftWingRest: leftWing ? pose(leftWing) : undefined,
      rightWingRest: rightWing ? pose(rightWing) : undefined,
      index
    });
  }
  return birds;
}

function createBambooInstances(gltf: GLTF, container: Group): BambooRig[] {
  const clusters = [{ x: -4.98, z: 0.2 }, { x: 4.94, z: 0.28 }, { x: -4.82, z: 4.7 }];
  return clusters.map((cluster, index) => {
    const root = new Group();
    root.name = `quaternius-bamboo-grove-${index + 1}`;
    const model = SkeletonUtils.clone(gltf.scene);
    positionModel(model, 2.6);
    // The source pack models the broad base clump; narrow its horizontal span
    // so the culms read like bamboo at the garden's miniature scale.
    model.scale.x *= 0.24;
    model.scale.z *= 0.24;
    model.position.x *= 0.24;
    model.position.z *= 0.24;
    root.position.set(cluster.x, 1.3, cluster.z);
    root.rotation.y = index * 1.7;
    root.scale.setScalar(0.93 + (index % 2) * 0.1);
    root.add(model);
    const leaves = addBambooFoliage(root, index + 3);
    container.add(root);
    return { root, leaves, index };
  });
}

function animateFallbackButterfly(butterfly: Object3D, phase: number): void {
  const wings = butterfly.userData['wings'] as Object3D[] | undefined;
  if (!wings) return;
  wings[0].rotation.y = -0.12 + Math.sin(phase) * 0.72;
  wings[1].rotation.y = 0.12 - Math.sin(phase) * 0.72;
}

export function createGardenFauna(
  butterfliesFallback: Group,
  birdsFallback: Group,
  butterflyTarget: Mesh,
  bambooFallback: Group
): GardenFaunaRuntime {
  const butterflyModels = new Group();
  butterflyModels.name = 'licensed-butterfly-models';
  butterfliesFallback.add(butterflyModels);
  const birdModels = new Group();
  birdModels.name = 'licensed-sparrow-models';
  birdsFallback.add(birdModels);
  const bambooModels = new Group();
  bambooModels.name = 'licensed-quaternius-bamboo-models';
  bambooFallback.add(bambooModels);
  const fallbackBambooLeaves = (bambooFallback.userData['bambooLeafMotions'] as BambooLeafMotion[] | undefined) ?? [];

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const draco = new DRACOLoader();
  draco.setDecoderPath(new URL('our-home/draco/', document.baseURI).toString());
  draco.setWorkerLimit(2);
  loader.setDRACOLoader(draco);
  const url = (path: string) => new URL(path, document.baseURI).toString();
  let butterflyRigs: ButterflyRig[] = [];
  let birdRigs: BirdRig[] = [];
  let bambooRigs: BambooRig[] = [];
  let disposed = false;

  const ready = Promise.allSettled([
    loader.loadAsync(url(BUTTERFLY_FILE)),
    loader.loadAsync(url(SPARROW_FILE)),
    loader.loadAsync(url(BAMBOO_FILE))
  ]).then((results) => {
    draco.dispose();
    if (disposed) return;

    const butterflyResult = results[0];
    if (butterflyResult.status === 'fulfilled') {
      butterflyRigs = createButterflyInstances(butterflyResult.value, butterflyModels, 3);
      butterflyTarget.position.copy(butterflyRigs[0]?.root.position ?? new Vector3(...GARDEN_BUTTERFLY_STARTS[0]));
      butterfliesFallback.children
        .filter((child) => child !== butterflyModels)
        .forEach((child) => { child.visible = false; });
    } else {
      console.warn('[October 20 garden] Butterfly model unavailable; keeping the built-in garden butterflies.', butterflyResult.reason);
    }

    const sparrowResult = results[1];
    if (sparrowResult.status === 'fulfilled') {
      birdRigs = createSparrowInstances(sparrowResult.value, birdModels, 2);
      birdsFallback.children
        .filter((child) => child !== birdModels)
        .forEach((child) => { child.visible = false; });
    } else {
      console.warn('[October 20 garden] Sparrow model unavailable; keeping the built-in garden birds.', sparrowResult.reason);
    }

    const bambooResult = results[2];
    if (bambooResult?.status === 'fulfilled') {
      bambooRigs = createBambooInstances(bambooResult.value, bambooModels);
      bambooFallback.children
        .filter((child) => child !== bambooModels)
        .forEach((child) => { child.visible = false; });
    } else {
      console.warn('[October 20 garden] Bamboo model unavailable; keeping the shaped local bamboo grove.', bambooResult?.reason);
    }
  });

  return {
    ready,
    update(deltaSeconds, elapsedSeconds) {
      if (disposed) return;
      const delta = Math.min(deltaSeconds, 0.05);
      const motionEase = 1 - Math.exp(-delta * 5.2);

      butterflyRigs.forEach(({ root, mixer, index }) => {
        const loop = BUTTERFLY_LOOPS[index % BUTTERFLY_LOOPS.length];
        const start = GARDEN_BUTTERFLY_STARTS[index % GARDEN_BUTTERFLY_STARTS.length];
        const phase = elapsedSeconds * loop.speed + index * 2.1;
        const position = butterflyFlightPosition(start, loop, index, elapsedSeconds);
        root.position.lerpVectors(root.position, position, motionEase);
        const flight = butterflyFlightPosition(start, loop, index, elapsedSeconds + 0.14).sub(position);
        if (flight.lengthSq() > 1e-5) root.rotation.y = smoothAngle(root.rotation.y, Math.atan2(-flight.x, flight.z) + Math.PI * 0.5, motionEase * 0.8);
        root.rotation.z = Math.sin(phase * 0.91 + index * 0.4) * 0.075;
        root.rotation.x = Math.sin(phase * 1.17 + index * 0.8) * 0.04;
        mixer.update(delta);
        if (index === 0) butterflyTarget.position.copy(root.position);
      });

      if (!butterflyRigs.length) {
        butterfliesFallback.children.forEach((butterfly, index) => {
          if (butterfly === butterflyModels) return;
          const loop = BUTTERFLY_LOOPS[index % BUTTERFLY_LOOPS.length];
          const start = GARDEN_BUTTERFLY_STARTS[index % GARDEN_BUTTERFLY_STARTS.length];
          const phase = elapsedSeconds * loop.speed + index * 2.1;
          const position = butterflyFlightPosition(start, loop, index, elapsedSeconds);
          butterfly.position.lerpVectors(butterfly.position, position, motionEase);
          const flight = butterflyFlightPosition(start, loop, index, elapsedSeconds + 0.14).sub(position);
          butterfly.rotation.y = smoothAngle(butterfly.rotation.y, Math.atan2(-flight.x, flight.z) + Math.PI * 0.5, motionEase * 0.8);
          butterfly.rotation.z = Math.sin(phase * 0.91 + index * 0.4) * 0.075;
          butterfly.rotation.x = Math.sin(phase * 1.17 + index * 0.8) * 0.04;
          animateFallbackButterfly(butterfly, elapsedSeconds * 12 + index * 2.1);
          if (index === 0) butterflyTarget.position.copy(butterfly.position);
        });
      }

      birdRigs.forEach(({ root, leftWing, rightWing, leftWingRest, rightWingRest, index }) => {
        const loop = SPARROW_LOOPS[index % SPARROW_LOOPS.length];
        const start = GARDEN_SPARROW_STARTS[index % GARDEN_SPARROW_STARTS.length];
        const phase = elapsedSeconds * loop.speed + index * 1.7;
        const position = sparrowFlightPosition(start, loop, index, elapsedSeconds);
        root.position.lerpVectors(root.position, position, motionEase);
        const flight = sparrowFlightPosition(start, loop, index, elapsedSeconds + 0.2).sub(position);
        root.rotation.y = smoothAngle(root.rotation.y, Math.atan2(-flight.x, flight.z) + Math.PI * 0.5, motionEase * 0.72);
        root.rotation.z = Math.sin(phase * 0.86) * 0.045;
        const glideWave = 0.5 + 0.5 * Math.sin(elapsedSeconds * 0.72 + index * 1.9);
        const wingPower = 0.1 + glideWave * glideWave * (3 - 2 * glideWave) * 0.24;
        const flap = Math.sin(elapsedSeconds * 9.5 + index * 2.4) * wingPower;
        if (leftWing && leftWingRest) leftWing.rotation.set(leftWingRest[0], leftWingRest[1], leftWingRest[2] + flap);
        if (rightWing && rightWingRest) rightWing.rotation.set(rightWingRest[0], rightWingRest[1], rightWingRest[2] - flap);
      });

      if (!birdRigs.length) {
        birdsFallback.children.forEach((bird, index) => {
          if (bird === birdModels) return;
          const loop = SPARROW_LOOPS[index % SPARROW_LOOPS.length];
          const start = GARDEN_SPARROW_STARTS[index % GARDEN_SPARROW_STARTS.length];
          const phase = elapsedSeconds * loop.speed + index * 1.7;
          const position = sparrowFlightPosition(start, loop, index, elapsedSeconds);
          bird.position.lerpVectors(bird.position, position, motionEase);
          const flight = sparrowFlightPosition(start, loop, index, elapsedSeconds + 0.2).sub(position);
          bird.rotation.y = smoothAngle(bird.rotation.y, Math.atan2(-flight.x, flight.z) + Math.PI * 0.5, motionEase * 0.72);
          bird.rotation.z = Math.sin(phase * 0.86) * 0.045;
          const glideWave = 0.5 + 0.5 * Math.sin(elapsedSeconds * 0.72 + index * 1.9);
          const wingPower = 0.1 + glideWave * glideWave * (3 - 2 * glideWave) * 0.24;
          const wings = bird.userData['wings'] as Object3D[] | undefined;
          wings?.forEach((wing, wingIndex) => {
            wing.rotation.y = Math.sin(elapsedSeconds * 9.5 + index * 2.4 + wingIndex * Math.PI) * wingPower;
          });
        });
      }

      bambooRigs.forEach(({ root, leaves, index }) => {
        root.rotation.z = Math.sin(elapsedSeconds * 0.48 + index * 1.3) * 0.018;
        leaves.forEach(({ mesh, rest, phase }) => {
          const sway = Math.sin(elapsedSeconds * 0.66 + phase) * 0.065;
          mesh.rotation.set(rest[0] + sway * 0.42, rest[1] + sway, rest[2] + sway * 0.28);
        });
      });
      if (!bambooRigs.length && bambooFallback.visible) {
        fallbackBambooLeaves.forEach(({ mesh, rest, phase }) => {
          const sway = Math.sin(elapsedSeconds * 0.66 + phase) * 0.065;
          mesh.rotation.set(rest[0] + sway * 0.42, rest[1] + sway, rest[2] + sway * 0.28);
        });
      }
    },
    dispose() {
      disposed = true;
      butterflyRigs = [];
      birdRigs = [];
      bambooRigs = [];
    }
  };
}
