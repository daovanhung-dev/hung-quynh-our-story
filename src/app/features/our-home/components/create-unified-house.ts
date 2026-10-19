import * as THREE from 'three';
import { HOUSE_PORTALS, HOUSE_WALLS, HOUSE_WINDOW_OPENINGS, HOUSE_WALL_HEIGHT, HOUSE_WALL_THICKNESS, HOUSE_ZONES, shouldShowPortalInHouseView, type HousePortalDefinition, type HouseWallDefinition } from '../content/house-layout.content';
import { HOUSE_MAIN_FIXTURES, type HouseMainFixtureId } from '../content/house-lights.content';
import type { HouseRoomId } from '../models/our-home.model';
import { batchRoomMeshes, createHouse3DRoom, isSharedHouseTexture } from './house-3d-room';

export type HouseViewMode = 'focus' | 'reference' | 'overview' | 'exterior';

export interface UnifiedHouseRuntime {
  readonly root: THREE.Group;
  readonly structure: THREE.Group;
  readonly roof: THREE.Group;
  readonly zones: ReadonlyMap<HouseRoomId, THREE.Group>;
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

interface WallOpening {
  readonly id: string;
  readonly center: number;
  readonly width: number;
  readonly bottom: number;
  readonly top: number;
  readonly kind: 'portal' | 'window';
}

const colors = {
  base: '#573a48',
  brass: '#d4ad6f',
  plaster: '#e9d2bd',
  plasterRose: '#e4c3b6',
  plasterCream: '#f1dfc8',
  plasterStudy: '#cfc2a8',
  wood: '#95684f',
  lightWood: '#bd8b68',
  deepWood: '#63453d',
  garden: '#788d6e',
  glass: '#9bbec0',
  warm: '#ffcf83'
} as const;

const roomWallColor: Readonly<Record<HouseRoomId, string>> = {
  entrance: '#f0d1b5',
  living: '#efd0c4',
  kitchen: '#f5e3c7',
  study: '#dfcfb6',
  bedroom: '#e6c2bd',
  balcony: '#847885'
};

function createCanvasTexture(paint: (context: CanvasRenderingContext2D, size: number) => void, size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) paint(context, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createPlasterMaterial(color: string): THREE.MeshStandardMaterial {
  const map = createCanvasTexture((context, size) => {
    context.fillStyle = color;
    context.fillRect(0, 0, size, size);
    const wash = context.createLinearGradient(0, 0, size, size);
    wash.addColorStop(0, 'rgba(255,249,238,.12)');
    wash.addColorStop(.48, 'rgba(255,255,255,.015)');
    wash.addColorStop(1, 'rgba(111,75,71,.09)');
    context.fillStyle = wash;
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 760; index += 1) {
      const x = (index * 73) % size;
      const y = (index * 139) % size;
      context.fillStyle = index % 3 ? 'rgba(255,247,234,.075)' : 'rgba(112,77,70,.04)';
      context.fillRect(x, y, 1 + index % 2, 1 + (index % 3 === 0 ? 1 : 0));
    }
    for (let band = 0; band < 12; band += 1) {
      const y = band * size / 12;
      context.beginPath();
      context.moveTo(0, y);
      for (let x = 0; x <= size; x += 32) context.lineTo(x, y + Math.sin(x * .021 + band) * 1.5);
      context.strokeStyle = band % 2 ? 'rgba(255,247,233,.04)' : 'rgba(119,80,71,.025)';
      context.lineWidth = 1;
      context.stroke();
    }
  });
  return new THREE.MeshStandardMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: .014, roughness: .96, side: THREE.DoubleSide });
}

function createWoodMaterial(color: string, roughness: number, metalness = 0): THREE.MeshStandardMaterial {
  const map = createCanvasTexture((context, size) => {
    context.fillStyle = color;
    context.fillRect(0, 0, size, size);
    const grain = context.createLinearGradient(0, 0, 0, size);
    grain.addColorStop(0, 'rgba(255,244,222,.12)');
    grain.addColorStop(.52, 'rgba(255,239,219,.015)');
    grain.addColorStop(1, 'rgba(50,29,24,.15)');
    context.fillStyle = grain;
    context.fillRect(0, 0, size, size);
    for (let band = 0; band < 24; band += 1) {
      const y = band * size / 24;
      context.beginPath();
      context.moveTo(0, y);
      for (let x = 0; x <= size; x += 24) {
        context.lineTo(x, y + Math.sin(x * .034 + band * 1.5) * 2 + Math.sin(x * .011 - band) * 1.1);
      }
      context.strokeStyle = band % 4 === 0 ? 'rgba(62,37,29,.14)' : 'rgba(255,239,217,.07)';
      context.lineWidth = band % 4 === 0 ? 1.2 : .65;
      context.stroke();
    }
  });
  return new THREE.MeshPhysicalMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: .018, roughness, metalness, clearcoat: .12, clearcoatRoughness: .46 });
}

function createFloorMaterial(color: string): THREE.MeshStandardMaterial {
  const map = createCanvasTexture((context, size) => {
    context.fillStyle = color;
    context.fillRect(0, 0, size, size);
    const plankHeight = size / 8;
    for (let row = 0; row < 8; row += 1) {
      const y = row * plankHeight;
      const shade = row % 2 ? 'rgba(83,53,43,.035)' : 'rgba(255,244,220,.045)';
      context.fillStyle = shade;
      context.fillRect(0, y, size, plankHeight);
      const offset = row % 2 ? size * .28 : 0;
      for (let seam = -1; seam < 3; seam += 1) {
        const x = offset + seam * size * .5;
        context.fillStyle = 'rgba(88,61,48,.12)';
        context.fillRect(x, y, 1.2, plankHeight);
      }
      context.fillStyle = 'rgba(99,67,51,.11)';
      context.fillRect(0, y, size, 1.2);
      for (let line = 0; line < 5; line += 1) {
        const grainY = y + 8 + line * (plankHeight - 16) / 5;
        context.beginPath();
        context.moveTo(0, grainY);
        for (let x = 0; x <= size; x += 28) context.lineTo(x, grainY + Math.sin(x * .025 + row + line) * 1.1);
        context.strokeStyle = line % 2 ? 'rgba(255,239,212,.075)' : 'rgba(99,66,51,.055)';
        context.lineWidth = .8;
        context.stroke();
      }
    }
  });
  return new THREE.MeshStandardMaterial({ color: '#ffffff', map, bumpMap: map, bumpScale: .012, roughness: .88, metalness: .01 });
}

function createGlowPlane(name: string, position: readonly [number, number, number], width: number, height: number, color: string): THREE.Mesh {
  const texture = createCanvasTexture((context, size) => {
    const value = color.slice(1);
    const red = Number.parseInt(value.slice(0, 2), 16);
    const green = Number.parseInt(value.slice(2, 4), 16);
    const blue = Number.parseInt(value.slice(4, 6), 16);
    const glow = context.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size * .49);
    glow.addColorStop(0, `rgba(${red},${green},${blue},.68)`);
    glow.addColorStop(.38, `rgba(${red},${green},${blue},.34)`);
    glow.addColorStop(.76, `rgba(${red},${green},${blue},.055)`);
    glow.addColorStop(1, `rgba(${red},${green},${blue},0)`);
    context.fillStyle = glow;
    context.fillRect(0, 0, size, size);
  }, 256);
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: .88, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.name = name;
  mesh.position.set(...position);
  return mesh;
}

