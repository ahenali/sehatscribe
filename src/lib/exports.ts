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

let activeSpeechSession = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeFetchController: AbortController | null = null;

const URDU_SLOT_SCRIPT: Record<TimeAnchor, string> = {
  fajr_breakfast: "صبح",
  zuhr_lunch: "دوپہر",
  maghrib_dinner: "شام",
  isha_bedtime: "رات",
};

const URDU_MEAL_SCRIPT: Record<DecodedMedication["mealRelation"], string> = {
  before_meal: "کھانے سے پہلے",
  after_meal: "کھانے کے بعد",
  with_meal: "کھانے کے ساتھ",
  anytime: "کسی بھی وقت",
};

function formatTimeForUrduSpeech(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (m === 0) return `${h12} بجے`;
  if (m === 30) return `${h12} بج کر 30 منٹ پر`;
  return `${h12} بج کر ${m} منٹ پر`;
}

const URDU_BRAND_PRONUNCIATION: Record<string, string> = {
  panadol: "پیناڈول",
  brufen: "بروفین",
  augmentin: "آگمنٹن",
  risek: "رائزک",
  covam: "کووم",
  glucophage: "گلوکوفیج",
  ascard: "اسکارڈ",
  fefolvit: "فیفول وٹ",
  jardiance: "جارڈینس",
  nebivol: "نیبیول",
  esso: "ایسو",
  sitamet: "سیٹامیٹ",
  centrum: "سینٹرم",
  humulin: "ہیومولن",
  calpol: "کیلپول",
  flagyl: "فلیجل",
  disprin: "ڈسپرین",
  arinac: "ارینک",
  concor: "کونکور",
  lipitor: "لیپٹور",
  crestor: "کریسٹر",
  zestril: "زیسٹرل",
  nexum: "نیکزم",
  getryl: "گیٹرل",
  amaryl: "امارل",
  surbex: "سربیکس",
  azomax: "ایزومیکس",
  rigix: "ریجکس",
  telfast: "ٹیلفاسٹ",
  motilium: "موٹیلیم",
  tablet: "گولی",
  tablets: "گولیاں",
  tab: "گولی",
  tabs: "گولیاں",
  capsule: "کیپسول",
  capsules: "کیپسول",
  cap: "کیپسول",
  caps: "کیپسول",
  syrup: "شربت",
  syp: "شربت",
  drops: "قطرے",
  drop: "قطرہ",
  inhaler: "انہیلر",
  injection: "انجیکشن",
  cream: "کریم",
  gel: "جیل",
  sachet: "ساشے",
  plus: "پلس",
  forte: "فورٹ",
  extra: "ایکسٹرا",
  unit: "یونٹ",
  units: "یونٹ",
  iu: "یونٹ",
  morning: "صبح",
  evening: "شام",
  afternoon: "دوپہر",
  noon: "دوپہر",
  night: "رات",
  bedtime: "سوتے وقت",
  daily: "روزانہ",
  once: "ایک بار",
  twice: "دو بار",
  thrice: "تین بار",
  before: "پہلے",
  after: "بعد",
  with: "ساتھ",
  meal: "کھانے",
  meals: "کھانے",
  food: "کھانے",
  water: "پانی",
  hours: "گھنٹے",
  hour: "گھنٹہ",
  days: "دن",
  day: "دن",
  and: "اور",
  or: "یا",
  standard: "",
};

const URDU_LETTER_NAMES: Record<string, string> = {
  a: "اے",
  b: "بی",
  c: "سی",
  d: "ڈی",
  e: "ای",
  f: "ایف",
  g: "جی",
  h: "ایچ",
  i: "آئی",
  j: "جے",
  k: "کے",
  l: "ایل",
  m: "ایم",
  n: "این",
  o: "او",
  p: "پی",
  q: "کیو",
  r: "آر",
  s: "ایس",
  t: "ٹی",
  u: "یو",
  v: "وی",
  w: "ڈبلیو",
  x: "ایکس",
  y: "وائی",
  z: "زی",
};

