// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { resolveModulePreloadDependencies } from "../../../vite.config";
import {
  detectRenderTier,
  shouldEnablePostProcessing,
} from "../../graphics/studioStageRuntime";
import {
  SENTINEL_GUIDED_TOUR_STOPS,
  advanceGuidedTour,
  cartesianToSphericalOffset,
  createGuidedTourState,
  getGuidedTourStop,
  getGuidedTourStopIndexForPhase,
  jumpGuidedTourStop,
  sampleGuidedTourPose,
  sampleGuidedTourPoseInto,
  shortestAngleDelta,
  smootherstepC2,
  startGuidedTour,
  stepGuidedTourStop,
  stopGuidedTour,
} from "../sentinelGuidedTour";
import {
  createSentinelAudioFoley,
  type AudioContextLike,
  type AudioParamLike,
} from "../sentinelAudioFoley";

const WEB_ROOT = path.resolve(__dirname, "../../..");
const SRC_ROOT = path.join(WEB_ROOT, "src");

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue;
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function createMockAudioContext() {
  const events: string[] = [];
  let oscCount = 0;
  let gainCount = 0;
  let filterCount = 0;
  let closed = false;
  let suspendedCount = 0;
  let resumedCount = 0;

  const makeParam = (initial = 0): AudioParamLike => ({
    value: initial,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime(v: number) {
      this.value = v;
    },
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
    },
    cancelScheduledValues() {
      // no-op
    },
  });

  const ctx: AudioContextLike = {
    currentTime: 1.0,
    state: "running",
    destination: {
      connect() {
        return undefined;
      },
    },
    createGain() {
      gainCount += 1;
      const g = makeParam(1);
      return {
        gain: g,
        connect() {
          return undefined;
        },
        disconnect() {
          events.push("gain.disconnect");
        },
      };
    },
    createOscillator() {
      oscCount += 1;
      const id = oscCount;
      return {
        type: "sine",
        frequency: makeParam(440),
        connect() {
          return undefined;
        },
        disconnect() {
          events.push(`osc${id}.disconnect`);
        },
        start() {
          events.push(`osc${id}.start`);
        },
        stop() {
          events.push(`osc${id}.stop`);
        },
      };
    },
    createBiquadFilter() {
      filterCount += 1;
      return {
        type: "lowpass",
        frequency: makeParam(240),
        Q: makeParam(1),
        connect() {
          return undefined;
        },
        disconnect() {
          events.push("filter.disconnect");
        },
      };
    },
    async resume() {
      resumedCount += 1;
    },
    async suspend() {
      suspendedCount += 1;
    },
    async close() {
      closed = true;
    },
  };

  return {
    ctx,
    getStats: () => ({ oscCount, gainCount, filterCount, closed, suspendedCount, resumedCount, events }),
  };
}

function createMockWebGlContext(renderer: string, vendor: string): WebGL2RenderingContext {
  const debugExt = {
    UNMASKED_RENDERER_WEBGL: 0x9246,
    UNMASKED_VENDOR_WEBGL: 0x9245,
  };
  return {
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    getExtension: (name: string) => (name === "WEBGL_debug_renderer_info" ? debugExt : null),
    getParameter: (param: number) => {
      if (param === debugExt.UNMASKED_RENDERER_WEBGL || param === 0x1f01) return renderer;
      if (param === debugExt.UNMASKED_VENDOR_WEBGL || param === 0x1f00) return vendor;
      return "";
    },
  } as unknown as WebGL2RenderingContext;
}

