import "server-only";
import { unstable_cache } from "next/cache";

type ProductFilterRules = {
  ignoreByNameInclude: string[];
  ignoreBySku: string[];
};

const FALLBACK_FILTERS: ProductFilterRules = {
  ignoreByNameInclude: [
    "sihoo",
    "gtchair",
    "T21",
    "Vera Wintex",
    "Iris Wintex",
    "[DELETE Không dùng nha anh em]",
  ],
  ignoreBySku: ["XMS.T21D", "XMS.T21X"],
};

function getApiBaseUrl(): string {
  const url = process.env.CRM_API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "";
  return url.replace(/\/+$/, "").replace(/\/api$/, "");
}

async function fetchFiltersFromBackend(): Promise<ProductFilterRules> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) return FALLBACK_FILTERS;

  try {
    const res = await fetch(`${baseUrl}/api/public/dealer/product-filters`, {
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    if (!res.ok) return FALLBACK_FILTERS;
    const json = await res.json();
    const data = json.data ?? json;
    if (Array.isArray(data.ignoreByNameInclude) && Array.isArray(data.ignoreBySku)) {
      return data;
    }
    return FALLBACK_FILTERS;
  } catch {
    return FALLBACK_FILTERS;
  }
}

const getFilterRules = unstable_cache(
  fetchFiltersFromBackend,
  ["global-product-filters"],
  { revalidate: 300, tags: ["product-filters"] },
);

export async function getProductFilterRules(): Promise<ProductFilterRules> {
  return getFilterRules();
}

export function shouldIgnoreProductSync(
  product: { name?: string; variants?: { sku?: string | null }[] },
  rules: ProductFilterRules,
) {
  const name = String(product.name || "").trim().toLowerCase();
  if (rules.ignoreByNameInclude.some((keyword) => name.includes(String(keyword).trim().toLowerCase()))) return true;
  const skus = (product.variants || []).map((v) => String(v.sku || "").trim().toUpperCase());
  return skus.some((sku) => rules.ignoreBySku.includes(sku));
}

export function filterIgnoredProductsSync<T extends { name?: string; variants?: { sku?: string | null }[] }>(
  products: T[],
  rules: ProductFilterRules,
) {
  return products.filter((p) => !shouldIgnoreProductSync(p, rules));
}

export async function shouldIgnoreProduct(product: { name?: string; variants?: { sku?: string | null }[] }) {
  const rules = await getProductFilterRules();
  return shouldIgnoreProductSync(product, rules);
}

export async function filterIgnoredProducts<T extends { name?: string; variants?: { sku?: string | null }[] }>(products: T[]) {
  const rules = await getProductFilterRules();
  return filterIgnoredProductsSync(products, rules);
}
