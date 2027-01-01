// A service worker in the place of `redpen edit`: it answers the editor's own addresses with redpen as
// WebAssembly, and keeps the working copy in this browser until it goes to GitHub.
import { Engine } from './_web/engine.js';
import { GitHub } from './_web/github.js';

const LAZY = /\.(png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|mp4|webm|mp3|pdf|zip)$/i;
const ASKS = /\/(render|stash|links|compare|trial|places|newer)$/;
const encoder = new TextEncoder();

// ---- What is kept in this browser: `place`, `blob:SHA`, and `change:PATH` -------------------------------

const opened = new Promise((done, fail) => {
  const ask = indexedDB.open('redpen-web', 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore('kept');
  ask.onsuccess = () => done(ask.result);
  ask.onerror = () => fail(ask.error);
});
const store = async (mode, run) => {
  const change = (await opened).transaction('kept', mode), kept = change.objectStore('kept');
  const result = run(kept);
  await new Promise((done, fail) => { change.oncomplete = done; change.onerror = change.onabort = () => fail(change.error); });
  return result?.result;
};
const get = (key) => store('readonly', (kept) => kept.get(key));
const write = (pairs, gone = []) => store('readwrite', (kept) => { for (const [key, value] of pairs) kept.put(value, key); for (const key of gone) kept.delete(key); });
const CHANGES = IDBKeyRange.bound('change:', 'change;');
const allChanges = async () => {
  let keys, values;
  await store('readonly', (kept) => { keys = kept.getAllKeys(CHANGES); values = kept.getAll(CHANGES); });
  return new Map(keys.result.map((key, i) => [key.slice(7), values.result[i]]));
};

// ---- The working copy -----------------------------------------------------------------------------------

/** `{ engine, github, place, now, changes }`. `place` says what was loaded, `now` has each text file as it is. */
let open = null;
let compiled = null;
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);

async function blobs(github, files, dir, tell = () => {}) {
  const at = dir ? dir + '/' : '';
  const wanted = [...files].filter(([path]) => !LAZY.test(path));
  const found = new Map();
  let done = 0;
  const queue = wanted.values();
  await Promise.all(Array.from({ length: 16 }, async () => {
    for (const [path, { sha }] of queue) {
      let bytes = await get('blob:' + sha);
      if (!bytes) { bytes = await github.blob(sha, at + path); await write([['blob:' + sha, bytes]]); }
      found.set(path, bytes);
      if (++done % 20 === 0) tell(`Loading ${done} of ${wanted.length} files…`);
    }
  }));
  return found;
}

/** Start redpen on what `place` names, with the changes that are not published yet. */
async function start(place, tell) {
  const github = new GitHub(place);
  github.at = place.head;
  const texts = await blobs(github, place.files, place.dir, tell);
  compiled ??= WebAssembly.compileStreaming(fetch('/_web/redpen.wasm'));
  const engine = await Engine.start(await compiled);
  const changes = await allChanges();
  const now = new Map();
  // A picture is an empty file to redpen until somebody looks at it.
  for (const path of place.files.keys()) { const bytes = texts.get(path) ?? new Uint8Array(); engine.put(path, bytes); now.set(path, bytes); }
  for (const [path, bytes] of changes) if (bytes) { engine.put(path, bytes); now.set(path, bytes); } else { engine.call('rp_remove', path); now.delete(path); }
  const fault = engine.open();
  if (!now.has('site.yaml')) throw new Error('There is no site.yaml here, so this is not a site made with redpen.');
  return { engine, github, place, now, changes, fault };
}
const working = () => open ??= get('place').then((place) => place && start(place)).catch((error) => { open = null; throw error; });

async function load({ repo, branch, dir = '', token = '', api }, tell) {
  const github = new GitHub({ api, repo, token });
  dir = dir.replace(/^\/+|\/+$/g, '');
  branch ||= await github.mainBranch();
  tell('Reading the list of files…');
  const head = await github.head(branch);
  const place = { api, repo, branch, dir, token, head, ...await github.files(head, dir) };
  if (!place.files.has('site.yaml')) throw new Error('There is no site.yaml here, so this is not a site made with redpen.');
  const next = await start(place, tell);
  await write([['place', place]]);
  open = Promise.resolve(next);
}

/** Keep what the last request changed. It is in the browser's storage before the editor says "Saved". */
async function keep(w) {
  const there = new Set(w.engine.list()), pairs = [], gone = [];
  const note = (path, bytes) => {
    const was = w.place.files.get(path);
    if (!bytes && !was) { w.changes.delete(path); gone.push('change:' + path); } else { w.changes.set(path, bytes); pairs.push(['change:' + path, bytes]); }
  };
  for (const path of there) {
    const bytes = w.engine.read(path), was = w.now.get(path);
    if (was && same(was, bytes)) continue;
    w.now.set(path, bytes);
    note(path, bytes);
  }
  for (const path of w.now.keys()) if (!there.has(path)) { w.now.delete(path); note(path, null); }
  if (pairs.length || gone.length) await write(pairs, gone);
}

