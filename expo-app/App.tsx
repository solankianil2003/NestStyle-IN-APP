import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { GestureHandlerRootView, Swipeable } from 'react-native-gesture-handler';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  Boxes,
  CreditCard,
  Home,
  Menu,
  Plus,
  QrCode,
  RotateCcw,
  ShoppingBag,
} from 'lucide-react-native';
import { apiRequest, getToken, setToken, setWorkspaceId } from './src/api/client';
import { BarcodeScannerModal } from './src/components/BarcodeScannerModal';

const Tab = createBottomTabNavigator();

type LangCode = 'en' | 'hinglish' | 'hi' | 'ta' | 'kn';
const LABELS: Record<LangCode, { home: string; stock: string; orders: string; returns: string; bank: string; more: string }> = {
  en: { home: 'Home', stock: 'Stock', orders: 'Orders', returns: 'Returns', bank: 'Bank', more: 'More' },
  hinglish: { home: 'Home', stock: 'Stock', orders: 'Orders', returns: 'Returns', bank: 'Bank', more: 'More' },
  hi: { home: 'होम', stock: 'स्टॉक', orders: 'ऑर्डर', returns: 'रिटर्न', bank: 'बैंक', more: 'अन्य' },
  ta: { home: 'முகப்பு', stock: 'சரக்கு', orders: 'ஆர்டர்', returns: 'ரிட்டர்ன்', bank: 'வங்கி', more: 'மேலும்' },
  kn: { home: 'ಮುಖಪುಟ', stock: 'ಸ್ಟಾಕ್', orders: 'ಆರ್ಡರ್', returns: 'ರಿಟರ್ನ್', bank: 'ಬ್ಯಾಂಕ್', more: 'ಇನ್ನಷ್ಟು' },
};

