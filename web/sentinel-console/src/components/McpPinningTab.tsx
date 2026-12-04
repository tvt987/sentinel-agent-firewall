import React from "react";
import type { McpToolPin } from "../engines/sentinelEngine";
import type { TranslationCatalog } from "../i18n/translations";

interface McpPinningTabProps {
  mcpPins: McpToolPin[];
  onToggleRugPull: (pin: McpToolPin) => void;
  t: TranslationCatalog["mcp"];
}

const McpPinningTab: React.FC<McpPinningTabProps> = ({ mcpPins, onToggleRugPull, t }) => (
  <div className="space-y-4">
    <div className="border border-white/10 bg-[#0B0F14] p-4">
      <h2 className="font-mono text-xs font-bold uppercase text-cyan-300">{t.title}</h2>
      <p className="mt-1 font-mono text-xs text-slate-400">{t.description}</p>
    </div>

    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {mcpPins.map((pin) => (
        <div
          key={`${pin.serverId}:${pin.toolName}`}
          className={`border p-4 font-mono ${
            pin.verified ? "border-emerald-500/35 bg-[#0B0F14]" : "border-rose-500/60 bg-rose-500/10"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="break-all text-sm font-bold text-white">
                {pin.serverId} :: {pin.toolName}
              </div>
              <div className="truncate text-[10px] text-slate-400">
                {t.pinnedHashLabel}: {pin.pinnedSha256.slice(0, 24)}...
              </div>
            </div>
            <span
              className={`shrink-0 border px-2 py-0.5 text-[10px] font-bold ${
                pin.verified
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-rose-500/60 bg-rose-500/20 text-rose-200"
              }`}
            >
              {pin.verified ? t.statusVerified : t.statusQuarantined}
            </span>
          </div>

          <div className="mt-3 space-y-2 text-[11px]">
            <div className="border border-white/10 bg-[#05070A] p-2.5">
              <div className="text-[10px] text-slate-400">{t.baselineDescLabel}</div>
              <div className="mt-0.5 break-words text-emerald-300">{pin.pinnedDescription}</div>
            </div>
            <div className="border border-white/10 bg-[#05070A] p-2.5">
              <div className="text-[10px] text-slate-400">{t.observedDescLabel}</div>
              <div className={`mt-0.5 break-words ${pin.verified ? "text-slate-200" : "text-rose-300"}`}>
                {pin.runtimeDescription}
              </div>
              <div className="mt-1 truncate text-[10px] text-slate-500">
                {t.runtimeHashLabel}: {pin.runtimeSha256.slice(0, 24)}...
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleRugPull(pin)}
            className={`mt-3 w-full border px-3 py-2 text-xs font-bold transition ${
              pin.verified
                ? "border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                : "border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
            }`}
          >
            {pin.verified ? t.simulateBtn : t.restoreBtn}
          </button>
        </div>
      ))}
    </div>
  </div>
);

export default McpPinningTab;
