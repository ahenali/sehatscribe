"use client";

import React, { useState } from "react";
import { ChevronRight, Plus, Search, Trash2 } from "lucide-react";
import { slotsToFrequencyCode, useSehat } from "@/context/SehatContext";
import { PK_FORMULARY, matchFormularyBrand } from "@/data/pk-formulary";
import { TIME_ANCHOR_META, formatMealRelation } from "@/lib/exports";
import { DecodedMedication, MealRelation, TimeAnchor } from "@/types/sehat";
import { BottomSheet } from "@/components/ui/BottomSheet";
import {
  Button,
  ConfidenceStatus,
  Field,
  PageTitle,
  Tag,
  cx,
  inputClass,
  lcFirst,
} from "@/components/ui/kit";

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

const SEARCH_THRESHOLD = 6;

export function MedsView({ onToast }: { onToast: (msg: string) => void }) {
  const {
    activeMeds,
    addManualMedication,
    updateMedicationSchedule,
    removeMedication,
    confirmMedication,
  } = useSehat();
  const [query, setQuery] = useState("");

  const [sheetMode, setSheetMode] = useState<"closed" | "add" | "edit">("closed");
  const [editingMed, setEditingMed] = useState<DecodedMedication | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const [brandName, setBrandName] = useState("");
  const [strength, setStrength] = useState("");
  const [dosageText, setDosageText] = useState("1 tablet");
  const [slots, setSlots] = useState<TimeAnchor[]>(["fajr_breakfast"]);
  const [mealRelation, setMealRelation] = useState<MealRelation>("after_meal");
  const [durationDays, setDurationDays] = useState(7);
  const [isOngoing, setIsOngoing] = useState(false);

  const showSearch = activeMeds.length >= SEARCH_THRESHOLD;
  const q = query.trim().toLowerCase();
  const filtered =
    showSearch && q
      ? activeMeds.filter(
          (m) =>
            m.brandName.toLowerCase().includes(q) ||
            m.genericName.toLowerCase().includes(q)
        )
      : activeMeds;

  const needsConfirmation = activeMeds.filter((m) => m.confidence !== "high").length;

  const openAddSheet = () => {
    setEditingMed(null);
    setConfirmingRemove(false);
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
    setConfirmingRemove(false);
    setBrandName(med.brandName);
    setStrength(med.strength);
    setDosageText(med.dosageText);
    setSlots(med.slots.length > 0 ? med.slots : ["fajr_breakfast"]);
    setMealRelation(med.mealRelation);
    setDurationDays(med.durationDays || 7);
    setIsOngoing(Boolean(med.isOngoing));
    setSheetMode("edit");
  };

  const closeSheet = () => setSheetMode("closed");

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
      onToast(`${editingMed.brandName} schedule updated`);
      return;
    }

    const trimmedName = brandName.trim();
    if (!trimmedName) return;

    const match = matchFormularyBrand(trimmedName);
    const orderedSlots = SLOT_OPTIONS.map((o) => o.key).filter((k) => slots.includes(k));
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
    onToast(`${newMed.brandName} added to your schedule`);
  };

  const handleRemove = () => {
    if (!editingMed) return;
    if (!confirmingRemove) {
      setConfirmingRemove(true);
      return;
    }
    removeMedication(editingMed.id);
    setSheetMode("closed");
    onToast(`${editingMed.brandName} removed`);
  };

  return (
    <div>
      <PageTitle
        title="Medicines"
        subtitle={
          activeMeds.length === 0
            ? "Nothing here yet."
            : needsConfirmation > 0
            ? `${activeMeds.length} active, ${needsConfirmation} to confirm.`
            : `${activeMeds.length} active. We check new prescriptions against these.`
        }
        action={
          <Button size="sm" onClick={openAddSheet}>
            <Plus className="size-[18px]" />
            Add
          </Button>
        }
      />

      {showSearch && (
        <div className="relative mb-4">
          <Search
            className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-faint"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by brand or generic name"
            aria-label="Search medicines"
            className={cx(inputClass, "pl-12")}
          />
        </div>
      )}

      {activeMeds.length === 0 ? (
        <section className="rounded-2xl bg-surface px-6 py-10 text-center ring-1 ring-line">
          <p className="mx-auto max-w-[28ch] text-[16px] text-ink-soft">
            Add the medicines you take so new prescriptions can be checked against them.
          </p>
          <Button className="mt-5" onClick={openAddSheet}>
            <Plus className="size-[18px]" />
            Add a medicine
          </Button>
        </section>
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-[16px] text-ink-soft">
          No medicines match &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
          {filtered.map((med) => {
            const slotLabels = SLOT_OPTIONS.filter((o) => med.slots.includes(o.key))
              .map((o) => o.short)
              .join(", ");
            const meal = formatMealRelation(med.mealRelation);
            const needsCheck = med.confidence !== "high";

            return (
              <li key={med.id}>
                <button
                  type="button"
                  onClick={() => openEditSheet(med)}
                  aria-label={`Edit ${med.brandName}`}
                  className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-sunken"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-[17px] font-semibold leading-snug">
                        {med.brandName}
                      </span>
                      <span className="text-[15px] text-ink-soft tabular-nums">
                        {med.strength}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[15px] text-ink-soft">{med.genericName}</p>
                    <p className="mt-2 text-[15px]">
                      {slotLabels || med.frequencyCode}, {lcFirst(meal.en)}
                    </p>
                    {(med.variantLabel || med.isOngoing) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {med.variantLabel && <Tag>{med.variantLabel}</Tag>}
                        {med.isOngoing && <Tag>Ongoing</Tag>}
                      </div>
                    )}
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-ink-faint" aria-hidden="true" />
                </button>

                {needsCheck && (
                  <div className="px-4 pb-4">
                    <ConfidenceStatus
                      confidence={med.confidence}
                      userConfirmed={med.userConfirmed}
                      onConfirm={() => {
                        confirmMedication(med.id);
                        onToast(`${med.brandName} confirmed`);
                      }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <BottomSheet
        open={sheetMode !== "closed"}
        onClose={closeSheet}
        title={sheetMode === "add" ? "Add a medicine" : editingMed ? editingMed.brandName : "Edit"}
      >
        <form onSubmit={handleSave} className="space-y-6">
          {sheetMode === "edit" && editingMed && (
            <p className="-mt-3 text-[16px] text-ink-soft">
              {editingMed.genericName}, {editingMed.strength}
            </p>
          )}

          {sheetMode === "add" && (
            <div className="space-y-4">
              <Field label="Medicine name" htmlFor="med-brand-input">
                <input
                  id="med-brand-input"
                  type="text"
                  required
                  maxLength={80}
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="For example, Panadol or Risek"
                  autoComplete="off"
                  className={inputClass}
                />
              </Field>

              {quickFillSuggestions.length > 0 && (
                <div className="-mt-1 flex flex-wrap gap-2">
                  {quickFillSuggestions.map((f) => (
                    <button
                      key={f.brand}
                      type="button"
                      onClick={() => {
                        setBrandName(f.brand);
                        setStrength(f.commonStrengths[0] || "Standard");
                        setMealRelation(f.defaultMealRelation);
                      }}
                      className="h-10 rounded-full bg-brand-tint px-4 text-[15px] font-semibold text-brand-ink"
                    >
                      {f.brand}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <Field label="Strength" htmlFor="med-strength-input">
                  <input
                    id="med-strength-input"
                    type="text"
                    maxLength={32}
                    value={strength}
                    onChange={(e) => setStrength(e.target.value)}
                    placeholder="500mg"
                    className={inputClass}
                  />
                </Field>
                <Field label="Dose" htmlFor="med-dosage-input">
                  <input
                    id="med-dosage-input"
                    type="text"
                    maxLength={40}
                    value={dosageText}
                    onChange={(e) => setDosageText(e.target.value)}
                    placeholder="1 tablet"
                    className={inputClass}
                  />
                </Field>
              </div>
            </div>
          )}

          {sheetMode === "edit" && (
            <Field label="Dose" htmlFor="med-dosage-edit">
              <input
                id="med-dosage-edit"
                type="text"
                maxLength={40}
                value={dosageText}
                onChange={(e) => setDosageText(e.target.value)}
                className={inputClass}
              />
            </Field>
          )}

          <fieldset>
            <legend className="mb-2 flex w-full items-baseline justify-between">
              <span className="text-[14px] font-medium text-ink-soft">When to take it</span>
              <span className="text-[14px] font-medium text-brand-ink tabular-nums">
                {slotsToFrequencyCode(slots)}
              </span>
            </legend>
            <div className="grid grid-cols-2 gap-2.5">
              {SLOT_OPTIONS.map((opt) => {
                const active = slots.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleSlot(opt.key)}
                    aria-pressed={active}
                    className={cx(
                      "flex h-14 flex-col items-start justify-center rounded-[14px] px-4 text-left transition-colors",
                      active
                        ? "bg-brand-tint text-brand-ink ring-2 ring-brand"
                        : "bg-sunken text-ink"
                    )}
                  >
                    <span className="text-[16px] font-semibold leading-tight">{opt.short}</span>
                    <span className="text-[13px] leading-tight opacity-80 tabular-nums">
                      {opt.time}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-[14px] font-medium text-ink-soft">With food</legend>
            <div className="grid grid-cols-2 gap-2.5">
              {MEAL_OPTIONS.map((opt) => {
                const active = mealRelation === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setMealRelation(opt.key)}
                    aria-pressed={active}
                    className={cx(
                      "h-12 rounded-[14px] text-[16px] font-semibold transition-colors",
                      active ? "bg-ink text-canvas" : "bg-sunken text-ink"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="rounded-[14px] bg-sunken p-4">
            <label className="flex cursor-pointer items-center gap-3 text-[16px] font-medium">
              <input
                type="checkbox"
                checked={isOngoing}
                onChange={(e) => setIsOngoing(e.target.checked)}
                className="size-5 accent-[var(--c-brand)]"
              />
              Ongoing, taken every day
            </label>
            {!isOngoing && (
              <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
                <label htmlFor="med-duration" className="text-[16px] text-ink-soft">
                  Take for
                </label>
                <input
                  id="med-duration"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={365}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value) || 1)}
                  className="h-11 w-20 rounded-xl bg-surface text-center text-[16px] tabular-nums focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
                <span className="text-[16px] text-ink-soft">days</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Button type="submit" size="lg" className="w-full">
              {sheetMode === "add" ? "Add to schedule" : "Save changes"}
            </Button>
            {sheetMode === "edit" && editingMed && (
              <Button
                variant="danger"
                className="w-full"
                onClick={handleRemove}
              >
                <Trash2 className="size-[18px]" />
                {confirmingRemove ? "Tap again to remove" : "Remove medicine"}
              </Button>
            )}
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
