import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { CARTESIA_VOICE_MAP, VOICE_OPTIONS } from "@/lib/mock-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TtsRequestSchema = z.object({
  text: z.string().min(1).max(1200),
  voiceId: z.string().default("aria-warm"),
  speed: z.number().min(0.6).max(1.5).default(1.0),
  language: z.enum(["English", "Hindi", "Hinglish"]).default("English"),
});

export async function POST(req: NextRequest) {
  const start = Date.now();
  try {
    const raw = await req.json();
    const parsed = TtsRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid TTS payload." }, { status: 400 });
    }

    const { text, voiceId, speed, language } = parsed.data;
    const sarvamKey = process.env.SARVAM_API_KEY?.trim();
    const cartesiaKey = process.env.CARTESIA_API_KEY?.trim();

    if (sarvamKey) {
      const audioBuffer = await synthesizeWithSarvam({
        apiKey: sarvamKey,
        model: process.env.SARVAM_TTS_MODEL?.trim() || "bulbul:v2",
        text,
        voiceId,
        speed,
        language,
      });

      return new NextResponse(new Uint8Array(audioBuffer), {
        status: 200,
        headers: {
          "Content-Type": "audio/wav",
          "Cache-Control": "no-store",
          "X-TTS-Provider": "sarvam",
          "X-TTS-Ms": String(Date.now() - start),
        },
      });
    }

    if (cartesiaKey) {
      const audioBuffer = await synthesizeWithCartesia({
        apiKey: cartesiaKey,
        model: process.env.CARTESIA_TTS_MODEL?.trim() || "sonic-2",
        text,
        voiceId,
        speed,
        language,
      });

      return new NextResponse(new Uint8Array(audioBuffer), {
        status: 200,
        headers: {
          "Content-Type": "audio/wav",
          "Cache-Control": "no-store",
          "X-TTS-Provider": "cartesia",
          "X-TTS-Ms": String(Date.now() - start),
        },
      });
    }

    return NextResponse.json(
      {
        error: "No server TTS provider configured (SARVAM_API_KEY or CARTESIA_API_KEY).",
        code: "TTS_UNCONFIGURED",
      },
      { status: 503 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Text-to-speech synthesis failed.";
    return NextResponse.json({ error: message, code: "TTS_ERROR" }, { status: 502 });
  }
}

async function synthesizeWithSarvam(params: {
  apiKey: string;
  model: string;
  text: string;
  voiceId: string;
  speed: number;
  language: "English" | "Hindi" | "Hinglish";
}): Promise<Buffer> {
  const voice = VOICE_OPTIONS.find((v) => v.id === params.voiceId) ?? VOICE_OPTIONS[0];
  // Sarvam handles Devanagari + Hinglish gracefully with hi-IN, and pure English with en-IN
  const hasDevanagari = /[\u0900-\u097F]/.test(params.text);
  const targetLanguageCode =
    params.language === "Hindi" || hasDevanagari ? "hi-IN" : "en-IN";

  // Sarvam supports pace from 0.5 to 2.0 (for v2; 0.3 to 3.0 for v1)
  const clampedPace = Math.max(0.5, Math.min(2.0, Number(params.speed.toFixed(2))));

  const response = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": params.apiKey,
    },
    body: JSON.stringify({
      inputs: [params.text.slice(0, 500)],
      target_language_code: targetLanguageCode,
      speaker: voice.providerVoiceId,
      pace: clampedPace,
      pitch: 0,
      loudness: 1.4,
      speech_sample_rate: 22050,
      enable_preprocessing: true,
      model: params.model,
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Sarvam TTS error (${response.status}): ${detail.slice(0, 220)}`);
  }

  const data = await response.json();
  const base64Audio = data?.audios?.[0];
  if (!base64Audio || typeof base64Audio !== "string") {
    throw new Error("Sarvam TTS did not return audio data.");
  }

  return Buffer.from(base64Audio, "base64");
}

async function synthesizeWithCartesia(params: {
  apiKey: string;
  model: string;
  text: string;
  voiceId: string;
  speed: number;
  language: "English" | "Hindi" | "Hinglish";
}): Promise<Buffer> {
  const cartesiaVoice =
    CARTESIA_VOICE_MAP[params.voiceId] ?? Object.values(CARTESIA_VOICE_MAP)[0];
  const hasDevanagari = /[\u0900-\u097F]/.test(params.text);
  const lang = params.language === "Hindi" || hasDevanagari ? "hi" : "en";

  const clampedSpeed = Math.max(0.6, Math.min(1.5, Number(params.speed.toFixed(2))));

  const response = await fetch("https://api.cartesia.ai/tts/bytes", {
    method: "POST",
    headers: {
      "X-API-Key": params.apiKey,
      "Cartesia-Version": "2024-11-13",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model_id: params.model,
      transcript: params.text,
      voice: {
        mode: "id",
        id: cartesiaVoice,
        __experimental_controls: {
          speed: clampedSpeed,
        },
      },
      output_format: {
        container: "wav",
        encoding: "pcm_s16le",
        sample_rate: 24000,
      },
      language: lang,
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Cartesia TTS error (${response.status}): ${detail.slice(0, 220)}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