function transliterateLatinWordToUrdu(rawWord: string): string {
  const lower = rawWord.toLowerCase();
  if (lower in URDU_BRAND_PRONUNCIATION) {
    return URDU_BRAND_PRONUNCIATION[lower];
  }

  // Short all-caps acronyms like CF, DS, SR, XR, HCT
  if (/^[A-Z]{2,3}$/.test(rawWord)) {
    return rawWord
      .toLowerCase()
      .split("")
      .map((ch) => URDU_LETTER_NAMES[ch] || ch)
      .join(" ");
  }

  // Collapse repeated consonants (e.g. ll -> l, tt -> t)
  const w = lower.replace(/([bcdfghjklmnpqrstvwxyz])\1+/g, "$1");
  let out = "";
  let i = 0;

  while (i < w.length) {
    const rest = w.slice(i);

    if (rest.startsWith("tion")) {
      out += "شن";
      i += 4;
      continue;
    }
    if (rest.startsWith("sion")) {
      out += "ژن";
      i += 4;
      continue;
    }
    if (rest.startsWith("ph")) {
      out += "ف";
      i += 2;
      continue;
    }
    if (rest.startsWith("sh")) {
      out += "ش";
      i += 2;
      continue;
    }
    if (rest.startsWith("ch")) {
      out += "چ";
      i += 2;
      continue;
    }
    if (rest.startsWith("th")) {
      out += "تھ";
      i += 2;
      continue;
    }
    if (rest.startsWith("kh")) {
      out += "خ";
      i += 2;
      continue;
    }
    if (rest.startsWith("gh")) {
      out += "غ";
      i += 2;
      continue;
    }
    if (rest.startsWith("ck")) {
      out += "ک";
      i += 2;
      continue;
    }
    if (rest.startsWith("qu")) {
      out += "کو";
      i += 2;
      continue;
    }
    if (rest.startsWith("oo") || rest.startsWith("ou")) {
      out += i === 0 ? "او" : "و";
      i += 2;
      continue;
    }
    if (rest.startsWith("ee") || rest.startsWith("ea")) {
      out += i === 0 ? "ای" : "ی";
      i += 2;
      continue;
    }
    if (rest.startsWith("ai") || rest.startsWith("ay")) {
      out += i === 0 ? "اے" : "ے";
      i += 2;
      continue;
    }
    if (rest.startsWith("au") || rest.startsWith("aw")) {
      out += "او";
      i += 2;
      continue;
    }

    const ch = w[i];
    const next = w[i + 1] || "";

    if (ch === "c") {
      out += "eiy".includes(next) ? "س" : "ک";
    } else if (ch === "g") {
      out += "eiy".includes(next) ? "ج" : "گ";
    } else if (ch === "a") {
      out += i === 0 ? "ا" : i === w.length - 1 ? "ا" : "ا";
    } else if (ch === "e") {
      if (i === 0) out += "اے";
      else if (i === w.length - 1) out += ""; // silent trailing e
      else out += "ی";
    } else if (ch === "i") {
      out += i === 0 ? "ا" : "ی";
    } else if (ch === "o") {
      out += i === 0 ? "او" : "و";
    } else if (ch === "u") {
      out += i === 0 ? "یو" : "و";
    } else {
      const map: Record<string, string> = {
        b: "ب",
        d: "ڈ",
        f: "ف",
        h: "ہ",
        j: "ج",
        k: "ک",
        l: "ل",
        m: "م",
        n: "ن",
        p: "پ",
        q: "ک",
        r: "ر",
        s: "س",
        t: "ٹ",
        v: "و",
        w: "و",
        x: i === 0 ? "ز" : "کس",
        y: i === 0 ? "ی" : "ی",
        z: "ز",
      };
      out += map[ch] || ch;
    }
    i += 1;
  }

  return out;
}

