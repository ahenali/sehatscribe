import { FormularyEntry } from "@/types/sehat";

/**
 * Curated Pakistani clinic formulary (DRAP-registered common brands).
 * Used to ground Vision OCR output and run deterministic safety checks.
 */
export const PK_FORMULARY: FormularyEntry[] = [
  {
    brand: "Panadol",
    generic: "Paracetamol",
    ingredients: ["paracetamol"],
    drugClass: "Analgesic / Antipyretic",
    commonStrengths: ["500mg", "1000mg"],
    defaultMealRelation: "after_meal",
    urduNote: "Bukhar aur dard ke liye",
  },
  {
    brand: "Panadol CF",
    generic: "Paracetamol + Pseudoephedrine + Chlorpheniramine",
    ingredients: ["paracetamol", "pseudoephedrine", "chlorpheniramine"],
    drugClass: "Cold & Flu Combination",
    commonStrengths: ["500mg/30mg/2mg"],
    defaultMealRelation: "after_meal",
    urduNote: "Zukam aur bukhar ke liye (neend aa sakti hai)",
  },
  {
    brand: "Arinac",
    generic: "Ibuprofen + Pseudoephedrine",
    ingredients: ["ibuprofen", "pseudoephedrine"],
    drugClass: "NSAID + Decongestant",
    commonStrengths: ["200mg/30mg", "400mg/60mg"],
    defaultMealRelation: "after_meal",
    urduNote: "Naak band aur badan dard ke liye, khane ke baad",
  },
  {
    brand: "Brufen",
    generic: "Ibuprofen",
    ingredients: ["ibuprofen"],
    drugClass: "NSAID",
    commonStrengths: ["400mg", "600mg"],
    defaultMealRelation: "after_meal",
    urduNote: "Dard aur soojan ke liye, hamesha khane ke baad",
  },
  {
    brand: "Augmentin",
    generic: "Amoxicillin + Clavulanic Acid",
    ingredients: ["amoxicillin", "clavulanate"],
    drugClass: "Antibiotic (Penicillin)",
    commonStrengths: ["625mg", "1g", "375mg"],
    defaultMealRelation: "before_meal",
    urduNote: "Infection ki antibiotic — poora course mukammal karein",
  },
  {
    brand: "Azomax",
    generic: "Azithromycin",
    ingredients: ["azithromycin"],
    drugClass: "Antibiotic (Macrolide)",
    commonStrengths: ["500mg", "250mg"],
    defaultMealRelation: "anytime",
    urduNote: "Rozana ek muqarrar waqt par lein",
  },
  {
    brand: "Flagyl",
    generic: "Metronidazole",
    ingredients: ["metronidazole"],
    drugClass: "Antibiotic / Antiprotozoal",
    commonStrengths: ["400mg", "200mg"],
    defaultMealRelation: "after_meal",
    urduNote: "Pait ke infection ke liye, khane ke baad",
  },
  {
    brand: "Ciproxin",
    generic: "Ciprofloxacin",
    ingredients: ["ciprofloxacin"],
    drugClass: "Antibiotic (Fluoroquinolone)",
    commonStrengths: ["500mg", "250mg"],
    defaultMealRelation: "anytime",
    urduNote: "Doodh ya calcium ki goli ke saath na lein",
  },
  {
    brand: "Risek",
    generic: "Omeprazole",
    ingredients: ["omeprazole"],
    drugClass: "PPI (Acid Reducer)",
    commonStrengths: ["20mg", "40mg"],
    defaultMealRelation: "before_meal",
    urduNote: "Maiday ki tezaabiyat ke liye, nashtay se 30 minute pehle",
  },
  {
    brand: "Nexum",
    generic: "Esomeprazole",
    ingredients: ["esomeprazole"],
    drugClass: "PPI (Acid Reducer)",
    commonStrengths: ["20mg", "40mg"],
    defaultMealRelation: "before_meal",
    urduNote: "Khali pait nashtay se pehle lein",
  },
  {
    brand: "Motilium",
    generic: "Domperidone",
    ingredients: ["domperidone"],
    drugClass: "Prokinetic / Antiemetic",
    commonStrengths: ["10mg"],
    defaultMealRelation: "before_meal",
    urduNote: "Matli aur hazmay ke liye, khane se pehle",
  },
  {
    brand: "Rigix",
    generic: "Cetirizine",
    ingredients: ["cetirizine"],
    drugClass: "Antihistamine",
    commonStrengths: ["10mg"],
    defaultMealRelation: "anytime",
    urduNote: "Allergy aur kharish ke liye, raat ko behtar hai",
  },
  {
    brand: "Covam",
    generic: "Amlodipine + Valsartan",
    ingredients: ["amlodipine", "valsartan"],
    drugClass: "Antihypertensive (CCB + ARB)",
    commonStrengths: ["5mg/80mg", "5mg/160mg", "10mg/160mg"],
    defaultMealRelation: "anytime",
    urduNote: "Blood pressure ki rozana goli, na chhorein",
  },
  {
    brand: "Norvasc",
    generic: "Amlodipine",
    ingredients: ["amlodipine"],
    drugClass: "Antihypertensive (CCB)",
    commonStrengths: ["5mg", "10mg"],
    defaultMealRelation: "anytime",
    urduNote: "Blood pressure ke liye rozana ek waqt par",
  },
  {
    brand: "Concor",
    generic: "Bisoprolol",
    ingredients: ["bisoprolol"],
    drugClass: "Beta Blocker",
    commonStrengths: ["2.5mg", "5mg", "10mg"],
    defaultMealRelation: "before_meal",
    urduNote: "Dil aur blood pressure ke liye subah ke waqt",
  },
  {
    brand: "Glucophage",
    generic: "Metformin",
    ingredients: ["metformin"],
    drugClass: "Antidiabetic",
    commonStrengths: ["500mg", "850mg", "1000mg"],
    defaultMealRelation: "with_meal",
    urduNote: "Sugar ke liye, khane ke saath ya fauran baad",
  },
  {
    brand: "Lipitor",
    generic: "Atorvastatin",
    ingredients: ["atorvastatin"],
    drugClass: "Statin",
    commonStrengths: ["10mg", "20mg", "40mg"],
    defaultMealRelation: "anytime",
    urduNote: "Cholesterol ke liye, aam taur par raat ko",
  },
  {
    brand: "Surbex-Z",
    generic: "Vitamin B-Complex + Vitamin C + Zinc",
    ingredients: ["vitamin_b", "vitamin_c", "zinc"],
    drugClass: "Multivitamin",
    commonStrengths: ["Standard"],
    defaultMealRelation: "after_meal",
    urduNote: "Taaqat aur kamzori ke liye, khane ke baad",
  },
  {
    brand: "Cac-1000 Plus",
    generic: "Calcium + Vitamin D3 + Vitamin C",
    ingredients: ["calcium", "vitamin_d3", "vitamin_c"],
    drugClass: "Calcium Supplement",
    commonStrengths: ["1000mg"],
    defaultMealRelation: "after_meal",
    urduNote: "Haddiyon ke liye, paani mein ghol kar pein",
  },
  {
    brand: "Fefol",
    generic: "Ferrous Sulfate + Folic Acid",
    ingredients: ["iron", "folic_acid"],
    drugClass: "Iron Supplement",
    commonStrengths: ["150mg/0.5mg"],
    defaultMealRelation: "after_meal",
    urduNote: "Khoon ki kami ke liye, calcium/chai se 2 ghante alag lein",
  },
  {
    brand: "Thyroxine",
    generic: "Levothyroxine",
    ingredients: ["levothyroxine"],
    drugClass: "Thyroid Hormone",
    commonStrengths: ["50mcg", "100mcg"],
    defaultMealRelation: "before_meal",
    urduNote: "Subah khali pait sirf saaday paani ke saath",
  },
];

export function matchFormularyBrand(name: string): FormularyEntry | undefined {
  const normalized = name.trim().toLowerCase();
  const exactBrand = PK_FORMULARY.find(
    (entry) => entry.brand.toLowerCase() === normalized
  );
  if (exactBrand) return exactBrand;

  const exactGeneric = PK_FORMULARY.find(
    (entry) => entry.generic.toLowerCase() === normalized
  );
  if (exactGeneric) return exactGeneric;

  return [...PK_FORMULARY]
    .sort((a, b) => b.brand.length - a.brand.length)
    .find((entry) => normalized.includes(entry.brand.toLowerCase()));
}
