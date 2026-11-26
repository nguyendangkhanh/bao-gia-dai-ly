import "server-only";

const cache = new Map<string, { active: boolean; ts: number }>();
const TTL = 60_000;

function getApiBase() {
  const url = process.env.CRM_API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "";
  return url.replace(/\/+$/, "").replace(/\/api$/, "");
}

function getToken() {
  const t = process.env.BACKEND_BEARER_TOKEN || "";
  return t.startsWith("Bearer ") ? t : `Bearer ${t}`;
}

export async function isDealerActive(dealerId: string): Promise<boolean> {
  const key = `id:${dealerId}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.ts < TTL) return cached.active;

  try {
    const res = await fetch(`${getApiBase()}/api/admin/dealers/${dealerId}`, {
      headers: { Authorization: getToken() },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return true;
    const json = await res.json();
    const dealer = json.data || json;
    const active = dealer.isActive !== false;
    cache.set(key, { active, ts: Date.now() });
    return active;
  } catch {
    return true;
  }
}

const idCache = new Map<string, { id: string | null; ts: number }>();

export async function getDealerIdByShortName(shortName: string): Promise<string | null> {
  const key = shortName.toLowerCase();
  const cached = idCache.get(key);
  if (cached && Date.now() - cached.ts < TTL) return cached.id;

  try {
    const res = await fetch(
      `${getApiBase()}/api/admin/dealers?search=${encodeURIComponent(shortName)}&isActive=true&limit=5`,
      {
        headers: { Authorization: getToken() },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return null;
    const json = await res.json();
    const dealers: any[] = json.data || [];
    const match = dealers.find(
      (d: any) => d.shortName?.toLowerCase() === key,
    );
    const id = match?.id ? String(match.id) : null;
    idCache.set(key, { id, ts: Date.now() });
    return id;
  } catch {
    return null;
  }
}

export async function isDealerActiveByShortName(shortName: string): Promise<boolean> {
  const key = `sn:${shortName.toLowerCase()}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.ts < TTL) return cached.active;

  try {
    const res = await fetch(
      `${getApiBase()}/api/admin/dealers?search=${encodeURIComponent(shortName)}&isActive=true&limit=5`,
      {
        headers: { Authorization: getToken() },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!res.ok) return true;
    const json = await res.json();
    const dealers: any[] = json.data || [];
    const match = dealers.find(
      (d: any) => d.shortName?.toLowerCase() === shortName.toLowerCase(),
    );
    const active = !!match;
    cache.set(key, { active, ts: Date.now() });
    return active;
  } catch {
    return true;
  }
}
