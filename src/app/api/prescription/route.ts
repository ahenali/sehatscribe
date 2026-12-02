import { NextRequest, NextResponse } from "next/server";
import { ApiError } from "@google/genai";
import { runPrescriptionVisionAgent } from "@/lib/gemini";
import { detectMedicationConflicts } from "@/lib/conflict-engine";
import { DecodedMedication, PrescriptionScanResult } from "@/types/sehat";

export const maxDuration = 30;

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const image = formData.get("image");
    if (image !== null && !(image instanceof File)) {
      return NextResponse.json({ error: "Invalid prescription image." }, { status: 400 });
    }
    if (image instanceof File) {
      if (image.size === 0) {
        return NextResponse.json(
          { error: "The prescription image is empty." },
          { status: 400 }
        );
      }
      if (image.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Image is too large (max 4 MB). Please upload a smaller photo." },
          { status: 413 }
        );
      }
      const mime = (image.type || "image/jpeg").toLowerCase();
      if (!ALLOWED_IMAGE_TYPES.has(mime)) {
        return NextResponse.json(
          { error: "Unsupported file format. Please upload a JPG, PNG, or WebP photo." },
          { status: 400 }
        );
      }
    }

    let activeMeds: DecodedMedication[] = [];
    const activeMedsValue = formData.get("activeMeds");
    if (typeof activeMedsValue === "string" && activeMedsValue) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(activeMedsValue);
      } catch {
        return NextResponse.json({ error: "Invalid active medications." }, { status: 400 });
      }
      if (!Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid active medications." }, { status: 400 });
      }
      activeMeds = parsed
        .filter(
          (item): item is DecodedMedication =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof (item as DecodedMedication).brandName === "string" &&
            Array.isArray((item as DecodedMedication).ingredients)
        )
        .slice(0, 50);
    }

    const sampleScenarioValue = formData.get("sampleScenario");
    const patientAgeGenderValue = formData.get("patientAgeGender");
    const patientAgeGender =
      typeof patientAgeGenderValue === "string"
        ? patientAgeGenderValue.trim().slice(0, 24)
        : undefined;

    const decoded = await runPrescriptionVisionAgent({
      base64Image:
        image instanceof File && image.size > 0
          ? Buffer.from(await image.arrayBuffer()).toString("base64")
          : undefined,
      mimeType: image instanceof File ? image.type || "image/jpeg" : undefined,
      sampleScenario:
        typeof sampleScenarioValue === "string" ? sampleScenarioValue : undefined,
    });

    const conflicts = detectMedicationConflicts(
      decoded.medications,
      activeMeds,
      patientAgeGender
    );

    const payload: PrescriptionScanResult = {
      doctorName: decoded.doctorName,
      clinicName: decoded.clinicName,
      visitDate: new Date().toISOString().split("T")[0],
      followUpDate: decoded.followUpDate,
      medications: decoded.medications,
      conflicts,
      urduSummaryAudioText: decoded.urduSummaryAudioText,
      mode: decoded.mode,
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("Prescription API error:", error);
    const upstreamStatus = error instanceof ApiError ? error.status : undefined;
    const unavailable =
      upstreamStatus === 429 || (upstreamStatus !== undefined && upstreamStatus >= 500);
    return NextResponse.json(
      {
        error: unavailable
          ? "The AI service is busy. Please try again shortly."
          : "Failed to analyze prescription.",
      },
      { status: unavailable ? 503 : upstreamStatus ? 502 : 500 }
    );
  }
}
