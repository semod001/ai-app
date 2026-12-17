import { useMemo, useState } from 'react';
import { Download, Edit3, FolderPlus, Plus, Search, Trash2, X } from 'lucide-react';
import { COPY, formatMoney, getCategoryLabel } from '../lib/i18n';
import { GENERATED_PRODUCT_PRESETS } from '../lib/starterCatalog';
import {
  BLUEPRINT_LIMITS,
  roundMoney,
  type CategoryRecord,
  type Language,
  type Product,
  type ProductCategory,
  type StoreProfile,
} from '../types/pos';
import { CategoryModal } from './CategoryModal';
import { ProductThumbnail } from './ProductThumbnail';

export interface ProductFormData {
  id?: string;
  name: string;
  sku: string;
  category: ProductCategory;
  price: number;
  cost: number;
  stock: number;
  imageUrl: string;
  active: boolean;
}

interface InventoryViewProps {
  products: Product[];
  categories: CategoryRecord[];
  store: StoreProfile;
  lang: Language;
  seedingStarter: boolean;
  externalModalOpen?: boolean;
  onCloseExternalModal?: () => void;
  onSaveProduct: (data: ProductFormData) => Promise<Product | undefined | void>;
  onAdjustStock: (product: Product, delta: number) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onAddCategory: (name: string) => Promise<void>;
  onDeleteCategory: (category: CategoryRecord) => Promise<void>;
  onLoadStarterCatalog: () => Promise<void>;
}

