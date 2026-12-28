import { detectLanguageFromText } from "./prompt";
import type {
  CallRecord,
  CustomerIntent,
  CustomerSentiment,
  HumanHandoffPayload,
  ResolutionStatus,
  StoredCall,
  ToolCallRecord,
  ToolName,
  TranscriptEntry,
  VoiceSettings,
} from "./types";

/**
 * Deterministic fallback builder for CallRecord so end-of-call always succeeds
 * cleanly even if the summary LLM call fails or times out.
 */
export function buildFallbackCallRecord(input: {
  callId: string;
  transcript: TranscriptEntry[];
  toolCalls: ToolCallRecord[];
  handoff: HumanHandoffPayload | null;
  voiceSettings: VoiceSettings;
  endedBySilence: boolean;
}): CallRecord {
  const { callId, transcript, toolCalls, handoff, voiceSettings, endedBySilence } = input;
  const customerLines = transcript.filter((t) => t.role === "customer").map((t) => t.text);
  const fullCustomerText = customerLines.join(" ").toLowerCase();

  const toolsUsed = Array.from(new Set(toolCalls.map((t) => t.tool))) as ToolName[];
  const verifiedTool = toolCalls.find(
    (t) => t.tool === "get_order_details" && t.result.verified === true
  );
  const cancelTool = toolCalls.find(
    (t) => t.tool === "cancel_order" && t.result.cancelled === true
  );
  const customerVerified = Boolean(verifiedTool || cancelTool);

  const detectedOrderId =
    handoff?.order_id ??
    (verifiedTool?.result?.order as { order_id?: string } | undefined)?.order_id ??
    (cancelTool?.result?.order_id as string | undefined) ??
    (fullCustomerText.match(/ord-?\s*(\d{3})/i)
      ? `ORD-${fullCustomerText.match(/ord-?\s*(\d{3})/i)![1]}`
      : null);

  let intent: CustomerIntent = "GENERAL_SUPPORT";
  if (cancelTool || /cancel|radd|band kar/.test(fullCustomerText)) {
    intent = "CANCEL_ORDER";
  } else if (/damag|broken|crack|leak|toot|tuta|kharab|defective/.test(fullCustomerText)) {
    intent = "DAMAGED_ITEM";
  } else if (/return|refund|wapas/.test(fullCustomerText)) {
    intent = "RETURN_REQUEST";
  } else if (/human|person|manager|agent|supervisor|baat kar/.test(fullCustomerText)) {
    intent = "HUMAN_AGENT";
  } else if (/doctor|rash|allergy|pimple|acne|pregnant|medical|skin/.test(fullCustomerText)) {
    intent = "SKIN_HEALTH_ADVICE";
  } else if (/discount|offer|coupon|sale|promo/.test(fullCustomerText)) {
    intent = "DISCOUNT_INQUIRY";
  } else if (/cod|cash on delivery|upi/.test(fullCustomerText)) {
    intent = "COD_INFO";
  } else if (/shipping|delivery charge|days|kab tak/.test(fullCustomerText)) {
    intent = "SHIPPING_INFO";
  } else if (/where|status|track|order|kahan|kaha/.test(fullCustomerText) || verifiedTool) {
    intent = "ORDER_STATUS";
  } else if (/capital|france|weather|joke|cricket|math/.test(fullCustomerText)) {
    intent = "OFF_TOPIC";
  }

  let resolution: ResolutionStatus = "RESOLVED";
  if (handoff) {
    resolution = "ESCALATED";
  } else if (endedBySilence && customerLines.length === 0) {
    resolution = "SILENCE_TIMEOUT";
  } else if (endedBySilence) {
    resolution = "UNRESOLVED";
  } else if (customerLines.length === 0) {
    resolution = "UNRESOLVED";
  }

  let sentiment: CustomerSentiment = "NEUTRAL";
  if (/angry|frustrat|worst|bad|terrible|useless|ridiculous|disappoint|scam/.test(fullCustomerText)) {
    sentiment = "NEGATIVE";
  } else if (/thank|thanks|great|awesome|shukriya|helpful|perfect|good|nice|love/.test(fullCustomerText)) {
    sentiment = "POSITIVE";
  }

  // Pick dominant language across customer turns (or configured language if forced)
  let language: "English" | "Hindi" | "Hinglish" = "English";
  if (voiceSettings.language !== "Auto-detect") {
    language = voiceSettings.language;
  } else if (customerLines.length > 0) {
    const counts = { English: 0, Hindi: 0, Hinglish: 0 };
    for (const line of customerLines) {
      counts[detectLanguageFromText(line)] += 1;
    }
    if (counts.Hinglish >= counts.Hindi && counts.Hinglish > 0) language = "Hinglish";
    else if (counts.Hindi > counts.English) language = "Hindi";
    else language = "English";
  }

  let summary = "";
  if (customerLines.length === 0) {
    summary = "Call ended before the customer spoke.";
  } else if (cancelTool && detectedOrderId) {
    summary = `Customer asked to cancel ${detectedOrderId}. Order was in Processing, so it was cancelled.`;
  } else if (handoff) {
    summary = `Escalated to human support: ${handoff.reason}. ${handoff.summary}`;
  } else if (verifiedTool && detectedOrderId) {
    summary = `Customer inquired about ${detectedOrderId}. Identity was verified and order details were shared.`;
  } else if (endedBySilence) {
    summary = "Customer went silent after a check-in, so Aria politely ended the call.";
  } else {
    summary = `Customer called regarding ${intent.replace(/_/g, " ").toLowerCase()}. Aria responded following Aura Skincare policies.`;
  }

  return {
    call_id: callId,
    customer_intent: intent,
    order_id: detectedOrderId,
    customer_verified: customerVerified,
    resolution_status: resolution,
    tools_used: toolsUsed,
    handed_off_to_human: Boolean(handoff),
    language,
    customer_sentiment: sentiment,
    voice_settings: {
      speed: Number(voiceSettings.speed.toFixed(2)),
      tone: voiceSettings.tone,
      reply_length: voiceSettings.replyLength,
    },
    call_summary: summary,
  };
}

