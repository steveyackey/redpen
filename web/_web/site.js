// The working copy of a site: the branch as GitHub has it, and what was changed since. It lives in redpen's disk in
// memory, and every change is in this browser's storage before the editor says "Saved".
import { Engine } from './engine.js';
import { GitHub } from './github.js';
import { attributes, ignoring } from './rules.js';
import { allChanges, blobKeys, get, write } from './store.js';

const LATER = /\.(png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|mp4|webm|mov|mp3|wav|pdf|zip)$/i;
const TRASH = '.redpen-trash/';
const encoder = new TextEncoder(), decoder = new TextDecoder();
const hex = (bytes) => new Uint8Array(bytes).toHex();
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const textOf = (bytes) => { try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; } };
export const plainDir = (dir = '') => dir.replace(/^\/+|\/+$/g, '');

// A picture is not fetched before somebody looks at it. Until then redpen has a file with its name at GitHub, which
// stays right when the picture is moved, copied, or thrown away.
const MARK = 'redpen: this file is at GitHub, as ';
const markFor = (sha) => encoder.encode(MARK + sha);
/** The name of the file that `bytes` stand for, or null for a real file. */
export function marked(bytes) {
  if (bytes.length !== MARK.length + 40) return null;
  const text = decoder.decode(bytes);
  return text.startsWith(MARK) ? text.slice(MARK.length) : null;
}

const names = new WeakMap();
/** The name that Git gives a file. */
async function nameOf(bytes) {
  const known = marked(bytes) ?? names.get(bytes);
  if (known) return known;
  const name = hex(await crypto.subtle.digest('SHA-1', await new Blob([`blob ${bytes.length}\0`, bytes]).arrayBuffer()));
  names.set(bytes, name);
  return name;
}

let compiled = null;

export class Site {
  /**
   * `place` is `{ api, repo, branch, dir, token, head, tree, files, rules, outside, sent }`: what was opened, and the
   * branch as it was then. `now` has each file as redpen has it, and `changes` those that GitHub doesn't have like that.
   * `turn` counts changes. `tell` is called with news for the open pages.
   */
  constructor(place, tell) { Object.assign(this, { place, tell, github: new GitHub(place), now: new Map(), changes: new Map(), turn: 0, busy: Promise.resolve(), notes: [] }); }

  /** The site that is open in this browser, or null. */
  static async again(tell, say) { const place = await get('place'); return place ? new Site(place, tell).start(say) : null; }

  /** Open the newest version of a site. What is open already is left alone when that, or `last` at the end, fails. */
  static async open({ api, repo, branch, dir, token }, tell, say, last = () => {}) {
    const github = new GitHub({ api, repo, token });
    branch ||= await github.mainBranch();
    say('Reading the list of files…');
    const head = await github.head(branch);
    const place = { api, repo, branch, dir: plainDir(dir), token, head, ...await github.files(head, plainDir(dir)) };
    const site = await new Site(place, tell).start(say, new Map());
    // Files of earlier versions are not needed again.
    const needed = new Set([...place.files.values()].map((one) => 'blob:' + one.sha).concat([...place.rules.values(), ...place.outside.values()].map((sha) => 'blob:' + sha)));
    const old = [...(await allChanges()).keys()].map((path) => 'change:' + path), blobs = await blobKeys();
    last();
    await write([['place', place]], old.concat(blobs.filter((key) => !needed.has(key))));
    return site;
  }

  inRepository(path) { return (this.place.dir ? this.place.dir + '/' : '') + path; }

  /** The bytes of files in the repository, `[path, sha]` each, from this browser where it has them. */
  async bytes(wanted, at, say = () => {}) {
    const found = new Map(), queue = [...wanted].values();
    let done = 0;
    await Promise.all(Array.from({ length: 16 }, async () => {
      for (const [path, sha] of queue) {
        let bytes = await get('blob:' + sha);
        if (!bytes) { bytes = await this.github.blob(sha, at, path); await write([['blob:' + sha, bytes]]); }
        found.set(path, bytes);
        if (++done % 20 === 0) say(`Loading ${done} of ${wanted.length} files…`);
      }
    }));
    return found;
  }

