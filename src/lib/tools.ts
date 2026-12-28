import { executeCancelOrder, executeGetOrderDetails, executeTransferToHuman } from "./orders";
import type { HumanHandoffPayload, Order, ToolCallRecord, ToolName } from "./types";

/** OpenAI / Groq function-calling tool definitions */
export const ARIA_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "get_order_details",
      description:
        "Look up and verify an Aura Skincare order. Requires both the order ID (e.g., ORD-103) and the last 4 digits of the customer's registered phone number. Call this before sharing ANY order details.",
      parameters: {
        type: "object",
        properties: {
          order_id: {
            type: "string",
            description: "The customer's order ID, e.g. ORD-101, ORD-103.",
          },
          phone_last4: {
            type: "string",
            description: "Exact last 4 digits of the customer's phone number.",
          },
        },
        required: ["order_id", "phone_last4"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "cancel_order",
      description:
        "Cancel an Aura Skincare order. Only works if the order is currently in 'Processing' status, the phone last 4 digits match, and the customer has explicitly confirmed cancellation after you repeated the order ID.",
      parameters: {
        type: "object",
        properties: {
          order_id: {
            type: "string",
            description: "The order ID to cancel, e.g. ORD-103.",
          },
          phone_last4: {
            type: "string",
            description: "Exact last 4 digits of the registered phone number.",
          },
          customer_confirmed: {
            type: "boolean",
            description:
              "True ONLY if Aria already repeated the order ID and the customer clearly replied yes/confirm/haan.",
          },
        },
        required: ["order_id", "phone_last4", "customer_confirmed"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "transfer_to_human",
      description:
        "Escalate and transfer the call to a human Aura Skincare support specialist. Use when the item arrived damaged/defective, when the customer asks for a human, or when policies do not cover the question.",
      parameters: {
        type: "object",
        properties: {
          customer_name: {
            type: "string",
            description: "Customer name if verified, otherwise 'Unverified caller'.",
          },
          order_id: {
            type: "string",
            description: "Relevant order ID if known (e.g. ORD-106), or empty string if unknown.",
          },
          reason: {
            type: "string",
            description: "Short reason for escalation (e.g., 'Damaged product received', 'Policy gap', 'Customer requested human').",
          },
          summary: {
            type: "string",
            description: "1-2 sentence handoff summary so the customer does not have to repeat themselves.",
          },
        },
        required: ["reason", "summary"],
      },
    },
  },
];

/** Gemini REST API functionDeclarations format */
export const ARIA_GEMINI_TOOLS = [
  {
    functionDeclarations: ARIA_TOOLS.map((t) => ({
      name: t.function.name,
      description: t.function.description,
      parameters: t.function.parameters,
    })),
  },
];

export interface ToolExecutionContext {
  orders: Order[];
  verifiedOrderIds: Set<string>;
  handoff: HumanHandoffPayload | null;
}

export function dispatchToolCall(
  name: string,
  rawArgs: Record<string, unknown>,
  ctx: ToolExecutionContext
): {
  toolRecord: ToolCallRecord;
  updatedContext: ToolExecutionContext;
} {
  const timestamp = new Date().toISOString();
  const id = `tc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (name === "get_order_details") {
    const orderId = String(rawArgs.order_id ?? "");
    const phoneLast4 = String(rawArgs.phone_last4 ?? "");
    const result = executeGetOrderDetails(ctx.orders, orderId, phoneLast4);
    const verifiedOrderIds = new Set(ctx.verifiedOrderIds);
    if (result.verified && result.order?.order_id) {
      verifiedOrderIds.add(result.order.order_id);
    }

    return {
      toolRecord: {
        id,
        tool: "get_order_details" as ToolName,
        args: { order_id: orderId, phone_last4: phoneLast4 },
        result: result as unknown as Record<string, unknown>,
        timestamp,
      },
      updatedContext: { ...ctx, verifiedOrderIds },
    };
  }

  if (name === "cancel_order") {
    const orderId = String(rawArgs.order_id ?? "");
    const phoneLast4 = String(rawArgs.phone_last4 ?? "");
    const confirmed = rawArgs.customer_confirmed === true;
    const { result, updatedOrders } = executeCancelOrder(ctx.orders, orderId, phoneLast4, confirmed);
    const verifiedOrderIds = new Set(ctx.verifiedOrderIds);
    if (result.order_id && result.code !== "VERIFICATION_FAILED" && result.code !== "INVALID_INPUT" && result.code !== "NOT_FOUND") {
      verifiedOrderIds.add(result.order_id);
    }

    return {
      toolRecord: {
        id,
        tool: "cancel_order" as ToolName,
        args: { order_id: orderId, phone_last4: phoneLast4, customer_confirmed: confirmed },
        result: result as unknown as Record<string, unknown>,
        timestamp,
      },
      updatedContext: { ...ctx, orders: updatedOrders, verifiedOrderIds },
    };
  }

  if (name === "transfer_to_human") {
    const reason = String(rawArgs.reason ?? "Customer requested human support");
    const summary = String(rawArgs.summary ?? "Escalated by Aria.");
    const customerName = rawArgs.customer_name ? String(rawArgs.customer_name) : "Unverified caller";
    const orderId = rawArgs.order_id ? String(rawArgs.order_id) : null;
    const result = executeTransferToHuman({
      customer_name: customerName,
      order_id: orderId,
      reason,
      summary,
    });

    return {
      toolRecord: {
        id,
        tool: "transfer_to_human" as ToolName,
        args: { customer_name: customerName, order_id: orderId, reason, summary },
        result: result as unknown as Record<string, unknown>,
        timestamp,
      },
      updatedContext: { ...ctx, handoff: result.handoff },
    };
  }

  return {
    toolRecord: {
      id,
      tool: "get_order_details" as ToolName,
      args: rawArgs,
      result: { ok: false, message: `Unknown tool: ${name}` },
      timestamp,
    },
    updatedContext: ctx,
  };
}
