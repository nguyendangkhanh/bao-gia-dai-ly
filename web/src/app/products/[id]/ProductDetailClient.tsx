"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";

type VariantData = {
  id: number;
  displayName: string | null;
  sku: string | null;
  barcode: string | null;
  price: number;
  dealerPrice: number;
  imageId: number | null;
  link?: string | null;
  weight?: number | null;
};

type ImageData = {
  id: number;
  url: string;
  variantIds?: number[];
};

type Props = {
  product: {
    id: number;
    name: string;
    vendor: string;
    description: string | null;
    images: ImageData[];
  };
  variants: VariantData[];
  priceTier: string;
};

function fmt(n: number) {
  return n.toLocaleString("vi-VN") + "đ";
}

function getVariantImage(images: ImageData[], imageId: number | null) {
  if (!imageId) return null;
  return images.find((img) => img.id === imageId)?.url || null;
}

export default function ProductDetailClient({ product, variants, priceTier }: Props) {
  const { addItem } = useCart();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [addedId, setAddedId] = useState<number | null>(null);
  const [galleryIdx, setGalleryIdx] = useState(0);

  const images = product.images.filter((img) => img.url);

  const selectedVariant = variants[selectedIdx] || variants[0];

  const variantGallery = useMemo(() => {
    if (!selectedVariant) return images;
    const variantImg = images.find((img) => img.id === selectedVariant.imageId);
    const variantLinked = images.filter(
      (img) => img.variantIds?.includes(selectedVariant.id) && img.id !== selectedVariant.imageId
    );
    if (variantImg) {
      const rest = images.filter((img) => img.id !== variantImg.id && !variantLinked.some((v) => v.id === img.id));
      return [variantImg, ...variantLinked, ...rest];
    }
    return images;
  }, [selectedVariant, images]);

  const currentImage = variantGallery[galleryIdx] || variantGallery[0];

  const handleSelectVariant = (idx: number) => {
    setSelectedIdx(idx);
    setGalleryIdx(0);
  };

  const handleAddToCart = (v: VariantData) => {
    const imgUrl = getVariantImage(product.images, v.imageId) || product.images[0]?.url || null;
    addItem({
      variantId: v.id,
      productId: product.id,
      productName: product.name,
      variantName: v.barcode || v.displayName || v.sku || "",
      sku: v.sku,
      retailPrice: v.price,
      dealerPrice: v.dealerPrice,
      quantity: 1,
      imageUrl: imgUrl,
    });
    setAddedId(v.id);
    setTimeout(() => setAddedId((prev) => (prev === v.id ? null : prev)), 1500);
  };

  const discount = selectedVariant && selectedVariant.price > 0
    ? Math.round(((selectedVariant.price - selectedVariant.dealerPrice) / selectedVariant.price) * 100)
    : 0;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-4 pb-24 lg:pb-8 fade-in">
      {/* Back */}
      <Link
        href="/products"
        className="inline-flex items-center gap-1.5 text-sm text-orange-600 font-medium mb-4 hover:underline"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Sản phẩm
      </Link>

      <div className="lg:grid lg:grid-cols-2 lg:gap-8">
        {/* Image Gallery */}
        <div>
          {/* Main image */}
          <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-zinc-100 border border-zinc-200">
            {currentImage ? (
              <img
                src={currentImage.url}
                alt={product.name}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-zinc-300 text-lg">
                Không có ảnh
              </div>
            )}

            {variantGallery.length > 1 && (
              <>
                <button
                  onClick={() => setGalleryIdx((i) => (i - 1 + variantGallery.length) % variantGallery.length)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/80 shadow flex items-center justify-center hover:bg-white active:scale-95"
                >
                  <svg className="w-5 h-5 text-zinc-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
                </button>
                <button
                  onClick={() => setGalleryIdx((i) => (i + 1) % variantGallery.length)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/80 shadow flex items-center justify-center hover:bg-white active:scale-95"
                >
                  <svg className="w-5 h-5 text-zinc-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                </button>
                <div className="absolute bottom-3 right-3 rounded-full bg-black/50 px-2.5 py-0.5 text-xs text-white font-medium">
                  {galleryIdx + 1}/{variantGallery.length}
                </div>
              </>
            )}
          </div>

          {/* Thumbnails */}
          {variantGallery.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {variantGallery.map((img, i) => (
                <button
                  key={img.id}
                  onClick={() => setGalleryIdx(i)}
                  className={`h-16 w-16 flex-shrink-0 rounded-lg overflow-hidden border-2 transition-all ${
                    i === galleryIdx ? "border-orange-500 ring-2 ring-orange-200" : "border-zinc-200 hover:border-zinc-300"
                  }`}
                >
                  <img src={img.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="mt-5 lg:mt-0 space-y-5">
          {/* Name + Vendor */}
          <div>
            {product.vendor && (
              <span className="inline-block rounded-full bg-orange-100 text-orange-700 text-xs font-semibold px-3 py-1 mb-2">
                {product.vendor}
              </span>
            )}
            <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 leading-tight">{product.name}</h1>
          </div>

          {/* Selected variant pricing */}
          {selectedVariant && (
            <div className="rounded-xl bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-200 p-4">
              <div className="flex items-baseline gap-3">
                <span className="text-2xl sm:text-3xl font-bold text-orange-600">
                  {fmt(selectedVariant.dealerPrice)}
                </span>
                {selectedVariant.price > selectedVariant.dealerPrice && (
                  <>
                    <span className="text-base text-zinc-400 line-through">{fmt(selectedVariant.price)}</span>
                    {discount > 0 && (
                      <span className="rounded-md bg-red-500 text-white text-xs font-bold px-2 py-0.5">
                        -{discount}%
                      </span>
                    )}
                  </>
                )}
              </div>
              <p className="text-xs text-zinc-500 mt-1">
                Giá {priceTier === "agent2" ? "Đại lý 2" : "Đại lý 1"} · {selectedVariant.barcode || selectedVariant.displayName || ""}
              </p>
            </div>
          )}

          {/* Variant selector */}
          {variants.length > 1 && (
            <div>
              <p className="text-sm font-semibold text-zinc-700 mb-2">Chọn phiên bản ({variants.length})</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {variants.map((v, idx) => {
                  const isActive = idx === selectedIdx;
                  const img = getVariantImage(product.images, v.imageId);
                  return (
                    <button
                      key={v.id}
                      onClick={() => handleSelectVariant(idx)}
                      className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-all ${
                        isActive
                          ? "border-orange-500 bg-orange-50 shadow-sm"
                          : "border-zinc-200 bg-white hover:border-zinc-300"
                      }`}
                    >
                      {img ? (
                        <img src={img} alt="" className="h-12 w-12 rounded-lg object-cover flex-shrink-0" />
                      ) : (
                        <div className="h-12 w-12 rounded-lg bg-zinc-100 flex-shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-zinc-800 truncate">
                          {v.barcode || v.displayName || v.sku || `Variant #${v.id}`}
                        </p>
                        <p className="text-sm font-bold text-orange-600">{fmt(v.dealerPrice)}</p>
                      </div>
                      {isActive && (
                        <svg className="w-5 h-5 text-orange-500 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Add to cart */}
          {selectedVariant && (
            <button
              onClick={() => handleAddToCart(selectedVariant)}
              className={`w-full rounded-xl py-3.5 text-base font-bold text-white shadow-lg transition-all active:scale-[0.98] ${
                addedId === selectedVariant.id
                  ? "bg-green-500"
                  : "bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700"
              }`}
            >
              {addedId === selectedVariant.id ? "Đã thêm vào giỏ hàng" : "Thêm vào giỏ hàng"}
            </button>
          )}

          {/* All variants pricing table - compact */}
          <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
            <div className="bg-zinc-50 px-4 py-2.5 border-b border-zinc-200">
              <p className="text-sm font-semibold text-zinc-700">Bảng giá tất cả phiên bản</p>
            </div>
            <div className="divide-y divide-zinc-100">
              {variants.map((v, idx) => {
                const img = getVariantImage(product.images, v.imageId);
                const profit = v.price - v.dealerPrice;
                const isAdded = addedId === v.id;
                return (
                  <div
                    key={v.id}
                    className={`flex items-center gap-3 px-4 py-3 ${idx === selectedIdx ? "bg-orange-50/50" : ""}`}
                  >
                    {img ? (
                      <img
                        src={img}
                        alt=""
                        className="h-11 w-11 rounded-lg object-cover flex-shrink-0 border border-zinc-200 cursor-pointer"
                        onClick={() => handleSelectVariant(idx)}
                      />
                    ) : (
                      <div
                        className="h-11 w-11 rounded-lg bg-zinc-100 flex-shrink-0 cursor-pointer"
                        onClick={() => handleSelectVariant(idx)}
                      />
                    )}
                    <div className="flex-1 min-w-0" onClick={() => handleSelectVariant(idx)}>
                      <p className="text-sm font-medium text-zinc-800 truncate cursor-pointer">
                        {v.barcode || v.displayName || v.sku || "-"}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-sm font-bold text-orange-600">{fmt(v.dealerPrice)}</span>
                        {v.price > v.dealerPrice && (
                          <span className="text-xs text-zinc-400 line-through">{fmt(v.price)}</span>
                        )}
                      </div>
                      {profit > 0 && (
                        <p className="text-xs text-emerald-600 font-medium mt-0.5">
                          Lời: +{fmt(profit)}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => handleAddToCart(v)}
                      className={`flex-shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-all active:scale-95 ${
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

          {/* Description */}
          {product.description && (
            <div className="rounded-xl border border-zinc-200 bg-white p-4">
              <p className="text-sm font-semibold text-zinc-700 mb-2">Mô tả</p>
              <p className="text-sm text-zinc-600 leading-relaxed whitespace-pre-line">{product.description}</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