  /** What redpen gets for `paths` of the commit `head`, whose files are `files`: texts as they are, and a mark for the rest. */
  async contents(paths, head, files, say) {
    const out = new Map(), wanted = [], links = [];
    for (const path of paths) {
      const { sha, mode } = files.get(path);
      if (mode === '120000') links.push(path); else if (!LATER.test(path)) wanted.push([this.inRepository(path), sha]); else out.set(path, markFor(sha));
    }
    const texts = await this.bytes(wanted, head, say);
    for (const [path] of wanted) out.set(path.slice(this.inRepository('').length), texts.get(path));
    for (const path of links) {
      // A link to a file is that file here. Publishing never writes to one.
      const text = decoder.decode((await this.bytes([[this.inRepository(path), files.get(path).sha]], head)).get(this.inRepository(path)));
      const to = new URL(text, 'https://x/' + this.inRepository(path)).pathname.slice(1).split('/').map(decodeURIComponent).join('/');
      const inside = to.startsWith(this.inRepository('')) ? files.get(to.slice(this.inRepository('').length)) : null, sha = inside && inside.mode !== '120000' ? inside.sha : this.place.outside.get(to);
      if (sha && !text.startsWith('/')) out.set(path, LATER.test(to) ? markFor(sha) : (await this.bytes([[to, sha]], head)).get(to)); else if (!path.startsWith('.')) this.notes.push(path);
    }
    return out;
  }

  async start(say = () => {}, changes) {
    const { place } = this;
    if (!place.files.has('site.yaml')) throw new Error('There is no site.yaml here, so this is not a site made with redpen.');
    compiled ??= WebAssembly.compileStreaming(fetch('/_web/redpen.wasm'));
    let module;
    try { module = await compiled; } catch { compiled = null; throw new Error('The editor could not be loaded. Check the connection, and try again.'); }
    const contents = await this.contents([...place.files.keys()].filter((path) => !path.startsWith(TRASH)), place.head, place.files, say);
    this.engine = await Engine.start(module);
    for (const [path, bytes] of contents) this.set(path, bytes);
    this.changes = changes ?? await allChanges();
    for (const [path, bytes] of this.changes) this.set(path, bytes);
    const why = this.engine.open();
    if (why) throw new Error('This site can’t be opened: ' + why);
    return this;
  }

  /** Give redpen a file, or take it away. */
  set(path, bytes) { if (bytes) { this.engine.put(path, bytes); this.now.set(path, bytes); } else { this.engine.call('rp_remove', path); this.now.delete(path); } }

  /** Tell redpen and the open pages that files changed under them. */
  refresh() { this.tell('reload', decoder.decode(this.engine.call('rp_refresh'))); }

  /** Store what the last request changed. */
  async keep() {
    const there = new Set(this.engine.list()), pairs = [], gone = [], before = new Map();
    const note = (path, bytes) => {
      before.set(path, this.now.get(path));
      if (bytes) this.now.set(path, bytes); else this.now.delete(path);
      if (!bytes && !this.place.files.has(path)) { this.changes.delete(path); gone.push('change:' + path); } else { this.changes.set(path, bytes); pairs.push(['change:' + path, bytes]); }
    };
    for (const path of there) { const bytes = this.engine.read(path), was = this.now.get(path); if (!was || !same(was, bytes)) note(path, bytes); }
    for (const path of [...this.now.keys()]) if (!there.has(path)) note(path, null);
    if (!before.size) return;
    if (this.closed) throw new Error('Another branch was opened meanwhile.');
    this.turn++;
    // After a failure, the next request tries these again.
    try { await write(pairs, gone); } catch (error) { for (const path of before.keys()) this.now.set(path, new Uint8Array(1)); throw error; }
  }

  /** The real bytes of a file that redpen only has a mark for. */
  async fetch(sha) {
    const path = [...this.place.files].find(([, one]) => one.sha === sha)?.[0];
    return (await this.bytes([[path ? this.inRepository(path) : sha, sha]], this.place.head)).values().next().value;
  }

  /** Give redpen the real files for a mark, such as before it measures a picture. */
  async bring(sha) {
    const bytes = await this.fetch(sha);
    names.set(bytes, sha);
    for (const [path, one] of [...this.now]) if (marked(one) === sha) this.set(path, bytes);
  }

