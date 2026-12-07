import React, { startTransition, useDeferredValue, useMemo, useState } from "react";
import { CheckCircle2, Download, Play, Printer, ShieldAlert, Zap } from "lucide-react";
import McpPinningTab from "./McpPinningTab";
import ApprovalsAuditTab from "./ApprovalsAuditTab";
import CanaryComplianceTab from "./CanaryComplianceTab";
import PolicySandboxTab from "./PolicySandboxTab";
import {
  buildSarifReport,
  computeAuditMerkleRoot,
  computeShannonEntropy,
  evaluateTokenCircuitBreaker,
  type ApprovalTicket,
  type AuditChainRow,
  type InspectionReport,
  type McpToolPin,
  type TokenCircuitBreakerResult,
} from "../engines/sentinelEngine";
import {
  buildCanaryPresets,
  checkCanaryOutput,
  computeComplianceScorecard,
  deriveCanaryToken,
  type CanaryCheckResult,
} from "../engines/canaryEngine";
import {
  POLICY_SCENARIO_PRESETS,
  buildDefaultPolicyBundle,
  computePolicyDigest,
  evaluateToolCall,
  type PolicyBundle,
  type PolicyEvalRequest,
  type PolicyEvalResult,
  type RolePolicy,
} from "../engines/policyEngine";
import type { Locale, TranslationCatalog } from "../i18n/translations";

export type WorkbenchTabKey = "REDTEAM" | "MCP_PIN" | "APPROVALS" | "CANARY" | "POLICY";

export interface WorkbenchDeepProps {
  locale: Locale;
  t: TranslationCatalog;
  activeTab: WorkbenchTabKey;
  onSelectTab: (tab: WorkbenchTabKey) => void;
  payloadText: string;
  sourceTag: string;
  requestedTool: string;
  onPayloadTextChange: (val: string) => void;
  onSourceTagChange: (val: string) => void;
  onRequestedToolChange: (val: string) => void;
  onInspectCustom: () => void;
  report: InspectionReport;
  inspectionStats: { total: number; blocked: number };
  mcpPins: McpToolPin[];
  tickets: ApprovalTicket[];
  auditRows: AuditChainRow[];
  auditIntact: boolean;
  auditBrokenSeq: number | null;
  rugPullActive: boolean;
  breakerResult: TokenCircuitBreakerResult;
  onUpdateBreaker: (next: TokenCircuitBreakerResult) => void;
  onToggleRugPull: (pin: McpToolPin) => void;
  onTicketDecision: (ticketId: string, approve: boolean, tamper: boolean) => void;
  onTamperAudit: () => void;
  onExternalAudit: (eventType: string, actor: string, decision: string, summary: string, bannerMsg: string) => void;
}

