"use client";

import { useEffect, useState, useCallback, useMemo, Fragment } from "react";
import Link from "next/link";
import { resolveImageUrl } from "@/lib/image-url";

type OrderStatus = "pending" | "calculated" | "paid" | "confirmed" | "deducted";

const STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; border: string; bg: string }> = {
  pending: { label: "Chưa tính", color: "#D48806", border: "#FAAD14", bg: "#FFFBE6" },
  calculated: { label: "Đã tính", color: "#0958D9", border: "#4096FF", bg: "#E6F4FF" },
  confirmed: { label: "Xác nhận", color: "#7C3AED", border: "#A78BFA", bg: "#F3E8FF" },
  paid: { label: "Đã bank hh", color: "#389E0D", border: "#73D13D", bg: "#F6FFED" },
  deducted: { label: "Đã trừ nợ", color: "#CF1322", border: "#FF4D4F", bg: "#FFF1F0" },
};

const STATUS_OPTIONS: { key: string; label: string }[] = [
  { key: "", label: "Tất cả" },
  { key: "pending", label: "Chưa tính" },
  { key: "calculated", label: "Đã tính" },
  { key: "paid", label: "Đã bank hh" },
  { key: "confirmed", label: "Xác nhận" },
];

type Commission = {
  id: number;
  orderCode: string;
  orderId: number;
  dealerTag: string;
  status: OrderStatus;
  baseAmount: number;
  commissionAmount: number;
  sellingPrice: number | null;
  dealerCost: number | null;
  dealerPrice: number | null;
  profitAmount: number | null;
  profitDetails?: Array<{
    productVariantId: number;
    sellingPrice: number;
    dealerCost: number;
    profit: number;
  }> | null;
  sellingPriceCalc?: number | null;
  dealerCostCalc?: number | null;
  customerPhone?: string | null;
  customerAddress?: string | null;
  source: string;
  periodMonth: string;
  createdOn: string;
  order?: {
    id: number;
    totalPrice?: number | null;
    shippingFee?: number | null;
    totalTax?: number | null;
    createdOn?: string | null;
    confirmedOn?: string | null;
    processedOn?: string | null;
    completedOn?: string | null;
    deliveredOn?: string | null;
    shippingAddress?: {
      firstName?: string | null;
      phone?: string | null;
      address1?: string | null;
      ward?: string | null;
      district?: string | null;
      city?: string | null;
    } | null;
    lineItems?: Array<{
      id: number;
      quantity: number;
      price: number;
      name?: string | null;
      imageUrl?: string | null;
      productVariant?: {
        id: number;
        sku?: string | null;
        barcode?: string | null;
        displayName?: string | null;
        image?: { url?: string; sizes?: Record<string, { url: string }> } | null;
      } | null;
    }>;
  } | null;
};

function getTongThu(record: Commission): number {
  if (record.sellingPriceCalc != null) return record.sellingPriceCalc;
  if (record.order) {
    return (record.order.totalPrice ?? 0) - (record.order.shippingFee ?? 0) - (record.order.totalTax ?? 0);
  }
  return record.sellingPrice ?? record.baseAmount ?? 0;
}

function getTongTienDL(record: Commission): number {
  if (record.dealerCostCalc != null) return record.dealerCostCalc;
  if (getTongThu(record) === 0) return 0;
  if (record.profitDetails?.length) {
    return record.profitDetails
      .filter((p) => (p.sellingPrice ?? 0) > 0)
      .reduce((sum, p) => sum + (p.dealerCost ?? 0), 0);
  }
  return record.dealerPrice ?? record.dealerCost ?? 0;
}

function getKetQua(record: Commission): number {
  return getTongThu(record) - getTongTienDL(record);
}

function formatVnd(n: number | null | undefined) {
  if (n == null) return "—";
  return n.toLocaleString("vi-VN") + "đ";
}