export function InventoryView({
  products,
  categories,
  store,
  lang,
  seedingStarter,
  externalModalOpen = false,
  onCloseExternalModal,
  onSaveProduct,
  onAdjustStock,
  onDeleteProduct,
  onAddCategory,
  onDeleteCategory,
  onLoadStarterCatalog,
}: InventoryViewProps) {
  const t = COPY[lang];

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | 'All'>('All');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Beverages');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('25');
  const [imageUrl, setImageUrl] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const isDialogOpen = modalOpen || externalModalOpen;

  const activeCategoryFilter =
    categoryFilter === 'All' || categories.some((c) => c.name === categoryFilter)
      ? categoryFilter
      : 'All';

  const effectiveFormCategory = categories.some((c) => c.name === category)
    ? category
    : (categories[0]?.name ?? 'Other');

  const openCreateModal = () => {
    setEditingId(undefined);
    setName('');
    setSku(`SKU-${Math.floor(100 + Math.random() * 900)}`);
    setCategory(categories[0]?.name ?? 'Other');
    setPrice('');
    setCost('0');
    setStock('25');
    setImageUrl('');
    setActive(true);
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingId(product.id);
    setName(product.name);
    setSku(product.sku);
    setCategory(product.category);
    setPrice(String(product.price));
    setCost(String(product.cost));
    setStock(String(product.stock));
    setImageUrl(product.imageUrl);
    setActive(product.active);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    onCloseExternalModal?.();
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategoryFilter !== 'All' && p.category !== activeCategoryFilter) return false;
      if (lowStockOnly && p.stock > store.lowStockThreshold) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
      );
    });
  }, [products, activeCategoryFilter, lowStockOnly, search, store.lowStockThreshold]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const cleanName = name.trim().slice(0, BLUEPRINT_LIMITS.productNameMax);
    const cleanSku = sku.trim().slice(0, BLUEPRINT_LIMITS.skuMax);
    if (!cleanName || !cleanSku) return;

    setSaving(true);
    try {
      await onSaveProduct({
        id: editingId,
        name: cleanName,
        sku: cleanSku,
        category: effectiveFormCategory,
        price: roundMoney(Math.max(0, Math.min(BLUEPRINT_LIMITS.maxPrice, parseFloat(price) || 0))),
        cost: roundMoney(Math.max(0, Math.min(BLUEPRINT_LIMITS.maxPrice, parseFloat(cost) || 0))),
        stock: Math.floor(Math.max(0, Math.min(BLUEPRINT_LIMITS.maxStock, parseFloat(stock) || 0))),
        imageUrl: imageUrl.trim().slice(0, BLUEPRINT_LIMITS.imageUrlMax),
        active,
      });
      closeModal();
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['SKU', 'Name', 'Category', 'Cost', 'Price', 'Stock', 'Active'];
    const rows = products.map((p) => [
      p.sku,
      `"${p.name.replace(/"/g, '""')}"`,
      p.category,
      p.cost.toFixed(2),
      p.price.toFixed(2),
      String(p.stock),
      p.active ? 'Yes' : 'No',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kadedesk-inventory.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t.inventory.title}</h1>
        <div className="flex flex-wrap items-center gap-2.5">
          {!store.seededDemo && (
            <button
              type="button"
              disabled={seedingStarter}
              onClick={() => void onLoadStarterCatalog()}
              className="px-3.5 py-2 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/60 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {t.register.loadStarter}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCategoryModal(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            {t.inventory.manageCategories}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={products.length === 0}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {t.inventory.exportCsv}
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.inventory.addProduct}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.inventory.searchPlaceholder}
            className="w-full pl-10 pr-4 min-h-[40px] text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto max-w-full">
            {(['All', ...categories.map((c) => c.name)] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCategoryFilter === cat
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {getCategoryLabel(cat, lang)}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setLowStockOnly((prev) => !prev)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              lowStockOnly
                ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {t.inventory.lowStockOnly}
          </button>
        </div>
      </div>

      {/* Product Catalog (Mobile Cards + Desktop Table) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl overflow-hidden">
        {filteredProducts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">{t.inventory.empty}</div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredProducts.map((product) => {
                const isLow = product.stock <= store.lowStockThreshold;
                return (
                  <div key={product.id} className="p-3.5 space-y-3">
                    <div className="flex items-center gap-3">
                      <ProductThumbnail
                        name={product.name}
                        category={product.category}
                        sku={product.sku}
                        imageUrl={product.imageUrl}
                        className="w-12 h-12 rounded-lg shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                          {product.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span className="font-mono">{product.sku}</span>
                          <span aria-hidden="true">·</span>
                          <span>{getCategoryLabel(product.category, lang)}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                          {formatMoney(product.price, store.currency)}
                        </div>
                        <div
                          className={`font-mono text-xs font-semibold ${
                            product.stock === 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : isLow
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {product.stock} {t.register.inStock}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onAdjustStock(product, -1)}
                          disabled={product.stock <= 0}
                          className="min-w-[44px] min-h-[40px] px-2.5 text-xs font-mono font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() => void onAdjustStock(product, 10)}
                          className="min-w-[44px] min-h-[40px] px-2.5 text-xs font-mono font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          +10
                        </button>
                      </div>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(product)}
                          className="min-w-[44px] min-h-[40px] flex items-center justify-center text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                          title={t.inventory.editProduct}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteProduct(product.id)}
                          className="min-w-[44px] min-h-[40px] flex items-center justify-center text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60"
                          title={t.inventory.deleteProduct}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">{t.inventory.colProduct}</th>
                    <th className="py-3 px-4">{t.inventory.colSku}</th>
                    <th className="py-3 px-4">{t.inventory.colCategory}</th>
                    <th className="py-3 px-4 text-right">{t.inventory.colCost}</th>
                    <th className="py-3 px-4 text-right">{t.inventory.colPrice}</th>
                    <th className="py-3 px-4 text-right">{t.inventory.colStock}</th>
                    <th className="py-3 px-4 text-right">{t.inventory.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredProducts.map((product) => {
                    const isLow = product.stock <= store.lowStockThreshold;
                    return (
                      <tr key={product.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-3">
                            <ProductThumbnail
                              name={product.name}
                              category={product.category}
                              sku={product.sku}
                              imageUrl={product.imageUrl}
                              className="w-10 h-10 rounded-md shrink-0 border border-slate-200 dark:border-slate-700"
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[240px]">
                                {product.name}
                              </div>
                              {!product.active && (
                                <div className="text-[11px] text-slate-400 dark:text-slate-500">Hidden from Bill</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {product.sku}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {getCategoryLabel(product.category, lang)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatMoney(product.cost, store.currency)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatMoney(product.price, store.currency)}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void onAdjustStock(product, -1)}
                              disabled={product.stock <= 0}
                              className="w-6 h-6 text-xs font-mono text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                            >
                              -1
                            </button>
                            <span
                              className={`font-mono text-xs font-semibold min-w-[36px] text-center ${
                                product.stock === 0
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : isLow
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {product.stock}
                            </span>
                            <button
                              type="button"
                              onClick={() => void onAdjustStock(product, 10)}
                              className="px-1.5 h-6 text-xs font-mono text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              +10
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(product)}
                              className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                              title={t.inventory.editProduct}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteProduct(product.id)}
                              className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60"
                              title={t.inventory.deleteProduct}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {isDialogOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingId ? t.inventory.editProduct : t.inventory.addProduct}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.inventory.colProduct}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.productNameMax}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.inventory.colSku}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.skuMax}
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-2 font-mono text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      {t.inventory.colCategory}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowCategoryModal(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300"
                    >
                      <FolderPlus className="w-3 h-3" />
                      <span>{t.inventory.manageCategories}</span>
                    </button>
                  </div>
                  <select
                    value={effectiveFormCategory}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {getCategoryLabel(cat.name, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.inventory.colPrice} ({store.currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full px-3 py-2 font-mono text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.inventory.colCost} ({store.currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    className="w-full px-3 py-2 font-mono text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.inventory.colStock}
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full px-3 py-2 font-mono text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.inventory.photoPreset}
                  </label>
                  <select
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="">{t.inventory.noPhoto}</option>
                    {GENERATED_PRODUCT_PRESETS.map((preset) => (
                      <option key={preset.url} value={preset.url}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">{t.inventory.activeForSale}</span>
              </label>
            </div>

            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {t.register.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50"
              >
                {saving ? t.checkout.processing : t.inventory.saveProduct}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Categories Modal */}
      {showCategoryModal && (
        <CategoryModal
          categories={categories}
          products={products}
          lang={lang}
          onClose={() => setShowCategoryModal(false)}
          onAddCategory={onAddCategory}
          onDeleteCategory={onDeleteCategory}
        />
      )}
    </div>
  );
}
