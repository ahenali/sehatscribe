export type TimeAnchor =
  | "fajr_breakfast"
  | "zuhr_lunch"
  | "maghrib_dinner"
  | "isha_bedtime";

export type MealRelation = "before_meal" | "after_meal" | "with_meal" | "anytime";

export type ConfidenceLevel = "high" | "medium" | "low";

export type TargetGroup = "men" | "women" | "adults_50_plus" | "general";

export interface FormularyEntry {
  brand: string;
  generic: string;
  ingredients: string[];
  drugClass: string;
  commonStrengths: string[];
  defaultMealRelation: MealRelation;
  urduNote: string;
  targetGroup?: TargetGroup;
  variantLabel?: string;
  variantOptions?: string[];
  aliases?: string[];
}

export interface DecodedMedication {
  id: string;
  brandName: string;
  genericName: string;
  ingredients: string[];
  strength: string;
  dosageText: string; // e.g. "1 tablet"
  frequencyCode: string; // e.g. "1+0+1", "BD", "OD", "HS"
  slots: TimeAnchor[];
  mealRelation: MealRelation;
  durationDays: number;
  confidence: ConfidenceLevel;
  confidenceReason?: string;
  userConfirmed?: boolean;
  targetGroup?: TargetGroup;
  variantLabel?: string;
  variantOptions?: string[];
  urduInstruction: string;
  isOngoing?: boolean;
  prescribedBy?: string;
  addedAt: string;
}

export interface ConflictWarning {
  id: string;
  severity: "high" | "moderate";
  title: string;
  description: string;
  urduDescription: string;
  medsInvolved: string[];
}

export interface DoctorBrief {
  id: string;
  createdAt: string;
  patientName: string;
  ageGender: string;
  rawInput: string;
  chiefComplaint: string;
  duration: string;
  symptoms: string[];
  currentMedications: string[];
  allergies: string;
  redFlags: string[];
  hasUrgentRedFlag: boolean;
  doctorSummary: string;
  followUpQuestions: string[];
  mode: "live" | "demo";
}

export interface PrescriptionScanResult {
  doctorName?: string;
  clinicName?: string;
  visitDate?: string;
  followUpDate?: string;
  medications: DecodedMedication[];
  conflicts: ConflictWarning[];
  urduSummaryAudioText: string;
  mode: "live" | "demo";
}
