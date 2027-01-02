// The working copy of a site: the branch as GitHub has it, and what was changed since. It lives in redpen's disk in
// memory, and every change is in this browser's storage before the editor says "Saved".
import { Engine } from './engine.js';
import { GitHub } from './github.js';
import { attributes, ignoring } from './rules.js';
import { allChanges, asset, blobKeys, get, getAll, putAll, step } from './store.js';

const LATER = /\.(png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|mp4|webm|mov|mp3|wav|pdf|zip)$/i;
const TRASH = '.redpen-trash/';
/** From how many files on they are asked for together, and how many at once. */
const FEW = 10, MANY = 1000;
/** How many go in one request straight to GitHub, and how few when that is too much for it. */
const SOME = 100, LEAST = 25;
/** As many files can be asked for one by one before GitHub, which allows 900 requests a minute, would stop answering. */
const SINGLE = 600;
const encoder = new TextEncoder(), decoder = new TextDecoder();
const hex = (bytes) => new Uint8Array(bytes).toHex();
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const textOf = (bytes) => { try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; } };
/** Throws when somebody wrote something since `given` was made. */
function onlyGiven(changes, given) { for (const { stamp } of changes.values()) if (!given.has(stamp)) throw new Error('Something was written meanwhile in another tab, so nothing was opened or closed.'); }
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
const hashOf = async (bytes) => hex(await crypto.subtle.digest('SHA-1', await new Blob([`blob ${bytes.length}\0`, bytes]).arrayBuffer()));
/** The name that Git gives a file, or the one that a picture’s mark stands for. */
async function nameOf(bytes) {
  const known = marked(bytes) ?? names.get(bytes);
  if (known) return known;
  const name = await hashOf(bytes);
  names.set(bytes, name);
  return name;
}

const isTrash = (path) => path.startsWith(TRASH);
/** When the files of these changes were written. An older editor didn't store it. */
const timesOf = (changes) => [...changes].filter(([, { bytes, at }]) => bytes && at).map(([path, { at }]) => [path, at]);
/** Keep with the site when pages were written that are no change any more, so that the lists keep their order. */
function noteTimes(place, times) {
  const all = [...Object.entries(place.written ?? {}), ...times].filter(([path]) => path.endsWith('.md') && place.files.has(path));
  place.written = Object.fromEntries(all.sort(([, a], [, b]) => a - b).slice(-1000));
}
const entryOf = (bytes) => ({ bytes, stamp: crypto.randomUUID(), at: Date.now() });
let compiled = null;

export class Site {
  /**
   * `place` is `{ id, api, repo, branch, dir, head, tree, files, rules, outside, sent, online }`: what was opened, the branch as
   * it was then, and the commits of each Publish whose end nobody knows yet. `online` is the list that went online last. `now` has each file as redpen has it, and
   * `changes` what was written since, as it is stored. `turn` counts changes. `tell` is called with news for the open pages.
   */
  constructor(place, token, tell) { Object.assign(this, { place, tell, github: new GitHub({ ...place, token }), now: new Map(), changes: new Map(), turn: 0, busy: Promise.resolve(), notes: [], unkept: false, failures: 0, writing: null, dead: false }); }

  /** The site that is open in this browser, or null. */
  static async again(tell) { const place = await get('place'); return place ? new Site(place, await get('token'), tell).start(await allChanges()) : null; }

  /**
   * Open the newest version of a site in the place of what is open now. `given` are the stamps of the changes that may
   * go for it. When there are others by the end, or anything fails, what is open stays. `make` names a new branch, which
   * starts as a copy of `branch`. It is made when everything else is known to work.
   */
  static async open({ api, repo, branch, make, dir, token }, given, tell, say) {
    const github = new GitHub({ api, repo, token });
    branch ||= await github.mainBranch();
    say('Reading the list of files…');
    const head = await github.head(branch);
    const place = { id: crypto.randomUUID(), api, repo, branch, dir: plainDir(dir), head, ...await github.files(head, plainDir(dir)) };
    const site = await new Site(place, token, tell).start(new Map(), say);
    // Files of earlier versions are not needed again.
    const needed = new Set([...[...place.files.values()].map((one) => one.sha), ...place.rules.values(), ...place.outside.values()].map((sha) => 'blob:' + sha));
    const old = (await blobKeys()).filter((key) => !needed.has(key));
    if (make) { await github.make(make, head); place.branch = make; }
    await step((_, changes) => {
      onlyGiven(changes, given);
      return { put: [['opened', place.id], ['place', place], ['token', token]], gone: [...changes.keys()].map((path) => 'change:' + path).concat(old) };
    });
    return site;
  }

