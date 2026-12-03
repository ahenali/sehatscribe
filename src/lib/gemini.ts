import { GoogleGenAI, Type } from "@google/genai";
import { PK_FORMULARY, matchFormularyBrand } from "@/data/pk-formulary";
import { DecodedMedication, DoctorBrief, MealRelation, TimeAnchor } from "@/types/sehat";

const MODEL_CANDIDATES = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.7-flash",
  "gemini-3.1-flash-lite",
] as const;

function getClients(): GoogleGenAI[] {
  const apiKeys = [
    process.env.GEMINI_API_KEY_PRIMARY?.trim(),
    process.env.GEMINI_API_KEY?.trim(),
  ].filter((apiKey): apiKey is string => Boolean(apiKey));

  return [...new Set(apiKeys)].map(
    (apiKey) => new GoogleGenAI({ apiKey, httpOptions: { timeout: 15000 } })
  );
}

async function withModelAndKeyFallback<T>(
  clients: GoogleGenAI[],
  request: (client: GoogleGenAI, model: string) => Promise<T>
): Promise<T> {
  let lastError: unknown;

  for (const model of MODEL_CANDIDATES) {
    for (const [index, client] of clients.entries()) {
      try {
        return await request(client, model);
      } catch (error) {
        lastError = error;
        console.warn(
          `Gemini call failed for model=${model} keyIndex=${index}:`,
          error instanceof Error ? error.message : error
        );
      }
    }
  }

  throw lastError ?? new Error("No Gemini API keys are configured.");
}

export async function runIntakeAgent(params: {
  rawInput: string;
  patientName: string;
  ageGender: string;
  activeMedNames: string[];
}): Promise<Omit<DoctorBrief, "id" | "createdAt">> {
  const clients = getClients();

  if (clients.length === 0) {
    return buildDemoIntake(params);
  }

  try {
    const prompt = `You are a clinical intake assistant at a busy Pakistani outpatient clinic.
Convert the patient's Urdu, Roman Urdu, or English symptom description into a crisp, structured 1-page Doctor Brief in clinical English.
Never diagnose or prescribe. Extract only what the patient reported and flag urgent red flags (chest pain, severe shortness of breath, fainting, high persistent fever >103F, severe bleeding, stroke signs).

Patient: ${params.patientName || "Walk-in Patient"} (${params.ageGender || "Adult"})
Known active medications: ${params.activeMedNames.length ? params.activeMedNames.join(", ") : "None reported"}
Patient input: "${params.rawInput}"`;

    const response = await withModelAndKeyFallback(clients, (ai, model) => ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            chiefComplaint: { type: Type.STRING },
            duration: { type: Type.STRING },
            symptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
            currentMedications: { type: Type.ARRAY, items: { type: Type.STRING } },
            allergies: { type: Type.STRING },
            redFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
            hasUrgentRedFlag: { type: Type.BOOLEAN },
            doctorSummary: { type: Type.STRING },
            followUpQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            "chiefComplaint",
            "duration",
            "symptoms",
            "currentMedications",
            "allergies",
            "redFlags",
            "hasUrgentRedFlag",
            "doctorSummary",
            "followUpQuestions",
          ],
        },
      },
    }));

    const parsed = JSON.parse(response.text || "{}");
    return {
      patientName: params.patientName || "Walk-in Patient",
      ageGender: params.ageGender || "Adult",
      rawInput: params.rawInput,
      chiefComplaint: parsed.chiefComplaint || "General consultation",
      duration: parsed.duration || "Not specified",
      symptoms: parsed.symptoms || [],
      currentMedications: parsed.currentMedications?.length
        ? parsed.currentMedications
        : params.activeMedNames,
      allergies: parsed.allergies || "None reported",
      redFlags: parsed.redFlags || [],
      hasUrgentRedFlag: Boolean(parsed.hasUrgentRedFlag),
      doctorSummary: parsed.doctorSummary || params.rawInput,
      followUpQuestions: parsed.followUpQuestions || [],
      mode: "live",
    };
  } catch (err) {
    console.error("Gemini intake error:", err);
    throw err;
  }
}

