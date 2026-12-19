import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Copy,
  FileUp,
  PackageCheck,
  Plus,
  Printer,
  RefreshCw,
  Share2,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { BottomSheet } from '../components/BottomSheet';
import { SwipeableRow } from '../components/SwipeableRow';
import { useApp } from '../context/AppContext';
import type { Order, OrderStatus, Product } from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';
import { getPlatformStyle } from '../utils/platformTheme';

interface OrdersScreenProps {
  onOpenDailyDispatch: () => void;
  openAddOrderSignal: number;
  refreshSignal: number;
}

const PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon', 'Offline'] as const;

export function OrdersScreen({
  onOpenDailyDispatch,
  openAddOrderSignal,
  refreshSignal,
}: OrdersScreenProps) {
  const { workspaceUser, canEditWorkspace, showToast, t } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // New Order Sheet
  const [createOpen, setCreateOpen] = useState(false);
  const [orderNumber, setOrderNumber] = useState('');
  const [orderPlatform, setOrderPlatform] = useState('Meesho');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [orderQty, setOrderQty] = useState('1');
  const [sellingPrice, setSellingPrice] = useState('349');
  const [expectedSettlement, setExpectedSettlement] = useState('298');

  // Bulk Import Sheet
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPlatform, setBulkPlatform] = useState('Meesho');
  const [bulkText, setBulkText] = useState(
    'orderNumber,sku,quantity,sellingPrice,expectedSettlement\nMEE-101,UF-TP-BLK-L,2,640,580'
  );

  // Share / Print Slip Sheet
  const [slipOrder, setSlipOrder] = useState<Order | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, pRes] = await Promise.all([
        apiRequest<{ orders: Order[] }>('/api/orders'),
        apiRequest<{ products: Product[] }>('/api/products').catch(() => ({ products: [] })),
      ]);
      setOrders(oRes.orders || []);
      const prods = pRes.products || [];
      setProducts(prods);
      if (prods[0] && !selectedProductId) {
        setSelectedProductId(prods[0]._id);
        setSelectedVariantId(prods[0].variants[0]?._id || '');
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, selectedProductId]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders, refreshSignal]);

  useEffect(() => {
    if (openAddOrderSignal > 0 && canEditWorkspace) {
      setCreateOpen(true);
    }
  }, [openAddOrderSignal, canEditWorkspace]);

  const filteredOrders = useMemo(() => {
    if (platformFilter === 'All') return orders;
    return orders.filter((o) =>
      o.platform.toLowerCase().includes(platformFilter.toLowerCase())
    );
  }, [orders, platformFilter]);

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    try {
      await apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      showToast(`Order marked ${status}`, 'success');
      await loadOrders();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleBulkStatus = async (status: OrderStatus) => {
    if (selectedIds.length === 0) return;
    try {
      await apiRequest('/api/orders/bulk-status', {
        method: 'PATCH',
        body: { orderIds: selectedIds, status },
      });
      showToast(`Updated ${selectedIds.length} orders to ${status}`, 'success');
      setSelectedIds([]);
      await loadOrders();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteOrder = async (id: string) => {
    try {
      await apiRequest(`/api/orders/${id}`, { method: 'DELETE' });
      showToast('Order deleted', 'success');
      await loadOrders();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p._id === selectedProductId);
    const variant = prod?.variants.find((v) => v._id === selectedVariantId);
    if (!prod || !variant) {
      showToast('Select a garment and variant.', 'error');
      return;
    }
    try {
      await apiRequest('/api/orders', {
        method: 'POST',
        body: {
          orderNumber: orderNumber.trim() || `ORD-${Date.now().toString().slice(-5)}`,
          platform: orderPlatform,
          items: [
            {
              product: prod._id,
              variantId: variant._id,
              sku: variant.sku,
              quantity: Number(orderQty) || 1,
            },
          ],
          financials: {
            sellingPrice: Number(sellingPrice) || 0,
            expectedSettlement: Number(expectedSettlement) || 0,
          },
          status: 'Dispatched',
        },
      });
      showToast('Order created', 'success');
      setCreateOpen(false);
      setOrderNumber('');
      await loadOrders();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = lines
      .filter((l, idx) => !(idx === 0 && l.toLowerCase().includes('ordernumber')))
      .map((line) => {
        const [orderNo, sku, qty = '1', sp = '0', exp = '0'] = line.split(',');
        return {
          orderNumber: orderNo?.trim(),
          sku: sku?.trim(),
          quantity: Number(qty) || 1,
          sellingPrice: Number(sp) || 0,
          expectedSettlement: Number(exp) || 0,
          platform: bulkPlatform,
        };
      })
      .filter((r) => r.orderNumber && r.sku);

    if (rows.length === 0) {
      showToast('Paste at least one valid CSV row.', 'error');
      return;
    }
    try {
      await apiRequest('/api/orders/bulk-import', {
        method: 'POST',
        body: { platform: bulkPlatform, orders: rows },
      });
      showToast(`Imported ${rows.length} orders`, 'success');
      setBulkOpen(false);
      await loadOrders();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const buildSlipText = (ord: Order) => {
    const itemsText = ord.items
      .map((it) => `${it.productTitle} (${it.color}/${it.size}) × ${it.quantity}`)
      .join('\n');
    return [
      `${workspaceUser?.businessName || 'NestStyle'} — Dispatch Slip`,
      `Order: #${ord.orderNumber} (${ord.platform})`,
      `Date: ${formatShortDate(ord.orderDate)}`,
      `Status: ${ord.status}`,
      itemsText,
      `Selling: ${formatINR(ord.financials.sellingPrice)} | Est. Bank: ${formatINR(
        ord.financials.expectedSettlement
      )}`,
    ].join('\n');
  };

  const handleShareSlip = async (ord: Order) => {
    const text = buildSlipText(ord);
    if (navigator.share) {
      try {
        await navigator.share({ title: `Order #${ord.orderNumber}`, text });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Slip summary copied for WhatsApp / Print', 'success');
    } catch {
      showToast('Clipboard blocked by browser; use Print instead', 'error');
    }
  };

  const selectedProduct = products.find((p) => p._id === selectedProductId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">{t.tabOrders}</h2>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {canEditWorkspace && (
            <>
              <button
                type="button"
                onClick={onOpenDailyDispatch}
                className="min-h-[40px] px-3 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <PackageCheck className="w-4 h-4" />
                {t.quickDispatch}
              </button>
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                aria-label={t.bulkImport}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
              >
                <FileUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                aria-label={t.addOrder}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={loadOrders}
            aria-label={t.refresh}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Platform segmented bar */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-900 overflow-x-auto no-scrollbar">
        {PLATFORMS.map((pf) => (
          <button
            key={pf}
            type="button"
            onClick={() => setPlatformFilter(pf)}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 active:scale-95 ${
              platformFilter === pf
                ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {pf === 'All' ? t.allPlatforms : pf}
          </button>
        ))}
      </div>

      {canEditWorkspace && orders.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{t.swipeHint}</p>
      )}

      {/* Bulk action bar when orders selected */}
      {canEditWorkspace && selectedIds.length > 0 && (
        <div className="p-3 rounded-2xl bg-indigo-600 text-white flex items-center justify-between gap-2">
          <span className="text-xs font-semibold">{selectedIds.length} selected</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkStatus('Delivered')}
              className="min-h-[36px] px-3 rounded-lg bg-white text-indigo-700 text-xs font-semibold"
            >
              Mark Delivered
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="min-h-[36px] px-2.5 rounded-lg bg-indigo-700 text-white text-xs"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Order Cards */}
      {filteredOrders.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
          {loading ? t.loading : t.noData}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((ord) => {
            const isSelected = selectedIds.includes(ord._id);
            const pStyle = getPlatformStyle(ord.platform);
            return (
              <SwipeableRow
                key={ord._id}
                enabled={canEditWorkspace}
                leftAction={{
                  label: t.markDelivered,
                  tone: 'emerald',
                  onTrigger: () => handleStatusChange(ord._id, 'Delivered'),
                }}
                rightAction={{
                  label: t.markReturn,
                  tone: 'rose',
                  onTrigger: () => handleStatusChange(ord._id, 'Customer Return'),
                }}
              >
                <div className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2.5 transition-transform">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {canEditWorkspace && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedIds((prev) =>
                              prev.includes(ord._id)
                                ? prev.filter((x) => x !== ord._id)
                                : [...prev, ord._id]
                            )
                          }
                          aria-label="Select order"
                          className={`mt-0.5 min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg border ${
                            isSelected
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 text-transparent'
                          }`}
                        >
                          <CheckSquare className="w-4 h-4" />
                        </button>
                      )}
                      <span
                        className={`mt-0.5 w-8 h-8 rounded-xl ${pStyle.tileBg} flex items-center justify-center text-xs font-bold shrink-0`}
                      >
                        {pStyle.letter}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold font-mono-num truncate">
                          #{ord.orderNumber}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          <span className={`font-semibold ${pStyle.textColor}`}>{ord.platform}</span>{' '}
                          · {formatShortDate(ord.orderDate)} · {ord.status}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-bold font-mono-num ${
                          ord.financials.netProfit >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {formatINR(ord.financials.netProfit)}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {ord.settlementStatus}
                      </p>
                    </div>
                  </div>

                  {/* Items list */}
                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 border-t border-slate-100 dark:border-slate-800 pt-2">
                    {ord.items.map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {it.productTitle} ({it.color}/{it.size})
                        </span>
                        <span className="font-mono-num shrink-0">
                          {it.sku} · ×{it.quantity}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Action Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSlipOrder(ord)}
                      className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      {t.printSlip}
                    </button>

                    {canEditWorkspace && (
                      <div className="flex items-center gap-1.5">
                        {ord.status !== 'Delivered' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(ord._id, 'Delivered')}
                            className="min-h-[36px] px-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                          >
                            {t.markDelivered}
                          </button>
                        )}
                        {ord.status !== 'Customer Return' && ord.status !== 'RTO' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(ord._id, 'Customer Return')}
                            className="min-h-[36px] px-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                          >
                            {t.markReturn}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(ord._id)}
                          aria-label="Delete order"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </SwipeableRow>
            );
          })}
        </div>
      )}

      {/* Create Order Sheet */}
      <BottomSheet open={createOpen} onClose={() => setCreateOpen(false)} title={t.addOrder}>
        <form onSubmit={handleCreateOrder} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Order #</label>
              <input
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="MEE-9921"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Platform</label>
              <select
                value={orderPlatform}
                onChange={(e) => setOrderPlatform(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                <option value="Meesho">Meesho</option>
                <option value="Flipkart">Flipkart</option>
                <option value="Amazon">Amazon</option>
                <option value="Offline">Offline</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">Garment</label>
            <select
              value={selectedProductId}
              onChange={(e) => {
                const pid = e.target.value;
                setSelectedProductId(pid);
                const found = products.find((p) => p._id === pid);
                setSelectedVariantId(found?.variants[0]?._id || '');
              }}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            >
              {products.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">Variant (Color / Size)</label>
            <select
              value={selectedVariantId}
              onChange={(e) => setSelectedVariantId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            >
              {selectedProduct?.variants.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.sku} · {v.color}/{v.size} (Stock: {v.stock})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Qty</label>
              <input
                type="number"
                min="1"
                value={orderQty}
                onChange={(e) => setOrderQty(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Selling ₹</label>
              <input
                type="number"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Bank Est ₹</label>
              <input
                type="number"
                value={expectedSettlement}
                onChange={(e) => setExpectedSettlement(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-indigo-600 text-white text-sm font-semibold"
          >
            Create Order
          </button>
        </form>
      </BottomSheet>

      {/* Bulk Import Sheet */}
      <BottomSheet
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title={t.bulkImport}
        subtitle="Paste CSV rows: orderNumber,sku,quantity,sellingPrice,expectedSettlement"
      >
        <form onSubmit={handleBulkImport} className="space-y-3">
          <select
            value={bulkPlatform}
            onChange={(e) => setBulkPlatform(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          >
            <option value="Meesho">Meesho</option>
            <option value="Flipkart">Flipkart</option>
            <option value="Amazon">Amazon</option>
            <option value="Offline">Offline</option>
          </select>
          <textarea
            rows={6}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono-num"
          />
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-indigo-600 text-white text-sm font-semibold"
          >
            Import Orders
          </button>
        </form>
      </BottomSheet>

      {/* Shareable / Printable Slip Sheet */}
      <BottomSheet
        open={Boolean(slipOrder)}
        onClose={() => setSlipOrder(null)}
        title="Dispatch & Order Slip"
        subtitle={slipOrder ? `#${slipOrder.orderNumber}` : ''}
      >
        {slipOrder && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono-num text-xs space-y-2">
              <div className="flex justify-between font-bold text-sm">
                <span>{workspaceUser?.businessName || 'NestStyle'}</span>
                <span>{slipOrder.platform}</span>
              </div>
              <p>
                Order: #{slipOrder.orderNumber} · {formatShortDate(slipOrder.orderDate)}
              </p>
              <p>Status: {slipOrder.status}</p>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1">
                {slipOrder.items.map((it, i) => (
                  <div key={i} className="flex justify-between">
                    <span>
                      {it.productTitle} ({it.color}/{it.size})
                    </span>
                    <span>×{it.quantity}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex justify-between font-bold">
                <span>Selling: {formatINR(slipOrder.financials.sellingPrice)}</span>
                <span>Net: {formatINR(slipOrder.financials.netProfit)}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
              <button
                type="button"
                onClick={() => handleShareSlip(slipOrder)}
                className="min-h-[44px] rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-4 h-4" />
                Share
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(buildSlipText(slipOrder));
                    showToast('Copied slip text', 'success');
                  } catch {
                    showToast('Clipboard blocked by browser; use Print instead', 'error');
                  }
                }}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Copy className="w-4 h-4" />
                Copy
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
