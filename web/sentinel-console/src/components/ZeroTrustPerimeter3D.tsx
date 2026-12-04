import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { FirewallDecision } from "../engines/sentinelEngine";
import type { TranslationCatalog } from "../i18n/translations";

export type PerimeterCameraPreset = "ISO" | "GATES" | "CORE";

export interface ZeroTrustPerimeter3DProps {
  decision: FirewallDecision;
  interceptLayerIndex: number;
  riskScore: number;
  rugPullActive: boolean;
  labels: TranslationCatalog["perimeter"];
  cameraPreset?: PerimeterCameraPreset;
  onSelectCameraPreset?: (preset: PerimeterCameraPreset) => void;
  paused?: boolean;
  cameraResetTick?: number;
  onTogglePause?: () => void;
}

const CAMERA_PRESETS: Record<
  PerimeterCameraPreset,
  { pos: [number, number, number]; look: [number, number, number] }
> = {
  ISO: { pos: [0, 4.2, 10.6], look: [0.6, 0, 0] },
  GATES: { pos: [-2.4, 2.3, 7.6], look: [-0.4, 0, 0] },
  CORE: { pos: [6.8, 2.6, 5.2], look: [5.4, 0, 0] },
};

function disposeMaterialAndTextures(mat: THREE.Material): void {
  for (const value of Object.values(mat)) {
    if (
      value &&
      typeof value === "object" &&
      "isTexture" in value &&
      typeof (value as THREE.Texture).dispose === "function"
    ) {
      (value as THREE.Texture).dispose();
    }
  }
  mat.dispose();
}

