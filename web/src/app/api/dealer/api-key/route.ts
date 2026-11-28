import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getApiKeyStatusForDealer, issueApiKeyByDealerId, revokeApiKeyByDealerId } from "@/lib/dealer-api-keys";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const status = await getApiKeyStatusForDealer(session.dealerId);
  return NextResponse.json(status);
}

export async function POST() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const result = await issueApiKeyByDealerId(session.dealerId);
    return NextResponse.json({ ok: true, apiKey: result.apiKey, createdAt: new Date().toISOString() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Issue failed" }, { status: 400 });
  }
}

export async function DELETE() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const removed = await revokeApiKeyByDealerId(session.dealerId);
  return NextResponse.json({ ok: removed });
}
