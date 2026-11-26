"use client";

import { useState, useEffect, useCallback, useRef } from "react";

interface ProductImage {
  url: string;
  thumbnail?: string | null;
  small?: string | null;
}

interface DealerProduct {
  productVariantId: number;
  productId: number | null;
  sku: string | null;
  barcode: string | null;
  displayName: string | null;
  productName: string | null;
  originalPrice: number;
  dealerCost: number;
  priceSource: string;
  image?: ProductImage | null;
  isHidden?: boolean;
}

interface LineItem {
  productVariantId: number;
  productName: string;
  variantName: string;
  quantity: number;
  sellingPrice: number;
  dealerPrice: number;
  image?: string | null;
}

interface CustomerAddress {
  id: number;
  address1: string;
  ward: string;
  district: string;
  city: string;
  provinceCode: number | null;
  districtCode: number | null;
  wardCode: number | null;
  isDefault: boolean;
}

interface CustomerInfo {
  phone: string;
  name: string;
  address1: string;
  ward: string;
  district: string;
  city: string;
  provinceCode: number | null;
  wardCode: number | null;
}

interface SelectOption {
  id: number;
  name: string;
}

function formatVnd(n: number) {
  return n.toLocaleString("vi-VN") + "đ";
}

function CopyBtn({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
      className="shrink-0 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold px-4 py-2 transition-colors"
    >
      {copied ? "Copied!" : label || "Copy curl"}
    </button>
  );
}

