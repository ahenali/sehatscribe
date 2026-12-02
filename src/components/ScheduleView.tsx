"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarPlus,
  Check,
  ChevronRight,
  Share2,
  Square,
  Volume2,
  Sunrise,
  Sun,
  Sunset,
  Moon,
} from "lucide-react";
import { useSehat } from "@/context/SehatContext";
import {
  TIME_ANCHOR_META,
  buildWhatsAppShareUrl,
  downloadScheduleIcs,
  formatMealRelation,
  speakUrduOrEnglish,
  stopSpeech,
} from "@/lib/exports";
import {
  buildDoseNotificationPayload,
  ensureNotificationPermission,
  formatTime24To12,
  isNotificationSupported,
  showDoseNotification,
} from "@/lib/notifications";
import { DecodedMedication, TimeAnchor } from "@/types/sehat";
import { BottomSheet } from "@/components/ui/BottomSheet";

const ANCHOR_ORDER: TimeAnchor[] = [
  "fajr_breakfast",
  "zuhr_lunch",
  "maghrib_dinner",
  "isha_bedtime",
];

const FILTER_TABS: { key: "all" | TimeAnchor; label: string }[] = [
  { key: "all", label: "All" },
  { key: "fajr_breakfast", label: "Subah" },
  { key: "zuhr_lunch", label: "Dopahar" },
  { key: "maghrib_dinner", label: "Shaam" },
  { key: "isha_bedtime", label: "Raat" },
];

function AnchorIcon({ anchor }: { anchor: TimeAnchor }) {
  const cls = "w-3.5 h-3.5 text-[#0B7A6F] dark:text-[#8DE0CF]";
  switch (anchor) {
    case "fajr_breakfast":
      return <Sunrise className={cls} />;
    case "zuhr_lunch":
      return <Sun className={cls} />;
    case "maghrib_dinner":
      return <Sunset className={cls} />;
    case "isha_bedtime":
      return <Moon className={cls} />;
  }
}

