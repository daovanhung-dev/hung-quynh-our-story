declare module 'three' {
  export class Color {
    constructor(color?: string | number);
    set(color: string | number): this;
    setHex(color: number): this;
    multiplyScalar(scalar: number): this;
  }

  export class Vector2 {
    constructor(x?: number, y?: number);
    x: number;
    y: number;
    set(x: number, y: number): this;
  }

  export class Vector3 {
    constructor(x?: number, y?: number, z?: number);
    x: number;
    y: number;
    z: number;
    set(x: number, y: number, z: number): this;
    setFromMatrixPosition(matrix: Matrix4): this;
    copy(vector: Vector3): this;
    clone(): Vector3;
    add(vector: Vector3): this;
    addScaledVector(vector: Vector3, scalar: number): this;
    sub(vector: Vector3): this;
    multiplyScalar(scalar: number): this;
    applyQuaternion(quaternion: Quaternion): this;
    transformDirection(matrix: Matrix4): this;
    normalize(): this;
    dot(vector: Vector3): number;
    cross(vector: Vector3): this;
    projectOnPlane(normal: Vector3): this;
    length(): number;
    distanceTo(vector: Vector3): number;
    lerp(vector: Vector3, alpha: number): this;
    lerpVectors(start: Vector3, end: Vector3, alpha: number): this;
    lengthSq(): number;
    project(camera: Camera): this;
  }

  export class Quaternion {
    setFromAxisAngle(axis: Vector3, angle: number): this;
    setFromEuler(euler: Euler): this;
    setFromUnitVectors(from: Vector3, to: Vector3): this;
    premultiply(quaternion: Quaternion): this;
    multiply(quaternion: Quaternion): this;
    invert(): this;
    copy(quaternion: Quaternion): this;
  }
  export class Euler {
    constructor(x?: number, y?: number, z?: number, order?: string);
  }
  export class Matrix4 {
    makeTranslation(x: number, y: number, z: number): this;
    compose(position: Vector3, quaternion: Quaternion, scale: Vector3): this;
    clone(): this;
    copy(matrix: Matrix4): this;
    invert(): this;
    multiply(matrix: Matrix4): this;
  }

  export class Box3 {
    min: Vector3;
    max: Vector3;
    setFromObject(object: Object3D): this;
    getCenter(target: Vector3): Vector3;
    getSize(target: Vector3): Vector3;
  }

  export class Fog {
    constructor(color: string | number, near: number, far: number);
    color: Color;
    near: number;
    far: number;
  }

  export class Object3D {
    name: string;
    position: Vector3;
    rotation: { x: number; y: number; z: number; set(x: number, y: number, z: number, order?: string): void };
    scale: { x: number; y: number; z: number; set(x: number, y: number, z: number): void; setScalar(value: number): void };
    visible: boolean;
    castShadow: boolean;
    receiveShadow: boolean;
    children: Object3D[];
    parent: Object3D | null;
    uuid: string;
    userData: Record<string, unknown>;
    matrixWorld: Matrix4;
    matrix: Matrix4;
    quaternion: Quaternion;
    add(...objects: Object3D[]): this;
    remove(...objects: Object3D[]): this;
    getWorldPosition(target: Vector3): Vector3;
    getWorldDirection(target: Vector3): Vector3;
    getWorldQuaternion(target: Quaternion): Quaternion;
    localToWorld(target: Vector3): Vector3;
    worldToLocal(target: Vector3): Vector3;
    getObjectByName(name: string): Object3D | undefined;
    updateMatrixWorld(force?: boolean): void;
    updateMatrix(): void;
    lookAt(x: number | Vector3, y?: number, z?: number): void;
    addEventListener(type: string, listener: () => void): void;
    traverse(callback: (object: Object3D) => void): void;
    clear(): void;
    removeFromParent(): this;
  }

  export class Group extends Object3D {}

  export class Scene extends Object3D {
    background: Color | null;
    environment: Texture | null;
    environmentIntensity: number;
    fog?: Fog | FogExp2;
    clear(): void;
  }

  export class Camera extends Object3D {
    up: Vector3;
  }

  export class PerspectiveCamera extends Camera {
    constructor(fov: number, aspect: number, near: number, far: number);
    fov: number;
    aspect: number;
    far: number;
    updateProjectionMatrix(): void;
    lookAt(x: number, y: number, z: number): void;
  }

  export class OrthographicCamera extends Camera {
    constructor(left: number, right: number, top: number, bottom: number, near: number, far: number);
    left: number;
    right: number;
    top: number;
    bottom: number;
    near: number;
    far: number;
    zoom: number;
    updateProjectionMatrix(): void;
  }

  export class BufferGeometry {
    attributes: Record<string, BufferAttribute>;
    index: BufferAttribute | null;
    clone(): this;
    applyMatrix4(matrix: Matrix4): this;
    rotateX(angle: number): this;
    setFromPoints(points: Vector3[]): this;
    setAttribute(name: string, attribute: BufferAttribute): this;
    setIndex(index: number[]): this;
    computeVertexNormals(): this;
    computeBoundingSphere(): void;
    dispose(): void;
  }

  export class BufferAttribute {
    constructor(array: ArrayLike<number>, itemSize: number);
    array: ArrayLike<number> & { constructor: { name: string } };
    itemSize: number;
    normalized: boolean;
  }

  export class Float32BufferAttribute extends BufferAttribute {
    constructor(array: ArrayLike<number>, itemSize: number);
  }

  export class PlaneGeometry extends BufferGeometry {
    constructor(width: number, height: number);
  }

  export class CircleGeometry extends BufferGeometry {
    constructor(radius?: number, segments?: number, thetaStart?: number, thetaLength?: number);
  }

  export class RingGeometry extends BufferGeometry {
    constructor(innerRadius?: number, outerRadius?: number, thetaSegments?: number, phiSegments?: number, thetaStart?: number, thetaLength?: number);
  }

  export class ExtrudeGeometry extends BufferGeometry {
    constructor(shape: Shape, options?: Record<string, unknown>);
  }

  export class BoxGeometry extends BufferGeometry {
    constructor(width: number, height: number, depth: number);
  }

  export class SphereGeometry extends BufferGeometry {
    constructor(radius: number, widthSegments?: number, heightSegments?: number, phiStart?: number, phiLength?: number, thetaStart?: number, thetaLength?: number);
  }

  export class CylinderGeometry extends BufferGeometry {
    constructor(radiusTop: number, radiusBottom: number, height: number, radialSegments?: number);
  }

  export class LatheGeometry extends BufferGeometry {
    constructor(points: Vector2[], segments?: number, phiStart?: number, phiLength?: number);
  }

  export class CatmullRomCurve3 {
    constructor(points?: Vector3[], closed?: boolean, curveType?: string, tension?: number);
    getPoint(t: number): Vector3;
  }

  export class TubeGeometry extends BufferGeometry {
    constructor(path: CatmullRomCurve3, tubularSegments?: number, radius?: number, radialSegments?: number, closed?: boolean);
  }

  export class ConeGeometry extends BufferGeometry {
    constructor(radius: number, height: number, radialSegments?: number, heightSegments?: number, openEnded?: boolean);
  }

  export class IcosahedronGeometry extends BufferGeometry {
    constructor(radius?: number, detail?: number);
  }

  export class TorusGeometry extends BufferGeometry {
    constructor(radius?: number, tube?: number, radialSegments?: number, tubularSegments?: number, arc?: number);
  }

  export class Shape {
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    quadraticCurveTo(aX: number, aY: number, x: number, y: number): void;
    bezierCurveTo(aX: number, aY: number, bX: number, bY: number, x: number, y: number): void;
    closePath(): void;
    getPoints(divisions?: number): Vector2[];
  }

  export class ShapeGeometry extends BufferGeometry {
    constructor(shape: Shape);
  }

  export class Texture {
    colorSpace: string;
    anisotropy: number;
    flipY: boolean;
    needsUpdate: boolean;
    mapping: number;
    generateMipmaps: boolean;
    minFilter: number;
    wrapS: number;
    wrapT: number;
    repeat: Vector2;
    offset: Vector2;
    dispose(): void;
  }

  export class CanvasTexture extends Texture {
    constructor(canvas: HTMLCanvasElement);
  }

  export class Material {
    name: string;
    map: Texture | null;
    side: number;
    transparent: boolean;
    opacity: number;
    clone(): Material;
    dispose(): void;
  }

  export class MeshStandardMaterial extends Material {
    constructor(parameters?: Record<string, unknown>);
    color: Color;
    emissive: Color;
    emissiveIntensity: number;
    bumpMap: Texture | null;
    bumpScale: number;
    needsUpdate: boolean;
    clone(): MeshStandardMaterial;
  }

  export class MeshPhysicalMaterial extends MeshStandardMaterial {}

  export class MeshBasicMaterial extends Material {
    constructor(parameters?: Record<string, unknown>);
    needsUpdate: boolean;
  }

  export class FogExp2 {
    constructor(color: string | number, density: number);
    color: Color;
    density: number;
  }

  export class PointsMaterial extends Material {
    constructor(parameters?: Record<string, unknown>);
  }

  export class EdgesGeometry extends BufferGeometry {
    constructor(geometry: BufferGeometry);
  }

  export class LineBasicMaterial extends Material {
    constructor(parameters?: Record<string, unknown>);
  }

  export class AnimationClip {
    name: string;
  }

  export class AnimationAction {
    enabled: boolean;
    paused: boolean;
    timeScale: number;
    clampWhenFinished: boolean;
    reset(): this;
    play(): this;
    stop(): this;
    fadeIn(duration: number): this;
    fadeOut(duration: number): this;
    crossFadeFrom(fadeOutAction: AnimationAction, duration: number, warp?: boolean): this;
    setLoop(mode: number, repetitions: number): this;
  }

  export class AnimationMixer {
    constructor(root: Object3D);
    clipAction(clip: AnimationClip): AnimationAction;
    update(delta: number): void;
    stopAllAction(): this;
  }

  export class Mesh extends Object3D {
    constructor(geometry: BufferGeometry, material: Material | Material[]);
    geometry: BufferGeometry;
    material: Material | Material[];
  }

  export class LOD extends Object3D {
    addLevel(object: Object3D, distance?: number, hysteresis?: number): this;
    update(camera: Camera): void;
  }

  export class InstancedMesh extends Mesh {
    constructor(geometry: BufferGeometry, material: Material, count: number);
    count: number;
    instanceMatrix: { needsUpdate: boolean };
    instanceColor: { needsUpdate: boolean } | null;
    setMatrixAt(index: number, matrix: Matrix4): void;
    setColorAt(index: number, color: Color): void;
    computeBoundingSphere(): void;
  }

  export class Line extends Object3D {
    constructor(geometry: BufferGeometry, material: Material);
    geometry: BufferGeometry;
    material: Material;
  }

  export class LineSegments extends Line {}

  export class Points extends Object3D {
    constructor(geometry: BufferGeometry, material: Material);
    geometry: BufferGeometry;
    material: Material;
  }

  export class HemisphereLight extends Object3D {
    constructor(skyColor: string | number, groundColor: string | number, intensity: number);
    color: Color;
    groundColor: Color;
    intensity: number;
  }

  export class DirectionalLight extends Object3D {
    constructor(color?: string | number, intensity?: number);
    color: Color;
    intensity: number;
    shadow: {
      mapSize: Vector2;
      bias: number;
      normalBias: number;
      radius: number;
      blurSamples: number;
      camera: { left: number; right: number; top: number; bottom: number; near: number; far: number; updateProjectionMatrix(): void };
    };
  }

  export class PointLight extends Object3D {
    constructor(color: string | number, intensity: number, distance: number, decay: number);
    intensity: number;
    distance: number;
  }

  export class SpotLight extends Object3D {
    constructor(color: string | number, intensity: number, distance: number, angle: number, penumbra: number, decay: number);
    target: Object3D;
  }

  export class TextureLoader {
    load(
      url: string,
      onLoad: (texture: Texture) => void,
      onProgress?: (event: ProgressEvent<EventTarget>) => void,
      onError?: (event: unknown) => void
    ): Texture;
  }

  export interface Intersection {
    object: Object3D;
    point: Vector3;
  }

  export class Raycaster {
    ray: { origin: Vector3; direction: Vector3 };
    set(origin: Vector3, direction: Vector3): void;
    setFromCamera(coords: Vector2, camera: Camera): void;
    intersectObjects(objects: Object3D[], recursive?: boolean): Intersection[];
  }

  export class WebGLRenderer {
    constructor(parameters?: { canvas?: HTMLCanvasElement; alpha?: boolean; antialias?: boolean; powerPreference?: string });
    domElement: HTMLCanvasElement;
    outputColorSpace: string;
    toneMapping: number;
    toneMappingExposure: number;
    shadowMap: { enabled: boolean; autoUpdate: boolean; type: number; needsUpdate: boolean };
    xr: {
      enabled: boolean;
      isPresenting: boolean;
      getController(index: number): Group;
      getSession(): { inputSources: Array<{ gamepad?: { axes: number[] } }> } | null;
    };
    setPixelRatio(value: number): void;
    setSize(width: number, height: number, updateStyle?: boolean): void;
    setClearColor(color: string | number, alpha?: number): void;
    setAnimationLoop(callback: ((time: number) => void) | null): void;
    render(scene: Scene, camera: Camera): void;
    dispose(): void;
    forceContextLoss(): void;
  }

  export const MathUtils: {
    clamp(value: number, min: number, max: number): number;
    lerp(start: number, end: number, alpha: number): number;
    smoothstep(value: number, min: number, max: number): number;
    damp(current: number, target: number, smoothing: number, delta: number): number;
  };

  export const SRGBColorSpace: string;
  export const ACESFilmicToneMapping: number;
  export const PCFSoftShadowMap: number;
  export const AdditiveBlending: number;
  export const VSMShadowMap: number;
  export const DoubleSide: number;
  export const BackSide: number;
  export const RepeatWrapping: number;
  export const MirroredRepeatWrapping: number;
  export const LoopOnce: number;
  export const LoopRepeat: number;
  export const EquirectangularReflectionMapping: number;
  export const LinearMipmapLinearFilter: number;
}

