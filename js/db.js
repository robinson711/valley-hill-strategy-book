// IndexedDB storage. Everything stays on this device.
const NAME = 'valley-hill-strategy-book';
let dbp;
const open = () => dbp ??= new Promise((ok, no) => {
  const q = indexedDB.open(NAME, 1);
  q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('rounds', { keyPath: 'id' }); };
  q.onsuccess = () => { q.result.onversionchange = () => q.result.close(); ok(q.result); };
  q.onerror = () => { dbp = null; no(q.error); };
});
async function tx(stores, mode, run) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(stores, mode); let out;
    t.oncomplete = () => ok(out?.result ?? out);
    t.onerror = t.onabort = () => no(t.error ?? new Error('Storage failed.'));
    out = run(t);
  });
}
export const get = key => tx(['kv'], 'readonly', t => t.objectStore('kv').get(key)).then(v => v instanceof IDBRequest ? undefined : v);
export const put = (key, value) => tx(['kv'], 'readwrite', t => { t.objectStore('kv').put(value, key); });
export const allRounds = () => tx(['rounds'], 'readonly', t => t.objectStore('rounds').getAll());
// One transaction: either the whole change is saved or none of it is.
export const saveAll = (data, extra = {}) => tx(['kv', 'rounds'], 'readwrite', t => {
  const { rounds, ...book } = data, kv = t.objectStore('kv'), rs = t.objectStore('rounds');
  kv.put(book, 'book');
  for (const [k, v] of Object.entries(extra)) kv.put(v, k);
  rs.clear();
  for (const r of rounds) rs.put(r);
});
export const saveBook = data => { const { rounds, ...book } = data; return put('book', book); };
