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
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FileText,
  FileUp,
  Landmark,
  Plus,
  Printer,
  Receipt,
  Trash2,
  Users,
} from 'lucide-react-native';
import { apiRequest, downloadAndShareFile } from '../api/client';
import { NativeSheetModal } from '../components/NativeSheetModal';
import { useApp } from '../context/AppContext';
import type {
  Expense,
  GstSummary,
  Order,
  SettlementsResponse,
  SupplierSummary,
} from '../types/api';
import { currentMonthKey, formatINR, formatMonthLabel, formatShortDate, todayIsoDate } from '../utils/format';

export type FinanceInnerTab = 'expenses' | 'settlements' | 'khata' | 'gst';

interface Props {
  initialTab?: FinanceInnerTab;
  onConsumeInitialTab?: () => void;
}

const EXPENSE_CATEGORIES = [
  'Packaging Purchase',
  'Garment Stock Purchase',
  'Labels & Stationery',
  'Transport / Tempo',
  'Staff / Helper',
  'Ads & Promotions',
  'Rent & Electricity',
  'Other',
] as const;

const EXPENSE_PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon', 'Offline/Other'] as const;
const PAYMENT_MODES = ['Bank Transfer', 'UPI', 'Cash', 'Card', 'Other'] as const;
const SETTLE_PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'] as const;

const QUICK_KHARCHA = [
  { label: 'Labels', title: 'Thermal Shipping Labels', category: 'Labels & Stationery', amount: '350' },
  { label: 'Tape', title: 'BOPP Packing Tape Bundle', category: 'Packaging Purchase', amount: '450' },
  { label: 'Tempo', title: 'Tempo / Transport Freight', category: 'Transport / Tempo', amount: '600' },
  { label: 'Helper', title: 'Packing Helper Daily Wage', category: 'Staff / Helper', amount: '500' },
  { label: 'Polybags', title: 'Courier Polybags Pack', category: 'Packaging Purchase', amount: '800' },
  { label: 'Ads', title: 'Marketplace Ad Spend', category: 'Ads & Promotions', amount: '1000' },
] as const;

const SAMPLE_SETTLEMENT_CSV =
  'platform,settlementDate,settlementRef,totalAmount,tdsDeducted,adsOrPenaltyDeduction,notes\n' +
  'Meesho,2026-12-05,UTR-MSH-9001,18500,185,0,Weekly Payout\n' +
  'Flipkart,2026-12-06,NEFT-FLK-221,12400,124,250,Catalog Ads Settled\n';