async function yieldToBrowser(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

export async function createUnifiedHouse(
  lampOn = true,
  shouldAbort: () => boolean = () => false,
  initialRoomId: HouseRoomId = 'entrance'
): Promise<UnifiedHouseRuntime | undefined> {
  const root = new THREE.Group();
  root.name = 'HUNG_QUYNH_CONNECTED_HOUSE';
  root.userData['worldModel'] = 'connected-house';

  const structure = new THREE.Group();
  structure.name = 'house-structure';
  const foundation = new THREE.Group();
  foundation.name = 'house-foundation';
  const floors = new THREE.Group();
  floors.name = 'house-floors';
  const walls = new THREE.Group();
  walls.name = 'house-walls';
  const portals = new THREE.Group();
  portals.name = 'house-portals';
  const roof = new THREE.Group();
  roof.name = 'house-roof';
  structure.add(foundation, floors, walls, portals, roof);
  root.add(structure);

  const zones = new Map<HouseRoomId, THREE.Group>();
  const objects = new Map<string, THREE.Object3D>();
  const interactionTargets = new Map<string, THREE.Object3D>();
  const anchors = new Map<string, THREE.Vector3>();
  const lightRegistry = new HouseLightRegistry();
  const wallOwners = new Map<string, string>();
  let structureBuilt = false;
  applyShadowFlags(root);
  let disposed = false;
  let currentViewMode: HouseViewMode = 'focus';
  let currentFocusedRoom: HouseRoomId = initialRoomId;
  let runtime: UnifiedHouseRuntime | undefined;
  let structurePending: Promise<boolean> | undefined;
  const pendingRooms = new Map<HouseRoomId, Promise<boolean>>();

  const ensureStructure = async (externalAbort: () => boolean = shouldAbort): Promise<boolean> => {
    if (disposed || externalAbort()) return false;
    if (structureBuilt) return true;
    if (structurePending) return structurePending;
    const build = (async () => {
      const checkpoint = async (): Promise<boolean> => {
        await yieldToBrowser();
        return disposed || externalAbort();
      };
      buildFoundation(foundation);
      if (await checkpoint()) return false;
      buildFocusRoomBases(foundation);
      if (await checkpoint()) return false;
      buildFloors(floors);
      if (await checkpoint()) return false;
      for (const [id, owner] of buildSharedWalls(walls, portals)) wallOwners.set(id, owner);
      if (await checkpoint()) return false;
      buildUnifiedRoof(roof);
      buildBackGarden(structure);
      if (await checkpoint()) return false;
      for (const plate of foundation.children) {
        if (plate instanceof THREE.Group && typeof plate.userData['focusRoomId'] === 'string') batchRoomMeshes(plate);
      }
      if (await checkpoint()) return false;
      for (const floorZone of floors.children) if (floorZone instanceof THREE.Group) batchRoomMeshes(floorZone);
      if (await checkpoint()) return false;
      for (const wall of walls.children) {
        if (wall instanceof THREE.Group) batchRoomMeshes(wall, (mesh) => mesh.name.startsWith('wall-cap:'));
      }
      if (await checkpoint()) return false;
      for (const portal of portals.children) if (portal instanceof THREE.Group) {
        const portalId = portal.userData['portalId'];
        if (typeof portalId === 'string') interactionTargets.set(`portal:${portalId}`, portal);
        batchRoomMeshes(portal);
      }
      if (await checkpoint()) return false;
      for (const section of roof.children) if (section instanceof THREE.Group) batchRoomMeshes(section);
      const backGarden = structure.getObjectByName('garden-behind-kitchen');
      if (backGarden instanceof THREE.Group) batchRoomMeshes(backGarden);
      applyShadowFlags(structure);
      structureBuilt = true;
      for (const zone of zones.values()) {
        const localShell = zone.getObjectByName('room-focus-shell');
        if (localShell) localShell.visible = false;
      }
      runtime?.setView(currentViewMode, currentFocusedRoom);
      return true;
    })();
    structurePending = build;
    const ready = await build;
    if (structurePending === build) structurePending = undefined;
    return ready;
  };

  const buildZone = async (roomId: HouseRoomId, roomLampOn: boolean, cancel: () => boolean): Promise<boolean> => {
    if (disposed || cancel()) return false;
    const definition = HOUSE_ZONES.find((zone) => zone.id === roomId);
    if (!definition) return false;
    const zoneGroup = new THREE.Group();
    zoneGroup.name = `zone-${roomId}`;
    zoneGroup.userData['roomId'] = roomId;
    zoneGroup.position.set(...definition.center);

    if (roomId === 'entrance') {
      if (!structureBuilt && !await ensureStructure(cancel)) return false;
      buildConnectedEntrance(zoneGroup, anchors, lightRegistry, objects, interactionTargets);
      batchRoomMeshes(zoneGroup);
      for (const [key, object] of interactionTargets) {
        if (object.userData['roomId'] === roomId) interactionTargets.delete(key);
      }
      for (const key of objects.keys()) if (key.startsWith(`${roomId}:`)) objects.delete(key);
      collectObjects(zoneGroup, roomId, objects, interactionTargets);
    } else {
      const room = createHouse3DRoom(roomId, roomLampOn, { includeShell: !structureBuilt });
      room.group.name = `interior-${roomId}`;
      room.group.userData['roomId'] = roomId;
      zoneGroup.add(room.group);
      room.group.updateMatrixWorld(true);
      for (const [id, localAnchor] of room.anchors) {
        const worldAnchor = localAnchor.clone();
        room.group.localToWorld(worldAnchor);
        anchors.set(id, worldAnchor);
      }
      collectObjects(room.group, roomId, objects, interactionTargets);
      lightRegistry.registerRoom(roomId, zoneGroup);
    }

    if (disposed || cancel()) {
      disposeTree(zoneGroup);
      return false;
    }
    applyShadowFlags(zoneGroup);
    zones.set(roomId, zoneGroup);
    root.add(zoneGroup);
    for (const [id, object] of interactionTargets) {
      const targetRoomId = object.userData['roomId'] as HouseRoomId | undefined;
      if (targetRoomId) object.userData['interactionId'] = `${targetRoomId}:${id}`;
    }
    runtime?.setView(currentViewMode, currentFocusedRoom);
    return true;
  };

  const ensureRoom = async (roomId: HouseRoomId, roomLampOn = lampOn, externalAbort: () => boolean = shouldAbort): Promise<boolean> => {
    if (disposed || externalAbort()) return false;
    if (zones.has(roomId)) return true;
    const pending = pendingRooms.get(roomId);
    if (pending) return pending;
    const build = (async () => {
      await yieldToBrowser();
      return buildZone(roomId, roomLampOn, externalAbort);
    })();
    pendingRooms.set(roomId, build);
    const ready = await build;
    if (pendingRooms.get(roomId) === build) pendingRooms.delete(roomId);
    return ready;
  };

  const ensureAllRooms = async (roomLampOn = lampOn, externalAbort: () => boolean = shouldAbort): Promise<boolean> => {
    for (const zone of HOUSE_ZONES) {
      if (!await ensureRoom(zone.id, roomLampOn, externalAbort)) return false;
    }
    return true;
  };

  if (!await ensureRoom(initialRoomId)) {
    disposeTree(root);
    return undefined;
  }

  let disposedRuntime = false;
  const runtimeShell = {
    root,
    structure,
    roof,
    zones,
    objects,
    interactionTargets,
    anchors,
    portals: HOUSE_PORTALS,
    wallOwners,
    lights: lightRegistry,
    ensureStructure,
    ensureRoom,
    ensureAllRooms,
    setView(mode: HouseViewMode, focusedRoom: HouseRoomId) {
      currentViewMode = mode;
      currentFocusedRoom = focusedRoom;
      const entryRoofOnly = (mode === 'focus' || mode === 'reference') && focusedRoom === 'entrance';
      roof.visible = mode === 'exterior' || entryRoofOnly;
      for (const zone of zones.values()) {
        const localShell = zone.getObjectByName('room-focus-shell');
        if (localShell) localShell.visible = !structureBuilt && (mode === 'focus' || mode === 'reference') && zone.userData['roomId'] === focusedRoom;
      }
      for (const section of roof.children) {
        section.visible = mode === 'exterior'
          || (entryRoofOnly && section.name === 'roof-entry-gable');
      }
      for (const floorZone of floors.children) {
        const roomId = floorZone.userData['floorRoomId'] as HouseRoomId | undefined;
        floorZone.visible = mode !== 'focus' && mode !== 'reference' || roomId === focusedRoom;
      }
      for (const base of foundation.children) {
        const roomId = base.userData['focusRoomId'] as HouseRoomId | undefined;
        if (roomId) {
          base.visible = (mode === 'focus' || mode === 'reference') && roomId === focusedRoom;
        } else if (base.name === 'entrance-porch-foundation') {
          base.visible = mode === 'overview' || mode === 'exterior' || ((mode === 'focus' || mode === 'reference') && focusedRoom === 'entrance');
        } else if (base.name === 'front-garden-foundation' || base.name === 'front-garden-grass') {
          base.visible = mode === 'overview' || mode === 'exterior' || ((mode === 'focus' || mode === 'reference') && focusedRoom === 'entrance');
        } else {
          base.visible = mode === 'overview' || mode === 'exterior';
        }
      }
      const garden = structure.getObjectByName('garden-behind-kitchen');
      if (garden) garden.visible = mode === 'overview' || mode === 'exterior';
      const focusZone = HOUSE_ZONES.find((zone) => zone.id === focusedRoom);
      for (const wall of walls.children) {
        const side = wall.userData['cameraSide'];
        const roomIds = wall.userData['roomIds'] as readonly HouseRoomId[];
        const definition = HOUSE_WALLS.find((candidate) => candidate.id === wall.name);
        const wallFacesCamera = Boolean(focusZone && definition && (
          definition.axis === 'z-wall' ? definition.plane >= focusZone.center[2] : definition.plane >= focusZone.center[0]
        ));
        wall.visible = mode === 'exterior'
          || (mode === 'overview' && side === 'interior')
          || ((mode === 'focus' || mode === 'reference') && roomIds.includes(focusedRoom) && !wallFacesCamera);
        for (const child of wall.children) {
          if (child.name.startsWith('wall-cap:')) {
            child.visible = true;
            if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
              child.material.color.set(mode === 'focus' || mode === 'reference' ? '#c5b6c4' : colors.wood);
            }
          }
        }
      }
      for (const portal of portals.children) {
        const id = portal.userData['portalId'];
        const definition = HOUSE_PORTALS.find((candidate) => candidate.id === id);
        const portalWall = definition && HOUSE_WALLS.find((candidate) => candidate.id === definition.wallId);
        const portalOnCutawayWall = Boolean(focusZone && portalWall && (
          portalWall.axis === 'z-wall' ? portalWall.plane >= focusZone.center[2] : portalWall.plane >= focusZone.center[0]
        ));
        portal.visible = Boolean(
          definition
          && shouldShowPortalInHouseView(mode, focusedRoom, definition)
          && !((mode === 'focus' || mode === 'reference') && portalOnCutawayWall)
        );
      }
      for (const [id, group] of zones) {
        group.userData['focused'] = mode === 'focus' && id === focusedRoom;
        group.visible = mode !== 'focus' && mode !== 'reference' || id === focusedRoom;
      }
    },
    setRoomLights(roomId: HouseRoomId, enabled: boolean) {
      lightRegistry.setRoomEnabled(roomId, enabled);
    },
    dispose() {
      if (disposedRuntime) return;
      disposedRuntime = true;
      disposed = true;
      disposeTree(root);
      root.clear();
      zones.clear();
      objects.clear();
      interactionTargets.clear();
      anchors.clear();
    }
  } satisfies UnifiedHouseRuntime;
  runtime = runtimeShell;
  runtime.setView('focus', initialRoomId);
  return runtime;

}

