// A service worker in the place of `redpen edit`: it answers the addresses of the editor and the pages of the site
// with redpen as WebAssembly (`_web/engine.js`), and publishes through GitHub (`_web/site.js`).
import { marked, plainDir, Site } from './_web/site.js';
import { GitHub } from './_web/github.js';
import { account, signOut } from './_web/session.js';
import { allChanges, asset, filesIn, fresh, get, put } from './_web/store.js';

/** Names this version of the editor. scripts/build-web-editor.sh puts it in. */
const BUILD = 'BUILD';
/** What each file of this version must be, as `integrity` has it, from the same script: one can be put online while a browser loads another. */
const SUMS = {};
const CACHE = 'redpen-' + BUILD, FILES = ['/_web/', '/_web/start.css', '/_web/start.js', '/_web/pen.svg', '/_web/favicon.svg', '/_web/edit.js', '/_web/redpen.wasm'];
/** Requests that write nothing in the site. */
const ASKS = /\/(render|stash|links|compare|trial|places|newer|publish)$/;
/** What `web/signin` answers. */
const SIGNIN = /^\/auth\/(app|start|callback|token|out)$/;
/** A test may name another GitHub. Anywhere else, a link could send the access token to a stranger. */
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const encoder = new TextEncoder(), decoder = new TextDecoder();
const headed = (type) => ({ 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: headed('application/json') });

const listeners = new Set();
const tellPages = (event, data) => { for (const one of listeners) try { one.enqueue(encoder.encode(`event: ${event}\ndata: ${data}\n\n`)); } catch { listeners.delete(one); } };

let open = null;
/** The site that is open, started again after the browser stopped this worker. */
async function working() {
  const mine = open ??= Site.again(tellPages);
  let site;
  try { site = await mine; } catch (error) { if (open === mine) open = null; throw error; }
  if (site && !site.dead && !site.engine.dead) return site;
  if (open === mine) open = null;
  return site && working();
}

// ---- What the page for opening a site and `_web/edit.js` ask --------------------------------------------

/** Every change that is stored, but only if all of them are published or thrown away. */
async function settled(site) {
  const stored = await allChanges(), { repo, branch } = site.place;
  const lost = await site.answered();
  const { out, ignored } = await site.differences();
  if (lost || out.size || ignored.length) throw new Error(`There are changes to ${repo} (${branch}) in this browser that are not published yet. Publish them, or give them up on the page where you open a site.`);
  return new Set([...stored.values()].map((one) => one.stamp));
}
/** Run `job` while the site that is open, if it can be, publishes nothing. */
const alone = async (job) => {
  for (;;) {
    const site = await working().catch(() => null);
    if (!site) return job(null);
    // Who was before may have opened another one.
    const done = await site.alone(async () => await working().catch(() => null) === site ? { is: await job(site) } : null);
    if (done) return done.is;
  }
};
const GONE = 'Another site or branch, or a newer editor, was opened in this browser, so this page can’t be saved any more. Copy what you wrote since, and load the page again.';

const actions = {
  async open({ api, repo, branch, main, make, dir, token }, say) {
    const place = await get('place');
    await alone(async (site) => {
      let given = new Set();
      // The form can't show the token that is here already.
      if (!token && place?.repo === repo) token = await get('token');
      if (main) branch = await new GitHub({ api: LOCAL ? api : undefined, repo, token }).mainBranch();
      if (place) {
        const again = place.repo === repo && place.dir === plainDir(dir) && (make ? make === place.branch : !branch || branch === place.branch);
        try {
          if (!site) throw new Error(`The site ${place.repo} (${place.branch}), which is open in this browser, can’t be read. Close it first.`);
          given = await settled(site);
        } catch (error) {
          if (!again) throw error;
          // Go on with the changes. Publish brings in what is new.
          if (token) { await put('token', token); if (site) site.github.token = token; }
          if (!site) await working();
          return;
        }
      }
      open = Promise.resolve(await Site.open({ api: LOCAL ? api : undefined, repo, branch, make, dir, token }, given, tellPages, say));
    });
  },
  /** The branches of a repository that is not open yet, and which is the main one. */
  async choices({ api, repo, token }) {
    if (!token && (await get('place'))?.repo === repo) token = await get('token');
    const github = new GitHub({ api: LOCAL ? api : undefined, repo, token });
    const [main, branches] = await Promise.all([github.mainBranch(), github.branches()]);
    return { main, branches };
  },
  /** Who is signed in, and what they can open. */
  async account({ api }) {
    const is = await account();
    if (!is?.signed) return { signin: !!is, ...is };
    const github = new GitHub({ api: LOCAL ? api : undefined });
    try {
      // Without a name to show, one can still open a site.
      const [repositories, person] = await Promise.all([github.repositories(), github.person().catch((error) => ({ why: 'GitHub does not say who you are: ' + (error.said || error.message) }))]);
      if (person.why) repositories.why.push(person.why);
      return { signin: true, ...is, repositories, person: person.why ? null : person };
    } catch (error) {
      // The cookie was there, but GitHub takes it no more.
      if (error.status === 401) return { signin: true, signed: false, why: 'Your sign-in with GitHub has ended. Sign in again: your changes are kept.' };
      return { signin: true, ...is, why: error.message };
    }
  },
  /** After a Publish that runs: it must not go on as the next person. */
  async out() { await alone(signOut); },
  /** `seen` are the changes that the answer is about. */
  async place() {
    const place = await get('place'), version = BUILD;
    // A browser can have stopped this worker before it was done with that.
    await tidy();
    if (!place) return { open: false, version };
    const changes = await allChanges(), site = await working().catch(() => null), { repo, branch, dir } = place;
    const files = site ? await site.differences().then(({ out, ignored }) => out.size + ignored.length) : [...changes.keys()].filter((path) => !path.startsWith('.redpen-trash/')).length;
    return { open: true, version, repo, branch, dir, signed: !!(await get('token') || await get('session')), changes: files || (place.sent?.length ? 1 : 0), seen: [...changes.values()].map((one) => one.stamp), notes: site?.notes ?? [] };
  },
  async close({ seen }) { await alone(async () => { await Site.forget(new Set(seen)); open = null; }); },
  async branches() { return { branches: await (await working()).github.branches() }; },
  /** Another branch of the same site, or a new one: then `id` says which site the page shows that asks. */
  async branch({ branch, make, id }, say) {
    await alone(async (site) => {
      if (!site) throw new Error('No site is open.');
      if (make) {
        // The browser may ask twice.
        if (site.place.branch === make && site.place.from + BUILD === id) return;
        if (site.place.id + BUILD !== id) throw new Error(GONE);
        await site.fork(make);
        open = null;
        return;
      }
      const given = await settled(site);
      open = Promise.resolve(await Site.open({ ...site.place, branch, token: site.github.token }, given, tellPages, say));
    });
  },
};

