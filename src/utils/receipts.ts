import type { ReceiptRecord } from '../types';

const DB_NAME = 'familyday2027_receipts_v1';
const STORE_NAME = 'receipts';
const DB_VERSION = 1;
const MAX_IMAGE_DIM = 1200;
const JPEG_QUALITY = 0.76;
const MAX_PDF_BYTES = 2 * 1024 * 1024; // 2 MB

const memoryFallback = new Map<string, ReceiptRecord>();

export function makeProofKey(participantId: string, weekIndex: number | string): string {
  return `${participantId}__${weekIndex}`;
}

function openReceiptDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function saveReceipt(key: string, record: ReceiptRecord): Promise<void> {
  memoryFallback.set(key, record);
  try {
    const db = await openReceiptDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Kept in memory fallback for the current session
  }
}

export async function getReceipt(key: string): Promise<ReceiptRecord | null> {
  try {
    const db = await openReceiptDb();
    const found = await new Promise<ReceiptRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as ReceiptRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (found) return found;
  } catch {
    // Fall through to memory fallback
  }
  return memoryFallback.get(key) ?? null;
}

export async function deleteReceipt(key: string): Promise<void> {
  memoryFallback.delete(key);
  try {
    const db = await openReceiptDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore when IndexedDB is unavailable
  }
}

export async function deleteParticipantReceipts(participantId: string): Promise<void> {
  const prefix = `${participantId}__`;
  for (const key of Array.from(memoryFallback.keys())) {
    if (key.startsWith(prefix)) memoryFallback.delete(key);
  }
  try {
    const db = await openReceiptDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openKeyCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
          store.delete(cursor.key);
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function getAllReceipts(): Promise<Record<string, ReceiptRecord>> {
  const result: Record<string, ReceiptRecord> = {};
  memoryFallback.forEach((value, key) => {
    result[key] = value;
  });
  try {
    const db = await openReceiptDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        if (typeof cursor.key === 'string' && cursor.value) {
          result[cursor.key] = cursor.value as ReceiptRecord;
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Return memory fallback entries
  }
  return result;
}

export async function replaceAllReceipts(
  records: Record<string, ReceiptRecord>
): Promise<void> {
  memoryFallback.clear();
  for (const [k, v] of Object.entries(records)) {
    if (v && typeof v.dataUrl === 'string') {
      memoryFallback.set(k, v);
    }
  }
  try {
    const db = await openReceiptDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const [k, v] of Object.entries(records)) {
        if (v && typeof v.dataUrl === 'string') {
          store.put(v, k);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Kept in memory fallback
  }
}

export async function clearAllReceipts(): Promise<void> {
  memoryFallback.clear();
  try {
    const db = await openReceiptDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar bukti'));
    img.src = src;
  });
}

export async function processReceiptFile(file: File): Promise<ReceiptRecord> {
  const uploadedAt = new Date().toISOString();

  if (file.type === 'application/pdf') {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error('Ukuran PDF maksimal 2 MB.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    return {
      dataUrl,
      name: file.name,
      mime: 'application/pdf',
      uploadedAt,
    };
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar (JPG, PNG, WebP) atau PDF.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  try {
    const img = await loadImageElement(rawDataUrl);
    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    // Fill white background so transparent PNG receipts stay legible when encoded as JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const compressedUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    return {
      dataUrl: compressedUrl,
      name: file.name,
      mime: 'image/jpeg',
      uploadedAt,
    };
  } catch {
    return {
      dataUrl: rawDataUrl,
      name: file.name,
      mime: file.type,
      uploadedAt,
    };
  }
}

export function formatUploadedTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