export async function runPrescriptionVisionAgent(params: {
  base64Image?: string;
  mimeType?: string;
  sampleScenario?: string;
}): Promise<{
  doctorName?: string;
  clinicName?: string;
  followUpDate?: string;
  medications: DecodedMedication[];
  urduSummaryAudioText: string;
  mode: "live" | "demo";
}> {
  const clients = getClients();

  if (clients.length === 0 || !params.base64Image) {
    return buildDemoPrescription(params.sampleScenario);
  }

  try {
    const brandHints = PK_FORMULARY.map((f) => `${f.brand} (${f.generic})`).join(", ");
    const prompt = `You are an expert Pakistani outpatient clinic prescription & pharmacy receipt decoder.
Scan the ENTIRE image systematically: LEFT margin, CENTER column, RIGHT column, and bottom notes. Do NOT skip any medicine, capsule, tablet, injection, IV drip, or insulin.

CRITICAL STRIKETHROUGH / CORRECTION RULE:
- If a doctor crossed out, struck through, or scribbled over a medicine name or dose and wrote another medicine next to or above it (for example, a struck-through capsule replaced by "Esso 40" next to it), NEVER output the crossed-out word and NEVER combine the crossed-out word with the replacement. Output ONLY the replacement medicine!

Common Pakistani brands for reference: ${brandHints}.
Decode Pakistani shorthand & Urdu instructions carefully:
- "1+0+1" or "BD" => slots: ["fajr_breakfast", "maghrib_dinner"]
- "1+1+1" or "TDS" => slots: ["fajr_breakfast", "zuhr_lunch", "maghrib_dinner"]
- "1+0+0" or "OD" or "ایک روزانہ" => slots: ["fajr_breakfast"]
- "0+1+0" or "دوپہر" => slots: ["zuhr_lunch"]
- "0+0+1" or "HS" or "رات" or "سوتے" => slots: ["isha_bedtime"]
- "صبح X شام Y" (e.g. Humulin 70/30 morning 20, evening 10) => slots: ["fajr_breakfast", "maghrib_dinner"]
- "AC" or "کھانے سے پہلے" or "خالی پیٹ" => before_meal
- "PC" or "کھانے کے بعد" => after_meal

Check carefully for gender-specific or formulation-specific products (for example: Centrum Men vs Centrum Women vs Centrum Silver 50+ Men/Women, Panadol vs Panadol CF, Augmentin 625mg vs 1g):
- Keep the exact variant in brandName (e.g., "Centrum Men" or "Centrum Women") and set targetGroup ("men", "women", or "general") and variantLabel (e.g., "For Men", "For Women", "Men 50+").
- If only an ambiguous base name like "Centrum" is written without specifying Men or Women, set confidence to "medium", explain in confidenceReason that the Men/Women variant must be confirmed, and list variantOptions (e.g., ["Centrum Men", "Centrum Women", "Centrum Silver 50+ Men", "Centrum Silver 50+ Women"]).
- If handwriting for a medicine name is ambiguous or hard to read, set confidence to "low" or "medium" and explain why in confidenceReason. Never guess silently.
Provide a warm, simple Roman Urdu instruction for each medicine and a combined urduSummaryAudioText suitable for elderly patients.`;

    const response = await withModelAndKeyFallback(clients, (ai, model) => ai.models.generateContent({
      model,
      contents: [
        {
          inlineData: {
            data: params.base64Image,
            mimeType: params.mimeType || "image/jpeg",
          },
        },
        prompt,
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            doctorName: { type: Type.STRING },
            clinicName: { type: Type.STRING },
            followUpDate: { type: Type.STRING },
            urduSummaryAudioText: { type: Type.STRING },
            medications: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  brandName: { type: Type.STRING },
                  genericName: { type: Type.STRING },
                  strength: { type: Type.STRING },
                  dosageText: { type: Type.STRING },
                  frequencyCode: { type: Type.STRING },
                  slots: { type: Type.ARRAY, items: { type: Type.STRING } },
                  mealRelation: { type: Type.STRING },
                  durationDays: { type: Type.INTEGER },
                  confidence: { type: Type.STRING },
                  confidenceReason: { type: Type.STRING },
                  targetGroup: { type: Type.STRING },
                  variantLabel: { type: Type.STRING },
                  variantOptions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  urduInstruction: { type: Type.STRING },
                },
                required: [
                  "brandName",
                  "genericName",
                  "strength",
                  "dosageText",
                  "frequencyCode",
                  "slots",
                  "mealRelation",
                  "durationDays",
                  "confidence",
                  "urduInstruction",
                ],
              },
            },
          },
          required: ["medications", "urduSummaryAudioText"],
        },
      },
    }));

    const parsed = JSON.parse(response.text || "{}");
    const now = new Date().toISOString();

    const medications: DecodedMedication[] = (parsed.medications || []).map(
      (m: Record<string, unknown>, idx: number) => {
        const brandName = String(m.brandName || "Unknown Medicine");
        const formularyMatch = matchFormularyBrand(brandName);
        const rawTarget = String(m.targetGroup || formularyMatch?.targetGroup || "");
        const targetGroup =
          rawTarget === "men" || rawTarget === "women" || rawTarget === "adults_50_plus" || rawTarget === "general"
            ? rawTarget
            : undefined;
        const variantOptions = Array.isArray(m.variantOptions)
          ? (m.variantOptions as unknown[]).filter((v): v is string => typeof v === "string")
          : formularyMatch?.variantOptions;

        return {
          id: `rx-${Date.now()}-${idx}`,
          brandName: formularyMatch?.brand || brandName,
          genericName: formularyMatch?.generic || String(m.genericName || "Verify generic"),
          ingredients: formularyMatch?.ingredients || [
            String(m.genericName || brandName).toLowerCase(),
          ],
          strength: String(m.strength || formularyMatch?.commonStrengths[0] || "Standard"),
          dosageText: String(m.dosageText || "1 tablet"),
          frequencyCode: String(m.frequencyCode || "OD"),
          slots: normalizeSlots(m.slots as string[]),
          mealRelation: normalizeMealRelation(m.mealRelation as string),
          durationDays: Number(m.durationDays) || 5,
          confidence: normalizeConfidence(m.confidence as string),
          confidenceReason: m.confidenceReason ? String(m.confidenceReason) : undefined,
          targetGroup,
          variantLabel: m.variantLabel
            ? String(m.variantLabel)
            : formularyMatch?.variantLabel,
          variantOptions: variantOptions?.length ? variantOptions : undefined,
          urduInstruction: String(m.urduInstruction || formularyMatch?.urduNote || ""),
          prescribedBy: parsed.doctorName ? String(parsed.doctorName) : undefined,
          addedAt: now,
        };
      }
    );

    return {
      doctorName: parsed.doctorName || "Clinic Physician",
      clinicName: parsed.clinicName || "Outpatient Clinic",
      followUpDate: parsed.followUpDate || undefined,
      medications,
      urduSummaryAudioText:
        parsed.urduSummaryAudioText ||
        "Aap ki dawaiyon ka schedule tayyar hai. Meharbani kar ke waqt par lein.",
      mode: "live",
    };
  } catch (err) {
    console.error("Gemini vision error:", err);
    throw err;
  }
}

