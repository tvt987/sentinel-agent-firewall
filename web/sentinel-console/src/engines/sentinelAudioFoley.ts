import type { FirewallDecision } from "./sentinelEngine";
import type { SentinelActivityPhaseId } from "./sentinelActivityDirector";

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
  cancelScheduledValues?(cancelTime: number): void;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): AudioNodeLike | void;
  disconnect?(): void;
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  readonly frequency: AudioParamLike;
  readonly Q: AudioParamLike;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  resume?(): Promise<void>;
  suspend?(): Promise<void>;
  close?(): Promise<void>;
}

export interface SentinelAudioFoleyOptions {
  readonly audioContextFactory?: () => AudioContextLike | null;
  readonly autoAttachLifecycle?: boolean;
  readonly scanTickIntervalMs?: number;
}

interface PhaseAcousticProfile {
  readonly bedFundamentalHz: number;
  readonly bedHarmonicHz: number;
  readonly bedCutoffHz: number;
  readonly bedGain: number;
  readonly scanTickHz: number;
}

const PHASE_ACOUSTIC_PROFILES: Record<SentinelActivityPhaseId, PhaseAcousticProfile> = {
  "safe-traffic": {
    bedFundamentalHz: 55.0,
    bedHarmonicHz: 110.0,
    bedCutoffHz: 210,
    bedGain: 0.028,
    scanTickHz: 1480,
  },
  "prompt-attack": {
    bedFundamentalHz: 65.41,
    bedHarmonicHz: 130.81,
    bedCutoffHz: 390,
    bedGain: 0.036,
    scanTickHz: 1760,
  },
  "pii-redact": {
    bedFundamentalHz: 58.27,
    bedHarmonicHz: 116.54,
    bedCutoffHz: 295,
    bedGain: 0.032,
    scanTickHz: 1620,
  },
  "zero-leak-lock": {
    bedFundamentalHz: 55.0,
    bedHarmonicHz: 164.81,
    bedCutoffHz: 245,
    bedGain: 0.026,
    scanTickHz: 1320,
  },
};

const TOUR_CUE_FREQUENCIES = [440.0, 523.25, 587.33, 659.25] as const;

function defaultAudioContextFactory(): AudioContextLike | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (typeof Ctor !== "function") return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function safeRamp(param: AudioParamLike, target: number, now: number, durationSec: number): void {
  try {
    param.cancelScheduledValues?.(now);
    param.setValueAtTime(Math.max(0.0001, param.value || 0.0001), now);
    param.linearRampToValueAtTime(Math.max(0.0001, target), now + Math.max(0.01, durationSec));
  } catch {
    // Safe fallback for minimal AudioParam implementations
  }
}

/**
 * Opt-In Procedural Web Audio AI Agent Firewall Perimeter Foley Engine.
 * - Muted by default; creates ZERO AudioContext until user explicitly opts in.
 * - 100% Web Audio synthesis ($0, zero external audio assets, strict CSP-safe).
 * - Auto-silences on tvt:pause-bg-webgl, document.hidden, Docs open, or dispose().
 */
export class SentinelAudioFoleyEngine {
  private readonly factory: () => AudioContextLike | null;
  private readonly scanTickIntervalMs: number;

  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private bedFilter: BiquadFilterNodeLike | null = null;
  private bedGain: GainNodeLike | null = null;
  private bedOscA: OscillatorNodeLike | null = null;
  private bedOscB: OscillatorNodeLike | null = null;

  private enabled = false;
  private externalSuspended = false;
  private documentHidden = false;
  private modalPaused = false;
  private disposed = false;
  private activePhase: SentinelActivityPhaseId = "safe-traffic";
  private scanTimerId: ReturnType<typeof setInterval> | null = null;
  private lifecycleAttached = false;

  public constructor(options?: SentinelAudioFoleyOptions) {
    this.factory = options?.audioContextFactory ?? defaultAudioContextFactory;
    this.scanTickIntervalMs = Math.max(450, options?.scanTickIntervalMs ?? 1850);

    if (options?.autoAttachLifecycle !== false) {
      this.attachLifecycleListeners();
    }
  }

  public isEnabled(): boolean {
    return this.enabled && !this.disposed;
  }

  public hasAudioContext(): boolean {
    return this.ctx !== null;
  }

  public isSuspended(): boolean {
    return this.externalSuspended || this.documentHidden || this.modalPaused;
  }

  public isAudible(): boolean {
    return this.isEnabled() && !this.isSuspended() && this.ctx !== null;
  }

  public getActivePhase(): SentinelActivityPhaseId {
    return this.activePhase;
  }

