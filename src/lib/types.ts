export type OrderStatus =
  | "Processing"
  | "Shipped"
  | "Out for Delivery"
  | "Delivered"
  | "Cancelled";

export type PaymentMethod = "Prepaid" | "COD";

export interface Order {
  order_id: string;
  customer_name: string;
  phone_last4: string;
  item: string;
  value_inr: number;
  payment_method: PaymentMethod;
  status: OrderStatus;
  notes: string;
}

export type VoiceTone = "Friendly" | "Formal" | "Empathetic";
export type VoiceLanguage = "Auto-detect" | "English" | "Hindi" | "Hinglish";
export type ReplyLength = "Short" | "Detailed";

export interface VoiceOption {
  id: string;
  label: string;
  style: string;
  provider: "sarvam" | "cartesia" | "browser";
  providerVoiceId: string;
  sampleText: string;
}

export interface VoiceSettings {
  speed: number; // 0.7 to 1.3
  tone: VoiceTone;
  voiceId: string;
  language: VoiceLanguage;
  replyLength: ReplyLength;
  customInstructions: string;
}

export type CallStatus = "idle" | "connecting" | "listening" | "thinking" | "speaking" | "ended";

export type ToolName = "get_order_details" | "cancel_order" | "transfer_to_human";

export interface ToolCallRecord {
  id: string;
  tool: ToolName;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
  timestamp: string;
}

export interface HumanHandoffPayload {
  customer_name: string;
  order_id: string | null;
  reason: string;
  summary: string;
  triggered_at: string;
}

export interface TranscriptEntry {
  id: string;
  role: "customer" | "aria" | "system";
  text: string;
  timestamp: string;
  responseTimeMs?: number;
  sttMs?: number;
  llmMs?: number;
  ttsMs?: number;
  toolCalls?: ToolCallRecord[];
  interrupted?: boolean;
  toneUsed?: VoiceTone;
  speedUsed?: number;
}

export type CustomerIntent =
  | "ORDER_STATUS"
  | "CANCEL_ORDER"
  | "RETURN_REQUEST"
  | "DAMAGED_ITEM"
  | "SHIPPING_INFO"
  | "COD_INFO"
  | "SKIN_HEALTH_ADVICE"
  | "HUMAN_AGENT"
  | "DISCOUNT_INQUIRY"
  | "OFF_TOPIC"
  | "GENERAL_SUPPORT";

export type ResolutionStatus = "RESOLVED" | "ESCALATED" | "UNRESOLVED" | "SILENCE_TIMEOUT";
export type CustomerSentiment = "POSITIVE" | "NEUTRAL" | "NEGATIVE";

/** Exact structured record format required by Assignment Feature 5 */
export interface CallRecord {
  call_id: string;
  customer_intent: CustomerIntent;
  order_id: string | null;
  customer_verified: boolean;
  resolution_status: ResolutionStatus;
  tools_used: ToolName[];
  handed_off_to_human: boolean;
  language: "English" | "Hindi" | "Hinglish";
  customer_sentiment: CustomerSentiment;
  voice_settings: {
    speed: number;
    tone: VoiceTone;
    reply_length: ReplyLength;
  };
  call_summary: string;
}

export interface StoredCall {
  record: CallRecord;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  avgResponseTimeMs: number | null;
  transcript: TranscriptEntry[];
  toolCalls: ToolCallRecord[];
  handoff: HumanHandoffPayload | null;
}

export interface ProviderHealth {
  stt: "deepgram" | "groq-whisper" | "browser";
  llm: "groq" | "gemini" | "unconfigured";
  tts: "sarvam" | "cartesia" | "browser";
  missingKeys: string[];
  notes: string[];
}

export interface ChatTurnMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatApiResponse {
  reply: string;
  detectedLanguage: "English" | "Hindi" | "Hinglish";
  toolCalls: ToolCallRecord[];
  updatedOrders: Order[];
  verifiedOrderIds: string[];
  handoff: HumanHandoffPayload | null;
  llmMs: number;
  provider: "groq" | "gemini";
  shouldEndCall?: boolean;
}
