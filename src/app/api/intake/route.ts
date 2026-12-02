import { NextRequest, NextResponse } from "next/server";
import { ApiError } from "@google/genai";
import { runIntakeAgent } from "@/lib/gemini";
import { DoctorBrief } from "@/types/sehat";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawInput = String(body.rawInput || "").trim();

    if (!rawInput) {
      return NextResponse.json(
        { error: "Please describe your symptoms in Urdu, Roman Urdu, or English." },
        { status: 400 }
      );
    }

    const result = await runIntakeAgent({
      rawInput,
      patientName: String(body.patientName || "Tariq Mahmood"),
      ageGender: String(body.ageGender || "62M"),
      activeMedNames: Array.isArray(body.activeMedNames) ? body.activeMedNames : [],
    });

    const brief: DoctorBrief = {
      id: `brief-${Date.now()}`,
      createdAt: new Date().toISOString(),
      ...result,
    };

    return NextResponse.json({ brief });
  } catch (error) {
    console.error("Intake API error:", error);
    const upstreamStatus = error instanceof ApiError ? error.status : undefined;
    const unavailable = upstreamStatus === 429 || (upstreamStatus !== undefined && upstreamStatus >= 500);
    return NextResponse.json(
      {
        error: unavailable
          ? "The AI service is busy. Please try again shortly."
          : "Unable to process intake right now.",
      },
      { status: unavailable ? 503 : upstreamStatus ? 502 : 500 }
    );
  }
}
