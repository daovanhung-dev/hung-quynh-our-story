import type * as THREE from 'three';

export declare function findCourierBone(
  model: THREE.Object3D,
  sourceName: string
): THREE.Object3D | undefined;

export declare function normalizeCourierAnimationRootMotion(
  clip: THREE.AnimationClip,
  hips: THREE.Object3D,
  preserveVerticalMotion?: boolean
): boolean;

export declare function measureCourierRootTravel(
  clip: THREE.AnimationClip,
  hips: THREE.Object3D
): { distance: number; duration: number };

export declare function createCourierWalkClip(
  runClip: THREE.AnimationClip,
  model: THREE.Object3D,
  legSwingWeight?: number
): THREE.AnimationClip;