// ---- Publishing: the same answers as `redpen edit` gives ------------------------------------------------

const hex = (bytes) => new Uint8Array(bytes).toHex();
const blobName = async (bytes) => hex(await crypto.subtle.digest('SHA-1', await new Blob([`blob ${bytes.length}\0`, bytes]).arrayBuffer()));
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const siteOf = (w) => JSON.parse(new TextDecoder().decode(w.engine.ask('GET', '/_redpen/api/site', { 'X-Redpen-Edit': '1' }).body));

/** What differs from the branch: path → `{ state, id, bytes }`. The trash stays in this browser. */
async function differences(w) {
  const out = new Map();
  for (const [path, bytes] of [...w.changes].sort(([a], [b]) => a < b ? -1 : 1)) {
    if (path.startsWith('.redpen-trash/')) continue;
    const was = w.place.files.get(path), id = bytes ? await blobName(bytes) : '';
    if (was?.sha !== id && (was || bytes)) out.set(path, { state: !was ? 'new' : bytes ? 'changed' : 'gone', id, bytes });
  }
  return out;
}

async function publishList(w) {
  const files = [...await differences(w)].map(([path, { state, id }]) => ({ path, state, id }));
  const token = hex(await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify([w.place.head, files]))));
  const pages = Object.fromEntries(siteOf(w).docs.filter((doc) => files.some((one) => one.path === doc.path)).map((doc) => [doc.path, doc]));
  return { end: 'listed', files, others: [], ignored: [], head: w.place.head, token, pages };
}

/** Bring in what somebody else put on the branch. Text that changed on both sides is a clash, and then nothing changes. */
async function join(w, head) {
  const { place } = w, next = await w.github.files(head, place.dir), mine = await differences(w);
  const theirs = [...new Set([...place.files.keys(), ...next.files.keys()])].filter((path) => place.files.get(path)?.sha !== next.files.get(path)?.sha);
  const clash = theirs.filter((path) => mine.has(path) && mine.get(path).id !== (next.files.get(path)?.sha ?? ''));
  if (clash.length) return { end: 'clash', files: clash };
  const texts = await blobs(w.github, theirs.filter((path) => next.files.has(path)).map((path) => [path, next.files.get(path)]), place.dir);
  for (const path of theirs) {
    if (mine.has(path)) continue;
    if (next.files.has(path)) { const bytes = texts.get(path) ?? new Uint8Array(); w.engine.put(path, bytes); w.now.set(path, bytes); } else { w.engine.call('rp_remove', path); w.now.delete(path); }
  }
  w.place = { ...place, head, ...next };
  await write([['place', w.place]]);
  tellPages('reload', new TextDecoder().decode(w.engine.call('rp_refresh')));
  return { end: 'joined', files: theirs };
}

async function publish(w, { token }) {
  const fault = siteOf(w).error;
  if (fault) return { end: 'failed', why: 'The site does not build now, so nothing can go online. ' + fault };
  const list = await publishList(w);
  if (!token) return list;
  if (token !== list.token) return { end: 'moved' };
  const head = await w.github.head(w.place.branch);
  if (head !== w.place.head) return join(w, head);
  const changes = await differences(w), [first] = changes.keys(), { place } = w;
  const name = list.pages[first]?.title ? `“${list.pages[first].title}”` : first;
  const message = `Update ${name}` + (changes.size > 1 ? ` and ${changes.size - 1} more ${changes.size === 2 ? 'file' : 'files'}` : '');
  const made = await w.github.commit({ ...place, changes: new Map([...changes].map(([path, { bytes }]) => [path, bytes])), message });
  if (!made) return { end: 'moved' };
  w.place = { ...place, head: made, ...await w.github.files(made, place.dir) };
  // What was typed meanwhile stays a change.
  const done = [...changes].filter(([path, { bytes }]) => w.changes.get(path) === bytes).map(([path]) => path);
  for (const path of done) w.changes.delete(path);
  await write([['place', w.place], ...[...changes].filter(([, { bytes }]) => bytes).map(([, { id, bytes }]) => ['blob:' + id, bytes])], done.map((path) => 'change:' + path));
  return { end: 'online' };
}

// ---- Requests -------------------------------------------------------------------------------------------

