# SehatScribe

SehatScribe is a mobile-first web app and PWA for decoding handwritten prescriptions in Pakistan into clear daily medicine schedules. It includes an AI prescription scanner, times of day and meal-anchored schedules, Urdu voice playback, drug-interaction checks, and background push reminders.

<p align="center">
  <img src="docs/demo.gif" alt="SehatScribe app demo: schedule, medicines, prescription scanner, and symptoms" width="240" /><br />
</p>

## Features

- **Prescription scanner**: Upload or photograph a handwritten parchi/prescription to extract medicines, strengths, dosages, durations, and meal timing, with draft persistence until you save or start a new scan.
- **Daily schedule**: View and track today's doses grouped by morning, afternoon, evening, and bedtime (`Fajr`, `Zuhr`, `Maghrib`, `Isha`), with one-tap dose check-offs and printable/shareable exports.
- **Urdu voice output**: Listen to your full daily schedule or individual medicine instructions in natural Urdu (`ur-PK-UzmaNeural` via `/api/tts` with automatic fallback), including phonetic Urdu pronunciation for brand names and dosage units.
- **Medicines & manual entry**: Add medicines manually with quick-fill suggestions for common Pakistani brands, edit schedules, or review and confirm low-confidence scanned items.
- **Safety & conflict checks**: Flag duplicate ingredients, drug-interaction warnings, and gender/age formulation mismatches against your profile.
- **Background push reminders**: Receive dose reminders via Web Push and the Service Worker (`public/sw.js`) even when the app is in the background or the screen is locked.
- **Local storage**: Active medicines, daily check-offs, slot times, intake profile, and pending scan drafts stay on your device.

## Tech stack

- Next.js 16 (App Router)
- React 19 + TypeScript
- Tailwind CSS v4
- Lucide React
- Google Gemini (`@google/genai`)
- Microsoft Edge Neural TTS (`msedge-tts`)
- Web Push (`web-push`) + Service Worker PWA

## Development

Requirements:

- Node.js 20+
- npm

Install and run:

```sh
npm install
npm run dev
```

Useful commands:

```sh
npm run lint
npm run build
npm run start
```

## Environment & deployment

Copy `.env.example` to `.env.local` to enable live Gemini prescription decoding and Web Push notifications:

- `GEMINI_API_KEY_PRIMARY` / `GEMINI_API_KEY`: Free-tier Google AI Studio API keys (if omitted, the app runs in demo mode).
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`: VAPID keys for Web Push (`npx web-push generate-vapid-keys`).
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `CRON_SECRET`: Optional persistent push schedule storage and cron auth for Vercel deployments.

## Privacy

- Prescription images and intake checks are processed on demand via `/api/prescription` and `/api/intake` and are not stored in a server database.
- Medicines, schedules, scan drafts, and daily dose logs stay in local device storage unless cleared by the user.
- Push notification subscriptions are stored only when you enable reminders.

## AI and assets

- AI coding tools were used during development for coding assistance, debugging, and refactoring. Product decisions, testing, and final changes were reviewed by the team.
- Third-party fonts (`Atkinson Hyperlegible Next`, `Noto Nastaliq Urdu`) and open-source libraries are credited separately.
