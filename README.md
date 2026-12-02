# SehatScribe — Clinic Intake & Prescription-to-Schedule Agent

Mobile-first clinical intake and prescription-to-schedule web app built for Pakistani outpatient clinics and families.

## Core Features
- **Bilingual Waiting Room Intake (Voice/Text):** Converts Urdu, Roman Urdu, or English symptoms into a structured 1-page Doctor Brief with urgent red-flag detection.
- **Prescription Vision Decoder:** Decodes handwritten/printed prescriptions using Gemini Vision (`gemini-3.8-flash` with automatic `gemini-3.5-flash-lite` failover), grounds against a curated Pakistani brand formulary (`PK_FORMULARY`), and flags low-confidence handwriting for pharmacist verification.
- **Cross-Prescription Conflict Guardrail:** Checks newly scanned medicines against the patient's active medication timeline (e.g., duplicate Paracetamol or NSAID + BP medication interactions).
- **Accessible Daily Schedule:** Prayer/meal-anchored visual cards (*Subah · Nashta*, *Dopahar · Khana*, *Shaam · Raat ka Khana*, *Raat · Sone se Pehle*), 1-tap Urdu audio playback, WhatsApp caregiver share, `.ics` calendar export, and light/dark theme toggle.

## Free-Tier AI & Vercel Deployment
- **AI Backend:** Uses Google AI Studio's free tier (`gemini-3.8-flash` + automatic failover to `gemini-3.5-flash-lite`) via `GEMINI_API_KEY_PRIMARY` / `GEMINI_API_KEY`. If omitted, the app runs in deterministic demo mode.
- **Voice:** Uses browser-native Web Speech API (zero API cost).

### Local Development
```bash
npm install
cp .env.example .env.local # Add your free GEMINI_API_KEY
npm run dev
```

### Deploy to Vercel
1. Push this repository to GitHub (`.env.local` is gitignored).
2. Import the repo in Vercel.
3. Add `GEMINI_API_KEY` (and optionally `GEMINI_API_KEY_PRIMARY`) in Vercel Project Settings -> Environment Variables.
4. Deploy.
