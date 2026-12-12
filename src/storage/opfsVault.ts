/**
 * IRON CORE Private Local Media Vault (Origin Private File System + IndexedDB Fallback)
 *
 * Stores HUD lift videos and progress snapshots locally inside high-speed binary OPFS
 * (`navigator.storage.getDirectory()`) so startup stays instant and videos never touch the cloud.
 */

export interface VaultMediaItem {
  id: string;
  title: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  kind: 'video' | 'photo';
  storageBackend: 'opfs' | 'idb';
}

const META_KEY = 'ironcore_opfs_vault_meta_v1';
const VAULT_DIR = 'ironcore-media-vault';
const IDB_NAME = 'ironcore-media-fallback';
const IDB_STORE = 'blobs';

function readMeta(): VaultMediaItem[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VaultMediaItem[]) : [];
  } catch {
    return [];
  }
}

function writeMeta(items: VaultMediaItem[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(META_KEY, JSON.stringify(items.slice(0, 60)));
    }
  } catch {}
}

export function isOpfsSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.storage) &&
    typeof navigator.storage.getDirectory === 'function'
  );
}

async function getOpfsVaultDir(): Promise<FileSystemDirectoryHandle | null> {
  if (!isOpfsSupported()) return null;
  try {
    const rootDir = await navigator.storage.getDirectory();
    return await rootDir.getDirectoryHandle(VAULT_DIR, { create: true });
  } catch {
    return null;
  }
}

function openFallbackIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IDB open failed'));
  });
}

async function putFallbackBlob(id: string, blob: Blob): Promise<void> {
  const db = await openFallbackIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IDB put failed'));
  });
}

async function getFallbackBlob(id: string): Promise<Blob | null> {
  const db = await openFallbackIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(id);
    req.onsuccess = () => resolve((req.result as Blob) || null);
    req.onerror = () => reject(req.error || new Error('IDB get failed'));
  });
}

async function deleteFallbackBlob(id: string): Promise<void> {
  const db = await openFallbackIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IDB delete failed'));
  });
}

export function listVaultMedia(): VaultMediaItem[] {
  return readMeta();
}

export function getVaultTotalBytes(): number {
  return readMeta().reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
}

export async function saveMediaToVault(
  blob: Blob,
  title: string,
  kind: 'video' | 'photo' = 'video'
): Promise<VaultMediaItem> {
  const id = `vault-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let backend: 'opfs' | 'idb' = 'idb';

  const dir = await getOpfsVaultDir();
  if (dir) {
    try {
      const fh = (await dir.getFileHandle(id, { create: true })) as FileSystemFileHandle & {
        createWritable?: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>;
      };
      if (typeof fh.createWritable === 'function') {
        const writable = await fh.createWritable();
        await writable.write(blob);
        await writable.close();
      } else {
        await dir.removeEntry(id).catch(() => {});
        throw new Error('OPFS createWritable unavailable');
      }
      backend = 'opfs';
    } catch {
      await dir.removeEntry(id).catch(() => {});
      await putFallbackBlob(id, blob);
      backend = 'idb';
    }
  } else {
    await putFallbackBlob(id, blob);
  }

  const item: VaultMediaItem = {
    id,
    title: title.trim().slice(0, 72) || 'Подход',
    mimeType: blob.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
    sizeBytes: blob.size,
    createdAt: new Date().toISOString(),
    kind,
    storageBackend: backend,
  };

  const next = [item, ...readMeta()].slice(0, 60);
  writeMeta(next);
  return item;
}

export async function readVaultMediaObjectUrl(item: VaultMediaItem): Promise<string | null> {
  try {
    if (item.storageBackend === 'opfs') {
      const dir = await getOpfsVaultDir();
      if (dir) {
        const fh = await dir.getFileHandle(item.id);
        const file = await fh.getFile();
        return URL.createObjectURL(file);
      }
    }
    const blob = await getFallbackBlob(item.id);
    return blob ? URL.createObjectURL(blob) : null;
  } catch {
    return null;
  }
}

export async function deleteVaultMedia(item: VaultMediaItem): Promise<VaultMediaItem[]> {
  try {
    if (item.storageBackend === 'opfs') {
      const dir = await getOpfsVaultDir();
      await dir?.removeEntry(item.id);
    } else {
      await deleteFallbackBlob(item.id);
    }
  } catch {}
  const next = readMeta().filter((x) => x.id !== item.id);
  writeMeta(next);
  return next;
}
