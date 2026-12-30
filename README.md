# Aria — Aura Skincare AI Voice Agent & Control Panel

**Live Demo:** https://aura-voice-agent-umber.vercel.app/  
**GitHub:** https://github.com/sumitvarpe21/aura-voice-agent

A browser-based real-time AI voice support agent (**Aria**) for **Aura Skincare**, built with Next.js 15 (App Router + TypeScript), Tailwind CSS, Web Audio VAD with barge-in, and a custom **STT → LLM (Tool Calling) → Streaming TTS** server pipeline.

Every API key stays on the server. No login, Twilio, or phone number is required — open in Chrome, click **Start Call** to speak naturally in **English, Hindi, or Hinglish**, or type directly in the **"Type instead"** bar (no mic needed).

---

## Architecture

```mermaid
flowchart LR
    U[Customer Mic & Speaker<br/>Chrome / Mobile] --> VAD[Web Audio VAD<br/>Adaptive Noise Floor + Barge-In<br/>1100ms End-of-Speech Pause]
    U -.->|No Mic Fallback| TXT[Type Instead / Clickable Prompts]
    VAD -->|POST /api/stt| STT[Groq Whisper<br/>or Deepgram Nova-3]
    STT --> CHAT[POST /api/chat<br/>Groq openai/gpt-oss-20b<br/>or Gemini 2.5 Flash]
    TXT --> CHAT
    CHAT --> TOOLS[Code-Enforced Tools<br/>get_order_details<br/>cancel_order<br/>transfer_to_human]
    TOOLS --> CHAT
    CHAT -->|POST /api/tts<br/>MP3 Stream| TTS[Sarvam AI Bulbul v3<br/>/text-to-speech/stream<br/>~483ms TTFB]
    TTS -->|MediaSource Playback| U
    CHAT --> UI[Live Transcript, Order Table,<br/>Call History & Manager Dashboard]
    U -.->|Live Mid-Call Settings| CP[Voice Control Panel<br/>Speed · Tone · Voice · Language<br/>Length · Custom Instructions]
    CP -.-> CHAT
    CP -.-> TTS
```

Measured live latency on Vercel: **Groq LLM `277ms`** (`openai/gpt-oss-20b`, `reasoning_effort: "low"`) and **Sarvam AI `bulbul:v3` MP3 stream `483ms` TTFB** (down from ~2s on blocking full-WAV synthesis).

---

## Key Features

1. **Real-Time Voice Conversation (+ No-Mic Text Mode)**
   - Hands-free turn-taking via custom Web Audio Voice Activity Detection (16kHz mono WAV, adaptive ambient noise floor, 320ms pre-speech ring buffer).
   - **Natural pauses & barge-in**: `1100ms` end-of-speech hangover with `0.6x` continuation hysteresis so breaths and mid-sentence pauses don't cut you off, while a stricter `300ms` threshold during Aria's speech stops light noise from interrupting her.
   - **Two-stage silence handling**: checks in once after 10s of quiet, then says goodbye and ends the call after 10s more.
   - **English, Hindi & Hinglish** with live mid-call switching and per-reply timing badges.
   - **Always-on "Type instead" input & clickable sample prompts** run through the exact same `/api/chat` pipeline, guardrails, tools, and history without requiring mic permission.

2. **Live Voice Control Panel**
   - **Speed slider (`0.70x`–`1.30x`)**: passed natively as `pace` (Sarvam) / `speed` (Cartesia) / `rate` (browser fallback).
   - **Tone (`Friendly`, `Formal`, `Empathetic`)**: changes Aria's wording starting on the next reply.
   - **Voice (3 choices with Preview buttons)**: `Priya — Warm`, `Ishita — Clear`, `Shreya — Gentle`.
   - **Language (`Auto-detect`, `English`, `Hindi`, `Hinglish`)**, **Reply length (`Short` / `Detailed`)**, and **Custom instructions** with a **Policy always wins** rule.
   - Persists in `localStorage` across refreshes, with a **Reset** button.

3. **Brand Guardrails & Code-Enforced Tools**
   - Strictly uses the 7 Aura Skincare policies and 6 mock orders (`ORD-101`–`ORD-106`) from Section 5 — no invented catalog or ingredients.
   - `get_order_details(order_id, phone_last4)` — verifies exact match before returning any order data.
   - `cancel_order(order_id, phone_last4, customer_confirmed)` — enforces `status === "Processing"` and explicit confirmation strictly in code; `hydrateOrders()` blocks forged `Cancelled` overrides on non-Processing orders.
   - `transfer_to_human(...)` — displays the support handoff summary card so the customer never repeats themselves.

4. **Call Record, History, Test Helper & Disclosures**
   - Every completed call/chat saves a timestamped transcript, tool log, response timings, and structured JSON matching the assignment schema.
   - Compact **Test Helper** shows all 6 orders (table on desktop, stacked cards on mobile), 1-line test ideas for every order, and **Reset demo data**.
   - Upfront disclosures note simulated demo data, browser-only storage (audio never stored), AI identity with human escalation, and a reminder never to share OTPs/PINs/payment details.
   - Responsive across desktop and mobile.

---

## Section 4 — Make It Your Own: Option A (Manager Dashboard)

I built the **Manager Dashboard** because Aura's support manager is the second main user of this app. It tracks calls handled, share resolved, average reply time (% under 2s), top call reasons, language and sentiment breakdowns, and a follow-up queue that links straight to the call record and handoff summary. You can place real calls or click **Load 3 sample calls** to preview it immediately.

---

## Local Setup

1. `npm install`
2. `cp .env.example .env.local` and fill in:
   - `GROQ_API_KEY` (powers both `whisper-large-v3-turbo` STT and `openai/gpt-oss-20b` LLM)
   - `SARVAM_API_KEY` (powers `bulbul:v3` streaming TTS for Indian English, Hindi & Hinglish)
   - Optional: `DEEPGRAM_API_KEY`, `GEMINI_API_KEY`, `CARTESIA_API_KEY`
3. `npm run dev` → open [http://localhost:3000](http://localhost:3000) in Chrome.
4. Verify:
   ```bash
   npm test
   npm run build
   ```

---

## Quick Test Ideas (All 6 Orders)

| Order | Phone (last 4) | What to Test |
|---|---|---|
| `ORD-101` | `4321` | Out for delivery tracking + wrong-phone verification (`9999` first) |
| `ORD-102` | `8890` | Delivered 14 days ago — past 7-day return window |
| `ORD-103` | `1177` | Processing — eligible for cancellation after confirmation |
| `ORD-104` | `5602` | Delivered 3 days ago — eligible unopened return |
| `ORD-105` | `7345` | Shipped — cannot cancel even with custom instructions; refuse at door |
| `ORD-106` | `2468` | Damaged glass bottle — 48h photo policy + human handoff card |

---

## Known Limitations / Next Steps

- Orders and call history live in browser `localStorage` so evaluators can test with zero setup; in production these move to Postgres/Supabase with authenticated manager access (`/admin`) separating the Voice Control Panel and Manager Dashboard from the customer call widget.
- Uses HTTP turn-based STT + streamed MP3 TTS rather than full-duplex WebSockets so the entire app deploys cleanly on Vercel serverless without exposing API keys in the browser.
