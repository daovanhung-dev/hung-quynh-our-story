import { DOCUMENT } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  effect,
  inject,
  input,
  output
} from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  TIME_POST_OFFICE_GALAXY_TEXTURE,
  TIME_POST_OFFICE_MODEL_ROOT,
  TIME_POST_OFFICE_WARP_DURATION_MS,
  type TimePostOfficeExperiencePhase
} from './time-post-office.content';
import {
  createCourierWalkClip,
  findCourierBone,
  measureCourierRootTravel,
  normalizeCourierAnimationRootMotion
} from './courier-animation-root-motion.mjs';
import {
  COURIER_FIXED_STEP_SECONDS,
  COURIER_MAX_CATCH_UP_STEPS,
  COURIER_MAX_FRAME_DELTA_SECONDS,
  COURIER_STOP_SPEED,
  createCourierMotionState,
  getCourierJumpFlightDuration,
  getCourierGroundHeight,
  selectCourierLocomotionState,
  stepCourierJump,
  stepCourierMotion,
  type CourierLocomotionState,
  type CourierMotionState
} from './courier-motion.mjs';

type CourierDirection = 'forward' | 'backward' | 'left' | 'right';

const WARP_OPENING_SECONDS = 1.2;
const WARP_BLACKOUT_SECONDS = 1.2;
const WARP_TUNNEL_SECONDS = TIME_POST_OFFICE_WARP_DURATION_MS / 1000 - WARP_OPENING_SECONDS;
const WARP_SEAL_CENTER_Y = .388;
const WARP_SEAL_CENTER_Z = .03;
const DESK_SURFACE_Y = -.22;
const READING_PROP_MODELS = [
  { file: 'desk-lamp.glb', width: 1.75, x: -6.25, z: -1.45, rotationY: -.46 },
  { file: 'antique-book-stack.glb', width: 1.85, x: 6.2, z: -2.15, rotationY: .31 },
  { file: 'correspondence-set.glb', width: 2.05, x: 6.1, z: 1.25, rotationY: -.12 },
  { file: 'typewriter.glb', width: 2.25, x: -6.2, z: 1.55, rotationY: .08 }
] as const;
const COURIER_ANIMATION_CLIPS = ['idle', 'run', 'jump'] as const;
const COURIER_HEIGHT = 1.22;
const COURIER_START = new THREE.Vector3(0, DESK_SURFACE_Y, 4.35);
const MAILBOX_POSITION = new THREE.Vector3(0, DESK_SURFACE_Y, -4.45);
const MAILBOX_APPROACH_POINT = new THREE.Vector3(0, DESK_SURFACE_Y, -3.35);
const MAILBOX_NEAR_DISTANCE = 1.2;
const ZOOM_CAMERA_START = new THREE.Vector3(0, 8.8, 24);
const ZOOM_CAMERA_END = new THREE.Vector3(0, 8.2, 15.6);
const ZOOM_TARGET_START = new THREE.Vector3(0, .08, 0);
const ZOOM_TARGET_END = new THREE.Vector3(0, -.02, -.15);

