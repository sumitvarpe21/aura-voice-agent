import type { Order, ReplyLength, VoiceOption, VoiceSettings, VoiceTone } from "./types";

export const BRAND_NAME = "Aura Skincare";
export const AGENT_NAME = "Aria";

export interface PolicyItem {
  id: string;
  title: string;
  rule: string;
}

/** Exact brand policies from Section 5 of the assignment */
export const AURA_POLICIES: PolicyItem[] = [
  {
    id: "shipping",
    title: "Shipping",
    rule: "Free on orders of ₹499 and above. Below ₹499, shipping is ₹50. Delivery takes 3–5 business days.",
  },
  {
    id: "returns",
    title: "Returns",
    rule: "Accepted within 7 days of delivery, only for unopened, unused items in original packaging.",
  },
  {
    id: "damaged",
    title: "Damaged or defective items",
    rule: "Must be reported within 48 hours of delivery, with photos, for a replacement.",
  },
  {
    id: "cancellation",
    title: "Cancellation",
    rule: "Allowed only while the order is in Processing. Once it is Shipped or Out for Delivery it cannot be cancelled, but the customer may refuse it at the door.",
  },
  {
    id: "cod",
    title: "Cash on Delivery (COD)",
    rule: "Available for orders up to ₹2,500. Cash or UPI at the door.",
  },
  {
    id: "discounts",
    title: "Discounts",
    rule: "Aria can mention an offer only if the manager has added it in Custom instructions.",
  },
  {
    id: "skin_health",
    title: "Skin and health questions",
    rule: "Aria does not give medical advice. She suggests speaking to a doctor.",
  },
];

/** Exact mock orders from Section 5 of the assignment */
export const INITIAL_ORDERS: Order[] = [
  {
    order_id: "ORD-101",
    customer_name: "Priya Sharma",
    phone_last4: "4321",
    item: "Vitamin C Serum (30ml)",
    value_inr: 699,
    payment_method: "Prepaid",
    status: "Out for Delivery",
    notes: "BlueDart BD-982103. Expected by 6 PM today.",
  },
  {
    order_id: "ORD-102",
    customer_name: "Rahul Verma",
    phone_last4: "8890",
    item: "Hydrating Sunscreen SPF 50",
    value_inr: 499,
    payment_method: "Prepaid",
    status: "Delivered",
    notes: "Delhivery DL-441029. Delivered 14 days ago.",
  },
  {
    order_id: "ORD-103",
    customer_name: "Ananya Patel",
    phone_last4: "1177",
    item: "Green Tea Face Wash + Toner",
    value_inr: 850,
    payment_method: "COD",
    status: "Processing",
    notes: "Ordered 3 hours ago.",
  },
  {
    order_id: "ORD-104",
    customer_name: "Karan Mehta",
    phone_last4: "5602",
    item: "Night Repair Cream",
    value_inr: 1250,
    payment_method: "Prepaid",
    status: "Delivered",
    notes: "BlueDart BD-982377. Delivered 3 days ago.",
  },
  {
    order_id: "ORD-105",
    customer_name: "Sneha Iyer",
    phone_last4: "7345",
    item: "Skincare Gift Box",
    value_inr: 2799,
    payment_method: "Prepaid",
    status: "Shipped",
    notes: "Delhivery DL-441506. Expected in 2 days.",
  },
  {
    order_id: "ORD-106",
    customer_name: "Imran Khan",
    phone_last4: "2468",
    item: "Rose Toner (glass bottle)",
    value_inr: 450,
    payment_method: "COD",
    status: "Delivered",
    notes: "BlueDart BD-982410. Delivered yesterday.",
  },
];

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: "aria-warm",
    label: "Priya — Warm",
    style: "Friendly, natural Indian English & Hinglish",
    provider: "sarvam",
    providerVoiceId: "priya",
    sampleText: "Hi! I'm Aria from Aura Skincare. How can I help with your order today?",
  },
  {
    id: "aria-clear",
    label: "Ishita — Clear",
    style: "Crisp, calm & polished studio tone",
    provider: "sarvam",
    providerVoiceId: "ishita",
    sampleText: "Hello! Welcome to Aura Skincare support. Please share your order ID to get started.",
  },
  {
    id: "aria-gentle",
    label: "Shreya — Gentle",
    style: "Soft, reassuring & empathetic voice",
    provider: "sarvam",
    providerVoiceId: "shreya",
    sampleText: "Namaste! I completely understand, and I'm right here to help you sort this out.",
  },
];

/** Cartesia fallback mapping if SARVAM_API_KEY is absent and CARTESIA_API_KEY is used */
export const CARTESIA_VOICE_MAP: Record<string, string> = {
  "aria-warm": "f786b574-daa5-4673-aa0c-cbe3e8534c02", // Katie (warm female)
  "aria-clear": "79a125e8-cd45-4c13-8a67-188112f4dd22", // British Lady / clear
  "aria-gentle": "694f9389-aac1-45b6-b726-9d9369183238", // Sarah (gentle female)
};

export const TONE_GUIDANCE: Record<VoiceTone, { description: string; promptRule: string }> = {
  Friendly: {
    description: "Warm, upbeat, conversational and approachable.",
    promptRule:
      "Speak warmly and enthusiastically like a helpful skincare specialist talking to a friend. Use light, upbeat phrasing (e.g., 'Happy to help!', 'Sure thing!', 'Great news!'), stay approachable, and keep energy cheerful.",
  },
  Formal: {
    description: "Polite, composed, structured and professional.",
    promptRule:
      "Speak in a refined, courteous, and strictly professional tone. Avoid casual slang or contractions where natural. Address the customer respectfully (e.g., 'Certainly', 'Thank you for verifying', 'May I assist you further?', and 'aap'/'ji' in Hindi).",
  },
  Empathetic: {
    description: "Gentle, validating, patient and deeply reassuring.",
    promptRule:
      "Lead by acknowledging the customer's feelings or inconvenience before giving facts (e.g., 'I completely understand how frustrating that must be', 'I'm really sorry about that', 'Let's get this sorted for you right away'). Keep wording calm, caring, and reassuring.",
  },
};

export const LENGTH_GUIDANCE: Record<ReplyLength, { description: string; promptRule: string }> = {
  Short: {
    description: "1–2 crisp sentences for fast phone calls.",
    promptRule:
      "Keep every reply crisp and fast: 1 to 2 short spoken sentences (ideally under 22 words) unless reading out essential verification or order details.",
  },
  Detailed: {
    description: "3–4 helpful sentences with full policy context.",
    promptRule:
      "Provide thorough, clear explanations in 3 to 4 spoken sentences, briefly including the relevant policy reason and helpful next steps so the customer has full clarity.",
  },
};

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  speed: 1.0,
  tone: "Friendly",
  voiceId: "aria-warm",
  language: "Auto-detect",
  replyLength: "Short",
  customInstructions: "",
};

export function cloneInitialOrders(): Order[] {
  return INITIAL_ORDERS.map((order) => ({ ...order }));
}
