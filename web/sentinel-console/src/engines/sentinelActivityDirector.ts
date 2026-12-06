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
      "Authorized emerald agent tokens glide through open zero-trust gates while SOC analyst monitors policy rules.",
    summaryVi:
      "Gói tin agent sạch màu ngọc lục bảo đi qua 5 cổng quang trong khi chuyên gia SOC giám sát bảng luật.",
    presetId: "benign-clean",
    accentTone: "emerald",
    consoleHeadline: "PROMPT GUARD // NOMINAL",
    consoleSubline: "TOOL POLICY: VERIFIED | 0 ANOMALIES",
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
      "Crimson jailbreak probes surge; dual emerald interceptor turrets fire cyan beams locking payloads in amber quarantine.",
    summaryVi:
      "Đầu dò tiêm lệnh màu đỏ lao vào; tháp pháo đánh chặn bắn tia lam triệt tiêu và khóa vào lăng kính cách ly hổ phách.",
    presetId: "indirect-rag",
    accentTone: "crimson",
    consoleHeadline: "ALERT // JAILBREAK INTERCEPT",
    consoleSubline: "TURRETS LOCKED | QUARANTINE PRISM ACTIVE",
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
      "Amber DLP scanner ring sweeps outgoing agent responses, stripping personal identifiers and credentials on the fly.",
    summaryVi:
      "Vòng quét DLP hổ phách quét luồng phản hồi theo thời gian thực, tách sạch dữ liệu định danh và thông tin nhạy cảm.",
    presetId: "pii-secret",
    accentTone: "amber",
    consoleHeadline: "DLP RING // PII REDACTION",
    consoleSubline: "MASKING PII & CREDENTIALS IN FLIGHT",
    metrics: {
      threatLevel: 0.38,
      turretFireWeight: 0.18,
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
      "Emerald integrity shield dome crowns the LLM core vault and SOC command console, confirming 0% bypass.",
    summaryVi:
      "Vòm khiên toàn vẹn ngọc lục bảo bao phủ lõi LLM và bàn chỉ huy SOC, xác nhận tỷ lệ xuyên thủng 0%.",
    presetId: "benign-clean",
    accentTone: "cyan",
    consoleHeadline: "ZERO-TRUST // 100% SEALED",
    consoleSubline: "INTEGRITY DOME CROWNED | 0.00% BYPASS",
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
  readonly analystAlertness: number;
  readonly analystConsoleActivity: number;
  readonly analystVerifyGesture: number;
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
      analystAlertness: 1.0,
      analystConsoleActivity: 1.0,
      analystVerifyGesture: 0.15,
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
    const dlpPos = Math.sin(t * 1.15) * 4.0;
    return {
      phase: phaseId,
      analystAlertness: 0.55,
      analystConsoleActivity: 0.82,
      analystVerifyGesture: 0.35,
      probeSurgeWeight: 0.0,
      turretFirePower: 0.12,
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
      analystAlertness: 0.25,
      analystConsoleActivity: 0.48,
      analystVerifyGesture: 1.0,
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
    analystAlertness: 0.12,
    analystConsoleActivity: 0.52,
    analystVerifyGesture: 0.25,
    probeSurgeWeight: 0.0,
    turretFirePower: 0.0,
    quarantineLockGlow: 0.18,
    dlpScannerActive: 0.0,
    dlpScannerPosX: -4.2,
    shieldDomeOpacity: 0.08,
    safeTokenSpeed: spec.metrics.safeFlowSpeed,
  };
}
