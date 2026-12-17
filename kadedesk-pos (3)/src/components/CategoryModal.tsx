import { useState } from 'react';
import { FolderPlus, Trash2, X } from 'lucide-react';
import { COPY, getCategoryLabel } from '../lib/i18n';
import {
  BLUEPRINT_LIMITS,
  type CategoryRecord,
  type Language,
  type Product,
} from '../types/pos';

interface CategoryModalProps {
  categories: CategoryRecord[];
  products: Product[];
  lang: Language;
  onClose: () => void;
  onAddCategory: (name: string) => Promise<void>;
  onDeleteCategory: (category: CategoryRecord) => Promise<void>;
}

export function CategoryModal({
  categories,
  products,
  lang,
  onClose,
  onAddCategory,
  onDeleteCategory,
}: CategoryModalProps) {
  const t = COPY[lang];
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const trimmed = newName.trim().slice(0, BLUEPRINT_LIMITS.categoryNameMax);
  const isDuplicate =
    trimmed.length > 0 &&
    categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase());

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed || isDuplicate || adding) return;
    setAdding(true);
    try {
      await onAddCategory(trimmed);
      setNewName('');
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (cat: CategoryRecord) => {
    if (categories.length <= 1 || deletingId) return;
    setDeletingId(cat.id);
    try {
      await onDeleteCategory(cat);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.inventory.categoryModalTitle}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-md max-h-[88vh] flex flex-col overflow-hidden">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <FolderPlus className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {t.inventory.categoryModalTitle}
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

        {/* Add Category Form */}
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center gap-2"
        >
          <input
            type="text"
            maxLength={BLUEPRINT_LIMITS.categoryNameMax}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t.inventory.newCategoryPlaceholder}
            className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-xl sm:rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <button
            type="submit"
            disabled={!trimmed || isDuplicate || adding}
            className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-600 rounded-xl sm:rounded-lg hover:bg-teal-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            {adding ? t.checkout.processing : t.inventory.addCategory}
          </button>
        </form>

        {/* Category List */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto flex-1">
          {categories.map((cat) => {
            const count = products.filter((p) => p.category === cat.name).length;
            const isLast = categories.length <= 1;
            const isDeleting = deletingId === cat.id;

            return (
              <div
                key={cat.id}
                className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {getCategoryLabel(cat.name, lang)}
                  </div>
                  <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {count} {t.inventory.itemsCount}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isLast || isDeleting}
                  onClick={() => void handleDelete(cat)}
                  title={isLast ? t.inventory.keepOneCategory : t.inventory.deleteCategory}
                  aria-label={t.inventory.deleteCategory}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg disabled:opacity-25 disabled:pointer-events-none transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {categories.length <= 1 ? t.inventory.keepOneCategory : ''}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-600 rounded-xl sm:rounded-lg hover:bg-teal-700 whitespace-nowrap shrink-0"
          >
            {t.register.done}
          </button>
        </div>
      </div>
    </div>
  );
}
