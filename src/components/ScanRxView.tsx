"use client";

import React, { useRef, useState } from "react";
import { Camera, ChevronRight, RotateCcw, Trash2 } from "lucide-react";
import { useSehat } from "@/context/SehatContext";
import { matchFormularyBrand } from "@/data/pk-formulary";
import { detectMedicationConflicts } from "@/lib/conflict-engine";
import { DecodedMedication, PrescriptionScanResult } from "@/types/sehat";
import {
  Button,
  ConfidenceStatus,
  Notice,
  PageTitle,
  Tag,
  cx,
  lcFirst,
} from "@/components/ui/kit";
import { formatMealRelation } from "@/lib/exports";

const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024;

async function compressImageIfNeeded(file: File): Promise<File> {
  if (file.size <= 1.2 * 1024 * 1024) return file;

  return new Promise((resolve) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 2048;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], "prescription.jpg", { type: "image/jpeg" }));
        },
        "image/jpeg",
        0.88
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export function ScanRxView({
  onSaved,
  onToast,
}: {
  onSaved: () => void;
  onToast: (msg: string) => void;
}) {
  const {
    activeMeds,
    ageGender,
    addScannedPrescription,
    pendingScan,
    setPendingScan,
    clearPendingScan,
  } = useSehat();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const result = pendingScan?.result ?? null;
  const previewUrl = pendingScan?.previewUrl ?? localPreviewUrl;

  const analyzeImage = async (
    image?: File,
    sampleScenario?: string,
    previewForSave?: string | null
  ) => {
    setLoading(true);
    setError("");
    clearPendingScan();

    try {
      let uploadFile = image;
      if (uploadFile) {
        uploadFile = await compressImageIfNeeded(uploadFile);
        if (uploadFile.size > MAX_UPLOAD_BYTES) {
          throw new Error(
            "Photo is too large (max 3.5 MB). Please crop closer to the prescription."
          );
        }
      }

      const body = new FormData();
      if (uploadFile) body.append("image", uploadFile, uploadFile.name);
      if (sampleScenario) body.append("sampleScenario", sampleScenario);
      body.append("activeMeds", JSON.stringify(activeMeds));
      body.append("patientAgeGender", ageGender);

      const res = await fetch("/api/prescription", {
        method: "POST",
        body,
      });
      const text = await res.text();
      let data: PrescriptionScanResult & { error?: string };
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(
          "Unable to read server response. Please try a clearer or smaller photo."
        );
      }
      if (!res.ok) throw new Error(data.error || "Failed to decode prescription");
      setPendingScan({
        result: data,
        previewUrl: previewForSave ?? null,
      });
      setLocalPreviewUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze prescription");
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select an image file (JPG, PNG, or WebP).");
      return;
    }

    const objUrl = URL.createObjectURL(file);
    setLocalPreviewUrl(objUrl);
    void analyzeImage(file, undefined, objUrl);
  };

  const updateMedicationsAndConflicts = (nextMeds: DecodedMedication[]) => {
    if (!result) return;
    const nextConflicts = detectMedicationConflicts(nextMeds, activeMeds, ageGender);
    setPendingScan({
      result: {
        ...result,
        medications: nextMeds,
        conflicts: nextConflicts,
      },
      previewUrl: pendingScan?.previewUrl ?? null,
    });
  };

  const removeDecodedMed = (id: string) => {
    if (!result) return;
    updateMedicationsAndConflicts(result.medications.filter((m) => m.id !== id));
  };

  const confirmDecodedMed = (id: string) => {
    if (!result) return;
    updateMedicationsAndConflicts(
      result.medications.map((m) =>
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

  const selectMedVariant = (id: string, variantBrand: string) => {
    if (!result) return;
    const match = matchFormularyBrand(variantBrand);
    const nextMeds = result.medications.map((m) => {
      if (m.id !== id) return m;
      return {
        ...m,
        brandName: match?.brand || variantBrand,
        genericName: match?.generic || m.genericName,
        ingredients: match?.ingredients || m.ingredients,
        targetGroup: match?.targetGroup,
        variantLabel: match?.variantLabel || variantBrand,
        urduInstruction: match?.urduNote || m.urduInstruction,
        confidence: "high" as const,
        confidenceReason: undefined,
        userConfirmed: true,
      };
    });
    updateMedicationsAndConflicts(nextMeds);
    onToast(`Selected ${variantBrand}`);
  };

  const handleSaveToSchedule = () => {
    if (!result || result.medications.length === 0) return;
    const count = result.medications.length;
    addScannedPrescription({
      medications: result.medications,
      conflicts: result.conflicts,
      followUpDate: result.followUpDate,
      urduSummaryAudioText: result.urduSummaryAudioText,
    });
    clearPendingScan();
    setLocalPreviewUrl(null);
    onToast(`Added ${count} medicine${count > 1 ? "s" : ""} to schedule`);
    onSaved();
  };

  const startOver = () => {
    clearPendingScan();
    setLocalPreviewUrl(null);
    setError("");
  };

  const unconfirmed = result
    ? result.medications.filter((m) => m.confidence !== "high").length
    : 0;
  const hasCredits = result ? [result.doctorName, result.clinicName].filter(Boolean) : [];

  return (
    <div>
      <PageTitle
        title="Scan a prescription"
        subtitle={
          result
            ? undefined
            : "Take a photo of a handwritten prescription or a pharmacy receipt. We'll read it and check it against your current medicines."
        }
      />

      {/* Single input without `capture` so mobile OS offers both Camera & Gallery */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {!result && (
        <>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
            aria-label="Take a photo or choose an image"
            className={cx(
              "relative flex w-full flex-col items-center justify-center overflow-hidden rounded-2xl bg-surface ring-1 ring-line transition-colors",
              previewUrl ? "min-h-[220px] p-3" : "min-h-[240px] gap-4 p-8 hover:bg-sunken"
            )}
          >
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Your prescription photo"
                className="max-h-[320px] w-full rounded-xl object-contain"
              />
            ) : (
              <>
                <span className="grid size-16 place-items-center rounded-full bg-brand-tint text-brand-ink">
                  <Camera className="size-7" />
                </span>
                <span className="text-center">
                  <span className="block text-[18px] font-semibold">
                    Take a photo or choose an image
                  </span>
                  <span className="mt-1 block text-[15px] text-ink-soft">
                    Keep the whole page in view and in good light.
                  </span>
                </span>
              </>
            )}

            {loading && (
              <span className="absolute inset-x-0 bottom-0 bg-surface/95 px-4 pb-4 pt-3 backdrop-blur-sm">
                <span className="block text-center text-[15px] font-medium">
                  Reading your prescription and checking safety
                </span>
                <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-sunken">
                  <span className="animate-indeterminate block h-full w-2/5 rounded-full bg-brand" />
                </span>
              </span>
            )}
          </button>

          {error && (
            <Notice role="alert" className="mt-4" title="We couldn't read that">
              {error}
            </Notice>
          )}

          <section className="mt-9" aria-labelledby="sample-heading">
            <h2 id="sample-heading" className="text-[17px] font-semibold">
              No prescription handy?
            </h2>
            <p className="mt-0.5 text-[15px] text-ink-soft">Try a sample to see how it works.</p>
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
              {[
                {
                  key: "flu_conflict",
                  title: "Flu prescription with a conflict",
                  detail: "Augmentin and Brufen",
                },
                {
                  key: "gastric_low_conf",
                  title: "Unclear handwriting and variants",
                  detail: "Azomax and Centrum",
                },
              ].map((s) => (
                <li key={s.key}>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void analyzeImage(undefined, s.key)}
                    className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-sunken disabled:opacity-50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-semibold">{s.title}</span>
                      <span className="block text-[15px] text-ink-soft">{s.detail}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-ink-faint" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {result && (
        <section aria-labelledby="review-heading">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="review-heading"
                className="font-display text-[24px] font-semibold leading-tight tracking-[-0.025em]"
              >
                Review before saving
              </h2>
              <p className="mt-1 text-[15px] text-ink-soft">
                {hasCredits.length > 0
                  ? hasCredits.join(", ")
                  : "Check each medicine against your prescription."}
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <Tag tone={result.mode === "live" ? "brand" : "neutral"}>
                {result.mode === "live" ? "Read by AI" : "Sample"}
              </Tag>
              <button
                type="button"
                onClick={startOver}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-sunken px-3 text-[13px] font-semibold text-ink transition-colors hover:brightness-95 whitespace-nowrap"
              >
                <RotateCcw className="size-3.5" />
                Scan new
              </button>
            </div>
          </div>

          {result.conflicts.length > 0 && (
            <Notice
              role="alert"
              className="mt-5"
              title="Safety notice. Ask your doctor or pharmacist."
            >
              <ul className="mt-2 space-y-3">
                {result.conflicts.map((c) => (
                  <li key={c.id} className="border-t border-current/15 pt-3">
                    <p className="font-semibold">{c.title}</p>
                    <p className="mt-0.5">{c.description}</p>
                  </li>
                ))}
              </ul>
            </Notice>
          )}

          {result.medications.length === 0 ? (
            <p className="py-10 text-center text-[16px] text-ink-soft">
              All medicines were removed. Start over to scan again.
            </p>
          ) : (
            <ul className="mt-5 divide-y divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
              {result.medications.map((med) => {
                const meal = formatMealRelation(med.mealRelation);
                return (
                  <li key={med.id} className="space-y-3 px-4 py-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-[17px] font-semibold leading-snug">
                            {med.brandName}
                          </span>
                          <span className="text-[15px] text-ink-soft tabular-nums">
                            {med.strength}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[15px] text-ink-soft">{med.genericName}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeDecodedMed(med.id)}
                        aria-label={`Remove ${med.brandName}`}
                        className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-ink-faint transition-colors hover:bg-alert-tint hover:text-alert-ink"
                      >
                        <Trash2 className="size-[18px]" />
                      </button>
                    </div>

                    <p className="text-[15px]">
                      {med.dosageText}, {lcFirst(meal.en)}, for {med.durationDays}{" "}
                      {med.durationDays === 1 ? "day" : "days"}
                    </p>
                    <p className="text-[15px] text-ink-soft">{med.urduInstruction}</p>

                    {med.variantOptions && med.variantOptions.length > 0 && (
                      <fieldset>
                        <legend className="mb-2 text-[14px] font-medium text-ink-soft">
                          Which version is it?
                        </legend>
                        <div className="flex flex-wrap gap-2">
                          {med.variantOptions.map((opt) => {
                            const selected = med.brandName.toLowerCase() === opt.toLowerCase();
                            return (
                              <button
                                key={opt}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => selectMedVariant(med.id, opt)}
                                className={cx(
                                  "h-10 rounded-full px-4 text-[15px] font-semibold transition-colors",
                                  selected ? "bg-ink text-canvas" : "bg-sunken text-ink"
                                )}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>
                    )}

                    {med.confidenceReason && (
                      <p className="rounded-xl bg-caution-tint px-3.5 py-2.5 text-[14px] leading-snug text-caution-ink">
                        {med.confidenceReason}
                      </p>
                    )}

                    <ConfidenceStatus
                      confidence={med.confidence}
                      userConfirmed={med.userConfirmed}
                      onConfirm={() => confirmDecodedMed(med.id)}
                    />
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-6 space-y-2">
            {unconfirmed > 0 && (
              <p className="text-center text-[14px] text-caution-ink">
                {unconfirmed} {unconfirmed === 1 ? "medicine needs" : "medicines need"} your
                confirmation.
              </p>
            )}
            <Button
              size="lg"
              className="w-full"
              disabled={result.medications.length === 0}
              onClick={handleSaveToSchedule}
            >
              Save to schedule
            </Button>
            <Button variant="ghost" className="w-full" onClick={startOver}>
              <RotateCcw className="size-4" />
              Scan a new parchi / receipt
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