function formatDate(dateStr: string | null | undefined) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export default function OrdersListClient({ dealerName }: { dealerName: string }) {
  const [orders, setOrders] = useState<Commission[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const limit = 20;

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (statusFilter) params.set("status", statusFilter);
      const res = await fetch(`/api/orders?${params}`);
      if (!res.ok) throw new Error();
      const json = await res.json();
      const sorted = (json.data || []).sort((a: Commission, b: Commission) => {
        const dateA = a.order?.completedOn || a.order?.deliveredOn || a.order?.createdOn || a.createdOn;
        const dateB = b.order?.completedOn || b.order?.deliveredOn || b.order?.createdOn || b.createdOn;
        return new Date(dateB).getTime() - new Date(dateA).getTime();
      });
      setOrders(sorted);
      setTotal(json.total || 0);
    } catch {
      setOrders([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter]);

  const totalPages = Math.ceil(total / limit);

  const summary = useMemo(() => {
    const calc = (statuses: string[]) => {
      const matched = orders.filter((o) => statuses.includes(o.status));
      return {
        count: matched.length,
        amount: matched.reduce((s, o) => s + getKetQua(o), 0),
      };
    };
    return {
      all: { count: total, amount: orders.reduce((s, o) => s + getKetQua(o), 0) },
      pending: calc(["pending"]),
      calculated: calc(["calculated"]),
      paid: calc(["paid", "confirmed"]),
    };
  }, [orders, total]);

  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 lg:pb-6 space-y-4 sm:space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-zinc-900">Đơn hàng đại lý</h1>
            <p className="text-sm text-zinc-500 mt-0.5">{dealerName}</p>
          </div>
          <Link
            href="/products"
            className="text-sm text-orange-600 hover:underline font-medium"
          >
            ← Sản phẩm
          </Link>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <SummaryCard label="Tổng đơn" count={summary.all.count} amount={summary.all.amount} active={statusFilter === ""} onClick={() => setStatusFilter("")} />
          <SummaryCard label="Chưa tính" count={summary.pending.count} amount={summary.pending.amount} color="#D48806" active={statusFilter === "pending"} onClick={() => setStatusFilter("pending")} />
          <SummaryCard label="Đã tính" count={summary.calculated.count} amount={summary.calculated.amount} color="#0958D9" active={statusFilter === "calculated"} onClick={() => setStatusFilter("calculated")} />
          <SummaryCard label="Đã bank HH" count={summary.paid.count} amount={summary.paid.amount} color="#389E0D" active={statusFilter === "paid"} onClick={() => setStatusFilter("paid")} />
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg border border-zinc-200 px-4 py-3 flex flex-wrap items-center gap-3">
          <label className="text-sm text-zinc-600 whitespace-nowrap">Trạng thái:</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-zinc-300 rounded-md px-3 py-1.5 text-sm text-zinc-700 bg-white min-w-[150px] focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-400"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>{opt.label}</option>
            ))}
          </select>
          <button
            onClick={() => { setStatusFilter(""); setPage(1); }}
            className="ml-auto border border-zinc-300 rounded-md px-4 py-1.5 text-sm text-zinc-600 hover:bg-zinc-50"
          >
            Làm lại
          </button>
          <button
            onClick={() => fetchOrders()}
            className="bg-orange-500 text-white rounded-md px-4 py-1.5 text-sm font-medium hover:bg-orange-600"
          >
            Tìm kiếm
          </button>
        </div>

        {/* Mobile card list */}
        <div className="lg:hidden space-y-2">
          {loading ? (
            <div className="bg-white rounded-lg border border-zinc-200 py-16 text-center text-zinc-400 text-sm">Đang tải...</div>
          ) : orders.length === 0 ? (
            <div className="bg-white rounded-lg border border-zinc-200 py-16 text-center">
              <p className="text-zinc-400 text-sm">Chưa có đơn hàng nào</p>
              <Link href="/products" className="text-orange-500 hover:underline text-sm mt-2 inline-block">Đặt hàng ngay</Link>
            </div>
          ) : (
            orders.map((order) => {
              const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
              const orderDate = order.order?.completedOn || order.order?.deliveredOn || order.order?.createdOn || order.createdOn;
              const isExpanded = expandedId === order.id;
              const lineItems = order.order?.lineItems || [];
              const thu = getTongThu(order);
              const dl = getTongTienDL(order);
              const kq = thu - dl;

              return (
                <div key={order.id} className="bg-white rounded-lg border border-zinc-200 overflow-hidden">
                  <div
                    className="px-3 py-3 cursor-pointer active:bg-zinc-50"
                    onClick={() => setExpandedId(isExpanded ? null : order.id)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-blue-600 font-semibold text-xs">{order.orderCode}</span>
                        <span className="text-[10px] text-zinc-400">{formatDate(orderDate)}</span>
                      </div>
                      <span
                        className="text-[10px] px-2 py-0.5 rounded-full border font-medium whitespace-nowrap flex-shrink-0"
                        style={{ color: cfg.color, borderColor: cfg.border, backgroundColor: cfg.bg }}
                      >
                        {cfg.label}
                      </span>
                    </div>

                    {lineItems.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {lineItems.slice(0, 2).map((li) => {
                          const img = resolveImageUrl(li.imageUrl || li.productVariant?.image?.sizes?.thumbnail?.url || li.productVariant?.image?.sizes?.small?.url || li.productVariant?.image?.url);
                          const name = li.name || li.productVariant?.barcode || li.productVariant?.displayName || li.productVariant?.sku || `#${li.id}`;
                          return (
                            <div key={li.id} className="flex items-center gap-2">
                              {img ? (
                                <img src={img} alt="" className="w-7 h-7 rounded object-cover flex-shrink-0 border border-zinc-200" />
                              ) : (
                                <div className="w-7 h-7 rounded bg-zinc-100 flex items-center justify-center flex-shrink-0 text-zinc-300 text-[10px]">SP</div>
                              )}
                              <span className="text-[11px] text-zinc-600 leading-snug truncate">{li.quantity}x {name}</span>
                            </div>
                          );
                        })}
                        {lineItems.length > 2 && (
                          <span className="text-[10px] text-zinc-400">+{lineItems.length - 2} sản phẩm khác</span>
                        )}
                      </div>
                    )}

                    <div className="mt-2 flex items-center gap-3 text-[11px]">
                      <span className="text-zinc-500">Thu: <span className="text-zinc-700 font-medium">+{formatVnd(thu)}</span></span>
                      <span className="text-zinc-500">Vốn: <span className="font-medium" style={{ color: "#f97316" }}>-{formatVnd(dl)}</span></span>
                      <span className="font-bold ml-auto" style={{ color: kq >= 0 ? "#22c55e" : "#ef4444" }}>HH: {kq >= 0 ? "+" : ""}{formatVnd(kq)}</span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-zinc-100 bg-zinc-50/80 px-1 py-4">
                      <OrderDetail order={order} lineItems={lineItems} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden lg:block bg-white rounded-lg border border-zinc-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/50">
                  <th className="text-left font-semibold text-zinc-700 px-3 py-3 whitespace-nowrap">Ngày</th>
                  <th className="text-left font-semibold text-zinc-700 px-3 py-3">Đơn hàng</th>
                  <th className="text-left font-semibold text-zinc-700 px-3 py-3 whitespace-nowrap">Khách hàng</th>
                  <th className="text-right font-semibold text-zinc-700 px-3 py-3 whitespace-nowrap">Thu / Vốn / HH</th>
                  <th className="text-center font-semibold text-zinc-700 px-3 py-3 whitespace-nowrap">TT</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="text-center py-16 text-zinc-400">Đang tải...</td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-16">
                      <p className="text-zinc-400">Chưa có đơn hàng nào</p>
                      <Link href="/products" className="text-orange-500 hover:underline text-sm mt-2 inline-block">
                        Đặt hàng ngay
                      </Link>
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => {
                    const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
                    const orderDate = order.order?.completedOn || order.order?.deliveredOn || order.order?.createdOn || order.createdOn;
                    const isExpanded = expandedId === order.id;
                    const lineItems = order.order?.lineItems || [];
                    const thu = getTongThu(order);
                    const dl = getTongTienDL(order);
                    const kq = thu - dl;
                    const custName = order.order?.shippingAddress?.firstName || "";
                    const custPhone = order.customerPhone || order.order?.shippingAddress?.phone || "";
                    const custAddr = order.customerAddress || [
                      order.order?.shippingAddress?.address1,
                      order.order?.shippingAddress?.ward,
                      order.order?.shippingAddress?.district,
                      order.order?.shippingAddress?.city,
                    ].filter(Boolean).join(", ");

                    return (
                      <Fragment key={order.id}>
                        <tr
                          className="border-b border-zinc-100 hover:bg-zinc-50/50 cursor-pointer transition-colors"
                          onClick={() => setExpandedId(isExpanded ? null : order.id)}
                        >
                          <td className="px-3 py-2.5 text-zinc-600 whitespace-nowrap text-xs">{formatDate(orderDate)}</td>
                          <td className="px-3 py-2.5">
                            <span className="text-blue-600 font-medium text-xs">{order.orderCode}</span>
                            {lineItems.length > 0 && (
                              <div className="mt-1.5 space-y-1.5">
                                {lineItems.map((li) => {
                                  const img = resolveImageUrl(li.imageUrl || li.productVariant?.image?.sizes?.thumbnail?.url || li.productVariant?.image?.sizes?.small?.url || li.productVariant?.image?.url);
                                  const name = li.name || li.productVariant?.barcode || li.productVariant?.displayName || li.productVariant?.sku || `#${li.id}`;
                                  return (
                                    <div key={li.id} className="flex items-center gap-2">
                                      {img ? (
                                        <img src={img} alt="" className="w-8 h-8 rounded object-cover flex-shrink-0 border border-zinc-200" />
                                      ) : (
                                        <div className="w-8 h-8 rounded bg-zinc-100 flex items-center justify-center flex-shrink-0 text-zinc-300 text-xs">SP</div>
                                      )}
                                      <span className="text-xs text-zinc-600 leading-snug">{li.quantity}x {name}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            {custName || custPhone || custAddr ? (
                              <div>
                                {custName && <div className="text-xs font-medium text-zinc-800">{custName}</div>}
                                {custPhone && <div className="text-[11px] text-zinc-400">{custPhone}</div>}
                                {custAddr && <div className="text-[11px] text-zinc-400 leading-snug mt-0.5">{custAddr}</div>}
                              </div>
                            ) : (
                              <span className="text-xs text-zinc-300">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <div className="text-xs text-zinc-600"><span className="text-zinc-400">Thu: </span>+{formatVnd(thu)}</div>
                            <div className="text-xs" style={{ color: "#f97316" }}><span className="text-zinc-400">Vốn: </span>-{formatVnd(dl)}</div>
                            <div className="text-xs font-bold" style={{ color: kq >= 0 ? "#22c55e" : "#ef4444" }}><span className="text-zinc-400 font-normal">HH: </span>{kq >= 0 ? "+" : ""}{formatVnd(kq)}</div>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span
                              className="inline-block text-[10px] px-2 py-0.5 rounded-full border font-medium whitespace-nowrap"
                              style={{ color: cfg.color, borderColor: cfg.border, backgroundColor: cfg.bg }}
                            >
                              {cfg.label}
                            </span>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-zinc-50/80">
                            <td colSpan={5} className="px-4 py-4">
                              <OrderDetail order={order} lineItems={lineItems} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-white rounded-lg border border-zinc-200 px-4 py-3">
            <span className="text-xs sm:text-sm text-zinc-500">
              Trang {page} / {totalPages} · {total} đơn
            </span>
            <div className="flex gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1.5 text-xs sm:text-sm border border-zinc-300 rounded-md disabled:opacity-30 hover:bg-zinc-50"
              >
                ‹ Trước
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1.5 text-xs sm:text-sm border border-zinc-300 rounded-md disabled:opacity-30 hover:bg-zinc-50"
              >
                Sau ›
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryCard({ label, count, amount, color, active, onClick }: { label: string; count: number; amount: number; color?: string; active?: boolean; onClick?: () => void }) {
  const accent = color || "#18181b";
  return (
    <div
      className="rounded-xl p-3 shadow-sm cursor-pointer transition-all hover:shadow-md"
      style={{
        backgroundColor: active ? `${accent}0A` : "#fff",
        border: active ? `2px solid ${accent}` : "1px solid #f4f4f5",
      }}
      onClick={onClick}
    >
      <p className="text-xs text-zinc-400">{label}</p>
      <p className="text-lg font-bold mt-0.5" style={{ color: accent }}>
        {count} <span className="text-xs font-normal text-zinc-400">đơn</span>
      </p>
      <p className="text-sm font-semibold mt-0.5" style={{ color: amount >= 0 ? "#22c55e" : "#ef4444" }}>
        {formatVnd(amount)}
      </p>
    </div>
  );
}

function formatDateTime(dateStr: string | null | undefined) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const date = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  return { time, date };
}

const TIMELINE_STEPS = [
  { key: "createdOn", label: "Đặt hàng" },
  { key: "confirmedOn", label: "Xác nhận" },
  { key: "processedOn", label: "Xuất kho" },
  { key: "completedOn", label: "Hoàn thành" },
] as const;

function OrderTimeline({ order }: { order: Commission["order"] }) {
  if (!order) return null;
  const dates: Record<string, string | null | undefined> = {
    createdOn: order.createdOn,
    confirmedOn: order.confirmedOn,
    processedOn: order.processedOn,
    completedOn: order.completedOn || order.deliveredOn,
  };

  return (
    <div className="flex items-start justify-between mb-4 px-2">
      {TIMELINE_STEPS.map((step, i) => {
        const dt = formatDateTime(dates[step.key]);
        const done = !!dt;
        const isLast = i === TIMELINE_STEPS.length - 1;
        return (
          <Fragment key={step.key}>
            <div className="flex flex-col items-center text-center" style={{ minWidth: 60 }}>
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold"
                style={{
                  backgroundColor: done ? "#3b82f6" : "#e5e7eb",
                  color: done ? "#fff" : "#9ca3af",
                }}
              >
                {done ? "✓" : i + 1}
              </div>
              <p className="text-xs font-medium mt-1" style={{ color: done ? "#1e3a5f" : "#9ca3af" }}>
                {step.label}
              </p>
              {dt && (
                <>
                  <p className="text-[10px] text-zinc-400 leading-tight">{dt.time}</p>
                  <p className="text-[10px] text-zinc-400 leading-tight">{dt.date}</p>
                </>
              )}
            </div>
            {!isLast && (
              <div className="flex-1 mt-3 mx-1">
                <div className="h-0.5 w-full" style={{ backgroundColor: done && dates[TIMELINE_STEPS[i + 1].key] ? "#3b82f6" : "#e5e7eb" }} />
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

function OrderDetail({ order, lineItems }: { order: Commission; lineItems: NonNullable<Commission["order"]>["lineItems"] }) {
  const thu = getTongThu(order);
  const dl = getTongTienDL(order);
  const kq = thu - dl;
  const name = order.order?.shippingAddress?.firstName || "";
  const phone = order.customerPhone || order.order?.shippingAddress?.phone || "";
  const addr = order.customerAddress || [
    order.order?.shippingAddress?.address1,
    order.order?.shippingAddress?.ward,
    order.order?.shippingAddress?.district,
    order.order?.shippingAddress?.city,
  ].filter(Boolean).join(", ");

  return (
    <div className="max-w-2xl mx-auto space-y-4 px-4">
      {/* Timeline */}
      <OrderTimeline order={order.order} />

      {/* Order header card */}
      <div className="bg-white rounded-xl border border-zinc-200 p-4">
        <div className="flex items-center justify-between mb-1">
          <span className="text-blue-600 font-semibold text-sm">{order.orderCode}</span>
          {(() => {
            const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
            return (
              <span className="text-xs px-2.5 py-0.5 rounded-full border font-medium" style={{ color: cfg.color, borderColor: cfg.border, backgroundColor: cfg.bg }}>
                {cfg.label}
              </span>
            );
          })()}
        </div>
        <div className="text-2xl font-bold" style={{ color: kq >= 0 ? "#22c55e" : "#ef4444" }}>
          {kq >= 0 ? "+" : ""}{formatVnd(kq)}
        </div>
        <div className="flex gap-4 mt-1 text-xs text-zinc-500">
          <span>Thu: {formatVnd(thu)}</span>
          <span>Vốn: {formatVnd(dl)}</span>
        </div>
      </div>

      {/* Customer info */}
      {(name || phone || addr) && (
        <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-1">
          <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">Khách hàng</p>
          {(name || phone) && (
            <div className="flex flex-wrap items-center gap-x-2 text-sm">
              {name && <span className="font-semibold text-zinc-800">{name}</span>}
              {phone && <span className="text-blue-600">{phone}</span>}
            </div>
          )}
          {addr && <p className="text-sm text-zinc-500">{addr}</p>}
        </div>
      )}

      {/* Line items */}
      {lineItems && lineItems.length > 0 && (
        <div className="bg-white rounded-xl border border-zinc-200 p-4">
          <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-3">Sản phẩm</p>
          <div className="space-y-3">
            {lineItems.map((li) => {
              const itemName = li.productVariant?.displayName || li.name || li.productVariant?.sku || `#${li.id}`;
              const lineTotal = li.price * li.quantity;
              const profitItem = order.profitDetails?.find((p) => p.productVariantId === li.productVariant?.id);
              return (
                <div key={li.id} className="flex gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-zinc-800 truncate">{itemName}</p>
                    <p className="text-xs text-zinc-400">{li.quantity} × {formatVnd(li.price)}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-semibold text-zinc-800">{formatVnd(lineTotal)}</p>
                    {profitItem && (
                      <p className="text-[11px]" style={{ color: "#f97316" }}>Vốn: {formatVnd(profitItem.dealerCost)}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Summary */}
          <div className="mt-3 pt-3 border-t border-zinc-100 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-zinc-500">Tổng thu</span>
              <span className="font-medium">{formatVnd(thu)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Tổng vốn</span>
              <span className="font-medium" style={{ color: "#f97316" }}>{formatVnd(dl)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-zinc-100">
              <span className="font-bold">Hoa hồng</span>
              <span className="font-bold" style={{ color: kq >= 0 ? "#22c55e" : "#ef4444" }}>{kq >= 0 ? "+" : ""}{formatVnd(kq)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

