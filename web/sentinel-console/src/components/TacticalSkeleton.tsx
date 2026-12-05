import React from "react";

interface SkeletonProps {
  label: string;
}

export const Perimeter3DSkeleton: React.FC<SkeletonProps> = ({ label }) => (
  <div className="relative flex h-[540px] w-full flex-col justify-between overflow-hidden border border-emerald-500/25 bg-[#06090E] p-4 font-mono sm:h-[620px] lg:h-[640px]">
    <div className="flex items-center justify-between">
      <div className="h-5 w-64 animate-pulse border border-emerald-500/30 bg-emerald-500/10" />
      <div className="h-5 w-28 animate-pulse border border-white/10 bg-white/5" />
    </div>
    <div className="flex flex-col items-center gap-3">
      <div className="grid w-full max-w-md grid-cols-5 gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse border border-emerald-500/20 bg-emerald-500/5"
          />
        ))}
      </div>
      <div className="text-[11px] tracking-widest text-emerald-300/80">{label}</div>
    </div>
    <div className="grid grid-cols-5 gap-1">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="h-5 animate-pulse border border-white/10 bg-white/5" />
      ))}
    </div>
  </div>
);

export const TacticalTabSkeleton: React.FC<SkeletonProps> = ({ label }) => (
  <div className="space-y-4 font-mono">
    <div className="border border-emerald-500/20 bg-[#0B0F14] p-4">
      <div className="h-4 w-72 animate-pulse bg-emerald-500/15" />
      <div className="mt-2 h-3 w-full max-w-2xl animate-pulse bg-white/5" />
    </div>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="flex h-64 items-center justify-center border border-white/10 bg-[#0B0F14] text-xs tracking-wider text-emerald-300/80">
        {label}
      </div>
      <div className="h-64 animate-pulse border border-white/10 bg-[#0B0F14]" />
    </div>
  </div>
);
