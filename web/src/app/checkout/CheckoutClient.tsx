"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { resolveImageUrl } from "@/lib/image-url";
import { CheckoutData } from "@/types/cart";

function formatVnd(n: number) {
  return n.toLocaleString("vi-VN") + "đ";
}

const HCM_HN_CITIES = [
  "hồ chí minh", "ho chi minh", "hcm", "tp.hcm", "tp hcm",
  "hà nội", "ha noi", "hn",
];

function isHcmOrHn(city: string) {
  return HCM_HN_CITIES.some((c) => city.toLowerCase().includes(c));
}

interface Province {
  id: number;
  name: string;
}

interface Ward {
  id: number;
  name: string;
  provinceCode?: number;
}

interface FoundCustomer {
  id: number;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  address: {
    address1: string;
    ward: string;
    district: string;
    city: string;
    provinceCode: number | null;
  } | null;
}

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function SearchSelect({
  placeholder,
  value,
  options,
  onSearch,
  onSelect,
  onClear,
  disabled,
  required,
  loading,
}: {
  placeholder: string;
  value: string;
  options: { id: number; name: string }[];
  onSearch: (q: string) => void;
  onSelect: (item: { id: number; name: string }) => void;
  onClear: () => void;
  disabled?: boolean;
  required?: boolean;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const filtered = search
    ? options.filter((o) => o.name.toLowerCase().includes(search.toLowerCase()))
    : options;

  return (
    <div ref={ref} className="relative">
      {value ? (
        <div className="flex items-center border rounded-lg px-3 py-2 text-sm bg-white">
          <span className="flex-1">{value}</span>
          {!disabled && (
            <button
              type="button"
              onClick={() => {
                onClear();
                setSearch("");
                setOpen(true);
              }}
              className="ml-2 text-zinc-400 hover:text-zinc-600"
            >
              ✕
            </button>
          )}
        </div>
      ) : (
        <input
          type="text"
          placeholder={placeholder}
          value={search}
          disabled={disabled}
          required={required}
          onChange={(e) => {
            setSearch(e.target.value);
            onSearch(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            if (!search) onSearch("");
          }}
          className="w-full border rounded-lg px-3 py-2 text-sm disabled:bg-zinc-100 disabled:text-zinc-400"
        />
      )}
      {open && !value && (
        <div className="absolute z-20 mt-1 w-full bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto">
          {loading ? (
            <div className="px-3 py-2 text-sm text-zinc-400">Đang tải...</div>
          ) : filtered.length === 0 ? (
            <div className="px-3 py-2 text-sm text-zinc-400">Không tìm thấy</div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item);
                  setSearch("");
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 text-sm hover:bg-orange-50 transition-colors"
              >
                {item.name}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

interface Props {
  discountType: "agent_price" | "percentage";
  commissionRate: number;
}

export default function CheckoutClient({ discountType, commissionRate }: Props) {
  const router = useRouter();
  const { items, dealerTotal, retailTotal, clear } = useCart();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [ward, setWard] = useState("");
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState("");

  const [customerLoading, setCustomerLoading] = useState(false);
  const [foundCustomer, setFoundCustomer] = useState<FoundCustomer | null>(null);
  const [customerChecked, setCustomerChecked] = useState(false);

  const [provinces, setProvinces] = useState<Province[]>([]);
  const [provincesLoading, setProvincesLoading] = useState(false);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState<number | null>(null);

  const [wards, setWards] = useState<Ward[]>([]);
  const [wardsLoading, setWardsLoading] = useState(false);
  const [selectedWardCode, setSelectedWardCode] = useState<number | null>(null);

  const [requiresInstallation, setRequiresInstallation] = useState(false);
  const [installationNotes, setInstallationNotes] = useState("");

  const [paymentMethod, setPaymentMethod] = useState<"SEPAY" | "QR" | "CASH">("SEPAY");

  const [vatRequired, setVatRequired] = useState(false);
  const [vatCompanyName, setVatCompanyName] = useState("");
  const [vatTaxCode, setVatTaxCode] = useState("");
  const [vatAddress, setVatAddress] = useState("");
  const [vatEmail, setVatEmail] = useState("");

  const [notes, setNotes] = useState("");
  const [locationId, setLocationId] = useState<number>(1);

  const isKol = discountType === "percentage" && commissionRate > 0;
  const maxDiscountPct = Math.round(commissionRate * 100);
  const [customerDiscountPct, setCustomerDiscountPct] = useState(0);

  const kolPricing = useMemo(() => {
    if (!isKol) return null;
    const totalRetail = items.reduce((s, i) => s + i.retailPrice * i.quantity, 0);
    const customerDiscount = Math.round(totalRetail * customerDiscountPct / 100);
    const customerPays = totalRetail - customerDiscount;
    const dealerProfitPct = commissionRate * 100 - customerDiscountPct;
    const dealerProfit = Math.round(totalRetail * dealerProfitPct / 100);
    return { totalRetail, customerDiscount, customerPays, dealerProfitPct, dealerProfit };
  }, [isKol, items, customerDiscountPct, commissionRate]);

  const showInstallation = isHcmOrHn(city);

  // --- Customer phone lookup ---
  const debouncedPhone = useDebounce(phone, 600);
  const lastLookedUpPhone = useRef("");

  useEffect(() => {
    const cleaned = debouncedPhone.replace(/\D/g, "");
    if (cleaned.length < 8 || cleaned === lastLookedUpPhone.current) {
      if (cleaned.length < 8) {
        setFoundCustomer(null);
        setCustomerChecked(false);
      }
      return;
    }
    lastLookedUpPhone.current = cleaned;
    setCustomerLoading(true);
    fetch(`/api/customers/phone/${encodeURIComponent(cleaned)}`)
      .then((r) => r.json())
      .then((data) => {
        setCustomerChecked(true);
        if (data.customer) {
          setFoundCustomer(data.customer);
          const c = data.customer as FoundCustomer;
          const fullName = [c.firstName, c.lastName].filter(Boolean).join(" ");
          if (fullName && !name) setName(fullName);
          if (c.email && !email) setEmail(c.email);
          if (c.address) {
            if (c.address.address1 && !address) setAddress(c.address.address1);
            if (c.address.district && !district) setDistrict(c.address.district);
            if (c.address.city && !city) {
              setCity(c.address.city);
              if (c.address.provinceCode) {
                setSelectedProvinceCode(c.address.provinceCode);
              }
            }
            if (c.address.ward && !ward) setWard(c.address.ward);
          }
        } else {
          setFoundCustomer(null);
        }
      })
      .catch(() => {
        setFoundCustomer(null);
        setCustomerChecked(true);
      })
      .finally(() => setCustomerLoading(false));
  }, [debouncedPhone]);

  // --- Provinces fetch ---
  const fetchProvinces = useCallback((q: string) => {
    setProvincesLoading(true);
    fetch(`/api/provinces${q ? `?q=${encodeURIComponent(q)}` : ""}`)
      .then((r) => r.json())
      .then((data) => setProvinces(data.data || []))
      .catch(() => setProvinces([]))
      .finally(() => setProvincesLoading(false));
  }, []);

  // --- Wards fetch ---
  const fetchWards = useCallback(
    (q: string) => {
      if (!selectedProvinceCode) return;
      setWardsLoading(true);
      fetch(`/api/wards/${selectedProvinceCode}${q ? `?q=${encodeURIComponent(q)}` : ""}`)
        .then((r) => r.json())
        .then((data) => setWards(data.data || []))
        .catch(() => setWards([]))
        .finally(() => setWardsLoading(false));
    },
    [selectedProvinceCode],
  );

  // Load wards when province changes
  useEffect(() => {
    if (selectedProvinceCode) {
      setWard("");
      setSelectedWardCode(null);
      setWards([]);
      fetchWards("");
    }
  }, [selectedProvinceCode]);

  if (items.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-zinc-500 mb-4">Giỏ hàng trống</p>
          <a href="/products" className="text-orange-500 hover:underline">Quay lại sản phẩm</a>
        </div>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !address.trim() || !city.trim()) {
      setError("Vui lòng điền đầy đủ thông tin bắt buộc");
      return;
    }

    setSubmitting(true);
    setError("");

    const data: CheckoutData = {
      customer: { name: name.trim(), phone: phone.trim(), email: email.trim() || undefined },
      shippingAddress: {
        address: address.trim(),
        ward: ward.trim(),
        district: district.trim(),
        city: city.trim(),
        provinceCode: selectedProvinceCode,
        wardCode: selectedWardCode,
      },
      requiresInstallation,
      installationNotes: installationNotes.trim() || undefined,
      paymentMethod,
      vat: vatRequired
        ? {
            required: true,
            companyName: vatCompanyName.trim(),
            taxCode: vatTaxCode.trim(),
            address: vatAddress.trim(),
            email: vatEmail.trim(),
          }
        : undefined,
      notes: notes.trim() || undefined,
    };

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          locationId,
          lineItems: items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            retailPrice: item.retailPrice,
            dealerPrice: item.dealerPrice,
          })),
          ...(isKol ? { customerDiscountPercent: customerDiscountPct } : {}),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "Lỗi tạo đơn" }));
        throw new Error(err.message || "Lỗi tạo đơn hàng");
      }

      const result = await res.json();
      clear();
      router.push(`/orders/${result.order?.code || result.orderCode || "success"}`);
    } catch (err: any) {
      setError(err.message || "Đã xảy ra lỗi");
    } finally {
      setSubmitting(false);
    }
  }

  const finalTotal = isKol ? kolPricing!.customerPays : dealerTotal;

  return (
    <div className="min-h-screen bg-zinc-50">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-6">Đặt hàng</h1>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Order summary */}
          <section className="bg-white rounded-lg p-4 shadow-sm">
            <h2 className="font-semibold mb-3">Sản phẩm</h2>
            <div className="space-y-2">
              {items.map((item) => (
                <div key={item.variantId} className="flex items-center gap-3 text-sm">
                  {item.imageUrl && (
                    <img
                      src={resolveImageUrl(item.imageUrl)}
                      alt=""
                      className="w-10 h-10 object-cover rounded"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="truncate">{item.productName} - {item.variantName}</p>
                  </div>
                  <span className="text-zinc-500">x{item.quantity}</span>
                  <span className="font-medium">{formatVnd(item.retailPrice * item.quantity)}</span>
                </div>
              ))}
            </div>
            {!isKol && (
              <div className="border-t mt-3 pt-3 flex justify-between">
                <span className="text-zinc-500 text-sm line-through">{formatVnd(retailTotal)}</span>
                <span className="font-semibold text-orange-600">{formatVnd(dealerTotal)}</span>
              </div>
            )}
          </section>

          {/* KOL Discount Selector */}
          {isKol && kolPricing && (
            <section className="bg-white rounded-lg p-4 shadow-sm space-y-4">
              <h2 className="font-semibold">Mức giảm giá</h2>
              <p className="text-xs text-zinc-500">
                Bạn được chiết khấu tối đa <strong>{maxDiscountPct}%</strong>. Chọn mức giảm cho khách, phần còn lại là lợi nhuận của bạn.
              </p>

              {/* Slider */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm text-zinc-600">Giảm cho khách:</label>
                  <span className="text-sm font-bold text-orange-600">{customerDiscountPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxDiscountPct}
                  step={1}
                  value={customerDiscountPct}
                  onChange={(e) => setCustomerDiscountPct(Number(e.target.value))}
                  className="w-full accent-orange-500"
                />
                <div className="flex justify-between text-xs text-zinc-400 mt-1">
                  <span>0% (giữ hết)</span>
                  <span>{maxDiscountPct}% (chia hết cho khách)</span>
                </div>
              </div>

              {/* Quick buttons */}
              <div className="flex flex-wrap gap-2">
                {[0, Math.floor(maxDiscountPct / 2), maxDiscountPct].filter((v, i, a) => a.indexOf(v) === i).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setCustomerDiscountPct(pct)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      customerDiscountPct === pct
                        ? "bg-orange-500 text-white border-orange-500"
                        : "bg-white text-zinc-600 border-zinc-300 hover:border-orange-300"
                    }`}
                  >
                    Khách {pct}% — Bạn {maxDiscountPct - pct}%
                  </button>
                ))}
              </div>

              {/* Price breakdown */}
              <div className="bg-zinc-50 rounded-lg p-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Giá gốc</span>
                  <span>{formatVnd(kolPricing.totalRetail)}</span>
                </div>
                {customerDiscountPct > 0 && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Giảm {customerDiscountPct}% cho khách</span>
                    <span className="text-red-500">-{formatVnd(kolPricing.customerDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-semibold border-t border-zinc-200 pt-2">
                  <span>Khách thanh toán</span>
                  <span>{formatVnd(kolPricing.customerPays)}</span>
                </div>
                <div className="flex justify-between font-bold text-green-600 border-t border-zinc-200 pt-2">
                  <span>Lợi nhuận của bạn ({kolPricing.dealerProfitPct}%)</span>
                  <span>{formatVnd(kolPricing.dealerProfit)}</span>
                </div>
              </div>
            </section>
          )}

          {/* Customer info */}
          <section className="bg-white rounded-lg p-4 shadow-sm space-y-3">
            <h2 className="font-semibold">Thông tin khách hàng</h2>
            <div className="relative">
              <input
                type="tel"
                placeholder="Số điện thoại *"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full border rounded-lg px-3 py-2 text-sm pr-10"
              />
              {customerLoading && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <div className="w-4 h-4 border-2 border-orange-400 border-t-transparent rounded-full animate-spin" />
                </div>
              )}
            </div>
            {customerChecked && !customerLoading && (
              <div
                className={`text-xs px-3 py-1.5 rounded-lg ${
                  foundCustomer
                    ? "bg-green-50 text-green-700 border border-green-200"
                    : "bg-zinc-50 text-zinc-500 border border-zinc-200"
                }`}
              >
                {foundCustomer
                  ? `Khách hàng: ${[foundCustomer.firstName, foundCustomer.lastName].filter(Boolean).join(" ")} — thông tin đã tự động điền`
                  : "Khách hàng mới — vui lòng nhập thông tin"}
              </div>
            )}
            <input
              type="text"
              placeholder="Họ tên *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="email"
              placeholder="Email (không bắt buộc)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
          </section>

          {/* Location / Branch */}
          <section className="bg-white rounded-lg p-4 shadow-sm space-y-3">
            <h2 className="font-semibold">Chi nhánh xuất hàng</h2>
            <div className="flex gap-3">
              {[
                { id: 1, label: "Hà Nội" },
                { id: 2, label: "Hồ Chí Minh" },
              ].map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => setLocationId(loc.id)}
                  className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border-2 transition-colors ${
                    locationId === loc.id
                      ? "border-orange-500 bg-orange-50 text-orange-700"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                  }`}
                >
                  {loc.label}
                </button>
              ))}
            </div>
          </section>

          {/* Shipping address */}
          <section className="bg-white rounded-lg p-4 shadow-sm space-y-3">
            <h2 className="font-semibold">Địa chỉ giao hàng</h2>
            <input
              type="text"
              placeholder="Địa chỉ (số nhà, đường) *"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <SearchSelect
                placeholder="Tỉnh/Thành *"
                value={city}
                options={provinces}
                onSearch={fetchProvinces}
                onSelect={(p) => {
                  setCity(p.name);
                  setSelectedProvinceCode(p.id);
                }}
                onClear={() => {
                  setCity("");
                  setSelectedProvinceCode(null);
                  setWard("");
                  setWards([]);
                }}
                required
                loading={provincesLoading}
              />
              <input
                type="text"
                placeholder="Quận/Huyện"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="border rounded-lg px-3 py-2 text-sm"
              />
              <SearchSelect
                placeholder="Phường/Xã"
                value={ward}
                options={wards}
                onSearch={fetchWards}
                onSelect={(w) => { setWard(w.name); setSelectedWardCode(w.id); }}
                onClear={() => { setWard(""); setSelectedWardCode(null); }}
                disabled={!selectedProvinceCode}
                loading={wardsLoading}
              />
            </div>
          </section>

          {/* Installation (HCM/HN only) */}
          {showInstallation && (
            <section className="bg-white rounded-lg p-4 shadow-sm space-y-3">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={requiresInstallation} onChange={(e) => setRequiresInstallation(e.target.checked)} className="rounded" />
                <span className="font-semibold">Cần lắp đặt</span>
              </label>
              {requiresInstallation && (
                <textarea placeholder="Ghi chú lắp đặt (tầng, thời gian...)" value={installationNotes} onChange={(e) => setInstallationNotes(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" rows={2} />
              )}
            </section>
          )}

          {/* Payment */}
          <section className="bg-white rounded-lg p-4 shadow-sm space-y-3">
            <h2 className="font-semibold">Phương thức thanh toán</h2>
            <div className="space-y-2">
              {[
                { value: "SEPAY" as const, label: "Chuyển khoản qua SePay" },
                { value: "QR" as const, label: "Chuyển khoản QR" },
                { value: "CASH" as const, label: "Tiền mặt (COD)" },
              ].map((opt) => (
                <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="payment" value={opt.value} checked={paymentMethod === opt.value} onChange={() => setPaymentMethod(opt.value)} />
                  <span className="text-sm">{opt.label}</span>
                </label>
              ))}
            </div>
          </section>

          {/* VAT */}
          <section className="bg-white rounded-lg p-4 shadow-sm space-y-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={vatRequired} onChange={(e) => setVatRequired(e.target.checked)} className="rounded" />
              <span className="font-semibold">Xuất VAT</span>
            </label>
            {vatRequired && (
              <div className="space-y-2">
                <input type="text" placeholder="Tên công ty" value={vatCompanyName} onChange={(e) => setVatCompanyName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
                <input type="text" placeholder="Mã số thuế" value={vatTaxCode} onChange={(e) => setVatTaxCode(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
                <input type="text" placeholder="Địa chỉ công ty" value={vatAddress} onChange={(e) => setVatAddress(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
                <input type="email" placeholder="Email nhận hóa đơn" value={vatEmail} onChange={(e) => setVatEmail(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
            )}
          </section>

          {/* Notes */}
          <section className="bg-white rounded-lg p-4 shadow-sm">
            <textarea placeholder="Ghi chú đơn hàng" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" rows={2} />
          </section>

          <p className="text-xs text-zinc-400 text-center">
            Phí vận chuyển và lắp đặt sẽ được thông báo sau khi xác nhận đơn
          </p>

          {error && <p className="text-red-500 text-sm text-center">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-orange-500 text-white py-3 rounded-lg font-semibold hover:bg-orange-600 transition-colors disabled:opacity-50"
          >
            {submitting ? "Đang xử lý..." : `Xác nhận đặt hàng — ${formatVnd(finalTotal)}`}
          </button>
        </form>
      </div>
    </div>
  );
}
