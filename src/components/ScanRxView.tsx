"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useSehat } from "@/context/SehatContext";
import { matchFormularyBrand } from "@/data/pk-formulary";
import { detectMedicationConflicts } from "@/lib/conflict-engine";
import { DecodedMedication, PrescriptionScanResult } from "@/types/sehat";

const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024;

async function compressImageIfNeeded(file: File): Promise<File> {
  if (file.size <= 1.2 * 1024 * 1024) return file;

  return new Promise((resolve) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1600;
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
        0.82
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
  const { activeMeds, ageGender, addScannedPrescription } = useSehat();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<PrescriptionScanResult | null>(null);

  const analyzeImage = async (image?: File, sampleScenario?: string) => {
    setLoading(true);
    setError("");
    setResult(null);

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
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze prescription");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select an image file (JPG, PNG, or WebP).");
      return;
    }

    setPreviewUrl(URL.createObjectURL(file));
    void analyzeImage(file);
  };

  const updateMedicationsAndConflicts = (nextMeds: DecodedMedication[]) => {
    if (!result) return;
    const nextConflicts = detectMedicationConflicts(nextMeds, activeMeds, ageGender);
    setResult({
      ...result,
      medications: nextMeds,
      conflicts: nextConflicts,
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
    setResult(null);
    setPreviewUrl(null);
    onToast(`Added ${count} medicine${count > 1 ? "s" : ""} to schedule`);
    onSaved();
  };

  return (
    <div className="space-y-4 pb-4 animate-fade-in">
      <div className="bg-white dark:bg-[#1B2A25] rounded-[20px] border border-black/[0.05] dark:border-white/[0.11] shadow-[0_1px_3px_rgba(18,49,43,0.05)] p-4 space-y-3.5 transition-colors duration-300">
        <div>
          <h1 className="text-[16px] font-bold tracking-[-0.02em] text-[#12312B] dark:text-[#F3F8F5]">
            Scan Prescription / Receipt
          </h1>
          <p className="text-[12.5px] text-[#52736D] dark:text-[#B6C7C1] mt-0.5">
            Capture or choose a photo from gallery to decode brands &amp; variants
          </p>
        </div>

        {/* Dedicated Camera & Gallery Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*,.jpg,.jpeg,.png,.webp,.heic"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Tap dropzone opens Gallery / File Picker directly */}
        <button
          type="button"
          onClick={() => galleryInputRef.current?.click()}
          disabled={loading}
          className="w-full rounded-2xl border border-dashed border-[#C4D4D0] dark:border-[#3B574F] hover:border-[#0B7A6F] dark:hover:border-[#8DE0CF] bg-[#F5F8F7] dark:bg-[#263832] hover:bg-[#E6F6F3]/60 dark:hover:bg-[#30483F] p-5 flex flex-col items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer"
        >
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Prescription preview"
              className="max-h-44 rounded-xl object-contain"
            />
          ) : (
            <>
              <div className="w-11 h-11 rounded-2xl bg-[#E6F6F3] dark:bg-[#0B7F73]/30 flex items-center justify-center text-[#0B7A6F] dark:text-[#8DE0CF]">
                <ImageIcon className="w-5 h-5" />
              </div>
              <div className="text-center">
                <p className="text-[13.5px] font-semibold text-[#12312B] dark:text-[#F3F8F5]">
                  Tap to Select Photo from Gallery
                </p>
                <p className="text-[11.5px] text-[#52736D] dark:text-[#B6C7C1] mt-0.5">
                  Handwritten parchi or pharmacy receipt
                </p>
              </div>
            </>
          )}
        </button>

        {/* Explicit Camera & Gallery Action Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => cameraInputRef.current?.click()}
            className="h-11 rounded-xl bg-[#0B7A6F] hover:bg-[#09655C] disabled:opacity-50 text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Take Photo</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => galleryInputRef.current?.click()}
            className="h-11 rounded-xl bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] disabled:opacity-50 text-[#12312B] dark:text-[#F3F8F5] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-[#0B7A6F] dark:text-[#8DE0CF] shrink-0" />
            <span>From Gallery</span>
          </button>
        </div>

        {/* Quick-test samples */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void analyzeImage(undefined, "flu_conflict")}
            className="min-w-0 w-full text-left px-3 py-2.5 rounded-xl bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] transition-colors cursor-pointer"
          >
            <p className="text-[12px] font-semibold text-[#12312B] dark:text-[#F3F8F5] truncate">
              Flu + Conflict Rx
            </p>
            <p className="text-[11px] text-[#52736D] dark:text-[#B6C7C1] truncate">
              Augmentin, Brufen
            </p>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void analyzeImage(undefined, "gastric_low_conf")}
            className="min-w-0 w-full text-left px-3 py-2.5 rounded-xl bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] transition-colors cursor-pointer"
          >
            <p className="text-[12px] font-semibold text-[#12312B] dark:text-[#F3F8F5] truncate">
              Variants &amp; Unclear
            </p>
            <p className="text-[11px] text-[#52736D] dark:text-[#B6C7C1] truncate">
              Azomax, Centrum
            </p>
          </button>
        </div>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-2 text-[13px] font-medium text-[#0B7A6F] dark:text-[#8DE0CF]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Reading prescription &amp; checking safety...</span>
          </div>
        )}

        {error && (
          <p className="text-[12px] text-[#B91C1C] dark:text-[#FFB6B6] font-medium">
            {error}
          </p>
        )}
      </div>

      {/* Interactive Review Card */}
      {result && (
        <div className="bg-white dark:bg-[#1B2A25] rounded-[20px] border border-black/[0.05] dark:border-white/[0.11] shadow-[0_1px_3px_rgba(18,49,43,0.05)] p-4 space-y-3.5 animate-slide-up transition-colors duration-300">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EFF4F2] dark:border-white/[0.10]">
            <div className="min-w-0">
              <h2 className="text-[14.5px] font-bold text-[#12312B] dark:text-[#F3F8F5] truncate">
                Review Decoded Medicines
              </h2>
              <p className="text-[11.5px] text-[#52736D] dark:text-[#B6C7C1] truncate">
                {result.doctorName} · {result.clinicName}
              </p>
            </div>
            <span className="text-[10.5px] font-mono uppercase px-2 py-0.5 rounded-md bg-[#F0F5F3] dark:bg-[#263832] text-[#52736D] dark:text-[#8DE0CF] shrink-0">
              {result.mode}
            </span>
          </div>

          {result.conflicts.length > 0 && (
            <div className="bg-[#FEF2F2] dark:bg-[#3A1D20] border border-[#FECACA]/80 dark:border-[#A34850]/65 rounded-2xl p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[#B91C1C] dark:text-[#FFB6B6]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <p className="text-[12.5px] font-bold">Safety &amp; Conflict Notice</p>
              </div>
              {result.conflicts.map((c) => (
                <p
                  key={c.id}
                  className="text-[12px] text-[#7F1D1D] dark:text-[#FFB6B6]/90 leading-snug"
                >
                  <strong>{c.title}:</strong> {c.description}
                </p>
              ))}
            </div>
          )}

          <div className="divide-y divide-[#EFF4F2] dark:divide-white/[0.10]">
            {result.medications.map((med) => (
              <div key={med.id} className="py-3 first:pt-1 last:pb-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
                    <p className="text-[14px] font-semibold text-[#12312B] dark:text-[#F3F8F5] truncate">
                      {med.brandName}
                    </p>
                    <span className="font-mono text-[11.5px] text-[#52736D] dark:text-[#B6C7C1] shrink-0">
                      {med.strength}
                    </span>
                    {med.variantLabel && (
                      <span
                        className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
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

                  <div className="flex items-center gap-1 shrink-0">
                    {med.confidence === "high" ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B7A6F] dark:text-[#8DE0CF]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {med.userConfirmed ? "Confirmed" : "Verified"}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => confirmDecodedMed(med.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#FEF3C7] dark:bg-[#55360E] text-[#B45309] dark:text-[#F6CE78] cursor-pointer"
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0" /> Tap to Confirm
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removeDecodedMed(med.id)}
                      aria-label={`Remove ${med.brandName}`}
                      className="w-10 h-10 -mr-1.5 rounded-lg flex items-center justify-center text-[#8FA8A2] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-[12px] text-[#52736D] dark:text-[#B6C7C1]">
                  {med.genericName} ·{" "}
                  <span className="font-mono">{med.frequencyCode}</span> ·{" "}
                  {med.durationDays}d
                </p>
                <p className="text-[12px] text-[#284B44] dark:text-[#D7E7E1]">
                  {med.urduInstruction}
                </p>

                {/* Gender / Formulation Variant Selector */}
                {med.variantOptions && med.variantOptions.length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    <p className="text-[11px] font-semibold text-[#52736D] dark:text-[#B6C7C1]">
                      Confirm Formulation Variant:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {med.variantOptions.map((opt) => {
                        const selected =
                          med.brandName.toLowerCase() === opt.toLowerCase();
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => selectMedVariant(med.id, opt)}
                            className={`min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                              selected
                                ? "bg-[#0B7A6F] text-white"
                                : "bg-[#F0F5F3] dark:bg-[#263832] text-[#12312B] dark:text-[#E2ECE8] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46]"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {med.confidenceReason && (
                  <p className="text-[11px] text-[#B45309] dark:text-[#F6CE78] bg-[#FEF3C7]/60 dark:bg-[#55360E]/70 px-2.5 py-1 rounded-lg">
                    {med.confidenceReason}
                  </p>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={result.medications.length === 0}
            onClick={handleSaveToSchedule}
            className="w-full h-11 rounded-xl bg-[#0B7A6F] hover:bg-[#09655C] disabled:opacity-45 text-white text-[13.5px] font-semibold transition-all active:scale-[0.98] cursor-pointer"
          >
            Save to Daily Schedule
          </button>
        </div>
      )}
    </div>
  );
}