  // ---- Publishing: the answers of `redpen edit`, with GitHub in the place of Git ------------------------

  siteNow() { return JSON.parse(decoder.decode(this.engine.ask('GET', '/_redpen/api/site', { 'X-Redpen-Edit': '1' }).body)); }

  /** What the branch doesn't have like this: path → `{ state, id, bytes }`, and the new files that Git was told to ignore. */
  async differences(changes = new Map(this.changes)) {
    const { files, rules, head } = this.place, out = new Map(), ignored = [];
    const texts = [...await this.bytes([...rules], head)].map(([path, bytes]) => [path, decoder.decode(bytes)]), isIgnored = ignoring(texts);
    for (const [path, bytes] of [...changes].sort(([a], [b]) => a < b ? -1 : 1)) {
      if (path.startsWith(TRASH)) continue;
      const was = files.get(path), id = bytes ? await nameOf(bytes) : '';
      if (was ? was.sha === id : !bytes) continue;
      if (!was && isIgnored(this.inRepository(path))) ignored.push(path); else out.set(path, { state: !was ? 'new' : bytes ? 'changed' : 'gone', id, bytes });
    }
    return { out, ignored, attribute: attributes(texts) };
  }

  async list({ out, ignored }) {
    const files = [...out].map(([path, { state, id }]) => ({ path, state, id }));
    const token = hex(await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify([this.place.head, files]))));
    const docs = new Map(this.siteNow().docs.map((doc) => [doc.path, doc]));
    return { end: 'listed', files, others: [], ignored: ignored.filter((path) => docs.has(path)), head: this.place.head, token, pages: Object.fromEntries([...files.map((one) => one.path), ...ignored].filter((path) => docs.has(path)).map((path) => [path, docs.get(path)])) };
  }

  /** One at a time. */
  alone(job) { const mine = this.busy.then(job, job); this.busy = mine.catch(() => {}); return mine; }

  publish(asked) { return this.alone(() => asked.bring ? this.join(asked.bring, asked.sides) : this.putOnline(asked.token)); }

  async putOnline(token) {
    const { error, docs } = this.siteNow();
    if (error) return { end: 'failed', why: 'The site does not build now, so nothing can go online. ' + error };
    let found = await this.differences();
    const list = await this.list(found);
    if (!token) return list;
    if (token !== list.token) return { end: 'moved' };
    const head = await this.github.head(this.place.branch);
    if (head !== this.place.head) {
      if (head !== this.place.sent?.sha) return this.join(head);
      // The last Publish worked, and only its answer was lost. What was changed since is still to come.
      const sent = new Map([...found.out].map(([path, { bytes }]) => [path, bytes]));
      await this.settle({ head, ...await this.github.files(head, this.place.dir) });
      found = await this.differences(sent);
      if (!found.out.size) return { end: 'online' };
    }
    const changes = [...found.out].map(([path, { id, bytes }]) => ({ path, mode: this.place.files.get(path)?.mode ?? '100644', bytes: bytes && !marked(bytes) ? bytes : undefined, sha: id || undefined }));
    if (!changes.length) return list;
    for (const { path, mode, sha } of changes) {
      if (mode === '120000') return { end: 'failed', why: path + ' is a link to another file. Change that file, or this one with Git on a computer.' };
      const filter = sha && found.attribute(this.inRepository(path), 'filter');
      if (filter) return { end: 'failed', why: `${path} is a file that Git stores in its own way here (“${filter}” in .gitattributes), which a browser can’t do. Publish it with Git on a computer.` };
    }
    const first = changes[0].path, title = docs.find((doc) => doc.path === first)?.title, more = changes.length - 1;
    const message = 'Update ' + (title ? `“${title}”` : first) + (more ? ` and ${more} more ${more === 1 ? 'file' : 'files'}` : '');
    const made = await this.github.commit({ ...this.place, changes: changes.map((one) => ({ ...one, path: this.inRepository(one.path) })), message });
    this.place = { ...this.place, sent: made };
    await write([['place', this.place]]);
    try { if (!await this.github.move(this.place.branch, made.sha)) return { end: 'moved' }; } catch (error) {
      if (!error.lost) throw error;
      // GitHub may have done it all the same.
      const now = await this.github.head(this.place.branch).catch(() => null);
      if (!now) return { end: 'unsure', why: 'The connection broke at the last step, so the changes may be online or not. Try again when GitHub can be reached: nothing goes online twice.' };
      if (now !== made.sha) return { end: 'failed', why: error.message };
    }
    const files = new Map(this.place.files), rules = new Map(this.place.rules);
    for (const { path, mode, sha } of changes) if (sha) files.set(path, { mode, sha }); else files.delete(path);
    await this.settle({ head: made.sha, tree: made.tree, files, rules }, changes.filter((one) => one.bytes).map(({ sha, bytes }) => ['blob:' + sha, bytes]));
    return { end: 'online' };
  }

  /** The branch is as `next` says. Changes that it has now are none any more. */
  async settle(next, pairs = []) {
    const ids = new Map();
    for (const [path, bytes] of this.changes) ids.set(bytes, bytes && await nameOf(bytes));
    this.place = { ...this.place, ...next, sent: undefined };
    const done = [...this.changes].filter(([path, bytes]) => !path.startsWith(TRASH) && (bytes ? ids.get(bytes) === this.place.files.get(path)?.sha : !this.place.files.has(path))).map(([path]) => path);
    for (const path of done) this.changes.delete(path);
    await write([['place', this.place], ...pairs], done.map((path) => 'change:' + path));
  }

  /**
   * Bring in what somebody else put on the branch, which is at `head` now. Where both changed the same text, nothing
   * happens at all before a person said in `sides` which one stays: path → `mine` or `theirs`.
   */
  async join(head, sides = {}) {
    for (;;) {
      const { turn, place } = this, next = await this.github.files(head, place.dir), { out: mine, ignored, attribute } = await this.differences();
      for (const path of ignored) { const bytes = this.changes.get(path); if (bytes) mine.set(path, { bytes, id: await nameOf(bytes) }); }
      const theirs = [...new Set([...place.files.keys(), ...next.files.keys()])].filter((path) => !path.startsWith(TRASH) && place.files.get(path)?.sha !== next.files.get(path)?.sha);
      this.place = { ...place, outside: next.outside };
      const contents = await this.contents(theirs.filter((path) => next.files.has(path)), head, next.files);
      const result = new Map(), clash = {};
      for (const path of theirs) {
        const ours = mine.get(path), new_ = contents.get(path) ?? null;
        if (!ours || ours.id === (next.files.get(path)?.sha ?? '')) { result.set(path, new_); continue; }
        const before = place.files.has(path) && !LATER.test(path) ? (await this.bytes([[this.inRepository(path), place.files.get(path).sha]], place.head)).values().next().value : null;
        const rule = attribute(this.inRepository(path), 'merge'), side = sides[path];
        const both = before && ours.bytes && new_ && (rule === undefined || rule === true) ? this.engine.merge(path, side ?? '', before, ours.bytes, new_) : null;
        if (both) result.set(path, both); else if (side) result.set(path, side === 'mine' ? ours.bytes : new_); else clash[path] = { mine: ours.bytes && !marked(ours.bytes) ? textOf(ours.bytes) : null, theirs: new_ && !marked(new_) ? textOf(new_) : null, gone: !ours.bytes ? 'mine' : !new_ ? 'theirs' : '' };
      }
      // Somebody wrote on meanwhile.
      if (this.turn !== turn) continue;
      if (Object.keys(clash).length) { this.place = place; return { end: 'clash', files: Object.keys(clash), sides: clash, head, chosen: sides }; }
      const pairs = [], gone = [];
      const ids = new Map();
      for (const [path, bytes] of result) ids.set(path, bytes ? await nameOf(bytes) : undefined);
      if (this.turn !== turn) continue;
      this.turn++;
      this.place = { ...place, head, ...next, sent: undefined };
      for (const [path, bytes] of result) {
        this.set(path, bytes);
        const link = next.files.get(path)?.mode === '120000';
        if (link || ids.get(path) === next.files.get(path)?.sha) { this.changes.delete(path); gone.push('change:' + path); } else { this.changes.set(path, bytes); pairs.push(['change:' + path, bytes]); }
      }
      await write([['place', this.place], ...pairs], gone);
      this.refresh();
      return { end: 'joined', files: theirs };
    }
  }
}