async function own(action, request, client) {
  if (request.headers.get('X-Redpen-Edit') !== '1') return json({ error: 'Only the editor may ask this.' }, 403);
  if (!Object.hasOwn(actions, action)) return json({ error: 'Not found.' }, 404);
  try {
    const page = await clients.get(client);
    return json(await actions[action](request.method === 'POST' ? await request.json() : {}, (text) => page?.postMessage(text)) ?? {});
  } catch (error) { return json({ error: error.message }, 409); }
}

// ---- What the editor asks -------------------------------------------------------------------------------

function events(site, url) {
  // It says which version this is, and lets a page that was away catch up.
  const first = site.engine.ask('GET', url.pathname + url.search).body;
  let mine;
  return new Response(new ReadableStream({ start(controller) { mine = controller; listeners.add(mine); mine.enqueue(first); }, cancel() { listeners.delete(mine); } }), { headers: headed('text/event-stream') });
}

async function publishing(site, method, body) {
  const about = { on: !!await site.github.key(), message: '', running: false, result: {} };
  if (method === 'GET') return json(about);
  if (!about.on) return json({ error: 'You are not signed in to GitHub. Sign in on the page where you open a site: your changes are kept.' }, 409);
  try { return json({ ...about, result: await site.publish(JSON.parse(decoder.decode(body))) }); } catch (error) { return json({ ...about, result: { end: 'failed', why: error.message } }); }
}

async function answer(request, url) {
  const site = await working(), api = url.pathname.startsWith('/_redpen/api/');
  if (!site) return api ? json({ error: 'No site is open.' }, 409) : Response.redirect('/_web/');
  // Who types the plain address wants the editor. Only its own pages lead to the home page of the site, which is there too.
  if (url.pathname === '/' && request.destination === 'document' && !request.referrer.startsWith(location.origin + '/')) return Response.redirect('/_redpen/edit');
  const from = request.headers.get('X-Redpen-Site');
  if (from && from !== site.place.id + BUILD) return json({ error: GONE }, 410);
  // Nobody may take for saved what is only in memory.
  if (site.unkept) await site.keep();
  if (url.pathname === '/_redpen/events') return events(site, url);
  const body = new Uint8Array(await request.arrayBuffer()), headers = { 'Sec-Fetch-Dest': request.destination };
  if (request.headers.get('X-Redpen-Edit') === '1') headers['X-Redpen-Edit'] = '1';
  if (api && headers['X-Redpen-Edit']) {
    if (url.pathname.endsWith('/api/branch')) return json({ name: site.place.branch, about: '' });
    if (url.pathname.endsWith('/api/publish')) return publishing(site, request.method, body);
    // redpen can measure or shrink a picture only when it has it.
    const about = url.pathname.endsWith('/api/image') ? url.searchParams.get('url') : url.pathname.endsWith('/api/optimize') ? JSON.parse(decoder.decode(body)).url : null;
    for (const one of about?.startsWith('/') ? [about, ...['.webp', '.avif'].map((kind) => about.replace(/\.\w+$/, kind))] : []) {
      const mark = marked(site.engine.ask('GET', one).body);
      if (mark) await site.bring(mark);
    }
  }
  const reply = site.engine.ask(request.method, url.pathname + url.search, headers, body);
  if (request.method === 'POST' && !ASKS.test(url.pathname)) await site.keep();
  const mark = marked(reply.body);
  let bytes = mark ? await site.fetch(mark) : reply.body;
  const out = new Headers(reply.headers);
  if (url.pathname === '/_redpen/edit/app.js') bytes = new Blob([bytes, `\nconst SITE = '${site.place.id}${BUILD}';\n`, await (await asset('/_web/edit.js')).blob()]);
  // The site's own scripts would share this address with the editor, and could read the access token.
  if (url.pathname !== '/_redpen/edit') out.append('Content-Security-Policy', "script-src 'none'; object-src 'none'; form-action 'none'");
  return new Response([204, 301, 302, 303, 304].includes(reply.status) ? null : bytes, { status: reply.status, headers: out });
}

