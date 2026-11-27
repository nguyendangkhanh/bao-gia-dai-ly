import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

const CRM_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "").replace(/\/api$/, "") || "";
const CRM_TOKEN = process.env.BACKEND_BEARER_TOKEN || "";

function normalizeAuth(token: string) {
  const t = token.trim();
  return t.startsWith("Bearer ") ? t : `Bearer ${t}`;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("84") && digits.length >= 10) {
    return "0" + digits.slice(2);
  }
  return digits;
}

function badRequest(msg: string) {
  return NextResponse.json({ message: msg }, { status: 400 });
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
  params.set("dealerId", session.dealerId);
  if (searchParams.get("status")) params.set("status", searchParams.get("status")!);
  if (searchParams.get("periodMonth")) params.set("periodMonth", searchParams.get("periodMonth")!);
  params.set("page", searchParams.get("page") || "1");
  params.set("limit", searchParams.get("limit") || "50");

  try {
    const res = await fetch(`${CRM_BASE_URL}/api/admin/dealer-commissions?${params}`, {
      headers: { Authorization: normalizeAuth(CRM_TOKEN) },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      return NextResponse.json({ message: "Lỗi lấy danh sách đơn hàng" }, { status: 502 });
    }

    const result = await res.json();
    const raw = result.data || result;
    const data = Array.isArray(raw) ? raw : raw.data || [];
    const total = raw.total ?? data.length;

    return NextResponse.json({ data, total });
  } catch {
    return NextResponse.json({ message: "Không thể kết nối hệ thống" }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ message: "Phiên đăng nhập hết hạn, vui lòng đăng nhập lại" }, { status: 401 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return badRequest("Dữ liệu không hợp lệ");
  }

  const { customer, shippingAddress, lineItems, paymentMethod, requiresInstallation, installationNotes, vat, notes, customerDiscountPercent, locationId } = body;

  // --- Validate customer ---
  if (!customer || typeof customer !== "object") {
    return badRequest("Thiếu thông tin khách hàng");
  }
  const custName = String(customer.name || "").trim();
  const custPhone = normalizePhone(String(customer.phone || ""));
  if (!custName) return badRequest("Vui lòng nhập họ tên khách hàng");
  if (custPhone.length < 9 || custPhone.length > 11) {
    return badRequest("Số điện thoại không hợp lệ (cần 9-11 số)");
  }

  // --- Validate address ---
  if (!shippingAddress || typeof shippingAddress !== "object") {
    return badRequest("Thiếu địa chỉ giao hàng");
  }
  const addr = String(shippingAddress.address || "").trim();
  const addrCity = String(shippingAddress.city || "").trim();
  if (!addr) return badRequest("Vui lòng nhập địa chỉ giao hàng");
  if (!addrCity) return badRequest("Vui lòng chọn Tỉnh/Thành phố");

  // --- Validate lineItems ---
  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    return badRequest("Giỏ hàng trống");
  }

  const validationErrors: string[] = [];
  for (let i = 0; i < lineItems.length; i++) {
    const li = lineItems[i];
    if (!li.variantId || typeof li.variantId !== "number" || li.variantId <= 0) {
      validationErrors.push(`Sản phẩm ${i + 1}: mã sản phẩm không hợp lệ`);
    }
    if (!li.quantity || typeof li.quantity !== "number" || li.quantity <= 0 || !Number.isInteger(li.quantity)) {
      validationErrors.push(`Sản phẩm ${i + 1}: số lượng không hợp lệ`);
    }
    if (typeof li.retailPrice !== "number" || li.retailPrice < 0) {
      validationErrors.push(`Sản phẩm ${i + 1}: giá bán lẻ không hợp lệ`);
    }
    if (typeof li.dealerPrice !== "number" || li.dealerPrice < 0) {
      validationErrors.push(`Sản phẩm ${i + 1}: giá đại lý không hợp lệ`);
    }
  }
  if (validationErrors.length > 0) {
    return badRequest(validationErrors.join(". "));
  }

  // --- Build CRM payload ---
  const dealerTag = session.shortName;
  const SUPER_ADMIN_USER_ID = 22;
  const assigneeId = session.assignedStaffId || SUPER_ADMIN_USER_ID;
  const orderTags = session.tags.length > 0
    ? session.tags.map((t) => ({ name: t }))
    : [{ name: dealerTag }];

  const isKol = session.discountType === "percentage" && session.commissionRate > 0;
  const custDiscPct = isKol ? Math.min(Math.max(Number(customerDiscountPercent) || 0, 0), session.commissionRate * 100) : 0;

  const noteLines: string[] = [];
  if (notes) noteLines.push(String(notes).trim());
  noteLines.push(`[Đại lý: ${dealerTag}]`);
  noteLines.push(`[SĐT KH: ${custPhone}]`);
  if (customer.email) noteLines.push(`[Email: ${String(customer.email).trim()}]`);
  if (paymentMethod) noteLines.push(`[Thanh toán: ${paymentMethod}]`);
  if (isKol) {
    noteLines.push(`[KOL chiết khấu: ${session.commissionRate * 100}% | Giảm khách: ${custDiscPct}% | Lợi nhuận KOL: ${session.commissionRate * 100 - custDiscPct}%]`);
  }
  if (requiresInstallation) {
    noteLines.push(`[Cần lắp đặt${installationNotes ? `: ${String(installationNotes).trim()}` : ""}]`);
  }
  if (vat?.required) {
    noteLines.push(`[VAT: ${vat.companyName || ""} - MST: ${vat.taxCode || ""} - ${vat.address || ""} - ${vat.email || ""}]`);
  }

  const crmLineItems = lineItems.map((item: any) => {
    const base: any = {
      productVariantId: item.variantId,
      quantity: item.quantity,
    };
    if (isKol) {
      base.price = Math.round(item.retailPrice * (1 - custDiscPct / 100));
    } else {
      base.price = item.dealerPrice;
      base.priceType = session.priceTier === "agent2" ? "agentPrice2" : "agentPrice1";
    }
    return base;
  });

  const crmShippingAddress: any = {
    firstName: custName,
    phone: custPhone,
    address1: addr,
    ward: String(shippingAddress.ward || "").trim() || undefined,
    district: String(shippingAddress.district || "").trim() || undefined,
    city: addrCity,
    country: "Vietnam",
    countryCode: "VN",
  };
  if (shippingAddress.provinceCode && typeof shippingAddress.provinceCode === "number") {
    crmShippingAddress.provinceCode = shippingAddress.provinceCode;
  }
  if (shippingAddress.wardCode && typeof shippingAddress.wardCode === "number") {
    crmShippingAddress.wardCode = shippingAddress.wardCode;
  }

  const crmPayload: any = {
    sourceName: "web",
    currency: "VND",
    taxExempt: false,
    tags: orderTags,
    assigneeId,
    note: noteLines.join("\n"),
    lineItems: crmLineItems,
    shippingAddress: crmShippingAddress,
    requiresInstallation: !!requiresInstallation,
    installationNotes: installationNotes ? String(installationNotes).trim() : null,
  };

  if (locationId && typeof locationId === "number" && locationId > 0) {
    crmPayload.locationId = locationId;
  }

  if (vat?.required) {
    crmPayload.vatRequired = true;
    crmPayload.vatCompanyName = vat.companyName || null;
    crmPayload.vatTaxCode = vat.taxCode || null;
    crmPayload.vatAddress = vat.address || null;
    crmPayload.vatEmail = vat.email || null;
  }

  try {
    const res = await fetch(`${CRM_BASE_URL}/api/admin/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: normalizeAuth(CRM_TOKEN),
      },
      body: JSON.stringify(crmPayload),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      let errMsg = "Lỗi tạo đơn hàng trên hệ thống";
      try {
        const errBody = await res.json();
        if (errBody.message) {
          const msg = Array.isArray(errBody.message) ? errBody.message.join(", ") : String(errBody.message);
          errMsg = msg;
          console.error("[order-proxy] CRM error:", res.status, msg);
        }
      } catch {
        const textBody = await res.text().catch(() => "");
        console.error("[order-proxy] CRM error:", res.status, textBody);
      }

      if (res.status === 400) return NextResponse.json({ message: errMsg }, { status: 400 });
      if (res.status === 404) return NextResponse.json({ message: "Sản phẩm không tồn tại hoặc đã ngừng bán" }, { status: 400 });
      if (res.status === 422) return NextResponse.json({ message: errMsg }, { status: 422 });
      return NextResponse.json({ message: errMsg }, { status: 502 });
    }

    const result = await res.json();
    const order = result.data || result;

    return NextResponse.json({
      orderCode: order.code || order.id,
      order: { code: order.code, id: order.id, status: order.status },
    });
  } catch (err: any) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      console.error("[order-proxy] Timeout creating order");
      return NextResponse.json({ message: "Hệ thống phản hồi chậm, vui lòng thử lại" }, { status: 504 });
    }
    console.error("[order-proxy] Error:", err.message);
    return NextResponse.json({ message: "Không thể kết nối hệ thống đặt hàng" }, { status: 502 });
  }
}
