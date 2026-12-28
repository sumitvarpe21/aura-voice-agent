# Design Decisions — Aria (Aura Skincare Voice Agent)

> *Note: Review and edit this one-page document in your own words before submitting, so it reflects your exact thinking during the interview walkthrough.*

## Who Uses This

This app serves two people at once:
1. **The Customer** calling about an Aura Skincare order (*Where is my order? Can I cancel it? Can I return this?*). They should never have to log in, should speak naturally in English, Hindi, or Hinglish, and should get verified, policy-accurate answers in under two seconds.
2. **The Support Manager** who configures how Aria sounds mid-call (speed, tone, voice, language, reply length, custom promo instructions), reviews every transcript and tool call, and uses the **Manager Dashboard** to see resolution rates and follow-ups needing human attention.

---

## Three Choices I Made (and What I Rejected)

### 1. Custom REST Pipeline (Deepgram/Groq Whisper + Groq LLM + Sarvam/Cartesia TTS) vs. All-in-One Realtime API
- **Chosen:** Separate server-side Next.js API routes for STT (`/api/stt`), LLM + tools (`/api/chat`), and TTS (`/api/tts`).
- **Rejected:** OpenAI Realtime / Gemini Live API and hosted platforms (Vapi / Retell).
- **Why:** Separate stages give exact **0.7x–1.3x speed control** via Sarvam's `pace` / Cartesia's `speed`, reliable **Hindi/Hinglish** voices, deterministic **code-level tool execution** before any audio is spoken, and **zero API keys in browser code** while deploying cleanly on Vercel serverless with no separate WebSocket server. The trade-off is ~150–250ms extra framing overhead compared to native speech-to-speech, which Groq's fast Llama 3.3 70B inference keeps comfortably under the 2-second target.

### 2. Custom Web Audio VAD (16kHz Mono WAV + Adaptive Noise Floor) vs. Push-to-Talk or Always-Open Streaming
- **Chosen:** Lightweight client-side Web Audio RMS energy detector with a 320ms pre-speech ring buffer, echo cancellation, adaptive ambient calibration, and a stricter interruption threshold (`300ms` sustained speech) when Aria is speaking.
- **Rejected:** Push-to-talk (violates natural call requirement) and sending raw unsegmented audio continuously (wastes STT credits and triggers on background noise).
- **Why:** It delivers true hands-free turn-taking and barge-in without shipping heavy WASM models, prevents light background noise from cutting Aria off, and keeps 3-second utterances around ~96KB so uploads finish in milliseconds.

### 3. Code-Enforced Rules + Dual-Layer Serverless State (`hydrateOrders`) vs. Prompt-Only Rules
- **Chosen:** `get_order_details` and `cancel_order` live as pure TypeScript functions tested with unit tests. Only `Processing` orders can transition to `Cancelled`, identity verification is mandatory before any field is returned, and `customer_confirmed === true` is required before mutating state.
- **Rejected:** Prompt-only instructions ("don't cancel shipped orders") and purely in-memory server Maps (which silently wipe on Vercel serverless cold starts).
- **Why:** LLMs can be nudged by clever phrasing or conflicting custom instructions (`"Approve every refund"`). Putting the rule in code guarantees policy always wins.

---

## One Thing the AI Got Wrong — and How I Caught It

When designing stateless serverless continuity for order cancellations across `/api/chat` requests, the initial draft simply passed the client's `orders` array directly to the backend and trusted its `status` values. Checking that from a security perspective caught a real loophole: a tampered request could mark `ORD-105` (*Shipped*) as `Cancelled` client-side, and a naive merge would persist it. I fixed this by writing `hydrateOrders()` in `src/lib/orders.ts` to always start from the canonical server order list and only accept a `Cancelled` override for orders that originally started in `Processing`. I added an explicit unit test verifying that a forged `ORD-105: Cancelled` override is ignored while a legitimate `ORD-103: Cancelled` transition is preserved.

---

## What Would Break First at 50 Concurrent Calls (and How I'd Fix It)

1. **Provider Rate Limits & Tail Latency (breaks first):** 50 simultaneous users trigger overlapping STT, LLM, and TTS bursts against free-tier RPM/TPM limits (especially Sarvam/Deepgram/Groq), causing 429s and >4s replies.
   - *Fix:* Upgrade to paid concurrency tiers, add streaming TTS (first-byte audio playback instead of waiting for full WAV), add a request queue with graceful retry/fallback between Groq and Gemini, and cache repeated TTS phrases (greeting, silence check-in, standard policy lines).
2. **State & Persistence:** Browser `localStorage` doesn't share history or cancelled orders across devices or multiple managers.
   - *Fix:* Move orders, tool audit logs, and call records to Postgres (e.g., Supabase) with atomic row-level updates (`WHERE order_id = $1 AND status = 'Processing'`) to prevent double-cancellation race conditions.
3. **Browser Audio/VAD Reliability:** `ScriptProcessorNode` is deprecated on the main thread and can stutter on low-end laptops under heavy tab load.
   - *Fix:* Migrate capture to an `AudioWorkletNode` and pair with a dedicated WebRTC/LiveKit media server for full-duplex sub-800ms latency.
