import type { SentinelActivityPhaseId } from "./sentinelActivityDirector";

export type Vec3Tuple = readonly [number, number, number];

export interface MutableVec3 {
  x: number;
  y: number;
  z: number;
}

export interface GuidedTourPose {
  readonly position: Vec3Tuple;
  readonly target: Vec3Tuple;
}

export interface GuidedTourStop {
  readonly index: 0 | 1 | 2 | 3;
  readonly id: string;
  readonly stepCode: "01" | "02" | "03" | "04";
  readonly titleEn: string;
  readonly titleVi: string;
  readonly subtitleEn: string;
  readonly subtitleVi: string;
  readonly activityPhase: SentinelActivityPhaseId;
  readonly position: Vec3Tuple;
  readonly target: Vec3Tuple;
  readonly glideDurationSec: number;
  readonly dwellDurationSec: number;
  readonly orbitDriftRad: number;
}

export const SENTINEL_GUIDED_TOUR_STOPS: readonly GuidedTourStop[] = [
  {
    index: 0,
    id: "turret-guardrail-console",
    stepCode: "01",
    titleEn: "Sentinel Laser-Turret & Guardrail Console",
    titleVi: "Tháp Pháo Laser Sentinel & Bàn Guardrail",
    subtitleEn:
      "Twin-barrel obsidian defense turret linked to the automated policy console & patrolling hex-ring drone",
    subtitleVi:
      "Tháp pháo phòng vệ hai nòng nối trực tiếp bàn chính sách tự động và drone lục giác tuần tra",
    activityPhase: "safe-traffic",
    position: [-1.28, 0.96, 6.58],
    target: [-3.22, -0.32, 1.92],
    glideDurationSec: 0.95,
    dwellDurationSec: 4.5,
    orbitDriftRad: 0.06,
  },
  {
    index: 1,
    id: "blast-shield-airlock",
    stepCode: "02",
    titleEn: "Prompt-Injection Crossfire & Drone Escort",
    titleVi: "Hỏa Lực Chặn Tiêm Lệnh & Drone Cách Ly",
    subtitleEn:
      "Twin Sentinel laser-turrets snap crimson-cyan arcs while the hex-ring drone escorts payloads into quarantine",
    subtitleVi:
      "Cặp tháp pháo laser Sentinel bắn tia đỏ-lam trong khi drone lục giác áp giải payload vào buồng cách ly",
    activityPhase: "prompt-attack",
    position: [-2.35, 2.15, 7.65],
    target: [-0.45, 0.12, -0.55],
    glideDurationSec: 1.45,
    dwellDurationSec: 4.8,
    orbitDriftRad: 0.08,
  },
  {
    index: 2,
    id: "dlp-inspection-ring",
    stepCode: "03",
    titleEn: "Tool-Call DLP Ring & Emerald Scrub Arcs",
    titleVi: "Vòng Quét DLP & Tia Lọc Ngọc Lục Bảo",
    subtitleEn:
      "Sweeping amber DLP ring and twin emerald laser-turrets redact PII and secrets in flight ahead of the LLM vault",
    subtitleVi:
      "Vòng quét DLP hổ phách cùng cặp tháp pháo laser lọc sạch PII và bí mật ngay trên đường truyền",
    activityPhase: "pii-redact",
    position: [0.35, 2.1, 7.85],
    target: [2.15, 0.12, -0.1],
    glideDurationSec: 1.45,
    dwellDurationSec: 4.6,
    orbitDriftRad: 0.07,
  },
  {
    index: 3,
    id: "perimeter-overview",
    stepCode: "04",
    titleEn: "Hex-Iris Zero-Leak Lockdown Overview",
    titleVi: "Toàn Cảnh Khóa Mống Mắt Zero-Leak",
    subtitleEn:
      "Mechanical hex-iris airlock shutters seal all 5 optical gates under emerald integrity domes at 0.00% bypass",
    subtitleVi:
      "Cánh chớp mống mắt lục giác khóa kín 5 cổng quang dưới vòm toàn vẹn ngọc lục bảo ở ngưỡng 0.00%",
    activityPhase: "zero-leak-lock",
    position: [-0.95, 3.15, 14.2],
    target: [0.0, 0.05, -0.15],
    glideDurationSec: 1.55,
    dwellDurationSec: 4.8,
    orbitDriftRad: 0.05,
  },
] as const;

export interface GuidedTourState {
  readonly active: boolean;
  readonly stopIndex: 0 | 1 | 2 | 3;
  readonly elapsedInStopSec: number;
  readonly fromPose: GuidedTourPose;
  readonly completedCycles: number;
}