export class HouseLightRegistry {
  private readonly roomGroups = new Map<HouseRoomId, THREE.Group>();
  private readonly roomStates = new Map<HouseRoomId, boolean>();
  private readonly fixtureLights = new Map<HouseMainFixtureId, THREE.PointLight[]>();
  private readonly fixtureStates = new Map<HouseMainFixtureId, boolean>();

  registerRoom(roomId: HouseRoomId, group: THREE.Group): void {
    this.roomGroups.set(roomId, group);
    this.roomStates.set(roomId, true);
    group.traverse((object) => {
      if (!(object instanceof THREE.PointLight)) return;
      if (object.userData['onIntensity'] === undefined) object.userData['onIntensity'] = object.intensity;
      if (object.userData['offIntensity'] === undefined) object.userData['offIntensity'] = 0.03;
      const fixtureId = object.userData['fixtureId'];
      if (typeof fixtureId !== 'string') return;
      const fixture = HOUSE_MAIN_FIXTURES.find((candidate) => candidate.id === fixtureId && candidate.room === roomId);
      if (!fixture) return;
      const entries = this.fixtureLights.get(fixture.id) ?? [];
      entries.push(object);
      this.fixtureLights.set(fixture.id, entries);
      this.fixtureStates.set(fixture.id, object.userData['defaultOn'] !== false);
    });
  }

  setRoomEnabled(roomId: HouseRoomId, enabled: boolean): void {
    this.roomStates.set(roomId, enabled);
    const group = this.roomGroups.get(roomId);
    group?.traverse((object) => {
      if (!(object instanceof THREE.PointLight)) return;
      this.setLightState(object, enabled);
      const fixtureId = object.userData['fixtureId'];
      if (typeof fixtureId === 'string' && this.isMainFixtureId(fixtureId)) this.fixtureStates.set(fixtureId, enabled);
    });
  }

  setFixtureEnabled(fixtureId: string, enabled: boolean): boolean {
    if (!this.isMainFixtureId(fixtureId)) return false;
    const lights = this.fixtureLights.get(fixtureId);
    if (!lights?.length) return false;
    this.fixtureStates.set(fixtureId, enabled);
    for (const light of lights) this.setLightState(light, enabled);
    return true;
  }

  getFixtureIds(): readonly HouseMainFixtureId[] {
    return [...this.fixtureLights.keys()].sort();
  }

  isFixtureEnabled(fixtureId: string): boolean | undefined {
    return this.isMainFixtureId(fixtureId) ? this.fixtureStates.get(fixtureId) : undefined;
  }

  isRoomEnabled(roomId: HouseRoomId): boolean {
    return this.roomStates.get(roomId) ?? true;
  }

  private isMainFixtureId(fixtureId: string): fixtureId is HouseMainFixtureId {
    return HOUSE_MAIN_FIXTURES.some((fixture) => fixture.id === fixtureId);
  }

  private setLightState(light: THREE.PointLight, enabled: boolean): void {
    light.intensity = enabled
      ? Number(light.userData['onIntensity'] ?? light.intensity)
      : Number(light.userData['offIntensity'] ?? 0.03);
    const key = enabled ? 'onEmissiveIntensity' : 'offEmissiveIntensity';
    const defaultIntensity = enabled ? 0.8 : 0.04;
    const emitters = light.userData['emissiveObjects'] ?? light.userData['emissiveObject'];
    const materials = Array.isArray(emitters) ? emitters : [emitters];
    for (const material of materials) {
      if (material instanceof THREE.MeshStandardMaterial) {
        material.emissiveIntensity = Number(light.userData[key] ?? defaultIntensity);
        const colorKey = enabled ? 'onColor' : 'offColor';
        const color = light.userData[colorKey];
        if (typeof color === 'string') material.color.set(color);
      }
    }
    const bulbMaterial = light.userData['bulbMaterial'];
    if (bulbMaterial instanceof THREE.MeshStandardMaterial) {
      bulbMaterial.emissiveIntensity = Number(light.userData[enabled ? 'bulbOnEmissiveIntensity' : 'bulbOffEmissiveIntensity'] ?? (enabled ? 0.8 : 0.03));
    }
    const secondaryEmitter = light.userData['secondaryEmissiveObject'];
    if (secondaryEmitter instanceof THREE.MeshStandardMaterial) {
      secondaryEmitter.emissiveIntensity = Number(
        light.userData[enabled ? 'secondaryOnEmissiveIntensity' : 'secondaryOffEmissiveIntensity'] ?? (enabled ? 0.2 : 0.01)
      );
    }
    const glowObjects = light.userData['glowObjects'];
    if (Array.isArray(glowObjects)) {
      for (const object of glowObjects) {
        if (object instanceof THREE.Object3D) object.visible = enabled;
      }
    }
  }
}

function buildFoundation(parent: THREE.Group): void {
  const baseMaterial = new THREE.MeshStandardMaterial({ color: colors.base, roughness: 0.86 });
  const baseShape = new THREE.Shape();
  baseShape.moveTo(-9.75, -5.15);
  baseShape.lineTo(9.75, -5.15);
  baseShape.lineTo(9.75, 5.15);
  baseShape.lineTo(-9.75, 5.15);
  baseShape.closePath();
  const base = new THREE.Mesh(new THREE.ShapeGeometry(baseShape), baseMaterial);
  base.name = 'continuous-house-plinth';
  base.userData['worldBase'] = true;
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.26;
  parent.add(base);

  const inlay = new THREE.Mesh(new THREE.ShapeGeometry(baseShape), new THREE.MeshStandardMaterial({ color: colors.brass, roughness: 0.46, side: THREE.DoubleSide }));
  inlay.name = 'single-continuous-brass-foundation-inlay';
  inlay.userData['worldBase'] = true;
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.y = -0.09;
  inlay.scale.set(.993, .993, .993);
  parent.add(inlay);

  const porchFoundation = new THREE.Mesh(new THREE.BoxGeometry(5.05, .22, 2.8), baseMaterial);
  porchFoundation.name = 'entrance-porch-foundation';
  porchFoundation.position.set(0, -.22, 6.25);
  parent.add(porchFoundation);

  const gardenFoundation = new THREE.Mesh(new THREE.BoxGeometry(5.05, .22, 2.6), baseMaterial);
  gardenFoundation.name = 'front-garden-foundation';
  gardenFoundation.position.set(0, -.22, 8.4);
  parent.add(gardenFoundation);
  const gardenSurface = new THREE.Mesh(new THREE.BoxGeometry(5, .12, 2.56), new THREE.MeshStandardMaterial({ color: '#82916c', roughness: 1 }));
  gardenSurface.name = 'front-garden-grass';
  gardenSurface.position.set(0, -.035, 8.4);
  parent.add(gardenSurface);
}

function buildFocusRoomBases(parent: THREE.Group): void {
  for (const zone of HOUSE_ZONES) {
    if (zone.id === 'entrance') continue;
    const width = zone.size[0] + .3;
    const depth = zone.size[1] + .3;
    const plate = new THREE.Group();
    plate.name = `focus-stage-base-${zone.id}`;
    plate.userData['focusRoomId'] = zone.id;
    plate.position.set(zone.center[0], 0, zone.center[2]);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(width, .34, depth),
      new THREE.MeshStandardMaterial({ color: colors.base, roughness: .86 })
    );
    body.name = `focus-stage-plinth-${zone.id}`;
    body.position.y = -.24;
    plate.add(body);

    const rimMaterial = new THREE.MeshStandardMaterial({ color: colors.brass, roughness: .48, metalness: .26 });
    const rimY = -.063;
    plate.add(
      positionedBox(`focus-stage-rim-front-${zone.id}`, [0, rimY, depth / 2 - .035], [width, .035, .035], rimMaterial),
      positionedBox(`focus-stage-rim-back-${zone.id}`, [0, rimY, -depth / 2 + .035], [width, .035, .035], rimMaterial),
      positionedBox(`focus-stage-rim-left-${zone.id}`, [-width / 2 + .035, rimY, 0], [.035, .035, depth], rimMaterial),
      positionedBox(`focus-stage-rim-right-${zone.id}`, [width / 2 - .035, rimY, 0], [.035, .035, depth], rimMaterial)
    );
    parent.add(plate);
  }
}

function positionedBox(
  name: string,
  position: readonly [number, number, number],
  size: readonly [number, number, number],
  material: THREE.Material
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.name = name;
  mesh.position.set(...position);
  return mesh;
}

