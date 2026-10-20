import {
  Raycaster,
  Vector2,
  Vector3,
  type Camera,
  type Object3D
} from 'three';

export const GARDEN_HOTSPOT_IDS = [
  'rose-red',
  'rose-pink',
  'bench',
  'letter-box',
  'lantern',
  'bridge-water',
  'butterfly'
] as const;

export type GardenHotspotId = typeof GARDEN_HOTSPOT_IDS[number];

export interface GardenHotspotSelection {
  readonly id: GardenHotspotId;
  readonly point: readonly [number, number, number];
}

export class GardenInteractionPicker {
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly targets: Object3D[] = [];
  private readonly registered = new Set<Object3D>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
    private readonly onSelect: (selection: GardenHotspotSelection) => void
  ) {
    canvas.addEventListener('pointerup', this.onPointerUp);
  }

  register(object: Object3D, id: GardenHotspotId): void {
    object.userData['interactionId'] = id;
    if (this.registered.has(object)) return;
    this.registered.add(object);
    this.targets.push(object);
  }

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.button !== 0 || event.pointerType === 'touch' && event.isPrimary === false) return;
    const bounds = this.canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    this.pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.targets, true)[0];
    if (!hit) return;

    let object: Object3D | null = hit.object;
    while (object && !object.userData['interactionId']) object = object.parent;
    const id = object?.userData['interactionId'] as GardenHotspotId | undefined;
    if (!id) return;

    const point = hit.point ?? new Vector3();
    this.onSelect({ id, point: [point.x, point.y, point.z] });
  };

  dispose(): void {
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.targets.length = 0;
    this.registered.clear();
  }
}
