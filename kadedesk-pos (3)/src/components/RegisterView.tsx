import { useMemo, useState } from 'react';
import {
  Calculator,
  Clock,
  Minus,
  PackagePlus,
  PauseCircle,
  Plus,
  PlusCircle,
  Search,
  ShoppingCart,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { COPY, formatMoney, formatShortDate, getCategoryLabel } from '../lib/i18n';
import {
  BLUEPRINT_LIMITS,
  roundMoney,
  type CartItem,
  type CategoryRecord,
  type CustomerRecord,
  type HeldOrderRecord,
  type Language,
  type PaymentMethod,
  type Product,
  type ProductCategory,
  type StoreProfile,
} from '../types/pos';
import { CalculatorModal } from './CalculatorModal';
import { CheckoutModal } from './CheckoutModal';
import type { CustomerFormData } from './CustomersView';
import { ProductThumbnail } from './ProductThumbnail';

interface RegisterViewProps {
  store: StoreProfile;
  products: Product[];
  categories: CategoryRecord[];
  customers: CustomerRecord[];
  heldOrders: HeldOrderRecord[];
  cart: CartItem[];
  selectedCustomerId: string;
  discountPercent: number;
  lang: Language;
  seedingStarter: boolean;
  onAddToCart: (product: Product, qty?: number) => void;
  onAddCustomItem: (name: string, unitPrice: number, quantity: number) => void;
  onUpdateCartQty: (lineKey: string, delta: number) => void;
  onRemoveCartItem: (lineKey: string) => void;
  onClearCart: () => void;
  onSelectCustomer: (customerId: string) => void;
  onChangeDiscount: (pct: number) => void;
  onHoldOrder: (label: string) => Promise<void>;
  onResumeHeldOrder: (held: HeldOrderRecord) => Promise<void>;
  onDeleteHeldOrder: (heldId: string) => Promise<void>;
  onCompleteSale: (payload: {
    paymentMethod: PaymentMethod;
    amountTendered: number;
    changeDue: number;
    note: string;
  }) => Promise<void>;
  onLoadStarterCatalog: () => Promise<void>;
  onSaveCustomer: (data: CustomerFormData) => Promise<string | undefined>;
  onOpenNewProduct: () => void;
}

export function RegisterView({
  store,
  products,
  categories,
  customers,
  heldOrders,
  cart,
  selectedCustomerId,
  discountPercent,
  lang,
  seedingStarter,
  onAddToCart,
  onAddCustomItem,
  onUpdateCartQty,
  onRemoveCartItem,
  onClearCart,
  onSelectCustomer,
  onChangeDiscount,
  onHoldOrder,
  onResumeHeldOrder,
  onDeleteHeldOrder,
  onCompleteSale,
  onLoadStarterCatalog,
  onSaveCustomer,
  onOpenNewProduct,
}: RegisterViewProps) {
  const t = COPY[lang];

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ProductCategory | 'All'>('All');
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [showHeldModal, setShowHeldModal] = useState(false);
  const [showHoldPrompt, setShowHoldPrompt] = useState(false);
  const [holdLabel, setHoldLabel] = useState('');
  const [holding, setHolding] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);

  // Quick Add Consumer modal state
  const [showAddConsumer, setShowAddConsumer] = useState(false);
  const [consumerName, setConsumerName] = useState('');
  const [consumerPhone, setConsumerPhone] = useState('');
  const [consumerEmail, setConsumerEmail] = useState('');
  const [savingConsumer, setSavingConsumer] = useState(false);

  // Add Item Modal state (Catalog Browser)
  const [showAddItem, setShowAddItem] = useState(false);

  const activeCategoryFilter =
    category === 'All' || categories.some((c) => c.name === category) ? category : 'All';

  const activeProducts = useMemo(
    () => products.filter((p) => p.active),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (activeCategoryFilter !== 'All' && p.category !== activeCategoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, activeCategoryFilter, search]);

  const totalItemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const subtotal = useMemo(
    () =>
      roundMoney(
        cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
      ),
    [cart]
  );
  const discountAmount = useMemo(
    () => roundMoney((subtotal * Math.min(100, Math.max(0, discountPercent))) / 100),
    [subtotal, discountPercent]
  );
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const taxAmount = useMemo(
    () => roundMoney((taxableBase * store.taxRate) / 100),
    [taxableBase, store.taxRate]
  );
  const grandTotal = roundMoney(taxableBase + taxAmount);

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactMatch = activeProducts.find((p) => p.sku.toLowerCase() === q);
    if (exactMatch && exactMatch.stock > 0) {
      onAddToCart(exactMatch);
      setSearch('');
    }
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customName.trim().slice(0, BLUEPRINT_LIMITS.productNameMax);
    const price = roundMoney(parseFloat(customPrice) || 0);
    const qty = Math.max(1, Math.floor(parseFloat(customQty) || 1));
    if (!cleanName || price < 0) return;
    onAddCustomItem(cleanName, price, qty);
    setCustomName('');
    setCustomPrice('');
    setCustomQty('1');
    setShowCustomModal(false);
  };

  const handleHoldSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || holding) return;
    setHolding(true);
    try {
      const label = (holdLabel.trim() || `Ticket #${store.nextOrderSeq}`).slice(
        0,
        BLUEPRINT_LIMITS.heldLabelMax
      );
      await onHoldOrder(label);
      setHoldLabel('');
      setShowHoldPrompt(false);
    } finally {
      setHolding(false);
    }
  };

  const handleCheckoutConfirm = async (payload: {
    paymentMethod: PaymentMethod;
    amountTendered: number;
    changeDue: number;
    note: string;
  }) => {
    setCheckingOut(true);
    try {
      await onCompleteSale(payload);
      setShowCheckout(false);
    } finally {
      setCheckingOut(false);
    }
  };

  const handleQuickAddConsumer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = consumerName.trim().slice(0, BLUEPRINT_LIMITS.customerNameMax);
    if (!cleanName || savingConsumer) return;
    setSavingConsumer(true);
    try {
      const createdId = await onSaveCustomer({
        name: cleanName,
        phone: consumerPhone.trim().slice(0, BLUEPRINT_LIMITS.phoneMax),
        email: consumerEmail.trim().slice(0, BLUEPRINT_LIMITS.emailMax),
      });
      if (createdId) {
        onSelectCustomer(createdId);
      }
      setConsumerName('');
      setConsumerPhone('');
      setConsumerEmail('');
      setShowAddConsumer(false);
    } finally {
      setSavingConsumer(false);
    }
  };

  return (
    <div className="max-w-[780px] mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-3 sm:space-y-4">
      {/* 1st: Consumer Bar (Customer Selector + Add Consumer) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-2.5 sm:px-4 sm:py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex-1 min-w-[170px] flex items-center gap-2 px-2.5 min-h-[42px] rounded-xl sm:rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-700">
          <UserCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          <select
            aria-label={t.receipt.customer}
            value={selectedCustomerId}
            onChange={(e) => onSelectCustomer(e.target.value)}
            className="w-full min-h-[38px] text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 bg-transparent dark:bg-slate-950 focus:outline-none cursor-pointer"
          >
            <option value="">{t.register.walkIn}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.phone ? `· ${c.phone}` : ''}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => setShowAddConsumer(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-600 rounded-xl sm:rounded-lg hover:bg-teal-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4 shrink-0" />
          <span>{t.register.addConsumer}</span>
        </button>
      </div>

      {/* 2nd: Active Bill (Current Ticket / Cart Panel) */}
      <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl flex flex-col overflow-hidden">
        {/* Ticket Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-baseline gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {t.register.ticketTitle}
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              #{store.nextOrderSeq}
            </span>
            {totalItemCount > 0 && (
              <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                ({totalItemCount})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHeldModal(true)}
              className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5" />
              {t.register.heldOrders} ({heldOrders.length})
            </button>
            {cart.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setShowHoldPrompt(true)}
                  title={t.register.hold}
                  className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  <PauseCircle className="w-3.5 h-3.5" />
                  {t.register.hold}
                </button>
                <button
                  type="button"
                  onClick={onClearCart}
                  title={t.register.clear}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Line Items */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[320px] sm:max-h-[400px] overflow-y-auto">
          {cart.length === 0 ? (
            <div className="px-4 py-6 flex items-center justify-center gap-2.5 text-center">
              <ShoppingCart className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0" strokeWidth={1.5} />
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.register.emptyCart}
              </p>
            </div>
          ) : (
            cart.map((item) => (
              <div key={item.lineKey} className="px-4 py-2.5 flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.name}
                  </div>
                  <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {formatMoney(item.unitPrice, store.currency)}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => onUpdateCartQty(item.lineKey, -1)}
                    className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 w-6 text-center">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => onUpdateCartQty(item.lineKey, 1)}
                    className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="text-right shrink-0 min-w-[74px]">
                  <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {formatMoney(item.unitPrice * item.quantity, store.currency)}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveCartItem(item.lineKey)}
                    className="text-[11px] text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 py-0.5"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Totals & Checkout CTA */}
        <div className="p-3.5 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-2.5">
          <div className="flex justify-between items-baseline">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.register.total}</span>
            <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-100">
              {formatMoney(grandTotal, store.currency)}
            </span>
          </div>

          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => setShowCheckout(true)}
            className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-600 rounded-xl sm:rounded-lg hover:bg-teal-700 active:scale-[0.99] disabled:bg-slate-300 dark:disabled:bg-slate-700 dark:disabled:text-slate-500 disabled:cursor-not-allowed transition-all flex items-center justify-between"
          >
            <span>{t.register.charge}</span>
            <span className="font-mono">{formatMoney(grandTotal, store.currency)}</span>
          </button>
        </div>
      </aside>

      {/* 3rd: Calculator & Add Item Buttons */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setShowCalculator(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap"
        >
          <Calculator className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          <span>{t.register.calculator}</span>
        </button>
        <button
          type="button"
          onClick={() => setShowAddItem(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-teal-600 rounded-xl sm:rounded-lg hover:bg-teal-700 active:scale-[0.98] transition-all whitespace-nowrap"
        >
          <PackagePlus className="w-4 h-4 shrink-0" />
          <span>{t.register.addItem}</span>
        </button>
      </div>

      {/* Checkout Modal */}
      {showCheckout && (
        <CheckoutModal
          total={grandTotal}
          currency={store.currency}
          lang={lang}
          initialNote=""
          submitting={checkingOut}
          onClose={() => setShowCheckout(false)}
          onConfirm={handleCheckoutConfirm}
        />
      )}

      {/* Custom Line Item Modal */}
      {showCustomModal && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCustomSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-sm overflow-hidden"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t.register.addCustomTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">{t.register.itemName}</label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.productNameMax}
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">{t.register.price}</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">{t.register.qty}</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="999"
                    value={customQty}
                    onChange={(e) => setCustomQty(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {t.register.cancel}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700"
              >
                {t.register.addToTicket}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hold Ticket Prompt Modal */}
      {showHoldPrompt && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleHoldSubmit(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-sm overflow-hidden"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t.register.hold}</h3>
              <button
                type="button"
                onClick={() => setShowHoldPrompt(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {t.register.holdLabelPrompt}
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.heldLabelMax}
                value={holdLabel}
                onChange={(e) => setHoldLabel(e.target.value)}
                placeholder={`Table / Order #${store.nextOrderSeq}`}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowHoldPrompt(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {t.register.cancel}
              </button>
              <button
                type="submit"
                disabled={holding}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50"
              >
                {t.register.saveHold}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Held Tickets List Modal */}
      {showHeldModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-md overflow-hidden">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t.register.heldModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowHeldModal(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {heldOrders.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.register.noHeld}
                </div>
              ) : (
                heldOrders.map((held) => (
                  <div key={held.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {held.label}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {held.customerName} · {held.itemCount} items ·{' '}
                        {formatShortDate(held.createdAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {formatMoney(held.totalPreview, store.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void onResumeHeldOrder(held);
                          setShowHeldModal(false);
                        }}
                        className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-white bg-teal-600 rounded-lg hover:bg-teal-700"
                      >
                        {t.register.resume}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteHeldOrder(held.id)}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg"
                        title={t.register.delete}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      {/* Quick Add Consumer Modal */}
      {showAddConsumer && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleQuickAddConsumer(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-md overflow-hidden"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t.register.addConsumer}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddConsumer(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.customers.colName}
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.customerNameMax}
                  value={consumerName}
                  onChange={(e) => setConsumerName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.customers.colPhone}
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.phoneMax}
                  value={consumerPhone}
                  onChange={(e) => setConsumerPhone(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.customers.colEmail}
                </label>
                <input
                  type="email"
                  maxLength={BLUEPRINT_LIMITS.emailMax}
                  value={consumerEmail}
                  onChange={(e) => setConsumerEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddConsumer(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {t.register.cancel}
              </button>
              <button
                type="submit"
                disabled={savingConsumer}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50"
              >
                {savingConsumer ? t.checkout.processing : t.customers.saveCustomer}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Item Modal (Browse Catalog) */}
      {showAddItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {t.register.addItem}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddItem(false)}
                aria-label={t.receipt.close}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
              {/* Search & Custom Item */}
              <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={handleBarcodeEnter}
                    placeholder={t.register.searchPlaceholder}
                    className="w-full pl-10 pr-4 min-h-[44px] text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl sm:rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowCustomModal(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl sm:rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
                >
                  <PlusCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  {t.register.customItem}
                </button>
              </div>

              {/* Category Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['All', ...categories.map((c) => c.name)] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      activeCategoryFilter === cat
                        ? 'bg-slate-900 dark:bg-teal-600 text-white'
                        : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {getCategoryLabel(cat, lang)}
                  </button>
                ))}
              </div>

              {/* Catalog Grid or Empty State */}
              {activeProducts.length === 0 ? (
                <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-8 text-center space-y-4">
                  <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {t.register.emptyCatalogTitle}
                  </h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                    {t.register.emptyCatalogDesc}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    {!store.seededDemo && (
                      <button
                        type="button"
                        disabled={seedingStarter}
                        onClick={() => void onLoadStarterCatalog()}
                        className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-white bg-teal-600 rounded-xl sm:rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        {seedingStarter ? t.checkout.processing : t.register.loadStarter}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddItem(false);
                        onOpenNewProduct();
                      }}
                      className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl sm:rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      {t.register.addProduct}
                    </button>
                  </div>
                </div>
                  ) : filteredProducts.length === 0 ? (
                    <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                      {t.inventory.empty}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {filteredProducts.map((product) => {
                        const outOfStock = product.stock <= 0;
                        const lowStock =
                          product.stock > 0 && product.stock <= store.lowStockThreshold;
                        const inCartQty =
                          cart.find((c) => c.productId === product.id && !c.isCustom)
                            ?.quantity ?? 0;

                        return (
                          <button
                            key={product.id}
                            type="button"
                            disabled={outOfStock}
                            onClick={() => onAddToCart(product)}
                            className={`group text-left bg-white dark:bg-slate-950 border rounded-2xl sm:rounded-xl overflow-hidden transition-all duration-150 flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 active:scale-[0.98] ${
                              outOfStock
                                ? 'border-slate-200 dark:border-slate-800 opacity-55 cursor-not-allowed'
                                : inCartQty > 0
                                  ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-600/20 dark:ring-teal-500/30'
                                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <ProductThumbnail
                              name={product.name}
                              category={product.category}
                              sku={product.sku}
                              imageUrl={product.imageUrl}
                              className="w-full aspect-[4/3]"
                            />
                            <div className="p-3 flex-1 flex flex-col justify-between gap-2 w-full">
                              <div className="space-y-1">
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                                  <span
                                    className={
                                      outOfStock
                                        ? 'text-rose-600 dark:text-rose-400 font-medium'
                                        : lowStock
                                          ? 'text-amber-700 dark:text-amber-400 font-medium'
                                          : 'text-slate-500 dark:text-slate-400'
                                    }
                                  >
                                    {outOfStock
                                      ? t.register.outOfStock
                                      : `${product.stock} ${t.register.inStock}`}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono truncate">{product.sku}</span>
                                </div>
                                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                                  {product.name}
                                </div>
                              </div>

                              <div className="flex items-center justify-between pt-1">
                                <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                                  {formatMoney(product.price, store.currency)}
                                </span>
                                {inCartQty > 0 && (
                                  <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400">
                                    ×{inCartQty}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Browse Footer with Ticket Summary & Done */}
                <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3">
                  <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 min-w-0 truncate">
                    <span className="font-semibold">{t.register.ticketTitle}:</span>{' '}
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {totalItemCount} · {formatMoney(grandTotal, store.currency)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddItem(false)}
                    className="min-h-[44px] px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-600 rounded-xl sm:rounded-lg hover:bg-teal-700 whitespace-nowrap shrink-0"
                  >
                    {t.register.done}
                  </button>
                </div>
          </div>
        </div>
      )}

      {/* Quick Item Calculator Modal */}
      {showCalculator && (
        <CalculatorModal
          currency={store.currency}
          lang={lang}
          ticketItemCount={totalItemCount}
          ticketTotal={grandTotal}
          onClose={() => setShowCalculator(false)}
          onAddUnsavedItem={onAddCustomItem}
        />
      )}
    </div>
  );
}