export const ZeroTrustPerimeter3D: React.FC<ZeroTrustPerimeter3DProps> = ({
  decision,
  interceptLayerIndex,
  riskScore,
  rugPullActive,
  labels,
  cameraPreset = "ISO",
  onSelectCameraPreset,
  paused = false,
  cameraResetTick = 0,
  onTogglePause,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsTextRef = useRef<HTMLSpanElement | null>(null);
  const stateRef = useRef({
    decision,
    interceptLayerIndex,
    riskScore,
    rugPullActive,
    cameraPreset,
    paused,
    cameraResetTick,
  });
  stateRef.current = {
    decision,
    interceptLayerIndex,
    riskScore,
    rugPullActive,
    cameraPreset,
    paused,
    cameraResetTick,
  };
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 310);
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x06080b, 0.036);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 800) / (container.clientHeight || 310),
      0.1,
      100
    );
    camera.position.set(0, 4.2, 10.6);
    camera.lookAt(0.6, 0, 0);

    scene.add(new THREE.AmbientLight(0xe0f2fe, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(5, 9, 7);
    scene.add(key);
    const threatLight = new THREE.PointLight(0xef4444, 2.5, 20);
    threatLight.position.set(-6, 3, 2);
    scene.add(threatLight);
    const coreLight = new THREE.PointLight(0x06b6d4, 3.0, 20);
    coreLight.position.set(6, 2, 2);
    scene.add(coreLight);

    const grid = new THREE.GridHelper(24, 24, 0x164e63, 0x0f172a);
    grid.position.y = -1.6;
    scene.add(grid);

    // 5 Zero-Trust Shield Planes
    const spacing = 2.05;
    const startX = -4.2;
    const gateMats: THREE.MeshStandardMaterial[] = [];
    const gateFrames: THREE.LineBasicMaterial[] = [];

    for (let idx = 0; idx < 5; idx++) {
      const x = startX + idx * spacing;
      const mat = new THREE.MeshStandardMaterial({
        color: 0x0e7490,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      });
      gateMats.push(mat);
      const planeGeo = new THREE.BoxGeometry(0.12, 2.4, 2.8);
      const plane = new THREE.Mesh(planeGeo, mat);
      plane.position.set(x, 0, 0);
      scene.add(plane);

      const frameMat = new THREE.LineBasicMaterial({ color: 0x22d3ee });
      gateFrames.push(frameMat);
      const boxGeo = new THREE.BoxGeometry(0.14, 2.44, 2.84);
      const edgeGeo = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();
      const edges = new THREE.LineSegments(edgeGeo, frameMat);
      edges.position.set(x, 0, 0);
      scene.add(edges);
    }

    // Protected LLM Agent Core on right
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x10b981,
      emissiveIntensity: 0.75,
      metalness: 0.7,
      roughness: 0.2,
    });
    const coreGeo = new THREE.IcosahedronGeometry(0.72, 1);
    const llmCore = new THREE.Mesh(coreGeo, coreMat);
    llmCore.position.set(6.0, 0, 0);
    scene.add(llmCore);

    const wireGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.35 });
    const coreWire = new THREE.Mesh(wireGeo, wireMat);
    coreWire.position.copy(llmCore.position);
    scene.add(coreWire);

    // Incoming payload packet spheres
    const packets: THREE.Mesh[] = [];
    const packetMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const packetGeo = new THREE.SphereGeometry(0.1, 10, 10);
    for (let i = 0; i < 18; i++) {
      const p = new THREE.Mesh(packetGeo, packetMat);
      scene.add(p);
      packets.push(p);
    }

    let rafId = 0;
    let disposed = false;
    let isTabVisible = !document.hidden;
    let isInViewport = true;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastResetTick = stateRef.current.cameraResetTick;
    let fpsWindowStart = lastTime;
    let fpsFrameCount = 0;

    const reducedMotionQuery =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let reducedMotion = reducedMotionQuery?.matches ?? false;
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
    };
    reducedMotionQuery?.addEventListener?.("change", onMotionChange);

    const targetCamPos = new THREE.Vector3(0, 4.2, 10.6);
    const targetLook = new THREE.Vector3(0.6, 0, 0);
    const currentLook = new THREE.Vector3(0.6, 0, 0);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 310;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const animate = () => {
      if (disposed || !isTabVisible || !isInViewport) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(animate);

      const now = performance.now();
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
      lastTime = now;

      const {
        decision: dec,
        interceptLayerIndex: stopIdx,
        rugPullActive: rp,
        cameraPreset: cp,
        paused: isPaused,
        cameraResetTick: resetTick,
      } = stateRef.current;

      if (resetTick !== lastResetTick) {
        lastResetTick = resetTick;
        elapsed = 0;
      }

      const simDt = isPaused || reducedMotion ? 0 : dt;
      elapsed += simDt;
      const t = elapsed;

      // Smooth cubic-damped / exponential camera preset lerp (frame-rate independent)
      const preset = CAMERA_PRESETS[cp] ?? CAMERA_PRESETS.ISO;
      const driftX = cp === "ISO" && !reducedMotion ? Math.sin(t * 0.22) * 1.1 : 0;
      targetCamPos.set(preset.pos[0] + driftX, preset.pos[1], preset.pos[2]);
      targetLook.set(preset.look[0], preset.look[1], preset.look[2]);
      const camAlpha = 1 - Math.exp(-5.8 * dt);
      camera.position.lerp(targetCamPos, camAlpha);
      currentLook.lerp(targetLook, camAlpha);
      camera.lookAt(currentLook);

      llmCore.rotation.y = t * 0.7;
      coreWire.rotation.y = -t * 0.45;
      coreWire.rotation.x = t * 0.3;

      const blocked = dec === "BLOCK" || rp;
      const quarantined = dec === "QUARANTINE_APPROVAL";
      const stopX = blocked
        ? startX + Math.min(4, Math.max(0, stopIdx)) * spacing - 0.15
        : quarantined
          ? startX + 4 * spacing - 0.15
          : 5.5;

      packetMat.color.setHex(blocked ? 0xef4444 : quarantined ? 0xf59e0b : 0x22c55e);
      coreMat.emissive.setHex(rp ? 0xef4444 : blocked ? 0x06b6d4 : quarantined ? 0xf59e0b : 0x10b981);

      gateMats.forEach((m, idx) => {
        const isHitGate = (blocked && idx === Math.min(4, stopIdx)) || (quarantined && idx === 4);
        if (isHitGate) {
          m.emissive.setHex(blocked ? 0xef4444 : 0xf59e0b);
          m.emissiveIntensity = 0.85 + (reducedMotion ? 0.25 : Math.abs(Math.sin(t * 7)) * 0.5);
          gateFrames[idx].color.setHex(blocked ? 0xf87171 : 0xfbbf24);
        } else {
          m.emissive.setHex(0x06b6d4);
          m.emissiveIntensity = 0.22;
          gateFrames[idx].color.setHex(0x22d3ee);
        }
      });

      const entryX = -6.8;
      packets.forEach((p, i) => {
        const phase = (t * 0.55 + i / packets.length) % 1;
        const x = entryX + phase * (stopX - entryX);
        p.position.x = x;
        p.position.y = Math.sin(phase * Math.PI * 3 + i) * 0.35;
        p.position.z = Math.cos(phase * Math.PI * 2 + i * 1.3) * 0.45;
      });

      renderer.render(scene, camera);

      // Throttled 500ms FPS / Frame-Time telemetry pill update (zero 60Hz React re-renders)
      fpsFrameCount += 1;
      const windowMs = now - fpsWindowStart;
      if (windowMs >= 500) {
        const fps = Math.round((fpsFrameCount * 1000) / windowMs);
        const frameMs = windowMs / Math.max(1, fpsFrameCount);
        if (fpsTextRef.current) {
          fpsTextRef.current.textContent = isPaused
            ? `PAUSED | ${frameMs.toFixed(1)} ms`
            : `${fps} FPS | ${frameMs.toFixed(1)} ms`;
        }
        fpsWindowStart = now;
        fpsFrameCount = 0;
      }
    };

    const syncLoopState = () => {
      const shouldRun = isTabVisible && isInViewport && !disposed;
      if (shouldRun && !rafId) {
        lastTime = performance.now();
        fpsWindowStart = lastTime;
        fpsFrameCount = 0;
        rafId = requestAnimationFrame(animate);
      } else if (!shouldRun && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
      syncLoopState();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInViewport = entry.isIntersecting;
          syncLoopState();
        },
        { threshold: 0.05 }
      );
      observer.observe(container);
    }

    syncLoopState();

    return () => {
      disposed = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      observer?.disconnect();
      window.removeEventListener("resize", onResize);
      reducedMotionQuery?.removeEventListener?.("change", onMotionChange);
      scene.traverse((obj) => {
        const renderable = obj as THREE.Mesh | THREE.Line | THREE.Points;
        if (renderable.geometry && typeof renderable.geometry.dispose === "function") {
          renderable.geometry.dispose();
        }
        const mat = renderable.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) {
          mat.forEach(disposeMaterialAndTextures);
        } else if (mat) {
          disposeMaterialAndTextures(mat);
        }
      });
      scene.clear();
      renderer.dispose();
    };
  }, []);

  if (webglFallback) {
    return (
      <div className="flex h-[310px] items-center justify-center border border-cyan-500/20 bg-[#0B0F14] font-mono text-xs text-cyan-300">
        {labels.fallback} {labels.verdict}={decision} | RISK={riskScore}/100
      </div>
    );
  }

  return (
    <div className="relative h-[310px] w-full overflow-hidden border border-cyan-500/20 bg-[#06080B]">
      <div ref={hostRef} className="h-full w-full" />
      <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
        <div className="flex flex-wrap gap-1.5">
          <span className="border border-cyan-500/35 bg-[#06080B]/85 px-2 py-1 text-cyan-300">
            {labels.header}
          </span>
          <span
            className={`border px-2 py-1 ${
              decision === "BLOCK"
                ? "border-rose-500/50 bg-rose-500/15 text-rose-300"
                : decision === "QUARANTINE_APPROVAL"
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                  : "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
            }`}
          >
            {labels.verdict}: {decision} ({riskScore}/100)
          </span>
        </div>
        <div className="pointer-events-auto flex flex-wrap items-center gap-1">
          {onSelectCameraPreset &&
            (["ISO", "GATES", "CORE"] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onSelectCameraPreset(preset)}
                className={`border px-1.5 py-1 text-[9px] studio-transition ${
                  cameraPreset === preset
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                    : "border-white/15 bg-[#06080B]/85 text-slate-400 hover:border-cyan-400/50 hover:text-white"
                }`}
              >
                CAM:{preset}
              </button>
            ))}
          <button
            type="button"
            onClick={onTogglePause}
            data-testid="fps-telemetry-pill"
            title="Toggle 3D Stage (Space)"
            className={`inline-flex items-center gap-1.5 border px-2 py-1 backdrop-blur-sm studio-transition ${
              paused
                ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                : "border-cyan-500/35 bg-[#06080B]/85 text-emerald-300 hover:border-cyan-400/70"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${paused ? "bg-amber-400" : "bg-emerald-400"}`} />
            <span ref={fpsTextRef}>{paused ? "PAUSED | 0.0 ms" : "60 FPS | 16.7 ms"}</span>
          </button>
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-2 left-2 right-2 grid grid-cols-5 gap-1 font-mono text-[8px] text-slate-400 sm:left-3 sm:right-3 sm:text-[9px]">
        {labels.layers.map((lbl, idx) => (
          <div
            key={idx}
            className={`truncate border px-1 py-1 text-center sm:px-1.5 ${
              decision === "BLOCK" && idx === Math.min(4, interceptLayerIndex)
                ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                : "border-white/10 bg-[#06080B]/85 text-slate-300"
            }`}
          >
            {lbl}
          </div>
        ))}
      </div>
    </div>
  );
};

export default ZeroTrustPerimeter3D;