describe("Wave 19G: Bundle Hygiene, Shadow Clamping, React Concurrency, Guided Tour & Procedural Audio Foley", () => {
  it("excludes lazy docs/workbench/postprocessing chunks from modulePreload and pins vite/preload-helper into react", () => {
    const sampleDeps = [
      "assets/react-abc.js",
      "assets/sentinel-core-def.js",
      "assets/ProjectDocsDrawer-111.js",
      "assets/workbench-deep-222.js",
      "assets/three-postprocessing-333.js",
      "assets/postprocessing-444.js",
      "assets/graphics-aaa-555.js",
      "assets/three-666.js",
    ];

    const htmlPreloads = resolveModulePreloadDependencies("index.html", sampleDeps, {
      hostId: "index.html",
      hostType: "html",
    });
    expect(htmlPreloads).toEqual(["assets/react-abc.js", "assets/sentinel-core-def.js"]);

    const jsPreloads = resolveModulePreloadDependencies("assets/graphics-aaa-555.js", sampleDeps, {
      hostId: "assets/graphics-aaa-555.js",
      hostType: "js",
    });
    expect(jsPreloads).toContain("assets/three-666.js");
    expect(jsPreloads).not.toContain("assets/ProjectDocsDrawer-111.js");
    expect(jsPreloads).not.toContain("assets/workbench-deep-222.js");
    expect(jsPreloads).not.toContain("assets/three-postprocessing-333.js");
    expect(jsPreloads).not.toContain("assets/postprocessing-444.js");

    const viteCfg = fs.readFileSync(path.join(WEB_ROOT, "vite.config.ts"), "utf-8");
    expect(viteCfg).toContain("resolveDependencies");
    expect(viteCfg).toContain('n.includes("vite/preload-helper")');
  });

  it("clamps shadow maps <= 1024 on discrete GPU, 512 BasicShadowMap on SwiftShader/integrated, and forbids static bloom & backdrop-filter", () => {
    const sw = detectRenderTier(null);
    expect(sw.tier).toBe("balanced-swiftshader");
    expect(sw.shadowMapSize).toBe(512);
    expect(sw.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(sw.shadowAutoUpdate).toBe(false);
    expect(shouldEnablePostProcessing(sw)).toBe(false);

    const swGl = detectRenderTier(
      createMockWebGlContext("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))", "Google Inc."),
    );
    expect(swGl.tier).toBe("balanced-swiftshader");
    expect(swGl.shadowMapSize).toBe(512);
    expect(swGl.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(shouldEnablePostProcessing(swGl)).toBe(false);

    const integrated = detectRenderTier(
      createMockWebGlContext("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)", "Google Inc. (Intel)"),
    );
    expect(integrated.tier).toBe("high-gpu");
    expect(integrated.isIntegratedGpu).toBe(true);
    expect(integrated.shadowMapSize).toBe(512);
    expect(integrated.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(shouldEnablePostProcessing(integrated)).toBe(false);

    const discrete = detectRenderTier(
      createMockWebGlContext("ANGLE (NVIDIA, NVIDIA GeForce RTX 4070)", "Google Inc. (NVIDIA)"),
    );
    expect(discrete.tier).toBe("high-gpu");
    expect(discrete.isIntegratedGpu).toBe(false);
    expect(discrete.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(discrete.shadowMapSize).toBe(1024);
    expect(shouldEnablePostProcessing(discrete)).toBe(true);

    const srcFiles = collectSourceFiles(SRC_ROOT);
    const staticPostImportRe =
      /import\s+[^;]*(?:EffectComposer|UnrealBloomPass|OutputPass)[^;]*from/;
    const externalAudioRe = /\.(?:mp3|wav|ogg|m4a|flac)\b/i;

    for (const file of srcFiles) {
      const text = fs.readFileSync(file, "utf-8");
      expect(staticPostImportRe.test(text), `Static bloom import in ${path.basename(file)}`).toBe(false);
      expect(text, `backdrop-filter in ${path.basename(file)}`).not.toContain("backdrop-filter");
      expect(text, `PointLight in ${path.basename(file)}`).not.toContain("PointLight");
      expect(externalAudioRe.test(text), `External audio ref in ${path.basename(file)}`).toBe(false);
    }
  });

  it("wraps non-urgent prompt/PII/policy/canary computations in useDeferredValue and startTransition", () => {
    for (const rel of [
      "App.tsx",
      "components/WorkbenchDeep.tsx",
      "components/PolicySandboxTab.tsx",
      "components/CanaryComplianceTab.tsx",
    ]) {
      const code = fs.readFileSync(path.join(SRC_ROOT, rel), "utf-8");
      expect(code, `${rel} missing useDeferredValue`).toContain("useDeferredValue");
      expect(code, `${rel} missing startTransition`).toContain("startTransition");
    }
  });

  it("evaluates C2 smoothstep spherical camera glides across all 4 Guided Tour stops cleanly", () => {
    expect(SENTINEL_GUIDED_TOUR_STOPS).toHaveLength(4);
    const emojiRe = /\p{Extended_Pictographic}/u;
    for (const stop of SENTINEL_GUIDED_TOUR_STOPS) {
      expect(stop.titleEn.length).toBeGreaterThan(8);
      expect(stop.titleVi.length).toBeGreaterThan(8);
      expect(stop.titleEn).not.toBe(stop.titleVi);
      expect(emojiRe.test(stop.titleEn)).toBe(false);
      expect(emojiRe.test(stop.titleVi)).toBe(false);
    }

    // C2 smootherstep boundary & smoothness checks
    expect(smootherstepC2(-0.5)).toBe(0);
    expect(smootherstepC2(0)).toBe(0);
    expect(smootherstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smootherstepC2(1)).toBe(1);
    expect(smootherstepC2(1.5)).toBe(1);
    expect(smootherstepC2(0.01)).toBeLessThan(0.0001); // zero slope + zero accel near 0
    expect(1 - smootherstepC2(0.99)).toBeLessThan(0.0001); // zero slope + zero accel near 1

    // Shortest angular delta across +/- PI wrap
    expect(shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 5);
    expect(shortestAngleDelta(-Math.PI + 0.1, Math.PI - 0.1)).toBeCloseTo(-0.2, 5);

    const origin = {
      position: [-1.25, 2.85, 13.85] as const,
      target: [-0.05, -0.02, -0.15] as const,
    };
    const idle = createGuidedTourState(origin);
    expect(idle.active).toBe(false);

    let tour = startGuidedTour(origin, 0);
    expect(tour.active).toBe(true);
    expect(tour.stopIndex).toBe(0);

    // At t=0 pose equals origin exactly
    const pose0 = sampleGuidedTourPose(tour);
    expect(pose0.position[0]).toBeCloseTo(origin.position[0], 4);
    expect(pose0.position[2]).toBeCloseTo(origin.position[2], 4);
    expect(pose0.target[0]).toBeCloseTo(origin.target[0], 4);

    // Mid-glide is strictly between origin and Stop 0
    const stop0 = getGuidedTourStop(0);
    const midRes = advanceGuidedTour(tour, stop0.glideDurationSec * 0.5);
    expect(midRes.stopChanged).toBe(false);
    const poseMid = sampleGuidedTourPose(midRes.state);
    expect(poseMid.target[0]).toBeCloseTo((origin.target[0] + stop0.target[0]) * 0.5, 4);

    // Zero-allocation evaluator matches allocating evaluator
    const outPos = { x: 0, y: 0, z: 0 };
    const outTgt = { x: 0, y: 0, z: 0 };
    sampleGuidedTourPoseInto(midRes.state, outPos, outTgt);
    expect(outPos.x).toBeCloseTo(poseMid.position[0], 6);
    expect(outTgt.z).toBeCloseTo(poseMid.target[2], 6);

    // Spherical offset roundtrip sanity
    const sph = cartesianToSphericalOffset(stop0.position, stop0.target);
    expect(sph.radius).toBeGreaterThan(2.5);

    // Advance across all 4 stops & wrap cycleCount
    let cur = tour;
    let transitions = 0;
    for (let s = 0; s < 4; s++) {
      const spec = getGuidedTourStop(cur.stopIndex);
      const next = advanceGuidedTour(cur, spec.glideDurationSec + spec.dwellDurationSec + 0.01);
      expect(next.stopChanged).toBe(true);
      transitions += 1;
      cur = next.state;
    }
    expect(transitions).toBe(4);
    expect(cur.stopIndex).toBe(0);
    expect(cur.completedCycles).toBe(1);

    // Manual jump, step, phase lookup & graceful cancellation
    expect(getGuidedTourStopIndexForPhase("prompt-attack")).toBe(1);
    expect(getGuidedTourStopIndexForPhase("pii-redact")).toBe(2);
    expect(getGuidedTourStopIndexForPhase("zero-leak-lock")).toBe(3);

    const jumped = jumpGuidedTourStop(cur, origin, 2);
    expect(jumped.stopIndex).toBe(2);
    const stepped = stepGuidedTourStop(jumped, origin, -1);
    expect(stepped.stopIndex).toBe(1);

    const cancelled = stopGuidedTour(stepped);
    expect(cancelled.active).toBe(false);
    expect(advanceGuidedTour(cancelled, 5.0).state).toBe(cancelled);
  });

  it("keeps procedural Web Audio foley muted by default with zero AudioContext, synthesizes cues on opt-in, auto-silences on pause, and handles missing AudioContext safely", () => {
    let factoryCalls = 0;
    const mock = createMockAudioContext();

    const engine = createSentinelAudioFoley({
      audioContextFactory: () => {
        factoryCalls += 1;
        return mock.ctx;
      },
      autoAttachLifecycle: false,
      scanTickIntervalMs: 60000,
    });

    // Strictly muted by default with ZERO AudioContext created
    expect(engine.isEnabled()).toBe(false);
    expect(engine.isAudible()).toBe(false);
    expect(engine.hasAudioContext()).toBe(false);
    expect(factoryCalls).toBe(0);

    // Calling cues while muted does NOT allocate AudioContext
    engine.setPhase("prompt-attack", true);
    engine.triggerVerdictCue("BLOCK");
    engine.triggerTourStopCue(1);
    expect(factoryCalls).toBe(0);

    // User clicks Sound toggle -> lazily creates context, bed oscillators + chime
    expect(engine.toggle()).toBe(true);
    expect(factoryCalls).toBe(1);
    expect(engine.isEnabled()).toBe(true);
    expect(engine.isAudible()).toBe(true);
    expect(engine.hasAudioContext()).toBe(true);

    const afterEnableOscs = mock.getStats().oscCount;
    expect(afterEnableOscs).toBeGreaterThanOrEqual(5); // 2 bed oscillators + 3-note allow chime

    // Phase transitions & verdict cues synthesize domain-authentic foley
    engine.setPhase("safe-traffic", true);
    engine.setPhase("prompt-attack", true);
    engine.setPhase("pii-redact", true);
    engine.setPhase("zero-leak-lock", true);
    engine.triggerVerdictCue("BLOCK", true);
    engine.triggerTourStopCue(2);
    expect(mock.getStats().oscCount).toBeGreaterThan(afterEnableOscs + 8);

    // Auto-silence when Docs opens / stage pauses
    engine.setSuspended(true);
    expect(engine.isEnabled()).toBe(true);
    expect(engine.isAudible()).toBe(false);
    const oscBeforeSuspendedCue = mock.getStats().oscCount;
    engine.triggerBlockPulse();
    expect(mock.getStats().oscCount).toBe(oscBeforeSuspendedCue);

    // Resume cleanly
    engine.setSuspended(false);
    expect(engine.isAudible()).toBe(true);

    // Dispose cleans up context cleanly and blocks further playback
    engine.dispose();
    expect(engine.isEnabled()).toBe(false);
    expect(engine.isAudible()).toBe(false);
    expect(mock.getStats().closed).toBe(true);
    expect(engine.setEnabled(true)).toBe(false);

    // Safe no-op fallback when AudioContext is absent
    const fallbackEngine = createSentinelAudioFoley({
      audioContextFactory: () => null,
      autoAttachLifecycle: false,
    });
    expect(fallbackEngine.setEnabled(true)).toBe(false);
    expect(fallbackEngine.isEnabled()).toBe(false);
    expect(fallbackEngine.hasAudioContext()).toBe(false);
    expect(() => {
      fallbackEngine.setPhase("prompt-attack");
      fallbackEngine.triggerBlockPulse();
      fallbackEngine.triggerAllowChime();
      fallbackEngine.triggerPolicyScanTick(true);
      fallbackEngine.dispose();
    }).not.toThrow();
  });
});
