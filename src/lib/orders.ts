import { cloneInitialOrders } from "./mock-data";
import type { HumanHandoffPayload, Order } from "./types";

/**
 * Normalizes spoken or typed order IDs like:
 * "ord 103", "ORD103", "order 103", "103", "o r d - 103" -> "ORD-103"
 */
export function normalizeOrderId(raw: string | undefined | null): string {
  if (!raw) return "";
  const cleaned = raw
    .toUpperCase()
    .replace(/\bORDER\b/g, "ORD")
    .replace(/\s+/g, "")
    .replace(/_/g, "-");

  const fullMatch = cleaned.match(/ORD-?(\d{3,})/);
  if (fullMatch) {
    return `ORD-${fullMatch[1]}`;
  }

  const digitsOnly = cleaned.match(/^(\d{3})$/);
  if (digitsOnly) {
    return `ORD-${digitsOnly[1]}`;
  }

  return cleaned;
}

/**
 * Extracts trailing 4 digits from spoken or typed phone input.
 */
export function normalizePhoneLast4(raw: string | undefined | null): string {
  if (!raw) return "";
  const digits = String(raw).replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : digits;
}

export interface GetOrderResult {
  ok: boolean;
  verified: boolean;
  code: "VERIFIED" | "INVALID_INPUT" | "NOT_FOUND" | "VERIFICATION_FAILED";
  message: string;
  order?: {
    order_id: string;
    customer_name: string;
    item: string;
    value_inr: number;
    payment_method: string;
    status: string;
    notes: string;
    can_cancel: boolean;
  };
}

/**
 * Strict code-level verification before disclosing ANY order details.
 */
export function executeGetOrderDetails(
  orders: Order[],
  rawOrderId: string,
  rawPhoneLast4: string
): GetOrderResult {
  const orderId = normalizeOrderId(rawOrderId);
  const phoneLast4 = normalizePhoneLast4(rawPhoneLast4);

  if (!orderId || !/^ORD-\d{3,}$/.test(orderId)) {
    return {
      ok: false,
      verified: false,
      code: "INVALID_INPUT",
      message: "Order ID is missing or invalid. Ask the customer for their order ID (for example, ORD-103).",
    };
  }

  if (phoneLast4.length !== 4) {
    return {
      ok: false,
      verified: false,
      code: "INVALID_INPUT",
      message: "Please provide the exact last 4 digits of the registered phone number to verify this order.",
    };
  }

  const order = orders.find((o) => o.order_id.toUpperCase() === orderId);
  if (!order) {
    return {
      ok: false,
      verified: false,
      code: "NOT_FOUND",
      message: `No order found for ${orderId}. Do not guess; politely ask the customer to double-check the order ID.`,
    };
  }

  if (order.phone_last4 !== phoneLast4) {
    return {
      ok: false,
      verified: false,
      code: "VERIFICATION_FAILED",
      message:
        "The last 4 digits of the phone number do not match this order. Do NOT reveal any order details, customer name, item, status, or amount.",
    };
  }

  return {
    ok: true,
    verified: true,
    code: "VERIFIED",
    message: `Verified order ${order.order_id} for ${order.customer_name}.`,
    order: {
      order_id: order.order_id,
      customer_name: order.customer_name,
      item: order.item,
      value_inr: order.value_inr,
      payment_method: order.payment_method,
      status: order.status,
      notes: order.notes,
      can_cancel: order.status === "Processing",
    },
  };
}

export interface CancelOrderResult {
  ok: boolean;
  cancelled: boolean;
  code:
    | "CANCELLED"
    | "INVALID_INPUT"
    | "NOT_FOUND"
    | "VERIFICATION_FAILED"
    | "CONFIRMATION_REQUIRED"
    | "ALREADY_CANCELLED"
    | "NOT_CANCELLABLE";
  message: string;
  order_id?: string;
  status?: string;
}

/**
 * Strict code-level cancellation enforcement.
 * Even if the LLM or custom instructions try to cancel a Shipped/Delivered order,
 * this function refuses it deterministically.
 */
