"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import { useCart } from "@/components/cart/CartProvider";
import { resolveImageUrl } from "@/lib/image-url";
import type { PriceAcknowledgementVariantChange } from "@/lib/price-notifications";

type Variant = {
  id: number;
  barcode: string | null;
  displayName: string | null;
  price: number | null;
  agentPrice1: number | null;
  agentPrice2: number | null;
  imageId: number | null;
  weight?: number | null;
  packageLength?: number | null;
  packageWidth?: number | null;
  packageHeight?: number | null;
};

type Product = {
  id: number;
  name: string;
  vendor?: string | null;
  cover?: string;
  retailMin: number;
  retailMax: number;
  variants: Variant[];
  images?: { id: number; url: string; variantIds?: number[] }[];
};

function fmt(n: number) {
  return n.toLocaleString("vi-VN") + "đ";
}

function getVImg(images: { id: number; url: string }[] | undefined, imageId: number | null) {
  if (!imageId || !images) return null;
  return images.find((i) => i.id === imageId)?.url || null;
}

const GRID_OPTIONS = [
  { cols: 5, label: "5" },
  { cols: 6, label: "6" },
  { cols: 7, label: "7" },
  { cols: 8, label: "8" },
  { cols: 9, label: "9" },
  { cols: 10, label: "10" },
] as const;

const GRID_CLASS: Record<number, string> = {
  5: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5",
  6: "grid-cols-2 sm:grid-cols-4 lg:grid-cols-6",
  7: "grid-cols-2 sm:grid-cols-4 lg:grid-cols-7",
  8: "grid-cols-2 sm:grid-cols-5 lg:grid-cols-8",
  9: "grid-cols-2 sm:grid-cols-5 lg:grid-cols-9",
  10: "grid-cols-2 sm:grid-cols-6 lg:grid-cols-10",
};

