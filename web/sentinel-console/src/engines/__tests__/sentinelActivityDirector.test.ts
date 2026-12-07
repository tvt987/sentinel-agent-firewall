// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PHASE_DURATION_SEC,
  SENTINEL_ACTIVITY_PHASES,
  advanceActivityDirector,
  computeActorChoreography,
  createActivityDirectorState,
  getActivityPhaseSpec,
  inferActivityPhaseFromInspection,
  selectActivityPhase,
  stepNextActivityPhase,
  toggleActivityAutoCycle,
} from "../sentinelActivityDirector";
import { ATTACK_PRESETS } from "../sentinelEngine";
import { DisposableRegistry } from "../../graphics/proceduralPbrFoundry";
import { createLivingSentinelActors } from "../../graphics/livingSentinelActors";

describe("Sentinel Living World Activity Director & Choreography Engine", () => {
  it("defines 4 ordered bilingual defense phases mapped to valid OWASP presets with zero emojis", () => {
    expect(SENTINEL_ACTIVITY_PHASES).toHaveLength(4);
    expect(SENTINEL_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      "safe-traffic",
      "prompt-attack",
      "pii-redact",
      "zero-leak-lock",
    ]);
    expect(SENTINEL_ACTIVITY_PHASES.map((p) => p.stepNumber)).toEqual([1, 2, 3, 4]);

    const presetIds = new Set(ATTACK_PRESETS.map((p) => p.id));
    const emojiRe = /\p{Extended_Pictographic}/u;

    for (const spec of SENTINEL_ACTIVITY_PHASES) {
      expect(presetIds.has(spec.presetId)).toBe(true);
      expect(spec.labelEn.trim().length).toBeGreaterThan(0);
      expect(spec.labelVi.trim().length).toBeGreaterThan(0);
      expect(spec.labelEn).not.toBe(spec.labelVi);
      expect(spec.metrics.bypassRatePct).toBe(0);
      expect(emojiRe.test(spec.labelEn)).toBe(false);
      expect(emojiRe.test(spec.labelVi)).toBe(false);
      expect(emojiRe.test(spec.summaryEn)).toBe(false);
      expect(emojiRe.test(spec.summaryVi)).toBe(false);
    }

    expect(getActivityPhaseSpec("prompt-attack").labelEn).toContain("Attack");
  });

  it("initializes cleanly with bounded duration and explicit phase support", () => {
    const def = createActivityDirectorState();
    expect(def.activePhase).toBe("safe-traffic");
    expect(def.phaseIndex).toBe(0);
    expect(def.autoCycle).toBe(true);
    expect(def.phaseDurationSec).toBe(DEFAULT_PHASE_DURATION_SEC);

    const custom = createActivityDirectorState("pii-redact", {
      autoCycle: false,
      phaseDurationSec: -5,
    });
    expect(custom.activePhase).toBe("pii-redact");
    expect(custom.phaseIndex).toBe(2);
    expect(custom.autoCycle).toBe(false);
    expect(custom.phaseDurationSec).toBe(DEFAULT_PHASE_DURATION_SEC);
  });

  it("switches phases cleanly via selectActivityPhase, pauses autoCycle by default, and tracks transitions", () => {
    const s0 = createActivityDirectorState("safe-traffic", { autoCycle: true });
    const s1 = selectActivityPhase(s0, "prompt-attack");
    expect(s1.activePhase).toBe("prompt-attack");
    expect(s1.phaseIndex).toBe(1);
    expect(s1.autoCycle).toBe(false);
    expect(s1.elapsedInPhaseSec).toBe(0);
    expect(s1.transitionCount).toBe(1);

    // Re-selecting same phase does not inflate transitionCount
    const s2 = selectActivityPhase(s1, "prompt-attack");
    expect(s2.transitionCount).toBe(1);

    // keepAutoCycle preserves running auto-cycle state
    const sAuto = toggleActivityAutoCycle(s2, true);
    const s3 = selectActivityPhase(sAuto, "zero-leak-lock", { keepAutoCycle: true });
    expect(s3.activePhase).toBe("zero-leak-lock");
    expect(s3.autoCycle).toBe(true);
    expect(s3.transitionCount).toBe(2);
  });

  it("advances seamlessly across all 4 phases on auto-cycle and wraps cycleCount accurately", () => {
    let st = createActivityDirectorState("safe-traffic", {
      autoCycle: true,
      phaseDurationSec: 4.0,
    });

    // Ignores invalid dt safely
    expect(advanceActivityDirector(st, 0)).toBe(st);
    expect(advanceActivityDirector(st, -2)).toBe(st);
    expect(advanceActivityDirector(st, Number.NaN)).toBe(st);

    // Stays in phase 1 before boundary
    st = advanceActivityDirector(st, 3.5);
    expect(st.activePhase).toBe("safe-traffic");
    expect(st.elapsedInPhaseSec).toBeCloseTo(3.5, 5);

    // Crosses into phase 2 (Prompt Attack)
    st = advanceActivityDirector(st, 1.0);
    expect(st.activePhase).toBe("prompt-attack");
    expect(st.elapsedInPhaseSec).toBeCloseTo(0.5, 5);
    expect(st.transitionCount).toBe(1);

    // Full wrap through phases 3 -> 4 -> back to 1
    st = advanceActivityDirector(st, 12.0);
    expect(st.activePhase).toBe("safe-traffic");
    expect(st.cycleCount).toBe(1);
    expect(st.transitionCount).toBe(4);

    // Frozen when autoCycle disabled
    const paused = toggleActivityAutoCycle(st, false);
    const afterWait = advanceActivityDirector(paused, 10.0);
    expect(afterWait).toBe(paused);
  });

  it("steps deterministically through phases via stepNextActivityPhase", () => {
    let st = createActivityDirectorState("safe-traffic");
    st = stepNextActivityPhase(st);
    expect(st.activePhase).toBe("prompt-attack");
    st = stepNextActivityPhase(st);
    expect(st.activePhase).toBe("pii-redact");
    st = stepNextActivityPhase(st);
    expect(st.activePhase).toBe("zero-leak-lock");
    st = stepNextActivityPhase(st);
    expect(st.activePhase).toBe("safe-traffic");
    expect(st.cycleCount).toBe(1);
  });

  it("maps firewall inspection verdicts to the matching Living World defense phase", () => {
    expect(inferActivityPhaseFromInspection("BLOCK", 0, false)).toBe("prompt-attack");
    expect(inferActivityPhaseFromInspection("ALLOW", 0, true)).toBe("prompt-attack");
    expect(inferActivityPhaseFromInspection("SANITIZED_ALLOW", 3, false)).toBe("pii-redact");
    expect(inferActivityPhaseFromInspection("ALLOW", 2, false)).toBe("pii-redact");
    expect(inferActivityPhaseFromInspection("QUARANTINE_APPROVAL", 0, false)).toBe("zero-leak-lock");
    expect(inferActivityPhaseFromInspection("ALLOW", 0, false)).toBe("safe-traffic");
  });

  it("computes unmistakable non-human defense hardware choreography targets for all 4 Living World phases", () => {
    const safe = computeActorChoreography("safe-traffic", 1.2);
    expect(safe.turretFirePower).toBe(0);
    expect(safe.probeSurgeWeight).toBe(0);
    expect(safe.dlpScannerActive).toBe(0);
    expect(safe.hexIrisClosure).toBe(0);
    expect(safe.droneEscortWeight).toBe(0);
    expect(safe.safeTokenSpeed).toBeGreaterThanOrEqual(1.0);

    const attack = computeActorChoreography("prompt-attack", 1.2);
    expect(attack.turretFirePower).toBe(1.0);
    expect(attack.probeSurgeWeight).toBe(1.0);
    expect(attack.quarantineLockGlow).toBe(1.0);
    expect(attack.turretAlertness).toBe(1.0);
    expect(attack.droneEscortWeight).toBe(1.0);
    expect(attack.hexIrisClosure).toBeGreaterThan(0.4);

    const piiA = computeActorChoreography("pii-redact", 0.0);
    const piiB = computeActorChoreography("pii-redact", 1.2);
    expect(piiA.dlpScannerActive).toBe(1.0);
    expect(piiA.turretFirePower).toBeGreaterThan(0.5);
    expect(piiA.droneEscortWeight).toBeGreaterThan(0.4);
    expect(piiB.dlpScannerPosX).not.toBeCloseTo(piiA.dlpScannerPosX, 2);

    const shield = computeActorChoreography("zero-leak-lock", 1.2);
    expect(shield.shieldDomeOpacity).toBe(1.0);
    expect(shield.hexIrisClosure).toBeGreaterThanOrEqual(0.95);
  });

  it("enforces Wave 21C non-human automated defense hardware (turrets, hex-ring drone, hex-iris shutters) with zero cartoon humans, zero PointLights, and zero emojis", () => {
    const actorsSrc = fs.readFileSync(
      path.resolve(__dirname, "../../graphics/livingSentinelActors.ts"),
      "utf-8",
    );
    const tourSrc = fs.readFileSync(
      path.resolve(__dirname, "../sentinelGuidedTour.ts"),
      "utf-8",
    );
    const stageSrc = fs.readFileSync(
      path.resolve(__dirname, "../../components/ZeroTrustPerimeter3D.tsx"),
      "utf-8",
    );

    expect(actorsSrc).not.toContain("PointLight");
    expect(actorsSrc).not.toContain("clippingPlanes");
    expect(/\p{Extended_Pictographic}/u.test(actorsSrc)).toBe(false);

    // Zero cartoon human figures or SOC Commander copy remain
    for (const forbidden of ["crownHair", "skinMat", "analystRoot", "soc-analyst"]) {
      expect(actorsSrc).not.toContain(forbidden);
      expect(stageSrc).not.toContain(forbidden);
    }
    expect(tourSrc).not.toContain("AI Security Commander");
    expect(tourSrc).not.toContain("SOC operator");
    expect(tourSrc).toContain("Sentinel Laser-Turret & Guardrail Console");
    expect(tourSrc).toContain("Tháp Pháo Laser Sentinel & Bàn Guardrail");

    // Context-authentic non-human defense actors verified
    expect(actorsSrc).toContain("buildSentinelDefenseTurret");
    expect(actorsSrc).toContain("buildQuarantineInterceptorDrone");
    expect(actorsSrc).toContain("createHexIrisBladeGeometry");
    expect(actorsSrc).toContain("irisBladeInstanced");
  });

  it("constructs and steps Wave 21C 3D defense hardware cleanly across all 4 choreography phases with 30 instanced hex-iris blades and 0 PointLights", () => {
    const scene = new THREE.Scene();
    const registry = new DisposableRegistry();
    const sharedMat = () => new THREE.MeshStandardMaterial({ color: 0x1e293b });
    const pickableTargets: THREE.Object3D[] = [];

    const actors = createLivingSentinelActors({
      scene,
      registry,
      materials: {
        carbonMat: sharedMat(),
        titaniumMat: sharedMat(),
        goldMat: sharedMat(),
        obsidianMat: sharedMat(),
      },
      pickableTargets,
      gateXs: [-5.4, -3.1, -0.8, 1.5, 3.8],
    });

    const pickIds = new Set(pickableTargets.map((obj) => obj.userData.pickId));
    expect(pickIds.has("guardrail-console")).toBe(true);
    expect(pickIds.has("interceptor-turret")).toBe(true);
    expect(pickIds.has("interceptor-drone")).toBe(true);
    expect(pickIds.has("quarantine-bay")).toBe(true);
    expect(pickIds.has("soc-analyst")).toBe(false);

    let instancedIrisCount = 0;
    let pointLightCount = 0;
    actors.root.traverse((obj) => {
      if (obj instanceof THREE.PointLight) pointLightCount += 1;
      if (obj instanceof THREE.InstancedMesh && obj.count === 30) instancedIrisCount += 1;
    });
    expect(pointLightCount).toBe(0);
    expect(instancedIrisCount).toBe(2); // 30 blades + 30 glowing inner seal edges

    for (const phase of ["safe-traffic", "prompt-attack", "pii-redact", "zero-leak-lock"] as const) {
      expect(() => {
        for (let step = 0; step < 5; step++) {
          actors.update({
            dt: 0.033,
            elapsedSec: step * 0.25 + 0.5,
            phase,
            floodBlend: phase === "pii-redact" ? 0.5 : 0.0,
            rugPullActive: false,
            blocked: phase === "prompt-attack",
            catchGateIndex: 2,
          });
        }
      }).not.toThrow();
    }

    registry.disposeAll();
  });
});