declare module 'three/addons/controls/PointerLockControls.js' {
  import type { Camera } from 'three';

  export class PointerLockControls {
    constructor(camera: Camera, domElement: HTMLElement);
    isLocked: boolean;
    lock(): void;
    disconnect(): void;
  }
}

declare module 'three/addons/controls/OrbitControls.js' {
  import type { Camera, Vector3 } from 'three';

  export class OrbitControls {
    constructor(object: Camera, domElement: HTMLElement);
    target: Vector3;
    enableDamping: boolean;
    dampingFactor: number;
    enablePan: boolean;
    screenSpacePanning: boolean;
    enableZoom: boolean;
    minDistance: number;
    maxDistance: number;
    minZoom: number;
    maxZoom: number;
    minPolarAngle: number;
    maxPolarAngle: number;
    minAzimuthAngle: number;
    maxAzimuthAngle: number;
    addEventListener(type: 'change', listener: () => void): void;
    removeEventListener(type: 'change', listener: () => void): void;
    update(): boolean;
    getAzimuthalAngle(): number;
    saveState(): void;
    reset(): void;
    dispose(): void;
  }
}

declare module 'three/addons/geometries/RoundedBoxGeometry.js' {
  import type { BufferGeometry } from 'three';

  export class RoundedBoxGeometry extends BufferGeometry {
    constructor(width?: number, height?: number, depth?: number, segments?: number, radius?: number);
  }
}

declare module 'three/addons/utils/BufferGeometryUtils.js' {
  import type { BufferGeometry } from 'three';

  export function mergeGeometries(geometries: BufferGeometry[], useGroups?: boolean): BufferGeometry | null;
}

declare module 'three/addons/webxr/VRButton.js' {
  import type { WebGLRenderer } from 'three';

  export const VRButton: {
    createButton(renderer: WebGLRenderer): HTMLElement;
  };
}