export default function ProductsSectionList({
  products,
  priceTier,
}: {
  products: Product[];
  priceTier: "agent1" | "agent2";
  recentlyChangedPriceDeltas?: PriceAcknowledgementVariantChange[];
  matchedVariantIds?: Record<number, number>;
}) {
  const { addItem } = useCart();
  const [gridCols, setGridCols] = useState(5);
  const [popupProduct, setPopupProduct] = useState<Product | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [addedId, setAddedId] = useState<number | null>(null);
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [vat, setVat] = useState(false);

  const withVat = (n: number) => (vat ? Math.round(n * 1.08) : n);

  const openPopup = (p: Product) => {
    setPopupProduct(p);
    setSelectedIdx(0);
    setGalleryIdx(0);
    setVat(false);
  };

  const closePopup = () => setPopupProduct(null);

  const handleAdd = (p: Product, v: Variant) => {
    const dp = (priceTier === "agent1" ? v.agentPrice1 : v.agentPrice2) || 0;
    const img = getVImg(p.images, v.imageId) || p.cover || null;
    addItem({
      variantId: v.id,
      productId: p.id,
      productName: p.name,
      variantName: v.barcode || v.displayName || "",
      sku: null,
      retailPrice: withVat(v.price || 0),
      dealerPrice: withVat(dp),
      quantity: 1,
      imageUrl: img ? resolveImageUrl(img) : null,
    });
    setAddedId(v.id);
    setTimeout(() => setAddedId((prev) => (prev === v.id ? null : prev)), 1200);
  };

  const selectedVariant = popupProduct?.variants[selectedIdx] || null;
  const selDp = selectedVariant
    ? (priceTier === "agent1" ? selectedVariant.agentPrice1 : selectedVariant.agentPrice2) || 0
    : 0;
  const selRetail = selectedVariant?.price || 0;
  const selDiscount = selRetail > 0 && selDp < selRetail
    ? Math.round(((selRetail - selDp) / selRetail) * 100)
    : 0;

  const popupImages = useMemo(() => {
    if (!popupProduct) return [];
    const imgs = (popupProduct.images || []).filter((i) => i.url);
    if (!selectedVariant) return imgs;
    const main = imgs.find((i) => i.id === selectedVariant.imageId);
    const linked = imgs.filter(
      (i) => i.variantIds?.includes(selectedVariant.id) && i.id !== selectedVariant.imageId
    );
    if (main) {
      const rest = imgs.filter((i) => i.id !== main.id && !linked.some((l) => l.id === i.id));
      return [main, ...linked, ...rest];
    }
    return imgs;
  }, [popupProduct, selectedVariant]);

  const currentImg = popupImages[galleryIdx] || popupImages[0];

  return (
    <>
      {/* Grid column selector */}
      <div className="hidden lg:flex items-center justify-end gap-1 mb-3">
        <span className="text-xs text-zinc-400 mr-1">Hiển thị:</span>
        {GRID_OPTIONS.map((opt) => (
          <button
            key={opt.cols}
            onClick={() => setGridCols(opt.cols)}
            className={`h-7 w-7 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              gridCols === opt.cols
                ? "bg-orange-500 text-white shadow-sm"
                : "bg-zinc-100 text-zinc-500 hover:bg-zinc-200"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Product grid */}
      <div className={`grid ${GRID_CLASS[gridCols] || GRID_CLASS[3]} gap-3 sm:gap-4`}>
        {products.map((p) => {
          const prices = p.variants
            .map((v) => (priceTier === "agent1" ? v.agentPrice1 : v.agentPrice2) || 0)
            .filter((x) => x > 0);
          const dMin = prices.length ? Math.min(...prices) : 0;

          return (
            <div
              key={p.id}
              className="rounded-xl border border-zinc-200 bg-white overflow-hidden transition-shadow hover:shadow-lg cursor-pointer"
              onClick={() => openPopup(p)}
            >
              <div className="relative aspect-square bg-zinc-50 overflow-hidden">
                {p.cover ? (
                  <Image
                    src={resolveImageUrl(p.cover)}
                    alt={p.name}
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 15vw"
                    className="object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-zinc-300 text-4xl">
                    📦
                  </div>
                )}
              </div>
              <div className="p-3">
                <h3 className="text-sm font-bold text-zinc-900 leading-snug">{p.name}</h3>
                {p.vendor && (
                  <p className="text-[11px] text-zinc-400 mt-0.5">{p.vendor}</p>
                )}
                <div className="mt-1.5">
                  <span className="text-[15px] font-bold text-orange-600">{fmt(dMin)}</span>
                  {p.retailMin > 0 && (
                    <span className="text-xs text-zinc-400 line-through ml-2">{fmt(p.retailMin)}</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Product detail popup */}
      {popupProduct && (
        <div
          className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/50 lg:p-4"
          onClick={closePopup}
        >
          <div
            className="relative w-full lg:max-w-3xl h-[95dvh] lg:h-auto lg:max-h-[92vh] overflow-y-auto rounded-t-2xl lg:rounded-2xl bg-white shadow-2xl overscroll-contain"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button */}
            <button
              onClick={closePopup}
              className="absolute top-3 right-3 z-10 h-8 w-8 rounded-full bg-black/10 flex items-center justify-center text-zinc-600 hover:bg-black/20 cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <div className="lg:grid lg:grid-cols-2 lg:gap-0">
              {/* Image gallery */}
              <div className="relative bg-zinc-50 lg:rounded-l-2xl overflow-hidden">
                <div className="relative aspect-square">
                  {currentImg ? (
                    <Image
                      src={resolveImageUrl(currentImg.url)}
                      alt={popupProduct.name}
                      fill
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      className="object-contain"
                      priority
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-zinc-300 text-lg">
                      Không có ảnh
                    </div>
                  )}
                </div>
                {popupImages.length > 1 && (
                  <>
                    <button
                      onClick={() => setGalleryIdx((i) => (i - 1 + popupImages.length) % popupImages.length)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-white/80 shadow flex items-center justify-center hover:bg-white cursor-pointer"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
                    </button>
                    <button
                      onClick={() => setGalleryIdx((i) => (i + 1) % popupImages.length)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-white/80 shadow flex items-center justify-center hover:bg-white cursor-pointer"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                    </button>
                    <div className="absolute bottom-2 right-2 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white font-medium">
                      {galleryIdx + 1}/{popupImages.length}
                    </div>
                  </>
                )}
                {/* Thumbnails */}
                {popupImages.length > 1 && (
                  <div className="flex gap-1.5 p-2 overflow-x-auto no-scrollbar bg-white lg:bg-zinc-50">
                    {popupImages.slice(0, 8).map((img, i) => (
                      <button
                        key={img.id}
                        onClick={() => setGalleryIdx(i)}
                        className={`h-12 w-12 flex-shrink-0 rounded-md overflow-hidden border-2 cursor-pointer ${
                          i === galleryIdx ? "border-orange-500" : "border-zinc-200"
                        }`}
                      >
                        <Image src={resolveImageUrl(img.url)} alt="" width={48} height={48} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Product info + variants */}
              <div className="p-4 sm:p-5 space-y-4">
                {/* Name */}
                <h2 className="text-lg sm:text-xl font-bold text-zinc-900 leading-tight pr-8">
                  {popupProduct.name}
                </h2>

                {/* Selected variant pricing */}
                {selectedVariant && (
                  <div className="rounded-xl bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-200 px-4 py-3">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-2xl font-bold text-orange-600">{fmt(withVat(selDp))}</span>
                      {selRetail > selDp && (
                        <span className="text-sm text-zinc-400 line-through">{fmt(withVat(selRetail))}</span>
                      )}
                      {selDiscount > 0 && (
                        <span className="rounded-md bg-red-500 text-white text-xs font-bold px-1.5 py-0.5">
                          -{selDiscount}%
                        </span>
                      )}
                      <span
                        className={`rounded-md bg-emerald-500 text-white text-xs font-bold px-1.5 py-0.5 ${vat ? "" : "invisible"}`}
                      >
                        +8% VAT
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 mt-1">
                      Giá {priceTier === "agent2" ? "Đại lý 2" : "Đại lý 1"} · {selectedVariant.barcode || selectedVariant.displayName || ""}
                    </p>
                    <label className="mt-2 flex items-center gap-2 cursor-pointer select-none w-fit">
                      <input
                        type="checkbox"
                        checked={vat}
                        onChange={(e) => setVat(e.target.checked)}
                        className="h-4 w-4 rounded border-zinc-300 text-orange-600 accent-orange-600 cursor-pointer"
                      />
                      <span className="text-xs font-medium text-zinc-700">VAT</span>
                    </label>
                  </div>
                )}

                {/* Specs: dimensions + weight */}
                {selectedVariant && (() => {
                  const weightKg = selectedVariant.weight ? selectedVariant.weight / 1000 : null;
                  const dimensionsText = (selectedVariant.packageLength && selectedVariant.packageWidth && selectedVariant.packageHeight)
                    ? `${selectedVariant.packageLength} × ${selectedVariant.packageWidth} × ${selectedVariant.packageHeight} cm`
                    : null;
                  if (!weightKg && !dimensionsText) return null;
                  return (
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-medium text-zinc-600">
                      {dimensionsText && (
                        <span className="inline-flex items-center gap-1.5">
                          <span>📦</span>
                          <span>D×R×C: {dimensionsText}</span>
                        </span>
                      )}
                      {weightKg && (
                        <span className="inline-flex items-center gap-1.5">
                          <span>⚖️</span>
                          <span>Cân nặng: {weightKg} kg</span>
                        </span>
                      )}
                    </div>
                  );
                })()}

                {/* Unified variant list */}
                <div className="rounded-xl border border-zinc-200 overflow-hidden">
                  <div className="bg-zinc-50 px-4 py-2 border-b border-zinc-200">
                    <p className="text-sm font-semibold text-zinc-700">
                      Phiên bản ({popupProduct.variants.length})
                    </p>
                  </div>
                  <div className="divide-y divide-zinc-100 lg:max-h-[40vh] lg:overflow-y-auto">
                    {popupProduct.variants.map((v, idx) => {
                      const dpRaw = (priceTier === "agent1" ? v.agentPrice1 : v.agentPrice2) || 0;
                      const rpRaw = v.price || 0;
                      const dp = withVat(dpRaw);
                      const rp = withVat(rpRaw);
                      const profit = rpRaw - dpRaw;
                      const img = getVImg(popupProduct.images, v.imageId);
                      const isSelected = idx === selectedIdx;
                      const isAdded = addedId === v.id;

                      return (
                        <div
                          key={v.id}
                          className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors ${
                            isSelected ? "bg-orange-50/70" : "hover:bg-zinc-50"
                          }`}
                          onClick={() => {
                            setSelectedIdx(idx);
                            setGalleryIdx(0);
                          }}
                        >
                          {/* Variant image */}
                          {img ? (
                            <Image
                              src={resolveImageUrl(img)}
                              alt=""
                              width={48}
                              height={48}
                              className={`h-12 w-12 rounded-lg object-cover flex-shrink-0 border-2 ${
                                isSelected ? "border-orange-500" : "border-zinc-200"
                              }`}
                            />
                          ) : (
                            <div
                              className={`h-12 w-12 rounded-lg bg-zinc-100 flex-shrink-0 border-2 ${
                                isSelected ? "border-orange-500" : "border-zinc-200"
                              }`}
                            />
                          )}

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-zinc-800">
                              {v.barcode || v.displayName || `#${v.id}`}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-sm font-bold text-orange-600">{fmt(dp)}</span>
                              {rp > dp && (
                                <span className="text-xs text-zinc-400 line-through">{fmt(rp)}</span>
                              )}
                            </div>
                            {profit > 0 && (
                              <p className="text-xs text-emerald-600 font-medium">
                                Lời: +{fmt(profit)}
                              </p>
                            )}
                          </div>

                          {/* Add button */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAdd(popupProduct, v);
                            }}
                            className={`flex-shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                              isAdded
                                ? "bg-green-100 text-green-700"
                                : "bg-orange-100 text-orange-700 hover:bg-orange-200"
                            }`}
                          >
                            {isAdded ? "Đã thêm" : "Thêm"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Add selected to cart */}
                {selectedVariant && (
                  <button
                    onClick={() => handleAdd(popupProduct, selectedVariant)}
                    className={`w-full rounded-xl py-3 text-sm font-bold text-white shadow-lg transition-all active:scale-[0.98] cursor-pointer ${
                      addedId === selectedVariant.id
                        ? "bg-green-500"
                        : "bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700"
                    }`}
                  >
                    {addedId === selectedVariant.id
                      ? "Đã thêm vào giỏ hàng"
                      : `Thêm "${selectedVariant.barcode || selectedVariant.displayName || ""}" vào giỏ`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
