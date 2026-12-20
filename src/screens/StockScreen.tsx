import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  Boxes,
  Camera,
  ChevronDown,
  ChevronUp,
  Edit3,
  History,
  Image as ImageIcon,
  Layers,
  Package,
  Plus,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { NativeSheetModal } from '../components/NativeSheetModal';
import { useApp } from '../context/AppContext';
import type {
  PackagingItem,
  PackingRecipe,
  Product,
  ProductVariant,
  StockMovement,
} from '../types/api';
import { formatINR, formatShortDate, todayIsoDate } from '../utils/format';

interface Props {
  focusedProductId: string | null;
  onClearFocus: () => void;
  openAddLotSignal?: number;
}

type InnerTab = 'products' | 'packaging' | 'recipes' | 'history';

const CATEGORIES = [
  'T-Shirts',
  'Kurtis & Ethnic',
  'Jeans & Trousers',
  'Dresses & Co-ords',
  'Shirts',
  'Hoodies & Sweaters',
  'Kids Wear',
  'Apparel',
] as const;

const GST_RATES = [5, 12, 18, 0] as const;
const STANDARD_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'] as const;
const WAIST_SIZES = ['28', '30', '32', '34', '36'] as const;
const COLOR_PRESETS = ['Black', 'Grey', 'Navy', 'Olive', 'Maroon', 'White'] as const;

const PKG_CATEGORIES = [
  'Polybag',
  'Outer Box',
  'Tape',
  'Thank You Card',
  'Barcode Label',
  'Hang Tag',
] as const;
const PKG_PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon'] as const;
const PKG_UNITS = ['pcs', 'rolls', 'meters', 'sheets'] as const;
const RECIPE_PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'] as const;
const LOT_PAYMENT_MODES = ['Bank Transfer', 'UPI', 'Cash', 'Card'] as const;

interface ColorRowDraft {
  key: string;
  color: string;
  costPrice: string;
  sizeQtys: Record<string, string>;
}

