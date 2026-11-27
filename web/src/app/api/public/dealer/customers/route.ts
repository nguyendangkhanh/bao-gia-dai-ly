import { NextRequest, NextResponse } from "next/server";
import { authenticatePublicApiRequest, PUBLIC_API_CORS_HEADERS } from "@/lib/public-api";

const CRM_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "").replace(/\/api$/, "") || "";
const CRM_TOKEN = process.env.BACKEND_BEARER_TOKEN || "";

function normalizeAuth(token: string) {
  const t = token.trim();
  return t.startsWith("Bearer ") ? t : `Bearer ${t}`;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_API_CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const auth = await authenticatePublicApiRequest(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim();

  if (!search || search.length < 3) {
    return NextResponse.json(
      { error: "Vui lòng nhập ít nhất 3 ký tự để tìm kiếm" },
      { status: 400, headers: PUBLIC_API_CORS_HEADERS },
    );
  }

  try {
    const res = await fetch(
      `${CRM_BASE_URL}/api/customers/phone/${encodeURIComponent(search)}`,
      {
        headers: { Authorization: normalizeAuth(CRM_TOKEN) },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );

    if (!res.ok) {
      if (res.status === 404) {
        return NextResponse.json({ customer: null }, { headers: PUBLIC_API_CORS_HEADERS });
      }
      return NextResponse.json(
        { error: "Lỗi tìm khách hàng" },
        { status: 502, headers: PUBLIC_API_CORS_HEADERS },
      );
    }

    const result = await res.json();
    const data = result.data || result;

    if (!data || !data.id) {
      return NextResponse.json({ customer: null }, { headers: PUBLIC_API_CORS_HEADERS });
    }

    const rawAddresses: any[] = data.addresses || [];
    const addresses = rawAddresses.map((a: any) => ({
      id: a.id,
      address1: a.address1 || "",
      ward: a.ward || "",
      district: a.district || "",
      city: a.city || a.province || "",
      provinceCode: a.provinceCode || null,
      isDefault: !!a.default,
    }));

    const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0] || null;

    return NextResponse.json(
      {
        customer: {
          id: data.id,
          firstName: data.firstName || "",
          lastName: data.lastName || "",
          phone: data.phone || "",
          email: data.email || "",
          address: defaultAddr,
          addresses,
        },
      },
      { headers: PUBLIC_API_CORS_HEADERS },
    );
  } catch (err: any) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return NextResponse.json(
        { error: "Hệ thống phản hồi chậm, vui lòng thử lại" },
        { status: 504, headers: PUBLIC_API_CORS_HEADERS },
      );
    }
    return NextResponse.json(
      { error: "Không thể kết nối hệ thống" },
      { status: 502, headers: PUBLIC_API_CORS_HEADERS },
    );
  }
}
