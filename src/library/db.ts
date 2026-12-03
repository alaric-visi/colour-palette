import type { SavedPalette } from "./model";

export interface LibraryStore {
  /** "indexeddb" normally; "memory" when the browser blocks storage (nothing survives a reload). */
  readonly kind: "indexeddb" | "memory";
  list(): Promise<SavedPalette[]>;
  put(palette: SavedPalette): Promise<void>;
  remove(id: string): Promise<void>;
}

const DB_NAME = "colour-palette";
const DB_VERSION = 1;
const STORE = "palettes";

const promisify = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Couldn't open IndexedDB"));
    req.onblocked = () => reject(new Error("IndexedDB is blocked by another tab"));
  });
}

function indexedDbStore(db: IDBDatabase): LibraryStore {
  const tx = (mode: IDBTransactionMode): IDBObjectStore => db.transaction(STORE, mode).objectStore(STORE);
  return {
    kind: "indexeddb",
    list: () => promisify(tx("readonly").getAll() as IDBRequest<SavedPalette[]>),
    put: async (p) => {
      await promisify(tx("readwrite").put(p));
    },
    remove: async (id) => {
      await promisify(tx("readwrite").delete(id));
    },
  };
}

export function memoryStore(): LibraryStore {
  const items = new Map<string, SavedPalette>();
  return {
    kind: "memory",
    list: async () => [...items.values()],
    put: async (p) => {
      items.set(p.id, p);
    },
    remove: async (id) => {
      items.delete(id);
    },
  };
}

/** Opens the library, falling back to memory if IndexedDB is unavailable (e.g. some private modes). */
export async function openLibrary(
  factory: IDBFactory | null = typeof indexedDB === "undefined" ? null : indexedDB,
): Promise<LibraryStore> {
  if (!factory) return memoryStore();
  try {
    return indexedDbStore(await openDb(factory));
  } catch {
    return memoryStore();
  }
}
