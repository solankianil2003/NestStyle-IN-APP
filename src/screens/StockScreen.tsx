import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Minus, PackagePlus, Plus, QrCode, Search, Sparkles, Trash2 } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { NativeSheetModal } from '../components/NativeSheetModal';
import { useApp } from '../context/AppContext';
import type {
  PackagingItem,
  PackingRecipe,
  Product,
  ProductLedgerEntry,
  StockMovement,
} from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';

interface Props {
  onOpenScanner: () => void;
  focusedProductId?: string | null;
  onClearFocus?: () => void;
}

type StockSubTab = 'garments' | 'packaging' | 'kits' | 'ledger';

export function StockScreen({ onOpenScanner, focusedProductId, onClearFocus }: Props) {
  const { colors, canEditWorkspace, showToast, refreshSignal, activeWorkspaceId, t } = useApp();

  const [subTab, setSubTab] = useState<StockSubTab>('garments');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [packaging, setPackaging] = useState<PackagingItem[]>([]);
  const [recipes, setRecipes] = useState<PackingRecipe[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  // Detail & Lot Modals
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [detailLedger, setDetailLedger] = useState<ProductLedgerEntry[]>([]);
  const [lotProduct, setLotProduct] = useState<Product | null>(null);
  const [lotSupplier, setLotSupplier] = useState('');
  const [lotCost, setLotCost] = useState('');
  const [lotNote, setLotNote] = useState('');
  const [lotQtys, setLotQtys] = useState<Record<string, string>>({});

  // Add/Edit Product Modal
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pCategory, setPCategory] = useState('Kurtis');
  const [pHsn, setPHsn] = useState('6104');
  const [pGst, setPGst] = useState('5');
  const [pSupplier, setPSupplier] = useState('');
  const [pVariantsText, setPVariantsText] = useState('SKU-01:Black:M:180:20\nSKU-02:Black:L:180:20');

  // Add/Edit Packaging Modal
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [pkgName, setPkgName] = useState('');
  const [pkgCategory, setPkgCategory] = useState('Polybag');
  const [pkgPlatform, setPkgPlatform] = useState('All');
  const [pkgStock, setPkgStock] = useState('100');
  const [pkgThreshold, setPkgThreshold] = useState('50');
  const [pkgBundleCost, setPkgBundleCost] = useState('250');
  const [pkgBundleQty, setPkgBundleQty] = useState('100');

  // Add/Edit Recipe Modal
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [recipeName, setRecipeName] = useState('');
  const [recipePlatform, setRecipePlatform] = useState('Meesho');
  const [recipeSelected, setRecipeSelected] = useState<Record<string, string>>({});

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [pRes, pkgRes, rRes, mRes] = await Promise.all([
          apiRequest<{ products: Product[] }>('/api/products'),
          apiRequest<{ items?: PackagingItem[]; packaging?: PackagingItem[] }>('/api/packaging'),
          apiRequest<{ recipes: PackingRecipe[] }>('/api/packing-recipes'),
          apiRequest<{ movements: StockMovement[] }>('/api/stock-movements'),
        ]);
        setProducts(pRes.products || []);
        setPackaging(pkgRes.items || pkgRes.packaging || []);
        setRecipes(rRes.recipes || []);
        setMovements(mRes.movements || []);
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll, activeWorkspaceId, refreshSignal]);

  const openProductDetail = useCallback(async (prod: Product) => {
    setSelectedProduct(prod);
    setDetailLedger([]);
    try {
      const res = await apiRequest<{ product: Product; ledger?: ProductLedgerEntry[] }>(
        `/api/products/${prod._id}/ledger`
      );
      if (res.product) setSelectedProduct(res.product);
      setDetailLedger(res.ledger || res.product?.ledger || []);
    } catch {
      // keep summary view
    }
  }, []);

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
          (v) => v.sku.toLowerCase().includes(q) || v.color.toLowerCase().includes(q)
        )
    );
  }, [products, search]);

  const openNewProduct = () => {
    setEditingProdId(null);
    setPTitle('');
    setPBrand('');
    setPCategory('Kurtis');
    setPHsn('6104');
    setPGst('5');
    setPSupplier('');
    setPVariantsText('SKU-01:Black:M:180:20\nSKU-02:Black:L:180:20');
    setProdModalOpen(true);
  };

  const openEditProduct = (prod: Product) => {
    setEditingProdId(prod._id);
    setPTitle(prod.title);
    setPBrand(prod.brand || '');
    setPCategory(prod.category || 'Kurtis');
    setPHsn(prod.hsnCode || '6104');
    setPGst(String(prod.gstPct ?? 5));
    setPSupplier(prod.supplierName || '');
    setPVariantsText(
      prod.variants
        .map((v) => `${v.sku}:${v.color}:${v.size}:${v.costPrice}:${v.stock}`)
        .join('\n')
    );
    setSelectedProduct(null);
    setProdModalOpen(true);
  };

  const handleSaveProduct = async () => {
    const variants = pVariantsText
      .split('\n')
      .map((l) => l.trim())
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

    const payload = {
      title: pTitle.trim(),
      brand: pBrand.trim(),
      category: pCategory.trim(),
      hsnCode: pHsn.trim(),
      gstPct: Number(pGst) || 5,
      supplierName: pSupplier.trim(),
      variants,
    };

    try {
      if (editingProdId) {
        await apiRequest(`/api/products/${editingProdId}`, { method: 'PUT', body: payload });
        showToast('Garment updated', 'success');
      } else {
        await apiRequest('/api/products', { method: 'POST', body: payload });
        showToast('Garment added to inventory', 'success');
      }
      setProdModalOpen(false);
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteProduct = (id: string) => {
    Alert.alert('Delete Garment', 'Remove this garment from catalog?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/products/${id}`, { method: 'DELETE' });
            showToast('Garment deleted', 'success');
            setSelectedProduct(null);
            await loadAll(true);
          } catch (err) {
            showToast((err as Error).message, 'error');
          }
        },
      },
    ]);
  };

  const handleVariantDelta = async (productId: string, variantId: string, delta: number) => {
    try {
      await apiRequest(`/api/products/${productId}/variants/${variantId}/stock`, {
        method: 'PATCH',
        body: { delta, reason: delta > 0 ? 'Mobile restock' : 'Mobile adjustment' },
      });
      showToast(`Stock ${delta > 0 ? '+' : ''}${delta} updated`, 'success');
      await loadAll(true);
      if (selectedProduct?._id === productId) {
        openProductDetail(selectedProduct);
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleAddLot = async () => {
    if (!lotProduct) return;
    const variants = lotProduct.variants
      .map((v) => ({
        variantId: v._id,
        sku: v.sku,
        qty: Number(lotQtys[v._id] || 0),
        costPrice: Number(lotCost) || v.costPrice,
      }))
      .filter((x) => x.qty > 0);

    if (variants.length === 0) {
      showToast('Enter quantity for at least one variant.', 'error');
      return;
    }

    try {
      await apiRequest(`/api/products/${lotProduct._id}/lots`, {
        method: 'POST',
        body: {
          supplierName: lotSupplier.trim() || lotProduct.supplierName || '',
          costPrice: Number(lotCost) || 0,
          note: lotNote.trim() || 'Mobile lot inward',
          variants,
        },
      });
      showToast('Purchase lot added', 'success');
      setLotProduct(null);
      setLotQtys({});
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handlePackagingDelta = async (item: PackagingItem, delta: number) => {
    try {
      await apiRequest(`/api/packaging/${item._id}/stock`, {
        method: 'PATCH',
        body: { delta },
      });
      showToast('Packaging stock updated', 'success');
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSavePackaging = async () => {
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
        showToast('Packaging updated', 'success');
      } else {
        await apiRequest('/api/packaging', { method: 'POST', body: payload });
        showToast('Packaging added', 'success');
      }
      setPkgModalOpen(false);
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleStarterKit = async () => {
    try {
      await apiRequest('/api/packaging/starter-kit', { method: 'POST' });
      showToast('Starter kit loaded', 'success');
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleAutoKits = async () => {
    try {
      await apiRequest('/api/packaging/auto-kits', { method: 'POST' });
      showToast('Auto-generated platform kits', 'success');
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSaveRecipe = async () => {
    const items = Object.entries(recipeSelected)
      .filter(([, q]) => Number(q) > 0)
      .map(([packagingItem, q]) => ({ packagingItem, quantityPerOrder: Number(q) }));
    if (!recipeName.trim() || items.length === 0) {
      showToast('Enter kit name and select at least one item.', 'error');
      return;
    }
    try {
      await apiRequest('/api/packing-recipes', {
        method: 'POST',
        body: { name: recipeName.trim(), platform: recipePlatform, items },
      });
      showToast('Packing kit saved', 'success');
      setRecipeModalOpen(false);
      setRecipeName('');
      setRecipeSelected({});
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Sub-tabs */}
      <View style={[styles.subTabBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        {(
          [
            ['garments', t.garments],
            ['packaging', t.packaging],
            ['kits', t.recipes],
            ['ledger', t.movements],
          ] as Array<[StockSubTab, string]>
        ).map(([key, label]) => {
          const active = subTab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setSubTab(key)}
              style={[
                styles.subTabBtn,
                active && { borderBottomColor: colors.primary, borderBottomWidth: 2 },
              ]}
            >
              <Text
                style={{
                  color: active ? colors.primary : colors.muted,
                  fontSize: 12,
                  fontWeight: active ? '700' : '600',
                }}
                numberOfLines={1}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAll(true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        {subTab === 'garments' && (
          <>
            <View style={styles.searchRow}>
              <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Search size={16} color={colors.muted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder={t.searchSku}
                  placeholderTextColor={colors.muted}
                  style={{ flex: 1, color: colors.text, fontSize: 13 }}
                />
              </View>
              <Pressable
                onPress={onOpenScanner}
                style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <QrCode size={18} color={colors.primary} />
              </Pressable>
              {canEditWorkspace && (
                <Pressable onPress={openNewProduct} style={[styles.addBtn, { backgroundColor: colors.primary }]}>
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Add</Text>
                </Pressable>
              )}
            </View>

            {loading && products.length === 0 ? (
              <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
            ) : filteredProducts.length === 0 ? (
              <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24 }}>
                {t.noData}
              </Text>
            ) : (
              filteredProducts.map((prod) => (
                <Pressable
                  key={prod._id}
                  onPress={() => openProductDetail(prod)}
                  style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>{prod.title}</Text>
                      <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
                        {prod.brand || prod.category || 'Garment'} · HSN {prod.hsnCode || '6104'} (
                        {prod.gstPct ?? 5}%)
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>
                        {prod.totalStock} pcs
                      </Text>
                      <Text style={{ color: colors.muted, fontSize: 11 }}>
                        {formatINR(prod.totalStockValue)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.chipWrap}>
                    {prod.variants.slice(0, 4).map((v) => {
                      const low = v.stock <= v.lowStockThreshold;
                      return (
                        <View
                          key={v._id}
                          style={[
                            styles.varChip,
                            {
                              backgroundColor: low ? colors.dangerSoft : colors.cardAlt,
                              borderColor: low ? colors.danger : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: low ? colors.danger : colors.text,
                              fontSize: 11,
                              fontWeight: '600',
                            }}
                          >
                            {v.color}/{v.size}: {v.stock}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  {canEditWorkspace && (
                    <View style={styles.actionRow}>
                      <Pressable
                        onPress={() => {
                          setLotProduct(prod);
                          setLotSupplier(prod.supplierName || '');
                          setLotCost(String(prod.variants[0]?.costPrice || ''));
                          setLotNote('');
                          setLotQtys({});
                        }}
                        style={[styles.miniBtn, { backgroundColor: colors.primarySoft }]}
                      >
                        <PackagePlus size={14} color={colors.primary} />
                        <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                          {t.addLot}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => openProductDetail(prod)}
                        style={[styles.miniBtn, { backgroundColor: colors.cardAlt }]}
                      >
                        <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                          Variants & Ledger
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </Pressable>
              ))
            )}
          </>
        )}

        {subTab === 'packaging' && (
          <>
            {canEditWorkspace && (
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => {
                    setEditingPkgId(null);
                    setPkgName('');
                    setPkgModalOpen(true);
                  }}
                  style={[styles.addBtn, { backgroundColor: colors.primary }]}
                >
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Add Packing</Text>
                </Pressable>
                <Pressable
                  onPress={handleStarterKit}
                  style={[styles.miniBtn, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}
                >
                  <Sparkles size={14} color={colors.primary} />
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
                    {t.starterKit}
                  </Text>
                </Pressable>
              </View>
            )}
            {packaging.map((item) => (
              <View
                key={item._id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{item.name}</Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {item.category} · {item.platform} · {formatINR(item.costPerUnit)}/pc
                    </Text>
                  </View>
                  <Text
                    style={{
                      color:
                        item.currentStock <= item.lowStockThreshold ? colors.danger : colors.text,
                      fontWeight: '800',
                      fontSize: 15,
                    }}
                  >
                    {item.currentStock} {item.unit}
                  </Text>
                </View>
                {canEditWorkspace && (
                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => handlePackagingDelta(item, 50)}
                      style={[styles.miniBtn, { backgroundColor: colors.successSoft }]}
                    >
                      <Text style={{ color: colors.success, fontSize: 11, fontWeight: '700' }}>+50</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handlePackagingDelta(item, -10)}
                      style={[styles.miniBtn, { backgroundColor: colors.dangerSoft }]}
                    >
                      <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '700' }}>-10</Text>
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        await apiRequest(`/api/packaging/${item._id}`, { method: 'DELETE' });
                        loadAll(true);
                      }}
                      style={[styles.miniBtn, { backgroundColor: colors.cardAlt }]}
                    >
                      <Trash2 size={13} color={colors.danger} />
                    </Pressable>
                  </View>
                )}
              </View>
            ))}
          </>
        )}

        {subTab === 'kits' && (
          <>
            {canEditWorkspace && (
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => setRecipeModalOpen(true)}
                  style={[styles.addBtn, { backgroundColor: colors.primary }]}
                >
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>New Kit</Text>
                </Pressable>
                <Pressable
                  onPress={handleAutoKits}
                  style={[styles.miniBtn, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}
                >
                  <Sparkles size={14} color={colors.primary} />
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
                    {t.autoKits}
                  </Text>
                </Pressable>
              </View>
            )}
            {recipes.map((r) => (
              <View
                key={r._id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{r.name}</Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {r.platform} · {r.items.length} materials
                    </Text>
                  </View>
                  {canEditWorkspace && (
                    <Pressable
                      onPress={async () => {
                        await apiRequest(`/api/packing-recipes/${r._id}`, { method: 'DELETE' });
                        loadAll(true);
                      }}
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </Pressable>
                  )}
                </View>
              </View>
            ))}
          </>
        )}

        {subTab === 'ledger' && (
          <>
            {movements.map((mv) => (
              <View
                key={mv._id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{mv.itemName}</Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {mv.changeType} · {formatShortDate(mv.activityDate)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={{
                        color: mv.delta >= 0 ? colors.success : colors.danger,
                        fontWeight: '800',
                        fontSize: 14,
                      }}
                    >
                      {mv.delta >= 0 ? `+${mv.delta}` : mv.delta}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      Bal: {mv.balanceAfter}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {/* Product Detail & Variant Stock Modal */}
      <NativeSheetModal
        visible={!!selectedProduct}
        onClose={() => setSelectedProduct(null)}
        title={selectedProduct?.title || 'Product'}
        subtitle={`${selectedProduct?.totalStock ?? 0} pcs · ${formatINR(selectedProduct?.totalStockValue)}`}
      >
        {selectedProduct && (
          <View style={{ gap: 12 }}>
            {selectedProduct.variants.map((v) => (
              <View
                key={v._id}
                style={[styles.variantRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                    {v.color} / {v.size}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 11 }}>
                    {v.sku} · Cost {formatINR(v.costPrice)} · Stock {v.stock}
                  </Text>
                </View>
                {canEditWorkspace && (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Pressable
                      onPress={() => handleVariantDelta(selectedProduct._id, v._id, -1)}
                      style={[styles.deltaBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
                    >
                      <Minus size={14} color={colors.danger} />
                    </Pressable>
                    <Pressable
                      onPress={() => handleVariantDelta(selectedProduct._id, v._id, 1)}
                      style={[styles.deltaBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
                    >
                      <Plus size={14} color={colors.success} />
                    </Pressable>
                  </View>
                )}
              </View>
            ))}

            {canEditWorkspace && (
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => openEditProduct(selectedProduct)}
                  style={[styles.miniBtn, { backgroundColor: colors.primarySoft, flex: 1, justifyContent: 'center' }]}
                >
                  <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Edit Garment</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleDeleteProduct(selectedProduct._id)}
                  style={[styles.miniBtn, { backgroundColor: colors.dangerSoft }]}
                >
                  <Trash2 size={14} color={colors.danger} />
                </Pressable>
              </View>
            )}

            {detailLedger.length > 0 && (
              <View style={{ gap: 6 }}>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                  Recent Stock Ledger
                </Text>
                {detailLedger.slice(0, 8).map((le) => (
                  <View
                    key={le.id}
                    style={[styles.ledgerRow, { borderColor: colors.border, backgroundColor: colors.cardAlt }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
                        {le.activity}
                      </Text>
                      <Text style={{ color: colors.muted, fontSize: 10 }}>
                        {formatShortDate(le.date)} {le.sizeBreakdown ? `· ${le.sizeBreakdown}` : ''}
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: le.stockDelta >= 0 ? colors.success : colors.danger,
                        fontWeight: '700',
                        fontSize: 12,
                      }}
                    >
                      {le.stockDelta >= 0 ? `+${le.stockDelta}` : le.stockDelta}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </NativeSheetModal>

      {/* Add Lot Modal */}
      <NativeSheetModal
        visible={!!lotProduct}
        onClose={() => setLotProduct(null)}
        title={t.addLot}
        subtitle={lotProduct?.title}
      >
        {lotProduct && (
          <View style={{ gap: 10 }}>
            <TextInput
              value={lotSupplier}
              onChangeText={setLotSupplier}
              placeholder="Supplier Name"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              keyboardType="numeric"
              value={lotCost}
              onChangeText={setLotCost}
              placeholder="Cost Price / Pc (₹)"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            {lotProduct.variants.map((v) => (
              <View key={v._id} style={styles.lotRow}>
                <Text style={{ flex: 1, color: colors.text, fontSize: 13, fontWeight: '600' }}>
                  {v.color} / {v.size} ({v.sku})
                </Text>
                <TextInput
                  keyboardType="numeric"
                  value={lotQtys[v._id] || ''}
                  onChangeText={(val) => setLotQtys((p) => ({ ...p, [v._id]: val }))}
                  placeholder="Qty"
                  placeholderTextColor={colors.muted}
                  style={[styles.lotInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
                />
              </View>
            ))}
            <TextInput
              value={lotNote}
              onChangeText={setLotNote}
              placeholder="Note / Bill Ref"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <Pressable
              onPress={handleAddLot}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.primaryBtnText}>Save Purchase Lot</Text>
            </Pressable>
          </View>
        )}
      </NativeSheetModal>

      {/* Add/Edit Garment Modal */}
      <NativeSheetModal
        visible={prodModalOpen}
        onClose={() => setProdModalOpen(false)}
        title={editingProdId ? 'Edit Garment' : t.addProduct}
      >
        <View style={{ gap: 10 }}>
          <TextInput
            value={pTitle}
            onChangeText={setPTitle}
            placeholder="Garment Title"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <View style={styles.rowTwo}>
            <TextInput
              value={pBrand}
              onChangeText={setPBrand}
              placeholder="Brand"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              value={pCategory}
              onChangeText={setPCategory}
              placeholder="Category"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
          </View>
          <View style={styles.rowTwo}>
            <TextInput
              value={pHsn}
              onChangeText={setPHsn}
              placeholder="HSN (e.g. 6104)"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              keyboardType="numeric"
              value={pGst}
              onChangeText={setPGst}
              placeholder="GST %"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
          </View>
          <TextInput
            value={pSupplier}
            onChangeText={setPSupplier}
            placeholder="Supplier Name"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <Text style={{ color: colors.muted, fontSize: 11 }}>
            Variants (SKU:Color:Size:Cost:Stock per line)
          </Text>
          <TextInput
            multiline
            numberOfLines={4}
            value={pVariantsText}
            onChangeText={setPVariantsText}
            style={[styles.textArea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <Pressable
            onPress={handleSaveProduct}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.primaryBtnText}>{t.save}</Text>
          </Pressable>
        </View>
      </NativeSheetModal>

      {/* Add Packaging Modal */}
      <NativeSheetModal
        visible={pkgModalOpen}
        onClose={() => setPkgModalOpen(false)}
        title="Add Packaging Material"
      >
        <View style={{ gap: 10 }}>
          <TextInput
            value={pkgName}
            onChangeText={setPkgName}
            placeholder="Item Name (e.g. Meesho Polybag)"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <View style={styles.rowTwo}>
            <TextInput
              value={pkgCategory}
              onChangeText={setPkgCategory}
              placeholder="Category"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              value={pkgPlatform}
              onChangeText={setPkgPlatform}
              placeholder="Platform"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
          </View>
          <View style={styles.rowTwo}>
            <TextInput
              keyboardType="numeric"
              value={pkgStock}
              onChangeText={setPkgStock}
              placeholder="Current Stock"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              keyboardType="numeric"
              value={pkgThreshold}
              onChangeText={setPkgThreshold}
              placeholder="Low Stock Alert"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
          </View>
          <View style={styles.rowTwo}>
            <TextInput
              keyboardType="numeric"
              value={pkgBundleCost}
              onChangeText={setPkgBundleCost}
              placeholder="Bundle Cost (₹)"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              keyboardType="numeric"
              value={pkgBundleQty}
              onChangeText={setPkgBundleQty}
              placeholder="Bundle Qty"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
          </View>
          <Pressable
            onPress={handleSavePackaging}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.primaryBtnText}>{t.save}</Text>
          </Pressable>
        </View>
      </NativeSheetModal>

      {/* Add Packing Kit Modal */}
      <NativeSheetModal
        visible={recipeModalOpen}
        onClose={() => setRecipeModalOpen(false)}
        title="New Packing Kit"
      >
        <View style={{ gap: 10 }}>
          <TextInput
            value={recipeName}
            onChangeText={setRecipeName}
            placeholder="Kit Name (e.g. Meesho Standard Pack)"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <TextInput
            value={recipePlatform}
            onChangeText={setRecipePlatform}
            placeholder="Platform (Meesho / Flipkart / Amazon)"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          {packaging.map((item) => (
            <View key={item._id} style={styles.lotRow}>
              <Text style={{ flex: 1, color: colors.text, fontSize: 12 }}>{item.name}</Text>
              <TextInput
                keyboardType="numeric"
                value={recipeSelected[item._id] || ''}
                onChangeText={(v) => setRecipeSelected((p) => ({ ...p, [item._id]: v }))}
                placeholder="Qty/order"
                placeholderTextColor={colors.muted}
                style={[styles.lotInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
              />
            </View>
          ))}
          <Pressable
            onPress={handleSaveRecipe}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.primaryBtnText}>{t.save}</Text>
          </Pressable>
        </View>
      </NativeSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  subTabBar: { flexDirection: 'row', borderBottomWidth: 1 },
  subTabBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  container: { padding: 14, paddingBottom: 30, gap: 10 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchBox: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  varChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  actionRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 10,
  },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  deltaBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textArea: {
    minHeight: 90,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  rowTwo: { flexDirection: 'row', gap: 8 },
  lotRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lotInput: {
    width: 84,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    textAlign: 'center',
  },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
