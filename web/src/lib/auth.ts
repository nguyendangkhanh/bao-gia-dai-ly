import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { isDealerActive } from "@/lib/dealer-status";

export type SessionUser = {
  dealerId: string;
  name: string;
  shortName: string;
  groupName: string;
  priceTier: "agent1" | "agent2";
  tags: string[];
  assignedStaffId: number | null;
  assignedStaffName: string | null;
  discountType: "agent_price" | "percentage";
  commissionRate: number;
};

const COOKIE_NAME = "dealer_session";
const SECRET = new TextEncoder().encode(process.env.SESSION_SECRET || "dev-secret-change-me");

function mapPriceTier(raw?: string | null): "agent1" | "agent2" {
  if (raw === "agentPrice2" || raw === "agent2") return "agent2";
  return "agent1";
}

function getAdminApiBase(): string {
  const url = process.env.CRM_API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "";
  return url.replace(/\/+$/, "").replace(/\/api$/, "");
}

export async function loginDealer(pass: string): Promise<SessionUser | null> {
  const baseUrl = getAdminApiBase();
  if (!baseUrl) throw new Error("Missing CRM_API_BASE_URL or NEXT_PUBLIC_API_BASE_URL");

  const res = await fetch(`${baseUrl}/api/public/dealer/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ credential: pass.trim() }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (res.status === 401) return null;

  if (!res.ok) {
    throw new Error(`CRM_API_ERROR:${res.status} ${res.statusText}`);
  }

  const json = await res.json();
  const dealer = json.data || json;

  return {
    dealerId: dealer.id || "",
    name: dealer.name || "",
    shortName: dealer.shortName || "",
    groupName: dealer.groupName || "Chưa phân nhóm",
    priceTier: mapPriceTier(dealer.priceTier),
    tags: Array.isArray(dealer.tags) ? dealer.tags : [],
    assignedStaffId: dealer.assignedStaff?.userId ?? null,
    assignedStaffName: dealer.assignedStaff?.name ?? null,
    discountType: dealer.discountType === "percentage" ? "percentage" : "agent_price",
    commissionRate: typeof dealer.commissionRate === "number" ? dealer.commissionRate : 0.05,
  };
}

export async function setSession(user: SessionUser) {
  const token = await new SignJWT(user).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("12h").sign(SECRET);
  const store = await cookies();
  store.set(COOKIE_NAME, token, { httpOnly: true, sameSite: "lax", secure: false, path: "/" });
}

export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, SECRET);
    const dealerId = String(payload.dealerId || "");

    if (dealerId) {
      const active = await isDealerActive(dealerId);
      if (!active) return null;
    }

    return {
      dealerId,
      name: String(payload.name || ""),
      shortName: String(payload.shortName || ""),
      groupName: String(payload.groupName || ""),
      priceTier: payload.priceTier === "agent2" ? "agent2" : "agent1",
      tags: Array.isArray(payload.tags) ? (payload.tags as string[]) : [],
      assignedStaffId: typeof payload.assignedStaffId === "number" ? payload.assignedStaffId : null,
      assignedStaffName: typeof payload.assignedStaffName === "string" ? payload.assignedStaffName : null,
      discountType: payload.discountType === "percentage" ? "percentage" : "agent_price",
      commissionRate: typeof payload.commissionRate === "number" ? payload.commissionRate : 0.05,
    };
  } catch {
    return null;
  }
}

export async function clearSession() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}
