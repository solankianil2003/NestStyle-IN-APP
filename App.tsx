import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, type NavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  Boxes,
  CreditCard,
  Home,
  Menu,
  Moon,
  QrCode,
  RotateCcw,
  ShoppingBag,
  Sun,
} from 'lucide-react-native';
import { BarcodeScannerModal } from './src/components/BarcodeScannerModal';
import { DailyDispatchModal } from './src/components/DailyDispatchModal';
import { AppProvider, useApp } from './src/context/AppContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { BankScreen } from './src/screens/BankScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { ReturnsScreen } from './src/screens/ReturnsScreen';
import { StockScreen } from './src/screens/StockScreen';

const Tab = createBottomTabNavigator();

function RootNavigator() {
  const {
    token,
    authLoading,
    theme,
    colors,
    toggleTheme,
    toast,
    triggerGlobalRefresh,
    t,
  } = useApp();

  const navRef = useRef<NavigationContainerRef<Record<string, undefined>>>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [stepperState, setStepperState] = useState<{
    open: boolean;
    mode: 'dispatch' | 'return';
  }>({ open: false, mode: 'dispatch' });
  const [focusedProductId, setFocusedProductId] = useState<string | null>(null);
  const [focusedHoldId, setFocusedHoldId] = useState<string | null>(null);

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
          <NavigationContainer ref={navRef}>
            <Tab.Navigator
              screenOptions={{
                headerStyle: { backgroundColor: colors.card },
                headerTitleStyle: { fontWeight: '800', fontSize: 17 },
                headerTintColor: colors.text,
                tabBarStyle: {
                  backgroundColor: colors.card,
                  borderTopColor: colors.border,
                  height: 62,
                  paddingBottom: 6,
                  paddingTop: 4,
                },
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.muted,
                headerRight: () => (
                  <View style={styles.headerRight}>
                    <Pressable onPress={() => setScannerOpen(true)} hitSlop={8} style={styles.headerBtn}>
                      <QrCode size={18} color={colors.text} />
                    </Pressable>
                    <Pressable onPress={toggleTheme} hitSlop={8} style={styles.headerBtn}>
                      {theme === 'dark' ? (
                        <Sun size={18} color="#FBBF24" />
                      ) : (
                        <Moon size={18} color={colors.text} />
                      )}
                    </Pressable>
                  </View>
                ),
              }}
            >
              <Tab.Screen
                name="HomeTab"
                options={{
                  title: t.tabHome,
                  tabBarLabel: t.tabHome,
                  tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
                }}
              >
                {() => (
                  <HomeScreen
                    onOpenScanner={() => setScannerOpen(true)}
                    onOpenDispatch={() => setStepperState({ open: true, mode: 'dispatch' })}
                    onOpenReturn={() => setStepperState({ open: true, mode: 'return' })}
                  />
                )}
              </Tab.Screen>

              <Tab.Screen
                name="StockTab"
                options={{
                  title: t.tabStock,
                  tabBarLabel: t.tabStock,
                  tabBarIcon: ({ color, size }) => <Boxes color={color} size={size} />,
                }}
              >
                {() => (
                  <StockScreen
                    onOpenScanner={() => setScannerOpen(true)}
                    focusedProductId={focusedProductId}
                    onClearFocus={() => setFocusedProductId(null)}
                  />
                )}
              </Tab.Screen>

              <Tab.Screen
                name="OrdersTab"
                options={{
                  title: t.tabOrders,
                  tabBarLabel: t.tabOrders,
                  tabBarIcon: ({ color, size }) => <ShoppingBag color={color} size={size} />,
                }}
              >
                {() => (
                  <OrdersScreen
                    onOpenDailyDispatch={() => setStepperState({ open: true, mode: 'dispatch' })}
                  />
                )}
              </Tab.Screen>

              <Tab.Screen
                name="ReturnsTab"
                options={{
                  title: t.tabReturns,
                  tabBarLabel: t.tabReturns,
                  tabBarIcon: ({ color, size }) => <RotateCcw color={color} size={size} />,
                }}
              >
                {() => (
                  <ReturnsScreen
                    onOpenScanner={() => setScannerOpen(true)}
                    onOpenDailyReturn={() => setStepperState({ open: true, mode: 'return' })}
                    focusedHoldId={focusedHoldId}
                    onClearFocus={() => setFocusedHoldId(null)}
                  />
                )}
              </Tab.Screen>

              <Tab.Screen
                name="BankTab"
                component={BankScreen}
                options={{
                  title: t.tabBank,
                  tabBarLabel: t.tabBank,
                  tabBarIcon: ({ color, size }) => <CreditCard color={color} size={size} />,
                }}
              />

              <Tab.Screen
                name="MoreTab"
                component={MoreScreen}
                options={{
                  title: t.tabMore,
                  tabBarLabel: t.tabMore,
                  tabBarIcon: ({ color, size }) => <Menu color={color} size={size} />,
                }}
              />
            </Tab.Navigator>
          </NavigationContainer>

          <BarcodeScannerModal
            visible={scannerOpen}
            onClose={() => setScannerOpen(false)}
            onSelectProduct={(prod) => {
              setFocusedProductId(prod._id);
              navRef.current?.navigate('StockTab');
            }}
            onSelectReturnHold={(hold) => {
              setFocusedHoldId(hold._id);
              navRef.current?.navigate('ReturnsTab');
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
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 14 },
  headerBtn: { padding: 4 },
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
