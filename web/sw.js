// A service worker in the place of `redpen edit`: it answers the addresses of the editor and the pages of the site
// with redpen as WebAssembly (`_web/engine.js`), and publishes through GitHub (`_web/site.js`).
import { marked, plainDir, Site } from './_web/site.js';
import { allChanges, forget, get, write } from './_web/store.js';

/** Requests that write nothing in the site. */
const ASKS = /\/(render|stash|links|compare|trial|places|newer|publish)$/;
/** A test may name another GitHub. Anywhere else, a link could send the access token to a stranger. */
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const encoder = new TextEncoder(), decoder = new TextDecoder();
const headed = (type) => ({ 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: headed('application/json') });

const listeners = new Set();
const tellPages = (event, data) => { for (const one of listeners) try { one.enqueue(encoder.encode(`event: ${event}\ndata: ${data}\n\n`)); } catch { listeners.delete(one); } };

let open = null;
/** The site that is open, started again after the browser stopped this worker. */
const working = () => open ??= Site.again(tellPages).then((site) => { if (!site) open = null; return site; }, (error) => { open = null; throw error; });
const unpublished = async (site) => { const { out, ignored } = await site.differences(); return [...out.keys(), ...ignored]; };

// ---- What the page for opening a site and `_web/edit.js` ask --------------------------------------------

const actions = {
  async open({ api, repo, branch, dir, token }, say) {
    const place = await get('place');
    if (place && (await allChanges()).size) {
      if (place.repo === repo && place.dir === plainDir(dir) && (!branch || branch === place.branch)) {
        // Go on with the changes. Publish brings in what is new.
        await write([['place', { ...place, token: token || place.token }]]);
        open = null;
        return void await working();
      }
      // What was thrown away is kept only to bring it back, so it is not in the way.
      const site = await working();
      const left = await unpublished(site);
      if (left.length) throw new Error(`There are changes to ${place.repo} (${place.branch}) in this browser that are not published yet. Go on with that site, or give them up first.`);
      await forget();
    }
    open = null;
    const site = await Site.open({ api: LOCAL ? api : undefined, repo, branch, dir, token }, tellPages, say);
    open = Promise.resolve(site);
  },
  async place() {
    const place = await get('place');
    if (!place) return { open: false };
    const site = open && await open.catch(() => null), { repo, branch, dir, token } = place;
    return { open: true, repo, branch, dir, signed: !!token, changes: site ? (await unpublished(site)).length : [...(await allChanges()).keys()].filter((path) => !path.startsWith('.redpen-trash/')).length, notes: site?.notes ?? [] };
  },
  async close() { const site = open && await open.catch(() => null); open = null; await site?.busy; await forget(); },
  async branches() { return { branches: await (await working()).github.branches() }; },
  async branch({ branch }, say) {
    const site = await working();
    await site.alone(async () => {
      if ((await unpublished(site)).length) throw new Error(`Publish your changes first. They belong to the branch “${site.place.branch}”.`);
      const { turn } = site;
      const last = () => { if (site.turn !== turn) throw new Error('Something was changed meanwhile, so the branch is still the same.'); site.closed = true; };
      try { open = Promise.resolve(await Site.open({ ...site.place, branch }, tellPages, say, last)); } catch (error) { if (site.closed) open = null; throw error; }
    });
    tellPages('reload', 'branch');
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

async function events(site) {
  const version = decoder.decode(site.engine.ask('GET', '/_redpen/version').body);
  let mine;
  return new Response(new ReadableStream({
    start(controller) { mine = controller; listeners.add(mine); mine.enqueue(encoder.encode(`event: ready\ndata: ${version}\n\n`)); },
    cancel() { listeners.delete(mine); },
  }), { headers: headed('text/event-stream') });
}

async function publishing(site, method, body) {
  const about = { on: !!site.place.token, message: '', running: false, result: {} };
  if (method === 'GET') return json(about);
  if (!about.on) return json({ error: 'Publishing needs an access token.' }, 409);
  try { return json({ ...about, result: await site.publish(JSON.parse(decoder.decode(body))) }); } catch (error) { return json({ ...about, result: { end: 'failed', why: error.message } }); }
}

async function answer(request, url) {
  const site = await working(), api = url.pathname.startsWith('/_redpen/api/');
  if (!site) return api ? json({ error: 'No site is open.' }, 409) : Response.redirect('/_web/');
  if (url.pathname === '/_redpen/events') return events(site);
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
  if (url.pathname === '/_redpen/edit/app.js') bytes = new Blob([bytes, await (await fetch('/_web/edit.js')).blob()]);
  // The site's own scripts would share this address with the editor, and could read the access token.
  if (url.pathname !== '/_redpen/edit') out.append('Content-Security-Policy', "script-src 'none'; object-src 'none'; form-action 'none'");
  return new Response([204, 301, 302, 303, 304].includes(reply.status) ? null : bytes, { status: reply.status, headers: out });
}

addEventListener('install', () => skipWaiting());
addEventListener('activate', (event) => event.waitUntil(clients.claim()));
addEventListener('fetch', (event) => {
  const { request, clientId } = event, url = new URL(request.url);
  if (url.origin !== location.origin || url.pathname === '/sw.js') return;
  if (url.pathname.startsWith('/_web/api/')) return event.respondWith(own(url.pathname.slice(10), request, clientId));
  if (url.pathname.startsWith('/_web/')) return;
  event.respondWith(answer(request, url).catch((error) => url.pathname.startsWith('/_redpen/api/') ? json({ error: error.message }, 500)
    : new Response(`<!doctype html><meta charset="utf-8"><title>redpen</title><p>${error.message.replace(/[<&]/g, (c) => `&#${c.charCodeAt(0)};`)}</p><p><a href="/_web/">Open a site</a></p>`, { status: 500, headers: headed('text/html') })));
});
