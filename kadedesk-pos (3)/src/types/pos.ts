export type Language = 'en' | 'si';
export type ThemeMode = 'light' | 'dark';
export type CurrencyCode = 'LKR' | 'USD' | 'EUR' | 'GBP';
export type ProductCategory = string;
export type PaymentMethod = 'cash' | 'card' | 'qr';
export type OrderStatus = 'completed' | 'refunded';
export type ActiveTab = 'register' | 'orders' | 'inventory' | 'customers' | 'settings';

export const PRODUCT_CATEGORIES: string[] = [
  'Beverages',
  'Bakery',
  'Pantry',
  'Merch',
  'Other',
];

export const CURRENCIES: CurrencyCode[] = ['LKR', 'USD', 'EUR', 'GBP'];

/**
 * Validation limits synchronized with firebase-blueprint.json and firestore.rules.
 */
export const BLUEPRINT_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  storeNameMax: 80,
  addressMax: 160,
  phoneMax: 32,
  receiptFooterMax: 160,
  storeLogoMax: 16000,
  productNameMax: 80,
  categoryNameMax: 40,
  skuMax: 40,
  imageUrlMax: 300,
  orderNumberMax: 32,
  cashierNameMax: 80,
  customerNameMax: 80,
  itemsSummaryMax: 240,
  noteMax: 200,
  emailMax: 120,
  heldLabelMax: 60,
  maxTaxRate: 50,
  maxLowStockThreshold: 1000,
  maxPrice: 10000000,
  maxStock: 1000000,
  maxQuantity: 10000,
} as const;

export function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface StoreProfile {
  id: string;
  ownerId: string;
  storeName: string;
  address: string;
  phone: string;
  currency: CurrencyCode;
  language: Language;
  taxRate: number;
  lowStockThreshold: number;
  receiptFooter: string;
  logoUrl?: string;
  nextOrderSeq: number;
  seededDemo: boolean;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface Product {
  id: string;
  ownerId: string;
  name: string;
  sku: string;
  category: ProductCategory;
  price: number;
  cost: number;
  stock: number;
  imageUrl: string;
  active: boolean;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface CategoryRecord {
  id: string;
  ownerId: string;
  name: string;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface CartItem {
  lineKey: string;
  productId: string;
  name: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  isCustom?: boolean;
}

export interface OrderRecord {
  id: string;
  ownerId: string;
  orderNumber: string;
  cashierName: string;
  customerId: string;
  customerName: string;
  itemCount: number;
  itemsSummary: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountTendered: number;
  changeDue: number;
  status: OrderStatus;
  note: string;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface OrderItemRecord {
  id: string;
  ownerId: string;
  orderId: string;
  productId: string;
  name: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  createdAt?: Date | null;
}

export interface CustomerRecord {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  email: string;
  visits: number;
  totalSpent: number;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface HeldOrderRecord {
  id: string;
  ownerId: string;
  label: string;
  customerId: string;
  customerName: string;
  discountPercent: number;
  note: string;
  itemCount: number;
  totalPreview: number;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface HeldOrderItemRecord {
  id: string;
  ownerId: string;
  heldOrderId: string;
  productId: string;
  name: string;
  sku: string;
  unitPrice: number;
  quantity: number;
}