function CopyInline({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
      className="text-xs text-orange-600 hover:text-orange-700 font-medium transition-colors"
    >
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

function SearchSelect({
  placeholder,
  value,
  options,
  onSearch,
  onSelect,
  onClear,
  disabled,
  loading,
}: {
  placeholder: string;
  value: string;
  options: SelectOption[];
  onSearch: (q: string) => void;
  onSelect: (item: SelectOption) => void;
  onClear: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  const filtered = search
    ? options.filter((o) => o.name.toLowerCase().includes(search.toLowerCase()))
    : options;

  return (
    <div ref={ref} className="relative">
      {value ? (
        <div className="flex items-center border rounded-lg px-3 py-2 text-sm bg-white">
          <span className="flex-1 truncate">{value}</span>
          {!disabled && (
            <button type="button" onClick={() => { onClear(); setSearch(""); setOpen(true); }} className="ml-2 text-zinc-400 hover:text-zinc-600 text-xs">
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
          onChange={(e) => { setSearch(e.target.value); onSearch(e.target.value); setOpen(true); }}
          onFocus={() => { setOpen(true); if (!search) onSearch(""); }}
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
                onClick={() => { onSelect(item); setSearch(""); setOpen(false); }}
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

function imgSrc(img?: ProductImage | null) {
  if (!img) return null;
  return img.thumbnail || img.small || img.url || null;
}

const EMPTY_CUSTOMER: CustomerInfo = {
  phone: "", name: "", address1: "", ward: "", district: "", city: "",
  provinceCode: null, wardCode: null,
};

export default function ApiOrderBuilder({
  baseUrl,
  apiKey,
}: {
  baseUrl: string;
  apiKey: string | null;
}) {
  const [products, setProducts] = useState<DealerProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [showProductPicker, setShowProductPicker] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  const [customer, setCustomer] = useState<CustomerInfo>({ ...EMPTY_CUSTOMER });
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerStatus, setCustomerStatus] = useState<"idle" | "found" | "not_found">("idle");
  const [customerAddresses, setCustomerAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [locationId, setLocationId] = useState(1);
  const [orderCode, setOrderCode] = useState("");
  const [note, setNote] = useState("");
  const [hasVat, setHasVat] = useState(false);

  // Province / Ward state for new customer address
  const [provinces, setProvinces] = useState<SelectOption[]>([]);
  const [provincesLoading, setProvincesLoading] = useState(false);
  const [wards, setWards] = useState<SelectOption[]>([]);
  const [wardsLoading, setWardsLoading] = useState(false);

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowProductPicker(false);
      }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  // Fetch products
  const fetchProducts = useCallback(async (q: string) => {
    setProductsLoading(true);
    try {
      const params = new URLSearchParams({ limit: "200" });
      if (q) params.set("search", q);
      const res = await fetch(`/api/dealer/products?${params}`);
      if (res.ok) {
        const json = await res.json();
        const items: DealerProduct[] = json.data || [];
        setProducts(items.filter((p) => !p.isHidden && p.dealerCost > 0));
      }
    } catch {}
    setProductsLoading(false);
  }, []);

  // Province search
  const fetchProvinces = useCallback(async (q: string) => {
    setProvincesLoading(true);
    try {
      const res = await fetch(`/api/provinces?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const json = await res.json();
        setProvinces(json.data || []);
      }
    } catch {}
    setProvincesLoading(false);
  }, []);

  // Ward search
  const fetchWards = useCallback(async (q: string, pCode: number) => {
    setWardsLoading(true);
    try {
      const res = await fetch(`/api/wards/${pCode}?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const json = await res.json();
        setWards(json.data || []);
      }
    } catch {}
    setWardsLoading(false);
  }, []);

  // Customer lookup
  const lookupCustomer = useCallback(async () => {
    const phone = customer.phone.replace(/\D/g, "");
    if (phone.length < 8) return;
    setCustomerLoading(true);
    setCustomerStatus("idle");
    setCustomerAddresses([]);
    setSelectedAddressId(null);
    try {
      const res = await fetch(`/api/customers/phone/${encodeURIComponent(phone)}`);
      if (res.ok) {
        const json = await res.json();
        if (json.customer) {
          setCustomerStatus("found");
          const c = json.customer;
          const fullName = [c.firstName, c.lastName].filter(Boolean).join(" ");
          const addrs: CustomerAddress[] = c.addresses || [];
          setCustomerAddresses(addrs);

          const defaultAddr = addrs.find((a) => a.isDefault) || addrs[0];
          if (defaultAddr) {
            setSelectedAddressId(defaultAddr.id);
            setCustomer((prev) => ({
              ...prev,
              name: fullName || prev.name,
              address1: defaultAddr.address1,
              ward: defaultAddr.ward,
              district: defaultAddr.district,
              city: defaultAddr.city,
              provinceCode: defaultAddr.provinceCode,
              wardCode: defaultAddr.wardCode,
            }));
          } else {
            setCustomer((prev) => ({ ...prev, name: fullName || prev.name }));
          }
        } else {
          setCustomerStatus("not_found");
        }
      }
    } catch {}
    setCustomerLoading(false);
  }, [customer.phone]);

  const selectAddress = (addr: CustomerAddress) => {
    setSelectedAddressId(addr.id);
    setCustomer((prev) => ({
      ...prev,
      address1: addr.address1,
      ward: addr.ward,
      district: addr.district,
      city: addr.city,
      provinceCode: addr.provinceCode,
      wardCode: addr.wardCode,
    }));
  };

  const addProduct = (p: DealerProduct) => {
    const existing = lineItems.find((li) => li.productVariantId === p.productVariantId);
    if (existing) {
      setLineItems((items) =>
        items.map((li) => li.productVariantId === p.productVariantId ? { ...li, quantity: li.quantity + 1 } : li),
      );
    } else {
      setLineItems((items) => [
        ...items,
        {
          productVariantId: p.productVariantId,
          productName: p.productName || "",
          variantName: p.barcode || p.displayName || p.sku || `#${p.productVariantId}`,
          quantity: 1,
          sellingPrice: p.originalPrice,
          dealerPrice: p.dealerCost,
          image: imgSrc(p.image),
        },
      ]);
    }
    setShowProductPicker(false);
  };

  const removeItem = (variantId: number) => {
    setLineItems((items) => items.filter((li) => li.productVariantId !== variantId));
  };

  const updateItem = (variantId: number, field: "quantity" | "sellingPrice", value: number) => {
    setLineItems((items) =>
      items.map((li) => (li.productVariantId === variantId ? { ...li, [field]: value } : li)),
    );
  };

  // Group products by productName for display
  const groupedProducts = products.reduce<Record<string, DealerProduct[]>>((acc, p) => {
    const key = p.productName || "Khác";
    if (!acc[key]) acc[key] = [];
    acc[key].push(p);
    return acc;
  }, {});

  // Customer lookup curl
  const phoneDigits = customer.phone.replace(/\D/g, "");
  const customerCurl = phoneDigits.length >= 8
    ? `curl '${baseUrl}/api/public/dealer/customers?search=${phoneDigits}' \\\n  --header 'Authorization: Bearer ${apiKey || "<api_key_cua_ban>"}'`
    : "";

  // Build payload
  const payload: any = {
    lineItems: lineItems.map((li) => ({
      productVariantId: li.productVariantId,
      quantity: li.quantity,
      sellingPrice: li.sellingPrice,
    })),
    locationId,
  };
  if (customer.phone || customer.name || customer.address1) {
    payload.customerInfo = {} as any;
    if (customer.phone) payload.customerInfo.phone = customer.phone;
    if (customer.name) payload.customerInfo.name = customer.name;
    if (customer.address1) payload.customerInfo.address1 = customer.address1;
    if (customer.ward) payload.customerInfo.ward = customer.ward;
    if (customer.wardCode) payload.customerInfo.wardCode = customer.wardCode;
    if (customer.district) payload.customerInfo.district = customer.district;
    if (customer.city) payload.customerInfo.city = customer.city;
    if (customer.provinceCode) payload.customerInfo.provinceCode = customer.provinceCode;
    if (customer.address1 || customer.ward || customer.district || customer.city) {
      payload.customerInfo.address = [customer.address1, customer.ward, customer.district, customer.city]
        .filter(Boolean)
        .join(", ");
    }
  }
  if (orderCode.trim()) payload.orderCode = orderCode.trim();
  if (note) payload.note = note;
  if (hasVat) payload.hasVat = true;

  const curlCmd = `curl -X POST '${baseUrl}/api/public/dealer/orders' \\
  --header 'Authorization: Bearer ${apiKey || "<api_key_cua_ban>"}' \\
  --header 'Content-Type: application/json' \\
  --data '${JSON.stringify(payload, null, 2)}'`;

  const totalSelling = lineItems.reduce((s, li) => s + li.sellingPrice * li.quantity, 0);
  const totalCost = lineItems.reduce((s, li) => s + li.dealerPrice * li.quantity, 0);
  const totalProfit = totalSelling - totalCost;

  // Show address selects when: not_found OR (found but no addresses) OR idle with no addresses loaded
  const showAddressSelects = customerStatus === "not_found" || (customerStatus === "found" && customerAddresses.length === 0);

  return (
    <div className="space-y-5">
      <h3 className="font-bold text-zinc-800 text-base">6. Tạo đơn thử nghiệm</h3>
      <p className="text-sm text-zinc-600">
        Chọn sản phẩm, nhập thông tin khách &rarr; xem payload và curl tương ứng bên dưới.
      </p>

      {/* Product picker */}
      <div className="space-y-2">
        <label className="text-sm font-semibold text-zinc-700">Sản phẩm</label>
        <div ref={pickerRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setShowProductPicker(!showProductPicker);
              if (!showProductPicker) fetchProducts(productSearch);
            }}
            className="w-full border-2 border-dashed border-zinc-300 hover:border-orange-400 rounded-lg px-3 py-2.5 text-sm text-zinc-500 transition-colors"
          >
            + Thêm sản phẩm
          </button>

          {showProductPicker && (
            <div className="absolute z-30 mt-1 w-full bg-white border rounded-lg shadow-xl max-h-96 flex flex-col">
              <div className="p-2 border-b">
                <input
                  type="text"
                  placeholder="Tìm sản phẩm..."
                  value={productSearch}
                  onChange={(e) => { setProductSearch(e.target.value); fetchProducts(e.target.value); }}
                  autoFocus
                  className="w-full border rounded-md px-2 py-1.5 text-sm"
                />
              </div>
              <div className="overflow-y-auto flex-1">
                {productsLoading ? (
                  <div className="px-3 py-4 text-sm text-zinc-400 text-center">Đang tải...</div>
                ) : Object.keys(groupedProducts).length === 0 ? (
                  <div className="px-3 py-4 text-sm text-zinc-400 text-center">Không tìm thấy</div>
                ) : (
                  Object.entries(groupedProducts).map(([name, variants]) => (
                    <div key={name} className="border-b last:border-0">
                      <div className="px-3 py-1.5 text-xs font-semibold text-zinc-500 bg-zinc-50 sticky top-0">{name}</div>
                      {variants.map((v) => (
                        <button
                          key={v.productVariantId}
                          type="button"
                          onClick={() => addProduct(v)}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-orange-50 flex items-center gap-2 transition-colors"
                        >
                          {imgSrc(v.image) && (
                            <img src={imgSrc(v.image)!} alt="" className="w-10 h-10 object-cover rounded border shrink-0" />
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="truncate font-medium text-zinc-800">
                              {v.barcode || v.displayName || v.sku || `Variant #${v.productVariantId}`}
                            </div>
                            <div className="text-xs text-zinc-500">
                              Giá ĐL: <span className="text-orange-600 font-semibold">{formatVnd(v.dealerCost)}</span>
                              {" "}| Giá lẻ: {formatVnd(v.originalPrice)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Selected items */}
        {lineItems.length > 0 && (
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 text-xs text-zinc-500">
                <tr>
                  <th className="text-left px-3 py-2">Sản phẩm</th>
                  <th className="text-center px-2 py-2 w-16">SL</th>
                  <th className="text-right px-2 py-2 w-28">Giá bán</th>
                  <th className="text-right px-2 py-2 w-24">Giá ĐL</th>
                  <th className="w-8"></th>
                </tr>
              </thead>
              <tbody>
                {lineItems.map((li) => (
                  <tr key={li.productVariantId} className="border-t">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        {li.image && <img src={li.image} alt="" className="w-10 h-10 object-cover rounded border shrink-0" />}
                        <div className="min-w-0">
                          <div className="text-xs text-zinc-500 truncate">{li.productName}</div>
                          <div className="font-medium truncate">{li.variantName}</div>
                          <div className="text-xs text-zinc-400">ID: {li.productVariantId}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2 text-center">
                      <input type="number" min={1} value={li.quantity}
                        onChange={(e) => updateItem(li.productVariantId, "quantity", Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-14 border rounded px-1 py-0.5 text-center text-sm" />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <input type="number" min={li.dealerPrice} value={li.sellingPrice}
                        onChange={(e) => updateItem(li.productVariantId, "sellingPrice", parseInt(e.target.value) || 0)}
                        className="w-24 border rounded px-1 py-0.5 text-right text-sm" />
                    </td>
                    <td className="px-2 py-2 text-right text-zinc-500">{formatVnd(li.dealerPrice)}</td>
                    <td className="px-2 py-2">
                      <button type="button" onClick={() => removeItem(li.productVariantId)} className="text-red-400 hover:text-red-600 text-xs">✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t bg-zinc-50 px-3 py-2 flex justify-between text-sm">
              <span className="text-zinc-500">
                Thu: <strong className="text-zinc-800">{formatVnd(totalSelling)}</strong>{" "}
                | Vốn: <strong className="text-zinc-500">{formatVnd(totalCost)}</strong>{" "}
                | Lời: <strong className="text-green-600">{formatVnd(totalProfit)}</strong>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Customer */}
      <div className="space-y-3">
        <label className="text-sm font-semibold text-zinc-700">Khách hàng</label>
        <div className="flex gap-2">
          <input
            type="tel"
            placeholder="Số điện thoại"
            value={customer.phone}
            onChange={(e) => {
              setCustomer((c) => ({ ...c, phone: e.target.value }));
              setCustomerStatus("idle");
              setCustomerAddresses([]);
              setSelectedAddressId(null);
            }}
            className="flex-1 border rounded-lg px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={lookupCustomer}
            disabled={phoneDigits.length < 8 || customerLoading}
            className="shrink-0 border rounded-lg px-3 py-2 text-sm font-medium text-orange-600 hover:bg-orange-50 disabled:opacity-40 transition-colors"
          >
            {customerLoading ? "..." : "Tìm KH"}
          </button>
        </div>

        {/* Curl tìm KH */}
        {customerCurl && (
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-zinc-500">Curl tìm khách hàng</span>
              <CopyInline text={customerCurl} />
            </div>
            <pre className="overflow-x-auto rounded-lg bg-zinc-900 text-zinc-300 text-[11px] p-2.5 leading-relaxed whitespace-pre-wrap break-all">
              <code>{customerCurl}</code>
            </pre>
          </div>
        )}

        {customerStatus === "found" && (
          <div className="text-xs text-green-600 bg-green-50 rounded-lg px-3 py-2">
            Tìm thấy khách hàng — đã điền thông tin bên dưới.
          </div>
        )}

        {customerStatus === "not_found" && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-sm text-amber-800">
            Không tìm thấy khách hàng với SĐT này. Nhập thông tin và chọn địa chỉ hành chính bên dưới để tạo khách mới.
          </div>
        )}

        {/* Address picker when customer has multiple addresses */}
        {customerAddresses.length > 1 && (
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">
              Chọn địa chỉ ({customerAddresses.length} địa chỉ)
            </label>
            <div className="space-y-1">
              {customerAddresses.map((addr) => {
                const label = [addr.address1, addr.ward, addr.district, addr.city].filter(Boolean).join(", ");
                const isSelected = selectedAddressId === addr.id;
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => selectAddress(addr)}
                    className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                      isSelected ? "border-orange-500 bg-orange-50 text-orange-800" : "border-zinc-200 text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span className={`mt-0.5 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${isSelected ? "border-orange-500" : "border-zinc-300"}`}>
                        {isSelected && <span className="w-2 h-2 rounded-full bg-orange-500" />}
                      </span>
                      <div>
                        <div className="truncate">{label || "(Chưa có địa chỉ)"}</div>
                        {addr.isDefault && <span className="text-xs text-orange-600 font-medium">Mặc định</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Customer info fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            placeholder="Tên khách hàng"
            value={customer.name}
            onChange={(e) => setCustomer((c) => ({ ...c, name: e.target.value }))}
            className="border rounded-lg px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Số nhà, đường (address1)"
            value={customer.address1}
            onChange={(e) => setCustomer((c) => ({ ...c, address1: e.target.value }))}
            className="border rounded-lg px-3 py-2 text-sm"
          />
        </div>

        {/* Province / Ward selects — shown for new customer or customer without addresses */}
        {showAddressSelects ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <SearchSelect
              placeholder="Tỉnh / Thành phố"
              value={customer.city}
              options={provinces}
              loading={provincesLoading}
              onSearch={(q) => fetchProvinces(q)}
              onSelect={(item) => {
                setCustomer((c) => ({ ...c, city: item.name, provinceCode: item.id, ward: "", wardCode: null, district: "" }));
                setWards([]);
              }}
              onClear={() => {
                setCustomer((c) => ({ ...c, city: "", provinceCode: null, ward: "", wardCode: null, district: "" }));
                setWards([]);
              }}
            />
            <SearchSelect
              placeholder="Phường / Xã / Quận / Huyện"
              value={customer.ward ? [customer.ward, customer.district].filter(Boolean).join(", ") : ""}
              options={wards}
              loading={wardsLoading}
              disabled={!customer.provinceCode}
              onSearch={(q) => { if (customer.provinceCode) fetchWards(q, customer.provinceCode); }}
              onSelect={(item) => {
                const parts = item.name.split(",").map((s) => s.trim());
                const ward = parts[0] || "";
                const district = parts[1] || "";
                setCustomer((c) => ({ ...c, ward, district, wardCode: item.id }));
              }}
              onClear={() => setCustomer((c) => ({ ...c, ward: "", district: "", wardCode: null }))}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Phường / Xã"
              value={customer.ward}
              onChange={(e) => setCustomer((c) => ({ ...c, ward: e.target.value }))}
              className="border rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Quận / Huyện"
              value={customer.district}
              onChange={(e) => setCustomer((c) => ({ ...c, district: e.target.value }))}
              className="border rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Tỉnh / Thành phố"
              value={customer.city}
              onChange={(e) => setCustomer((c) => ({ ...c, city: e.target.value }))}
              className="border rounded-lg px-3 py-2 text-sm"
            />
          </div>
        )}
      </div>

      {/* Location + options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="text-sm font-semibold text-zinc-700">Chi nhánh xuất hàng</label>
          <div className="flex gap-2">
            {[{ id: 1, label: "Hà Nội" }, { id: 2, label: "Hồ Chí Minh" }].map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => setLocationId(loc.id)}
                className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  locationId === loc.id ? "border-orange-500 bg-orange-50 text-orange-700" : "border-zinc-200 text-zinc-500 hover:border-zinc-300"
                }`}
              >
                {loc.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-zinc-700">Tùy chọn</label>
          <input
            type="text"
            placeholder="Mã đơn (để trống = tự tạo MSYYMMDD...)"
            value={orderCode}
            onChange={(e) => setOrderCode(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Ghi chú đơn hàng"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={hasVat} onChange={(e) => setHasVat(e.target.checked)} className="rounded" />
            <span className="text-sm text-zinc-600">Xuất VAT</span>
          </label>
        </div>
      </div>

      {/* Generated curl */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-semibold text-zinc-700">Curl tạo đơn</label>
          <CopyBtn text={curlCmd} />
        </div>
        <pre className="overflow-x-auto rounded-xl bg-zinc-900 text-zinc-100 text-xs p-4 leading-relaxed whitespace-pre-wrap break-all">
          <code>{curlCmd}</code>
        </pre>
      </div>

      {/* Payload only */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-semibold text-zinc-700">Payload JSON</label>
          <CopyBtn text={JSON.stringify(payload, null, 2)} label="Copy JSON" />
        </div>
        <pre className="overflow-x-auto rounded-xl bg-zinc-900 text-zinc-100 text-xs p-4 leading-relaxed whitespace-pre-wrap break-all">
          <code>{JSON.stringify(payload, null, 2)}</code>
        </pre>
      </div>
    </div>
  );
}
