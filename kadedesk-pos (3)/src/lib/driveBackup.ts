import type {
  CategoryRecord,
  CustomerRecord,
  OrderItemRecord,
  OrderRecord,
  Product,
  StoreProfile,
} from '../types/pos';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const BACKUP_FOLDER_NAME = 'KadeDesk POS Backups';
const APP_PROPERTY_KEY = 'app';
const APP_PROPERTY_VALUE = 'kadedesk-pos';

export class DriveUnauthorizedError extends Error {
  constructor(message = 'Google Drive session expired') {
    super(message);
    this.name = 'DriveUnauthorizedError';
  }
}

export interface DriveBackupFile {
  id: string;
  name: string;
  size?: string;
  createdTime?: string;
  webViewLink?: string;
}

export interface BackupOrderRecord extends Omit<OrderRecord, 'createdAt' | 'updatedAt'> {
  createdAt: string | null;
  updatedAt: string | null;
  items: Array<Omit<OrderItemRecord, 'createdAt'> & { createdAt: string | null }>;
}

export interface KadeDeskBackupPayload {
  version: 1;
  app: 'KadeDesk POS';
  exportedAt: string;
  store: {
    storeName: string;
    address: string;
    phone: string;
    currency: StoreProfile['currency'];
    language: StoreProfile['language'];
    taxRate: number;
    lowStockThreshold: number;
    receiptFooter: string;
    logoUrl?: string;
    nextOrderSeq: number;
  };
  categories: Array<Pick<CategoryRecord, 'id' | 'name'>>;
  products: Array<Omit<Product, 'ownerId' | 'createdAt' | 'updatedAt'>>;
  customers: Array<Omit<CustomerRecord, 'ownerId' | 'createdAt' | 'updatedAt'>>;
  orders: BackupOrderRecord[];
}

async function driveFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    throw new DriveUnauthorizedError();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Google Drive request failed (${res.status})`);
  }
  return res;
}

async function ensureBackupFolder(accessToken: string): Promise<string> {
  const q = `name = '${BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const listUrl = `${DRIVE_FILES_API}?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1`;
  const listRes = await driveFetch(listUrl, accessToken);
  const listJson = (await listRes.json()) as { files?: Array<{ id: string }> };
  if (listJson.files && listJson.files.length > 0) {
    return listJson.files[0].id;
  }

  const createRes = await driveFetch(`${DRIVE_FILES_API}?fields=id`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: BACKUP_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
      appProperties: {
        [APP_PROPERTY_KEY]: APP_PROPERTY_VALUE,
        kind: 'backup-folder',
      },
    }),
  });
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function listDriveBackups(accessToken: string): Promise<DriveBackupFile[]> {
  const q = `trashed = false and mimeType = 'application/json' and appProperties has { key='${APP_PROPERTY_KEY}' and value='${APP_PROPERTY_VALUE}' }`;
  const url = `${DRIVE_FILES_API}?q=${encodeURIComponent(q)}&orderBy=createdTime%20desc&pageSize=15&fields=files(id,name,size,createdTime,webViewLink)`;
  const res = await driveFetch(url, accessToken);
  const data = (await res.json()) as { files?: DriveBackupFile[] };
  return data.files ?? [];
}

function makeBackupFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `kadedesk-backup-${stamp}.json`;
}

export async function uploadBackupToDrive(
  accessToken: string,
  payload: KadeDeskBackupPayload
): Promise<DriveBackupFile> {
  const folderId = await ensureBackupFolder(accessToken);
  const filename = makeBackupFilename();
  const metadata = {
    name: filename,
    mimeType: 'application/json',
    parents: [folderId],
    description: `KadeDesk POS backup for ${payload.store.storeName}`,
    appProperties: {
      [APP_PROPERTY_KEY]: APP_PROPERTY_VALUE,
      kind: 'store-backup',
    },
  };

  const boundary = `kadedesk_${Date.now().toString(36)}`;
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(payload, null, 2)}\r\n` +
    `--${boundary}--`;

  const url = `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,size,createdTime,webViewLink`;
  const res = await driveFetch(url, accessToken, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  return (await res.json()) as DriveBackupFile;
}

export async function downloadDriveBackup(
  accessToken: string,
  fileId: string
): Promise<{ rawText: string; parsed: KadeDeskBackupPayload }> {
  const url = `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`;
  const res = await driveFetch(url, accessToken);
  const rawText = await res.text();
  const parsed = JSON.parse(rawText) as unknown;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as Partial<KadeDeskBackupPayload>).app !== 'KadeDesk POS' ||
    !Array.isArray((parsed as Partial<KadeDeskBackupPayload>).products)
  ) {
    throw new Error('INVALID_BACKUP_FORMAT');
  }
  return { rawText, parsed: parsed as KadeDeskBackupPayload };
}

export async function deleteDriveBackup(
  accessToken: string,
  fileId: string
): Promise<void> {
  const url = `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`;
  await driveFetch(url, accessToken, { method: 'DELETE' });
}

export function formatBackupSize(sizeStr?: string): string {
  const bytes = Number(sizeStr ?? 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