export function StockScreen({ focusedProductId, onClearFocus, openAddLotSignal }: Props) {
  const { colors, canEditWorkspace, showToast, refreshSignal, activeWorkspaceId, triggerGlobalRefresh, t } =
    useApp();

  const [innerTab, setInnerTab] = useState<InnerTab>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [packaging, setPackaging] = useState<PackagingItem[]>([]);
  const [recipes, setRecipes] = useState<PackingRecipe[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('All');
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [movementFilter, setMovementFilter] = useState<'All' | 'ProductVariant' | 'PackagingItem'>('All');

  // Product Add/Edit Modal
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pSupplier, setPSupplier] = useState('');
  const [pPurchaseDate, setPPurchaseDate] = useState(todayIsoDate());
  const [pImageUrl, setPImageUrl] = useState('');
  const [pCostPrice, setPCostPrice] = useState('160');
  const [pExtraTagCost, setPExtraTagCost] = useState('6');
  const [pTaxOpen, setPTaxOpen] = useState(false);
  const [pCategory, setPCategory] = useState<string>('Apparel');
  const [pGstPct, setPGstPct] = useState<number>(5);
  const [pHsn, setPHsn] = useState('6103');
  const [pLowThresh, setPLowThresh] = useState('5');
  const [pSizes, setPSizes] = useState<string[]>(['M', 'L', 'XL']);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [colorRows, setColorRows] = useState<ColorRowDraft[]>([]);
  const [savingProd, setSavingProd] = useState(false);

  // Add Lot Modal
  const [lotOpen, setLotOpen] = useState(false);
  const [lotProduct, setLotProduct] = useState<Product | null>(null);
  const [lotDate, setLotDate] = useState(todayIsoDate());
  const [lotSupplier, setLotSupplier] = useState('');
  const [lotCost, setLotCost] = useState('');
  const [lotNotes, setLotNotes] = useState('');
  const [lotRows, setLotRows] = useState<ColorRowDraft[]>([]);
  const [lotLogExpense, setLotLogExpense] = useState(false);
  const [lotInvoice, setLotInvoice] = useState('');
  const [lotGstItc, setLotGstItc] = useState('0');
  const [lotPayMode, setLotPayMode] = useState<string>('Bank Transfer');

  // Stock Adjust Modal
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjMode, setAdjMode] = useState<
    'pkg-bundle' | 'pkg-wastage' | 'variant-restock' | 'variant-adjust'
  >('variant-restock');
  const [adjTargetProduct, setAdjTargetProduct] = useState<Product | null>(null);
  const [adjVariantId, setAdjVariantId] = useState('');
  const [adjPkgItem, setAdjPkgItem] = useState<PackagingItem | null>(null);
  const [adjQty, setAdjQty] = useState('10');
  const [adjBundleCost, setAdjBundleCost] = useState('');
  const [adjNote, setAdjNote] = useState('');

  // Barcode Print Modal
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [barcodeProduct, setBarcodeProduct] = useState<Product | null>(null);
  const [labelFormat, setLabelFormat] = useState<'a4' | 'thermal'>('a4');
  const [labelCounts, setLabelCounts] = useState<Record<string, string>>({});

  // Packaging Add/Edit Modal
  const [pkgOpen, setPkgOpen] = useState(false);
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [pkgName, setPkgName] = useState('');
  const [pkgCategory, setPkgCategory] = useState<string>('Polybag');
  const [pkgPlatform, setPkgPlatform] = useState<string>('All');
  const [pkgUnit, setPkgUnit] = useState<string>('pcs');
  const [pkgBundleQty, setPkgBundleQty] = useState('100');
  const [pkgBundleCost, setPkgBundleCost] = useState('250');
  const [pkgStock, setPkgStock] = useState('100');
  const [pkgLowThresh, setPkgLowThresh] = useState('30');
  const [pkgNotes, setPkgNotes] = useState('');

  // Recipe Add/Edit Modal
  const [recOpen, setRecOpen] = useState(false);
  const [editingRecId, setEditingRecId] = useState<string | null>(null);
  const [recPlatform, setRecPlatform] = useState<string>('Meesho');
  const [recName, setRecName] = useState('');
  const [recDefault, setRecDefault] = useState(true);
  const [recItems, setRecItems] = useState<Array<{ packagingItem: string; quantityPerOrder: string }>>([]);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const movTypeParam =
          movementFilter === 'All' ? '' : `&itemType=${encodeURIComponent(movementFilter)}`;
        const [pRes, pkgRes, recRes, movRes] = await Promise.all([
          apiRequest<{ products: Product[] }>('/api/products'),
          apiRequest<{ items: PackagingItem[] }>('/api/packaging').catch(() => ({ items: [] })),
          apiRequest<{ recipes: PackingRecipe[] }>('/api/packing-recipes').catch(() => ({
            recipes: [],
          })),
          apiRequest<{ movements: StockMovement[] }>(
            `/api/stock-movements?limit=100${movTypeParam}`
          ).catch(() => ({ movements: [] })),
        ]);
        setProducts(pRes.products || []);
        setPackaging(pkgRes.items || []);
        setRecipes(recRes.recipes || []);
        setMovements(movRes.movements || []);
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [movementFilter, showToast]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll, activeWorkspaceId, refreshSignal]);

  useEffect(() => {
    if (focusedProductId) {
      setInnerTab('products');
      setExpandedProductId(focusedProductId);
      onClearFocus();
    }
  }, [focusedProductId, onClearFocus]);

  useEffect(() => {
    if (openAddLotSignal && openAddLotSignal > 0 && products.length > 0 && canEditWorkspace) {
      openLotModal(products[0]);
    }
  }, [openAddLotSignal]);

  // Product stats
  const productKpis = useMemo(() => {
    let units = 0;
    let value = 0;
    let lowAlerts = 0;
    let holdQty = 0;
    products.forEach((p) => {
      units += p.totalStock || 0;
      value += p.totalStockValue || 0;
      lowAlerts += p.lowStockVariantsCount || 0;
      holdQty += p.activeHoldCount || 0;
    });
    return { units, value, designs: products.length, lowAlerts, holdQty };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = catFilter === 'All' || (p.category || 'Apparel') === catFilter;
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.supplierName || '').toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q) || v.color.toLowerCase().includes(q))
      );
    });
  }, [products, search, catFilter]);

  const openAddProduct = () => {
    setEditingProductId(null);
    setPTitle('');
    setPSupplier('');
    setPPurchaseDate(todayIsoDate());
    setPImageUrl('');
    setPCostPrice('160');
    setPExtraTagCost('6');
    setPCategory('Apparel');
    setPGstPct(5);
    setPHsn('6103');
    setPLowThresh('5');
    setPSizes(['M', 'L', 'XL']);
    setColorRows([
      { key: 'c-1', color: 'Black', costPrice: '160', sizeQtys: { M: '10', L: '10', XL: '10' } },
    ]);
    setProdModalOpen(true);
  };

  const openEditProduct = (prod: Product) => {
    setEditingProductId(prod._id);
    setPTitle(prod.title);
    setPSupplier(prod.supplierName || '');
    setPPurchaseDate(prod.purchaseDate ? prod.purchaseDate.slice(0, 10) : todayIsoDate());
    setPImageUrl(prod.imageUrl || '');
    const avgCost = String(prod.variants[0]?.costPrice || 160);
    setPCostPrice(avgCost);
    setPExtraTagCost(String(prod.extraTagPackingCost ?? 6));
    setPCategory(prod.category || 'Apparel');
    setPGstPct(prod.gstPct ?? 5);
    setPHsn(prod.hsnCode || '6103');
    setPLowThresh(String(prod.variants[0]?.lowStockThreshold ?? 5));

    const sizesSet = Array.from(new Set(prod.variants.map((v) => v.size)));
    setPSizes(sizesSet.length > 0 ? sizesSet : ['M', 'L', 'XL']);

    const byColor = new Map<string, ColorRowDraft>();
    prod.variants.forEach((v) => {
      const existing = byColor.get(v.color) || {
        key: `c-${v.color}`,
        color: v.color,
        costPrice: String(v.costPrice || 160),
        sizeQtys: {},
      };
      existing.sizeQtys[v.size] = String(v.stock || 0);
      byColor.set(v.color, existing);
    });
    setColorRows(Array.from(byColor.values()));
    setProdModalOpen(true);
  };

  const pickProductImage = async (fromCamera: boolean) => {
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast('Permission required to select garment photo.', 'error');
        return;
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.7,
          });
      if (res.canceled || !res.assets[0]?.uri) return;
      const manipulated = await ImageManipulator.manipulateAsync(
        res.assets[0].uri,
        [{ resize: { width: 520, height: 520 } }],
        { compress: 0.65, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      if (manipulated.base64) {
        setPImageUrl(`data:image/jpeg;base64,${manipulated.base64}`);
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSaveProduct = async () => {
    if (!pTitle.trim()) {
      showToast('Design title is required.', 'error');
      return;
    }
    const baseSkuPrefix = pTitle
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .slice(0, 8);

    const variants: Array<{
      sku: string;
      color: string;
      size: string;
      costPrice: number;
      stock: number;
      lowStockThreshold: number;
    }> = [];

    colorRows.forEach((cr) => {
      const colName = cr.color.trim() || 'Default';
      const colCode = colName.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 3) || 'CLR';
      const unitCost = Number(cr.costPrice) || Number(pCostPrice) || 0;
      const thresh = Math.max(0, Number(pLowThresh) || 5);
      pSizes.forEach((sz) => {
        const qty = Math.max(0, Math.floor(Number(cr.sizeQtys[sz]) || 0));
        variants.push({
          sku: `${baseSkuPrefix}-${colCode}-${sz.toUpperCase().replace(/\s+/g, '')}`,
          color: colName,
          size: sz,
          costPrice: unitCost,
          stock: qty,
          lowStockThreshold: thresh,
        });
      });
    });

    if (variants.length === 0) {
      showToast('Add at least 1 color and size.', 'error');
      return;
    }

    setSavingProd(true);
    try {
      const payload = {
        title: pTitle.trim(),
        supplierName: pSupplier.trim(),
        purchaseDate: pPurchaseDate.trim() || todayIsoDate(),
        imageUrl: pImageUrl.trim(),
        category: pCategory,
        gstPct: pGstPct,
        hsnCode: pHsn.trim() || '6103',
        extraTagPackingCost: Math.max(0, Number(pExtraTagCost) || 0),
        variants,
      };

      if (editingProductId) {
        await apiRequest(`/api/products/${editingProductId}`, { method: 'PUT', body: payload });
        showToast('Design updated', 'success');
      } else {
        await apiRequest('/api/products', { method: 'POST', body: payload });
        showToast('New design created', 'success');
      }
      setProdModalOpen(false);
      await loadAll(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSavingProd(false);
    }
  };

  const handleDeleteProduct = (prod: Product) => {
    Alert.alert('Delete Design?', `Delete "${prod.title}" and its variants?`, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/products/${prod._id}`, { method: 'DELETE' });
            showToast('Design deleted', 'success');
            await loadAll(true);
            triggerGlobalRefresh();
          } catch (err) {
            showToast((err as Error).message, 'error');
          }
        },
      },
    ]);
  };

  const openLotModal = (prod: Product) => {
    setLotProduct(prod);
    setLotDate(todayIsoDate());
    setLotSupplier(prod.supplierName || '');
    setLotCost(String(prod.variants[0]?.costPrice || 160));
    setLotNotes('');
    setLotLogExpense(false);
    setLotInvoice('');
    setLotGstItc('0');

    const colorsSet = Array.from(new Set(prod.variants.map((v) => v.color)));
    setLotRows(
      colorsSet.map((c) => ({
        key: `lot-${c}`,
        color: c,
        costPrice: String(prod.variants.find((v) => v.color === c)?.costPrice || 160),
        sizeQtys: {},
      }))
    );
    setLotOpen(true);
  };

  const handleSaveLot = async () => {
    if (!lotProduct) return;
    const lotVariants: Array<{
      variantId: string;
      sku: string;
      color: string;
      size: string;
      qty: number;
      costPrice: number;
    }> = [];

    lotRows.forEach((row) => {
      const colCost = Number(row.costPrice) || Number(lotCost) || 0;
      Object.entries(row.sizeQtys).forEach(([sz, rawQty]) => {
        const q = Math.floor(Number(rawQty) || 0);
        if (q > 0) {
          const v = lotProduct.variants.find(
            (item) => item.color === row.color && item.size === sz
          );
          if (v) {
            lotVariants.push({
              variantId: v._id,
              sku: v.sku,
              color: v.color,
              size: v.size,
              qty: q,
              costPrice: colCost,
            });
          }
        }
      });
    });

    if (lotVariants.length === 0) {
      showToast('Enter at least 1 piece received in this lot.', 'error');
      return;
    }

    try {
      await apiRequest(`/api/products/${lotProduct._id}/lots`, {
        method: 'POST',
        body: {
          lotDate: lotDate.trim() || todayIsoDate(),
          supplierName: lotSupplier.trim(),
          costPrice: Number(lotCost) || lotVariants[0].costPrice,
          notes: lotNotes.trim(),
          variants: lotVariants,
          items: lotVariants.map((lv) => ({
            variantId: lv.variantId,
            quantity: lv.qty,
            qty: lv.qty,
            costPrice: lv.costPrice,
          })),
          alsoLogExpense: lotLogExpense,
          invoiceNumber: lotLogExpense ? lotInvoice.trim() : undefined,
          gstInputCredit: lotLogExpense ? Number(lotGstItc) || 0 : 0,
          paymentMode: lotLogExpense ? lotPayMode : undefined,
        },
      });
      showToast('Stock lot received', 'success');
      setLotOpen(false);
      await loadAll(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const openVariantAdjust = (prod: Product, variant: ProductVariant) => {
    setAdjMode('variant-restock');
    setAdjTargetProduct(prod);
    setAdjVariantId(variant._id);
    setAdjPkgItem(null);
    setAdjQty('10');
    setAdjNote('');
    setAdjOpen(true);
  };

  const openPkgAdjust = (pkg: PackagingItem) => {
    setAdjMode('pkg-bundle');
    setAdjPkgItem(pkg);
    setAdjTargetProduct(null);
    setAdjQty(String(pkg.lastBundleQty || 100));
    setAdjBundleCost(String(pkg.lastBundleCost || 250));
    setAdjNote('');
    setAdjOpen(true);
  };

  const handleSaveAdjust = async () => {
    const qtyNum = Math.floor(Number(adjQty) || 0);
    if (qtyNum === 0) {
      showToast('Enter a non-zero quantity.', 'error');
      return;
    }
    try {
      if (adjMode === 'variant-restock' || adjMode === 'variant-adjust') {
        if (!adjTargetProduct || !adjVariantId) return;
        const delta = adjMode === 'variant-restock' ? Math.abs(qtyNum) : qtyNum;
        await apiRequest(
          `/api/products/${adjTargetProduct._id}/variants/${adjVariantId}/stock`,
          {
            method: 'PATCH',
            body: {
              mode: adjMode,
              delta,
              quantity: delta,
              note: adjNote.trim(),
            },
          }
        );
      } else {
        if (!adjPkgItem) return;
        const delta = adjMode === 'pkg-bundle' ? Math.abs(qtyNum) : -Math.abs(qtyNum);
        await apiRequest(`/api/packaging/${adjPkgItem._id}/adjust`, {
          method: 'POST',
          body: {
            mode: adjMode === 'pkg-bundle' ? 'bundle' : 'wastage',
            delta,
            bundleCost: adjMode === 'pkg-bundle' ? Number(adjBundleCost) || 0 : undefined,
            note: adjNote.trim(),
          },
        });
      }
      showToast('Stock adjusted', 'success');
      setAdjOpen(false);
      await loadAll(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const openBarcodePrint = (prod: Product) => {
    setBarcodeProduct(prod);
    const initial: Record<string, string> = {};
    prod.variants.forEach((v) => {
      initial[v._id] = String(Math.max(1, v.stock));
    });
    setLabelCounts(initial);
    setBarcodeOpen(true);
  };

  const handlePrintBarcodes = async () => {
    if (!barcodeProduct) return;
    const stickers: Array<{ sku: string; title: string; color: string; size: string }> = [];
    barcodeProduct.variants.forEach((v) => {
      const cnt = Math.min(200, Math.max(0, Math.floor(Number(labelCounts[v._id]) || 0)));
      for (let i = 0; i < cnt; i += 1) {
        stickers.push({
          sku: v.sku,
          title: barcodeProduct.title,
          color: v.color,
          size: v.size,
        });
      }
    });
    if (stickers.length === 0) {
      showToast('Enter at least 1 sticker count.', 'error');
      return;
    }

    const html =
      labelFormat === 'thermal'
        ? `<html><body style="margin:0;font-family:sans-serif;">${stickers
            .map(
              (s) =>
                `<div style="width:50mm;height:25mm;padding:2mm;box-sizing:border-box;page-break-after:always;border:1px solid #ccc;display:flex;flex-direction:column;justify-content:center;">
                  <div style="font-size:9px;font-weight:700;white-space:nowrap;overflow:hidden;">${s.title}</div>
                  <div style="font-size:12px;font-weight:800;letter-spacing:1px;margin:2px 0;">${s.sku}</div>
                  <div style="font-size:9px;">${s.color} · Size ${s.size}</div>
                </div>`
            )
            .join('')}</body></html>`
        : `<html><body style="font-family:sans-serif;padding:8mm;"><div style="display:flex;flex-wrap:wrap;gap:4mm;">${stickers
            .map(
              (s) =>
                `<div style="width:22%;border:1px dashed #94a3b8;padding:4px;border-radius:4px;">
                  <div style="font-size:8px;font-weight:700;white-space:nowrap;overflow:hidden;">${s.title}</div>
                  <div style="font-size:10px;font-weight:800;margin:2px 0;">${s.sku}</div>
                  <div style="font-size:8px;color:#475569;">${s.color} / ${s.size}</div>
                </div>`
            )
            .join('')}</div></body></html>`;

    try {
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  // Packaging Handlers
  const openPkgModal = (existing?: PackagingItem) => {
    if (existing) {
      setEditingPkgId(existing._id);
      setPkgName(existing.name);
      setPkgCategory(existing.category);
      setPkgPlatform(existing.platform);
      setPkgUnit(existing.unit);
      setPkgBundleQty(String(existing.lastBundleQty || 100));
      setPkgBundleCost(String(existing.lastBundleCost || 0));
      setPkgStock(String(existing.currentStock || 0));
      setPkgLowThresh(String(existing.lowStockThreshold || 20));
      setPkgNotes(existing.notes || '');
    } else {
      setEditingPkgId(null);
      setPkgName('');
      setPkgCategory('Polybag');
      setPkgPlatform('All');
      setPkgUnit('pcs');
      setPkgBundleQty('100');
      setPkgBundleCost('250');
      setPkgStock('100');
      setPkgLowThresh('30');
      setPkgNotes('');
    }
    setPkgOpen(true);
  };

  const handleSavePkg = async () => {
    if (!pkgName.trim()) {
      showToast('Packaging material name is required.', 'error');
      return;
    }
    const qty = Math.max(1, Number(pkgBundleQty) || 1);
    const cost = Math.max(0, Number(pkgBundleCost) || 0);
    const costPerUnit = Number((cost / qty).toFixed(2));
    try {
      const payload = {
        name: pkgName.trim(),
        category: pkgCategory,
        platform: pkgPlatform,
        unit: pkgUnit,
        lastBundleQty: qty,
        lastBundleCost: cost,
        costPerUnit,
        currentStock: Math.max(0, Number(pkgStock) || 0),
        lowStockThreshold: Math.max(0, Number(pkgLowThresh) || 0),
        notes: pkgNotes.trim(),
      };
      if (editingPkgId) {
        await apiRequest(`/api/packaging/${editingPkgId}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/api/packaging', { method: 'POST', body: payload });
      }
      showToast('Packaging item saved', 'success');
      setPkgOpen(false);
      await loadAll(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleStarterKit = async () => {
    try {
      await apiRequest('/api/packaging/starter-kit', { method: 'POST' });
      showToast('Garment packaging starter kit loaded', 'success');
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleAutoRecipes = async () => {
    try {
      await apiRequest('/api/packaging/auto-kits', { method: 'POST' });
      showToast('Platform packing recipes auto-created', 'success');
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const openRecipeModal = (rec?: PackingRecipe) => {
    if (rec) {
      setEditingRecId(rec._id);
      setRecPlatform(rec.platform);
      setRecName(rec.name);
      setRecDefault(Boolean(rec.isDefaultForPlatform));
      setRecItems(
        rec.items.map((it) => ({
          packagingItem:
            typeof it.packagingItem === 'string' ? it.packagingItem : it.packagingItem._id,
          quantityPerOrder: String(it.quantityPerOrder || 1),
        }))
      );
    } else {
      setEditingRecId(null);
      setRecPlatform('Meesho');
      setRecName('');
      setRecDefault(true);
      setRecItems(
        packaging[0] ? [{ packagingItem: packaging[0]._id, quantityPerOrder: '1' }] : []
      );
    }
    setRecOpen(true);
  };

  const handleSaveRecipe = async () => {
    if (!recName.trim()) {
      showToast('Recipe name is required.', 'error');
      return;
    }
    const items = recItems
      .filter((r) => r.packagingItem)
      .map((r) => ({
        packagingItem: r.packagingItem,
        quantityPerOrder: Math.max(0.1, Number(r.quantityPerOrder) || 1),
      }));
    if (items.length === 0) {
      showToast('Add at least 1 packaging material to the recipe.', 'error');
      return;
    }
    try {
      const body = {
        platform: recPlatform,
        name: recName.trim(),
        isDefaultForPlatform: recDefault,
        items,
      };
      if (editingRecId) {
        await apiRequest(`/api/packing-recipes/${editingRecId}`, { method: 'PUT', body });
      } else {
        await apiRequest('/api/packing-recipes', { method: 'POST', body });
      }
      showToast('Packing recipe saved', 'success');
      setRecOpen(false);
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const recipeLiveCost = useMemo(() => {
    return recItems.reduce((sum, r) => {
      const pkg = packaging.find((p) => p._id === r.packagingItem);
      return sum + (pkg?.costPerUnit || 0) * (Number(r.quantityPerOrder) || 0);
    }, 0);
  }, [recItems, packaging]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* 4 Inner Segmented Tabs */}
      <View style={[styles.segWrap, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        {(
          [
            { key: 'products', label: t.products, Icon: Boxes },
            { key: 'packaging', label: t.packaging, Icon: Package },
            { key: 'recipes', label: t.recipes, Icon: Layers },
            { key: 'history', label: t.history, Icon: History },
          ] as const
        ).map(({ key, label, Icon }) => {
          const active = innerTab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setInnerTab(key)}
              style={[
                styles.segTab,
                active && { backgroundColor: colors.primarySoft, borderColor: colors.primary },
              ]}
            >
              <Icon size={14} color={active ? colors.primary : colors.muted} />
              <Text
                style={{
                  color: active ? colors.primary : colors.muted,
                  fontSize: 11,
                  fontWeight: '700',
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAll(true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        {loading && products.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
        ) : null}

        {/* TAB 1: PRODUCTS */}
        {innerTab === 'products' && (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {[
                { label: 'Garment Units', val: String(productKpis.units) },
                { label: 'Stock Cost Value', val: formatINR(productKpis.value) },
                { label: 'Active Designs', val: String(productKpis.designs) },
                { label: 'Low Stock Alerts', val: String(productKpis.lowAlerts) },
                { label: 'Return QC Hold', val: String(productKpis.holdQty) },
              ].map((kpi) => (
                <View
                  key={kpi.label}
                  style={[styles.kpiChip, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>{kpi.label}</Text>
                  <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{kpi.val}</Text>
                </View>
              ))}
            </ScrollView>

            <View style={styles.searchActionRow}>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search title, SKU, color, supplier..."
                placeholderTextColor={colors.muted}
                style={[
                  styles.searchInput,
                  { backgroundColor: colors.card, color: colors.text, borderColor: colors.border },
                ]}
              />
              {canEditWorkspace && (
                <Pressable
                  onPress={openAddProduct}
                  style={[styles.primarySmallBtn, { backgroundColor: colors.primary }]}
                >
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>
                    {t.addDesign}
                  </Text>
                </Pressable>
              )}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {['All', ...CATEGORIES].map((cat) => {
                const active = catFilter === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setCatFilter(cat)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '600' }}>
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {filteredProducts.map((prod) => {
              const expanded = expandedProductId === prod._id;
              return (
                <View
                  key={prod._id}
                  style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Pressable
                    onPress={() => setExpandedProductId(expanded ? null : prod._id)}
                    style={styles.prodTop}
                  >
                    {prod.imageUrl ? (
                      <Image source={{ uri: prod.imageUrl }} style={styles.thumb} />
                    ) : (
                      <View style={[styles.thumbPlaceholder, { backgroundColor: colors.primarySoft }]}>
                        <Boxes size={20} color={colors.primary} />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>
                        {prod.title}
                      </Text>
                      <Text style={{ color: colors.muted, fontSize: 11 }}>
                        {prod.category || 'Apparel'} · HSN {prod.hsnCode || '6103'} · GST {prod.gstPct ?? 5}%
                      </Text>
                      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
                        {prod.totalStock} pcs · {formatINR(prod.totalStockValue)}
                        {prod.lowStockVariantsCount > 0 ? ` · ${prod.lowStockVariantsCount} Low` : ''}
                      </Text>
                    </View>
                    {expanded ? (
                      <ChevronUp size={18} color={colors.muted} />
                    ) : (
                      <ChevronDown size={18} color={colors.muted} />
                    )}
                  </Pressable>

                  {/* Product Action Strip */}
                  <View style={styles.prodActionStrip}>
                    {canEditWorkspace && (
                      <>
                        <Pressable
                          onPress={() => openLotModal(prod)}
                          style={[styles.miniBtn, { backgroundColor: colors.primarySoft }]}
                        >
                          <Plus size={12} color={colors.primary} />
                          <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                            + Lot
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => openEditProduct(prod)}
                          style={[styles.miniBtn, { backgroundColor: colors.cardAlt }]}
                        >
                          <Edit3 size={12} color={colors.text} />
                          <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                            Edit
                          </Text>
                        </Pressable>
                      </>
                    )}
                    <Pressable
                      onPress={() => openBarcodePrint(prod)}
                      style={[styles.miniBtn, { backgroundColor: colors.cardAlt }]}
                    >
                      <Printer size={12} color={colors.text} />
                      <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                        Barcode
                      </Text>
                    </Pressable>
                    {canEditWorkspace && (
                      <Pressable
                        onPress={() => handleDeleteProduct(prod)}
                        style={[styles.miniBtn, { backgroundColor: colors.dangerSoft }]}
                      >
                        <Trash2 size={12} color={colors.danger} />
                      </Pressable>
                    )}
                  </View>

                  {expanded && (
                    <View style={[styles.variantTable, { borderTopColor: colors.border }]}>
                      {prod.variants.map((v) => {
                        const isLow = v.stock <= v.lowStockThreshold;
                        return (
                          <View
                            key={v._id}
                            style={[
                              styles.variantRow,
                              { backgroundColor: colors.cardAlt, borderColor: colors.border },
                            ]}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                                {v.color} / {v.size} · {v.sku}
                              </Text>
                              <Text style={{ color: colors.muted, fontSize: 11 }}>
                                Cost: {formatINR(v.costPrice)} · Alert ≤{v.lowStockThreshold}
                              </Text>
                            </View>
                            <Text
                              style={{
                                color: isLow ? colors.danger : colors.success,
                                fontWeight: '800',
                                fontSize: 13,
                                marginRight: 8,
                              }}
                            >
                              {v.stock} pcs
                            </Text>
                            {canEditWorkspace && (
                              <Pressable
                                onPress={() => openVariantAdjust(prod, v)}
                                style={[styles.stockAdjBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                              >
                                <SlidersHorizontal size={13} color={colors.primary} />
                              </Pressable>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })}
          </>
        )}

        {/* TAB 2: PACKAGING */}
        {innerTab === 'packaging' && (
          <>
            {canEditWorkspace && (
              <View style={styles.pkgBtns}>
                <Pressable
                  onPress={handleStarterKit}
                  style={[styles.outlineBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Sparkles size={14} color={colors.primary} />
                  <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                    {t.starterKit}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleAutoRecipes}
                  style={[styles.outlineBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Layers size={14} color={colors.success} />
                  <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                    {t.autoKits}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => openPkgModal()}
                  style={[styles.outlineBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                >
                  <Plus size={14} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
                    Add
                  </Text>
                </Pressable>
              </View>
            )}

            {packaging.length === 0 ? (
              <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24 }}>{t.noData}</Text>
            ) : (
              packaging.map((item) => {
                const low = item.currentStock <= item.lowStockThreshold;
                return (
                  <View
                    key={item._id}
                    style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>
                          {item.name}
                        </Text>
                        <Text style={{ color: colors.muted, fontSize: 11 }}>
                          {item.category} · {item.platform} · {formatINR(item.costPerUnit)}/{item.unit}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: low ? colors.danger : colors.success,
                          fontSize: 15,
                          fontWeight: '800',
                        }}
                      >
                        {item.currentStock} {item.unit}
                      </Text>
                    </View>
                    {canEditWorkspace && (
                      <View style={styles.prodActionStrip}>
                        <Pressable
                          onPress={() => openPkgAdjust(item)}
                          style={[styles.miniBtn, { backgroundColor: colors.primarySoft }]}
                        >
                          <Plus size={12} color={colors.primary} />
                          <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                            Bundle / Wastage
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => openPkgModal(item)}
                          style={[styles.miniBtn, { backgroundColor: colors.cardAlt }]}
                        >
                          <Edit3 size={12} color={colors.text} />
                          <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                            Edit
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </>
        )}

        {/* TAB 3: RECIPES */}
        {innerTab === 'recipes' && (
          <>
            {canEditWorkspace && (
              <Pressable
                onPress={() => openRecipeModal()}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Plus size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>{t.addRecipe}</Text>
              </Pressable>
            )}

            {recipes.map((rec) => {
              const kitCost = rec.items.reduce((sum, it) => {
                const pkg =
                  typeof it.packagingItem === 'string'
                    ? packaging.find((p) => p._id === it.packagingItem)
                    : it.packagingItem;
                return sum + (pkg?.costPerUnit || 0) * (it.quantityPerOrder || 1);
              }, 0);

              return (
                <View
                  key={rec._id}
                  style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>
                        {rec.name} {rec.isDefaultForPlatform ? '★' : ''}
                      </Text>
                      <Text style={{ color: colors.muted, fontSize: 11 }}>
                        Platform: {rec.platform} · Cost/Order: {formatINR(kitCost)}
                      </Text>
                    </View>
                    {canEditWorkspace && (
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <Pressable
                          onPress={() => openRecipeModal(rec)}
                          style={[styles.miniBtn, { backgroundColor: colors.cardAlt }]}
                        >
                          <Edit3 size={13} color={colors.text} />
                        </Pressable>
                        <Pressable
                          onPress={async () => {
                            try {
                              await apiRequest(`/api/packing-recipes/${rec._id}`, { method: 'DELETE' });
                              showToast('Recipe deleted', 'success');
                              await loadAll(true);
                            } catch (err) {
                              showToast((err as Error).message, 'error');
                            }
                          }}
                          style={[styles.miniBtn, { backgroundColor: colors.dangerSoft }]}
                        >
                          <Trash2 size={13} color={colors.danger} />
                        </Pressable>
                      </View>
                    )}
                  </View>

                  {rec.items.map((it, idx) => {
                    const pkg =
                      typeof it.packagingItem === 'string'
                        ? packaging.find((p) => p._id === it.packagingItem)
                        : it.packagingItem;
                    return (
                      <Text key={idx} style={{ color: colors.muted, fontSize: 12 }}>
                        • {pkg?.name || 'Item'} × {it.quantityPerOrder}
                      </Text>
                    );
                  })}
                </View>
              );
            })}
          </>
        )}

        {/* TAB 4: HISTORY */}
        {innerTab === 'history' && (
          <>
            <View style={styles.chipRow}>
              {(['All', 'ProductVariant', 'PackagingItem'] as const).map((flt) => {
                const active = movementFilter === flt;
                return (
                  <Pressable
                    key={flt}
                    onPress={() => setMovementFilter(flt)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '700' }}>
                      {flt === 'All' ? 'All Ledger' : flt === 'ProductVariant' ? 'Garments' : 'Packaging'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {movements.map((mov) => (
              <View
                key={mov._id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>
                      {mov.itemName} {mov.color ? `(${mov.color})` : ''}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {mov.skuOrCategory} · {mov.changeType} · {formatShortDate(mov.activityDate)}
                    </Text>
                    {mov.sizeBreakdown ? (
                      <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '600' }}>
                        {mov.sizeBreakdown}
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={{
                        color: mov.delta >= 0 ? colors.success : colors.danger,
                        fontWeight: '800',
                        fontSize: 14,
                      }}
                    >
                      {mov.delta >= 0 ? `+${mov.delta}` : mov.delta}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 10 }}>
                      Bal: {mov.balanceAfter}
                    </Text>
                  </View>
                </View>
                {mov.note ? (
                  <Text style={{ color: colors.muted, fontSize: 11 }}>{mov.note}</Text>
                ) : null}
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {/* MODAL 1: ADD / EDIT DESIGN */}
      <NativeSheetModal
        visible={prodModalOpen}
        onClose={() => setProdModalOpen(false)}
        title={editingProductId ? 'Edit Design' : 'Add Product Design'}
        subtitle="Color × Size Matrix, SKU, HSN/GST & Garment Cost"
      >
        <Text style={[styles.label, { color: colors.muted }]}>Design Title *</Text>
        <TextInput
          value={pTitle}
          onChangeText={setPTitle}
          placeholder="e.g. Cotton Oversized Tee"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />

        <View style={styles.rowTwo}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Supplier Name</Text>
            <TextInput
              value={pSupplier}
              onChangeText={setPSupplier}
              placeholder="Tirupur Mills"
              placeholderTextColor={colors.muted}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Purchase Date</Text>
            <TextInput
              value={pPurchaseDate}
              onChangeText={setPPurchaseDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.muted}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
          </View>
        </View>

        <View style={styles.rowTwo}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Base Cost / Pc (₹)</Text>
            <TextInput
              keyboardType="numeric"
              value={pCostPrice}
              onChangeText={setPCostPrice}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Extra Tag/Press (₹)</Text>
            <TextInput
              keyboardType="numeric"
              value={pExtraTagCost}
              onChangeText={setPExtraTagCost}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
          </View>
        </View>

        {/* Image Upload or URL */}
        <Text style={[styles.label, { color: colors.muted }]}>Design Photo</Text>
        <View style={styles.rowTwo}>
          <Pressable
            onPress={() => pickProductImage(false)}
            style={[styles.outlineBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
          >
            <ImageIcon size={14} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Gallery</Text>
          </Pressable>
          <Pressable
            onPress={() => pickProductImage(true)}
            style={[styles.outlineBtn, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <Camera size={14} color={colors.text} />
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Camera</Text>
          </Pressable>
        </View>
        <TextInput
          value={pImageUrl}
          onChangeText={setPImageUrl}
          placeholder="Or paste https:// image URL"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />

        {/* Collapsible Tax & Alert */}
        <Pressable onPress={() => setPTaxOpen((s) => !s)} style={styles.collapseRow}>
          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
            Category, GST %, HSN & Low Stock Threshold
          </Text>
          {pTaxOpen ? <ChevronUp size={16} color={colors.primary} /> : <ChevronDown size={16} color={colors.primary} />}
        </Pressable>
        {pTaxOpen && (
          <View style={{ gap: 8 }}>
            <View style={styles.chipRow}>
              {CATEGORIES.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setPCategory(c)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: pCategory === c ? colors.primary : colors.cardAlt,
                      borderColor: pCategory === c ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: pCategory === c ? '#FFFFFF' : colors.text, fontSize: 11 }}>{c}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.chipRow}>
              {GST_RATES.map((rate) => (
                <Pressable
                  key={rate}
                  onPress={() => setPGstPct(rate)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: pGstPct === rate ? colors.primary : colors.cardAlt,
                      borderColor: pGstPct === rate ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: pGstPct === rate ? '#FFFFFF' : colors.text, fontSize: 11 }}>
                    GST {rate}%
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.rowTwo}>
              <TextInput
                value={pHsn}
                onChangeText={setPHsn}
                placeholder="HSN (6103)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
              />
              <TextInput
                keyboardType="numeric"
                value={pLowThresh}
                onChangeText={setPLowThresh}
                placeholder="Low Threshold (5)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
              />
            </View>
          </View>
        )}

        {/* Size Selector */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[styles.label, { color: colors.muted }]}>Sizes</Text>
          <Pressable onPress={() => setPSizes([...WAIST_SIZES])}>
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
              Use Waist 28-36
            </Text>
          </Pressable>
        </View>
        <View style={styles.chipRow}>
          {STANDARD_SIZES.map((sz) => {
            const active = pSizes.includes(sz);
            return (
              <Pressable
                key={sz}
                onPress={() =>
                  setPSizes((prev) =>
                    prev.includes(sz) ? prev.filter((item) => item !== sz) : [...prev, sz]
                  )
                }
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.cardAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '700' }}>
                  {sz}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.rowTwo}>
          <TextInput
            value={customSizeInput}
            onChangeText={setCustomSizeInput}
            placeholder="Custom size (e.g. 42)"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
          <Pressable
            onPress={() => {
              const s = customSizeInput.trim();
              if (s && !pSizes.includes(s)) setPSizes((prev) => [...prev, s]);
              setCustomSizeInput('');
            }}
            style={[styles.miniBtn, { backgroundColor: colors.primarySoft, paddingHorizontal: 14 }]}
          >
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Add Size</Text>
          </Pressable>
        </View>

        {/* Color × Size Matrix */}
        <Text style={[styles.label, { color: colors.muted }]}>Color × Size Stock Matrix</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {COLOR_PRESETS.map((cp) => (
            <Pressable
              key={cp}
              onPress={() => {
                if (!colorRows.some((r) => r.color.toLowerCase() === cp.toLowerCase())) {
                  setColorRows((prev) => [
                    ...prev,
                    { key: `c-${Date.now()}`, color: cp, costPrice: pCostPrice, sizeQtys: {} },
                  ]);
                }
              }}
              style={[styles.chip, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
            >
              <Text style={{ color: colors.text, fontSize: 11 }}>+ {cp}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {colorRows.map((cr) => (
          <View
            key={cr.key}
            style={[styles.matrixBox, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <View style={styles.rowTwo}>
              <TextInput
                value={cr.color}
                onChangeText={(val) =>
                  setColorRows((prev) =>
                    prev.map((row) => (row.key === cr.key ? { ...row, color: val } : row))
                  )
                }
                placeholder="Color"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1, backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
              />
              <TextInput
                keyboardType="numeric"
                value={cr.costPrice}
                onChangeText={(val) =>
                  setColorRows((prev) =>
                    prev.map((row) => (row.key === cr.key ? { ...row, costPrice: val } : row))
                  )
                }
                placeholder="Cost ₹"
                placeholderTextColor={colors.muted}
                style={[styles.input, { width: 90, backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
              />
              {colorRows.length > 1 && (
                <Pressable
                  onPress={() => setColorRows((prev) => prev.filter((row) => row.key !== cr.key))}
                  style={{ justifyContent: 'center', paddingHorizontal: 6 }}
                >
                  <Trash2 size={16} color={colors.danger} />
                </Pressable>
              )}
            </View>
            <View style={styles.sizeGrid}>
              {pSizes.map((sz) => (
                <View key={sz} style={[styles.sizeCell, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>{sz}</Text>
                  <TextInput
                    keyboardType="numeric"
                    value={cr.sizeQtys[sz] || ''}
                    placeholder="0"
                    placeholderTextColor={colors.muted}
                    onChangeText={(val) =>
                      setColorRows((prev) =>
                        prev.map((row) =>
                          row.key === cr.key
                            ? { ...row, sizeQtys: { ...row.sizeQtys, [sz]: val } }
                            : row
                        )
                      )
                    }
                    style={{ color: colors.text, fontSize: 13, fontWeight: '700', textAlign: 'center', padding: 2 }}
                  />
                </View>
              ))}
            </View>
          </View>
        ))}

        <Pressable
          onPress={handleSaveProduct}
          disabled={savingProd}
          style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: savingProd ? 0.6 : 1 }]}
        >
          <Text style={styles.primaryBtnText}>{savingProd ? 'Saving...' : t.save}</Text>
        </Pressable>
      </NativeSheetModal>

      {/* MODAL 2: ADD LOT */}
      <NativeSheetModal
        visible={lotOpen}
        onClose={() => setLotOpen(false)}
        title={`Add Stock Lot${lotProduct ? `: ${lotProduct.title}` : ''}`}
        subtitle="Receive incoming wholesale lot & optionally log purchase bill"
      >
        <View style={styles.rowTwo}>
          <TextInput
            value={lotDate}
            onChangeText={setLotDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
          <TextInput
            keyboardType="numeric"
            value={lotCost}
            onChangeText={setLotCost}
            placeholder="Lot Cost ₹"
            placeholderTextColor={colors.muted}
            style={[styles.input, { width: 110, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
        </View>
        <TextInput
          value={lotSupplier}
          onChangeText={setLotSupplier}
          placeholder="Supplier / Party Name"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />

        {lotProduct &&
          lotRows.map((row) => {
            const sizesForColor = lotProduct.variants
              .filter((v) => v.color === row.color)
              .map((v) => v.size);
            return (
              <View
                key={row.key}
                style={[styles.matrixBox, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{row.color}</Text>
                <View style={styles.sizeGrid}>
                  {sizesForColor.map((sz) => (
                    <View
                      key={sz}
                      style={[styles.sizeCell, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>{sz}</Text>
                      <TextInput
                        keyboardType="numeric"
                        value={row.sizeQtys[sz] || ''}
                        placeholder="0"
                        placeholderTextColor={colors.muted}
                        onChangeText={(val) =>
                          setLotRows((prev) =>
                            prev.map((r) =>
                              r.key === row.key
                                ? { ...r, sizeQtys: { ...r.sizeQtys, [sz]: val } }
                                : r
                            )
                          )
                        }
                        style={{ color: colors.text, fontSize: 13, fontWeight: '700', textAlign: 'center', padding: 2 }}
                      />
                    </View>
                  ))}
                </View>
              </View>
            );
          })}

        <View style={styles.switchRow}>
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', flex: 1 }}>
            Also Log Purchase Bill in Expenses & Supplier Khata
          </Text>
          <Switch value={lotLogExpense} onValueChange={setLotLogExpense} />
        </View>

        {lotLogExpense && (
          <View style={{ gap: 8 }}>
            <View style={styles.rowTwo}>
              <TextInput
                value={lotInvoice}
                onChangeText={setLotInvoice}
                placeholder="Invoice # (Opt)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
              />
              <TextInput
                keyboardType="numeric"
                value={lotGstItc}
                onChangeText={setLotGstItc}
                placeholder="GST ITC ₹"
                placeholderTextColor={colors.muted}
                style={[styles.input, { width: 110, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
              />
            </View>
            <View style={styles.chipRow}>
              {LOT_PAYMENT_MODES.map((pm) => (
                <Pressable
                  key={pm}
                  onPress={() => setLotPayMode(pm)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: lotPayMode === pm ? colors.primary : colors.cardAlt,
                      borderColor: lotPayMode === pm ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: lotPayMode === pm ? '#FFFFFF' : colors.text, fontSize: 11 }}>
                    {pm}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <TextInput
          value={lotNotes}
          onChangeText={setLotNotes}
          placeholder="Lot notes (optional)"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />

        <Pressable onPress={handleSaveLot} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.primaryBtnText}>Save Stock Lot</Text>
        </Pressable>
      </NativeSheetModal>

      {/* MODAL 3: STOCK ADJUST */}
      <NativeSheetModal
        visible={adjOpen}
        onClose={() => setAdjOpen(false)}
        title="Adjust Stock"
        subtitle={
          adjPkgItem ? `${adjPkgItem.name} (${adjPkgItem.currentStock} ${adjPkgItem.unit})` : adjTargetProduct?.title
        }
      >
        <View style={styles.chipRow}>
          {(adjPkgItem
            ? ([
                { key: 'pkg-bundle', label: 'Add Bundle' },
                { key: 'pkg-wastage', label: 'Log Wastage' },
              ] as const)
            : ([
                { key: 'variant-restock', label: 'Restock (+)' },
                { key: 'variant-adjust', label: 'Manual Delta (+/-)' },
              ] as const)
          ).map((m) => (
            <Pressable
              key={m.key}
              onPress={() => setAdjMode(m.key)}
              style={[
                styles.chip,
                {
                  backgroundColor: adjMode === m.key ? colors.primary : colors.cardAlt,
                  borderColor: adjMode === m.key ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: adjMode === m.key ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                {m.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          keyboardType="numbers-and-punctuation"
          value={adjQty}
          onChangeText={setAdjQty}
          placeholder="Quantity"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />

        {adjMode === 'pkg-bundle' && (
          <TextInput
            keyboardType="numeric"
            value={adjBundleCost}
            onChangeText={setAdjBundleCost}
            placeholder="Bundle Cost (₹)"
            placeholderTextColor={colors.muted}
            style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
          />
        )}

        <TextInput
          value={adjNote}
          onChangeText={setAdjNote}
          placeholder="Reason / Note"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />

        <Pressable onPress={handleSaveAdjust} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.primaryBtnText}>Apply Adjustment</Text>
        </Pressable>
      </NativeSheetModal>

      {/* MODAL 4: BARCODE SKU PRINT */}
      <NativeSheetModal
        visible={barcodeOpen}
        onClose={() => setBarcodeOpen(false)}
        title={`Print SKU Labels${barcodeProduct ? `: ${barcodeProduct.title}` : ''}`}
        subtitle="A4 (40-up) or Thermal 50×25mm sticker PDF"
      >
        <View style={styles.chipRow}>
          {(['a4', 'thermal'] as const).map((fmt) => (
            <Pressable
              key={fmt}
              onPress={() => setLabelFormat(fmt)}
              style={[
                styles.chip,
                {
                  backgroundColor: labelFormat === fmt ? colors.primary : colors.cardAlt,
                  borderColor: labelFormat === fmt ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: labelFormat === fmt ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                {fmt === 'a4' ? 'A4 40-up Sheet' : 'Thermal 50×25mm'}
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => {
              if (!barcodeProduct) return;
              const matched: Record<string, string> = {};
              barcodeProduct.variants.forEach((v) => {
                matched[v._id] = String(Math.max(0, v.stock));
              });
              setLabelCounts(matched);
            }}
            style={[styles.chip, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
          >
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Match Stock</Text>
          </Pressable>
        </View>

        {barcodeProduct?.variants.map((v) => (
          <View
            key={v._id}
            style={[styles.variantRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                {v.color} / {v.size} · {v.sku}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>Stock: {v.stock}</Text>
            </View>
            <TextInput
              keyboardType="numeric"
              value={labelCounts[v._id] || '0'}
              onChangeText={(val) => setLabelCounts((prev) => ({ ...prev, [v._id]: val }))}
              style={[styles.qtyBox, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
            />
          </View>
        ))}

        <Pressable onPress={handlePrintBarcodes} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.primaryBtnText}>Generate & Share Sticker PDF</Text>
        </Pressable>
      </NativeSheetModal>

      {/* MODAL 5: PACKAGING ADD/EDIT */}
      <NativeSheetModal
        visible={pkgOpen}
        onClose={() => setPkgOpen(false)}
        title={editingPkgId ? 'Edit Packaging Material' : 'Add Packaging Material'}
      >
        <TextInput
          value={pkgName}
          onChangeText={setPkgName}
          placeholder="Material Name (e.g. 10x12 Courier Polybag)"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />
        <Text style={[styles.label, { color: colors.muted }]}>Category</Text>
        <View style={styles.chipRow}>
          {PKG_CATEGORIES.map((c) => (
            <Pressable
              key={c}
              onPress={() => setPkgCategory(c)}
              style={[
                styles.chip,
                {
                  backgroundColor: pkgCategory === c ? colors.primary : colors.cardAlt,
                  borderColor: pkgCategory === c ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: pkgCategory === c ? '#FFFFFF' : colors.text, fontSize: 11 }}>{c}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>Platform & Unit</Text>
        <View style={styles.chipRow}>
          {PKG_PLATFORMS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setPkgPlatform(p)}
              style={[
                styles.chip,
                {
                  backgroundColor: pkgPlatform === p ? colors.primarySoft : colors.cardAlt,
                  borderColor: pkgPlatform === p ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: colors.text, fontSize: 11 }}>{p}</Text>
            </Pressable>
          ))}
          {PKG_UNITS.map((u) => (
            <Pressable
              key={u}
              onPress={() => setPkgUnit(u)}
              style={[
                styles.chip,
                {
                  backgroundColor: pkgUnit === u ? colors.primary : colors.cardAlt,
                  borderColor: pkgUnit === u ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: pkgUnit === u ? '#FFFFFF' : colors.text, fontSize: 11 }}>{u}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.rowTwo}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Bundle Qty</Text>
            <TextInput
              keyboardType="numeric"
              value={pkgBundleQty}
              onChangeText={setPkgBundleQty}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Bundle Cost (₹)</Text>
            <TextInput
              keyboardType="numeric"
              value={pkgBundleCost}
              onChangeText={setPkgBundleCost}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
          </View>
        </View>

        <View style={styles.rowTwo}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Current Stock</Text>
            <TextInput
              keyboardType="numeric"
              value={pkgStock}
              onChangeText={setPkgStock}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Low Alert Threshold</Text>
            <TextInput
              keyboardType="numeric"
              value={pkgLowThresh}
              onChangeText={setPkgLowThresh}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
          </View>
        </View>

        <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
          Auto Cost / {pkgUnit}:{' '}
          {formatINR((Number(pkgBundleCost) || 0) / Math.max(1, Number(pkgBundleQty) || 1))}
        </Text>

        <Pressable onPress={handleSavePkg} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.primaryBtnText}>{t.save}</Text>
        </Pressable>
      </NativeSheetModal>

      {/* MODAL 6: PACKING RECIPE */}
      <NativeSheetModal
        visible={recOpen}
        onClose={() => setRecOpen(false)}
        title={editingRecId ? 'Edit Packing Recipe' : 'Add Packing Recipe'}
        subtitle={`Live Kit Cost / Order: ${formatINR(recipeLiveCost)}`}
      >
        <View style={styles.chipRow}>
          {RECIPE_PLATFORMS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setRecPlatform(p)}
              style={[
                styles.chip,
                {
                  backgroundColor: recPlatform === p ? colors.primary : colors.cardAlt,
                  borderColor: recPlatform === p ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: recPlatform === p ? '#FFFFFF' : colors.text, fontSize: 11 }}>{p}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={recName}
          onChangeText={setRecName}
          placeholder="Recipe Name (e.g. Meesho Standard Kit)"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />

        <View style={styles.switchRow}>
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', flex: 1 }}>
            Default Recipe for {recPlatform}
          </Text>
          <Switch value={recDefault} onValueChange={setRecDefault} />
        </View>

        {recItems.map((row, idx) => (
          <View
            key={idx}
            style={[styles.matrixBox, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <View style={styles.chipRow}>
              {packaging.map((p) => (
                <Pressable
                  key={p._id}
                  onPress={() =>
                    setRecItems((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, packagingItem: p._id } : item))
                    )
                  }
                  style={[
                    styles.chip,
                    {
                      backgroundColor: row.packagingItem === p._id ? colors.primarySoft : colors.card,
                      borderColor: row.packagingItem === p._id ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: colors.text, fontSize: 11 }}>{p.name}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.rowTwo}>
              <TextInput
                keyboardType="numeric"
                value={row.quantityPerOrder}
                onChangeText={(val) =>
                  setRecItems((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, quantityPerOrder: val } : item))
                  )
                }
                placeholder="Qty / Order"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1, backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
              />
              {recItems.length > 1 && (
                <Pressable
                  onPress={() => setRecItems((prev) => prev.filter((_, i) => i !== idx))}
                  style={{ justifyContent: 'center', paddingHorizontal: 8 }}
                >
                  <Trash2 size={16} color={colors.danger} />
                </Pressable>
              )}
            </View>
          </View>
        ))}

        {packaging.length > 0 && (
          <Pressable
            onPress={() =>
              setRecItems((prev) => [
                ...prev,
                { packagingItem: packaging[0]._id, quantityPerOrder: '1' },
              ])
            }
            style={[styles.outlineBtn, { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}
          >
            <Plus size={14} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
              Add Material Row
            </Text>
          </Pressable>
        )}

        <Pressable onPress={handleSaveRecipe} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.primaryBtnText}>{t.save}</Text>
        </Pressable>
      </NativeSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  segWrap: { flexDirection: 'row', padding: 8, gap: 6, borderBottomWidth: 1 },
  segTab: {
    flex: 1,
    minHeight: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  container: { padding: 14, paddingBottom: 32, gap: 10 },
  kpiChip: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1, minWidth: 118 },
  searchActionRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchInput: { flex: 1, height: 42, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 13 },
  primarySmallBtn: {
    height: 42,
    paddingHorizontal: 13,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  card: { padding: 13, borderRadius: 16, borderWidth: 1, gap: 10 },
  prodTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 48, height: 48, borderRadius: 12 },
  thumbPlaceholder: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  prodActionStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  variantTable: { borderTopWidth: 1, paddingTop: 10, gap: 6 },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  stockAdjBtn: { width: 32, height: 32, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pkgBtns: { flexDirection: 'row', gap: 8 },
  outlineBtn: {
    flex: 1,
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  label: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  input: { height: 42, borderRadius: 11, borderWidth: 1, paddingHorizontal: 12, fontSize: 13 },
  rowTwo: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  collapseRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  matrixBox: { padding: 10, borderRadius: 12, borderWidth: 1, gap: 8 },
  sizeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sizeCell: { width: '31%', padding: 6, borderRadius: 9, borderWidth: 1, alignItems: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBox: { width: 64, height: 38, borderRadius: 9, borderWidth: 1, textAlign: 'center', fontWeight: '700' },
});
