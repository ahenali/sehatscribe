"use client";

import React, { useRef, useState } from "react";
import {
  AlertOctagon,
  ArrowUpRight,
  Check,
  Copy,
  FileText,
  Loader2,
  Mic,
  MicOff,
} from "lucide-react";
import { useSehat } from "@/context/SehatContext";

const SAMPLE_PROMPTS = [
  {
    label: "Bukhar & Gala Kharab",
    text: "3 din se bukhar hai aur gala kharab hai, khansi bhi aa rahi hai. Sugar aur BP ki dawai chal rahi hai.",
  },
  {
    label: "Chest Pain (Red Flag)",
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
      setError("Voice input is not supported in this browser. Please type below.");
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
      onToast("1-page Doctor Brief ready");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const copyBrief = () => {
    if (!latestBrief) return;
    const text = [
      `SEHATSCRIBE 1-PAGE INTAKE BRIEF`,
      `Patient: ${latestBrief.patientName} (${latestBrief.ageGender})`,
      `Chief Complaint: ${latestBrief.chiefComplaint} (${latestBrief.duration})`,
      `Symptoms: ${latestBrief.symptoms.join(", ")}`,
      `Active Meds: ${latestBrief.currentMedications.join(", ") || "None"}`,
      `Allergies: ${latestBrief.allergies}`,
      `Summary: ${latestBrief.doctorSummary}`,
    ].join("\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    onToast("Doctor Brief copied");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4 pb-4 animate-fade-in">
      <div className="bg-white dark:bg-[#1B2A25] rounded-[20px] border border-black/[0.05] dark:border-white/[0.11] shadow-[0_1px_3px_rgba(18,49,43,0.05)] p-4 space-y-3.5 transition-colors duration-300">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[16px] font-bold tracking-[-0.02em] text-[#12312B] dark:text-[#F3F8F5]">
              Clinic Pre-Screening
            </h1>
            <p className="text-[12.5px] text-[#52736D] dark:text-[#B6C7C1] mt-0.5">
              Speak or type symptoms in Urdu or English
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setSpeechLang((prev) => (prev === "ur-PK" ? "en-US" : "ur-PK"))
            }
            aria-label="Toggle voice recognition language"
            className="h-11 px-3 rounded-xl bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] text-[11.5px] font-mono font-semibold text-[#12312B] dark:text-[#8DE0CF] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {speechLang === "ur-PK" ? "UR-PK" : "EN-US"}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <textarea
            rows={3}
            maxLength={2000}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="Apni takleef Urdu, Roman Urdu, ya English mein likhein..."
            className="w-full p-3.5 rounded-2xl border border-black/[0.08] dark:border-white/[0.12] text-[13.5px] bg-[#F5F8F7] dark:bg-[#263832] text-[#12312B] dark:text-[#F3F8F5] placeholder:text-[#7D9B95] dark:placeholder:text-[#95ABA3] focus:bg-white dark:focus:bg-[#30483F] focus:outline-none focus:border-[#0B7A6F] resize-none transition-colors"
          />

          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_PROMPTS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setRawInput(s.text)}
                className="text-[11.5px] font-medium px-3 py-1.5 rounded-full bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] text-[#12312B] dark:text-[#E2ECE8] transition-colors cursor-pointer"
              >
                {s.label}
              </button>
            ))}
          </div>

          {error && (
            <p className="text-[12px] text-[#B91C1C] dark:text-[#FFB6B6] font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={toggleVoice}
              className={`h-11 px-4 rounded-xl flex items-center gap-2 text-[13px] font-semibold transition-all active:scale-[0.98] cursor-pointer shrink-0 ${
                isListening
                  ? "bg-[#FEF2F2] dark:bg-[#492024] text-[#B91C1C] dark:text-[#FFB6B6] ring-2 ring-[#FECACA] dark:ring-[#A34850]"
                  : "bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] text-[#12312B] dark:text-[#F3F8F5]"
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-4 h-4 animate-pulse" />
                  <span>Listening...</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 text-[#0B7A6F] dark:text-[#8DE0CF]" />
                  <span>Speak</span>
                </>
              )}
            </button>

            <button
              type="submit"
              disabled={loading || !rawInput.trim()}
              className="flex-1 min-w-0 h-11 rounded-xl bg-[#0B7A6F] hover:bg-[#09655C] disabled:opacity-45 text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span className="truncate">Structuring...</span>
                </>
              ) : (
                <>
                  <span className="truncate">Generate Doctor Brief</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* 1-Page Doctor Brief */}
      {latestBrief && (
        <div className="bg-white dark:bg-[#1B2A25] rounded-[20px] border border-black/[0.05] dark:border-white/[0.11] shadow-[0_1px_3px_rgba(18,49,43,0.05)] p-4 space-y-3.5 animate-slide-up transition-colors duration-300">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFF4F2] dark:border-white/[0.10]">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-[#0B7A6F] dark:text-[#8DE0CF] shrink-0" />
              <div className="min-w-0">
                <h2 className="text-[14.5px] font-bold text-[#12312B] dark:text-[#F3F8F5] truncate">
                  1-Page Doctor Brief
                </h2>
                <p className="text-[10.5px] text-[#52736D] dark:text-[#B6C7C1]">
                  {latestBrief.mode === "live"
                    ? "AI draft · verify before use"
                    : "Demo output · not from this intake"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={copyBrief}
              className="flex items-center gap-1.5 text-[12px] font-semibold h-9 px-3 rounded-lg bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] text-[#12312B] dark:text-[#F3F8F5] cursor-pointer transition-colors shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0B7A6F] dark:text-[#8DE0CF]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          {latestBrief.hasUrgentRedFlag && (
            <div className="bg-[#FEF2F2] dark:bg-[#3A1D20] border border-[#FECACA] dark:border-[#A34850]/65 rounded-2xl p-3 flex items-start gap-2.5">
              <AlertOctagon className="w-4 h-4 text-[#B91C1C] dark:text-[#FFB6B6] shrink-0 mt-0.5" />
              <div>
                <p className="text-[12.5px] font-bold text-[#991B1B] dark:text-[#FFD6D6]">
                  Urgent Red Flag Reported
                </p>
                <p className="text-[12px] text-[#7F1D1D] dark:text-[#FFB6B6]/90">
                  Seek immediate emergency care rather than waiting in queue.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
            <div className="bg-[#F5F8F7] dark:bg-[#263832] rounded-xl p-3">
              <span className="text-[11px] text-[#52736D] dark:text-[#B6C7C1] block">
                Chief Complaint
              </span>
              <span className="font-semibold text-[#12312B] dark:text-[#F3F8F5]">
                {latestBrief.chiefComplaint}
              </span>
            </div>
            <div className="bg-[#F5F8F7] dark:bg-[#263832] rounded-xl p-3">
              <span className="text-[11px] text-[#52736D] dark:text-[#B6C7C1] block">
                Duration
              </span>
              <span className="font-semibold text-[#12312B] dark:text-[#F3F8F5]">
                {latestBrief.duration}
              </span>
            </div>
          </div>

          <p className="text-[13.5px] text-[#1E3B35] dark:text-[#E2ECE8] leading-relaxed">
            {latestBrief.doctorSummary}
          </p>

          {latestBrief.followUpQuestions.length > 0 && (
            <div className="bg-[#F5F8F7] dark:bg-[#263832] rounded-2xl p-3 space-y-1.5">
              <p className="text-[11.5px] font-semibold text-[#52736D] dark:text-[#B6C7C1]">
                Suggested Doctor Checks
              </p>
              <ul className="space-y-1">
                {latestBrief.followUpQuestions.map((q, i) => (
                  <li
                    key={i}
                    className="text-[12.5px] text-[#284B44] dark:text-[#D7E7E1] flex gap-2"
                  >
                    <span className="text-[#0B7A6F] dark:text-[#8DE0CF] font-bold">
                      ·
                    </span>
                    <span>{q}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