export function ScheduleView({ onToast }: { onToast: (msg: string) => void }) {
  const {
    patientName,
    activeMeds,
    conflicts,
    takenToday,
    toggleDoseTaken,
    followUpDate,
    lastAudioSummary,
    notificationsEnabled,
    slotTimes,
    setNotificationsEnabled,
    setSlotTime,
  } = useSehat();

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [filter, setFilter] = useState<"all" | TimeAnchor>("all");
  const [selectedMed, setSelectedMed] = useState<DecodedMedication | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [permissionState, setPermissionState] = useState<NotificationPermission>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "default"
  );

  const handleToggleReminders = async () => {
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      onToast("Dose notifications paused");
      return;
    }
    if (!isNotificationSupported()) {
      onToast("Browser notifications not supported on this device — use Calendar (.ics)");
      return;
    }
    const perm = await ensureNotificationPermission();
    setPermissionState(perm);
    if (perm === "granted") {
      setNotificationsEnabled(true);
      onToast("Mobile dose reminders enabled");
    } else {
      onToast("Notification permission blocked — enable in browser settings");
    }
  };

  const handleSendTestNotification = async () => {
    const perm = await ensureNotificationPermission();
    setPermissionState(perm);
    if (perm !== "granted") {
      onToast("Allow notifications in browser settings to test");
      return;
    }
    if (!notificationsEnabled) setNotificationsEnabled(true);

    const anchor =
      ANCHOR_ORDER.find((a) => activeMeds.some((m) => m.slots.includes(a))) ||
      "fajr_breakfast";
    const medsForSlot = activeMeds.filter((m) => m.slots.includes(anchor));
    const payload =
      medsForSlot.length > 0
        ? buildDoseNotificationPayload(anchor, medsForSlot, slotTimes[anchor])
        : {
            title: "Subah · Nashta (7:30 AM)",
            body: "Covam 5mg/80mg — 1 tablet (After meal / Khane ke baad)",
          };

    const ok = await showDoseNotification({
      title: payload.title,
      body: payload.body,
      tag: `sehatscribe-test-${Date.now()}`,
    });
    onToast(ok ? "Test notification sent" : "Could not display notification");
  };

  useEffect(() => {
    return () => stopSpeech();
  }, []);

  const totalDoses = activeMeds.reduce((acc, m) => acc + m.slots.length, 0);
  const completedDoses = activeMeds.reduce(
    (acc, m) =>
      acc + m.slots.filter((s) => Boolean(takenToday[`${m.id}-${s}`])).length,
    0
  );
  const progress = totalDoses > 0 ? completedDoses / totalDoses : 0;
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const handleSpeak = (text: string) => {
    if (isSpeaking) {
      stopSpeech();
      setIsSpeaking(false);
      return;
    }
    const { supported } = speakUrduOrEnglish(text, {
      onDone: () => setIsSpeaking(false),
    });
    if (supported) {
      setIsSpeaking(true);
    } else {
      onToast("Voice playback is not supported in this browser");
    }
  };

  const visibleAnchors =
    filter === "all" ? ANCHOR_ORDER : ANCHOR_ORDER.filter((a) => a === filter);

  const hasVisibleDoses = visibleAnchors.some((anchor) =>
    activeMeds.some((m) => m.slots.includes(anchor))
  );

  return (
    <div className="space-y-5 pb-4 animate-fade-in">
      {/* Hero Progress Card */}
      <div className="bg-white dark:bg-[#1B2A25] rounded-[20px] p-4 shadow-[0_1px_3px_rgba(18,49,43,0.05)] border border-black/[0.05] dark:border-white/[0.11] space-y-4 transition-colors duration-300">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
              <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
                <circle
                  cx="28"
                  cy="28"
                  r={radius}
                  fill="none"
                  className="stroke-[#E6EFECE0] dark:stroke-[#30483F]"
                  strokeWidth="5"
                />
                <circle
                  cx="28"
                  cy="28"
                  r={radius}
                  fill="none"
                  className="stroke-[#0B7A6F] dark:stroke-[#8DE0CF] transition-all duration-500 ease-out"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="absolute font-mono text-[12px] font-semibold text-[#12312B] dark:text-[#F3F8F5]">
                {completedDoses}/{totalDoses}
              </span>
            </div>

            <div className="min-w-0">
              <h1 className="text-[17px] font-bold tracking-[-0.02em] text-[#12312B] dark:text-[#F3F8F5]">
                Today&apos;s Doses
              </h1>
              <p className="text-[12.5px] text-[#52736D] dark:text-[#B6C7C1] mt-0.5 truncate">
                {completedDoses === totalDoses && totalDoses > 0
                  ? "All doses completed for today"
                  : followUpDate
                  ? `Visit: ${followUpDate}`
                  : "Tap a dose to mark it taken"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRemindersOpen(true)}
            aria-label="Configure medicine reminders"
            className={`h-10 px-2.5 rounded-xl flex items-center gap-1.5 text-[11.5px] font-semibold transition-all active:scale-95 cursor-pointer shrink-0 ${
              notificationsEnabled
                ? "bg-[#E6F6F3] dark:bg-[#0B7F73]/30 text-[#0B7A6F] dark:text-[#8DE0CF]"
                : "bg-[#F0F5F3] dark:bg-[#263832] text-[#52736D] dark:text-[#B6C7C1]"
            }`}
          >
            {notificationsEnabled ? (
              <BellRing className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Bell className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{notificationsEnabled ? "Alerts On" : "Alerts"}</span>
          </button>
        </div>

        {/* Action Pills */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSpeak(lastAudioSummary)}
            className={`flex-1 h-11 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer ${
              isSpeaking
                ? "bg-[#12312B] dark:bg-[#8DE0CF] text-white dark:text-[#0B1513]"
                : "bg-[#0B7A6F] text-white hover:bg-[#09655C]"
            }`}
          >
            {isSpeaking ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Audio</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                <span>Suno (Urdu)</span>
              </>
            )}
          </button>

          <a
            href={buildWhatsAppShareUrl(patientName, activeMeds, followUpDate, slotTimes)}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-3.5 rounded-xl bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] text-[#12312B] dark:text-[#F3F8F5] text-[12.5px] font-semibold flex items-center gap-1.5 transition-all active:scale-[0.98]"
          >
            <Share2 className="w-3.5 h-3.5 text-[#0B7A6F] dark:text-[#8DE0CF]" />
            <span>WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={() => {
              downloadScheduleIcs(patientName, activeMeds, followUpDate, slotTimes);
              onToast("Calendar reminders (.ics) downloaded");
            }}
            aria-label="Export to Calendar"
            className="h-11 w-11 rounded-xl bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] text-[#12312B] dark:text-[#F3F8F5] flex items-center justify-center transition-all active:scale-[0.98] cursor-pointer shrink-0"
          >
            <CalendarPlus className="w-4 h-4 text-[#0B7A6F] dark:text-[#8DE0CF]" />
          </button>
        </div>
      </div>

      {/* Conflict Alert */}
      {conflicts.length > 0 && (
        <div className="bg-[#FEF2F2] dark:bg-[#3A1D20] border border-[#FECACA]/80 dark:border-[#A34850]/65 rounded-[18px] p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-[#B91C1C] dark:text-[#FFB6B6]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <h3 className="text-[13px] font-bold">
              {conflicts.length} Safety{" "}
              {conflicts.length === 1 ? "Notice" : "Notices"}
            </h3>
          </div>
          {conflicts.map((c) => (
            <div
              key={c.id}
              className="bg-white/90 dark:bg-[#351D1F]/90 rounded-xl p-3 space-y-1"
            >
              <p className="text-[12.5px] font-semibold text-[#991B1B] dark:text-[#FFD6D6]">
                {c.title}
              </p>
              <p className="text-[12px] text-[#7F1D1D] dark:text-[#FFB6B6]/90 leading-snug">
                {c.description}
              </p>
              <p className="text-[11.5px] text-[#991B1B]/85 dark:text-[#FFD6D6]/75 pt-0.5">
                {c.urduDescription}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Time-of-Day Filter Bar (fits cleanly at 360px+) */}
      <div className="grid grid-cols-5 gap-1.5">
        {FILTER_TABS.map((t) => {
          const active = filter === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={`h-8 px-1 rounded-full text-[11.5px] font-semibold whitespace-nowrap flex items-center justify-center transition-all cursor-pointer ${
                active
                  ? "bg-[#12312B] dark:bg-[#8DE0CF] text-white dark:text-[#0B1513]"
                  : "bg-white dark:bg-[#1B2A25] text-[#52736D] dark:text-[#B6C7C1] border border-black/[0.06] dark:border-white/[0.11] hover:text-[#12312B] dark:hover:text-[#F3F8F5]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Grouped Schedule Slots or Empty State */}
      {!hasVisibleDoses ? (
        <div className="bg-white dark:bg-[#1B2A25] rounded-[18px] border border-black/[0.05] dark:border-white/[0.11] p-6 text-center space-y-2">
          <p className="text-[13.5px] font-semibold text-[#12312B] dark:text-[#F3F8F5]">
            {filter === "all"
              ? "No medicines scheduled yet"
              : `No doses scheduled for ${TIME_ANCHOR_META[filter].urduLabel}`}
          </p>
          <p className="text-[12px] text-[#52736D] dark:text-[#B6C7C1]">
            {filter === "all"
              ? "Use Scan Rx to add a prescription."
              : "Switch back to All to view your other daily slots."}
          </p>
          {filter !== "all" && (
            <button
              type="button"
              onClick={() => setFilter("all")}
              className="mt-1 inline-flex items-center justify-center h-9 px-4 rounded-full bg-[#F0F5F3] dark:bg-[#263832] text-[#0B7A6F] dark:text-[#8DE0CF] text-[12px] font-semibold cursor-pointer"
            >
              Show all doses
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleAnchors.map((anchor) => {
            const slotMeds = activeMeds.filter((m) => m.slots.includes(anchor));
            if (slotMeds.length === 0) return null;
            const meta = TIME_ANCHOR_META[anchor];

            return (
              <section key={anchor} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <AnchorIcon anchor={anchor} />
                    <span className="text-[13px] font-bold text-[#12312B] dark:text-[#F3F8F5]">
                      {meta.urduLabel}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] font-medium text-[#52736D] dark:text-[#B6C7C1]">
                    {formatTime24To12(slotTimes[anchor] || "07:30")}
                  </span>
                </div>

                <div className="bg-white dark:bg-[#1B2A25] rounded-[18px] border border-black/[0.05] dark:border-white/[0.11] shadow-[0_1px_2px_rgba(18,49,43,0.03)] divide-y divide-[#EFF4F2] dark:divide-white/[0.10] overflow-hidden transition-colors duration-300">
                  {slotMeds.map((med) => {
                    const taken = Boolean(takenToday[`${med.id}-${anchor}`]);
                    const meal = formatMealRelation(med.mealRelation);

                    return (
                      <div
                        key={`${med.id}-${anchor}`}
                        className={`flex items-center gap-3 p-3.5 transition-colors ${
                          taken
                            ? "bg-[#F8FAF9] dark:bg-[#18241F]"
                            : "bg-white dark:bg-[#1B2A25]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            toggleDoseTaken(med.id, anchor);
                            if (!taken) onToast(`${med.brandName} marked taken`);
                          }}
                          aria-label={`Mark ${med.brandName} taken`}
                          className="w-10 h-10 -m-1.5 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <span
                            className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-all active:scale-90 ${
                              taken
                                ? "bg-[#0B7A6F] border-[#0B7A6F] text-white"
                                : "border-[#C4D4D0] dark:border-[#657E75] hover:border-[#0B7A6F]"
                            }`}
                          >
                            {taken && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedMed(med)}
                          className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 py-0.5 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-1.5 min-w-0">
                              <p
                                className={`text-[14px] font-semibold truncate ${
                                  taken
                                    ? "line-through text-[#8FA8A2] dark:text-[#8FA69E]"
                                    : "text-[#12312B] dark:text-[#F3F8F5]"
                                }`}
                              >
                                {med.brandName}
                              </p>
                              <span className="font-mono text-[11.5px] text-[#52736D] dark:text-[#B6C7C1] shrink-0">
                                {med.strength}
                              </span>
                              {med.variantLabel && (
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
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
                            </div>
                            <p className="text-[12px] text-[#52736D] dark:text-[#B6C7C1] truncate mt-0.5">
                              {med.dosageText} · {meal.ur}
                            </p>
                          </div>

                          <ChevronRight className="w-4 h-4 text-[#C4D4D0] dark:text-[#657E75] shrink-0" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Interactive Medicine Detail Sheet */}
      <BottomSheet
        open={Boolean(selectedMed)}
        onClose={() => setSelectedMed(null)}
        title={selectedMed ? `${selectedMed.brandName} ${selectedMed.strength}` : ""}
      >
        {selectedMed && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 text-[13px] text-[#52736D] dark:text-[#B6C7C1] pb-3 border-b border-[#EFF4F2] dark:border-white/[0.10]">
              <span className="truncate">{selectedMed.genericName}</span>
              <span className="font-mono font-semibold text-[#12312B] dark:text-[#F3F8F5] bg-[#F0F5F3] dark:bg-[#263832] px-2 py-0.5 rounded-md shrink-0">
                {selectedMed.frequencyCode}
              </span>
            </div>

            <div className="bg-[#F5F8F7] dark:bg-[#263832] rounded-2xl p-3.5 space-y-1.5">
              <p className="text-[11.5px] font-semibold text-[#0B7A6F] dark:text-[#8DE0CF]">
                Urdu Instructions
              </p>
              <p className="text-[14px] text-[#12312B] dark:text-[#F3F8F5] leading-relaxed">
                {selectedMed.urduInstruction ||
                  formatMealRelation(selectedMed.mealRelation).ur}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
              <div className="bg-[#F5F8F7] dark:bg-[#263832] rounded-xl p-3">
                <span className="text-[#52736D] dark:text-[#B6C7C1] block text-[11px]">
                  Meal Timing
                </span>
                <span className="font-semibold text-[#12312B] dark:text-[#F3F8F5]">
                  {formatMealRelation(selectedMed.mealRelation).en}
                </span>
              </div>
              <div className="bg-[#F5F8F7] dark:bg-[#263832] rounded-xl p-3">
                <span className="text-[#52736D] dark:text-[#B6C7C1] block text-[11px]">
                  Duration
                </span>
                <span className="font-semibold text-[#12312B] dark:text-[#F3F8F5]">
                  {selectedMed.isOngoing
                    ? "Ongoing"
                    : `${selectedMed.durationDays} days`}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                handleSpeak(
                  `${selectedMed.brandName}. ${selectedMed.urduInstruction}`
                )
              }
              className="w-full h-11 rounded-xl bg-[#0B7A6F] hover:bg-[#09655C] text-white text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {isSpeaking ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop Audio</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4" />
                  <span>Listen in Urdu</span>
                </>
              )}
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Medicine Reminders & Notification Settings Sheet */}
      <BottomSheet
        open={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        title="Medicine Reminders"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 bg-[#F5F8F7] dark:bg-[#263832] rounded-2xl p-3.5">
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-[#12312B] dark:text-[#F3F8F5]">
                Mobile Push Alerts
              </p>
              <p className="text-[11.5px] text-[#52736D] dark:text-[#B6C7C1] mt-0.5">
                Includes medicine name, time &amp; meal timing
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={notificationsEnabled}
              onClick={() => void handleToggleReminders()}
              className={`relative w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                notificationsEnabled
                  ? "bg-[#0B7A6F]"
                  : "bg-[#CBD5D1] dark:bg-[#3B574F]"
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  notificationsEnabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {permissionState === "denied" && (
            <p className="text-[12px] text-[#B91C1C] dark:text-[#FFB6B6] bg-[#FEF2F2] dark:bg-[#3A1D20] px-3 py-2 rounded-xl">
              Notifications are blocked in your browser. Open site settings to allow notifications, or export Calendar (.ics) for phone alarms.
            </p>
          )}

          {/* Custom Reminder Times per Slot */}
          <div className="space-y-2">
            <p className="text-[12px] font-semibold text-[#52736D] dark:text-[#B6C7C1]">
              Daily Alert Times
            </p>
            <div className="space-y-2">
              {ANCHOR_ORDER.map((anchor) => {
                const meta = TIME_ANCHOR_META[anchor];
                return (
                  <div
                    key={anchor}
                    className="flex items-center justify-between gap-3 bg-[#F5F8F7] dark:bg-[#263832] rounded-xl px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AnchorIcon anchor={anchor} />
                      <span className="text-[13px] font-semibold text-[#12312B] dark:text-[#F3F8F5] truncate">
                        {meta.urduLabel}
                      </span>
                    </div>
                    <input
                      type="time"
                      value={slotTimes[anchor]}
                      onChange={(e) => setSlotTime(anchor, e.target.value)}
                      aria-label={`${meta.urduLabel} reminder time`}
                      className="h-9 px-2.5 rounded-lg border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#1B2A25] font-mono text-[12.5px] text-[#12312B] dark:text-[#F3F8F5]"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleSendTestNotification()}
              className="h-11 rounded-xl bg-[#0B7A6F] hover:bg-[#09655C] text-white text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
            >
              <BellRing className="w-4 h-4 shrink-0" />
              <span>Test Alert Now</span>
            </button>

            <button
              type="button"
              onClick={() => {
                downloadScheduleIcs(patientName, activeMeds, followUpDate, slotTimes);
                onToast("Calendar reminders (.ics) downloaded");
              }}
              className="h-11 rounded-xl bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] text-[#12312B] dark:text-[#F3F8F5] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4 text-[#0B7A6F] dark:text-[#8DE0CF] shrink-0" />
              <span>Export (.ics)</span>
            </button>
          </div>

          <p className="text-[11px] text-[#52736D] dark:text-[#B6C7C1] leading-relaxed">
            Tip: Install SehatScribe to your Home Screen for PWA notifications, or tap Export (.ics) for native lock-screen alarms even when the browser is closed.
          </p>
        </div>
      </BottomSheet>
    </div>
  );
}
