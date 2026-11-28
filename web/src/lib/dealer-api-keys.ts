import "server-only";
import { getDealerIdByShortName } from "@/lib/dealer-status";

export type PriceTier = "agent1" | "agent2";

export type PublicDealerInfo = {
  shortName: string;
  groupName: string;
  priceTier: PriceTier;
};

export type DealerApiKeyStatus = {
  hasKey: boolean;
  apiKeySuffix: string | null;
  createdAt: string | null;
  lastUsedAt: string | null;
};

function getApiBase() {
  const url = process.env.CRM_API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "";
  return url.replace(/\/+$/, "").replace(/\/api$/, "");
}

function getToken() {
  const t = process.env.BACKEND_BEARER_TOKEN || "";
  return t.startsWith("Bearer ") ? t : `Bearer ${t}`;
}

function mapPriceTier(raw?: string | null): PriceTier {
  if (raw === "agentPrice2" || raw === "agent2") return "agent2";
  return "agent1";
}

export async function getDealerByApiKey(apiKey: string): Promise<PublicDealerInfo | null> {
  if (!apiKey || typeof apiKey !== "string") return null;
  try {
    const res = await fetch(`${getApiBase()}/api/public/dealer/validate-api-key`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: apiKey.trim() }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const data = json.data || json;
    return {
      shortName: data.shortName,
      groupName: data.groupName || "",
      priceTier: mapPriceTier(data.priceTier),
    };
  } catch {
    return null;
  }
}

async function resolveDealerId(dealerIdOrShortName: string): Promise<string | null> {
  if (dealerIdOrShortName.includes("-") && dealerIdOrShortName.length > 30) {
    return dealerIdOrShortName;
  }
  return getDealerIdByShortName(dealerIdOrShortName);
}

export async function getApiKeyStatusForDealer(dealerIdOrShortName: string): Promise<DealerApiKeyStatus> {
  const empty: DealerApiKeyStatus = { hasKey: false, apiKeySuffix: null, createdAt: null, lastUsedAt: null };
  const dealerId = await resolveDealerId(dealerIdOrShortName);
  if (!dealerId) return empty;

  try {
    const res = await fetch(`${getApiBase()}/api/admin/dealers/${dealerId}/api-key-status`, {
      headers: { Authorization: getToken() },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return empty;
    const json = await res.json();
    const data = json.data || json;
    return {
      hasKey: !!data.hasKey,
      apiKeySuffix: data.apiKeyHint ?? null,
      createdAt: null,
      lastUsedAt: null,
    };
  } catch {
    return empty;
  }
}

export async function issueApiKeyByDealerId(dealerId: string): Promise<{ apiKey: string; hint: string }> {
  const res = await fetch(`${getApiBase()}/api/admin/dealers/${dealerId}/generate-api-key`, {
    method: "POST",
    headers: { Authorization: getToken(), "Content-Type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || `Lỗi tạo API key (${res.status})`);
  }
  const json = await res.json();
  return json.data || json;
}

export async function issueApiKey(shortName: string): Promise<{ apiKey: string; hint: string }> {
  const dealerId = await getDealerIdByShortName(shortName);
  if (!dealerId) throw new Error(`Không tìm thấy đại lý "${shortName}"`);
  return issueApiKeyByDealerId(dealerId);
}

export async function revokeApiKeyByDealerId(dealerId: string): Promise<boolean> {
  try {
    const res = await fetch(`${getApiBase()}/api/admin/dealers/${dealerId}/revoke-api-key`, {
      method: "DELETE",
      headers: { Authorization: getToken() },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const json = await res.json();
    const data = json.data || json;
    return !!data.revoked;
  } catch {
    return false;
  }
}

export async function revokeApiKeyForDealer(shortName: string): Promise<boolean> {
  const dealerId = await getDealerIdByShortName(shortName);
  if (!dealerId) return false;
  return revokeApiKeyByDealerId(dealerId);
}

export async function getApiKeyRawForDealer(_shortName: string): Promise<string | null> {
  return null;
}
