import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { resolveImageUrl } from "@/lib/image-url";

const CRM_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "").replace(/\/api$/, "") || "";
const CRM_TOKEN = process.env.BACKEND_BEARER_TOKEN || "";

function normalizeAuth(token: string) {
  const t = token.trim();
  return t.startsWith("Bearer ") ? t : `Bearer ${t}`;
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  if (!session.dealerId) {
    return NextResponse.json({ data: [], total: 0 });
  }

  const { searchParams } = new URL(req.url);
  const params = new URLSearchParams();
  if (searchParams.get("search")) params.set("search", searchParams.get("search")!);
  params.set("page", searchParams.get("page") || "1");
  params.set("limit", searchParams.get("limit") || "200");

  try {
    const res = await fetch(
      `${CRM_BASE_URL}/api/admin/dealers/${session.dealerId}/dealer-products?${params}`,
      {
        headers: { Authorization: normalizeAuth(CRM_TOKEN) },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      },
    );

    if (!res.ok) {
      return NextResponse.json({ message: "Lỗi lấy danh sách sản phẩm" }, { status: 502 });
    }

    const result = await res.json();
    const raw = result.data || result;
    const items = Array.isArray(raw) ? raw : raw.data || [];
    const total = raw.total ?? items.length;

    const data = items.map((item: any) => {
      if (item.image) {
        item.image = {
          url: resolveImageUrl(item.image.url),
          thumbnail: resolveImageUrl(item.image.thumbnail),
          small: resolveImageUrl(item.image.small),
        };
      }
      return item;
    });

    return NextResponse.json({ data, total });
  } catch {
    return NextResponse.json({ message: "Không thể kết nối hệ thống" }, { status: 502 });
  }
}