function buildFloors(parent: THREE.Group): void {
  const plankColors: Record<HouseRoomId, string> = {
    entrance: '#9d715d', living: '#c49277', kitchen: '#d7bd97', study: '#b09d7d', bedroom: '#c8a29d', balcony: '#92828a'
  };
  for (const zone of HOUSE_ZONES) {
    if (zone.id === 'entrance') continue;
    const floorZone = new THREE.Group();
    floorZone.name = `floor-zone-${zone.id}`;
    floorZone.userData['floorRoomId'] = zone.id;
    const material = createFloorMaterial(plankColors[zone.id]);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(zone.size[0] + .015, .06, zone.size[1] + .015), material);
    floor.name = `continuous-floor-cell-${zone.id}`;
    floor.position.set(zone.center[0], -.03, zone.center[2]);
    floorZone.add(floor);
    if (zone.id !== 'balcony') {
      const seamMaterial = new THREE.MeshStandardMaterial({ color: '#9a6f5e', roughness: .9 });
      for (let i = -2; i <= 2; i += 1) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(zone.size[0] - .18, .008, .018), seamMaterial);
        seam.name = `floorboard-seam-${zone.id}-${i}`;
        seam.position.set(zone.center[0], .006, zone.center[2] + i * .78);
        floorZone.add(seam);
      }
    }
    parent.add(floorZone);
  }

  const porchZone = new THREE.Group();
  porchZone.name = 'floor-zone-entrance';
  porchZone.userData['floorRoomId'] = 'entrance';
  const porch = new THREE.Mesh(new THREE.BoxGeometry(4.85, .12, 1.32), new THREE.MeshStandardMaterial({ color: '#b98768', roughness: .82 }));
  porch.name = 'connected-front-porch-deck';
  porch.position.set(0, -.01, 5.56);
  porchZone.add(porch);
  parent.add(porchZone);
}

function buildSharedWalls(parent: THREE.Group, portalRoot: THREE.Group): ReadonlyMap<string, string> {
  const openingsByWall = new Map<string, WallOpening[]>();
  for (const portal of HOUSE_PORTALS) {
    const entries = openingsByWall.get(portal.wallId) ?? [];
    entries.push({ id: portal.id, center: portal.center, width: portal.width, bottom: 0, top: portal.height, kind: 'portal' });
    openingsByWall.set(portal.wallId, entries);
  }
  for (const window of HOUSE_WINDOW_OPENINGS) {
    const entries = openingsByWall.get(window.wallId) ?? [];
    entries.push({ id: window.id, center: window.center, width: window.width, bottom: window.bottom, top: window.top, kind: 'window' });
    openingsByWall.set(window.wallId, entries);
  }

  const ownerMap = new Map<string, string>();
  for (const wall of HOUSE_WALLS) {
    ownerMap.set(wall.id, `house-structure/${wall.id}`);
    const openings = openingsByWall.get(wall.id) ?? [];
    const front = wall.axis === 'z-wall' && wall.plane === 5;
    const east = wall.axis === 'x-wall' && wall.plane === 9.6;
    const wallGroup = new THREE.Group();
    wallGroup.name = wall.id;
    wallGroup.userData['wallId'] = wall.id;
    wallGroup.userData['wallOwner'] = `house-structure/${wall.id}`;
    wallGroup.userData['cameraSide'] = front ? 'front' : east ? 'east' : 'interior';
    const connectedRooms = new Set<HouseRoomId>();
    if (wall.ownerRoom) connectedRooms.add(wall.ownerRoom);
    for (const portal of HOUSE_PORTALS) if (portal.wallId === wall.id) { connectedRooms.add(portal.from); connectedRooms.add(portal.to); }
    for (const window of HOUSE_WINDOW_OPENINGS) if (window.wallId === wall.id) connectedRooms.add(window.roomId);
    wallGroup.userData['roomIds'] = [...connectedRooms];
    parent.add(wallGroup);
    const tone = wall.ownerRoom ? roomWallColor[wall.ownerRoom] : colors.plaster;
    const material = createPlasterMaterial(tone);
    const wallHeight = wall.id === 'wall-entrance-front' ? 3.18 : HOUSE_WALL_HEIGHT;
    const [uMin, uMax] = wall.range;
    const baseboardMaterial = createWoodMaterial(colors.wood, .84);
    const uMarks = uniqueSorted([uMin, uMax, ...openings.flatMap((opening) => [opening.center - opening.width / 2, opening.center + opening.width / 2])].filter((value) => value >= uMin - .001 && value <= uMax + .001));
    const yMarks = uniqueSorted([0, wallHeight, ...openings.flatMap((opening) => [opening.bottom, opening.top])].filter((value) => value >= 0 && value <= wallHeight));
    let segmentIndex = 0;
    for (let ui = 0; ui < uMarks.length - 1; ui += 1) {
      const spanStart = uMarks[ui];
      const spanEnd = uMarks[ui + 1];
      const spanCenter = (spanStart + spanEnd) / 2;
      const portalOpening = openings.some((opening) => opening.kind === 'portal'
        && spanCenter > opening.center - opening.width / 2
        && spanCenter < opening.center + opening.width / 2);
      if (!portalOpening && spanEnd - spanStart >= .015) {
        const baseboard = new THREE.Mesh(
          wall.axis === 'x-wall'
            ? new THREE.BoxGeometry(HOUSE_WALL_THICKNESS + .035, .13, spanEnd - spanStart)
            : new THREE.BoxGeometry(spanEnd - spanStart, .13, HOUSE_WALL_THICKNESS + .035),
          baseboardMaterial
        );
        baseboard.name = `wall-baseboard:${wall.id}:${ui}`;
        baseboard.userData['wallId'] = wall.id;
        baseboard.userData['wallOwner'] = `house-structure/${wall.id}`;
        baseboard.position.set(wall.axis === 'x-wall' ? wall.plane : spanCenter, .065, wall.axis === 'x-wall' ? spanCenter : wall.plane);
        wallGroup.add(baseboard);
      }
      for (let yi = 0; yi < yMarks.length - 1; yi += 1) {
        const start = uMarks[ui];
        const end = uMarks[ui + 1];
        const bottom = yMarks[yi];
        const top = yMarks[yi + 1];
        const center = (start + end) / 2;
        const midY = (bottom + top) / 2;
        if (end - start < .015 || top - bottom < .015) continue;
        if (openings.some((opening) => center > opening.center - opening.width / 2 && center < opening.center + opening.width / 2 && midY > opening.bottom && midY < opening.top)) continue;
        const size = wall.axis === 'x-wall'
          ? [HOUSE_WALL_THICKNESS, top - bottom, end - start] as const
          : [end - start, top - bottom, HOUSE_WALL_THICKNESS] as const;
        const position = wall.axis === 'x-wall'
          ? [wall.plane, midY, center] as const
          : [center, midY, wall.plane] as const;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
        mesh.name = `wall:${wall.id}:segment:${segmentIndex++}`;
        mesh.userData['wallId'] = wall.id;
        mesh.userData['wallOwner'] = `house-structure/${wall.id}`;
        mesh.userData['openingAdjacent'] = openings.some((opening) => Math.abs(center - opening.center) <= opening.width / 2 + .04 || (midY >= opening.bottom - .04 && midY <= opening.top + .04));
        mesh.position.set(...position);
        wallGroup.add(mesh);
      }
    }
    addWallCap(wallGroup, wall, wallHeight);
  }

  for (const portal of HOUSE_PORTALS) addPortalFrame(portalRoot, portal);
  return ownerMap;
}

function addWallCap(parent: THREE.Group, wall: HouseWallDefinition, wallHeight: number): void {
  const [start, end] = wall.range;
  const center = (start + end) / 2;
  const length = end - start;
  const mesh = new THREE.Mesh(
    wall.axis === 'x-wall' ? new THREE.BoxGeometry(.25, .13, length + .08) : new THREE.BoxGeometry(length + .08, .13, .25),
    createWoodMaterial(colors.wood, .8)
  );
  mesh.name = `wall-cap:${wall.id}`;
  mesh.userData['wallId'] = wall.id;
  mesh.userData['wallOwner'] = `house-structure/${wall.id}`;
  mesh.position.set(wall.axis === 'x-wall' ? wall.plane : center, wallHeight + .065, wall.axis === 'x-wall' ? center : wall.plane);
  parent.add(mesh);
}

function addPortalFrame(parent: THREE.Group, portal: HousePortalDefinition): void {
  const frame = new THREE.Group();
  frame.name = `portal:${portal.id}`;
  frame.userData['portalId'] = portal.id;
  frame.userData['wallId'] = portal.wallId;
  frame.userData['fromRoom'] = portal.from;
  frame.userData['toRoom'] = portal.to;
  frame.userData['traversable'] = true;
  const material = new THREE.MeshStandardMaterial({ color: portal.style === 'arch' ? '#f3e2c7' : colors.deepWood, roughness: .72 });
  const trim = portal.style === 'arch' ? .12 : .09;
  const xWall = portal.axis === 'x-wall';
  const jambSize = xWall ? [.12, portal.height, trim] as const : [trim, portal.height, .12] as const;
  const lintelSize = xWall ? [.13, trim, portal.width + .2] as const : [portal.width + .2, trim, .13] as const;
  const left = portal.center - portal.width / 2;
  const plane = portal.plane + (xWall ? .095 : .095);
  for (const u of [left - trim / 2, portal.center + portal.width / 2 + trim / 2]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambSize[0], jambSize[1], jambSize[2]), material);
    jamb.name = `portal:${portal.id}:jamb`;
    jamb.position.set(xWall ? plane : u, portal.height / 2, xWall ? u : plane);
    frame.add(jamb);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(lintelSize[0], lintelSize[1], lintelSize[2]), material);
  lintel.name = `portal:${portal.id}:lintel`;
  lintel.position.set(xWall ? plane : portal.center, portal.height + trim / 2, xWall ? portal.center : plane);
  frame.add(lintel);
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(xWall ? .32 : portal.width, .05, xWall ? portal.width : .32), new THREE.MeshStandardMaterial({ color: '#c7a27a', roughness: .72 }));
  threshold.name = `portal:${portal.id}:threshold`;
  threshold.position.set(xWall ? portal.plane : portal.center, .025, xWall ? portal.center : portal.plane);
  frame.add(threshold);

  if (portal.style === 'wood-door') addSwingDoor(frame, portal, plane, material);
  if (portal.style === 'sliding-glass') addOpenSlidingPanels(frame, portal, plane);
  parent.add(frame);
}

