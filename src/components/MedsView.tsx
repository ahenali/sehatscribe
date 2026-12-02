"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Pill,
  Search,
  Trash2,
} from "lucide-react";
import { useSehat } from "@/context/SehatContext";

export function MedsView({ onToast }: { onToast: (msg: string) => void }) {
  const { activeMeds, removeMedication, confirmMedication } = useSehat();
  const [query, setQuery] = useState("");

  const filtered = activeMeds.filter(
    (m) =>
      m.brandName.toLowerCase().includes(query.toLowerCase()) ||
      m.genericName.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-4 pb-4 animate-fade-in">
      <div className="px-1">
        <h1 className="text-[17px] font-bold tracking-[-0.02em] text-[#12312B] dark:text-[#F3F8F5]">
          Active Medications
        </h1>
        <p className="text-[12.5px] text-[#52736D] dark:text-[#B6C7C1]">
          {activeMeds.length} tracked for cross-prescription safety
        </p>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#7D9B95] dark:text-[#95ABA3] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search brand or generic..."
          className="w-full h-11 pl-10 pr-4 rounded-xl bg-white dark:bg-[#1B2A25] border border-black/[0.06] dark:border-white/[0.12] text-[13px] text-[#12312B] dark:text-[#F3F8F5] placeholder:text-[#7D9B95] dark:placeholder:text-[#95ABA3] focus:outline-none focus:border-[#0B7A6F] transition-colors"
        />
      </div>

      {/* Grouped List */}
      <div className="bg-white dark:bg-[#1B2A25] rounded-[20px] border border-black/[0.05] dark:border-white/[0.11] shadow-[0_1px_3px_rgba(18,49,43,0.05)] divide-y divide-[#EFF4F2] dark:divide-white/[0.10] overflow-hidden transition-colors duration-300">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#52736D] dark:text-[#B6C7C1]">
            No matching medicines found.
          </div>
        ) : (
          filtered.map((med) => (
            <div key={med.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#E6F6F3] dark:bg-[#0B7F73]/30 flex items-center justify-center text-[#0B7A6F] dark:text-[#8DE0CF] shrink-0 mt-0.5">
                    <Pill className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                      <h3 className="text-[14px] font-semibold text-[#12312B] dark:text-[#F3F8F5]">
                        {med.brandName}
                      </h3>
                      <span className="font-mono text-[11.5px] text-[#52736D] dark:text-[#B6C7C1]">
                        {med.strength}
                      </span>
                      {med.variantLabel && (
                        <span
                          className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                            med.targetGroup === "women"
                              ? "bg-[#FCE7F3] dark:bg-[#4A1D33] text-[#9D174D] dark:text-[#F9A8D4]"
                              : med.targetGroup === "men"
                              ? "bg-[#E0F2FE] dark:bg-[#173347] text-[#0369A1] dark:text-[#7DD3FC]"
                              : "bg-[#FEF3C7] dark:bg-[#55360E] text-[#B45309] dark:text-[#F6CE78]"
                          }`}
                        >
                          {med.variantLabel}
                        </span>
                      )}
                      {med.isOngoing && (
                        <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[#F0F5F3] dark:bg-[#263832] text-[#52736D] dark:text-[#8DE0CF]">
                          Ongoing
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#52736D] dark:text-[#B6C7C1] mt-0.5">
                      {med.genericName}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    removeMedication(med.id);
                    onToast(`Removed ${med.brandName}`);
                  }}
                  aria-label={`Remove ${med.brandName}`}
                  className="w-11 h-11 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#8FA8A2] hover:text-[#B91C1C] hover:bg-[#FEF2F2] dark:hover:bg-[#492024] transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11.5px] pl-12">
                <span className="font-mono text-[#52736D] dark:text-[#B6C7C1]">
                  {med.frequencyCode} ·{" "}
                  {med.isOngoing ? "Daily" : `${med.durationDays}d`}
                </span>
                {med.confidence === "high" ? (
                  <span className="inline-flex items-center gap-1 text-[#0B7A6F] dark:text-[#8DE0CF] font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {med.userConfirmed ? "Confirmed" : "Verified"}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      confirmMedication(med.id);
                      onToast(`${med.brandName} confirmed`);
                    }}
                    className="inline-flex items-center gap-1 text-[#B45309] dark:text-[#F6CE78] bg-[#FEF3C7] dark:bg-[#55360E] min-h-[36px] px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                  >
                    <AlertTriangle className="w-3 h-3 shrink-0" /> Tap to Confirm
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