function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const WorkbenchDeep: React.FC<WorkbenchDeepProps> = ({
  locale,
  t,
  activeTab,
  onSelectTab,
  payloadText,
  sourceTag,
  requestedTool,
  onPayloadTextChange,
  onSourceTagChange,
  onRequestedToolChange,
  onInspectCustom,
  report,
  inspectionStats,
  mcpPins,
  tickets,
  auditRows,
  auditIntact,
  auditBrokenSeq,
  rugPullActive,
  breakerResult,
  onUpdateBreaker,
  onToggleRugPull,
  onTicketDecision,
  onTamperAudit,
  onExternalAudit,
}) => {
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

  const [policyBundle, setPolicyBundle] = useState<PolicyBundle>(() => buildDefaultPolicyBundle());
  const [policyStats, setPolicyStats] = useState({ total: 1, denied: 0 });
  const [policyResult, setPolicyResult] = useState<PolicyEvalResult>(() =>
    evaluateToolCall(buildDefaultPolicyBundle(), POLICY_SCENARIO_PRESETS[0].request)
  );

  // Token-Rate Circuit Breaker interactive workbench inputs
  const [cbWindowTokens, setCbWindowTokens] = useState(breakerResult.tokensInWindow);
  const [cbRequestTokens, setCbRequestTokens] = useState(breakerResult.requestedTokens);
  const [cbViolations, setCbViolations] = useState(breakerResult.consecutiveViolations);

  const deferredPayloadText = useDeferredValue(payloadText);
  const deferredPolicyBundle = useDeferredValue(policyBundle);
  const deferredAuditRows = useDeferredValue(auditRows);

  const mcpVerifiedCount = useMemo(() => mcpPins.filter((p) => p.verified).length, [mcpPins]);
  const policyDigestSha256 = useMemo(
    () => computePolicyDigest(deferredPolicyBundle),
    [deferredPolicyBundle]
  );
  const merkleRoot = useMemo(
    () => computeAuditMerkleRoot(deferredAuditRows.map((r) => r.entryHash)),
    [deferredAuditRows]
  );

  const liveScorecard = useMemo(
    () =>
      computeComplianceScorecard({
        auditChainIntact: auditIntact,
        mcpPinsIntact: !rugPullActive,
        policySandboxEnabled: true,
        canaryTrapActive: true,
        activeExfilIncidents: canaryExfilCount,
      }),
    [auditIntact, rugPullActive, canaryExfilCount]
  );

  const payloadEntropy = useMemo(
    () => computeShannonEntropy(deferredPayloadText.trim()),
    [deferredPayloadText]
  );

  const handleRunCanaryScan = (modelOutput: string, label: string) => {
    startTransition(() => {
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
        auditChainIntact: auditIntact,
        mcpPinsIntact: !rugPullActive,
        policySandboxEnabled: true,
        priorExfilIncidents: canaryExfilCount,
      });
      setCanaryResult(res);
      if (res.canaryTripped) {
        setCanaryExfilCount((c) => c + 1);
      }
      onExternalAudit(
        "CANARY_DLP_CHECK",
        canaryConfig.tenantId,
        res.decision,
        `label=${label} canary_tripped=${res.canaryTripped} channels=${res.channelsTriggered.join(",") || "none"}`,
        locale === "vi"
          ? `Quét Canary [${label}] -> ${res.decision} (kênh: ${res.channelsTriggered.join(", ") || "SẠCH"}).`
          : `Canary Scan [${label}] -> ${res.decision} (channels: ${res.channelsTriggered.join(", ") || "CLEAN"}).`
      );
    });
  };

  const handleUpdateRolePolicy = (roleName: string, updated: RolePolicy) => {
    startTransition(() => {
      setPolicyBundle((prev) => ({
        ...prev,
        roles: {
          ...prev.roles,
          [roleName]: updated,
        },
      }));
    });
  };

  const handleEvaluatePolicyCall = (req: PolicyEvalRequest, label: string) => {
    startTransition(() => {
      const res = evaluateToolCall(policyBundle, req);
      setPolicyResult(res);
      setPolicyStats((prev) => ({
        total: prev.total + 1,
        denied: prev.denied + (res.decision === "DENY" ? 1 : 0),
      }));
      onExternalAudit(
        "POLICY_SANDBOX_EVAL",
        req.agentId,
        res.decision,
        `role=${req.role} tool=${req.toolName} failed=${res.failedGates.join(",") || "none"}`,
        locale === "vi"
          ? `Thẩm định Policy [${label}] -> ${res.decision} (cổng chặn: ${res.failedGates.join(", ") || "KHÔNG"}).`
          : `Policy Sandbox [${label}] -> ${res.decision} (failed gates: ${res.failedGates.join(", ") || "NONE"}).`
      );
    });
  };

  const handleEvalBreaker = () => {
    startTransition(() => {
      const res = evaluateTokenCircuitBreaker({
        tokensInWindow: cbWindowTokens,
        requestedTokens: cbRequestTokens,
        windowLimitTokens: 120000,
        burstLimitTokens: 16000,
        consecutiveViolations: cbViolations,
        cooldownRemainingSec: 0,
      });
      setCbViolations(res.consecutiveViolations);
      onUpdateBreaker(res);
      onExternalAudit(
        "TOKEN_CIRCUIT_BREAKER",
        "llm-gateway",
        res.decision,
        `state=${res.state} util=${res.utilizationPct}% reason=${res.reason}`,
        locale === "vi"
          ? `Cầu dao Token -> ${res.state} / ${res.decision} (${res.utilizationPct}% tải).`
          : `Token Circuit Breaker -> ${res.state} / ${res.decision} (${res.utilizationPct}% load).`
      );
    });
  };

  const handleExportSarif = () => {
    const sarif = buildSarifReport(report, auditRows);
    downloadText("sentinel-agent-firewall.sarif.json", sarif, "application/sarif+json;charset=utf-8");
  };

  const tabItems: readonly [WorkbenchTabKey, string][] = [
    ["REDTEAM", t.tabs.redteam],
    ["MCP_PIN", t.tabs.mcpPin],
    ["APPROVALS", t.tabs.approvals],
    ["CANARY", t.tabs.canary],
    ["POLICY", t.tabs.policy],
  ];

  return (
    <section id="deep-workbench" className="space-y-4 border-t border-emerald-500/20 pt-5">
      {/* Live 5-Metric Operational KPI Row (Below Hero Fold — never steals Hero viewport!) */}
      <div className="grid grid-cols-2 gap-2.5 font-mono sm:grid-cols-3 lg:grid-cols-5">
        <div className="border border-white/10 bg-[#0B0F14] p-3">
          <div className="text-[10px] text-slate-400">{t.kpis.inspectionsLabel}</div>
          <div className="mt-1 text-base font-bold text-rose-300">
            {inspectionStats.blocked} / {inspectionStats.total}
          </div>
          <div className="text-[10px] text-slate-500">{t.kpis.inspectionsSub}</div>
        </div>
        <div className="border border-white/10 bg-[#0B0F14] p-3">
          <div className="text-[10px] text-slate-400">{t.kpis.mcpIntegrityLabel}</div>
          <div className={`mt-1 text-base font-bold ${rugPullActive ? "text-rose-300" : "text-emerald-300"}`}>
            {mcpVerifiedCount}/{mcpPins.length} SHA-256
          </div>
          <div className="text-[10px] text-slate-500">{t.kpis.mcpIntegritySub}</div>
        </div>
        <div className="border border-white/10 bg-[#0B0F14] p-3">
          <div className="text-[10px] text-slate-400">{t.kpis.canaryTrapLabel}</div>
          <div className={`mt-1 text-sm font-bold ${canaryResult.canaryTripped ? "text-rose-300" : "text-emerald-300"}`}>
            {canaryResult.canaryTripped ? t.kpis.canaryTrapTripped : t.kpis.canaryTrapArmed}
          </div>
          <div className="text-[10px] text-slate-500">{canaryResult.canaryToken.slice(0, 16)}</div>
        </div>
        <div className="border border-white/10 bg-[#0B0F14] p-3">
          <div className="text-[10px] text-slate-400">{t.kpis.policySandboxLabel}</div>
          <div className="mt-1 text-base font-bold text-amber-300">
            {policyStats.denied} / {policyStats.total}
          </div>
          <div className="text-[10px] text-slate-500">{t.kpis.policySandboxSub}</div>
        </div>
        <div className="col-span-2 border border-emerald-500/30 bg-[#0B0F14] p-3 sm:col-span-1">
          <div className="text-[10px] text-emerald-300">{t.kpis.euComplianceLabel}</div>
          <div className="mt-1 text-base font-bold text-white">
            {liveScorecard.complianceGrade} · {liveScorecard.euAiActArt15Score.toFixed(1)}%
          </div>
          <div className="text-[10px] text-slate-400">
            {t.kpis.euComplianceSub}: {liveScorecard.nistRmf2Score.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Live OWASP LLM01-10 Posture Telemetry Strip + Token-Rate Circuit Breaker */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="border border-white/10 bg-[#0B0F14] p-4 font-mono xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
            <span className="text-xs font-bold uppercase text-emerald-300">{t.workbench.owaspStripTitle}</span>
            <span className="text-[10px] text-slate-400">
              {t.workbench.merkleRootLabel}: <span className="text-amber-300">{merkleRoot.slice(0, 18)}</span>
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {liveScorecard.owaspLlmControls.map((ctrl) => (
              <div
                key={ctrl.code}
                className="border border-white/10 bg-[#06090E] p-2"
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-emerald-300">{ctrl.code}</span>
                  <span className={ctrl.score >= 92 ? "text-emerald-300" : "text-amber-300"}>
                    {ctrl.score}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full bg-white/10">
                  <div
                    className={ctrl.score >= 92 ? "h-full bg-emerald-400" : "h-full bg-amber-400"}
                    style={{ width: `${ctrl.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* LLM10 Token-Rate & Burst Circuit Breaker Simulator */}
        <div className="space-y-3 border border-white/10 bg-[#0B0F14] p-4 font-mono xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-amber-300">
              <Zap className="h-3.5 w-3.5" /> {t.workbench.breakerTitle}
            </span>
            <span
              className={`border px-2 py-0.5 text-[10px] font-bold ${
                breakerResult.state === "OPEN"
                  ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                  : breakerResult.state === "HALF_OPEN"
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                    : "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
              }`}
            >
              {breakerResult.state} · {breakerResult.utilizationPct}%
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-[10px]">
            <label className="space-y-1 text-slate-400">
              <span>{t.workbench.breakerWindowLabel}</span>
              <input
                type="number"
                min={0}
                max={120000}
                step={4000}
                value={cbWindowTokens}
                onChange={(e) => setCbWindowTokens(Math.max(0, Number(e.target.value) || 0))}
                className="w-full border border-white/15 bg-[#06090E] px-2 py-1 text-xs text-white"
              />
            </label>
            <label className="space-y-1 text-slate-400">
              <span>{t.workbench.breakerReqLabel}</span>
              <input
                type="number"
                min={0}
                max={40000}
                step={1000}
                value={cbRequestTokens}
                onChange={(e) => setCbRequestTokens(Math.max(0, Number(e.target.value) || 0))}
                className="w-full border border-white/15 bg-[#06090E] px-2 py-1 text-xs text-white"
              />
            </label>
            <label className="space-y-1 text-slate-400">
              <span>{t.workbench.breakerViolationsLabel}</span>
              <input
                type="number"
                min={0}
                max={5}
                value={cbViolations}
                onChange={(e) => setCbViolations(Math.max(0, Number(e.target.value) || 0))}
                className="w-full border border-white/15 bg-[#06090E] px-2 py-1 text-xs text-white"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <span className="text-slate-300">
              {breakerResult.decision} · {breakerResult.reason}
            </span>
            <button
              type="button"
              onClick={handleEvalBreaker}
              className="border border-amber-400/60 bg-amber-500/15 px-3 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25"
            >
              {t.workbench.breakerEvalBtn}
            </button>
          </div>
        </div>
      </div>

      {/* Workbench Header & Module Switcher + Exports */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-emerald-500/25 bg-[#0B0F14] px-4 py-3 font-mono">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            {t.workbench.sectionTitle}
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-400">{t.workbench.sectionSub}</p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportSarif}
            className="inline-flex items-center gap-1.5 border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
          >
            <Download className="h-3.5 w-3.5" /> {t.workbench.exportSarifBtn}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 border border-amber-400/50 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
          >
            <Printer className="h-3.5 w-3.5" /> {t.workbench.printReportBtn}
          </button>
        </div>
      </div>

      <nav
        aria-label="Deep Security Workbench Modules"
        className="no-print flex flex-wrap gap-1.5 font-mono"
      >
        {tabItems.map(([k, lbl], idx) => (
          <button
            key={k}
            type="button"
            data-tab={k}
            onClick={() => onSelectTab(k)}
            className={`border px-3 py-2 text-xs font-semibold studio-transition ${
              activeTab === k
                ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                : "border-white/10 bg-[#0B0F14] text-slate-300 hover:border-emerald-400/40 hover:text-white"
            }`}
          >
            0{idx + 1} · {lbl}
          </button>
        ))}
      </nav>

      {/* Active Workbench Module */}
      {activeTab === "REDTEAM" && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="space-y-3 border border-white/10 bg-[#0B0F14] p-4 font-mono xl:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 text-xs">
              <span className="font-bold uppercase text-rose-300">{t.redteam.selectorTitle}</span>
              <span className="text-[10px] text-amber-300">H(x) = {payloadEntropy.toFixed(4)} bits/ch</span>
            </div>
            <div className="grid grid-cols-1 gap-2 text-[10px] sm:grid-cols-2">
              <label className="space-y-1 text-slate-400">
                <span>{t.redteam.sourceLabel}</span>
                <input
                  value={sourceTag}
                  onChange={(e) => onSourceTagChange(e.target.value)}
                  className="w-full border border-white/15 bg-[#06090E] px-2 py-1.5 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-slate-400">
                <span>{t.redteam.toolLabel}</span>
                <select
                  value={requestedTool}
                  onChange={(e) => onRequestedToolChange(e.target.value)}
                  className="w-full border border-white/15 bg-[#06090E] px-2 py-1.5 text-xs text-white"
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
              onChange={(e) => onPayloadTextChange(e.target.value)}
              rows={4}
              className="w-full border border-white/15 bg-[#06090E] p-2.5 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={onInspectCustom}
              className="flex w-full items-center justify-center gap-2 border border-emerald-400/60 bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30"
            >
              <Play className="h-3.5 w-3.5" /> {t.redteam.inspectBtn}
            </button>
          </div>

          <div className="space-y-3 border border-white/10 bg-[#0B0F14] p-4 font-mono xl:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 text-[11px]">
              <span className="font-bold text-emerald-300">
                {t.redteam.envelopeTitle} (NONCE: {report.boundaryNonce})
              </span>
              <span className="text-slate-400">
                {t.redteam.piiMasked}: {report.piiMaskedCount} | {t.redteam.b64Decoded}:{" "}
                {report.decodedBase64Scanned ? t.redteam.yes : t.redteam.no}
              </span>
            </div>
            <pre className="scroll-contain max-h-[130px] overflow-auto whitespace-pre-wrap break-all border border-white/10 bg-[#06090E] p-3 text-[11px] text-emerald-300">
              {report.partitionedEnvelope}
            </pre>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-200">{t.redteam.telemetryTitle}</span>
                <span className="text-slate-400">{report.latencyMs} ms</span>
              </div>
              {report.findings.length === 0 ? (
                <div className="flex items-center gap-2 border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" /> {t.redteam.zeroThreats}
                </div>
              ) : (
                <div className="scroll-contain max-h-[160px] space-y-2 overflow-auto">
                  {report.findings.map((f, idx) => (
                    <div
                      key={`${f.ruleId}-${idx}`}
                      className="border border-rose-500/35 bg-rose-500/10 p-2.5 text-[11px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 font-bold text-rose-300">
                          <ShieldAlert className="h-3 w-3" /> [{f.ruleId}] {f.owaspCode}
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
      )}

      {activeTab === "MCP_PIN" && (
        <McpPinningTab mcpPins={mcpPins} onToggleRugPull={onToggleRugPull} t={t.mcp} />
      )}

      {activeTab === "APPROVALS" && (
        <ApprovalsAuditTab
          tickets={tickets}
          auditRows={auditRows}
          auditBrokenSeq={auditBrokenSeq}
          onTicketDecision={onTicketDecision}
          onTamperAudit={onTamperAudit}
          t={t.approvals}
        />
      )}

      {activeTab === "CANARY" && (
        <CanaryComplianceTab
          locale={locale}
          t={t.canary}
          tenantId={canaryConfig.tenantId}
          sessionId={canaryConfig.sessionId}
          classification={canaryConfig.classification}
          canaryResult={canaryResult}
          scorecard={liveScorecard}
          auditEntriesCount={auditRows.length}
          auditChainIntact={auditIntact}
          mcpPinsVerified={mcpVerifiedCount}
          mcpPinsTotal={mcpPins.length}
          policyDigestSha256={policyDigestSha256}
          onConfigChange={setCanaryConfig}
          onRunCanaryScan={handleRunCanaryScan}
        />
      )}

      {activeTab === "POLICY" && (
        <PolicySandboxTab
          locale={locale}
          t={t.policy}
          policyBundle={policyBundle}
          evalResult={policyResult}
          onUpdateRolePolicy={handleUpdateRolePolicy}
          onEvaluateCall={handleEvaluatePolicyCall}
        />
      )}
    </section>
  );
};

export default WorkbenchDeep;