  /** Forget the site that is open, and the changes that `given` names. */
  static forget(given) { return step((_, changes) => { onlyGiven(changes, given); return { gone: ['opened', 'place', 'token', ...[...changes.keys()].map((path) => 'change:' + path)] }; }); }

  /**
   * A new branch, which starts as a copy of the one that is open, takes its place in the browser's storage. What is not
   * published comes along. This object stays with the old branch, so whatever still waits for it stores nothing more.
   */
  async fork(name) {
    const lost = await this.answered();
    // That Publish was for the other branch.
    if (lost || this.place.sent?.length) throw new Error(lost?.end === 'joined' ? 'Somebody else put changes online meanwhile. They are here now. Try again.' : 'It is not known yet whether the last Publish is online. Press Publish again first.');
    // What could not be stored before is tried again first.
    if (this.unkept) await this.keep();
    await this.github.make(name, this.place.head);
    const place = { ...this.place, id: crypto.randomUUID(), from: this.place.id, branch: name, online: undefined };
    await this.stored(() => ({ put: [['opened', place.id], ['place', place]] }));
  }

  /** Write in the browser's storage, unless another site was opened there. */
  async stored(run) {
    try {
      await step((id, changes) => { if (id !== this.place.id) throw new Error('Another site or branch was opened in this browser meanwhile.'); return run(changes); });
    } catch (error) { this.unkept = true; this.failures++; throw error; }
  }

  inRepository(path) { return (this.place.dir ? this.place.dir + '/' : '') + path; }

  /** The bytes of files in the repository, `[path, sha]` each, from this browser where it has them. */
  async bytes(wanted, at, say = () => {}) {
    const pathOf = new Map(wanted.map(([path, sha]) => [sha, path])), shas = [...pathOf.keys()], here = new Map();
    (await getAll(shas.map((sha) => 'blob:' + sha))).forEach((bytes, i) => { if (bytes) here.set(shas[i], bytes); });
    const missing = shas.filter((sha) => !here.has(sha));
    // What is stored stays for the next try, when a later part does not come.
    const store = async (files, asked) => {
      // Only what has the name that was asked for is the file that GitHub has.
      const some = new Map(await Promise.all(files.map(async (bytes) => [await hashOf(bytes), bytes])));
      if (some.size !== asked.length || !asked.every((sha) => some.has(sha))) throw new Error('GitHub did not send the files as it has them. Try again.');
      await putAll([...some].map(([sha, bytes]) => ['blob:' + sha, bytes]));
      for (const [sha, bytes] of some) here.set(sha, bytes);
      if (missing.length > FEW) say(`Loading ${missing.filter((sha) => here.has(sha)).length} of ${missing.length} files…`);
    };
    if (missing.length > FEW) {
      say(`Loading ${missing.length} files…`);
      const reader = await Engine.start(await compiled);
      for (let i = 0; i < missing.length; i += MANY) {
        const asked = missing.slice(i, i + MANY), pack = await this.github.pack(asked);
        if (!pack) break;
        await store(reader.unpack(pack), asked);
      }
    }
    const rest = missing.filter((sha) => !here.has(sha));
    let refused;
    if (rest.length > FEW && await this.github.key()) await this.texts(rest, store).catch((error) => { refused = error; });
    const single = missing.filter((sha) => !here.has(sha)), queue = single.values();
    // So few can come one by one, unless GitHub asks for fewer requests.
    if (refused && (refused.soon || single.length > SINGLE)) throw refused;
    if (single.length > SINGLE && await this.github.key()) throw new Error(`GitHub gives ${single.length} files of this site only one by one, and does not allow so many requests.`);
    await Promise.all(Array.from({ length: 16 }, async () => { for (const sha of queue) await store([await this.github.blob(sha, at, pathOf.get(sha))], [sha]); }));
    return new Map(wanted.map(([path, sha]) => [path, here.get(sha)]));
  }

