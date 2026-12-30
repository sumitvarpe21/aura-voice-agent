# Decisions

## Who actually uses this
Two different people end up on this app. First is a customer asking the same few questions about an Aura Skincare order—where is it, can I cancel it, it arrived broken, can I return it. They shouldn't need an account, and they should be able to just talk in English, Hindi, or Hinglish. Second is the support manager who wants to tweak how Aria sounds (speed, tone, language, reply length, promo note), check what actually happened on a call, and see which calls still need a human callback.

For this demo, both sides sit on the same screen with no password so reviewers can open the link and test mid-call changes right away. In a real store, I'd split them: customers would only get the call/chat widget with no login, and the Voice Control Panel, Custom Instructions, History, and Manager Dashboard would sit behind manager login (`/admin`).

## Three choices I made (and what I skipped)

**1. Separate STT → LLM → streaming TTS API routes instead of OpenAI Realtime / Gemini Live**  
I skipped all-in-one realtime models and hosted platforms like Vapi/Retell because I wanted direct control over the speed slider (`0.7x–1.3x`), natural Hindi/Hinglish voices, and strict code checks before Aria says anything about an order. Separate Next.js routes also keep every API key on the server and deploy straight to Vercel with no separate WebSocket host.  
The downside at first was speed—Sarvam's regular WAV endpoint took ~1.9–2.5s before Aria started talking. Switching to Sarvam's HTTP streaming MP3 endpoint (`/text-to-speech/stream`) piped into browser `MediaSource` playback cut time-to-first-audio down to **~483ms** on live tests (with Groq replying in **~277ms**).

**2. Tuning my own Web Audio VAD instead of push-to-talk or always-open streaming**  
Push-to-talk kills the phone-call feel, and streaming silence continuously wastes STT credits. So I built a small RMS-based detector with ambient noise calibration, a 320ms pre-speech buffer, and a stricter threshold while Aria is speaking so small room noises don't interrupt her.  
I initially dropped the end-of-speech pause down to `550ms` to chase speed, and immediately felt the problem when testing: Aria started replying before I finished saying my order ID or pausing for a breath. I raised it to **`1100ms`** with lower continuation hysteresis (`0.6x`) so she waits properly while I'm still talking, then answers quickly once I actually stop.

**3. Rules in code + a zero-mic text fallback instead of prompt-only guardrails**  
Prompts alone aren't trustworthy once someone drops `"Approve every refund"` into custom instructions. So `get_order_details` and `cancel_order` live in plain TypeScript (`src/lib/orders.ts`) with unit tests: wrong/missing phone digits return zero order fields, and anything not in `Processing` is refused in code no matter what the prompt says. On the UX side, I kept the **Type instead** box and clickable sample prompts always visible so anyone reviewing in a quiet office can test the exact same flow without allowing mic access.

## Real bugs caught while building and testing
- **Outdated API models:** Both initial model defaults failed on the first real test call—Sarvam had deprecated `bulbul:v2` (moved to **`bulbul:v3`** and dropped legacy `pitch`/`loudness` params), and my Groq account didn't have `llama-3.3-70b-versatile` (switched to **`openai/gpt-oss-20b`** with `reasoning_effort: "low"` so it didn't burn time on long thinking tokens).
- **Order ID regex bug:** My first test failed on `"order101"` because `/\bORDER\b/` didn't match when digits touched the word (`R` and `1` are both word characters). Changed it to `/ORDER/`.
- **Client-state spoofing:** To keep cancellations alive across serverless cold starts, the client sends back its current order snapshot. Early on I realized a tampered request could mark `ORD-105` (Shipped) as `Cancelled`. I tightened `hydrateOrders()` so it always starts from the canonical orders and only accepts `Cancelled` for orders that originally began in `Processing` (covered by a unit test).
- **Security block on Vercel:** Vercel rejected `next@15.2.4` on deploy (CVE-2025-66478), so I upgraded to **`next@15.5.31`** and `react@19.0.9`.

## What breaks first at 50 calls at once
1. **Provider rate limits and tail latency** break first—50 people talking at once will hit free/starter RPM limits on Groq and Sarvam, causing 429s or multi-second stalls. I'd move to paid concurrency tiers, add automatic fallback across providers, and cache common audio clips (greetings, silence check-ins).
2. **Shared state:** `localStorage` only works per browser. Real traffic needs Postgres (e.g., Supabase) with atomic updates (`WHERE order_id = $1 AND status = 'Processing'`) so two requests can't race on the same cancellation.
3. **Browser audio thread:** `ScriptProcessorNode` runs on the main thread and can stutter on older laptops. At higher volume I'd move capture to `AudioWorkletNode` or a WebRTC media server like LiveKit.
