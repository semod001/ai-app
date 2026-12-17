import { useState } from 'react';
import { Coffee, Croissant, Package, ShoppingBag, Tag } from 'lucide-react';
import type { ProductCategory } from '../types/pos';

interface ProductThumbnailProps {
  name: string;
  category: ProductCategory;
  sku: string;
  imageUrl?: string;
  className?: string;
}

const CATEGORY_ICON: Record<string, typeof Coffee> = {
  Beverages: Coffee,
  Bakery: Croissant,
  Pantry: Package,
  Merch: ShoppingBag,
  Other: Tag,
};

export function ProductThumbnail({
  name,
  category,
  sku,
  imageUrl,
  className = '',
}: ProductThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const Icon = CATEGORY_ICON[category] || Tag;

  if (imageUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 dark:bg-slate-800 ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 select-none ${className}`}
    >
      <Icon className="w-7 h-7 text-slate-500 dark:text-slate-400 mb-1.5" strokeWidth={1.6} />
      <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400 tracking-tight px-2 truncate max-w-full">
        {sku}
      </span>
    </div>
  );
}
