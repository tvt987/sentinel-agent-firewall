import React, { startTransition, useDeferredValue, useMemo, useState } from "react";
import { CheckCircle2, Code2, Download, Play, ShieldAlert, Sliders } from "lucide-react";
import {
  ALL_CATALOG_TOOLS,
  POLICY_SCENARIO_PRESETS,
  computePolicyDigest,
  exportPolicyYaml,
  type PolicyBundle,
  type PolicyEvalRequest,
  type PolicyEvalResult,
  type RolePolicy,
} from "../engines/policyEngine";
import type { Locale, TranslationCatalog } from "../i18n/translations";

interface PolicySandboxTabProps {
  locale: Locale;
  t: TranslationCatalog["policy"];
  policyBundle: PolicyBundle;
  evalResult: PolicyEvalResult;
  onUpdateRolePolicy: (roleName: string, updated: RolePolicy) => void;
  onEvaluateCall: (req: PolicyEvalRequest, label: string) => void;
}

function downloadYamlFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "application/x-yaml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const PolicySandboxTab: React.FC<PolicySandboxTabProps> = ({
  locale,
  t,
  policyBundle,
  evalResult,
  onUpdateRolePolicy,
  onEvaluateCall,
}) => {
  const roleKeys = useMemo(() => Object.keys(policyBundle.roles).sort(), [policyBundle.roles]);
  const [editingRole, setEditingRole] = useState<string>("finance_analyst");
  const [selectedPresetId, setSelectedPresetId] = useState<string>(POLICY_SCENARIO_PRESETS[0].id);

  const [reqRole, setReqRole] = useState<string>(POLICY_SCENARIO_PRESETS[0].request.role);
  const [toolName, setToolName] = useState<string>(POLICY_SCENARIO_PRESETS[0].request.toolName);
  const [spendUsd, setSpendUsd] = useState<number>(POLICY_SCENARIO_PRESETS[0].request.spendUsd ?? 0);
  const [sessionUsedUsd, setSessionUsedUsd] = useState<number>(
    POLICY_SCENARIO_PRESETS[0].request.sessionSpendUsedUsd ?? 0
  );
  const [callsInWindow, setCallsInWindow] = useState<number>(
    POLICY_SCENARIO_PRESETS[0].request.callsInWindow ?? 0
  );
  const [egressUrl, setEgressUrl] = useState<string>(POLICY_SCENARIO_PRESETS[0].request.egressUrl ?? "");
  const [sqlQuery, setSqlQuery] = useState<string>(POLICY_SCENARIO_PRESETS[0].request.sqlQuery ?? "");

  const currentRolePolicy = policyBundle.roles[editingRole] ?? policyBundle.roles[roleKeys[0]];
  const deferredPolicyBundle = useDeferredValue(policyBundle);
  const yamlPreview = useMemo(() => exportPolicyYaml(deferredPolicyBundle), [deferredPolicyBundle]);
  const policyDigest = useMemo(() => computePolicyDigest(deferredPolicyBundle), [deferredPolicyBundle]);

  const handleToggleTool = (tool: string) => {
    const isAllowed = currentRolePolicy.allowedTools.includes(tool);
    const nextAllowed = isAllowed
      ? currentRolePolicy.allowedTools.filter((x) => x !== tool)
      : [...currentRolePolicy.allowedTools, tool];
    const nextDenied = isAllowed
      ? currentRolePolicy.deniedTools
      : currentRolePolicy.deniedTools.filter((x) => x !== tool);
    startTransition(() => {
      onUpdateRolePolicy(currentRolePolicy.role, {
        ...currentRolePolicy,
        allowedTools: nextAllowed,
        deniedTools: nextDenied,
      });
    });
  };

  const handleSelectScenario = (presetId: string) => {
    const p = POLICY_SCENARIO_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setSelectedPresetId(p.id);
    setReqRole(p.request.role);
    setEditingRole(p.request.role);
    setToolName(p.request.toolName);
    setSpendUsd(p.request.spendUsd ?? 0);
    setSessionUsedUsd(p.request.sessionSpendUsedUsd ?? 0);
    setCallsInWindow(p.request.callsInWindow ?? 0);
    setEgressUrl(p.request.egressUrl ?? "");
    setSqlQuery(p.request.sqlQuery ?? "");
    startTransition(() => {
      onEvaluateCall(p.request, locale === "vi" ? p.titleVi : p.titleEn);
    });
  };

  const handleRunCustomEval = () => {
    startTransition(() => {
      onEvaluateCall(
        {
          agentId: `agent-${reqRole}`,
          role: reqRole,
          toolName,
          spendUsd,
          sessionSpendUsedUsd: sessionUsedUsd,
          callsInWindow,
          egressUrl: egressUrl.trim() || undefined,
          sqlQuery: sqlQuery.trim() || undefined,
        },
        `Custom ${reqRole}:${toolName}`
      );
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-cyan-500/25 bg-[#0B0F14] p-4">
        <div className="max-w-3xl">
          <h2 className="font-mono text-xs font-bold uppercase text-cyan-300">{t.headerTitle}</h2>
          <p className="mt-1 font-mono text-xs text-slate-400">{t.headerDesc}</p>
        </div>
        <button
          type="button"
          onClick={() => downloadYamlFile("sentinel-zero-trust-policy.yaml", yamlPreview)}
          className="inline-flex items-center gap-2 border border-cyan-400/60 bg-cyan-500/15 px-3.5 py-2 font-mono text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25"
        >
          <Download className="h-3.5 w-3.5" /> {t.exportYamlBtn}
        </button>
      </div>

      {/* Main Split: Left Policy Editor + Right Sandbox Judge */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Interactive Policy Editor */}
        <div className="space-y-3 border border-white/10 bg-[#0B0F14] p-4 xl:col-span-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-2 font-mono text-xs font-bold uppercase text-amber-300">
            <span className="inline-flex items-center gap-1.5">
              <Sliders className="h-3.5 w-3.5" /> {t.editorTitle}
            </span>
            <span className="text-[10px] text-slate-400">default: DENY</span>
          </div>

          <div className="space-y-2 font-mono text-[10px]">
            <label className="block space-y-1 text-slate-400">
              <span>{t.roleSelectLabel}</span>
              <select
                value={editingRole}
                onChange={(e) => {
                  setEditingRole(e.target.value);
                  setReqRole(e.target.value);
                }}
                className="w-full border border-white/15 bg-[#05070A] px-2.5 py-1.5 text-xs text-white"
              >
                {roleKeys.map((rk) => (
                  <option key={rk} value={rk}>
                    {rk}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateRolePolicy(currentRolePolicy.role, {
                    ...currentRolePolicy,
                    readOnlySqlOnly: !currentRolePolicy.readOnlySqlOnly,
                  })
                }
                className={`border px-2 py-1.5 text-left text-[10px] font-bold ${
                  currentRolePolicy.readOnlySqlOnly
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                    : "border-rose-500/50 bg-rose-500/15 text-rose-300"
                }`}
              >
                {t.readOnlySqlLabel}: {currentRolePolicy.readOnlySqlOnly ? "ON" : "OFF"}
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateRolePolicy(currentRolePolicy.role, {
                    ...currentRolePolicy,
                    requireHttpsEgress: !currentRolePolicy.requireHttpsEgress,
                  })
                }
                className={`border px-2 py-1.5 text-left text-[10px] font-bold ${
                  currentRolePolicy.requireHttpsEgress
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                    : "border-amber-500/50 bg-amber-500/15 text-amber-300"
                }`}
              >
                {t.requireHttpsLabel}: {currentRolePolicy.requireHttpsEgress ? "ON" : "OFF"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-slate-400">
                <span>{t.maxSpendLabel}</span>
                <input
                  type="number"
                  min={0}
                  value={currentRolePolicy.maxSpendUsd}
                  onChange={(e) =>
                    onUpdateRolePolicy(currentRolePolicy.role, {
                      ...currentRolePolicy,
                      maxSpendUsd: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-slate-400">
                <span>{t.maxSessionSpendLabel}</span>
                <input
                  type="number"
                  min={0}
                  value={currentRolePolicy.maxSessionSpendUsd}
                  onChange={(e) =>
                    onUpdateRolePolicy(currentRolePolicy.role, {
                      ...currentRolePolicy,
                      maxSessionSpendUsd: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-slate-400">
                <span>{t.hitlThresholdLabel}</span>
                <input
                  type="number"
                  min={0}
                  value={currentRolePolicy.hitlThresholdUsd}
                  onChange={(e) =>
                    onUpdateRolePolicy(currentRolePolicy.role, {
                      ...currentRolePolicy,
                      hitlThresholdUsd: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-slate-400">
                <span>{t.rateLimitLabel}</span>
                <input
                  type="number"
                  min={1}
                  value={currentRolePolicy.maxCallsPerMinute}
                  onChange={(e) =>
                    onUpdateRolePolicy(currentRolePolicy.role, {
                      ...currentRolePolicy,
                      maxCallsPerMinute: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
                />
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="text-slate-400">{t.allowedToolsLabel}</div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_CATALOG_TOOLS.map((tool) => {
                  const allowed = currentRolePolicy.allowedTools.includes(tool);
                  const explicitDenied = currentRolePolicy.deniedTools.includes(tool);
                  return (
                    <button
                      key={tool}
                      type="button"
                      onClick={() => handleToggleTool(tool)}
                      className={`border px-2 py-1 text-[10px] transition ${
                        allowed
                          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                          : explicitDenied
                            ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                            : "border-white/10 bg-[#05070A] text-slate-400 hover:border-white/25"
                      }`}
                    >
                      {allowed ? "+ " : "- "}
                      {tool}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1 pt-1 text-slate-400">
              <span>{t.egressDomainsLabel}</span>
              <input
                value={currentRolePolicy.allowedEgressDomains.join(", ")}
                onChange={(e) =>
                  onUpdateRolePolicy(currentRolePolicy.role, {
                    ...currentRolePolicy,
                    allowedEgressDomains: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full border border-white/15 bg-[#05070A] px-2 py-1.5 text-xs text-cyan-200"
              />
            </label>
          </div>

          <div className="truncate border border-white/10 bg-[#05070A] px-2.5 py-1.5 font-mono text-[10px] text-slate-400">
            {t.policyDigestLabel}: <span className="text-cyan-300">{policyDigest.slice(0, 34)}...</span>
          </div>
        </div>

        {/* Tool-Call Sandbox Judge */}
        <div className="space-y-3 border border-white/10 bg-[#0B0F14] p-4 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 font-mono text-xs font-bold uppercase text-cyan-300">
            <span>{t.sandboxTitle}</span>
            <span
              className={`border px-2 py-0.5 text-[10px] font-bold ${
                evalResult.decision === "ALLOW"
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : evalResult.decision === "REQUIRE_APPROVAL"
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                    : "border-rose-500/60 bg-rose-500/20 text-rose-200"
              }`}
            >
              {evalResult.decision} ({evalResult.latencyMs}ms)
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {POLICY_SCENARIO_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectScenario(p.id)}
                className={`border px-2.5 py-2 text-left font-mono transition ${
                  selectedPresetId === p.id
                    ? "border-cyan-400 bg-cyan-500/15 text-white"
                    : "border-white/10 bg-[#06080B] text-slate-300 hover:border-white/25"
                }`}
              >
                <div className="truncate text-[11px] font-semibold">
                  {locale === "vi" ? p.titleVi : p.titleEn}
                </div>
                <div className="text-[9px] text-slate-400">
                  {p.request.role} :: {p.request.toolName} -&gt; {p.expectedTag}
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-[10px] sm:grid-cols-4">
            <label className="space-y-1 text-slate-400">
              <span>{t.toolInputLabel}</span>
              <input
                value={toolName}
                onChange={(e) => setToolName(e.target.value)}
                className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
              />
            </label>
            <label className="space-y-1 text-slate-400">
              <span>{t.spendInputLabel}</span>
              <input
                type="number"
                min={0}
                value={spendUsd}
                onChange={(e) => setSpendUsd(Math.max(0, Number(e.target.value) || 0))}
                className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
              />
            </label>
            <label className="space-y-1 text-slate-400">
              <span>{t.sessionUsedLabel}</span>
              <input
                type="number"
                min={0}
                value={sessionUsedUsd}
                onChange={(e) => setSessionUsedUsd(Math.max(0, Number(e.target.value) || 0))}
                className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
              />
            </label>
            <label className="space-y-1 text-slate-400">
              <span>{t.callsWindowLabel}</span>
              <input
                type="number"
                min={0}
                value={callsInWindow}
                onChange={(e) => setCallsInWindow(Math.max(0, Number(e.target.value) || 0))}
                className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2 font-mono text-[10px] sm:grid-cols-2">
            <label className="space-y-1 text-slate-400">
              <span>{t.egressUrlLabel}</span>
              <input
                value={egressUrl}
                onChange={(e) => setEgressUrl(e.target.value)}
                className="w-full border border-white/15 bg-[#05070A] px-2 py-1.5 text-xs text-cyan-200"
              />
            </label>
            <label className="space-y-1 text-slate-400">
              <span>{t.sqlQueryLabel}</span>
              <input
                value={sqlQuery}
                onChange={(e) => setSqlQuery(e.target.value)}
                className="w-full border border-white/15 bg-[#05070A] px-2 py-1.5 text-xs text-emerald-200"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleRunCustomEval}
            className="flex w-full items-center justify-center gap-2 border border-cyan-400/60 bg-cyan-500/20 px-4 py-2 font-mono text-xs font-bold text-cyan-100 hover:bg-cyan-500/30"
          >
            <Play className="h-3.5 w-3.5" /> {t.evalBtn}
          </button>

          {/* 5-Gate Deny-Trace Audit */}
          <div className="space-y-2 border-t border-white/10 pt-3 font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-slate-200">{t.denyTraceTitle}</span>
              <span className="text-[10px] text-slate-400">
                {t.remainingBudgetLabel}: {evalResult.remainingRateBudget} calls/m | $
                {evalResult.remainingSessionSpendUsd.toLocaleString("en-US")}
              </span>
            </div>
            <div className="space-y-1.5">
              {evalResult.traces.map((tr) => (
                <div
                  key={tr.gateId}
                  className={`border p-2 text-[11px] ${
                    tr.passed
                      ? tr.severity === "HIGH"
                        ? "border-amber-500/45 bg-amber-500/10"
                        : "border-emerald-500/25 bg-[#06080B]"
                      : "border-rose-500/55 bg-rose-500/15"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-white">
                      {tr.passed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                      )}
                      {tr.gateId}
                    </span>
                    <span
                      className={`border px-1.5 py-0.5 text-[9px] font-bold ${
                        tr.passed
                          ? "border-emerald-500/40 text-emerald-300"
                          : "border-rose-500/60 text-rose-200"
                      }`}
                    >
                      {tr.passed ? t.passBadge : t.failBadge} // {tr.owaspCode}
                    </span>
                  </div>
                  <div className="mt-1 break-words text-slate-200">{tr.reason}</div>
                  <div className="mt-0.5 truncate text-[10px] text-slate-400">
                    obs={tr.observed} | limit={tr.policyLimit}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* YAML Policy Preview */}
      <div className="border border-white/10 bg-[#0B0F14] p-4 font-mono">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-cyan-300">
            <Code2 className="h-3.5 w-3.5" /> {t.yamlTitle}
          </span>
          <span className="text-[10px] text-slate-400">sentinel.zerotrust/v3.0</span>
        </div>
        <pre className="max-h-[240px] overflow-auto border border-white/10 bg-[#05070A] p-3 text-[11px] text-cyan-200">
          {yamlPreview}
        </pre>
      </div>
    </div>
  );
};

export default PolicySandboxTab;
