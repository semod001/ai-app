import { useEffect, useMemo, useState } from 'react';
import { Calculator, Check, Delete, Minus, Plus, X } from 'lucide-react';
import { COPY, formatMoney } from '../lib/i18n';
import {
  BLUEPRINT_LIMITS,
  roundMoney,
  type CurrencyCode,
  type Language,
} from '../types/pos';

type CalcOp = '+' | '-' | '×' | '÷';

interface CalculatorModalProps {
  currency: CurrencyCode;
  lang: Language;
  ticketItemCount: number;
  ticketTotal: number;
  onClose: () => void;
  onAddUnsavedItem: (name: string, unitPrice: number, quantity: number) => void;
}

function cleanFloat(val: number): number {
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

function applyOp(a: number, b: number, op: CalcOp): number | null {
  switch (op) {
    case '+':
      return cleanFloat(a + b);
    case '-':
      return cleanFloat(a - b);
    case '×':
      return cleanFloat(a * b);
    case '÷':
      if (b === 0) return null;
      return cleanFloat(a / b);
  }
}

export function CalculatorModal({
  currency,
  lang,
  ticketItemCount,
  ticketTotal,
  onClose,
  onAddUnsavedItem,
}: CalculatorModalProps) {
  const t = COPY[lang];

  const [display, setDisplay] = useState('0');
  const [storedValue, setStoredValue] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<CalcOp | null>(null);
  const [waitingForOperand, setWaitingForOperand] = useState(false);
  const [expression, setExpression] = useState('');

  const [itemName, setItemName] = useState('');
  const [qty, setQty] = useState(1);
  const [lastAdded, setLastAdded] = useState<{ name: string; total: number } | null>(null);

  const liveUnitPrice = useMemo(() => {
    if (display === 'Error') return 0;
    const current = parseFloat(display);
    const safeCurrent = Number.isFinite(current) ? current : 0;
    if (storedValue !== null && pendingOp !== null && !waitingForOperand) {
      const evaluated = applyOp(storedValue, safeCurrent, pendingOp);
      if (evaluated === null) return 0;
      return roundMoney(Math.max(0, Math.min(BLUEPRINT_LIMITS.maxPrice, evaluated)));
    }
    return roundMoney(Math.max(0, Math.min(BLUEPRINT_LIMITS.maxPrice, safeCurrent)));
  }, [display, pendingOp, storedValue, waitingForOperand]);

  const lineTotalPreview = roundMoney(liveUnitPrice * qty);

  const inputDigit = (digit: string) => {
    setLastAdded(null);
    if (waitingForOperand || display === 'Error') {
      setDisplay(digit === '00' ? '0' : digit);
      setWaitingForOperand(false);
      return;
    }
    if (display === '0') {
      setDisplay(digit === '00' ? '0' : digit);
      return;
    }
    if (display.length >= 12) return;
    setDisplay(`${display}${digit}`);
  };

  const inputDot = () => {
    setLastAdded(null);
    if (waitingForOperand || display === 'Error') {
      setDisplay('0.');
      setWaitingForOperand(false);
      return;
    }
    if (!display.includes('.')) {
      setDisplay(`${display}.`);
    }
  };

  const inputBackspace = () => {
    setLastAdded(null);
    if (waitingForOperand || display === 'Error') {
      setDisplay('0');
      setWaitingForOperand(false);
      return;
    }
    if (display.length <= 1 || (display.length === 2 && display.startsWith('-'))) {
      setDisplay('0');
      return;
    }
    setDisplay(display.slice(0, -1));
  };

  const clearAll = () => {
    setDisplay('0');
    setStoredValue(null);
    setPendingOp(null);
    setWaitingForOperand(false);
    setExpression('');
    setLastAdded(null);
  };

  const inputOperator = (nextOp: CalcOp) => {
    setLastAdded(null);
    if (display === 'Error') {
      clearAll();
      return;
    }
    const inputVal = Number.isFinite(parseFloat(display)) ? parseFloat(display) : 0;

    if (storedValue === null) {
      setStoredValue(inputVal);
      setExpression(`${inputVal} ${nextOp}`);
    } else if (waitingForOperand) {
      setExpression(`${storedValue} ${nextOp}`);
    } else if (pendingOp) {
      const result = applyOp(storedValue, inputVal, pendingOp);
      if (result === null) {
        setDisplay('Error');
        setStoredValue(null);
        setPendingOp(null);
        setWaitingForOperand(true);
        setExpression('');
        return;
      }
      setStoredValue(result);
      setDisplay(String(result));
      setExpression(`${result} ${nextOp}`);
    }

    setPendingOp(nextOp);
    setWaitingForOperand(true);
  };

  const inputEquals = (): number | null => {
    if (display === 'Error') return null;
    const inputVal = Number.isFinite(parseFloat(display)) ? parseFloat(display) : 0;
    if (storedValue !== null && pendingOp !== null) {
      const result = applyOp(storedValue, inputVal, pendingOp);
      if (result === null) {
        setDisplay('Error');
        setStoredValue(null);
        setPendingOp(null);
        setWaitingForOperand(true);
        setExpression('');
        return null;
      }
      setExpression(`${storedValue} ${pendingOp} ${inputVal} =`);
      setDisplay(String(result));
      setStoredValue(null);
      setPendingOp(null);
      setWaitingForOperand(true);
      return result;
    }
    return inputVal;
  };

  const handleAdd = () => {
    const finalVal = inputEquals();
    if (finalVal === null) return;
    const unitPrice = roundMoney(Math.max(0, Math.min(BLUEPRINT_LIMITS.maxPrice, finalVal)));
    if (unitPrice <= 0) return;

    const cleanName =
      itemName.trim().slice(0, BLUEPRINT_LIMITS.productNameMax) || t.register.quickItemDefault;
    const safeQty = Math.max(1, Math.min(BLUEPRINT_LIMITS.maxQuantity, qty));

    onAddUnsavedItem(cleanName, unitPrice, safeQty);
    setLastAdded({
      name: safeQty > 1 ? `${safeQty}× ${cleanName}` : cleanName,
      total: roundMoney(unitPrice * safeQty),
    });

    // Reset calculator for next quick item
    setDisplay('0');
    setStoredValue(null);
    setPendingOp(null);
    setWaitingForOperand(false);
    setExpression('');
    setItemName('');
    setQty(1);
  };

  // Optional desktop keyboard entry when not typing in the item label input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.key === 'Escape') onClose();
        return;
      }
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        inputDigit(e.key);
      } else if (e.key === '.') {
        e.preventDefault();
        inputDot();
      } else if (e.key === '+') {
        e.preventDefault();
        inputOperator('+');
      } else if (e.key === '-') {
        e.preventDefault();
        inputOperator('-');
      } else if (e.key === '*') {
        e.preventDefault();
        inputOperator('×');
      } else if (e.key === '/') {
        e.preventDefault();
        inputOperator('÷');
      } else if (e.key === '=') {
        e.preventDefault();
        inputEquals();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        inputBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const opBtnClass = (op: CalcOp) =>
    `min-h-[50px] rounded-xl font-mono text-lg font-semibold transition-all active:scale-95 flex items-center justify-center ${
      pendingOp === op && waitingForOperand
        ? 'bg-teal-600 text-white'
        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
    }`;

  const numBtnClass =
    'min-h-[50px] rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all flex items-center justify-center';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.register.calculatorTitle}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-sm max-h-[94vh] flex flex-col overflow-hidden">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <Calculator className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {t.register.calculatorTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.receipt.close}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {/* Confirmation banner after adding */}
          {lastAdded && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-xs text-teal-800 dark:text-teal-300">
              <span className="inline-flex items-center gap-1.5 font-medium truncate">
                <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                {t.register.addedToBill}: {lastAdded.name}
              </span>
              <span className="font-mono font-semibold shrink-0">
                {formatMoney(lastAdded.total, currency)}
              </span>
            </div>
          )}

          {/* Calculator Readout */}
          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-right space-y-0.5">
            <div className="font-mono text-xs text-slate-500 dark:text-slate-400 min-h-[16px] truncate">
              {expression || `${t.register.ticketTitle}: ${ticketItemCount} · ${formatMoney(ticketTotal, currency)}`}
            </div>
            <div className="font-mono text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight truncate">
              {display === 'Error' ? 'Error' : display}
            </div>
          </div>

          {/* Optional Label + Quantity Row */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.productNameMax}
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder={t.register.calculatorNamePlaceholder}
              className="flex-1 min-w-0 min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 shrink-0">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                className="w-10 h-10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-l-lg"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 w-7 text-center">
                ×{qty}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQty((prev) => Math.min(BLUEPRINT_LIMITS.maxQuantity, prev + 1))}
                className="w-10 h-10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-r-lg"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 4x5 POS Keypad Grid */}
          <div className="grid grid-cols-4 gap-2 select-none">
            <button
              type="button"
              onClick={clearAll}
              className="min-h-[50px] rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-mono text-base font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/60 active:scale-95 transition-all"
            >
              C
            </button>
            <button
              type="button"
              onClick={inputBackspace}
              aria-label="Backspace"
              className="min-h-[50px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-all flex items-center justify-center"
            >
              <Delete className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => inputOperator('÷')} className={opBtnClass('÷')}>
              ÷
            </button>
            <button type="button" onClick={() => inputOperator('×')} className={opBtnClass('×')}>
              ×
            </button>

            <button type="button" onClick={() => inputDigit('7')} className={numBtnClass}>
              7
            </button>
            <button type="button" onClick={() => inputDigit('8')} className={numBtnClass}>
              8
            </button>
            <button type="button" onClick={() => inputDigit('9')} className={numBtnClass}>
              9
            </button>
            <button type="button" onClick={() => inputOperator('-')} className={opBtnClass('-')}>
              -
            </button>

            <button type="button" onClick={() => inputDigit('4')} className={numBtnClass}>
              4
            </button>
            <button type="button" onClick={() => inputDigit('5')} className={numBtnClass}>
              5
            </button>
            <button type="button" onClick={() => inputDigit('6')} className={numBtnClass}>
              6
            </button>
            <button type="button" onClick={() => inputOperator('+')} className={opBtnClass('+')}>
              +
            </button>

            <button type="button" onClick={() => inputDigit('1')} className={numBtnClass}>
              1
            </button>
            <button type="button" onClick={() => inputDigit('2')} className={numBtnClass}>
              2
            </button>
            <button type="button" onClick={() => inputDigit('3')} className={numBtnClass}>
              3
            </button>
            <button
              type="button"
              onClick={() => inputEquals()}
              className="row-span-2 rounded-xl bg-slate-900 dark:bg-teal-700 text-white font-mono text-xl font-bold hover:bg-slate-800 dark:hover:bg-teal-600 active:scale-95 transition-all flex items-center justify-center"
            >
              =
            </button>

            <button type="button" onClick={() => inputDigit('00')} className={numBtnClass}>
              00
            </button>
            <button type="button" onClick={() => inputDigit('0')} className={numBtnClass}>
              0
            </button>
            <button type="button" onClick={inputDot} className={numBtnClass}>
              .
            </button>
          </div>
        </div>

        {/* Footer CTAs */}
        <div className="px-4 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl sm:rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            {t.register.done}
          </button>
          <button
            type="button"
            disabled={liveUnitPrice <= 0}
            onClick={handleAdd}
            className="flex-1 min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-600 rounded-xl sm:rounded-lg hover:bg-teal-700 active:scale-[0.98] disabled:bg-slate-300 dark:disabled:bg-slate-700 dark:disabled:text-slate-500 disabled:cursor-not-allowed transition-all flex items-center justify-between gap-2"
          >
            <span className="truncate">{t.register.addToBill}</span>
            <span className="font-mono shrink-0">
              {formatMoney(lineTotalPreview, currency)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
