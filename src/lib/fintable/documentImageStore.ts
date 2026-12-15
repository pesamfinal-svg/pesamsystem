export interface StoredDocumentFile {
  documentId: string;
  dataUrl: string;
  mimeType: string;
  fileName: string;
  savedAtIso: string;
}

const DB_NAME = 'fintable_document_files_v1';
const STORE_NAME = 'originals';
const DB_VERSION = 1;

// In-memory fallback when IndexedDB is restricted (e.g., strict private iframe)
const memoryFallback = new Map<string, StoredDocumentFile>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'documentId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDocumentOriginalFile(record: StoredDocumentFile): Promise<void> {
  if (!record.documentId || !record.dataUrl) return;
  memoryFallback.set(record.documentId, record);

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function getDocumentOriginalFile(
  documentId: string
): Promise<StoredDocumentFile | null> {
  if (!documentId) return null;
  const mem = memoryFallback.get(documentId);
  if (mem) return mem;

  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(documentId);
      req.onsuccess = () => {
        const val = (req.result as StoredDocumentFile | undefined) ?? null;
        if (val) memoryFallback.set(documentId, val);
        db.close();
        resolve(val);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteDocumentOriginalFile(documentId: string): Promise<void> {
  memoryFallback.delete(documentId);
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(documentId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearAllDocumentOriginalFiles(): Promise<void> {
  memoryFallback.clear();
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
