// What is kept in this browser: `opened` is the id of the site that is open, `place` what it is, `token` an access
// token that was pasted, `session` the one of the sign-in, `blob:SHA` a file as GitHub has it, and `change:PATH` a file that is not published yet: `{ bytes, stamp, at }`,
// with null for a removed one. Each change has a stamp of its own, so that nobody removes one that they don't know,
// and the time at which it was written.

const opened = new Promise((done, fail) => {
  const ask = indexedDB.open('redpen-editor', 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore('kept');
  ask.onsuccess = () => done(ask.result);
  ask.onerror = () => fail(ask.error);
});
const CHANGES = IDBKeyRange.bound('change:', 'change;'), BLOBS = IDBKeyRange.bound('blob:', 'blob;');
const changesOf = (keys, values) => new Map(keys.result.map((key, i) => [key.slice(7), values.result[i]]));

/** Ends when the browser has it on its disk. */
async function kept(mode, run) {
  const change = (await opened).transaction('kept', mode, { durability: 'strict' });
  const ends = new Promise((done, fail) => { change.oncomplete = done; change.onerror = change.onabort = () => fail(change.why ?? new Error('This browser can’t store the changes: ' + (change.error?.message ?? 'no reason given'))); });
  const result = run(change.objectStore('kept'), change);
  await ends;
  return result;
}

export const get = async (key) => (await kept('readonly', (all) => all.get(key))).result;
export const put = (key, value) => kept('readwrite', (all) => { all.put(value, key); });
/** Many at once: one step for each would take longer than asking GitHub. */
export const getAll = async (keys) => (await kept('readonly', (all) => keys.map((key) => all.get(key)))).map((one) => one.result);
export const putAll = (pairs) => kept('readwrite', (all) => { for (const [key, value] of pairs) all.put(value, key); });
export const blobKeys = async () => (await kept('readonly', (all) => all.getAllKeys(BLOBS))).result;
export async function allChanges() { return changesOf(...await kept('readonly', (all) => [all.getAllKeys(CHANGES), all.getAll(CHANGES)])); }

/**
 * Look and write in one step, with nobody in between, whether another tab or an older worker. `run` gets the id of the
 * site that is open and all changes, and returns `{ put: [[key, value]], gone: [key] }`. When it throws, nothing is written.
 */
export const step = (run) => kept('readwrite', (all, change) => {
  const id = all.get('opened'), keys = all.getAllKeys(CHANGES), values = all.getAll(CHANGES);
  values.onsuccess = () => {
    try {
      const { put: pairs = [], gone = [] } = run(id.result, changesOf(keys, values));
      for (const key of gone) all.delete(key);
      for (const [key, value] of pairs) all.put(value, key);
    } catch (error) { change.why = error; change.abort(); }
  };
});

let own = '', sums = {};
/** Say which cache has this version of the editor, and what each of its files must be. */
export const filesIn = (name, integrity) => { own = name; sums = integrity; };
/** Asks for a file of the editor itself, and fails when what is online is another version of it. */
export const fresh = (name) => new Request(name, { cache: 'reload', integrity: sums[name] ?? '' });
/**
 * A file of the editor itself, as it was when this worker was installed. It is there without a connection too. Files of
 * an older version can be left, when a browser stopped the worker that was removing them, so only the own ones count.
 */
export const asset = async (name) => await (await caches.open(own)).match(name) ?? fetch(fresh(name)).catch(() => { throw new Error('A part of the editor is missing in this browser. Close all its tabs, and open it again with a connection.'); });
