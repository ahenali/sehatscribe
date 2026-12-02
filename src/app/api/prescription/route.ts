import { NextRequest, NextResponse } from "next/server";
import { ApiError } from "@google/genai";
import { runPrescriptionVisionAgent } from "@/lib/gemini";
import { detectMedicationConflicts } from "@/lib/conflict-engine";
import { DecodedMedication, PrescriptionScanResult } from "@/types/sehat";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const image = formData.get("image");
    if (image !== null && !(image instanceof File)) {
      return NextResponse.json({ error: "Invalid prescription image." }, { status: 400 });
    }
    if (image instanceof File && image.size === 0) {
      return NextResponse.json({ error: "The prescription image is empty." }, { status: 400 });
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
      activeMeds = parsed;
    }

    const sampleScenarioValue = formData.get("sampleScenario");
    const decoded = await runPrescriptionVisionAgent({
      base64Image:
        image instanceof File && image.size > 0
          ? Buffer.from(await image.arrayBuffer()).toString("base64")
          : undefined,
      mimeType: image instanceof File ? image.type || "image/jpeg" : undefined,
      sampleScenario:
        typeof sampleScenarioValue === "string" ? sampleScenarioValue : undefined,
    });

    const conflicts = detectMedicationConflicts(decoded.medications, activeMeds);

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
    const unavailable = upstreamStatus === 429 || (upstreamStatus !== undefined && upstreamStatus >= 500);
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