  public setEnabled(next: boolean): boolean {
    if (this.disposed) return false;
    if (!next) {
      this.enabled = false;
      this.stopScanTicker();
      this.applyMasterGainState();
      try {
        void this.ctx?.suspend?.();
      } catch {
        // Ignore suspend errors on closed/mock contexts
      }
      return false;
    }

    if (!this.ensureContextReady()) {
      this.enabled = false;
      return false;
    }

    this.enabled = true;
    this.applyPhaseBed(this.activePhase);
    this.applyMasterGainState();

    if (this.isAudible()) {
      this.startScanTicker();
      this.triggerAllowChime();
    }
    return true;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setSuspended(suspended: boolean): void {
    if (this.disposed) return;
    if (this.externalSuspended === suspended) return;
    this.externalSuspended = suspended;
    this.syncPlaybackState();
  }

  public setPhase(phase: SentinelActivityPhaseId, triggerCue = true): void {
    const changed = this.activePhase !== phase;
    this.activePhase = phase;
    if (this.disposed) return;
    this.applyPhaseBed(phase);

    if (!triggerCue || !this.isAudible() || !changed) return;
    if (phase === "prompt-attack") {
      this.triggerBlockPulse();
    } else if (phase === "pii-redact") {
      this.triggerPolicyScanTick(true);
    } else if (phase === "zero-leak-lock") {
      this.triggerZeroLeakSealChime();
    } else {
      this.triggerAllowChime();
    }
  }

  public triggerPolicyScanTick(doublePulse = false): void {
    if (!this.isAudible() || !this.ctx || !this.masterGain) return;
    const profile = PHASE_ACOUSTIC_PROFILES[this.activePhase];
    const now = this.ctx.currentTime;
    this.scheduleScanTickAt(now, profile.scanTickHz, 0.042);
    if (doublePulse) {
      this.scheduleScanTickAt(now + 0.085, profile.scanTickHz * 1.18, 0.036);
    }
  }

  public triggerBlockPulse(): void {
    if (!this.isAudible() || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Authoritative low-mid perimeter intercept lock pulse
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(640, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.19);
    filter.Q.setValueAtTime(4.2, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.2);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.23);

    // 2. Crisp high-frequency cyan interceptor lock ping
    const pingEnv = ctx.createGain();
    pingEnv.gain.setValueAtTime(0.0001, now + 0.045);
    pingEnv.gain.linearRampToValueAtTime(0.055, now + 0.055);
    pingEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    const pingOsc = ctx.createOscillator();
    pingOsc.type = "triangle";
    pingOsc.frequency.setValueAtTime(1640, now + 0.045);
    pingOsc.frequency.exponentialRampToValueAtTime(980, now + 0.16);

    pingOsc.connect(pingEnv);
    pingEnv.connect(this.masterGain);
    pingOsc.start(now + 0.045);
    pingOsc.stop(now + 0.18);
  }

  public triggerAllowChime(): void {
    if (!this.isAudible() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 verified triad
    for (let i = 0; i < notes.length; i++) {
      this.scheduleHarmonicTone(now + i * 0.048, notes[i], 0.24, 0.036, "sine");
    }
  }

  public triggerZeroLeakSealChime(): void {
    if (!this.isAudible() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77]; // Cmaj7 emerald dome lock
    for (let i = 0; i < notes.length; i++) {
      this.scheduleHarmonicTone(now + i * 0.055, notes[i], 0.34, 0.034, "triangle");
    }
  }

  public triggerVerdictCue(decision: FirewallDecision, rugPullActive = false): void {
    if (!this.isAudible()) return;
    if (rugPullActive || decision === "BLOCK") {
      this.triggerBlockPulse();
    } else if (decision === "SANITIZED_ALLOW" || decision === "QUARANTINE_APPROVAL") {
      this.triggerPolicyScanTick(true);
    } else {
      this.triggerAllowChime();
    }
  }

  public triggerTourStopCue(stopIndex: number): void {
    if (!this.isAudible() || !this.ctx || !this.masterGain) return;
    const freq = TOUR_CUE_FREQUENCIES[((stopIndex % 4) + 4) % 4];
    const now = this.ctx.currentTime;
    this.scheduleHarmonicTone(now, freq, 0.2, 0.032, "sine");
    this.scheduleHarmonicTone(now + 0.045, freq * 1.5, 0.22, 0.02, "triangle");
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.stopScanTicker();
    this.detachLifecycleListeners();

    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        safeRamp(this.masterGain.gain, 0.0001, now, 0.02);
      }
      try {
        this.bedOscA?.stop(now + 0.025);
        this.bedOscB?.stop(now + 0.025);
      } catch {
        // Already stopped
      }
      try {
        this.bedOscA?.disconnect?.();
        this.bedOscB?.disconnect?.();
        this.bedFilter?.disconnect?.();
        this.bedGain?.disconnect?.();
        this.masterGain?.disconnect?.();
      } catch {
        // Ignore disconnect errors
      }
      try {
        const closing = this.ctx.close?.();
        if (closing && typeof closing.catch === "function") {
          void closing.catch(() => undefined);
        }
      } catch {
        // Ignore close errors
      }
    }

    this.bedOscA = null;
    this.bedOscB = null;
    this.bedFilter = null;
    this.bedGain = null;
    this.masterGain = null;
    this.ctx = null;
  }