// A newer worker waits until no page of the older one is left, so two never work on the same changes. Browsers see to that
// only when all tabs are closed, and then show the older one once more. So the only tab can ask for the newer one: `giveWay`
// holds back a page that loads, and `_web/start.js` loads its page again when nobody did anything there yet.
filesIn(CACHE, SUMS);
/** Remove the files of older versions. They are first in the list, and those of a newer one, which may be coming just now, last. */
async function tidy() { const names = await caches.keys(); for (const name of names.slice(0, Math.max(0, names.indexOf(CACHE)))) await caches.delete(name); }
const tabs = async () => (await clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((one) => one.frameType !== 'nested');
addEventListener('install', (event) => event.waitUntil((async () => {
  const all = await Promise.all(FILES.map(async (name) => { const response = await fetch(fresh(name)); if (!response.ok) throw new Error(`${name}: ${response.status}`); return [name, response]; }));
  // Files of the same version can be left from before it was taken back. In a new place they are the last in the list again.
  await caches.delete(CACHE);
  const cache = await caches.open(CACHE);
  for (const [name, response] of all) await cache.put(name, response);
})()));
addEventListener('activate', (event) => event.waitUntil((async () => { await tidy(); await clients.claim(); })()));
const respond = async (request, url) => url.pathname.startsWith('/_web/') ? FILES.includes(url.pathname) ? asset(url.pathname) : fetch(request) : answer(request, url).catch((error) => url.pathname.startsWith('/_redpen/api/') ? json({ error: error.message }, 500)
    : new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>redpen</title><link rel="stylesheet" href="/_web/start.css"><main><h1>This did not work</h1><p class="lead">${error.message.replace(/[<&]/g, (c) => `&#${c.charCodeAt(0)};`)}</p><p><a class="button primary" href="/_web/">Open a site</a></p></main>`, { status: 500, headers: headed('text/html') }));
/** When a page was last held back. The next one a moment later gets its answer, so no page loads for ever when the newer worker can't take over. */
let held = 0;
/** How many requests are being answered. */
let busy = 0;
const counted = async (job) => { busy++; try { return await job(); } finally { busy--; } };
// The worker that waits decides, and only now: a tab that is being loaded is not in the list yet when its page is asked for.
addEventListener('message', (event) => {
  if (event.data === 'take over') event.waitUntil((async () => {
    const others = async () => (await tabs()).some((one) => one.id !== event.source.id);
    // The page that was in this tab before can still be in the list for a moment.
    for (let i = 0; i < 5 && await others(); i++) await new Promise((done) => setTimeout(done, 100));
    if (await others()) event.source.postMessage('stay'); else await skipWaiting();
  })());
});
/**
 * Let the newer worker answer this page, unless another tab is open. The page loads again when that is settled. The newer
 * one can't begin before this one is done, such as with a Publish, and would then do so under a page that is open by then.
 */
async function giveWay() {
  for (let i = 0; busy && i < 20; i++) await new Promise((done) => setTimeout(done, 100));
  if (busy || (await tabs()).length > 1 || !registration.waiting) return null;
  held = Date.now();
  // `Refresh` instead of a script leaves the page empty in Chromium when its address has a `#`.
  return new Response(`<!doctype html><meta name="color-scheme" content="light dark"><title>redpen</title><script>
    const again = () => { clearTimeout(late); location.reload(); }, late = setTimeout(again, 2000), worker = navigator.serviceWorker;
    for (const name of ['controllerchange', 'message']) worker.addEventListener(name, again, { once: true });
    worker.startMessages();
    worker.getRegistration().then(({ waiting }) => waiting ? waiting.postMessage('take over') : again());
  </script>`, { headers: headed('text/html') });
}
addEventListener('fetch', (event) => {
  const { request, clientId } = event, url = new URL(request.url);
  if (url.origin !== location.origin || url.pathname === '/sw.js' || SIGNIN.test(url.pathname)) return;
  if (request.destination === 'document' && registration.waiting && Date.now() - held > 3000) return event.respondWith(giveWay().then((gone) => gone ?? counted(() => respond(request, url))));
  if (url.pathname.startsWith('/_web/api/')) return event.respondWith(counted(() => own(url.pathname.slice(10), request, clientId)));
  if (!url.pathname.startsWith('/_web/') || FILES.includes(url.pathname)) event.respondWith(counted(() => respond(request, url)));
});
