import React, { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, type NavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Boxes, CreditCard, Home, Menu, ShoppingBag } from 'lucide-react-native';
import { BarcodeScannerModal } from './src/components/BarcodeScannerModal';
import { DailyDispatchModal } from './src/components/DailyDispatchModal';
import { TopHeaderBar, type AppRouteTarget } from './src/components/TopHeaderBar';
import { AppProvider, useApp } from './src/context/AppContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { BankScreen, type FinanceInnerTab } from './src/screens/BankScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { ReturnsScreen } from './src/screens/ReturnsScreen';
import { StockScreen } from './src/screens/StockScreen';

const Tab = createBottomTabNavigator();

function RootNavigator() {
  const { token, authLoading, theme, colors, toast, triggerGlobalRefresh, t } = useApp();

  const navRef = useRef<NavigationContainerRef<Record<string, undefined>>>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [returnQcOpen, setReturnQcOpen] = useState(false);
  const [stepperState, setStepperState] = useState<{
    open: boolean;
    mode: 'dispatch' | 'return';
  }>({ open: false, mode: 'dispatch' });

  const [focusedProductId, setFocusedProductId] = useState<string | null>(null);
  const [focusedHoldId, setFocusedHoldId] = useState<string | null>(null);
  const [openAddLotSignal, setOpenAddLotSignal] = useState(0);
  const [financeTabTarget, setFinanceTabTarget] = useState<FinanceInnerTab | undefined>(undefined);

  const navigateTarget = (target: AppRouteTarget, options?: { productId?: string }) => {
    if (target === 'ReturnQC') {
      setReturnQcOpen(true);
      return;
    }
    setReturnQcOpen(false);
    if (options?.productId) {
      setFocusedProductId(options.productId);
    }
    navRef.current?.navigate(target);
  };

  if (authLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 10 }}>{t.loading}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      {!token ? (
        <AuthScreen />
      ) : (
        <>
          <TopHeaderBar
            title={returnQcOpen ? t.returnQc : undefined}
            showBack={returnQcOpen}
            onBack={() => setReturnQcOpen(false)}
            onOpenScanner={() => setScannerOpen(true)}
            onNavigate={navigateTarget}
          />

          {returnQcOpen ? (
            <ReturnsScreen
              onOpenDailyReturn={() => setStepperState({ open: true, mode: 'return' })}
              focusedHoldId={focusedHoldId}
              onClearFocus={() => setFocusedHoldId(null)}
            />
          ) : (
            <NavigationContainer ref={navRef}>
              <Tab.Navigator
                screenOptions={{
                  headerShown: false,
                  tabBarStyle: {
                    backgroundColor: colors.card,
                    borderTopColor: colors.border,
                    height: 62,
                    paddingBottom: 6,
                    paddingTop: 4,
                  },
                  tabBarActiveTintColor: colors.primary,
                  tabBarInactiveTintColor: colors.muted,
                }}
              >
                <Tab.Screen
                  name="DashboardTab"
                  options={{
                    tabBarLabel: t.tabDashboard,
                    tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
                  }}
                >
                  {() => (
                    <HomeScreen
                      onOpenDispatch={() => setStepperState({ open: true, mode: 'dispatch' })}
                      onNavigateInventory={(opts) => {
                        if (opts?.openAddLot) setOpenAddLotSignal((s) => s + 1);
                        navRef.current?.navigate('InventoryTab');
                      }}
                      onNavigateOrders={() => navRef.current?.navigate('OrdersTab')}
                      onNavigateReturns={() => setReturnQcOpen(true)}
                      onNavigateFinance={(opts) => {
                        if (opts?.tab) setFinanceTabTarget(opts.tab);
                        navRef.current?.navigate('FinanceTab');
                      }}
                    />
                  )}
                </Tab.Screen>

                <Tab.Screen
                  name="InventoryTab"
                  options={{
                    tabBarLabel: t.tabInventory,
                    tabBarIcon: ({ color, size }) => <Boxes color={color} size={size} />,
                  }}
                >
                  {() => (
                    <StockScreen
                      focusedProductId={focusedProductId}
                      onClearFocus={() => setFocusedProductId(null)}
                      openAddLotSignal={openAddLotSignal}
                    />
                  )}
                </Tab.Screen>

                <Tab.Screen
                  name="OrdersTab"
                  options={{
                    tabBarLabel: t.tabOrders,
                    tabBarIcon: ({ color, size }) => <ShoppingBag color={color} size={size} />,
                  }}
                >
                  {() => (
                    <OrdersScreen
                      onOpenDailyDispatch={() => setStepperState({ open: true, mode: 'dispatch' })}
                      onOpenDailyReturn={() => setStepperState({ open: true, mode: 'return' })}
                      onOpenReturnQc={() => setReturnQcOpen(true)}
                    />
                  )}
                </Tab.Screen>

                <Tab.Screen
                  name="FinanceTab"
                  options={{
                    tabBarLabel: t.tabFinance,
                    tabBarIcon: ({ color, size }) => <CreditCard color={color} size={size} />,
                  }}
                >
                  {() => (
                    <BankScreen
                      initialTab={financeTabTarget}
                      onConsumeInitialTab={() => setFinanceTabTarget(undefined)}
                    />
                  )}
                </Tab.Screen>

                <Tab.Screen
                  name="MoreTab"
                  options={{
                    tabBarLabel: t.tabMore,
                    tabBarIcon: ({ color, size }) => <Menu color={color} size={size} />,
                  }}
                >
                  {() => <MoreScreen onOpenReturnQc={() => setReturnQcOpen(true)} />}
                </Tab.Screen>
              </Tab.Navigator>
            </NavigationContainer>
          )}

          <BarcodeScannerModal
            visible={scannerOpen}
            onClose={() => setScannerOpen(false)}
            onSelectProduct={(prod) => {
              setReturnQcOpen(false);
              setFocusedProductId(prod._id);
              navRef.current?.navigate('InventoryTab');
            }}
            onSelectReturnHold={(hold) => {
              setFocusedHoldId(hold._id);
              setReturnQcOpen(true);
            }}
          />

          <DailyDispatchModal
            visible={stepperState.open}
            mode={stepperState.mode}
            onClose={() => setStepperState((s) => ({ ...s, open: false }))}
            onSuccess={triggerGlobalRefresh}
          />
        </>
      )}

      {toast && (
        <View
          pointerEvents="none"
          style={[
            styles.toast,
            {
              backgroundColor:
                toast.tone === 'error'
                  ? '#E11D48'
                  : toast.tone === 'success'
                  ? '#059669'
                  : '#0F172A',
            },
          ]}
        >
          <Text style={styles.toastText}>{toast.message}</Text>
        </View>
      )}
    </View>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <RootNavigator />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  toast: {
    position: 'absolute',
    bottom: 78,
    left: 16,
    right: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  toastText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', textAlign: 'center' },
});
