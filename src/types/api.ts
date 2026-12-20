export type PlatformType = 'Meesho' | 'Flipkart' | 'Amazon' | 'Offline/Other' | 'Offline' | 'All';

export type OrderStatus =
  | 'Packed/Dispatched'
  | 'Delivered'
  | 'RTO (Courier Return)'
  | 'Customer Return'
  | 'Pending'
  | 'Cancelled'
  | 'Dispatched'
  | 'In Transit'
  | 'RTO';

export type ReturnHoldStatus = 'Pending QC' | 'Needs Wash' | 'Restocked' | 'Damaged';

export type LanguageCode =
  | 'en'
  | 'hinglish'
  | 'hi'
  | 'gu'
  | 'mr'
  | 'kn'
  | 'ta'
  | 'te'
  | 'bn'
  | 'pa'
  | 'ml';

export type WorkspaceRole = 'owner' | 'partner-edit' | 'partner-read';

export interface BufferSettings {
  packagingCostPerOrder?: number;
  returnBufferPct?: number;
  targetMarginPct?: number;
}

export interface UserProfile {
  id: string;
  _id?: string;
  name: string;
  email: string;
  businessName?: string;
  brandName?: string;
  gstNumber?: string;
  defaultBufferSettings?: BufferSettings;
  isDemo?: boolean;
  hasRecoveryPin?: boolean;
  createdAt?: string;
}

export interface SharedWorkspace {
  ownerId: string;
  ownerName?: string;
  businessName?: string;
  brandName?: string;
  email?: string;
  role: WorkspaceRole;
  permission?: 'read' | 'edit';
  canEdit?: boolean;
  status?: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
  workspaceUser?: UserProfile;
  workspaceRole: WorkspaceRole;
  canEditWorkspace: boolean;
  sharedWorkspaces: SharedWorkspace[];
}

export interface DashboardMetrics {
  grossOrderProfit: number;
  operatingOverheads: number;
  extraExpenses: number;
  trueNetProfit: number;
  cashflowNet: number;
  hasBankPayouts: boolean;
  bankReceived: number;
  dispatchedGarmentCost: number;
  restockedReturnCost: number;
  netGarmentCostUsed: number;
  packagingUsedCost: number;
  totalDispatchedUnits: number;
  totalDeliveredUnits: number;
  totalReturnedUnits: number;
  totalRevenue: number;
  totalBankReceived: number;
  pendingReceivable: number;
  unsettledDeliveredCount: number;
  totalStockPurchases: number;
  totalGstCollected: number;
  totalGstItc: number;
  totalTdsDeducted: number;
  settlementDeductions: number;
  garmentStockUnits: number;
  garmentStockValue: number;
  packagingStockValue: number;
  totalInventoryValue: number;
  returnQcHoldQty: number;
  pendingQcQty: number;
  washHoldQty: number;
  inTransitCount: number;
}

export interface PlatformPerformance {
  platform: string;
  dispatchedUnits: number;
  deliveredUnits: number;
  returnUnits: number;
  totalOrders: number;
  deliveredCount: number;
  returnCount: number;
  returnRatePct: number;
  dispatchedGarmentCost: number;
  restockedReturnCost: number;
  garmentCostUsed: number;
  totalPackagingCost: number;
  extraExpenses: number;
  bankReceived: number;
  totalSettlement: number;
  realProfit: number;
  netProfit: number;
}

export interface ProductPerformance {
  productId: string;
  title: string;
  imageUrl?: string;
  category?: string;
  dispatchedUnits: number;
  deliveredUnits: number;
  returnUnits: number;
  returnRatePct: number;
  totalRevenue: number;
  garmentCostUsed: number;
  estimatedProfit: number;
}

export interface DashboardAlerts {
  lowStockPackaging?: number;
  lowStockProducts?: number;
  returnQcHoldQty?: number;
  pendingReceivable?: number;
  unsettledDeliveredCount?: number;
}

export interface DashboardOverview {
  period: string;
  metrics: DashboardMetrics;
  alerts?: DashboardAlerts;
  calculatorDefaults?: BufferSettings;
  setupChecklist?: {
    hasPackaging?: boolean;
    hasProducts?: boolean;
    hasOrders?: boolean;
    hasSettlements?: boolean;
  };
  platformPerformance: PlatformPerformance[];
  productPerformance: ProductPerformance[];
  trendSeries?: Array<{
    date: string;
    ordersCount: number;
    dispatchedUnits: number;
    bankReceived?: number;
    profit?: number;
    netProfit?: number;
  }>;
}

export interface GstSummary {
  month: string;
  availableMonths: string[];
  gstNumber?: string;
  businessName?: string;
  brandName?: string;
  summary: {
    activeOrdersCount: number;
    returnedOrdersCount: number;
    grossSales: number;
    taxableSales: number;
    outputGst: number;
    inputGstItc: number;
    netGstPayable: number;
    bankReceived: number;
    tdsCredit: number;
    purchaseBillsTotal: number;
    totalExpenses: number;
  };
  hsnBreakdown: Array<{
    hsnCode: string;
    gstPct: number;
    units: number;
    grossValue: number;
    taxableValue: number;
    outputGst: number;
    cgst: number;
    sgst: number;
  }>;
  platformSummary: Array<{
    platform: string;
    ordersCount: number;
    grossSales: number;
    bankSettled: number;
    tdsDeducted: number;
  }>;
}

