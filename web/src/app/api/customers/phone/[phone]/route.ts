import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

const CRM_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "").replace(/\/api$/, "") || "";
const CRM_TOKEN = process.env.BACKEND_BEARER_TOKEN || "";

function normalizeAuth(token: string) {
  const t = token.trim();
  return t.startsWith("Bearer ") ? t : `Bearer ${t}`;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ phone: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { phone } = await params;
  if (!phone || phone.length < 8) {
    return NextResponse.json({ message: "SĐT không hợp lệ" }, { status: 400 });
  }

  try {
    const res = await fetch(`${CRM_BASE_URL}/api/customers/phone/${encodeURIComponent(phone)}`, {
      headers: { Authorization: normalizeAuth(CRM_TOKEN) },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      if (res.status === 404) {
        return NextResponse.json({ customer: null });
      }
      return NextResponse.json({ message: "Lỗi tìm khách hàng" }, { status: 502 });
    }

    const result = await res.json();
    const data = result.data || result;

    if (!data || !data.id) {
      return NextResponse.json({ customer: null });
    }

    const rawAddresses: any[] = data.addresses || [];
    const addresses = rawAddresses.map((a: any) => ({
      id: a.id,
      address1: a.address1 || "",
      ward: a.ward || "",
      district: a.district || "",
      city: a.city || a.province || "",
      provinceCode: a.provinceCode || null,
      districtCode: a.districtCode || null,
      wardCode: a.wardCode || null,
      isDefault: !!a.default,
    }));

    const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0] || null;

    return NextResponse.json({
      customer: {
        id: data.id,
        firstName: data.firstName || "",
        lastName: data.lastName || "",
        phone: data.phone || "",
        email: data.email || "",
        address: defaultAddr,
        addresses,
      },
    });
  } catch {
    return NextResponse.json({ message: "Không thể kết nối hệ thống" }, { status: 502 });
  }
}
