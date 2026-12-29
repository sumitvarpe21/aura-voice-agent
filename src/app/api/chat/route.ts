import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hydrateOrders } from "@/lib/orders";
import { buildSystemPrompt, detectLanguageFromText } from "@/lib/prompt";
import { ARIA_GEMINI_TOOLS, ARIA_TOOLS, dispatchToolCall } from "@/lib/tools";
import type { ChatApiResponse, HumanHandoffPayload, Order, ToolCallRecord, VoiceSettings } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(2000),
      })
    )
    .min(1)
    .max(40),
  settings: z.object({
    speed: z.number().min(0.6).max(1.5),
    tone: z.enum(["Friendly", "Formal", "Empathetic"]),
    voiceId: z.string().min(1).max(80),
    language: z.enum(["Auto-detect", "English", "Hindi", "Hinglish"]),
    replyLength: z.enum(["Short", "Detailed"]),
    customInstructions: z.string().max(1000).default(""),
  }),
  ordersSnapshot: z
    .array(
      z.object({
        order_id: z.string(),
        status: z.string(),
        notes: z.string().optional(),
      })
    )
    .optional(),
  verifiedOrderIds: z.array(z.string()).optional(),
});

interface OpenAIMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

export async function POST(req: NextRequest) {
  const start = Date.now();
  try {
    const raw = await req.json();
    const parsed = RequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid chat request payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { messages, settings, ordersSnapshot, verifiedOrderIds } = parsed.data;
    const groqKey = process.env.GROQ_API_KEY?.trim();
    const geminiKey = process.env.GEMINI_API_KEY?.trim();

    if (!groqKey && !geminiKey) {
      return NextResponse.json(
        {
          error:
            "LLM provider is not configured. Please set GROQ_API_KEY or GEMINI_API_KEY in .env.local.",
          code: "LLM_UNCONFIGURED",
        },
        { status: 503 }
      );
    }

    const systemPrompt = buildSystemPrompt(settings as VoiceSettings);
    const hydratedOrders = hydrateOrders(ordersSnapshot as Partial<Order>[] | undefined);
    const verifiedSet = new Set<string>(verifiedOrderIds ?? []);

    let result: {
      reply: string;
      toolCalls: ToolCallRecord[];
      updatedOrders: Order[];
      verifiedOrderIds: string[];
      handoff: HumanHandoffPayload | null;
      provider: "groq" | "gemini";
    };

    if (groqKey) {
      try {
        result = await runGroqLoop({
          apiKey: groqKey,
          model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
          systemPrompt,
          messages,
          orders: hydratedOrders,
          verifiedOrderIds: verifiedSet,
        });
      } catch (groqErr) {
        if (geminiKey) {
          result = await runGeminiLoop({
            apiKey: geminiKey,
            model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
            systemPrompt,
            messages,
            orders: hydratedOrders,
            verifiedOrderIds: verifiedSet,
          });
        } else {
          throw groqErr;
        }
      }
    } else {
      result = await runGeminiLoop({
        apiKey: geminiKey!,
        model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
        systemPrompt,
        messages,
        orders: hydratedOrders,
        verifiedOrderIds: verifiedSet,
      });
    }

    const cleanedReply = cleanSpokenText(result.reply);
    const lastUserText = messages[messages.length - 1]?.content ?? "";
    const detectedLanguage =
      settings.language !== "Auto-detect"
        ? settings.language
        : detectLanguageFromText(cleanedReply || lastUserText);

    const payload: ChatApiResponse = {
      reply: cleanedReply,
      detectedLanguage,
      toolCalls: result.toolCalls,
      updatedOrders: result.updatedOrders,
      verifiedOrderIds: result.verifiedOrderIds,
      handoff: result.handoff,
      llmMs: Date.now() - start,
      provider: result.provider,
    };

    return NextResponse.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : "LLM request failed.";
    return NextResponse.json({ error: message, code: "LLM_ERROR" }, { status: 502 });
  }
}