function addSwingDoor(parent: THREE.Group, portal: HousePortalDefinition, plane: number, trimMaterial: THREE.Material): void {
  const xWall = portal.axis === 'x-wall';
  const pivot = new THREE.Group();
  pivot.name = `door-hinge:${portal.id}`;
  pivot.position.set(xWall ? portal.plane : portal.center - portal.width / 2, 0, xWall ? portal.center - portal.width / 2 : portal.plane);
  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(xWall ? .075 : portal.width, portal.height - .05, xWall ? portal.width : .075),
    new THREE.MeshStandardMaterial({ color: portal.style === 'front-door' ? '#764d45' : '#946a52', roughness: .78 })
  );
  leaf.name = `door-leaf:${portal.id}`;
  leaf.userData['portalId'] = portal.id;
  leaf.position.set(xWall ? (plane - portal.plane) : portal.width / 2, portal.height / 2, xWall ? portal.width / 2 : (plane - portal.plane));
  leaf.rotation.y = xWall ? -.92 : .92;
  pivot.add(leaf);
  const knob = new THREE.SphereGeometry(.07, 10, 8);
  const handle = new THREE.Mesh(knob, new THREE.MeshStandardMaterial({ color: colors.brass, metalness: .55, roughness: .34 }));
  handle.name = `door-handle:${portal.id}`;
  handle.position.set(xWall ? .1 : portal.width * .78, 1.2, xWall ? portal.width * .78 : .1);
  pivot.add(handle);
  // Preserve a touch of frame overlap on the reveal side without filling the walkable opening.
  void trimMaterial;
  parent.add(pivot);
}

function addOpenSlidingPanels(parent: THREE.Group, portal: HousePortalDefinition, plane: number): void {
  const xWall = portal.axis === 'x-wall';
  const paneWidth = portal.width * .22;
  const paneMaterial = new THREE.MeshPhysicalMaterial({ color: '#d5e6df', transparent: true, opacity: .32, roughness: .18, metalness: .05, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const pane = new THREE.Mesh(xWall ? new THREE.BoxGeometry(.045, portal.height, paneWidth) : new THREE.BoxGeometry(paneWidth, portal.height, .045), paneMaterial);
    pane.name = `sliding-glass:${portal.id}:${side}`;
    pane.position.set(
      xWall ? portal.plane + .11 : portal.center + side * portal.width * .34,
      portal.height / 2,
      xWall ? portal.center + side * portal.width * .34 : plane + .11
    );
    parent.add(pane);
  }
}

function buildUnifiedRoof(parent: THREE.Group): void {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#783e3d';
    context.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row += 1) {
      const offset = row % 2 ? -16 : 0;
      for (let col = -1; col < 9; col += 1) {
        const x = col * 32 + offset;
        const y = row * 32;
        context.fillStyle = (row + col) % 3 ? '#b85f53' : '#cc7660';
        context.fillRect(x + 2, y + 2, 29, 28);
        context.strokeStyle = '#e19270';
        context.lineWidth = 1.5;
        context.beginPath(); context.moveTo(x + 4, y + 5); context.lineTo(x + 29, y + 5); context.stroke();
        context.strokeStyle = '#854340';
        context.beginPath(); context.moveTo(x + 29, y + 5); context.lineTo(x + 29, y + 29); context.stroke();
      }
    }
  }
  const tileTexture = new THREE.CanvasTexture(canvas);
  tileTexture.colorSpace = THREE.SRGBColorSpace;
  tileTexture.wrapS = THREE.RepeatWrapping;
  tileTexture.wrapT = THREE.RepeatWrapping;
  tileTexture.repeat.set(4, 2.5);
  const roofMaterial = new THREE.MeshStandardMaterial({ map: tileTexture, color: '#ffffff', roughness: .9, side: THREE.DoubleSide });
  for (const [id, min, max] of [['roof-front-study', -9.6, -3.2], ['roof-front-living', -3.2, 3.2], ['roof-front-kitchen', 3.2, 9.6]] as const) {
    const wing = new THREE.Group();
    wing.name = id;
    addGableRoofWing(wing, id, min, max, 0, 5, 4.05, 5.3, roofMaterial);
    parent.add(wing);
  }
  const bedroomRoof = new THREE.Group();
  bedroomRoof.name = 'roof-bedroom';
  addGableRoofWing(bedroomRoof, 'bedroom-wing', -9.6, -3.2, -5, 0, 4.05, 5.3, roofMaterial);
  parent.add(bedroomRoof);
  const entryGable = new THREE.Group();
  entryGable.name = 'roof-entry-gable';
  const entryMinX = -2.55;
  const entryMaxX = 2.55;
  const entryRidgeY = 4.78;
  const entryEaveY = 3.25;
  const entryBackZ = 2.25;
  const entryFrontZ = 5.18;
  entryGable.add(quadMesh('entry-gable-roof-left', [[entryMinX, entryEaveY, entryBackZ], [0, entryRidgeY, entryBackZ], [0, entryRidgeY, entryFrontZ], [entryMinX, entryEaveY, entryFrontZ]], roofMaterial));
  entryGable.add(quadMesh('entry-gable-roof-right', [[0, entryRidgeY, entryBackZ], [entryMaxX, entryEaveY, entryBackZ], [entryMaxX, entryEaveY, entryFrontZ], [0, entryRidgeY, entryFrontZ]], roofMaterial));
  const gableFace = new THREE.BufferGeometry();
  gableFace.setAttribute('position', new THREE.Float32BufferAttribute([
    entryMinX, 3.18, 5.035,
    entryMaxX, 3.18, 5.035,
    0, entryRidgeY - .08, 5.035
  ], 3));
  gableFace.setIndex([0, 1, 2]);
  gableFace.computeVertexNormals();
  const gable = new THREE.Mesh(gableFace, new THREE.MeshStandardMaterial({ color: '#e9c6a7', roughness: .9, side: THREE.DoubleSide }));
  gable.name = 'entry-front-plaster-gable';
  entryGable.add(gable);
  const entryRidge = new THREE.Mesh(new THREE.BoxGeometry(.18, .16, entryFrontZ - entryBackZ + .16), new THREE.MeshStandardMaterial({ color: '#81443f', roughness: .86 }));
  entryRidge.name = 'entry-gable-ridge-cap';
  entryRidge.position.set(0, entryRidgeY, (entryFrontZ + entryBackZ) / 2);
  entryGable.add(entryRidge);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(.48, .7, .5), new THREE.MeshStandardMaterial({ color: '#a85b4c', roughness: .92 }));
  chimney.name = 'entry-roof-brick-chimney';
  chimney.position.set(-1.82, 4.05, 3.12);
  entryGable.add(chimney);
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(.62, .12, .64), new THREE.MeshStandardMaterial({ color: '#713e3d', roughness: .88 }));
  chimneyCap.name = 'entry-roof-chimney-cap';
  chimneyCap.position.set(-1.82, 4.46, 3.12);
  entryGable.add(chimneyCap);
  for (let course = 0; course < 4; course += 1) {
    const mortar = new THREE.Mesh(new THREE.BoxGeometry(.49, .014, .012), new THREE.MeshStandardMaterial({ color: '#e19a79', roughness: .95 }));
    mortar.name = `entry-chimney-mortar-course:${course + 1}`;
    mortar.position.set(-1.82, 3.84 + course * .12, 3.376);
    entryGable.add(mortar);
  }
  parent.add(entryGable);
  const awning = new THREE.Group();
  awning.name = 'roof-porch-awning';
  const porchAwning = quadMesh(
    'integrated-terracotta-porch-awning',
    [[-2.55, 3.42, 4.92], [2.55, 3.42, 4.92], [2.55, 2.78, 6.15], [-2.55, 2.78, 6.15]],
    roofMaterial
  );
  awning.add(porchAwning);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.11, 2.78, .11), new THREE.MeshStandardMaterial({ color: colors.deepWood, roughness: .78 }));
    post.name = `porch-column:${side}`;
    post.position.set(side * 2.42, 1.39, 6.12);
    awning.add(post);
  }
  parent.add(awning);
}

function addGableRoofWing(parent: THREE.Group, id: string, xMin: number, xMax: number, zMin: number, zMax: number, eaveY: number, ridgeY: number, material: THREE.Material): void {
  const ridgeZ = (zMin + zMax) / 2;
  parent.add(quadMesh(`${id}-roof-slope-front`, [[xMin, eaveY, zMax], [xMax, eaveY, zMax], [xMax, ridgeY, ridgeZ], [xMin, ridgeY, ridgeZ]], material));
  parent.add(quadMesh(`${id}-roof-slope-back`, [[xMax, eaveY, zMin], [xMin, eaveY, zMin], [xMin, ridgeY, ridgeZ], [xMax, ridgeY, ridgeZ]], material));
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(xMax - xMin + .12, .16, .18), new THREE.MeshStandardMaterial({ color: '#81443f', roughness: .86 }));
  ridge.name = `${id}-shared-ridge-cap`;
  ridge.position.set((xMin + xMax) / 2, ridgeY + .035, ridgeZ);
  parent.add(ridge);
}

function quadMesh(name: string, vertices: readonly (readonly [number, number, number])[], material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(vertices.flatMap((point) => [...point]));
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  return mesh;
}

