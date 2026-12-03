"use client";

import React, { useEffect, useState } from "react";
import {
  Bell,
  BellRing,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronRight,
  Moon,
  Share2,
  Square,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
} from "lucide-react";
import { useSehat } from "@/context/SehatContext";
import {
  TIME_ANCHOR_META,
  buildLiveScheduleSpeechText,
  buildSingleMedSpeechText,
  buildWhatsAppShareUrl,
  downloadScheduleIcs,
  formatMealRelation,
  speakUrduOrEnglish,
  stopSpeech,
} from "@/lib/exports";
import {
  DEFAULT_SLOT_TIMES,
  buildDoseNotificationPayload,
  ensureNotificationPermission,
  formatTime24To12,
  isNotificationSupported,
  sendWebPushTest,
  showDoseNotification,
  syncPushSubscriptionToServer,
} from "@/lib/notifications";
import { DecodedMedication, TimeAnchor } from "@/types/sehat";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button, Notice, Switch, Tag, cx, lcFirst } from "@/components/ui/kit";

type TabTarget = "schedule" | "meds" | "scan" | "intake";
type SlotState = "done" | "overdue" | "due" | "next" | "later";

const ANCHOR_ORDER: TimeAnchor[] = [
  "fajr_breakfast",
  "zuhr_lunch",
  "maghrib_dinner",
  "isha_bedtime",
];

const ANCHOR_ICON: Record<TimeAnchor, React.ComponentType<{ className?: string }>> = {
  fajr_breakfast: Sunrise,
  zuhr_lunch: Sun,
  maghrib_dinner: Sunset,
  isha_bedtime: Moon,
};

function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return Number.isNaN(h) || Number.isNaN(m) ? 0 : h * 60 + m;
}

function splitLabel(urduLabel: string) {
  const [first, ...rest] = urduLabel.split(" · ");
  return { part: first, meal: rest.join(" ") };
}

function splitTime12(hhmm: string) {
  const [time, period] = formatTime24To12(hhmm).split(" ");
  return { time, period: period ?? "" };
}

