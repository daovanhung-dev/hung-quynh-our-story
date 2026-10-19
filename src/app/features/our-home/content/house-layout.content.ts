import type { HouseRoomId } from '../models/our-home.model';

export type HouseVector3 = readonly [number, number, number];

export interface HouseZoneDefinition {
  readonly id: HouseRoomId;
  readonly center: HouseVector3;
  readonly size: readonly [number, number];
  readonly kind: 'room' | 'balcony' | 'porch';
  readonly indoor: boolean;
}

export interface HousePortalDefinition {
  readonly id: string;
  readonly from: HouseRoomId;
  readonly to: HouseRoomId;
  readonly wallId: string;
  readonly axis: 'x-wall' | 'z-wall';
  readonly plane: number;
  readonly wallRange: readonly [number, number];
  readonly center: number;
  readonly width: number;
  readonly height: number;
  readonly style: 'front-door' | 'wood-door' | 'arch' | 'sliding-glass';
  readonly traversable: true;
}

export interface HouseWindowOpening {
  readonly id: string;
  readonly roomId: HouseRoomId;
  readonly wallId: string;
  readonly axis: 'x-wall' | 'z-wall';
  readonly plane: number;
  readonly center: number;
  readonly width: number;
  readonly bottom: number;
  readonly top: number;
}

export const HOUSE_CELL_WIDTH = 6.4;
export const HOUSE_CELL_DEPTH = 5;
export const HOUSE_WALL_HEIGHT = 4.0;
export const HOUSE_WALL_THICKNESS = 0.18;

/** Coordinates use +Z for the front entrance and +Y for height. */
export const HOUSE_ZONES: readonly HouseZoneDefinition[] = [
  { id: 'entrance', center: [0, 0, 6.25], size: [4.8, 2.5], kind: 'porch', indoor: false },
  { id: 'study', center: [-6.4, 0, 2.5], size: [6.4, 5], kind: 'room', indoor: true },
  { id: 'living', center: [0, 0, 2.5], size: [6.4, 5], kind: 'room', indoor: true },
  { id: 'kitchen', center: [6.4, 0, 2.5], size: [6.4, 5], kind: 'room', indoor: true },
  { id: 'bedroom', center: [-6.4, 0, -2.5], size: [6.4, 5], kind: 'room', indoor: true },
  { id: 'balcony', center: [0, 0, -2.5], size: [6.4, 5], kind: 'balcony', indoor: false }
];

/** Each divider is owned once. Door openings are cut from these exact wall spans. */
export const HOUSE_PORTALS: readonly HousePortalDefinition[] = [
  { id: 'entrance-living', from: 'entrance', to: 'living', wallId: 'wall-entrance-front', axis: 'z-wall', plane: 5, wallRange: [-3.2, 3.2], center: 0, width: 1.3, height: 2.55, style: 'front-door', traversable: true },
  { id: 'study-living', from: 'study', to: 'living', wallId: 'wall-study-living', axis: 'x-wall', plane: -3.2, wallRange: [0, 5], center: 2.5, width: 1.35, height: 2.45, style: 'wood-door', traversable: true },
  { id: 'living-kitchen', from: 'living', to: 'kitchen', wallId: 'wall-living-kitchen', axis: 'x-wall', plane: 3.2, wallRange: [0, 5], center: 3.05, width: 1.65, height: 2.55, style: 'arch', traversable: true },
  { id: 'study-bedroom', from: 'study', to: 'bedroom', wallId: 'wall-study-bedroom', axis: 'z-wall', plane: 0, wallRange: [-9.6, -3.2], center: -4.45, width: 1.3, height: 2.45, style: 'wood-door', traversable: true },
  { id: 'bedroom-balcony', from: 'bedroom', to: 'balcony', wallId: 'wall-bedroom-balcony', axis: 'x-wall', plane: -3.2, wallRange: [-5, 0], center: -2.5, width: 1.55, height: 2.45, style: 'sliding-glass', traversable: true },
  { id: 'living-balcony', from: 'living', to: 'balcony', wallId: 'wall-living-balcony', axis: 'z-wall', plane: 0, wallRange: [-3.2, 3.2], center: 1.65, width: 1.8, height: 2.45, style: 'sliding-glass', traversable: true }
];

export function shouldShowPortalInHouseView(
  mode: 'focus' | 'reference' | 'overview' | 'exterior',
  focusedRoom: HouseRoomId,
  portal: HousePortalDefinition
): boolean {
  if (mode === 'exterior') return true;
  if (mode === 'overview') return portal.id !== 'entrance-living';
  if (mode === 'reference') {
    if (focusedRoom === 'entrance') return portal.id === 'entrance-living';
    return portal.from === focusedRoom || portal.to === focusedRoom;
  }
  return portal.from === focusedRoom || portal.to === focusedRoom;
}

