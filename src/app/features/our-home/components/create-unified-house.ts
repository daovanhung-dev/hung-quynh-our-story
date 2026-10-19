import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import {
  HOUSE_PORTALS,
  HOUSE_WALLS,
  HOUSE_ZONES,
  shouldShowPortalInHouseView,
  type HousePortalDefinition
} from '../content/house-layout.content';
import { HOUSE_MAIN_FIXTURES, type HouseMainFixtureId } from '../content/house-lights.content';
import type { HouseRoomId } from '../models/our-home.model';

export type HouseViewMode = 'focus' | 'reference' | 'overview' | 'exterior';

export interface UnifiedHouseRuntime {
  readonly root: THREE.Group;
  readonly structure: THREE.Object3D;
  readonly roof: THREE.Object3D;
  readonly zones: ReadonlyMap<HouseRoomId, THREE.Object3D>;
  readonly objects: ReadonlyMap<string, THREE.Object3D>;
  readonly interactionTargets: ReadonlyMap<string, THREE.Object3D>;
  readonly anchors: ReadonlyMap<string, THREE.Vector3>;
  readonly portals: readonly HousePortalDefinition[];
  readonly wallOwners: ReadonlyMap<string, string>;
  readonly lights: HouseLightRegistry;
  ensureStructure(shouldAbort?: () => boolean): Promise<boolean>;
  ensureRoom(roomId: HouseRoomId, lampOn?: boolean, shouldAbort?: () => boolean): Promise<boolean>;
  ensureAllRooms(lampOn?: boolean, shouldAbort?: () => boolean): Promise<boolean>;
  setView(mode: HouseViewMode, focusedRoom: HouseRoomId): void;
  setRoomLights(roomId: HouseRoomId, enabled: boolean): void;
  dispose(): void;
}

const MODEL_PATH = 'our-home/models/connected-house.glb';
const HOUSE_ROOT_NAME = 'HUNG_QUYNH_CONNECTED_HOUSE';
const HOTSPOT_ANCHORS: Readonly<Record<HouseRoomId, readonly string[]>> = {
  entrance: ['door', 'nameplate', 'mailbox'],
  living: ['photo-wall', 'sofa', 'record-player'],
  kitchen: ['tea', 'fridge-note', 'two-plates'],
  study: ['desk-lamp', 'notebook', 'window'],
  bedroom: ['letter-box', 'pillow', 'night-lamp'],
  balcony: ['moon', 'two-clocks', 'empty-chair']
};

type FixtureBinding = { readonly light: THREE.PointLight; readonly emitters: readonly THREE.Material[] };

function groupByName(parent: THREE.Object3D, name: string): THREE.Object3D | undefined {
  return parent.getObjectByName(name);
}

function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      geometries.add(object.geometry);
      const materialList = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materialList) {
        materials.add(material);
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
      }
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
}

function fixtureIdFor(object: THREE.Object3D): string | undefined {
  const tagged = object.userData['fixtureId'];
  if (typeof tagged === 'string') return tagged;
  const match = object.name.match(/^(?:render-light|emitter):(.+)$/);
  return match?.[1];
}

function isolateEmitterMaterials(object: THREE.Object3D): THREE.Material[] {
  if (!(object instanceof THREE.Mesh)) return [];
  if (Array.isArray(object.material)) {
    object.material = object.material.map((material) => material.clone());
    return object.material;
  }
  object.material = object.material.clone();
  return [object.material];
}

export class HouseLightRegistry {
  private readonly roomGroups = new Map<HouseRoomId, THREE.Object3D>();
  private readonly roomStates = new Map<HouseRoomId, boolean>();
  private readonly fixtureBindings = new Map<HouseMainFixtureId, FixtureBinding[]>();
  private readonly fixtureStates = new Map<HouseMainFixtureId, boolean>();
  private readonly emittersById = new Map<string, THREE.Material[]>();

  registerRoom(roomId: HouseRoomId, group: THREE.Object3D, initiallyEnabled = true): void {
    this.roomGroups.set(roomId, group);
    this.roomStates.set(roomId, initiallyEnabled);
    const lights: THREE.PointLight[] = [];
    group.traverse((object) => {
      const id = fixtureIdFor(object);
      if (id && object.userData['lightEmitter'] === true) this.emittersById.set(id, isolateEmitterMaterials(object));
      if (!(object instanceof THREE.PointLight) || !id) return;
      const fixture = HOUSE_MAIN_FIXTURES.find((candidate) => candidate.id === id && candidate.room === roomId);
      if (!fixture) return;
      object.userData['fixtureId'] = fixture.id;
      object.userData['onIntensity'] ??= object.intensity;
      object.userData['offIntensity'] ??= 0;
      lights.push(object);
    });

    for (const fixture of HOUSE_MAIN_FIXTURES.filter((candidate) => candidate.room === roomId)) {
      const fixtureLights = lights.filter((light) => fixtureIdFor(light) === fixture.id);
      if (fixtureLights.length) {
        const binding = { light: fixtureLights[0], emitters: this.emittersById.get(fixture.id) ?? [] };
        this.fixtureBindings.set(fixture.id, [binding]);
        this.fixtureStates.set(fixture.id, initiallyEnabled);
      }
    }
    this.setRoomEnabled(roomId, initiallyEnabled);
  }

