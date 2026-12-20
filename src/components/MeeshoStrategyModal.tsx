import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import { Camera, Download, Image as ImageIcon, Layers, Sparkles } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { formatINR } from '../utils/format';
import { NativeSheetModal } from './NativeSheetModal';

export interface MeeshoCalcSnapshot {
  baseCost: number;
  packCost: number;
  extraTagCost: number;
  recommendedPrice: number;
  netProfit: number;
  netMarginPct: number;
  rtoPct: number;
  dtoPct: number;
  gstPct: number;
  reverseReturnFee: number;
  meeshoShipFee: number;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  calc: MeeshoCalcSnapshot;
  onApplySellingPrice?: (price: number) => void;
}

interface CatalogPreset {
  id: string;
  label: string;
  badge: string;
  fillPct: number; // 0.86 tight, 0.76 balanced, 0.68 catalog
  borderColor: string;
  bgTone: string;
  rotateDeg: number;
}

const CATALOG_PRESETS: CatalogPreset[] = [
  { id: 'tight-1', label: 'Tight 86% Pure White', badge: 'Lowest Ship', fillPct: 0.86, borderColor: '#FFFFFF', bgTone: '#FFFFFF', rotateDeg: 0 },
  { id: 'tight-2', label: 'Tight + Rose Frame', badge: 'Kurti/Ethnic', fillPct: 0.86, borderColor: '#F43F5E', bgTone: '#FFFFFF', rotateDeg: 0 },
  { id: 'tight-3', label: 'Tight + Gold Trim', badge: 'Festive', fillPct: 0.86, borderColor: '#D97706', bgTone: '#FFFFFF', rotateDeg: 0 },
  { id: 'tight-4', label: 'Tight + Slight Tilt', badge: 'CTR Boost', fillPct: 0.86, borderColor: '#4F46E5', bgTone: '#FFFFFF', rotateDeg: -2 },
  { id: 'bal-1', label: 'Balanced 76% Clean', badge: 'All-Rounder', fillPct: 0.76, borderColor: '#E2E8F0', bgTone: '#FFFFFF', rotateDeg: 0 },
  { id: 'bal-2', label: 'Balanced + Teal Edge', badge: 'Menswear', fillPct: 0.76, borderColor: '#0D9488', bgTone: '#FFFFFF', rotateDeg: 0 },
  { id: 'bal-3', label: 'Balanced + Indigo', badge: 'Denim/Top', fillPct: 0.76, borderColor: '#4338CA', bgTone: '#FFFFFF', rotateDeg: 0 },
  { id: 'bal-4', label: 'Balanced + Warm Slate', badge: 'Studio Look', fillPct: 0.76, borderColor: '#334155', bgTone: '#FFFFFF', rotateDeg: 2 },
  { id: 'cat-1', label: 'Catalog 68% Minimal', badge: 'High Margin', fillPct: 0.68, borderColor: '#CBD5E1', bgTone: '#FFFFFF', rotateDeg: 0 },
  { id: 'cat-2', label: 'Catalog + Emerald', badge: 'Fresh Drop', fillPct: 0.68, borderColor: '#059669', bgTone: '#FFFFFF', rotateDeg: 0 },
  { id: 'cat-3', label: 'Catalog + Plum', badge: 'Boutique', fillPct: 0.68, borderColor: '#7C3AED', bgTone: '#FFFFFF', rotateDeg: 0 },
  { id: 'cat-4', label: 'Catalog + Crisp Black', badge: 'Premium', fillPct: 0.68, borderColor: '#0F172A', bgTone: '#FFFFFF', rotateDeg: 0 },
];

