import React, {
  Suspense,
  lazy,
  startTransition,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BookOpen,
  CheckCircle2,
  Fingerprint,
  Globe,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { Perimeter3DSkeleton, TacticalTabSkeleton } from "./components/TacticalSkeleton";
import {
  ATTACK_PRESETS,
  SentinelRuntime,
  evaluateTokenCircuitBreaker,
  verifyAuditChain,
  type ApprovalTicket,
  type AuditChainRow,
  type InspectionReport,
  type McpToolPin,
  type TokenCircuitBreakerResult,
} from "./engines/sentinelEngine";
import {
  advanceActivityDirector,
  createActivityDirectorState,
  getActivityPhaseSpec,
  inferActivityPhaseFromInspection,
  selectActivityPhase,
  toggleActivityAutoCycle,
  type SentinelActivityDirectorState,
  type SentinelActivityPhaseId,
} from "./engines/sentinelActivityDirector";
import {
  createSentinelAudioFoley,
  type SentinelAudioFoleyEngine,
} from "./engines/sentinelAudioFoley";
import {
  getGuidedTourStop,
  getGuidedTourStopIndexForPhase,
  normalizeTourStopIndex,
} from "./engines/sentinelGuidedTour";
import { TRANSLATIONS, type Locale } from "./i18n/translations";

import type { PerimeterCameraPreset, StageLightingMode } from "./components/ZeroTrustPerimeter3D";
import type { WorkbenchTabKey } from "./components/WorkbenchDeep";

const ZeroTrustPerimeter3D = lazy(() => import("./components/ZeroTrustPerimeter3D"));
const WorkbenchDeep = lazy(() => import("./components/WorkbenchDeep"));
const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"));

export default function App() {
  const runtimeRef = useRef(new SentinelRuntime());
  const audioRef = useRef<SentinelAudioFoleyEngine | null>(null);
  if (audioRef.current === null) {
    audioRef.current = createSentinelAudioFoley();
  }

  const [locale, setLocale] = useState<Locale>("en");
  const t = TRANSLATIONS[locale];

  const [tab, setTab] = useState<WorkbenchTabKey>("REDTEAM");
  const [mountDeep, setMountDeep] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<PerimeterCameraPreset>("HERO");
  const [lightingMode, setLightingMode] = useState<StageLightingMode>("norad");
  const [cutawayActive, setCutawayActive] = useState(false);
  const [selectedGateIndex, setSelectedGateIndex] = useState<number | null>(null);
  const [stagePaused, setStagePaused] = useState(false);
  const [cameraResetTick, setCameraResetTick] = useState(0);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const docsOpenRef = useRef(false);
  docsOpenRef.current = docsOpen;

  // Wave 19G: Opt-in Procedural Audio Foley (muted by default) + 4-Stop Guided Camera Tour
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourStopIndex, setTourStopIndex] = useState<0 | 1 | 2 | 3>(0);
  const [tourJumpTick, setTourJumpTick] = useState(0);

  const initialSafePreset =
    ATTACK_PRESETS.find((x) => x.id === "benign-clean") ?? ATTACK_PRESETS[0];

  const [activityState, setActivityState] = useState<SentinelActivityDirectorState>(() =>
    createActivityDirectorState("safe-traffic", { autoCycle: true, phaseDurationSec: 8.0 })
  );
  const lastSyncedPhaseRef = useRef<SentinelActivityPhaseId>("safe-traffic");

  const [selectedPresetId, setSelectedPresetId] = useState(initialSafePreset.id);
  const [payloadText, setPayloadText] = useState(initialSafePreset.payload);
  const [sourceTag, setSourceTag] = useState(initialSafePreset.source);
  const [requestedTool, setRequestedTool] = useState<string>(initialSafePreset.requestedTool ?? "");

  const [report, setReport] = useState<InspectionReport>(() =>
    runtimeRef.current.inspect(initialSafePreset.payload, initialSafePreset.source)
  );
  const [inspectionStats, setInspectionStats] = useState(() => ({
    total: 1,
    blocked: 0,
  }));

  const [breakerResult, setBreakerResult] = useState<TokenCircuitBreakerResult>(() =>
    evaluateTokenCircuitBreaker({
      tokensInWindow: 28000,
      requestedTokens: 4000,
      windowLimitTokens: 120000,
      burstLimitTokens: 16000,
      consecutiveViolations: 0,
      cooldownRemainingSec: 0,
    })
  );

  const [mcpPins, setMcpPins] = useState<McpToolPin[]>(() => runtimeRef.current.getMcpPins());
  const [tickets, setTickets] = useState<ApprovalTicket[]>(() => runtimeRef.current.getTickets());
  const [auditRows, setAuditRows] = useState<AuditChainRow[]>(() => runtimeRef.current.getAuditRows());

  const [bannerOverride, setBannerOverride] = useState<string | null>(null);
  const banner = bannerOverride ?? t.bannerReady;

  // Wave 19G: Defer non-urgent SIEM verification & deep telemetry derivations so INP stays < 16ms
  const deferredAuditRows = useDeferredValue(auditRows);
  const deferredReport = useDeferredValue(report);
  const auditCheck = useMemo(() => verifyAuditChain(deferredAuditRows), [deferredAuditRows]);
  const rugPullActive = useMemo(() => mcpPins.some((p) => !p.verified), [mcpPins]);
  const mcpVerifiedCount = useMemo(() => mcpPins.filter((p) => p.verified).length, [mcpPins]);

  // Rule 5: Defer workbench-deep chunk strictly until after initial hero paint so T=0 fetches <= 4 chunks
  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const rafId = requestAnimationFrame(() => {
      timerId = setTimeout(() => setMountDeep(true), 140);
    });
    return () => {
      cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);
    };
  }, []);

  // Wave 19G: Auto-silence Web Audio Foley on stage pause / docs open, and dispose on unmount
  useEffect(() => {
    audioRef.current?.setSuspended(stagePaused || docsOpen);
  }, [stagePaused, docsOpen]);

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
    };
  }, []);

  const refreshAll = () => {
    startTransition(() => {
      setMcpPins(runtimeRef.current.getMcpPins());
      setTickets(runtimeRef.current.getTickets());
      setAuditRows(runtimeRef.current.getAuditRows());
    });
  };

  const applyPhaseInspection = (phaseId: SentinelActivityPhaseId, triggerAudio = true) => {
    const spec = getActivityPhaseSpec(phaseId);
    const preset = ATTACK_PRESETS.find((x) => x.id === spec.presetId) ?? ATTACK_PRESETS[0];
    lastSyncedPhaseRef.current = phaseId;
    if (triggerAudio) {
      audioRef.current?.setPhase(phaseId, true);
    }
    const res = runtimeRef.current.inspect(preset.payload, preset.source, preset.requestedTool);
    startTransition(() => {
      setSelectedPresetId(preset.id);
      setPayloadText(preset.payload);
      setSourceTag(preset.source);
      setRequestedTool(preset.requestedTool ?? "");
      setReport(res);
      setSelectedGateIndex(
        phaseId === "prompt-attack" ? Math.min(4, res.interceptLayerIndex) : null
      );
      setInspectionStats((prev) => ({
        total: prev.total + 1,
        blocked: prev.blocked + (res.decision === "BLOCK" ? 1 : 0),
      }));
      setBannerOverride(
        locale === "vi"
          ? `[${spec.stepNumber}/4 ${spec.labelVi}] ${spec.summaryVi}`
          : `[${spec.stepNumber}/4 ${spec.labelEn}] ${spec.summaryEn}`
      );
      setMcpPins(runtimeRef.current.getMcpPins());
      setTickets(runtimeRef.current.getTickets());
      setAuditRows(runtimeRef.current.getAuditRows());
    });
  };

  // Auto-cycle Living World phases on a low-overhead 500ms tick (yields to Guided Tour when active!)
  useEffect(() => {
    if (!activityState.autoCycle || stagePaused || tourActive) return;
    const id = setInterval(() => {
      startTransition(() => {
        setActivityState((prev) => advanceActivityDirector(prev, 0.5));
      });
    }, 500);
    return () => clearInterval(id);
  }, [activityState.autoCycle, stagePaused, tourActive]);

  useEffect(() => {
    if (lastSyncedPhaseRef.current !== activityState.activePhase) {
      applyPhaseInspection(activityState.activePhase, true);
    }
  }, [activityState.activePhase]);

  const handleToggleSound = () => {
    const engine = audioRef.current;
    if (!engine) return;
    engine.setPhase(activityState.activePhase, false);
    const nextEnabled = engine.toggle();
    setSoundEnabled(nextEnabled);
  };

  const applyTourStop = (stopIdx: 0 | 1 | 2 | 3) => {
    const stop = getGuidedTourStop(stopIdx);
    setTourStopIndex(stopIdx);
    audioRef.current?.triggerTourStopCue(stopIdx);
    setActivityState((prev) => selectActivityPhase(prev, stop.activityPhase));
    applyPhaseInspection(stop.activityPhase, true);
  };

  const handleToggleTour = () => {
    if (tourActive) {
      setTourActive(false);
      return;
    }
    setCutawayActive(false);
    setTourActive(true);
    setTourStopIndex(0);
    setTourJumpTick((c) => c + 1);
    applyTourStop(0);
  };

  const handleTourStopChange = (nextStopIdx: 0 | 1 | 2 | 3) => {
    applyTourStop(nextStopIdx);
  };

  const handleStepTour = (delta: 1 | -1) => {
    const nextIdx = normalizeTourStopIndex(tourStopIndex + delta);
    setTourActive(true);
    setTourJumpTick((c) => c + 1);
    applyTourStop(nextIdx);
  };

  const handleCancelTour = () => {
    setTourActive(false);
  };

  const handleSelectActivityPhase = (phaseId: SentinelActivityPhaseId) => {
    setActivityState((prev) => selectActivityPhase(prev, phaseId));
    if (tourActive) {
      const stopIdx = getGuidedTourStopIndexForPhase(phaseId);
      setTourStopIndex(stopIdx);
      setTourJumpTick((c) => c + 1);
    }
    applyPhaseInspection(phaseId, true);
  };

  const handleToggleActivityAutoCycle = () => {
    if (tourActive) {
      setTourActive(false);
    }
    setActivityState((prev) => toggleActivityAutoCycle(prev));
  };

  const handleSelectPreset = (presetId: string) => {
    const p = ATTACK_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setSelectedPresetId(p.id);
    setPayloadText(p.payload);
    setSourceTag(p.source);
    setRequestedTool(p.requestedTool ?? "");
    startTransition(() => {
      const res = runtimeRef.current.inspect(p.payload, p.source, p.requestedTool);
      setReport(res);
      setSelectedGateIndex(res.interceptLayerIndex <= 4 ? res.interceptLayerIndex : null);
      const inferredPhase = inferActivityPhaseFromInspection(
        res.decision,
        res.piiMaskedCount,
        rugPullActive
      );
      lastSyncedPhaseRef.current = inferredPhase;
      setActivityState((prev) => selectActivityPhase(prev, inferredPhase));
      audioRef.current?.setPhase(inferredPhase, false);
      audioRef.current?.triggerVerdictCue(res.decision, rugPullActive);
      setInspectionStats((prev) => ({
        total: prev.total + 1,
        blocked: prev.blocked + (res.decision === "BLOCK" ? 1 : 0),
      }));
      setBannerOverride(
        locale === "vi"
          ? `Vector "${t.rail.presetShortTitles[p.id] ?? p.title}" (${p.owasp}) -> ${res.decision} (risk=${res.riskScore}/100, ${res.latencyMs}ms).`
          : `Fired "${t.rail.presetShortTitles[p.id] ?? p.title}" (${p.owasp}) -> ${res.decision} (risk=${res.riskScore}/100, ${res.latencyMs}ms).`
      );
      setMcpPins(runtimeRef.current.getMcpPins());
      setTickets(runtimeRef.current.getTickets());
      setAuditRows(runtimeRef.current.getAuditRows());
    });
  };

  const handleInspectCustom = () => {
    startTransition(() => {
      const res = runtimeRef.current.inspect(payloadText, sourceTag, requestedTool || undefined);
      setReport(res);
      setSelectedGateIndex(res.interceptLayerIndex <= 4 ? res.interceptLayerIndex : null);
      const inferredPhase = inferActivityPhaseFromInspection(
        res.decision,
        res.piiMaskedCount,
        rugPullActive
      );
      lastSyncedPhaseRef.current = inferredPhase;
      setActivityState((prev) => selectActivityPhase(prev, inferredPhase));
      audioRef.current?.setPhase(inferredPhase, false);
      audioRef.current?.triggerVerdictCue(res.decision, rugPullActive);
      setInspectionStats((prev) => ({
        total: prev.total + 1,
        blocked: prev.blocked + (res.decision === "BLOCK" ? 1 : 0),
      }));
      setBannerOverride(
        locale === "vi"
          ? `Kiểm tra tùy chỉnh -> ${res.decision} (${res.findings.length} phát hiện, ${res.latencyMs}ms).`
          : `Custom inspection -> ${res.decision} (${res.findings.length} finding(s), ${res.latencyMs}ms).`
      );
      setMcpPins(runtimeRef.current.getMcpPins());
      setTickets(runtimeRef.current.getTickets());
      setAuditRows(runtimeRef.current.getAuditRows());
    });
  };

  const handleToggleRugPull = (pin: McpToolPin) => {
    startTransition(() => {
      const updated = runtimeRef.current.simulateMcpRugPull(pin.serverId, pin.toolName, pin.verified);
      if (updated) {
        audioRef.current?.triggerVerdictCue(updated.verified ? "ALLOW" : "BLOCK", !updated.verified);
        setBannerOverride(
          updated.verified
            ? locale === "vi"
              ? `Khôi phục manifest SHA-256 chuẩn cho ${updated.serverId}:${updated.toolName}.`
              : `Restored verified SHA-256 manifest for ${updated.serverId}:${updated.toolName}.`
            : locale === "vi"
              ? `CHẶN RUG-PULL: ${updated.serverId}:${updated.toolName} đột biến mô tả công cụ! Đã cách ly.`
              : `RUG-PULL BLOCKED: ${updated.serverId}:${updated.toolName} mutated tool description! Quarantined.`
        );
      }
      setMcpPins(runtimeRef.current.getMcpPins());
      setTickets(runtimeRef.current.getTickets());
      setAuditRows(runtimeRef.current.getAuditRows());
    });
  };

  const handleQuickToggleRugPull = () => {
    const first = mcpPins[0];
    if (!first) return;
    handleToggleRugPull(first);
    if (first.verified) {
      setTourActive(false);
      setCameraPreset("VAULT");
      startTransition(() => setTab("MCP_PIN"));
    }
  };

  const handleQuickToggleBreaker = () => {
    startTransition(() => {
      if (breakerResult.state === "OPEN") {
        const resetCb = evaluateTokenCircuitBreaker({
          tokensInWindow: 28000,
          requestedTokens: 4000,
          windowLimitTokens: 120000,
          burstLimitTokens: 16000,
          consecutiveViolations: 0,
          cooldownRemainingSec: 0,
        });
        setBreakerResult(resetCb);
        audioRef.current?.triggerAllowChime();
        setBannerOverride(
          locale === "vi"
            ? "Cầu dao Token-Rate đã khôi phục trạng thái CLOSED (26.7% tải)."
            : "Token-Rate Circuit Breaker reset to CLOSED (26.7% utilization)."
        );
      } else {
        const tripped = evaluateTokenCircuitBreaker({
          tokensInWindow: 118000,
          requestedTokens: 6000,
          windowLimitTokens: 120000,
          burstLimitTokens: 16000,
          consecutiveViolations: 2,
          cooldownRemainingSec: 0,
        });
        setBreakerResult(tripped);
        audioRef.current?.triggerBlockPulse();
        runtimeRef.current.recordExternalAudit(
          "TOKEN_CIRCUIT_BREAKER",
          "llm-gateway",
          tripped.decision,
          `state=${tripped.state} util=${tripped.utilizationPct}% reason=${tripped.reason}`
        );
        setBannerOverride(
          locale === "vi"
            ? "CẦU DAO TOKEN NGẮT MẠCH (OPEN): Chặn tràn ngân sách 120k token/phút tại Cổng L5."
            : "TOKEN CIRCUIT BREAKER TRIPPED (OPEN): Blocked 120k/min token exhaustion at Gate L5."
        );
        setMcpPins(runtimeRef.current.getMcpPins());
        setTickets(runtimeRef.current.getTickets());
        setAuditRows(runtimeRef.current.getAuditRows());
      }
    });
  };

  const handleTicketDecision = (ticketId: string, approve: boolean, tamper: boolean) => {
    const res = runtimeRef.current.decideTicket(ticketId, approve, tamper);
    setBannerOverride(
      res.ok
        ? locale === "vi"
          ? `Phiếu ${ticketId} -> ${res.reason} (Băm hành động SHA-256 hợp lệ).`
          : `Ticket ${ticketId} -> ${res.reason} (Action-Bound SHA-256 digest verified).`
        : locale === "vi"
          ? `CHẶN FAIL-CLOSED ${ticketId}: ${res.reason} — tham số bị sửa sau khi duyệt!`
          : `FAIL-CLOSED BLOCK on ${ticketId}: ${res.reason} — runtime arguments mutated!`
    );
    refreshAll();
  };

  const handleTamperAudit = () => {
    const target = auditRows.length >= 2 ? 2 : 1;
    runtimeRef.current.tamperAuditRow(target);
    setBannerOverride(
      locale === "vi"
        ? `Giả mạo dòng SIEM #${target}! Chuỗi Merkle lập tức báo đứt gãy.`
        : `Tampered SIEM Entry #${target}! Merkle hash-chain auditor immediately flagged drift.`
    );
    refreshAll();
  };

  const handleExternalAudit = (
    eventType: string,
    actor: string,
    decision: string,
    summary: string,
    bannerMsg: string
  ) => {
    runtimeRef.current.recordExternalAudit(eventType, actor, decision, summary);
    setBannerOverride(bannerMsg);
    refreshAll();
  };

  const handleSelectCameraPreset = (preset: PerimeterCameraPreset) => {
    setTourActive(false);
    setCameraPreset(preset);
    if (preset === "VAULT") {
      startTransition(() => setTab("MCP_PIN"));
    } else if (preset === "GATE") {
      startTransition(() => setTab("REDTEAM"));
    }
  };

  const handleSelectGate = (gateIdx: number | null) => {
    setSelectedGateIndex(gateIdx);
    if (gateIdx !== null) {
      audioRef.current?.triggerPolicyScanTick(false);
      setBannerOverride(
        locale === "vi"
          ? `Đang soi ${t.perimeter.layers[gateIdx]} trên Hầm Quang 3D.`
          : `Inspecting ${t.perimeter.layers[gateIdx]} in 3D Optical Airlock Tunnel.`
      );
    }
  };

  const handleOpenPolicyLab = () => {
    setMountDeep(true);
    startTransition(() => setTab("POLICY"));
    const el = document.getElementById("deep-workbench");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleReset = () => {
    runtimeRef.current.reset();
    const res = runtimeRef.current.inspect(initialSafePreset.payload, initialSafePreset.source);
    setTourActive(false);
    setTourStopIndex(0);
    setSelectedPresetId(initialSafePreset.id);
    setPayloadText(initialSafePreset.payload);
    setSourceTag(initialSafePreset.source);
    setRequestedTool(initialSafePreset.requestedTool ?? "");
    lastSyncedPhaseRef.current = "safe-traffic";
    setSelectedGateIndex(null);
    setLightingMode("norad");
    setCutawayActive(false);
    setCameraPreset("HERO");
    setCameraResetTick((c) => c + 1);
    startTransition(() => {
      setReport(res);
      setActivityState(createActivityDirectorState("safe-traffic", { autoCycle: true, phaseDurationSec: 8.0 }));
      setInspectionStats({ total: 1, blocked: 0 });
      setBreakerResult(
        evaluateTokenCircuitBreaker({
          tokensInWindow: 28000,
          requestedTokens: 4000,
          windowLimitTokens: 120000,
          burstLimitTokens: 16000,
          consecutiveViolations: 0,
          cooldownRemainingSec: 0,
        })
      );
      setBannerOverride(t.bannerReset);
      setMcpPins(runtimeRef.current.getMcpPins());
      setTickets(runtimeRef.current.getTickets());
      setAuditRows(runtimeRef.current.getAuditRows());
    });
  };

  const toggleLocale = () => {
    setLocale((prev) => (prev === "en" ? "vi" : "en"));
    setBannerOverride(null);
  };

  useEffect(() => {
    const TAB_ORDER: readonly WorkbenchTabKey[] = ["REDTEAM", "MCP_PIN", "APPROVALS", "CANARY", "POLICY"];
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (docsOpenRef.current) {
        if (e.key === "Escape") setDocsOpen(false);
        return;
      }

      if (e.key >= "1" && e.key <= "5") {
        const nextTab = TAB_ORDER[Number(e.key) - 1];
        if (nextTab) {
          setMountDeep(true);
          startTransition(() => setTab(nextTab));
        }
      } else if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        setStagePaused((p) => !p);
      } else if (e.key === "r" || e.key === "R") {
        setTourActive(false);
        setCameraPreset("HERO");
        setCutawayActive(false);
        setCameraResetTick((c) => c + 1);
      } else if (e.key === "l" || e.key === "L") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
        setBannerOverride(null);
      } else if (e.key === "?") {
        setShowShortcuts((s) => !s);
      } else if (e.key === "Escape") {
        setShowShortcuts(false);
        setTourActive(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="min-h-screen bg-[#06090E] text-[#EDF2F7] norad-grid">
      {/* Compact <= 52px Masthead (Rule 11: crisp semi-opaque fill) */}
      <header className="sticky top-0 z-30 border-b border-emerald-500/20 bg-[#070B11]/96">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-emerald-400/60 bg-emerald-500/15 font-mono text-xs font-bold text-emerald-300">
              SN
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xs font-extrabold uppercase tracking-wider text-white sm:text-sm">
                  {t.appTitle}
                </h1>
                <span className="hidden border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-300 md:inline">
                  {t.twinModeBadge}
                </span>
              </div>
              <p className="hidden font-mono text-[10px] text-slate-400 xl:block">{t.appSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
            <span
              className={`hidden items-center gap-1 border px-2 py-1 sm:inline-flex ${
                rugPullActive
                  ? "border-rose-500/60 bg-rose-500/15 text-rose-200"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              }`}
            >
              <Fingerprint className="h-3 w-3" />
              {rugPullActive ? t.mcpQuarantined : `${t.mcpVerified} ${mcpVerifiedCount}/${mcpPins.length}`}
            </span>
            <span
              className={`hidden items-center gap-1 border px-2 py-1 md:inline-flex ${
                auditCheck.intact
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/60 bg-rose-500/15 text-rose-200"
              }`}
            >
              {auditCheck.intact ? (
                <ShieldCheck className="h-3 w-3" />
              ) : (
                <ShieldAlert className="h-3 w-3" />
              )}
              {auditCheck.intact ? `${t.siemOk} (${auditRows.length})` : `${t.siemBroken}${auditCheck.brokenSeq}`}
            </span>
            <button
              type="button"
              onClick={() => setDocsOpen(true)}
              data-testid="project-docs-launcher"
              aria-haspopup="dialog"
              aria-expanded={docsOpen}
              className="inline-flex items-center gap-1 border border-cyan-400/55 bg-cyan-500/15 px-2 py-1 font-bold text-cyan-200 studio-transition hover:bg-cyan-500/25"
            >
              <BookOpen className="h-3 w-3" /> {t.docsBtn}
            </button>
            <button
              type="button"
              onClick={toggleLocale}
              data-testid="lang-toggle"
              className="inline-flex items-center gap-1 border border-emerald-400/50 bg-emerald-500/15 px-2 py-1 font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              <Globe className="h-3 w-3" /> {locale.toUpperCase()} / {t.langLabel}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 border border-white/15 bg-white/5 px-2 py-1 text-slate-200 studio-transition hover:border-emerald-400/60"
            >
              <RotateCcw className="h-3 w-3" /> {t.resetBtn}
            </button>
            <button
              type="button"
              data-testid="shortcuts-toggle-btn"
              onClick={() => setShowShortcuts((s) => !s)}
              aria-expanded={showShortcuts}
              title={t.shortcuts.legendLabel}
              className={`border px-2 py-1 studio-transition ${
                showShortcuts
                  ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                  : "border-white/15 bg-white/5 text-slate-300 hover:border-emerald-400/60 hover:text-emerald-200"
              }`}
            >
              ?
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-4 px-3 py-3 sm:px-4">
        {/* Hero Stage Row — Immediately above the fold (y ~ 56px, Canvas >= 71% width x 640px!) */}
        <section className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_356px]">
          {/* Persistent 3D NORAD Optical Airlock Tunnel (NEVER unmounted!) */}
          <div className="min-w-0">
            <Suspense fallback={<Perimeter3DSkeleton label={t.skeletonLoading3d} />}>
              <ZeroTrustPerimeter3D
                decision={report.decision}
                interceptLayerIndex={report.interceptLayerIndex}
                riskScore={report.riskScore}
                piiMaskedCount={report.piiMaskedCount}
                rugPullActive={rugPullActive}
                circuitBreakerState={breakerResult.state}
                selectedGateIndex={selectedGateIndex}
                onSelectGate={handleSelectGate}
                lightingMode={lightingMode}
                onToggleLighting={() =>
                  setLightingMode((m) => (m === "norad" ? "flood" : "norad"))
                }
                cutawayActive={cutawayActive}
                onToggleCutaway={() => setCutawayActive((c) => !c)}
                labels={t.perimeter}
                locale={locale}
                cameraPreset={cameraPreset}
                onSelectCameraPreset={handleSelectCameraPreset}
                paused={stagePaused}
                cameraResetTick={cameraResetTick}
                onTogglePause={() => setStagePaused((p) => !p)}
                activityPhase={activityState.activePhase}
                activityAutoCycle={activityState.autoCycle}
                onSelectActivityPhase={handleSelectActivityPhase}
                onToggleActivityAutoCycle={handleToggleActivityAutoCycle}
                tourActive={tourActive}
                tourStopIndex={tourStopIndex}
                tourJumpTick={tourJumpTick}
                onToggleTour={handleToggleTour}
                onTourStopChange={handleTourStopChange}
                onCancelTour={handleCancelTour}
                onStepTour={handleStepTour}
                soundEnabled={soundEnabled}
                onToggleSound={handleToggleSound}
              />
            </Suspense>
          </div>

          {/* Right Compact Tactical Command Rail (Rule 7: Zero Ellipsis EN/VI!) */}
          <aside className="flex flex-col justify-between gap-3 border border-white/12 bg-[#0B0F14] p-3.5 font-mono lg:h-[640px]">
            <div className="space-y-3">
              {/* Live Defense Posture */}
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  {t.rail.postureTitle}
                </span>
                <span className="border border-white/15 bg-[#06090E] px-1.5 py-0.5 text-[10px] text-amber-300">
                  {t.appBadge}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div className="border border-white/10 bg-[#06090E] p-2">
                  <div className="text-slate-400">{t.rail.verdictLabel}</div>
                  <div
                    className={`mt-0.5 text-xs font-bold ${
                      report.decision === "BLOCK" || rugPullActive
                        ? "text-rose-300"
                        : report.decision === "QUARANTINE_APPROVAL"
                          ? "text-amber-300"
                          : "text-emerald-300"
                    }`}
                  >
                    {rugPullActive ? "RUG_PULL" : report.decision}
                  </div>
                </div>
                <div className="border border-white/10 bg-[#06090E] p-2">
                  <div className="text-slate-400">{t.rail.riskLabel}</div>
                  <div className="mt-0.5 text-xs font-bold text-white">
                    {report.riskScore} / 100
                  </div>
                </div>
                <div className="border border-white/10 bg-[#06090E] p-2">
                  <div className="text-slate-400">{t.rail.piiLabel}</div>
                  <div className="mt-0.5 text-xs font-bold text-amber-300">
                    {report.piiMaskedCount} Masked
                  </div>
                </div>
                <div className="border border-white/10 bg-[#06090E] p-2">
                  <div className="text-slate-400">{t.rail.breakerLabel}</div>
                  <div
                    className={`mt-0.5 text-xs font-bold ${
                      breakerResult.state === "OPEN"
                        ? "text-rose-300"
                        : breakerResult.state === "HALF_OPEN"
                          ? "text-amber-300"
                          : "text-emerald-300"
                    }`}
                  >
                    {breakerResult.state}
                  </div>
                </div>
              </div>

              {/* 8 Adversarial Vector Presets (Crisp 2-col Grid, Zero Ellipsis) */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                  {t.rail.vectorsTitle}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ATTACK_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`preset-${p.id}`}
                      onClick={() => handleSelectPreset(p.id)}
                      className={`border px-2 py-1.5 text-left text-[10px] font-semibold studio-transition ${
                        selectedPresetId === p.id
                          ? "border-emerald-400 bg-emerald-500/15 text-white"
                          : "border-white/10 bg-[#06090E] text-slate-300 hover:border-white/30"
                      }`}
                    >
                      {t.rail.presetShortTitles[p.id] ?? p.title}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Perimeter Action Triggers */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  {t.rail.actionsTitle}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="quick-rugpull-btn"
                    onClick={handleQuickToggleRugPull}
                    className={`border px-2 py-1.5 text-[10px] font-bold studio-transition ${
                      rugPullActive
                        ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                        : "border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                    }`}
                  >
                    {rugPullActive ? t.rail.restoreRugPullBtn : t.rail.injectRugPullBtn}
                  </button>
                  <button
                    type="button"
                    data-testid="quick-breaker-btn"
                    onClick={handleQuickToggleBreaker}
                    className={`border px-2 py-1.5 text-[10px] font-bold studio-transition ${
                      breakerResult.state === "OPEN"
                        ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                        : "border-amber-400/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                    }`}
                  >
                    {breakerResult.state === "OPEN"
                      ? t.rail.resetBreakerBtn
                      : t.rail.tripBreakerBtn}
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="open-policy-lab-btn"
                  onClick={handleOpenPolicyLab}
                  className="w-full border border-emerald-400/50 bg-emerald-500/12 px-2.5 py-1.5 text-[10px] font-bold text-emerald-200 studio-transition hover:bg-emerald-500/22"
                >
                  {t.rail.openWorkbenchBtn}
                </button>
              </div>
            </div>

            {/* Compact Live Intercept Findings Feed */}
            <div className="min-h-0 flex-1 space-y-1.5 overflow-hidden border-t border-white/10 pt-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-slate-200">
                  {selectedGateIndex !== null
                    ? `${t.rail.selectedGateTitle}: ${t.perimeter.layers[selectedGateIndex]}`
                    : t.rail.findingsTitle}
                </span>
                {selectedGateIndex !== null ? (
                  <button
                    type="button"
                    onClick={() => setSelectedGateIndex(null)}
                    className="text-emerald-300 hover:underline"
                  >
                    {t.rail.allGatesBtn}
                  </button>
                ) : (
                  <span className="text-slate-400">{report.latencyMs}ms</span>
                )}
              </div>
              {deferredReport.findings.length === 0 ? (
                <div className="flex items-center gap-2 border border-emerald-500/30 bg-emerald-500/10 p-2 text-[10px] text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {t.redteam.zeroThreats}
                </div>
              ) : (
                <div className="scroll-contain max-h-[120px] space-y-1.5 overflow-auto pr-0.5">
                  {deferredReport.findings.map((f, idx) => (
                    <div
                      key={`${f.ruleId}-${idx}`}
                      className="border border-rose-500/35 bg-rose-500/10 p-2 text-[10px]"
                    >
                      <div className="flex items-center justify-between gap-1 font-bold">
                        <span className="text-rose-200">{f.ruleId}</span>
                        <span className="text-[9px] text-amber-300">{f.layer}</span>
                      </div>
                      <div className="mt-0.5 break-words text-slate-200">{f.evidence}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </section>

        {/* Live Telemetry Event Banner */}
        <div className="flex items-center gap-2 border border-emerald-500/30 bg-[#091513] px-3 py-2 font-mono text-[11px] text-emerald-200">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="min-w-0 break-words">{banner}</span>
        </div>

        {/* Unified Below-the-Fold Deep Security Workbench (1 Deferred Lazy Chunk!) */}
        {mountDeep ? (
          <Suspense fallback={<TacticalTabSkeleton label={t.skeletonLoadingTab} />}>
            <WorkbenchDeep
              locale={locale}
              t={t}
              activeTab={tab}
              onSelectTab={(nextTab) => startTransition(() => setTab(nextTab))}
              payloadText={payloadText}
              sourceTag={sourceTag}
              requestedTool={requestedTool}
              onPayloadTextChange={setPayloadText}
              onSourceTagChange={setSourceTag}
              onRequestedToolChange={setRequestedTool}
              onInspectCustom={handleInspectCustom}
              report={deferredReport}
              inspectionStats={inspectionStats}
              mcpPins={mcpPins}
              tickets={tickets}
              auditRows={deferredAuditRows}
              auditIntact={auditCheck.intact}
              auditBrokenSeq={auditCheck.brokenSeq}
              rugPullActive={rugPullActive}
              breakerResult={breakerResult}
              onUpdateBreaker={setBreakerResult}
              onToggleRugPull={handleToggleRugPull}
              onTicketDecision={handleTicketDecision}
              onTamperAudit={handleTamperAudit}
              onExternalAudit={handleExternalAudit}
            />
          </Suspense>
        ) : (
          <TacticalTabSkeleton label={t.skeletonLoadingTab} />
        )}
      </main>

      {showShortcuts && (
        <aside
          data-testid="shortcut-legend-pill"
          aria-label={t.shortcuts.title}
          className="fixed bottom-4 right-4 z-50 w-[min(320px,calc(100vw-2rem))] border border-emerald-400/45 bg-[#070B11]/96 p-3 font-mono text-[11px] text-slate-200 shadow-2xl studio-transition"
        >
          <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="text-[10px] font-bold tracking-wider text-emerald-300">
              {t.shortcuts.title}
            </span>
            <button
              type="button"
              onClick={() => setShowShortcuts(false)}
              className="border border-white/15 px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-emerald-400/50 hover:text-white"
            >
              {t.shortcuts.closeBtn}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t.shortcuts.tabsLabel}</span>
              <kbd className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-emerald-300">1-5</kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t.shortcuts.playPauseLabel}</span>
              <kbd className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-emerald-300">Space</kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t.shortcuts.resetCamLabel}</span>
              <kbd className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-emerald-300">R</kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t.shortcuts.langLabel}</span>
              <kbd className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-emerald-300">L</kbd>
            </div>
            <div className="col-span-2 flex items-center justify-between gap-2 border-t border-white/10 pt-1.5">
              <span className="text-slate-400">{t.shortcuts.legendLabel}</span>
              <kbd className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-emerald-300">?</kbd>
            </div>
          </div>
        </aside>
      )}

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            open={docsOpen}
            onClose={() => setDocsOpen(false)}
            locale={locale}
          />
        </Suspense>
      )}
    </div>
  );
}
