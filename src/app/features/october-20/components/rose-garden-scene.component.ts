import { DOCUMENT } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  effect,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import {
  ACESFilmicToneMapping,
  OrthographicCamera,
  PCFSoftShadowMap,
  Scene,
  SRGBColorSpace,
  WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createGardenAnimations, type GardenAnimationController } from '../scene/garden-animations';
import { GardenInteractionPicker, type GardenHotspotSelection } from '../scene/garden-interactions';
import { createRoseGardenWorld, type RoseGardenWorldResult } from '../scene/rose-garden-world';

@Component({
  selector: 'app-rose-garden-scene',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #host class="rose-garden-stage" [attr.data-scene-state]="fallback() ? 'fallback' : ready() ? 'ready' : 'loading'">
      <canvas #canvas class="garden-canvas" tabindex="0" aria-label="Khu vườn 3D. Kéo để xoay, dùng hai ngón để di chuyển và thu phóng."></canvas>
      @if (!ready() && !fallback()) {
        <div class="scene-loading" role="status">Đang mở khu vườn dành cho Quỳnh…</div>
      }
      @if (fallback()) {
        <div class="garden-static-fallback" role="img" aria-label="Minh họa khu vườn quê Việt Nam mùa hè">
          <img src="october-20/01-sky.svg" alt="" aria-hidden="true">
          <img src="october-20/02-village.svg" alt="" aria-hidden="true">
          <img src="october-20/03-rice.svg" alt="" aria-hidden="true">
          <img src="october-20/04-river.svg" alt="" aria-hidden="true">
          <img src="october-20/05-foreground.svg" alt="" aria-hidden="true">
          <div class="fallback-note">
            <span class="fallback-heart" aria-hidden="true">♡</span>
            <strong>Khu vườn vẫn ở đây</strong>
            <span>Thiết bị chưa bật được chế độ 3D. Em vẫn có thể ngắm bức tranh quê nhà và đọc lại thư.</span>
          </div>
        </div>
      }
      <p class="scene-screen-reader-only" aria-live="polite">Đã tạo {{ roseCount() }} bông hồng đỏ và hồng phấn trong ba mức chi tiết.</p>
    </div>
  `,
  styleUrl: './rose-garden-scene.component.scss'
})
export class RoseGardenSceneComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas', { static: true }) private readonly canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('host', { static: true }) private readonly hostRef!: ElementRef<HTMLDivElement>;

  readonly reducedMotion = input(false);
  readonly paused = input(false);
  readonly hotspot = output<GardenHotspotSelection>();
  readonly readyEvent = output<void>();
  readonly fallbackEvent = output<void>();
  protected readonly ready = signal(false);
  protected readonly fallback = signal(false);
  protected readonly roseCount = signal(0);

  private readonly document = inject(DOCUMENT);
  private readonly rendererWindow = this.document.defaultView;
  private renderer?: WebGLRenderer;
  private scene?: Scene;
  private camera?: OrthographicCamera;
  private controls?: OrbitControls;
  private resizeObserver?: ResizeObserver;
  private picker?: GardenInteractionPicker;
  private animations?: GardenAnimationController;
  private world?: RoseGardenWorldResult;
  private frameHandle = 0;
  private lastFrameTime = 0;
  private elapsedSeconds = 0;
  private mobile = false;
  private destroyed = false;
  private initialCameraPosition = { x: 8, y: 12.5, z: 14.2 };
  private readonly initialCameraTarget = { x: 0, y: 1.15, z: 0.25 };
  private initialZoom = 2.3;
  constructor() {
    effect(() => {
      const reduced = this.reducedMotion();
      this.animations?.setReducedMotion(reduced);
      this.syncFrameLoop();
    });
    effect(() => {
      this.paused();
      this.syncFrameLoop();
    });
  }

  ngAfterViewInit(): void {
    this.initializeScene();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopFrameLoop();
    this.resizeObserver?.disconnect();
    this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvasRef.nativeElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.picker?.dispose();
    this.controls?.dispose();
    this.animations?.dispose();
    this.world?.dispose();

    this.disposeSceneResources();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer = undefined;
  }

  private disposeSceneResources(): void {
    if (this.scene) {
      const disposedGeometries = new Set<object>();
      const disposedMaterials = new Set<object>();
      const disposedTextures = new Set<object>();
      this.scene.traverse((object) => {
        const renderable = object as typeof object & { geometry?: { dispose: () => void }; material?: unknown };
        if (renderable.geometry && !disposedGeometries.has(renderable.geometry)) {
          disposedGeometries.add(renderable.geometry);
          renderable.geometry.dispose();
        }
        const materials = Array.isArray(renderable.material) ? renderable.material : renderable.material ? [renderable.material] : [];
        for (const candidate of materials) {
          if (!candidate || typeof candidate !== 'object' || disposedMaterials.has(candidate)) continue;
          disposedMaterials.add(candidate);
          const material = candidate as { dispose: () => void; [key: string]: unknown };
          for (const value of Object.values(material)) {
            if (value && typeof value === 'object' && 'isTexture' in value && 'dispose' in value) {
              const texture = value as { dispose: () => void };
              if (!disposedTextures.has(texture)) {
                disposedTextures.add(texture);
                texture.dispose();
              }
            }
          }
          material.dispose();
        }
      });
      this.scene.clear();
    }
  }

  resetView(): void {
    if (!this.camera || !this.controls) return;
    this.camera.position.set(this.initialCameraPosition.x, this.initialCameraPosition.y, this.initialCameraPosition.z);
    this.camera.zoom = this.initialZoom;
    this.camera.updateProjectionMatrix();
    this.controls.target.set(this.initialCameraTarget.x, this.initialCameraTarget.y, this.initialCameraTarget.z);
    this.controls.update();
    this.renderOnce();
  }

  showOverview(): void {
    if (!this.camera || !this.controls) return;
    this.camera.zoom = 0.83;
    this.camera.updateProjectionMatrix();
    this.controls.target.set(0, 0.85, -0.2);
    this.controls.update();
    this.renderOnce();
  }

  toggleLantern(): boolean | undefined {
    if (!this.world) return undefined;
    const next = !this.world.isNight();
    this.world.setNight(next);
    this.renderOnce();
    return next;
  }

  private initializeScene(): void {
    const canvas = this.canvasRef.nativeElement;
    const host = this.hostRef.nativeElement;
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!this.rendererWindow || !width || !height) {
      this.showFallback();
      return;
    }

    this.mobile = width < 740 || this.rendererWindow.matchMedia('(pointer: coarse)').matches;
    this.initialCameraPosition = this.mobile ? { x: 2.7, y: 10.7, z: 14.3 } : { x: 8, y: 12.5, z: 14.2 };
    this.initialZoom = 2.8;

    try {
      this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(this.rendererWindow.devicePixelRatio || 1, this.mobile ? 1.25 : 1.5));
      this.renderer.setSize(width, height, false);
      this.renderer.outputColorSpace = SRGBColorSpace;
      this.renderer.toneMapping = ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = PCFSoftShadowMap;

      this.scene = new Scene();
      this.camera = new OrthographicCamera(-7, 7, 7, -7, 0.1, 100);
      this.camera.position.set(this.initialCameraPosition.x, this.initialCameraPosition.y, this.initialCameraPosition.z);
      this.camera.zoom = this.initialZoom;
      this.updateCameraFrustum(width, height);
      this.camera.lookAt(this.initialCameraTarget.x, this.initialCameraTarget.y, this.initialCameraTarget.z);

      this.controls = new OrbitControls(this.camera, canvas);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.075;
      this.controls.enablePan = true;
      this.controls.screenSpacePanning = false;
      this.controls.minPolarAngle = 0.42;
      this.controls.maxPolarAngle = 1.18;
      this.controls.minZoom = 0.72;
      this.controls.maxZoom = 3.2;
      this.controls.target.set(this.initialCameraTarget.x, this.initialCameraTarget.y, this.initialCameraTarget.z);
      this.controls.addEventListener('change', this.onControlsChange);

      this.picker = new GardenInteractionPicker(canvas, this.camera, (selection) => {
        this.animations?.reactToHotspot(selection);
        this.hotspot.emit(selection);
      });
      this.world = createRoseGardenWorld(this.scene, this.picker, {
        mobile: this.mobile
      });
      this.roseCount.set(this.world.roses.count);
      this.animations = createGardenAnimations(this.scene, this.world);
      this.animations.setReducedMotion(this.reducedMotion());

      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(host);
      this.document.addEventListener('visibilitychange', this.onVisibilityChange);
      canvas.addEventListener('webglcontextlost', this.onContextLost);
      this.renderOnce();
      void this.world.fauna.ready.then(() => {
        if (this.destroyed || this.fallback()) return;
        this.renderOnce();
        this.ready.set(true);
        this.readyEvent.emit();
        this.syncFrameLoop();
      }).catch((error: unknown) => {
        if (this.destroyed || this.fallback()) return;
        console.error('[October 20 garden] Could not load the licensed garden fauna.', error);
        this.releasePartialScene();
        this.showFallback();
      });
    } catch {
      this.releasePartialScene();
      this.showFallback();
    }
  }

  private readonly onResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const host = this.hostRef.nativeElement;
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    this.mobile = width < 740 || Boolean(this.rendererWindow?.matchMedia('(pointer: coarse)').matches);
    this.renderer.setPixelRatio(Math.min(this.rendererWindow?.devicePixelRatio || 1, this.mobile ? 1.25 : 1.5));
    this.renderer.setSize(width, height, false);
    this.updateCameraFrustum(width, height);
    this.renderOnce();
  };

  private updateCameraFrustum(width: number, height: number): void {
    if (!this.camera) return;
    const aspect = width / height;
    const projectedWidth = this.mobile ? 13.1 : 17.5;
    const idealHeight = this.mobile ? 14.2 : 14.5;
    const viewHeight = Math.max(idealHeight, projectedWidth / aspect);
    this.camera.left = -viewHeight * aspect / 2;
    this.camera.right = viewHeight * aspect / 2;
    this.camera.top = viewHeight / 2;
    this.camera.bottom = -viewHeight / 2;
    this.camera.updateProjectionMatrix();
  }

  private readonly onControlsChange = (): void => {
    if (!this.controls || !this.camera) return;
    const target = this.controls.target;
    target.x = Math.max(-1.8, Math.min(1.8, target.x));
    target.y = Math.max(0.45, Math.min(1.6, target.y));
    target.z = Math.max(-2.3, Math.min(1.8, target.z));
    this.renderOnce();
  };

  private readonly onVisibilityChange = (): void => {
    this.syncFrameLoop();
    if (!this.document.hidden) this.renderOnce();
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    this.stopFrameLoop();
    this.showFallback();
  };

  private syncFrameLoop(): void {
    if (this.destroyed || !this.renderer || !this.rendererWindow) return;
    if (!this.ready() || this.paused() || this.reducedMotion() || this.document.hidden || this.fallback()) {
      this.stopFrameLoop();
      this.renderOnce();
      return;
    }
    if (!this.frameHandle) {
      this.lastFrameTime = 0;
      this.frameHandle = this.rendererWindow.requestAnimationFrame(this.renderFrame);
    }
  }

  private readonly renderFrame = (time: number): void => {
    if (!this.renderer || !this.scene || !this.camera || !this.rendererWindow) return;
    if (this.lastFrameTime && time - this.lastFrameTime < 1000 / 30) {
      this.frameHandle = this.rendererWindow.requestAnimationFrame(this.renderFrame);
      return;
    }
    const delta = this.lastFrameTime ? (time - this.lastFrameTime) / 1000 : 0;
    this.lastFrameTime = time;
    this.elapsedSeconds += Math.min(delta, 0.05);
    this.controls?.update();
    this.animations?.update(delta, this.elapsedSeconds);
    this.renderer.render(this.scene, this.camera);
    this.frameHandle = this.rendererWindow.requestAnimationFrame(this.renderFrame);
  };

  private stopFrameLoop(): void {
    if (this.frameHandle && this.rendererWindow) this.rendererWindow.cancelAnimationFrame(this.frameHandle);
    this.frameHandle = 0;
    this.lastFrameTime = 0;
  }

  private renderOnce(): void {
    if (this.renderer && this.scene && this.camera) this.renderer.render(this.scene, this.camera);
  }

  private showFallback(): void {
    if (this.fallback()) return;
    this.fallback.set(true);
    this.ready.set(false);
    this.fallbackEvent.emit();
  }

  private releasePartialScene(): void {
    this.resizeObserver?.disconnect();
    this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvasRef.nativeElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.picker?.dispose();
    this.controls?.dispose();
    this.world?.dispose();
    this.animations?.dispose();
    this.disposeSceneResources();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer = undefined;
    this.scene?.clear();
    this.scene = undefined;
    this.camera = undefined;
    this.controls = undefined;
    this.picker = undefined;
    this.world = undefined;
    this.animations = undefined;
  }
}
