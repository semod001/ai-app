import { useMemo, useState } from 'react';
import { Receipt, Search } from 'lucide-react';
import { COPY, formatMoney, formatShortDate } from '../lib/i18n';
import type { Language, OrderRecord, OrderStatus, StoreProfile } from '../types/pos';

interface OrdersViewProps {
  orders: OrderRecord[];
  store: StoreProfile;
  lang: Language;
  onInspectOrder: (order: OrderRecord) => void;
}

export function OrdersView({ orders, store, lang, onInspectOrder }: OrdersViewProps) {
  const t = COPY[lang];
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');

  const summary = useMemo(() => {
    const completed = orders.filter((o) => o.status === 'completed');
    const grossSales = completed.reduce((sum, o) => sum + o.total, 0);
    const avgTicket = completed.length > 0 ? grossSales / completed.length : 0;
    const cashTotal = completed
      .filter((o) => o.paymentMethod === 'cash')
      .reduce((sum, o) => sum + o.total, 0);
    const cardTotal = completed
      .filter((o) => o.paymentMethod === 'card')
      .reduce((sum, o) => sum + o.total, 0);
    const qrTotal = completed
      .filter((o) => o.paymentMethod === 'qr')
      .reduce((sum, o) => sum + o.total, 0);

    return {
      grossSales,
      completedCount: completed.length,
      avgTicket,
      cashTotal,
      cardTotal,
      qrTotal,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.itemsSummary.toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t.orders.title}</h1>

      {/* 4-column Summary KPI Strip (Single-elevation, hairline divided) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.orders.grossSales}</div>
          <div className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatMoney(summary.grossSales, store.currency)}
          </div>
        </div>
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.orders.completedOrders}</div>
          <div className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
            {summary.completedCount}
          </div>
        </div>
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.orders.avgTicket}</div>
          <div className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatMoney(summary.avgTicket, store.currency)}
          </div>
        </div>
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.orders.paymentSplit}</div>
          <div className="font-mono text-xs text-slate-800 dark:text-slate-200 space-y-0.5 pt-0.5">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t.checkout.cash}</span>
              <span>{formatMoney(summary.cashTotal, store.currency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t.checkout.card}</span>
              <span>{formatMoney(summary.cardTotal, store.currency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t.checkout.qr}</span>
              <span>{formatMoney(summary.qrTotal, store.currency)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.orders.searchPlaceholder}
            className="w-full pl-10 pr-4 min-h-[40px] text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          {(['all', 'completed', 'refunded'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {status === 'all'
                ? t.orders.all
                : status === 'completed'
                  ? t.orders.completed
                  : t.orders.refunded}
            </button>
          ))}
        </div>
      </div>

      {/* Orders List (Mobile Cards + Desktop Table) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl overflow-hidden">
        {filteredOrders.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Receipt className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" strokeWidth={1.5} />
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.orders.empty}</p>
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredOrders.map((order) => (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => onInspectOrder(order)}
                  className="w-full text-left px-4 py-3.5 min-h-[64px] flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 active:bg-slate-100 dark:active:bg-slate-800 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="text-xs text-slate-600 dark:text-slate-300 truncate">{order.customerName}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{order.itemsSummary}</div>
                    <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                      {formatShortDate(order.createdAt)} ·{' '}
                      {order.paymentMethod === 'cash'
                        ? t.checkout.cash
                        : order.paymentMethod === 'card'
                          ? t.checkout.card
                          : t.checkout.qr}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                      {formatMoney(order.total, store.currency)}
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
                        order.status === 'refunded' ? 'text-rose-700 dark:text-rose-400' : 'text-teal-700 dark:text-teal-400'
                      }`}
                    >
                      {order.status === 'refunded' ? t.orders.refunded : t.orders.completed}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">{t.orders.colOrder}</th>
                    <th className="py-3 px-4">{t.orders.colTime}</th>
                    <th className="py-3 px-4">{t.orders.colCustomer}</th>
                    <th className="py-3 px-4">{t.orders.colItems}</th>
                    <th className="py-3 px-4">{t.orders.colPayment}</th>
                    <th className="py-3 px-4 text-right">{t.orders.colTotal}</th>
                    <th className="py-3 px-4 text-right">{t.orders.colStatus}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredOrders.map((order) => (
                    <tr
                      key={order.id}
                      onClick={() => onInspectOrder(order)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {order.orderNumber}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatShortDate(order.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {order.customerName}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate">
                        {order.itemsSummary}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {order.paymentMethod === 'cash'
                          ? t.checkout.cash
                          : order.paymentMethod === 'card'
                            ? t.checkout.card
                            : t.checkout.qr}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatMoney(order.total, store.currency)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            order.status === 'refunded' ? 'text-rose-700 dark:text-rose-400' : 'text-teal-700 dark:text-teal-400'
                          }`}
                        >
                          {order.status === 'refunded'
                            ? t.orders.refunded
                            : t.orders.completed}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