function cleanDosageForUrdu(dosageText: string): string {
  return dosageText
    .replace(/\b(?:1\/2|half)\s*(?:tablets?|tabs?)\b/gi, "آدھی گولی")
    .replace(/\b1\s*(?:tablets?|tabs?)\b/gi, "ایک گولی")
    .replace(/\b2\s*(?:tablets?|tabs?)\b/gi, "دو گولیاں")
    .replace(/\b1\s*(?:capsules?|caps?)\b/gi, "ایک کیپسول")
    .replace(/\b2\s*(?:capsules?|caps?)\b/gi, "دو کیپسول")
    .replace(/\b(?:tablets?|tabs?)\b/gi, "گولی")
    .replace(/\b(?:capsules?|caps?)\b/gi, "کیپسول")
    .replace(/\b(\d+)\s*(?:tsp|teaspoons?)\b/gi, "$1 چمچ")
    .replace(/\b(\d+)\s*(?:puffs?)\b/gi, "$1 پف")
    .replace(/\b(\d+)\s*(?:drops?)\b/gi, "$1 قطرے");
}

function cleanTextForSpeech(text: string): string {
  const withUnits = text
    .replace(
      /(\d+(?:\.\d+)?)\s*(?:mg|milligrams?)\s*\/\s*(\d+(?:\.\d+)?)\s*(?:mg|milligrams?)/gi,
      "$1 بٹا $2 ایم جی"
    )
    .replace(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*(?:mg|milligrams?)/gi, "$1 بٹا $2 ایم جی")
    .replace(/(\d+(?:\.\d+)?)\s*(?:mg|milligrams?)/gi, "$1 ایم جی")
    .replace(/(\d+(?:\.\d+)?)\s*(?:mcg|micrograms?)/gi, "$1 ایم سی جی")
    .replace(/(\d+(?:\.\d+)?)\s*(?:ml|milliliters?)/gi, "$1 ایم ایل")
    .replace(/IU\/mL/gi, "یونٹ")
    .replace(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/g, "$1 بٹا $2")
    .replace(/\//g, "، ")
    .replace(/·/g, "، ");

  // Transliterate Latin medicine names/words to Urdu script so ur-PK-UzmaNeural
  // never skips or drops manually-added English medicine names.
  const withUrduBrands = withUnits.replace(/[A-Za-z]+/g, (word) =>
    transliterateLatinWordToUrdu(word)
  );

  return withUrduBrands.replace(/\s+/g, " ").trim();
}

export function buildSingleMedSpeechText(med: DecodedMedication): string {
  const meal = URDU_MEAL_SCRIPT[med.mealRelation] || "کھانے کے بعد";
  const dose = cleanDosageForUrdu(med.dosageText);
  const strength = med.strength && med.strength !== "Standard" ? ` ${med.strength}` : "";
  return `${med.brandName}${strength}، ${dose}، ${meal} لیں۔`;
}

export function buildLiveScheduleSpeechText(
  activeMeds: DecodedMedication[],
  slotTimes: Record<TimeAnchor, string>,
  takenToday: Record<string, boolean>
): string {
  if (activeMeds.length === 0) {
    return "ابھی کوئی دوائی شیڈول میں شامل نہیں ہے۔";
  }

  const anchors: TimeAnchor[] = [
    "fajr_breakfast",
    "zuhr_lunch",
    "maghrib_dinner",
    "isha_bedtime",
  ];

  const parts: string[] = [];
  for (const anchor of anchors) {
    const pending = activeMeds.filter(
      (m) => m.slots.includes(anchor) && !takenToday[`${m.id}-${anchor}`]
    );
    if (pending.length === 0) continue;

    const slotWord = URDU_SLOT_SCRIPT[anchor];
    const timeLabel = formatTimeForUrduSpeech(slotTimes[anchor] || "07:30");
    const medPhrases = pending.map((m) => {
      const meal = URDU_MEAL_SCRIPT[m.mealRelation] || "کھانے کے بعد";
      const dose = cleanDosageForUrdu(m.dosageText);
      const strength = m.strength && m.strength !== "Standard" ? ` ${m.strength}` : "";
      return `${m.brandName}${strength}، ${dose}، ${meal}`;
    });
    parts.push(`${slotWord} ${timeLabel}: ${medPhrases.join("۔ ")}۔`);
  }

  if (parts.length === 0) {
    return "آج کی تمام دوائیاں لی جا چکی ہیں۔";
  }

  return parts.join(" ");
}

function pickBestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith("ur")) ||
    voices.find((v) => v.lang.toLowerCase() === "en-pk") ||
    voices.find((v) => v.lang.toLowerCase() === "en-in") ||
    voices.find((v) => v.lang.toLowerCase().startsWith("hi")) ||
    voices.find((v) => v.lang.toLowerCase() === "en-gb") ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en"))
  );
}

