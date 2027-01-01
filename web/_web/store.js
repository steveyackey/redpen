// What is kept in this browser: `place` says what was opened, `blob:SHA` is a file as GitHub has it, and
// `change:PATH` a file that is not published yet, or null for a removed one.

const opened = new Promise((done, fail) => {
  const ask = indexedDB.open('redpen-web', 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore('kept');
  ask.onsuccess = () => done(ask.result);
  ask.onerror = () => fail(ask.error);
});

/** Ends when the browser has it on its disk. */
async function kept(mode, run) {
  const change = (await opened).transaction('kept', mode, { durability: 'strict' });
  const result = run(change.objectStore('kept'));
  await new Promise((done, fail) => { change.oncomplete = done; change.onerror = change.onabort = () => fail(new Error('This browser can’t store the changes: ' + (change.error?.message ?? 'no reason given'))); });
  return result;
}

export const get = async (key) => (await kept('readonly', (all) => all.get(key))).result;
/** All of it, or nothing. */
export const write = (pairs, gone = []) => kept('readwrite', (all) => { for (const [key, value] of pairs) all.put(value, key); for (const key of gone) all.delete(key); });

const CHANGES = IDBKeyRange.bound('change:', 'change;');
export async function allChanges() {
  const [keys, values] = await kept('readonly', (all) => [all.getAllKeys(CHANGES), all.getAll(CHANGES)]);
  return new Map(keys.result.map((key, i) => [key.slice(7), values.result[i]]));
}

export const blobKeys = async () => (await kept('readonly', (all) => all.getAllKeys(IDBKeyRange.bound('blob:', 'blob;')))).result;
/** Forget the site that was open, and what was not published of it. */
export const forget = () => kept('readwrite', (all) => { all.delete('place'); all.delete(CHANGES); });
