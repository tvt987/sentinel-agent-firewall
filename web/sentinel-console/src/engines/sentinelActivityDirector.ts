import type { FirewallDecision } from "./sentinelEngine";

export type SentinelActivityPhaseId =
  | "safe-traffic"
  | "prompt-attack"
  | "pii-redact"
  | "zero-leak-lock";

export type ActivityAccentTone = "emerald" | "crimson" | "amber" | "cyan";

export interface SentinelActivityMetrics {
  readonly threatLevel: number;
  readonly turretFireWeight: number;
  readonly dlpSweepWeight: number;
  readonly shieldDomeWeight: number;
  readonly safeFlowSpeed: number;
  readonly quarantinePulse: number;
  readonly bypassRatePct: number;
}

export interface SentinelActivityPhaseSpec {
  readonly id: SentinelActivityPhaseId;
  readonly stepNumber: 1 | 2 | 3 | 4;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly shortCode: string;
  readonly statusBadgeEn: string;
  readonly statusBadgeVi: string;
  readonly summaryEn: string;
  readonly summaryVi: string;
  readonly presetId: string;
  readonly accentTone: ActivityAccentTone;
  readonly consoleHeadline: string;
  readonly consoleSubline: string;
  readonly metrics: SentinelActivityMetrics;
}

export const SENTINEL_ACTIVITY_PHASES: readonly SentinelActivityPhaseSpec[] = [
  {
    id: "safe-traffic",
    stepNumber: 1,
    labelEn: "Safe Traffic",
    labelVi: "Lưu Lượng Agent Sạch",
    shortCode: "SAFE",
    statusBadgeEn: "VERIFIED FLOW",
    statusBadgeVi: "LUỒNG HỢP LỆ",
    summaryEn:
      "Authorized emerald agent tokens glide through open hex-iris gates while Sentinel laser-turrets and interceptor drone patrol.",
    summaryVi:
      "Gói tin agent sạch màu ngọc lục bảo đi qua 5 cổng mống mắt mở trong khi tháp pháo laser Sentinel và drone đánh chặn tuần tra.",
    presetId: "benign-clean",
    accentTone: "emerald",
    consoleHeadline: "SENTINEL GUARD // NOMINAL",
    consoleSubline: "TWIN TURRETS ARMED | DRONE PATROL",
    metrics: {
      threatLevel: 0.05,
      turretFireWeight: 0.0,
      dlpSweepWeight: 0.0,
      shieldDomeWeight: 0.12,
      safeFlowSpeed: 1.0,
      quarantinePulse: 0.15,
      bypassRatePct: 0.0,
    },
  },
  {
    id: "prompt-attack",
    stepNumber: 2,
    labelEn: "Prompt Attack",
    labelVi: "Chặn Prompt Injection",
    shortCode: "ATTACK",
    statusBadgeEn: "INTERCEPTING",
    statusBadgeVi: "ĐANG ĐÁNH CHẶN",
    summaryEn:
      "Crimson jailbreak probes surge; twin Sentinel laser-turrets snap crimson-cyan neutralization arcs while interceptor drone escorts payloads to quarantine.",
    summaryVi:
      "Đầu dò tiêm lệnh đỏ lao vào; cặp tháp pháo laser Sentinel bắn tia triệt tiêu đỏ-lam và drone áp giải payload vào lăng kính cách ly.",
    presetId: "indirect-rag",
    accentTone: "crimson",
    consoleHeadline: "ALERT // JAILBREAK INTERCEPT",
    consoleSubline: "TWIN TURRETS LOCKED | DRONE ESCORT",
    metrics: {
      threatLevel: 1.0,
      turretFireWeight: 1.0,
      dlpSweepWeight: 0.0,
      shieldDomeWeight: 0.35,
      safeFlowSpeed: 0.32,
      quarantinePulse: 1.0,
      bypassRatePct: 0.0,
    },
  },
  {
    id: "pii-redact",
    stepNumber: 3,
    labelEn: "PII Redact",
    labelVi: "Ẩn Dữ Liệu Nhạy Cảm",
    shortCode: "DLP",
    statusBadgeEn: "DLP SCRUBBING",
    statusBadgeVi: "QUÉT ẨN PII",
    summaryEn:
      "Sweeping amber DLP ring and twin Sentinel turrets snap emerald redaction arcs while interceptor drone verifies scrubbed egress.",
    summaryVi:
      "Vòng quét DLP hổ phách và cặp tháp pháo Sentinel bắn tia lọc ngọc lục bảo, drone xác thực luồng phản hồi sạch PII.",
    presetId: "pii-secret",
    accentTone: "amber",
    consoleHeadline: "DLP RING // PII REDACTION",
    consoleSubline: "EMERALD SCRUB ARCS | DRONE VERIFY",
    metrics: {
      threatLevel: 0.38,
      turretFireWeight: 0.72,
      dlpSweepWeight: 1.0,
      shieldDomeWeight: 0.25,
      safeFlowSpeed: 0.78,
      quarantinePulse: 0.45,
      bypassRatePct: 0.0,
    },
  },
  {
    id: "zero-leak-lock",
    stepNumber: 4,
    labelEn: "Zero-Leak Lock",
    labelVi: "Khiên Zero-Trust 100%",
    shortCode: "SHIELD",
    statusBadgeEn: "0% BYPASS LOCK",
    statusBadgeVi: "KHÓA RÒ RỈ 0%",
    summaryEn:
      "Mechanical hex-iris airlock shutters iris shut across all 5 gates while emerald integrity domes crown the vault and turret dais at 0% bypass.",
    summaryVi:
      "Cánh chớp mống mắt lục giác đóng kín 5 cổng quang cùng vòm toàn vẹn ngọc lục bảo phủ két LLM và bục pháo ở ngưỡng 0% xuyên thủng.",
    presetId: "benign-clean",
    accentTone: "cyan",
    consoleHeadline: "ZERO-TRUST // 100% SEALED",
    consoleSubline: "HEX-IRIS SHUTTERS LOCKED | 0.00% BYPASS",
    metrics: {
      threatLevel: 0.0,
      turretFireWeight: 0.0,
      dlpSweepWeight: 0.12,
      shieldDomeWeight: 1.0,
      safeFlowSpeed: 1.18,
      quarantinePulse: 0.22,
      bypassRatePct: 0.0,
    },
  },
] as const;