export function ScheduleView({
  onToast,
  onNavigate,
}: {
  onToast: (msg: string) => void;
  onNavigate: (tab: TabTarget) => void;
}) {
  const {
    patientName,
    activeMeds,
    conflicts,
    takenToday,
    toggleDoseTaken,
    followUpDate,
    notificationsEnabled,
    slotTimes,
    setNotificationsEnabled,
    setSlotTime,
  } = useSehat();

  const [now, setNow] = useState<Date | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speakFallbackTimerRef = React.useRef<number | null>(null);
  const [selectedMed, setSelectedMed] = useState<DecodedMedication | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [permissionState, setPermissionState] = useState<NotificationPermission>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "default"
  );

  // Clock for "due now / overdue" states. Starts null so server and client
  // render the same markup, then ticks once a minute.
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (speakFallbackTimerRef.current) window.clearTimeout(speakFallbackTimerRef.current);
      stopSpeech();
    };
  }, []);

  const handleToggleReminders = async () => {
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      onToast("Reminders paused");
      return;
    }
    if (!isNotificationSupported()) {
      onToast("This browser can't show reminders. Use Calendar export instead.");
      return;
    }
    const perm = await ensureNotificationPermission();
    setPermissionState(perm);
    if (perm === "granted") {
      setNotificationsEnabled(true);
      await syncPushSubscriptionToServer({
        enabled: true,
        slotTimes,
        meds: activeMeds,
      });
      onToast("Reminders turned on");
    } else {
      onToast("Notifications are blocked in browser settings");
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

    const testPayload = {
      title: payload.title,
      body: payload.body,
      tag: `sehatscribe-test-${Date.now()}`,
    };
    // Prefer real Web Push through FCM/APNs -> SW push event; fallback to local SW notification
    const pushOk = await sendWebPushTest(testPayload);
    const ok = pushOk || (await showDoseNotification(testPayload));
    onToast(ok ? "Test reminder sent" : "Could not show the reminder");
  };

  const handleSpeak = (text: string) => {
    if (speakFallbackTimerRef.current) {
      window.clearTimeout(speakFallbackTimerRef.current);
      speakFallbackTimerRef.current = null;
    }
    if (isSpeaking) {
      stopSpeech();
      setIsSpeaking(false);
      return;
    }
    setIsSpeaking(true);
    const { supported } = speakUrduOrEnglish(text, {
      onDone: () => {
        if (speakFallbackTimerRef.current) {
          window.clearTimeout(speakFallbackTimerRef.current);
          speakFallbackTimerRef.current = null;
        }
        setIsSpeaking(false);
      },
    });
    if (!supported) {
      setIsSpeaking(false);
      onToast("Audio isn't supported in this browser");
      return;
    }
    speakFallbackTimerRef.current = window.setTimeout(() => {
      setIsSpeaking(false);
      speakFallbackTimerRef.current = null;
    }, Math.min(18000, Math.max(4000, text.length * 95)));
  };

  /* ----------------------------- Derived ----------------------------- */

  const totalDoses = activeMeds.reduce((acc, m) => acc + m.slots.length, 0);
  const completedDoses = activeMeds.reduce(
    (acc, m) => acc + m.slots.filter((s) => Boolean(takenToday[`${m.id}-${s}`])).length,
    0
  );
  const progress = totalDoses > 0 ? completedDoses / totalDoses : 0;
  const allDone = totalDoses > 0 && completedDoses === totalDoses;

  const nowMin = now ? now.getHours() * 60 + now.getMinutes() : null;

  const rawSlots = ANCHOR_ORDER.map((anchor) => {
    const meds = activeMeds.filter((m) => m.slots.includes(anchor));
    const pending = meds.filter((m) => !takenToday[`${m.id}-${anchor}`]);
    const minutes = toMinutes(slotTimes[anchor] || DEFAULT_SLOT_TIMES[anchor]);
    return { anchor, meds, pending, minutes };
  }).filter((s) => s.meds.length > 0);

  const nextSlot =
    nowMin === null
      ? undefined
      : rawSlots.find((s) => s.pending.length > 0 && nowMin <= s.minutes + 60);

  const slots = rawSlots.map((s) => {
    let state: SlotState = "later";
    if (s.pending.length === 0) state = "done";
    else if (nowMin !== null && nowMin > s.minutes + 60) state = "overdue";
    else if (nextSlot?.anchor === s.anchor) {
      state = nowMin !== null && nowMin >= s.minutes - 30 ? "due" : "next";
    }
    return { ...s, state };
  });

  const dateLabel = now
    ? now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
    : "";

  let followUpLabel = "";
  if (now && followUpDate) {
    const d = new Date(`${followUpDate}T00:00:00`);
    if (!Number.isNaN(d.getTime())) {
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const days = Math.round((d.getTime() - startOfToday.getTime()) / 86_400_000);
      const when = d.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "long",
      });
      const rel =
        days === 0
          ? "today"
          : days === 1
          ? "tomorrow"
          : days > 1
          ? `in ${days} days`
          : "";
      followUpLabel = rel ? `${when}, ${rel}` : when;
    }
  }

  const nextMeta = nextSlot ? splitLabel(TIME_ANCHOR_META[nextSlot.anchor].urduLabel) : null;

  /* ----------------------------- Render ------------------------------ */

  return (
    <div>
      <header className="pb-6 pt-3">
        <p className="min-h-[21px] text-[15px] text-ink-soft">{dateLabel}</p>
        <h1 className="mt-1 font-display text-[40px] font-semibold leading-none tracking-[-0.035em]">
          Today
        </h1>
      </header>

      {activeMeds.length === 0 ? (
        <section className="rounded-2xl bg-surface px-6 py-10 text-center ring-1 ring-line">
          <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em]">
            No medicines yet
          </h2>
          <p className="mx-auto mt-2 max-w-[28ch] text-[16px] text-ink-soft">
            Scan a prescription or add a medicine to build today&apos;s schedule.
          </p>
          <div className="mt-6 grid gap-2.5">
            <Button size="lg" onClick={() => onNavigate("scan")}>
              Scan a prescription
            </Button>
            <Button variant="secondary" size="md" onClick={() => onNavigate("meds")}>
              Add a medicine
            </Button>
          </div>
        </section>
      ) : (
        <>
          {/* Progress */}
          <section aria-label="Today's progress">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[17px] font-semibold">
                {allDone
                  ? "All doses taken"
                  : `${completedDoses} of ${totalDoses} doses taken`}
              </p>
              {nextSlot && nextMeta && (
                <p className="truncate text-[15px] text-ink-soft">
                  Next: {nextMeta.part}, {formatTime24To12(slotTimes[nextSlot.anchor])}
                </p>
              )}
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={totalDoses}
              aria-valuenow={completedDoses}
              aria-label="Doses taken today"
              className="mt-3 h-2.5 overflow-hidden rounded-full bg-sunken"
            >
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-500 ease-out"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
          </section>

          {/* Actions */}
          <section className="mt-6" aria-label="Actions">
            <Button
              size="lg"
              className="w-full"
              onClick={() =>
                handleSpeak(
                  buildLiveScheduleSpeechText(activeMeds, slotTimes, takenToday)
                )
              }
            >
              {isSpeaking ? (
                <>
                  <Square className="size-4 fill-current" />
                  Stop audio
                </>
              ) : (
                <>
                  <Volume2 className="size-5" />
                  Listen in Urdu
                </>
              )}
            </Button>

            <div className="mt-3 grid grid-cols-3 divide-x divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
              <button
                type="button"
                onClick={() => setRemindersOpen(true)}
                className="flex flex-col items-center justify-center gap-1.5 px-1.5 py-3.5 text-[14px] font-medium whitespace-nowrap transition-colors hover:bg-sunken"
              >
                {notificationsEnabled ? (
                  <BellRing className="size-5 text-brand-ink shrink-0" />
                ) : (
                  <Bell className="size-5 text-ink-soft shrink-0" />
                )}
                <span>{notificationsEnabled ? "Alerts on" : "Alerts"}</span>
              </button>
              <a
                href={buildWhatsAppShareUrl(patientName, activeMeds, followUpDate, slotTimes)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1.5 px-2 py-3.5 text-[14px] font-medium transition-colors hover:bg-sunken"
              >
                <Share2 className="size-5 text-ink-soft" />
                WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  downloadScheduleIcs(patientName, activeMeds, followUpDate, slotTimes);
                  onToast("Calendar file downloaded");
                }}
                className="flex flex-col items-center gap-1.5 px-2 py-3.5 text-[14px] font-medium transition-colors hover:bg-sunken"
              >
                <CalendarPlus className="size-5 text-ink-soft" />
                Calendar
              </button>
            </div>
          </section>

          {/* Safety notices */}
          {conflicts.length > 0 && (
            <section className="mt-6" aria-label="Safety notices">
              <Notice
                role="alert"
                title={
                  conflicts.length === 1
                    ? "1 safety notice. Ask your doctor or pharmacist."
                    : `${conflicts.length} safety notices. Ask your doctor or pharmacist.`
                }
              >
                <ul className="mt-2 space-y-3">
                  {conflicts.map((c) => (
                    <li key={c.id} className="border-t border-current/15 pt-3">
                      <p className="font-semibold">{c.title}</p>
                      <p className="mt-0.5">{c.description}</p>
                      <p className="mt-1 opacity-80">{c.urduDescription}</p>
                    </li>
                  ))}
                </ul>
              </Notice>
            </section>
          )}

          {/* Day timeline */}
          <ol className="mt-9">
            {slots.map((slot, i) => {
              const meta = TIME_ANCHOR_META[slot.anchor];
              const { part, meal } = splitLabel(meta.urduLabel);
              const Icon = ANCHOR_ICON[slot.anchor];
              const { time, period } = splitTime12(
                slotTimes[slot.anchor] || DEFAULT_SLOT_TIMES[slot.anchor]
              );
              const isLast = i === slots.length - 1;
              const emphasised = slot.state === "due" || slot.state === "next";

              return (
                <li
                  key={slot.anchor}
                  className="grid grid-cols-[3.25rem_1.25rem_1fr] gap-x-2.5"
                >
                  <div className="pt-[3px] text-right">
                    <p className="text-[17px] font-semibold leading-tight tabular-nums">
                      {time}
                    </p>
                    <p className="text-[13px] leading-tight text-ink-soft">{period}</p>
                  </div>

                  <div className="relative flex justify-center">
                    <span
                      className={cx(
                        "relative z-10 mt-[7px] grid size-[14px] place-items-center rounded-full",
                        slot.state === "done" && "bg-brand",
                        slot.state === "overdue" && "bg-alert",
                        emphasised && "bg-canvas ring-[3px] ring-brand",
                        slot.state === "later" && "bg-canvas ring-2 ring-line-strong"
                      )}
                    >
                      {slot.state === "done" && (
                        <Check className="size-2.5 text-on-brand" strokeWidth={4} />
                      )}
                    </span>
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-[-1.75rem] top-[21px] w-px bg-line-strong"
                      />
                    )}
                  </div>

                  <section className="min-w-0 pb-9" aria-label={`${part} doses`}>
                    <div className="flex min-h-[28px] items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <Icon className="size-[18px] shrink-0 text-ink-soft" />
                        <h2 className="font-display text-[20px] font-semibold leading-none tracking-[-0.02em]">
                          {part}
                        </h2>
                        {meal && (
                          <span className="truncate text-[15px] text-ink-soft">{meal}</span>
                        )}
                      </div>
                      {slot.state === "due" && <Tag tone="brand">Due now</Tag>}
                      {slot.state === "next" && <Tag tone="brand">Up next</Tag>}
                      {slot.state === "overdue" && <Tag tone="alert">Overdue</Tag>}
                      {slot.state === "done" && <Tag>Done</Tag>}
                    </div>

                    <div className="mt-3 divide-y divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
                      {slot.meds.map((med) => {
                        const taken = Boolean(takenToday[`${med.id}-${slot.anchor}`]);
                        const meal = formatMealRelation(med.mealRelation);
                        return (
                          <div key={`${med.id}-${slot.anchor}`} className="flex items-center">
                            <button
                              type="button"
                              onClick={() => {
                                toggleDoseTaken(med.id, slot.anchor);
                                if (!taken) onToast(`${med.brandName} marked as taken`);
                              }}
                              aria-pressed={taken}
                              aria-label={`${med.brandName}, ${taken ? "taken" : "not taken yet"}`}
                              className="grid size-[60px] shrink-0 place-items-center"
                            >
                              <span
                                className={cx(
                                  "grid size-8 place-items-center rounded-full transition-colors duration-150",
                                  taken
                                    ? "bg-brand text-on-brand"
                                    : "border-2 border-line-strong"
                                )}
                              >
                                {taken && (
                                  <svg
                                    viewBox="0 0 24 24"
                                    className="size-[18px]"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="3.2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <path className="check-draw" d="M5 12.5l4.5 4.5L19 7.5" />
                                  </svg>
                                )}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setSelectedMed(med)}
                              className="flex min-w-0 flex-1 items-center gap-2 py-3.5 pr-4 text-left"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-baseline gap-x-2">
                                  <span
                                    className={cx(
                                      "text-[17px] font-semibold leading-snug transition-colors",
                                      taken && "text-ink-soft"
                                    )}
                                  >
                                    {med.brandName}
                                  </span>
                                  <span className="text-[15px] text-ink-soft tabular-nums">
                                    {med.strength}
                                  </span>
                                </span>
                                <span className="mt-0.5 block text-[15px] text-ink-soft">
                                  {med.dosageText}, {lcFirst(meal.ur)}
                                </span>
                                {med.variantLabel && (
                                  <span className="mt-1.5 block">
                                    <Tag>{med.variantLabel}</Tag>
                                  </span>
                                )}
                              </span>
                              <ChevronRight
                                className="size-5 shrink-0 text-ink-faint"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </li>
              );
            })}
          </ol>

          {followUpLabel && (
            <div className="mt-1 flex items-center gap-3 rounded-2xl bg-surface px-4 py-4 ring-1 ring-line">
              <CalendarDays className="size-5 shrink-0 text-ink-soft" />
              <div>
                <p className="text-[14px] text-ink-soft">Next doctor visit</p>
                <p className="text-[16px] font-semibold">{followUpLabel}</p>
              </div>
            </div>
          )}
        </>
      )}

      {/* Medicine details */}
      <BottomSheet
        open={Boolean(selectedMed)}
        onClose={() => setSelectedMed(null)}
        title={selectedMed ? selectedMed.brandName : ""}
      >
        {selectedMed && (
          <div className="space-y-5">
            <p className="-mt-3 text-[16px] text-ink-soft">
              {selectedMed.genericName}, {selectedMed.strength}
            </p>

            <div className="rounded-2xl bg-brand-tint p-4 text-brand-ink">
              <p className="text-[14px] font-medium">How to take it</p>
              <p className="mt-1 text-[19px] font-medium leading-snug text-ink">
                {selectedMed.urduInstruction ||
                  formatMealRelation(selectedMed.mealRelation).ur}
              </p>
            </div>

            <dl className="divide-y divide-line rounded-2xl ring-1 ring-line">
              {[
                {
                  label: "When",
                  value: ANCHOR_ORDER.filter((a) => selectedMed.slots.includes(a))
                    .map((a) => splitLabel(TIME_ANCHOR_META[a].urduLabel).part)
                    .join(", "),
                },
                {
                  label: "With food",
                  value: `${formatMealRelation(selectedMed.mealRelation).en} (${lcFirst(
                    formatMealRelation(selectedMed.mealRelation).ur
                  )})`,
                },
                { label: "Dose", value: selectedMed.dosageText },
                {
                  label: "For how long",
                  value: selectedMed.isOngoing
                    ? "Ongoing"
                    : `${selectedMed.durationDays} days`,
                },
                ...(selectedMed.prescribedBy
                  ? [{ label: "Prescribed by", value: selectedMed.prescribedBy }]
                  : []),
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-baseline justify-between gap-4 px-4 py-3.5"
                >
                  <dt className="text-[15px] text-ink-soft">{row.label}</dt>
                  <dd className="text-right text-[16px] font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>

            <Button
              size="lg"
              className="w-full"
              onClick={() => handleSpeak(buildSingleMedSpeechText(selectedMed))}
            >
              {isSpeaking ? (
                <>
                  <Square className="size-4 fill-current" />
                  Stop audio
                </>
              ) : (
                <>
                  <Volume2 className="size-5" />
                  Listen in Urdu
                </>
              )}
            </Button>
          </div>
        )}
      </BottomSheet>

      {/* Reminders */}
      <BottomSheet
        open={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        title="Reminders"
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[17px] font-semibold">Dose reminders</p>
              <p className="mt-0.5 text-[15px] text-ink-soft">
                Shows the medicine name, time and food instructions.
              </p>
            </div>
            <Switch
              checked={notificationsEnabled}
              onChange={() => void handleToggleReminders()}
              label="Dose reminders"
            />
          </div>

          {permissionState === "denied" && (
            <Notice tone="caution">
              Notifications are blocked in your browser. Allow them in site settings, or
              export to your calendar for phone alarms.
            </Notice>
          )}

          <div>
            <p className="mb-2 text-[15px] font-medium text-ink-soft">Reminder times</p>
            <div className="divide-y divide-line rounded-2xl ring-1 ring-line">
              {ANCHOR_ORDER.map((anchor) => {
                const meta = TIME_ANCHOR_META[anchor];
                const { part } = splitLabel(meta.urduLabel);
                const Icon = ANCHOR_ICON[anchor];
                return (
                  <div
                    key={anchor}
                    className="flex items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="size-[18px] text-ink-soft" />
                      <span className="text-[16px] font-medium">{part}</span>
                    </div>
                    <input
                      type="time"
                      value={slotTimes[anchor]}
                      onChange={(e) => setSlotTime(anchor, e.target.value)}
                      aria-label={`${part} reminder time`}
                      className="h-11 rounded-xl bg-sunken px-3 text-[16px] tabular-nums focus:outline-none focus:ring-2 focus:ring-brand/30"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="secondary"
              className="px-3 whitespace-nowrap"
              onClick={() => void handleSendTestNotification()}
            >
              <BellRing className="size-[18px] shrink-0" />
              <span>Send a test</span>
            </Button>
            <Button
              variant="secondary"
              className="px-3 whitespace-nowrap"
              onClick={() => {
                downloadScheduleIcs(patientName, activeMeds, followUpDate, slotTimes);
                onToast("Calendar file downloaded");
              }}
            >
              <CalendarPlus className="size-[18px] shrink-0" />
              <span>Save .ics</span>
            </Button>
          </div>

          <p className="text-[14px] leading-snug text-ink-soft">
            For alarms that ring even when your browser is closed, add the schedule to
            your phone&apos;s calendar.
          </p>
        </div>
      </BottomSheet>
    </div>
  );
}
