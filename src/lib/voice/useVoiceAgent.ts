"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { buildFallbackCallRecord } from "../call-analytics";
import { cloneInitialOrders, DEFAULT_VOICE_SETTINGS, VOICE_OPTIONS } from "../mock-data";
import { detectLanguageFromText } from "../prompt";
import type {
  CallStatus,
  ChatApiResponse,
  ChatTurnMessage,
  HumanHandoffPayload,
  Order,
  ProviderHealth,
  StoredCall,
  ToolCallRecord,
  TranscriptEntry,
  VoiceSettings,
} from "../types";
import { computeRms, encodeWavFromChunks } from "./wav-encoder";

const STORAGE_KEYS = {
  settings: "aura_aria_voice_settings_v1",
  orders: "aura_aria_orders_v1",
  history: "aura_aria_call_history_v1",
};

const SILENCE_CHECK_IN_MS = 10_000;
const SILENCE_END_CALL_MS = 10_000;
const END_OF_SPEECH_HANGOVER_MS = 1100;
const MIN_UTTERANCE_MS = 280;
const MAX_UTTERANCE_MS = 25_000;

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  }
}

export function useVoiceAgent() {
  const [settings, setSettingsState] = useState<VoiceSettings>(DEFAULT_VOICE_SETTINGS);
  const [orders, setOrders] = useState<Order[]>(() => cloneInitialOrders());
  const [callHistory, setCallHistory] = useState<StoredCall[]>([]);
  const [health, setHealth] = useState<ProviderHealth | null>(null);

  const [callStatus, setCallStatus] = useState<CallStatus>("idle");
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [toolCalls, setToolCalls] = useState<ToolCallRecord[]>([]);
  const [handoff, setHandoff] = useState<HumanHandoffPayload | null>(null);
  const [lastCompletedCall, setLastCompletedCall] = useState<StoredCall | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [silenceWarningActive, setSilenceWarningActive] = useState(false);
  const [isTextMode, setIsTextMode] = useState(false);
  const [textModeSpeakEnabled, setTextModeSpeakEnabled] = useState(true);

  // Refs for instant access inside audio callbacks (ensures mid-call updates apply immediately!)
  const settingsRef = useRef<VoiceSettings>(settings);
  const ordersRef = useRef<Order[]>(orders);
  const healthRef = useRef<ProviderHealth | null>(health);
  const callStatusRef = useRef<CallStatus>(callStatus);
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const toolCallsRef = useRef<ToolCallRecord[]>([]);
  const handoffRef = useRef<HumanHandoffPayload | null>(null);
  const conversationRef = useRef<ChatTurnMessage[]>([]);
  const verifiedOrdersRef = useRef<Set<string>>(new Set());
  const callIdRef = useRef<string>("");
  const callStartedAtRef = useRef<string>("");
  const callActiveRef = useRef<boolean>(false);
  const textModeRef = useRef<boolean>(false);
  const textModeSpeakRef = useRef<boolean>(true);
  const callHistoryLengthRef = useRef<number>(0);

  // Audio / VAD refs
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  // VAD state refs
  const noiseFloorRef = useRef<number>(0.012);
  const calibrationSamplesRef = useRef<number[]>([]);
  const isSpeakingUserRef = useRef<boolean>(false);
  const speechFramesMsRef = useRef<number>(0);
  const silenceMsRef = useRef<number>(0);
  const utteranceStartRef = useRef<number>(0);
  const preBufferRef = useRef<Float32Array[]>([]);
  const utteranceChunksRef = useRef<Float32Array[]>([]);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceStageRef = useRef<0 | 1 | 2>(0);
  const isProcessingTurnRef = useRef<boolean>(false);
  const lastAriaSpeechEndRef = useRef<number>(0);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    healthRef.current = health;
  }, [health]);

  useEffect(() => {
    callStatusRef.current = callStatus;
  }, [callStatus]);

  useEffect(() => {
    callHistoryLengthRef.current = callHistory.length;
  }, [callHistory.length]);

  // Hydrate persisted state from localStorage on mount
  useEffect(() => {
    try {
      const savedSettings = localStorage.getItem(STORAGE_KEYS.settings);
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings) as Partial<VoiceSettings>;
        const merged: VoiceSettings = {
          ...DEFAULT_VOICE_SETTINGS,
          ...parsed,
          speed:
            typeof parsed.speed === "number"
              ? Math.max(0.7, Math.min(1.3, parsed.speed))
              : DEFAULT_VOICE_SETTINGS.speed,
        };
        setSettingsState(merged);
        settingsRef.current = merged;
      }

      const savedOrders = localStorage.getItem(STORAGE_KEYS.orders);
      if (savedOrders) {
        const parsedOrders = JSON.parse(savedOrders) as Order[];
        if (Array.isArray(parsedOrders) && parsedOrders.length === 6) {
          setOrders(parsedOrders);
          ordersRef.current = parsedOrders;
        }
      }

      const savedHistory = localStorage.getItem(STORAGE_KEYS.history);
      if (savedHistory) {
        const parsedHistory = JSON.parse(savedHistory) as StoredCall[];
        if (Array.isArray(parsedHistory)) {
          setCallHistory(parsedHistory);
          callHistoryLengthRef.current = parsedHistory.length;
        }
      }
    } catch {
      // Ignore corrupt localStorage gracefully
    }

    fetch("/api/health")
      .then((res) => res.json())
      .then((data: ProviderHealth) => {
        setHealth(data);
        healthRef.current = data;
      })
      .catch(() => {
        // Non-fatal
      });
  }, []);

  const updateSettings = useCallback((patch: Partial<VoiceSettings>) => {
    setSettingsState((prev) => {
      const next: VoiceSettings = { ...prev, ...patch };
      settingsRef.current = next;
      try {
        localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      // Adjust currently playing audio speed live if user drags slider while Aria is talking
      if (typeof patch.speed === "number" && activeAudioRef.current) {
        activeAudioRef.current.playbackRate = Math.max(0.7, Math.min(1.3, patch.speed));
      }
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => {
    setSettingsState(DEFAULT_VOICE_SETTINGS);
    settingsRef.current = DEFAULT_VOICE_SETTINGS;
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(DEFAULT_VOICE_SETTINGS));
    } catch {
      // ignore
    }
  }, []);

  const persistOrders = useCallback((nextOrders: Order[]) => {
    setOrders(nextOrders);
    ordersRef.current = nextOrders;
    try {
      localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(nextOrders));
    } catch {
      // ignore
    }
  }, []);

  const resetDemoOrders = useCallback(() => {
    const fresh = cloneInitialOrders();
    persistOrders(fresh);
  }, [persistOrders]);

  const persistHistory = useCallback((nextHistory: StoredCall[]) => {
    setCallHistory(nextHistory);
    callHistoryLengthRef.current = nextHistory.length;
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(nextHistory));
    } catch {
      // ignore
    }
  }, []);

  const loadSampleCalls = useCallback(
    (samples: StoredCall[]) => {
      const existingIds = new Set(callHistory.map((c) => c.record.call_id));
      const merged = [...samples.filter((s) => !existingIds.has(s.record.call_id)), ...callHistory];
      persistHistory(merged);
    },
    [callHistory, persistHistory]
  );

  const clearCallHistory = useCallback(() => {
    persistHistory([]);
    setLastCompletedCall(null);
  }, [persistHistory]);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const stopActivePlayback = useCallback((markInterrupted = false) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (activeAudioRef.current) {
      activeAudioRef.current.onended = null;
      activeAudioRef.current.onerror = null;
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (markInterrupted) {
      setTranscript((prev) => {
        if (prev.length === 0) return prev;
        const next = [...prev];
        for (let i = next.length - 1; i >= 0; i--) {
          if (next[i].role === "aria") {
            next[i] = { ...next[i], interrupted: true };
            break;
          }
        }
        transcriptRef.current = next;
        return next;
      });
    }
  }, []);

  const teardownAudioPipeline = useCallback(() => {
    clearSilenceTimer();
    stopActivePlayback(false);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    if (processorNodeRef.current) {
      processorNodeRef.current.onaudioprocess = null;
      processorNodeRef.current.disconnect();
      processorNodeRef.current = null;
    }
    if (sourceNodeRef.current) {
      sourceNodeRef.current.disconnect();
      sourceNodeRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setMicLevel(0);
    setSilenceWarningActive(false);
    isSpeakingUserRef.current = false;
    isProcessingTurnRef.current = false;
  }, [clearSilenceTimer, stopActivePlayback]);

  // Ref-forwarded endCall so silence timer can cleanly end the call
  const endCallRef = useRef<(endedBySilence?: boolean) => Promise<void>>(async () => {});

  const appendTranscript = useCallback((entry: TranscriptEntry) => {
    const next = [...transcriptRef.current, entry];
    transcriptRef.current = next;
    setTranscript(next);
  }, []);

  /** Speaks text via /api/tts (Sarvam/Cartesia) with live speed control, or falls back to Web SpeechSynthesis */
  const speakText = useCallback(
    async (
      text: string,
      language: "English" | "Hindi" | "Hinglish",
      options?: { isPreview?: boolean; voiceIdOverride?: string }
    ): Promise<{ ttsMs: number; provider: string }> => {
      const currentSettings = settingsRef.current;
      const targetVoiceId = options?.voiceIdOverride ?? currentSettings.voiceId;
      const targetSpeed = Math.max(0.7, Math.min(1.3, currentSettings.speed));
      const start = Date.now();

      // Use browser SpeechSynthesis directly if server TTS is explicitly unconfigured
      const useBrowserDirectly = healthRef.current?.tts === "browser";
      if (!useBrowserDirectly) {
        try {
          const controller = new AbortController();
          if (!options?.isPreview) abortControllerRef.current = controller;

          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text,
              voiceId: targetVoiceId,
              speed: targetSpeed,
              language,
            }),
            signal: controller.signal,
          });

          if (res.ok) {
            const ttsProvider = res.headers.get("X-TTS-Provider") || "tts";
            const contentType = res.headers.get("Content-Type") || "audio/mpeg";
            let ttsMs = Date.now() - start;

            await playTtsResponse(res, contentType, () => {
              ttsMs = Date.now() - start;
            });
            return { ttsMs, provider: ttsProvider };
          }

          // If TTS key missing or error, inform clearly and fall back to browser voice
          if (res.status === 503) {
            setWarning("Server TTS key not set — using browser voice fallback.");
          } else {
            const errData = await res.json().catch(() => ({}));
            setWarning(
              `TTS provider issue (${errData?.error || res.status}) — using browser voice fallback.`
            );
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return { ttsMs: Date.now() - start, provider: "aborted" };
          }
          setWarning("Voice provider unreachable — using browser voice fallback.");
        }
      }

      // Browser SpeechSynthesis fallback (still gives clearly audible speed changes!)
      await speakWithBrowserSynthesis(text, targetSpeed, language, targetVoiceId);
      return { ttsMs: Date.now() - start, provider: "browser" };
    },
    []
  );

  /**
   * Streams MP3 chunks directly into MediaSource so Aria starts speaking on the
   * VERY FIRST chunk (~440ms TTFB) instead of waiting for the full audio file.
   * Falls back cleanly to blob playback for WAV or browsers without MSE audio/mpeg.
   */
  const playTtsResponse = (
    res: Response,
    contentType: string,
    onFirstAudio?: () => void
  ): Promise<void> => {
    const canStreamMse =
      typeof window !== "undefined" &&
      "MediaSource" in window &&
      contentType.includes("mpeg") &&
      res.body !== null &&
      MediaSource.isTypeSupported("audio/mpeg");

    if (!canStreamMse) {
      return res.blob().then((blob) => {
        onFirstAudio?.();
        return playAudioBlob(blob, 1.0);
      });
    }

    return new Promise((resolve) => {
      const mediaSource = new MediaSource();
      const url = URL.createObjectURL(mediaSource);
      activeAudioUrlRef.current = url;
      const audio = new Audio(url);
      audio.playbackRate = 1.0;
      activeAudioRef.current = audio;

      let settled = false;
      let firedFirstAudio = false;
      let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;

      const finish = () => {
        if (settled) return;
        settled = true;
        if (reader) {
          reader.cancel().catch(() => {});
          reader = null;
        }
        if (activeAudioUrlRef.current === url) {
          URL.revokeObjectURL(url);
          activeAudioUrlRef.current = null;
        }
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
        }
        lastAriaSpeechEndRef.current = Date.now();
        resolve();
      };

      audio.onended = finish;
      audio.onerror = finish;

      mediaSource.addEventListener(
        "sourceopen",
        async () => {
          let sourceBuffer: SourceBuffer;
          try {
            sourceBuffer = mediaSource.addSourceBuffer("audio/mpeg");
          } catch {
            finish();
            return;
          }

          const queue: Uint8Array[] = [];
          let streamDone = false;

          const pump = () => {
            if (settled || sourceBuffer.updating) return;
            if (queue.length > 0) {
              const nextChunk = queue.shift()!;
              try {
                sourceBuffer.appendBuffer(new Uint8Array(nextChunk));
                if (!firedFirstAudio) {
                  firedFirstAudio = true;
                  onFirstAudio?.();
                  audio.play().catch(finish);
                }
              } catch {
                finish();
              }
            } else if (streamDone && mediaSource.readyState === "open") {
              try {
                mediaSource.endOfStream();
              } catch {
                // ignore
              }
            }
          };

          sourceBuffer.addEventListener("updateend", pump);

          reader = res.body!.getReader();
          try {
            while (!settled) {
              const { value, done } = await reader.read();
              if (done) {
                streamDone = true;
                pump();
                break;
              }
              if (value && value.byteLength > 0) {
                queue.push(value);
                pump();
              }
            }
          } catch {
            // Aborted due to barge-in or hangup
            if (mediaSource.readyState === "open") {
              try {
                mediaSource.endOfStream();
              } catch {
                // ignore
              }
            }
          }
        },
        { once: true }
      );
    });
  };

  const playAudioBlob = (blob: Blob, playbackRate = 1.0): Promise<void> => {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      activeAudioUrlRef.current = url;
      const audio = new Audio(url);
      audio.playbackRate = playbackRate;
      activeAudioRef.current = audio;

      const finish = () => {
        if (activeAudioUrlRef.current === url) {
          URL.revokeObjectURL(url);
          activeAudioUrlRef.current = null;
        }
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
        }
        lastAriaSpeechEndRef.current = Date.now();
        resolve();
      };

      audio.onended = finish;
      audio.onerror = finish;
      audio.play().catch(finish);
    });
  };

  const speakWithBrowserSynthesis = (
    text: string,
    speed: number,
    language: "English" | "Hindi" | "Hinglish",
    voiceId: string
  ): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        resolve();
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = Math.max(0.7, Math.min(1.3, speed));
      utterance.lang =
        language === "Hindi" || /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";

      // Pick distinct browser voices so previewing different options sounds distinct
      const voices = window.speechSynthesis.getVoices();
      const preferredPitch =
        voiceId === "aria-warm" ? 1.05 : voiceId === "aria-clear" ? 0.96 : 1.12;
      utterance.pitch = preferredPitch;

      const matching = voices.filter((v) =>
        utterance.lang === "hi-IN"
          ? v.lang.toLowerCase().startsWith("hi")
          : v.lang.toLowerCase().startsWith("en-in") || v.lang.toLowerCase().startsWith("en")
      );
      if (matching.length > 0) {
        const idx = voiceId === "aria-warm" ? 0 : voiceId === "aria-clear" ? 1 : 2;
        utterance.voice = matching[idx % matching.length];
      }

      const done = () => {
        lastAriaSpeechEndRef.current = Date.now();
        resolve();
      };
      utterance.onend = done;
      utterance.onerror = done;
      window.speechSynthesis.speak(utterance);
    });
  };

  const scheduleSilenceTimer = useCallback(() => {
    clearSilenceTimer();
    if (!callActiveRef.current) return;

    const timeoutMs = silenceStageRef.current === 0 ? SILENCE_CHECK_IN_MS : SILENCE_END_CALL_MS;
    silenceTimerRef.current = setTimeout(async () => {
      if (!callActiveRef.current || isProcessingTurnRef.current || isSpeakingUserRef.current) return;
      if (callStatusRef.current !== "listening") return;

      const activeLang =
        settingsRef.current.language === "Auto-detect"
          ? detectLanguageFromText(transcriptRef.current[transcriptRef.current.length - 1]?.text ?? "")
          : settingsRef.current.language;

      if (silenceStageRef.current === 0) {
        silenceStageRef.current = 1;
        setSilenceWarningActive(true);
        const checkIn =
          activeLang === "Hindi"
            ? "क्या आप अभी भी कॉल पर हैं? मैं आपके ऑर्डर में मदद करने के लिए यहाँ हूँ।"
            : activeLang === "Hinglish"
              ? "Kya aap abhi bhi line par hain? Main aapke Aura Skincare order mein help karne ke liye yahin hoon."
              : "Are you still there? I'm right here whenever you're ready to continue.";

        setCallStatus("speaking");
        callStatusRef.current = "speaking";
        appendTranscript({
          id: `aria_${Date.now()}`,
          role: "aria",
          text: checkIn,
          timestamp: new Date().toISOString(),
          toneUsed: settingsRef.current.tone,
          speedUsed: settingsRef.current.speed,
        });
        await speakText(checkIn, activeLang);

        if (callActiveRef.current) {
          setCallStatus("listening");
          callStatusRef.current = "listening";
          scheduleSilenceTimer();
        }
      } else {
        silenceStageRef.current = 2;
        const goodbye =
          activeLang === "Hindi"
            ? "लगता है आप अभी व्यस्त हैं। मैं कॉल समाप्त कर रही हूँ। Aura Skincare से संपर्क करने के लिए धन्यवाद!"
            : activeLang === "Hinglish"
              ? "Lagta hai aap abhi busy hain. Main call end kar rahi hoon — jab bhi zaroorat ho, wapas call kar lijiyega. Thank you for choosing Aura Skincare!"
              : "It sounds like you stepped away, so I'll end the call for now. Feel free to call back anytime — thank you for calling Aura Skincare!";

        setCallStatus("speaking");
        callStatusRef.current = "speaking";
        appendTranscript({
          id: `aria_${Date.now()}`,
          role: "aria",
          text: goodbye,
          timestamp: new Date().toISOString(),
          toneUsed: settingsRef.current.tone,
          speedUsed: settingsRef.current.speed,
        });
        await speakText(goodbye, activeLang);
        await endCallRef.current(true);
      }
    }, timeoutMs);
  }, [appendTranscript, clearSilenceTimer, speakText]);

  const processUserUtterance = useCallback(
    async (userText: string, sttMs = 0, turnStartTime?: number) => {
      const cleaned = userText.trim();
      if (!cleaned || !callActiveRef.current) return;

      clearSilenceTimer();
      setSilenceWarningActive(false);
      silenceStageRef.current = 0;
      isProcessingTurnRef.current = true;
      setError(null);

      const overallStart = turnStartTime ?? Date.now();
      const currentSettings = settingsRef.current;

      appendTranscript({
        id: `cust_${Date.now()}`,
        role: "customer",
        text: cleaned,
        timestamp: new Date().toISOString(),
        sttMs: sttMs > 0 ? sttMs : undefined,
      });

      conversationRef.current = [
        ...conversationRef.current,
        { role: "user", content: cleaned },
      ];

      setCallStatus("thinking");
      callStatusRef.current = "thinking";

      try {
        const controller = new AbortController();
        abortControllerRef.current = controller;

        const chatRes = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: conversationRef.current,
            settings: currentSettings,
            ordersSnapshot: ordersRef.current.map((o) => ({
              order_id: o.order_id,
              status: o.status,
              notes: o.notes,
            })),
            verifiedOrderIds: Array.from(verifiedOrdersRef.current),
          }),
          signal: controller.signal,
        });

        if (!chatRes.ok) {
          const errJson = await chatRes.json().catch(() => ({}));
          throw new Error(errJson?.error || `Server error (${chatRes.status})`);
        }

        const data = (await chatRes.json()) as ChatApiResponse;
        if (!callActiveRef.current) return;

        // Sync real order updates (e.g., ORD-103 -> Cancelled)
        if (Array.isArray(data.updatedOrders) && data.updatedOrders.length > 0) {
          persistOrders(data.updatedOrders);
        }
        if (Array.isArray(data.verifiedOrderIds)) {
          verifiedOrdersRef.current = new Set(data.verifiedOrderIds);
        }
        if (data.toolCalls && data.toolCalls.length > 0) {
          const mergedTools = [...toolCallsRef.current, ...data.toolCalls];
          toolCallsRef.current = mergedTools;
          setToolCalls(mergedTools);
        }
        if (data.handoff) {
          handoffRef.current = data.handoff;
          setHandoff(data.handoff);
        }

        conversationRef.current = [
          ...conversationRef.current,
          { role: "assistant", content: data.reply },
        ];

        // Stream TTS immediately — Aria starts speaking on the VERY FIRST chunk (~440ms TTFB)
        setCallStatus("speaking");
        callStatusRef.current = "speaking";

        const ttsStart = Date.now();
        let ttsMs = 0;
        let recordedEntry = false;

        const recordAriaReply = (firstAudioTtsMs: number) => {
          if (recordedEntry || !callActiveRef.current) return;
          recordedEntry = true;
          ttsMs = firstAudioTtsMs;
          const responseTimeMs = Date.now() - overallStart;
          appendTranscript({
            id: `aria_${Date.now()}`,
            role: "aria",
            text: data.reply,
            timestamp: new Date().toISOString(),
            responseTimeMs,
            sttMs: sttMs > 0 ? sttMs : undefined,
            llmMs: data.llmMs,
            ttsMs: ttsMs > 0 ? ttsMs : undefined,
            toolCalls: data.toolCalls.length > 0 ? data.toolCalls : undefined,
            toneUsed: currentSettings.tone,
            speedUsed: currentSettings.speed,
          });
        };

        if (textModeRef.current && !textModeSpeakRef.current) {
          // Muted text mode: skip TTS playback & silence timer
          recordAriaReply(0);
          isProcessingTurnRef.current = false;
          if (callActiveRef.current) {
            setCallStatus("listening");
            callStatusRef.current = "listening";
          }
          return;
        }

        const useBrowserDirectly = healthRef.current?.tts === "browser";
        let usedServerTts = false;
        if (!useBrowserDirectly) {
          try {
            const ttsRes = await fetch("/api/tts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                text: data.reply,
                voiceId: settingsRef.current.voiceId,
                speed: Math.max(0.7, Math.min(1.3, settingsRef.current.speed)),
                language: data.detectedLanguage,
              }),
              signal: controller.signal,
            });
            if (ttsRes.ok) {
              usedServerTts = true;
              const contentType = ttsRes.headers.get("Content-Type") || "audio/mpeg";
              isProcessingTurnRef.current = false;
              await playTtsResponse(ttsRes, contentType, () => {
                recordAriaReply(Date.now() - ttsStart);
              });
            } else if (ttsRes.status === 503) {
              setWarning("Server TTS key not set — using browser voice fallback.");
            }
          } catch (ttsErr) {
            if (ttsErr instanceof DOMException && ttsErr.name === "AbortError") {
              isProcessingTurnRef.current = false;
              return;
            }
            setWarning("Voice provider unavailable — using browser voice fallback.");
          }
        }

        if (!callActiveRef.current) {
          isProcessingTurnRef.current = false;
          return;
        }

        if (!usedServerTts) {
          recordAriaReply(0);
          isProcessingTurnRef.current = false;
          await speakWithBrowserSynthesis(
            data.reply,
            settingsRef.current.speed,
            data.detectedLanguage,
            settingsRef.current.voiceId
          );
        } else if (!recordedEntry) {
          recordAriaReply(Date.now() - ttsStart);
        }

        if (callActiveRef.current && callStatusRef.current === "speaking") {
          setCallStatus("listening");
          callStatusRef.current = "listening";
          if (!textModeRef.current) {
            scheduleSilenceTimer();
          }
        }
      } catch (err) {
        isProcessingTurnRef.current = false;
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const message =
          err instanceof Error ? err.message : "Could not reach the voice agent server.";
        setError(message);
        if (callActiveRef.current) {
          setCallStatus("listening");
          callStatusRef.current = "listening";
          scheduleSilenceTimer();
        }
      }
    },
    [appendTranscript, clearSilenceTimer, persistOrders, scheduleSilenceTimer]
  );

  const transcribeAndRespond = useCallback(
    async (chunks: Float32Array[], sampleRate: number) => {
      if (!callActiveRef.current || isProcessingTurnRef.current) return;

      const utteranceEndTime = Date.now();
      const wavBlob = encodeWavFromChunks(chunks, sampleRate);
      if (wavBlob.size < 4000) return; // ignore tiny accidental blips

      setCallStatus("thinking");
      callStatusRef.current = "thinking";

      try {
        const form = new FormData();
        form.append("audio", wavBlob, "utterance.wav");
        form.append("language", settingsRef.current.language);

        const controller = new AbortController();
        abortControllerRef.current = controller;

        const sttRes = await fetch("/api/stt", {
          method: "POST",
          body: form,
          signal: controller.signal,
        });

        if (!sttRes.ok) {
          const errData = await sttRes.json().catch(() => ({}));
          if (errData?.code === "STT_UNCONFIGURED") {
            throw new Error(
              "Speech-to-text API key missing. Add DEEPGRAM_API_KEY or GROQ_API_KEY in .env.local, or use Chrome Web Speech fallback."
            );
          }
          throw new Error(errData?.error || `STT error (${sttRes.status})`);
        }

        const sttData = await sttRes.json();
        const text = String(sttData?.transcript ?? "").trim();

        if (!text) {
          // Noise passed RMS check but contained no real speech
          if (callActiveRef.current) {
            setCallStatus("listening");
            callStatusRef.current = "listening";
            scheduleSilenceTimer();
          }
          return;
        }

        await processUserUtterance(text, Number(sttData?.sttMs ?? 0), utteranceEndTime);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        const msg = err instanceof Error ? err.message : "Speech recognition failed.";
        setError(msg);
        if (callActiveRef.current) {
          setCallStatus("listening");
          callStatusRef.current = "listening";
          scheduleSilenceTimer();
        }
      }
    },
    [processUserUtterance, scheduleSilenceTimer]
  );

  const startBrowserSpeechRecognition = useCallback(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(
        "No server STT key configured and this browser does not support Web Speech API. Please use Chrome or add DEEPGRAM_API_KEY / GROQ_API_KEY."
      );
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang =
      settingsRef.current.language === "Hindi" ? "hi-IN" : "en-IN";

    recognition.onresult = (event) => {
      if (!callActiveRef.current) return;
      const last = event.results[event.results.length - 1];
      const text = last?.[0]?.transcript?.trim() ?? "";
      if (!text) return;

      // Barge-in when customer speaks over Aria
      if (callStatusRef.current === "speaking") {
        stopActivePlayback(true);
        setCallStatus("listening");
        callStatusRef.current = "listening";
      }

      if (last.isFinal && !isProcessingTurnRef.current) {
        processUserUtterance(text, 0, Date.now());
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed") {
        setError("Microphone access is blocked. Please allow mic permission in Chrome and try again.");
      }
    };

    recognition.onend = () => {
      if (callActiveRef.current && healthRef.current?.stt === "browser") {
        try {
          recognition.start();
        } catch {
          // ignore already-started errors
        }
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      // ignore
    }
  }, [processUserUtterance, stopActivePlayback]);

  const startCall = useCallback(async () => {
    setError(null);
    setWarning(null);
    setLastCompletedCall(null);
    setTranscript([]);
    setToolCalls([]);
    setHandoff(null);
    transcriptRef.current = [];
    toolCallsRef.current = [];
    handoffRef.current = null;
    conversationRef.current = [];
    verifiedOrdersRef.current = new Set();
    silenceStageRef.current = 0;
    setSilenceWarningActive(false);
    textModeRef.current = false;
    setIsTextMode(false);

    const nextNumber = callHistoryLengthRef.current + 1;
    callIdRef.current = `CALL-${String(nextNumber).padStart(4, "0")}`;
    callStartedAtRef.current = new Date().toISOString();

    setCallStatus("connecting");
    callStatusRef.current = "connecting";

    // Reuse already-fetched health status so Start Call opens instantly
    if (!healthRef.current) {
      try {
        const hRes = await fetch("/api/health");
        if (hRes.ok) {
          const hData = (await hRes.json()) as ProviderHealth;
          setHealth(hData);
          healthRef.current = hData;
        }
      } catch {
        // Continue and let call show exact error if needed
      }
    }
    if (healthRef.current?.llm === "unconfigured") {
      setError(
        "No LLM API key configured on the server. Add GROQ_API_KEY (or GEMINI_API_KEY) to .env.local and restart the server."
      );
      setCallStatus("idle");
      callStatusRef.current = "idle";
      return;
    }

    // Request microphone access with acoustic echo cancellation + noise suppression
    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone API is unavailable. Open this page on HTTPS or localhost in Chrome.");
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError(
          "Microphone access is blocked. Click the lock/mic icon in your browser address bar, allow microphone access, and press Start Call again."
        );
      } else if (name === "NotFoundError") {
        setError("No microphone was detected on this device. Please connect a mic and try again.");
      } else {
        setError(err instanceof Error ? err.message : "Could not access microphone.");
      }
      setCallStatus("idle");
      callStatusRef.current = "idle";
      return;
    }

    streamRef.current = stream;
    callActiveRef.current = true;

    // Setup Web Audio VAD pipeline (for both mic level visualization AND server STT capture)
    const audioCtx = new AudioContext();
    audioCtxRef.current = audioCtx;
    const source = audioCtx.createMediaStreamSource(stream);
    sourceNodeRef.current = source;
    const processor = audioCtx.createScriptProcessor(2048, 1, 1);
    processorNodeRef.current = processor;

    calibrationSamplesRef.current = [];
    preBufferRef.current = [];
    utteranceChunksRef.current = [];
    isSpeakingUserRef.current = false;
    speechFramesMsRef.current = 0;
    silenceMsRef.current = 0;

    const useBrowserStt = healthRef.current?.stt === "browser";

    processor.onaudioprocess = (event) => {
      if (!callActiveRef.current) return;
      const inputData = event.inputBuffer.getChannelData(0);
      const rms = computeRms(inputData);
      const frameMs = (inputData.length / audioCtx.sampleRate) * 1000;

      // Update smoothed visual meter (~0 to 1)
      setMicLevel(Math.min(1, rms * 10));

      // Calibrate ambient noise floor during first ~500ms while quiet
      if (calibrationSamplesRef.current.length < 12) {
        calibrationSamplesRef.current.push(rms);
        const avgNoise =
          calibrationSamplesRef.current.reduce((s, v) => s + v, 0) /
          calibrationSamplesRef.current.length;
        noiseFloorRef.current = Math.max(0.008, Math.min(0.04, avgNoise));
        return;
      }

      if (useBrowserStt) return;

      const frameCopy = new Float32Array(inputData);
      const isAriaSpeaking = callStatusRef.current === "speaking";

      // Ignore brief post-playback tail echo
      const sinceAriaStopped = Date.now() - lastAriaSpeechEndRef.current;
      if (!isAriaSpeaking && sinceAriaStopped < 220 && !isSpeakingUserRef.current) {
        return;
      }

      // Higher threshold & longer sustained duration when Aria is speaking so light background noise never cuts her off!
      const speechThreshold = isAriaSpeaking
        ? Math.max(0.052, noiseFloorRef.current * 4.2)
        : Math.max(0.024, noiseFloorRef.current * 2.5);
      const requiredStartMs = isAriaSpeaking ? 300 : 130;

      if (!isSpeakingUserRef.current) {
        // Keep ~320ms pre-speech ring buffer so initial syllables aren't clipped
        preBufferRef.current.push(frameCopy);
        const maxPreFrames = Math.ceil((320 / frameMs));
        if (preBufferRef.current.length > maxPreFrames) {
          preBufferRef.current.shift();
        }

        if (rms > speechThreshold && !isProcessingTurnRef.current) {
          speechFramesMsRef.current += frameMs;
          if (speechFramesMsRef.current >= requiredStartMs) {
            isSpeakingUserRef.current = true;
            utteranceStartRef.current = Date.now();
            silenceMsRef.current = 0;
            utteranceChunksRef.current = [...preBufferRef.current, frameCopy];
            clearSilenceTimer();
            setSilenceWarningActive(false);
            silenceStageRef.current = 0;

            // True barge-in! Stop Aria immediately and listen to the caller
            if (isAriaSpeaking) {
              stopActivePlayback(true);
            }
            setCallStatus("listening");
            callStatusRef.current = "listening";
          }
        } else {
          speechFramesMsRef.current = Math.max(0, speechFramesMsRef.current - frameMs * 0.5);
          // Slowly adapt noise floor when idle
          if (callStatusRef.current === "listening" && rms < speechThreshold * 0.7) {
            noiseFloorRef.current = noiseFloorRef.current * 0.985 + Math.max(0.006, rms) * 0.015;
          }
        }
      } else {
        utteranceChunksRef.current.push(frameCopy);
        const utteranceDuration = Date.now() - utteranceStartRef.current;

        // Lower continuation hysteresis (0.6x) so softer trailing syllables & breaths don't prematurely end the turn
        if (rms < speechThreshold * 0.6) {
          silenceMsRef.current += frameMs;
        } else {
          silenceMsRef.current = 0;
        }

        if (silenceMsRef.current >= END_OF_SPEECH_HANGOVER_MS || utteranceDuration >= MAX_UTTERANCE_MS) {
          const capturedChunks = utteranceChunksRef.current;
          utteranceChunksRef.current = [];
          isSpeakingUserRef.current = false;
          speechFramesMsRef.current = 0;
          silenceMsRef.current = 0;

          if (utteranceDuration >= MIN_UTTERANCE_MS) {
            void transcribeAndRespond(capturedChunks, audioCtx.sampleRate);
          } else {
            scheduleSilenceTimer();
          }
        }
      }
    };

    source.connect(processor);
    // Keep ScriptProcessor alive without echoing mic to speakers
    const silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;
    processor.connect(silentGain);
    silentGain.connect(audioCtx.destination);

    if (useBrowserStt) {
      setWarning("Server STT key not set — using Chrome Web Speech API fallback.");
      startBrowserSpeechRecognition();
    }

    // Aria greets the caller warmly in their selected language
    const lang =
      settingsRef.current.language === "Auto-detect"
        ? "English"
        : settingsRef.current.language;
    const greeting =
      lang === "Hindi"
        ? "नमस्ते! मैं Aura Skincare की AI assistant, Aria हूँ। आज मैं आपकी क्या मदद कर सकती हूँ?"
        : lang === "Hinglish"
          ? "Hi! Main Aria hoon, Aura Skincare ki AI assistant. Aaj main aapke order mein kya help kar sakti hoon?"
          : settingsRef.current.tone === "Formal"
            ? "Good day, thank you for calling Aura Skincare. This is Aria, your AI assistant. How may I assist you today?"
            : "Hi! I'm Aria, the AI assistant for Aura Skincare. How can I help with your order today?";

    conversationRef.current = [{ role: "assistant", content: greeting }];
    setCallStatus("speaking");
    callStatusRef.current = "speaking";
    appendTranscript({
      id: `aria_greet_${Date.now()}`,
      role: "aria",
      text: greeting,
      timestamp: new Date().toISOString(),
      toneUsed: settingsRef.current.tone,
      speedUsed: settingsRef.current.speed,
    });

    await speakText(greeting, lang);

    if (callActiveRef.current) {
      setCallStatus("listening");
      callStatusRef.current = "listening";
      scheduleSilenceTimer();
    }
  }, [
    appendTranscript,
    clearSilenceTimer,
    scheduleSilenceTimer,
    speakText,
    startBrowserSpeechRecognition,
    stopActivePlayback,
    transcribeAndRespond,
  ]);

  const endCall = useCallback(
    async (endedBySilence = false) => {
      if (!callActiveRef.current && callStatusRef.current === "idle") return;
      callActiveRef.current = false;
      textModeRef.current = false;
      setIsTextMode(false);
      teardownAudioPipeline();
      setCallStatus("ended");
      callStatusRef.current = "ended";

      const endedAt = new Date().toISOString();
      const startedMs = new Date(callStartedAtRef.current || endedAt).getTime();
      const durationSec = Math.max(1, Math.round((new Date(endedAt).getTime() - startedMs) / 1000));

      const currentTranscript = transcriptRef.current;
      const currentTools = toolCallsRef.current;
      const currentHandoff = handoffRef.current;
      const currentSettings = settingsRef.current;
      const callId = callIdRef.current || `CALL-${String(callHistoryLengthRef.current + 1).padStart(4, "0")}`;

      const latencies = currentTranscript
        .filter((t) => t.role === "aria" && typeof t.responseTimeMs === "number")
        .map((t) => t.responseTimeMs!);
      const avgResponseTimeMs =
        latencies.length > 0
          ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
          : null;

      let record = buildFallbackCallRecord({
        callId,
        transcript: currentTranscript,
        toolCalls: currentTools,
        handoff: currentHandoff,
        voiceSettings: currentSettings,
        endedBySilence,
      });

      try {
        const res = await fetch("/api/summarize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            callId,
            transcript: currentTranscript,
            toolCalls: currentTools,
            handoff: currentHandoff,
            voiceSettings: currentSettings,
            endedBySilence,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.record) {
            record = data.record;
          }
        }
      } catch {
        // Fallback record already computed cleanly
      }

      const stored: StoredCall = {
        record,
        startedAt: callStartedAtRef.current || endedAt,
        endedAt,
        durationSec,
        avgResponseTimeMs,
        transcript: currentTranscript,
        toolCalls: currentTools,
        handoff: currentHandoff,
      };

      setLastCompletedCall(stored);
      setCallHistory((prev) => {
        const next = [stored, ...prev];
        callHistoryLengthRef.current = next.length;
        try {
          localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [teardownAudioPipeline]
  );

  useEffect(() => {
    endCallRef.current = endCall;
  }, [endCall]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      callActiveRef.current = false;
      teardownAudioPipeline();
    };
  }, [teardownAudioPipeline]);

  const sendTextTurn = useCallback(
    async (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      // Auto-start a lightweight text-only session (no mic permission required!)
      if (!callActiveRef.current) {
        setError(null);
        setWarning(null);
        setLastCompletedCall(null);
        setTranscript([]);
        setToolCalls([]);
        setHandoff(null);
        transcriptRef.current = [];
        toolCallsRef.current = [];
        handoffRef.current = null;
        conversationRef.current = [];
        verifiedOrdersRef.current = new Set();
        silenceStageRef.current = 0;
        setSilenceWarningActive(false);

        const nextNumber = callHistoryLengthRef.current + 1;
        callIdRef.current = `CALL-${String(nextNumber).padStart(4, "0")}`;
        callStartedAtRef.current = new Date().toISOString();
        callActiveRef.current = true;
        textModeRef.current = true;
        setIsTextMode(true);
        setCallStatus("listening");
        callStatusRef.current = "listening";
      }

      if (callStatusRef.current === "speaking") {
        stopActivePlayback(true);
      }
      await processUserUtterance(cleaned, 0, Date.now());
    },
    [processUserUtterance, stopActivePlayback]
  );

  const previewVoice = useCallback(
    async (voiceId: string) => {
      const voice = VOICE_OPTIONS.find((v) => v.id === voiceId) ?? VOICE_OPTIONS[0];
      stopActivePlayback(false);
      setPreviewingVoiceId(voiceId);
      try {
        await speakText(voice.sampleText, "English", {
          isPreview: true,
          voiceIdOverride: voiceId,
        });
      } finally {
        setPreviewingVoiceId((curr) => (curr === voiceId ? null : curr));
      }
    },
    [speakText, stopActivePlayback]
  );

  const toggleTextModeSpeak = useCallback(() => {
    setTextModeSpeakEnabled((prev) => {
      const next = !prev;
      textModeSpeakRef.current = next;
      if (!next && activeAudioRef.current) {
        stopActivePlayback(false);
      }
      return next;
    });
  }, [stopActivePlayback]);

  const dismissError = useCallback(() => setError(null), []);
  const dismissWarning = useCallback(() => setWarning(null), []);

  return {
    settings,
    updateSettings,
    resetSettings,
    orders,
    resetDemoOrders,
    callHistory,
    loadSampleCalls,
    clearCallHistory,
    health,
    callStatus,
    transcript,
    toolCalls,
    handoff,
    lastCompletedCall,
    error,
    warning,
    dismissError,
    dismissWarning,
    micLevel,
    previewingVoiceId,
    silenceWarningActive,
    isTextMode,
    textModeSpeakEnabled,
    toggleTextModeSpeak,
    startCall,
    endCall,
    sendTextTurn,
    previewVoice,
  };
}
