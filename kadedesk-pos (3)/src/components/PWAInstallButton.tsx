import { useState } from 'react';
import { Download, RefreshCw, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types/pos';

interface PWAInstallButtonProps {
  lang: Language;
  compact?: boolean;
}

export function PWAInstallButton({ lang, compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const labelInstall = lang === 'si' ? 'දුරකථනයට ස්ථාපනය කරන්න' : 'Install App';
  const labelIOS = lang === 'si' ? 'iPhone වෙත එක් කරන්න' : 'Install on iPhone';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-4 py-2.5 text-sm min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{labelInstall}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className={`inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 ${
              compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-4 py-2.5 text-sm min-h-[44px]'
            }`}
          >
            <Smartphone className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
            <span>{labelIOS}</span>
          </button>

          {showIOSGuide && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-sm p-6 space-y-4">
                <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'si' ? 'iPhone / iPad වෙත ස්ථාපනය' : 'Install on iPhone / iPad'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                  <li>
                    {lang === 'si'
                      ? 'Safari පහළ තීරුවේ Share බොත්තම ඔබන්න.'
                      : 'Tap the Share button in the Safari toolbar.'}
                  </li>
                  <li>
                    {lang === 'si'
                      ? 'පහළට ගොස් Add to Home Screen තෝරන්න.'
                      : 'Scroll down and tap Add to Home Screen.'}
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-sm font-medium"
                >
                  {lang === 'si' ? 'වසන්න' : 'Close'}
                </button>
              </div>
            </div>
          )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator({
  lang,
  hasPendingSync = false,
}: {
  lang: Language;
  hasPendingSync?: boolean;
}) {
  const isOnline = useOnlineStatus();

  if (!isOnline) {
    return (
      <div className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-900 px-4 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 text-center">
        <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
        <span>
          {lang === 'si'
            ? 'Offline මාදිලිය — බිල්පත් සහ වෙනස්කම් මෙම උපාංගයේ සුරැකේ; අන්තර්ජාලය ලැබුණු විගස ස්වයංක්‍රීයව sync වේ.'
            : 'Offline mode — Bills and edits save locally and sync automatically when back online.'}
        </span>
      </div>
    );
  }

  if (hasPendingSync) {
    return (
      <div className="bg-teal-50 dark:bg-teal-950/70 border-b border-teal-200 dark:border-teal-900 px-4 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 flex items-center justify-center gap-2 text-center">
        <RefreshCw className="w-3.5 h-3.5 shrink-0 text-teal-700 dark:text-teal-400 animate-spin" />
        <span>
          {lang === 'si'
            ? 'Offline දත්ත cloud ගිණුමට sync වෙමින් පවතී...'
            : 'Syncing offline updates across your devices...'}
        </span>
      </div>
    );
  }

  return null;
}
