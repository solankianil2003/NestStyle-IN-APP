import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  History,
  Minus,
  PackagePlus,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { BottomSheet } from '../components/BottomSheet';
import { useApp } from '../context/AppContext';
import type {
  PackagingItem,
  PackingRecipe,
  Product,
  ProductLedgerEntry,
  StockMovement,
} from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';

interface StockScreenProps {
  onOpenScanner: () => void;
  focusedProductId?: string | null;
  onClearFocus?: () => void;
  openAddProductSignal: number;
  refreshSignal: number;
}

type StockSubTab = 'garments' | 'packaging' | 'recipes' | 'movements';

export function StockScreen({
  onOpenScanner,
  focusedProductId,
  onClearFocus,
  openAddProductSignal,
  refreshSignal,
}: StockScreenProps) {
  const { canEditWorkspace, showToast, t } = useApp();
  const [subTab, setSubTab] = useState<StockSubTab>('garments');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState<Product[]>([]);
  const [packaging, setPackaging] = useState<PackagingItem[]>([]);
  const [recipes, setRecipes] = useState<PackingRecipe[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  // Detail & Ledger sheet
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [ledger, setLedger] = useState<ProductLedgerEntry[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  // Add / Edit Product sheet
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pCategory, setPCategory] = useState('Kurtis');
  const [pHsn, setPHsn] = useState('6104');
  const [pGst, setPGst] = useState('5');
  const [pSupplier, setPSupplier] = useState('');
  const [pExtraPackCost, setPExtraPackCost] = useState('7.5');
  const [pVariantsText, setPVariantsText] = useState('BLK-M:Black:M:180:25\nBLK-L:Black:L:180:30');

  // Add Lot sheet
  const [lotModalProduct, setLotModalProduct] = useState<Product | null>(null);
  const [lotSupplier, setLotSupplier] = useState('');
  const [lotCostPrice, setLotCostPrice] = useState('170');
  const [lotNote, setLotNote] = useState('');
  const [lotQuantities, setLotQuantities] = useState<Record<string, string>>({});

  // Packaging modal
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [pkgName, setPkgName] = useState('');
  const [pkgCategory, setPkgCategory] = useState('Platform Polybag');
  const [pkgPlatform, setPkgPlatform] = useState('Meesho');
  const [pkgStock, setPkgStock] = useState('200');
  const [pkgThreshold, setPkgThreshold] = useState('50');
  const [pkgBundleCost, setPkgBundleCost] = useState('500');
  const [pkgBundleQty, setPkgBundleQty] = useState('200');

  // Recipe modal
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [recipeName, setRecipeName] = useState('');
  const [recipePlatform, setRecipePlatform] = useState('Meesho');
  const [recipeSelectedItems, setRecipeSelectedItems] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, pkgRes, recRes, movRes] = await Promise.all([
        apiRequest<{ products: Product[] }>('/api/products'),
        apiRequest<{ items?: PackagingItem[]; packaging?: PackagingItem[] }>('/api/packaging'),
        apiRequest<{ recipes: PackingRecipe[] }>('/api/packing-recipes'),
        apiRequest<{ movements: StockMovement[] }>('/api/stock-movements'),
      ]);
      setProducts(pRes.products || []);
      setPackaging(pkgRes.items || pkgRes.packaging || []);
      setRecipes(recRes.recipes || []);
      setMovements(movRes.movements || []);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshSignal]);

  useEffect(() => {
    if (openAddProductSignal > 0 && canEditWorkspace) {
      openCreateProduct();
    }
  }, [openAddProductSignal, canEditWorkspace]);

  const openProductDetail = useCallback(
    async (prod: Product) => {
      setSelectedProduct(prod);
      setLedgerLoading(true);
      try {
        const res = await apiRequest<{ product: Product; ledger?: ProductLedgerEntry[] }>(
          `/api/products/${prod._id}/ledger`
        );
        setSelectedProduct(res.product || prod);
        setLedger(res.ledger || res.product?.ledger || prod.ledger || []);
      } catch {
        setLedger(prod.ledger || []);
      } finally {
        setLedgerLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!focusedProductId || products.length === 0) return;
    const found = products.find((p) => p._id === focusedProductId);
    if (found) {
      setSubTab('garments');
      openProductDetail(found);
      onClearFocus?.();
    }
  }, [focusedProductId, products, openProductDetail, onClearFocus]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        p.variants.some(
          (v) =>
            v.sku.toLowerCase().includes(q) ||
            v.color.toLowerCase().includes(q) ||
            v.size.toLowerCase().includes(q)
        )
    );
  }, [products, search]);

  const openCreateProduct = () => {
    setEditingProductId(null);
    setPTitle('');
    setPBrand('');
    setPCategory('Kurtis');
    setPHsn('6104');
    setPGst('5');
    setPSupplier('');
    setPExtraPackCost('7.5');
    setPVariantsText('SKU-BLK-M:Black:M:180:25\nSKU-BLK-L:Black:L:180:30');
    setProductModalOpen(true);
  };

  const openEditProduct = (prod: Product) => {
    setEditingProductId(prod._id);
    setPTitle(prod.title);
    setPBrand(prod.brand || '');
    setPCategory(prod.category || 'Garments');
    setPHsn(prod.hsnCode || '6103');
    setPGst(String(prod.gstPct ?? 5));
    setPSupplier(prod.supplierName || '');
    setPExtraPackCost(String(prod.extraTagPackingCost ?? 0));
    setPVariantsText(
      prod.variants
        .map((v) => `${v.sku}:${v.color}:${v.size}:${v.costPrice}:${v.stock}`)
        .join('\n')
    );
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const variants = pVariantsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [sku, color = 'Default', size = 'Free', cost = '0', stock = '0'] = line.split(':');
        return {
          sku: sku.trim(),
          color: color.trim(),
          size: size.trim(),
          costPrice: Number(cost) || 0,
          stock: Number(stock) || 0,
          lowStockThreshold: 8,
        };
      });

    if (!pTitle.trim() || variants.length === 0) {
      showToast('Enter product title and at least one variant line.', 'error');
      return;
    }

    try {
      const payload = {
        title: pTitle.trim(),
        brand: pBrand.trim(),
        category: pCategory.trim(),
        hsnCode: pHsn.trim(),
        gstPct: Number(pGst) || 5,
        supplierName: pSupplier.trim(),
        extraTagPackingCost: Number(pExtraPackCost) || 0,
        variants,
      };
      if (editingProductId) {
        await apiRequest(`/api/products/${editingProductId}`, { method: 'PUT', body: payload });
        showToast('Garment updated', 'success');
      } else {
        await apiRequest('/api/products', { method: 'POST', body: payload });
        showToast('Garment added to inventory', 'success');
      }
      setProductModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await apiRequest(`/api/products/${id}`, { method: 'DELETE' });
      showToast('Garment removed', 'success');
      setSelectedProduct(null);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleAdjustVariantStock = async (
    productId: string,
    variantId: string,
    delta: number
  ) => {
    try {
      await apiRequest(`/api/products/${productId}/variants/${variantId}/stock`, {
        method: 'PATCH',
        body: { delta, reason: delta > 0 ? 'Quick mobile restock' : 'Quick mobile adjustment' },
      });
      showToast(`Stock ${delta > 0 ? '+' : ''}${delta} updated`, 'success');
      await loadAll();
      if (selectedProduct?._id === productId) {
        openProductDetail(selectedProduct);
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleAddLot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lotModalProduct) return;
    const variantLots = lotModalProduct.variants
      .map((v) => ({
        variantId: v._id,
        sku: v.sku,
        qty: Number(lotQuantities[v._id] || 0),
        costPrice: Number(lotCostPrice) || v.costPrice,
      }))
      .filter((x) => x.qty > 0);

    if (variantLots.length === 0) {
      showToast('Enter quantity for at least one size/color.', 'error');
      return;
    }

    try {
      await apiRequest(`/api/products/${lotModalProduct._id}/lots`, {
        method: 'POST',
        body: {
          supplierName: lotSupplier.trim() || lotModalProduct.supplierName || '',
          costPrice: Number(lotCostPrice) || 0,
          note: lotNote.trim() || 'Mobile lot inward',
          variants: variantLots,
        },
      });
      showToast('Purchase lot added to stock', 'success');
      setLotModalProduct(null);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handlePackagingStockDelta = async (item: PackagingItem, delta: number) => {
    try {
      await apiRequest(`/api/packaging/${item._id}/stock`, {
        method: 'PATCH',
        body: { delta },
      });
      showToast('Packaging stock updated', 'success');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSavePackaging = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(pkgBundleQty) || 1;
    const cost = Number(pkgBundleCost) || 0;
    const payload = {
      name: pkgName.trim(),
      category: pkgCategory,
      platform: pkgPlatform,
      unit: 'pcs',
      currentStock: Number(pkgStock) || 0,
      lowStockThreshold: Number(pkgThreshold) || 50,
      lastBundleCost: cost,
      lastBundleQty: qty,
      costPerUnit: Number((cost / qty).toFixed(2)),
    };
    try {
      if (editingPkgId) {
        await apiRequest(`/api/packaging/${editingPkgId}`, { method: 'PUT', body: payload });
        showToast('Packaging item updated', 'success');
      } else {
        await apiRequest('/api/packaging', { method: 'POST', body: payload });
        showToast('Packaging item created', 'success');
      }
      setPkgModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeletePackaging = async (id: string) => {
    try {
      await apiRequest(`/api/packaging/${id}`, { method: 'DELETE' });
      showToast('Packaging item deleted', 'success');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleStarterKit = async () => {
    try {
      await apiRequest('/api/packaging/starter-kit', { method: 'POST' });
      showToast('Starter packing kit loaded', 'success');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleAutoKits = async () => {
    try {
      await apiRequest('/api/packaging/auto-kits', { method: 'POST' });
      showToast('Auto-generated platform packing kits', 'success');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = Object.entries(recipeSelectedItems)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([packagingItem, qty]) => ({
        packagingItem,
        quantityPerOrder: Number(qty),
      }));
    if (!recipeName.trim() || items.length === 0) {
      showToast('Enter kit name and select at least one packaging item.', 'error');
      return;
    }
    try {
      if (editingRecipeId) {
        await apiRequest(`/api/packing-recipes/${editingRecipeId}`, {
          method: 'PUT',
          body: { name: recipeName.trim(), platform: recipePlatform, items },
        });
        showToast('Packing kit updated', 'success');
      } else {
        await apiRequest('/api/packing-recipes', {
          method: 'POST',
          body: { name: recipeName.trim(), platform: recipePlatform, items },
        });
        showToast('Packing kit saved', 'success');
      }
      setRecipeModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteRecipe = async (id: string) => {
    try {
      await apiRequest(`/api/packing-recipes/${id}`, { method: 'DELETE' });
      showToast('Packing kit deleted', 'success');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + SubTabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">{t.tabStock}</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenScanner}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <QrCode className="w-4 h-4 text-indigo-500" />
            Scan
          </button>
          <button
            type="button"
            onClick={loadAll}
            aria-label={t.refresh}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Segmented Sub-navigation */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-900 overflow-x-auto no-scrollbar">
        {(
          [
            ['garments', t.garments],
            ['packaging', t.packaging],
            ['recipes', t.recipes],
            ['movements', t.movements],
          ] as Array<[StockSubTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 active:scale-95 ${
              subTab === key
                ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* GARMENTS TAB */}
      {subTab === 'garments' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchSku}
                className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            {canEditWorkspace && (
              <button
                type="button"
                onClick={openCreateProduct}
                className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm active:scale-95 transition-all"
              >
                <Plus className="w-4 h-4" />
                {t.addProduct}
              </button>
            )}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              {loading ? t.loading : t.noData}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredProducts.map((prod) => (
                <div
                  key={prod._id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => openProductDetail(prod)}
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                    >
                      <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500/15 to-blue-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs font-bold shrink-0">
                        {prod.title.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold truncate">{prod.title}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {prod.brand || 'No Brand'} · {prod.category || 'Apparel'} · HSN{' '}
                          {prod.hsnCode || '6103'} ({prod.gstPct ?? 5}%)
                        </p>
                      </div>
                    </button>
                    <div className="text-right shrink-0">
                      <p className="text-base font-bold font-mono-num text-indigo-600 dark:text-indigo-400">
                        {prod.totalStock} pcs
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {formatINR(prod.totalStockValue)}
                      </p>
                    </div>
                  </div>

                  {/* Variants quick list */}
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                    {prod.variants.map((v) => {
                      const isLow = v.stock <= v.lowStockThreshold;
                      return (
                        <div
                          key={v._id}
                          className="py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-mono-num font-semibold truncate">{v.sku}</p>
                            <p className="text-slate-500 dark:text-slate-400">
                              {v.color} / {v.size} · {formatINR(v.costPrice)}
                              {isLow ? ` · ${t.lowStock}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {canEditWorkspace && (
                              <button
                                type="button"
                                onClick={() => handleAdjustVariantStock(prod._id, v._id, -1)}
                                aria-label="Decrease stock"
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <span
                              className={`w-10 text-center font-mono-num font-bold ${
                                isLow ? 'text-amber-600 dark:text-amber-400' : ''
                              }`}
                            >
                              {v.stock}
                            </span>
                            {canEditWorkspace && (
                              <button
                                type="button"
                                onClick={() => handleAdjustVariantStock(prod._id, v._id, 1)}
                                aria-label="Increase stock"
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Card Footer Actions */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openProductDetail(prod)}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <History className="w-3.5 h-3.5" />
                      Ledger
                    </button>
                    {canEditWorkspace && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLotModalProduct(prod);
                            setLotSupplier(prod.supplierName || '');
                            setLotCostPrice(String(prod.variants[0]?.costPrice || 170));
                            setLotQuantities({});
                            setLotNote('');
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5"
                        >
                          <PackagePlus className="w-3.5 h-3.5" />
                          {t.addLot}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PACKAGING TAB */}
      {subTab === 'packaging' && (
        <div className="space-y-3">
          {canEditWorkspace && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingPkgId(null);
                  setPkgName('');
                  setPkgCategory('Platform Polybag');
                  setPkgPlatform('Meesho');
                  setPkgStock('200');
                  setPkgThreshold('50');
                  setPkgBundleCost('500');
                  setPkgBundleQty('200');
                  setPkgModalOpen(true);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add Material
              </button>
              <button
                type="button"
                onClick={handleStarterKit}
                className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs font-semibold flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4 text-indigo-500" />
                {t.starterKit}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {packaging.map((item) => (
              <div
                key={item._id}
                className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1 basis-44">
                  <p className="text-sm font-semibold truncate">{item.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {item.platform} · {item.category} · {formatINR(item.costPerUnit)}/pc
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {canEditWorkspace && (
                    <button
                      type="button"
                      onClick={() => handlePackagingStockDelta(item, -25)}
                      className="min-h-[38px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                    >
                      -25
                    </button>
                  )}
                  <span
                    className={`min-w-[52px] text-center text-sm font-bold font-mono-num ${
                      item.currentStock <= item.lowStockThreshold
                        ? 'text-amber-600 dark:text-amber-400'
                        : ''
                    }`}
                  >
                    {item.currentStock}
                  </span>
                  {canEditWorkspace && (
                    <>
                      <button
                        type="button"
                        onClick={() => handlePackagingStockDelta(item, 50)}
                        className="min-h-[38px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                      >
                        +50
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePackaging(item._id)}
                        aria-label="Delete material"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PACKING RECIPES / KITS TAB */}
      {subTab === 'recipes' && (
        <div className="space-y-3">
          {canEditWorkspace && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingRecipeId(null);
                  setRecipeName('');
                  setRecipePlatform('Meesho');
                  setRecipeSelectedItems({});
                  setRecipeModalOpen(true);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Boxes className="w-4 h-4" />
                Create Packing Kit
              </button>
              <button
                type="button"
                onClick={handleAutoKits}
                className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs font-semibold flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4 text-indigo-500" />
                {t.autoKits}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recipes.map((rec) => (
              <div
                key={rec._id}
                className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold">{rec.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {rec.platform} · {rec.items.length} items per order
                    </p>
                  </div>
                  {canEditWorkspace && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRecipe(rec._id)}
                      aria-label="Delete kit"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 border-t border-slate-100 dark:border-slate-800 pt-2">
                  {rec.items.map((it, idx) => {
                    const label =
                      typeof it.packagingItem === 'string'
                        ? it.packagingItem
                        : it.packagingItem?.name || 'Item';
                    return (
                      <div key={idx} className="flex justify-between">
                        <span className="truncate">{label}</span>
                        <span className="font-mono-num font-semibold">
                          ×{it.quantityPerOrder}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MOVEMENTS TAB */}
      {subTab === 'movements' && (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {movements.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">{t.noData}</p>
          ) : (
            movements.map((mov) => (
              <div key={mov._id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{mov.itemName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {mov.changeType} · {formatShortDate(mov.activityDate)}
                    {mov.sizeBreakdown ? ` · ${mov.sizeBreakdown}` : ''}
                  </p>
                  {mov.note && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {mov.note}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`text-sm font-bold font-mono-num ${
                      mov.delta >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {mov.delta >= 0 ? `+${mov.delta}` : mov.delta}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-num">
                    Bal: {mov.balanceAfter}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Product Detail & Ledger Sheet */}
      <BottomSheet
        open={Boolean(selectedProduct)}
        onClose={() => setSelectedProduct(null)}
        title={selectedProduct?.title || ''}
        subtitle={
          selectedProduct
            ? `${selectedProduct.totalStock} pcs · Value ${formatINR(
                selectedProduct.totalStockValue
              )}`
            : ''
        }
        footer={
          selectedProduct && canEditWorkspace ? (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleDeleteProduct(selectedProduct._id)}
                className="min-h-[44px] px-4 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold"
              >
                {t.delete}
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = selectedProduct;
                  setSelectedProduct(null);
                  openEditProduct(p);
                }}
                className="min-h-[44px] px-5 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Edit Garment
              </button>
            </div>
          ) : undefined
        }
      >
        {ledgerLoading ? (
          <p className="text-xs text-slate-500 py-8 text-center">{t.loading}</p>
        ) : ledger.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">{t.noData}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {ledger.map((entry) => (
              <div key={entry.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{entry.activity}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatShortDate(entry.date)} · {entry.sizeBreakdown || entry.sublabel || ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`text-sm font-bold font-mono-num ${
                      entry.stockDelta >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {entry.stockDelta >= 0 ? `+${entry.stockDelta}` : entry.stockDelta}
                  </p>
                  {entry.qcStatus && (
                    <p className="text-[11px] text-slate-500">{entry.qcStatus}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </BottomSheet>

      {/* Add / Edit Garment Sheet */}
      <BottomSheet
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProductId ? 'Edit Garment' : t.addProduct}
      >
        <form id="product-form" onSubmit={handleSaveProduct} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Style Title</label>
            <input
              required
              value={pTitle}
              onChange={(e) => setPTitle(e.target.value)}
              placeholder="Cotton Anarkali Kurti Set"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Brand</label>
              <input
                value={pBrand}
                onChange={(e) => setPBrand(e.target.value)}
                placeholder="UrbanFit"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Category</label>
              <input
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value)}
                placeholder="Kurtis"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">HSN</label>
              <input
                value={pHsn}
                onChange={(e) => setPHsn(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">GST %</label>
              <input
                type="number"
                value={pGst}
                onChange={(e) => setPGst(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Tag Cost ₹</label>
              <input
                type="number"
                step="0.5"
                value={pExtraPackCost}
                onChange={(e) => setPExtraPackCost(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Supplier</label>
            <input
              value={pSupplier}
              onChange={(e) => setPSupplier(e.target.value)}
              placeholder="Surat Apparel Mills"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Variants (SKU:Color:Size:Cost₹:Stock per line)
            </label>
            <textarea
              rows={4}
              value={pVariantsText}
              onChange={(e) => setPVariantsText(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono-num"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-indigo-600 text-white text-sm font-semibold"
          >
            {t.save}
          </button>
        </form>
      </BottomSheet>

      {/* Add Purchase Lot Sheet */}
      <BottomSheet
        open={Boolean(lotModalProduct)}
        onClose={() => setLotModalProduct(null)}
        title={t.addLot}
        subtitle={lotModalProduct?.title}
      >
        {lotModalProduct && (
          <form onSubmit={handleAddLot} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Supplier</label>
                <input
                  value={lotSupplier}
                  onChange={(e) => setLotSupplier(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Unit Cost ₹
                </label>
                <input
                  type="number"
                  value={lotCostPrice}
                  onChange={(e) => setLotCostPrice(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
                />
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500">Quantity per Variant</p>
              {lotModalProduct.variants.map((v) => (
                <div
                  key={v._id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono-num font-semibold">{v.sku}</p>
                    <p className="text-[11px] text-slate-500">
                      {v.color} / {v.size} (Now: {v.stock})
                    </p>
                  </div>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={lotQuantities[v._id] || ''}
                    onChange={(e) =>
                      setLotQuantities((prev) => ({ ...prev, [v._id]: e.target.value }))
                    }
                    className="w-20 min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num text-right"
                  />
                </div>
              ))}
            </div>
            <input
              value={lotNote}
              onChange={(e) => setLotNote(e.target.value)}
              placeholder="Invoice or lot note (optional)"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-indigo-600 text-white text-sm font-semibold"
            >
              Add Lot to Stock
            </button>
          </form>
        )}
      </BottomSheet>

      {/* Add Packaging Item Sheet */}
      <BottomSheet
        open={pkgModalOpen}
        onClose={() => setPkgModalOpen(false)}
        title="Add Packing Material"
      >
        <form onSubmit={handleSavePackaging} className="space-y-3">
          <input
            required
            value={pkgName}
            onChange={(e) => setPkgName(e.target.value)}
            placeholder="Meesho Polybag 10x12"
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={pkgPlatform}
              onChange={(e) => setPkgPlatform(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            >
              <option value="All">All Platforms</option>
              <option value="Meesho">Meesho</option>
              <option value="Flipkart">Flipkart</option>
              <option value="Amazon">Amazon</option>
            </select>
            <input
              value={pkgCategory}
              onChange={(e) => setPkgCategory(e.target.value)}
              placeholder="Platform Polybag"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Current Stock</label>
              <input
                type="number"
                value={pkgStock}
                onChange={(e) => setPkgStock(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Alert Threshold</label>
              <input
                type="number"
                value={pkgThreshold}
                onChange={(e) => setPkgThreshold(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Bundle Cost ₹</label>
              <input
                type="number"
                value={pkgBundleCost}
                onChange={(e) => setPkgBundleCost(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Bundle Qty</label>
              <input
                type="number"
                value={pkgBundleQty}
                onChange={(e) => setPkgBundleQty(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-indigo-600 text-white text-sm font-semibold"
          >
            {t.save}
          </button>
        </form>
      </BottomSheet>

      {/* Packing Kit Sheet */}
      <BottomSheet
        open={recipeModalOpen}
        onClose={() => setRecipeModalOpen(false)}
        title="Create Packing Kit"
      >
        <form onSubmit={handleSaveRecipe} className="space-y-3">
          <input
            required
            value={recipeName}
            onChange={(e) => setRecipeName(e.target.value)}
            placeholder="Meesho Standard Kit"
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          />
          <select
            value={recipePlatform}
            onChange={(e) => setRecipePlatform(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          >
            <option value="Meesho">Meesho</option>
            <option value="Flipkart">Flipkart</option>
            <option value="Amazon">Amazon</option>
            <option value="Offline">Offline</option>
          </select>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {packaging.map((item) => (
              <div
                key={item._id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800"
              >
                <span className="text-xs font-medium truncate">{item.name}</span>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={recipeSelectedItems[item._id] || ''}
                  onChange={(e) =>
                    setRecipeSelectedItems((prev) => ({ ...prev, [item._id]: e.target.value }))
                  }
                  className="w-16 min-h-[36px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono-num text-right"
                />
              </div>
            ))}
          </div>
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-indigo-600 text-white text-sm font-semibold"
          >
            Save Kit
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
