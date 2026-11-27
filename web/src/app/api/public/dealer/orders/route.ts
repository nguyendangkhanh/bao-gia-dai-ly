import { NextRequest, NextResponse } from "next/server";
import { authenticatePublicApiRequest, PUBLIC_API_CORS_HEADERS } from "@/lib/public-api";
import { getDealerIdByShortName } from "@/lib/dealer-status";

const CRM_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "").replace(/\/api$/, "") || "";
const CRM_TOKEN = process.env.BACKEND_BEARER_TOKEN || "";

function normalizeAuth(token: string) {
  const t = token.trim();
  return t.startsWith("Bearer ") ? t : `Bearer ${t}`;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_API_CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  const auth = await authenticatePublicApiRequest(req);
  if (!auth.ok) return auth.response;

  const dealerId = await getDealerIdByShortName(auth.dealer.shortName);
  if (!dealerId) {
    return NextResponse.json(
      { error: "Không tìm thấy đại lý trên hệ thống" },
      { status: 404, headers: PUBLIC_API_CORS_HEADERS },
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400, headers: PUBLIC_API_CORS_HEADERS });
  }

  const { lineItems, customerInfo, locationId, note, hasVat } = body;

  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    return NextResponse.json({ error: "lineItems is required and must be non-empty" }, { status: 400, headers: PUBLIC_API_CORS_HEADERS });
  }

  if (!customerInfo?.phone) {
    return NextResponse.json({ error: "customerInfo.phone is required" }, { status: 400, headers: PUBLIC_API_CORS_HEADERS });
  }

  try {
    const res = await fetch(`${CRM_BASE_URL}/api/admin/dealers/${dealerId}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: normalizeAuth(CRM_TOKEN),
      },
      body: JSON.stringify({ lineItems, customerInfo, locationId, note, hasVat }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      let errMsg = "Lỗi tạo đơn hàng";
      try {
        const errBody = await res.json();
        if (errBody.message) {
          errMsg = Array.isArray(errBody.message) ? errBody.message.join(", ") : String(errBody.message);
        }
      } catch {}
      return NextResponse.json({ error: errMsg }, { status: res.status >= 500 ? 502 : res.status, headers: PUBLIC_API_CORS_HEADERS });
    }

    const result = await res.json();
    return NextResponse.json(result.data || result, { headers: PUBLIC_API_CORS_HEADERS });
  } catch (err: any) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return NextResponse.json({ error: "Hệ thống phản hồi chậm, vui lòng thử lại" }, { status: 504, headers: PUBLIC_API_CORS_HEADERS });
    }
    return NextResponse.json({ error: "Không thể kết nối hệ thống đặt hàng" }, { status: 502, headers: PUBLIC_API_CORS_HEADERS });
  }
}
