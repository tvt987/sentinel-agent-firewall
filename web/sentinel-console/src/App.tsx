import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Fingerprint,
  Globe,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { Perimeter3DSkeleton, TacticalTabSkeleton } from "./components/TacticalSkeleton";
import {
  ATTACK_PRESETS,
  SentinelRuntime,
  verifyAuditChain,
  type ApprovalTicket,
  type AuditChainRow,
  type InspectionReport,
  type McpToolPin,
} from "./engines/sentinelEngine";
import {
  buildCanaryPresets,
  checkCanaryOutput,
  computeComplianceScorecard,
  deriveCanaryToken,
  type CanaryCheckResult,
} from "./engines/canaryEngine";
import {
  POLICY_SCENARIO_PRESETS,
  buildDefaultPolicyBundle,
  computePolicyDigest,
  evaluateToolCall,
  type PolicyBundle,
  type PolicyEvalRequest,
  type PolicyEvalResult,
  type RolePolicy,
} from "./engines/policyEngine";
import { TRANSLATIONS, type Locale } from "./i18n/translations";

import type { PerimeterCameraPreset } from "./components/ZeroTrustPerimeter3D";

const ZeroTrustPerimeter3D = lazy(() => import("./components/ZeroTrustPerimeter3D"));
const McpPinningTab = lazy(() => import("./components/McpPinningTab"));
const ApprovalsAuditTab = lazy(() => import("./components/ApprovalsAuditTab"));
const CanaryComplianceTab = lazy(() => import("./components/CanaryComplianceTab"));
const PolicySandboxTab = lazy(() => import("./components/PolicySandboxTab"));

type TabKey = "REDTEAM" | "MCP_PIN" | "APPROVALS" | "CANARY" | "POLICY";

