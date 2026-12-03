"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CalendarCheck, Pill, RotateCcw, ScanLine, Stethoscope } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { ScheduleView } from "@/components/ScheduleView";
import { IntakeView } from "@/components/IntakeView";
import { ScanRxView } from "@/components/ScanRxView";
import { MedsView } from "@/components/MedsView";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Button, Field, cx, inputClass } from "@/components/ui/kit";
import { useSehat } from "@/context/SehatContext";

type TabKey = "schedule" | "meds" | "scan" | "intake";

const NAV_ITEMS: {
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { key: "schedule", label: "Today", icon: CalendarCheck },
  { key: "meds", label: "Medicines", icon: Pill },
  { key: "scan", label: "Scan", icon: ScanLine },
  { key: "intake", label: "Symptoms", icon: Stethoscope },
];

function initialsOf(name: string) {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  return (letters || "P").toUpperCase();
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<TabKey>("schedule");
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const { patientName, ageGender, setPatientInfo, conflicts, resetDemoData } =
    useSehat();

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const goTo = useCallback((tab: TabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
  }, []);

  const closeProfile = useCallback(() => setProfileOpen(false), []);

  return (
    <>
      <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between bg-canvas/90 px-5 backdrop-blur-md">
        <BrandLogo />
        <div className="-mr-2 flex items-center gap-1">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label={`Patient profile: ${patientName}`}
            className="flex h-11 items-center gap-2 rounded-full border border-line bg-surface pl-1.5 pr-3.5 transition-colors hover:bg-sunken"
          >
            <span className="grid size-8 place-items-center rounded-full bg-brand-tint text-[13px] font-semibold text-brand-ink">
              {initialsOf(patientName)}
            </span>
            <span className="max-w-[78px] truncate text-[15px] font-medium">
              {patientName.trim().split(/\s+/)[0] || "Patient"}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 px-5 pb-40">
        <div key={activeTab} className="animate-fade-in">
          {activeTab === "schedule" && (
            <ScheduleView onToast={showToast} onNavigate={goTo} />
          )}
          {activeTab === "meds" && <MedsView onToast={showToast} />}
          {activeTab === "scan" && (
            <ScanRxView onSaved={() => goTo("schedule")} onToast={showToast} />
          )}
          {activeTab === "intake" && <IntakeView onToast={showToast} />}
        </div>

        <p className="pt-10 text-center text-[13px] text-ink-faint">
          Informational aid only. Not a medical diagnosis.
        </p>
      </main>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 mx-auto w-fit max-w-[calc(100vw-2.5rem)] rounded-full bg-ink px-5 py-3 text-[15px] font-medium text-canvas shadow-[0_8px_24px_rgba(0,0,0,0.18)]"
        >
          {toast}
        </div>
      )}

      <nav
        aria-label="Primary"
        className="fixed bottom-0 left-1/2 z-30 w-full max-w-[430px] -translate-x-1/2 border-t border-line bg-canvas/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
      >
        <ul className="grid grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            const showDot = item.key === "schedule" && conflicts.length > 0;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => goTo(item.key)}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "relative flex h-[68px] w-full flex-col items-center justify-center gap-1 transition-colors",
                    active ? "text-brand-ink" : "text-ink-soft hover:text-ink"
                  )}
                >
                  {active && (
                    <span className="absolute inset-x-6 top-0 h-[3px] rounded-b-full bg-brand" />
                  )}
                  <span className="relative">
                    <Icon className="size-6" strokeWidth={active ? 2.25 : 1.75} />
                    {showDot && (
                      <>
                        <span className="absolute -right-1 -top-0.5 size-2.5 rounded-full bg-alert ring-2 ring-canvas" />
                        <span className="sr-only">
                          {conflicts.length} medicine safety{" "}
                          {conflicts.length === 1 ? "notice" : "notices"}
                        </span>
                      </>
                    )}
                  </span>
                  <span
                    className={cx(
                      "text-[13px] leading-none",
                      active ? "font-semibold" : "font-medium"
                    )}
                  >
                    {item.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <BottomSheet open={profileOpen} onClose={closeProfile} title="Patient profile">
        <div className="space-y-5">
          <div className="grid grid-cols-[1fr_7.5rem] gap-3">
            <Field label="Full name" htmlFor="patient-name-input">
              <input
                id="patient-name-input"
                type="text"
                maxLength={80}
                value={patientName}
                onChange={(e) => setPatientInfo(e.target.value, ageGender)}
                className={inputClass}
              />
            </Field>
            <Field label="Age and sex" htmlFor="patient-age-input">
              <input
                id="patient-age-input"
                type="text"
                maxLength={24}
                value={ageGender}
                onChange={(e) => setPatientInfo(patientName, e.target.value)}
                placeholder="62M"
                className={inputClass}
              />
            </Field>
          </div>

          <p className="text-[14px] leading-snug text-ink-soft">
            Your details and medicines are saved on this device only.
          </p>

          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              resetDemoData();
              setProfileOpen(false);
              showToast("Sample data restored");
            }}
          >
            <RotateCcw className="size-4" />
            Restore sample data
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
