import { getProductById } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { resolveImageUrl } from "@/lib/image-url";
import { getDealerCatalogFromAdmin } from "@/lib/dealer-catalog";
import ProductDetailClient from "./ProductDetailClient";

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;

  if (session.dealerId) {
    const catalog = await getDealerCatalogFromAdmin(session.dealerId, "");
    const catalogProduct = catalog.find((p) => String(p.id) === id);

    if (catalogProduct) {
      const variants = catalogProduct.variants
        .filter((v: any) => typeof v.dealerPrice === "number" && v.dealerPrice > 0)
        .map((v: any) => ({
          id: v.id,
          displayName: v.displayName || null,
          sku: v.sku || null,
          barcode: v.barcode || null,
          price: v.price || 0,
          dealerPrice: v.dealerPrice || 0,
          imageId: v.imageId || null,
          link: v.link || null,
          weight: v.weight || null,
        }));

      return (
        <ProductDetailClient
          product={{
            id: catalogProduct.id,
            name: catalogProduct.name,
            vendor: catalogProduct.vendor,
            description: catalogProduct.description,
            images: catalogProduct.images.map((img) => ({
              id: img.id,
              url: img.url,
              variantIds: img.variantIds,
            })),
          }}
          variants={variants}
          priceTier={session.priceTier}
        />
      );
    }
  }

  const product = await getProductById(id);
  const tierKey = session.priceTier === "agent2" ? "agentPrice2" : "agentPrice1";

  const variants = (product.variants || [])
    .filter((v) => {
      const val = tierKey === "agentPrice2" ? v.agentPrice2 : v.agentPrice1;
      return typeof val === "number" && val > 0;
    })
    .map((v) => ({
      id: v.id,
      displayName: v.displayName,
      sku: v.sku,
      barcode: v.barcode,
      price: v.price || 0,
      dealerPrice: (tierKey === "agentPrice2" ? v.agentPrice2 : v.agentPrice1) || 0,
      imageId: v.imageId,
      link: v.link || null,
      weight: v.weight || null,
    }));

  const images = (product.images || []).map((img) => ({
    id: img.id,
    url: resolveImageUrl(img.url),
    variantIds: img.variantIds,
  }));

  return (
    <ProductDetailClient
      product={{
        id: product.id,
        name: product.name,
        vendor: product.vendor,
        description: product.description,
        images,
      }}
      variants={variants}
      priceTier={session.priceTier}
    />
  );
}
