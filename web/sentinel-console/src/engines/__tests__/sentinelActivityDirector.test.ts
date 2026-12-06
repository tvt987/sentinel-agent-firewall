// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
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

  it("computes unmistakable choreography targets for all 4 Living World phases", () => {
    const safe = computeActorChoreography("safe-traffic", 1.2);
    expect(safe.turretFirePower).toBe(0);
    expect(safe.probeSurgeWeight).toBe(0);
    expect(safe.dlpScannerActive).toBe(0);
    expect(safe.safeTokenSpeed).toBeGreaterThanOrEqual(1.0);

    const attack = computeActorChoreography("prompt-attack", 1.2);
    expect(attack.turretFirePower).toBe(1.0);
    expect(attack.probeSurgeWeight).toBe(1.0);
    expect(attack.quarantineLockGlow).toBe(1.0);
    expect(attack.analystAlertness).toBe(1.0);

    const piiA = computeActorChoreography("pii-redact", 0.0);
    const piiB = computeActorChoreography("pii-redact", 1.2);
    expect(piiA.dlpScannerActive).toBe(1.0);
    expect(piiB.dlpScannerPosX).not.toBeCloseTo(piiA.dlpScannerPosX, 2);

    const shield = computeActorChoreography("zero-leak-lock", 1.2);
    expect(shield.shieldDomeOpacity).toBe(1.0);
    expect(shield.analystVerifyGesture).toBe(1.0);
  });

  it("enforces zero PointLights, zero emojis, and back-tilted human hair craft in livingSentinelActors.ts", () => {
    const actorsSrc = fs.readFileSync(
      path.resolve(__dirname, "../../graphics/livingSentinelActors.ts"),
      "utf-8",
    );
    expect(actorsSrc).not.toContain("PointLight");
    expect(actorsSrc).not.toContain("clippingPlanes");
    expect(/\p{Extended_Pictographic}/u.test(actorsSrc)).toBe(false);
    // Hair crown dome is back-tilted so face/forehead stay 100% open
    expect(actorsSrc).toContain("crownHair.rotation.x = -0.62");
    expect(actorsSrc).toContain("Math.PI * 0.45");
  });
});
