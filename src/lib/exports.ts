import { DecodedMedication, TimeAnchor } from "@/types/sehat";

export const TIME_ANCHOR_META: Record<
  TimeAnchor,
  { label: string; urduLabel: string; timeRange: string; hour: number }
> = {
  fajr_breakfast: {
    label: "Morning · Breakfast",
    urduLabel: "Subah · Nashta",
    timeRange: "7:30 AM",
    hour: 7,
  },
  zuhr_lunch: {
    label: "Afternoon · Lunch",
    urduLabel: "Dopahar · Khana",
    timeRange: "1:30 PM",
    hour: 13,
  },
  maghrib_dinner: {
    label: "Evening · Dinner",
    urduLabel: "Shaam · Raat ka Khana",
    timeRange: "7:30 PM",
    hour: 19,
  },
  isha_bedtime: {
    label: "Night · Bedtime",
    urduLabel: "Raat · Sone se Pehle",
    timeRange: "10:30 PM",
    hour: 22,
  },
};

export function formatMealRelation(relation: DecodedMedication["mealRelation"]): {
  en: string;
  ur: string;
} {
  switch (relation) {
    case "before_meal":
      return { en: "Before meal", ur: "Khane se pehle" };
    case "after_meal":
      return { en: "After meal", ur: "Khane ke baad" };
    case "with_meal":
      return { en: "With meal", ur: "Khane ke saath" };
    default:
      return { en: "Anytime", ur: "Kisi bhi waqt" };
  }
}

export function buildWhatsAppShareUrl(
  patientName: string,
  meds: DecodedMedication[],
  followUpDate?: string,
  slotTimes?: Record<TimeAnchor, string>
): string {
  const safeName = (patientName || "Patient").trim().slice(0, 80);
  const lines: string[] = [
    `*SehatScribe Medicine Schedule*`,
    `Patient: ${safeName}`,
    ``,
  ];

  const anchors: TimeAnchor[] = [
    "fajr_breakfast",
    "zuhr_lunch",
    "maghrib_dinner",
    "isha_bedtime",
  ];

  for (const anchor of anchors) {
    const slotMeds = meds.filter((m) => m.slots.includes(anchor));
    if (slotMeds.length === 0) continue;
    const meta = TIME_ANCHOR_META[anchor];
    const custom = slotTimes?.[anchor];
    let displayTime = meta.timeRange;
    if (custom && /^\d{2}:\d{2}$/.test(custom)) {
      const [h, m] = custom.split(":").map(Number);
      const p = h >= 12 ? "PM" : "AM";
      const h12 = h % 12 === 0 ? 12 : h % 12;
      displayTime = `${h12}:${String(m).padStart(2, "0")} ${p}`;
    }
    lines.push(`*${meta.urduLabel} (${displayTime}):*`);
    for (const m of slotMeds) {
      const rel = formatMealRelation(m.mealRelation).ur;
      lines.push(`- ${m.brandName} ${m.strength} (${m.dosageText}) — ${rel}`);
    }
    lines.push(``);
  }

  if (followUpDate) {
    lines.push(`Follow-up Visit: ${followUpDate}`);
  }
  lines.push(`_Informational aid only. Confirm any changes with your doctor/pharmacist._`);

  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .slice(0, 500);
}

function normalizeIcsDate(rawDate?: string): string | null {
  if (!rawDate) return null;
  const trimmed = rawDate.trim();
  const match = /^(\d{4})[-/](\d{2})[-/](\d{2})$/.exec(trimmed);
  if (!match) return null;
  return `${match[1]}${match[2]}${match[3]}`;
}

export function downloadScheduleIcs(
  patientName: string,
  meds: DecodedMedication[],
  followUpDate?: string,
  slotTimes?: Record<TimeAnchor, string>
): void {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const dateStr = `${y}${m}${d}`;

  const events: string[] = [];
  const anchors: TimeAnchor[] = [
    "fajr_breakfast",
    "zuhr_lunch",
    "maghrib_dinner",
    "isha_bedtime",
  ];

  for (const anchor of anchors) {
    const slotMeds = meds.filter((med) => med.slots.includes(anchor));
    if (slotMeds.length === 0) continue;
    const meta = TIME_ANCHOR_META[anchor];
    const customTime = slotTimes?.[anchor];
    const [hhRaw, mmRaw] = customTime ? customTime.split(":") : [String(meta.hour), "30"];
    const hh = String(Number(hhRaw) || meta.hour).padStart(2, "0");
    const mm = String(Number.isNaN(Number(mmRaw)) ? 30 : Number(mmRaw)).padStart(2, "0");
    const endMinutes = (Number(hh) * 60 + Number(mm) + 15) % (24 * 60);
    const endHh = String(Math.floor(endMinutes / 60)).padStart(2, "0");
    const endMm = String(endMinutes % 60).padStart(2, "0");

    const summary = escapeIcsText(
      `Medicines: ${slotMeds.map((x) => `${x.brandName} ${x.strength}`).join(", ")}`
    );
    const desc = escapeIcsText(
      slotMeds
        .map((x) => `${x.brandName} (${x.dosageText}) - ${formatMealRelation(x.mealRelation).en}`)
        .join("\n")
    );

    events.push(
      [
        "BEGIN:VEVENT",
        `UID:sehatscribe-${anchor}-${dateStr}@sehatscribe.pk`,
        `DTSTART:${dateStr}T${hh}${mm}00`,
        `DTEND:${dateStr}T${endHh}${endMm}00`,
        `RRULE:FREQ=DAILY;COUNT=7`,
        `SUMMARY:${summary}`,
        `DESCRIPTION:${desc}`,
        "END:VEVENT",
      ].join("\r\n")
    );
  }

  const cleanFollowUp = normalizeIcsDate(followUpDate);
  if (cleanFollowUp) {
    events.push(
      [
        "BEGIN:VEVENT",
        `UID:sehatscribe-followup-${cleanFollowUp}@sehatscribe.pk`,
        `DTSTART:${cleanFollowUp}T100000`,
        `DTEND:${cleanFollowUp}T103000`,
        `SUMMARY:${escapeIcsText(`Doctor Follow-up (${patientName || "Patient"})`)}`,
        `DESCRIPTION:SehatScribe follow-up reminder`,
        "END:VEVENT",
      ].join("\r\n")
    );
  }

  const icsContent = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SehatScribe//Clinic Schedule//EN",
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `sehatscribe-schedule-${dateStr}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function speakUrduOrEnglish(
  text: string,
  callbacks?: { onDone?: () => void }
): { supported: boolean } {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return { supported: false };
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  const urduVoice =
    voices.find((v) => v.lang.toLowerCase().startsWith("ur")) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("hi")) ||
    voices.find((v) => v.lang.toLowerCase().includes("en-pk")) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en"));

  if (urduVoice) {
    utterance.voice = urduVoice;
  }
  utterance.rate = 0.92;
  utterance.pitch = 1.0;
  utterance.onend = () => callbacks?.onDone?.();
  utterance.onerror = () => callbacks?.onDone?.();
  window.speechSynthesis.speak(utterance);
  return { supported: true };
}

export function stopSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