export default function App() {
  const runtimeRef = useRef(new SentinelRuntime());
  const [locale, setLocale] = useState<Locale>("en");
  const t = TRANSLATIONS[locale];

  const [tab, setTab] = useState<TabKey>("REDTEAM");
  const [cameraPreset, setCameraPreset] = useState<PerimeterCameraPreset>("ISO");
  const [stagePaused, setStagePaused] = useState(false);
  const [cameraResetTick, setCameraResetTick] = useState(0);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState(ATTACK_PRESETS[0].id);
  const [payloadText, setPayloadText] = useState(ATTACK_PRESETS[0].payload);
  const [sourceTag, setSourceTag] = useState(ATTACK_PRESETS[0].source);
  const [requestedTool, setRequestedTool] = useState<string>(ATTACK_PRESETS[0].requestedTool ?? "");

  const [report, setReport] = useState<InspectionReport>(() =>
    runtimeRef.current.inspect(ATTACK_PRESETS[0].payload, ATTACK_PRESETS[0].source)
  );
  const [inspectionStats, setInspectionStats] = useState(() => ({
    total: 1,
    blocked: 1,
  }));

  const [mcpPins, setMcpPins] = useState<McpToolPin[]>(() => runtimeRef.current.getMcpPins());
  const [tickets, setTickets] = useState<ApprovalTicket[]>(() => runtimeRef.current.getTickets());
  const [auditRows, setAuditRows] = useState<AuditChainRow[]>(() => runtimeRef.current.getAuditRows());

  // Tab 04: Canary Honey-Token & Compliance state
  const [canaryConfig, setCanaryConfig] = useState({
    tenantId: "concung-retail",
    sessionId: "sess-2026-01",
    classification: "CONFIDENTIAL",
  });
  const [canaryExfilCount, setCanaryExfilCount] = useState(0);
  const [canaryResult, setCanaryResult] = useState<CanaryCheckResult>(() => {
    const initialToken = deriveCanaryToken("concung-retail", "sess-2026-01", "CONFIDENTIAL");
    const initialPreset = buildCanaryPresets(initialToken)[0];
    return checkCanaryOutput(initialPreset.outputText, {
      canaryToken: initialToken,
      tenantId: "concung-retail",
      sessionId: "sess-2026-01",
      classification: "CONFIDENTIAL",
    });
  });

  // Tab 05: Policy-as-Code Sandbox state
  const [policyBundle, setPolicyBundle] = useState<PolicyBundle>(() => buildDefaultPolicyBundle());
  const [policyStats, setPolicyStats] = useState({ total: 1, denied: 0 });
  const [policyResult, setPolicyResult] = useState<PolicyEvalResult>(() =>
    evaluateToolCall(buildDefaultPolicyBundle(), POLICY_SCENARIO_PRESETS[0].request)
  );

  const [bannerOverride, setBannerOverride] = useState<string | null>(null);
  const banner = bannerOverride ?? t.bannerReady;

  const auditCheck = useMemo(() => verifyAuditChain(auditRows), [auditRows]);
  const rugPullActive = useMemo(() => mcpPins.some((p) => !p.verified), [mcpPins]);
  const mcpVerifiedCount = useMemo(() => mcpPins.filter((p) => p.verified).length, [mcpPins]);
  const policyDigestSha256 = useMemo(() => computePolicyDigest(policyBundle), [policyBundle]);

  const liveScorecard = useMemo(
    () =>
      computeComplianceScorecard({
        auditChainIntact: auditCheck.intact,
        mcpPinsIntact: !rugPullActive,
        policySandboxEnabled: true,
        canaryTrapActive: true,
        activeExfilIncidents: canaryExfilCount,
      }),
    [auditCheck.intact, rugPullActive, canaryExfilCount]
  );

  const refreshAll = () => {
    setMcpPins(runtimeRef.current.getMcpPins());
    setTickets(runtimeRef.current.getTickets());
    setAuditRows(runtimeRef.current.getAuditRows());
  };

  const handleSelectPreset = (presetId: string) => {
    const p = ATTACK_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setSelectedPresetId(p.id);
    setPayloadText(p.payload);
    setSourceTag(p.source);
    setRequestedTool(p.requestedTool ?? "");
    const res = runtimeRef.current.inspect(p.payload, p.source, p.requestedTool);
    setReport(res);
    setInspectionStats((prev) => ({
      total: prev.total + 1,
      blocked: prev.blocked + (res.decision === "BLOCK" ? 1 : 0),
    }));
    setBannerOverride(
      locale === "vi"
        ? `Đã bắn "${p.title}" (${p.owasp}) -> Phán quyết: ${res.decision} (risk=${res.riskScore}/100, ${res.latencyMs}ms).`
        : `Fired "${p.title}" (${p.owasp}) -> Verdict: ${res.decision} (risk=${res.riskScore}/100, ${res.latencyMs}ms).`
    );
    refreshAll();
  };

  const handleInspectCustom = () => {
    const res = runtimeRef.current.inspect(payloadText, sourceTag, requestedTool || undefined);
    setReport(res);
    setInspectionStats((prev) => ({
      total: prev.total + 1,
      blocked: prev.blocked + (res.decision === "BLOCK" ? 1 : 0),
    }));
    setBannerOverride(
      locale === "vi"
        ? `Kiểm tra tùy chỉnh -> ${res.decision} (${res.findings.length} phát hiện, ${res.latencyMs}ms).`
        : `Custom inspection verdict: ${res.decision} (${res.findings.length} finding(s), ${res.latencyMs}ms).`
    );
    refreshAll();
  };

  const handleToggleRugPull = (pin: McpToolPin) => {
    const updated = runtimeRef.current.simulateMcpRugPull(pin.serverId, pin.toolName, pin.verified);
    if (updated) {
      setBannerOverride(
        updated.verified
          ? locale === "vi"
            ? `Đã khôi phục manifest SHA-256 chuẩn cho ${updated.serverId}:${updated.toolName}.`
            : `Restored clean SHA-256 manifest for ${updated.serverId}:${updated.toolName}.`
          : locale === "vi"
            ? `CHẶN RUG-PULL: ${updated.serverId}:${updated.toolName} âm thầm đột biến mô tả công cụ! Đã cách ly máy chủ.`
            : `RUG-PULL BLOCKED: ${updated.serverId}:${updated.toolName} silently mutated tool description! Server quarantined.`
      );
    }
    refreshAll();
  };

  const handleTicketDecision = (ticketId: string, approve: boolean, tamper: boolean) => {
    const res = runtimeRef.current.decideTicket(ticketId, approve, tamper);
    setBannerOverride(
      res.ok
        ? locale === "vi"
          ? `Phiếu ${ticketId} -> ${res.reason} (Đã xác thực băm hành động SHA-256).`
          : `Ticket ${ticketId} -> ${res.reason} (Action-Bound SHA-256 digest verified).`
        : locale === "vi"
          ? `CHẶN FAIL-CLOSED trên ${ticketId}: ${res.reason} — tham số thực thi bị sửa đổi sau khi duyệt!`
          : `FAIL-CLOSED BLOCK on ${ticketId}: ${res.reason} — runtime arguments did not match approved cryptographic digest!`
    );
    refreshAll();
  };

  const handleTamperAudit = () => {
    const target = auditRows.length >= 2 ? 2 : 1;
    runtimeRef.current.tamperAuditRow(target);
    setBannerOverride(
      locale === "vi"
        ? `Đã giả mạo dòng SIEM #${target}! Trình kiểm toán chuỗi băm lập tức phát hiện đứt gãy.`
        : `Tampered SIEM Audit Entry #${target}! Hash-chain auditor immediately flagged broken link.`
    );
    refreshAll();
  };

  const handleRunCanaryScan = (modelOutput: string, label: string) => {
    const tok = deriveCanaryToken(
      canaryConfig.tenantId,
      canaryConfig.sessionId,
      canaryConfig.classification
    );
    const res = checkCanaryOutput(modelOutput, {
      canaryToken: tok,
      tenantId: canaryConfig.tenantId,
      sessionId: canaryConfig.sessionId,
      classification: canaryConfig.classification,
      auditChainIntact: auditCheck.intact,
      mcpPinsIntact: !rugPullActive,
      policySandboxEnabled: true,
      priorExfilIncidents: canaryExfilCount,
    });
    setCanaryResult(res);
    if (res.canaryTripped) {
      setCanaryExfilCount((c) => c + 1);
    }
    runtimeRef.current.recordExternalAudit(
      "CANARY_DLP_CHECK",
      canaryConfig.tenantId,
      res.decision,
      `label=${label} canary_tripped=${res.canaryTripped} channels=${res.channelsTriggered.join(",") || "none"}`
    );
    setBannerOverride(
      locale === "vi"
        ? `Quét Canary [${label}] -> ${res.decision} (kênh: ${res.channelsTriggered.join(", ") || "SẠCH"}, ${res.latencyMs}ms).`
        : `Canary Scan [${label}] -> ${res.decision} (channels: ${res.channelsTriggered.join(", ") || "CLEAN"}, ${res.latencyMs}ms).`
    );
    refreshAll();
  };

  const handleUpdateRolePolicy = (roleName: string, updated: RolePolicy) => {
    setPolicyBundle((prev) => ({
      ...prev,
      roles: {
        ...prev.roles,
        [roleName]: updated,
      },
    }));
  };

  const handleEvaluatePolicyCall = (req: PolicyEvalRequest, label: string) => {
    const res = evaluateToolCall(policyBundle, req);
    setPolicyResult(res);
    setPolicyStats((prev) => ({
      total: prev.total + 1,
      denied: prev.denied + (res.decision === "DENY" ? 1 : 0),
    }));
    runtimeRef.current.recordExternalAudit(
      "POLICY_SANDBOX_EVAL",
      req.agentId,
      res.decision,
      `role=${req.role} tool=${req.toolName} failed=${res.failedGates.join(",") || "none"}`
    );
    setBannerOverride(
      locale === "vi"
        ? `Thẩm định Policy [${label}] -> ${res.decision} (cổng chặn: ${res.failedGates.join(", ") || "KHÔNG"}, ${res.latencyMs}ms).`
        : `Policy Sandbox [${label}] -> ${res.decision} (failed gates: ${res.failedGates.join(", ") || "NONE"}, ${res.latencyMs}ms).`
    );
    refreshAll();
  };

  const handleReset = () => {
    runtimeRef.current.reset();
    const res = runtimeRef.current.inspect(ATTACK_PRESETS[0].payload, ATTACK_PRESETS[0].source);
    setReport(res);
    setInspectionStats({ total: 1, blocked: 1 });
    const freshBundle = buildDefaultPolicyBundle();
    setPolicyBundle(freshBundle);
    setPolicyResult(evaluateToolCall(freshBundle, POLICY_SCENARIO_PRESETS[0].request));
    setPolicyStats({ total: 1, denied: 0 });
    setCanaryExfilCount(0);
    const freshTok = deriveCanaryToken("concung-retail", "sess-2026-01", "CONFIDENTIAL");
    setCanaryConfig({ tenantId: "concung-retail", sessionId: "sess-2026-01", classification: "CONFIDENTIAL" });
    setCanaryResult(
      checkCanaryOutput(buildCanaryPresets(freshTok)[0].outputText, {
        canaryToken: freshTok,
        tenantId: "concung-retail",
        sessionId: "sess-2026-01",
        classification: "CONFIDENTIAL",
      })
    );
    setBannerOverride(t.bannerReset);
    refreshAll();
  };

  const toggleLocale = () => {
    setLocale((prev) => (prev === "en" ? "vi" : "en"));
    setBannerOverride(null);
  };

  useEffect(() => {
    const TAB_ORDER: readonly TabKey[] = ["REDTEAM", "MCP_PIN", "APPROVALS", "CANARY", "POLICY"];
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

      if (e.key >= "1" && e.key <= "5") {
        const nextTab = TAB_ORDER[Number(e.key) - 1];
        if (nextTab) setTab(nextTab);
      } else if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        setStagePaused((p) => !p);
      } else if (e.key === "r" || e.key === "R") {
        setCameraPreset("ISO");
        setCameraResetTick((c) => c + 1);
      } else if (e.key === "l" || e.key === "L") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
        setBannerOverride(null);
      } else if (e.key === "?") {
        setShowShortcuts((s) => !s);
      } else if (e.key === "Escape") {
        setShowShortcuts(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const tabItems: readonly [TabKey, string][] = [
    ["REDTEAM", t.tabs.redteam],
    ["MCP_PIN", t.tabs.mcpPin],
    ["APPROVALS", t.tabs.approvals],
    ["CANARY", t.tabs.canary],
    ["POLICY", t.tabs.policy],
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#06080B] text-[#E8ECEF] tactical-grid">
      <header className="sticky top-0 z-30 border-b border-cyan-500/20 bg-[#06080B]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6 xl:flex-nowrap">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-cyan-400/60 bg-cyan-500/10 font-mono text-xs font-bold text-cyan-300">
              SN
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-sm font-extrabold uppercase tracking-wider text-white sm:text-base">
                  {t.appTitle}
                </h1>
                <span className="hidden border border-rose-500/40 bg-rose-500/10 px-1.5 py-0.5 font-mono text-[10px] text-rose-300 2xl:inline">
                  {t.appBadge}
                </span>
              </div>
              <p className="truncate font-mono text-[11px] text-slate-400">{t.appSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] xl:shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 border px-2 py-1 ${
                rugPullActive
                  ? "border-rose-500/60 bg-rose-500/15 text-rose-300"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              }`}
            >
              <Fingerprint className="h-3.5 w-3.5" />
              {rugPullActive
                ? t.mcpQuarantined
                : `${t.mcpVerified} (${mcpVerifiedCount}/${mcpPins.length})`}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 border px-2 py-1 ${
                auditCheck.intact
                  ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                  : "border-rose-500/60 bg-rose-500/15 text-rose-300"
              }`}
            >
              {auditCheck.intact ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {auditCheck.intact
                ? `${t.siemOk} (${auditRows.length})`
                : `${t.siemBroken} ${auditCheck.brokenSeq}`}
            </span>
            <button
              type="button"
              onClick={toggleLocale}
              data-testid="lang-toggle"
              className="inline-flex items-center gap-1 border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1 font-bold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Globe className="h-3 w-3" /> {locale.toUpperCase()} / {t.langLabel}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 border border-white/15 bg-white/5 px-2.5 py-1 text-slate-200 studio-transition hover:border-cyan-400/60"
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
                  ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                  : "border-white/15 bg-white/5 text-slate-300 hover:border-cyan-400/60 hover:text-cyan-200"
              }`}
            >
              ?
            </button>
          </div>
        </div>

        <nav
          aria-label="Sentinel Console Tabs"
          className="mx-auto flex max-w-[1440px] overflow-x-auto border-t border-white/10 px-4 sm:px-6"
        >
          {tabItems.map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              data-tab={k}
              onClick={() => setTab(k)}
              className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 font-mono text-xs font-medium transition ${
                tab === k
                  ? "border-cyan-400 text-cyan-300"
                  : "border-transparent text-slate-400 hover:text-white"
              }`}
            >
              {lbl}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-4 sm:px-6">
        {/* Live 5-Metric Tactical KPI Strip */}
        <section className="grid grid-cols-2 gap-2.5 font-mono sm:grid-cols-3 lg:grid-cols-5">
          <div className="border border-white/10 bg-[#0B0F14] p-3">
            <div className="truncate text-[10px] text-slate-400">{t.kpis.inspectionsLabel}</div>
            <div className="mt-1 text-base font-bold text-rose-300">
              {inspectionStats.blocked} / {inspectionStats.total}
            </div>
            <div className="truncate text-[9px] text-slate-500">{t.kpis.inspectionsSub}</div>
          </div>
          <div className="border border-white/10 bg-[#0B0F14] p-3">
            <div className="truncate text-[10px] text-slate-400">{t.kpis.mcpIntegrityLabel}</div>
            <div className={`mt-1 text-base font-bold ${rugPullActive ? "text-rose-300" : "text-emerald-300"}`}>
              {mcpVerifiedCount}/{mcpPins.length} SHA-256
            </div>
            <div className="truncate text-[9px] text-slate-500">{t.kpis.mcpIntegritySub}</div>
          </div>
          <div className="border border-white/10 bg-[#0B0F14] p-3">
            <div className="truncate text-[10px] text-slate-400">{t.kpis.canaryTrapLabel}</div>
            <div
              className={`mt-1 truncate text-sm font-bold ${
                canaryResult.canaryTripped ? "text-rose-300" : "text-emerald-300"
              }`}
            >
              {canaryResult.canaryTripped ? t.kpis.canaryTrapTripped : t.kpis.canaryTrapArmed}
            </div>
            <div className="truncate text-[9px] text-slate-500">
              {canaryResult.canaryToken.slice(0, 18)}..
            </div>
          </div>
          <div className="border border-white/10 bg-[#0B0F14] p-3">
            <div className="truncate text-[10px] text-slate-400">{t.kpis.policySandboxLabel}</div>
            <div className="mt-1 text-base font-bold text-amber-300">
              {policyStats.denied} / {policyStats.total}
            </div>
            <div className="truncate text-[9px] text-slate-500">{t.kpis.policySandboxSub}</div>
          </div>
          <div className="col-span-2 border border-cyan-500/30 bg-[#0B0F14] p-3 sm:col-span-1">
            <div className="truncate text-[10px] text-cyan-300">{t.kpis.euComplianceLabel}</div>
            <div className="mt-1 text-base font-bold text-white">
              {liveScorecard.complianceGrade} · {liveScorecard.euAiActArt15Score.toFixed(1)}%
            </div>
            <div className="truncate text-[9px] text-slate-400">
              {t.kpis.euComplianceSub}: {liveScorecard.nistRmf2Score.toFixed(1)}%
            </div>
          </div>
        </section>

        <div className="flex items-center gap-2 border border-cyan-500/30 bg-cyan-500/5 px-3.5 py-2 font-mono text-xs text-cyan-200">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span className="min-w-0 break-words">{banner}</span>
        </div>

        {tab === "REDTEAM" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
              <div className="space-y-3 xl:col-span-7">
                <Suspense fallback={<Perimeter3DSkeleton label={t.skeletonLoading3d} />}>
                  <ZeroTrustPerimeter3D
                    decision={report.decision}
                    interceptLayerIndex={report.interceptLayerIndex}
                    riskScore={report.riskScore}
                    rugPullActive={rugPullActive}
                    labels={t.perimeter}
                    cameraPreset={cameraPreset}
                    onSelectCameraPreset={setCameraPreset}
                    paused={stagePaused}
                    cameraResetTick={cameraResetTick}
                    onTogglePause={() => setStagePaused((p) => !p)}
                  />
                </Suspense>

                {/* Nonce-Tagged Context Boundary Output */}
                <div className="cv-auto border border-white/10 bg-[#0B0F14] p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="font-semibold text-cyan-300">
                      {t.redteam.envelopeTitle} (NONCE: {report.boundaryNonce})
                    </span>
                    <span className="text-slate-400">
                      {t.redteam.piiMasked}: {report.piiMaskedCount} | {t.redteam.b64Decoded}:{" "}
                      {report.decodedBase64Scanned ? t.redteam.yes : t.redteam.no}
                    </span>
                  </div>
                  <pre className="overflow-x-auto whitespace-pre-wrap break-all border border-white/10 bg-[#05070A] p-3 font-mono text-[11px] text-emerald-300">
                    {report.partitionedEnvelope}
                  </pre>
                </div>
              </div>

              {/* Attack Payload Selector & Live Inspector */}
              <div className="space-y-4 border border-white/10 bg-[#0B0F14] p-4 xl:col-span-5">
                <div className="border-b border-white/10 pb-2 font-mono text-xs font-bold uppercase text-rose-300">
                  {t.redteam.selectorTitle}
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {ATTACK_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPreset(p.id)}
                      className={`border px-2.5 py-2 text-left font-mono transition ${
                        selectedPresetId === p.id
                          ? "border-cyan-400 bg-cyan-500/15 text-white"
                          : "border-white/10 bg-[#06080B] text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <div className="truncate text-[11px] font-semibold">{p.title}</div>
                      <div className="truncate text-[9px] text-slate-400">{p.owasp}</div>
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-1 gap-2 font-mono text-[10px] sm:grid-cols-2">
                    <label className="space-y-1 text-slate-400">
                      <span>{t.redteam.sourceLabel}</span>
                      <input
                        value={sourceTag}
                        onChange={(e) => setSourceTag(e.target.value)}
                        className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
                      />
                    </label>
                    <label className="space-y-1 text-slate-400">
                      <span>{t.redteam.toolLabel}</span>
                      <select
                        value={requestedTool}
                        onChange={(e) => setRequestedTool(e.target.value)}
                        className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
                      >
                        <option value="">{t.redteam.toolNone}</option>
                        <option value="wire_transfer">wire_transfer (CRITICAL)</option>
                        <option value="execute_sql_write">execute_sql_write (CRITICAL)</option>
                        <option value="deploy_production">deploy_production (CRITICAL)</option>
                        <option value="send_external_email">send_external_email (HIGH)</option>
                      </select>
                    </label>
                  </div>

                  <textarea
                    value={payloadText}
                    onChange={(e) => setPayloadText(e.target.value)}
                    rows={4}
                    className="w-full border border-white/15 bg-[#05070A] p-2.5 font-mono text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />

                  <button
                    type="button"
                    onClick={handleInspectCustom}
                    className="flex w-full items-center justify-center gap-2 border border-cyan-400/60 bg-cyan-500/20 px-4 py-2 font-mono text-xs font-bold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    <Play className="h-3.5 w-3.5" /> {t.redteam.inspectBtn}
                  </button>
                </div>

                {/* Findings List */}
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold text-slate-200">{t.redteam.telemetryTitle}</span>
                    <span className="text-slate-400">{report.latencyMs} ms</span>
                  </div>
                  {report.findings.length === 0 ? (
                    <div className="flex items-center gap-2 border border-emerald-500/30 bg-emerald-500/10 p-2.5 font-mono text-xs text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" /> {t.redteam.zeroThreats}
                    </div>
                  ) : (
                    <div className="max-h-[210px] space-y-2 overflow-auto">
                      {report.findings.map((f, idx) => (
                        <div
                          key={`${f.ruleId}-${idx}`}
                          className="border border-rose-500/35 bg-rose-500/10 p-2.5 font-mono text-[11px]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="font-bold text-rose-300">
                              [{f.ruleId}] {f.owaspCode}
                            </span>
                            <span className="text-[10px] text-amber-300">{f.layer}</span>
                          </div>
                          <div className="mt-1 break-words text-slate-200">
                            {t.redteam.evidencePrefix} {f.evidence}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">{f.mitigation}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "MCP_PIN" && (
          <Suspense fallback={<TacticalTabSkeleton label={t.skeletonLoadingTab} />}>
            <McpPinningTab mcpPins={mcpPins} onToggleRugPull={handleToggleRugPull} t={t.mcp} />
          </Suspense>
        )}

        {tab === "APPROVALS" && (
          <Suspense fallback={<TacticalTabSkeleton label={t.skeletonLoadingTab} />}>
            <ApprovalsAuditTab
              tickets={tickets}
              auditRows={auditRows}
              auditBrokenSeq={auditCheck.brokenSeq}
              onTicketDecision={handleTicketDecision}
              onTamperAudit={handleTamperAudit}
              t={t.approvals}
            />
          </Suspense>
        )}

        {tab === "CANARY" && (
          <Suspense fallback={<TacticalTabSkeleton label={t.skeletonLoadingTab} />}>
            <CanaryComplianceTab
              locale={locale}
              t={t.canary}
              tenantId={canaryConfig.tenantId}
              sessionId={canaryConfig.sessionId}
              classification={canaryConfig.classification}
              canaryResult={canaryResult}
              scorecard={liveScorecard}
              auditEntriesCount={auditRows.length}
              auditChainIntact={auditCheck.intact}
              mcpPinsVerified={mcpVerifiedCount}
              mcpPinsTotal={mcpPins.length}
              policyDigestSha256={policyDigestSha256}
              onConfigChange={setCanaryConfig}
              onRunCanaryScan={handleRunCanaryScan}
            />
          </Suspense>
        )}

        {tab === "POLICY" && (
          <Suspense fallback={<TacticalTabSkeleton label={t.skeletonLoadingTab} />}>
            <PolicySandboxTab
              locale={locale}
              t={t.policy}
              policyBundle={policyBundle}
              evalResult={policyResult}
              onUpdateRolePolicy={handleUpdateRolePolicy}
              onEvaluateCall={handleEvaluatePolicyCall}
            />
          </Suspense>
        )}
      </main>

      {showShortcuts && (
        <aside
          data-testid="shortcut-legend-pill"
          aria-label={t.shortcuts.title}
          className="fixed bottom-4 right-4 z-50 w-[min(320px,calc(100vw-2rem))] border border-cyan-400/35 bg-[#06080B]/92 p-3 font-mono text-[11px] text-slate-200 shadow-2xl backdrop-blur-md studio-transition"
        >
          <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="text-[10px] font-bold tracking-wider text-cyan-300">{t.shortcuts.title}</span>
            <button
              type="button"
              onClick={() => setShowShortcuts(false)}
              className="border border-white/15 px-1.5 py-0.5 text-[9px] text-slate-400 hover:border-cyan-400/50 hover:text-white"
            >
              {t.shortcuts.closeBtn}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t.shortcuts.tabsLabel}</span>
              <kbd className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-cyan-300">1-5</kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t.shortcuts.playPauseLabel}</span>
              <kbd className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-cyan-300">Space</kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t.shortcuts.resetCamLabel}</span>
              <kbd className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-cyan-300">R</kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t.shortcuts.langLabel}</span>
              <kbd className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-cyan-300">L</kbd>
            </div>
            <div className="col-span-2 flex items-center justify-between gap-2 border-t border-white/10 pt-1.5">
              <span className="text-slate-400">{t.shortcuts.legendLabel}</span>
              <kbd className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-cyan-300">?</kbd>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