function normalizeSlots(raw: string[] | undefined): TimeAnchor[] {
  const valid: TimeAnchor[] = [
    "fajr_breakfast",
    "zuhr_lunch",
    "maghrib_dinner",
    "isha_bedtime",
  ];
  const filtered = (raw || []).filter((s): s is TimeAnchor =>
    valid.includes(s as TimeAnchor)
  );
  return filtered.length > 0 ? filtered : ["fajr_breakfast"];
}

function normalizeMealRelation(raw: string | undefined): MealRelation {
  const valid: MealRelation[] = ["before_meal", "after_meal", "with_meal", "anytime"];
  return valid.includes(raw as MealRelation) ? (raw as MealRelation) : "after_meal";
}

function normalizeConfidence(raw: string | undefined): "high" | "medium" | "low" {
  if (raw === "low" || raw === "medium" || raw === "high") return raw;
  return "medium";
}

function buildDemoIntake(params: {
  rawInput: string;
  patientName: string;
  ageGender: string;
  activeMedNames: string[];
}): Omit<DoctorBrief, "id" | "createdAt"> {
  const lower = params.rawInput.toLowerCase();
  const urgentKeywords = [
    "chest pain",
    "seene mein dard",
    "saans",
    "shortness of breath",
    "behosh",
    "faint",
  ];
  const hasUrgentRedFlag = urgentKeywords.some((k) => lower.includes(k));

  const symptoms: string[] = [];
  if (lower.includes("bukhar") || lower.includes("fever")) symptoms.push("Fever (Bukhar)");
  if (lower.includes("gala") || lower.includes("throat")) symptoms.push("Sore throat (Gala kharab)");
  if (lower.includes("khansi") || lower.includes("cough")) symptoms.push("Cough (Khansi)");
  if (lower.includes("sar") || lower.includes("headache")) symptoms.push("Headache (Sar dard)");
  if (lower.includes("pait") || lower.includes("stomach")) symptoms.push("Abdominal discomfort");
  if (symptoms.length === 0) symptoms.push("General malaise / fatigue");

  return {
    patientName: params.patientName || "Tariq Mahmood",
    ageGender: params.ageGender || "62M",
    rawInput: params.rawInput,
    chiefComplaint: symptoms[0],
    duration: lower.includes("3") ? "3 days" : lower.includes("2") ? "2 days" : "Recent onset",
    symptoms,
    currentMedications: params.activeMedNames,
    allergies: "No known drug allergies reported",
    redFlags: hasUrgentRedFlag
      ? ["Reported chest pain or breathing difficulty — immediate triage advised"]
      : [],
    hasUrgentRedFlag,
    doctorSummary: `${params.patientName || "Patient"} (${params.ageGender || "62M"}) presents with ${symptoms.join(", ")}. Active background meds: ${params.activeMedNames.length ? params.activeMedNames.join(", ") : "None"}.`,
    followUpQuestions: [
      "Measured temperature or blood pressure today?",
      "Any known penicillin or NSAID sensitivity?",
      "Any difficulty swallowing or persistent vomiting?",
    ],
    mode: "demo",
  };
}

