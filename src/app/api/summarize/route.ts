import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildFallbackCallRecord } from "@/lib/call-analytics";
import type { CallRecord, HumanHandoffPayload, ToolCallRecord, TranscriptEntry, VoiceSettings } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SummarySchema = z.object({
  callId: z.string(),
  transcript: z.array(
    z.object({
      id: z.string(),
      role: z.enum(["customer", "aria", "system"]),
      text: z.string(),
      timestamp: z.string(),
      responseTimeMs: z.number().optional(),
    })
  ),
  toolCalls: z.array(
    z.object({
      id: z.string(),
      tool: z.enum(["get_order_details", "cancel_order", "transfer_to_human"]),
      args: z.record(z.unknown()),
      result: z.record(z.unknown()),
      timestamp: z.string(),
    })
  ),
  handoff: z
    .object({
      customer_name: z.string(),
      order_id: z.string().nullable(),
      reason: z.string(),
      summary: z.string(),
      triggered_at: z.string(),
    })
    .nullable(),
  voiceSettings: z.object({
    speed: z.number(),
    tone: z.enum(["Friendly", "Formal", "Empathetic"]),
    voiceId: z.string(),
    language: z.enum(["Auto-detect", "English", "Hindi", "Hinglish"]),
    replyLength: z.enum(["Short", "Detailed"]),
    customInstructions: z.string(),
  }),
  endedBySilence: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = SummarySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid summarize request." }, { status: 400 });
    }

    const { callId, transcript, toolCalls, handoff, voiceSettings, endedBySilence } = parsed.data;
    const fallback = buildFallbackCallRecord({
      callId,
      transcript: transcript as TranscriptEntry[],
      toolCalls: toolCalls as ToolCallRecord[],
      handoff: handoff as HumanHandoffPayload | null,
      voiceSettings: voiceSettings as VoiceSettings,
      endedBySilence,
    });

    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (!groqKey || transcript.filter((t) => t.role === "customer").length === 0) {
      return NextResponse.json({ record: fallback, source: "deterministic" });
    }

    const prompt = `Analyze this customer support call for Aura Skincare and return ONLY a JSON object with these exact keys:
- "customer_intent": one of ["ORDER_STATUS","CANCEL_ORDER","RETURN_REQUEST","DAMAGED_ITEM","SHIPPING_INFO","COD_INFO","SKIN_HEALTH_ADVICE","HUMAN_AGENT","DISCOUNT_INQUIRY","OFF_TOPIC","GENERAL_SUPPORT"]
- "customer_sentiment": one of ["POSITIVE","NEUTRAL","NEGATIVE"]
- "language": one of ["English","Hindi","Hinglish"]
- "resolution_status": one of ["RESOLVED","ESCALATED","UNRESOLVED","SILENCE_TIMEOUT"]
- "call_summary": concise 1-2 sentence factual summary of what happened.

Transcript:
${transcript
  .filter((t) => t.role !== "system")
  .map((t) => `${t.role === "customer" ? "Customer" : "Aria"}: ${t.text}`)
  .join("\n")}

Tools executed: ${JSON.stringify(toolCalls.map((t) => ({ tool: t.tool, args: t.args, code: t.result.code, cancelled: t.result.cancelled })))}
Handoff occurred: ${Boolean(handoff)}
Ended by silence timeout: ${endedBySilence}`;

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
        messages: [
          {
            role: "system",
            content: "You output strictly valid JSON call metadata. Never invent facts.",
          },
          { role: "user", content: prompt },
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 450,
        ...((process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b").startsWith("openai/gpt-oss")
          ? { reasoning_effort: "low" }
          : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return NextResponse.json({ record: fallback, source: "deterministic" });
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      return NextResponse.json({ record: fallback, source: "deterministic" });
    }

    const ai = JSON.parse(content) as Partial<CallRecord>;
    const validIntents = new Set([
      "ORDER_STATUS",
      "CANCEL_ORDER",
      "RETURN_REQUEST",
      "DAMAGED_ITEM",
      "SHIPPING_INFO",
      "COD_INFO",
      "SKIN_HEALTH_ADVICE",
      "HUMAN_AGENT",
      "DISCOUNT_INQUIRY",
      "OFF_TOPIC",
      "GENERAL_SUPPORT",
    ]);
    const validSentiments = new Set(["POSITIVE", "NEUTRAL", "NEGATIVE"]);
    const validLanguages = new Set(["English", "Hindi", "Hinglish"]);
    const validResolutions = new Set(["RESOLVED", "ESCALATED", "UNRESOLVED", "SILENCE_TIMEOUT"]);

    // Ground truth from tool calls always overrides LLM summary guesses!
    const merged: CallRecord = {
      ...fallback,
      customer_intent: validIntents.has(String(ai.customer_intent))
        ? (ai.customer_intent as CallRecord["customer_intent"])
        : fallback.customer_intent,
      customer_sentiment: validSentiments.has(String(ai.customer_sentiment))
        ? (ai.customer_sentiment as CallRecord["customer_sentiment"])
        : fallback.customer_sentiment,
      language: validLanguages.has(String(ai.language))
        ? (ai.language as CallRecord["language"])
        : fallback.language,
      resolution_status: handoff
        ? "ESCALATED"
        : validResolutions.has(String(ai.resolution_status))
          ? (ai.resolution_status as CallRecord["resolution_status"])
          : fallback.resolution_status,
      call_summary:
        typeof ai.call_summary === "string" && ai.call_summary.trim().length > 5
          ? ai.call_summary.trim()
          : fallback.call_summary,
    };

    return NextResponse.json({ record: merged, source: "groq" });
  } catch {
    return NextResponse.json({ error: "Failed to summarize call." }, { status: 500 });
  }
}
