import type { ProviderHealth } from "./types";

export function getProviderHealth(): ProviderHealth {
  const hasDeepgram = Boolean(process.env.DEEPGRAM_API_KEY?.trim());
  const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasSarvam = Boolean(process.env.SARVAM_API_KEY?.trim());
  const hasCartesia = Boolean(process.env.CARTESIA_API_KEY?.trim());

  const stt: ProviderHealth["stt"] = hasDeepgram
    ? "deepgram"
    : hasGroq
      ? "groq-whisper"
      : "browser";

  const llm: ProviderHealth["llm"] = hasGroq
    ? "groq"
    : hasGemini
      ? "gemini"
      : "unconfigured";

  const tts: ProviderHealth["tts"] = hasSarvam
    ? "sarvam"
    : hasCartesia
      ? "cartesia"
      : "browser";

  const missingKeys: string[] = [];
  const notes: string[] = [];

  if (!hasDeepgram && !hasGroq) {
    missingKeys.push("DEEPGRAM_API_KEY (or GROQ_API_KEY for Whisper STT)");
    notes.push("STT is using Chrome Web Speech API fallback. Add DEEPGRAM_API_KEY or GROQ_API_KEY for higher accuracy on Hinglish.");
  }

  if (!hasGroq && !hasGemini) {
    missingKeys.push("GROQ_API_KEY (or GEMINI_API_KEY)");
    notes.push("No LLM key configured on the server. Calls will show a clear error until GROQ_API_KEY or GEMINI_API_KEY is added to .env.local.");
  }

  if (!hasSarvam && !hasCartesia) {
    missingKeys.push("SARVAM_API_KEY (or CARTESIA_API_KEY)");
    notes.push("TTS is using browser SpeechSynthesis fallback (supports live speed slider 0.7x–1.3x). Add SARVAM_API_KEY for natural Indian English & Hinglish voices.");
  }

  return { stt, llm, tts, missingKeys, notes };
}
