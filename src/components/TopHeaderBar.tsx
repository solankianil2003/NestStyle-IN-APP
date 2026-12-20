import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  Building2,
  Check,
  Globe,
  Lock,
  Moon,
  QrCode,
  Search,
  Sun,
} from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { useApp } from '../context/AppContext';
import { LANGUAGE_LABELS } from '../i18n/translations';
import type {
  DashboardOverview,
  Expense,
  LanguageCode,
  Order,
  Product,
} from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';
import { NativeSheetModal } from './NativeSheetModal';

export type AppRouteTarget =
  | 'DashboardTab'
  | 'InventoryTab'
  | 'OrdersTab'
  | 'FinanceTab'
  | 'MoreTab'
  | 'ReturnQC';

interface TopHeaderBarProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  onOpenScanner: () => void;
  onNavigate: (target: AppRouteTarget, options?: { productId?: string }) => void;
}

export function TopHeaderBar({
  title,
  showBack = false,
  onBack,
  onOpenScanner,
  onNavigate,
}: TopHeaderBarProps) {
  const insets = useSafeAreaInsets();
  const {
    colors,
    theme,
    toggleTheme,
    language,
    setLanguage,
    t,
    user,
    workspaceUser,
    workspaceRole,
    canEditWorkspace,
    sharedWorkspaces,
    activeWorkspaceId,
    switchWorkspace,
    refreshSignal,
  } = useApp();

  const [alerts, setAlerts] = useState<DashboardOverview['alerts'] | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchData, setSearchData] = useState<{
    products: Product[];
    orders: Order[];
    expenses: Expense[];
  }>({ products: [], orders: [], expenses: [] });

  const loadHeaderAlerts = useCallback(async () => {
    try {
      const res = await apiRequest<DashboardOverview>('/api/dashboard/overview?period=30d');
      setAlerts(
        res.alerts || {
          lowStockPackaging: 0,
          lowStockProducts: 0,
          returnQcHoldQty: res.metrics?.returnQcHoldQty || 0,
          pendingReceivable: res.metrics?.pendingReceivable || 0,
          unsettledDeliveredCount: res.metrics?.unsettledDeliveredCount || 0,
        }
      );
    } catch {
      // Keep header resilient if offline
    }
  }, []);

  useEffect(() => {
    loadHeaderAlerts();
  }, [loadHeaderAlerts, activeWorkspaceId, refreshSignal]);

  useEffect(() => {
    if (!searchOpen) return;
    setSearchLoading(true);
    Promise.all([
      apiRequest<{ products: Product[] }>('/api/products').catch(() => ({ products: [] })),
      apiRequest<{ orders: Order[] }>('/api/orders?limit=80').catch(() => ({ orders: [] })),
      apiRequest<{ expenses: Expense[] }>('/api/expenses?limit=60').catch(() => ({ expenses: [] })),
    ])
      .then(([pRes, oRes, eRes]) => {
        setSearchData({
          products: pRes.products || [],
          orders: oRes.orders || [],
          expenses: eRes.expenses || [],
        });
      })
      .finally(() => setSearchLoading(false));
  }, [searchOpen]);

  const badgeCount =
    (alerts?.returnQcHoldQty || 0) +
    (alerts?.lowStockProducts || 0) +
    (alerts?.lowStockPackaging || 0) +
    ((alerts?.unsettledDeliveredCount || 0) > 0 ? 1 : 0);

  const shopLabel =
    workspaceUser?.brandName ||
    workspaceUser?.businessName ||
    user?.brandName ||
    user?.businessName ||
    'NestStyle';

  const navShortcuts: Array<{ label: string; subtitle: string; target: AppRouteTarget }> = [
    { label: t.tabDashboard, subtitle: 'Overview, Alerts & Calculator', target: 'DashboardTab' },
    { label: t.tabInventory, subtitle: 'Products, Packaging, Recipes & History', target: 'InventoryTab' },
    { label: t.tabOrders, subtitle: 'Daily Dispatch, Returns & CSV Import', target: 'OrdersTab' },
    { label: t.returnQc, subtitle: 'Pending QC, Needs Wash, Damaged & Restocked', target: 'ReturnQC' },
    { label: t.tabFinance, subtitle: 'Expenses, Settlements, Supplier Khata & GST', target: 'FinanceTab' },
    { label: t.settings, subtitle: 'Profile, Team Sharing, Backup & Guide', target: 'MoreTab' },
  ];

  const q = searchQuery.trim().toLowerCase();
  const matchedNav = useMemo(
    () =>
      !q
        ? navShortcuts.slice(0, 4)
        : navShortcuts.filter(
            (n) =>
              n.label.toLowerCase().includes(q) || n.subtitle.toLowerCase().includes(q)
          ),
    [q]
  );

  const matchedProducts = useMemo(() => {
    if (!q) return searchData.products.slice(0, 4);
    return searchData.products
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          p.variants.some((v) => v.sku.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [q, searchData.products]);

  const matchedOrders = useMemo(() => {
    if (!q) return searchData.orders.slice(0, 3);
    return searchData.orders
      .filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.platform.toLowerCase().includes(q) ||
          o.items.some(
            (it) =>
              it.sku.toLowerCase().includes(q) || it.productTitle.toLowerCase().includes(q)
          )
      )
      .slice(0, 6);
  }, [q, searchData.orders]);

  const matchedExpenses = useMemo(() => {
    if (!q) return [];
    return searchData.expenses
      .filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          (e.vendorName || '').toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [q, searchData.expenses]);

  return (
    <View
      style={[
        styles.wrap,
        {
          paddingTop: insets.top + 6,
          backgroundColor: colors.card,
          borderBottomColor: colors.border,
        },
      ]}
    >
      <View style={styles.bar}>
        <View style={styles.leftRow}>
          {showBack && onBack ? (
            <Pressable
              onPress={onBack}
              hitSlop={8}
              style={[styles.iconBtn, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
            >
              <ArrowLeft size={18} color={colors.text} />
            </Pressable>
          ) : (
            <View style={[styles.brandBadge, { backgroundColor: colors.primary }]}>
              <Text style={styles.brandBadgeText}>{shopLabel.slice(0, 1).toUpperCase()}</Text>
            </View>
          )}

          <Pressable
            onPress={() => setShopOpen(true)}
            style={styles.titleBlock}
            hitSlop={6}
          >
            <Text style={[styles.titleText, { color: colors.text }]} numberOfLines={1}>
              {title || shopLabel}
            </Text>
            <View style={styles.subRow}>
              <Text style={[styles.subText, { color: colors.muted }]} numberOfLines={1}>
                {activeWorkspaceId ? 'Partner Shop' : workspaceUser?.businessName || 'Primary Shop'}
                {sharedWorkspaces.length > 0 ? ' ▾' : ''}
              </Text>
            </View>
          </Pressable>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => setSearchOpen(true)}
            hitSlop={6}
            style={[styles.iconBtn, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <Search size={17} color={colors.text} />
          </Pressable>

          <Pressable
            onPress={onOpenScanner}
            hitSlop={6}
            style={[styles.iconBtn, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <QrCode size={17} color={colors.text} />
          </Pressable>

          <Pressable
            onPress={() => setNotifOpen(true)}
            hitSlop={6}
            style={[styles.iconBtn, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <Bell size={17} color={colors.text} />
            {badgeCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: colors.danger }]}>
                <Text style={styles.badgeText}>{badgeCount > 99 ? '99+' : badgeCount}</Text>
              </View>
            ) : null}
          </Pressable>

          <Pressable
            onPress={() => setLangOpen(true)}
            hitSlop={6}
            style={[styles.langBtn, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <Globe size={14} color={colors.primary} />
            <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
              {language.toUpperCase()}
            </Text>
          </Pressable>

          <Pressable
            onPress={toggleTheme}
            hitSlop={6}
            style={[styles.iconBtn, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            {theme === 'dark' ? (
              <Sun size={17} color="#FBBF24" />
            ) : (
              <Moon size={17} color={colors.text} />
            )}
          </Pressable>
        </View>
      </View>

      {!canEditWorkspace || workspaceRole === 'partner-read' ? (
        <View style={[styles.readOnlyBanner, { backgroundColor: colors.warningSoft, borderTopColor: colors.border }]}>
          <Lock size={13} color={colors.warning} />
          <Text style={{ color: colors.warning, fontSize: 11, fontWeight: '700', flex: 1 }}>
            {t.readOnlyMode} — Editing & deletions are disabled for this partner shop.
          </Text>
        </View>
      ) : null}

      {/* Notifications Sheet */}
      <NativeSheetModal
        visible={notifOpen}
        onClose={() => setNotifOpen(false)}
        title={t.notifications}
        subtitle="Actionable alerts across inventory, returns & payouts"
      >
        <Pressable
          onPress={() => {
            setNotifOpen(false);
            onNavigate('ReturnQC');
          }}
          style={[styles.alertCard, { backgroundColor: colors.warningSoft, borderColor: colors.border }]}
        >
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
            Return QC Awaiting Inspection: {alerts?.returnQcHoldQty || 0} pcs
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
            Inspect Pending QC & Needs Wash units before restocking to sellable inventory.
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setNotifOpen(false);
            onNavigate('InventoryTab');
          }}
          style={[styles.alertCard, { backgroundColor: colors.dangerSoft, borderColor: colors.border }]}
        >
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
            Low Stock SKUs: {alerts?.lowStockProducts || 0} · Low Packaging: {alerts?.lowStockPackaging || 0}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
            Restock variants or polybags/tapes before dispatching daily orders.
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setNotifOpen(false);
            onNavigate('FinanceTab');
          }}
          style={[styles.alertCard, { backgroundColor: colors.infoSoft, borderColor: colors.border }]}
        >
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
            Unsettled Delivered Orders: {alerts?.unsettledDeliveredCount || 0} ({formatINR(alerts?.pendingReceivable || 0)})
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
            Reconcile delivered orders against marketplace bank payouts.
          </Text>
        </Pressable>
      </NativeSheetModal>

      {/* Quick Search Sheet */}
      <NativeSheetModal
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
        title={t.quickSearch}
        subtitle="Search pages, SKUs, #Order numbers or Expenses"
      >
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Type SKU, #ORD, kurti, tape..."
          placeholderTextColor={colors.muted}
          autoFocus
          style={[
            styles.searchInput,
            { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border },
          ]}
        />

        {searchLoading ? <ActivityIndicator color={colors.primary} style={{ marginVertical: 10 }} /> : null}

        {matchedNav.length > 0 && (
          <View style={styles.searchSection}>
            <Text style={[styles.searchHeading, { color: colors.muted }]}>PAGES</Text>
            {matchedNav.map((item) => (
              <Pressable
                key={item.target}
                onPress={() => {
                  setSearchOpen(false);
                  onNavigate(item.target);
                }}
                style={[styles.searchRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{item.label}</Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>{item.subtitle}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {matchedProducts.length > 0 && (
          <View style={styles.searchSection}>
            <Text style={[styles.searchHeading, { color: colors.muted }]}>DESIGNS & SKUS</Text>
            {matchedProducts.map((p) => (
              <Pressable
                key={p._id}
                onPress={() => {
                  setSearchOpen(false);
                  onNavigate('InventoryTab', { productId: p._id });
                }}
                style={[styles.searchRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{p.title}</Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  {p.totalStock} pcs · {p.variants[0]?.sku || p.category || 'Apparel'}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {matchedOrders.length > 0 && (
          <View style={styles.searchSection}>
            <Text style={[styles.searchHeading, { color: colors.muted }]}>ORDERS</Text>
            {matchedOrders.map((o) => (
              <Pressable
                key={o._id}
                onPress={() => {
                  setSearchOpen(false);
                  onNavigate('OrdersTab');
                }}
                style={[styles.searchRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                  #{o.orderNumber} · {o.platform}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  {o.status} · {formatShortDate(o.orderDate)} · {formatINR(o.financials?.expectedSettlement)}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {matchedExpenses.length > 0 && (
          <View style={styles.searchSection}>
            <Text style={[styles.searchHeading, { color: colors.muted }]}>EXPENSES</Text>
            {matchedExpenses.map((ex) => (
              <Pressable
                key={ex._id}
                onPress={() => {
                  setSearchOpen(false);
                  onNavigate('FinanceTab');
                }}
                style={[styles.searchRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{ex.title}</Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  {ex.category} · {formatINR(ex.amount)}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </NativeSheetModal>

      {/* Shop Switcher Modal */}
      <NativeSheetModal
        visible={shopOpen}
        onClose={() => setShopOpen(false)}
        title={t.switchShop}
        subtitle="Switch between your shop and shared partner workspaces"
      >
        <Pressable
          onPress={() => {
            setShopOpen(false);
            if (activeWorkspaceId) switchWorkspace(null);
          }}
          style={[
            styles.shopRow,
            {
              backgroundColor: !activeWorkspaceId ? colors.primarySoft : colors.cardAlt,
              borderColor: !activeWorkspaceId ? colors.primary : colors.border,
            },
          ]}
        >
          <Building2 size={18} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
              {user?.businessName || user?.brandName || 'My Primary Shop'}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 11 }}>Owner · Full Access</Text>
          </View>
          {!activeWorkspaceId ? <Check size={18} color={colors.primary} /> : null}
        </Pressable>

        {sharedWorkspaces.map((ws) => {
          const active = activeWorkspaceId === ws.ownerId;
          const permLabel =
            ws.role === 'partner-read' || ws.permission === 'read' ? 'Read-Only' : 'Edit Access';
          return (
            <Pressable
              key={ws.ownerId}
              onPress={() => {
                setShopOpen(false);
                if (!active) switchWorkspace(ws.ownerId);
              }}
              style={[
                styles.shopRow,
                {
                  backgroundColor: active ? colors.primarySoft : colors.cardAlt,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Building2 size={18} color={colors.muted} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
                  {ws.businessName || ws.brandName || ws.ownerName || ws.email}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  Partner · {permLabel}
                </Text>
              </View>
              {active ? <Check size={18} color={colors.primary} /> : null}
            </Pressable>
          );
        })}

        {sharedWorkspaces.length === 0 && (
          <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 8 }}>
            No partner shops shared with you yet. Invite or join shops inside Settings → Team & Partner Shops.
          </Text>
        )}
      </NativeSheetModal>

      {/* 11-Language Selector Modal */}
      <NativeSheetModal
        visible={langOpen}
        onClose={() => setLangOpen(false)}
        title="Choose Language (11 Supported)"
        subtitle="Applies instantly across the NestStyle app"
      >
        <ScrollView contentContainerStyle={styles.langGrid}>
          {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => {
            const active = language === code;
            return (
              <Pressable
                key={code}
                onPress={() => {
                  setLanguage(code);
                  setLangOpen(false);
                }}
                style={[
                  styles.langOption,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.cardAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                  {LANGUAGE_LABELS[code]}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>{code.toUpperCase()}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </NativeSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderBottomWidth: 1,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 8,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 16,
  },
  titleBlock: {
    flex: 1,
  },
  titleText: {
    fontSize: 16,
    fontWeight: '800',
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subText: {
    fontSize: 11,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langBtn: {
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  readOnlyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderTopWidth: 1,
  },
  alertCard: {
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  searchSection: {
    gap: 6,
    marginTop: 4,
  },
  searchHeading: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  searchRow: {
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    gap: 2,
  },
  shopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  langOption: {
    width: '48%',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
