import { useMemo, useState } from 'react';
import { Banknote, CreditCard, QrCode, X } from 'lucide-react';
import { COPY, formatMoney } from '../lib/i18n';
import { BLUEPRINT_LIMITS, roundMoney, type CurrencyCode, type Language, type PaymentMethod } from '../types/pos';

interface CheckoutModalProps {
  total: number;
  currency: CurrencyCode;
  lang: Language;
  initialNote: string;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    paymentMethod: PaymentMethod;
    amountTendered: number;
    changeDue: number;
    note: string;
  }) => Promise<void>;
}

export function CheckoutModal({
  total,
  currency,
  lang,
  initialNote,
  submitting,
  onClose,
  onConfirm,
}: CheckoutModalProps) {
  const t = COPY[lang];
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [tenderedInput, setTenderedInput] = useState<string>(total.toFixed(2));
  const [note, setNote] = useState<string>(initialNote);

  const quickDenominations = useMemo(() => {
    if (currency === 'LKR') {
      return [500, 1000, 2000, 5000];
    }
    return [10, 20, 50, 100];
  }, [currency]);

  const parsedTendered = roundMoney(parseFloat(tenderedInput) || 0);
  const effectiveTendered = paymentMethod === 'cash' ? parsedTendered : total;
  const changeDue = paymentMethod === 'cash' ? roundMoney(Math.max(0, parsedTendered - total)) : 0;
  const cashInsufficient = paymentMethod === 'cash' && parsedTendered + 0.001 < total;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cashInsufficient || submitting) return;
    await onConfirm({
      paymentMethod,
      amountTendered: effectiveTendered,
      changeDue,
      note: note.trim().slice(0, BLUEPRINT_LIMITS.noteMax),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="checkout-modal-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.checkout.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.register.cancel}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-4 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{t.checkout.amountDue}</span>
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {formatMoney(total, currency)}
            </span>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              {t.checkout.paymentMethod}
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  paymentMethod === 'cash'
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Banknote className="w-4 h-4 shrink-0" />
                {t.checkout.cash}
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('card')}
                className={`flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  paymentMethod === 'card'
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <CreditCard className="w-4 h-4 shrink-0" />
                {t.checkout.card}
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('qr')}
                className={`flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  paymentMethod === 'qr'
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <QrCode className="w-4 h-4 shrink-0" />
                {t.checkout.qr}
              </button>
            </div>
          </div>

          {paymentMethod === 'cash' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="cash-tendered-input" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.checkout.cashTendered}
                </label>
                <button
                  type="button"
                  onClick={() => setTenderedInput(total.toFixed(2))}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300"
                >
                  {t.checkout.exact}
                </button>
              </div>
              <input
                id="cash-tendered-input"
                type="number"
                step="0.01"
                min="0"
                value={tenderedInput}
                onChange={(e) => setTenderedInput(e.target.value)}
                className="w-full px-3.5 py-2.5 font-mono text-base font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              />
              <div className="grid grid-cols-4 gap-2">
                {quickDenominations.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTenderedInput(String(amt))}
                    className="py-2 px-2 font-mono text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
                  >
                    {amt.toLocaleString()}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm text-slate-600 dark:text-slate-400">{t.checkout.changeDue}</span>
                <span
                  className={`font-mono text-lg font-bold ${
                    cashInsufficient ? 'text-rose-600 dark:text-rose-400' : 'text-teal-700 dark:text-teal-400'
                  }`}
                >
                  {cashInsufficient
                    ? t.checkout.insufficientCash
                    : formatMoney(changeDue, currency)}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="order-note-input" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Note
            </label>
            <input
              id="order-note-input"
              type="text"
              maxLength={BLUEPRINT_LIMITS.noteMax}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.checkout.notePlaceholder}
              className="w-full px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            {t.register.cancel}
          </button>
          <button
            type="submit"
            disabled={cashInsufficient || submitting}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {submitting ? t.checkout.processing : t.checkout.completeSale}
          </button>
        </div>
      </form>
    </div>
  );
}
