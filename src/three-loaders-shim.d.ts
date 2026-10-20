declare module 'three/addons/loaders/GLTFLoader.js' {
  import type { AnimationClip, Group } from 'three';
  import type { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

  export interface GLTF {
    scene: Group;
    animations: AnimationClip[];
  }

  export class GLTFLoader {
    setMeshoptDecoder(decoder: unknown): this;
    setDRACOLoader(loader: DRACOLoader): this;
    load(
      url: string,
      onLoad: (gltf: GLTF) => void,
      onProgress?: (event: ProgressEvent<EventTarget>) => void,
      onError?: (event: unknown) => void
    ): void;
    loadAsync(url: string): Promise<GLTF>;
  }
}

declare module 'three/addons/libs/meshopt_decoder.module.js' {
  export const MeshoptDecoder: unknown;
}

declare module 'three/addons/loaders/DRACOLoader.js' {
  export class DRACOLoader {
    setDecoderPath(path: string): this;
    setWorkerLimit(limit: number): this;
    dispose(): void;
  }
}

declare module 'three/addons/utils/SkeletonUtils.js' {
  import type { Object3D } from 'three';

  export function clone(source: Object3D): Object3D;
}
