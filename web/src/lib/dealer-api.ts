import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import type { DealerRecord } from "@/lib/google-sheet";

/**
 * Fetch danh sách đại lý từ CRM API (thay thế Google Sheets).
 *
 * Endpoint: GET /api/admin/dealers?isActive=true&limit=1000
 * Auth: Bearer token (reuse BACKEND_BEARER_TOKEN)
 * Cache: in-memory 5 phút + disk fallback (giống pattern Google Sheets)
 */

interface DealerFromAPI {
  id: string;
  name: string;
  shortName: string;
  groupName: string | null;
  password: string;
  type: "dealer" | "kol";
  priceTier: "agentPrice1" | "agentPrice2" | null;
  discountType: "percentage" | "agent_price";
  discountValue?: number | null;
  commissionRate: number;
  tag: string;
  isActive: boolean;
}

const DEALERS_CACHE_FILE = path.join(process.cwd(), ".data", "dealers-api-cache.json");

function mapPriceTier(priceTier: string | null | undefined): "agent1" | "agent2" {
  if (priceTier === "agentPrice2") return "agent2";
  return "agent1"; // default to agent1
}

function mapDealerToRecord(dealer: DealerFromAPI): DealerRecord {
  return {
    name: dealer.name,
    shortName: dealer.shortName,
    groupName: dealer.groupName || "Chưa phân nhóm",
    pass: dealer.password,
    priceTier: mapPriceTier(dealer.priceTier),
  };
}

function normalizeBaseUrl(baseUrl: string) {
  const clean = baseUrl.replace(/\/+$/, "");
  return clean.endsWith("/api") ? clean.slice(0, -4) : clean;
}

function normalizeAuthHeader(token: string) {
  return token.trim().startsWith("Bearer ") ? token.trim() : `Bearer ${token.trim()}`;
}

async function fetchDealersFromAPI(): Promise<DealerRecord[]> {
  const baseUrl = process.env.CRM_API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "";
  const token = process.env.CRM_API_BEARER_TOKEN || process.env.BACKEND_BEARER_TOKEN || "";

  if (!baseUrl || !token) {
    throw new Error("Missing CRM_API_BASE_URL/NEXT_PUBLIC_API_BASE_URL or CRM_API_BEARER_TOKEN/BACKEND_BEARER_TOKEN");
  }

  const normalized = normalizeBaseUrl(baseUrl);
  const url = `${normalized}/api/admin/dealers?isActive=true&limit=1000`;
  const authorization = normalizeAuthHeader(token);

  const res = await fetch(url, {
    headers: {
      Authorization: authorization,
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new Error(`CRM_API_ERROR:${res.status} ${res.statusText}`);
  }

  const json = await res.json();
  // Backend response: { data: DealerFromAPI[], total: number }
  const dealers: DealerFromAPI[] = json.data || [];

  return dealers.filter((d) => d.password).map(mapDealerToRecord);
}

// ── Disk cache ──────────────────────────────────────────

async function readDealerDiskCache(): Promise<DealerRecord[] | null> {
  try {
    const raw = await fs.readFile(DEALERS_CACHE_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.dealers) && parsed.dealers.length > 0) {
      return parsed.dealers as DealerRecord[];
    }
    return null;
  } catch {
    return null;
  }
}

async function writeDealerDiskCache(dealers: DealerRecord[]): Promise<void> {
  try {
    await fs.mkdir(path.dirname(DEALERS_CACHE_FILE), { recursive: true });
    await fs.writeFile(
      DEALERS_CACHE_FILE,
      JSON.stringify({ updatedAt: new Date().toISOString(), dealers }, null, 2),
      "utf-8",
    );
  } catch {
    // non-critical, ignore
  }
}

// ── In-memory cache ─────────────────────────────────────

let memCache: { dealers: DealerRecord[]; fetchedAt: number } | null = null;
const MEM_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export async function getDealersFromAPI(): Promise<DealerRecord[]> {
  // 1. Return in-memory cache if still fresh
  if (memCache && Date.now() - memCache.fetchedAt < MEM_CACHE_TTL_MS) {
    return memCache.dealers;
  }

  // 2. Try fetching live from CRM API
  try {
    const dealers = await fetchDealersFromAPI();
    memCache = { dealers, fetchedAt: Date.now() };
    // persist to disk asynchronously
    writeDealerDiskCache(dealers).catch(() => {});
    return dealers;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);

    // Re-throw config errors (not transient)
    if (msg.includes("Missing CRM_API")) throw error;
    if (msg.includes("Missing NEXT_PUBLIC_API")) throw error;

    // 3. Transient error — try stale in-memory
    if (memCache) {
      console.warn("[dealers-api] CRM fetch failed, using stale in-memory cache:", msg);
      return memCache.dealers;
    }

    // 4. Fall back to disk cache
    const diskCached = await readDealerDiskCache();
    if (diskCached) {
      console.warn("[dealers-api] CRM fetch failed, using disk cache:", msg);
      memCache = { dealers: diskCached, fetchedAt: Date.now() - MEM_CACHE_TTL_MS + 60_000 };
      return diskCached;
    }

    // 5. No cache at all
    throw new Error(`CRM_API_FETCH_FAILED:${msg}`);
  }
}