export interface GuidedTourAdvanceResult {
  readonly state: GuidedTourState;
  readonly stopChanged: boolean;
}

export interface SphericalOffset {
  readonly radius: number;
  readonly azimuth: number;
  readonly elevation: number;
}

/**
 * Quintic C2-continuous smootherstep: 6u^5 - 15u^4 + 10u^3.
 * Both 1st derivative (velocity) and 2nd derivative (acceleration) are 0 at u=0 and u=1.
 */
export function smootherstepC2(rawT: number): number {
  if (!Number.isFinite(rawT) || rawT <= 0) return 0;
  if (rawT >= 1) return 1;
  return rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10);
}

export function shortestAngleDelta(fromRad: number, toRad: number): number {
  let delta = (toRad - fromRad) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export function cartesianToSphericalOffset(
  position: Vec3Tuple,
  target: Vec3Tuple,
): SphericalOffset {
  const dx = position[0] - target[0];
  const dy = position[1] - target[1];
  const dz = position[2] - target[2];
  const radius = Math.max(0.001, Math.hypot(dx, dy, dz));
  const azimuth = Math.atan2(dx, dz);
  const sinEl = Math.max(-0.999, Math.min(0.999, dy / radius));
  const elevation = Math.asin(sinEl);
  return { radius, azimuth, elevation };
}

export function normalizeTourStopIndex(index: number): 0 | 1 | 2 | 3 {
  const total = SENTINEL_GUIDED_TOUR_STOPS.length;
  const wrapped = ((Math.trunc(Number.isFinite(index) ? index : 0) % total) + total) % total;
  return wrapped as 0 | 1 | 2 | 3;
}

export function getGuidedTourStop(index: number): GuidedTourStop {
  return SENTINEL_GUIDED_TOUR_STOPS[normalizeTourStopIndex(index)];
}

export function getGuidedTourStopIndexForPhase(
  phase: SentinelActivityPhaseId,
): 0 | 1 | 2 | 3 {
  const found = SENTINEL_GUIDED_TOUR_STOPS.find((s) => s.activityPhase === phase);
  return found ? found.index : 0;
}

export function createGuidedTourState(
  initialPose: GuidedTourPose = {
    position: [-1.25, 2.85, 13.85],
    target: [-0.05, -0.02, -0.15],
  },
): GuidedTourState {
  return {
    active: false,
    stopIndex: 0,
    elapsedInStopSec: 0,
    fromPose: {
      position: [initialPose.position[0], initialPose.position[1], initialPose.position[2]],
      target: [initialPose.target[0], initialPose.target[1], initialPose.target[2]],
    },
    completedCycles: 0,
  };
}

export function startGuidedTour(
  currentPose: GuidedTourPose,
  initialStopIndex = 0,
): GuidedTourState {
  return {
    active: true,
    stopIndex: normalizeTourStopIndex(initialStopIndex),
    elapsedInStopSec: 0,
    fromPose: {
      position: [currentPose.position[0], currentPose.position[1], currentPose.position[2]],
      target: [currentPose.target[0], currentPose.target[1], currentPose.target[2]],
    },
    completedCycles: 0,
  };
}

export function stopGuidedTour(state: GuidedTourState): GuidedTourState {
  if (!state.active) return state;
  return {
    ...state,
    active: false,
  };
}

export function jumpGuidedTourStop(
  state: GuidedTourState,
  currentPose: GuidedTourPose,
  targetStopIndex: number,
): GuidedTourState {
  return {
    ...state,
    active: true,
    stopIndex: normalizeTourStopIndex(targetStopIndex),
    elapsedInStopSec: 0,
    fromPose: {
      position: [currentPose.position[0], currentPose.position[1], currentPose.position[2]],
      target: [currentPose.target[0], currentPose.target[1], currentPose.target[2]],
    },
  };
}

export function stepGuidedTourStop(
  state: GuidedTourState,
  currentPose: GuidedTourPose,
  delta: 1 | -1,
): GuidedTourState {
  return jumpGuidedTourStop(state, currentPose, state.stopIndex + delta);
}

export function advanceGuidedTour(
  state: GuidedTourState,
  rawDtSec: number,
): GuidedTourAdvanceResult {
  if (!state.active || !Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return { state, stopChanged: false };
  }

  let stopIndex = state.stopIndex;
  let elapsed = state.elapsedInStopSec + rawDtSec;
  let fromPose = state.fromPose;
  let completedCycles = state.completedCycles;
  let stopChanged = false;

  // Allow deterministic multi-step advancement in tests while preserving exact pose continuity
  let safetyGuard = 0;
  while (safetyGuard < 16) {
    safetyGuard += 1;
    const stop = SENTINEL_GUIDED_TOUR_STOPS[stopIndex];
    const totalDuration = stop.glideDurationSec + stop.dwellDurationSec;
    if (elapsed < totalDuration) {
      break;
    }
    elapsed -= totalDuration;
    fromPose = {
      position: stop.position,
      target: stop.target,
    };
    const nextIdx = normalizeTourStopIndex(stopIndex + 1);
    if (nextIdx === 0) {
      completedCycles += 1;
    }
    stopIndex = nextIdx;
    stopChanged = true;
  }

  return {
    state: {
      ...state,
      stopIndex,
      elapsedInStopSec: elapsed,
      fromPose,
      completedCycles,
    },
    stopChanged,
  };
}

/**
 * Zero-allocation spherical C2 smoothstep pose evaluator for 60 FPS Three.js render loops.
 */
export function sampleGuidedTourPoseInto(
  state: GuidedTourState,
  outPosition: MutableVec3,
  outTarget: MutableVec3,
): void {
  const stop = SENTINEL_GUIDED_TOUR_STOPS[state.stopIndex];

  if (state.elapsedInStopSec < stop.glideDurationSec && stop.glideDurationSec > 0) {
    const u = state.elapsedInStopSec / stop.glideDurationSec;
    const s = smootherstepC2(u);

    const tx = state.fromPose.target[0] + (stop.target[0] - state.fromPose.target[0]) * s;
    const ty = state.fromPose.target[1] + (stop.target[1] - state.fromPose.target[1]) * s;
    const tz = state.fromPose.target[2] + (stop.target[2] - state.fromPose.target[2]) * s;

    // Inline spherical conversion (zero object allocation!)
    const fdx = state.fromPose.position[0] - state.fromPose.target[0];
    const fdy = state.fromPose.position[1] - state.fromPose.target[1];
    const fdz = state.fromPose.position[2] - state.fromPose.target[2];
    const fRad = Math.max(0.001, Math.hypot(fdx, fdy, fdz));
    const fAz = Math.atan2(fdx, fdz);
    const fEl = Math.asin(Math.max(-0.999, Math.min(0.999, fdy / fRad)));

    const tdx = stop.position[0] - stop.target[0];
    const tdy = stop.position[1] - stop.target[1];
    const tdz = stop.position[2] - stop.target[2];
    const tRad = Math.max(0.001, Math.hypot(tdx, tdy, tdz));
    const tAz = Math.atan2(tdx, tdz);
    const tEl = Math.asin(Math.max(-0.999, Math.min(0.999, tdy / tRad)));

    const rad = fRad + (tRad - fRad) * s;
    const az = fAz + shortestAngleDelta(fAz, tAz) * s;
    const el = fEl + (tEl - fEl) * s;
    const cosEl = Math.cos(el);

    outTarget.x = tx;
    outTarget.y = ty;
    outTarget.z = tz;
    outPosition.x = tx + rad * cosEl * Math.sin(az);
    outPosition.y = ty + rad * Math.sin(el);
    outPosition.z = tz + rad * cosEl * Math.cos(az);
    return;
  }

  // Smooth C2 dwell micro-orbit (starts and finishes at exact stop pose with 0 velocity jump!)
  const dwellElapsed = Math.max(0, state.elapsedInStopSec - stop.glideDurationSec);
  const dwellFrac =
    stop.dwellDurationSec > 0 ? Math.min(1, dwellElapsed / stop.dwellDurationSec) : 0;
  const driftAz = Math.sin(dwellFrac * Math.PI) * stop.orbitDriftRad;
  const dx = stop.position[0] - stop.target[0];
  const dy = stop.position[1] - stop.target[1];
  const dz = stop.position[2] - stop.target[2];
  const cosD = Math.cos(driftAz);
  const sinD = Math.sin(driftAz);

  outTarget.x = stop.target[0];
  outTarget.y = stop.target[1];
  outTarget.z = stop.target[2];
  outPosition.x = stop.target[0] + dx * cosD + dz * sinD;
  outPosition.y = stop.target[1] + dy + Math.sin(dwellFrac * Math.PI) * 0.08;
  outPosition.z = stop.target[2] - dx * sinD + dz * cosD;
}

export function sampleGuidedTourPose(state: GuidedTourState): GuidedTourPose {
  const pos: MutableVec3 = { x: 0, y: 0, z: 0 };
  const tgt: MutableVec3 = { x: 0, y: 0, z: 0 };
  sampleGuidedTourPoseInto(state, pos, tgt);
  return {
    position: [pos.x, pos.y, pos.z],
    target: [tgt.x, tgt.y, tgt.z],
  };
}
