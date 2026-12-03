"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  ConflictWarning,
  DecodedMedication,
  DoctorBrief,
  MealRelation,
  PrescriptionScanResult,
  TimeAnchor,
} from "@/types/sehat";
import { detectMedicationConflicts } from "@/lib/conflict-engine";
import {
  DEFAULT_SLOT_TIMES,
  buildDoseNotificationPayload,
  registerServiceWorker,
  showDoseNotification,
  syncPushSubscriptionToServer,
} from "@/lib/notifications";

export function slotsToFrequencyCode(slots: TimeAnchor[]): string {
  const m = slots.includes("fajr_breakfast") ? "1" : "0";
  const a = slots.includes("zuhr_lunch") ? "1" : "0";
  const e = slots.includes("maghrib_dinner") ? "1" : "0";
  const n = slots.includes("isha_bedtime");
  if (slots.length === 1 && n) return "0+0+1 (HS)";
  if (slots.length === 1) return `${m}+${a}+${e} (OD)`;
  if (slots.length === 2) return `${m}+${a}+${e} (BD)`;
  if (slots.length === 3) return `${m}+${a}+${e} (TDS)`;
  if (slots.length === 4) return "1+1+1+1 (QID)";
  return "OD";
}

export interface PendingScanState {
  result: PrescriptionScanResult;
  previewUrl: string | null;
}

interface SehatState {
  patientName: string;
  ageGender: string;
  activeMeds: DecodedMedication[];
  conflicts: ConflictWarning[];
  takenToday: Record<string, boolean>; // key: `${medId}-${slot}`
  latestBrief: DoctorBrief | null;
  followUpDate: string;
  lastAudioSummary: string;
  notificationsEnabled: boolean;
  slotTimes: Record<TimeAnchor, string>;
  pendingScan: PendingScanState | null;
  setPendingScan: (scan: PendingScanState | null) => void;
  clearPendingScan: () => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setSlotTime: (anchor: TimeAnchor, hhmm: string) => void;
  setPatientInfo: (name: string, ageGender: string) => void;
  toggleDoseTaken: (medId: string, slot: string) => void;
  addScannedPrescription: (params: {
    medications: DecodedMedication[];
    conflicts: ConflictWarning[];
    followUpDate?: string;
    urduSummaryAudioText: string;
  }) => void;
  addManualMedication: (med: DecodedMedication) => void;
  updateMedicationSchedule: (
    id: string,
    updates: {
      slots: TimeAnchor[];
      mealRelation: MealRelation;
      dosageText?: string;
      durationDays?: number;
      isOngoing?: boolean;
    }
  ) => void;
  removeMedication: (id: string) => void;
  confirmMedication: (id: string) => void;
  saveDoctorBrief: (brief: DoctorBrief) => void;
  resetDemoData: () => void;
}

const STORAGE_KEY = "sehatscribe_state_v1";

// Doses ticked off belong to a single calendar day.
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

const SEED_MEDS: DecodedMedication[] = [
  {
    id: "seed-covam",
    brandName: "Covam",
    genericName: "Amlodipine + Valsartan",
    ingredients: ["amlodipine", "valsartan"],
    strength: "5mg/80mg",
    dosageText: "1 tablet",
    frequencyCode: "1+0+0 (OD)",
    slots: ["fajr_breakfast"],
    mealRelation: "after_meal",
    durationDays: 30,
    confidence: "high",
    urduInstruction: "Blood pressure ke liye rozana subah nashtay ke baad 1 goli.",
    isOngoing: true,
    prescribedBy: "Dr. Tariq Raza (Cardiology)",
    addedAt: "2026-11-15T09:00:00.000Z",
  },
  {
    id: "seed-glucophage",
    brandName: "Glucophage",
    genericName: "Metformin",
    ingredients: ["metformin"],
    strength: "500mg",
    dosageText: "1 tablet",
    frequencyCode: "1+0+1 (BD)",
    slots: ["fajr_breakfast", "maghrib_dinner"],
    mealRelation: "with_meal",
    durationDays: 30,
    confidence: "high",
    urduInstruction: "Sugar control ke liye subah aur raat khane ke saath 1 goli.",
    isOngoing: true,
    prescribedBy: "Dr. Tariq Raza (Cardiology)",
    addedAt: "2026-11-15T09:00:00.000Z",
  },
];

const SehatContext = createContext<SehatState | null>(null);

