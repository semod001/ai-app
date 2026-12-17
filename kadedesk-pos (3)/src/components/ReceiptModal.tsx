import { useState } from 'react';
import { Printer, RotateCcw, X } from 'lucide-react';
import { COPY, formatMoney } from '../lib/i18n';
import type { Language, OrderItemRecord, OrderRecord, StoreProfile } from '../types/pos';

interface ReceiptModalProps {
  order: OrderRecord;
  items: OrderItemRecord[];
  store: StoreProfile;
  lang: Language;
  loadingItems?: boolean;
  onClose: () => void;
  onRefund?: (order: OrderRecord, items: OrderItemRecord[]) => Promise<void>;
}

export function ReceiptModal({
  order,
  items,
  store,
  lang,
  loadingItems = false,
  onClose,
  onRefund,
}: ReceiptModalProps) {
  const t = COPY[lang];
  const [confirmRefund, setConfirmRefund] = useState(false);
  const [refunding, setRefunding] = useState(false);

  const handleRefund = async () => {
    if (!onRefund || refunding) return;
    setRefunding(true);
    try {
      await onRefund(order, items);
      setConfirmRefund(false);
    } finally {
      setRefunding(false);
    }
  };

  const paymentLabel =
    order.paymentMethod === 'cash'
      ? t.checkout.cash
      : order.paymentMethod === 'card'
        ? t.checkout.card
        : t.checkout.qr;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
        <div className="flex items-center justify-between px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="receipt-modal-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.receipt.receiptTitle} · {order.orderNumber}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.receipt.close}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 bg-slate-50 dark:bg-slate-950">
          <div
            id="printable-receipt"
            className="bg-white border border-slate-200 rounded-lg p-5 text-slate-900 space-y-4"
          >
            <div className="text-center space-y-1.5 border-b border-dashed border-slate-300 pb-4">
              {store.logoUrl && (
                <img
                  src={store.logoUrl}
                  alt={store.storeName}
                  className="w-12 h-12 rounded-lg object-cover mx-auto border border-slate-200"
                />
              )}
              <div className="font-display text-lg font-bold text-slate-900">
                {store.storeName}
              </div>
              {store.address && (
                <div className="text-xs text-slate-600">{store.address}</div>
              )}
              {store.phone && (
                <div className="font-mono text-xs text-slate-600">{store.phone}</div>
              )}
              {order.status === 'refunded' && (
                <div className="pt-1 font-mono text-xs font-bold text-rose-700 tracking-wider">
                  {t.receipt.refundedNotice}
                </div>
              )}
            </div>

            <div className="space-y-2 border-b border-dashed border-slate-300 pb-4">
              <div className="grid grid-cols-12 text-xs font-medium text-slate-500">
                <span className="col-span-6">{t.receipt.item}</span>
                <span className="col-span-2 text-right">{t.receipt.qty}</span>
                <span className="col-span-4 text-right">{t.receipt.amount}</span>
              </div>

              {loadingItems ? (
                <div className="py-3 text-xs text-slate-500 text-center">Loading items...</div>
              ) : items.length === 0 ? (
                <div className="text-xs text-slate-600 py-1">{order.itemsSummary}</div>
              ) : (
                items.map((item) => (
                  <div key={item.id} className="grid grid-cols-12 text-xs items-start gap-1">
                    <div className="col-span-6">
                      <div className="text-slate-900 font-medium leading-snug">{item.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {formatMoney(item.unitPrice, store.currency)}
                      </div>
                    </div>
                    <div className="col-span-2 text-right font-mono text-slate-700">
                      {item.quantity}
                    </div>
                    <div className="col-span-4 text-right font-mono text-slate-900">
                      {formatMoney(item.lineTotal, store.currency)}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-1.5 text-xs border-b border-dashed border-slate-300 pb-4">
              {order.discountAmount > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600">{t.receipt.discount}</span>
                  <span className="font-mono text-slate-900">
                    -{formatMoney(order.discountAmount, store.currency)}
                  </span>
                </div>
              )}
              <div
                className={`flex justify-between text-sm font-bold text-slate-900 ${
                  order.discountAmount > 0 ? 'pt-1.5' : ''
                }`}
              >
                <span>{t.receipt.total}</span>
                <span className="font-mono">{formatMoney(order.total, store.currency)}</span>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">{t.receipt.paidBy}</span>
                <span className="font-medium text-slate-900">{paymentLabel}</span>
              </div>
              {order.paymentMethod === 'cash' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-600">{t.receipt.tendered}</span>
                    <span className="font-mono text-slate-900">
                      {formatMoney(order.amountTendered, store.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">{t.receipt.change}</span>
                    <span className="font-mono text-slate-900">
                      {formatMoney(order.changeDue, store.currency)}
                    </span>
                  </div>
                </>
              )}
              {order.note && (
                <div className="pt-2 text-slate-600 border-t border-slate-100">
                  Note: {order.note}
                </div>
              )}
            </div>

            {store.receiptFooter && (
              <div className="pt-3 text-center text-xs text-slate-500 border-t border-dashed border-slate-300">
                {store.receiptFooter}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
          {onRefund && order.status === 'completed' ? (
            confirmRefund ? (
              <button
                type="button"
                disabled={refunding}
                onClick={() => void handleRefund()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {refunding ? t.checkout.processing : t.receipt.refundConfirm}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRefund(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/60 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t.receipt.refund}
              </button>
            )
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {t.receipt.close}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              {t.receipt.print}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
