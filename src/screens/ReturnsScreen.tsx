import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, QrCode, RefreshCw, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import { apiRequest } from '../api/client';
import { BottomSheet } from '../components/BottomSheet';
import { SwipeableRow } from '../components/SwipeableRow';
import { useApp } from '../context/AppContext';
import type { ReturnHold } from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';
import { getPlatformStyle } from '../utils/platformTheme';

interface ReturnsScreenProps {
  onOpenScanner: () => void;
  onOpenDailyReturn: () => void;
  focusedHoldId?: string | null;
  onClearFocus?: () => void;
  refreshSignal: number;
}

interface ReturnHoldsSummary {
  pendingQcQty: number;
  washHoldQty: number;
  activeHoldQty: number;
  restockedQty: number;
  damagedQty: number;
}

export function ReturnsScreen({
  onOpenScanner,
  onOpenDailyReturn,
  focusedHoldId,
  onClearFocus,
  refreshSignal,
}: ReturnsScreenProps) {
  const { canEditWorkspace, showToast, t } = useApp();
  const [items, setItems] = useState<ReturnHold[]>([]);
  const [summary, setSummary] = useState<ReturnHoldsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeHold, setActiveHold] = useState<ReturnHold | null>(null);
  const [resolveQty, setResolveQty] = useState('1');
  const [resolveNote, setResolveNote] = useState('');

  const loadHolds = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: ReturnHold[]; summary: ReturnHoldsSummary }>(
        '/api/return-holds'
      );
      setItems(res.items || []);
      setSummary(res.summary || null);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadHolds();
  }, [loadHolds, refreshSignal]);

  useEffect(() => {
    if (!focusedHoldId || items.length === 0) return;
    const found = items.find((h) => h._id === focusedHoldId);
    if (found) {
      setActiveHold(found);
      setResolveQty(String(found.remainingQty || found.qty || 1));
      setResolveNote('');
      onClearFocus?.();
    }
  }, [focusedHoldId, items, onClearFocus]);

  const handleResolve = async (
    hold: ReturnHold,
    action: 'Restock' | 'Needs Wash' | 'Damaged',
    qtyOverride?: number
  ) => {
    try {
      const qty = qtyOverride ?? hold.remainingQty ?? hold.qty ?? 1;
      await apiRequest(`/api/return-holds/${hold._id}/resolve`, {
        method: 'PATCH',
        body: {
          action,
          resolution: action,
          qty,
          notes: resolveNote.trim() || undefined,
        },
      });
      showToast(`Return QC updated: ${action} (${qty} pcs)`, 'success');
      setActiveHold(null);
      await loadHolds();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">{t.returnQueue}</h2>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenScanner}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs font-semibold flex items-center gap-1.5"
          >
            <QrCode className="w-4 h-4 text-indigo-500" />
            QC Scan
          </button>
          {canEditWorkspace && (
            <button
              type="button"
              onClick={onOpenDailyReturn}
              className="min-h-[40px] px-3 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              {t.quickReturn}
            </button>
          )}
          <button
            type="button"
            onClick={loadHolds}
            aria-label={t.refresh}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center">
          <div className="py-2 px-1 rounded-xl bg-amber-50/70 dark:bg-amber-950/30">
            <p className="text-lg font-bold font-mono-num text-amber-600 dark:text-amber-400">
              {summary.pendingQcQty}
            </p>
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Pending QC</p>
          </div>
          <div className="py-2 px-1 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30">
            <p className="text-lg font-bold font-mono-num text-indigo-600 dark:text-indigo-400">
              {summary.washHoldQty}
            </p>
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Needs Wash</p>
          </div>
          <div className="py-2 px-1 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
            <p className="text-lg font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
              {summary.restockedQty}
            </p>
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Restocked</p>
          </div>
          <div className="py-2 px-1 rounded-xl bg-rose-50/70 dark:bg-rose-950/30">
            <p className="text-lg font-bold font-mono-num text-rose-600 dark:text-rose-400">
              {summary.damagedQty}
            </p>
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Damaged</p>
          </div>
        </div>
      )}

      {canEditWorkspace && items.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Swipe right to Restock Good · Swipe left for Needs Wash
        </p>
      )}

      {items.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
          {loading ? t.loading : t.noData}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((hold) => {
            const isResolved = hold.status === 'Restocked' || hold.status === 'Damaged';
            const pStyle = getPlatformStyle(hold.platform);
            return (
              <SwipeableRow
                key={hold._id}
                enabled={canEditWorkspace && !isResolved}
                leftAction={{
                  label: t.restockGood,
                  tone: 'emerald',
                  onTrigger: () => handleResolve(hold, 'Restock'),
                }}
                rightAction={{
                  label: t.needsWash,
                  tone: 'amber',
                  onTrigger: () => handleResolve(hold, 'Needs Wash'),
                }}
              >
                <div className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-0.5 w-8 h-8 rounded-xl ${pStyle.tileBg} flex items-center justify-center text-xs font-bold shrink-0`}
                      >
                        {pStyle.letter}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{hold.productTitle}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num truncate">
                          #{hold.orderNumber} · {hold.platform} · {hold.sku} ({hold.color}/
                          {hold.size})
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-mono-num">
                        {hold.remainingQty} / {hold.qty} pcs
                      </p>
                      <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        {hold.status}
                      </p>
                    </div>
                  </div>

                  {hold.notes && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">{hold.notes}</p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-xs text-slate-500 font-mono-num">
                      {formatShortDate(hold.returnDate)} · Cost {formatINR(hold.unitCost)}
                    </span>

                    {canEditWorkspace && !isResolved && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveHold(hold);
                          setResolveQty(String(hold.remainingQty || hold.qty));
                          setResolveNote('');
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                      >
                        {t.resolveHold}
                      </button>
                    )}
                  </div>
                </div>
              </SwipeableRow>
            );
          })}
        </div>
      )}

      {/* Resolve QC Sheet */}
      <BottomSheet
        open={Boolean(activeHold)}
        onClose={() => setActiveHold(null)}
        title={t.resolveHold}
        subtitle={
          activeHold ? `${activeHold.productTitle} · #${activeHold.orderNumber}` : ''
        }
      >
        {activeHold && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  Qty to Resolve (max {activeHold.remainingQty})
                </label>
                <input
                  type="number"
                  min="1"
                  max={activeHold.remainingQty}
                  value={resolveQty}
                  onChange={(e) => setResolveQty(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">QC Note</label>
                <input
                  value={resolveNote}
                  onChange={(e) => setResolveNote(e.target.value)}
                  placeholder="Inspection remark"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => handleResolve(activeHold, 'Restock', Number(resolveQty) || 1)}
                className="min-h-[48px] px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                {t.restockGood} (Adds back to sellable stock)
              </button>
              <button
                type="button"
                onClick={() => handleResolve(activeHold, 'Needs Wash', Number(resolveQty) || 1)}
                className="min-h-[48px] px-4 rounded-xl bg-amber-600 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                {t.needsWash} (Hold for laundry/ironing)
              </button>
              <button
                type="button"
                onClick={() => handleResolve(activeHold, 'Damaged', Number(resolveQty) || 1)}
                className="min-h-[48px] px-4 rounded-xl bg-rose-600 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <XCircle className="w-4 h-4" />
                {t.markDamaged} (Write off inventory)
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