export function SehatProvider({ children }: { children: React.ReactNode }) {
  const [patientName, setPatientName] = useState("Tariq Mahmood");
  const [ageGender, setAgeGender] = useState("62M");
  const [activeMeds, setActiveMeds] = useState<DecodedMedication[]>(SEED_MEDS);
  const [conflicts, setConflicts] = useState<ConflictWarning[]>([]);
  const [takenToday, setTakenToday] = useState<Record<string, boolean>>({});
  const [latestBrief, setLatestBrief] = useState<DoctorBrief | null>(null);
  const [followUpDate, setFollowUpDate] = useState("2026-12-08");
  const [lastAudioSummary, setLastAudioSummary] = useState(
    "Subah nashtay ke baad Covam aur Glucophage ki ek ek goli lein. Raat khane ke saath Glucophage ki ek goli lein."
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [slotTimes, setSlotTimes] = useState<Record<TimeAnchor, string>>(DEFAULT_SLOT_TIMES);
  const [pendingScan, setPendingScanState] = useState<PendingScanState | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    void registerServiceWorker();
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (typeof parsed.patientName === "string") setPatientName(parsed.patientName);
          if (typeof parsed.ageGender === "string") setAgeGender(parsed.ageGender);
          if (Array.isArray(parsed.activeMeds)) {
            const safeMeds = parsed.activeMeds.filter(
              (m: unknown): m is DecodedMedication =>
                Boolean(m) &&
                typeof m === "object" &&
                typeof (m as DecodedMedication).id === "string" &&
                typeof (m as DecodedMedication).brandName === "string" &&
                Array.isArray((m as DecodedMedication).slots) &&
                Array.isArray((m as DecodedMedication).ingredients)
            );
            setActiveMeds(safeMeds);
          }
          if (Array.isArray(parsed.conflicts)) setConflicts(parsed.conflicts);
          if (
            parsed.takenDate === todayKey() &&
            parsed.takenToday &&
            typeof parsed.takenToday === "object"
          ) {
            setTakenToday(parsed.takenToday);
          }
          if (parsed.latestBrief && typeof parsed.latestBrief === "object") {
            setLatestBrief(parsed.latestBrief);
          }
          if (typeof parsed.followUpDate === "string") setFollowUpDate(parsed.followUpDate);
          if (typeof parsed.lastAudioSummary === "string") {
            setLastAudioSummary(parsed.lastAudioSummary);
          }
          if (typeof parsed.notificationsEnabled === "boolean") {
            setNotificationsEnabled(parsed.notificationsEnabled);
          }
          if (parsed.slotTimes && typeof parsed.slotTimes === "object") {
            setSlotTimes({ ...DEFAULT_SLOT_TIMES, ...parsed.slotTimes });
          }
          if (
            parsed.pendingScan &&
            typeof parsed.pendingScan === "object" &&
            parsed.pendingScan.result &&
            Array.isArray(parsed.pendingScan.result.medications)
          ) {
            setPendingScanState({
              result: parsed.pendingScan.result,
              previewUrl:
                typeof parsed.pendingScan.previewUrl === "string"
                  ? parsed.pendingScan.previewUrl
                  : null,
            });
          }
        }
      } catch {
        // Ignore corrupt storage
      } finally {
        setHydrated(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          patientName,
          ageGender,
          activeMeds,
          conflicts,
          takenToday,
          takenDate: todayKey(),
          latestBrief,
          followUpDate,
          lastAudioSummary,
          notificationsEnabled,
          slotTimes,
          pendingScan: pendingScan
            ? {
                result: pendingScan.result,
                previewUrl:
                  pendingScan.previewUrl &&
                  pendingScan.previewUrl.startsWith("data:") &&
                  pendingScan.previewUrl.length < 400_000
                    ? pendingScan.previewUrl
                    : null,
              }
            : null,
        })
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [
    hydrated,
    patientName,
    ageGender,
    activeMeds,
    conflicts,
    takenToday,
    latestBrief,
    followUpDate,
    lastAudioSummary,
    notificationsEnabled,
    slotTimes,
    pendingScan,
  ]);

  // Sync Web Push subscription & schedule with backend whenever reminders, slotTimes, or meds change
  useEffect(() => {
    if (!hydrated) return;
    if (notificationsEnabled && typeof Notification !== "undefined" && Notification.permission !== "granted") {
      return;
    }
    void syncPushSubscriptionToServer({
      enabled: notificationsEnabled,
      slotTimes,
      meds: activeMeds,
    });
  }, [hydrated, notificationsEnabled, slotTimes, activeMeds]);

  // Background in-app / PWA dose reminder scheduler
  useEffect(() => {
    if (!hydrated || !notificationsEnabled) return;

    const checkDueSlots = () => {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") {
        return;
      }
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
        now.getDate()
      ).padStart(2, "0")}`;
      const nowMinutes = now.getHours() * 60 + now.getMinutes();

      let notifiedMap: Record<string, boolean> = {};
      try {
        notifiedMap = JSON.parse(localStorage.getItem("sehatscribe_notified_v1") || "{}");
      } catch {
        notifiedMap = {};
      }

      const anchors: TimeAnchor[] = [
        "fajr_breakfast",
        "zuhr_lunch",
        "maghrib_dinner",
        "isha_bedtime",
      ];

      for (const anchor of anchors) {
        const key = `${todayStr}-${anchor}`;
        if (notifiedMap[key]) continue;

        const timeStr = slotTimes[anchor] || DEFAULT_SLOT_TIMES[anchor];
        const [hh, mm] = timeStr.split(":").map(Number);
        if (Number.isNaN(hh) || Number.isNaN(mm)) continue;

        const targetMinutes = hh * 60 + mm;
        // Fire if current time is within [target, target + 15min]
        if (nowMinutes < targetMinutes || nowMinutes > targetMinutes + 15) continue;

        const pendingMeds = activeMeds.filter(
          (m) => m.slots.includes(anchor) && !takenToday[`${m.id}-${anchor}`]
        );
        if (pendingMeds.length === 0) continue;

        const { title, body } = buildDoseNotificationPayload(anchor, pendingMeds, timeStr);
        notifiedMap[key] = true;
        try {
          localStorage.setItem("sehatscribe_notified_v1", JSON.stringify(notifiedMap));
        } catch {
          // ignore
        }
        void showDoseNotification({ title, body, tag: key });
      }
    };

    checkDueSlots();
    const interval = window.setInterval(checkDueSlots, 20000);
    const onVisible = () => {
      if (document.visibilityState === "visible") checkDueSlots();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [hydrated, notificationsEnabled, slotTimes, activeMeds, takenToday]);

  const setSlotTime = (anchor: TimeAnchor, hhmm: string) => {
    if (!/^\d{2}:\d{2}$/.test(hhmm)) return;
    setSlotTimes((prev) => ({ ...prev, [anchor]: hhmm }));
  };

  const setPatientInfo = (name: string, ag: string) => {
    setPatientName(name);
    setAgeGender(ag);
    setConflicts(detectMedicationConflicts(activeMeds, [], ag));
  };

  const toggleDoseTaken = (medId: string, slot: string) => {
    const key = `${medId}-${slot}`;
    setTakenToday((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const addScannedPrescription = (params: {
    medications: DecodedMedication[];
    conflicts: ConflictWarning[];
    followUpDate?: string;
    urduSummaryAudioText: string;
  }) => {
    setActiveMeds((prev) => [...params.medications, ...prev]);
    setConflicts(params.conflicts);
    if (params.followUpDate) setFollowUpDate(params.followUpDate);
    if (params.urduSummaryAudioText) setLastAudioSummary(params.urduSummaryAudioText);
  };

  const addManualMedication = (med: DecodedMedication) => {
    setActiveMeds((prev) => {
      const next = [med, ...prev];
      setConflicts(detectMedicationConflicts([med], prev, ageGender));
      return next;
    });
  };

  const updateMedicationSchedule = (
    id: string,
    updates: {
      slots: TimeAnchor[];
      mealRelation: MealRelation;
      dosageText?: string;
      durationDays?: number;
      isOngoing?: boolean;
    }
  ) => {
    setActiveMeds((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const nextSlots = updates.slots.length > 0 ? updates.slots : m.slots;
        return {
          ...m,
          slots: nextSlots,
          mealRelation: updates.mealRelation,
          dosageText: updates.dosageText ?? m.dosageText,
          durationDays: updates.durationDays ?? m.durationDays,
          isOngoing: updates.isOngoing ?? m.isOngoing,
          frequencyCode: slotsToFrequencyCode(nextSlots),
        };
      })
    );
  };

  const removeMedication = (id: string) => {
    setActiveMeds((prev) => {
      const next = prev.filter((m) => m.id !== id);
      setConflicts(detectMedicationConflicts(next, [], ageGender));
      return next;
    });
  };

  const confirmMedication = (id: string) => {
    setActiveMeds((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              confidence: "high",
              confidenceReason: undefined,
              userConfirmed: true,
            }
          : m
      )
    );
  };

  const saveDoctorBrief = (brief: DoctorBrief) => {
    setLatestBrief(brief);
  };

  const setPendingScan = (scan: PendingScanState | null) => {
    setPendingScanState((prev) => {
      if (
        prev?.previewUrl &&
        prev.previewUrl.startsWith("blob:") &&
        prev.previewUrl !== scan?.previewUrl
      ) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return scan;
    });
  };

  const clearPendingScan = () => setPendingScan(null);

  const resetDemoData = () => {
    setPatientName("Tariq Mahmood");
    setAgeGender("62M");
    setActiveMeds(SEED_MEDS);
    setConflicts([]);
    setTakenToday({});
    setLatestBrief(null);
    clearPendingScan();
    setFollowUpDate("2026-12-08");
    setLastAudioSummary(
      "Subah nashtay ke baad Covam aur Glucophage ki ek ek goli lein. Raat khane ke saath Glucophage ki ek goli lein."
    );
  };

  return (
    <SehatContext.Provider
      value={{
        patientName,
        ageGender,
        activeMeds,
        conflicts,
        takenToday,
        latestBrief,
        followUpDate,
        lastAudioSummary,
        notificationsEnabled,
        slotTimes,
        pendingScan,
        setPendingScan,
        clearPendingScan,
        setNotificationsEnabled,
        setSlotTime,
        setPatientInfo,
        toggleDoseTaken,
        addScannedPrescription,
        addManualMedication,
        updateMedicationSchedule,
        removeMedication,
        confirmMedication,
        saveDoctorBrief,
        resetDemoData,
      }}
    >
      {children}
    </SehatContext.Provider>
  );
}

export function useSehat() {
  const ctx = useContext(SehatContext);
  if (!ctx) throw new Error("useSehat must be used within SehatProvider");
  return ctx;
}
