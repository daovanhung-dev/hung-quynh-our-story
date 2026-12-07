import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, signal, SimpleChanges, ViewChild } from '@angular/core';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HOUSE_ROOMS } from '../content/room-map.content';
import { INTERACTIVE_FIXTURE_BY_ROOM } from '../content/house-lights.content';
import type { HouseHotspot, HouseRoom, HouseRoomId } from '../models/our-home.model';
import { createUnifiedHouse, type HouseViewMode, type UnifiedHouseRuntime } from './create-unified-house';

interface ProjectedHotspot {
  readonly left: number;
  readonly top: number;
  readonly visible: boolean;
}

function createWarmStudioEnvironment(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (context) {
    const sky = context.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, '#384055');
    sky.addColorStop(.42, '#b48a7c');
    sky.addColorStop(.72, '#f3d5b2');
    sky.addColorStop(1, '#6b514e');
    context.fillStyle = sky;
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (const panel of [
      { x: .25, y: .48, color: '#fff0cf' },
      { x: .74, y: .42, color: '#ffd69a' },
      { x: .93, y: .54, color: '#f7c783' }
    ]) {
      const light = context.createRadialGradient(
        canvas.width * panel.x, canvas.height * panel.y, 12,
        canvas.width * panel.x, canvas.height * panel.y, canvas.width * .18
      );
      light.addColorStop(0, `${panel.color}26`);
      light.addColorStop(.42, `${panel.color}14`);
      light.addColorStop(1, `${panel.color}00`);
      context.fillStyle = light;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
  }
  const environment = new THREE.CanvasTexture(canvas);
  environment.colorSpace = THREE.SRGBColorSpace;
  environment.mapping = THREE.EquirectangularReflectionMapping;
  environment.generateMipmaps = true;
  environment.minFilter = THREE.LinearMipmapLinearFilter;
  return environment;
}