function splitSpeechChunks(text: string): string[] {
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) return [];
  const rawSentences = cleaned.split(/(?<=[.!?۔\n])\s+/).filter(Boolean);
  const chunks: string[] = [];
  for (const s of rawSentences) {
    if (s.length <= 130) {
      chunks.push(s);
    } else {
      const sub = s.split(/[،,]\s*/).filter(Boolean);
      for (const piece of sub) chunks.push(piece);
    }
  }
  return chunks.length > 0 ? chunks : [cleaned];
}

function cleanupAudioOnly(): void {
  if (activeFetchController) {
    activeFetchController.abort();
    activeFetchController = null;
  }
  if (activeAudioEl) {
    activeAudioEl.onended = null;
    activeAudioEl.onerror = null;
    activeAudioEl.pause();
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
}

export function speakUrduOrEnglish(
  text: string,
  callbacks?: { onDone?: () => void }
): { supported: boolean } {
  if (typeof window === "undefined") {
    return { supported: false };
  }

  const sessionId = ++activeSpeechSession;
  cleanupAudioOnly();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) {
    callbacks?.onDone?.();
    return { supported: true };
  }

  const fallbackBrowserSpeech = () => {
    if (sessionId !== activeSpeechSession) return;
    if (!("speechSynthesis" in window)) {
      callbacks?.onDone?.();
      return;
    }
    const chunks = splitSpeechChunks(cleaned);
    const startQueue = () => {
      if (sessionId !== activeSpeechSession) return;
      const voice = pickBestVoice(window.speechSynthesis.getVoices());
      let index = 0;

      const speakNext = () => {
        if (sessionId !== activeSpeechSession) return;
        if (index >= chunks.length) {
          callbacks?.onDone?.();
          return;
        }
        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        index += 1;
        if (voice) utterance.voice = voice;
        utterance.rate = 1.02;
        utterance.pitch = 1.06;
        utterance.onend = () => speakNext();
        utterance.onerror = () => {
          if (sessionId === activeSpeechSession) callbacks?.onDone?.();
        };
        window.speechSynthesis.speak(utterance);
      };

      speakNext();
    };

    if (window.speechSynthesis.getVoices().length > 0) {
      startQueue();
    } else {
      let started = false;
      const onVoices = () => {
        if (started) return;
        started = true;
        window.speechSynthesis.removeEventListener?.("voiceschanged", onVoices);
        startQueue();
      };
      window.speechSynthesis.addEventListener?.("voiceschanged", onVoices);
      window.setTimeout(onVoices, 150);
    }
  };

  // Primary: Native Urdu TTS via /api/tts (audio/mpeg)
  const controller = new AbortController();
  activeFetchController = controller;

  fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: cleaned, lang: "ur" }),
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
      const blob = await res.blob();
      if (sessionId !== activeSpeechSession) return;

      const url = URL.createObjectURL(blob);
      activeAudioUrl = url;
      const audio = new Audio(url);
      audio.preload = "auto";
      activeAudioEl = audio;
      audio.onended = () => {
        if (sessionId === activeSpeechSession) {
          cleanupAudioOnly();
          callbacks?.onDone?.();
        }
      };
      audio.onerror = () => {
        if (sessionId === activeSpeechSession) {
          cleanupAudioOnly();
          fallbackBrowserSpeech();
        }
      };
      await audio.play();
    })
    .catch((err) => {
      if (controller.signal.aborted || sessionId !== activeSpeechSession) return;
      console.warn("Primary /api/tts failed, falling back to browser speech:", err);
      fallbackBrowserSpeech();
    });

  return { supported: true };
}

export function stopSpeech(): void {
  activeSpeechSession += 1;
  cleanupAudioOnly();
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