function buildBackGarden(parent: THREE.Group): void {
  const garden = new THREE.Group();
  garden.name = 'garden-behind-kitchen';
  const grass = new THREE.Mesh(new THREE.BoxGeometry(6.4, .035, 5), new THREE.MeshStandardMaterial({ color: colors.garden, roughness: 1 }));
  grass.name = 'garden-grass-ground';
  grass.position.set(6.4, .01, -2.5);
  garden.add(grass);
  for (let index = 0; index < 7; index += 1) {
    const x = 3.65 + (index % 4) * 1.55;
    const z = -4.25 + Math.floor(index / 4) * .78;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.05, .08, .55, 7), new THREE.MeshStandardMaterial({ color: '#705244', roughness: .95 }));
    trunk.name = `garden-shrub-stem-${index}`;
    trunk.position.set(x, .28, z);
    garden.add(trunk);
    const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(.4 + (index % 3) * .07, 1), new THREE.MeshStandardMaterial({ color: index % 2 ? '#879672' : '#6f866d', roughness: .95 }));
    foliage.name = `garden-shrub-${index}`;
    foliage.position.set(x, .72, z);
    foliage.scale.set(1, 1.2, .9);
    garden.add(foliage);
  }
  parent.add(garden);
}

function buildConnectedEntrance(
  zone: THREE.Group,
  anchors: Map<string, THREE.Vector3>,
  lights: HouseLightRegistry,
  objects: Map<string, THREE.Object3D>,
  interactions: Map<string, THREE.Object3D>
): void {
  const structure = zone.parent?.getObjectByName('house-structure');
  const entry = new THREE.Group();
  entry.name = 'integrated-entrance-facade-and-garden';
  entry.position.z = -6.25;
  zone.add(entry);
  const wood = createWoodMaterial(colors.deepWood, .78);
  const lightWood = createWoodMaterial(colors.lightWood, .8);
  const plaster = createPlasterMaterial('#ead0b7');
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#d5e0d1',
    roughness: .24,
    metalness: .03,
    transparent: true,
    opacity: .48,
    side: THREE.DoubleSide
  });

  // Decorative facade trims sit on the one shared exterior wall; the wall itself owns its openings.
  for (const x of [-2.28, 2.28]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(.16, 3.25, .22), wood);
    beam.name = `front-timber-beam:${x}`;
    beam.position.set(x, 1.61, 5.04);
    entry.add(beam);
  }
  for (const x of [-2.05, 2.15]) addFrontWindow(entry, x, 1.92, glass, wood, lightWood);
  addFrontDoor(entry, wood, lightWood);

  const plaque = new THREE.Group();
  plaque.name = 'front-house-nameplate';
  plaque.userData['hotspotId'] = 'nameplate';
  const backing = new THREE.Mesh(new THREE.BoxGeometry(1.06, .34, .09), wood);
  backing.name = 'H-heart-Q-nameplate-frame';
  plaque.add(backing);
  const textCanvas = document.createElement('canvas');
  textCanvas.width = 512; textCanvas.height = 128;
  const context = textCanvas.getContext('2d');
  if (context) {
    context.fillStyle = '#d4b26f'; context.fillRect(0, 0, 512, 128);
    context.fillStyle = '#56383d'; context.font = 'bold 74px Georgia, serif'; context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillText('H  ♡  Q', 256, 65);
  }
  const titleTexture = new THREE.CanvasTexture(textCanvas);
  titleTexture.colorSpace = THREE.SRGBColorSpace;
  const name = new THREE.Mesh(new THREE.PlaneGeometry(.88, .2), new THREE.MeshBasicMaterial({ map: titleTexture }));
  name.name = 'painted-house-name';
  name.position.z = .052;
  plaque.add(name);
  plaque.position.set(-1.02, 2.2, 5.13);
  entry.add(plaque);

  // One exterior sconce and two warm lamps visible through the windows.
  const sconce = new THREE.Group();
  sconce.name = 'ENT-L01-porch-sconce';
  const sconceFrameMaterial = new THREE.MeshStandardMaterial({ color: '#493a3c', roughness: .58, metalness: .22 });
  const sconceGlassMaterial = new THREE.MeshStandardMaterial({ color: '#ffdf9e', emissive: '#ffc86e', emissiveIntensity: 1.05, roughness: .35 });
  const sconceArm = new THREE.Mesh(new THREE.BoxGeometry(.1, .08, .24), sconceFrameMaterial);
  sconceArm.name = 'porch-sconce-wall-arm';
  sconceArm.position.set(0, 1.96, -.12);
  sconce.add(sconceArm);
  const sconceGlass = new THREE.Mesh(new THREE.BoxGeometry(.18, .27, .16), sconceGlassMaterial);
  sconceGlass.name = 'porch-sconce-emissive-glass';
  sconceGlass.position.y = 2.12;
  sconce.add(sconceGlass);
  for (const x of [-.12, .12]) {
    const frameBar = new THREE.Mesh(new THREE.BoxGeometry(.025, .32, .19), sconceFrameMaterial);
    frameBar.name = `porch-sconce-frame-side:${x}`;
    frameBar.position.set(x, 2.12, 0);
    sconce.add(frameBar);
  }
  for (const y of [1.95, 2.29]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(.31, .045, .22), sconceFrameMaterial);
    cap.name = `porch-sconce-frame-cap:${y}`;
    cap.position.set(0, y, 0);
    sconce.add(cap);
  }
  const sconceLamp = new THREE.PointLight('#ffd293', 2.4, 3.2, 2);
  sconceLamp.name = 'ENT-L01'; sconceLamp.position.set(0, 2.1, .18); sconce.add(sconceLamp);
  sconceLamp.userData['fixtureId'] = 'ENT-L01';
  sconceLamp.userData['emissiveObject'] = sconceGlassMaterial;
  sconceLamp.userData['onEmissiveIntensity'] = 1.05;
  sconceLamp.userData['offEmissiveIntensity'] = .035;
  sconceLamp.userData['onColor'] = '#ffdf9e';
  sconceLamp.userData['offColor'] = '#66534a';
  const sconceGlow = createGlowPlane('ENT-L01 porch-sconce wall glow', [.98, 2.13, 5.112], 1.64, 1.82, '#f4b35f');
  entry.add(sconceGlow);
  sconceLamp.userData['glowObjects'] = [sconceGlow];
  sconce.position.set(.98, 0, 5.12);
  entry.add(sconce);
  addWindowLamp(entry, -2.05, 'ENT-L02', lights);
  addWindowLamp(entry, 2.15, 'ENT-L03', lights);
  lights.registerRoom('entrance', zone);

  addMailbox(entry, anchors);
  buildPorchGarden(entry);
  anchors.set('door', new THREE.Vector3(0, 1.36, 5.18));
  anchors.set('nameplate', new THREE.Vector3(-1.02, 2.2, 5.2));
  if (structure) structure.userData['entryFacadeIntegrated'] = true;
  collectObjects(entry, 'entrance', objects, interactions);
}

function addFrontWindow(parent: THREE.Group, x: number, y: number, glass: THREE.Material, wood: THREE.Material, sillMaterial: THREE.Material): void {
  const window = new THREE.Group();
  window.name = `entrance-window-${x < 0 ? 'left' : 'right'}`;
  window.position.set(x, y, 5.045);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(.78, 1.05), glass);
  pane.name = 'warm-window-glass';
  window.add(pane);
  for (const sx of [-.47, .47]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.09, 1.3, .12), wood);
    rail.position.set(sx, 0, 0);
    window.add(rail);
  }
  for (const sy of [-.64, .64]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.02, .09, .12), wood);
    rail.position.set(0, sy, 0);
    window.add(rail);
  }
  const mullion = new THREE.Mesh(new THREE.BoxGeometry(.045, 1.05, .065), sillMaterial);
  window.add(mullion);
  const cross = new THREE.Mesh(new THREE.BoxGeometry(.78, .045, .065), sillMaterial);
  window.add(cross);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.16, .12, .35), sillMaterial);
  sill.position.set(0, -.7, .06);
  window.add(sill);
  parent.add(window);
}

