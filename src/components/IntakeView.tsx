"use client";

import React, { useRef, useState } from "react";
import { Check, Copy, LoaderCircle, Mic, Square } from "lucide-react";
import { useSehat } from "@/context/SehatContext";
import { Button, Notice, PageTitle, Segmented, Tag, cx } from "@/components/ui/kit";

const SAMPLE_PROMPTS = [
  {
    label: "Fever and sore throat",
    text: "3 din se bukhar hai aur gala kharab hai, khansi bhi aa rahi hai. Sugar aur BP ki dawai chal rahi hai.",
  },
  {
    label: "Chest pain and breathlessness",
    text: "Subah se seene mein dard aur saans phool raha hai, chakkar bhi aa rahe hain.",
  },
];

export function IntakeView({ onToast }: { onToast: (msg: string) => void }) {
  const {
    patientName,
    ageGender,
    activeMeds,
    latestBrief,
    saveDoctorBrief,
  } = useSehat();

  const [rawInput, setRawInput] = useState("");
  const [speechLang, setSpeechLang] = useState<"ur-PK" | "en-US">("ur-PK");
  const [isListening, setIsListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const recognitionRef = useRef<unknown>(null);

  const toggleVoice = () => {
    if (isListening) {
      const rec = recognitionRef.current as { stop?: () => void } | null;
      rec?.stop?.();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError("Voice input isn't supported in this browser. Please type your symptoms instead.");
      return;
    }

    setError("");
    const recognition = new SpeechRec();
    recognition.lang = speechLang;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      setRawInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawInput.trim()) return;
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawInput: rawInput.trim().slice(0, 2000),
          patientName,
          ageGender,
          activeMedNames: activeMeds.map((m) => `${m.brandName} ${m.strength}`),
        }),
      });
      const text = await res.text();
      let data: { brief?: Parameters<typeof saveDoctorBrief>[0]; error?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error("Server returned an unexpected response. Please try again.");
      }
      if (!res.ok || !data.brief) {
        throw new Error(data.error || "Failed to generate brief");
      }
      saveDoctorBrief(data.brief);
      onToast("Doctor brief is ready");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const copyBrief = async () => {
    if (!latestBrief) return;
    const lines = [
      `SEHATSCRIBE DOCTOR BRIEF`,
      `Patient: ${latestBrief.patientName} (${latestBrief.ageGender})`,
      `Chief complaint: ${latestBrief.chiefComplaint} (${latestBrief.duration})`,
      `Symptoms: ${latestBrief.symptoms.join(", ")}`,
      `Current medicines: ${latestBrief.currentMedications.join(", ") || "None"}`,
      `Allergies: ${latestBrief.allergies}`,
    ];
    if (latestBrief.redFlags.length > 0) {
      lines.push(`Red flags: ${latestBrief.redFlags.join(", ")}`);
    }
    lines.push(`Summary: ${latestBrief.doctorSummary}`);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      onToast("Doctor brief copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast("Couldn't copy. Please select the text instead.");
    }
  };

  const briefRows: { label: string; value: React.ReactNode }[] = latestBrief
    ? [
        { label: "Chief complaint", value: latestBrief.chiefComplaint },
        { label: "For how long", value: latestBrief.duration },
        ...(latestBrief.symptoms.length > 0 &&
        latestBrief.symptoms.join(", ").toLowerCase() !==
          latestBrief.chiefComplaint.trim().toLowerCase()
          ? [{ label: "Symptoms", value: latestBrief.symptoms.join(", ") }]
          : []),
        {
          label: "Current medicines",
          value: latestBrief.currentMedications.join(", ") || "None reported",
        },
        { label: "Allergies", value: latestBrief.allergies || "None reported" },
      ]
    : [];

  return (
    <div>
      <PageTitle
        title="Describe your symptoms"
        subtitle="Speak or type in Urdu, Roman Urdu or English. We'll prepare a one-page summary for your doctor."
      />

      <form onSubmit={handleSubmit}>
        <div className="rounded-2xl bg-surface ring-1 ring-line transition-shadow focus-within:ring-2 focus-within:ring-brand">
          <label htmlFor="symptoms-input" className="sr-only">
            Your symptoms
          </label>
          <textarea
            id="symptoms-input"
            rows={5}
            maxLength={2000}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="For example: 3 din se bukhar hai aur gala kharab hai..."
            className="block w-full resize-none rounded-t-2xl bg-transparent px-4 pb-2 pt-4 text-[17px] leading-relaxed text-ink placeholder:text-ink-faint focus:outline-none"
          />
          <div className="flex items-center justify-between gap-3 px-3 pb-3">
            <div className="flex min-w-0 items-center gap-3">
              <Segmented
                label="Voice language"
                value={speechLang}
                onChange={setSpeechLang}
                options={[
                  { value: "ur-PK", label: "Urdu" },
                  { value: "en-US", label: "English" },
                ]}
              />
            </div>
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={isListening ? "Stop listening" : "Speak your symptoms"}
              aria-pressed={isListening}
              className={cx(
                "grid size-12 shrink-0 place-items-center rounded-full transition-colors",
                isListening
                  ? "animate-listening bg-alert text-white"
                  : "bg-brand-tint text-brand-ink hover:brightness-95"
              )}
            >
              {isListening ? <Square className="size-4 fill-current" /> : <Mic className="size-5" />}
            </button>
          </div>
        </div>

        <p className="mt-2 min-h-[20px] text-[14px] text-ink-soft" aria-live="polite">
          {isListening ? "Listening. Tap the square when you're done." : ""}
        </p>

        {error && (
          <Notice role="alert" className="mb-4" title="Something went wrong">
            {error}
          </Notice>
        )}

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={loading || !rawInput.trim()}
        >
          {loading ? (
            <>
              <LoaderCircle className="size-5 animate-spin" />
              Preparing your brief
            </>
          ) : (
            "Create doctor brief"
          )}
        </Button>

        <div className="mt-6">
          <p className="mb-2 text-[14px] font-medium text-ink-soft">Try an example</p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PROMPTS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setRawInput(s.text)}
                className="h-10 rounded-full bg-sunken px-4 text-[15px] font-medium text-ink transition-colors hover:brightness-95 dark:hover:brightness-125"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </form>

      {latestBrief && (
        <article
          className="mt-10 rounded-2xl bg-surface ring-1 ring-line"
          aria-labelledby="brief-heading"
        >
          <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-5">
            <div className="min-w-0">
              <h2
                id="brief-heading"
                className="font-display text-[24px] font-semibold leading-tight tracking-[-0.025em]"
              >
                Doctor brief
              </h2>
              <p className="mt-1 text-[15px] text-ink-soft">
                {latestBrief.patientName}, {latestBrief.ageGender}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void copyBrief()}>
              {copied ? (
                <>
                  <Check className="size-4 text-brand-ink" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="size-4" />
                  Copy
                </>
              )}
            </Button>
          </div>

          <div className="px-5 pb-4">
            <Tag tone={latestBrief.mode === "live" ? "brand" : "neutral"}>
              {latestBrief.mode === "live"
                ? "AI draft. Please verify."
                : "Sample, not from your input"}
            </Tag>
          </div>

          {latestBrief.hasUrgentRedFlag && (
            <div className="px-5 pb-4">
              <Notice role="alert" title="Possible emergency">
                Go to the emergency room or call for help now instead of waiting in the
                queue.
                {latestBrief.redFlags.length > 0 && (
                  <span className="mt-1 block font-semibold">
                    {latestBrief.redFlags.join(", ")}
                  </span>
                )}
              </Notice>
            </div>
          )}

          <dl className="border-t border-line">
            {briefRows.map((row) => (
              <div key={row.label} className="border-b border-line px-5 py-4">
                <dt className="text-[14px] text-ink-soft">{row.label}</dt>
                <dd className="mt-0.5 text-[17px] font-medium leading-snug">{row.value}</dd>
              </div>
            ))}
            <div className="px-5 py-4">
              <dt className="text-[14px] text-ink-soft">Summary for the doctor</dt>
              <dd className="mt-1 text-[17px] leading-relaxed">{latestBrief.doctorSummary}</dd>
            </div>
          </dl>

          {latestBrief.followUpQuestions.length > 0 && (
            <div className="rounded-b-2xl bg-sunken px-5 py-5">
              <h3 className="text-[17px] font-semibold">Questions the doctor may ask</h3>
              <ul className="mt-3 space-y-2.5">
                {latestBrief.followUpQuestions.map((q, i) => (
                  <li key={i} className="flex gap-3 text-[16px] leading-snug">
                    <span
                      aria-hidden="true"
                      className="mt-[9px] size-1.5 shrink-0 rounded-full bg-brand"
                    />
                    <span>{q}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      )}
    </div>
  );
}
