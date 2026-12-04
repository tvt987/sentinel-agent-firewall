import React from "react";
import { AlertOctagon, Lock, Unlock } from "lucide-react";
import type { ApprovalTicket, AuditChainRow } from "../engines/sentinelEngine";
import type { TranslationCatalog } from "../i18n/translations";

interface ApprovalsAuditTabProps {
  tickets: ApprovalTicket[];
  auditRows: AuditChainRow[];
  auditBrokenSeq: number | null;
  onTicketDecision: (ticketId: string, approve: boolean, tamper: boolean) => void;
  onTamperAudit: () => void;
  t: TranslationCatalog["approvals"];
}

const ApprovalsAuditTab: React.FC<ApprovalsAuditTabProps> = ({
  tickets,
  auditRows,
  auditBrokenSeq,
  onTicketDecision,
  onTamperAudit,
  t,
}) => (
  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
    <div className="space-y-3 border border-white/10 bg-[#0B0F14] p-4 lg:col-span-6">
      <div className="border-b border-white/10 pb-2 font-mono text-xs font-bold uppercase text-amber-300">
        {t.queueTitle}
      </div>
      <div className="space-y-3">
        {tickets.map((tk) => (
          <div key={tk.ticketId} className="border border-white/10 bg-[#06080B] p-3 font-mono text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-white">
                {tk.ticketId} | {tk.toolName}
              </span>
              <span
                className={`border px-2 py-0.5 text-[10px] ${
                  tk.status === "APPROVED"
                    ? "border-emerald-500/50 text-emerald-300"
                    : tk.status === "TAMPER_BLOCKED" || tk.status === "REJECTED"
                      ? "border-rose-500/50 text-rose-300"
                      : "border-amber-500/50 text-amber-300"
                }`}
              >
                {tk.status}
              </span>
            </div>
            <div className="mt-1 truncate text-[10px] text-slate-400">
              {t.agentLabel}: {tk.agentId} | {t.digestLabel}: {tk.actionDigest.slice(0, 22)}...
            </div>
            <pre className="mt-2 overflow-x-auto bg-[#0D1117] p-2 text-[10px] text-cyan-200">
              {JSON.stringify(tk.argumentsObj, null, 2)}
            </pre>
            {tk.status === "PENDING" && (
              <div className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => onTicketDecision(tk.ticketId, true, false)}
                  className="inline-flex flex-1 items-center justify-center gap-1 border border-emerald-500/50 bg-emerald-500/15 px-2 py-1.5 text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Unlock className="h-3 w-3" /> {t.approveBtn}
                </button>
                <button
                  type="button"
                  onClick={() => onTicketDecision(tk.ticketId, true, true)}
                  className="inline-flex flex-1 items-center justify-center gap-1 border border-rose-500/50 bg-rose-500/15 px-2 py-1.5 text-rose-200 hover:bg-rose-500/25"
                >
                  <AlertOctagon className="h-3 w-3" /> {t.tamperBtn}
                </button>
                <button
                  type="button"
                  onClick={() => onTicketDecision(tk.ticketId, false, false)}
                  className="inline-flex items-center justify-center gap-1 border border-white/15 bg-white/5 px-2.5 py-1.5 text-slate-300 hover:border-white/30"
                >
                  <Lock className="h-3 w-3" /> {t.rejectBtn}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>

    <div className="space-y-3 border border-white/10 bg-[#0B0F14] p-4 lg:col-span-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <span className="font-mono text-xs font-bold uppercase text-cyan-300">{t.siemTitle}</span>
        <button
          type="button"
          onClick={onTamperAudit}
          className="border border-rose-500/40 bg-rose-500/10 px-2 py-1 font-mono text-[10px] text-rose-300 hover:bg-rose-500/20"
        >
          {t.tamperRowBtn}
        </button>
      </div>
      <div className="max-h-[420px] space-y-2 overflow-auto font-mono text-[11px]">
        {auditRows
          .slice()
          .reverse()
          .map((r) => (
            <div
              key={r.seq}
              className={`border p-2.5 ${
                auditBrokenSeq === r.seq
                  ? "border-rose-500 bg-rose-500/20 text-rose-100"
                  : "border-white/10 bg-[#06080B]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold text-white">
                  #{r.seq} {r.eventType}
                </span>
                <span className="shrink-0 text-[10px] text-cyan-300">{r.decision}</span>
              </div>
              <div className="mt-0.5 break-words text-slate-300">{r.summary}</div>
              <div className="mt-1 truncate text-[9px] text-slate-500">
                prev={r.prevHash.slice(0, 10)} -&gt; hash={r.entryHash.slice(0, 14)}
              </div>
            </div>
          ))}
      </div>
    </div>
  </div>
);

export default ApprovalsAuditTab;