function addFrontDoor(parent: THREE.Group, wood: THREE.Material, trim: THREE.Material): void {
  const portal = new THREE.Group();
  portal.name = 'entry-door-interaction';
  portal.userData['hotspotId'] = 'door';
  const hinge = new THREE.Group();
  hinge.name = 'door-hinge:entrance-living';
  hinge.userData['hotspotId'] = 'door';
  hinge.position.set(-.61, .04, 5.15);
  const leaf = new THREE.Group();
  leaf.name = 'door-leaf:entrance-living';
  leaf.userData['hotspotId'] = 'door';
  leaf.position.x = .61;
  hinge.add(leaf);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.5, .1), wood);
  slab.name = 'stained-oak-door-slab';
  slab.userData['hotspotId'] = 'door';
  slab.position.y = 1.25;
  leaf.add(slab);
  for (let plank = 0; plank < 6; plank += 1) {
    const grain = new THREE.Mesh(new THREE.BoxGeometry(.012, 1.55, .012), new THREE.MeshStandardMaterial({ color: plank % 2 ? '#805547' : '#a37159', roughness: .82 }));
    grain.name = `front-door-vertical-grain-${plank}`;
    grain.position.set(-.43 + plank * .172, 1.0, .057);
    leaf.add(grain);
  }
  const windowGlass = new THREE.MeshStandardMaterial({ color: '#a9c5bf', emissive: '#d79e67', emissiveIntensity: .16, roughness: .36 });
  for (const x of [-.18, .18]) for (const y of [1.94, 2.24]) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(.29, .25, .025), windowGlass);
    pane.name = `front-door-upper-glass:${x}:${y}`;
    pane.position.set(x, y, .072);
    leaf.add(pane);
  }
  for (const x of [-.37, .37]) {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(.045, .64, .035), trim);
    stile.name = `front-door-upper-glass-stile:${x}`;
    stile.position.set(x, 2.09, .075);
    leaf.add(stile);
  }
  for (const y of [1.79, 2.09, 2.39]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.78, .045, .035), trim);
    rail.name = `front-door-upper-glass-rail:${y}`;
    rail.position.set(0, y, .075);
    leaf.add(rail);
  }
  for (const y of [.72, 1.78]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(.82, .05, .04), new THREE.MeshStandardMaterial({ color: '#a5775e', roughness: .82 }));
    panel.position.set(0, y, .07);
    leaf.add(panel);
  }
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.065, 10, 8), new THREE.MeshStandardMaterial({ color: colors.brass, metalness: .5, roughness: .36 }));
  knob.name = 'front-door-brass-knob';
  knob.position.set(.46, 1.3, .08);
  leaf.add(knob);
  portal.add(hinge);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(.66, .075, 8, 24, Math.PI), trim);
  arch.name = 'arched-front-door-wood-frame';
  arch.position.set(0, 2.49, 5.16);
  portal.add(arch);
  parent.add(portal);
}

function addWindowLamp(parent: THREE.Group, x: number, id: string, _registry: HouseLightRegistry): void {
  const lamp = new THREE.Group();
  lamp.name = id;
  const windowGlow = createGlowPlane(`${id} warm window glow`, [x, 1.92, 5.052], .92, 1.18, '#f6bd68');
  windowGlow.userData['fixtureId'] = id;
  lamp.add(windowGlow);
  const shadeMaterial = new THREE.MeshStandardMaterial({ color: '#ffe2ad', emissive: '#ffc876', emissiveIntensity: .85, side: THREE.DoubleSide, roughness: .45 });
  const shade = new THREE.Mesh(new THREE.ConeGeometry(.19, .34, 12, 1, true), shadeMaterial);
  shade.name = `${id}-emissive-shade`;
  shade.position.set(x, 1.96, 4.88);
  lamp.add(shade);
  const light = new THREE.PointLight('#ffdda7', 1.5, 2.8, 2);
  light.name = id;
  light.position.set(x, 1.75, 4.75);
  light.userData['fixtureId'] = id;
  light.userData['emissiveObject'] = shadeMaterial;
  light.userData['onIntensity'] = 1.5;
  light.userData['offIntensity'] = .02;
  light.userData['onEmissiveIntensity'] = .85;
  light.userData['offEmissiveIntensity'] = .035;
  light.userData['onColor'] = '#ffe2ad';
  light.userData['offColor'] = '#74604b';
  light.userData['glowObjects'] = [windowGlow];
  lamp.add(light);
  parent.add(lamp);
}

function addMailbox(parent: THREE.Group, anchors: Map<string, THREE.Vector3>): void {
  const mailbox = new THREE.Group();
  mailbox.name = 'pink-mailbox-interaction';
  mailbox.userData['hotspotId'] = 'mailbox';
  const post = new THREE.Mesh(new THREE.BoxGeometry(.13, .92, .13), new THREE.MeshStandardMaterial({ color: colors.deepWood, roughness: .84 }));
  post.name = 'mailbox-post'; post.position.set(2.45, .46, 6.28); mailbox.add(post);
  const body = new THREE.Mesh(new THREE.BoxGeometry(.68, .51, .5), new THREE.MeshStandardMaterial({ color: '#c77d86', roughness: .7 }));
  body.name = 'rounded-pink-letterbox'; body.position.set(2.45, 1.08, 6.28); mailbox.add(body);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(.74, .1, .55), new THREE.MeshStandardMaterial({ color: '#d6b171', metalness: .15, roughness: .48 }));
  lid.name = 'mailbox-lid'; lid.position.set(2.45, 1.36, 6.28); mailbox.add(lid);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(.32, .035, .02), new THREE.MeshStandardMaterial({ color: '#69404d' }));
  slot.name = 'mail-slot'; slot.position.set(2.45, 1.1, 6.54); mailbox.add(slot);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(.08, .29, .035), new THREE.MeshStandardMaterial({ color: '#e7c779', roughness: .5 }));
  flag.name = 'raised-postbox-flag'; flag.position.set(2.82, 1.2, 6.3); mailbox.add(flag);
  parent.add(mailbox);
  anchors.set('mailbox', new THREE.Vector3(2.45, 1.08, 6.6));
}

function buildPorchGarden(parent: THREE.Group): void {
  const deckMaterial = createWoodMaterial('#b88462', .84);
  const jointMaterial = new THREE.MeshStandardMaterial({ color: '#8e624d', roughness: .9 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.7, .14, 1.5), deckMaterial);
  deck.name = 'front-porch-wood-deck';
  deck.position.set(0, .03, 5.72);
  parent.add(deck);
  for (let index = 0; index < 10; index += 1) {
    const joint = new THREE.Mesh(new THREE.BoxGeometry(4.56, .012, .014), jointMaterial);
    joint.name = `porch-deck-plank-joint-${index}`;
    joint.position.set(0, .106, 5.08 + index * .14);
    parent.add(joint);
  }
  for (let step = 0; step < 2; step += 1) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(4.2 - step * .22, .13, .45), deckMaterial);
    tread.name = `front-porch-stair-tread-${step + 1}`;
    tread.position.set(0, step === 0 ? .005 : -.04, 6.63 + step * .42);
    parent.add(tread);
    const riser = new THREE.Mesh(new THREE.BoxGeometry(4.15 - step * .22, .11, .06), jointMaterial);
    riser.name = `front-porch-stair-riser-${step + 1}`;
    riser.position.set(0, step === 0 ? -.055 : -.095, 6.84 + step * .42);
    parent.add(riser);
  }
  for (let index = 0; index < 5; index += 1) {
    const stone = new THREE.Mesh(new THREE.BoxGeometry(.58, .07, .39), new THREE.MeshStandardMaterial({ color: index % 2 ? '#c7b89f' : '#d8c9b2', roughness: .92 }));
    stone.name = `front-path-stone-${index}`;
    stone.position.set(Math.sin(index * .62) * .12, .06, 7.48 + index * .42);
    parent.add(stone);
  }
  const fenceMaterial = new THREE.MeshStandardMaterial({ color: '#a47a5e', roughness: .86 });
  const fencePostGeometry = new THREE.BoxGeometry(.13, .76, .13);
  const fenceRailGeometry = new THREE.BoxGeometry(1.42, .11, .1);
  const fencePicketGeometry = new THREE.BoxGeometry(.075, .43, .075);
  for (const side of [-1, 1]) {
    const centerX = side * 1.82;
    for (let post = -1; post <= 1; post += 1) {
      const mesh = new THREE.Mesh(fencePostGeometry, fenceMaterial);
      mesh.name = `front-garden-fence-post:${side}:${post}`;
      mesh.position.set(centerX + post * .71, .37, 9.46);
      parent.add(mesh);
    }
    for (const height of [.32, .64]) {
      const rail = new THREE.Mesh(fenceRailGeometry, fenceMaterial);
      rail.name = `front-garden-fence-rail:${side}:${height}`;
      rail.position.set(centerX, height, 9.46);
      parent.add(rail);
    }
    for (let picket = 0; picket < 5; picket += 1) {
      const mesh = new THREE.Mesh(fencePicketGeometry, fenceMaterial);
      mesh.name = `front-garden-picket:${side}:${picket}`;
      mesh.position.set(centerX - .57 + picket * .285, .42, 9.46);
      parent.add(mesh);
    }
  }
  const leafGeometry = new THREE.SphereGeometry(.14, 10, 8);
  const leafMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .96 });
  const flowerGeometry = new THREE.SphereGeometry(.065, 8, 6);
  const flowerMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .84 });
  const planterLeafMaterial = new THREE.MeshStandardMaterial({ color: '#758b63', roughness: .94 });
  const planterFlowerMaterial = new THREE.MeshStandardMaterial({ color: '#e49caa', roughness: .84 });
  const gardenLeaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, 90);
  gardenLeaves.name = 'front-garden-flowering-shrubs-leaves';
  const gardenBlooms = new THREE.InstancedMesh(flowerGeometry, flowerMaterial, 240);
  gardenBlooms.name = 'front-garden-flowering-shrubs-blooms';
  const gardenFlowerCenters = new THREE.InstancedMesh(
    new THREE.SphereGeometry(.034, 8, 6),
    new THREE.MeshStandardMaterial({ color: '#d9ae60', roughness: .78 }),
    48
  );
  gardenFlowerCenters.name = 'front-garden-flower-centers';
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const leafScale = new THREE.Vector3(.8, 1.25, .72);
  let leafIndex = 0;
  let flowerIndex = 0;
  let gardenPetalIndex = 0;
  for (const side of [-1, 1]) {
    for (let cluster = 0; cluster < 3; cluster += 1) {
      const x = side * (2.03 + (cluster % 2) * .14);
      const z = 7.43 + cluster * .55;
      for (let leaf = 0; leaf < 15; leaf += 1) {
        const angle = leaf * Math.PI * 2 / 15;
        const leafLength = .82 + (leaf % 4) * .12;
        matrix.compose(
          new THREE.Vector3(x + Math.cos(angle) * (.17 + (leaf % 3) * .04), .11 + (leaf % 5) * .075, z + Math.sin(angle) * (.17 + (leaf % 3) * .04)),
          quaternion.setFromEuler(new THREE.Euler(Math.sin(angle) * .48, angle, Math.cos(angle) * .42)),
          leafScale.clone().multiplyScalar(leafLength)
        );
        gardenLeaves.setMatrixAt(leafIndex++, matrix);
        gardenLeaves.setColorAt(leafIndex - 1, new THREE.Color(['#637d59', '#7e9668', '#91a477'][leaf % 3]));
      }
      for (let flower = 0; flower < 8; flower += 1) {
        const angle = flower * Math.PI * 2 / 8;
        const bloomCenter = new THREE.Vector3(x + Math.cos(angle) * .22, .31 + (flower % 3) * .055, z + Math.sin(angle) * .2);
        const petalColor = new THREE.Color(['#d98798', '#edc67e', '#f0d7c2', '#a9809f'][flower % 4]);
        for (let petal = 0; petal < 5; petal += 1) {
          const petalAngle = petal * Math.PI * 2 / 5;
          matrix.compose(
            new THREE.Vector3(bloomCenter.x + Math.cos(petalAngle) * .05, bloomCenter.y + Math.sin(petalAngle) * .05, bloomCenter.z + .012),
            quaternion.setFromEuler(new THREE.Euler(Math.sin(petalAngle) * .2, angle + petalAngle, Math.cos(petalAngle) * .18)),
            new THREE.Vector3(.62, .5, .58).multiplyScalar(.82 + (flower % 3) * .15)
          );
          gardenBlooms.setMatrixAt(gardenPetalIndex, matrix);
          gardenBlooms.setColorAt(gardenPetalIndex++, petalColor);
        }
        matrix.compose(bloomCenter, quaternion, new THREE.Vector3(.82, .82, .82));
        gardenFlowerCenters.setMatrixAt(flowerIndex++, matrix);
      }
    }
  }
  gardenLeaves.instanceMatrix.needsUpdate = true;
  gardenBlooms.instanceMatrix.needsUpdate = true;
  if (gardenBlooms.instanceColor) gardenBlooms.instanceColor.needsUpdate = true;
  gardenFlowerCenters.instanceMatrix.needsUpdate = true;
  parent.add(gardenLeaves, gardenBlooms, gardenFlowerCenters);
  addEntranceRoofIvy(parent, flowerGeometry);
  for (const side of [-1, 1]) {
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(.28, .22, .48, 12), new THREE.MeshStandardMaterial({ color: '#bb755e', roughness: .9 }));
    planter.name = `front-flower-planter-${side}`;
    planter.position.set(side * 2.34, .24, 5.95);
    parent.add(planter);
    for (let leaf = 0; leaf < 5; leaf += 1) {
      const angle = leaf * Math.PI * 2 / 7;
      const blade = new THREE.Mesh(leafGeometry, planterLeafMaterial);
      blade.name = `front-planter-leaf:${side}:${leaf}`;
      blade.position.set(side * 2.34 + Math.cos(angle) * .18, .58 + (leaf % 2) * .08, 5.95 + Math.sin(angle) * .16);
      blade.scale.set(.6, 1.55, .52);
      parent.add(blade);
    }
    for (let flower = 0; flower < 3; flower += 1) {
      const blossom = new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), planterFlowerMaterial);
      blossom.name = `front-planter-blossom:${side}:${flower}`;
      blossom.position.set(side * 2.34 + (flower - 1) * .13, .82 + (flower % 2) * .08, 5.95 + (flower % 2) * .12);
      parent.add(blossom);
    }
  }
}

