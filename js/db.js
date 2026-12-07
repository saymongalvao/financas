/* Camada mínima sobre o IndexedDB (armazenamento persistente local do Safari). */

const DB_NAME = 'financas-pwa';
const DB_VERSION = 1;
export const STORES = ['transactions', 'subscriptions', 'meta'];

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('transactions')) {
        const s = db.createObjectStore('transactions', { keyPath: 'id' });
        s.createIndex('date', 'date');
      }
      if (!db.objectStoreNames.contains('subscriptions')) db.createObjectStore('subscriptions', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Banco de dados bloqueado por outra aba aberta.'));
  });
  return dbPromise;
}

/** Executa uma transação; `work(stores)` pode devolver um IDBRequest cujo resultado será retornado. */
async function run(storeNames, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    const stores = Object.fromEntries([].concat(storeNames).map((n) => [n, tx.objectStore(n)]));
    let request;
    try {
      request = work(stores);
    } catch (err) {
      tx.abort();
      reject(err);
      return;
    }
    tx.oncomplete = () => resolve(request && 'result' in request ? request.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transação cancelada'));
  });
}

export const db = {
  getAll: (store) => run(store, 'readonly', (s) => s[store].getAll()),
  put: (store, value) => run(store, 'readwrite', (s) => { s[store].put(value); }),
  putMany: (store, values) => run(store, 'readwrite', (s) => { values.forEach((v) => s[store].put(v)); }),
  delete: (store, key) => run(store, 'readwrite', (s) => { s[store].delete(key); }),
  deleteMany: (store, keys) => run(store, 'readwrite', (s) => { keys.forEach((k) => s[store].delete(k)); }),

  /** Substitui todo o conteúdo do banco atomicamente (usado na importação de backup). */
  replaceAll: ({ transactions, subscriptions, meta }) =>
    run(STORES, 'readwrite', (s) => {
      STORES.forEach((n) => s[n].clear());
      transactions.forEach((v) => s.transactions.put(v));
      subscriptions.forEach((v) => s.subscriptions.put(v));
      meta.forEach((v) => s.meta.put(v));
    }),

  clearAll: () => run(STORES, 'readwrite', (s) => { STORES.forEach((n) => s[n].clear()); })
};