export function MeeshoStrategyModal({
  visible,
  onClose,
  calc,
  onApplySellingPrice,
}: Props) {
  const { colors, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<'ladder' | 'image'>('ladder');
  const [testPriceInput, setTestPriceInput] = useState(
    String(Math.max(99, Math.round(calc.recommendedPrice || 399)))
  );

  // Image enhancer state
  const [sourceUri, setSourceUri] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<CatalogPreset>(CATALOG_PRESETS[0]);
  const [processedUri, setProcessedUri] = useState<string | null>(null);
  const [processedBytes, setProcessedBytes] = useState<number | null>(null);

  const evaluatePrice = (sellingPrice: number) => {
    const deliveredShare = Math.max(0.1, 1 - (calc.rtoPct + calc.dtoPct) / 100);
    const dtoLossEach = calc.meeshoShipFee + calc.reverseReturnFee + calc.packCost * 0.5;
    const avgReturnLoss =
      ((calc.rtoPct / 100) * calc.packCost + (calc.dtoPct / 100) * dtoLossEach) /
      deliveredShare;
    const gstOut = (sellingPrice * calc.gstPct) / (100 + calc.gstPct);
    const payout = sellingPrice - calc.meeshoShipFee * 1.18;
    const profit =
      payout - (calc.baseCost + calc.extraTagCost + calc.packCost + gstOut + avgReturnLoss);
    const marginPct = sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;
    return {
      sellingPrice: Math.round(sellingPrice),
      payout: Math.round(payout),
      profit: Math.round(profit),
      marginPct: Number(marginPct.toFixed(1)),
    };
  };

  const reverseCheck = useMemo(() => {
    const sp = Math.max(0, Number(testPriceInput) || 0);
    return evaluatePrice(sp);
  }, [testPriceInput, calc]);

  const tiers = useMemo(() => {
    const base = Math.max(149, Math.round(calc.recommendedPrice || 399));
    return [
      {
        title: 'WDRP Rank Booster',
        note: 'Wrong/Defective Return Program discount pricing (-₹18)',
        ...evaluatePrice(Math.max(99, base - 18)),
      },
      {
        title: 'Main Catalog Sweet Spot',
        note: 'Target balanced margin & Meesho search visibility',
        ...evaluatePrice(base),
      },
      {
        title: 'Pack of 2 Combo',
        note: 'Single courier weight advantage on 2 pcs',
        sellingPrice: Math.round(base * 1.85),
        payout: Math.round(base * 1.85 - calc.meeshoShipFee * 1.25 * 1.18),
        profit: Math.round(
          base * 1.85 -
            calc.meeshoShipFee * 1.25 * 1.18 -
            (calc.baseCost * 2 + calc.extraTagCost * 2 + calc.packCost)
        ),
        marginPct: Number(
          (((base * 1.85 - calc.meeshoShipFee * 1.25 * 1.18 - (calc.baseCost * 2 + calc.extraTagCost * 2 + calc.packCost)) /
            Math.max(1, base * 1.85)) *
            100).toFixed(1)
        ),
      },
      {
        title: 'Ad-Boosted (+₹20)',
        note: 'Absorbs ₹20/order Meesho CPC ad spend safely',
        ...evaluatePrice(base + 20),
      },
    ];
  }, [calc]);

  const processVariant = async (uri: string, preset: CatalogPreset) => {
    setGenerating(true);
    try {
      const targetDim = Math.round(1000 * preset.fillPct);
      const actions: ImageManipulator.Action[] = [
        { resize: { width: targetDim, height: targetDim } },
      ];
      if (preset.rotateDeg !== 0) {
        actions.push({ rotate: preset.rotateDeg });
      }
      // Compress under 100KB JPEG
      let compress = 0.82;
      let result = await ImageManipulator.manipulateAsync(uri, actions, {
        compress,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      });
      let approxBytes = Math.round(((result.base64?.length || 0) * 3) / 4);
      if (approxBytes > 98 * 1024) {
        compress = 0.65;
        result = await ImageManipulator.manipulateAsync(uri, actions, {
          compress,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        });
        approxBytes = Math.round(((result.base64?.length || 0) * 3) / 4);
      }
      setProcessedUri(result.uri);
      setProcessedBytes(approxBytes);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const pickImage = async (fromCamera: boolean) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          showToast('Camera permission is required to shoot a product photo.', 'error');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          showToast('Photo library access is required to choose a garment image.', 'error');
          return;
        }
      }

      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.9,
          })
        : await ImagePicker.launchImageLibraryAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.9,
          });

      if (res.canceled || !res.assets[0]?.uri) return;
      const uri = res.assets[0].uri;
      setSourceUri(uri);
      await processVariant(uri, selectedPreset);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSaveShareVariant = async () => {
    const uri = processedUri || sourceUri;
    if (!uri) {
      showToast('Pick a garment photo first.', 'info');
      return;
    }
    try {
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/jpeg',
          dialogTitle: `Save ${selectedPreset.label} (Meesho White Square)`,
        });
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <NativeSheetModal
      visible={visible}
      onClose={onClose}
      title="Meesho Growth & Catalog Studio"
      subtitle="Reverse Pricing Ladder + 12 Pure White Square Catalog Variants (<100KB)"
    >
      {/* Inner Segmented Tabs */}
      <View style={[styles.tabs, { backgroundColor: colors.cardAlt }]}>
        <Pressable
          onPress={() => setActiveTab('ladder')}
          style={[styles.tabBtn, activeTab === 'ladder' && { backgroundColor: colors.card }]}
        >
          <Layers size={14} color={activeTab === 'ladder' ? colors.primary : colors.muted} />
          <Text
            style={{
              color: activeTab === 'ladder' ? colors.text : colors.muted,
              fontWeight: '700',
              fontSize: 12,
            }}
          >
            Pricing Ladder
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('image')}
          style={[styles.tabBtn, activeTab === 'image' && { backgroundColor: colors.card }]}
        >
          <Sparkles size={14} color={activeTab === 'image' ? colors.primary : colors.muted} />
          <Text
            style={{
              color: activeTab === 'image' ? colors.text : colors.muted,
              fontWeight: '700',
              fontSize: 12,
            }}
          >
            12-Style Catalog Studio
          </Text>
        </Pressable>
      </View>

      {activeTab === 'ladder' ? (
        <View style={{ gap: 12 }}>
          <View style={[styles.box, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
              Reverse Profit Check (Enter Meesho Price)
            </Text>
            <View style={styles.reverseRow}>
              <TextInput
                value={testPriceInput}
                onChangeText={setTestPriceInput}
                keyboardType="numeric"
                placeholder="399"
                placeholderTextColor={colors.muted}
                style={[
                  styles.priceInput,
                  { backgroundColor: colors.card, color: colors.text, borderColor: colors.border },
                ]}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  Est. Bank Payout: {formatINR(reverseCheck.payout)}
                </Text>
                <Text
                  style={{
                    color: reverseCheck.profit >= 0 ? colors.success : colors.danger,
                    fontSize: 16,
                    fontWeight: '800',
                  }}
                >
                  Net: {formatINR(reverseCheck.profit)} ({reverseCheck.marginPct}%)
                </Text>
              </View>
            </View>
          </View>

          <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 }}>
            4 MEESHO PRICING TIERS (TAP TO APPLY)
          </Text>

          {tiers.map((tier) => (
            <Pressable
              key={tier.title}
              onPress={() => {
                onApplySellingPrice?.(tier.sellingPrice);
                showToast(`Applied ${formatINR(tier.sellingPrice)} (${tier.title})`, 'success');
              }}
              style={[styles.tierCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                  {tier.title}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{tier.note}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 15 }}>
                  {formatINR(tier.sellingPrice)}
                </Text>
                <Text
                  style={{
                    color: tier.profit >= 0 ? colors.success : colors.danger,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  +{formatINR(tier.profit)} ({tier.marginPct}%)
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <View style={styles.btnRow}>
            <Pressable
              onPress={() => pickImage(false)}
              style={[styles.pickBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
            >
              <ImageIcon size={16} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
                Gallery Photo
              </Text>
            </Pressable>
            <Pressable
              onPress={() => pickImage(true)}
              style={[styles.pickBtn, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
            >
              <Camera size={16} color={colors.text} />
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                Shoot Photo
              </Text>
            </Pressable>
          </View>

          {/* White 1:1 Square Preview */}
          <View style={[styles.squarePreviewWrap, { borderColor: colors.border }]}>
            <View
              style={[
                styles.squareCanvas,
                {
                  backgroundColor: selectedPreset.bgTone,
                  borderColor: selectedPreset.borderColor,
                  borderWidth: selectedPreset.borderColor === '#FFFFFF' ? 0 : 6,
                },
              ]}
            >
              {generating ? (
                <ActivityIndicator color={colors.primary} />
              ) : processedUri || sourceUri ? (
                <Image
                  source={{ uri: processedUri || sourceUri || undefined }}
                  style={{
                    width: `${Math.round(selectedPreset.fillPct * 100)}%`,
                    height: `${Math.round(selectedPreset.fillPct * 100)}%`,
                    resizeMode: 'contain',
                    transform: [{ rotate: `${selectedPreset.rotateDeg}deg` }],
                  }}
                />
              ) : (
                <Text style={{ color: '#64748B', fontSize: 12, textAlign: 'center', padding: 16 }}>
                  Pick 1 garment image to auto-generate 12 Meesho Pure-White (#FFFFFF) 1000×1000 JPEG catalog styles (&lt;100KB).
                </Text>
              )}
            </View>
            {processedBytes !== null && (
              <Text style={{ color: colors.success, fontSize: 11, fontWeight: '700', marginTop: 6 }}>
                Ready: 1000×1000 Pure White JPEG · {(processedBytes / 1024).toFixed(1)} KB ({selectedPreset.label})
              </Text>
            )}
          </View>

          {/* 12 Presets Strip */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {CATALOG_PRESETS.map((preset) => {
              const active = selectedPreset.id === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => {
                    setSelectedPreset(preset);
                    if (sourceUri) void processVariant(sourceUri, preset);
                  }}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.cardAlt,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <View style={[styles.swatch, { backgroundColor: preset.borderColor, borderColor: '#CBD5E1' }]} />
                  <View>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 11 }}>
                      {preset.label}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 10 }}>{preset.badge}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            onPress={handleSaveShareVariant}
            disabled={!sourceUri}
            style={[
              styles.saveBtn,
              { backgroundColor: colors.primary, opacity: sourceUri ? 1 : 0.45 },
            ]}
          >
            <Download size={16} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
              Save / Share 1000×1000 White Catalog Photo
            </Text>
          </Pressable>
        </View>
      )}
    </NativeSheetModal>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 12, gap: 4 },
  tabBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  box: { padding: 12, borderRadius: 14, borderWidth: 1, gap: 10 },
  reverseRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  priceInput: {
    width: 100,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
    fontWeight: '700',
  },
  tierCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  btnRow: { flexDirection: 'row', gap: 10 },
  pickBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  squarePreviewWrap: {
    alignItems: 'center',
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  squareCanvas: {
    width: 220,
    height: 220,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  swatch: { width: 16, height: 16, borderRadius: 5, borderWidth: 1 },
  saveBtn: {
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