async function runGroqLoop(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  orders: Order[];
  verifiedOrderIds: Set<string>;
}) {
  const conversation: OpenAIMessage[] = [
    { role: "system", content: params.systemPrompt },
    ...params.messages.map((m) => ({ role: m.role, content: m.content })),
  ];

  let ctx = {
    orders: params.orders,
    verifiedOrderIds: params.verifiedOrderIds,
    handoff: null as HumanHandoffPayload | null,
  };
  const executedTools: ToolCallRecord[] = [];
  let finalReply = "";

  for (let round = 0; round < 4; round++) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: params.model,
        messages: conversation,
        tools: ARIA_TOOLS,
        tool_choice: "auto",
        temperature: 0.35,
        max_tokens: 450,
        ...(params.model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
      }),
      signal: AbortSignal.timeout(18_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Groq LLM error (${res.status}): ${errText.slice(0, 220)}`);
    }

    const data = await res.json();
    const msg = data?.choices?.[0]?.message as OpenAIMessage | undefined;
    if (!msg) {
      throw new Error("Groq returned an empty response.");
    }

    if (msg.tool_calls && msg.tool_calls.length > 0) {
      conversation.push({
        role: "assistant",
        content: msg.content ?? null,
        tool_calls: msg.tool_calls,
      });

      for (const tc of msg.tool_calls) {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }
        const { toolRecord, updatedContext } = dispatchToolCall(
          tc.function.name,
          parsedArgs,
          ctx
        );
        ctx = updatedContext;
        executedTools.push(toolRecord);

        conversation.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(toolRecord.result),
        });
      }
      continue;
    }

    finalReply = msg.content?.trim() ?? "";
    break;
  }

  if (!finalReply) {
    finalReply =
      "Sorry, I had a brief hiccup checking that. Could you please repeat your request once more?";
  }

  return {
    reply: finalReply,
    toolCalls: executedTools,
    updatedOrders: ctx.orders,
    verifiedOrderIds: Array.from(ctx.verifiedOrderIds),
    handoff: ctx.handoff,
    provider: "groq" as const,
  };
}

async function runGeminiLoop(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  orders: Order[];
  verifiedOrderIds: Set<string>;
}) {
  const contents: Array<{
    role: "user" | "model";
    parts: Array<Record<string, unknown>>;
  }> = params.messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  let ctx = {
    orders: params.orders,
    verifiedOrderIds: params.verifiedOrderIds,
    handoff: null as HumanHandoffPayload | null,
  };
  const executedTools: ToolCallRecord[] = [];
  let finalReply = "";

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${params.model}:generateContent?key=${params.apiKey}`;

  for (let round = 0; round < 4; round++) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: params.systemPrompt }] },
        contents,
        tools: ARIA_GEMINI_TOOLS,
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 320,
        },
      }),
      signal: AbortSignal.timeout(18_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Gemini LLM error (${res.status}): ${errText.slice(0, 220)}`);
    }

    const data = await res.json();
    const parts = (data?.candidates?.[0]?.content?.parts ?? []) as Array<{
      text?: string;
      functionCall?: { name: string; args?: Record<string, unknown> };
    }>;

    const functionCalls = parts.filter((p) => p.functionCall);
    if (functionCalls.length > 0) {
      contents.push({ role: "model", parts });
      const responseParts: Array<Record<string, unknown>> = [];

      for (const part of functionCalls) {
        const fc = part.functionCall!;
        const { toolRecord, updatedContext } = dispatchToolCall(
          fc.name,
          fc.args ?? {},
          ctx
        );
        ctx = updatedContext;
        executedTools.push(toolRecord);
        responseParts.push({
          functionResponse: {
            name: fc.name,
            response: toolRecord.result,
          },
        });
      }

      contents.push({ role: "user", parts: responseParts });
      continue;
    }

    finalReply = parts
      .map((p) => p.text ?? "")
      .join(" ")
      .trim();
    break;
  }

  if (!finalReply) {
    finalReply =
      "Sorry, I had a brief hiccup checking that. Could you please repeat your request once more?";
  }

  return {
    reply: finalReply,
    toolCalls: executedTools,
    updatedOrders: ctx.orders,
    verifiedOrderIds: Array.from(ctx.verifiedOrderIds),
    handoff: ctx.handoff,
    provider: "gemini" as const,
  };
}

/** Remove stray markdown & normalize Unicode punctuation so spoken audio flows cleanly */
function cleanSpokenText(raw: string): string {
  return raw
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/^[-•*]\s+/gm, "")
    .replace(/\n{2,}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