  /** Load what GitHub gives as text. Any file that is missing after that has to be asked for by itself. */
  async texts(shas, store) {
    const load = async (group) => {
      const halves = async (some, error) => {
        if (group.length <= LEAST) throw error;
        const half = Math.ceil(some.length / 2);
        await load(some.slice(0, half));
        await load(some.slice(half));
      };
      let answer;
      try { answer = await this.github.texts(group); } catch (error) { if (!error.much) throw error; return halves(group, error); }
      // A text that is not the file byte for byte, such as one in an old encoding, is no use.
      const right = (await Promise.all(answer.found.map(async ([sha, bytes]) => await hashOf(bytes) === sha && [sha, bytes]))).filter(Boolean);
      if (right.length) await store(right.map(([, bytes]) => bytes), right.map(([sha]) => sha));
      // An answer with only a few of them would mean a request for almost each file.
      if (answer.left.length > group.length * 3 / 4) await halves(answer.left, new Error('GitHub gives only a few files of this site at once. Try again later.'));
      else if (answer.left.length) await load(answer.left);
    };
    const groups = [];
    for (let i = 0; i < shas.length; i += SOME) groups.push(shas.slice(i, i + SOME));
    const queue = groups.values();
    let failed;
    await Promise.all(Array.from({ length: 4 }, async () => { for (const group of queue) { if (failed) return; try { await load(group); } catch (error) { failed ??= error; } } }));
    if (failed) throw failed;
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

  async start(changes, say = () => {}) {
    const { place } = this;
    if (!place.files.has('site.yaml')) throw new Error('There is no site.yaml here, so this is not a site made with redpen.');
    compiled ??= WebAssembly.compileStreaming(asset('/_web/redpen.wasm'));
    let module;
    try { module = await compiled; } catch { compiled = null; throw new Error('The editor could not be loaded. Check the connection, and try again.'); }
    const contents = await this.contents([...place.files.keys()].filter((path) => !isTrash(path)), place.head, place.files, say);
    this.engine = await Engine.start(module);
    for (const [path, bytes] of contents) this.set(path, bytes);
    this.changes = changes;
    for (const [path, { bytes }] of this.changes) this.set(path, bytes);
    const why = this.engine.open();
    if (why) throw new Error('This site can’t be opened: ' + why);
    // The start page puts first what was written last, also after the browser stopped this.
    this.engine.written(new Map([...Object.entries(place.written ?? {}), ...timesOf(this.changes)]));
    return this;
  }

  /** Give redpen a file, or take it away. */
  set(path, bytes) { if (bytes) { this.engine.put(path, bytes); this.now.set(path, bytes); } else { this.engine.call('rp_remove', path); this.now.delete(path); } }

  /** Tell redpen and the open pages that files changed under them. */
  refresh() { this.tell('reload', decoder.decode(this.engine.call('rp_refresh'))); }

  /** Store what the last request changed. */
  async keep() {
    const { failures } = this, kept = () => { if (this.failures === failures) this.unkept = false; };
    const there = new Set(this.engine.list()), fresh = new Map();
    for (const path of there) { const bytes = this.engine.read(path), was = this.now.get(path); if (!was || !same(was, bytes)) fresh.set(path, entryOf(bytes)); }
    // That a file is gone is noted even if GitHub has none: a Publish that runs now may be bringing it there.
    for (const path of this.now.keys()) if (!there.has(path)) fresh.set(path, entryOf(null));
    // Another request may be storing it just now, and that can fail.
    if (!fresh.size) { await this.writing; return this.failures === failures ? kept() : this.keep(); }
    for (const [path, entry] of fresh) { this.changes.set(path, entry); if (entry.bytes) this.now.set(path, entry.bytes); else this.now.delete(path); }
    this.turn++;
    const mine = this.writing = this.stored(() => ({ put: [...fresh].map(([path, entry]) => ['change:' + path, entry]) }));
    try { await mine; kept(); } catch (error) {
      if (this.writing === mine) this.writing = null;
      // The next request of any kind tries these again, before it gets an answer.
      for (const path of fresh.keys()) this.now.set(path, new Uint8Array(1));
      throw error;
    }
    this.tell('reload', decoder.decode(this.engine.ask('GET', '/_redpen/version').body));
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
  async differences() {
    const { files, rules, head } = this.place, out = new Map(), ignored = [];
    const texts = [...await this.bytes([...rules], head)].map(([path, bytes]) => [path, decoder.decode(bytes)]), isIgnored = ignoring(texts);
    for (const [path, { bytes }] of [...this.changes].sort(([a], [b]) => a < b ? -1 : 1)) {
      if (isTrash(path)) continue;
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

  publish(asked) {
    return this.alone(async () => {
      // Somebody may have signed out since it was asked. It must not go on as the next person.
      if (!await this.github.key()) {
        const why = 'You are not signed in to GitHub. Sign in on the page where you open a site: your changes are kept.';
        if (this.place.sent?.length) return { end: 'unsure', why: 'The last Publish may be online or not. ' + why };
        throw new Error(why);
      }
      return asked.bring ? this.bringIn(asked) : this.putOnline(asked.token);
    });
  }

  /** The sides were chosen for the branch as it was at `bring`. */
  async bringIn({ bring, sides }) {
    const head = await this.github.head(this.place.branch);
    return this.join(head, head === bring ? sides : {});
  }

  /** The branch's files with `changes` in them. */
  withChanges(changes) {
    const files = new Map(this.place.files);
    for (const { path, mode, sha } of changes) if (sha) files.set(path, { mode, sha }); else files.delete(path);
    return files;
  }

  /** Find out how the last Publish ended, when its answer was lost. Returns what to say when that is not the end of it. */
  async answered() {
    const { sent, head: before } = this.place;
    if (!sent?.length) return null;
    let head;
    try { head = await this.github.head(this.place.branch); } catch (error) { return { end: 'unsure', why: 'The connection broke during the last Publish, so it may be online or not. Try again when GitHub can be reached: nothing goes online twice. ' + error.message }; }
    // It may still arrive, so it is not forgotten before the branch moves.
    if (head === before) return null;
    const mine = sent.find((one) => one.sha === head);
    if (!mine) return this.join(head);
    await this.settle({ head, tree: mine.tree, files: this.withChanges(mine.changes), online: mine.list });
    return null;
  }

  async putOnline(token) {
    const open = await this.answered();
    if (open) return open;
    const { error, docs } = this.siteNow();
    if (error) {
      // What makes the site build again may be on the branch.
      const head = await this.github.head(this.place.branch).catch(() => null);
      return head && head !== this.place.head ? this.join(head) : { end: 'failed', why: 'The site does not build now, so nothing can go online. ' + error };
    }
    const found = await this.differences(), list = await this.list(found);
    if (!token) return list;
    // The browser may have stopped this after GitHub was done, or another tab was faster with the same list.
    // The list as it is now comes first: somebody may have taken that commit back, and then it has to go online again.
    if (token !== list.token) return { end: token === this.place.online ? 'online' : 'moved' };
    const head = await this.github.head(this.place.branch);
    if (head !== this.place.head) return this.join(head);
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
    const sent = { ...made, list: token, changes: changes.map(({ path, mode, sha }) => ({ path, mode, sha })) }, before = this.place, place = { ...before, sent: [...before.sent ?? [], sent] };
    await this.stored(() => ({ put: [['place', place]] }));
    this.place = place;
    try { if (!await this.github.move(place.branch, made.sha)) return { end: 'moved' }; } catch (error) {
      if (!error.lost) {
        // GitHub said no, so there is nothing to find out.
        this.place = before;
        await this.stored(() => ({ put: [['place', before]] }));
        throw error;
      }
      // GitHub may have done it all the same.
      const lost = await this.answered();
      if (lost) return lost;
      return this.place.head === made.sha ? { end: 'online' } : { end: 'failed', why: error.message };
    }
    try { await this.settle({ head: made.sha, tree: made.tree, files: this.withChanges(sent.changes), online: token }, changes.filter((one) => one.bytes).map(({ sha, bytes }) => ['blob:' + sha, bytes])); } catch (error) { return { end: 'unsure', why: 'The changes are online. But: ' + error.message }; }
    return { end: 'online' };
  }

  /** The branch is as `next` says. Changes that it has now are none any more, but for those that came meanwhile. */
  async settle(next, pairs = []) {
    const ids = new Map();
    for (const entry of [...this.changes.values()]) if (entry.bytes) ids.set(entry, await nameOf(entry.bytes));
    const place = this.place = { ...this.place, ...next, sent: undefined };
    const done = [...this.changes].filter(([path, entry]) => entry.bytes ? !isTrash(path) && ids.has(entry) && ids.get(entry) === place.files.get(path)?.sha : !place.files.has(path));
    noteTimes(place, timesOf(done));
    for (const [path] of done) this.changes.delete(path);
    await this.stored((changes) => ({ put: [['place', place], ...pairs], gone: done.filter(([path, { stamp }]) => changes.get(path)?.stamp === stamp).map(([path]) => 'change:' + path) }));
  }

  /**
   * Bring in what somebody else put on the branch, which is at `head` now. Where both changed the same text, nothing
   * happens at all before a person said in `sides` which one stays: path → `mine` or `theirs`.
   */
  async join(head, sides = {}) {
    for (;;) {
      const { turn, place } = this, next = await this.github.files(head, place.dir), { out: mine, ignored, attribute } = await this.differences();
      for (const path of ignored) { const { bytes } = this.changes.get(path); mine.set(path, { bytes, id: await nameOf(bytes) }); }
      const theirs = [...new Set([...place.files.keys(), ...next.files.keys()])].filter((path) => !isTrash(path) && place.files.get(path)?.sha !== next.files.get(path)?.sha);
      this.place = { ...place, outside: next.outside };
      const contents = await this.contents(theirs.filter((path) => next.files.has(path)), head, next.files);
      const result = new Map(), clash = {}, sent = (path, sha) => place.sent?.some(({ changes }) => changes.some((one) => one.path === path && one.sha === sha));
      for (const path of theirs) {
        // This came from here, by a Publish whose answer was lost. What was done to the file since is newer.
        if (sent(path, next.files.get(path)?.sha)) { result.set(path, this.changes.has(path) ? this.changes.get(path).bytes : this.now.get(path) ?? null); continue; }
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
      if (result.has('site.yaml')) {
        // With such a file the site could not be opened here again, and what is not published would be stuck.
        const why = result.get('site.yaml') ? this.engine.usable(result.get('site.yaml')) : 'There is no site.yaml any more.';
        if (why) { this.place = place; return { end: 'failed', why: 'Somebody else put a site.yaml online that this editor can’t work with, so nothing was brought in or put online. Your changes are kept. ' + why }; }
      }
      const pairs = [], gone = [];
      const ids = new Map();
      for (const [path, bytes] of result) ids.set(path, bytes ? await nameOf(bytes) : undefined);
      if (this.turn !== turn) continue;
      this.turn++;
      this.place = { ...place, head, ...next, sent: undefined };
      // One that is the same on both sides was written here, and the answer about it got lost.
      noteTimes(this.place, [...result].filter(([path, bytes]) => bytes && ids.get(path) === next.files.get(path)?.sha).map(([path, bytes]) => { const mine = this.changes.get(path); return [path, mine?.at && mine.bytes && same(mine.bytes, bytes) ? mine.at : Date.now()]; }));
      for (const [path, bytes] of result) {
        this.set(path, bytes);
        const link = next.files.get(path)?.mode === '120000';
        if (link || ids.get(path) === next.files.get(path)?.sha) { this.changes.delete(path); gone.push('change:' + path); } else { const entry = entryOf(bytes); this.changes.set(path, entry); pairs.push(['change:' + path, entry]); }
      }
      // If that fails, this goes on from what is stored.
      try { await this.stored(() => ({ put: [['place', this.place], ...pairs], gone })); } catch (error) { this.dead = true; throw error; }
      this.refresh();
      return { end: 'joined', files: theirs };
    }
  }
}
