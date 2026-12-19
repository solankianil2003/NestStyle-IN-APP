import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { useApp } from '../context/AppContext';
import type { PackingRecipe, Product } from '../types/api';
import { formatINR } from '../utils/format';
import { NativeSheetModal } from './NativeSheetModal';

interface Props {
  visible: boolean;
  mode: 'dispatch' | 'return';
  onClose: () => void;
  onSuccess: () => void;
}

const PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline'] as const;

export function DailyDispatchModal({ visible, mode, onClose, onSuccess }: Props) {
  const { colors, showToast, t } = useApp();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [products, setProducts] = useState<Product[]>([]);
  const [recipes, setRecipes] = useState<PackingRecipe[]>([]);

  const [platform, setPlatform] = useState<string>('Meesho');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [packingRecipeId, setPackingRecipeId] = useState<string>('');
  const [returnType, setReturnType] = useState<'Customer Return' | 'RTO'>('Customer Return');
  const [variantCounts, setVariantCounts] = useState<Record<string, number>>({});
  const [sellingPricePerUnit, setSellingPricePerUnit] = useState('499');
  const [expectedPerUnit, setExpectedPerUnit] = useState('410');
  const [returnPenaltyFee, setReturnPenaltyFee] = useState('0');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) return;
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
  }, [visible]);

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
        const exp = Number(expectedPerUnit) || 0;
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
    <NativeSheetModal
      visible={visible}
      onClose={onClose}
      title={mode === 'dispatch' ? t.quickDispatch : t.quickReturn}
      subtitle={`Step ${step} of 3`}
    >
      {/* Step indicators */}
      <View style={styles.stepRow}>
        {[1, 2, 3].map((s) => (
          <View
            key={s}
            style={[
              styles.stepBar,
              { backgroundColor: step >= s ? colors.primary : colors.border },
            ]}
          />
        ))}
      </View>

      {step === 1 && (
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.muted }]}>Platform</Text>
          <View style={styles.chipWrap}>
            {PLATFORMS.map((p) => {
              const active = platform === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setPlatform(p)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.cardAlt,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '600' }}>
                    {p}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {mode === 'return' && (
            <>
              <Text style={[styles.label, { color: colors.muted, marginTop: 6 }]}>Return Type</Text>
              <View style={styles.chipWrap}>
                {(['Customer Return', 'RTO'] as const).map((rt) => {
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
                      <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '600' }}>
                        {rt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <Text style={[styles.label, { color: colors.muted, marginTop: 6 }]}>Select Garment</Text>
          <View style={styles.listGap}>
            {products.map((prod) => {
              const active = selectedProductId === prod._id;
              return (
                <Pressable
                  key={prod._id}
                  onPress={() => {
                    setSelectedProductId(prod._id);
                    setVariantCounts({});
                  }}
                  style={[
                    styles.selectRow,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.cardAlt,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                    {prod.title}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 11 }}>
                    {prod.totalStock} pcs · {prod.variants.length} variants
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {mode === 'dispatch' && recipes.length > 0 && (
            <>
              <Text style={[styles.label, { color: colors.muted, marginTop: 6 }]}>
                Packing Kit (Optional)
              </Text>
              <View style={styles.chipWrap}>
                <Pressable
                  onPress={() => setPackingRecipeId('')}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: !packingRecipeId ? colors.primary : colors.cardAlt,
                      borderColor: !packingRecipeId ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: !packingRecipeId ? '#FFFFFF' : colors.text, fontSize: 12 }}>
                    Auto / None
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
                      <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 12 }}>
                        {r.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <Pressable
            onPress={() => setStep(2)}
            disabled={!selectedProduct}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.primaryBtnText}>Next: Select Quantities</Text>
          </Pressable>
        </View>
      )}

      {step === 2 && selectedProduct && (
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.muted }]}>
            {selectedProduct.title} · Selected {totalQty} pcs
          </Text>
          {selectedProduct.variants.map((v) => {
            const count = variantCounts[v._id] || 0;
            return (
              <View
                key={v._id}
                style={[styles.variantRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                    {v.color} / {v.size}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 11 }}>
                    {v.sku} · Stock: {v.stock} pcs
                  </Text>
                </View>
                <View style={styles.stepper}>
                  <Pressable
                    onPress={() =>
                      setVariantCounts((prev) => ({
                        ...prev,
                        [v._id]: Math.max(0, (prev[v._id] || 0) - 1),
                      }))
                    }
                    style={[styles.stepBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
                  >
                    <Minus size={14} color={colors.text} />
                  </Pressable>
                  <Text style={[styles.stepCount, { color: colors.text }]}>{count}</Text>
                  <Pressable
                    onPress={() =>
                      setVariantCounts((prev) => ({
                        ...prev,
                        [v._id]: (prev[v._id] || 0) + 1,
                      }))
                    }
                    style={[styles.stepBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
                  >
                    <Plus size={14} color={colors.text} />
                  </Pressable>
                </View>
              </View>
            );
          })}

          <View style={styles.btnPair}>
            <Pressable
              onPress={() => setStep(1)}
              style={[styles.secondaryBtn, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.text, fontWeight: '600' }}>Back</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (totalQty <= 0) {
                  showToast('Select at least 1 unit.', 'error');
                  return;
                }
                setStep(3);
              }}
              style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}
            >
              <Text style={styles.primaryBtnText}>Next: Confirm</Text>
            </Pressable>
          </View>
        </View>
      )}

      {step === 3 && (
        <View style={styles.section}>
          {mode === 'dispatch' ? (
            <View style={styles.rowTwo}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.muted }]}>Selling / Pc (₹)</Text>
                <TextInput
                  keyboardType="numeric"
                  value={sellingPricePerUnit}
                  onChangeText={setSellingPricePerUnit}
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.muted }]}>Est. Payout / Pc (₹)</Text>
                <TextInput
                  keyboardType="numeric"
                  value={expectedPerUnit}
                  onChangeText={setExpectedPerUnit}
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
                />
              </View>
            </View>
          ) : (
            <View>
              <Text style={[styles.label, { color: colors.muted }]}>Return Penalty / Shipping Fee (₹)</Text>
              <TextInput
                keyboardType="numeric"
                value={returnPenaltyFee}
                onChangeText={setReturnPenaltyFee}
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
              />
            </View>
          )}

          <Text style={[styles.label, { color: colors.muted }]}>Note (Optional)</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Batch or courier remark"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />

          <View style={[styles.summaryBox, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
              {mode === 'dispatch' ? 'Dispatch Summary' : 'Return QC Summary'}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>
              {platform} · {selectedProduct?.title} · {totalQty} pcs
              {mode === 'dispatch'
                ? ` · Est. Bank ${formatINR((Number(expectedPerUnit) || 0) * totalQty)}`
                : ''}
            </Text>
          </View>

          <View style={styles.btnPair}>
            <Pressable
              onPress={() => setStep(2)}
              style={[styles.secondaryBtn, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.text, fontWeight: '600' }}>Back</Text>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary, opacity: submitting ? 0.6 : 1 }]}
            >
              <Text style={styles.primaryBtnText}>
                {submitting ? 'Saving...' : mode === 'dispatch' ? 'Confirm Dispatch' : 'Log Return'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </NativeSheetModal>
  );
}

const styles = StyleSheet.create({
  stepRow: { flexDirection: 'row', gap: 6 },
  stepBar: { flex: 1, height: 4, borderRadius: 99 },
  section: { gap: 10 },
  label: { fontSize: 12, fontWeight: '600' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  listGap: { gap: 8 },
  selectRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCount: { minWidth: 24, textAlign: 'center', fontWeight: '700', fontSize: 14 },
  rowTwo: { flexDirection: 'row', gap: 10 },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  summaryBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  btnPair: { flexDirection: 'row', gap: 10, marginTop: 6 },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
});