  setRoomEnabled(roomId: HouseRoomId, enabled: boolean): void {
    this.roomStates.set(roomId, enabled);
    const group = this.roomGroups.get(roomId);
    group?.traverse((object) => {
      const id = fixtureIdFor(object);
      if (object instanceof THREE.PointLight && id && this.isMainFixtureId(id)) {
        object.intensity = enabled ? Number(object.userData['onIntensity'] ?? object.intensity) : Number(object.userData['offIntensity'] ?? 0);
      }
    });
    for (const fixture of HOUSE_MAIN_FIXTURES.filter((candidate) => candidate.room === roomId)) {
      this.setEmitterState(fixture.id, enabled);
      if (this.fixtureBindings.has(fixture.id)) this.fixtureStates.set(fixture.id, enabled);
    }
  }

  setFixtureEnabled(fixtureId: string, enabled: boolean): boolean {
    if (!this.isMainFixtureId(fixtureId)) return false;
    const bindings = this.fixtureBindings.get(fixtureId);
    if (!bindings?.length) return false;
    for (const binding of bindings) {
      binding.light.intensity = enabled
        ? Number(binding.light.userData['onIntensity'] ?? binding.light.intensity)
        : Number(binding.light.userData['offIntensity'] ?? 0);
    }
    this.setEmitterState(fixtureId, enabled);
    this.fixtureStates.set(fixtureId, enabled);
    return true;
  }

  getFixtureIds(): readonly HouseMainFixtureId[] {
    return [...this.fixtureBindings.keys()].sort();
  }

  isFixtureEnabled(fixtureId: string): boolean | undefined {
    return this.isMainFixtureId(fixtureId) ? this.fixtureStates.get(fixtureId) : undefined;
  }

  isRoomEnabled(roomId: HouseRoomId): boolean {
    return this.roomStates.get(roomId) ?? true;
  }

  private setEmitterState(fixtureId: string, enabled: boolean): void {
    for (const material of this.emittersById.get(fixtureId) ?? []) {
      if (!(material instanceof THREE.MeshStandardMaterial)) continue;
      material.emissive.set(enabled ? '#ffd58e' : '#66534a');
      material.emissiveIntensity = enabled ? 1.05 : 0.025;
    }
  }

  private isMainFixtureId(fixtureId: string): fixtureId is HouseMainFixtureId {
    return HOUSE_MAIN_FIXTURES.some((fixture) => fixture.id === fixtureId);
  }
}

