import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const PROTECTED_PATHS = ["/products", "/quotation", "/api-key", "/checkout", "/orders"];
const SECRET = new TextEncoder().encode(process.env.SESSION_SECRET || "dev-secret-change-me");
const COOKIE_NAME = "dealer_session";

const activeCache = new Map<string, { active: boolean; ts: number }>();
const CACHE_TTL = 30_000;

async function checkDealerActive(dealerId: string): Promise<boolean> {
  const cached = activeCache.get(dealerId);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.active;

  try {
    const baseUrl = (process.env.CRM_API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "")
      .replace(/\/+$/, "").replace(/\/api$/, "");
    const rawToken = process.env.BACKEND_BEARER_TOKEN || "";
    const token = rawToken.startsWith("Bearer ") ? rawToken : `Bearer ${rawToken}`;

    const res = await fetch(`${baseUrl}/api/admin/dealers/${dealerId}`, {
      headers: { Authorization: token },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return true;
    const json = await res.json();
    const dealer = json.data || json;
    const active = dealer.isActive !== false;
    activeCache.set(dealerId, { active, ts: Date.now() });
    return active;
  } catch {
    return true;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isProtected = PROTECTED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!isProtected) return NextResponse.next();

  const sessionToken = req.cookies.get(COOKIE_NAME)?.value;
  if (!sessionToken) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  try {
    const { payload } = await jwtVerify(sessionToken, SECRET);
    const dealerId = String(payload.dealerId || "");

    if (dealerId) {
      const active = await checkDealerActive(dealerId);
      if (!active) {
        const response = NextResponse.redirect(new URL("/login", req.url));
        response.cookies.delete(COOKIE_NAME);
        return response;
      }
    }
  } catch {
    const response = NextResponse.redirect(new URL("/login", req.url));
    response.cookies.delete(COOKIE_NAME);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/products/:path*", "/quotation/:path*", "/api-key/:path*", "/checkout/:path*", "/orders/:path*"],
};
