import { useMemo, useRef, useState } from 'react';
import { Camera, Check, Laptop, LogOut, Moon, RefreshCw, Store, Sun, Trash2 } from 'lucide-react';
import type { KadeDeskBackupPayload } from '../lib/driveBackup';
import { COPY, formatMoney, getCategoryLabel } from '../lib/i18n';
import { DriveBackupCard } from './DriveBackupCard';
import { PWAInstallButton } from './PWAInstallButton';
import {
  BLUEPRINT_LIMITS,
  CURRENCIES,
  clampNumber,
  type CategoryRecord,
  type CurrencyCode,
  type Language,
  type OrderRecord,
  type Product,
  type StoreProfile,
  type ThemeMode,
} from '../types/pos';

async function compressStoreLogo(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'));
      image.src = objectUrl;
    });

    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

    const sizes = [128, 96, 72];
    const qualities = [0.78, 0.64, 0.5];

    for (const targetSize of sizes) {
      const canvas = document.createElement('canvas');
      canvas.width = targetSize;
      canvas.height = targetSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
      ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

      for (const quality of qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length <= BLUEPRINT_LIMITS.storeLogoMax - 500) {
          return dataUrl;
        }
      }
    }

    throw new Error('IMAGE_TOO_LARGE');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface SettingsViewProps {
  store: StoreProfile;
  orders: OrderRecord[];
  products: Product[];
  categories: CategoryRecord[];
  userEmail: string | null;
  lang: Language;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSaveSettings: (payload: {
    storeName: string;
    address: string;
    phone: string;
    currency: CurrencyCode;
    language: Language;
    taxRate: number;
    lowStockThreshold: number;
    receiptFooter: string;
    logoUrl: string;
  }) => Promise<void>;
  onBuildBackupPayload: () => Promise<KadeDeskBackupPayload>;
  onRestoreBackup: (payload: KadeDeskBackupPayload) => Promise<void>;
  onSwitchAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsView({
  store,
  orders,
  products,
  categories,
  userEmail,
  lang,
  theme,
  onToggleTheme,
  onSaveSettings,
  onBuildBackupPayload,
  onRestoreBackup,
  onSwitchAccount,
  onSignOut,
}: SettingsViewProps) {
  const t = COPY[lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [storeName, setStoreName] = useState(store.storeName);
  const [address, setAddress] = useState(store.address);
  const [phone, setPhone] = useState(store.phone);
  const [receiptFooter, setReceiptFooter] = useState(store.receiptFooter);
  const [logoUrl, setLogoUrl] = useState(store.logoUrl ?? '');
  const [logoError, setLogoError] = useState<string | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>(store.currency);
  const [language, setLanguage] = useState<Language>(store.language);
  const [taxRate, setTaxRate] = useState(String(store.taxRate));
  const [lowStockThreshold, setLowStockThreshold] = useState(String(store.lowStockThreshold));
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const inventoryByCategory = useMemo(() => {
    const map = new Map<string, { count: number; value: number }>();
    const orderedCats: string[] = categories.map((c) => c.name);
    for (const cat of orderedCats) {
      map.set(cat, { count: 0, value: 0 });
    }
    for (const p of products) {
      if (!map.has(p.category)) {
        orderedCats.push(p.category);
      }
      const entry = map.get(p.category) ?? { count: 0, value: 0 };
      entry.count += 1;
      entry.value += p.price * p.stock;
      map.set(p.category, entry);
    }
    const maxVal = Math.max(1, ...Array.from(map.values()).map((v) => v.value));
    return orderedCats.map((cat) => {
      const stats = map.get(cat) ?? { count: 0, value: 0 };
      return {
        category: cat,
        label: getCategoryLabel(cat, lang),
        ...stats,
        pct: Math.round((stats.value / maxVal) * 100),
      };
    });
  }, [products, categories, lang]);

  const paymentSummary = useMemo(() => {
    const completed = orders.filter((o) => o.status === 'completed');
    const total = completed.reduce((s, o) => s + o.total, 0);
    return {
      total,
      count: completed.length,
    };
  }, [orders]);

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    try {
      const compressed = await compressStoreLogo(file);
      setLogoUrl(compressed);
    } catch {
      setLogoError(t.settings.logoError);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const cleanName = storeName.trim().slice(0, BLUEPRINT_LIMITS.storeNameMax);
    if (!cleanName) return;

    setSaving(true);
    try {
      await onSaveSettings({
        storeName: cleanName,
        address: address.trim().slice(0, BLUEPRINT_LIMITS.addressMax),
        phone: phone.trim().slice(0, BLUEPRINT_LIMITS.phoneMax),
        receiptFooter: receiptFooter.trim().slice(0, BLUEPRINT_LIMITS.receiptFooterMax),
        logoUrl: logoUrl.trim().slice(0, BLUEPRINT_LIMITS.storeLogoMax),
        currency,
        language,
        taxRate: clampNumber(parseFloat(taxRate) || 0, 0, BLUEPRINT_LIMITS.maxTaxRate),
        lowStockThreshold: Math.floor(
          clampNumber(parseFloat(lowStockThreshold) || 0, 0, BLUEPRINT_LIMITS.maxLowStockThreshold)
        ),
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500';

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t.settings.title}</h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Settings Form */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
        >
          <div className="p-6 space-y-6">
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.settings.storeProfile}
              </h2>

              {/* Store Profile Photo / Logo */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={storeName || store.storeName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Store className="w-7 h-7 text-teal-600 dark:text-teal-400" strokeWidth={1.7} />
                  )}
                </div>

                <div className="flex-1 min-w-[200px] space-y-1.5">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {t.settings.storeLogo}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.settings.logoHint}
                  </p>
                  {logoError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">{logoError}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleLogoFileChange(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>{logoUrl ? t.settings.changeLogo : t.settings.uploadLogo}</span>
                    </button>
                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogoUrl('');
                          setLogoError(null);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t.settings.removeLogo}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.settings.storeName}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.storeNameMax}
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.settings.address}
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.addressMax}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.settings.phone}
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.phoneMax}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.settings.receiptFooter}
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.receiptFooterMax}
                    value={receiptFooter}
                    onChange={(e) => setReceiptFooter(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.settings.localization}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.settings.currency}
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className={`${inputClass} font-mono`}
                  >
                    {CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.settings.language}
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as Language)}
                    className={inputClass}
                  >
                    <option value="en">English</option>
                    <option value="si">සිංහල (Sinhala)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.settings.taxRate}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.1"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.settings.lowStockThreshold}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3">
            <div className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {savedNotice && (
                <span className="inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  {t.settings.saved}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors"
            >
              {saving ? t.checkout.processing : t.settings.saveSettings}
            </button>
          </div>
        </form>

        {/* Right: Appearance, Stock Value, Account & Sync, Drive Backup, Phone App Install */}
        <div className="lg:col-span-5 space-y-5">
          {/* Appearance / Dark Mode Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-6 flex items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2">
                {theme === 'dark' ? (
                  <Moon className="w-4 h-4 text-teal-500 shrink-0" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.settings.darkMode}
                </h2>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.settings.darkModeDesc}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              aria-label={t.settings.darkMode}
              onClick={onToggleTheme}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                theme === 'dark' ? 'bg-teal-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ${
                  theme === 'dark' ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-6 space-y-5">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Stock Valuation by Category
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {paymentSummary.count} orders · {formatMoney(paymentSummary.total, store.currency)}
              </span>
            </div>

            <div className="space-y-3.5">
              {inventoryByCategory.map((row) => (
                <div key={row.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {row.label} ({row.count})
                    </span>
                    <span className="font-mono text-slate-900 dark:text-slate-100">
                      {formatMoney(row.value, store.currency)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full transition-all duration-300"
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Laptop className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.settings.accountSyncTitle}
              </h2>
            </div>
            {userEmail && (
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {t.settings.signedInGmail}
                </span>
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {userEmail}
                </span>
              </div>
            )}
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.settings.multiDeviceDesc}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void onSwitchAccount()}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl sm:rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>{t.settings.switchAccount}</span>
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 rounded-xl sm:rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                <span>{t.auth.signOut}</span>
              </button>
            </div>
          </div>

          <DriveBackupCard
            lang={lang}
            onBuildBackupPayload={onBuildBackupPayload}
            onRestoreBackup={onRestoreBackup}
          />

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-6 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'si' ? 'ජංගම දුරකථන යෙදුම (Mobile App)' : 'Phone Home Screen App'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'si'
                ? 'ඕනෑම වේලාවක ඉක්මනින් විවෘත කිරීමට KadeDesk POS ඔබේ දුරකථනයේ Home Screen එකට එක් කරගන්න.'
                : 'Install KadeDesk POS on your phone home screen for full-screen standalone access at the counter.'}
            </p>
            <PWAInstallButton lang={lang} />
          </div>
        </div>
      </div>
    </div>
  );
}
