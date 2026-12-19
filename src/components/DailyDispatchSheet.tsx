import React, { useEffect, useState } from 'react';
import { Check, ChevronRight, PackageCheck, RotateCcw } from 'lucide-react';
import { apiRequest } from '../api/client';
import { BottomSheet } from './BottomSheet';
import { useApp } from '../context/AppContext';
import type { PackingRecipe, Product } from '../types/api';

interface DailyDispatchSheetProps {
  open: boolean;
  mode: 'dispatch' | 'return';
  onClose: () => void;
  onSuccess: () => void;
}

export function DailyDispatchSheet({
  open,
  mode,
  onClose,
  onSuccess,
}: DailyDispatchSheetProps) {
  const { showToast, t } = useApp();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [platform, setPlatform] = useState('Meesho');
  const [products, setProducts] = useState<Product[]>([]);
  const [recipes, setRecipes] = useState<PackingRecipe[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [variantCounts, setVariantCounts] = useState<Record<string, number>>({});
  const [packingRecipeId, setPackingRecipeId] = useState('');
  const [sellingPricePerUnit, setSellingPricePerUnit] = useState('349');
  const [expectedSettlementPerUnit, setExpectedSettlementPerUnit] = useState('298');
  const [returnType, setReturnType] = useState<'Customer Return' | 'RTO'>('Customer Return');
  const [returnPenaltyFee, setReturnPenaltyFee] = useState('145');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setVariantCounts({});
    setNotes('');
    Promise.all([
      apiRequest<{ products: Product[] }>('/api/products').catch(() => ({ products: [] })),
      apiRequest<{ recipes: PackingRecipe[] }>('/api/packing-recipes').catch(() => ({
        recipes: [],
      })),
    ]).then(([pRes, rRes]) => {
      const prods = pRes.products || [];
      setProducts(prods);
      setRecipes(rRes.recipes || []);
      if (prods[0]) setSelectedProductId(prods[0]._id);
    });
  }, [open]);

  const selectedProduct = products.find((p) => p._id === selectedProductId);
  const totalQty = Object.values(variantCounts).reduce((sum, n) => sum + (n || 0), 0);

  const handleSubmit = async () => {
    if (!selectedProduct || totalQty <= 0) {
      showToast('Select at least 1 garment unit to continue.', 'error');
      return;
    }

    const items = selectedProduct.variants
      .filter((v) => (variantCounts[v._id] || 0) > 0)
      .map((v) => ({
        productId: selectedProduct._id,
        product: selectedProduct._id,
        variantId: v._id,
        sku: v.sku,
        color: v.color,
        size: v.size,
        quantity: variantCounts[v._id],
        qty: variantCounts[v._id],
      }));

    setSubmitting(true);
    try {
      if (mode === 'dispatch') {
        const sp = Number(sellingPricePerUnit) || 0;
        const exp = Number(expectedSettlementPerUnit) || 0;
        await apiRequest('/api/orders/daily-dispatch', {
          method: 'POST',
          body: {
            platform,
            productId: selectedProduct._id,
            packingRecipeId: packingRecipeId || undefined,
            sellingPrice: sp * totalQty,
            expectedSettlement: exp * totalQty,
            notes: notes.trim(),
            items,
          },
        });
        showToast(`Dispatched ${totalQty} pcs on ${platform}`, 'success');
      } else {
        await apiRequest('/api/orders/daily-return', {
          method: 'POST',
          body: {
            platform,
            returnType,
            productId: selectedProduct._id,
            returnPenaltyFee: Number(returnPenaltyFee) || 0,
            notes: notes.trim(),
            items,
          },
        });
        showToast(`Logged ${totalQty} return pcs for QC`, 'success');
      }
      onSuccess();
      onClose();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={mode === 'dispatch' ? t.quickDispatch : t.quickReturn}
      subtitle={`Step ${step} of 3 · ${platform}`}
    >
      <div className="space-y-4">
        {/* Stepper Indicator */}
        <div className="grid grid-cols-3 gap-2">
          {['1. Platform', '2. Variants', '3. Confirm'].map((label, idx) => {
            const active = step === idx + 1;
            const done = step > idx + 1;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep((idx + 1) as 1 | 2 | 3)}
                className={`min-h-[36px] px-2 rounded-xl text-xs font-semibold border transition-colors ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                    : done
                    ? 'border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-500'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium text-slate-500 mb-2">Select Marketplace</p>
              <div className="grid grid-cols-2 gap-2">
                {['Meesho', 'Flipkart', 'Amazon', 'Offline'].map((pf) => (
                  <button
                    key={pf}
                    type="button"
                    onClick={() => setPlatform(pf)}
                    className={`min-h-[48px] rounded-xl border text-sm font-semibold transition-colors ${
                      platform === pf
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900'
                    }`}
                  >
                    {pf}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500 mb-2">Select Garment Style</p>
              <select
                value={selectedProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setVariantCounts({});
                }}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                {products.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.title} ({p.totalStock} pcs)
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold flex items-center justify-center gap-1.5"
            >
              Next: Pick Sizes
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            {selectedProduct?.variants.map((v) => {
              const count = variantCounts[v._id] || 0;
              return (
                <div
                  key={v._id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono-num font-bold truncate">{v.sku}</p>
                    <p className="text-xs text-slate-500">
                      {v.color} / {v.size} · Stock: {v.stock}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setVariantCounts((prev) => ({
                          ...prev,
                          [v._id]: Math.max(0, (prev[v._id] || 0) - 1),
                        }))
                      }
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 font-bold"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="0"
                      value={count || ''}
                      placeholder="0"
                      onChange={(e) =>
                        setVariantCounts((prev) => ({
                          ...prev,
                          [v._id]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-14 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-center text-sm font-mono-num font-bold"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setVariantCounts((prev) => ({
                          ...prev,
                          [v._id]: (prev[v._id] || 0) + 1,
                        }))
                      }
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-indigo-600 text-white font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setStep(3)}
              disabled={totalQty <= 0}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 dark:bg-white disabled:opacity-40 text-white dark:text-slate-900 text-sm font-semibold flex items-center justify-center gap-1.5"
            >
              Next: Confirm ({totalQty} pcs)
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            {mode === 'dispatch' ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">
                      Selling Price / pc ₹
                    </label>
                    <input
                      type="number"
                      value={sellingPricePerUnit}
                      onChange={(e) => setSellingPricePerUnit(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">
                      Est. Bank Payout / pc ₹
                    </label>
                    <input
                      type="number"
                      value={expectedSettlementPerUnit}
                      onChange={(e) => setExpectedSettlementPerUnit(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Packing Kit (auto-deducts polybags & tags)
                  </label>
                  <select
                    value={packingRecipeId}
                    onChange={(e) => setPackingRecipeId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                  >
                    <option value="">No automatic kit deduction</option>
                    {recipes.map((r) => (
                      <option key={r._id} value={r._id}>
                        {r.name} ({r.platform})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Return Type</label>
                  <select
                    value={returnType}
                    onChange={(e) =>
                      setReturnType(e.target.value as 'Customer Return' | 'RTO')
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                  >
                    <option value="Customer Return">Customer Return</option>
                    <option value="RTO">RTO (Courier Return)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Return Fee ₹</label>
                  <input
                    type="number"
                    value={returnPenaltyFee}
                    onChange={(e) => setReturnPenaltyFee(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
                  />
                </div>
              </div>
            )}

            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Batch / pickup note (optional)"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />

            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="w-full min-h-[48px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              {mode === 'dispatch' ? (
                <PackageCheck className="w-4 h-4" />
              ) : (
                <RotateCcw className="w-4 h-4" />
              )}
              {submitting ? 'Saving...' : `Confirm ${totalQty} pcs`}
              <Check className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