export function BankScreen({ initialTab, onConsumeInitialTab }: Props) {
  const { colors, canEditWorkspace, showToast, refreshSignal, activeWorkspaceId, triggerGlobalRefresh, t } =
    useApp();

  const [innerTab, setInnerTab] = useState<FinanceInnerTab>('expenses');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Expenses State
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [expSearch, setExpSearch] = useState('');
  const [expCatFilter, setExpCatFilter] = useState<string>('All');
  const [expPlatFilter, setExpPlatFilter] = useState<string>('All');
  const [expFrom, setExpFrom] = useState('');
  const [expTo, setExpTo] = useState('');

  // Expense Modal
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState<string>('Packaging Purchase');
  const [expPlat, setExpPlat] = useState<string>('All');
  const [expAmount, setExpAmount] = useState('');
  const [expItc, setExpItc] = useState('0');
  const [expPayMode, setExpPayMode] = useState<string>('UPI');
  const [expDate, setExpDate] = useState(todayIsoDate());
  const [expVendor, setExpVendor] = useState('');
  const [expInvoice, setExpInvoice] = useState('');
  const [expNotes, setExpNotes] = useState('');

  // Settlements State
  const [settlementsData, setSettlementsData] = useState<SettlementsResponse | null>(null);
  const [unsettledOrders, setUnsettledOrders] = useState<Order[]>([]);
  const [settleModalOpen, setSettleModalOpen] = useState(false);
  const [sPlatform, setSPlatform] = useState<string>('Meesho');
  const [sDate, setSDate] = useState(todayIsoDate());
  const [sRef, setSRef] = useState('');
  const [sTotal, setSTotal] = useState('');
  const [sTds, setSTds] = useState('0');
  const [sAdsPenalty, setSAdsPenalty] = useState('0');
  const [sNotes, setSNotes] = useState('');
  const [showDeductions, setShowDeductions] = useState(false);
  const [pickedOrderAmts, setPickedOrderAmts] = useState<Record<string, string>>({});

  // Settlement CSV Modal
  const [sCsvOpen, setSCsvOpen] = useState(false);
  const [sCsvText, setSCsvText] = useState(SAMPLE_SETTLEMENT_CSV);

  // Supplier Khata State
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [expandedSupplierKey, setExpandedSupplierKey] = useState<string | null>(null);
  const [khataModalOpen, setKhataModalOpen] = useState(false);
  const [kSupplierName, setKSupplierName] = useState('');
  const [kEntryType, setKEntryType] = useState<'payment' | 'bill' | 'opening_due'>('payment');
  const [kAmount, setKAmount] = useState('');
  const [kDate, setKDate] = useState(todayIsoDate());
  const [kPayMode, setKPayMode] = useState('UPI');
  const [kRef, setKRef] = useState('');
  const [kNotes, setKNotes] = useState('');

  // GST & CA State
  const [gstMonth, setGstMonth] = useState(currentMonthKey());
  const [gstData, setGstData] = useState<GstSummary | null>(null);

  useEffect(() => {
    if (initialTab) {
      setInnerTab(initialTab);
      onConsumeInitialTab?.();
    }
  }, [initialTab, onConsumeInitialTab]);

  const loadFinance = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [eRes, sRes, supRes, gstRes] = await Promise.all([
          apiRequest<{ expenses: Expense[] }>('/api/expenses').catch(() => ({ expenses: [] })),
          apiRequest<SettlementsResponse>('/api/settlements').catch(() => null),
          apiRequest<{ suppliers: SupplierSummary[] }>('/api/suppliers').catch(() => ({
            suppliers: [],
          })),
          apiRequest<GstSummary>(`/api/dashboard/gst-summary?month=${gstMonth}`).catch(() => null),
        ]);
        setExpenses(eRes.expenses || []);
        setSettlementsData(sRes);
        setSuppliers(supRes.suppliers || []);
        setGstData(gstRes);
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [gstMonth, showToast]
  );

  useEffect(() => {
    loadFinance();
  }, [loadFinance, activeWorkspaceId, refreshSignal]);

  const loadUnsettledForPlatform = useCallback(async (plat: string) => {
    try {
      const res = await apiRequest<{ orders: Order[] }>(
        `/api/settlements/unsettled-orders?platform=${encodeURIComponent(plat)}`
      );
      setUnsettledOrders(res.orders || []);
    } catch {
      setUnsettledOrders([]);
    }
  }, []);

  useEffect(() => {
    if (innerTab === 'settlements' || settleModalOpen) {
      void loadUnsettledForPlatform(sPlatform);
    }
  }, [innerTab, settleModalOpen, sPlatform, loadUnsettledForPlatform]);

  // Expense KPIs & Filter
  const expKpis = useMemo(() => {
    let total = 0;
    let stockPurchases = 0;
    let ads = 0;
    let overheads = 0;
    let itc = 0;
    expenses.forEach((e) => {
      total += e.amount || 0;
      itc += e.gstInputCredit || 0;
      if (e.category === 'Garment Stock Purchase') stockPurchases += e.amount || 0;
      else if (e.category === 'Ads & Promotions') ads += e.amount || 0;
      else overheads += e.amount || 0;
    });
    return { total, stockPurchases, ads, overheads, itc };
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    const q = expSearch.trim().toLowerCase();
    return expenses.filter((e) => {
      if (expCatFilter !== 'All' && e.category !== expCatFilter) return false;
      if (expPlatFilter !== 'All' && e.platform !== expPlatFilter) return false;
      if (expFrom.trim() && e.expenseDate.slice(0, 10) < expFrom.trim()) return false;
      if (expTo.trim() && e.expenseDate.slice(0, 10) > expTo.trim()) return false;
      if (q) {
        const hit =
          e.title.toLowerCase().includes(q) ||
          (e.vendorName || '').toLowerCase().includes(q) ||
          (e.invoiceNumber || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [expenses, expCatFilter, expPlatFilter, expFrom, expTo, expSearch]);

  const openNewExpense = (preset?: (typeof QUICK_KHARCHA)[number]) => {
    setEditingExpId(null);
    setExpTitle(preset?.title || '');
    setExpCat(preset?.category || 'Packaging Purchase');
    setExpPlat('All');
    setExpAmount(preset?.amount || '');
    setExpItc('0');
    setExpPayMode('UPI');
    setExpDate(todayIsoDate());
    setExpVendor('');
    setExpInvoice('');
    setExpNotes('');
    setExpModalOpen(true);
  };

  const openEditExpense = (ex: Expense) => {
    setEditingExpId(ex._id);
    setExpTitle(ex.title);
    setExpCat(ex.category);
    setExpPlat(ex.platform || 'All');
    setExpAmount(String(ex.amount || 0));
    setExpItc(String(ex.gstInputCredit || 0));
    setExpPayMode(ex.paymentMode || 'UPI');
    setExpDate(ex.expenseDate ? ex.expenseDate.slice(0, 10) : todayIsoDate());
    setExpVendor(ex.vendorName || '');
    setExpInvoice(ex.invoiceNumber || '');
    setExpNotes(ex.notes || '');
    setExpModalOpen(true);
  };

  const handleSaveExpense = async () => {
    if (!expTitle.trim() || !Number(expAmount)) {
      showToast('Enter expense title and valid amount.', 'error');
      return;
    }
    try {
      const body = {
        title: expTitle.trim(),
        category: expCat,
        platform: expPlat,
        amount: Number(expAmount) || 0,
        gstInputCredit: Number(expItc) || 0,
        paymentMode: expPayMode,
        expenseDate: expDate.trim() || todayIsoDate(),
        vendorName: expVendor.trim(),
        invoiceNumber: expInvoice.trim(),
        notes: expNotes.trim(),
      };
      if (editingExpId) {
        await apiRequest(`/api/expenses/${editingExpId}`, { method: 'PUT', body });
      } else {
        await apiRequest('/api/expenses', { method: 'POST', body });
      }
      showToast('Expense saved', 'success');
      setExpModalOpen(false);
      await loadFinance(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteExpense = (ex: Expense) => {
    Alert.alert('Delete Expense?', `Delete "${ex.title}" (${formatINR(ex.amount)})?`, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/expenses/${ex._id}`, { method: 'DELETE' });
            showToast('Expense deleted', 'success');
            await loadFinance(true);
            triggerGlobalRefresh();
          } catch (err) {
            showToast((err as Error).message, 'error');
          }
        },
      },
    ]);
  };

  // Settlement Handlers
  const selectedOrdersSum = useMemo(() => {
    return Object.values(pickedOrderAmts).reduce((sum, v) => sum + (Number(v) || 0), 0);
  }, [pickedOrderAmts]);

  const handleSaveSettlement = async () => {
    if (!Number(sTotal) && selectedOrdersSum <= 0) {
      showToast('Enter bank total amount or link unsettled orders.', 'error');
      return;
    }
    const linkedOrders = Object.entries(pickedOrderAmts)
      .filter(([, amt]) => Number(amt) > 0)
      .map(([orderId, amt]) => ({ orderId, settledAmount: Number(amt) || 0 }));

    try {
      await apiRequest('/api/settlements', {
        method: 'POST',
        body: {
          platform: sPlatform,
          settlementDate: sDate.trim() || todayIsoDate(),
          settlementRef: sRef.trim() || `SET-${Date.now().toString().slice(-5)}`,
          totalAmount: Number(sTotal) || selectedOrdersSum,
          tdsDeducted: Number(sTds) || 0,
          adsOrPenaltyDeduction: Number(sAdsPenalty) || 0,
          notes: sNotes.trim(),
          linkedOrders,
        },
      });
      showToast('Bank settlement recorded', 'success');
      setSettleModalOpen(false);
      setPickedOrderAmts({});
      await loadFinance(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleImportSettlementCsv = async () => {
    const lines = sCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    const startIdx = lines[0].toLowerCase().includes('platform') ? 1 : 0;
    const settlements = lines.slice(startIdx).map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      return {
        platform: cols[0] || 'Meesho',
        settlementDate: cols[1] || todayIsoDate(),
        settlementRef: cols[2] || `CSV-${Date.now().toString().slice(-4)}`,
        totalAmount: Number(cols[3]) || 0,
        tdsDeducted: Number(cols[4]) || 0,
        adsOrPenaltyDeduction: Number(cols[5]) || 0,
        notes: cols[6] || '',
      };
    });
    try {
      await apiRequest('/api/settlements/bulk-import', {
        method: 'POST',
        body: { settlements, csvText: sCsvText },
      });
      showToast(`Imported ${settlements.length} settlements`, 'success');
      setSCsvOpen(false);
      await loadFinance(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  // Supplier Khata Handlers
  const khataKpis = useMemo(() => {
    let purchases = 0;
    let paid = 0;
    let due = 0;
    let entries = 0;
    suppliers.forEach((s) => {
      purchases += s.totalPurchases || 0;
      paid += s.totalPaid || 0;
      due += s.balanceDue || 0;
      entries += (s.ledger || []).length;
    });
    return { count: suppliers.length, purchases, paid, due, entries };
  }, [suppliers]);

  const handleSaveKhataEntry = async () => {
    if (!kSupplierName.trim() || !Number(kAmount)) {
      showToast('Enter supplier name and amount.', 'error');
      return;
    }
    try {
      await apiRequest('/api/suppliers/transactions', {
        method: 'POST',
        body: {
          supplierName: kSupplierName.trim(),
          entryType: kEntryType,
          amount: Number(kAmount) || 0,
          paymentDate: kDate.trim() || todayIsoDate(),
          paymentMode: kPayMode,
          reference: kRef.trim(),
          notes: kNotes.trim(),
        },
      });
      showToast('Supplier khata entry recorded', 'success');
      setKhataModalOpen(false);
      await loadFinance(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handlePrintCaPdf = async () => {
    if (!gstData) return;
    const s = gstData.summary;
    const html = `
      <html><body style="font-family:sans-serif;padding:24px;color:#0F172A;">
        <h2>${gstData.businessName || 'NestStyle Seller'} — CA & GST Statement</h2>
        <p>Month: <b>${formatMonthLabel(gstData.month)}</b> | GSTIN: <b>${gstData.gstNumber || 'N/A'}</b></p>
        <p>Gross Sales: ${formatINR(s.grossSales)} | Taxable: ${formatINR(s.taxableSales)} | Output GST: ${formatINR(s.outputGst)} | ITC: ${formatINR(s.inputGstItc)} | Net Payable: ${formatINR(s.netGstPayable)}</p>
        <h3>HSN Breakdown</h3>
        <table style="width:100%;border-collapse:collapse;">
          <tr style="background:#F1F5F9;"><th style="padding:6px;border:1px solid #CBD5E1;">HSN</th><th style="padding:6px;border:1px solid #CBD5E1;">GST%</th><th style="padding:6px;border:1px solid #CBD5E1;">Units</th><th style="padding:6px;border:1px solid #CBD5E1;">Taxable</th><th style="padding:6px;border:1px solid #CBD5E1;">Output GST</th></tr>
          ${gstData.hsnBreakdown
            .map(
              (h) =>
                `<tr><td style="padding:6px;border:1px solid #CBD5E1;">${h.hsnCode}</td><td style="padding:6px;border:1px solid #CBD5E1;">${h.gstPct}%</td><td style="padding:6px;border:1px solid #CBD5E1;">${h.units}</td><td style="padding:6px;border:1px solid #CBD5E1;">${formatINR(h.taxableValue)}</td><td style="padding:6px;border:1px solid #CBD5E1;">${formatINR(h.outputGst)}</td></tr>`
            )
            .join('')}
        </table>
      </body></html>
    `;
    try {
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* 4 Inner Segmented Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.segBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}
        contentContainerStyle={{ padding: 8, gap: 6 }}
      >
        {(
          [
            { key: 'expenses', label: t.expenses, Icon: Receipt },
            { key: 'settlements', label: t.settlements, Icon: Landmark },
            { key: 'khata', label: t.supplierKhata, Icon: Users },
            { key: 'gst', label: t.gstCaSummary, Icon: FileText },
          ] as const
        ).map(({ key, label, Icon }) => {
          const active = innerTab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setInnerTab(key)}
              style={[
                styles.segBtn,
                {
                  backgroundColor: active ? colors.primarySoft : colors.cardAlt,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Icon size={14} color={active ? colors.primary : colors.muted} />
              <Text style={{ color: active ? colors.primary : colors.text, fontSize: 11, fontWeight: '700' }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadFinance(true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        {loading ? <ActivityIndicator color={colors.primary} style={{ marginVertical: 14 }} /> : null}

        {/* TAB 1: EXPENSES */}
        {innerTab === 'expenses' && (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {[
                { label: 'Total Expenses', val: formatINR(expKpis.total) },
                { label: 'Stock Purchases', val: formatINR(expKpis.stockPurchases) },
                { label: 'Ads / Promo', val: formatINR(expKpis.ads) },
                { label: 'Overheads', val: formatINR(expKpis.overheads) },
                { label: 'GST Input (ITC)', val: formatINR(expKpis.itc) },
              ].map((k) => (
                <View key={k.label} style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>{k.label}</Text>
                  <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{k.val}</Text>
                </View>
              ))}
            </ScrollView>

            {canEditWorkspace && (
              <>
                <Pressable onPress={() => openNewExpense()} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                  <Plus size={15} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>{t.addExpense}</Text>
                </Pressable>

                <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>Quick Kharcha Presets</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {QUICK_KHARCHA.map((preset) => (
                    <Pressable
                      key={preset.label}
                      onPress={() => openNewExpense(preset)}
                      style={[styles.chip, { backgroundColor: colors.card, borderColor: colors.primary }]}
                    >
                      <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                        + {preset.label} ({formatINR(Number(preset.amount))})
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}

            <TextInput
              value={expSearch}
              onChangeText={setExpSearch}
              placeholder="Search expense, vendor or invoice..."
              placeholderTextColor={colors.muted}
              style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
            />
            <View style={styles.rowTwo}>
              <TextInput
                value={expFrom}
                onChangeText={setExpFrom}
                placeholder="From YYYY-MM-DD"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1, backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
              />
              <TextInput
                value={expTo}
                onChangeText={setExpTo}
                placeholder="To YYYY-MM-DD"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1, backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {['All', ...EXPENSE_CATEGORIES].map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setExpCatFilter(c)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: expCatFilter === c ? colors.primary : colors.card,
                      borderColor: expCatFilter === c ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: expCatFilter === c ? '#FFFFFF' : colors.text, fontSize: 11 }}>{c}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {EXPENSE_PLATFORMS.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => setExpPlatFilter(p)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: expPlatFilter === p ? colors.primarySoft : colors.card,
                      borderColor: expPlatFilter === p ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: colors.text, fontSize: 11 }}>{p}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {filteredExpenses.map((ex) => (
              <View key={ex._id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>{ex.title}</Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {ex.category} · {ex.platform} · {formatShortDate(ex.expenseDate)}
                    </Text>
                    {ex.vendorName ? (
                      <Text style={{ color: colors.muted, fontSize: 11 }}>
                        Vendor: {ex.vendorName} {ex.invoiceNumber ? `· Inv #${ex.invoiceNumber}` : ''}
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: colors.danger, fontWeight: '800', fontSize: 15 }}>
                      {formatINR(ex.amount)}
                    </Text>
                    {ex.gstInputCredit > 0 && (
                      <Text style={{ color: colors.success, fontSize: 10, fontWeight: '700' }}>
                        ITC {formatINR(ex.gstInputCredit)}
                      </Text>
                    )}
                  </View>
                </View>
                {canEditWorkspace && (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Pressable onPress={() => openEditExpense(ex)} style={[styles.miniBtn, { backgroundColor: colors.cardAlt }]}>
                      <Edit3 size={12} color={colors.text} />
                      <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Edit</Text>
                    </Pressable>
                    <Pressable onPress={() => handleDeleteExpense(ex)} style={[styles.miniBtn, { backgroundColor: colors.dangerSoft }]}>
                      <Trash2 size={12} color={colors.danger} />
                    </Pressable>
                  </View>
                )}
              </View>
            ))}
          </>
        )}

        {/* TAB 2: SETTLEMENTS */}
        {innerTab === 'settlements' && (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {[
                { label: 'Bank Received', val: formatINR(settlementsData?.summary.totalBankReceived) },
                { label: 'Pending Receivable', val: formatINR(settlementsData?.summary.pendingReceivable) },
                { label: 'Unsettled Delivered', val: String(settlementsData?.summary.unsettledDeliveredCount || 0) },
                {
                  label: 'TDS + Deductions',
                  val: formatINR(
                    (settlementsData?.summary.totalTdsDeducted || 0) +
                      (settlementsData?.summary.totalAdsOrPenalty || 0)
                  ),
                },
              ].map((k) => (
                <View key={k.label} style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>{k.label}</Text>
                  <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{k.val}</Text>
                </View>
              ))}
            </ScrollView>

            {canEditWorkspace && (
              <View style={styles.rowTwo}>
                <Pressable
                  onPress={() => {
                    setSPlatform('Meesho');
                    setSDate(todayIsoDate());
                    setSRef('');
                    setSTotal('');
                    setSTds('0');
                    setSAdsPenalty('0');
                    setSNotes('');
                    setPickedOrderAmts({});
                    setSettleModalOpen(true);
                  }}
                  style={[styles.primaryBtn, { flex: 1.5, backgroundColor: colors.primary }]}
                >
                  <Plus size={15} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>{t.recordBankPayout}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setSCsvOpen(true)}
                  style={[styles.secBtn, { flex: 1, backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <FileUp size={14} color={colors.text} />
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>CSV Import</Text>
                </Pressable>
              </View>
            )}

            {/* Inline Unsettled Orders Preview */}
            {unsettledOrders.length > 0 && (
              <View style={[styles.card, { backgroundColor: colors.infoSoft, borderColor: colors.info }]}>
                <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>
                  Unsettled Delivered Orders ({unsettledOrders.length} on {sPlatform})
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  Tap Record Bank Payout to reconcile UTR against these delivered orders.
                </Text>
              </View>
            )}

            {(settlementsData?.settlements || []).map((st) => (
              <View key={st._id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>
                      {st.platform} · {st.settlementRef}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {formatShortDate(st.settlementDate)} · Linked {st.linkedOrders?.length || 0} orders
                    </Text>
                  </View>
                  <Text style={{ color: colors.success, fontWeight: '800', fontSize: 15 }}>
                    {formatINR(st.totalAmount)}
                  </Text>
                </View>
                {(st.tdsDeducted > 0 || st.adsOrPenaltyDeduction > 0) && (
                  <Text style={{ color: colors.muted, fontSize: 11 }}>
                    TDS: {formatINR(st.tdsDeducted)} · Ads/Penalty: {formatINR(st.adsOrPenaltyDeduction)}
                  </Text>
                )}
              </View>
            ))}
          </>
        )}

        {/* TAB 3: SUPPLIER KHATA */}
        {innerTab === 'khata' && (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {[
                { label: 'Active Suppliers', val: String(khataKpis.count) },
                { label: 'Total Purchases', val: formatINR(khataKpis.purchases) },
                { label: 'Total Paid', val: formatINR(khataKpis.paid) },
                { label: 'Net Balance Due', val: formatINR(khataKpis.due) },
                { label: 'Khata Entries', val: String(khataKpis.entries) },
              ].map((k) => (
                <View key={k.label} style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>{k.label}</Text>
                  <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{k.val}</Text>
                </View>
              ))}
            </ScrollView>

            {canEditWorkspace && (
              <Pressable
                onPress={() => {
                  setKSupplierName(suppliers[0]?.supplierName || '');
                  setKEntryType('payment');
                  setKAmount('');
                  setKDate(todayIsoDate());
                  setKPayMode('UPI');
                  setKRef('');
                  setKNotes('');
                  setKhataModalOpen(true);
                }}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Plus size={15} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>{t.recordTransaction}</Text>
              </Pressable>
            )}

            {suppliers.map((sup) => {
              const expanded = expandedSupplierKey === sup.supplierKey;
              return (
                <View key={sup.supplierKey} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Pressable
                    onPress={() => setExpandedSupplierKey(expanded ? null : sup.supplierKey)}
                    style={styles.rowBetween}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>
                        {sup.supplierName}
                      </Text>
                      <Text style={{ color: colors.muted, fontSize: 11 }}>
                        Bills: {formatINR(sup.totalPurchases)} · Paid: {formatINR(sup.totalPaid)}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', marginRight: 6 }}>
                      <Text
                        style={{
                          color: sup.balanceDue > 0 ? colors.danger : colors.success,
                          fontWeight: '800',
                          fontSize: 15,
                        }}
                      >
                        Due {formatINR(sup.balanceDue)}
                      </Text>
                    </View>
                    {expanded ? <ChevronUp size={17} color={colors.muted} /> : <ChevronDown size={17} color={colors.muted} />}
                  </Pressable>

                  {expanded && (
                    <View style={{ gap: 6, marginTop: 6 }}>
                      {(sup.ledger || []).map((entry) => (
                        <View
                          key={entry.id}
                          style={[styles.ledgerRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                              {entry.title} ({entry.entryType})
                            </Text>
                            <Text style={{ color: colors.muted, fontSize: 10 }}>
                              {formatShortDate(entry.date)} · {entry.paymentMode || '-'} {entry.reference ? `· ${entry.reference}` : ''}
                            </Text>
                          </View>
                          <Text
                            style={{
                              color: entry.entryType === 'payment' ? colors.success : colors.danger,
                              fontWeight: '800',
                              fontSize: 13,
                            }}
                          >
                            {entry.entryType === 'payment' ? '-' : '+'}
                            {formatINR(entry.amount)}
                          </Text>
                          {canEditWorkspace && entry.deletable && (
                            <Pressable
                              onPress={async () => {
                                try {
                                  await apiRequest(`/api/suppliers/transactions/${entry.rawId}`, {
                                    method: 'DELETE',
                                  });
                                  showToast('Entry deleted', 'success');
                                  await loadFinance(true);
                                } catch (err) {
                                  showToast((err as Error).message, 'error');
                                }
                              }}
                              style={{ padding: 6 }}
                            >
                              <Trash2 size={14} color={colors.danger} />
                            </Pressable>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </>
        )}

        {/* TAB 4: GST & CA SUMMARY */}
        {innerTab === 'gst' && (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {(gstData?.availableMonths || [currentMonthKey()]).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setGstMonth(m)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: gstMonth === m ? colors.primary : colors.card,
                      borderColor: gstMonth === m ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: gstMonth === m ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                    {formatMonthLabel(m)}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.rowTwo}>
              <Pressable
                onPress={async () => {
                  try {
                    await downloadAndShareFile(
                      `/api/dashboard/gst-summary?month=${gstMonth}&format=csv`,
                      `neststyle-gst-${gstMonth}.csv`
                    );
                  } catch (err) {
                    showToast((err as Error).message, 'error');
                  }
                }}
                style={[styles.secBtn, { flex: 1, backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Download size={14} color={colors.primary} />
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>CA CSV</Text>
              </Pressable>
              <Pressable
                onPress={handlePrintCaPdf}
                style={[styles.secBtn, { flex: 1, backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
              >
                <Printer size={14} color={colors.primary} />
                <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>CA Statement PDF</Text>
              </Pressable>
            </View>

            {gstData && (
              <>
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>
                    {formatMonthLabel(gstData.month)} Tax Position
                  </Text>
                  {[
                    ['Gross Sales', formatINR(gstData.summary.grossSales)],
                    ['Taxable Sales', formatINR(gstData.summary.taxableSales)],
                    ['Output GST', formatINR(gstData.summary.outputGst)],
                    ['Input GST Credit (ITC)', formatINR(gstData.summary.inputGstItc)],
                    ['Net GST Payable', formatINR(gstData.summary.netGstPayable)],
                    ['Bank Received', formatINR(gstData.summary.bankReceived)],
                    ['TDS Credit (1%)', formatINR(gstData.summary.tdsCredit)],
                  ].map(([k, v]) => (
                    <View key={k} style={styles.rowBetween}>
                      <Text style={{ color: colors.muted, fontSize: 12 }}>{k}</Text>
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{v}</Text>
                    </View>
                  ))}
                </View>

                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>HSN Breakdown</Text>
                  {gstData.hsnBreakdown.length === 0 ? (
                    <Text style={{ color: colors.muted, fontSize: 12 }}>No HSN dispatches in this month.</Text>
                  ) : (
                    gstData.hsnBreakdown.map((h) => (
                      <View
                        key={`${h.hsnCode}-${h.gstPct}`}
                        style={[styles.ledgerRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                            HSN {h.hsnCode} · {h.gstPct}% GST
                          </Text>
                          <Text style={{ color: colors.muted, fontSize: 11 }}>
                            {h.units} pcs · Taxable {formatINR(h.taxableValue)}
                          </Text>
                        </View>
                        <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 13 }}>
                          {formatINR(h.outputGst)}
                        </Text>
                      </View>
                    ))
                  )}
                </View>

                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>Platform Tax Summary</Text>
                  {gstData.platformSummary.map((ps) => (
                    <View
                      key={ps.platform}
                      style={[styles.ledgerRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                          {ps.platform} ({ps.ordersCount} orders)
                        </Text>
                        <Text style={{ color: colors.muted, fontSize: 11 }}>
                          Sales {formatINR(ps.grossSales)} · TDS {formatINR(ps.tdsDeducted)}
                        </Text>
                      </View>
                      <Text style={{ color: colors.success, fontWeight: '800', fontSize: 13 }}>
                        {formatINR(ps.bankSettled)}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* EXPENSE MODAL */}
      <NativeSheetModal
        visible={expModalOpen}
        onClose={() => setExpModalOpen(false)}
        title={editingExpId ? 'Edit Expense' : 'Add Expense'}
      >
        <TextInput
          value={expTitle}
          onChangeText={setExpTitle}
          placeholder="Expense Title *"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />
        <View style={styles.chipRow}>
          {EXPENSE_CATEGORIES.map((c) => (
            <Pressable
              key={c}
              onPress={() => setExpCat(c)}
              style={[
                styles.chip,
                {
                  backgroundColor: expCat === c ? colors.primary : colors.cardAlt,
                  borderColor: expCat === c ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: expCat === c ? '#FFFFFF' : colors.text, fontSize: 11 }}>{c}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.chipRow}>
          {EXPENSE_PLATFORMS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setExpPlat(p)}
              style={[
                styles.chip,
                {
                  backgroundColor: expPlat === p ? colors.primarySoft : colors.cardAlt,
                  borderColor: expPlat === p ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: colors.text, fontSize: 11 }}>{p}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.rowTwo}>
          <TextInput
            keyboardType="numeric"
            value={expAmount}
            onChangeText={setExpAmount}
            placeholder="Amount ₹ *"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
          <TextInput
            keyboardType="numeric"
            value={expItc}
            onChangeText={setExpItc}
            placeholder="GST ITC ₹"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
        </View>
        <View style={styles.chipRow}>
          {PAYMENT_MODES.map((pm) => (
            <Pressable
              key={pm}
              onPress={() => setExpPayMode(pm)}
              style={[
                styles.chip,
                {
                  backgroundColor: expPayMode === pm ? colors.primary : colors.cardAlt,
                  borderColor: expPayMode === pm ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: expPayMode === pm ? '#FFFFFF' : colors.text, fontSize: 11 }}>{pm}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.rowTwo}>
          <TextInput
            value={expDate}
            onChangeText={setExpDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
          <TextInput
            value={expInvoice}
            onChangeText={setExpInvoice}
            placeholder="Invoice #"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
        </View>
        <TextInput
          value={expVendor}
          onChangeText={setExpVendor}
          placeholder="Vendor / Party Name"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />
        <TextInput
          value={expNotes}
          onChangeText={setExpNotes}
          placeholder="Notes"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />
        <Pressable onPress={handleSaveExpense} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.primaryBtnText}>{t.save}</Text>
        </Pressable>
      </NativeSheetModal>

      {/* SETTLEMENT MODAL */}
      <NativeSheetModal
        visible={settleModalOpen}
        onClose={() => setSettleModalOpen(false)}
        title="Record Bank Payout"
        subtitle="Reconcile UTR & link unsettled delivered orders"
      >
        <View style={styles.chipRow}>
          {SETTLE_PLATFORMS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setSPlatform(p)}
              style={[
                styles.chip,
                {
                  backgroundColor: sPlatform === p ? colors.primary : colors.cardAlt,
                  borderColor: sPlatform === p ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: sPlatform === p ? '#FFFFFF' : colors.text, fontSize: 11 }}>{p}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.rowTwo}>
          <TextInput
            value={sDate}
            onChangeText={setSDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
          <TextInput
            value={sRef}
            onChangeText={setSRef}
            placeholder="UTR / NEFT Ref"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
        </View>

        <View style={styles.rowTwo}>
          <TextInput
            keyboardType="numeric"
            value={sTotal}
            onChangeText={setSTotal}
            placeholder="Total Bank Amount ₹"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
          <Pressable
            onPress={() => setSTotal(String(Math.round(selectedOrdersSum)))}
            style={[styles.secBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
          >
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
              Use Sum ({formatINR(selectedOrdersSum)})
            </Text>
          </Pressable>
        </View>

        <Pressable onPress={() => setShowDeductions((d) => !d)} style={styles.rowBetween}>
          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
            TDS & Ads/Penalty Deductions
          </Text>
          {showDeductions ? <ChevronUp size={16} color={colors.primary} /> : <ChevronDown size={16} color={colors.primary} />}
        </Pressable>
        {showDeductions && (
          <View style={styles.rowTwo}>
            <TextInput
              keyboardType="numeric"
              value={sTds}
              onChangeText={setSTds}
              placeholder="TDS Deducted ₹"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
            <TextInput
              keyboardType="numeric"
              value={sAdsPenalty}
              onChangeText={setSAdsPenalty}
              placeholder="Ads/Penalty ₹"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
          </View>
        )}

        <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>
          Unsettled Delivered Orders ({unsettledOrders.length}) · Variance:{' '}
          {formatINR((Number(sTotal) || 0) - selectedOrdersSum)}
        </Text>
        {unsettledOrders.slice(0, 12).map((o) => {
          const pickedVal = pickedOrderAmts[o._id] ?? '';
          return (
            <View
              key={o._id}
              style={[styles.ledgerRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
            >
              <Pressable
                onPress={() =>
                  setPickedOrderAmts((prev) => ({
                    ...prev,
                    [o._id]: pickedVal ? '' : String(Math.round(o.financials?.expectedSettlement || 0)),
                  }))
                }
                style={{ flex: 1 }}
              >
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                  #{o.orderNumber} · Est {formatINR(o.financials?.expectedSettlement)}
                </Text>
              </Pressable>
              <TextInput
                keyboardType="numeric"
                value={pickedVal}
                placeholder="0"
                placeholderTextColor={colors.muted}
                onChangeText={(val) =>
                  setPickedOrderAmts((prev) => ({ ...prev, [o._id]: val }))
                }
                style={[styles.amtSmall, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
              />
            </View>
          );
        })}

        <Pressable onPress={handleSaveSettlement} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.primaryBtnText}>Save Settlement</Text>
        </Pressable>
      </NativeSheetModal>

      {/* SETTLEMENT CSV MODAL */}
      <NativeSheetModal
        visible={sCsvOpen}
        onClose={() => setSCsvOpen(false)}
        title="Bulk Import Bank Settlements (CSV)"
      >
        <View style={styles.rowTwo}>
          <Pressable
            onPress={async () => {
              const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/plain', '*/*'] });
              if (!res.canceled && res.assets[0]?.uri) {
                setSCsvText(await FileSystem.readAsStringAsync(res.assets[0].uri));
              }
            }}
            style={[styles.secBtn, { flex: 1, backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
          >
            <FileUp size={14} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Pick CSV</Text>
          </Pressable>
          <Pressable
            onPress={async () => {
              const base = FileSystem.cacheDirectory || FileSystem.documentDirectory;
              if (!base) return;
              const uri = `${base}sample-settlements.csv`;
              await FileSystem.writeAsStringAsync(uri, SAMPLE_SETTLEMENT_CSV);
              if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri);
            }}
            style={[styles.secBtn, { flex: 1, backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <Download size={14} color={colors.text} />
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Sample</Text>
          </Pressable>
        </View>
        <TextInput
          multiline
          value={sCsvText}
          onChangeText={setSCsvText}
          style={[styles.csvArea, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />
        <Pressable onPress={handleImportSettlementCsv} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.primaryBtnText}>Import Settlements</Text>
        </Pressable>
      </NativeSheetModal>

      {/* SUPPLIER KHATA ENTRY MODAL */}
      <NativeSheetModal
        visible={khataModalOpen}
        onClose={() => setKhataModalOpen(false)}
        title="Record Supplier Khata Entry"
      >
        {suppliers.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {suppliers.map((s) => (
              <Pressable
                key={s.supplierKey}
                onPress={() => setKSupplierName(s.supplierName)}
                style={[styles.chip, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontSize: 11 }}>{s.supplierName}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        <TextInput
          value={kSupplierName}
          onChangeText={setKSupplierName}
          placeholder="Supplier / Karigar Name *"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />
        <View style={styles.chipRow}>
          {(['payment', 'bill', 'opening_due'] as const).map((et) => (
            <Pressable
              key={et}
              onPress={() => setKEntryType(et)}
              style={[
                styles.chip,
                {
                  backgroundColor: kEntryType === et ? colors.primary : colors.cardAlt,
                  borderColor: kEntryType === et ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: kEntryType === et ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '700' }}>
                {et === 'payment' ? 'Payment Given' : et === 'bill' ? 'Purchase Bill' : 'Opening Due'}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.rowTwo}>
          <TextInput
            keyboardType="numeric"
            value={kAmount}
            onChangeText={setKAmount}
            placeholder="Amount ₹ *"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
          <TextInput
            value={kDate}
            onChangeText={setKDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
        </View>
        <View style={styles.chipRow}>
          {PAYMENT_MODES.map((pm) => (
            <Pressable
              key={pm}
              onPress={() => setKPayMode(pm)}
              style={[
                styles.chip,
                {
                  backgroundColor: kPayMode === pm ? colors.primarySoft : colors.cardAlt,
                  borderColor: kPayMode === pm ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: colors.text, fontSize: 11 }}>{pm}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          value={kRef}
          onChangeText={setKRef}
          placeholder="Reference / UTR / Bill #"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />
        <TextInput
          value={kNotes}
          onChangeText={setKNotes}
          placeholder="Notes"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />
        <Pressable onPress={handleSaveKhataEntry} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.primaryBtnText}>Save Khata Entry</Text>
        </Pressable>
      </NativeSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  segBar: { maxHeight: 54, borderBottomWidth: 1 },
  segBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  container: { padding: 14, paddingBottom: 32, gap: 10 },
  kpiCard: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1, minWidth: 112 },
  primaryBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secBtn: {
    height: 42,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  input: { height: 42, borderRadius: 11, borderWidth: 1, paddingHorizontal: 12, fontSize: 13 },
  rowTwo: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  card: { padding: 13, borderRadius: 16, borderWidth: 1, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  miniBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  ledgerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 11, borderWidth: 1 },
  amtSmall: { width: 84, height: 36, borderRadius: 8, borderWidth: 1, textAlign: 'center', fontWeight: '700' },
  csvArea: { minHeight: 120, borderRadius: 12, borderWidth: 1, padding: 10, fontSize: 11, textAlignVertical: 'top' },
});
