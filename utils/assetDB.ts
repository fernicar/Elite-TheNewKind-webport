
const DB_NAME = 'EliteNewKindAssets';
const DB_VERSION = 1;
const STORE_NAME = 'assets';

// Safely check for IndexedDB support
const getIndexedDB = () => {
  try {
    return typeof window !== 'undefined' ? window.indexedDB : null;
  } catch (e) {
    return null;
  }
};

export const initAssetDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const idb = getIndexedDB();
    if (!idb) {
      reject(new Error("IndexedDB not available"));
      return;
    }

    try {
      const request = idb.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
    } catch (e) {
      reject(e);
    }
  });
};

export const storeAssetInDB = async (key: string, blob: Blob): Promise<void> => {
  try {
    const db = await initAssetDB();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(blob, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      } catch(e) {
        reject(e);
      }
    });
  } catch (e) {
    console.warn("IndexedDB Store Failed:", e);
    // Do not throw, just log and continue (asset will be re-fetched next time)
  }
};

export const getAssetFromDB = async (key: string): Promise<Blob | null> => {
  try {
    const db = await initAssetDB();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      } catch(e) {
        reject(e);
      }
    });
  } catch (e) {
    console.warn("IndexedDB Read Failed:", e);
    return null;
  }
};