function createPointedIvyLeafGeometry(): THREE.BufferGeometry {
  const rows = 10;
  const columns = 4;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const along = row / rows;
    const width = Math.sin(along * Math.PI) * .13;
    for (let column = 0; column <= columns; column += 1) {
      const across = column / columns * 2 - 1;
      const ridge = (1 - across * across) * Math.sin(along * Math.PI) * .028;
      positions.push(across * width, along * .34, ridge);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const b = a + 1;
      const c = a + columns + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addEntranceRoofIvy(parent: THREE.Group, flowerGeometry: THREE.BufferGeometry): void {
  const leafGeometry = createPointedIvyLeafGeometry();
  const leaves = new THREE.InstancedMesh(
    leafGeometry,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .94, side: THREE.DoubleSide }),
    78
  );
  leaves.name = 'entry-roof-trailing-ivy-leaves';
  const blossoms = new THREE.InstancedMesh(
    flowerGeometry,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .86 }),
    90
  );
  blossoms.name = 'entry-roof-trailing-ivy-blossoms';
  const flowerCenters = new THREE.InstancedMesh(
    new THREE.SphereGeometry(.034, 8, 6),
    new THREE.MeshStandardMaterial({ color: '#d9ae60', roughness: .78 }),
    18
  );
  flowerCenters.name = 'entry-roof-ivy-flower-centers';
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const leafScale = new THREE.Vector3(.64, 1.15, .42);
  let index = 0;

  for (let leaf = 0; leaf < 60; leaf += 1) {
    const along = leaf / 59;
    const x = -2.45 + along * 2.05 + Math.sin(leaf * 2.7) * .08;
    const y = 3.3 + (x + 2.55) * .59 + Math.cos(leaf * 1.9) * .08;
    const z = 5.255 + (leaf % 3) * .024;
    const roll = (leaf % 2 ? 1 : -1) * (.45 + (leaf % 4) * .12);
    matrix.compose(
      new THREE.Vector3(x, y, z),
      rotation.setFromEuler(new THREE.Euler((leaf % 3 - 1) * .32, (leaf % 5) * .24, roll)),
      leafScale.clone().multiplyScalar(.82 + (leaf % 4) * .12)
    );
    leaves.setMatrixAt(index, matrix);
    leaves.setColorAt(index++, new THREE.Color(['#4f7454', '#6f8d60', '#88a06e', '#9aab78'][leaf % 4]));
  }

  for (let leaf = 0; leaf < 18; leaf += 1) {
    const t = leaf / 17;
    const y = 3.27 - t * 1.08;
    const x = -2.31 + Math.sin(t * Math.PI * 1.4) * .12;
    matrix.compose(
      new THREE.Vector3(x + (leaf % 2 ? .09 : -.08), y, 5.265),
      rotation.setFromEuler(new THREE.Euler(.18, leaf * .53, leaf % 2 ? .62 : -.58)),
      leafScale.clone().multiplyScalar(.78 + (leaf % 3) * .14)
    );
    leaves.setMatrixAt(index, matrix);
    leaves.setColorAt(index++, new THREE.Color(leaf % 2 ? '#64865d' : '#829b6b'));
  }
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;

  let petalIndex = 0;
  for (let flower = 0; flower < 18; flower += 1) {
    const along = flower / 17;
    const x = -2.38 + along * 1.88;
    const y = 3.35 + (x + 2.55) * .59 + Math.sin(flower * 3.3) * .09;
    const petalColor = new THREE.Color(['#d98798', '#e7b474', '#f3dfbb', '#af7896'][flower % 4]);
    for (let petal = 0; petal < 5; petal += 1) {
      const angle = petal * Math.PI * 2 / 5;
      matrix.compose(
        new THREE.Vector3(x + Math.cos(angle) * .052, y + Math.sin(angle) * .052, 5.292 + petal * .001),
        rotation.setFromEuler(new THREE.Euler(Math.sin(angle) * .22, flower * .7 + angle, Math.cos(angle) * .18)),
        new THREE.Vector3(.7, .56, .64)
      );
      blossoms.setMatrixAt(petalIndex, matrix);
      blossoms.setColorAt(petalIndex++, petalColor);
    }
    matrix.compose(new THREE.Vector3(x, y, 5.3), rotation.setFromEuler(new THREE.Euler(0, flower * .7, 0)), new THREE.Vector3(.8, .8, .8));
    flowerCenters.setMatrixAt(flower, matrix);
  }
  blossoms.instanceMatrix.needsUpdate = true;
  if (blossoms.instanceColor) blossoms.instanceColor.needsUpdate = true;
  flowerCenters.instanceMatrix.needsUpdate = true;
  parent.add(leaves, blossoms, flowerCenters);
}

function collectObjects(group: THREE.Group, roomId: HouseRoomId, objects: Map<string, THREE.Object3D>, interactions: Map<string, THREE.Object3D>): void {
  group.traverse((object) => {
    if (object === group) return;
    object.userData['roomId'] ??= roomId;
    objects.set(`${roomId}:${object.name || object.uuid}`, object);
  });
  group.traverse((object) => {
    const id = object.userData['hotspotId'];
    if (typeof id !== 'string') return;
    const parentId = object.parent?.userData['hotspotId'];
    if (parentId === id) return;
    interactions.set(id, object);
    object.userData['roomId'] = roomId;
  });
}

function uniqueSorted(values: readonly number[]): number[] {
  return [...new Set(values.map((value) => Math.round(value * 1000) / 1000))].sort((left, right) => left - right);
}

function applyShadowFlags(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData['shadowLayer']) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const opaque = materials.every((material) => !material.transparent);
    object.castShadow = opaque && !object.name.startsWith('floorboard-seam-');
    object.receiveShadow = opaque;
  });
}

function disposeTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    const list = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of list) {
      materials.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) if (!isSharedHouseTexture(texture)) texture.dispose();
}