export interface ProductVariant {
  _id: string;
  sku: string;
  color: string;
  size: string;
  costPrice: number;
  stock: number;
  lowStockThreshold: number;
}

export interface ProductLedgerEntry {
  id: string;
  type: string;
  activityType?: string;
  date: string;
  platform?: string;
  activity: string;
  qty: number;
  sublabel?: string;
  sizeBreakdown?: string;
  stockDelta: number;
  qcStatus?: string;
  balanceLeft?: number;
  note?: string;
}

export interface Product {
  _id: string;
  title: string;
  brand?: string;
  category?: string;
  hsnCode?: string;
  gstPct?: number;
  supplierName?: string;
  purchaseDate?: string;
  extraTagPackingCost?: number;
  imageUrl?: string;
  variants: ProductVariant[];
  readyCostPerUnit?: number;
  totalStock: number;
  totalStockValue: number;
  lowStockVariantsCount: number;
  activeHoldCount?: number;
  ledger?: ProductLedgerEntry[];
  createdAt?: string;
}

export interface StockMovement {
  _id: string;
  itemType: string;
  itemName: string;
  color?: string;
  skuOrCategory: string;
  changeType: string;
  productId?: string;
  activityDate: string;
  sizeBreakdown?: string;
  delta: number;
  balanceAfter: number;
  unitCost?: number;
  note?: string;
}

export interface PackagingItem {
  _id: string;
  name: string;
  category: string;
  platform: string;
  unit: string;
  currentStock: number;
  lowStockThreshold: number;
  lastBundleCost?: number;
  lastBundleQty?: number;
  costPerUnit: number;
  notes?: string;
}

export interface PackingRecipe {
  _id: string;
  platform: string;
  name: string;
  isDefaultForPlatform?: boolean;
  items: Array<{
    packagingItem: PackagingItem | string;
    quantityPerOrder: number;
  }>;
}

export interface OrderItem {
  product: string;
  variantId: string;
  sku: string;
  productTitle: string;
  color: string;
  size: string;
  quantity: number;
  unitCostAtSale: number;
  imageUrl?: string;
}

export interface Order {
  _id: string;
  orderNumber: string;
  platform: string;
  orderDate: string;
  customerName?: string;
  customerCity?: string;
  customerState?: string;
  items: OrderItem[];
  status: OrderStatus;
  settlementStatus: string;
  entryMode?: string;
  notes?: string;
  financials: {
    sellingPrice: number;
    expectedSettlement: number;
    actualSettlement: number;
    gstAmount: number;
    productCostTotal: number;
    packagingCostTotal: number;
    returnPenaltyFee: number;
    netProfit: number;
  };
  returnBreakdown?: {
    totalReturnedQty: number;
    goodQty: number;
    damagedQty: number;
  };
}

export interface ReturnHold {
  _id: string;
  product: string;
  variantId: string;
  order?: string | null;
  orderNumber: string;
  platform: string;
  returnType: string;
  returnDate: string;
  sku: string;
  productTitle: string;
  color: string;
  size: string;
  qty: number;
  remainingQty: number;
  unitCost: number;
  sunkPackagingCost?: number;
  returnPenaltyFee?: number;
  status: ReturnHoldStatus;
  resolvedAt?: string | null;
  notes?: string;
}

export interface Expense {
  _id: string;
  title: string;
  category: string;
  platform: string;
  amount: number;
  gstInputCredit: number;
  vendorName?: string;
  invoiceNumber?: string;
  paymentMode: string;
  expenseDate: string;
  notes?: string;
}

export interface Settlement {
  _id: string;
  platform: string;
  settlementRef: string;
  settlementDate: string;
  totalAmount: number;
  tdsDeducted: number;
  adsOrPenaltyDeduction: number;
  linkedOrders: Array<{
    order?: { _id: string; orderNumber: string; platform: string; status: string } | string;
    orderNumber: string;
    settledAmount: number;
  }>;
  notes?: string;
}

export interface SettlementsResponse {
  settlements: Settlement[];
  summary: {
    totalBankReceived: number;
    pendingReceivable: number;
    unsettledDeliveredCount: number;
    totalTdsDeducted: number;
    totalAdsOrPenalty: number;
  };
}

export interface SupplierLedgerEntry {
  id: string;
  rawId: string;
  source: 'expense' | 'khata' | string;
  entryType: 'bill' | 'payment' | 'opening_due';
  title: string;
  category?: string;
  amount: number;
  gstInputCredit?: number;
  date: string;
  paymentMode?: string;
  reference?: string;
  notes?: string;
  deletable: boolean;
}

export interface SupplierSummary {
  supplierKey: string;
  supplierName: string;
  totalPurchases: number;
  totalPaid: number;
  balanceDue: number;
  billCount: number;
  paymentCount: number;
  lastActivityDate: string;
  ledger: SupplierLedgerEntry[];
}

export interface WorkspacePartner {
  _id: string;
  partnerEmail: string;
  partnerName?: string;
  permission?: 'read' | 'edit';
  role?: string;
  status?: string;
  createdAt?: string;
}

export interface WorkspaceSummary {
  workspaceRole: WorkspaceRole;
  canEditWorkspace: boolean;
  partners: WorkspacePartner[];
  sharedWithMe: SharedWorkspace[];
  recordCounts: {
    products: number;
    packagingItems: number;
    packingRecipes: number;
    stockMovements: number;
    orders: number;
    returnHolds: number;
    expenses: number;
    settlements: number;
    supplierPayments: number;
    totalRecords: number;
  };
}
