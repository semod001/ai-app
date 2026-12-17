import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  deleteDriveBackup,
  downloadDriveBackup,
  DriveUnauthorizedError,
  formatBackupSize,
  listDriveBackups,
  uploadBackupToDrive,
  type DriveBackupFile,
  type KadeDeskBackupPayload,
} from '../lib/driveBackup';
import {
  clearDriveAccessToken,
  connectGoogleDrive,
  getDriveAccessToken,
} from '../lib/firebase';
import { COPY, formatShortDate } from '../lib/i18n';
import type { Language } from '../types/pos';

interface DriveBackupCardProps {
  lang: Language;
  onBuildBackupPayload: () => Promise<KadeDeskBackupPayload>;
  onRestoreBackup: (payload: KadeDeskBackupPayload) => Promise<void>;
}

export function DriveBackupCard({
  lang,
  onBuildBackupPayload,
  onRestoreBackup,
}: DriveBackupCardProps) {
  const t = COPY[lang];
  const d = t.driveBackup;

  const [token, setToken] = useState<string | null>(() => getDriveAccessToken());
  const [connecting, setConnecting] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [preparingRestoreId, setPreparingRestoreId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [backups, setBackups] = useState<DriveBackupFile[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<DriveBackupFile | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    file: DriveBackupFile;
    payload: KadeDeskBackupPayload;
  } | null>(null);

  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    window.setTimeout(() => {
      setNoticeMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const handleApiError = useCallback(
    (err: unknown) => {
      if (err instanceof DriveUnauthorizedError) {
        clearDriveAccessToken();
        setToken(null);
        setBackups([]);
        setErrorMsg(d.reconnectPrompt);
        return;
      }
      if (err instanceof Error && err.message === 'INVALID_BACKUP_FORMAT') {
        setErrorMsg(d.invalidFormat);
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : d.reconnectPrompt);
    },
    [d.invalidFormat, d.reconnectPrompt]
  );

  const refreshBackups = useCallback(
    async (activeToken: string) => {
      setLoadingList(true);
      setErrorMsg(null);
      try {
        const files = await listDriveBackups(activeToken);
        setBackups(files);
      } catch (err) {
        handleApiError(err);
      } finally {
        setLoadingList(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    if (token) {
      void refreshBackups(token);
    }
  }, [token, refreshBackups]);

  const handleConnect = async () => {
    setConnecting(true);
    setErrorMsg(null);
    try {
      const nextToken = await connectGoogleDrive();
      setToken(nextToken);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/user-mismatch') {
        setErrorMsg(d.userMismatchError);
      } else {
        setErrorMsg(d.popupError);
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleBackUpNow = async () => {
    if (!token || backingUp) return;
    setBackingUp(true);
    setErrorMsg(null);
    try {
      const payload = await onBuildBackupPayload();
      const created = await uploadBackupToDrive(token, payload);
      setBackups((prev) => [created, ...prev.filter((f) => f.id !== created.id)]);
      showNotice(d.backupSuccess);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBackingUp(false);
    }
  };

  const handleDownload = async (file: DriveBackupFile) => {
    if (!token || downloadingId) return;
    setDownloadingId(file.id);
    setErrorMsg(null);
    try {
      const { rawText } = await downloadDriveBackup(token, file.id);
      const blob = new Blob([rawText], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name.endsWith('.json') ? file.name : `${file.name}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      handleApiError(err);
    } finally {
      setDownloadingId(null);
    }
  };

  const handlePrepareRestore = async (file: DriveBackupFile) => {
    if (!token || preparingRestoreId) return;
    setPreparingRestoreId(file.id);
    setErrorMsg(null);
    try {
      const { parsed } = await downloadDriveBackup(token, file.id);
      setPendingRestore({ file, payload: parsed });
    } catch (err) {
      handleApiError(err);
    } finally {
      setPreparingRestoreId(null);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || restoring) return;
    setRestoring(true);
    setErrorMsg(null);
    try {
      await onRestoreBackup(pendingRestore.payload);
      setPendingRestore(null);
      showNotice(d.restoredSuccess);
    } catch (err) {
      handleApiError(err);
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !pendingDelete || deleting) return;
    setDeleting(true);
    setErrorMsg(null);
    const targetId = pendingDelete.id;
    try {
      await deleteDriveBackup(token, targetId);
      setBackups((prev) => prev.filter((f) => f.id !== targetId));
      setPendingDelete(null);
    } catch (err) {
      setPendingDelete(null);
      handleApiError(err);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{d.title}</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{d.desc}</p>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 rounded-lg px-3.5 py-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {noticeMsg && (
        <div className="flex items-center gap-2 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-900 rounded-lg px-3.5 py-2.5">
          <Check className="w-4 h-4 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {!token ? (
        <div className="pt-1">
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnect()}
            className="inline-flex items-center justify-center gap-3 min-h-[44px] px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.99] disabled:opacity-50 transition-all shadow-xs"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span>{connecting ? d.connecting : d.connectBtn}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">{d.connectedNote}</p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={backingUp}
              onClick={() => void handleBackUpNow()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-600 rounded-xl sm:rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <UploadCloud className="w-4 h-4 shrink-0" />
              <span>{backingUp ? d.backingUp : d.backupNow}</span>
            </button>
            <button
              type="button"
              disabled={loadingList}
              onClick={() => void refreshBackups(token)}
              aria-label={d.refresh}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl sm:rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              <span>{d.refresh}</span>
            </button>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">{d.savedTitle}</div>

            {loadingList && backups.length === 0 ? (
              <div className="space-y-2 py-2" aria-label={d.loadingList}>
                <div className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
                <div className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
              </div>
            ) : backups.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg">
                {d.emptyList}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                {backups.map((file) => {
                  const createdDate = file.createdTime ? new Date(file.createdTime) : null;
                  return (
                    <div
                      key={file.id}
                      className="p-3 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {file.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span>{formatShortDate(createdDate)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{formatBackupSize(file.size)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={downloadingId === file.id}
                          onClick={() => void handleDownload(file)}
                          title={d.download}
                          aria-label={d.download}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={preparingRestoreId === file.id}
                          onClick={() => void handlePrepareRestore(file)}
                          title={d.restore}
                          className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{d.restore}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(file)}
                          title={d.delete}
                          aria-label={d.delete}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mandatory Confirmation Dialog for Deleting a Drive File */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={d.deleteConfirmTitle}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-md overflow-hidden">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{d.deleteConfirmTitle}</h3>
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{d.deleteConfirmDesc}</p>
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-xs text-slate-900 dark:text-slate-100 break-all">
                {pendingDelete.name}
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {d.cancel}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting ? t.checkout.processing : d.confirmDeleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Dialog for Restoring Backup */}
      {pendingRestore && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={d.restoreConfirmTitle}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full max-w-md overflow-hidden">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{d.restoreConfirmTitle}</h3>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{d.restoreConfirmDesc}</p>
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-xs text-slate-900 dark:text-slate-100 break-all">
                {pendingRestore.file.name}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3 space-y-1">
                <div className="font-semibold text-slate-800 dark:text-slate-200">{d.restoreCountsLabel}</div>
                <div className="font-mono">
                  {pendingRestore.payload.categories?.length ?? 0} {t.inventory.manageCategories} ·{' '}
                  {pendingRestore.payload.products?.length ?? 0} {t.orders.colItems} ·{' '}
                  {pendingRestore.payload.customers?.length ?? 0} {t.nav.customers}
                </div>
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
              <button
                type="button"
                disabled={restoring}
                onClick={() => setPendingRestore(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {d.cancel}
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={() => void handleConfirmRestore()}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50"
              >
                {restoring ? d.restoring : d.confirmRestoreBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