export async function createUnifiedHouse(
  lampOn = true,
  shouldAbort: () => boolean = () => false,
  initialRoomId: HouseRoomId = 'entrance'
): Promise<UnifiedHouseRuntime | undefined> {
  if (shouldAbort()) return undefined;
  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(new URL('our-home/draco/', document.baseURI).toString());
  dracoLoader.setWorkerLimit(2);
  loader.setDRACOLoader(dracoLoader);
  const modelUrl = new URL(MODEL_PATH, document.baseURI).toString();
  let loaded;
  try {
    loaded = await loader.loadAsync(modelUrl);
  } finally {
    dracoLoader.dispose();
  }
  const houseRoot = loaded.scene.getObjectByName(HOUSE_ROOT_NAME);
  if (!(houseRoot instanceof THREE.Object3D)) {
    disposeObjectTree(loaded.scene);
    throw new Error(`Connected house GLB is missing its ${HOUSE_ROOT_NAME} root node.`);
  }
  if (shouldAbort()) {
    disposeObjectTree(loaded.scene);
    return undefined;
  }

  const root = new THREE.Group();
  root.name = 'houseRoot';
  root.add(houseRoot);
  const structure = groupByName(root, 'house-structure');
  const roof = groupByName(root, 'house-roof');
  if (!structure || !roof) {
    disposeObjectTree(loaded.scene);
    throw new Error('Connected house GLB is missing its structure or roof groups.');
  }

  const zones = new Map<HouseRoomId, THREE.Object3D>();
  for (const definition of HOUSE_ZONES) {
    const zone = groupByName(root, `zone-${definition.id}`);
    if (!zone) {
      disposeObjectTree(loaded.scene);
      throw new Error(`Connected house GLB is missing zone-${definition.id}.`);
    }
    zone.userData['roomId'] = definition.id;
    zones.set(definition.id, zone);
  }

  root.userData['worldModel'] = 'connected-house';
  root.userData['modelInstanceCount'] = 1;
  root.updateMatrixWorld(true);
  for (const [roomId, zone] of zones) {
    zone.traverse((object) => {
      if (object === zone) return;
      object.userData['roomId'] ??= roomId;
    });
  }

  const objects = new Map<string, THREE.Object3D>();
  const interactionTargets = new Map<string, THREE.Object3D>();
  const anchors = new Map<string, THREE.Vector3>();
  const wallOwners = new Map<string, string>();
  const lights = new HouseLightRegistry();
  let assetNodeCount = 0;

  for (const [roomId, zone] of zones) {
    zone.traverse((object) => {
      if (object !== zone) objects.set(`${roomId}:${object.name || object.uuid}`, object);
      const anchorMatch = object.name.match(/^hotspot-anchor:([^:]+):([^:]+)$/);
      const anchorRoomId = object.userData['roomId'] as HouseRoomId | undefined;
      const anchorHotspotId = object.userData['hotspotId'];
      if ((anchorRoomId === roomId && typeof anchorHotspotId === 'string') || anchorMatch?.[1] === roomId) {
        const worldPosition = new THREE.Vector3();
        object.getWorldPosition(worldPosition);
        anchors.set(typeof anchorHotspotId === 'string' ? anchorHotspotId : anchorMatch![2], worldPosition);
      }
      const interactionName = object.name.match(/^interactive:([^:]+):([^:]+)$/);
      const hotspotId = object.userData['hotspotId'] ?? interactionName?.[2];
      if (typeof hotspotId === 'string') {
        object.userData['roomId'] = roomId;
        object.userData['hotspotId'] = hotspotId;
        interactionTargets.set(hotspotId, object);
      }
    });
    lights.registerRoom(roomId, zone, lampOn);
  }

  const walls = groupByName(structure, 'house-walls');
  const portalsGroup = groupByName(structure, 'house-portals');
  const floors = groupByName(structure, 'house-floors');
  const foundation = groupByName(structure, 'house-foundation');
  for (const wall of walls?.children ?? []) {
    const definition = HOUSE_WALLS.find((candidate) => candidate.id === wall.name);
    if (!definition) continue;
    const owner = definition.ownerRoom ?? 'living';
    wallOwners.set(definition.id, owner);
    const rooms = HOUSE_PORTALS.filter((portal) => portal.wallId === definition.id).flatMap((portal) => [portal.from, portal.to]);
    wall.userData['roomIds'] = [...new Set(rooms.length ? rooms : [owner])];
    wall.userData['cameraSide'] ??= definition.axis === 'z-wall' && definition.plane > 0
      ? 'front'
      : definition.axis === 'x-wall' && definition.plane > 0 ? 'east' : 'interior';
  }

  const portalNodes = new Map<string, THREE.Object3D>();
  for (const portal of portalsGroup?.children ?? []) {
    const portalId = portal.userData['portalId'];
    const definition = HOUSE_PORTALS.find((candidate) => candidate.id === portalId || `portal:${candidate.id}` === portal.name);
    if (!definition) continue;
    portal.userData['portalId'] = definition.id;
    portalNodes.set(definition.id, portal);
    interactionTargets.set(`portal:${definition.id}`, portal);
  }

  // The model itself carries the audited asset IDs in stable `asset:<id>` nodes.
  // Room/asset mappings stay in source manifests, while the runtime avoids a
  // second network request by collecting every named node directly from GLB.
  root.traverse((object) => {
    const assetIdFromExtras = object.userData['assetId'];
    if (typeof assetIdFromExtras === 'string' || object.name.startsWith('asset:')) {
      assetNodeCount += 1;
      const assetId = typeof assetIdFromExtras === 'string' ? assetIdFromExtras : object.name.slice('asset:'.length);
      const roomId = object.userData['roomId'] as HouseRoomId | undefined ?? assetId.split('.', 1)[0] as HouseRoomId;
      if (zones.has(roomId)) objects.set(`${roomId}:${assetId}`, object);
      const hotspotId = object.userData['hotspotId'];
      if (typeof hotspotId === 'string') {
        object.userData['roomId'] = roomId;
        interactionTargets.set(hotspotId, object);
      }
    }
  });
  if (assetNodeCount < 226 || interactionTargets.size < 18 || lights.getFixtureIds().length !== HOUSE_MAIN_FIXTURES.length) {
    disposeObjectTree(loaded.scene);
    throw new Error(`Connected house GLB contract failed (assets=${assetNodeCount}, hotspots=${interactionTargets.size}, lights=${lights.getFixtureIds().length}).`);
  }

  const base = groupByName(structure, 'house-foundation');
  const roofChildren = [...roof.children];
  const portalDefinitions = HOUSE_PORTALS;
  let currentMode: HouseViewMode = 'focus';
  let currentFocusedRoom = initialRoomId;
  let disposed = false;

  const setView = (mode: HouseViewMode, focusedRoom: HouseRoomId): void => {
    currentMode = mode;
    currentFocusedRoom = focusedRoom;
    const focusMode = mode === 'focus' || mode === 'reference';
    const entryRoofOnly = focusMode && focusedRoom === 'entrance';
    roof.visible = mode === 'exterior' || entryRoofOnly;
    for (const section of roofChildren) {
      section.visible = mode === 'exterior' || (entryRoofOnly && section.name === 'roof-entry-gable');
    }

    for (const child of floors?.children ?? []) {
      const roomId = child.userData['floorRoomId'] as HouseRoomId | undefined
        ?? child.name.replace(/^floor-zone-/, '') as HouseRoomId;
      child.visible = !focusMode || roomId === focusedRoom;
    }
    for (const child of base?.children ?? []) {
      const roomId = child.userData['focusRoomId'] as HouseRoomId | undefined;
      child.visible = !focusMode
        || roomId === focusedRoom
        || (focusedRoom === 'entrance' && /entrance-porch|front-garden/.test(child.name));
    }

    const focusZone = HOUSE_ZONES.find((candidate) => candidate.id === focusedRoom);
    for (const wall of walls?.children ?? []) {
      const definition = HOUSE_WALLS.find((candidate) => candidate.id === wall.name);
      const side = wall.userData['cameraSide'];
      const roomIds = wall.userData['roomIds'] as readonly HouseRoomId[] | undefined ?? [];
      const wallFacesCamera = Boolean(focusZone && definition && (
        definition.axis === 'z-wall' ? definition.plane >= focusZone.center[2] : definition.plane >= focusZone.center[0]
      ));
      wall.visible = mode === 'exterior'
        || (mode === 'overview' && side === 'interior')
        || (focusMode && roomIds.includes(focusedRoom) && !wallFacesCamera);
    }

    for (const [id, portal] of portalNodes) {
      const definition = portalDefinitions.find((candidate) => candidate.id === id);
      const wall = definition && HOUSE_WALLS.find((candidate) => candidate.id === definition.wallId);
      const portalOnCutawayWall = Boolean(focusZone && wall && (
        wall.axis === 'z-wall' ? wall.plane >= focusZone.center[2] : wall.plane >= focusZone.center[0]
      ));
      portal.visible = Boolean(definition && shouldShowPortalInHouseView(mode, focusedRoom, definition)
        && !(focusMode && portalOnCutawayWall));
    }

    const garden = structure.getObjectByName('garden-behind-kitchen');
    if (garden) garden.visible = mode === 'overview' || mode === 'exterior';
    for (const [roomId, zone] of zones) zone.visible = !focusMode || roomId === focusedRoom;
  };

  const ensureStructure = async (abort: () => boolean = shouldAbort): Promise<boolean> => !disposed && !abort();
  const ensureRoom = async (_roomId: HouseRoomId, _lampEnabled = lampOn, abort: () => boolean = shouldAbort): Promise<boolean> => !disposed && !abort();
  const ensureAllRooms = async (_lampEnabled = lampOn, abort: () => boolean = shouldAbort): Promise<boolean> => !disposed && !abort();
  const runtime: UnifiedHouseRuntime = {
    root,
    structure,
    roof,
    zones,
    objects,
    interactionTargets,
    anchors,
    portals: portalDefinitions,
    wallOwners,
    lights,
    ensureStructure,
    ensureRoom,
    ensureAllRooms,
    setView,
    setRoomLights: (roomId, enabled) => lights.setRoomEnabled(roomId, enabled),
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeObjectTree(root);
      root.removeFromParent();
      root.clear();
      zones.clear();
      objects.clear();
      interactionTargets.clear();
      anchors.clear();
      wallOwners.clear();
    }
  };

  setView(currentMode, currentFocusedRoom);
  return runtime;
}