export interface DashboardMetrics {
  totalCalls: number;
  resolvedCount: number;
  resolvedSharePct: number;
  escalatedCount: number;
  followUpCalls: StoredCall[];
  avgResponseMs: number | null;
  under2sPct: number | null;
  topIntents: { intent: string; count: number; pct: number }[];
  languages: { language: string; count: number }[];
  sentiments: { sentiment: string; count: number }[];
}

export function computeDashboardMetrics(calls: StoredCall[]): DashboardMetrics {
  const totalCalls = calls.length;
  const resolvedCount = calls.filter((c) => c.record.resolution_status === "RESOLVED").length;
  const escalatedCount = calls.filter(
    (c) => c.record.handed_off_to_human || c.record.resolution_status === "ESCALATED"
  ).length;

  const followUpCalls = calls.filter(
    (c) =>
      c.record.handed_off_to_human ||
      c.record.resolution_status === "ESCALATED" ||
      c.record.resolution_status === "UNRESOLVED" ||
      c.record.customer_sentiment === "NEGATIVE"
  );

  const allLatencies: number[] = [];
  for (const call of calls) {
    for (const entry of call.transcript) {
      if (entry.role === "aria" && typeof entry.responseTimeMs === "number") {
        allLatencies.push(entry.responseTimeMs);
      }
    }
  }

  const avgResponseMs =
    allLatencies.length > 0
      ? Math.round(allLatencies.reduce((sum, v) => sum + v, 0) / allLatencies.length)
      : null;

  const under2sPct =
    allLatencies.length > 0
      ? Math.round((allLatencies.filter((v) => v < 2000).length / allLatencies.length) * 100)
      : null;

  const intentMap = new Map<string, number>();
  const langMap = new Map<string, number>();
  const sentimentMap = new Map<string, number>();

  for (const call of calls) {
    intentMap.set(
      call.record.customer_intent,
      (intentMap.get(call.record.customer_intent) ?? 0) + 1
    );
    langMap.set(call.record.language, (langMap.get(call.record.language) ?? 0) + 1);
    sentimentMap.set(
      call.record.customer_sentiment,
      (sentimentMap.get(call.record.customer_sentiment) ?? 0) + 1
    );
  }

  const topIntents = Array.from(intentMap.entries())
    .map(([intent, count]) => ({
      intent,
      count,
      pct: totalCalls > 0 ? Math.round((count / totalCalls) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const languages = Array.from(langMap.entries())
    .map(([language, count]) => ({ language, count }))
    .sort((a, b) => b.count - a.count);

  const sentiments = Array.from(sentimentMap.entries())
    .map(([sentiment, count]) => ({ sentiment, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalCalls,
    resolvedCount,
    resolvedSharePct: totalCalls > 0 ? Math.round((resolvedCount / totalCalls) * 100) : 0,
    escalatedCount,
    followUpCalls,
    avgResponseMs,
    under2sPct,
    topIntents,
    languages,
    sentiments,
  };
}

/** Optional realistic sample calls the manager can load to preview Option A dashboard immediately */
export function getDemoSeedCalls(): StoredCall[] {
  const now = Date.now();
  return [
    {
      record: {
        call_id: "CALL-0001",
        customer_intent: "CANCEL_ORDER",
        order_id: "ORD-103",
        customer_verified: true,
        resolution_status: "RESOLVED",
        tools_used: ["get_order_details", "cancel_order"],
        handed_off_to_human: false,
        language: "Hinglish",
        customer_sentiment: "NEUTRAL",
        voice_settings: { speed: 1.05, tone: "Empathetic", reply_length: "Short" },
        call_summary: "Customer asked to cancel ORD-103. Order was in Processing, so it was cancelled.",
      },
      startedAt: new Date(now - 3600_000 * 5).toISOString(),
      endedAt: new Date(now - 3600_000 * 5 + 48_000).toISOString(),
      durationSec: 48,
      avgResponseTimeMs: 1180,
      toolCalls: [
        {
          id: "seed-tc-1",
          tool: "get_order_details",
          args: { order_id: "ORD-103", phone_last4: "1177" },
          result: { ok: true, verified: true, code: "VERIFIED" },
          timestamp: new Date(now - 3600_000 * 5 + 16_000).toISOString(),
        },
        {
          id: "seed-tc-2",
          tool: "cancel_order",
          args: { order_id: "ORD-103", phone_last4: "1177", customer_confirmed: true },
          result: { ok: true, cancelled: true, code: "CANCELLED", order_id: "ORD-103", status: "Cancelled" },
          timestamp: new Date(now - 3600_000 * 5 + 34_000).toISOString(),
        },
      ],
      handoff: null,
      transcript: [
        {
          id: "seed-1",
          role: "customer",
          text: "Hi, mera order ORD-103 cancel karna hai.",
          timestamp: new Date(now - 3600_000 * 5 + 4_000).toISOString(),
        },
        {
          id: "seed-2",
          role: "aria",
          text: "Zaroor, main help karti hoon! Please apne registered phone number ke last 4 digits bata dijiye.",
          timestamp: new Date(now - 3600_000 * 5 + 5_100).toISOString(),
          responseTimeMs: 1120,
          toneUsed: "Empathetic",
          speedUsed: 1.05,
        },
        {
          id: "seed-3",
          role: "customer",
          text: "1177.",
          timestamp: new Date(now - 3600_000 * 5 + 15_000).toISOString(),
        },
        {
          id: "seed-4",
          role: "aria",
          text: "Thank you Ananya! Order ORD-103, Green Tea Face Wash + Toner abhi Processing mein hai. Kya main ise cancel kar doon?",
          timestamp: new Date(now - 3600_000 * 5 + 16_250).toISOString(),
          responseTimeMs: 1240,
          toneUsed: "Empathetic",
          speedUsed: 1.05,
        },
        {
          id: "seed-5",
          role: "customer",
          text: "Haan, cancel kardo.",
          timestamp: new Date(now - 3600_000 * 5 + 33_000).toISOString(),
        },
        {
          id: "seed-6",
          role: "aria",
          text: "Ho gaya! Aapka order ORD-103 cancel kar diya gaya hai. Aur koi help chahiye?",
          timestamp: new Date(now - 3600_000 * 5 + 34_180).toISOString(),
          responseTimeMs: 1180,
          toneUsed: "Empathetic",
          speedUsed: 1.05,
        },
      ],
    },
    {
      record: {
        call_id: "CALL-0002",
        customer_intent: "DAMAGED_ITEM",
        order_id: "ORD-106",
        customer_verified: true,
        resolution_status: "ESCALATED",
        tools_used: ["get_order_details", "transfer_to_human"],
        handed_off_to_human: true,
        language: "English",
        customer_sentiment: "NEGATIVE",
        voice_settings: { speed: 0.95, tone: "Empathetic", reply_length: "Detailed" },
        call_summary: "Rose Toner glass bottle arrived cracked yesterday. Informed customer of 48-hour photo replacement policy and escalated to human support.",
      },
      startedAt: new Date(now - 3600_000 * 3).toISOString(),
      endedAt: new Date(now - 3600_000 * 3 + 62_000).toISOString(),
      durationSec: 62,
      avgResponseTimeMs: 1310,
      toolCalls: [
        {
          id: "seed-tc-3",
          tool: "get_order_details",
          args: { order_id: "ORD-106", phone_last4: "2468" },
          result: { ok: true, verified: true, code: "VERIFIED" },
          timestamp: new Date(now - 3600_000 * 3 + 18_000).toISOString(),
        },
        {
          id: "seed-tc-4",
          tool: "transfer_to_human",
          args: {
            customer_name: "Imran Khan",
            order_id: "ORD-106",
            reason: "Damaged product received",
            summary: "Rose Toner glass bottle arrived cracked; delivered yesterday, within 48h photo replacement window.",
          },
          result: { ok: true, handed_off: true },
          timestamp: new Date(now - 3600_000 * 3 + 42_000).toISOString(),
        },
      ],
      handoff: {
        customer_name: "Imran Khan",
        order_id: "ORD-106",
        reason: "Damaged product received",
        summary: "Rose Toner glass bottle arrived cracked; delivered yesterday, within 48h photo replacement window.",
        triggered_at: new Date(now - 3600_000 * 3 + 42_000).toISOString(),
      },
      transcript: [
        {
          id: "seed-21",
          role: "customer",
          text: "My Rose Toner bottle in order ORD-106 arrived cracked. Phone digits 2468.",
          timestamp: new Date(now - 3600_000 * 3 + 6_000).toISOString(),
        },
        {
          id: "seed-22",
          role: "aria",
          text: "I'm really sorry to hear that, Imran. Since it was delivered yesterday, you are well within our 48-hour replacement window with photos. I'm connecting you to a human specialist right now so we can arrange your replacement smoothly.",
          timestamp: new Date(now - 3600_000 * 3 + 7_310).toISOString(),
          responseTimeMs: 1310,
          toneUsed: "Empathetic",
          speedUsed: 0.95,
        },
      ],
    },
    {
      record: {
        call_id: "CALL-0003",
        customer_intent: "ORDER_STATUS",
        order_id: "ORD-101",
        customer_verified: true,
        resolution_status: "RESOLVED",
        tools_used: ["get_order_details"],
        handed_off_to_human: false,
        language: "English",
        customer_sentiment: "POSITIVE",
        voice_settings: { speed: 1.0, tone: "Friendly", reply_length: "Short" },
        call_summary: "Verified ORD-101 for Priya Sharma and confirmed Vitamin C Serum is out for delivery today by 6 PM via BlueDart.",
      },
      startedAt: new Date(now - 3600_000 * 1.5).toISOString(),
      endedAt: new Date(now - 3600_000 * 1.5 + 31_000).toISOString(),
      durationSec: 31,
      avgResponseTimeMs: 990,
      toolCalls: [
        {
          id: "seed-tc-5",
          tool: "get_order_details",
          args: { order_id: "ORD-101", phone_last4: "4321" },
          result: { ok: true, verified: true, code: "VERIFIED" },
          timestamp: new Date(now - 3600_000 * 1.5 + 14_000).toISOString(),
        },
      ],
      handoff: null,
      transcript: [
        {
          id: "seed-31",
          role: "customer",
          text: "Where is my order ORD-101? Last 4 digits are 4321.",
          timestamp: new Date(now - 3600_000 * 1.5 + 5_000).toISOString(),
        },
        {
          id: "seed-32",
          role: "aria",
          text: "Great news, Priya! Your Vitamin C Serum is out for delivery with BlueDart BD-982103 and is expected by 6 PM today.",
          timestamp: new Date(now - 3600_000 * 1.5 + 5_990).toISOString(),
          responseTimeMs: 990,
          toneUsed: "Friendly",
          speedUsed: 1.0,
        },
      ],
    },
  ];
}
