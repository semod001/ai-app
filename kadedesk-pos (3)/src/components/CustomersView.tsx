import { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { COPY, formatMoney } from '../lib/i18n';
import { BLUEPRINT_LIMITS, type CustomerRecord, type Language, type StoreProfile } from '../types/pos';

export interface CustomerFormData {
  id?: string;
  name: string;
  phone: string;
  email: string;
}

interface CustomersViewProps {
  customers: CustomerRecord[];
  store: StoreProfile;
  lang: Language;
  onSaveCustomer: (data: CustomerFormData) => Promise<unknown>;
  onDeleteCustomer: (customerId: string) => Promise<void>;
  onStartOrderForCustomer: (customerId: string) => void;
}

export function CustomersView({
  customers,
  store,
  lang,
  onSaveCustomer,
  onDeleteCustomer,
  onStartOrderForCustomer,
}: CustomersViewProps) {
  const t = COPY[lang];
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const openCreate = () => {
    setEditingId(undefined);
    setName('');
    setPhone('');
    setEmail('');
    setModalOpen(true);
  };

  const openEdit = (customer: CustomerRecord) => {
    setEditingId(customer.id);
    setName(customer.name);
    setPhone(customer.phone);
    setEmail(customer.email);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, BLUEPRINT_LIMITS.customerNameMax);
    if (!cleanName || saving) return;
    setSaving(true);
    try {
      await onSaveCustomer({
        id: editingId,
        name: cleanName,
        phone: phone.trim().slice(0, BLUEPRINT_LIMITS.phoneMax),
        email: email.trim().slice(0, BLUEPRINT_LIMITS.emailMax),
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t.customers.title}</h1>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          {t.customers.addCustomer}
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.customers.searchPlaceholder}
          className="w-full pl-10 pr-4 min-h-[40px] text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Users className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" strokeWidth={1.5} />
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.customers.empty}</p>
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((customer) => (
                <div key={customer.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {customer.name}
                      </div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {customer.phone || '—'}
                      </div>
                      {customer.email && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{customer.email}</div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                        {formatMoney(customer.totalSpent, store.currency)}
                      </div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {customer.visits} {t.customers.colVisits}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onStartOrderForCustomer(customer.id)}
                      className="flex-1 min-h-[42px] px-3 py-2 text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                    >
                      {t.customers.startOrder}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(customer)}
                      className="min-w-[42px] min-h-[42px] flex items-center justify-center text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteCustomer(customer.id)}
                      className="min-w-[42px] min-h-[42px] flex items-center justify-center text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">{t.customers.colName}</th>
                    <th className="py-3 px-4">{t.customers.colPhone}</th>
                    <th className="py-3 px-4">{t.customers.colEmail}</th>
                    <th className="py-3 px-4 text-right">{t.customers.colVisits}</th>
                    <th className="py-3 px-4 text-right">{t.customers.colSpent}</th>
                    <th className="py-3 px-4 text-right">{t.inventory.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filtered.map((customer) => (
                    <tr key={customer.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {customer.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {customer.phone || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {customer.email || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {customer.visits}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatMoney(customer.totalSpent, store.currency)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onStartOrderForCustomer(customer.id)}
                            className="px-2.5 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                          >
                            {t.customers.startOrder}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(customer)}
                            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteCustomer(customer.id)}
                            className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-md overflow-hidden"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingId ? t.customers.editCustomer : t.customers.addCustomer}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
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
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.customers.colPhone}
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.phoneMax}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 font-mono text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.customers.colEmail}
                </label>
                <input
                  type="email"
                  maxLength={BLUEPRINT_LIMITS.emailMax}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {t.register.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50"
              >
                {saving ? t.checkout.processing : t.customers.saveCustomer}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