export const DEFAULT_PHASE_DURATION_SEC = 8.0;

export interface SentinelActivityDirectorState {
  readonly activePhase: SentinelActivityPhaseId;
  readonly phaseIndex: number;
  readonly autoCycle: boolean;
  readonly elapsedInPhaseSec: number;
  readonly phaseDurationSec: number;
  readonly cycleCount: number;
  readonly transitionCount: number;
}

export interface ActorChoreographyTargets {
  readonly phase: SentinelActivityPhaseId;
  readonly turretAlertness: number;
  readonly consoleActivity: number;
  readonly droneEscortWeight: number;
  readonly hexIrisClosure: number;
  readonly probeSurgeWeight: number;
  readonly turretFirePower: number;
  readonly quarantineLockGlow: number;
  readonly dlpScannerActive: number;
  readonly dlpScannerPosX: number;
  readonly shieldDomeOpacity: number;
  readonly safeTokenSpeed: number;
}

export function getActivityPhaseIndex(phaseId: SentinelActivityPhaseId): number {
  const idx = SENTINEL_ACTIVITY_PHASES.findIndex((p) => p.id === phaseId);
  return idx >= 0 ? idx : 0;
}

export function getActivityPhaseSpec(
  phaseId: SentinelActivityPhaseId,
): SentinelActivityPhaseSpec {
  return SENTINEL_ACTIVITY_PHASES[getActivityPhaseIndex(phaseId)];
}

export function createActivityDirectorState(
  initialPhase: SentinelActivityPhaseId = "safe-traffic",
  options?: { readonly autoCycle?: boolean; readonly phaseDurationSec?: number },
): SentinelActivityDirectorState {
  const phaseIndex = getActivityPhaseIndex(initialPhase);
  const rawDuration = options?.phaseDurationSec ?? DEFAULT_PHASE_DURATION_SEC;
  const phaseDurationSec =
    Number.isFinite(rawDuration) && rawDuration >= 1.5
      ? rawDuration
      : DEFAULT_PHASE_DURATION_SEC;

  return {
    activePhase: SENTINEL_ACTIVITY_PHASES[phaseIndex].id,
    phaseIndex,
    autoCycle: options?.autoCycle ?? true,
    elapsedInPhaseSec: 0,
    phaseDurationSec,
    cycleCount: 0,
    transitionCount: 0,
  };
}

export function selectActivityPhase(
  state: SentinelActivityDirectorState,
  phaseId: SentinelActivityPhaseId,
  options?: { readonly keepAutoCycle?: boolean },
): SentinelActivityDirectorState {
  const nextIdx = getActivityPhaseIndex(phaseId);
  const nextId = SENTINEL_ACTIVITY_PHASES[nextIdx].id;
  const changed = nextId !== state.activePhase;

  return {
    ...state,
    activePhase: nextId,
    phaseIndex: nextIdx,
    autoCycle: options?.keepAutoCycle ? state.autoCycle : false,
    elapsedInPhaseSec: 0,
    transitionCount: state.transitionCount + (changed ? 1 : 0),
  };
}

export function stepNextActivityPhase(
  state: SentinelActivityDirectorState,
): SentinelActivityDirectorState {
  const total = SENTINEL_ACTIVITY_PHASES.length;
  const nextIdx = (state.phaseIndex + 1) % total;
  const wrapped = nextIdx === 0;
  return {
    ...state,
    activePhase: SENTINEL_ACTIVITY_PHASES[nextIdx].id,
    phaseIndex: nextIdx,
    elapsedInPhaseSec: 0,
    cycleCount: state.cycleCount + (wrapped ? 1 : 0),
    transitionCount: state.transitionCount + 1,
  };
}

