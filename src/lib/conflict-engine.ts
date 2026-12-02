import { ConflictWarning, DecodedMedication } from "@/types/sehat";

function inferPatientSex(ageGender?: string): "men" | "women" | null {
  if (!ageGender) return null;
  const lower = ageGender.trim().toLowerCase();
  if (/\bfemale\b|\bwoman\b|\bgirl\b|\d+\s*f\b|^f$/.test(lower)) return "women";
  if (/\bmale\b|\bman\b|\bboy\b|\d+\s*m\b|^m$/.test(lower)) return "men";
  return null;
}

function inferMedTargetGroup(med: DecodedMedication): "men" | "women" | null {
  if (med.targetGroup === "men" || med.targetGroup === "women") {
    return med.targetGroup;
  }
  const combined = `${med.brandName} ${med.variantLabel || ""} ${med.genericName}`.toLowerCase();
  if (/\bwomen\b|\bfemale\b|\bwomen's\b/.test(combined)) return "women";
  if (/\bmen\b|\bmale\b|\bmen's\b/.test(combined)) return "men";
  return null;
}

/**
 * Checks newly decoded medications against each other, against
 * the patient's existing active medications, and against patient profile gender/variant rules.
 */
export function detectMedicationConflicts(
  newMeds: DecodedMedication[],
  existingActiveMeds: DecodedMedication[],
  patientAgeGender?: string
): ConflictWarning[] {
  const warnings: ConflictWarning[] = [];
  const allMeds = [...existingActiveMeds, ...newMeds];

  // 1. Duplicate active ingredient check (e.g. Panadol + Panadol CF, or Brufen + Arinac)
  const ingredientMap = new Map<string, string[]>();
  for (const med of allMeds) {
    for (const rawIng of med.ingredients) {
      const ing = rawIng.toLowerCase().trim();
      if (!ing) continue;
      const list = ingredientMap.get(ing) ?? [];
      if (!list.includes(med.brandName)) {
        list.push(med.brandName);
      }
      ingredientMap.set(ing, list);
    }
  }

  for (const [ingredient, brands] of ingredientMap.entries()) {
    if (brands.length > 1) {
      const touchesNew = newMeds.some((m) => brands.includes(m.brandName));
      if (touchesNew) {
        warnings.push({
          id: `dup-${ingredient}`,
          severity: "high",
          title: `Duplicate Ingredient: ${capitalize(ingredient)}`,
          description: `${brands.join(" and ")} both contain ${ingredient}. Taking both together can cause accidental overdose.`,
          urduDescription: `${brands.join(" aur ")} dono mein ${ingredient} shamil hai. Ek saath lene se zyada miqdar ho sakti hai — doctor ya pharmacist se tasdeeq karein.`,
          medsInvolved: brands,
        });
      }
    }
  }

  // 2. NSAID + Antihypertensive (ARB/ACEi/CCB) check (e.g. Brufen/Arinac + Covam)
  const hasNsaid = allMeds.some((m) =>
    m.ingredients.some((i) => ["ibuprofen", "diclofenac", "naproxen"].includes(i.toLowerCase()))
  );
  const hasBpMed = allMeds.some((m) =>
    m.ingredients.some((i) => ["valsartan", "losartan", "lisinopril", "amlodipine"].includes(i.toLowerCase()))
  );

  if (hasNsaid && hasBpMed) {
    const nsaidMeds = allMeds
      .filter((m) => m.ingredients.some((i) => ["ibuprofen", "diclofenac", "naproxen"].includes(i.toLowerCase())))
      .map((m) => m.brandName);
    const bpMeds = allMeds
      .filter((m) => m.ingredients.some((i) => ["valsartan", "losartan", "lisinopril", "amlodipine"].includes(i.toLowerCase())))
      .map((m) => m.brandName);

    const touchesNew = newMeds.some((m) => nsaidMeds.includes(m.brandName) || bpMeds.includes(m.brandName));
    if (touchesNew) {
      warnings.push({
        id: "nsaid-bp-interaction",
        severity: "moderate",
        title: "Painkiller & Blood Pressure Caution",
        description: `${nsaidMeds.join(", ")} (NSAID) can reduce the effect of ${bpMeds.join(", ")} and strain kidneys if used repeatedly.`,
        urduDescription: `${nsaidMeds.join(", ")} jaisi dard ki goli ${bpMeds.join(", ")} (BP ki dawai) ka asar kam kar sakti hai. Doctor se mashwara karein.`,
        medsInvolved: [...nsaidMeds, ...bpMeds],
      });
    }
  }

  // 3. Absorption spacing check: Calcium / Iron / Antacid with Levothyroxine or Ciprofloxacin
  const absorptionBlockers = allMeds.filter((m) =>
    m.ingredients.some((i) => ["calcium", "iron", "omeprazole", "esomeprazole"].includes(i.toLowerCase()))
  );
  const sensitiveMeds = allMeds.filter((m) =>
    m.ingredients.some((i) => ["levothyroxine", "ciprofloxacin"].includes(i.toLowerCase()))
  );

  if (absorptionBlockers.length > 0 && sensitiveMeds.length > 0) {
    const involved = [
      ...absorptionBlockers.map((m) => m.brandName),
      ...sensitiveMeds.map((m) => m.brandName),
    ];
    warnings.push({
      id: "absorption-spacing",
      severity: "moderate",
      title: "Timing Separation Needed (2–4 Hours)",
      description: `Take ${sensitiveMeds.map((m) => m.brandName).join(", ")} at least 2–4 hours apart from ${absorptionBlockers.map((m) => m.brandName).join(", ")} so absorption isn't blocked.`,
      urduDescription: `${sensitiveMeds.map((m) => m.brandName).join(", ")} ko ${absorptionBlockers.map((m) => m.brandName).join(", ")} se kam az kam 2 se 4 ghante ke waqfay se lein.`,
      medsInvolved: involved,
    });
  }

  // 4. Gender-specific formulation mismatch (e.g. Centrum Women vs Centrum Men)
  const patientSex = inferPatientSex(patientAgeGender);
  if (patientSex) {
    for (const med of newMeds) {
      const medTarget = inferMedTargetGroup(med);
      if (medTarget && medTarget !== patientSex) {
        const expectedLabel = patientSex === "men" ? "Men" : "Women";
        const foundLabel = medTarget === "men" ? "Men" : "Women";
        warnings.push({
          id: `gender-variant-${med.id}`,
          severity: "moderate",
          title: `Formulation Mismatch: ${med.brandName}`,
          description: `${med.brandName} is formulated for ${foundLabel}, while the patient profile is ${patientAgeGender}. Confirm with your pharmacist if the ${expectedLabel} variant was intended.`,
          urduDescription: `${med.brandName} khas taur par ${medTarget === "men" ? "mardon" : "khawateen"} ke liye hai, jabke patient profile ${patientAgeGender} hai. Pharmacy se ${expectedLabel} pack ki tasdeeq kar lein.`,
          medsInvolved: [med.brandName],
        });
      }
    }
  }

  return warnings;
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
