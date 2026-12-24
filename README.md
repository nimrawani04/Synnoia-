# Synnoia — Real-Time Meeting & Discussion Intelligence

> **Understand every voice. In any size discussion.**

**Synnoia** is a real-time, voice-first meeting and discussion intelligence platform built for **team meetings, university seminars, classroom discussions, group debates, and town halls** of any size.

Instead of reading through a flat wall of transcript text, Synnoia listens to real audio, distinguishes speakers automatically, colors every person uniquely across all charts, tracks exact speaking order, flags conflicts and topic shifts, identifies whose ideas influenced the room most, and writes concise summaries with conclusions and quote references.

---

## Key Features

- **Unlimited Participants (No Cap)** — Works for 2-person chats, 20-person launch reviews, or 60+ student classroom discussions. First 20 speakers get curated palette colors; every additional speaker gets a unique golden-angle color automatically.
- **Real Microphone Recording + Local Whisper ASR** — Records genuine 16 kHz mono WAV audio directly in the browser (Chrome, Edge, Firefox, Safari, Android, iOS) and transcribes the actual spoken words using local `faster-whisper` (or optional Sarvam AI when configured).
- **Speaker Separation, Inline Rename & Merge** — Lock the expected speaker count (e.g., `2 Speakers`) or keep it on `Auto`. Rename `Speaker 1`, `Speaker 2`, … to real teammate or student names right beneath the recorder, or merge duplicate clusters inside *Speakers & Audio*.
- **Smart Auto-Naming & Conclusions** — Automatically names each recorded session from what was discussed plus the date & time (e.g., `Pricing Strategy & Launch Timeline Discussion · Dec 24, 2026 · 6:52 PM`), along with a synthesized **Conclusion**, **Speaker Relations**, and **Key Quote References** tied to exact turn numbers.
- **Color-Coded Graphs & Analytics**
  - **Order & Timeline:** Swimlane Gantt chart showing who spoke first, second, third, and every turn after, overlaid with topic shifts and conflict rings.
  - **Influence Graph & Idea Lineage:** Interactive dual-ring network graph showing who built upon, supported, adopted, or challenged whose ideas — plus Top 5 speaker bars colored uniquely by person.
  - **Who Spoke & How Much:** Per-speaker turn count, speaking seconds, and share percentage with unique colors.
  - **Conflicts & Decisions:** Side-by-side disagreement cards with one-click *Resolved / Compromise / Reopen* controls.
  - **Topics & Flow:** Agenda shift map, speaking-share vs. influence scatter plot (to spot quiet high-impact voices), and participation breakdown.
- **Dedicated `/about` Page & Cross-Platform Downloads** — Full explanation, step-by-step desktop tips, and install instructions for **Windows**, **macOS**, **Linux**, **Android (PWA + Gradle APK)**, and **iOS (PWA + Xcode)**.
- **Export Anytime** — Download complete meeting records as **CSV** (ideal for teachers grading group discussions) or **JSON**.

---

## Quick Start

```powershell
python run.py
```

Opens **http://localhost:8000** automatically.

- Click **`OPEN STUDIO`** to jump into the live dashboard.
- Click **`ABOUT & GUIDE`** in the top nav bar (or visit **`/about`**) for the full guide and install options.
- Click **`INSTALL APP`** to install Synnoia directly on your **Windows / macOS / Linux** laptop or **Android / iOS** phone.

---

## Tech Stack

| Layer | Stack |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, Recharts, WebGL2 Stage, PWA |
| Backend | Python 3.11+, FastAPI, WebSockets, Pydantic v2, SQLite |
| Speech & Diarization | Local `faster-whisper` ASR, MFCC + pitch acoustic voice clustering, pause-based turn segmentation, optional `sherpa-onnx` & Sarvam AI |
| Optional Cloud LLM | Google Gemini structured summarization with automatic 60s fallback to local rules |
| Mobile & Hosting | Capacitor (**Android Gradle** & **iOS Xcode** projects) + **Vercel** config (`vercel.json`) |

---

## Repository Structure

```
synnoia/
├── run.py                          One-command setup, build & launch
├── vercel.json                     Vercel deployment & SPA routing config
├── server/
│   ├── app/main.py                 FastAPI REST API, /ws/meeting WebSocket & SPA serving
│   ├── app/engine.py               Central MeetingEngine (state, diarization, merge, export)
│   ├── app/auth.py                 scrypt auth, HttpOnly sessions & voiceprint store
│   ├── app/db.py                   SQLite persistence for meetings & events
│   ├── app/models.py               Pydantic v2 contract models
│   ├── app/analyzer/rules.py       Dynamic analyzer, auto-naming, conclusions & references
│   ├── app/analyzer/llm.py         Optional Gemini analyzer with automatic local fallback
│   ├── app/asr/transcriber.py      Local faster-whisper + optional Sarvam ASR
│   ├── app/pipeline/               Speaker router & audio diarization pipeline
│   ├── data/sample_20_speakers.json Sample 20-speaker dataset
│   └── requirements.txt            Core Python dependencies (+ requirements-voice.txt optional)
└── web/
    ├── capacitor.config.ts         Capacitor mobile configuration
    ├── android/                    Native Android Gradle project
    ├── ios/                        Native iOS Xcode project
    ├── public/                     PWA manifest, icon & service worker
    └── src/
        ├── App.tsx                 Scroll-driven WebGL2 stage, nav & /about routing
        ├── components/             Dashboard, AboutPage, InstallAppButton, LiveRecorder & charts
        └── store/useMeetingStore.ts Zustand + WebSocket state management
```

---

## Key API Endpoints

- `GET /api/health` — System, ASR & LLM readiness status
- `GET /api/meeting` — Active meeting state, analytics, summary, conclusion & references
- `POST /api/audio/upload` — Upload or record real audio (`append`, `expected_speakers`) for diarization & Whisper transcription
- `POST /api/import` — Import `.txt`, `.csv`, or `.json` transcripts
- `PATCH /api/speakers/{id}` — Rename a detected speaker
- `POST /api/speakers/merge` — Merge two speaker clusters and recompute all graphs
- `PATCH /api/conflicts/{id}` — Resolve, compromise, or reopen a conflict
- `GET /api/export/csv` | `GET /api/export/json` — Download full session report
- `WS /ws/meeting` — Real-time sync stream

---

## License

MIT
