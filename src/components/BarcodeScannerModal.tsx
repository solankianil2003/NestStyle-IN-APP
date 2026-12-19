import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { QrCode, Search, X } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { useApp } from '../context/AppContext';
import type { Product, ReturnHold } from '../types/api';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onSelectReturnHold: (hold: ReturnHold) => void;
}

export function BarcodeScannerModal({
  visible,
  onClose,
  onSelectProduct,
  onSelectReturnHold,
}: Props) {
  const { colors, showToast } = useApp();
  const [permission, requestPermission] = useCameraPermissions();
  const [manualCode, setManualCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [holds, setHolds] = useState<ReturnHold[]>([]);
  const [scanned, setScanned] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setScanned(false);
    setManualCode('');
    setLoading(true);
    Promise.all([
      apiRequest<{ products: Product[] }>('/api/products').catch(() => ({ products: [] })),
      apiRequest<{ items: ReturnHold[] }>('/api/return-holds').catch(() => ({ items: [] })),
    ])
      .then(([pRes, hRes]) => {
        setProducts(pRes.products || []);
        setHolds(hRes.items || []);
      })
      .finally(() => setLoading(false));
  }, [visible]);

  const handleLookup = (rawCode: string) => {
    const query = rawCode.trim().toLowerCase();
    if (!query) return;

    const matchedProduct = products.find(
      (p) =>
        p.title.toLowerCase().includes(query) ||
        p.variants.some((v) => v.sku.toLowerCase() === query || v.sku.toLowerCase().includes(query))
    );
    if (matchedProduct) {
      onSelectProduct(matchedProduct);
      onClose();
      return;
    }

    const matchedHold = holds.find(
      (h) =>
        h.sku.toLowerCase().includes(query) ||
        h.orderNumber.toLowerCase().includes(query)
    );
    if (matchedHold) {
      onSelectReturnHold(matchedHold);
      onClose();
      return;
    }

    showToast(`No garment SKU or return hold matched "${rawCode}"`, 'info');
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: '#090D16' }]}>
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <QrCode size={20} color="#818CF8" />
            <Text style={styles.title}>Scan Garment SKU / Return QR</Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <X size={20} color="#94A3B8" />
          </Pressable>
        </View>

        {!permission?.granted ? (
          <View style={styles.permissionBox}>
            <Text style={styles.permText}>
              Camera access lets you scan garment SKU barcodes and return slips instantly.
            </Text>
            <Pressable onPress={requestPermission} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Allow Camera Access</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              style={styles.camera}
              barcodeScannerSettings={{
                barcodeTypes: ['qr', 'code128', 'code39', 'ean13', 'ean8', 'upc_a'],
              }}
              onBarcodeScanned={({ data }) => {
                if (data && !scanned) {
                  setScanned(true);
                  setManualCode(data);
                  handleLookup(data);
                }
              }}
            />
            {scanned ? (
              <Pressable onPress={() => setScanned(false)} style={styles.rescanChip}>
                <Text style={styles.primaryBtnText}>Tap to Scan Again</Text>
              </Pressable>
            ) : null}
          </View>
        )}

        <View style={styles.manualRow}>
          <TextInput
            value={manualCode}
            onChangeText={setManualCode}
            placeholder="Enter SKU or Order # manually"
            placeholderTextColor="#64748B"
            style={styles.input}
            autoCapitalize="characters"
            returnKeyType="search"
            onSubmitEditing={() => handleLookup(manualCode)}
          />
          <Pressable onPress={() => handleLookup(manualCode)} style={styles.lookupBtn}>
            <Search size={18} color="#FFFFFF" />
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color="#818CF8" style={{ marginTop: 10 }} />
        ) : (
          <ScrollView style={styles.quickList} horizontal showsHorizontalScrollIndicator={false}>
            {products.slice(0, 8).map((p) => {
              const sku = p.variants[0]?.sku || p.title;
              return (
                <Pressable
                  key={p._id}
                  onPress={() => handleLookup(sku)}
                  style={[styles.quickChip, { borderColor: colors.border }]}
                >
                  <Text style={styles.quickChipSku}>{sku}</Text>
                  <Text style={styles.quickChipTitle} numberOfLines={1}>
                    {p.title}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, paddingTop: 48 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
  },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraWrap: {
    flex: 1,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  camera: { flex: 1 },
  rescanChip: {
    position: 'absolute',
    bottom: 16,
    alignSelf: 'center',
    backgroundColor: '#4F46E5',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  permissionBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: '#111827',
    borderRadius: 20,
  },
  permText: { color: '#CBD5E1', textAlign: 'center', fontSize: 14, lineHeight: 20 },
  primaryBtn: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  manualRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  input: {
    flex: 1,
    backgroundColor: '#111827',
    color: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  lookupBtn: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickList: {
    maxHeight: 68,
    marginTop: 12,
  },
  quickChip: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    maxWidth: 160,
    justifyContent: 'center',
  },
  quickChipSku: { color: '#818CF8', fontSize: 12, fontWeight: '700' },
  quickChipTitle: { color: '#CBD5E1', fontSize: 11, marginTop: 2 },
});
