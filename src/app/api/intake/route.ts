import { NextRequest, NextResponse } from "next/server";
import { ApiError } from "@google/genai";
import { runIntakeAgent } from "@/lib/gemini";
import { DoctorBrief } from "@/types/sehat";

export const maxDuration = 30;

const MAX_INPUT_CHARS = 2000;

export async function POST(req: NextRequest) {
  try {
    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    const rawInput = String(body.rawInput || "").trim().slice(0, MAX_INPUT_CHARS);
    if (!rawInput) {
      return NextResponse.json(
        { error: "Please describe your symptoms in Urdu, Roman Urdu, or English." },
        { status: 400 }
      );
    }

    const activeMedNames = Array.isArray(body.activeMedNames)
      ? body.activeMedNames
          .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
          .slice(0, 30)
      : [];

    const result = await runIntakeAgent({
      rawInput,
      patientName: String(body.patientName || "Tariq Mahmood").trim().slice(0, 80),
      ageGender: String(body.ageGender || "62M").trim().slice(0, 24),
      activeMedNames,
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
    const unavailable =
      upstreamStatus === 429 || (upstreamStatus !== undefined && upstreamStatus >= 500);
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