function buildDemoPrescription(scenario?: string): {
  doctorName?: string;
  clinicName?: string;
  followUpDate?: string;
  medications: DecodedMedication[];
  urduSummaryAudioText: string;
  mode: "demo";
} {
  const now = new Date().toISOString();

  if (scenario === "flu_conflict") {
    return {
      doctorName: "Dr. Kamran Siddiqui",
      clinicName: "Al-Shifa Family Clinic, Lahore",
      followUpDate: "2026-12-06",
      medications: [
        {
          id: `demo-1-${Date.now()}`,
          brandName: "Augmentin",
          genericName: "Amoxicillin + Clavulanic Acid",
          ingredients: ["amoxicillin", "clavulanate"],
          strength: "625mg",
          dosageText: "1 tablet",
          frequencyCode: "1+0+1 (BD)",
          slots: ["fajr_breakfast", "maghrib_dinner"],
          mealRelation: "before_meal",
          durationDays: 5,
          confidence: "high",
          urduInstruction: "Subah aur raat khane se pehle 1 goli, 5 din poora karein.",
          prescribedBy: "Dr. Kamran Siddiqui",
          addedAt: now,
        },
        {
          id: `demo-2-${Date.now()}`,
          brandName: "Brufen",
          genericName: "Ibuprofen",
          ingredients: ["ibuprofen"],
          strength: "400mg",
          dosageText: "1 tablet",
          frequencyCode: "1+0+1 (BD)",
          slots: ["fajr_breakfast", "maghrib_dinner"],
          mealRelation: "after_meal",
          durationDays: 3,
          confidence: "medium",
          confidenceReason: "Handwriting slightly smudged — verify Brufen 400mg vs 600mg at pharmacy.",
          urduInstruction: "Dard ke liye subah aur shaam khane ke baad 1 goli.",
          prescribedBy: "Dr. Kamran Siddiqui",
          addedAt: now,
        },
        {
          id: `demo-3-${Date.now()}`,
          brandName: "Panadol CF",
          genericName: "Paracetamol + Pseudoephedrine + Chlorpheniramine",
          ingredients: ["paracetamol", "pseudoephedrine", "chlorpheniramine"],
          strength: "500mg",
          dosageText: "1 tablet",
          frequencyCode: "0+0+1 (HS)",
          slots: ["isha_bedtime"],
          mealRelation: "after_meal",
          durationDays: 3,
          confidence: "high",
          urduInstruction: "Zukam ke liye raat sone se pehle 1 goli.",
          prescribedBy: "Dr. Kamran Siddiqui",
          addedAt: now,
        },
      ],
      urduSummaryAudioText:
        "Aap ki 3 nai dawaiyan shamil ki gayi hain. Subah nashtay se pehle Augmentin, aur khane ke baad Brufen. Raat sone se pehle Panadol CF lein. Ehtiyat: Brufen aap ki blood pressure ki goli Covam ke saath asar kar sakti hai, doctor se pooch lein.",
      mode: "demo",
    };
  }

  return {
    doctorName: "Dr. Ayesha Noor",
    clinicName: "City Medical Centre, Karachi",
    followUpDate: "2026-12-08",
    medications: [
      {
        id: `demo-a-${Date.now()}`,
        brandName: "Risek",
        genericName: "Omeprazole",
        ingredients: ["omeprazole"],
        strength: "40mg",
        dosageText: "1 capsule",
        frequencyCode: "1+0+0 (OD)",
        slots: ["fajr_breakfast"],
        mealRelation: "before_meal",
        durationDays: 14,
        confidence: "high",
        urduInstruction: "Subah nashtay se 30 minute pehle khali pait 1 capsule.",
        prescribedBy: "Dr. Ayesha Noor",
        addedAt: now,
      },
      {
        id: `demo-b-${Date.now()}`,
        brandName: "Azomax",
        genericName: "Azithromycin",
        ingredients: ["azithromycin"],
        strength: "500mg",
        dosageText: "1 tablet",
        frequencyCode: "1+0+0 (OD)",
        slots: ["zuhr_lunch"],
        mealRelation: "after_meal",
        durationDays: 3,
        confidence: "low",
        confidenceReason: "Cursive 'Az...' could be Azomax 500mg or Azitma — please confirm with pharmacist.",
        urduInstruction: "Dopahar khane ke baad 1 goli rozana, 3 din tak.",
        prescribedBy: "Dr. Ayesha Noor",
        addedAt: now,
      },
      {
        id: `demo-c-${Date.now()}`,
        brandName: "Centrum",
        genericName: "Multivitamin & Multimineral (Specify Men / Women)",
        ingredients: ["multivitamin"],
        strength: "1 Tablet",
        dosageText: "1 tablet",
        frequencyCode: "1+0+0 (OD)",
        slots: ["fajr_breakfast"],
        mealRelation: "after_meal",
        durationDays: 30,
        confidence: "medium",
        confidenceReason: "Receipt says 'Centrum' without Men/Women — choose the correct formulation below.",
        targetGroup: "general",
        variantLabel: "Select Men / Women",
        variantOptions: ["Centrum Men", "Centrum Women", "Centrum Silver 50+ Men", "Centrum Silver 50+ Women"],
        urduInstruction: "Nashtay ke baad 1 goli — tasdeeq karein ke Men ya Women wala pack hai.",
        prescribedBy: "Dr. Ayesha Noor",
        addedAt: now,
      },
    ],
    urduSummaryAudioText:
      "Subah nashtay se pehle Risek capsule lein. Dopahar khane ke baad Azomax ki 1 goli, aur bukhar ke liye subah shaam Panadol lein.",
    mode: "demo",
  };
}
