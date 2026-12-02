"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Pill,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { slotsToFrequencyCode, useSehat } from "@/context/SehatContext";
import { PK_FORMULARY, matchFormularyBrand } from "@/data/pk-formulary";
import { TIME_ANCHOR_META, formatMealRelation } from "@/lib/exports";
import { DecodedMedication, MealRelation, TimeAnchor } from "@/types/sehat";
import { BottomSheet } from "@/components/ui/BottomSheet";

const SLOT_OPTIONS: { key: TimeAnchor; short: string; time: string }[] = [
  { key: "fajr_breakfast", short: "Subah", time: "7:30 AM" },
  { key: "zuhr_lunch", short: "Dopahar", time: "1:30 PM" },
  { key: "maghrib_dinner", short: "Shaam", time: "7:30 PM" },
  { key: "isha_bedtime", short: "Raat", time: "10:30 PM" },
];

const MEAL_OPTIONS: { key: MealRelation; label: string }[] = [
  { key: "before_meal", label: "Before meal" },
  { key: "after_meal", label: "After meal" },
  { key: "with_meal", label: "With meal" },
  { key: "anytime", label: "Anytime" },
];

export function MedsView({ onToast }: { onToast: (msg: string) => void }) {
  const {
    activeMeds,
    addManualMedication,
    updateMedicationSchedule,
    removeMedication,
    confirmMedication,
  } = useSehat();
  const [query, setQuery] = useState("");

  // Modal state for both Add Medicine and Edit Schedule
  const [sheetMode, setSheetMode] = useState<"closed" | "add" | "edit">("closed");
  const [editingMed, setEditingMed] = useState<DecodedMedication | null>(null);

  // Form fields
  const [brandName, setBrandName] = useState("");
  const [strength, setStrength] = useState("");
  const [dosageText, setDosageText] = useState("1 tablet");
  const [slots, setSlots] = useState<TimeAnchor[]>(["fajr_breakfast"]);
  const [mealRelation, setMealRelation] = useState<MealRelation>("after_meal");
  const [durationDays, setDurationDays] = useState(7);
  const [isOngoing, setIsOngoing] = useState(false);

  const filtered = activeMeds.filter(
    (m) =>
      m.brandName.toLowerCase().includes(query.toLowerCase()) ||
      m.genericName.toLowerCase().includes(query.toLowerCase())
  );

  const openAddSheet = () => {
    setEditingMed(null);
    setBrandName("");
    setStrength("500mg");
    setDosageText("1 tablet");
    setSlots(["fajr_breakfast"]);
    setMealRelation("after_meal");
    setDurationDays(7);
    setIsOngoing(false);
    setSheetMode("add");
  };

  const openEditSheet = (med: DecodedMedication) => {
    setEditingMed(med);
    setBrandName(med.brandName);
    setStrength(med.strength);
    setDosageText(med.dosageText);
    setSlots(med.slots.length > 0 ? med.slots : ["fajr_breakfast"]);
    setMealRelation(med.mealRelation);
    setDurationDays(med.durationDays || 7);
    setIsOngoing(Boolean(med.isOngoing));
    setSheetMode("edit");
  };

  const toggleSlot = (slot: TimeAnchor) => {
    setSlots((prev) => {
      if (prev.includes(slot)) {
        return prev.length > 1 ? prev.filter((s) => s !== slot) : prev;
      }
      return [...prev, slot];
    });
  };

  const quickFillSuggestions =
    sheetMode === "add" && brandName.trim().length >= 2
      ? PK_FORMULARY.filter((f) =>
          f.brand.toLowerCase().includes(brandName.trim().toLowerCase())
        ).slice(0, 4)
      : [];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (sheetMode === "edit" && editingMed) {
      updateMedicationSchedule(editingMed.id, {
        slots,
        mealRelation,
        dosageText: dosageText.trim() || "1 tablet",
        durationDays: isOngoing ? 30 : Math.max(1, Number(durationDays) || 7),
        isOngoing,
      });
      setSheetMode("closed");
      onToast(`Updated ${editingMed.brandName} schedule`);
      return;
    }

    const trimmedName = brandName.trim();
    if (!trimmedName) return;

    const match = matchFormularyBrand(trimmedName);
    const orderedSlots = SLOT_OPTIONS.map((o) => o.key).filter((k) =>
      slots.includes(k)
    );
    const mealUr = formatMealRelation(mealRelation).ur;
    const slotText = orderedSlots
      .map((s) => TIME_ANCHOR_META[s].urduLabel.split(" · ")[0])
      .join(" aur ");

    const newMed: DecodedMedication = {
      id: `manual-${Date.now()}`,
      brandName: match?.brand || trimmedName,
      genericName: match?.generic || "Manually added medicine",
      ingredients: match?.ingredients || [trimmedName.toLowerCase()],
      strength: strength.trim() || match?.commonStrengths[0] || "Standard",
      dosageText: dosageText.trim() || "1 tablet",
      frequencyCode: slotsToFrequencyCode(orderedSlots),
      slots: orderedSlots,
      mealRelation,
      durationDays: isOngoing ? 30 : Math.max(1, Number(durationDays) || 7),
      confidence: "high",
      userConfirmed: true,
      targetGroup: match?.targetGroup,
      variantLabel: match?.variantLabel,
      urduInstruction:
        match?.urduNote ||
        `${slotText} ${mealUr.toLowerCase()} ${dosageText.trim() || "1 tablet"}.`,
      isOngoing,
      addedAt: new Date().toISOString(),
    };

    addManualMedication(newMed);
    setSheetMode("closed");
    onToast(`Added ${newMed.brandName} to schedule`);
  };

  return (
    <div className="space-y-4 pb-4 animate-fade-in">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="min-w-0">
          <h1 className="text-[17px] font-bold tracking-[-0.02em] text-[#12312B] dark:text-[#F3F8F5]">
            Active Medications
          </h1>
          <p className="text-[12.5px] text-[#52736D] dark:text-[#B6C7C1]">
            {activeMeds.length} tracked for cross-prescription safety
          </p>
        </div>

        <button
          type="button"
          onClick={openAddSheet}
          className="h-10 px-3.5 rounded-xl bg-[#0B7A6F] hover:bg-[#09655C] text-white text-[12.5px] font-semibold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Med</span>
        </button>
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
          filtered.map((med) => {
            const slotLabels = SLOT_OPTIONS.filter((o) =>
              med.slots.includes(o.key)
            )
              .map((o) => o.short)
              .join(" · ");

            return (
              <div key={med.id} className="p-4 space-y-2.5">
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

                {/* Schedule summary + Edit & Confirm controls */}
                <div className="flex items-center justify-between gap-2 text-[11.5px] pl-12 flex-wrap">
                  <button
                    type="button"
                    onClick={() => openEditSheet(med)}
                    aria-label={`Edit schedule for ${med.brandName}`}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-lg bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] text-[#12312B] dark:text-[#E2ECE8] font-medium transition-colors cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#0B7A6F] dark:text-[#8DE0CF] shrink-0" />
                    <span>{slotLabels || med.frequencyCode}</span>
                    <span className="text-[#0B7A6F] dark:text-[#8DE0CF] font-semibold">
                      · Edit
                    </span>
                  </button>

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
            );
          })
        )}
      </div>

      {/* Add Medicine / Edit Schedule BottomSheet */}
      <BottomSheet
        open={sheetMode !== "closed"}
        onClose={() => setSheetMode("closed")}
        title={
          sheetMode === "add"
            ? "Add Medicine"
            : editingMed
            ? `Schedule · ${editingMed.brandName}`
            : "Edit Schedule"
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {sheetMode === "add" && (
            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="med-brand-input"
                  className="text-[11.5px] font-semibold text-[#52736D] dark:text-[#B6C7C1] block mb-1"
                >
                  Medicine Name
                </label>
                <input
                  id="med-brand-input"
                  type="text"
                  required
                  maxLength={80}
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="e.g. Panadol, Centrum Men, Risek..."
                  className="w-full h-11 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-[#F5F8F7] dark:bg-[#263832] text-[13.5px] text-[#12312B] dark:text-[#F3F8F5] focus:bg-white dark:focus:bg-[#30483F] focus:outline-none focus:border-[#0B7A6F]"
                />
              </div>

              {quickFillSuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {quickFillSuggestions.map((f) => (
                    <button
                      key={f.brand}
                      type="button"
                      onClick={() => {
                        setBrandName(f.brand);
                        setStrength(f.commonStrengths[0] || "Standard");
                        setMealRelation(f.defaultMealRelation);
                      }}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#E6F6F3] dark:bg-[#0B7F73]/30 text-[#0B7A6F] dark:text-[#8DE0CF] cursor-pointer"
                    >
                      {f.brand}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="med-strength-input"
                    className="text-[11.5px] font-semibold text-[#52736D] dark:text-[#B6C7C1] block mb-1"
                  >
                    Strength
                  </label>
                  <input
                    id="med-strength-input"
                    type="text"
                    maxLength={32}
                    value={strength}
                    onChange={(e) => setStrength(e.target.value)}
                    placeholder="500mg"
                    className="w-full h-11 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-[#F5F8F7] dark:bg-[#263832] text-[13.5px] text-[#12312B] dark:text-[#F3F8F5] focus:bg-white dark:focus:bg-[#30483F] focus:outline-none focus:border-[#0B7A6F]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="med-dosage-input"
                    className="text-[11.5px] font-semibold text-[#52736D] dark:text-[#B6C7C1] block mb-1"
                  >
                    Dose Amount
                  </label>
                  <input
                    id="med-dosage-input"
                    type="text"
                    maxLength={40}
                    value={dosageText}
                    onChange={(e) => setDosageText(e.target.value)}
                    placeholder="1 tablet"
                    className="w-full h-11 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-[#F5F8F7] dark:bg-[#263832] text-[13.5px] text-[#12312B] dark:text-[#F3F8F5] focus:bg-white dark:focus:bg-[#30483F] focus:outline-none focus:border-[#0B7A6F]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Daily Time Slots */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#52736D] dark:text-[#B6C7C1]">
                Daily Time Slots
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#0B7A6F] dark:text-[#8DE0CF]">
                {slotsToFrequencyCode(slots)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {SLOT_OPTIONS.map((opt) => {
                const active = slots.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleSlot(opt.key)}
                    aria-pressed={active}
                    className={`h-11 px-3 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                      active
                        ? "bg-[#E6F6F3] dark:bg-[#0B7F73]/30 border-[#0B7A6F] dark:border-[#8DE0CF] text-[#0B7A6F] dark:text-[#8DE0CF]"
                        : "bg-[#F5F8F7] dark:bg-[#263832] border-transparent text-[#12312B] dark:text-[#E2ECE8]"
                    }`}
                  >
                    <span className="text-[12.5px] font-semibold">{opt.short}</span>
                    <span className="font-mono text-[10.5px] opacity-80">{opt.time}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Meal Relation */}
          <div className="space-y-2">
            <span className="text-[12px] font-semibold text-[#52736D] dark:text-[#B6C7C1] block">
              Meal Timing
            </span>
            <div className="grid grid-cols-2 gap-2">
              {MEAL_OPTIONS.map((opt) => {
                const active = mealRelation === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setMealRelation(opt.key)}
                    aria-pressed={active}
                    className={`h-10 px-3 rounded-xl text-[12px] font-semibold transition-all cursor-pointer ${
                      active
                        ? "bg-[#12312B] dark:bg-[#8DE0CF] text-white dark:text-[#0B1513]"
                        : "bg-[#F0F5F3] dark:bg-[#263832] text-[#12312B] dark:text-[#E2ECE8]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Duration / Ongoing Toggle */}
          <div className="flex items-center justify-between gap-3 bg-[#F5F8F7] dark:bg-[#263832] rounded-xl p-3">
            <label className="flex items-center gap-2 text-[12.5px] font-semibold text-[#12312B] dark:text-[#F3F8F5] cursor-pointer">
              <input
                type="checkbox"
                checked={isOngoing}
                onChange={(e) => setIsOngoing(e.target.checked)}
                className="w-4 h-4 accent-[#0B7A6F]"
              />
              <span>Ongoing daily medicine</span>
            </label>

            {!isOngoing && (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value) || 1)}
                  aria-label="Duration in days"
                  className="w-16 h-9 px-2 rounded-lg border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#1B2A25] text-center font-mono text-[12.5px] text-[#12312B] dark:text-[#F3F8F5]"
                />
                <span className="text-[12px] text-[#52736D] dark:text-[#B6C7C1]">
                  days
                </span>
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-[#0B7A6F] hover:bg-[#09655C] text-white text-[13.5px] font-semibold transition-all active:scale-[0.98] cursor-pointer"
          >
            {sheetMode === "add" ? "Add to Schedule" : "Save Schedule"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
