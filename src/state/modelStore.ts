// Browser autosave for the set model's data. Failures are ignored throughout: the model
// still lives in memory and in any project file the user saves.

const DB = 'screenspro';
const STORE = 'files';
const KEY = 'model';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = work(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

/** Store the model data, or clear it when there is no model. */
export function saveModelData(data: string | null): void {
  run<unknown>('readwrite', (s) => (data === null ? s.delete(KEY) : s.put(data, KEY)) as IDBRequest<unknown>).catch(() => {});
}

export function loadModelData(): Promise<string | null> {
  return run<unknown>('readonly', (s) => s.get(KEY))
    .then((v) => (typeof v === 'string' && v ? v : null))
    .catch(() => null);
}