const listeners = new Set();
const tellPages = (event, data) => { for (const one of listeners) try { one.enqueue(encoder.encode(`event: ${event}\ndata: ${data}\n\n`)); } catch { listeners.delete(one); } };

async function own(action, request, client) {
  if (request.headers.get('X-Redpen-Edit') !== '1') return json({ error: 'Only the editor may ask this.' }, 403);
  const tell = async (text) => (await self.clients.get(client))?.postMessage(text);
  try {
    const body = request.method === 'POST' ? await request.json() : {};
    if (action === 'open') {
      const old = await get('place');
      if (old && (await allChanges()).size) {
        const again = old.repo === body.repo && old.dir === (body.dir ?? '').replace(/^\/+|\/+$/g, '') && (!body.branch || body.branch === old.branch);
        if (!again) throw new Error(`There are changes to ${old.repo} (${old.branch}) in this browser that are not published yet. Open it again and publish them first.`);
        if (body.token) { old.token = body.token; await write([['place', old]]); }
        open = null;
        await working();
      } else await load(body, tell);
      return json({});
    }
    const w = await working();
    if (!w) throw new Error('No site is open.');
    if (action === 'place') return json({ repo: w.place.repo, branch: w.place.branch, requests: w.github.requests });
    if (action === 'branches') return json({ branches: await w.github.branches() });
    if (action === 'branch') {
      if ((await differences(w)).size) throw new Error('Publish your changes first. They belong to the branch ' + w.place.branch + '.');
      await write([], [...w.changes.keys()].map((path) => 'change:' + path));
      await load({ ...w.place, branch: body.branch }, tell);
      return json({});
    }
    return json({ error: 'Not found.' }, 404);
  } catch (error) { return json({ error: error.message }, error.status ?? 409); }
}

async function answer(event, url) {
  const { request } = event;
  const w = await working();
  if (!w) return Response.redirect('/_web/');
  if (url.pathname === '/_redpen/events') {
    const version = new TextDecoder().decode(w.engine.ask('GET', '/_redpen/version').body);
    let mine;
    return new Response(new ReadableStream({ start(controller) { mine = controller; listeners.add(mine); mine.enqueue(encoder.encode(`event: ready\ndata: ${version}\n\n`)); }, cancel() { listeners.delete(mine); } }), { headers: { 'Content-Type': 'text/event-stream' } });
  }
  const body = new Uint8Array(await request.arrayBuffer());
  const headers = { 'Sec-Fetch-Dest': request.destination };
  if (request.headers.get('X-Redpen-Edit') === '1') headers['X-Redpen-Edit'] = '1';
  if (url.pathname === '/_redpen/api/publish' && headers['X-Redpen-Edit']) {
    const about = { on: !!w.place.token, message: '', running: false, result: {} };
    if (request.method === 'GET') return json(about);
    try { return json({ ...about, result: await publish(w, JSON.parse(new TextDecoder().decode(body))) }); } catch (error) { return json({ ...about, result: { end: 'failed', why: error.message } }); }
  }
  const reply = w.engine.ask(request.method, url.pathname + url.search, headers, body);
  if (request.method === 'POST' && !ASKS.test(url.pathname)) await keep(w);
  const out = new Headers(reply.headers);
  let bytes = reply.body;
  const path = decodeURIComponent(url.pathname);
  if (reply.status === 200 && !bytes.length && LAZY.test(path)) {
    const found = [...w.place.files].find(([name]) => name === 'static' + path);
    if (found) bytes = await w.github.blob(found[1].sha, (w.place.dir ? w.place.dir + '/' : '') + found[0]);
  }
  if (url.pathname === '/_redpen/edit') bytes = encoder.encode(new TextDecoder().decode(bytes).replace('</body>', '<script type="module" src="/_web/branch.js"></script></body>'));
  // The site's own scripts would run beside the editor and could read the token.
  else if (!url.pathname.startsWith('/_redpen/')) out.set('Content-Security-Policy', "script-src 'none'; object-src 'none'; form-action 'none'");
  return new Response([204, 301, 302, 303, 304].includes(reply.status) ? null : bytes, { status: reply.status, headers: out });
}

addEventListener('install', () => skipWaiting());
addEventListener('activate', (event) => event.waitUntil(clients.claim()));
addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin || url.pathname === '/sw.js') return;
  if (url.pathname.startsWith('/_web/api/')) return event.respondWith(own(url.pathname.slice(10), event.request, event.clientId));
  if (url.pathname.startsWith('/_web/')) return;
  event.respondWith(answer(event, url).catch((error) => url.pathname.startsWith('/_redpen/api/') ? json({ error: error.message }, 500) : new Response('The editor stopped: ' + error.message, { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })));
});