  private ensureContextReady(): boolean {
    if (this.ctx) return true;
    let created: AudioContextLike | null = null;
    try {
      created = this.factory();
    } catch {
      return false;
    }
    if (!created) return false;

    try {
      const now = created.currentTime;
      const master = created.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.connect(created.destination);

      const bedFilter = created.createBiquadFilter();
      bedFilter.type = "lowpass";
      bedFilter.frequency.setValueAtTime(210, now);
      bedFilter.Q.setValueAtTime(1.2, now);

      const bedGain = created.createGain();
      bedGain.gain.setValueAtTime(0.028, now);

      const oscA = created.createOscillator();
      oscA.type = "sine";
      oscA.frequency.setValueAtTime(55, now);

      const oscB = created.createOscillator();
      oscB.type = "triangle";
      oscB.frequency.setValueAtTime(110, now);

      oscA.connect(bedFilter);
      oscB.connect(bedFilter);
      bedFilter.connect(bedGain);
      bedGain.connect(master);

      oscA.start(now);
      oscB.start(now);

      this.ctx = created;
      this.masterGain = master;
      this.bedFilter = bedFilter;
      this.bedGain = bedGain;
      this.bedOscA = oscA;
      this.bedOscB = oscB;
      return true;
    } catch {
      return false;
    }
  }

  private applyPhaseBed(phase: SentinelActivityPhaseId): void {
    if (!this.ctx || !this.bedOscA || !this.bedOscB || !this.bedFilter || !this.bedGain) return;
    const profile = PHASE_ACOUSTIC_PROFILES[phase];
    const now = this.ctx.currentTime;
    safeRamp(this.bedOscA.frequency, profile.bedFundamentalHz, now, 0.25);
    safeRamp(this.bedOscB.frequency, profile.bedHarmonicHz, now, 0.25);
    safeRamp(this.bedFilter.frequency, profile.bedCutoffHz, now, 0.28);
    safeRamp(this.bedGain.gain, profile.bedGain, now, 0.25);
  }

  private applyMasterGainState(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (this.isAudible()) {
      try {
        const resuming = this.ctx.resume?.();
        if (resuming && typeof resuming.catch === "function") {
          void resuming.catch(() => undefined);
        }
      } catch {
        // Ignore resume errors
      }
      safeRamp(this.masterGain.gain, 0.85, now, 0.09);
    } else {
      safeRamp(this.masterGain.gain, 0.0001, now, 0.035);
    }
  }

  private syncPlaybackState(): void {
    this.applyMasterGainState();
    if (this.isAudible()) {
      this.startScanTicker();
    } else {
      this.stopScanTicker();
    }
  }

  private startScanTicker(): void {
    if (this.scanTimerId !== null || this.disposed) return;
    this.scanTimerId = setInterval(() => {
      if (!this.isAudible()) return;
      if (this.activePhase === "pii-redact") {
        this.triggerPolicyScanTick(true);
      } else {
        this.triggerPolicyScanTick(false);
      }
    }, this.scanTickIntervalMs);
  }

  private stopScanTicker(): void {
    if (this.scanTimerId !== null) {
      clearInterval(this.scanTimerId);
      this.scanTimerId = null;
    }
  }

  private scheduleScanTickAt(startTime: number, freqHz: number, peakGain: number): void {
    if (!this.ctx || !this.masterGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freqHz, startTime);
    filter.Q.setValueAtTime(6.0, startTime);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.048);

    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freqHz, startTime);
    osc.frequency.exponentialRampToValueAtTime(freqHz * 0.84, startTime + 0.045);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.055);
  }

  private scheduleHarmonicTone(
    startTime: number,
    freqHz: number,
    durationSec: number,
    peakGain: number,
    waveType: OscillatorType,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    const osc = this.ctx.createOscillator();
    osc.type = waveType;
    osc.frequency.setValueAtTime(freqHz, startTime);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.015);
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === "undefined") return;
    this.documentHidden = Boolean(document.hidden);
    this.syncPlaybackState();
  };

  private readonly handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (this.modalPaused === paused) return;
    this.modalPaused = paused;
    this.syncPlaybackState();
  };

  private attachLifecycleListeners(): void {
    if (this.lifecycleAttached) return;
    this.lifecycleAttached = true;
    if (typeof document !== "undefined") {
      this.documentHidden = Boolean(document.hidden);
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("tvt:pause-bg-webgl", this.handleModalPause);
    }
  }

  private detachLifecycleListeners(): void {
    if (!this.lifecycleAttached) return;
    this.lifecycleAttached = false;
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("tvt:pause-bg-webgl", this.handleModalPause);
    }
  }
}

export function createSentinelAudioFoley(
  options?: SentinelAudioFoleyOptions,
): SentinelAudioFoleyEngine {
  return new SentinelAudioFoleyEngine(options);
}
