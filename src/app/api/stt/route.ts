import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const start = Date.now();
  try {
    const formData = await req.formData();
    const audioFile = formData.get("audio");
    const language = String(formData.get("language") ?? "Auto-detect");

    if (!audioFile || !(audioFile instanceof Blob) || audioFile.size === 0) {
      return NextResponse.json({ error: "No audio clip received." }, { status: 400 });
    }

    const deepgramKey = process.env.DEEPGRAM_API_KEY?.trim();
    const groqKey = process.env.GROQ_API_KEY?.trim();

    if (deepgramKey) {
      const result = await transcribeWithDeepgram(audioFile, deepgramKey, language);
      return NextResponse.json({
        transcript: result.transcript,
        provider: "deepgram",
        sttMs: Date.now() - start,
      });
    }

    if (groqKey) {
      const result = await transcribeWithGroq(audioFile, groqKey, language);
      return NextResponse.json({
        transcript: result.transcript,
        provider: "groq-whisper",
        sttMs: Date.now() - start,
      });
    }

    return NextResponse.json(
      {
        error: "No server STT provider configured (DEEPGRAM_API_KEY or GROQ_API_KEY).",
        code: "STT_UNCONFIGURED",
      },
      { status: 503 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Speech-to-text request failed.";
    return NextResponse.json({ error: message, code: "STT_ERROR" }, { status: 502 });
  }
}

async function transcribeWithDeepgram(
  audioBlob: Blob,
  apiKey: string,
  language: string
): Promise<{ transcript: string }> {
  const params = new URLSearchParams({
    model: "nova-3",
    smart_format: "true",
    punctuate: "true",
  });

  if (language === "English") {
    params.set("language", "en-IN");
  } else if (language === "Hindi") {
    params.set("language", "hi");
  } else {
    // Auto-detect & Hinglish benefit greatly from Nova-3 multilingual code-switching
    params.set("language", "multi");
  }

  const audioBuffer = Buffer.from(await audioBlob.arrayBuffer());
  const contentType = audioBlob.type || "audio/wav";

  const response = await fetch(`https://api.deepgram.com/v1/listen?${params.toString()}`, {
    method: "POST",
    headers: {
      Authorization: `Token ${apiKey}`,
      "Content-Type": contentType,
    },
    body: audioBuffer,
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    // Fallback model if nova-3 is unavailable for the selected language on the account
    if (response.status === 400 && params.get("model") === "nova-3") {
      params.set("model", "nova-2");
      if (params.get("language") === "multi") {
        params.delete("language");
        params.set("detect_language", "true");
      }
      const retry = await fetch(`https://api.deepgram.com/v1/listen?${params.toString()}`, {
        method: "POST",
        headers: {
          Authorization: `Token ${apiKey}`,
          "Content-Type": contentType,
        },
        body: audioBuffer,
        signal: AbortSignal.timeout(12_000),
      });
      if (!retry.ok) {
        const retryDetail = await retry.text().catch(() => "");
        throw new Error(`Deepgram STT error (${retry.status}): ${retryDetail.slice(0, 200)}`);
      }
      const retryJson = await retry.json();
      const transcript =
        retryJson?.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ?? "";
      return { transcript };
    }
    throw new Error(`Deepgram STT error (${response.status}): ${detail.slice(0, 200)}`);
  }

  const data = await response.json();
  const transcript = data?.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ?? "";
  return { transcript };
}

async function transcribeWithGroq(
  audioBlob: Blob,
  apiKey: string,
  language: string
): Promise<{ transcript: string }> {
  const form = new FormData();
  const ext = audioBlob.type.includes("webm") ? "webm" : "wav";
  form.append("file", audioBlob, `utterance.${ext}`);
  form.append("model", "whisper-large-v3-turbo");
  form.append("temperature", "0");
  form.append(
    "prompt",
    "Aura Skincare customer support call in English, Hindi, or Hinglish. Common terms: ORD-101, ORD-102, ORD-103, ORD-104, ORD-105, ORD-106, Vitamin C Serum, Sunscreen, Green Tea Face Wash, Night Repair Cream, Skincare Gift Box, Rose Toner, BlueDart, Delhivery, COD, cancel, return, damaged."
  );

  if (language === "English") {
    form.append("language", "en");
  } else if (language === "Hindi") {
    form.append("language", "hi");
  }

  const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Groq Whisper STT error (${response.status}): ${detail.slice(0, 200)}`);
  }

  const data = await response.json();
  return { transcript: String(data?.text ?? "").trim() };
}
