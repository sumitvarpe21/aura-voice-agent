import { NextResponse } from "next/server";
import { getProviderHealth } from "@/lib/providers";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(getProviderHealth());
}
