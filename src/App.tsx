import React, { useRef, useState } from 'react';
import {
  Boxes,
  CreditCard,
  Home,
  Menu,
  Moon,
  PackageCheck,
  Plus,
  QrCode,
  Receipt,
  RotateCcw,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import { BarcodeScannerSheet } from './components/BarcodeScannerSheet';
import { BottomSheet } from './components/BottomSheet';
import { DailyDispatchSheet } from './components/DailyDispatchSheet';
import { AppProvider, type TabKey, useApp } from './context/AppContext';
import { AuthScreen } from './screens/AuthScreen';
import { BankScreen } from './screens/BankScreen';
import { HomeScreen } from './screens/HomeScreen';
import { MoreScreen } from './screens/MoreScreen';
import { OrdersScreen } from './screens/OrdersScreen';
import { ReturnsScreen } from './screens/ReturnsScreen';
import { StockScreen } from './screens/StockScreen';

function MainShell() {
  const {
    token,
    authLoading,
    canEditWorkspace,
    workspaceUser,
    theme,
    toggleTheme,
    activeTab,
    setActiveTab,
    t,
  } = useApp();

  const [scannerOpen, setScannerOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [stepperState, setStepperState] = useState<{
    open: boolean;
    mode: 'dispatch' | 'return';
  }>({ open: false, mode: 'dispatch' });

  // Cross-tab focus & creation signals
  const [focusedProductId, setFocusedProductId] = useState<string | null>(null);
  const [focusedHoldId, setFocusedHoldId] = useState<string | null>(null);
  const [addProductSignal, setAddProductSignal] = useState(0);
  const [addOrderSignal, setAddOrderSignal] = useState(0);
  const [addExpenseSignal, setAddExpenseSignal] = useState(0);
  const [addSettlementSignal, setAddSettlementSignal] = useState(0);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Pull-to-refresh touch tracker
  const pullStartY = useRef<number | null>(null);
  const [pullOffset, setPullOffset] = useState(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY === 0) {
      pullStartY.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (pullStartY.current === null) return;
    const dy = e.touches[0].clientY - pullStartY.current;
    if (dy > 0 && window.scrollY === 0) {
      setPullOffset(Math.min(72, dy * 0.45));
    }
  };

  const handleTouchEnd = () => {
    if (pullOffset >= 56) {
      setRefreshSignal((s) => s + 1);
    }
    setPullOffset(0);
    pullStartY.current = null;
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-100 via-sky-50 to-emerald-50 dark:from-[#090D16] dark:via-[#0E172E] dark:to-[#091826] text-slate-600 dark:text-slate-300 text-sm">
        {t.loading}
      </div>
    );
  }

  if (!token) {
    return <AuthScreen />;
  }

  const tabs: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'home', label: t.tabHome, icon: Home },
    { key: 'stock', label: t.tabStock, icon: Boxes },
    { key: 'orders', label: t.tabOrders, icon: ShoppingBag },
    { key: 'returns', label: t.tabReturns, icon: RotateCcw },
    { key: 'bank', label: t.tabBank, icon: CreditCard },
    { key: 'more', label: t.tabMore, icon: Menu },
  ];

  return (
    <div
      className="relative min-h-screen w-full max-w-full overflow-x-hidden bg-gradient-to-br from-indigo-100/90 via-sky-50/90 to-emerald-50/80 dark:from-[#090D16] dark:via-[#0D162C] dark:to-[#081524] text-slate-900 dark:text-slate-100 flex flex-col"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Ambient soft background glow behind tabs */}
      <div
        aria-hidden="true"
        className="no-print pointer-events-none fixed -top-28 -right-24 w-80 h-80 rounded-full bg-indigo-400/20 dark:bg-indigo-600/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="no-print pointer-events-none fixed bottom-20 -left-24 w-72 h-72 rounded-full bg-cyan-400/20 dark:bg-cyan-500/10 blur-3xl"
      />

      {/* Compact Sticky Top App Bar (52px) */}
      <header className="no-print sticky top-0 z-30 h-[52px] bg-white/80 dark:bg-[#0B111E]/85 backdrop-blur-lg border-b border-indigo-100/80 dark:border-slate-800">
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
          >
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-white text-xs font-bold flex items-center justify-center shadow-xs">
              N
            </span>
            <span className="text-base font-bold tracking-tight">{t.appTitle}</span>
          </button>

          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {workspaceUser?.businessName || workspaceUser?.name}
            {!canEditWorkspace ? ` · ${t.readOnlyMode}` : ''}
          </p>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              aria-label={t.scanSku}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <QrCode className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Pull-to-refresh indicator */}
      {pullOffset > 12 && (
        <div
          className="no-print text-center text-xs text-indigo-600 dark:text-indigo-400 font-medium py-1.5"
          style={{ height: `${Math.round(pullOffset * 0.5)}px` }}
        >
          {pullOffset >= 56 ? 'Release to refresh live data' : 'Pull to refresh'}
        </div>
      )}

      {/* Main Scrollable Viewport */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-4 pt-3.5 sm:pt-4 pb-28 overflow-x-hidden">
        <div key={activeTab} className="animate-screen-in">
          {activeTab === 'home' && (
            <HomeScreen
              onOpenScanner={() => setScannerOpen(true)}
              onOpenDispatchStepper={() => setStepperState({ open: true, mode: 'dispatch' })}
              onOpenDailyReturn={() => setStepperState({ open: true, mode: 'return' })}
              refreshSignal={refreshSignal}
            />
          )}
          {activeTab === 'stock' && (
            <StockScreen
              onOpenScanner={() => setScannerOpen(true)}
              focusedProductId={focusedProductId}
              onClearFocus={() => setFocusedProductId(null)}
              openAddProductSignal={addProductSignal}
              refreshSignal={refreshSignal}
            />
          )}
          {activeTab === 'orders' && (
            <OrdersScreen
              onOpenDailyDispatch={() => setStepperState({ open: true, mode: 'dispatch' })}
              openAddOrderSignal={addOrderSignal}
              refreshSignal={refreshSignal}
            />
          )}
          {activeTab === 'returns' && (
            <ReturnsScreen
              onOpenScanner={() => setScannerOpen(true)}
              onOpenDailyReturn={() => setStepperState({ open: true, mode: 'return' })}
              focusedHoldId={focusedHoldId}
              onClearFocus={() => setFocusedHoldId(null)}
              refreshSignal={refreshSignal}
            />
          )}
          {activeTab === 'bank' && (
            <BankScreen
              openAddExpenseSignal={addExpenseSignal}
              openAddSettlementSignal={addSettlementSignal}
              refreshSignal={refreshSignal}
            />
          )}
          {activeTab === 'more' && <MoreScreen />}
        </div>
      </main>

      {/* Floating Quick-Action "+" Button */}
      {canEditWorkspace && (
        <button
          type="button"
          onClick={() => setFabOpen(true)}
          aria-label="Quick Actions"
          className="no-print fixed right-3.5 bottom-[72px] z-30 w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white shadow-lg shadow-indigo-600/35 flex items-center justify-center active:scale-90 transition-all"
        >
          <Plus className="w-6 h-6" />
        </button>
      )}

      {/* Native Bottom Navigation Tabs */}
      <nav
        aria-label="Primary Tabs"
        className="no-print fixed bottom-0 left-0 right-0 z-40 bg-white/85 dark:bg-[#0B111E]/90 backdrop-blur-lg border-t border-indigo-100/80 dark:border-slate-800 pb-safe"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-6 h-[60px]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`relative min-w-0 flex flex-col items-center justify-center gap-0.5 min-h-[44px] active:scale-95 transition-all ${
                  active
                    ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 w-7 h-0.5 rounded-full bg-gradient-to-r from-indigo-600 to-blue-500"
                  />
                )}
                <span
                  className={`px-2.5 py-0.5 rounded-xl transition-colors ${
                    active ? 'bg-indigo-50 dark:bg-indigo-950/60' : ''
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                </span>
                <span className="text-[10px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full px-0.5">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Floating Action Bottom Sheet */}
      <BottomSheet
        open={fabOpen}
        onClose={() => setFabOpen(false)}
        title="Quick Seller Actions"
        subtitle="Thumb-friendly shortcuts"
      >
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setFabOpen(false);
              setStepperState({ open: true, mode: 'dispatch' });
            }}
            className="min-h-[56px] p-3 rounded-2xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-2.5 text-left"
          >
            <PackageCheck className="w-5 h-5 shrink-0" />
            <span>{t.quickDispatch}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFabOpen(false);
              setStepperState({ open: true, mode: 'return' });
            }}
            className="min-h-[56px] p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-semibold flex items-center gap-2.5 text-left"
          >
            <RotateCcw className="w-5 h-5 text-amber-500 shrink-0" />
            <span>{t.quickReturn}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFabOpen(false);
              setScannerOpen(true);
            }}
            className="min-h-[56px] p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-semibold flex items-center gap-2.5 text-left"
          >
            <QrCode className="w-5 h-5 text-indigo-500 shrink-0" />
            <span>{t.scanSku}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFabOpen(false);
              setActiveTab('stock');
              setAddProductSignal((s) => s + 1);
            }}
            className="min-h-[56px] p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-semibold flex items-center gap-2.5 text-left"
          >
            <Boxes className="w-5 h-5 text-emerald-500 shrink-0" />
            <span>{t.addProduct}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFabOpen(false);
              setActiveTab('orders');
              setAddOrderSignal((s) => s + 1);
            }}
            className="min-h-[56px] p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-semibold flex items-center gap-2.5 text-left"
          >
            <ShoppingBag className="w-5 h-5 text-indigo-500 shrink-0" />
            <span>{t.addOrder}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFabOpen(false);
              setActiveTab('bank');
              setAddSettlementSignal((s) => s + 1);
            }}
            className="min-h-[56px] p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-semibold flex items-center gap-2.5 text-left"
          >
            <CreditCard className="w-5 h-5 text-emerald-500 shrink-0" />
            <span>{t.addSettlement}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFabOpen(false);
              setActiveTab('bank');
              setAddExpenseSignal((s) => s + 1);
            }}
            className="col-span-2 min-h-[52px] p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-semibold flex items-center justify-center gap-2"
          >
            <Receipt className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{t.addExpense}</span>
          </button>
        </div>
      </BottomSheet>

      {/* Camera Barcode / QR Scanner Sheet */}
      <BarcodeScannerSheet
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onSelectProduct={(prod) => {
          setFocusedProductId(prod._id);
          setActiveTab('stock');
        }}
        onSelectReturnHold={(hold) => {
          setFocusedHoldId(hold._id);
          setActiveTab('returns');
        }}
      />

      {/* Quick Daily Dispatch / Return Stepper */}
      <DailyDispatchSheet
        open={stepperState.open}
        mode={stepperState.mode}
        onClose={() => setStepperState((s) => ({ ...s, open: false }))}
        onSuccess={() => setRefreshSignal((s) => s + 1)}
      />
    </div>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F7F8FA] dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
          <div className="max-w-sm w-full p-5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-3 text-center">
            <h1 className="text-base font-bold">Something went wrong</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-indigo-600 text-white text-xs font-semibold"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <MainShell />
      </AppProvider>
    </AppErrorBoundary>
  );
}