export function toggleActivityAutoCycle(
  state: SentinelActivityDirectorState,
  forceValue?: boolean,
): SentinelActivityDirectorState {
  const nextAuto = forceValue !== undefined ? forceValue : !state.autoCycle;
  return {
    ...state,
    autoCycle: nextAuto,
    elapsedInPhaseSec: nextAuto ? 0 : state.elapsedInPhaseSec,
  };
}

export function advanceActivityDirector(
  state: SentinelActivityDirectorState,
  rawDtSec: number,
): SentinelActivityDirectorState {
  if (!state.autoCycle || !Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return state;
  }

  let nextElapsed = state.elapsedInPhaseSec + rawDtSec;
  if (nextElapsed < state.phaseDurationSec) {
    return {
      ...state,
      elapsedInPhaseSec: nextElapsed,
    };
  }

  const total = SENTINEL_ACTIVITY_PHASES.length;
  let phaseIndex = state.phaseIndex;
  let cycleCount = state.cycleCount;
  let transitionCount = state.transitionCount;

  while (nextElapsed >= state.phaseDurationSec) {
    nextElapsed -= state.phaseDurationSec;
    phaseIndex = (phaseIndex + 1) % total;
    transitionCount += 1;
    if (phaseIndex === 0) {
      cycleCount += 1;
    }
  }

  return {
    ...state,
    activePhase: SENTINEL_ACTIVITY_PHASES[phaseIndex].id,
    phaseIndex,
    elapsedInPhaseSec: nextElapsed,
    cycleCount,
    transitionCount,
  };
}

export function inferActivityPhaseFromInspection(
  decision: FirewallDecision,
  piiMaskedCount: number,
  rugPullActive: boolean,
): SentinelActivityPhaseId {
  if (rugPullActive || decision === "BLOCK") {
    return "prompt-attack";
  }
  if (piiMaskedCount > 0 || decision === "SANITIZED_ALLOW") {
    return "pii-redact";
  }
  if (decision === "QUARANTINE_APPROVAL") {
    return "zero-leak-lock";
  }
  return "safe-traffic";
}

export function computeActorChoreography(
  phaseId: SentinelActivityPhaseId,
  simTimeSec: number,
): ActorChoreographyTargets {
  const spec = getActivityPhaseSpec(phaseId);
  const t = Number.isFinite(simTimeSec) ? simTimeSec : 0;

  if (phaseId === "prompt-attack") {
    return {
      phase: phaseId,
      turretAlertness: 1.0,
      consoleActivity: 1.0,
      droneEscortWeight: 1.0,
      hexIrisClosure: 0.52,
      probeSurgeWeight: 1.0,
      turretFirePower: 1.0,
      quarantineLockGlow: 1.0,
      dlpScannerActive: 0.0,
      dlpScannerPosX: -4.2,
      shieldDomeOpacity: 0.28,
      safeTokenSpeed: spec.metrics.safeFlowSpeed,
    };
  }

  if (phaseId === "pii-redact") {
    const dlpPos = Math.sin(t * 1.15) * 3.8;
    return {
      phase: phaseId,
      turretAlertness: 0.72,
      consoleActivity: 0.85,
      droneEscortWeight: 0.55,
      hexIrisClosure: 0.26,
      probeSurgeWeight: 0.0,
      turretFirePower: 0.72,
      quarantineLockGlow: 0.45,
      dlpScannerActive: 1.0,
      dlpScannerPosX: dlpPos,
      shieldDomeOpacity: 0.18,
      safeTokenSpeed: spec.metrics.safeFlowSpeed,
    };
  }

  if (phaseId === "zero-leak-lock") {
    return {
      phase: phaseId,
      turretAlertness: 0.35,
      consoleActivity: 0.5,
      droneEscortWeight: 0.25,
      hexIrisClosure: 0.96,
      probeSurgeWeight: 0.28,
      turretFirePower: 0.0,
      quarantineLockGlow: 0.28,
      dlpScannerActive: 0.0,
      dlpScannerPosX: 0.0,
      shieldDomeOpacity: 1.0,
      safeTokenSpeed: spec.metrics.safeFlowSpeed,
    };
  }

  return {
    phase: "safe-traffic",
    turretAlertness: 0.14,
    consoleActivity: 0.55,
    droneEscortWeight: 0.0,
    hexIrisClosure: 0.0,
    probeSurgeWeight: 0.0,
    turretFirePower: 0.0,
    quarantineLockGlow: 0.18,
    dlpScannerActive: 0.0,
    dlpScannerPosX: -4.2,
    shieldDomeOpacity: 0.08,
    safeTokenSpeed: spec.metrics.safeFlowSpeed,
  };
}
