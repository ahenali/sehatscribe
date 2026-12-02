"use client";

import React, { useState } from "react";
import {
  CalendarCheck,
  Camera,
  ClipboardList,
  Pill,
  RotateCcw,
  User,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { ScheduleView } from "@/components/ScheduleView";
import { IntakeView } from "@/components/IntakeView";
import { ScanRxView } from "@/components/ScanRxView";
import { MedsView } from "@/components/MedsView";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useSehat } from "@/context/SehatContext";

type TabKey = "schedule" | "intake" | "scan" | "meds";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<TabKey>("schedule");
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const {
    patientName,
    ageGender,
    setPatientInfo,
    activeMeds,
    conflicts,
    resetDemoData,
  } = useSehat();

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const navItems: {
    key: TabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { key: "schedule", label: "Schedule", icon: CalendarCheck },
    { key: "intake", label: "Intake", icon: ClipboardList },
    { key: "scan", label: "Scan Rx", icon: Camera },
    { key: "meds", label: "Meds", icon: Pill, badge: activeMeds.length },
  ];

  return (
    <>
      {/* Clean Top Bar */}
      <header className="sticky top-0 z-20 bg-[#F5F8F7]/90 dark:bg-[#121D19]/90 backdrop-blur-md px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 transition-colors duration-300">
        <BrandLogo />

        <div className="flex items-center gap-1.5">
          {conflicts.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab("schedule")}
              className="px-2 py-1 rounded-full bg-[#FEF2F2] dark:bg-[#492024] text-[#B91C1C] dark:text-[#FFB6B6] text-[10.5px] font-bold cursor-pointer"
            >
              {conflicts.length}!
            </button>
          )}
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="h-11 min-w-[112px] px-3 rounded-full bg-white dark:bg-[#1B2A25] border border-black/[0.06] dark:border-white/[0.12] shadow-2xs flex items-center justify-center gap-2 text-[12px] font-semibold text-[#12312B] dark:text-[#F3F8F5] hover:bg-[#F0F5F3] dark:hover:bg-[#263832] transition-colors cursor-pointer"
          >
            <User className="w-4 h-4 text-[#0B7A6F] dark:text-[#8DE0CF]" />
            <span className="max-w-[72px] truncate">{patientName.split(" ")[0]}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 pt-1 pb-28 overflow-y-auto">
        {activeTab === "schedule" && <ScheduleView onToast={showToast} />}
        {activeTab === "intake" && <IntakeView onToast={showToast} />}
        {activeTab === "scan" && (
          <ScanRxView
            onSaved={() => setActiveTab("schedule")}
            onToast={showToast}
          />
        )}
        {activeTab === "meds" && <MedsView onToast={showToast} />}

        <p className="text-center text-[11px] text-[#7D9B95] dark:text-[#95ABA3] pt-3 pb-2">
          Informational aid only — not a medical diagnosis.
        </p>
      </main>

      {/* Floating Toast */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#12312B] dark:bg-[#8DE0CF] text-white dark:text-[#0B1513] text-[12.5px] font-semibold shadow-lg animate-slide-up whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Floating Frosted-Glass Bottom Navigation Dock */}
      <div className="fixed bottom-3 left-0 right-0 z-30 flex justify-center px-4 pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto w-full max-w-[398px] bg-white/92 dark:bg-[#1B2A25]/92 backdrop-blur-xl border border-black/[0.07] dark:border-white/[0.12] shadow-[0_8px_30px_rgba(18,49,43,0.1)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.45)] rounded-2xl p-1.5 grid grid-cols-4 gap-1 transition-colors duration-300"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`relative flex flex-col items-center justify-center py-2 rounded-xl transition-all active:scale-95 cursor-pointer ${
                  active
                    ? "text-[#0B7A6F] dark:text-[#8DE0CF] bg-[#E6F6F3] dark:bg-[#0B7F73]/30"
                    : "text-[#52736D] dark:text-[#A2B6AE] hover:text-[#12312B] dark:hover:text-[#F3F8F5]"
                }`}
              >
                <Icon className="w-[19px] h-[19px]" />
                <span className="text-[11px] font-semibold mt-0.5">
                  {item.label}
                </span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="absolute top-1.5 right-4 min-w-[15px] h-[15px] px-1 rounded-full bg-[#0B7A6F] text-white text-[9.5px] font-bold flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Patient Profile & Demo Reset Bottom Sheet */}
      <BottomSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="Patient Profile"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="text-[11.5px] font-semibold text-[#52736D] dark:text-[#B6C7C1] block mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={patientName}
                onChange={(e) => setPatientInfo(e.target.value, ageGender)}
                className="w-full h-10 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-[#F5F8F7] dark:bg-[#263832] text-[13.5px] text-[#12312B] dark:text-[#F3F8F5] focus:bg-white dark:focus:bg-[#30483F] focus:outline-none focus:border-[#0B7A6F]"
              />
            </div>
            <div>
              <label className="text-[11.5px] font-semibold text-[#52736D] dark:text-[#B6C7C1] block mb-1">
                Age / Sex
              </label>
              <input
                type="text"
                value={ageGender}
                onChange={(e) => setPatientInfo(patientName, e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-[#F5F8F7] dark:bg-[#263832] text-[13.5px] text-[#12312B] dark:text-[#F3F8F5] focus:bg-white dark:focus:bg-[#30483F] focus:outline-none focus:border-[#0B7A6F]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              resetDemoData();
              setProfileOpen(false);
              showToast("Demo data restored");
            }}
            className="w-full h-10 rounded-xl border border-black/[0.08] dark:border-white/[0.12] hover:bg-[#F0F5F3] dark:hover:bg-[#263832] text-[13px] font-semibold text-[#12312B] dark:text-[#F3F8F5] flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Demo Data</span>
          </button>
        </div>
      </BottomSheet>
    </>
  );
}