@Component({
  selector: 'app-house-scene',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="house-scene" [class.is-reduced-motion]="reducedMotion">
    <section #stage class="scene-stage" [class]="'scene-stage mood-' + mood + (reducedMotion ? ' is-reduced-motion' : '') + (lampOn ? '' : ' is-lamp-off') + (room.id === 'entrance' && introStage === 'welcome' ? ' is-welcome' : '') + (room.id === 'entrance' && introStage === 'story' ? ' is-waking' : '')" [attr.data-room-id]="room.id" data-world-model="connected-house" [attr.data-house-instance-id]="houseInstanceId()" [attr.data-focus-room]="room.id" [attr.data-view-mode]="viewMode()" [attr.data-render-status]="renderStatus()" [attr.data-view-degrees]="viewDegrees()" [attr.aria-label]="room.title">
      <canvas
        #canvas
        class="house-canvas"
        [class.is-hidden]="renderStatus() !== 'ready'"
        data-world-model="connected-house"
        aria-hidden="true"
        (pointerdown)="onCanvasPointerDown($event)"
        (pointerup)="onCanvasPointerUp($event)"
        (pointercancel)="clearCanvasPointer()"
      ></canvas>
      @if (renderStatus() !== 'ready') {
        @if (!failedArtworkRooms().has(room.id)) {
          <img class="room-art" [attr.data-room-art]="room.id" [src]="artworkPath(room.id)" alt="" aria-hidden="true" draggable="false" fetchpriority="high" decoding="async" (load)="animateArtwork($event)" (error)="onArtworkError(room.id)">
        } @else {
          <div class="scene-fallback" aria-hidden="true"><span class="fallback-moon">☾</span><span class="fallback-home">⌂</span><span class="fallback-title">{{ room.title }}</span><span class="fallback-note">Một góc nhỏ dành cho chúng mình</span></div>
        }
      }
      @if (renderStatus() === 'ready') {
        <div class="scene-hotspots" aria-hidden="true">
          @for (hotspot of room.hotspots; track hotspot.id) {
            @let projection = hotspotProjection()[hotspot.id];
            @if (projection?.visible) {
              <span class="hotspot" [style.left.%]="projection.left" [style.top.%]="projection.top">
                <span class="hotspot-icon">{{ hotspot.icon }}</span><span class="hotspot-label">{{ hotspot.visualLabel }}</span>
              </span>
            }
          }
        </div>
        <div class="view-controls" aria-label="Điều khiển góc nhìn 3D">
          <div class="mode-buttons" role="group" aria-label="Chế độ xem ngôi nhà">
            <button class="view-button mode-button" type="button" data-view-mode="focus" [attr.aria-pressed]="viewMode() === 'focus' || viewMode() === 'reference'" (click)="focusRoom()">Phòng này</button>
            <button class="view-button mode-button" type="button" data-view-mode="overview" [attr.aria-pressed]="viewMode() === 'overview'" (click)="showOverview()">Toàn nhà</button>
            <button class="view-button mode-button" type="button" data-view-mode="exterior" [attr.aria-pressed]="viewMode() === 'exterior'" (click)="showExterior()">Ngoài nhà</button>
          </div>
          <div class="rotate-buttons">
            <button class="view-button" type="button" aria-label="Đưa phòng về góc ảnh gốc" (click)="resetView()">↺</button>
            <button class="view-button" type="button" aria-label="Xoay ngôi nhà sang trái 45 độ" (click)="rotateBy(-45)">↶</button>
            <button class="view-button" type="button" aria-label="Xoay ngôi nhà sang phải 45 độ" (click)="rotateBy(45)">↷</button>
          </div>
        </div>
        @if (viewMode() === 'overview') {
          <nav class="house-minimap" aria-label="Sơ đồ nhà — chọn một phòng" data-house-minimap>
            <p class="minimap-title">Chọn phòng để ghé thăm</p>
            <svg class="minimap-edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path d="M50 86V55 M18 55H50 M50 55H82 M18 55V24 M18 24H50 M50 55V24" />
            </svg>
            @for (node of minimapNodes; track node.id) {
              <button
                class="minimap-node"
                type="button"
                [class.is-current]="node.id === room.id"
                [style.left.%]="node.x"
                [style.top.%]="node.y"
                [attr.data-minimap-room]="node.id"
                [attr.aria-label]="'Đến ' + node.title"
                [attr.aria-current]="node.id === room.id ? 'location' : null"
                [title]="node.title"
                (click)="selectRoom(node.id)">
                <span class="minimap-icon" aria-hidden="true">{{ node.icon }}</span>
                <span class="minimap-label" aria-hidden="true">{{ node.label }}</span>
              </button>
            }
          </nav>
        }
      }
      <div class="scene-wash" aria-hidden="true"></div>
      <p class="scene-hint" aria-hidden="true">Kéo để xoay 360° · Chạm vào đồ vật để khám phá</p>
    </section>
    <nav class="scene-interactions" [attr.aria-label]="'Tương tác trong ' + room.title">
      @for (hotspot of room.hotspots; track hotspot.id) {
        <button class="interaction-button" type="button" [attr.data-hotspot-id]="hotspot.id" [attr.aria-label]="hotspot.label" (click)="activated.emit(hotspot)">
          <span aria-hidden="true">{{ hotspot.icon }}</span><span>{{ hotspot.visualLabel }}</span>
        </button>
      }
    </nav>
    </div>
  `,
  styleUrl: './house-scene.component.scss'
})
export class HouseSceneComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) room!: HouseRoom;
  @Input({ required: true }) mood: 'dawn' | 'day' | 'sunset' | 'night' = 'day';
  @Input() reducedMotion = false;
  @Input() lampOn = true;
  @Input() introStage: 'welcome' | 'story' | 'done' = 'done';
  @Output() readonly activated = new EventEmitter<HouseHotspot>();
  @Output() readonly roomSelected = new EventEmitter<HouseRoomId>();

  @ViewChild('canvas', { static: true }) private readonly canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('stage', { static: true }) private readonly stageRef!: ElementRef<HTMLElement>;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly contextLostListener = (event: Event): void => {
    event.preventDefault();
    this.fallBackToArtwork();
  };
  private suppressControlsChange = false;
  private readonly handleControlsChange = (): void => {
    if (this.suppressControlsChange) return;
    this.renderScene();
    this.updateHotspotProjection();
    this.updateRotationValue();
  };
  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private environmentTexture?: THREE.CanvasTexture;
  private hemisphereLight?: THREE.HemisphereLight;
  private keyLight?: THREE.DirectionalLight;
  private windowBounceLight?: THREE.DirectionalLight;
  private coolRimLight?: THREE.DirectionalLight;
  private camera?: THREE.OrthographicCamera;
  private controls?: OrbitControls;
  private house?: UnifiedHouseRuntime;
  private currentRoomId: HouseRoomId = 'entrance';
  private readonly focusPoses = new Map<HouseRoomId, { camera: THREE.Vector3; target: THREE.Vector3 }>();
  private overviewPose?: { camera: THREE.Vector3; target: THREE.Vector3 };
  private transitionFrame = 0;
  private transitionToken = 0;
  private resizeObserver?: ResizeObserver;
  private initializationTimer?: number;
  private shadowUpgradeTimer?: number;
  private viewInitialized = false;
  private initializationStarted = false;
  private pendingCanvasPointer?: { id: number; x: number; y: number };
  private disposed = false;
  private readonly vectorFallbackRooms = signal<ReadonlySet<HouseRoomId>>(new Set<HouseRoomId>(['entrance']));
  protected readonly failedArtworkRooms = signal<ReadonlySet<HouseRoomId>>(new Set());
  protected readonly renderStatus = signal<'starting' | 'ready' | 'fallback'>('starting');
  protected readonly hotspotProjection = signal<Readonly<Record<string, ProjectedHotspot>>>({});
  protected readonly viewDegrees = signal(0);
  protected readonly viewMode = signal<HouseViewMode>('focus');
  protected readonly houseInstanceId = signal('');
  protected readonly minimapNodes = [
    { id: 'bedroom', title: 'Phòng ngủ', label: 'Ngủ', icon: '☾', x: 18, y: 24 },
    { id: 'balcony', title: 'Ban công', label: 'Ban công', icon: '⌁', x: 50, y: 24 },
    { id: 'study', title: 'Góc học tập', label: 'Học', icon: '✎', x: 18, y: 55 },
    { id: 'living', title: 'Phòng khách', label: 'Khách', icon: '⌂', x: 50, y: 55 },
    { id: 'kitchen', title: 'Căn bếp', label: 'Bếp', icon: '♨', x: 82, y: 55 },
    { id: 'entrance', title: 'Hiên nhà', label: 'Hiên', icon: '⌂', x: 50, y: 86 }
  ] as const;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['introStage'] && this.viewInitialized && this.introStage !== 'welcome') {
      this.scheduleSceneInitialization();
    }
    if (changes['mood'] && this.scene) {
      this.applyMoodLighting();
      if (this.renderer) this.renderer.shadowMap.needsUpdate = true;
      this.renderScene();
    }
    if (changes['room'] && this.room) {
      if (this.house && !changes['room'].firstChange) this.saveCurrentPose();
      this.currentRoomId = this.room.id;
      if (this.renderer && this.scene && this.house) {
        if (this.house.zones.has(this.room.id)) {
          this.renderStatus.set('ready');
          this.focusRoom(this.room.id, false, false);
        } else {
          this.renderStatus.set('starting');
          void this.loadRoomAndFocus(this.room.id);
        }
      }
    }
    if (changes['lampOn'] && this.house && this.room) {
      const fixtureId = INTERACTIVE_FIXTURE_BY_ROOM[this.room.id];
      if (fixtureId) this.house.lights.setFixtureEnabled(fixtureId, this.lampOn);
      else this.house.setRoomLights(this.room.id, this.lampOn);
      this.renderScene();
    }
  }

  ngAfterViewInit(): void {
    this.canvasRef.nativeElement.addEventListener('webglcontextlost', this.contextLostListener);
    const windowRef = this.canvasRef.nativeElement.ownerDocument.defaultView;
    if (!windowRef) {
      this.fallBackToArtwork();
      return;
    }
    this.viewInitialized = true;
    this.scheduleSceneInitialization();
  }

  private scheduleSceneInitialization(): void {
    if (this.disposed || this.initializationStarted || this.initializationTimer !== undefined || this.introStage === 'welcome') return;
    const windowRef = this.canvasRef.nativeElement.ownerDocument.defaultView;
    if (!windowRef) {
      this.fallBackToArtwork();
      return;
    }
    this.initializationTimer = windowRef.setTimeout(() => {
      this.initializationTimer = undefined;
      this.initializationStarted = true;
      void this.initializeScene();
    }, 220);
  }

  private async initializeScene(): Promise<void> {
    if (this.disposed || !this.room) return;
    const canvas = this.canvasRef.nativeElement;
    try {
      const compactViewport = this.canvasRef.nativeElement.ownerDocument.defaultView?.matchMedia('(max-width: 700px)').matches ?? false;
      this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: compactViewport ? 'low-power' : 'high-performance' });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = .95;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.type = THREE.VSMShadowMap;
      const devicePixelRatio = this.canvasRef.nativeElement.ownerDocument.defaultView?.devicePixelRatio ?? 1;
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, compactViewport ? 1.25 : 1.5));
      this.renderer.setClearColor('#000000', 0);

      this.scene = new THREE.Scene();
      this.scene.background = null;
      this.environmentTexture = createWarmStudioEnvironment();
      this.scene.environment = this.environmentTexture;
      this.scene.environmentIntensity = .12;
      // A warm window bounce and a cooler fill preserve the reference's soft, photographic contrast.
      this.hemisphereLight = new THREE.HemisphereLight('#fff0df', '#503b42', .95);
      this.scene.add(this.hemisphereLight);
      this.keyLight = new THREE.DirectionalLight('#fff0dc', 1.55);
      this.keyLight.position.set(-1.6, 10, 4.3);
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(compactViewport ? 768 : 1024, compactViewport ? 768 : 1024);
      this.keyLight.shadow.camera.left = -13;
      this.keyLight.shadow.camera.right = 13;
      this.keyLight.shadow.camera.top = 12;
      this.keyLight.shadow.camera.bottom = -12;
      this.keyLight.shadow.camera.near = 0.5;
      this.keyLight.shadow.camera.far = 42;
      this.keyLight.shadow.camera.updateProjectionMatrix();
      this.keyLight.shadow.bias = -0.001;
      this.keyLight.shadow.normalBias = 0.025;
      this.keyLight.shadow.radius = 6;
      this.keyLight.shadow.blurSamples = compactViewport ? 5 : 8;
      this.scene.add(this.keyLight);
      this.windowBounceLight = new THREE.DirectionalLight('#ffd9b6', .34);
      this.windowBounceLight.position.set(7, 4, 2);
      this.scene.add(this.windowBounceLight);
      this.coolRimLight = new THREE.DirectionalLight('#bdcde3', .16);
      this.coolRimLight.position.set(-5, 3, -6);
      this.scene.add(this.coolRimLight);
      this.applyMoodLighting();

      this.camera = new THREE.OrthographicCamera(-4.65, 4.65, 4.65, -4.65, 0.1, 90);
      this.camera.position.set(0, 4.65, 9.0);
      this.controls = new OrbitControls(this.camera, canvas);
      this.controls.target.set(0, 1.05, 0);
      this.controls.enableDamping = false;
      this.controls.enablePan = false;
      this.controls.enableZoom = true;
      this.controls.minDistance = 6.2;
      this.controls.maxDistance = 15.5;
      this.controls.minZoom = 0.25;
      this.controls.maxZoom = 2.5;
      this.controls.minPolarAngle = 0.52;
      this.controls.maxPolarAngle = 1.42;
      this.controls.minAzimuthAngle = -Infinity;
      this.controls.maxAzimuthAngle = Infinity;
      this.controls.addEventListener('change', this.handleControlsChange);

      this.resizeObserver = new ResizeObserver(() => this.resizeRenderer());
      this.resizeObserver.observe(this.stageRef.nativeElement);
      const house = await createUnifiedHouse(this.lampOn, () => this.disposed, this.room.id);
      if (this.disposed) {
        house?.dispose();
        return;
      }
      if (!house) {
        this.fallBackToArtwork();
        return;
      }
      let activeRoomId = this.room.id;
      while (!house.zones.has(activeRoomId)) {
        const ready = await house.ensureRoom(activeRoomId, this.lampOn, () => this.disposed);
        if (!ready || this.disposed) {
          house.dispose();
          return;
        }
        activeRoomId = this.room.id;
      }
      this.house = house;
      this.houseInstanceId.set(house.root.uuid);
      this.currentRoomId = activeRoomId;
      this.scene.add(house.root);
      this.focusRoom(activeRoomId, true, false, true);
      this.renderStatus.set('ready');
      this.resizeRenderer();
      this.controls.update();
      this.renderScene();
      this.updateHotspotProjection();
      this.updateRotationValue();
      this.scheduleShadowUpgrade();
    } catch (error) {
      console.error('Our Home 3D scene initialization failed.', error);
      this.fallBackToArtwork();
    }
  }

  ngOnDestroy(): void {
    this.disposed = true;
    if (this.initializationTimer !== undefined) {
      this.canvasRef.nativeElement.ownerDocument.defaultView?.clearTimeout(this.initializationTimer);
      this.initializationTimer = undefined;
    }
    if (this.shadowUpgradeTimer !== undefined) {
      this.canvasRef.nativeElement.ownerDocument.defaultView?.clearTimeout(this.shadowUpgradeTimer);
      this.shadowUpgradeTimer = undefined;
    }
    this.resizeObserver?.disconnect();
    this.controls?.removeEventListener('change', this.handleControlsChange);
    this.controls?.dispose();
    if (this.transitionFrame) cancelAnimationFrame(this.transitionFrame);
    this.house?.dispose();
    this.house = undefined;
    this.renderer?.dispose();
    this.environmentTexture?.dispose();
    this.environmentTexture = undefined;
    this.hemisphereLight = undefined;
    this.keyLight = undefined;
    this.windowBounceLight = undefined;
    this.coolRimLight = undefined;
    this.canvasRef.nativeElement.removeEventListener('webglcontextlost', this.contextLostListener);
  }

  protected onCanvasPointerDown(event: PointerEvent): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    this.pendingCanvasPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  protected onCanvasPointerUp(event: PointerEvent): void {
    const start = this.pendingCanvasPointer;
    this.pendingCanvasPointer = undefined;
    if (!start || start.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) return;
    const canvas = this.canvasRef.nativeElement;
    const bounds = canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    this.pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
    if (!this.camera || !this.house) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects([...this.house.interactionTargets.values()], true);
    let target: THREE.Object3D | null = hits[0]?.object ?? null;
    while (target && !target.userData['hotspotId'] && !target.userData['portalId']) target = target.parent;
    const portalId = target?.userData['portalId'];
    if (typeof portalId === 'string') {
      const portal = this.house.portals.find((item) => item.id === portalId);
      const destination = portal?.from === this.room.id ? portal.to
        : portal?.to === this.room.id ? portal.from
          : this.viewMode() === 'overview' ? portal?.to : undefined;
      if (destination && destination !== this.room.id) this.roomSelected.emit(destination);
      return;
    }
    const hotspotId = target?.userData['hotspotId'];
    if (typeof hotspotId !== 'string') return;
    const roomId = target?.userData['roomId'] as HouseRoomId | undefined;
    if (roomId && roomId !== this.room.id) this.roomSelected.emit(roomId);
    const hotspot = this.roomsForHotspot(roomId ?? this.room.id).find((item) => item.id === hotspotId);
    if (hotspot) this.activated.emit(hotspot);
  }

  protected clearCanvasPointer(): void {
    this.pendingCanvasPointer = undefined;
  }

  protected rotateBy(degrees: number): void {
    if (!this.controls || !this.camera) return;
    const target = this.controls.target;
    const offset = this.camera.position.clone().sub(target);
    const distance = Math.sqrt(offset.lengthSq());
    const polar = Math.acos(THREE.MathUtils.clamp(offset.y / distance, -1, 1));
    const azimuth = this.controls.getAzimuthalAngle() + degrees * Math.PI / 180;
    const horizontalRadius = distance * Math.sin(polar);
    this.camera.position.set(
      target.x + horizontalRadius * Math.sin(azimuth),
      target.y + distance * Math.cos(polar),
      target.z + horizontalRadius * Math.cos(azimuth)
    );
    this.suppressControlsChange = true;
    try {
      this.controls.update();
    } finally {
      this.suppressControlsChange = false;
    }
    this.handleControlsChange();
  }

  protected focusRoom(roomId: HouseRoomId = this.room.id, immediate = false, saveCurrent = true, deferShadows = false): void {
    if (!this.house || !this.controls || !this.camera) return;
    if (saveCurrent) this.saveCurrentPose();
    if (this.renderer) {
      if (this.shadowUpgradeTimer !== undefined) {
        this.canvasRef.nativeElement.ownerDocument.defaultView?.clearTimeout(this.shadowUpgradeTimer);
        this.shadowUpgradeTimer = undefined;
      }
      this.renderer.shadowMap.enabled = !deferShadows;
      if (!deferShadows) this.renderer.shadowMap.needsUpdate = true;
    }
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 15.5;
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    const pose = this.focusPoses.get(roomId) ?? this.getRoomPose(roomId);
    this.viewMode.set('focus');
    this.house.setView('focus', roomId);
    this.applyMoodLighting();
    this.animateToPose(pose.camera, pose.target, immediate || this.reducedMotion);
    this.updateHotspotProjection();
  }

  protected showOverview(): void {
    if (!this.house || !this.controls || !this.camera) return;
    this.saveCurrentPose();
    void this.enterOverviewWhenReady(this.house, this.room.id);
  }

  protected showExterior(): void {
    if (!this.house || !this.controls || !this.camera) return;
    void this.enterExteriorWhenReady(this.house, this.room.id);
  }

  protected resetView(): void {
    if (!this.house || !this.controls || !this.camera) return;
    this.focusPoses.delete(this.room.id);
    if (this.renderer) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 15.5;
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    const pose = this.getRoomPose(this.room.id);
    this.viewMode.set('reference');
    this.house.setView('reference', this.room.id);
    this.applyMoodLighting();
    if (this.renderer) this.renderer.shadowMap.needsUpdate = true;
    this.animateToPose(pose.camera, pose.target, this.reducedMotion);
  }

  protected selectRoom(roomId: HouseRoomId): void {
    this.roomSelected.emit(roomId);
  }

  private async loadRoomAndFocus(roomId: HouseRoomId): Promise<void> {
    const house = this.house;
    if (!house) return;
    try {
      const ready = await house.ensureRoom(roomId, this.lampOn, () => this.disposed);
      if (!ready || this.disposed || this.house !== house || this.room.id !== roomId) return;
      this.renderStatus.set('ready');
      this.focusRoom(roomId, false, false);
    } catch {
      this.fallBackToArtwork();
    }
  }

  private async enterOverviewWhenReady(house: UnifiedHouseRuntime, roomId: HouseRoomId): Promise<void> {
    if (house.zones.size < this.minimapNodes.length) {
      this.renderStatus.set('starting');
      try {
        const ready = await house.ensureAllRooms(this.lampOn, () => this.disposed);
        if (!ready || this.disposed || this.house !== house || this.room.id !== roomId) return;
      } catch {
        this.fallBackToArtwork();
        return;
      }
      this.renderStatus.set('ready');
    }
    if (this.disposed || this.house !== house || this.room.id !== roomId || !this.controls || !this.camera) return;
    if (this.renderer) this.renderer.shadowMap.enabled = false;
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 72;
    this.camera.zoom = 0.46;
    this.camera.updateProjectionMatrix();
    this.viewMode.set('overview');
    house.setView('overview', roomId);
    this.applyMoodLighting();
    this.overviewPose ??= { camera: new THREE.Vector3(15.5, 27, 18), target: new THREE.Vector3(0, 0.6, 0) };
    this.animateToPose(this.overviewPose.camera, this.overviewPose.target, this.reducedMotion);
  }

  private async enterExteriorWhenReady(house: UnifiedHouseRuntime, roomId: HouseRoomId): Promise<void> {
    if (house.zones.size < this.minimapNodes.length) {
      this.renderStatus.set('starting');
      try {
        const ready = await house.ensureAllRooms(this.lampOn, () => this.disposed);
        if (!ready || this.disposed || this.house !== house || this.room.id !== roomId) return;
      } catch {
        this.fallBackToArtwork();
        return;
      }
      this.renderStatus.set('ready');
    }
    if (this.disposed || this.house !== house || this.room.id !== roomId || !this.controls || !this.camera) return;
    if (this.renderer) this.renderer.shadowMap.enabled = false;
    this.viewMode.set('exterior');
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 50;
    this.camera.zoom = 0.55;
    this.camera.updateProjectionMatrix();
    house.setView('exterior', roomId);
    this.applyMoodLighting();
    this.animateToPose(new THREE.Vector3(20, 18, 23), new THREE.Vector3(0, .7, 0), this.reducedMotion);
  }

  protected animateArtwork(event: Event): void {
    const image = event.currentTarget;
    if (!(image instanceof HTMLImageElement)) return;
    image.classList.remove('is-entering');
    if (this.reducedMotion) return;
    void image.offsetWidth;
    image.classList.add('is-entering');
  }

  protected artworkPath(roomId: HouseRoomId): string {
    const extension = this.vectorFallbackRooms().has(roomId) ? '.svg' : '-isometric.webp';
    return `our-home/rooms/${roomId}${extension}`;
  }

  protected onArtworkError(roomId: HouseRoomId): void {
    if (!this.vectorFallbackRooms().has(roomId)) {
      this.vectorFallbackRooms.update((rooms) => new Set(rooms).add(roomId));
      return;
    }
    this.failedArtworkRooms.update((rooms) => new Set(rooms).add(roomId));
  }

  private resizeRenderer(): void {
    if (!this.renderer || !this.camera || this.disposed) return;
    const bounds = this.stageRef.nativeElement.getBoundingClientRect();
    const width = Math.max(1, Math.round(bounds.width));
    const height = Math.max(1, Math.round(bounds.height));
    const viewHeight = 9.3;
    const halfWidth = viewHeight * (width / height) / 2;
    this.camera.left = -halfWidth;
    this.camera.right = halfWidth;
    this.camera.top = viewHeight / 2;
    this.camera.bottom = -viewHeight / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.renderScene();
    this.updateHotspotProjection();
  }

  private renderScene(): void {
    if (this.scene && this.camera && this.renderer && !this.disposed && this.renderStatus() !== 'fallback') {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private scheduleShadowUpgrade(): void {
    const windowRef = this.canvasRef.nativeElement.ownerDocument.defaultView;
    if (!windowRef || !this.renderer) return;
    this.shadowUpgradeTimer = windowRef.setTimeout(() => {
      this.shadowUpgradeTimer = undefined;
      if (this.disposed || !this.renderer || (this.viewMode() !== 'focus' && this.viewMode() !== 'reference')) return;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.needsUpdate = true;
      this.renderScene();
    }, 1200);
  }

  private updateHotspotProjection(anchors?: ReadonlyMap<string, THREE.Vector3>): void {
    if (!this.camera || !this.house || !this.room) return;
    const activeAnchors = anchors ?? this.house.anchors;
    if (!activeAnchors) return;
    this.camera.updateMatrixWorld(true);
    this.house.root.updateMatrixWorld(true);
    const projection: Record<string, ProjectedHotspot> = {};
    for (const hotspot of this.room.hotspots) {
      const anchor = activeAnchors.get(hotspot.id);
      if (!anchor) continue;
      const point = anchor.clone().project(this.camera);
      const left = (point.x + 1) * 50;
      const top = (1 - point.y) * 50;
      projection[hotspot.id] = {
        left,
        top,
        visible: point.z >= -1 && point.z <= 1 && left >= 4 && left <= 96 && top >= 7 && top <= 91
      };
    }
    this.hotspotProjection.set(projection);
  }

  private updateRotationValue(): void {
    if (!this.controls) return;
    const angle = this.controls.getAzimuthalAngle() * 180 / Math.PI;
    this.viewDegrees.set(((Math.round(angle) % 360) + 360) % 360);
  }

  private applyMoodLighting(): void {
    const presets = {
      dawn: { sky: '#f5c8a7', ground: '#573b45', hemisphere: .46, key: '#ffd2a0', keyIntensity: .68, bounce: '#ffc186', bounceIntensity: .16, rim: '#c2b8d0', rimIntensity: .06 },
      day: { sky: '#fff0df', ground: '#503b42', hemisphere: .52, key: '#fff0dc', keyIntensity: .78, bounce: '#ffd9b6', bounceIntensity: .15, rim: '#bdcde3', rimIntensity: .07 },
      sunset: { sky: '#e9b09d', ground: '#49313f', hemisphere: .4, key: '#ffc18f', keyIntensity: .6, bounce: '#f49b77', bounceIntensity: .15, rim: '#b6a3c1', rimIntensity: .055 },
      // Keep the night window cool while the room surfaces stay warmly lit like the reference.
      night: { sky: '#f3d5c1', ground: '#684d4d', hemisphere: .42, key: '#ffd2ac', keyIntensity: .46, bounce: '#ffb77e', bounceIntensity: .17, rim: '#a9b8dd', rimIntensity: .09 }
    } as const;
    const referenceMoods: Readonly<Record<HouseRoomId, keyof typeof presets>> = {
      entrance: 'sunset', living: 'sunset', kitchen: 'day', study: 'night', bedroom: 'night', balcony: 'night'
    };
    const selectedMood = this.viewMode() === 'reference' ? referenceMoods[this.room.id] : this.mood;
    const mood = presets[selectedMood];
    if (!mood) return;
    if (this.hemisphereLight) {
      this.hemisphereLight.color.set(mood.sky);
      this.hemisphereLight.groundColor.set(mood.ground);
      this.hemisphereLight.intensity = mood.hemisphere;
    }
    if (this.keyLight) {
      this.keyLight.color.set(mood.key);
      this.keyLight.intensity = mood.keyIntensity;
    }
    if (this.windowBounceLight) {
      this.windowBounceLight.color.set(mood.bounce);
      this.windowBounceLight.intensity = mood.bounceIntensity;
    }
    if (this.coolRimLight) {
      this.coolRimLight.color.set(mood.rim);
      this.coolRimLight.intensity = mood.rimIntensity;
    }
  }

  private fallBackToArtwork(): void {
    if (this.renderStatus() === 'fallback') return;
    this.renderStatus.set('fallback');
    this.controls?.removeEventListener('change', this.handleControlsChange);
    this.controls?.dispose();
    this.controls = undefined;
    this.resizeObserver?.disconnect();
    this.house?.dispose();
    this.house = undefined;
    this.renderer?.dispose();
    this.renderer = undefined;
    this.environmentTexture?.dispose();
    this.environmentTexture = undefined;
    this.scene = undefined;
  }

  private roomsForHotspot(roomId: HouseRoomId): readonly HouseHotspot[] {
    const room = this.roomsForId(roomId);
    return room?.hotspots ?? [];
  }

  private roomsForId(roomId: HouseRoomId): HouseRoom | undefined {
    // HOUSE_ROOMS is passed as the current room plus all other room IDs are resolved in the static content import below.
    return this.allRooms.find((item) => item.id === roomId);
  }

  private readonly allRooms: readonly HouseRoom[] = HOUSE_ROOMS;

  private getRoomPose(roomId: HouseRoomId): { camera: THREE.Vector3; target: THREE.Vector3 } {
    const center = this.house?.zones.get(roomId)?.position ?? new THREE.Vector3();
    if (roomId === 'entrance') {
      const target = new THREE.Vector3(0, 1.55, 5.45);
      const camera = new THREE.Vector3(6.2, 8.4, 13.2);
      camera.sub(target).multiplyScalar(1.12).add(target);
      return { camera, target };
    }
    const offset: Readonly<Record<Exclude<HouseRoomId, 'entrance'>, readonly [number, number, number]>> = {
      living: [6.5, 6.2, 6.5], kitchen: [6.5, 6.2, 6.5], study: [6.5, 6.1, 6.5],
      bedroom: [6.5, 6.1, 6.5], balcony: [5.4, 6.3, 6.1]
    };
    const target = center.clone().add(new THREE.Vector3(0, 1.2, 0));
    const camera = center.clone().add(new THREE.Vector3(...offset[roomId]));
    camera.sub(target).multiplyScalar(1.16).add(target);
    return { camera, target };
  }

  private saveCurrentPose(): void {
    if (!this.camera || !this.controls || this.viewMode() !== 'focus') return;
    this.focusPoses.set(this.currentRoomId, { camera: this.camera.position.clone(), target: this.controls.target.clone() });
  }

  private animateToPose(cameraTarget: THREE.Vector3, lookTarget: THREE.Vector3, immediate: boolean): void {
    if (!this.camera || !this.controls) return;
    const token = ++this.transitionToken;
    if (this.transitionFrame) cancelAnimationFrame(this.transitionFrame);
    const startCamera = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const duration = immediate ? 0 : 360;
    const startTime = performance.now();
    const tick = (now: number): void => {
      if (token !== this.transitionToken || !this.camera || !this.controls || this.disposed) return;
      const progress = duration === 0 ? 1 : Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      this.camera.position.lerpVectors(startCamera, cameraTarget, eased);
      this.controls.target.lerpVectors(startTarget, lookTarget, eased);
      this.suppressControlsChange = true;
      try {
        this.controls.update();
      } finally {
        this.suppressControlsChange = false;
      }
      this.handleControlsChange();
      if (progress < 1) this.transitionFrame = requestAnimationFrame(tick);
      else this.transitionFrame = 0;
    };
    if (duration === 0) tick(startTime);
    else this.transitionFrame = requestAnimationFrame(tick);
  }

}