@Component({
  selector: 'app-time-post-office-scene',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #host class="mind-scene" [attr.data-phase]="phase()">
      <canvas #canvas class="mind-scene__canvas" tabindex="0"
        aria-label="Không gian 3D. Sau lời dẫn, cuộn xuống hoặc kéo lên để tiến gần bức thư. Sau đó dùng WASD và phím mũi tên để di chuyển, Space để nhảy, E để nhận thư."></canvas>
      @if (phase() === 'approach') {
        <div class="courier-touch-controls" role="group" aria-label="Điều khiển người đưa thư">
          <div class="courier-touch-pad">
            <button class="courier-direction courier-direction--up" type="button" aria-label="Đi về phía trước"
              (pointerdown)="pressMove('forward', $event)" (pointerup)="releaseMove($event)" (pointercancel)="releaseMove($event)">↑</button>
            <button class="courier-direction courier-direction--left" type="button" aria-label="Đi sang trái"
              (pointerdown)="pressMove('left', $event)" (pointerup)="releaseMove($event)" (pointercancel)="releaseMove($event)">←</button>
            <button class="courier-direction courier-direction--down" type="button" aria-label="Đi lùi"
              (pointerdown)="pressMove('backward', $event)" (pointerup)="releaseMove($event)" (pointercancel)="releaseMove($event)">↓</button>
            <button class="courier-direction courier-direction--right" type="button" aria-label="Đi sang phải"
              (pointerdown)="pressMove('right', $event)" (pointerup)="releaseMove($event)" (pointercancel)="releaseMove($event)">→</button>
          </div>
          <div class="courier-touch-actions">
            <button type="button" (click)="jumpCourier()">Nhảy</button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host,.mind-scene{position:absolute;inset:0;display:block;overflow:hidden;background:#05050a;touch-action:none}
    .mind-scene__canvas{display:block;width:100%;height:100%;outline:0;touch-action:none}
    .mind-scene:focus-within .mind-scene__canvas{outline:2px solid rgba(226,191,126,.78);outline-offset:-4px}
    .courier-touch-controls{position:absolute;z-index:2;right:max(.75rem,env(safe-area-inset-right));bottom:max(.8rem,env(safe-area-inset-bottom));left:max(.75rem,env(safe-area-inset-left));display:none;align-items:end;justify-content:space-between;gap:.75rem;pointer-events:none}
    .courier-touch-pad{display:grid;grid-template:repeat(2,48px)/repeat(3,48px);gap:.28rem}
    .courier-direction,.courier-touch-actions button{display:grid;min-width:44px;min-height:44px;place-items:center;border:1px solid rgba(239,207,153,.48);border-radius:50%;background:rgba(10,8,12,.72);box-shadow:0 5px 20px rgba(0,0,0,.28);color:#fff2d8;font:600 1.1rem/1 system-ui,sans-serif;touch-action:none;pointer-events:auto;user-select:none;-webkit-user-select:none}
    .courier-direction--up{grid-area:1/2}.courier-direction--left{grid-area:2/1}.courier-direction--down{grid-area:2/2}.courier-direction--right{grid-area:2/3}
    .courier-touch-actions{display:grid;gap:.5rem;justify-items:end}
    .courier-touch-actions button{padding:0 .9rem;border-radius:3px;font-size:.8rem}
    .courier-touch-actions button:disabled{opacity:.45}
    @media(pointer:coarse){.courier-touch-controls{display:flex;bottom:max(14rem,calc(env(safe-area-inset-bottom) + 14rem))}}
    @media(pointer:coarse) and (max-height:560px){.courier-touch-controls{bottom:max(8.5rem,calc(env(safe-area-inset-bottom) + 8.5rem))}}
  `]
})
export class TimePostOfficeSceneComponent implements AfterViewInit, OnDestroy {
  @ViewChild('host', { static: true }) private readonly hostRef!: ElementRef<HTMLDivElement>;
  @ViewChild('canvas', { static: true }) private readonly canvasRef!: ElementRef<HTMLCanvasElement>;

  readonly phase = input<TimePostOfficeExperiencePhase>('loading');
  readonly reducedMotion = input(false);
  readonly zoomProgress = input(0);
  readonly sceneReady = output<void>();
  readonly sceneUnavailable = output<void>();
  readonly zoomProgressChange = output<number>();
  readonly zoomComplete = output<void>();
  readonly approachChange = output<number>();
  readonly mailboxNearChange = output<boolean>();
  readonly mailboxActivate = output<void>();

  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly rendererWindow = this.document.defaultView;
  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private resizeObserver?: ResizeObserver;
  private frameHandle = 0;
  private lastFrameTime = 0;
  private elapsed = 0;
  private phaseStartedAt = 0;
  private destroyed = false;
  private fallbackShown = false;
  private mobile = false;
  private warpField?: THREE.LineSegments;
  private warpTunnel?: THREE.Group;
  private warpTube?: THREE.Mesh;
  private warpTubeMaterial?: THREE.MeshBasicMaterial;
  private warpPortalMaterial?: THREE.MeshBasicMaterial;
  private warpPortalRingMaterial?: THREE.MeshBasicMaterial;
  private readonly warpRingMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly warpPointer = new THREE.Vector2(.5, .5);
  private readonly warpPointerTarget = new THREE.Vector2(.5, .5);
  private sealGlow?: THREE.Mesh;
  private sealLight?: THREE.PointLight;
  private introCameraPath?: THREE.CatmullRomCurve3;
  private introTargetPath?: THREE.CatmullRomCurve3;
  private tunnelCameraPath?: THREE.CatmullRomCurve3;
  private tunnelTargetPath?: THREE.CatmullRomCurve3;
  private readonly sealCenter = new THREE.Vector3(0, WARP_SEAL_CENTER_Y, WARP_SEAL_CENTER_Z);
  private deskRoot?: THREE.Group;
  private readingProps?: THREE.Group;
  private readingPropsLoadStarted = false;
  private envelopeRoot?: THREE.Group;
  private flapHinge?: THREE.Group;
  private waxSeal?: THREE.Group;
  private revealPage?: THREE.Group;
  private mailboxRoot?: THREE.Group;
  private mailboxDoor?: THREE.Group;
  private mailboxBeacon?: THREE.Mesh;
  private mailboxBeaconMaterial?: THREE.MeshBasicMaterial;
  private courierRoot?: THREE.Group;
  private courierVisualRoot?: THREE.Group;
  private courierPlaceholder?: THREE.Group;
  private courierTorso?: THREE.Group;
  private courierMixer?: THREE.AnimationMixer;
  private readonly courierActions = new Map<string, THREE.AnimationAction>();
  private readonly courierClipDurations = new Map<string, number>();
  private activeCourierAction?: THREE.AnimationAction;
  private courierAnimationState: CourierLocomotionState | 'jump' = 'idle';
  private courierRunStrideLength = 1.9;
  private courierWalkStrideLength = 1.3;
  private courierJumpClipDuration = 2.25;
  private courierSimulationAccumulator = 0;
  private courierFallbackStridePhase = 0;
  private readonly courierMotion: CourierMotionState = createCourierMotionState();
  private readonly courierTargetOrientation = new THREE.Quaternion();
  private readonly courierFacingAxis = new THREE.Vector3(0, 1, 0);
  private guideRoute?: THREE.Object3D;
  private readonly courierLegs: THREE.Group[] = [];
  private readonly courierArms: THREE.Group[] = [];
  private readonly guideMarkers: THREE.Mesh[] = [];
  private readonly keyboardDirections = new Set<CourierDirection>();
  private readonly pointerDirections = new Map<number, CourierDirection>();
  private courierJumpVelocity = 0;
  private courierJumpHeight = 0;
  private zoomTargetProgress = 0;
  private zoomCameraProgress = 0;
  private zoomCompletionEmitted = false;
  private readonly zoomLookTarget = new THREE.Vector3();
  private mailboxIsNearby = false;
  private lastApproachProgress = -1;
  private previousPhase?: TimePostOfficeExperiencePhase;
  private openingCameraStart?: THREE.Vector3;
  private openingTargetStart?: THREE.Vector3;
  private candleFlame?: THREE.Object3D;
  private candleLight?: THREE.PointLight;
  private dust?: THREE.Points;
  private lastPointer?: { id: number; x: number; y: number; dragged: boolean; mode: 'zoom' | 'approach' };
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly disposed = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();

  constructor() {
    effect(() => {
      const phase = this.phase();
      this.phaseStartedAt = this.rendererWindow?.performance.now() ?? 0;
      this.applyPhase(phase);
    });
    effect(() => {
      this.reducedMotion();
      this.syncFrameLoop();
    });
    effect(() => {
      const progress = this.zoomProgress();
      this.zoomTargetProgress = THREE.MathUtils.clamp(progress, 0, 1);
      if (this.phase() === 'zoom') this.syncFrameLoop();
    });
  }

  ngAfterViewInit(): void {
    void this.initializeScene();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopFrameLoop();
    this.resizeObserver?.disconnect();
    this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.rendererWindow?.removeEventListener('keydown', this.onKeyDown);
    this.rendererWindow?.removeEventListener('keyup', this.onKeyUp);
    this.rendererWindow?.removeEventListener('blur', this.onWindowBlur);
    this.canvasRef.nativeElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.hostRef.nativeElement.removeEventListener('pointerdown', this.onPointerDown);
    this.hostRef.nativeElement.removeEventListener('pointermove', this.onPointerMove);
    this.hostRef.nativeElement.removeEventListener('pointerup', this.onPointerUp);
    this.hostRef.nativeElement.removeEventListener('pointercancel', this.onPointerCancel);
    this.hostRef.nativeElement.removeEventListener('wheel', this.onWheel);
    this.courierMixer?.stopAllAction();
    this.disposeScene();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer = undefined;
  }

  private async initializeScene(): Promise<void> {
    const host = this.hostRef.nativeElement;
    const canvas = this.canvasRef.nativeElement;
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!this.rendererWindow || !width || !height) {
      this.showFallback();
      return;
    }

    this.mobile = width < 740 || this.rendererWindow.matchMedia('(pointer: coarse)').matches;
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: false,
        antialias: !this.mobile,
        powerPreference: this.mobile ? 'low-power' : 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(this.rendererWindow.devicePixelRatio || 1, this.mobile ? 1.2 : 1.5));
      this.renderer.setSize(width, height, false);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.04;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x07070d);
      this.scene.fog = new THREE.FogExp2(0x08080f, .018);
      this.camera = new THREE.PerspectiveCamera(43, width / height, .1, 90);
      this.camera.position.set(0, 0, 8);
      this.camera.lookAt(0, 0, 0);
      this.buildWarpField();
      this.buildDesk();
      void this.loadCourierCharacter();
      const galaxyTexture = await this.loadGalaxyTexture();
      if (this.destroyed || !this.renderer || !this.scene) {
        galaxyTexture?.dispose();
        return;
      }
      if (galaxyTexture && this.warpTubeMaterial) {
        galaxyTexture.colorSpace = THREE.SRGBColorSpace;
        galaxyTexture.wrapS = galaxyTexture.wrapT = THREE.MirroredRepeatWrapping;
        galaxyTexture.repeat.set(10, 4);
        galaxyTexture.anisotropy = this.mobile ? 4 : 8;
        const fallbackTexture = this.warpTubeMaterial.map;
        this.warpTubeMaterial.map = galaxyTexture;
        fallbackTexture?.dispose();
      }
      this.rendererWindow.addEventListener('keydown', this.onKeyDown);
      this.rendererWindow.addEventListener('keyup', this.onKeyUp);
      this.rendererWindow.addEventListener('blur', this.onWindowBlur);
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(host);
      this.document.addEventListener('visibilitychange', this.onVisibilityChange);
      canvas.addEventListener('webglcontextlost', this.onContextLost);
      host.addEventListener('pointerdown', this.onPointerDown);
      host.addEventListener('pointermove', this.onPointerMove);
      host.addEventListener('pointerup', this.onPointerUp);
      host.addEventListener('pointercancel', this.onPointerCancel);
      host.addEventListener('wheel', this.onWheel, { passive: false });
      this.applyPhase(this.phase());
      this.renderOnce();
      this.sceneReady.emit();
      this.syncFrameLoop();
    } catch {
      this.releasePartialScene();
      this.showFallback();
    }
  }

  private async loadGalaxyTexture(): Promise<THREE.Texture | undefined> {
    try {
      const url = new URL(TIME_POST_OFFICE_GALAXY_TEXTURE, this.document.baseURI).href;
      return await new Promise((resolve) => {
        new THREE.TextureLoader().load(url, resolve, undefined, () => resolve(undefined));
      });
    } catch {
      return undefined;
    }
  }

  private buildWarpField(): void {
    if (!this.scene) return;
    const count = this.mobile ? 42 : 68;
    const positions = new Float32Array(count * 6);
    const colors = new Float32Array(count * 6);
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const inner = .12 + Math.random() * .22;
      const outer = .72 + Math.random() * 2.7;
      const depth = 1.2 + Math.random() * 32;
      const start = index * 6;
      positions[start] = Math.cos(angle) * inner;
      positions[start + 1] = -depth;
      positions[start + 2] = Math.sin(angle) * inner;
      positions[start + 3] = Math.cos(angle) * outer;
      positions[start + 4] = -depth - 1 - Math.random() * 2.8;
      positions[start + 5] = Math.sin(angle) * outer;
      const warmth = Math.random();
      const palette = index % 4 === 0 ? [0.56, 0.74, 1] : index % 4 === 1 ? [0.88, 0.46, 1] : index % 4 === 2 ? [0.42, 0.83, 1] : [1, 0.72, 0.94];
      for (let vertex = 0; vertex < 2; vertex += 1) {
        const colorIndex = start + vertex * 3;
        colors[colorIndex] = palette[0] * (.7 + warmth * .3);
        colors[colorIndex + 1] = palette[1] * (.7 + warmth * .3);
        colors[colorIndex + 2] = palette[2] * (.7 + warmth * .3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .3, blending: THREE.AdditiveBlending });
    this.warpField = new THREE.LineSegments(geometry, material);
    this.warpField.position.copy(this.sealCenter);
    this.warpField.visible = false;
    this.scene.add(this.warpField);

    this.warpTunnel = new THREE.Group();
    this.warpTunnel.name = 'dark-memory-flight-tunnel';
    this.warpTunnel.position.copy(this.sealCenter);
    this.warpTunnel.visible = false;
    const tunnelCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, .6, 0),
      new THREE.Vector3(.1, -8, .04),
      new THREE.Vector3(-.12, -18, -.08),
      new THREE.Vector3(.08, -29, .1),
      new THREE.Vector3(0, -41, 0)
    ], false, 'centripetal', .16);
    const flowTexture = this.makeWarpFlowTexture();
    flowTexture.wrapS = flowTexture.wrapT = THREE.MirroredRepeatWrapping;
    flowTexture.repeat.set(10, 4);
    this.warpTubeMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: flowTexture,
      side: THREE.BackSide,
      transparent: true,
      opacity: .94,
      depthWrite: false
    });
    this.warpTube = new THREE.Mesh(new THREE.TubeGeometry(tunnelCurve, 180, .52, 28, false), this.warpTubeMaterial);
    this.warpTube.name = 'dark-memory-flight-tube';
    this.warpTunnel.add(this.warpTube);
    this.warpPortalMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.makeWarpPortalTexture(),
      transparent: true,
      opacity: .92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const warpPortal = new THREE.Mesh(new THREE.CircleGeometry(.8, 72), this.warpPortalMaterial);
    warpPortal.name = 'memory-tunnel-distant-light';
    warpPortal.rotation.x = -Math.PI / 2;
    warpPortal.position.set(0, -40.45, 0);
    this.warpTunnel.add(warpPortal);
    this.warpPortalRingMaterial = new THREE.MeshBasicMaterial({
      color: 0x8bd9ff,
      transparent: true,
      opacity: .42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const portalRing = new THREE.Mesh(new THREE.TorusGeometry(.48, .012, 6, 96), this.warpPortalRingMaterial);
    portalRing.name = 'memory-tunnel-light-ring';
    portalRing.rotation.x = -Math.PI / 2;
    portalRing.position.set(0, -40.43, 0);
    this.warpTunnel.add(portalRing);
    for (let index = 0; index < (this.mobile ? 7 : 10); index += 1) {
      const color = index % 3 === 0 ? 0x546bcb : index % 3 === 1 ? 0x8f42a8 : 0x4789b5;
      const ringMaterial = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.49 + Math.sin(index * .7) * .035, .009, 5, 84), ringMaterial);
      ring.name = `memory-ring-${index + 1}`;
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, -1.7 - index * 3.15, 0);
      ring.rotation.y = (index % 2 ? -1 : 1) * .018;
      this.warpTunnel.add(ring);
      this.warpRingMaterials.push(ringMaterial);
    }
    this.scene.add(this.warpTunnel);

    const glowMaterial = new THREE.MeshBasicMaterial({
      color: 0xffd68e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.sealGlow = new THREE.Mesh(new THREE.CircleGeometry(.52, 56), glowMaterial);
    this.sealGlow.name = 'wax-seal-halo';
    this.sealGlow.rotation.x = -Math.PI / 2;
    this.sealGlow.position.copy(this.sealCenter);
    this.sealGlow.position.y += .022;
    this.scene.add(this.sealGlow);

    this.sealLight = new THREE.PointLight(0xf1c67f, 0, 5, 2);
    this.sealLight.position.copy(this.sealCenter);
    this.sealLight.position.y += .72;
    this.scene.add(this.sealLight);

    this.introCameraPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 7.1, 8.4),
      new THREE.Vector3(0, 4.1, 4.6),
      new THREE.Vector3(0, WARP_SEAL_CENTER_Y + .82, WARP_SEAL_CENTER_Z)
    ], false, 'centripetal', .18);
    this.introTargetPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, .12, .02),
      new THREE.Vector3(0, .25, .02),
      new THREE.Vector3(0, WARP_SEAL_CENTER_Y, WARP_SEAL_CENTER_Z)
    ], false, 'centripetal', .18);
    this.tunnelCameraPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, WARP_SEAL_CENTER_Y + .82, WARP_SEAL_CENTER_Z),
      new THREE.Vector3(.08, WARP_SEAL_CENTER_Y - 4.2, WARP_SEAL_CENTER_Z - .1),
      new THREE.Vector3(-.11, WARP_SEAL_CENTER_Y - 13.2, WARP_SEAL_CENTER_Z + .12),
      new THREE.Vector3(.07, WARP_SEAL_CENTER_Y - 23.2, WARP_SEAL_CENTER_Z - .08),
      new THREE.Vector3(0, WARP_SEAL_CENTER_Y - 32, WARP_SEAL_CENTER_Z)
    ], false, 'centripetal', .16);
    this.tunnelTargetPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, WARP_SEAL_CENTER_Y + .08, WARP_SEAL_CENTER_Z),
      new THREE.Vector3(.07, WARP_SEAL_CENTER_Y - 5.4, WARP_SEAL_CENTER_Z - .1),
      new THREE.Vector3(-.1, WARP_SEAL_CENTER_Y - 14.5, WARP_SEAL_CENTER_Z + .12),
      new THREE.Vector3(.06, WARP_SEAL_CENTER_Y - 24.5, WARP_SEAL_CENTER_Z - .08),
      new THREE.Vector3(0, WARP_SEAL_CENTER_Y - 33.3, WARP_SEAL_CENTER_Z)
    ], false, 'centripetal', .16);
  }

  private buildDesk(): void {
    if (!this.scene) return;
    this.deskRoot = new THREE.Group();
    this.deskRoot.name = 'mind-desk';
    this.scene.add(this.deskRoot);
    this.readingProps = new THREE.Group();
    this.readingProps.name = 'time-post-office-reading-props';
    this.readingProps.visible = false;
    this.deskRoot.add(this.readingProps);
    this.scene.add(new THREE.HemisphereLight(0xffe7c7, 0x1d1115, 1.25));

    const keyLight = new THREE.DirectionalLight(0xffdda9, 2.6);
    keyLight.position.set(-4.5, 10, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(this.mobile ? 768 : 1024, this.mobile ? 768 : 1024);
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 9;
    keyLight.shadow.camera.bottom = -9;
    keyLight.shadow.bias = -.001;
    this.scene.add(keyLight);

    const rimLight = new THREE.PointLight(0x9e5261, 2.2, 18, 2);
    rimLight.position.set(4.5, 5.2, 2);
    this.scene.add(rimLight);

    this.buildTable();
    this.buildOpenBook();
    this.buildCandle(-5.05, -2.65);
    this.buildMagnifier(4.5, -2.35);
    this.buildPen(1.45, 4.25);
    this.buildInkBottle(5.25, 3.75);
    this.buildDriedFlowers(-4.9, 3.5, .78);
    this.buildDriedFlowers(4.65, 4.1, .42);
    this.buildEnvelope();
    this.buildMailbox();
    this.buildCourierWorld();
    this.buildDust();
  }

  private async loadCourierCharacter(): Promise<void> {
    const courier = this.courierRoot;
    const visualRoot = this.courierVisualRoot;
    const placeholder = this.courierPlaceholder;
    if (!courier || !visualRoot || !placeholder) return;

    const loader = new GLTFLoader();
    const modelUrl = new URL(`${TIME_POST_OFFICE_MODEL_ROOT}paper-courier.glb`, this.document.baseURI).href;
    const clipUrls = COURIER_ANIMATION_CLIPS.map((name) =>
      new URL(`${TIME_POST_OFFICE_MODEL_ROOT}paper-courier-${name}-clip.glb`, this.document.baseURI).href
    );
    const results = await Promise.allSettled([
      loader.loadAsync(modelUrl),
      ...clipUrls.map((url) => loader.loadAsync(url))
    ]);
    const modelResult = results[0];
    if (modelResult.status !== 'fulfilled') {
      results.slice(1).forEach((result) => {
        if (result.status === 'fulfilled') this.disposeObjectTree(result.value.scene);
      });
      return;
    }

    const model = modelResult.value.scene;
    if (this.destroyed || !this.scene || !this.renderer || !this.courierRoot || !this.courierVisualRoot || !this.courierPlaceholder) {
      this.disposeObjectTree(model);
      results.slice(1).forEach((result) => {
        if (result.status === 'fulfilled') this.disposeObjectTree(result.value.scene);
      });
      return;
    }

    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    if (size.y <= 0) {
      this.disposeObjectTree(model);
      results.slice(1).forEach((result) => {
        if (result.status === 'fulfilled') this.disposeObjectTree(result.value.scene);
      });
      return;
    }
    const scale = COURIER_HEIGHT / size.y;
    model.scale.setScalar(scale);
    model.position.y = -bounds.min.y * scale;
    model.traverse((object) => {
      object.castShadow = true;
      object.receiveShadow = true;
    });
    // Only the visual branch is animated. The world-space Character Root never belongs to the mixer.
    visualRoot.add(model);
    placeholder.visible = false;

    this.courierMixer = new THREE.AnimationMixer(model);
    const hips = findCourierBone(model, 'mixamorig:Hips');
    let runClipForWalk: THREE.AnimationClip | undefined;
    results.slice(1).forEach((result, index) => {
      if (result.status !== 'fulfilled') return;
      const clipAsset = result.value;
      const clip = clipAsset.animations[0];
      if (clip) {
        const name = COURIER_ANIMATION_CLIPS[index];
        clip.name = name;
        if (hips) {
          if (name === 'run') {
            const rootTravel = measureCourierRootTravel(clip, hips);
            const calibratedStride = rootTravel.distance * scale;
            if (calibratedStride > .45) this.courierRunStrideLength = THREE.MathUtils.clamp(calibratedStride, .9, 2.6);
            this.courierWalkStrideLength = this.courierRunStrideLength * .68;
          }
          normalizeCourierAnimationRootMotion(clip, hips, name !== 'jump');
        }
        if (name === 'run') runClipForWalk = clip;
        const action = this.courierMixer!.clipAction(clip);
        action.setLoop(name === 'jump' ? THREE.LoopOnce : THREE.LoopRepeat, name === 'jump' ? 1 : Infinity);
        action.clampWhenFinished = name === 'jump';
        this.courierActions.set(name, action);
        const duration = (clip as THREE.AnimationClip & { duration: number }).duration;
        this.courierClipDurations.set(name, duration);
        if (name === 'jump' && duration > 0) this.courierJumpClipDuration = duration;
      }
      this.disposeObjectTree(clipAsset.scene);
    });
    if (runClipForWalk) {
      const walkClip = createCourierWalkClip(runClipForWalk, model);
      const walkAction = this.courierMixer.clipAction(walkClip);
      walkAction.setLoop(THREE.LoopRepeat, Infinity);
      this.courierActions.set('walk', walkAction);
      this.courierClipDurations.set('walk', (walkClip as THREE.AnimationClip & { duration: number }).duration);
    }
    this.playCourierAnimation('idle');
    this.renderOnce();
  }

  private playCourierAnimation(name: string): void {
    const next = this.courierActions.get(name) ?? this.courierActions.get('idle');
    if (!next || next === this.activeCourierAction) return;
    next.reset().play();
    if (this.activeCourierAction) next.crossFadeFrom(this.activeCourierAction, .22, false);
    this.activeCourierAction = next;
  }

  private loadReadingProps(): void {
    if (this.readingPropsLoadStarted || !this.readingProps) return;
    this.readingPropsLoadStarted = true;
    this.zone.runOutsideAngular(() => {
      const loader = new GLTFLoader();
      const requests = READING_PROP_MODELS.map(({ file }) => {
        const url = new URL(`${TIME_POST_OFFICE_MODEL_ROOT}${file}`, this.document.baseURI).href;
        return loader.loadAsync(url);
      });
      void Promise.allSettled(requests).then((results) => {
        results.forEach((result, index) => {
          if (result.status !== 'fulfilled') return;
          const model = result.value.scene;
          if (this.destroyed || !this.scene || !this.renderer || !this.readingProps) {
            this.disposeObjectTree(model);
            return;
          }
          const definition = READING_PROP_MODELS[index];
          model.name = `post-office-${definition.file.replace(/\.glb$/i, '')}`;
          this.placeReadingProp(model, definition);
          this.readingProps.add(model);
        });
        if (!this.destroyed && this.scene && this.renderer && this.readingProps) {
          this.readingProps.visible = ['reveal', 'zoom', 'approach', 'opening', 'handoff', 'reading'].includes(this.phase());
          this.renderOnce();
        }
      });
    });
  }

  private placeReadingProp(
    model: THREE.Object3D,
    definition: (typeof READING_PROP_MODELS)[number]
  ): void {
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    if (!size.x || !size.y || !size.z) return;
    model.scale.setScalar(definition.width / size.x);
    model.rotation.y = definition.rotationY;
    model.traverse((object) => {
      object.castShadow = true;
      object.receiveShadow = true;
    });
    model.updateMatrixWorld(true);
    const placedBounds = new THREE.Box3().setFromObject(model);
    const center = placedBounds.getCenter(new THREE.Vector3());
    model.position.set(
      definition.x - center.x,
      DESK_SURFACE_Y - placedBounds.min.y,
      definition.z - center.z
    );
    model.updateMatrixWorld(true);
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    root.traverse((object) => {
      const renderable = object as THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
      if (renderable.geometry && !this.disposed.has(renderable.geometry)) {
        this.disposed.add(renderable.geometry);
        renderable.geometry.dispose();
      }
      const materials = Array.isArray(renderable.material) ? renderable.material : renderable.material ? [renderable.material] : [];
      for (const material of materials) {
        if (this.disposed.has(material)) continue;
        this.disposed.add(material);
        for (const value of Object.values(material)) {
          if (value && typeof value === 'object' && 'isTexture' in value && 'dispose' in value) {
            const texture = value as THREE.Texture;
            if (!this.disposed.has(texture)) {
              this.disposed.add(texture);
              texture.dispose();
            }
          }
        }
        material.dispose();
      }
    });
  }

  private buildTable(): void {
    if (!this.deskRoot) return;
    const wood = new THREE.MeshStandardMaterial({
      color: 0xf1e0c7,
      map: this.makeWoodTexture(),
      roughness: .78,
      metalness: .03
    });
    const edge = new THREE.MeshStandardMaterial({ color: 0x54301f, roughness: .58, metalness: .04 });
    const table = new THREE.Mesh(new THREE.BoxGeometry(15, .48, 12), [edge, edge, wood, edge, edge, edge]);
    table.position.set(0, -.46, 0);
    table.receiveShadow = true;
    this.deskRoot.add(table);

    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x3e2419, roughness: .55, metalness: .04 });
    const lowerEdge = new THREE.Mesh(new THREE.BoxGeometry(15.05, .2, 12.05), edgeMat);
    lowerEdge.position.set(0, -.78, 0);
    lowerEdge.castShadow = true;
    this.deskRoot.add(lowerEdge);
  }

  private buildOpenBook(): void {
    if (!this.deskRoot) return;
    const coverMaterial = new THREE.MeshStandardMaterial({ color: 0x41271e, roughness: .82, metalness: .04 });
    const pageMaterial = new THREE.MeshStandardMaterial({
      color: 0xf4e7cb,
      map: this.makeBookWritingTexture(),
      roughness: .93,
      side: THREE.DoubleSide
    });
    const book = new THREE.Group();
    book.name = 'open-antique-book';
    book.position.set(0, -.16, -.08);
    book.rotation.y = -.035;
    this.deskRoot.add(book);

    const cover = new THREE.Mesh(new THREE.BoxGeometry(7.2, .16, 5.05), coverMaterial);
    cover.position.y = -.02;
    cover.castShadow = true;
    cover.receiveShadow = true;
    book.add(cover);
    const pageBase = new THREE.Mesh(new THREE.BoxGeometry(6.88, .12, 4.72), pageMaterial);
    pageBase.position.y = .085;
    pageBase.receiveShadow = true;
    book.add(pageBase);

    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(.25, .22, 5.05),
      new THREE.MeshStandardMaterial({ color: 0x6c3a2b, roughness: .7 })
    );
    spine.position.set(0, .025, 0);
    spine.castShadow = true;
    book.add(spine);

    const pageEdgeMaterial = new THREE.MeshStandardMaterial({ color: 0xd2bd97, roughness: .9 });
    const pageEdge = new THREE.Mesh(new THREE.BoxGeometry(6.78, .1, .05), pageEdgeMaterial);
    pageEdge.position.set(0, .14, 2.37);
    book.add(pageEdge);

    const gilt = new THREE.MeshStandardMaterial({ color: 0xb78945, roughness: .35, metalness: .72 });
    for (const x of [-3.28, 3.28]) {
      for (const z of [-2.12, 2.12]) {
        const corner = new THREE.Mesh(new THREE.SphereGeometry(.105, 10, 8), gilt);
        corner.scale.set(1.3, .24, 1.3);
        corner.position.set(x, .15, z);
        book.add(corner);
      }
    }

    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(.08, .025, 1.15), new THREE.MeshStandardMaterial({ color: 0x7d2633, roughness: .75 }));
    ribbon.position.set(.14, .155, 1.75);
    ribbon.rotation.y = -.12;
    book.add(ribbon);
  }

  private buildEnvelope(): void {
    if (!this.deskRoot) return;
    const width = 4.45;
    const height = 2.8;
    this.envelopeRoot = new THREE.Group();
    this.envelopeRoot.name = 'red-sealed-envelope';
    this.envelopeRoot.position.set(0, .12, .05);
    this.envelopeRoot.rotation.y = -.025;
    this.deskRoot.add(this.envelopeRoot);

    const red = new THREE.MeshStandardMaterial({ color: 0x861c32, map: this.makeFabricTexture(), roughness: .68, metalness: .02, side: THREE.DoubleSide });
    const redLight = new THREE.MeshStandardMaterial({ color: 0x9c2940, roughness: .76, side: THREE.DoubleSide });
    const redShadow = new THREE.MeshStandardMaterial({ color: 0x641324, roughness: .82, side: THREE.DoubleSide });
    const back = new THREE.Mesh(new THREE.BoxGeometry(width, .1, height), red);
    back.position.y = .035;
    back.castShadow = true;
    back.receiveShadow = true;
    this.envelopeRoot.add(back);

    const folds = [
      [[-width / 2, -height / 2], [0, 0], [-width / 2, height / 2]],
      [[width / 2, -height / 2], [0, 0], [width / 2, height / 2]],
      [[-width / 2, height / 2], [width / 2, height / 2], [0, .12]],
      [[-width / 2, -height / 2], [width / 2, -height / 2], [0, -.18]]
    ] as const;
    folds.forEach((points, index) => {
      const fold = this.makeHorizontalShape(points, index === 2 ? redLight : index === 3 ? redShadow : red, .094 + index * .002);
      this.envelopeRoot?.add(fold);
    });

    const flap = new THREE.Group();
    flap.name = 'envelope-flap-hinge';
    flap.position.set(0, .104, -height / 2 + .015);
    const flapShape = new THREE.Shape();
    flapShape.moveTo(-width / 2, 0);
    flapShape.lineTo(width / 2, 0);
    flapShape.lineTo(0, -height * .63);
    flapShape.closePath();
    const flapMesh = new THREE.Mesh(new THREE.ShapeGeometry(flapShape), red);
    flapMesh.rotation.x = -Math.PI / 2;
    flapMesh.castShadow = true;
    flap.add(flapMesh);
    const seam = new THREE.LineSegments(
      new THREE.EdgesGeometry(flapMesh.geometry),
      new THREE.LineBasicMaterial({ color: 0xb34a56, transparent: true, opacity: .42 })
    );
    seam.rotation.set(flapMesh.rotation.x, flapMesh.rotation.y, flapMesh.rotation.z);
    seam.position.copy(flapMesh.position);
    flap.add(seam);
    this.envelopeRoot.add(flap);
    this.flapHinge = flap;

    this.waxSeal = this.buildWaxSeal();
    this.waxSeal.position.set(0, .205, -.02);
    this.envelopeRoot.add(this.waxSeal);
    this.buildPostageMark();

    this.revealPage = this.buildLetterSheet();
    this.revealPage.position.set(0, .15, -.02);
    this.envelopeRoot.add(this.revealPage);
  }

  private buildPostageMark(): void {
    if (!this.envelopeRoot) return;
    const stamp = new THREE.Group();
    stamp.name = 'small-postage-mark';
    stamp.position.set(1.58, .11, -.76);
    this.envelopeRoot.add(stamp);
    const paper = new THREE.MeshStandardMaterial({ color: 0xe5d0a9, roughness: .86 });
    const border = new THREE.MeshStandardMaterial({ color: 0xb5894e, metalness: .38, roughness: .5 });
    const ticket = new THREE.Mesh(new THREE.BoxGeometry(.48, .018, .62), paper);
    ticket.castShadow = true;
    stamp.add(ticket);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(.44, .58),
      new THREE.MeshStandardMaterial({ map: this.makePostageTexture(), roughness: .8, side: THREE.DoubleSide })
    );
    face.rotation.x = -Math.PI / 2;
    face.position.y = .011;
    stamp.add(face);
    for (const x of [-.23, .23]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(.018, .012, .62), border);
      rail.position.set(x, .009, 0);
      stamp.add(rail);
    }
    for (const z of [-.3, .3]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(.48, .012, .018), border);
      rail.position.set(0, .009, z);
      stamp.add(rail);
    }
  }

  private makePostageTexture(): THREE.CanvasTexture {
    const canvas = this.document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 240;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = '#ead9b9';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.strokeStyle = 'rgba(139,78,56,.72)';
      context.lineWidth = 5;
      context.strokeRect(11, 11, 170, 218);
      context.strokeStyle = 'rgba(139,78,56,.42)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(96, 101, 47, 0, Math.PI * 2);
      context.stroke();
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = '#8a3041';
      context.font = '600 35px Georgia,serif';
      context.fillText('H · Q', 96, 99);
      context.fillStyle = '#70513b';
      context.font = '600 20px Georgia,serif';
      context.fillText('06 DEC', 96, 176);
      context.font = '20px Georgia,serif';
      context.fillText('♡', 96, 205);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private buildWaxSeal(): THREE.Group {
    const seal = new THREE.Group();
    seal.name = 'gold-wax-seal';
    const gold = new THREE.MeshStandardMaterial({ color: 0xc18b40, roughness: .28, metalness: .78 });
    const edge = new THREE.Mesh(new THREE.TorusGeometry(.43, .055, 10, 48), gold);
    edge.rotation.x = Math.PI / 2;
    seal.add(edge);
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(.4, .42, .12, 48), gold);
    seal.add(disk);
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(.34, 48),
      new THREE.MeshStandardMaterial({ color: 0x9a6a30, map: this.makeSealTexture(), roughness: .36, metalness: .66, side: THREE.DoubleSide })
    );
    face.rotation.x = -Math.PI / 2;
    face.position.y = .063;
    seal.add(face);
    const heart = new THREE.Shape();
    heart.moveTo(0, -.18);
    heart.bezierCurveTo(-.23, .02, -.23, .19, -.08, .19);
    heart.bezierCurveTo(0, .19, .04, .12, .08, .19);
    heart.bezierCurveTo(.25, .19, .24, .02, 0, -.18);
    const emblem = new THREE.Mesh(new THREE.ShapeGeometry(heart), new THREE.MeshStandardMaterial({ color: 0xf4d298, metalness: .62, roughness: .35 }));
    emblem.rotation.x = -Math.PI / 2;
    emblem.position.set(0, .066, 0);
    seal.add(emblem);
    return seal;
  }

  private buildLetterSheet(): THREE.Group {
    const letter = new THREE.Group();
    letter.name = 'unfolding-letter';
    const paper = new THREE.MeshStandardMaterial({ color: 0xfff1d4, map: this.makePageTexture(), roughness: .92, side: THREE.DoubleSide });
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(3.65, .035, 2.48), paper);
    sheet.castShadow = true;
    sheet.receiveShadow = true;
    letter.add(sheet);
    const borderMaterial = new THREE.MeshBasicMaterial({ color: 0xb7935e, transparent: true, opacity: .75, side: THREE.DoubleSide });
    for (const offset of [-1, 1]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(3.28, .012), borderMaterial);
      line.rotation.x = -Math.PI / 2;
      line.position.set(0, .022, offset * 1.08);
      letter.add(line);
    }
    letter.visible = false;
    return letter;
  }

  private buildCandle(x: number, z: number): void {
    if (!this.deskRoot) return;
    const brass = new THREE.MeshStandardMaterial({ color: 0xa87937, metalness: .78, roughness: .26 });
    const holder = new THREE.Group();
    holder.position.set(x, -.16, z);
    this.deskRoot.add(holder);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.72, .8, .13, 36), brass);
    base.position.y = .08;
    base.castShadow = true;
    holder.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.13, .2, .75, 18), brass);
    stem.position.y = .49;
    holder.add(stem);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.35, .25, .25, 24), brass);
    cup.position.y = .9;
    holder.add(cup);
    const waxMaterial = new THREE.MeshStandardMaterial({ color: 0xf2e3c8, roughness: .9 });
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(.27, .3, 1.05, 28), waxMaterial);
    wax.position.y = 1.52;
    wax.castShadow = true;
    holder.add(wax);
    for (const drip of [
      { angle: .45, length: .24, width: .085 },
      { angle: 2.65, length: .17, width: .065 },
      { angle: 4.6, length: .3, width: .075 }
    ]) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), waxMaterial);
      drop.scale.set(drip.width, drip.length, drip.width * .86);
      drop.position.set(Math.cos(drip.angle) * .23, 1.97 - drip.length * .45, Math.sin(drip.angle) * .23);
      holder.add(drop);
    }
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, .15, 8), new THREE.MeshStandardMaterial({ color: 0x39261e, roughness: .95 }));
    wick.position.y = 2.11;
    holder.add(wick);
    const flame = new THREE.Group();
    flame.position.y = 2.36;
    const flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(.16, .5, 12),
      new THREE.MeshBasicMaterial({ color: 0xff9f32, transparent: true, opacity: .96, toneMapped: false })
    );
    flameOuter.position.y = .2;
    flameOuter.rotation.z = -.08;
    const flameCore = new THREE.Mesh(
      new THREE.ConeGeometry(.075, .31, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff0b2, transparent: true, opacity: .98, toneMapped: false })
    );
    flameCore.position.set(0, .11, .012);
    flame.add(flameOuter, flameCore);
    holder.add(flame);
    this.candleFlame = flame;
    this.candleLight = new THREE.PointLight(0xffa53f, 26, 9, 2);
    this.candleLight.position.set(x, 2.35, z);
    this.scene?.add(this.candleLight);
  }

  private buildMagnifier(x: number, z: number): void {
    if (!this.deskRoot) return;
    const glassGroup = new THREE.Group();
    glassGroup.position.set(x, -.17, z);
    glassGroup.rotation.y = -.18;
    this.deskRoot.add(glassGroup);
    const brass = new THREE.MeshStandardMaterial({ color: 0x997039, metalness: .86, roughness: .23 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.75, .095, 12, 48), brass);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = .8;
    rim.castShadow = true;
    glassGroup.add(rim);
    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(.68, 48),
      new THREE.MeshPhysicalMaterial({ color: 0xd8c3a0, transparent: true, opacity: .23, roughness: .08, metalness: .1, side: THREE.DoubleSide, depthWrite: false })
    );
    glass.rotation.x = -Math.PI / 2;
    glass.position.y = .79;
    glassGroup.add(glass);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(.095, .12, 1.5, 16), brass);
    handle.rotation.x = Math.PI / 2;
    handle.rotation.z = -.4;
    handle.position.set(.55, .8, .98);
    handle.castShadow = true;
    glassGroup.add(handle);
    const end = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 12), brass);
    end.position.set(.83, .8, 1.65);
    glassGroup.add(end);
  }

  private buildPen(x: number, z: number): void {
    if (!this.deskRoot) return;
    const pen = new THREE.Group();
    pen.position.set(x, -.14, z);
    pen.rotation.y = -.42;
    pen.scale.setScalar(.62);
    this.deskRoot.add(pen);
    const black = new THREE.MeshStandardMaterial({ color: 0x191b20, metalness: .36, roughness: .3 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xc08a3d, metalness: .82, roughness: .22 });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.09, .075, 2.2, 20), black);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = .82;
    barrel.castShadow = true;
    pen.add(barrel);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(.11, .09, .6, 20), black);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = -.56;
    pen.add(cap);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .1, 20), gold);
    band.rotation.x = Math.PI / 2;
    band.position.z = -.2;
    pen.add(band);
    const nib = new THREE.Mesh(new THREE.ConeGeometry(.12, .35, 10), gold);
    nib.rotation.x = Math.PI / 2;
    nib.position.z = 2.12;
    pen.add(nib);
    const clip = new THREE.Mesh(new THREE.BoxGeometry(.035, .32, .055), gold);
    clip.position.set(.095, .12, -.58);
    pen.add(clip);
  }

  private buildInkBottle(x: number, z: number): void {
    if (!this.deskRoot) return;
    const bottle = new THREE.Group();
    bottle.position.set(x, -.15, z);
    bottle.rotation.y = -.22;
    this.deskRoot.add(bottle);
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x203c43, roughness: .18, metalness: .34, transparent: true, opacity: .9, clearcoat: .8, clearcoatRoughness: .12 });
    const ink = new THREE.MeshStandardMaterial({ color: 0x10282d, roughness: .3, metalness: .2 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb98742, roughness: .3, metalness: .78 });
    const points = [
      new THREE.Vector2(0, 0), new THREE.Vector2(.16, 0), new THREE.Vector2(.22, .08),
      new THREE.Vector2(.23, .35), new THREE.Vector2(.18, .49), new THREE.Vector2(.1, .56),
      new THREE.Vector2(.085, .73), new THREE.Vector2(.13, .76), new THREE.Vector2(0, .76)
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(points, 24), glass);
    body.position.y = .05;
    body.castShadow = true;
    body.receiveShadow = true;
    bottle.add(body);
    const inkFill = new THREE.Mesh(new THREE.CylinderGeometry(.188, .2, .16, 24), ink);
    inkFill.position.y = .19;
    bottle.add(inkFill);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(.105, .026, 8, 24), brass);
    collar.position.y = .77;
    bottle.add(collar);
    const stopper = new THREE.Mesh(new THREE.CylinderGeometry(.09, .11, .2, 16), new THREE.MeshStandardMaterial({ color: 0x513729, roughness: .82 }));
    stopper.position.y = .87;
    bottle.add(stopper);
    const seal = new THREE.Mesh(new THREE.SphereGeometry(.065, 12, 8), brass);
    seal.scale.y = .45;
    seal.position.set(0, .88, .095);
    bottle.add(seal);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(.25, .21),
      new THREE.MeshStandardMaterial({ color: 0xe7d3ab, roughness: .82, side: THREE.DoubleSide })
    );
    label.position.set(0, .34, .222);
    bottle.add(label);
    const heart = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0x8d3040 }));
    heart.scale.set(.85, 1, .25);
    heart.position.set(0, .36, .228);
    bottle.add(heart);
  }

  private buildDriedFlowers(x: number, z: number, scale: number): void {
    if (!this.deskRoot) return;
    const flowers = new THREE.Group();
    flowers.position.set(x, -.15, z);
    flowers.scale.setScalar(scale);
    flowers.rotation.y = x < 0 ? -.3 : .4;
    this.deskRoot.add(flowers);
    const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x63412b, roughness: .95 });
    const petalMaterials = [
      new THREE.MeshStandardMaterial({ color: 0x6c4233, roughness: .96 }),
      new THREE.MeshStandardMaterial({ color: 0x9a6b43, roughness: .95 }),
      new THREE.MeshStandardMaterial({ color: 0x4b382e, roughness: .98 })
    ];
    for (let stalk = 0; stalk < 4; stalk += 1) {
      const side = stalk % 2 ? 1 : -1;
      const lean = (stalk - 1.5) * .15;
      const height = 1.25 + (stalk % 2) * .22;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.015, .027, height, 7), stemMaterial);
      stem.position.set(lean, height / 2, (stalk - 1.5) * .11);
      stem.rotation.z = lean * 1.35;
      flowers.add(stem);
      for (let leafIndex = 0; leafIndex < 3; leafIndex += 1) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), petalMaterials[(leafIndex + stalk) % petalMaterials.length]);
        leaf.scale.set(.19, .055, .085);
        leaf.position.set(lean + side * (.16 + leafIndex * .04), .35 + leafIndex * .28, (stalk - 1.5) * .11);
        leaf.rotation.z = side * (.35 + leafIndex * .12);
        flowers.add(leaf);
      }
      for (let bud = 0; bud < 3; bud += 1) {
        const seed = new THREE.Mesh(new THREE.SphereGeometry(.045 + bud * .008, 8, 6), petalMaterials[(stalk + bud) % petalMaterials.length]);
        seed.position.set(lean * 2 + (bud - 1) * .08, height + bud * .055, (stalk - 1.5) * .11);
        flowers.add(seed);
      }
    }
  }

  private buildMailbox(): void {
    if (!this.deskRoot) return;
    const mailbox = new THREE.Group();
    mailbox.name = 'memory-post-box';
    mailbox.position.copy(MAILBOX_POSITION);
    this.deskRoot.add(mailbox);
    this.mailboxRoot = mailbox;

    const redEnamel = new THREE.MeshStandardMaterial({ color: 0x842237, roughness: .34, metalness: .22 });
    const deepRed = new THREE.MeshStandardMaterial({ color: 0x4d1424, roughness: .48, metalness: .32 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc39450, roughness: .3, metalness: .74 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x180e13, roughness: .34, metalness: .2 });

    const post = new THREE.Mesh(new THREE.BoxGeometry(.22, .62, .24), deepRed);
    post.position.y = .31;
    post.castShadow = true;
    mailbox.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(.72, .1, .58), brass);
    foot.position.y = .055;
    foot.castShadow = true;
    mailbox.add(foot);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.22, .68, .88), redEnamel);
    body.position.y = .91;
    body.castShadow = true;
    body.receiveShadow = true;
    mailbox.add(body);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(.61, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), redEnamel);
    dome.scale.set(1, .6, .72);
    dome.position.y = 1.25;
    dome.castShadow = true;
    mailbox.add(dome);

    const slotRim = new THREE.Mesh(new THREE.BoxGeometry(.72, .09, .045), brass);
    slotRim.position.set(0, 1.07, .47);
    mailbox.add(slotRim);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(.57, .035, .035), dark);
    slot.position.set(0, 1.07, .5);
    mailbox.add(slot);
    const badge = this.document.createElement('canvas');
    badge.width = 256;
    badge.height = 110;
    const badgeContext = badge.getContext('2d');
    if (badgeContext) {
      const brassWash = badgeContext.createLinearGradient(0, 0, 0, badge.height);
      brassWash.addColorStop(0, '#e0bd79');
      brassWash.addColorStop(1, '#8d6032');
      badgeContext.fillStyle = brassWash;
      badgeContext.fillRect(0, 0, badge.width, badge.height);
      badgeContext.strokeStyle = 'rgba(255,235,181,.72)';
      badgeContext.lineWidth = 4;
      badgeContext.strokeRect(7, 7, badge.width - 14, badge.height - 14);
      badgeContext.fillStyle = '#3e2420';
      badgeContext.font = '600 43px Georgia, serif';
      badgeContext.textAlign = 'center';
      badgeContext.textBaseline = 'middle';
      badgeContext.fillText('H · Q', 128, 56);
    }
    const badgeTexture = new THREE.CanvasTexture(badge);
    badgeTexture.colorSpace = THREE.SRGBColorSpace;
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(.5, .2), new THREE.MeshBasicMaterial({ map: badgeTexture, side: THREE.DoubleSide }));
    plaque.position.set(0, .76, .449);
    mailbox.add(plaque);

    const door = new THREE.Group();
    door.name = 'post-box-door';
    door.position.set(0, .99, .455);
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(.96, .4, .055), redEnamel);
    doorPanel.position.y = -.19;
    doorPanel.castShadow = true;
    door.add(doorPanel);
    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(.74, .025, .062), brass);
    doorTrim.position.set(0, -.355, .008);
    door.add(doorTrim);
    mailbox.add(door);
    this.mailboxDoor = door;

    const beaconMaterial = new THREE.MeshBasicMaterial({ color: 0xf2c982, transparent: true, opacity: .9 });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(.075, 12, 10), beaconMaterial);
    beacon.position.set(0, 1.83, 0);
    mailbox.add(beacon);
    const haloMaterial = new THREE.MeshBasicMaterial({ color: 0xc99a58, transparent: true, opacity: .45, side: THREE.DoubleSide });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(.2, .012, 6, 30), haloMaterial);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 1.68, 0);
    mailbox.add(halo);
    this.mailboxBeacon = beacon;
    this.mailboxBeaconMaterial = beaconMaterial;
  }

  private buildCourierWorld(): void {
    if (!this.deskRoot) return;

    const routePoints = [
      new THREE.Vector3(0, DESK_SURFACE_Y + .014, 3.55),
      new THREE.Vector3(.08, DESK_SURFACE_Y + .014, 1.5),
      new THREE.Vector3(-.08, DESK_SURFACE_Y + .014, -.55),
      new THREE.Vector3(0, DESK_SURFACE_Y + .014, -3.35)
    ];
    const route = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(routePoints), 48, .012, 5, false),
      new THREE.MeshBasicMaterial({ color: 0xc18f53, transparent: true, opacity: .26, depthWrite: false })
    );
    route.name = 'golden-mail-route';
    route.visible = false;
    this.deskRoot.add(route);
    this.guideRoute = route;

    for (let index = 0; index < 6; index += 1) {
      const z = 3.2 - index * 1.22;
      const markerMaterial = new THREE.MeshBasicMaterial({ color: index === 5 ? 0xffd28b : 0xc79a5e, transparent: true, opacity: .52, depthWrite: false });
      const marker = new THREE.Mesh(new THREE.SphereGeometry(index === 5 ? .075 : .052, 10, 8), markerMaterial);
      marker.position.set(index % 2 ? .075 : -.075, DESK_SURFACE_Y + .055, z);
      marker.name = `mail-route-light-${index + 1}`;
      marker.visible = false;
      this.deskRoot.add(marker);
      this.guideMarkers.push(marker);
    }

    const courier = new THREE.Group();
    courier.name = 'paper-courier';
    courier.position.copy(COURIER_START);
    courier.visible = false;
    this.deskRoot.add(courier);
    this.courierRoot = courier;
    const visualRoot = new THREE.Group();
    visualRoot.name = 'paper-courier-visual-root';
    visualRoot.rotation.y = Math.PI;
    courier.add(visualRoot);
    this.courierVisualRoot = visualRoot;
    const placeholder = new THREE.Group();
    placeholder.name = 'procedural-courier-fallback';
    visualRoot.add(placeholder);
    this.courierPlaceholder = placeholder;

    const cloth = new THREE.MeshStandardMaterial({ color: 0x4c2634, roughness: .78 });
    const coat = new THREE.MeshStandardMaterial({ color: 0x7a3140, roughness: .72 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xd9ad82, roughness: .84 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x34201c, roughness: .94 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x8b603b, roughness: .78 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc79a5b, metalness: .54, roughness: .42 });
    const shoes = new THREE.MeshStandardMaterial({ color: 0x24191b, roughness: .7 });

    const torso = new THREE.Group();
    torso.name = 'courier-walking-body';
    placeholder.add(torso);
    this.courierTorso = torso;
    const coatBody = new THREE.Mesh(new THREE.CylinderGeometry(.18, .31, .48, 12), coat);
    coatBody.position.y = .58;
    coatBody.castShadow = true;
    torso.add(coatBody);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(.17, .2, .09, 12), brass);
    collar.position.y = .84;
    torso.add(collar);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.19, 14, 12), skin);
    head.position.y = 1.02;
    head.castShadow = true;
    torso.add(head);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * .58), hair);
    hairCap.position.y = 1.07;
    torso.add(hairCap);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, .04, 16), cloth);
    hatBrim.position.y = 1.18;
    torso.add(hatBrim);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(.15, .2, .14, 12), cloth);
    hat.position.y = 1.26;
    hat.castShadow = true;
    torso.add(hat);

    const satchel = new THREE.Mesh(new THREE.BoxGeometry(.3, .26, .16), leather);
    satchel.position.set(.27, .57, .16);
    satchel.castShadow = true;
    torso.add(satchel);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(.08, .07, .025), brass);
    clasp.position.set(.27, .57, .25);
    torso.add(clasp);

    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * .23, .77, 0);
      torso.add(arm);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.065, .085, .34, 8), coat);
      sleeve.position.y = -.17;
      sleeve.rotation.z = side * -.08;
      sleeve.castShadow = true;
      arm.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(.067, 8, 7), skin);
      hand.position.y = -.35;
      arm.add(hand);
      this.courierArms.push(arm);

      const leg = new THREE.Group();
      leg.position.set(side * .12, .37, 0);
      placeholder.add(leg);
      const trouser = new THREE.Mesh(new THREE.CylinderGeometry(.072, .065, .31, 8), cloth);
      trouser.position.y = -.15;
      trouser.castShadow = true;
      leg.add(trouser);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(.14, .08, .23), shoes);
      shoe.position.set(0, -.31, .04);
      shoe.castShadow = true;
      leg.add(shoe);
      this.courierLegs.push(leg);
    }
  }

  private buildDust(): void {
    if (!this.scene) return;
    const count = this.mobile ? 50 : 100;
    const positions = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      positions[index * 3] = (Math.random() - .5) * 14;
      positions[index * 3 + 1] = Math.random() * 6 + .2;
      positions[index * 3 + 2] = (Math.random() - .5) * 12;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color: 0xffd99e, size: .028, transparent: true, opacity: .48, depthWrite: false });
    this.dust = new THREE.Points(geometry, material);
    this.dust.visible = false;
    this.scene.add(this.dust);
  }

  private makeWarpFlowTexture(): THREE.CanvasTexture {
    const canvas = this.document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 1024;
    const context = canvas.getContext('2d');
    if (context) {
      const base = context.createLinearGradient(0, 0, 0, canvas.height);
      base.addColorStop(0, '#070a1e');
      base.addColorStop(.42, '#171341');
      base.addColorStop(.72, '#241146');
      base.addColorStop(1, '#070a1b');
      context.fillStyle = base;
      context.fillRect(0, 0, canvas.width, canvas.height);

      for (let streak = 0; streak < 70; streak += 1) {
        const x = Math.random() * canvas.width;
        const width = .5 + Math.random() * 5;
        const length = 30 + Math.random() * 300;
        const y = Math.random() * canvas.height;
        const glow = context.createLinearGradient(x, y, x, y + length);
        const tint = streak % 3 === 0 ? '106,153,255' : streak % 3 === 1 ? '181,92,255' : '83,208,255';
        glow.addColorStop(0, `rgba(${tint},0)`);
        glow.addColorStop(.46, `rgba(${tint},${.035 + Math.random() * .07})`);
        glow.addColorStop(1, `rgba(${tint},0)`);
        context.fillStyle = glow;
        context.fillRect(x, y, width, length);
      }

      for (let grain = 0; grain < 900; grain += 1) {
        const alpha = Math.random() * .04;
        context.fillStyle = grain % 2 ? `rgba(211,207,255,${alpha})` : `rgba(9,12,28,${alpha})`;
        context.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 1 + Math.random() * 2, 1 + Math.random() * 3);
      }
      const centerGlow = context.createRadialGradient(256, 460, 12, 256, 460, 420);
      centerGlow.addColorStop(0, 'rgba(78,142,255,.2)');
      centerGlow.addColorStop(.5, 'rgba(115,62,182,.11)');
      centerGlow.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = centerGlow;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private makeWarpPortalTexture(): THREE.CanvasTexture {
    const canvas = this.document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (context) {
      const glow = context.createRadialGradient(128, 128, 2, 128, 128, 128);
      glow.addColorStop(0, 'rgba(238,250,255,.98)');
      glow.addColorStop(.12, 'rgba(137,218,255,.9)');
      glow.addColorStop(.36, 'rgba(89,142,255,.62)');
      glow.addColorStop(.68, 'rgba(173,72,255,.38)');
      glow.addColorStop(1, 'rgba(16,15,49,0)');
      context.fillStyle = glow;
      context.fillRect(0, 0, 256, 256);
      context.save();
      context.translate(128, 128);
      for (let index = 0; index < 9; index += 1) {
        context.rotate(Math.PI * 2 / 9);
        context.beginPath();
        context.ellipse(0, 0, 84, 58, -.16, .12, Math.PI * 1.72);
        context.strokeStyle = `rgba(${index % 2 ? '126,218,255' : '213,119,255'},${.12 + index % 3 * .035})`;
        context.lineWidth = 2.5;
        context.stroke();
      }
      context.restore();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private makeHorizontalShape(points: readonly (readonly [number, number])[], material: THREE.Material, y: number): THREE.Mesh {
    const shape = new THREE.Shape();
    points.forEach(([x, z], index) => {
      if (index === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.receiveShadow = true;
    return mesh;
  }

  private makeWoodTexture(): THREE.CanvasTexture {
    const canvas = this.document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const context = canvas.getContext('2d');
    if (context) {
      const base = context.createLinearGradient(0, 0, 0, canvas.height);
      base.addColorStop(0, '#7d4b2e');
      base.addColorStop(.46, '#936039');
      base.addColorStop(1, '#704328');
      context.fillStyle = base;
      context.fillRect(0, 0, canvas.width, canvas.height);
      for (let line = 0; line < 128; line += 1) {
        const y = (line * 47) % canvas.height;
        const offset = Math.sin(line * 1.73) * 8;
        context.beginPath();
        context.strokeStyle = line % 4 === 0 ? 'rgba(47,23,13,.12)' : 'rgba(244,192,128,.055)';
        context.lineWidth = line % 5 === 0 ? 2.2 : .65;
        context.moveTo(0, y);
        context.bezierCurveTo(245, y + offset - 3, 690, y + offset + 5, canvas.width, y + offset);
        context.stroke();
      }
      for (const knot of [{ x: 205, y: 186 }, { x: 742, y: 367 }]) {
        context.save();
        context.translate(knot.x, knot.y);
        context.rotate(-.025);
        context.strokeStyle = 'rgba(55,30,18,.12)';
        context.lineWidth = 1.2;
        for (let ring = 0; ring < 4; ring += 1) {
          context.beginPath();
          context.ellipse(0, 0, 20 + ring * 8, 5 + ring * 2, 0, 0, Math.PI * 2);
          context.stroke();
        }
        context.restore();
      }
      const sheen = context.createLinearGradient(0, 0, 0, canvas.height);
      sheen.addColorStop(0, 'rgba(255,218,166,.1)');
      sheen.addColorStop(.2, 'rgba(255,218,166,0)');
      sheen.addColorStop(.82, 'rgba(39,18,10,0)');
      sheen.addColorStop(1, 'rgba(39,18,10,.12)');
      context.fillStyle = sheen;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1.2, 1);
    return texture;
  }

  private makeFabricTexture(): THREE.CanvasTexture {
    const canvas = this.document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = '#8a1d35';
      context.fillRect(0, 0, 256, 256);
      for (let index = 0; index < 1100; index += 1) {
        context.fillStyle = index % 2 ? 'rgba(255,196,188,.12)' : 'rgba(37,0,8,.13)';
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        context.fillRect(x, y, 1 + Math.random() * 3, .6 + Math.random() * 1.2);
      }
      context.strokeStyle = 'rgba(246,181,177,.06)';
      context.lineWidth = .6;
      for (let row = 0; row < 256; row += 4) {
        context.beginPath();
        context.moveTo(0, row);
        context.lineTo(256, row + 1);
        context.stroke();
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1.6, 1.3);
    return texture;
  }

  private makeBookWritingTexture(): THREE.CanvasTexture {
    const canvas = this.document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 640;
    const context = canvas.getContext('2d');
    if (context) {
      const parchment = context.createLinearGradient(0, 0, 0, canvas.height);
      parchment.addColorStop(0, '#fbf2df');
      parchment.addColorStop(.52, '#f3e5c9');
      parchment.addColorStop(1, '#e8d4ae');
      context.fillStyle = parchment;
      context.fillRect(0, 0, canvas.width, canvas.height);

      for (let index = 0; index < 240; index += 1) {
        const x = (index * 97) % 1024;
        const y = (index * 181) % 640;
        context.fillStyle = index % 2 ? 'rgba(112,77,44,.025)' : 'rgba(255,255,255,.12)';
        context.fillRect(x, y, 2 + index % 3, 1);
      }
      context.strokeStyle = 'rgba(151,112,65,.52)';
      context.lineWidth = 2;
      context.strokeRect(28, 24, 968, 592);
      context.strokeStyle = 'rgba(151,112,65,.2)';
      context.lineWidth = 1;
      context.strokeRect(36, 32, 952, 576);
      const gutter = context.createLinearGradient(492, 0, 532, 0);
      gutter.addColorStop(0, 'rgba(107,72,43,0)');
      gutter.addColorStop(.5, 'rgba(91,59,35,.18)');
      gutter.addColorStop(1, 'rgba(107,72,43,0)');
      context.fillStyle = gutter;
      context.fillRect(480, 36, 64, 568);

      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = '#61392f';
      context.font = 'italic 600 40px "Segoe Script", "Comic Sans MS", cursive';
      context.fillText('Gửi vợ yêu của chồng', 512, 66);
      context.strokeStyle = 'rgba(164,117,64,.55)';
      context.beginPath();
      context.moveTo(362, 96);
      context.quadraticCurveTo(512, 110, 662, 96);
      context.stroke();

      context.textAlign = 'left';
      context.fillStyle = '#4f342b';
      context.font = 'italic 600 30px "Segoe Script", "Comic Sans MS", cursive';
      ['Vợ nhớ ăn uống', 'đầy đủ, nghỉ ngơi', 'khi mệt nhé.'].forEach((line, index) => context.fillText(line, 70, 210 + index * 42));
      ['Dù hôm nay vui', 'hay buồn, chồng vẫn', 'luôn ở đây lắng', 'nghe vợ.'].forEach((line, index) => context.fillText(line, 822, 198 + index * 40));

      context.textAlign = 'center';
      context.fillStyle = '#682d2c';
      context.font = 'italic 600 30px "Segoe Script", "Comic Sans MS", cursive';
      context.fillText('Chồng thương vợ nhiều lắm ạ.', 512, 565);
      context.fillStyle = 'rgba(165,119,65,.76)';
      context.font = '15px Georgia, serif';
      context.fillText('— chồng của em · luôn ở bên em —', 512, 594);
      context.font = '22px Georgia, serif';
      context.fillText('♡', 512, 126);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private makePageTexture(): THREE.CanvasTexture {
    const canvas = this.document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext('2d');
    if (context) {
      const paper = context.createLinearGradient(0, 0, 0, 512);
      paper.addColorStop(0, '#f7ebd3');
      paper.addColorStop(1, '#e9d7b6');
      context.fillStyle = paper;
      context.fillRect(0, 0, 512, 512);
      for (let line = 0; line < 260; line += 1) {
        context.fillStyle = `rgba(102,76,48,${Math.random() * .055})`;
        context.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 1);
      }
      context.strokeStyle = 'rgba(151,112,65,.36)';
      context.lineWidth = 3;
      context.strokeRect(24, 24, 464, 464);
      context.strokeStyle = 'rgba(151,112,65,.22)';
      context.lineWidth = 1;
      context.strokeRect(32, 32, 448, 448);
      context.fillStyle = 'rgba(78,54,37,.38)';
      for (let row = 0; row < 17; row += 1) {
        const y = 80 + row * 21;
        context.fillRect(64, y, 340 + Math.random() * 62, 2);
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private makeSealTexture(): THREE.CanvasTexture {
    const canvas = this.document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (context) {
      const gold = context.createRadialGradient(90, 75, 5, 128, 128, 140);
      gold.addColorStop(0, '#f6d58f');
      gold.addColorStop(.55, '#b77d32');
      gold.addColorStop(1, '#71451e');
      context.fillStyle = gold;
      context.fillRect(0, 0, 256, 256);
      context.strokeStyle = 'rgba(255,229,174,.76)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(128, 128, 112, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#f9dea8';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = 'italic 600 28px Georgia, serif';
      context.fillText('Love You', 128, 202);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private applyPhase(phase: TimePostOfficeExperiencePhase): void {
    if (!this.scene || !this.renderer) return;
    const phaseChanged = this.previousPhase !== phase;
    const previousPhase = this.previousPhase;
    this.previousPhase = phase;
    if (phaseChanged && phase === 'approach') {
      this.keyboardDirections.clear();
      this.pointerDirections.clear();
      this.courierMotion.velocityX = 0;
      this.courierMotion.velocityZ = 0;
      this.courierSimulationAccumulator = 0;
      this.courierJumpHeight = 0;
      this.courierJumpVelocity = 0;
      this.courierAnimationState = 'idle';
      this.courierFallbackStridePhase = 0;
      this.courierVisualRoot?.rotation.set(0, Math.PI, 0);
      if (previousPhase === 'reading') {
        this.courierRoot?.position.copy(MAILBOX_APPROACH_POINT);
        this.courierMotion.x = MAILBOX_APPROACH_POINT.x;
        this.courierMotion.z = MAILBOX_APPROACH_POINT.z;
        this.setMailboxNearby(true);
        this.emitApproach(1);
      } else {
        this.courierRoot?.position.copy(COURIER_START);
        this.courierMotion.x = COURIER_START.x;
        this.courierMotion.z = COURIER_START.z;
        this.setMailboxNearby(false);
        this.emitApproach(0);
      }
      if (this.courierRoot) this.courierRoot.position.y = getCourierGroundHeight(this.courierMotion.x, this.courierMotion.z);
      this.playCourierAnimation('idle');
    }
    if (phaseChanged && phase === 'zoom') {
      this.zoomCameraProgress = 0;
      this.zoomTargetProgress = THREE.MathUtils.clamp(this.zoomProgress(), 0, 1);
      this.zoomCompletionEmitted = false;
    }
    if (phaseChanged && phase === 'opening' && this.camera) {
      this.openingCameraStart = this.camera.position.clone();
      const direction = this.camera.getWorldDirection(new THREE.Vector3());
      this.openingTargetStart = this.camera.position.clone().addScaledVector(direction, 12);
      this.keyboardDirections.clear();
      this.pointerDirections.clear();
      this.setMailboxNearby(false);
    }
    const voidPhase = phase === 'void';
    const warpPhase = phase === 'warp';
    const deskPhase = ['reveal', 'zoom', 'approach', 'opening', 'handoff', 'reading'].includes(phase);
    if (phase === 'zoom' || phase === 'reading') this.loadReadingProps();
    this.scene.background = new THREE.Color(voidPhase ? 0x000000 : warpPhase ? 0x020208 : 0x08070c);
    this.renderer.toneMappingExposure = phase === 'reading' ? 1.22 : 1.04;
    if (this.scene.fog) {
      this.scene.fog.color.set(voidPhase ? 0x000000 : 0x09070d);
      if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = voidPhase ? 0 : .014;
    }
    if (this.warpField) this.warpField.visible = false;
    if (this.warpTunnel) this.warpTunnel.visible = false;
    if (this.sealGlow) this.sealGlow.visible = warpPhase;
    if (this.sealLight) this.sealLight.intensity = 0;
    if (this.deskRoot) this.deskRoot.visible = deskPhase || warpPhase;
    if (this.mailboxRoot) this.mailboxRoot.visible = deskPhase && phase !== 'reading';
    if (this.readingProps) this.readingProps.visible = deskPhase;
    if (this.courierRoot) this.courierRoot.visible = phase === 'approach';
    if (this.guideRoute) this.guideRoute.visible = phase === 'approach';
    this.guideMarkers.forEach((marker) => marker.visible = phase === 'approach');
    if (this.envelopeRoot) this.envelopeRoot.visible = phase === 'opening' || phase === 'handoff';
    if (this.dust) this.dust.visible = phase === 'approach' || phase === 'opening' || phase === 'handoff';
    if (this.mailboxDoor && phase !== 'opening' && phase !== 'handoff') this.mailboxDoor.rotation.x = 0;
    if (this.mailboxBeaconMaterial && phase !== 'approach') this.mailboxBeaconMaterial.opacity = .9;
    if (this.camera) this.camera.up.set(0, 1, 0);
    this.updateScenePose(this.rendererWindow?.performance.now() ?? 0);
    this.syncFrameLoop();
  }

  private updateScenePose(time: number, delta = 0): void {
    if (!this.renderer || !this.camera || !this.scene) return;
    const phase = this.phase();
    const phaseElapsed = Math.max(0, (time - this.phaseStartedAt) / 1000);
    if (phase === 'warp') {
      this.updateWarpPose(phaseElapsed);
    } else if (phase === 'void' || phase === 'loading' || phase === 'idle') {
      this.camera.position.set(0, 0, 8);
      this.camera.rotation.z = 0;
      this.camera.fov = 43;
      this.camera.updateProjectionMatrix();
    } else {
      if (phase === 'zoom') {
        this.zoomCameraProgress = this.reducedMotion()
          ? this.zoomTargetProgress
          : delta > 0 ? THREE.MathUtils.damp(this.zoomCameraProgress, this.zoomTargetProgress, 3.4, delta) : this.zoomCameraProgress;
        const progress = THREE.MathUtils.smoothstep(this.zoomCameraProgress, 0, 1);
        this.camera.position.lerpVectors(ZOOM_CAMERA_START, ZOOM_CAMERA_END, progress);
        this.zoomLookTarget.copy(ZOOM_TARGET_START).lerp(ZOOM_TARGET_END, progress);
        this.camera.lookAt(this.zoomLookTarget.x, this.zoomLookTarget.y, this.zoomLookTarget.z);
        this.camera.fov = THREE.MathUtils.lerp(43, 40, progress);
        if (this.zoomTargetProgress >= .995 && this.zoomCameraProgress >= .995 && !this.zoomCompletionEmitted) {
          this.zoomCompletionEmitted = true;
          this.zone.run(() => this.zoomComplete.emit());
        }
      } else if (phase === 'approach') {
        const courierX = this.courierRoot?.position.x ?? 0;
        const targetX = courierX * .3;
        this.camera.position.set(targetX, 8.2, 15.6);
        this.camera.lookAt(targetX * .72, -.02, -.15);
        this.camera.fov = 40;
        if (this.mailboxBeacon) {
          const pulse = this.reducedMotion() ? 0 : Math.sin(time * .0038) * .08;
          this.mailboxBeacon.scale.setScalar(1 + pulse);
          if (this.mailboxBeaconMaterial) this.mailboxBeaconMaterial.opacity = .72 + (this.reducedMotion() ? 0 : Math.sin(time * .0038) * .2);
        }
        this.guideMarkers.forEach((marker, index) => {
          const material = marker.material as THREE.MeshBasicMaterial;
          const pulse = this.reducedMotion() ? 0 : Math.sin(time * .004 + index * .65) * .16;
          material.opacity = .42 + pulse;
          marker.scale.setScalar(1 + pulse * .2);
        });
      } else if (phase === 'opening' || phase === 'handoff') {
        const cameraEase = phase === 'handoff' ? 1 : THREE.MathUtils.smoothstep(phaseElapsed, 0, .82);
        const from = this.openingCameraStart ?? new THREE.Vector3(0, 9.7, 21.5);
        const targetFrom = this.openingTargetStart ?? new THREE.Vector3(0, 0, 0);
        const closePosition = new THREE.Vector3(0, 7.6, 10.7);
        const closeTarget = new THREE.Vector3(0, .1, 0);
        this.camera.position.copy(from).lerp(closePosition, cameraEase);
        const lookTarget = targetFrom.clone().lerp(closeTarget, cameraEase);
        this.camera.lookAt(lookTarget.x, lookTarget.y, lookTarget.z);
        this.camera.fov = THREE.MathUtils.lerp(43, 38, cameraEase);
        if (this.envelopeRoot) {
          const travel = phase === 'handoff' ? 1 : THREE.MathUtils.smoothstep(phaseElapsed, 0, .74);
          this.envelopeRoot.position.set(0, DESK_SURFACE_Y + .97, -3.96).lerp(new THREE.Vector3(0, .12, .05), travel);
          this.envelopeRoot.scale.setScalar(THREE.MathUtils.lerp(.18, 1, travel));
        }
        const flapProgress = phase === 'handoff' ? 1 : THREE.MathUtils.smoothstep(phaseElapsed, .06, .78);
        const pageProgress = phase === 'handoff' ? 1 : THREE.MathUtils.smoothstep(phaseElapsed, .96, 1.72);
        if (this.mailboxDoor) this.mailboxDoor.rotation.x = -THREE.MathUtils.smoothstep(phaseElapsed, .04, .5) * .98;
        if (this.flapHinge) this.flapHinge.rotation.x = -flapProgress * 1.5;
        if (this.waxSeal) {
          const sealFade = THREE.MathUtils.smoothstep(phaseElapsed, .28, .72);
          this.waxSeal.scale.setScalar(phase === 'handoff' ? .04 : 1 - sealFade * .96);
        }
        if (this.revealPage) {
          this.revealPage.visible = pageProgress > .01;
          this.revealPage.position.set(0, .16, -.78 + 2.24 * pageProgress);
          this.revealPage.rotation.z = -.012 * pageProgress;
          this.revealPage.scale.setScalar(.93 + .07 * pageProgress);
        }
      } else if (phase === 'reading') {
        this.camera.position.set(0, 7.2, 15.5);
        this.camera.lookAt(0, -.12, .15);
        this.camera.fov = 38;
        if (this.envelopeRoot) this.envelopeRoot.scale.setScalar(.72);
        if (this.flapHinge) this.flapHinge.rotation.x = 0;
        if (this.revealPage) {
          this.revealPage.visible = false;
          this.revealPage.position.y = .15;
          this.revealPage.position.z = -.02;
        }
        if (this.waxSeal) this.waxSeal.scale.setScalar(1);
      } else {
        this.camera.position.set(0, 8.8, 24);
        this.camera.lookAt(0, .08, 0);
        this.camera.fov = 43;
        if (this.envelopeRoot) this.envelopeRoot.scale.setScalar(.72);
        if (this.flapHinge) this.flapHinge.rotation.x = 0;
        if (this.revealPage) {
          this.revealPage.visible = false;
          this.revealPage.position.y = .15;
          this.revealPage.position.z = -.02;
        }
        if (this.waxSeal) this.waxSeal.scale.setScalar(1);
      }
      this.camera.updateProjectionMatrix();
      if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = phase === 'approach' ? .018 : .024;
      if (this.dust && !this.reducedMotion()) this.dust.rotation.y = this.elapsed * .012;
      if (this.candleFlame && !this.reducedMotion()) {
        const flicker = Math.sin(time * .009) * .05 + Math.sin(time * .023) * .025;
        this.candleFlame.scale.y = 1 + flicker;
        this.candleFlame.rotation.z = Math.sin(time * .006) * .08;
      }
      if (this.candleLight) this.candleLight.intensity = 16 + (this.reducedMotion() ? 0 : Math.sin(time * .011) * 2.4);
    }
  }

  private updateCourier(delta: number): void {
    const courier = this.courierRoot;
    if (!courier || delta <= 0) return;
    const direction = (name: CourierDirection): boolean => this.keyboardDirections.has(name) || [...this.pointerDirections.values()].some((value) => value === name);
    const moveX = Number(direction('right')) - Number(direction('left'));
    const moveZ = Number(direction('backward')) - Number(direction('forward'));
    stepCourierMotion(this.courierMotion, moveX, moveZ, delta);
    courier.position.x = this.courierMotion.x;
    courier.position.z = this.courierMotion.z;

    const jump = stepCourierJump(this.courierJumpHeight, this.courierJumpVelocity, delta);
    this.courierJumpHeight = jump.height;
    this.courierJumpVelocity = jump.velocity;
    courier.position.y = getCourierGroundHeight(courier.position.x, courier.position.z) + this.courierJumpHeight;

    const speed = Math.hypot(this.courierMotion.velocityX, this.courierMotion.velocityZ);
    if (speed > COURIER_STOP_SPEED) {
      this.courierTargetOrientation.setFromAxisAngle(
        this.courierFacingAxis,
        Math.atan2(this.courierMotion.velocityX, this.courierMotion.velocityZ)
      );
      const visualRoot = this.courierVisualRoot;
      if (visualRoot) {
        const current = visualRoot.quaternion as THREE.Quaternion & { slerp(target: THREE.Quaternion, alpha: number): THREE.Quaternion };
        current.slerp(this.courierTargetOrientation, 1 - Math.exp(-9 * delta));
      }
    }

    const jumping = this.courierJumpHeight > .02 || this.courierJumpVelocity > 0;
    const nextState = jumping ? 'jump' : selectCourierLocomotionState(speed, this.courierAnimationState === 'jump' ? 'idle' : this.courierAnimationState);
    if (nextState !== this.courierAnimationState) {
      this.courierAnimationState = nextState;
      this.playCourierAnimation(nextState);
    }
    if (nextState === 'jump') {
      const jumpDuration = Math.max(.1, getCourierJumpFlightDuration(4.1));
      const scale = this.courierJumpClipDuration / jumpDuration;
      const action = this.courierActions.get('jump');
      if (action) action.timeScale = scale;
    } else if (nextState === 'walk' || nextState === 'run') {
      const duration = this.courierClipDurations.get(nextState) ?? 1.2917;
      const strideLength = nextState === 'run' ? this.courierRunStrideLength : this.courierWalkStrideLength;
      const action = this.courierActions.get(nextState);
      if (action) action.timeScale = THREE.MathUtils.clamp(speed * duration / strideLength, .18, 1.45);
    }
    this.courierMixer?.update(delta);

    const moving = speed > COURIER_STOP_SPEED;
    const strideLength = nextState === 'run' ? this.courierRunStrideLength : this.courierWalkStrideLength;
    if (moving && !this.courierMixer && !this.reducedMotion()) {
      this.courierFallbackStridePhase += speed * delta * Math.PI * 2 / Math.max(.5, strideLength);
    }
    const stride = moving && !this.courierMixer && !this.reducedMotion() ? Math.sin(this.courierFallbackStridePhase) * .52 : 0;
    this.courierLegs.forEach((leg, index) => leg.rotation.x = index === 0 ? stride : -stride);
    this.courierArms.forEach((arm, index) => arm.rotation.x = index === 0 ? -stride * .72 : stride * .72);
    if (this.courierTorso) this.courierTorso.position.y = moving && !this.courierMixer && !this.reducedMotion() ? Math.abs(Math.sin(this.courierFallbackStridePhase)) * .045 : 0;
  }

  private updateCourierProgress(): void {
    const courier = this.courierRoot;
    if (!courier) return;
    const distance = Math.hypot(courier.position.x - MAILBOX_POSITION.x, courier.position.z - MAILBOX_POSITION.z);
    const isNear = distance <= MAILBOX_NEAR_DISTANCE;
    this.setMailboxNearby(isNear);
    const startDistance = COURIER_START.distanceTo(MAILBOX_POSITION);
    const progress = isNear ? 1 : THREE.MathUtils.clamp((startDistance - distance) / (startDistance - MAILBOX_NEAR_DISTANCE), 0, .99);
    if (Math.abs(progress - this.lastApproachProgress) >= .012 || isNear) {
      this.lastApproachProgress = progress;
      this.zone.run(() => this.approachChange.emit(progress));
    }
  }

  protected pressMove(direction: CourierDirection, event: PointerEvent): void {
    if (this.phase() !== 'approach') return;
    event.preventDefault();
    this.pointerDirections.set(event.pointerId, direction);
    try { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); } catch { /* The pointer may have been released already. */ }
    this.syncFrameLoop();
  }

  protected releaseMove(event: PointerEvent): void {
    if (!this.pointerDirections.delete(event.pointerId)) return;
    this.syncFrameLoop();
  }

  protected jumpCourier(): void {
    if (this.phase() !== 'approach' || !this.courierRoot || this.courierJumpHeight > .01 || this.courierJumpVelocity > 0) return;
    this.courierJumpVelocity = 4.1;
    this.syncFrameLoop();
  }

  protected interactWithMailbox(): void {
    if (this.phase() !== 'approach' || !this.mailboxIsNearby) return;
    this.zone.run(() => this.mailboxActivate.emit());
  }

  private setMailboxNearby(isNear: boolean): void {
    if (this.mailboxIsNearby === isNear) return;
    this.mailboxIsNearby = isNear;
    this.zone.run(() => this.mailboxNearChange.emit(isNear));
  }

  private hasCourierInput(): boolean {
    return this.keyboardDirections.size > 0 || this.pointerDirections.size > 0
      || Math.hypot(this.courierMotion.velocityX, this.courierMotion.velocityZ) > .02;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.phase() !== 'approach') return;
    const key = event.key.toLowerCase();
    const keys: Record<string, CourierDirection> = {
      w: 'forward', arrowup: 'forward',
      s: 'backward', arrowdown: 'backward',
      a: 'left', arrowleft: 'left',
      d: 'right', arrowright: 'right'
    };
    const direction = keys[key];
    if (direction) {
      event.preventDefault();
      this.keyboardDirections.add(direction);
      this.syncFrameLoop();
      return;
    }
    if (key === ' ' || key === 'spacebar') {
      event.preventDefault();
      if (!event.repeat) this.jumpCourier();
    } else if (key === 'e' && !event.repeat) {
      event.preventDefault();
      this.interactWithMailbox();
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    const keys: Record<string, CourierDirection> = {
      w: 'forward', arrowup: 'forward',
      s: 'backward', arrowdown: 'backward',
      a: 'left', arrowleft: 'left',
      d: 'right', arrowright: 'right'
    };
    const direction = keys[key];
    if (direction && this.keyboardDirections.delete(direction)) this.syncFrameLoop();
  };

  private readonly onWindowBlur = (): void => {
    this.keyboardDirections.clear();
    this.pointerDirections.clear();
    this.syncFrameLoop();
  };

  private updateWarpPose(elapsed: number): void {
    if (!this.camera) return;
    const boundedElapsed = THREE.MathUtils.clamp(elapsed, 0, TIME_POST_OFFICE_WARP_DURATION_MS / 1000);
    const tunnelStarts = boundedElapsed >= WARP_OPENING_SECONDS;
    const tunnelProgress = THREE.MathUtils.clamp((boundedElapsed - WARP_OPENING_SECONDS) / WARP_TUNNEL_SECONDS, 0, 1);
    const easedTunnelProgress = Math.pow(tunnelProgress, 1.48);
    const flowMap = this.warpTubeMaterial?.map;
    if (flowMap) {
      const textureSqueeze = THREE.MathUtils.smoothstep(tunnelProgress, 0, .42);
      const textureRelease = THREE.MathUtils.smoothstep(tunnelProgress, .42, 1);
      flowMap.repeat.set(
        tunnelProgress < .42
          ? THREE.MathUtils.lerp(10, .3, textureSqueeze)
          : THREE.MathUtils.lerp(.3, 7.2, textureRelease),
        4
      );
      flowMap.offset.x = tunnelProgress * 8;
      flowMap.offset.y = -boundedElapsed * .06;
    }
    this.warpPointer.x += (this.warpPointerTarget.x - this.warpPointer.x) * .04;
    this.warpPointer.y += (this.warpPointerTarget.y - this.warpPointer.y) * .04;

    this.camera.up.set(0, 0, -1);
    this.camera.fov = THREE.MathUtils.lerp(43, 15, THREE.MathUtils.smoothstep(tunnelProgress, 0, .17));
    if (!tunnelStarts) {
      const entryProgress = THREE.MathUtils.smoothstep(boundedElapsed, 0, WARP_OPENING_SECONDS);
      const cameraPoint = this.introCameraPath?.getPoint(entryProgress);
      const targetPoint = this.introTargetPath?.getPoint(entryProgress);
      if (cameraPoint && targetPoint) {
        this.camera.position.copy(cameraPoint);
        this.camera.lookAt(targetPoint.x, targetPoint.y, targetPoint.z);
      }
      if (this.deskRoot) this.deskRoot.visible = true;
      if (this.warpTunnel) this.warpTunnel.visible = boundedElapsed > .88;
      if (this.warpField) this.warpField.visible = boundedElapsed > 1.02;
      if (this.sealGlow) {
        this.sealGlow.visible = true;
        const glow = this.sealGlow.material as THREE.MeshBasicMaterial;
        const pulse = Math.sin(entryProgress * Math.PI);
        glow.opacity = .025 + pulse * .2;
        this.sealGlow.scale.setScalar(.82 + pulse * .52);
      }
      if (this.sealLight) this.sealLight.intensity = Math.sin(entryProgress * Math.PI) * 10;
    } else {
      const cameraPoint = this.tunnelCameraPath?.getPoint(easedTunnelProgress);
      const targetPoint = this.tunnelTargetPath?.getPoint(easedTunnelProgress);
      if (cameraPoint && targetPoint) {
        this.camera.position.copy(cameraPoint);
        const mouseX = (this.warpPointer.x - .5) * .07;
        const mouseY = (this.warpPointer.y - .5) * .07;
        const cameraDrift = Math.sin(boundedElapsed * 4.4) * .014 * Math.sin(tunnelProgress * Math.PI);
        this.camera.position.x += mouseX + cameraDrift;
        this.camera.position.z -= mouseY;
        this.camera.lookAt(targetPoint.x + mouseX * .72, targetPoint.y, targetPoint.z - mouseY * .72);
      }
      if (this.deskRoot) this.deskRoot.visible = false;
      if (this.warpTunnel) {
        this.warpTunnel.visible = true;
        this.warpTunnel.rotation.y = Math.sin(tunnelProgress * Math.PI * 2) * .025;
      }
      if (this.warpField) {
        this.warpField.visible = false;
        this.warpField.rotation.y = Math.sin(tunnelProgress * Math.PI) * .035;
        this.warpField.scale.setScalar(1 + easedTunnelProgress * .22);
        const material = this.warpField.material as THREE.LineBasicMaterial;
        material.opacity = .05 + Math.sin(tunnelProgress * Math.PI) * .48;
      }
      if (this.sealGlow) {
        this.sealGlow.visible = false;
        (this.sealGlow.material as THREE.MeshBasicMaterial).opacity = 0;
      }
      if (this.sealLight) this.sealLight.intensity = 0;
    }

    const fadeProgress = THREE.MathUtils.smoothstep(boundedElapsed, WARP_OPENING_SECONDS + WARP_TUNNEL_SECONDS - WARP_BLACKOUT_SECONDS, WARP_OPENING_SECONDS + WARP_TUNNEL_SECONDS);
    const fade = 1 - fadeProgress;
    if (this.warpField) (this.warpField.material as THREE.LineBasicMaterial).opacity *= fade;
    if (this.warpTubeMaterial) this.warpTubeMaterial.opacity = (.94 + Math.sin(tunnelProgress * Math.PI) * .04) * fade;
    if (this.warpPortalMaterial) this.warpPortalMaterial.opacity = .92 * fade;
    if (this.warpPortalRingMaterial) this.warpPortalRingMaterial.opacity = .42 * fade;
    this.warpRingMaterials.forEach((material, index) => {
      const ringPulse = .06 + Math.sin(tunnelProgress * Math.PI + index * .42) * .16;
      material.opacity = Math.max(0, ringPulse * THREE.MathUtils.smoothstep(boundedElapsed, .9, 1.5) * fade);
    });
    if (this.scene?.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = tunnelStarts ? .006 + easedTunnelProgress * .008 : .018;
    }
    this.camera.updateProjectionMatrix();
  }

  private readonly onResize = (): void => {
    if (!this.renderer || !this.camera || !this.rendererWindow) return;
    const host = this.hostRef.nativeElement;
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    this.mobile = width < 740 || this.rendererWindow.matchMedia('(pointer: coarse)').matches;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(this.rendererWindow.devicePixelRatio || 1, this.mobile ? 1.2 : 1.5));
    this.renderer.setSize(width, height, false);
    this.renderOnce();
  };

  private readonly onWheel = (event: WheelEvent): void => {
    if (this.phase() !== 'zoom') return;
    event.preventDefault();
    const pageHeight = this.rendererWindow?.innerHeight ?? 800;
    const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? pageHeight
        : 1;
    const delta = THREE.MathUtils.clamp(event.deltaY * multiplier, -300, 300);
    this.setZoomTargetProgress(this.zoomTargetProgress + delta / 900);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    const phase = this.phase();
    if (event.target !== this.canvasRef.nativeElement || (phase !== 'zoom' && phase !== 'approach')) return;
    this.lastPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false, mode: phase };
    try { this.canvasRef.nativeElement.setPointerCapture(event.pointerId); } catch { /* The pointer may already have been released. */ }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.phase() === 'warp' && event.pointerType === 'mouse') {
      const rect = this.canvasRef.nativeElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.warpPointerTarget.set(
          THREE.MathUtils.clamp((event.clientX - rect.left) / rect.width, 0, 1),
          THREE.MathUtils.clamp((event.clientY - rect.top) / rect.height, 0, 1)
        );
      }
    }
    const start = this.lastPointer;
    if (!start || start.id !== event.pointerId || this.phase() !== start.mode) return;
    const deltaY = start.y - event.clientY;
    if (Math.hypot(start.x - event.clientX, deltaY) > 7) start.dragged = true;
    if (start.mode === 'zoom' && start.dragged && deltaY) {
      this.setZoomTargetProgress(this.zoomTargetProgress + deltaY / 650);
      start.x = event.clientX;
      start.y = event.clientY;
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const start = this.lastPointer;
    this.lastPointer = undefined;
    if (event.target !== this.canvasRef.nativeElement || !start || start.mode !== 'approach' || start.id !== event.pointerId || start.dragged || this.phase() !== 'approach' || !this.mailboxIsNearby) return;
    const rect = this.canvasRef.nativeElement.getBoundingClientRect();
    this.pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    if (!this.camera || !this.mailboxRoot) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (this.raycaster.intersectObjects([this.mailboxRoot], true).length > 0) this.interactWithMailbox();
  };

  private readonly onPointerCancel = (): void => { this.lastPointer = undefined; };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    this.stopFrameLoop();
    this.showFallback();
  };

  private readonly onVisibilityChange = (): void => {
    if (this.document.hidden) {
      this.keyboardDirections.clear();
      this.pointerDirections.clear();
      this.courierMotion.velocityX = 0;
      this.courierMotion.velocityZ = 0;
      this.courierSimulationAccumulator = 0;
    }
    this.syncFrameLoop();
    if (!this.document.hidden) this.renderOnce();
  };

  private emitApproach(value: number): void {
    const next = THREE.MathUtils.clamp(value, 0, 1);
    if (Math.abs(next - this.lastApproachProgress) < .001) return;
    this.lastApproachProgress = next;
    this.zone.run(() => this.approachChange.emit(next));
  }

  private setZoomTargetProgress(value: number): void {
    const next = THREE.MathUtils.clamp(value, 0, 1);
    if (Math.abs(next - this.zoomTargetProgress) < .0001) return;
    this.zoomTargetProgress = next;
    this.zone.run(() => this.zoomProgressChange.emit(next));
    this.syncFrameLoop();
  }

  private syncFrameLoop(): void {
    if (this.destroyed || !this.renderer || !this.rendererWindow) return;
    const phase = this.phase();
    const staticPhase = phase === 'void' || phase === 'idle' || phase === 'loading' || phase === 'reading';
    const reducedSceneIdle = this.reducedMotion() && phase === 'approach' && !this.hasCourierInput() && this.courierJumpHeight <= 0 && this.courierJumpVelocity <= 0;
    const zoomSceneIdle = phase === 'zoom' && (this.reducedMotion() || Math.abs(this.zoomTargetProgress - this.zoomCameraProgress) < .001);
    if (staticPhase || reducedSceneIdle || zoomSceneIdle || this.document.hidden) {
      this.stopFrameLoop();
      this.renderOnce();
      return;
    }
    if (!this.frameHandle) {
      this.lastFrameTime = 0;
      this.zone.runOutsideAngular(() => {
        this.frameHandle = this.rendererWindow!.requestAnimationFrame(this.renderFrame);
      });
    }
  }

  private readonly renderFrame = (time: number): void => {
    if (!this.renderer || !this.scene || !this.camera || !this.rendererWindow || this.destroyed) return;
    const rawDelta = this.lastFrameTime ? Math.max(0, (time - this.lastFrameTime) / 1000) : 0;
    const delta = Math.min(rawDelta, COURIER_MAX_FRAME_DELTA_SECONDS);
    this.lastFrameTime = time;
    this.elapsed += delta;
    if (this.phase() === 'approach') {
      this.courierSimulationAccumulator = Math.min(
        this.courierSimulationAccumulator + delta,
        COURIER_MAX_FRAME_DELTA_SECONDS
      );
      let steps = 0;
      while (this.courierSimulationAccumulator + 1e-9 >= COURIER_FIXED_STEP_SECONDS && steps < COURIER_MAX_CATCH_UP_STEPS) {
        this.updateCourier(COURIER_FIXED_STEP_SECONDS);
        this.courierSimulationAccumulator -= COURIER_FIXED_STEP_SECONDS;
        steps += 1;
      }
      this.updateCourierProgress();
    }
    this.updateScenePose(time, delta);
    this.renderer.render(this.scene, this.camera);
    if (this.reducedMotion() && this.phase() === 'approach' && !this.hasCourierInput() && this.courierJumpHeight <= 0 && this.courierJumpVelocity <= 0) {
      this.stopFrameLoop();
      return;
    }
    if (this.phase() === 'zoom' && (this.reducedMotion() || Math.abs(this.zoomTargetProgress - this.zoomCameraProgress) < .001)) {
      this.stopFrameLoop();
      return;
    }
    this.frameHandle = this.rendererWindow.requestAnimationFrame(this.renderFrame);
  };

  private stopFrameLoop(): void {
    if (this.frameHandle && this.rendererWindow) this.rendererWindow.cancelAnimationFrame(this.frameHandle);
    this.frameHandle = 0;
    this.lastFrameTime = 0;
    this.courierSimulationAccumulator = 0;
  }

  private renderOnce(): void {
    if (!this.renderer || !this.scene || !this.camera) return;
    this.updateScenePose(this.rendererWindow?.performance.now() ?? 0);
    this.renderer.render(this.scene, this.camera);
  }

  private showFallback(): void {
    if (this.fallbackShown) return;
    this.fallbackShown = true;
    this.releasePartialScene();
    this.sceneUnavailable.emit();
  }

  private releasePartialScene(): void {
    this.resizeObserver?.disconnect();
    this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvasRef.nativeElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.rendererWindow?.removeEventListener('keydown', this.onKeyDown);
    this.rendererWindow?.removeEventListener('keyup', this.onKeyUp);
    this.rendererWindow?.removeEventListener('blur', this.onWindowBlur);
    this.hostRef.nativeElement.removeEventListener('pointerdown', this.onPointerDown);
    this.hostRef.nativeElement.removeEventListener('pointermove', this.onPointerMove);
    this.hostRef.nativeElement.removeEventListener('pointerup', this.onPointerUp);
    this.hostRef.nativeElement.removeEventListener('pointercancel', this.onPointerCancel);
    this.hostRef.nativeElement.removeEventListener('wheel', this.onWheel);
    this.courierMixer?.stopAllAction();
    this.courierMixer = undefined;
    this.activeCourierAction = undefined;
    this.courierActions.clear();
    this.disposeScene();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer = undefined;
  }

  private disposeScene(): void {
    if (!this.scene) return;
    this.scene.traverse((object) => {
      const renderable = object as THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
      if (renderable.geometry && !this.disposed.has(renderable.geometry)) {
        this.disposed.add(renderable.geometry);
        renderable.geometry.dispose();
      }
      const materials = Array.isArray(renderable.material) ? renderable.material : renderable.material ? [renderable.material] : [];
      for (const material of materials) {
        if (this.disposed.has(material)) continue;
        this.disposed.add(material);
        for (const value of Object.values(material)) {
          if (value && typeof value === 'object' && 'isTexture' in value && 'dispose' in value) {
            const texture = value as THREE.Texture;
            if (!this.disposed.has(texture)) {
              this.disposed.add(texture);
              texture.dispose();
            }
          }
        }
        material.dispose();
      }
    });
    this.scene.clear();
    this.scene = undefined;
  }
}
