import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CreditCard,
  FileUp,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { BottomSheet } from '../components/BottomSheet';
import { useApp } from '../context/AppContext';
import type {
  Expense,
  Order,
  SettlementsResponse,
  SupplierSummary,
} from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';
import { getPlatformStyle } from '../utils/platformTheme';

interface BankScreenProps {
  openAddExpenseSignal: number;
  openAddSettlementSignal: number;
  refreshSignal: number;
}

type BankSubTab = 'settlements' | 'expenses' | 'suppliers';

export function BankScreen({
  openAddExpenseSignal,
  openAddSettlementSignal,
  refreshSignal,
}: BankScreenProps) {
  const { canEditWorkspace, showToast, t } = useApp();
  const [subTab, setSubTab] = useState<BankSubTab>('settlements');
  const [loading, setLoading] = useState(true);

  const [settlementsData, setSettlementsData] = useState<SettlementsResponse | null>(null);
  const [unsettledOrders, setUnsettledOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);

  // Settlement modal
  const [settleOpen, setSettleOpen] = useState(false);
  const [settlePlatform, setSettlePlatform] = useState('Meesho');
  const [settleRef, setSettleRef] = useState('');
  const [settleAmount, setSettleAmount] = useState('');
  const [settleTds, setSettleTds] = useState('0');
  const [settleAds, setSettleAds] = useState('0');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);

  // Bulk settlement modal
  const [bulkSettleOpen, setBulkSettleOpen] = useState(false);
  const [bulkSettlePlatform, setBulkSettlePlatform] = useState('Meesho');
  const [bulkSettleCsv, setBulkSettleCsv] = useState(
    'settlementRef,totalAmount,tdsDeducted,adsOrPenaltyDeduction\nUTR-HDFC9911,4520,45,0'
  );

  // Expense modal
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('Garment Purchase');
  const [expPlatform, setExpPlatform] = useState('All');
  const [expAmount, setExpAmount] = useState('');
  const [expGstItc, setExpGstItc] = useState('0');
  const [expVendor, setExpVendor] = useState('');
  const [expInvoice, setExpInvoice] = useState('');
  const [expMode, setExpMode] = useState('UPI');

  // Supplier payment modal
  const [supplierModal, setSupplierModal] = useState<SupplierSummary | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, uRes, eRes, supRes] = await Promise.all([
        apiRequest<SettlementsResponse>('/api/settlements'),
        apiRequest<{ orders: Order[] }>('/api/settlements/unsettled-orders').catch(() => ({
          orders: [],
        })),
        apiRequest<{ expenses: Expense[] }>('/api/expenses'),
        apiRequest<{ suppliers: SupplierSummary[] }>('/api/suppliers'),
      ]);
      setSettlementsData(sRes);
      setUnsettledOrders(uRes.orders || []);
      setExpenses(eRes.expenses || []);
      setSuppliers(supRes.suppliers || []);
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
    if (openAddExpenseSignal > 0 && canEditWorkspace) {
      setSubTab('expenses');
      openCreateExpense();
    }
  }, [openAddExpenseSignal, canEditWorkspace]);

  useEffect(() => {
    if (openAddSettlementSignal > 0 && canEditWorkspace) {
      setSubTab('settlements');
      setSettleOpen(true);
    }
  }, [openAddSettlementSignal, canEditWorkspace]);

  const openCreateExpense = () => {
    setEditingExpenseId(null);
    setExpTitle('');
    setExpCategory('Packaging Purchase');
    setExpPlatform('All');
    setExpAmount('');
    setExpGstItc('0');
    setExpVendor('');
    setExpInvoice('');
    setExpMode('UPI');
    setExpenseOpen(true);
  };

  const openEditExpense = (exp: Expense) => {
    setEditingExpenseId(exp._id);
    setExpTitle(exp.title);
    setExpCategory(exp.category);
    setExpPlatform(exp.platform || 'All');
    setExpAmount(String(exp.amount));
    setExpGstItc(String(exp.gstInputCredit || 0));
    setExpVendor(exp.vendorName || '');
    setExpInvoice(exp.invoiceNumber || '');
    setExpMode(exp.paymentMode || 'UPI');
    setExpenseOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: expTitle.trim(),
      category: expCategory,
      platform: expPlatform,
      amount: Number(expAmount) || 0,
      gstInputCredit: Number(expGstItc) || 0,
      vendorName: expVendor.trim(),
      invoiceNumber: expInvoice.trim(),
      paymentMode: expMode,
    };
    try {
      if (editingExpenseId) {
        await apiRequest(`/api/expenses/${editingExpenseId}`, { method: 'PUT', body: payload });
        showToast('Expense updated', 'success');
      } else {
        await apiRequest('/api/expenses', { method: 'POST', body: payload });
        showToast('Expense recorded', 'success');
      }
      setExpenseOpen(false);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await apiRequest(`/api/expenses/${id}`, { method: 'DELETE' });
      showToast('Expense deleted', 'success');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSaveSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(settleAmount) || 0;
    const linkedOrders = selectedOrderIds.map((oid) => {
      const ord = unsettledOrders.find((o) => o._id === oid);
      return {
        order: oid,
        orderNumber: ord?.orderNumber || '',
        settledAmount: ord?.financials.expectedSettlement || Math.round(total / selectedOrderIds.length),
      };
    });
    try {
      await apiRequest('/api/settlements', {
        method: 'POST',
        body: {
          platform: settlePlatform,
          settlementRef: settleRef.trim() || `UTR-${Date.now().toString().slice(-6)}`,
          totalAmount: total,
          tdsDeducted: Number(settleTds) || 0,
          adsOrPenaltyDeduction: Number(settleAds) || 0,
          linkedOrders,
        },
      });
      showToast('Bank payout reconciled', 'success');
      setSettleOpen(false);
      setSelectedOrderIds([]);
      setSettleRef('');
      setSettleAmount('');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleBulkSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    const rows = bulkSettleCsv
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .filter((l, i) => !(i === 0 && l.toLowerCase().includes('settlementref')))
      .map((line) => {
        const [ref, amt = '0', tds = '0', ads = '0'] = line.split(',');
        return {
          platform: bulkSettlePlatform,
          settlementRef: ref?.trim(),
          totalAmount: Number(amt) || 0,
          tdsDeducted: Number(tds) || 0,
          adsOrPenaltyDeduction: Number(ads) || 0,
        };
      })
      .filter((r) => r.settlementRef && r.totalAmount > 0);

    try {
      await apiRequest('/api/settlements/bulk-import', {
        method: 'POST',
        body: { platform: bulkSettlePlatform, settlements: rows },
      });
      showToast(`Imported ${rows.length} payouts`, 'success');
      setBulkSettleOpen(false);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteSettlement = async (id: string) => {
    try {
      await apiRequest(`/api/settlements/${id}`, { method: 'DELETE' });
      showToast('Settlement removed', 'success');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSupplierPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierModal) return;
    try {
      await apiRequest('/api/suppliers/transactions', {
        method: 'POST',
        body: {
          supplierName: supplierModal.supplierName,
          amount: Number(payAmount) || 0,
          paymentMode: payMode,
          reference: payRef.trim(),
          notes: payNotes.trim(),
        },
      });
      showToast(`Payment recorded for ${supplierModal.supplierName}`, 'success');
      setSupplierModal(null);
      setPayAmount('');
      setPayRef('');
      setPayNotes('');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteSupplierTx = async (txId: string) => {
    try {
      await apiRequest(`/api/suppliers/transactions/${txId}`, { method: 'DELETE' });
      showToast('Transaction deleted', 'success');
      setSupplierModal(null);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">{t.tabBank}</h2>
        <button
          type="button"
          onClick={loadAll}
          aria-label={t.refresh}
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-900">
        {(
          [
            ['settlements', t.settlements],
            ['expenses', t.expenses],
            ['suppliers', t.suppliers],
          ] as Array<[BankSubTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`min-w-0 min-h-[38px] px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap truncate active:scale-95 ${
              subTab === key
                ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* BANK SETTLEMENTS */}
      {subTab === 'settlements' && (
        <div className="space-y-3">
          {settlementsData?.summary && (
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-white to-emerald-50/80 dark:from-[#111827] dark:to-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50">
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {t.bankReceived}
                </p>
                <p className="text-lg font-bold font-mono-num text-emerald-600 dark:text-emerald-400 mt-1">
                  {formatINR(settlementsData.summary.totalBankReceived)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-gradient-to-br from-white to-amber-50/80 dark:from-[#111827] dark:to-amber-950/25 border border-amber-200/70 dark:border-amber-900/50">
                <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  {t.pendingPayout}
                </p>
                <p className="text-lg font-bold font-mono-num text-amber-600 dark:text-amber-400 mt-1">
                  {formatINR(settlementsData.summary.pendingReceivable)}
                </p>
              </div>
            </div>
          )}

          {canEditWorkspace && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSettleOpen(true)}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all"
              >
                <CreditCard className="w-4 h-4" />
                {t.addSettlement}
              </button>
              <button
                type="button"
                onClick={() => setBulkSettleOpen(true)}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs font-semibold flex items-center gap-1.5"
              >
                <FileUp className="w-4 h-4" />
                CSV
              </button>
            </div>
          )}

          <div className="space-y-2.5">
            {(settlementsData?.settlements || []).map((st) => {
              const pStyle = getPlatformStyle(st.platform);
              return (
                <div
                  key={st._id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-xl ${pStyle.tileBg} flex items-center justify-center text-xs font-bold shrink-0`}
                    >
                      {pStyle.letter}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold font-mono-num truncate">
                        {st.settlementRef}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {st.platform} · {formatShortDate(st.settlementDate)} · TDS{' '}
                        {formatINR(st.tdsDeducted)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <p className="text-sm font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
                      {formatINR(st.totalAmount)}
                    </p>
                    {canEditWorkspace && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSettlement(st._id)}
                        aria-label="Delete settlement"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* EXPENSES */}
      {subTab === 'expenses' && (
        <div className="space-y-3">
          {canEditWorkspace && (
            <button
              type="button"
              onClick={openCreateExpense}
              className="w-full min-h-[44px] px-4 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              {t.addExpense}
            </button>
          )}

          <div className="space-y-2.5">
            {expenses.map((exp) => (
              <div
                key={exp._id}
                className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => canEditWorkspace && openEditExpense(exp)}
                  className="text-left min-w-0 flex-1"
                >
                  <p className="text-sm font-semibold truncate">{exp.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {exp.category} · {exp.paymentMode} · {formatShortDate(exp.expenseDate)}
                    {exp.gstInputCredit > 0 ? ` · ITC ${formatINR(exp.gstInputCredit)}` : ''}
                  </p>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <p className="text-sm font-bold font-mono-num">{formatINR(exp.amount)}</p>
                  {canEditWorkspace && (
                    <button
                      type="button"
                      onClick={() => handleDeleteExpense(exp._id)}
                      aria-label="Delete expense"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUPPLIER KHATA */}
      {subTab === 'suppliers' && (
        <div className="space-y-3">
          {suppliers.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              {loading ? t.loading : t.noData}
            </div>
          ) : (
            suppliers.map((sup) => (
              <div
                key={sup.supplierKey}
                className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-indigo-500 shrink-0" />
                      <h3 className="text-sm font-bold truncate">{sup.supplierName}</h3>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                      {t.totalPurchases}: {formatINR(sup.totalPurchases)} · {t.totalPaid}:{' '}
                      {formatINR(sup.totalPaid)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold font-mono-num text-amber-600 dark:text-amber-400">
                      {formatINR(sup.balanceDue)}
                    </p>
                    <p className="text-[11px] text-slate-500">{t.balanceDue}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs text-slate-500">
                    {sup.billCount} bills · {sup.paymentCount} payments
                  </span>
                  <button
                    type="button"
                    onClick={() => setSupplierModal(sup)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    {canEditWorkspace ? t.recordPayment : 'View Khata'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Add Bank Settlement Sheet */}
      <BottomSheet
        open={settleOpen}
        onClose={() => setSettleOpen(false)}
        title={t.addSettlement}
        subtitle={`${unsettledOrders.length} unsettled orders available`}
      >
        <form onSubmit={handleSaveSettlement} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <select
              value={settlePlatform}
              onChange={(e) => setSettlePlatform(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            >
              <option value="Meesho">Meesho</option>
              <option value="Flipkart">Flipkart</option>
              <option value="Amazon">Amazon</option>
              <option value="Offline">Offline</option>
            </select>
            <input
              required
              value={settleRef}
              onChange={(e) => setSettleRef(e.target.value)}
              placeholder="UTR Reference"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Bank Credited ₹</label>
              <input
                type="number"
                required
                value={settleAmount}
                onChange={(e) => setSettleAmount(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">TDS ₹</label>
              <input
                type="number"
                value={settleTds}
                onChange={(e) => setSettleTds(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Ads/Penalty ₹</label>
              <input
                type="number"
                value={settleAds}
                onChange={(e) => setSettleAds(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
          </div>
          {unsettledOrders.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              <p className="text-xs font-medium text-slate-500">Link Unsettled Orders</p>
              {unsettledOrders.map((ord) => {
                const checked = selectedOrderIds.includes(ord._id);
                return (
                  <button
                    key={ord._id}
                    type="button"
                    onClick={() =>
                      setSelectedOrderIds((prev) =>
                        checked ? prev.filter((x) => x !== ord._id) : [...prev, ord._id]
                      )
                    }
                    className={`w-full p-2.5 rounded-xl border text-left text-xs flex justify-between ${
                      checked
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <span className="font-mono-num font-semibold">
                      #{ord.orderNumber} ({ord.platform})
                    </span>
                    <span className="font-mono-num">
                      {formatINR(ord.financials.expectedSettlement)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-indigo-600 text-white text-sm font-semibold"
          >
            Save Payout
          </button>
        </form>
      </BottomSheet>

      {/* Bulk Settlement CSV Sheet */}
      <BottomSheet
        open={bulkSettleOpen}
        onClose={() => setBulkSettleOpen(false)}
        title="Bulk Payout CSV Import"
      >
        <form onSubmit={handleBulkSettlement} className="space-y-3">
          <select
            value={bulkSettlePlatform}
            onChange={(e) => setBulkSettlePlatform(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          >
            <option value="Meesho">Meesho</option>
            <option value="Flipkart">Flipkart</option>
            <option value="Amazon">Amazon</option>
          </select>
          <textarea
            rows={5}
            value={bulkSettleCsv}
            onChange={(e) => setBulkSettleCsv(e.target.value)}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono-num"
          />
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-indigo-600 text-white text-sm font-semibold"
          >
            Import Payouts
          </button>
        </form>
      </BottomSheet>

      {/* Add / Edit Expense Sheet */}
      <BottomSheet
        open={expenseOpen}
        onClose={() => setExpenseOpen(false)}
        title={editingExpenseId ? 'Edit Expense' : t.addExpense}
      >
        <form onSubmit={handleSaveExpense} className="space-y-3">
          <input
            required
            value={expTitle}
            onChange={(e) => setExpTitle(e.target.value)}
            placeholder="Meesho Polybags 10x12"
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            >
              <option value="Garment Purchase">Garment Purchase</option>
              <option value="Packaging Purchase">Packaging Purchase</option>
              <option value="Shipping & Transport">Shipping & Transport</option>
              <option value="Ads & Marketing">Ads & Marketing</option>
              <option value="Rent & Utilities">Rent & Utilities</option>
              <option value="Staff & Wages">Staff & Wages</option>
            </select>
            <select
              value={expMode}
              onChange={(e) => setExpMode(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            >
              <option value="UPI">UPI</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Amount ₹</label>
              <input
                type="number"
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">GST ITC ₹</label>
              <input
                type="number"
                value={expGstItc}
                onChange={(e) => setExpGstItc(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              value={expVendor}
              onChange={(e) => setExpVendor(e.target.value)}
              placeholder="Vendor / Mill Name"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <input
              value={expInvoice}
              onChange={(e) => setExpInvoice(e.target.value)}
              placeholder="Invoice #"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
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

      {/* Supplier Khata & Payment Sheet */}
      <BottomSheet
        open={Boolean(supplierModal)}
        onClose={() => setSupplierModal(null)}
        title={supplierModal?.supplierName || ''}
        subtitle={
          supplierModal ? `${t.balanceDue}: ${formatINR(supplierModal.balanceDue)}` : ''
        }
      >
        {supplierModal && (
          <div className="space-y-4">
            {canEditWorkspace && (
              <form onSubmit={handleSupplierPayment} className="space-y-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold">{t.recordPayment}</p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Amount ₹"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm font-mono-num"
                  />
                  <select
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm"
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UTR / Reference #"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm font-mono-num"
                />
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Save Payment
                </button>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {supplierModal.ledger.map((entry) => (
                <div key={entry.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{entry.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {entry.entryType.toUpperCase()} · {formatShortDate(entry.date)}
                      {entry.reference ? ` · ${entry.reference}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-bold font-mono-num ${
                        entry.entryType === 'payment'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : ''
                      }`}
                    >
                      {entry.entryType === 'payment' ? '-' : '+'}
                      {formatINR(entry.amount)}
                    </span>
                    {canEditWorkspace && entry.deletable && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSupplierTx(entry.rawId)}
                        aria-label="Delete payment"
                        className="text-rose-500 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