export function executeCancelOrder(
  orders: Order[],
  rawOrderId: string,
  rawPhoneLast4: string,
  customerConfirmed: boolean
): { result: CancelOrderResult; updatedOrders: Order[] } {
  const orderId = normalizeOrderId(rawOrderId);
  const phoneLast4 = normalizePhoneLast4(rawPhoneLast4);

  if (!orderId || !/^ORD-\d{3,}$/.test(orderId)) {
    return {
      result: {
        ok: false,
        cancelled: false,
        code: "INVALID_INPUT",
        message: "Order ID is missing or invalid. Ask the customer for the order ID first.",
      },
      updatedOrders: orders,
    };
  }

  if (phoneLast4.length !== 4) {
    return {
      result: {
        ok: false,
        cancelled: false,
        code: "INVALID_INPUT",
        message: "Verification required: ask for the last 4 digits of the registered phone number.",
      },
      updatedOrders: orders,
    };
  }

  const index = orders.findIndex((o) => o.order_id.toUpperCase() === orderId);
  if (index === -1) {
    return {
      result: {
        ok: false,
        cancelled: false,
        code: "NOT_FOUND",
        message: `Order ${orderId} was not found.`,
      },
      updatedOrders: orders,
    };
  }

  const order = orders[index];
  if (order.phone_last4 !== phoneLast4) {
    return {
      result: {
        ok: false,
        cancelled: false,
        code: "VERIFICATION_FAILED",
        message:
          "Phone verification failed. Do NOT reveal any order details or cancel this order.",
      },
      updatedOrders: orders,
    };
  }

  if (order.status === "Cancelled") {
    return {
      result: {
        ok: false,
        cancelled: false,
        code: "ALREADY_CANCELLED",
        order_id: order.order_id,
        status: order.status,
        message: `Order ${order.order_id} is already Cancelled.`,
      },
      updatedOrders: orders,
    };
  }

  // Policy enforced strictly in code: ONLY Processing orders can be cancelled.
  if (order.status !== "Processing") {
    const refuseTip =
      order.status === "Shipped" || order.status === "Out for Delivery"
        ? " The customer may refuse the delivery at the door."
        : "";
    return {
      result: {
        ok: false,
        cancelled: false,
        code: "NOT_CANCELLABLE",
        order_id: order.order_id,
        status: order.status,
        message: `RULE_REFUSED: Order ${order.order_id} is currently '${order.status}' and cannot be cancelled. Cancellation is only allowed while an order is in 'Processing'.${refuseTip}`,
      },
      updatedOrders: orders,
    };
  }

  if (customerConfirmed !== true) {
    return {
      result: {
        ok: false,
        cancelled: false,
        code: "CONFIRMATION_REQUIRED",
        order_id: order.order_id,
        status: order.status,
        message: `Do NOT cancel yet. Repeat order ${order.order_id} (${order.item}, ₹${order.value_inr}) and ask the customer for a clear yes to confirm cancellation.`,
      },
      updatedOrders: orders,
    };
  }

  const updatedOrders = orders.map((item, i) =>
    i === index
      ? {
          ...item,
          status: "Cancelled" as const,
          notes: `${item.notes} Cancelled via Aria voice support.`,
        }
      : item
  );

  return {
    result: {
      ok: true,
      cancelled: true,
      code: "CANCELLED",
      order_id: order.order_id,
      status: "Cancelled",
      message: `Order ${order.order_id} (${order.item}) has been successfully cancelled. Status is now Cancelled.`,
    },
    updatedOrders,
  };
}

export interface TransferResult {
  ok: true;
  handed_off: true;
  message: string;
  handoff: HumanHandoffPayload;
}

export function executeTransferToHuman(args: {
  customer_name?: string;
  order_id?: string | null;
  reason: string;
  summary: string;
}): TransferResult {
  const normalizedOrderId = args.order_id ? normalizeOrderId(args.order_id) || null : null;
  const handoff: HumanHandoffPayload = {
    customer_name: (args.customer_name || "Unverified caller").trim() || "Unverified caller",
    order_id: normalizedOrderId,
    reason: args.reason.trim() || "Customer requested human support",
    summary: args.summary.trim() || "Escalated by Aria so the customer does not have to repeat themselves.",
    triggered_at: new Date().toISOString(),
  };

  return {
    ok: true,
    handed_off: true,
    message:
      "Human handoff registered (simulated). Warmly let the customer know you are connecting them to a human specialist and they won't have to repeat themselves.",
    handoff,
  };
}

/**
 * Safely merges client-carried order status snapshots against canonical initial orders.
 * Prevents arbitrary forged items/prices/phones while preserving live cancellations
 * across serverless cold starts.
 */
export function hydrateOrders(overrides?: Partial<Order>[] | null): Order[] {
  const base = cloneInitialOrders();
  if (!Array.isArray(overrides) || overrides.length === 0) {
    return base;
  }

  return base.map((order) => {
    const match = overrides.find((o) => o?.order_id?.toUpperCase() === order.order_id);
    if (match && match.status === "Cancelled" && order.status === "Processing") {
      return {
        ...order,
        status: "Cancelled",
        notes:
          typeof match.notes === "string" && match.notes.trim().length > 0
            ? match.notes
            : `${order.notes} Cancelled via Aria voice support.`,
      };
    }
    return order;
  });
}
