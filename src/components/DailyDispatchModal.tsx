import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { useApp } from '../context/AppContext';
import type { PackagingItem, PackingRecipe, Product } from '../types/api';
import { formatINR, todayIsoDate } from '../utils/format';
import { NativeSheetModal } from './NativeSheetModal';

interface Props {
  visible: boolean;
  mode: 'dispatch' | 'return';
  onClose: () => void;
  onSuccess: () => void;
}

const PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'] as const;
const INITIAL_CONDITIONS = ['Pending QC', 'Needs Wash', 'Damaged'] as const;

interface DispatchBlock {
  key: string;
  productId: string;
  color: string;
  payoutPerUnit: string;
  sizeQtys: Record<string, string>;
}

interface ReturnRow {
  key: string;
  productId: string;
  color: string;
  variantId: string;
  qty: string;
  initialCondition: (typeof INITIAL_CONDITIONS)[number];
}

export function DailyDispatchModal({ visible, mode, onClose, onSuccess }: Props) {
  const { colors, showToast, t } = useApp();
  const [products, setProducts] = useState<Product[]>([]);
  const [recipes, setRecipes] = useState<PackingRecipe[]>([]);
  const [packagingItems, setPackagingItems] = useState<PackagingItem[]>([]);

  const [platform, setPlatform] = useState<string>('Meesho');
  const [dateStr, setDateStr] = useState<string>(todayIsoDate());
  const [packingRecipeId, setPackingRecipeId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Dispatch blocks
  const [dispatchBlocks, setDispatchBlocks] = useState<DispatchBlock[]>([]);

  // Return rows
  const [returnType, setReturnType] = useState<'RTO' | 'Customer Return'>('RTO');
  const [returnRows, setReturnRows] = useState<ReturnRow[]>([]);
  const [showPenalty, setShowPenalty] = useState(false);
  const [penaltyFeePerUnit, setPenaltyFeePerUnit] = useState('0');

  useEffect(() => {
    if (!visible) return;
    setDateStr(todayIsoDate());
    setNotes('');
    setPenaltyFeePerUnit('0');
    setShowPenalty(false);
    Promise.all([
      apiRequest<{ products: Product[] }>('/api/products').catch(() => ({ products: [] })),
      apiRequest<{ recipes: PackingRecipe[] }>('/api/packing-recipes').catch(() => ({
        recipes: [],
      })),
      apiRequest<{ items: PackagingItem[] }>('/api/packaging').catch(() => ({ items: [] })),
    ]).then(([pRes, rRes, pkgRes]) => {
      const prods = pRes.products || [];
      const recs = rRes.recipes || [];
      const pkgs = pkgRes.items || [];
      setProducts(prods);
      setRecipes(recs);
      setPackagingItems(pkgs);

      const defRec = recs.find((r) => r.platform === 'Meesho' && r.isDefaultForPlatform) || recs[0];
      setPackingRecipeId(defRec?._id || 'none');

      const firstProd = prods[0];
      const firstColor = firstProd?.variants[0]?.color || '';
      const firstVariant = firstProd?.variants[0]?._id || '';

      setDispatchBlocks(
        firstProd
          ? [
              {
                key: 'block-1',
                productId: firstProd._id,
                color: firstColor,
                payoutPerUnit: '410',
                sizeQtys: {},
              },
            ]
          : []
      );

      setReturnRows(
        firstProd
          ? [
              {
                key: 'ret-1',
                productId: firstProd._id,
                color: firstColor,
                variantId: firstVariant,
                qty: '1',
                initialCondition: 'Pending QC',
              },
            ]
          : []
      );
    });
  }, [visible]);

  const packCostPerUnit = useMemo(() => {
    if (!packingRecipeId || packingRecipeId === 'none') return 0;
    if (packingRecipeId.startsWith('pkg:')) {
      const pkgId = packingRecipeId.slice(4);
      const item = packagingItems.find((i) => i._id === pkgId);
      return item?.costPerUnit || 0;
    }
    const rec = recipes.find((r) => r._id === packingRecipeId);
    if (!rec) return 0;
    return rec.items.reduce((sum, entry) => {
      const pkgObj =
        typeof entry.packagingItem === 'string'
          ? packagingItems.find((i) => i._id === entry.packagingItem)
          : entry.packagingItem;
      return sum + (pkgObj?.costPerUnit || 0) * (entry.quantityPerOrder || 1);
    }, 0);
  }, [packingRecipeId, recipes, packagingItems]);

  const totalDispatchUnits = useMemo(() => {
    return dispatchBlocks.reduce((acc, b) => {
      const sumBlock = Object.values(b.sizeQtys).reduce((s, val) => s + (Number(val) || 0), 0);
      return acc + sumBlock;
    }, 0);
  }, [dispatchBlocks]);

  const addDispatchBlock = () => {
    const firstProd = products[0];
    if (!firstProd) return;
    setDispatchBlocks((prev) => [
      ...prev,
      {
        key: `block-${Date.now()}`,
        productId: firstProd._id,
        color: firstProd.variants[0]?.color || '',
        payoutPerUnit: '410',
        sizeQtys: {},
      },
    ]);
  };

  const addReturnRow = () => {
    const firstProd = products[0];
    if (!firstProd) return;
    setReturnRows((prev) => [
      ...prev,
      {
        key: `ret-${Date.now()}`,
        productId: firstProd._id,
        color: firstProd.variants[0]?.color || '',
        variantId: firstProd.variants[0]?._id || '',
        qty: '1',
        initialCondition: 'Pending QC',
      },
    ]);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      if (mode === 'dispatch') {
        const items: Array<{
          productId: string;
          variantId: string;
          qty: number;
          quantity: number;
          payoutPerUnit: number;
          sellingPricePerUnit: number;
        }> = [];
        let totalExpected = 0;

        for (const blk of dispatchBlocks) {
          const prod = products.find((p) => p._id === blk.productId);
          if (!prod) continue;
          const payout = Math.max(0, Number(blk.payoutPerUnit) || 0);
          for (const [variantId, rawQty] of Object.entries(blk.sizeQtys)) {
            const q = Math.floor(Number(rawQty) || 0);
            if (q > 0) {
              items.push({
                productId: prod._id,
                variantId,
                qty: q,
                quantity: q,
                payoutPerUnit: payout,
                sellingPricePerUnit: payout,
              });
              totalExpected += payout * q;
            }
          }
        }

        if (items.length === 0) {
          showToast('Enter at least 1 unit across sizes to dispatch.', 'error');
          setSubmitting(false);
          return;
        }

        await apiRequest('/api/orders/daily-dispatch', {
          method: 'POST',
          body: {
            platform,
            orderDate: dateStr.trim() || todayIsoDate(),
            packingRecipeId: packingRecipeId || 'none',
            expectedSettlement: totalExpected,
            sellingPrice: totalExpected,
            notes: notes.trim(),
            items,
          },
        });
        showToast(`Dispatched ${totalDispatchUnits} pcs on ${platform}`, 'success');
      } else {
        const rows = returnRows
          .map((r) => ({
            productId: r.productId,
            variantId: r.variantId,
            qty: Math.max(0, Math.floor(Number(r.qty) || 0)),
            quantity: Math.max(0, Math.floor(Number(r.qty) || 0)),
            initialCondition: r.initialCondition,
          }))
          .filter((r) => r.qty > 0 && r.variantId);

        if (rows.length === 0) {
          showToast('Select at least 1 returned garment & quantity.', 'error');
          setSubmitting(false);
          return;
        }

        await apiRequest('/api/orders/daily-return', {
          method: 'POST',
          body: {
            platform,
            returnDate: dateStr.trim() || todayIsoDate(),
            returnType,
            penaltyFeePerUnit: Math.max(0, Number(penaltyFeePerUnit) || 0),
            notes: notes.trim(),
            items: rows,
          },
        });
        const totalRet = rows.reduce((s, r) => s + r.qty, 0);
        showToast(`Logged ${totalRet} ${returnType} pcs into Return QC`, 'success');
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
    <NativeSheetModal
      visible={visible}
      onClose={onClose}
      title={mode === 'dispatch' ? t.logDailyOrders : t.logReturnRto}
      subtitle={
        mode === 'dispatch'
          ? 'Exact Daily Dispatch · Platform, Packing Recipe & Size Matrix'
          : 'Log Bulk RTO or Customer Returns straight to QC Hold'
      }
    >
      {/* Platform Selector */}
      <Text style={[styles.label, { color: colors.muted }]}>Marketplace / Channel</Text>
      <View style={styles.chipWrap}>
        {PLATFORMS.map((p) => {
          const active = platform === p;
          return (
            <Pressable
              key={p}
              onPress={() => {
                setPlatform(p);
                const def = recipes.find((r) => r.platform === p && r.isDefaultForPlatform);
                if (def) setPackingRecipeId(def._id);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.primary : colors.cardAlt,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                {p}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Date */}
      <Text style={[styles.label, { color: colors.muted }]}>
        {mode === 'dispatch' ? 'Order Date (YYYY-MM-DD)' : 'Return Date (YYYY-MM-DD)'}
      </Text>
      <TextInput
        value={dateStr}
        onChangeText={setDateStr}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={colors.muted}
        style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
      />

      {mode === 'dispatch' ? (
        <>
          {/* Packing Selector: Recipes + pkg:<id> Single Polybag + None */}
          <Text style={[styles.label, { color: colors.muted }]}>
            Packing Kit / Single Polybag (Cost: {formatINR(packCostPerUnit)}/unit)
          </Text>
          <View style={styles.chipWrap}>
            <Pressable
              onPress={() => setPackingRecipeId('none')}
              style={[
                styles.chip,
                {
                  backgroundColor: packingRecipeId === 'none' ? colors.primary : colors.cardAlt,
                  borderColor: packingRecipeId === 'none' ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: packingRecipeId === 'none' ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '600' }}>
                No Packaging (₹0)
              </Text>
            </Pressable>
            {recipes.map((r) => {
              const active = packingRecipeId === r._id;
              return (
                <Pressable
                  key={r._id}
                  onPress={() => setPackingRecipeId(r._id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.cardAlt,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '600' }}>
                    {r.name} ({r.platform})
                  </Text>
                </Pressable>
              );
            })}
            {packagingItems
              .filter((item) => item.category.toLowerCase().includes('poly') || item.currentStock > 0)
              .slice(0, 6)
              .map((pkg) => {
                const key = `pkg:${pkg._id}`;
                const active = packingRecipeId === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setPackingRecipeId(key)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.cardAlt,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '600' }}>
                      1x {pkg.name} ({formatINR(pkg.costPerUnit)})
                    </Text>
                  </Pressable>
                );
              })}
          </View>

          {/* Repeatable Dispatch Blocks */}
          {dispatchBlocks.map((blk, idx) => {
            const prod = products.find((p) => p._id === blk.productId);
            const colorsAvail = Array.from(new Set((prod?.variants || []).map((v) => v.color)));
            const colorVariants = (prod?.variants || []).filter((v) => v.color === blk.color);
            const baseGarmentCost =
              (colorVariants[0]?.costPrice || prod?.variants[0]?.costPrice || 0) +
              (prod?.extraTagPackingCost || 0);
            const breakEven = Math.round(baseGarmentCost + packCostPerUnit);

            return (
              <View
                key={blk.key}
                style={[styles.blockCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <View style={styles.blockHeader}>
                  <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>
                    Design #{idx + 1}
                  </Text>
                  {dispatchBlocks.length > 1 && (
                    <Pressable
                      onPress={() =>
                        setDispatchBlocks((prev) => prev.filter((item) => item.key !== blk.key))
                      }
                      hitSlop={8}
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </Pressable>
                  )}
                </View>

                <View style={styles.chipWrap}>
                  {products.map((p) => {
                    const active = blk.productId === p._id;
                    return (
                      <Pressable
                        key={p._id}
                        onPress={() =>
                          setDispatchBlocks((prev) =>
                            prev.map((row) =>
                              row.key === blk.key
                                ? {
                                    ...row,
                                    productId: p._id,
                                    color: p.variants[0]?.color || '',
                                    sizeQtys: {},
                                  }
                                : row
                            )
                          )
                        }
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.primarySoft : colors.card,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                          {p.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {colorsAvail.length > 0 && (
                  <View style={styles.chipWrap}>
                    {colorsAvail.map((c) => {
                      const active = blk.color === c;
                      return (
                        <Pressable
                          key={c}
                          onPress={() =>
                            setDispatchBlocks((prev) =>
                              prev.map((row) =>
                                row.key === blk.key ? { ...row, color: c, sizeQtys: {} } : row
                              )
                            )
                          }
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.primary : colors.card,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '600' }}>
                            {c}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                <View style={styles.payoutRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '600' }}>
                      Est. Bank Payout / Unit (₹)
                    </Text>
                    <TextInput
                      keyboardType="numeric"
                      value={blk.payoutPerUnit}
                      onChangeText={(val) =>
                        setDispatchBlocks((prev) =>
                          prev.map((row) =>
                            row.key === blk.key ? { ...row, payoutPerUnit: val } : row
                          )
                        )
                      }
                      style={[
                        styles.smallInput,
                        { backgroundColor: colors.card, color: colors.text, borderColor: colors.border },
                      ]}
                    />
                  </View>
                  <View style={[styles.breakEvenBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={{ color: colors.muted, fontSize: 10 }}>Break-even</Text>
                    <Text style={{ color: colors.success, fontWeight: '800', fontSize: 13 }}>
                      {formatINR(breakEven)}
                    </Text>
                  </View>
                </View>

                <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '600' }}>
                  Size Quantities (shows stock left)
                </Text>
                <View style={styles.sizeGrid}>
                  {colorVariants.map((v) => (
                    <View
                      key={v._id}
                      style={[styles.sizeCell, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 11 }}>
                        {v.size} ({v.stock})
                      </Text>
                      <TextInput
                        keyboardType="numeric"
                        value={blk.sizeQtys[v._id] || ''}
                        placeholder="0"
                        placeholderTextColor={colors.muted}
                        onChangeText={(val) =>
                          setDispatchBlocks((prev) =>
                            prev.map((row) =>
                              row.key === blk.key
                                ? { ...row, sizeQtys: { ...row.sizeQtys, [v._id]: val } }
                                : row
                            )
                          )
                        }
                        style={[styles.sizeInput, { color: colors.text, borderColor: colors.border }]}
                      />
                    </View>
                  ))}
                </View>
              </View>
            );
          })}

          <Pressable
            onPress={addDispatchBlock}
            style={[styles.addMoreBtn, { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}
          >
            <Plus size={15} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
              Add Another Garment / Color Block
            </Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={[styles.label, { color: colors.muted }]}>Return Type</Text>
          <View style={styles.chipWrap}>
            {(['RTO', 'Customer Return'] as const).map((rt) => {
              const active = returnType === rt;
              return (
                <Pressable
                  key={rt}
                  onPress={() => setReturnType(rt)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.warning : colors.cardAlt,
                      borderColor: active ? colors.warning : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                    {rt === 'RTO' ? 'RTO (Courier Return)' : 'Customer Return'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {returnRows.map((row, idx) => {
            const prod = products.find((p) => p._id === row.productId);
            const variants = prod?.variants || [];
            return (
              <View
                key={row.key}
                style={[styles.blockCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <View style={styles.blockHeader}>
                  <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>
                    Return Item #{idx + 1}
                  </Text>
                  {returnRows.length > 1 && (
                    <Pressable
                      onPress={() =>
                        setReturnRows((prev) => prev.filter((item) => item.key !== row.key))
                      }
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </Pressable>
                  )}
                </View>

                <View style={styles.chipWrap}>
                  {products.map((p) => {
                    const active = row.productId === p._id;
                    return (
                      <Pressable
                        key={p._id}
                        onPress={() =>
                          setReturnRows((prev) =>
                            prev.map((r) =>
                              r.key === row.key
                                ? {
                                    ...r,
                                    productId: p._id,
                                    color: p.variants[0]?.color || '',
                                    variantId: p.variants[0]?._id || '',
                                  }
                                : r
                            )
                          )
                        }
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.primarySoft : colors.card,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                          {p.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.chipWrap}>
                  {variants.map((v) => {
                    const active = row.variantId === v._id;
                    return (
                      <Pressable
                        key={v._id}
                        onPress={() =>
                          setReturnRows((prev) =>
                            prev.map((r) =>
                              r.key === row.key ? { ...r, variantId: v._id, color: v.color } : r
                            )
                          )
                        }
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.primary : colors.card,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 11 }}>
                          {v.color} / {v.size}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.payoutRow}>
                  <View style={{ width: 90 }}>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>Qty</Text>
                    <TextInput
                      keyboardType="numeric"
                      value={row.qty}
                      onChangeText={(val) =>
                        setReturnRows((prev) =>
                          prev.map((r) => (r.key === row.key ? { ...r, qty: val } : r))
                        )
                      }
                      style={[
                        styles.smallInput,
                        { backgroundColor: colors.card, color: colors.text, borderColor: colors.border },
                      ]}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>Initial Condition</Text>
                    <View style={[styles.chipWrap, { marginTop: 4 }]}>
                      {INITIAL_CONDITIONS.map((cond) => {
                        const active = row.initialCondition === cond;
                        return (
                          <Pressable
                            key={cond}
                            onPress={() =>
                              setReturnRows((prev) =>
                                prev.map((r) =>
                                  r.key === row.key ? { ...r, initialCondition: cond } : r
                                )
                              )
                            }
                            style={[
                              styles.chip,
                              {
                                paddingHorizontal: 8,
                                paddingVertical: 5,
                                backgroundColor: active ? colors.warning : colors.card,
                                borderColor: active ? colors.warning : colors.border,
                              },
                            ]}
                          >
                            <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 10, fontWeight: '700' }}>
                              {cond}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              </View>
            );
          })}

          <Pressable
            onPress={addReturnRow}
            style={[styles.addMoreBtn, { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}
          >
            <Plus size={15} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
              Add Another Returned SKU
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setShowPenalty((s) => !s)}
            style={styles.collapseToggle}
          >
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
              Return Shipping / Penalty Fee Per Unit (Optional)
            </Text>
            {showPenalty ? (
              <ChevronUp size={16} color={colors.primary} />
            ) : (
              <ChevronDown size={16} color={colors.primary} />
            )}
          </Pressable>
          {showPenalty && (
            <TextInput
              keyboardType="numeric"
              value={penaltyFeePerUnit}
              onChangeText={setPenaltyFeePerUnit}
              placeholder="0"
              placeholderTextColor={colors.muted}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
          )}
        </>
      )}

      <Text style={[styles.label, { color: colors.muted }]}>Notes (Optional)</Text>
      <TextInput
        value={notes}
        onChangeText={setNotes}
        placeholder="Batch or courier remark"
        placeholderTextColor={colors.muted}
        style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
      />

      <Pressable
        onPress={handleSubmit}
        disabled={submitting}
        style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: submitting ? 0.6 : 1 }]}
      >
        <Text style={styles.primaryBtnText}>
          {submitting
            ? 'Saving...'
            : mode === 'dispatch'
            ? `Confirm Dispatch (${totalDispatchUnits} pcs)`
            : 'Log Return into QC Hold'}
        </Text>
      </Pressable>
    </NativeSheetModal>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  input: { height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 14 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  blockCard: { padding: 12, borderRadius: 14, borderWidth: 1, gap: 8 },
  blockHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  payoutRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  smallInput: { height: 40, borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, fontSize: 13, marginTop: 4 },
  breakEvenBox: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  sizeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sizeCell: {
    width: '31%',
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  sizeInput: {
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '700',
  },
  addMoreBtn: {
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  collapseToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
