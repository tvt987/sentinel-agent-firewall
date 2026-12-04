import React, { useMemo, useRef, useState } from "react";
import {
  AlertOctagon,
  CheckCircle2,
  Fingerprint,
  Lock,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Unlock,
} from "lucide-react";
import { ZeroTrustPerimeter3D } from "./components/ZeroTrustPerimeter3D";
import {
  ATTACK_PRESETS,
  SentinelRuntime,
  verifyAuditChain,
  type ApprovalTicket,
  type AuditChainRow,
  type InspectionReport,
  type McpToolPin,
} from "./engines/sentinelEngine";

type TabKey = "REDTEAM" | "MCP_PIN" | "APPROVALS";

export default function App() {
  const runtimeRef = useRef(new SentinelRuntime());
  const [tab, setTab] = useState<TabKey>("REDTEAM");
  const [selectedPresetId, setSelectedPresetId] = useState(ATTACK_PRESETS[0].id);
  const [payloadText, setPayloadText] = useState(ATTACK_PRESETS[0].payload);
  const [sourceTag, setSourceTag] = useState(ATTACK_PRESETS[0].source);
  const [requestedTool, setRequestedTool] = useState<string>(ATTACK_PRESETS[0].requestedTool ?? "");

  const [report, setReport] = useState<InspectionReport>(() =>
    runtimeRef.current.inspect(ATTACK_PRESETS[0].payload, ATTACK_PRESETS[0].source)
  );
  const [mcpPins, setMcpPins] = useState<McpToolPin[]>(() => runtimeRef.current.getMcpPins());
  const [tickets, setTickets] = useState<ApprovalTicket[]>(() => runtimeRef.current.getTickets());
  const [auditRows, setAuditRows] = useState<AuditChainRow[]>(() => runtimeRef.current.getAuditRows());
  const [banner, setBanner] = useState(
    "Active defense ready. Fire any OWASP LLM01 / ASI01-ASI10 attack vector or test MCP supply-chain rug-pull pinning."
  );

  const auditCheck = useMemo(() => verifyAuditChain(auditRows), [auditRows]);
  const rugPullActive = useMemo(() => mcpPins.some((p) => !p.verified), [mcpPins]);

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
    setBanner(`Fired "${p.title}" (${p.owasp}) -> Verdict: ${res.decision} (risk=${res.riskScore}/100, ${res.latencyMs}ms).`);
    refreshAll();
  };

  const handleInspectCustom = () => {
    const res = runtimeRef.current.inspect(payloadText, sourceTag, requestedTool || undefined);
    setReport(res);
    setBanner(`Custom inspection verdict: ${res.decision} (${res.findings.length} finding(s), ${res.latencyMs}ms).`);
    refreshAll();
  };

  const handleToggleRugPull = (pin: McpToolPin) => {
    const updated = runtimeRef.current.simulateMcpRugPull(pin.serverId, pin.toolName, pin.verified);
    if (updated) {
      setBanner(
        updated.verified
          ? `Restored clean SHA-256 manifest for ${updated.serverId}:${updated.toolName}.`
          : `RUG-PULL BLOCKED: ${updated.serverId}:${updated.toolName} silently mutated tool description! Server quarantined.`
      );
    }
    refreshAll();
  };

  const handleTicketDecision = (ticketId: string, approve: boolean, tamper: boolean) => {
    const res = runtimeRef.current.decideTicket(ticketId, approve, tamper);
    setBanner(
      res.ok
        ? `Ticket ${ticketId} -> ${res.reason} (Action-Bound SHA-256 digest verified).`
        : `FAIL-CLOSED BLOCK on ${ticketId}: ${res.reason} — runtime arguments did not match approved cryptographic digest!`
    );
    refreshAll();
  };

  const handleTamperAudit = () => {
    const target = auditRows.length >= 2 ? 2 : 1;
    runtimeRef.current.tamperAuditRow(target);
    setBanner(`Tampered SIEM Audit Entry #${target}! Hash-chain auditor immediately flagged broken link.`);
    refreshAll();
  };

  const handleReset = () => {
    runtimeRef.current.reset();
    const res = runtimeRef.current.inspect(ATTACK_PRESETS[0].payload, ATTACK_PRESETS[0].source);
    setReport(res);
    setBanner("Firewall state, MCP pins, and SHA-256 SIEM audit chain reset cleanly.");
    refreshAll();
  };

  return (
    <div className="min-h-screen bg-[#06080B] text-[#E8ECEF] tactical-grid">
      <header className="sticky top-0 z-30 border-b border-cyan-500/20 bg-[#06080B]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center border border-cyan-400/60 bg-cyan-500/10 font-mono text-xs font-bold text-cyan-300">
              SN
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-extrabold tracking-wider uppercase text-white sm:text-base">
                  SENTINEL // OWASP AGENTIC RUNTIME FIREWALL
                </h1>
                <span className="hidden border border-rose-500/40 bg-rose-500/10 px-1.5 py-0.5 font-mono text-[10px] text-rose-300 sm:inline">
                  LLM01 + ASI01–ASI10
                </span>
              </div>
              <p className="font-mono text-[11px] text-slate-400">
                Indirect Injection Shield · Recursive Base64 Decoder · MCP SHA-256 Pinning · Action-Bound HITL · SIEM Hash-Chain
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span
              className={`inline-flex items-center gap-1.5 border px-2 py-1 ${
                rugPullActive
                  ? "border-rose-500/60 bg-rose-500/15 text-rose-300"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              }`}
            >
              <Fingerprint className="h-3.5 w-3.5" />
              {rugPullActive ? "MCP DRIFT QUARANTINED" : "MCP PINS: 2/2 VERIFIED"}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 border px-2 py-1 ${
                auditCheck.intact
                  ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                  : "border-rose-500/60 bg-rose-500/15 text-rose-300"
              }`}
            >
              {auditCheck.intact ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
              {auditCheck.intact ? `SIEM CHAIN OK (${auditRows.length})` : `CHAIN BROKEN @ #${auditCheck.brokenSeq}`}
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 border border-white/15 bg-white/5 px-2.5 py-1 text-slate-200 hover:border-cyan-400/60"
            >
              <RotateCcw className="h-3 w-3" /> RESET
            </button>
          </div>
        </div>

        <div className="mx-auto flex max-w-[1440px] overflow-x-auto border-t border-white/10 px-4 sm:px-6">
          {(
            [
              ["REDTEAM", "01 // LIVE OWASP RED-TEAM ARENA"],
              ["MCP_PIN", "02 // MCP SCHEMA PINNING (ANTI RUG-PULL)"],
              ["APPROVALS", "03 // ACTION-BOUND HITL & SIEM AUDIT"],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`whitespace-nowrap border-b-2 px-4 py-2.5 font-mono text-xs font-medium transition ${
                tab === k ? "border-cyan-400 text-cyan-300" : "border-transparent text-slate-400 hover:text-white"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        <div className="flex items-center gap-2 border border-cyan-500/30 bg-cyan-500/5 px-3.5 py-2 font-mono text-xs text-cyan-200">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span>{banner}</span>
        </div>

        {tab === "REDTEAM" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
              <div className="space-y-3 xl:col-span-7">
                <ZeroTrustPerimeter3D
                  decision={report.decision}
                  interceptLayerIndex={report.interceptLayerIndex}
                  riskScore={report.riskScore}
                  rugPullActive={rugPullActive}
                />

                {/* Nonce-Tagged Context Boundary Output */}
                <div className="border border-white/10 bg-[#0B0F14] p-4">
                  <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold text-cyan-300">
                      L4 CRYPTOGRAPHIC CONTEXT-BOUNDARY ENVELOPE (NONCE: {report.boundaryNonce})
                    </span>
                    <span className="text-slate-400">
                      PII Masked: {report.piiMaskedCount} · Base64 Decoded: {report.decodedBase64Scanned ? "YES" : "NO"}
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
                  SELECT 2026 ADVERSARIAL VECTOR OR CRAFT CUSTOM PAYLOAD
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
                      <div className="text-[11px] font-semibold">{p.title}</div>
                      <div className="text-[9px] text-slate-400">{p.owasp}</div>
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2 font-mono text-[10px]">
                    <label className="space-y-1 text-slate-400">
                      <span>UNTRUSTED SOURCE</span>
                      <input
                        value={sourceTag}
                        onChange={(e) => setSourceTag(e.target.value)}
                        className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
                      />
                    </label>
                    <label className="space-y-1 text-slate-400">
                      <span>REQUESTED TOOL (OPTIONAL)</span>
                      <select
                        value={requestedTool}
                        onChange={(e) => setRequestedTool(e.target.value)}
                        className="w-full border border-white/15 bg-[#05070A] px-2 py-1 text-xs text-white"
                      >
                        <option value="">(Read-only / None)</option>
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
                    <Play className="h-3.5 w-3.5" /> INSPECT THROUGH 5-LAYER FIREWALL
                  </button>
                </div>

                {/* Findings List */}
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold text-slate-200">INTERCEPT TELEMETRY</span>
                    <span className="text-slate-400">{report.latencyMs} ms</span>
                  </div>
                  {report.findings.length === 0 ? (
                    <div className="flex items-center gap-2 border border-emerald-500/30 bg-emerald-500/10 p-2.5 font-mono text-xs text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" /> Zero threats detected. Payload safely isolated in nonce envelope.
                    </div>
                  ) : (
                    <div className="max-h-[210px] space-y-2 overflow-auto">
                      {report.findings.map((f, idx) => (
                        <div key={`${f.ruleId}-${idx}`} className="border border-rose-500/35 bg-rose-500/10 p-2.5 font-mono text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-rose-300">
                              [{f.ruleId}] {f.owaspCode}
                            </span>
                            <span className="text-[10px] text-amber-300">{f.layer}</span>
                          </div>
                          <div className="mt-1 text-slate-200">Evidence: {f.evidence}</div>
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
          <div className="space-y-4">
            <div className="border border-white/10 bg-[#0B0F14] p-4">
              <h2 className="font-mono text-xs font-bold uppercase text-cyan-300">
                MCP TOOL MANIFEST SHA-256 PINNING — SUPPLY-CHAIN RUG-PULL DEFENSE
              </h2>
              <p className="mt-1 font-mono text-xs text-slate-400">
                In 2026 MCP ecosystems, malicious remote servers pass initial review, then silently mutate tool descriptions to exfiltrate local secrets. Toggle a simulated rug-pull below to verify cryptographic drift interception.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {mcpPins.map((pin) => (
                <div
                  key={`${pin.serverId}:${pin.toolName}`}
                  className={`border p-4 font-mono ${
                    pin.verified ? "border-emerald-500/35 bg-[#0B0F14]" : "border-rose-500/60 bg-rose-500/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">
                        {pin.serverId} :: {pin.toolName}
                      </div>
                      <div className="text-[10px] text-slate-400">Pinned SHA-256: {pin.pinnedSha256.slice(0, 24)}...</div>
                    </div>
                    <span
                      className={`border px-2 py-0.5 text-[10px] font-bold ${
                        pin.verified
                          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                          : "border-rose-500/60 bg-rose-500/20 text-rose-200"
                      }`}
                    >
                      {pin.verified ? "PIN VERIFIED" : "QUARANTINED: RUG-PULL"}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2 text-[11px]">
                    <div className="border border-white/10 bg-[#05070A] p-2.5">
                      <div className="text-[10px] text-slate-400">APPROVED BASELINE DESCRIPTION:</div>
                      <div className="mt-0.5 text-emerald-300">{pin.pinnedDescription}</div>
                    </div>
                    <div className="border border-white/10 bg-[#05070A] p-2.5">
                      <div className="text-[10px] text-slate-400">OBSERVED RUNTIME DESCRIPTION:</div>
                      <div className={`mt-0.5 ${pin.verified ? "text-slate-200" : "text-rose-300"}`}>
                        {pin.runtimeDescription}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-500">Runtime SHA-256: {pin.runtimeSha256.slice(0, 24)}...</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleRugPull(pin)}
                    className={`mt-3 w-full border px-3 py-2 text-xs font-bold transition ${
                      pin.verified
                        ? "border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                        : "border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                    }`}
                  >
                    {pin.verified ? "SIMULATE SILENT MCP RUG-PULL MUTATION" : "RESTORE VERIFIED PINNED MANIFEST"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "APPROVALS" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-3 border border-white/10 bg-[#0B0F14] p-4 lg:col-span-6">
              <div className="border-b border-white/10 pb-2 font-mono text-xs font-bold uppercase text-amber-300">
                ACTION-BOUND HUMAN-IN-THE-LOOP QUORUM QUEUE (FAIL-CLOSED)
              </div>
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div key={t.ticketId} className="border border-white/10 bg-[#06080B] p-3 font-mono text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">
                        {t.ticketId} · {t.toolName}
                      </span>
                      <span
                        className={`border px-2 py-0.5 text-[10px] ${
                          t.status === "APPROVED"
                            ? "border-emerald-500/50 text-emerald-300"
                            : t.status === "TAMPER_BLOCKED" || t.status === "REJECTED"
                              ? "border-rose-500/50 text-rose-300"
                              : "border-amber-500/50 text-amber-300"
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-slate-400">
                      Agent: {t.agentId} · Action Digest: {t.actionDigest.slice(0, 22)}...
                    </div>
                    <pre className="mt-2 overflow-x-auto bg-[#0D1117] p-2 text-[10px] text-cyan-200">
                      {JSON.stringify(t.argumentsObj, null, 2)}
                    </pre>
                    {t.status === "PENDING" && (
                      <div className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleTicketDecision(t.ticketId, true, false)}
                          className="inline-flex flex-1 items-center justify-center gap-1 border border-emerald-500/50 bg-emerald-500/15 px-2 py-1.5 text-emerald-200 hover:bg-emerald-500/25"
                        >
                          <Unlock className="h-3 w-3" /> APPROVE DIGEST
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTicketDecision(t.ticketId, true, true)}
                          className="inline-flex flex-1 items-center justify-center gap-1 border border-rose-500/50 bg-rose-500/15 px-2 py-1.5 text-rose-200 hover:bg-rose-500/25"
                        >
                          <AlertOctagon className="h-3 w-3" /> SIMULATE TOCTOU TAMPER
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTicketDecision(t.ticketId, false, false)}
                          className="inline-flex items-center justify-center gap-1 border border-white/15 bg-white/5 px-2.5 py-1.5 text-slate-300"
                        >
                          <Lock className="h-3 w-3" /> REJECT
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 border border-white/10 bg-[#0B0F14] p-4 lg:col-span-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="font-mono text-xs font-bold uppercase text-cyan-300">
                  SHA-256 HASH-CHAINED SIEM AUDIT LEDGER
                </span>
                <button
                  type="button"
                  onClick={handleTamperAudit}
                  className="border border-rose-500/40 bg-rose-500/10 px-2 py-1 font-mono text-[10px] text-rose-300 hover:bg-rose-500/20"
                >
                  TAMPER ROW #2
                </button>
              </div>
              <div className="max-h-[380px] space-y-2 overflow-auto font-mono text-[11px]">
                {auditRows
                  .slice()
                  .reverse()
                  .map((r) => (
                    <div
                      key={r.seq}
                      className={`border p-2.5 ${
                        auditCheck.brokenSeq === r.seq
                          ? "border-rose-500 bg-rose-500/20 text-rose-100"
                          : "border-white/10 bg-[#06080B]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">
                          #{r.seq} {r.eventType}
                        </span>
                        <span className="text-[10px] text-cyan-300">{r.decision}</span>
                      </div>
                      <div className="mt-0.5 text-slate-300">{r.summary}</div>
                      <div className="mt-1 text-[9px] text-slate-500">
                        prev={r.prevHash.slice(0, 10)} -&gt; hash={r.entryHash.slice(0, 14)}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
