import * as THREE from 'three';
import { DisposableRegistry } from './proceduralPbrFoundry';

export type RenderTier = 'high-gpu' | 'balanced-swiftshader';
export type StageRenderMode = 'threejs' | 'webgl2-hybrid' | 'canvas2d-gpu';

export interface TvtStageMetrics {
  mode: StageRenderMode;
  sceneHasEnvironment: boolean;
  totalTriangles: number;
  drawCalls: number;
  activeCustomShaders: number;
  pbrTextureCount: number;
  hasShadows: boolean;
  hasRaycast: boolean;
  renderTier: RenderTier;
  fpsRolling: number;
  disposed: boolean;
}

declare global {
  interface Window {
    __TVT_STAGE_METRICS__?: TvtStageMetrics;
  }
}

export interface RenderTierProfile {
  readonly tier: RenderTier;
  readonly rendererString: string;
  readonly vendorString: string;
  readonly maxDpr: number;
  readonly shadowMapSize: number;
  readonly shadowMapType: THREE.ShadowMapType;
  readonly minFrameIntervalMs: number;
  readonly shadowAutoUpdate: boolean;
  readonly isIntegratedGpu: boolean;
  readonly allowPostProcessing: boolean;
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

const INTEGRATED_GPU_PATTERN =
  /intel|uhd|iris|radeon\s+graphics|radeon\(tm\)\s+vega|vega\s+\d|mali|adreno|powervr/i;

export function shouldEnablePostProcessing(profile: RenderTierProfile): boolean {
  return (
    profile.tier === 'high-gpu' &&
    !profile.isIntegratedGpu &&
    profile.allowPostProcessing
  );
}

export function detectRenderTier(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null,
): RenderTierProfile {
  let rendererString = 'unknown';
  let vendorString = 'unknown';

  if (gl) {
    try {
      const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugExt) {
        const rawRenderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
        const rawVendor = gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL);
        if (typeof rawRenderer === 'string') rendererString = rawRenderer;
        if (typeof rawVendor === 'string') vendorString = rawVendor;
      } else {
        const fallbackRenderer = gl.getParameter(gl.RENDERER);
        const fallbackVendor = gl.getParameter(gl.VENDOR);
        if (typeof fallbackRenderer === 'string') rendererString = fallbackRenderer;
        if (typeof fallbackVendor === 'string') vendorString = fallbackVendor;
      }
    } catch {
      // Defensive fallback if browser masks renderer info
    }
  }

  const isSoftware =
    !gl ||
    SOFTWARE_GPU_PATTERN.test(rendererString) ||
    SOFTWARE_GPU_PATTERN.test(vendorString);

  if (isSoftware) {
    return {
      tier: 'balanced-swiftshader',
      rendererString,
      vendorString,
      maxDpr: 1.0,
      shadowMapSize: 512,
      shadowMapType: THREE.BasicShadowMap,
      minFrameIntervalMs: 140,
      shadowAutoUpdate: false,
      isIntegratedGpu: false,
      allowPostProcessing: false,
    };
  }

  const isIntegratedGpu =
    INTEGRATED_GPU_PATTERN.test(rendererString) ||
    INTEGRATED_GPU_PATTERN.test(vendorString);

  return {
    tier: 'high-gpu',
    rendererString,
    vendorString,
    maxDpr: isIntegratedGpu ? 1.25 : 2,
    // Wave 19G: Clamp shadows <= 1024 on discrete GPU and 512 on integrated GPU
    shadowMapSize: isIntegratedGpu ? 512 : 1024,
    shadowMapType: isIntegratedGpu ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap,
    minFrameIntervalMs: 0,
    shadowAutoUpdate: true,
    isIntegratedGpu,
    allowPostProcessing: !isIntegratedGpu,
  };
}

export interface StageScratchPool {
  readonly vec3A: THREE.Vector3;
  readonly vec3B: THREE.Vector3;
  readonly vec3C: THREE.Vector3;
  readonly vec2A: THREE.Vector2;
  readonly mat4A: THREE.Matrix4;
  readonly quatA: THREE.Quaternion;
  readonly colorA: THREE.Color;
  readonly raycaster: THREE.Raycaster;
}

