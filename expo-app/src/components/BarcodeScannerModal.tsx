import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';

interface Props {
  visible: boolean;
  onClose: () => void;
  onCodeScanned: (code: string) => void;
}

export function BarcodeScannerModal({ visible, onClose, onCodeScanned }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [manualCode, setManualCode] = useState('');

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Scan Garment SKU / Return QR</Text>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>

        {!permission?.granted ? (
          <View style={styles.permissionBox}>
            <Text style={styles.permText}>
              Camera access is required to scan SKU barcodes and return slips.
            </Text>
            <Pressable onPress={requestPermission} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Allow Camera</Text>
            </Pressable>
          </View>
        ) : (
          <CameraView
            style={styles.camera}
            barcodeScannerSettings={{
              barcodeTypes: ['qr', 'code128', 'code39', 'ean13', 'ean8'],
            }}
            onBarcodeScanned={({ data }) => {
              if (data) {
                onCodeScanned(data);
                onClose();
              }
            }}
          />
        )}

        <View style={styles.manualRow}>
          <TextInput
            value={manualCode}
            onChangeText={setManualCode}
            placeholder="Or enter SKU manually"
            style={styles.input}
            autoCapitalize="characters"
          />
          <Pressable
            onPress={() => {
              if (manualCode.trim()) {
                onCodeScanned(manualCode.trim());
                onClose();
              }
            }}
            style={styles.lookupBtn}
          >
            <Text style={styles.primaryBtnText}>Lookup</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#090D16', padding: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  title: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  closeBtn: { padding: 8 },
  closeText: { color: '#818CF8', fontSize: 14, fontWeight: '600' },
  camera: { flex: 1, borderRadius: 20, overflow: 'hidden' },
  permissionBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 24,
  },
  permText: { color: '#CBD5E1', textAlign: 'center', fontSize: 14 },
  primaryBtn: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  manualRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  input: {
    flex: 1,
    backgroundColor: '#111827',
    color: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  lookupBtn: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
});
