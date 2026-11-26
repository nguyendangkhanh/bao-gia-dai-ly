import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

const CRM_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "").replace(/\/api$/, "") || "";
const CRM_TOKEN = process.env.BACKEND_BEARER_TOKEN || "";

function normalizeAuth(token: string) {
  const t = token.trim();
  return t.startsWith("Bearer ") ? t : `Bearer ${t}`;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ provinceCode: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { provinceCode } = await params;
  const q = new URL(req.url).searchParams.get("q") || "";

  try {
    const path = q
      ? `${CRM_BASE_URL}/api/admin/new-wards/${encodeURIComponent(provinceCode)}/search?q=${encodeURIComponent(q)}`
      : `${CRM_BASE_URL}/api/admin/new-wards/${encodeURIComponent(provinceCode)}`;

    const res = await fetch(path, {
      headers: { Authorization: normalizeAuth(CRM_TOKEN) },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return NextResponse.json({ data: [] }, { status: 502 });
    }

    const result = await res.json();
    const data = result.data || result;
    return NextResponse.json({ data: Array.isArray(data) ? data : [] });
  } catch {
    return NextResponse.json({ data: [] }, { status: 502 });
  }
}