export function createScratchPool(): StageScratchPool {
  return {
    vec3A: new THREE.Vector3(),
    vec3B: new THREE.Vector3(),
    vec3C: new THREE.Vector3(),
    vec2A: new THREE.Vector2(),
    mat4A: new THREE.Matrix4(),
    quatA: new THREE.Quaternion(),
    colorA: new THREE.Color(),
    raycaster: new THREE.Raycaster(),
  };
}

export function clampDeltaTime(rawDtSeconds: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDtSeconds) || rawDtSeconds <= 0) return 0;
  return rawDtSeconds > maxDt ? maxDt : rawDtSeconds;
}

export function dampFactor(speed: number, dt: number): number {
  return 1 - Math.exp(-Math.max(0, speed) * Math.max(0, dt));
}

export function dampValue(current: number, target: number, speed: number, dt: number): number {
  return current + (target - current) * dampFactor(speed, dt);
}

const PBR_TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'bumpMap',
  'emissiveMap',
  'aoMap',
] as const;

function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  const index = geo.getIndex();
  if (index) return Math.floor(index.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

export function inspectSceneTelemetry(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  options: {
    readonly hasRaycast: boolean;
    readonly renderTier: RenderTier;
    readonly fpsRolling: number;
    readonly disposed: boolean;
    readonly mode?: StageRenderMode;
  },
): TvtStageMetrics {
  const uniqueShaders = new Set<string>();
  const uniqueTextures = new Set<string>();
  let walkedTriangles = 0;
  let sceneHasShadowCaster = false;

  if (scene.environment instanceof THREE.Texture) {
    uniqueTextures.add(scene.environment.uuid);
  }

  scene.traverse((obj) => {
    if (!obj.visible) return;
    if (obj instanceof THREE.Light && obj.castShadow) {
      sceneHasShadowCaster = true;
    }
    if (obj instanceof THREE.Mesh) {
      if (obj.castShadow || obj.receiveShadow) {
        sceneHasShadowCaster = true;
      }
      const geoTris = countGeometryTriangles(obj.geometry);
      walkedTriangles += obj instanceof THREE.InstancedMesh ? geoTris * obj.count : geoTris;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (mat instanceof THREE.ShaderMaterial || Boolean(mat.userData?.tvtCustomShader)) {
          const tag =
            typeof mat.userData?.tvtCustomShader === 'string'
              ? mat.userData.tvtCustomShader
              : mat.uuid;
          uniqueShaders.add(tag);
        }
        const record = mat as unknown as Record<string, unknown>;
        for (const slot of PBR_TEXTURE_SLOTS) {
          const tex = record[slot];
          if (tex instanceof THREE.Texture) {
            uniqueTextures.add(tex.uuid);
          }
        }
      }
    }
  });

  const infoTriangles = renderer.info.render.triangles;
  const infoCalls = renderer.info.render.calls;

  return {
    mode: options.mode ?? 'threejs',
    sceneHasEnvironment: scene.environment !== null && scene.environment !== undefined,
    totalTriangles: infoTriangles > 0 ? infoTriangles : walkedTriangles,
    drawCalls: infoCalls,
    activeCustomShaders: uniqueShaders.size,
    pbrTextureCount: uniqueTextures.size,
    hasShadows: renderer.shadowMap.enabled && sceneHasShadowCaster,
    hasRaycast: options.hasRaycast,
    renderTier: options.renderTier,
    fpsRolling: Math.round(options.fpsRolling * 10) / 10,
    disposed: options.disposed,
  };
}

export function publishStageMetrics(metrics: TvtStageMetrics): void {
  if (typeof window !== 'undefined') {
    window.__TVT_STAGE_METRICS__ = metrics;
  }
}

export interface StudioStageRuntimeOptions {
  readonly container: HTMLElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly hasRaycast?: boolean;
  readonly swiftshaderMinFrameIntervalMs?: number;
  readonly swiftshaderMaxDpr?: number;
  readonly onHudTick?: (fpsClamped: number, cpuMs: number, tier: RenderTier) => void;
  readonly onResize?: (width: number, height: number, dpr: number) => void;
}