export const HOUSE_WINDOW_OPENINGS: readonly HouseWindowOpening[] = [
  { id: 'entrance-left-window', roomId: 'entrance', wallId: 'wall-entrance-front', axis: 'z-wall', plane: 5, center: -2.05, width: 1.08, bottom: 1.3, top: 2.55 },
  { id: 'entrance-right-window', roomId: 'entrance', wallId: 'wall-entrance-front', axis: 'z-wall', plane: 5, center: 2.15, width: 1.08, bottom: 1.3, top: 2.55 },
  { id: 'living-window', roomId: 'living', wallId: 'wall-living-balcony', axis: 'z-wall', plane: 0, center: -1.6, width: 1.5, bottom: 1.62, top: 2.94 },
  { id: 'study-window', roomId: 'study', wallId: 'wall-study-bedroom', axis: 'z-wall', plane: 0, center: -8.32, width: 1.58, bottom: 1.64, top: 2.96 },
  { id: 'kitchen-window', roomId: 'kitchen', wallId: 'wall-kitchen-rear', axis: 'z-wall', plane: 0, center: 4.8, width: 1.5, bottom: 1.64, top: 2.92 },
  { id: 'bedroom-window', roomId: 'bedroom', wallId: 'wall-bedroom-rear', axis: 'z-wall', plane: -5, center: -8.43, width: 1.36, bottom: 1.615, top: 3.065 }
];

export interface HouseWallDefinition {
  readonly id: string;
  readonly axis: 'x-wall' | 'z-wall';
  readonly plane: number;
  readonly range: readonly [number, number];
  readonly exterior: boolean;
  readonly ownerRoom?: HouseRoomId;
}

/** Canonical wall inventory. No adjacent zone emits a duplicate shared wall. */
export const HOUSE_WALLS: readonly HouseWallDefinition[] = [
  { id: 'wall-entrance-front', axis: 'z-wall', plane: 5, range: [-3.2, 3.2], exterior: true, ownerRoom: 'living' },
  { id: 'wall-study-front', axis: 'z-wall', plane: 5, range: [-9.6, -3.2], exterior: true, ownerRoom: 'study' },
  { id: 'wall-kitchen-front', axis: 'z-wall', plane: 5, range: [3.2, 9.6], exterior: true, ownerRoom: 'kitchen' },
  { id: 'wall-study-living', axis: 'x-wall', plane: -3.2, range: [0, 5], exterior: false, ownerRoom: 'living' },
  { id: 'wall-living-kitchen', axis: 'x-wall', plane: 3.2, range: [0, 5], exterior: false, ownerRoom: 'kitchen' },
  { id: 'wall-study-bedroom', axis: 'z-wall', plane: 0, range: [-9.6, -3.2], exterior: false, ownerRoom: 'study' },
  { id: 'wall-living-balcony', axis: 'z-wall', plane: 0, range: [-3.2, 3.2], exterior: false, ownerRoom: 'living' },
  { id: 'wall-bedroom-balcony', axis: 'x-wall', plane: -3.2, range: [-5, 0], exterior: false, ownerRoom: 'bedroom' },
  { id: 'wall-study-west', axis: 'x-wall', plane: -9.6, range: [0, 5], exterior: true, ownerRoom: 'study' },
  { id: 'wall-bedroom-west', axis: 'x-wall', plane: -9.6, range: [-5, 0], exterior: true, ownerRoom: 'bedroom' },
  { id: 'wall-kitchen-east', axis: 'x-wall', plane: 9.6, range: [0, 5], exterior: true, ownerRoom: 'kitchen' },
  { id: 'wall-kitchen-rear', axis: 'z-wall', plane: 0, range: [3.2, 9.6], exterior: true, ownerRoom: 'kitchen' },
  { id: 'wall-bedroom-rear', axis: 'z-wall', plane: -5, range: [-9.6, -3.2], exterior: true, ownerRoom: 'bedroom' }
];

export function getHousePath(start: HouseRoomId, goal: HouseRoomId): readonly HouseRoomId[] | null {
  if (start === goal) return [start];
  const queue: HouseRoomId[] = [start];
  const previous = new Map<HouseRoomId, HouseRoomId | null>([[start, null]]);
  while (queue.length) {
    const current = queue.shift()!;
    for (const portal of HOUSE_PORTALS) {
      const next = portal.from === current ? portal.to : portal.to === current ? portal.from : null;
      if (!next || previous.has(next)) continue;
      previous.set(next, current);
      if (next === goal) {
        const path: HouseRoomId[] = [goal];
        let cursor: HouseRoomId | null = current;
        while (cursor) {
          path.unshift(cursor);
          cursor = previous.get(cursor) ?? null;
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}