export default function App() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [token, setAuthToken] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [canEditWorkspace, setCanEditWorkspace] = useState(true);
  const [lang, setLang] = useState<LangCode>('en');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [overview, setOverview] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [holds, setHolds] = useState<any[]>([]);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    setRefreshing(true);
    try {
      const [me, ov, pr, or, rh, st] = await Promise.all([
        apiRequest<any>('/api/auth/me'),
        apiRequest<any>('/api/dashboard/overview?period=30d'),
        apiRequest<any>('/api/products'),
        apiRequest<any>('/api/orders'),
        apiRequest<any>('/api/return-holds'),
        apiRequest<any>('/api/settlements'),
      ]);
      setCanEditWorkspace(me.canEditWorkspace ?? true);
      setOverview(ov);
      setProducts(pr.products || []);
      setOrders(or.orders || []);
      setHolds(rh.items || []);
      setSettlements(st.settlements || []);
    } catch (e: any) {
      Alert.alert('NestStyle', e.message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    getToken().then((t) => {
      setAuthToken(t);
      setBooting(false);
      if (t) loadWorkspaceData();
    });
  }, [loadWorkspaceData]);

  const handleLogin = async () => {
    try {
      const res = await apiRequest<any>('/api/auth/login', {
        method: 'POST',
        skipAuth: true,
        body: { email: email.trim(), password },
      });
      await setToken(res.token);
      setAuthToken(res.token);
      setCanEditWorkspace(res.canEditWorkspace ?? true);
      await loadWorkspaceData();
    } catch (e: any) {
      Alert.alert('Sign In Failed', e.message);
    }
  };

  const handleDemo = async () => {
    try {
      const res = await apiRequest<any>('/api/auth/demo', {
        method: 'POST',
        skipAuth: true,
      });
      await setToken(res.token);
      setAuthToken(res.token);
      setCanEditWorkspace(res.canEditWorkspace ?? true);
      await loadWorkspaceData();
    } catch (e: any) {
      Alert.alert('Demo Error', e.message);
    }
  };

  const printSlip = async (order: any) => {
    const html = `<html><body style="font-family:sans-serif;padding:24px;">
      <h2>NestStyle Dispatch Slip</h2>
      <p><b>Order:</b> #${order.orderNumber} (${order.platform})</p>
      <p><b>Status:</b> ${order.status}</p>
      <p><b>Selling:</b> ₹${order.financials?.sellingPrice || 0}</p>
    </body></html>`;
    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri);
    }
  };

  const bg = isDark ? '#090D16' : '#F7F8FA';
  const card = isDark ? '#111827' : '#FFFFFF';
  const text = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const border = isDark ? '#1F2937' : '#E2E8F0';
  const t = LABELS[lang];

  if (booting) {
    return (
      <View style={[styles.center, { backgroundColor: bg }]}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  if (!token) {
    return (
      <View style={[styles.authContainer, { backgroundColor: bg }]}>
        <Text style={[styles.brand, { color: text }]}>NestStyle</Text>
        <Text style={{ color: muted, marginBottom: 24 }}>
          Garment Seller Manager · Meesho / Flipkart / Amazon
        </Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          placeholderTextColor={muted}
          autoCapitalize="none"
          style={[styles.input, { backgroundColor: card, color: text, borderColor: border }]}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor={muted}
          secureTextEntry
          style={[styles.input, { backgroundColor: card, color: text, borderColor: border }]}
        />
        <Pressable onPress={handleLogin} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Sign In</Text>
        </Pressable>
        <Pressable onPress={handleDemo} style={[styles.secondaryBtn, { borderColor: border }]}>
          <Text style={{ color: text, fontWeight: '600' }}>One-Tap Demo Preview</Text>
        </Pressable>
      </View>
    );
  }

  const HomeTab = () => (
    <ScrollView
      style={{ flex: 1, backgroundColor: bg }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadWorkspaceData} />}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={[styles.heading, { color: text }]}>Dashboard</Text>
        <Pressable onPress={() => setScannerOpen(true)} style={styles.scanChip}>
          <QrCode size={16} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600' }}>Scan SKU</Text>
        </Pressable>
      </View>
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <Text style={{ color: muted, fontSize: 12 }}>True Net Profit (30d)</Text>
        <Text style={{ color: text, fontSize: 22, fontWeight: '700', marginTop: 4 }}>
          ₹{overview?.metrics?.trueNetProfit ?? 0}
        </Text>
      </View>
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <Text style={{ color: muted, fontSize: 12 }}>Bank Received / Pending</Text>
        <Text style={{ color: text, fontSize: 18, fontWeight: '700', marginTop: 4 }}>
          ₹{overview?.metrics?.totalBankReceived ?? 0} / ₹{overview?.metrics?.pendingReceivable ?? 0}
        </Text>
      </View>
    </ScrollView>
  );

  const StockTab = () => (
    <ScrollView style={{ flex: 1, backgroundColor: bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={[styles.heading, { color: text }]}>Garments ({products.length})</Text>
      {products.map((p) => (
        <View key={p._id} style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={{ color: text, fontWeight: '700', fontSize: 15 }}>{p.title}</Text>
          <Text style={{ color: muted, fontSize: 12, marginTop: 4 }}>
            Stock: {p.totalStock} pcs · Value ₹{p.totalStockValue}
          </Text>
        </View>
      ))}
    </ScrollView>
  );

  const OrdersTab = () => (
    <ScrollView style={{ flex: 1, backgroundColor: bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={[styles.heading, { color: text }]}>Orders ({orders.length})</Text>
      {orders.map((o) => (
        <Swipeable
          key={o._id}
          enabled={canEditWorkspace}
          renderLeftActions={() => (
            <View style={styles.swipeGood}>
              <Text style={styles.primaryBtnText}>Delivered</Text>
            </View>
          )}
          onSwipeableOpen={async () => {
            try {
              await apiRequest(`/api/orders/${o._id}/status`, {
                method: 'PATCH',
                body: { status: 'Delivered' },
              });
              loadWorkspaceData();
            } catch (e: any) {
              Alert.alert('Order Update', e.message);
            }
          }}
        >
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={{ color: text, fontWeight: '700' }}>#{o.orderNumber}</Text>
            <Text style={{ color: muted, fontSize: 12 }}>
              {o.platform} · {o.status} · Net ₹{o.financials?.netProfit ?? 0}
            </Text>
            <Pressable onPress={() => printSlip(o)} style={{ marginTop: 8 }}>
              <Text style={{ color: '#4F46E5', fontSize: 12, fontWeight: '600' }}>
                Print / Share Slip
              </Text>
            </Pressable>
          </View>
        </Swipeable>
      ))}
    </ScrollView>
  );

  const ReturnsTab = () => (
    <ScrollView style={{ flex: 1, backgroundColor: bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={[styles.heading, { color: text }]}>Return QC ({holds.length})</Text>
      {holds.map((h) => (
        <View key={h._id} style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={{ color: text, fontWeight: '700' }}>{h.productTitle}</Text>
          <Text style={{ color: muted, fontSize: 12 }}>
            #{h.orderNumber} · {h.status} · {h.remainingQty} pcs
          </Text>
        </View>
      ))}
    </ScrollView>
  );

  const BankTab = () => (
    <ScrollView style={{ flex: 1, backgroundColor: bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={[styles.heading, { color: text }]}>Bank Payouts ({settlements.length})</Text>
      {settlements.map((s) => (
        <View key={s._id} style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={{ color: text, fontWeight: '700' }}>{s.settlementRef}</Text>
          <Text style={{ color: muted, fontSize: 12 }}>
            {s.platform} · Credited ₹{s.totalAmount}
          </Text>
        </View>
      ))}
    </ScrollView>
  );

  const MoreTab = () => (
    <ScrollView style={{ flex: 1, backgroundColor: bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={[styles.heading, { color: text }]}>Settings & Language</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['en', 'hinglish', 'hi', 'ta', 'kn'] as LangCode[]).map((code) => (
          <Pressable
            key={code}
            onPress={() => setLang(code)}
            style={[
              styles.langBtn,
              {
                backgroundColor: lang === code ? '#4F46E5' : card,
                borderColor: border,
              },
            ]}
          >
            <Text style={{ color: lang === code ? '#FFFFFF' : text, fontWeight: '600' }}>
              {code.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={async () => {
          await setToken(null);
          await setWorkspaceId(null);
          setAuthToken(null);
        }}
        style={[styles.secondaryBtn, { borderColor: '#EF4444' }]}
      >
        <Text style={{ color: '#EF4444', fontWeight: '700' }}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: card },
            headerTintColor: text,
            tabBarStyle: { backgroundColor: card, borderTopColor: border },
            tabBarActiveTintColor: '#4F46E5',
            tabBarInactiveTintColor: muted,
          }}
        >
          <Tab.Screen
            name={t.home}
            component={HomeTab}
            options={{ tabBarIcon: ({ color, size }) => <Home color={color} size={size} /> }}
          />
          <Tab.Screen
            name={t.stock}
            component={StockTab}
            options={{ tabBarIcon: ({ color, size }) => <Boxes color={color} size={size} /> }}
          />
          <Tab.Screen
            name={t.orders}
            component={OrdersTab}
            options={{ tabBarIcon: ({ color, size }) => <ShoppingBag color={color} size={size} /> }}
          />
          <Tab.Screen
            name={t.returns}
            component={ReturnsTab}
            options={{ tabBarIcon: ({ color, size }) => <RotateCcw color={color} size={size} /> }}
          />
          <Tab.Screen
            name={t.bank}
            component={BankTab}
            options={{ tabBarIcon: ({ color, size }) => <CreditCard color={color} size={size} /> }}
          />
          <Tab.Screen
            name={t.more}
            component={MoreTab}
            options={{ tabBarIcon: ({ color, size }) => <Menu color={color} size={size} /> }}
          />
        </Tab.Navigator>
      </NavigationContainer>

      <BarcodeScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onCodeScanned={(code) => Alert.alert('Scanned SKU', `Lookup code: ${code}`)}
      />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  authContainer: { flex: 1, justifyContent: 'center', padding: 24 },
  brand: { fontSize: 32, fontWeight: '800', marginBottom: 4 },
  heading: { fontSize: 20, fontWeight: '700' },
  card: { padding: 16, borderRadius: 16, borderWidth: 1 },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },
  scanChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  swipeGood: {
    backgroundColor: '#059669',
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 16,
  },
  langBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
});