export type StageFrameCallback = (
  dt: number,
  elapsedSec: number,
  scratch: StageScratchPool,
  wallDtSec: number,
) => void;

/**
 * Field-Hardened Wave 11 WebGL2 Stage Runtime:
 * - Rule 3: Real CPU render duration + warmup skip (2 frames) + strict <= 60 FPS clamp
 * - Rule 9 & 11: setTimeout-paced SwiftShader yielding (140ms) + zero rAF React setState
 * - Rule 10: preserveDrawingBuffer=false, shadowMap.autoUpdate=false on SW, WebGL2 fenceSync
 */
export class StudioStageRuntime {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly tierProfile: RenderTierProfile;
  public readonly registry = new DisposableRegistry();
  public readonly scratch: StageScratchPool = createScratchPool();

  private readonly swiftshaderMinFrameIntervalMs: number;
  private readonly swiftshaderMaxDpr: number;
  private readonly onHudTick?: (fpsClamped: number, cpuMs: number, tier: RenderTier) => void;
  private readonly onResizeCallback?: (width: number, height: number, dpr: number) => void;
  private activeTier: RenderTier;
  private hasRaycast: boolean;
  private rafId: number | null = null;
  private swTimerId: ReturnType<typeof setTimeout> | null = null;
  private frameCallback: StageFrameCallback | null = null;
  private lastTimestampMs = 0;
  private lastHudUpdateMs = 0;
  private elapsedSec = 0;
  private frameCounter = 0;
  private fpsEma = 60;
  private cpuMsEma = 2.4;
  private pendingSync: WebGLSync | null = null;
  private isDocumentHidden = false;
  private isInViewport = true;
  private isDisposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  // Wave 15 v2: Real-GPU Adaptive Smoothness
  private hwDprScale = 1.0;
  private isModalPaused = false;
  private resizeRafId: number | null = null;
  private scrollingUntilMs = 0;
  private hwSlowStreak = 0;

  public constructor(options: StudioStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.hasRaycast = options.hasRaycast ?? true;
    this.swiftshaderMinFrameIntervalMs = options.swiftshaderMinFrameIntervalMs ?? 140;
    this.swiftshaderMaxDpr = options.swiftshaderMaxDpr ?? 1.0;
    this.onHudTick = options.onHudTick;
    this.onResizeCallback = options.onResize;

    // Rule 10: preserveDrawingBuffer MUST be false
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });

    const gl = this.renderer.getContext();
    this.tierProfile = detectRenderTier(gl);
    this.activeTier = this.tierProfile.tier;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    // Wave 19G: Use lightweight BasicShadowMap on balanced-swiftshader / integrated GPU
    this.renderer.shadowMap.type =
      this.activeTier === 'high-gpu' ? this.tierProfile.shadowMapType : THREE.BasicShadowMap;
    // Rule 10: Disable per-frame shadow re-baking on balanced-swiftshader
    this.renderer.shadowMap.autoUpdate = this.activeTier === 'high-gpu';
    this.renderer.shadowMap.needsUpdate = true;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.container.replaceChildren(canvas);

    this.resize();
    this.attachLifecycleObservers();
  }

  public get renderTier(): RenderTier {
    return this.activeTier;
  }

  public invalidateShadows(): void {
    if (this.isDisposed) return;
    this.renderer.shadowMap.needsUpdate = true;
  }

  public resize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 960));
    const height = Math.max(1, Math.floor(rect.height || this.container.clientHeight || 620));
    const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const dpr =
      this.activeTier === 'high-gpu'
        ? Math.min(nativeDpr, this.tierProfile.maxDpr)
        : Math.min(nativeDpr, this.swiftshaderMaxDpr);

    const effectiveDpr =
      this.activeTier === 'high-gpu'
        ? Math.max(0.85, Math.min(dpr, this.isIntegratedHardwareGpu() ? 1.25 : 1.5) * this.hwDprScale)
        : dpr;
    this.renderer.setPixelRatio(effectiveDpr);
    // Squad 11F Section 0: setSize(w, h, false) so CSS 100%/100% never stretches
    this.renderer.setSize(width, height, false);
    this.invalidateShadows();

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.onResizeCallback?.(width, height, dpr);
  }

  public start(onFrame: StageFrameCallback): void {
    if (this.isDisposed) return;
    this.frameCallback = onFrame;
    this.lastTimestampMs = performance.now();
    this.lastHudUpdateMs = this.lastTimestampMs;
    this.scheduleNextFrame();
  }

  public publishTelemetrySnapshot(): TvtStageMetrics {
    const metrics = inspectSceneTelemetry(this.scene, this.renderer, {
      hasRaycast: this.hasRaycast,
      renderTier: this.activeTier,
      fpsRolling: Math.min(60, this.fpsEma),
      disposed: this.isDisposed,
      mode: 'threejs',
    });
    publishStageMetrics(metrics);
    return metrics;
  }

  private isIntegratedHardwareGpu(): boolean {
    return /intel|uhd|iris|radeon\s+graphics|radeon\(tm\)\s+vega|vega\s+\d|mali|adreno|powervr/i.test(
      this.tierProfile.rendererString || '',
    );
  }

  private readonly handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === this.isModalPaused) return;
    this.isModalPaused = paused;
    if (paused) {
      this.clearScheduledFrames();
    } else if (!this.isDisposed) {
      this.handleVisibilityChange();
    }
  };

  private stepDownHardwareQuality(): void {
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    const selfAny = this as unknown as { postProcessor?: { dispose(): void } | null };
    if (selfAny.postProcessor) {
      selfAny.postProcessor.dispose();
      selfAny.postProcessor = null;
      return;
    }
    const nextScale = this.hwDprScale > 0.86 ? 0.85 : this.hwDprScale > 0.73 ? 0.72 : this.hwDprScale;
    if (nextScale < this.hwDprScale) {
      this.hwDprScale = nextScale;
      this.resize();
    }
  }

  private readonly handleScrollBurst = (): void => {
    this.scrollingUntilMs = performance.now() + 220;
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.isDocumentHidden = document.hidden;
    if (!this.isDocumentHidden && this.isInViewport && this.frameCallback) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextFrame();
    } else if (this.isDocumentHidden) {
      this.clearScheduledFrames();
    }
  };

  private attachLifecycleObservers(): void {
    if (typeof document !== 'undefined') {
      this.isDocumentHidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.addEventListener('tvt:pause-bg-webgl', this.handleModalPause);
        window.addEventListener('wheel', this.handleScrollBurst, { passive: true });
        window.addEventListener('scroll', this.handleScrollBurst, { passive: true });
      }
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.resizeRafId !== null || this.isDisposed) return;
        this.resizeRafId = requestAnimationFrame(() => {
          this.resizeRafId = null;
          this.resize();
        });
      });
      this.resizeObserver.observe(this.container);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          this.isInViewport = entry.isIntersecting;
          if (this.isInViewport && !this.isDocumentHidden && this.frameCallback) {
            this.lastTimestampMs = performance.now();
            this.scheduleNextFrame();
          } else if (!this.isInViewport) {
            this.clearScheduledFrames();
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  private clearScheduledFrames(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.swTimerId !== null) {
      clearTimeout(this.swTimerId);
      this.swTimerId = null;
    }
  }

  private scheduleNextFrame(): void {
    if (this.isDisposed || this.rafId !== null || this.swTimerId !== null) return;
    if (this.activeTier === 'balanced-swiftshader' && this.frameCounter >= 2) {
      // Rule 11: Yield cleanly via setTimeout between paced SW frames so Chromium compositor stays responsive
      this.swTimerId = setTimeout(() => {
        this.swTimerId = null;
        if (!this.isDisposed && !this.isDocumentHidden && this.isInViewport) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, this.swiftshaderMinFrameIntervalMs);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private pollOrCreateWebGL2Fence(): boolean {
    if (this.activeTier !== 'balanced-swiftshader') return true;
    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) {
      return true;
    }
    if (this.pendingSync !== null) {
      const status = gl.clientWaitSync(this.pendingSync, 0, 0);
      if (status === gl.TIMEOUT_EXPIRED) {
        return false;
      }
      gl.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }
    return true;
  }

  private issueWebGL2Fence(): void {
    if (this.activeTier !== 'balanced-swiftshader') return;
    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) {
      return;
    }
    if (this.pendingSync !== null) {
      gl.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }
    this.pendingSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isDisposed || this.isModalPaused) return;
    if (this.frameCounter >= 2 && nowMs < this.scrollingUntilMs) {
      this.lastTimestampMs = nowMs;
      this.scheduleNextFrame();
      return;
    }
    if (this.isDisposed || this.isDocumentHidden || !this.isInViewport) return;

    if (!this.pollOrCreateWebGL2Fence()) {
      this.scheduleNextFrame();
      return;
    }

    const rawDtMs = nowMs - this.lastTimestampMs;
    this.lastTimestampMs = nowMs;
    if (this.activeTier === 'high-gpu' && this.frameCounter >= 6 && rawDtMs > 24 && rawDtMs < 400) {
      this.hwSlowStreak += 1;
      if (this.hwSlowStreak >= 6) {
        this.hwSlowStreak = 0;
        this.stepDownHardwareQuality();
      }
    } else if (this.hwSlowStreak > 0) {
      this.hwSlowStreak -= 1;
    }
    const dt = clampDeltaTime(rawDtMs * 0.001, 0.05);
    const wallDtSec = clampDeltaTime(rawDtMs * 0.001, 0.25);
    this.elapsedSec += dt;

    this.frameCallback?.(dt, this.elapsedSec, this.scratch, wallDtSec);

    const tRender0 = performance.now();
    this.renderer.render(this.scene, this.camera);
    this.issueWebGL2Fence();
    const cpuRenderMs = Math.max(0.2, performance.now() - tRender0);

    this.frameCounter += 1;

    // Brief #425 + Rule 3: Skip first 2 shader-compile warmup frames in FPS EMA
    if (this.frameCounter > 2) {
      this.cpuMsEma = this.cpuMsEma * 0.82 + cpuRenderMs * 0.18;
      const effectiveMs =
        this.activeTier === 'high-gpu' ? Math.max(rawDtMs, cpuRenderMs) : cpuRenderMs;
      const instantFps = Math.min(60, 1000 / Math.max(effectiveMs, 16.67));
      this.fpsEma = this.fpsEma * 0.8 + instantFps * 0.2;
    }

    if (
      this.frameCounter === 1 ||
      this.frameCounter === 3 ||
      this.frameCounter === 5 ||
      this.frameCounter % 90 === 0
    ) {
      this.publishTelemetrySnapshot();
    }

    if (this.onHudTick && (this.frameCounter === 3 || nowMs - this.lastHudUpdateMs >= 420)) {
      this.lastHudUpdateMs = nowMs;
      const displayFps = Math.min(60, Math.round(this.fpsEma));
      this.onHudTick(displayFps, this.cpuMsEma, this.activeTier);
    }

    this.scheduleNextFrame();
  };

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.clearScheduledFrames();

    const gl = this.renderer.getContext();
    if (
      this.pendingSync !== null &&
      typeof WebGL2RenderingContext !== 'undefined' &&
      gl instanceof WebGL2RenderingContext
    ) {
      gl.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPause);
        window.removeEventListener('wheel', this.handleScrollBurst);
        window.removeEventListener('scroll', this.handleScrollBurst);
      }
      if (this.resizeRafId !== null) {
        cancelAnimationFrame(this.resizeRafId);
        this.resizeRafId = null;
      }
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;

    this.registry.disposeAll();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          const record = mat as unknown as Record<string, unknown>;
          for (const slot of PBR_TEXTURE_SLOTS) {
            const tex = record[slot];
            if (tex instanceof THREE.Texture) {
              tex.dispose();
            }
          }
          mat.dispose();
        }
      }
    });

    this.scene.clear();
    this.renderer.dispose();
    const dom = this.renderer.domElement;
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }

    this.publishTelemetrySnapshot();
  }
}
