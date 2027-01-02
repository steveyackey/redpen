// The app: which document is open, saving it, the page list, toolbars and shortcuts.

const BUILTIN_BODY = {
  callout: '\n\n',
  details: '\n\n',
  steps: '\n1. First step\n2. Second step\n',
  cards: '\n{{< card title="First" >}}\nText\n{{< /card >}}\n\n{{< card title="Second" >}}\nText\n{{< /card >}}\n',
  card: '\nText\n',
  tabs: '\n{{< tab title="First" >}}\nText\n{{< /tab >}}\n\n{{< tab title="Second" >}}\nText\n{{< /tab >}}\n',
  tab: '\nText\n',
};
const BUILTIN_ATTRIBUTES = {
  callout: { type: 'note' }, details: { summary: 'More' }, card: { title: 'Title' }, tab: { title: 'Title' },
  'link-card': { title: 'Title', href: '/' }, figure: { src: '/images/', alt: '' },
};

/** What to do when nobody answers. */
let notRunning = 'The editor is not running. Start "redpen edit" again; your text is still here.';

/** Ask the server. An error without a `status` means that no whole answer came, so a change may have been made. */
async function request(action, options = {}) {
  let response;
  // Pictures take as long as they take. Everything else is done in a few seconds, on large sites too.
  const slow = /^(upload|optimize|trial|update)/.test(action);
  const signal = slow ? null : AbortSignal.timeout(30000);
  try {
    // Which version and language the lists are about. A request about a page is about those it is in.
    const listed = Object.entries({ docs: app.docs, lang: app.language }).filter(([, value]) => value).map(([name, value]) => name + '=' + encodeURIComponent(value)).join('&');
    const about = listed && (action.includes('?') ? '&' : '?') + listed;
    response = await fetch('/_redpen/api/' + action + about, { ...options, signal, headers: { 'X-Redpen-Edit': '1' } });
  } catch (error) {
    throw new Error(error?.name === 'TimeoutError' ? 'The editor does not answer. Your text is still here.' : notRunning);
  }
  // Once somebody else changed something before this request, or maybe during a slow one, the event about it is still to be heard.
  const [before, version] = ['Before', 'Version'].map((name) => Number(response.headers.get('X-Redpen-' + name) ?? 0));
  if (version && !slow && before <= app.version) app.version = Math.max(app.version, version);
  const body = await response.json().catch(() => { throw new Error('Unexpected answer from the server.'); });
  if (!response.ok) throw Object.assign(new Error(body.error), { status: response.status });
  if (body.unkept) toast('Your pages are saved, but redpen can’t keep earlier versions of them: ' + body.unkept.replace(/\.$/, '') + '.');
  return body;
}

const api = (action, body) => request(action, { method: 'POST', body: JSON.stringify(body) });

const app = {
  ...freshPages,
  site: null,
  doc: null,
  mode: 'visual',
  version: 0,
  /** The older version of the docs that is listed, or empty. */
  docs: '',
  /** What the wide list shows, or null: see `listingAt`. */
  listing: null,
  /** The endpoint of an API that is shown, as `{ url, docs, lang }`, or null. */
  endpoint: null,
  /** The language that is listed, or empty for the main one. */
  language: '',
  dirty: false,
  autosave: localStorage.getItem('redpen.autosave') !== 'off',
  conflict: false,

  /** Links that lead nowhere: `{ path, title, link, kind }`. */
  broken: [],

  /** Look for broken links in the whole site. The list and the marks on the page follow when they are found. */
  async findBroken() {
    const turn = this.looking = {};
    let found;
    // Only a hint. Saving says so when the server is gone.
    try { found = (await request('problems')).problems; } catch { return; }
    if (this.looking !== turn) return;
    const same = JSON.stringify(found) === JSON.stringify(this.broken);
    this.broken = found;
    $('broken').hidden = !found.length;
    writeIn($('broken').lastElementChild, String(found.length));
    $('labels').parentElement.hidden = $('trash').hidden && $('labels').hidden && $('broken').hidden;
    this.markBroken();
    if (!same && $('dialog').open && $('dialog').querySelector('[data-broken]')) brokenDialog();
  },

  /** The hash of the last file that this window wrote in another way than by saving the screen. */
  ours: '',

  /** The open page as it was when it was opened. */
  opened: '',

  /** Say that someone else changed the open page, which was `old`. */
  tellChanged(old, now) {
    const { path } = this.doc;
    toast('This page changed outside the editor.', this.mode === 'visual' ? { label: 'Show changes', run: async () => {
      // The message is still there on another page.
      if (this.doc?.path !== path) await this.open(path);
      if (this.doc?.path === path) this.showChanges(old, 'What someone else changed', now);
    } } : undefined);
  },

  /** Why a link on the open page leads nowhere, or nothing. */
  whyBroken(link) {
    const one = this.broken.find((one) => one.path === this.doc?.path && one.link === link);
    return one && BROKEN[one.kind];
  },

  markBroken() {
    if (this.doc && this.mode === 'visual' && root) markLinks(this.broken.filter((one) => one.path === this.doc.path).map((one) => one.link));
  },

  /** The commands that the site runs before a build, as the server last told. */
  hooks: { hooks: [], message: '', running: false },
  /** What was hidden about them, until something else is wrong. */
  hidden: '',
  /** Someone asked for a run and waits for its end. */
  rerun: false,

  /** Ask how the hooks went. */
  async findHooks() {
    const turn = this.asking = {};
    let found;
    try { found = await request('hooks'); } catch { return; }
    if (this.asking !== turn) return;
    this.hooks = found;
    const failed = found.hooks.find((one) => one.failed);
    if (this.rerun && !found.running) {
      this.rerun = false;
      this.hidden = '';
      if (!found.message) toast(failed ? 'The command failed again.' : 'The command worked.');
    }
    this.drawHooks();
  },

  /** The Git branch that the site is on, as the server last told, or null before that. */
  branch: null,
  /** How many questions about it in a row got no answer. */
  lostBranch: 0,

  /** Ask which branch the site is on. Another one than before is said, and so is what is unusual at the start. */
  async findBranch() {
    const turn = this.askingBranch = {};
    let found;
    try { found = await request('branch'); } catch (error) {
      if (this.askingBranch !== turn) return;
      this.lostBranch++;
      setTimeout(() => { if (this.askingBranch === turn) this.findBranch(); }, this.lostBranch < 5 ? 1000 : 5000);
      if (this.lostBranch < 5) return;
      // The old name may be wrong by now.
      found = { name: 'Branch unknown', about: error.message, lost: true };
    }
    if (!found.lost) this.lostBranch = 0;
    if (this.askingBranch !== turn || JSON.stringify(found) === JSON.stringify(this.branch)) return;
    const first = !this.branch;
    const same = this.branch?.name === found.name;
    this.branch = found;
    const name = h('span', {}, found.name);
    $('branch').replaceChildren(icon('branch'), name);
    $('branch').title = plainWords(found.about) || 'Git branch: ' + found.name;
    $('branch').hidden = !found.name;
    // A commit on no branch is no news.
    if (first ? found.about : !same) toast(found.about ? plainWords(found.about) : found.name ? 'The site is on the Git branch “' + found.name + '” now.' : 'The site is in no Git repository now.');
  },

  /** The line about a hook that failed or can't run, and the one about a page that a hook writes. */
  drawHooks() {
    const { hooks, message, running } = this.hooks;
    const failed = !message && hooks.find((one) => one.failed);
    const named = ({ command }) => '“' + (command.length > 60 ? command.slice(0, 59) + '…' : command) + '”';
    const wrong = message ? plainWords(message[0].toUpperCase() + message.split('\n')[0].slice(1).replace(/:$/, '.')) : failed ? 'The command ' + named(failed) + ' failed, so the site may be out of date.' : '';
    // The same trouble at each run, but for times and other numbers.
    const trouble = wrong && (wrong + (failed ? failed.output : '')).replace(/\d+/g, '');
    if (!wrong && !running) this.hidden = '';
    const maker = this.doc && hooks.find((one) => one.files.includes(this.doc.path));
    const lines = [
      wrong && trouble !== this.hidden && h('p', { className: 'wrong' }, h('span', {}, wrong),
        failed || message.includes('\n') ? h('button', { onclick: hookDialog }, 'Show why') : null,
        h('button', { onclick: () => { this.hidden = trouble; this.drawHooks(); } }, 'Hide')),
      maker && h('p', {}, h('span', {}, 'The command ' + named(maker) + ' wrote this page. Its next run may replace what you change here.')),
    ].filter(Boolean);
    // The same words are not read out again.
    if (lines.map((line) => line.textContent).join('\n') === [...$('hooks').children].map((line) => line.textContent).join('\n')) return;
    const focused = $('hooks').contains(document.activeElement);
    $('hooks').replaceChildren(...lines);
    $('hooks').hidden = !lines.length;
    if (focused) ($('hooks').querySelector('button') ?? $('status')).focus();
  },

  /** The text of the open file when its headings were last looked at. */
  before: '',
  /** The heading that the caret is in. */
  heading: null,

  /** Note that the caret moved. */
  caretMoved() {
    const at = caretBlock();
    const heading = at?.matches('h1, h2, h3, h4, h5, h6') ? at : null;
    if (heading === this.heading) return;
    this.heading = heading;
    // On the way in too, so that only what is written in this heading counts when the caret leaves it.
    this.headingLeft();
  },

  /** Let the links to a heading follow once nobody is writing in it. */
  async headingLeft() {
    if (!this.doc || this.conflict || this.blocked) return;
    if (this.dirty && (!this.autosave || !await this.save())) return;
    await this.followHeading();
  },

  async followHeading() {
    const { doc, before } = this;
    if (!doc || doc.source === before) return;
    this.before = doc.source;
    if (headingLines(before) === headingLines(doc.source)) return;
    const body = { path: doc.path, base: doc.hash, before };
    try {
      const { links, own } = await api('headings', { ...body, dry: true });
      if (!links) return;
      if (this.doc !== doc) {
        // The page came back in the meantime. Look again.
        if (this.doc?.path === doc.path) { this.before = before; this.followHeading(); }
        return;
      }
      let done;
      if (own) {
        // This page changes too, so nobody can write in it until it is back.
        const place = this.mode === 'visual' && root ? snapshot().caret : null;
        done = await this.send('headings', body);
        if (this.doc?.path === doc.path) putCaret(place);
      } else {
        while (saving || changing) await (saving ?? changing);
        if (this.doc !== doc) return;
        done = await api('headings', { ...body, base: doc.hash });
        await this.loadSite();
      }
      if (done?.files.length) toast('Updated ' + plural(done.links, 'link') + ' to this heading.', done.undo ? { label: 'Undo', files: done.files, path: doc.path } : null);
    } catch (error) {
      if (error.status === 409 && this.doc?.path === doc.path) {
        // Another change to this page came first. What it brings back starts this again, if it has not already.
        this.before = before;
        if (this.doc.hash !== body.base) return void this.followHeading();
        if (changing) return;
      }
      this.findBroken();
      toast('The links to this heading still have its old address. ' + error.message);
    }
  },

  collection(kind) {
    return this.site.dirs[kind];
  },

  /** The number of the last question for the list of pages, and of the newest one that was answered. */
  asked: 0,
  answered: 0,

  async loadSite() {
    const { docs, language } = this;
    const asked = ++this.asked;
    const site = await request('site');
    // An older answer that took longer than a newer one says nothing new.
    if (asked < this.answered) return;
    this.answered = asked;
    // Another version or language was chosen in the meantime.
    if (docs !== this.docs || language !== this.language) return this.loadSite();
    this.site = site;
    this.docs = site.docs_version;
    this.language = site.language;
    if (root?.isConnected && !app.viewing) redrawDiagrams();
    if (this.listing) Object.assign(this.listing, { docs: this.docs, lang: this.language });
    this.findBroken();
    writeIn($('site-title'), this.site.title);
    $('trash').hidden = !this.site.trash;
    writeIn($('trash').lastElementChild, String(this.site.trash));
    $('labels').hidden = !this.site.docs.some((doc) => doc.kind === 'post' || doc.tags.length || doc.categories.length);
    $('labels').parentElement.hidden = $('trash').hidden && $('labels').hidden;
    drawTree();
    if (!this.doc && (this.endpoint || !$('welcome').hidden)) welcome();
  },

  /** Load the site list again, and the open document if its file changed. */
  async refresh() {
    while (changing) await changing;
    // The server is there again, or it made a change without an answer.
    if (this.arrived) return this.arrived(true);
    await this.loadSite();
    // What was said about the site may be put right by now, such as by a hook.
    if ('site' in $('notice').dataset && !$('notice').hidden) this.siteError(this.site.error);
    if (!this.doc) return;
    const { path } = this.doc;
    let there;
    try { there = await request('doc?path=' + encodeURIComponent(path)); } catch (error) {
      // The file may have got its name since this was asked.
      while (saving) await saving;
      if (error.status === 404 && this.doc && this.doc.path !== path && this.fresh?.isOpen()) return this.refresh();
      if (error.status === 404 && this.doc?.path === path) this.showConflict(true);
      if (error.status === 403 && this.doc?.path === path) this.showOut();
      // Without an answer nobody knows how the page is now, so this is asked again.
      if (!error.status) throw error;
      return;
    }
    if (this.doc?.path !== path || saving) return;
    if (this.out) {
      // Its folder is back in the settings.
      this.out = this.conflict = false;
      $('notice').hidden = true;
      this.goTo(path);
      await this.loadSite();
      if (this.doc?.path !== path || saving) return;
      if (this.dirty && this.autosave) return void await this.save();
      this.status();
    }
    if (there.hash === this.doc.hash) {
      this.takeLanguages(there);
      this.doc.api = there.api;
      if (!$('details').contains(document.activeElement)) drawDetails();
      return this.refreshPage();
    }
    // Saving brings both together. Without autosave that waits until someone saves.
    if (this.dirty) { if (this.autosave && !this.conflict) await this.save(); return; }
    if (this.half()) { this.waits = true; return; }
    const old = this.doc.source;
    await this.take(there);
    if (this.viewing) this.drawChanges(); else if (there.hash !== this.ours) this.tellChanged(old, there.source);
  },

  /** Counts what was asked to open, so that only the last one does. */
  turn: 0,
  opening: false,

  async open(path, stay = false) {
    leaveNote();
    const turn = ++this.turn;
    this.opening = true;
    if (innerWidth <= 760 && !stay) document.body.classList.add('no-sidebar');
    let doc, left = null;
    try {
      if (path !== this.doc?.path) await this.leave();
      while (changing) await changing;
      if (this.doc && this.dirty && !await this.save()) throw null;
      if (path !== this.doc?.path) left = await this.leaveFresh();
      await this.followHeading();
      doc = await request('doc?path=' + encodeURIComponent(path));
    } catch (error) {
      if (turn !== this.turn) return;
      this.opening = false;
      if (error) toast(error.message);
      // The address keeps naming the page on the screen.
      this.address();
      if (!this.doc) welcome();
      return;
    }
    if (turn !== this.turn) return;
    if (this.goTo(path)) {
      try { await this.loadSite(); } catch (error) { toast(error.message); }
      if (turn !== this.turn) return;
    }
    try { await this.show(doc); } catch (error) { this.notice(error.message, h('button', { onclick: () => this.open(path, stay) }, 'Try again')); }
    if (turn === this.turn) this.opening = false;
    if (this.doc?.path === path) await this.dropFresh(left);
  },

  /** List the version and the language that a file is in. Returns whether that is another one than before. */
  goTo(path) {
    const place = whereIs(path);
    if (!place) return false;
    const { docs, language } = this;
    if (place.kind === 'doc') this.docs = place.version;
    this.language = place.language;
    return docs !== this.docs || language !== this.language;
  },

  /** Take over how the page is in other languages, which changes without a change to its file. */
  takeLanguages({ languages, original }) {
    if (!this.doc) return;
    Object.assign(this.doc, { languages, original });
    drawAbove();
  },

  /** What is typed in the details belongs to the page that is still open. */
  async leave() {
    leaveNote();
    if ($('details').contains(document.activeElement)) document.activeElement.blur();
    while (drawing) await new Promise((done) => setTimeout(done, 20));
    if (this.pending()) this.dirty = true;
  },

  /** Go to the start page, to a list of pages, or to an endpoint. */
  async close(listing = null) {
    const turn = ++this.turn;
    this.opening = false;
    await this.leave();
    if (this.doc && this.dirty && !await this.save()) return this.address();
    await this.followHeading();
    const left = await this.leaveFresh();
    if (turn !== this.turn) return;
    this.forget();
    // An endpoint is no list, but it is in a version and a language like one.
    this.endpoint = listing?.url ? listing : null;
    setListing(this.endpoint ? null : listing);
    if (listing && (listing.docs !== this.docs || listing.lang !== this.language)) {
      frame.hidden = $('source').hidden = true;
      const before = { docs: this.docs, language: this.language };
      const { docs, lang } = listing;
      Object.assign(this, { docs, language: lang });
      try {
        await this.loadSite();
        if (turn === this.turn && docs !== this.docs) toast('The site has no version ' + docs + ' of the docs right now.');
        if (turn === this.turn && lang !== this.language) toast('The site does not have the language ' + lang + ' right now.');
      } catch (error) { Object.assign(this, before); Object.assign(listing, { docs: before.docs, lang: before.language }); toast(error.message); }
      if (turn !== this.turn) return;
      this.address();
    }
    drawTree();
    drawDetails();
    welcome();
    await this.dropFresh(left);
  },

  /** Let go of the page. Nothing can be written to it from here on. */
  forget() {
    this.closeChanges();
    pick(null);
    hideTools();
    $('handle').hidden = true;
    $('notice').hidden = true;
    clearTimeout(saveTimer);
    this.doc = null;
    this.dirty = this.conflict = this.out = false;
    root = null;
    this.drawHooks();
    this.arrived?.();
  },

  /** Name the open page in the address bar. A page that was not there yet becomes a step for the Back button. */
  address(step = false) {
    const wanted = this.doc ? linkOf(this.doc.path) : this.endpoint ? endpointLink(this.endpoint) : this.listing ? listingLink(this.listing) : '';
    if (this.doc ? addressed() === this.doc.path : location.hash === wanted) return;
    history[step ? 'pushState' : 'replaceState'](null, '', wanted || location.pathname);
  },

  /** Whether the page in the frame is the open one. */
  onScreen() {
    return this.mode !== 'visual' || new URLSearchParams(frame.contentWindow.location.search).get('path') === this.doc?.path;
  },

  /** Put a document on the screen. */
  async show(doc, keepPlace = false) {
    this.closeChanges();
    if (this.doc?.path !== doc.path) this.opened = doc.source;
    const place = keepPlace && page ? page.defaultView.scrollY : 0;
    pick(null);
    closeMenu();
    hideTools();
    $('handle').hidden = true;
    // A heading that was renamed here when the same page came back still has links to look after. One that
    // another program renames is that program's to follow.
    const waiting = this.doc?.path === doc.path && headingLines(this.before) !== headingLines(this.doc.source);
    // `filed` has the details as they are in the file, and `fields` as they are on the screen.
    this.doc = { ...doc, fields: doc.fields ?? {}, filed: { ...doc.fields }, set: {} };
    if (!waiting) this.before = doc.source;
    this.heading = null;
    this.dirty = false;
    this.conflict = false;
    $('notice').hidden = true;
    this.endpoint = null;
    setListing(null);
    $('welcome').hidden = true;
    this.address(true);
    if (doc.problem) this.mode = 'markdown';
    if (this.mode === 'visual') {
      // Until the new page is there, nothing on the screen belongs to this document.
      root = null;
      if (!await openPage(doc.path, doc.body, [this.titles()])) return;
      this.doc.about = standIn(page, [this.titles()]);
      page.defaultView.scrollTo(0, place);
      savedBody = regionMarkdown(root, region.first, region.tail);
      resetHistory();
    } else {
      const at = $('source').selectionStart;
      $('source').value = doc.source;
      if (keepPlace) $('source').setSelectionRange(at, at);
      this.refreshPage();
    }
    this.arrived?.();
    this.markBroken();
    if (doc.problem) this.notice(doc.problem);
    this.drawMode();
    drawBar();
    drawDetails();
    drawTree();
    this.drawHooks();
    this.status();
    if (waiting) setTimeout(() => this.followHeading());
  },

  titles(fields = this.doc.fields) {
    const { title, description, summary } = fields;
    return { title: String(title || (this.site.docs.find((doc) => doc.path === this.doc.path)?.title ?? '')), description: String(description ?? summary ?? '') };
  },

  drawMode() {
    const visual = this.mode === 'visual';
    frame.hidden = !visual;
    $('source').hidden = visual;
    $('visual').setAttribute('aria-pressed', String(visual));
    $('markdown').setAttribute('aria-pressed', String(!visual));
    $('visual').disabled = !!this.doc?.problem && !this.dirty;
    drawUndo();
  },

  async setMode(mode) {
    if (mode === this.mode || !this.doc) return;
    leaveNote();
    if (this.dirty && !await this.save()) return;
    await this.followHeading();
    await this.nameFile();
    this.mode = mode;
    const doc = await request('doc?path=' + encodeURIComponent(this.doc.path));
    await this.show(doc);
    if (mode === 'markdown') $('source').focus();
  },

  /** Change a field of the frontmatter. Null removes it. */
  set(name, value) {
    const { doc } = this;
    if (value === null || value === '') {
      delete doc.fields[name];
      doc.set[name] = null;
    } else {
      doc.fields[name] = value;
      doc.set[name] = value;
    }
    if (name === 'tags' && doc.fields.tag !== undefined) { delete doc.fields.tag; doc.set.tag = null; }
    if (name === 'description' && doc.fields.summary !== undefined) { delete doc.fields.summary; doc.set.summary = null; }
    if (name === 'title' || name === 'description') showField(name, String(value ?? ''));
    this.change();
    markFields();
    if (this.mode === 'visual' && root) remember('typing');
    drawUndo();
  },

  /** Let the open page go online by itself. */
  schedule(at) {
    this.published = null;
    this.set('draft', true);
    this.set('publish_at', writtenTime(at));
    drawBar();
  },

  setDraft(draft, quiet) {
    const { draft: wasDraft, publish_at, date } = this.doc.fields;
    const time = isSchedule(publish_at) ? publish_at : undefined;
    const state = stateOf(this.doc.fields);
    this.published = draft ? null : this.doc.path;
    if (draft) {
      this.set('draft', true);
      // It keeps the day it went online on.
      if (state === 'Published' && wasDraft && this.doc.kind === 'post') this.set('date', String(time).trim().slice(0, 10));
      if (time !== undefined) this.set('publish_at', null);
    } else {
      this.set('draft', this.doc.fields.draft === undefined ? null : false);
      if (wasDraft && time !== undefined) this.set('publish_at', null);
      if (this.doc.kind === 'post' && (!date || (wasDraft && time !== undefined))) this.set('date', today());
      const first = this.doc.kind === 'doc' && docsIn(this.site.docs.find((doc) => doc.path === this.doc.path)?.section).find((doc) => isIndex(doc.path) && doc.draft && doc.path !== this.doc.path);
      const { path } = this.doc;
      const needs = fieldProblems().filter(({ missing, wrong }) => missing || wrong.length).map(({ name }) => words(name));
      if (!quiet) toast(['Published. ', ...ONLINE('It goes'), first ? ' The first page of its section, “' + first.title + '”, is still a draft.' : '', needs.length ? ' It still needs: ' + needs.join(', ') + '.' : ''], { label: 'Undo', run: async () => {
        if (this.doc?.path !== path) await this.open(path);
        if (this.doc?.path !== path) return;
        this.setDraft(true);
        if (time !== undefined) { this.set('publish_at', time); this.set('date', date ?? null); drawBar(); }
        drawDetails();
      } });
    }
    drawBar();
  },

  setSlug(text) {
    const slug = text.trim().toLowerCase().replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '');
    const { doc } = this;
    if (!slug || slug === doc.url.split('/').filter(Boolean).at(-1)) return drawDetails();
    // The server keeps the links between pages working.
    return arrange('address', { path: doc.path, slug }, (done) => 'The address is now ' + languageAt(doc.path) + done.url + '.' + linksNote(done) + (stateOf(doc.fields) !== 'Published' ? '' : ' The old one leads there too.')).then((done) => { if (!done) drawDetails(); });
  },

  /**
   * Do something while nobody can write in the page. Everything typed before is saved first.
   * `run` gets a function to call once the files are written and `doc` names the right one.
   */
  async alone(run) {
    do {
      while (changing) await changing;
      while (saving || this.dirty) {
        if (saving) await saving; else if (!await this.save()) {
          toast('Nothing was changed, because the open page has text that could not be saved.');
          return null;
        }
      }
    } while (changing);
    let release;
    changing = new Promise((done) => { release = done; });
    const mine = changing;
    const written = () => { if (changing === mine) changing = null; release(); };
    // The notice stays in reach, for its "Try again".
    const parts = [$('bar'), $('canvas'), $('details')];
    const focused = document.activeElement;
    this.blocked++;
    hideTools();
    $('handle').hidden = true;
    for (const part of parts) part.inert = true;
    try { return await run(written); } finally {
      written();
      if (!--this.blocked) for (const part of parts) part.inert = false;
      if (focused?.isConnected && document.activeElement === document.body) focused.focus();
    }
  },

  /** How many changes keep the page closed for writing. */
  blocked: 0,
  /** Ends the wait for "Try again", while there is one. */
  arrived: null,

  /**
   * Change several files on the server, and load what that left. Nobody can write until the open page is
   * back from the server: before that, the text on the screen is not the text of its file.
   * Returns null when there was unsaved text that could not be saved. Throws when the change was not made.
   */
  async send(action, body) {
    // A second click while the first one is at work.
    if (this.blocked) return null;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    return this.alone(async (written) => {
      let done;
      try { done = await api(action, { ...body, id }); } catch (error) {
        written();
        if (error.status === 409) await this.loadSite().catch(() => {});
        if (error.status) throw error;
        // The change may have been made, so it is never sent again. The server knows, and says so when it is done.
        done = await this.settle(() => request('last?id=' + id));
        if (!done?.files) {
          await this.settle(() => this.reload());
          // Without a word from the server it may still have been made.
          if (done?.failed) throw Object.assign(new Error(done.failed.error), { status: done.status });
          throw new Error('There was no answer to the last change. See whether it was made before you try again.');
        }
      }
      const own = this.follow(done.files);
      written();
      await this.settle(() => this.reload(!!own));
      return { ...done, own };
    });
  },

  /** Load until it works, and ask before each new try. Opening another page ends it too. */
  async settle(load, error = null) {
    for (;;) {
      if (!error) try { return await load(); } catch (failure) { error = failure; }
      if ($('dialog').open) $('dialog').close();
      const again = await new Promise((done) => {
        this.arrived = (retry = false) => done(retry);
        this.notice(error.message, h('button', { onclick: () => done(true) }, 'Try again'));
      });
      this.arrived = error = null;
      if (!again) return null;
      $('notice').hidden = true;
    }
  },

  /** Load the list, and the open page when its file is another one than on the screen. */
  async reload(changed = false) {
    await this.loadSite();
    const { doc } = this;
    if (!doc) return;
    let there;
    try { there = await request('doc?path=' + encodeURIComponent(doc.path)); } catch (error) {
      if (error.status !== 404) throw error;
      if (this.doc !== doc) return;
      this.forget();
      this.address();
      drawTree();
      drawDetails();
      welcome();
      return;
    }
    if (this.doc !== doc) return;
    if (changed || there.hash !== doc.hash || !this.onScreen()) return this.show(there, true);
    this.takeLanguages(there);
    this.doc.api = there.api;
    drawDetails();
    this.refreshPage();
  },

  /** Keep to the open page when its file moved or got new text. Returns its entry in `files`. */
  follow(files) {
    const own = this.doc && files.find((file) => (file.was ?? file.path) === this.doc.path);
    if (own?.path.startsWith('.redpen-trash/')) {
      this.forget();
      this.address();
    } else if (own) {
      if (this.fresh?.isOpen()) this.fresh.path = own.path;
      detailsMoved(this.doc.path, own.path);
      Object.assign(this.doc, { path: own.path, hash: own.hash });
    }
    return own;
  },

  /**
   * Put back what a change to several files did, and open a page. Returns the files as they were until now,
   * which is what doing it again takes; false when it can be tried again; or null when it never will work.
   */
  async revert({ files, path }, message, again = false) {
    // Cleared first, so that a second "Undone" is read out too.
    say('');
    const open = this.doc?.path;
    let done;
    try { done = await this.send('revert', { files }); } catch (error) {
      toast(again ? error.message.replace('Nothing was undone', 'Nothing was done again') : error.message);
      return false;
    }
    if (!done) return false;
    if (path && this.doc?.path !== path) await this.open(path, true);
    if (!this.doc) {
      drawDetails();
      welcome();
    }
    this.siteError(done.error);
    say(message);
    return { files: done.files, path: done.own ? open : null };
  },

  async trash() {
    const { path } = this.doc;
    if (!this.onScreen()) {
      await this.open(path);
      return toast('Another page was on the screen. This is the page to move to the trash; try again.');
    }
    const title = titleOf(path);
    let lost;
    try { lost = await linksLost([path]); } catch (error) { return toast(error.message); }
    if (lost.text && !await confirmBreaking(title, lost.text)) return null;
    if (this.doc?.path !== path) return null;
    let gone;
    try { gone = await this.send('trash', { path, along: lost.along }); } catch (error) { return toast(error.message); }
    if (!gone) return null;
    if (!this.doc) {
      drawDetails();
      welcome();
    }
    endSearch();
    return toast('Moved “' + title + '” to the trash', { label: 'Undo', files: gone.files, path });
  },

  async upload(file) {
    if (!file) return null;
    try {
      file = await webImage(file);
      const made = await request('upload?name=' + encodeURIComponent(imageName(file)), { method: 'POST', body: file });
      optimized.add(made.url);
      if (!app.site.images.includes(made.url)) app.site.images.push(made.url);
      if (made.after < made.before * 0.95) toast('Made the image smaller: ' + bytes(made.before) + ' → ' + bytes(made.after));
      return made.url;
    } catch (error) { toast(error.message); return null; }
  },

  change() {
    this.dirty = true;
    this.status();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => this.autosave ? this.save() : this.stash(), 800);
  },

  /** Put the open page back into a frame that the browser loaded again. */
  async revive() {
    const { doc } = this;
    if (!doc || this.mode !== 'visual' || this.blocked || (this.dirty && !await this.save())) return;
    // Going to another page loads the frame too. That page is not to be held back.
    if (this.doc === doc && !this.opening && addressed() === doc.path && page !== frame.contentDocument) await this.open(doc.path, true);
  },

  /** Changes to several files that can be undone, and undone ones that can be made again, for as long as the editor is open: `{ message, files, path, after, at }`. */
  changes: [],
  undone: [],

  /** Undo the last of those changes, or make the last undone one again. */
  async goBack(from = this.changes, to = this.undone) {
    const change = from.pop();
    change.note?.remove();
    drawUndo();
    const done = await this.revert(change, from === this.changes ? 'Undone' : 'Done again', from === this.undone);
    // Kept when it could not be done: the changes before it are not to be undone without it.
    if (!done) from.push(change);
    else to.push({ ...change, ...done, note: null, at: Date.now() });
    change.after?.();
    drawUndo();
  },

  /** A page came back from the trash another way, so undoing what put it there has nothing to do. */
  forgetTrashed(path) {
    const had = (change) => change.files.some((file) => file.path === path);
    for (const change of this.changes) if (had(change)) change.note?.remove();
    this.changes = this.changes.filter((change) => !had(change));
    drawUndo();
  },

  /** The Markdown field as it goes into the file. A field has only one kind of line end. */
  written() {
    const { source } = this.doc;
    const { value } = $('source');
    if (value === oneEnd(source)) return source;
    return source.includes('\r\n') ? value.replaceAll('\n', '\r\n') : value;
  },

  /** The details say what the Markdown beside them says, and what was set there since. */
  takeFields(fields) {
    const { doc } = this;
    if (!doc || fields === undefined) return;
    const now = { ...fields };
    for (const [name, value] of Object.entries(doc.set)) if (value === null) delete now[name]; else now[name] = value;
    if (JSON.stringify(now) === JSON.stringify(doc.fields)) return;
    doc.fields = now;
    if (this.half()) this.waits = true; else this.showDetails();
  },

  /** Someone leaves the Markdown, maybe for the details. */
  async sourceLeft() {
    const { doc } = this;
    if (this.mode !== 'markdown' || !doc || this.conflict || !this.pending()) return;
    const { fields } = await this.dry().catch(() => ({}));
    if (this.doc === doc && this.mode === 'markdown') this.takeFields(fields);
  },

  /** What to send for the current text, or null when nothing changed. */
  pending() {
    const { doc } = this;
    if (!doc) return null;
    if (this.mode === 'markdown') {
      const text = this.written();
      const change = text === doc.source ? {} : { source: text };
      if (Object.keys(doc.set).length) change.set = { ...doc.set };
      return Object.keys(change).length ? change : null;
    }
    // While another page is loading there are only details to save.
    const body = root ? regionMarkdown(root, region.first, region.tail) : savedBody;
    const set = { ...doc.set };
    // A page that shows when it was updated keeps that true. New tags or a new address are no update.
    const edited = body !== savedBody || 'title' in set || 'description' in set;
    if (edited && doc.fields.updated && stateOf(doc.fields) === 'Published' && !('updated' in set) && !String(doc.fields.updated).startsWith(today())) set.updated = today();
    if (body === savedBody && !Object.keys(set).length) return null;
    return body === savedBody ? { set } : { set, body };
  },

  /** Save now. Returns whether the file on disk has everything. */
  /** `prefer` says whose text counts where someone else changed the same. */
  async save(prefer) {
    clearTimeout(saveTimer);
    while (changing) await changing;
    if (saving) { await saving; return this.dirty ? this.save(prefer) : true; }
    const { doc } = this;
    if (!doc || this.conflict) return !this.dirty;
    // The text on the screen is of the file as it was before a change. It must be loaded again first.
    if (this.dirty && this.blocked) { this.status('Not saved'); return false; }
    const change = this.pending();
    if (!change) { this.dirty = false; this.status(); return true; }
    this.dirty = false;
    this.status('Saving…');
    let release;
    saving = new Promise((done) => { release = done; });
    try {
      const before = doc.source;
      const text = $('source').value;
      const send = (more) => api('save', { path: doc.path, base: doc.hash, ...change, ...more });
      // The file as it was is only needed when someone else changed it.
      const saved = await (prefer ? send({ was: before, prefer }) : send().catch((error) => { if (error.status !== 409) throw error; return send({ was: before }); }));
      if (change.body !== undefined) savedBody = change.body;
      doc.hash = saved.doc ? saved.base : saved.hash;
      doc.source = saved.mine ?? saved.source;
      const fields = Object.keys(change.set ?? {});
      if (change.set?.updated) doc.fields.updated = change.set.updated;
      if (this.mode === 'markdown' && fields.length && this.doc === doc) {
        // Whoever wrote on has a text without the new details. They go into it with the next save.
        if ($('source').value === text) this.fill(doc.source); else fields.length = 0;
      }
      for (const name of fields) if (doc.set[name] === change.set[name]) delete doc.set[name];
      doc.filed = { ...saved.fields ?? doc.filed, ...change.set };
      if (change.source !== undefined && this.doc === doc) this.takeFields(saved.fields);
      const moved = saved.url !== doc.url;
      doc.url = saved.url;
      if (this.doc === doc) this.takeLanguages(saved);
      if (saved.error) this.siteError(saved.error); else if (!doc.problem) $('notice').hidden = true;
      if (saved.doc && this.doc === doc) {
        // While someone writes on, the page takes in the rest with the next save.
        if (this.pending()) this.change();
        else if (this.half()) this.waits = true;
        else {
          const mine = doc.source;
          this.dirty = false;
          await this.take(saved.doc);
          if (!prefer && saved.theirs !== this.ours) this.tellChanged(mine, saved.source);
        }
      }
      this.status();
      if (fields.length || change.source !== undefined || saved.doc) {
        await this.loadSite();
        drawBar();
        if (moved) drawDetails();
      }
      if (this.doc === doc) { this.refreshPage(); this.drawChanges(); if (this.mode === 'visual') drawNotes(); }
      // The lists have when a page was edited, and this one again if its file was gone. The page is saved without them too.
      if (!fields.length && change.source === undefined && !saved.doc) this.loadSite().catch(() => {});
      this.takeUp();
      setTimeout(() => this.titleLeft());
      if (!this.heading && this.mode === 'visual' && !this.dirty) setTimeout(() => this.followHeading());
      return !this.dirty;
    } catch (error) {
      this.dirty = true;
      if (error.status === 409) this.showConflict();
      else { if (!this.out) this.notice(error.message); this.status(); }
      return false;
    } finally {
      saving = null;
      release();
    }
  },

  /** With autosave off, other pages of the site still show the text as it is now. */
  /** What saving would write. */
  async dry() {
    const { doc } = this;
    const send = (more) => api('save', { path: doc.path, base: doc.hash, ...this.pending(), ...more, dry: true });
    return send().catch((error) => { if (error.status !== 409) throw error; return send({ was: doc.source }); });
  },

  async stash() {
    const change = this.pending();
    if (!change || this.conflict) return;
    const { doc } = this;
    try {
      const { source } = await this.dry();
      await api('stash', { path: doc.path, source });
      $('notice').hidden = true;
    } catch (error) {
      // Someone else changed the same text. Saving asks about it.
      if (error.status !== 409) this.notice(error.message);
    }
  },

  async refreshPage() {
    const { doc } = this;
    // The view of changes stands beside the content, and would go.
    if (!doc || this.viewing || (this.mode === 'visual' && !root)) return;
    // Someone may type on meanwhile. The page has what was saved before or during that, or, with autosave off, what was on the screen.
    const titles = () => [this.titles(doc.filed), this.titles()];
    const before = titles();
    const fresh = await renderedPage(doc.path).catch(() => null);
    if (this.doc !== doc) return;
    const known = [...before, ...titles()];
    if (fresh) { doc.about = standIn(fresh, known); drawAbout(); }
    if (this.mode !== 'visual') return;
    if (fresh) {
      refreshAround(fresh, known);
      if (doc.fields.title || doc.set.title === null) showField('title', String(doc.fields.title ?? ''));
      showField('description', this.titles().description);
    }
    if (this.doc && this.mode === 'visual') await redrawComponents().catch(() => {});
  },

  status(text) {
    const status = $('status');
    writeIn(status, text ?? (!this.doc ? '' : this.conflict ? 'Not saved' : this.dirty ? (this.autosave ? 'Editing' : 'Unsaved') : 'Saved'));
    status.dataset.state = this.dirty || this.conflict ? 'dirty' : 'saved';
    if (this.doc && !this.dirty && !text) say('Saved');
    drawCount();
  },

  notice(message, ...actions) {
    delete $('notice').dataset.site;
    $('notice').replaceChildren(h('span', {}, message), ...actions.filter(Boolean));
    $('notice').hidden = false;
  },

  /** What is wrong with the whole site after a change, or nothing: then what was said before about it goes away. */
  siteError(error) {
    if (error) { this.notice(error); $('notice').dataset.site = ''; } else if ('site' in $('notice').dataset) $('notice').hidden = true;
  },

  /** Someone else changed this page too, and redpen can't tell what it should be: ask. */
  showConflict(gone = false) {
    this.conflict = true;
    this.dirty = true;
    clearTimeout(saveTimer);
    this.status();
    if (gone) return this.notice('This file was deleted or moved outside the editor.', h('button', { onclick: () => this.keepGone() }, 'Keep my version'));
    this.notice('Someone else changed the same text.',
      h('button', { onclick: () => this.decide('mine') }, 'Keep mine'),
      h('button', { onclick: () => this.decide('theirs') }, 'Use theirs'),
      h('button', { onclick: () => this.showChanges(this.doc.source, 'What someone else changed') }, 'Show their changes'));
  },

  /** Whether the settings of the site no longer name the folder of the open page. */
  out: false,

  /** Such as when `docs_versions` lost the version of the page. Nothing can be saved there, and the file stays. */
  showOut() {
    const leave = () => {
      this.dirty = false;
      $('notice').hidden = true;
      this.forget();
      this.address();
      drawTree();
      drawDetails();
      welcome();
    };
    if (!this.dirty && !this.pending()) {
      leave();
      return void toast('The page that was open is no longer part of the site. Its file is still there.');
    }
    this.out = this.conflict = this.dirty = true;
    clearTimeout(saveTimer);
    this.status();
    return void this.notice('This page is no longer part of the site, so what you wrote can’t be saved. Its file is still there.', h('button', { onclick: leave }, 'Leave without saving'));
  },

  /** Write the page again after its file was deleted. */
  async keepGone() {
    try {
      const { doc } = this;
      const there = await request('doc?path=' + encodeURIComponent(doc.path)).catch((error) => { if (error.status !== 404) throw error; });
      if (there) {
        // It is there again, so both sides count.
        this.conflict = false;
        if (this.pending()) return this.save();
        this.dirty = false;
        $('notice').hidden = true;
        return this.takeFile();
      }
      doc.hash = await emptyHash();
      const source = this.mode === 'markdown' ? this.written() : doc.source;
      const made = await api('save', { path: doc.path, base: doc.hash, source });
      doc.hash = made.hash;
      doc.source = made.source;
      this.conflict = false;
      if (this.mode === 'visual') savedBody = null;
      return this.save();
    } catch (error) { toast(error.message); }
  },

  /** Both sides changed the same text. Only there `side` counts; everything else of both stays. */
  async decide(side) {
    const { path } = this.doc;
    this.closeChanges();
    let undo;
    try {
      if (!this.pending()) {
        // Taken out again meanwhile, so there is nothing left to choose.
        this.conflict = this.dirty = false;
        $('notice').hidden = true;
        return this.takeFile();
      }
      // Undo is the other answer. What only one side changed is in both.
      undo = (await api('save', { path, base: this.doc.hash, was: this.doc.source, ...this.pending(), prefer: side === 'mine' ? 'theirs' : 'mine', dry: true })).source;
    } catch (error) { return toast(error.message); }
    this.conflict = false;
    if (!await this.save(side)) return;
    const { hash, source } = this.doc;
    toast(side === 'mine' ? 'Kept your text.' : 'Using the other text.', { label: 'Undo', run: () => this.putBack(path, undo, { hash, source }) });
  },

  /**
   * Put a newer version of the open page on the screen, around whoever writes in it. Nothing may be on the
   * screen that isn't saved.
   */
  async take(there) {
    const { doc } = this;
    if (there.problem || doc.problem || (this.mode === 'visual' && (!root?.isConnected || !this.onScreen()))) return this.show(there, true);
    const waiting = headingLines(this.before) !== headingLines(doc.source);
    if (this.mode === 'visual') {
      const picks = picked;
      takeIn(there.body);
      if (picks && !picks.isConnected) pick(null);
      savedBody = regionMarkdown(root, region.first, region.tail);
      resetHistory();
    } else {
      this.fill(there.source);
    }
    if (!waiting) this.before = there.source;
    const { set } = doc;
    const fresh = JSON.stringify(doc.fields) !== JSON.stringify(there.fields ?? {}) || !$('details').contains(document.activeElement) || (settingsFor && !settingsFor.isConnected);
    if (this.mode === 'visual') for (const name of ['title', 'description']) if (doc.fields[name] !== there.fields?.[name]) forceField(name, String(there.fields?.[name] ?? ''));
    Object.assign(doc, there, { fields: there.fields ?? {}, filed: { ...there.fields }, set });
    this.markBroken();
    drawBar();
    if (fresh) this.showDetails();
    this.status();
    this.refreshPage();
  },

  /** Put a newer version into the Markdown field. The caret stays before the text that it was before. */
  fill(now) {
    now = oneEnd(now);
    const field = $('source');
    const [old, at] = [field.value, field.selectionStart];
    let same = 0;
    while (same < at && old[same] === now[same]) same++;
    field.value = now;
    const caret = same === at ? at : Math.max(0, now.length - (old.length - at));
    if (document.activeElement === field) field.setSelectionRange(caret, caret);
  },

  /** Draw the details, and leave whoever is in them where they are. */
  showDetails() {
    const all = () => [...$('details').querySelectorAll('input, textarea, select, button')];
    const name = (one) => [one.closest('section')?.querySelector('h2')?.textContent, one.tagName, one.ariaLabel || one.closest('label')?.firstElementChild?.textContent || one.placeholder || one.textContent].join('\n');
    const old = document.activeElement;
    const at = all().indexOf(old);
    const was = at < 0 ? null : name(old);
    drawDetails();
    if (!was) return;
    const same = all().filter((one) => name(one) === was);
    const field = same.find((one) => one === all()[at]) ?? same[0];
    if (!field) return;
    for (let fold = field.closest('details'); fold; fold = fold.parentElement.closest('details')) fold.open = true;
    field.focus({ preventScroll: true });
    if (field.value === old.value && typeof old.selectionStart === 'number') field.setSelectionRange(old.selectionStart, old.selectionEnd);
  },

  /** Whether someone is in a field of the details with text that is stored only when they leave it. */
  half() {
    if (drawing) return true;
    const field = document.activeElement;
    // The Markdown of a block is stored with its button.
    const source = $('details').querySelector('.block-settings .mono');
    if (source && settingsFor?.isConnected && source.value !== oneEnd(settingsFor.dataset.rpMd)) return true;
    return field === entered.field && field.isConnected && !field.stored && field.value !== entered.value;
  },
  /** A change from outside came meanwhile. It is taken in after that, so that it can't be written over unseen. */
  waits: false,
  left() {
    if (!this.waits || this.half()) return;
    this.waits = false;
    if (this.pending()) this.dirty = true;
    this.refresh().catch(() => {});
  },

  /** What the view of changes compares the page with, or nothing when it is closed. */
  viewing: null,

  /** Show on the page what changed from `old` to `now`, or until now. */
  async showChanges(old, title, now, whole = false) {
    if (!this.doc || this.mode !== 'visual' || !root) return;
    if (this.dirty && !this.conflict && this.autosave && !await this.save()) return;
    this.viewing = { path: this.doc.path, old, title, now, whole, live: now === undefined };
    await this.drawChanges();
  },

  /** Offer the versions of the page that redpen kept. The menu names when the page was like that. */
  async showVersions() {
    if (this.dirty && !this.conflict && this.autosave) await this.save();
    const { doc } = this;
    if (!doc) return;
    let found;
    try { found = (await request('versions?path=' + encodeURIComponent(doc.path))).versions; } catch (error) { return toast(error.message); }
    if (this.doc !== doc) return;
    // Two in one minute need the seconds.
    const twice = (at, i) => [found[i - 1], found[i + 1]].some((other) => other && whenOf(other.at) === whenOf(at));
    const items = found.map(({ at, mine }, i) => ({ label: whenOf(at, false, twice(at, i)), hint: mine === undefined ? '' : mine ? 'you' : 'someone else', group: this.mode === 'visual' ? undefined : 'Put the page back as it was', run: async () => {
      try {
        const { source } = await request('version?path=' + encodeURIComponent(doc.path) + '&at=' + at);
        if (this.doc !== doc) return;
        if (this.mode === 'markdown') return await this.goBackTo(source, at);
        await this.showChanges(source, 'Changes since ' + whenOf(at, true), undefined, true);
      } catch (error) { toast(error.message); }
    } }));
    // Where none are kept, there is still the page as it was opened.
    if (!items.length && this.mode === 'visual' && this.opened !== doc.source) items.push({ label: 'When you opened it', run: () => this.showChanges(this.opened, 'Changes since you opened this page', undefined, true) });
    if (!items.length) return toast('There is no earlier version of this page yet.');
    $('status').focus();
    openMenu(items, $('status').getBoundingClientRect());
  },

  /** The version with an error that was opened last. */
  broken: '',

  /** In Markdown there is no view of changes, and a page whose details have an error has only Markdown. */
  async goBackTo(old, at) {
    const unsaved = this.dirty && !await this.save();
    if (this.conflict) return toast('Answer the question above the page first.');
    // Text with an error in its details can't be saved, but it goes into the list, unless it is from there.
    const typed = unsaved && this.written() !== this.broken ? this.written() : undefined;
    const { path, source: now, problem } = this.doc;
    let done;
    // Letters that come while it waits would be in no file.
    $('source').readOnly = unsaved;
    try { done = await this.writing(() => api('putback', { path, old, now, at: 'page', typed })); } catch (error) {
      if (error.status !== 422) throw error;
      // Another page may be open by now.
      if (this.doc?.path !== path) return;
      // This version has such an error itself. It is there to be read and mended.
      this.fill(old);
      this.broken = this.written();
      return this.change();
    } finally { $('source').readOnly = false; }
    const { hash, source } = done;
    if (unsaved && this.doc?.path === path) {
      this.fill(now);
      this.dirty = false;
      $('notice').hidden = true;
    }
    // Nothing writes details with an error, so there is no Undo to them. They are in the list.
    toast('The page is as it was ' + whenOf(at, true) + '.', problem ? undefined : { label: 'Undo', run: () => this.putBack(path, now, { hash, source }) });
    await this.takeFile();
  },

  async drawChanges() {
    const { viewing } = this;
    if (!viewing) return;
    let found;
    // Looking saves nothing. Without autosave, the text on the screen is what counts.
    const only = this.conflict || (viewing.live && this.dirty);
    try {
      if (viewing.live) viewing.now = !this.conflict && this.dirty ? (await this.dry()).source : undefined;
      found = await api('compare', { path: viewing.path, old: viewing.old, now: viewing.now });
    } catch (error) { toast(error.message); return this.closeChanges(); }
    if (this.viewing !== viewing || !root) return;
    if (!found.head && found.parts.every((part) => part.same)) {
      this.closeChanges();
      return toast('There are no changes.');
    }
    pick(null);
    closeMenu();
    hideTools();
    $('handle').hidden = true;
    // While a choice is open, the page has text that no file has.
    const back = only ? null : async (at) => {
      try {
        const before = (await request('doc?path=' + encodeURIComponent(viewing.path))).source;
        const { hash, source, mine } = await this.writing(() => api('putback', { path: viewing.path, old: viewing.old, now: found.source, at }));
        if (!viewing.live) viewing.now = mine ?? source;
        if (at === 'page') this.closeChanges();
        toast('Put back.', { label: 'Undo', run: () => this.putBack(viewing.path, before, { hash, source }) });
        await this.takeFile();
      } catch (error) { toast(error.message); }
    };
    showView(found, back);
    document.body.classList.add('viewing');
    $('compare').replaceChildren(h('strong', {}, viewing.title), h('span', { className: 'muted' }, this.conflict ? '' : only ? 'Save the page to put something back.' : 'Everything stays unless you put it back.'), back && viewing.whole ? h('button', { onclick: () => back('page') }, 'Put the whole page back') : '', h('button', { className: 'primary', onclick: () => { this.closeChanges(); frame.focus(); } }, 'Done'));
    $('compare').hidden = false;
    if (!frame.contains(document.activeElement)) $('compare').lastElementChild.focus({ preventScroll: true });
  },

  closeChanges() {
    if (!this.viewing) return;
    this.viewing = null;
    closeView();
    document.body.classList.remove('viewing');
    $('compare').hidden = true;
    this.refreshPage();
  },

  /** Take in the file as it is now. */
  async takeFile() {
    const { doc } = this;
    await this.loadSite();
    if (this.doc !== doc) return;
    const there = await request('doc?path=' + encodeURIComponent(doc.path));
    if (this.doc !== doc) return;
    // Someone wrote on meanwhile. Saving brings both together.
    if (this.pending()) { this.dirty = true; if (this.autosave) await this.save(); else this.status(); } else if (this.half()) this.waits = true; else await this.take(there);
    await this.drawChanges();
  },

  /** Write to the open page in another way than by saving what is on the screen. Saves wait for it, and it isn't taken for someone else's change. */
  async writing(work) {
    while (saving) await saving;
    let release;
    saving = new Promise((done) => { release = done; });
    try {
      const done = await work();
      this.ours = done.hash;
      return done;
    } finally { saving = null; release(); }
  },

  /** Undo a step that made `after` of the text `before`. What was written since then stays. */
  async putBack(path, before, after) {
    try {
      await this.writing(() => api('save', { path, base: after.hash, was: after.source, source: before }));
      if (this.doc?.path === path) await this.takeFile(); else await this.loadSite();
      toast(this.doc?.path === path ? 'Undone.' : 'Undone on “' + titleOf(path) + '”.');
    } catch (error) { toast(error.status === 409 ? 'This text changed again since then, so it stays as it is.' : error.message); }
  },
};

let saving = null;
/** A time as people say it, such as "Today, 14:05". */
function whenOf(at, inside = false, seconds = false) {
  const day = new Date(at);
  const time = day.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) });
  const ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400000);
  const name = ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : day.toLocaleDateString([], { day: 'numeric', month: 'long', ...(day.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
  return (inside && ago < 2 ? name.toLowerCase() : name) + ', ' + time;
}
const oneEnd = (text) => text.replace(/\r\n?/g, '\n');
/** Settled once a change to several files is written. */
let changing = null;
let saveTimer = 0;
let savedBody = '';

const BROKEN = { page: 'No such page', heading: 'No such heading', draft: 'Still a draft' };
/** What can be a heading in a Markdown file. The server looks properly. */
const headingLines = (source) => (source.replace(/^---\r?\n[^]*?\n---\r?\n/, '').match(/^.*#{1,6} .*$|^.*\n[ >]*(=+|-+)[ \t]*$|<h[1-6].*$/gm) ?? []).join('\n');

const emptyHash = async () => (await request('hash')).hash;
/** The page that the address bar names. */
const addressed = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
/** What is left to do after publishing. */
const ONLINE = (start) => online.on ? [start + ' online when you choose Publish.'] : [start + ' online the next time you ', h('a', { href: 'https://use-redpen.dev/docs/guides/deploying/', target: '_blank', rel: 'noopener' }, 'build and deploy the site'), '.'];
const today = () => { const now = new Date(); return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-'); };

function drawBar() {
  const { doc } = app;
  const entry = doc && app.site.docs.find((one) => one.path === doc.path);
  document.title = (entry?.title ?? app.listing?.show ?? (app.endpoint && findEndpoint(app.endpoint.url)?.entry.title) ?? 'Editor') + ' · ' + app.site.title;
  document.body.classList.toggle('looking', !!app.endpoint);
  $('view').hidden = !doc?.url && !app.endpoint;
  if (app.endpoint) $('view').href = app.site.at + (app.site.languages.find((one) => one.code === app.language)?.at ?? '') + app.endpoint.url;
  if (doc?.url) $('view').href = app.site.at + addressOf(doc);
  const button = $('publish');
  const state = doc ? stateOf(doc.fields) : 'Published';
  if (app.published !== doc?.path || state !== 'Published') app.published = null;
  // The button stays where it is until another page is opened. Else a second click would land on what moves there.
  const done = !!app.published && !online.on;
  // What waits for its time goes along with the rest, and only that needs the button then.
  button.hidden = !online.on && state !== 'Draft' && !done;
  writeIn(button, done ? 'Published' : 'Publish');
  button.setAttribute('aria-disabled', String(done));
  button.classList.toggle('over', false);
  $('new').title = 'New ' + KINDS[kindOfNew()].toLowerCase();
  $('visual').parentElement.hidden = !doc;
  drawAbove();
}

/** Whether Undo is about the text of the page, and not about an earlier change to several files. */
const undoesText = () => app.doc && app.mode === 'visual' && root && past.length > 1 && !(app.changes.at(-1)?.at > past.at(-1).at);
/** The other way round: what was undone last is made again first. */
const redoesText = () => app.doc && app.mode === 'visual' && root && future.length > 0 && !(app.undone.at(-1)?.at > future.at(-1).undone);

/** The one Undo: whichever came last, a change to the text or one to several files. */
function undoLatest(event) {
  app.closeChanges();
  // A key that is held down goes through the text, and stops before a change to several files.
  if (undoesText()) undo(); else if (app.changes.length && !app.blocked && !event?.repeat) app.goBack();
}

function redoLatest(event) {
  app.closeChanges();
  if (redoesText()) redo(); else if (app.undone.length && !app.blocked && !event?.repeat) app.goBack(app.undone, app.changes);
}

/** The field someone typed in last, and when. Its own Undo comes first until pages change after that. */
let typed = { field: null, at: 0 };
document.addEventListener('input', (event) => { typed = { field: event.target, at: Date.now() }; }, true);
const undoesItself = (field) => typed.field === field && typed.at > Math.max(app.changes.at(-1)?.at ?? 0, app.undone.at(-1)?.at ?? 0);

function drawUndo() {
  const visual = !!app.doc && app.mode === 'visual';
  for (const [id, word, list, text] of [['undo', 'Undo', app.changes, undoesText()], ['redo', 'Redo', app.undone, redoesText()]]) {
    const what = list.length && !text ? word + ': ' + list.at(-1).message : word;
    $(id).title = what;
    $(id).setAttribute('aria-label', what);
    $(id).hidden = !visual && !list.length;
    $(id).disabled = !text && !list.length;
  }
}

function drawCount() {
  if (!app.doc) { $('where').textContent = ''; return; }
  const text = app.mode === 'visual' && root ? root.textContent : $('source').value.replace(/^---[\s\S]*?\n---\n/, '');
  const count = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  $('where').title = app.doc.path;
  $('where').textContent = plural(count, 'word') + ' · ' + Math.max(1, Math.round(count / 200)) + ' min';
}

// ---- Floating tools ------------------------------------------------------

/** A rectangle of the page in window coordinates. */
function inWindow(box) {
  const at = frame.getBoundingClientRect();
  return { left: box.left + at.left, right: box.right + at.left, top: box.top + at.top, bottom: box.bottom + at.top, width: box.width, height: box.height };
}

const mac = /Mac|iP/.test(navigator.platform);
const key = (keys) => mac ? keys.replace('Mod+', '⌘').replace('Alt+', '⌥').replace('Shift+', '⇧') : keys.replace('Mod', 'Ctrl');
/** The same as a hint in a menu. Phones have no such keys. */
const hintKey = (keys) => matchMedia('(max-width: 760px), (pointer: coarse)').matches ? '' : key(keys);

function hideTools() { $('tools').hidden = true; dockTools(); }

function placeTools(box, content, alongLeft = false) {
  const tools = $('tools');
  tools.replaceChildren(...content.filter(Boolean));
  tools.hidden = false;
  if (onPhone()) return dockTools();
  const { width, height } = tools.getBoundingClientRect();
  const area = $('canvas').getBoundingClientRect();
  const above = box.top - height - 8;
  tools.style.left = Math.max(area.left + 8, Math.min(alongLeft ? box.left : box.left + box.width / 2 - width / 2, area.right - width - 8)) + 'px';
  tools.style.top = (above < area.top + 4 ? Math.min(box.bottom + 8, area.bottom - height - 8) : above) + 'px';
}

function tool(label, content, run, pressed) {
  return h('button', { type: 'button', title: label, 'aria-label': label.replace(/ \(.*/, ''), 'aria-pressed': pressed === undefined ? undefined : String(pressed), onmousedown: (event) => event.preventDefault(), onclick: run }, content);
}

let pointerDown = false;
let linking = false;

function drawTools() {
  if (linking || pointerDown || menu && !onPhone()) return;
  const range = root?.isConnected && !frame.hidden && caretRange();
  if (picked && onPhone() && !page.activeElement?.dataset.rpField) return drawPhoneTools(blockAt(picked), false);
  if (!range || picked) return hideTools();
  const element = elementAt(range.startContainer);
  const block = blockAt(element);
  if (block && onPhone()) return drawPhoneTools(block, !element.closest('pre'));
  if (!block || element.closest('pre')) return hideTools();
  const link = element.closest('a[href]');
  const cell = element.closest('td, th');
  if (!range.collapsed && range.toString().trim()) {
    const mark = (tag, label, content) => tool(label, content, () => { toggleMark(tag); drawTools(); }, isMarked(tag));
    const turn = (kind, label, content, on) => tool(label, content, () => { turnInto(block, on ? 'p' : kind); drawTools(); }, on);
    return placeTools(inWindow(range.getBoundingClientRect()), [
      mark('strong', 'Bold (' + key('Mod+B') + ')', h('b', {}, 'B')), mark('em', 'Italic (' + key('Mod+I') + ')', h('i', {}, 'I')),
      mark('del', 'Strikethrough', h('s', {}, 'S')), mark('code', 'Code (' + key('Mod+E') + ')', icon('code')),
      tool('Link (' + key('Mod+K') + ')', icon('link'), editLink, !!link),
      ...(block.matches('p, h2, h3, h4, blockquote') && block.parentElement === root ? [h('span', { className: 'divider' }),
        turn('h2', 'Heading', 'H2', block.tagName === 'H2'), turn('h3', 'Smaller heading', 'H3', block.tagName === 'H3'), turn('quote', 'Quote', '“', block.tagName === 'BLOCKQUOTE')] : []),
      h('span', { className: 'divider' }), tool('Clear formatting', icon('close'), () => { clearMarks(); drawTools(); }),
    ]);
  }
  if (link && root.contains(link)) {
    const url = link.getAttribute('href');
    const why = app.whyBroken(url);
    return placeTools(inWindow(link.getBoundingClientRect()), [h('span', { className: 'address' }, url), why ? h('strong', { className: 'broken' }, why) : null, tool('Edit link', 'Edit', editLink), tool('Open link', 'Open', () => canvas.onOpenLink(link.href)), tool('Remove link', 'Remove', () => { selection().selectAllChildren(link); toggleMark('a'); drawTools(); })]);
  }
  if (cell && root.contains(cell)) {
    const table = cell.closest('table');
    const act = (label, content, action) => tool(label, content, () => { changeTable(table, action, elementAt(caretRange().startContainer).closest('td, th')); drawTools(); });
    return placeTools(inWindow(table.getBoundingClientRect()), [act('Add a row below', '+ Row', 'row-after'), act('Add a column to the right', '+ Column', 'column-after'), h('span', { className: 'divider' }),
      act('Align left', 'Left', 'left'), act('Align center', 'Center', 'center'), act('Align right', 'Right', 'right'), h('span', { className: 'divider' }), act('Delete this row', '− Row', 'row-delete'), act('Delete this column', '− Column', 'column-delete')], true);
  }
  return hideTools();
}

/** Path from one docs file to another, the form that also works on GitHub. */
function linkTo(doc) {
  // A page with an address of its own is not found by its file name.
  const named = doc.path.slice(app.collection('doc').length + 1, -3).replace(/(^|\/)index$/, '');
  if (app.doc.kind !== 'doc' || doc.kind !== 'doc' || (named && !doc.url.endsWith('/' + named + '/'))) return doc.url;
  const from = app.doc.path.split('/').slice(0, -1);
  const to = doc.path.split('/');
  while (from.length && to.length > 1 && from[0] === to[0]) { from.shift(); to.shift(); }
  return '../'.repeat(from.length) + to.join('/');
}

/** Link text that says nothing on its own, as screen readers list links and search engines read them. */
const isVague = (text) => /^(click here|click this|go|here|information|learn more|more|more info|more information|right here|read more|see more|start|this|link)$/i.test((text ?? '').trim());

function editLink() {
  const range = caretRange();
  if (!range) return;
  const existing = elementAt(range.startContainer).closest('a[href]');
  if (existing && root.contains(existing)) selection().selectAllChildren(existing);
  else if (range.collapsed) {
    const text = page.createTextNode('link');
    range.insertNode(text);
    selection().selectAllChildren(text.parentElement);
    selection().setBaseAndExtent(text, 0, text, 4);
  }
  linking = true;
  const box = inWindow(caretRange().getBoundingClientRect());
  const input = h('input', { type: 'text', role: 'combobox', 'aria-expanded': 'false', placeholder: 'Find a page or paste an address', 'aria-label': 'Link to', value: existing?.getAttribute('href') ?? '', spellcheck: false });
  const finish = (url) => {
    linking = false;
    closeMenu(true);
    frame.contentWindow.focus();
    const link = elementAt(caretRange()?.startContainer)?.closest('a[href]');
    if (link && root.contains(link)) {
      if (url) { link.setAttribute('href', url); changed(); } else toggleMark('a');
    } else if (url) toggleMark('a', { href: url });
    drawTools();
  };
  const suggest = () => {
    if (!input.value.trim()) return closeMenu(true);
    const address = /^([a-z]+:|\/|#|\.)/i.test(input.value);
    const found = address ? [] : findPages(input.value, (doc) => doc.url && doc.path !== app.doc.path).slice(0, 7);
    return openMenu(found.map((doc) => ({ label: doc.title, hint: placeOf(doc) + (waits(doc) ? ' · Scheduled' : doc.draft ? ' · Draft' : ''), run: () => finish(linkTo(doc)) })), $('tools').getBoundingClientRect(), { empty: 'Press Enter to use this address', full: true, low: true });
  };
  input.addEventListener('input', suggest);
  input.addEventListener('keydown', (event) => {
    if (menu?.shown.length && menuKey(event)) return;
    if (event.key === 'Enter') { event.preventDefault(); finish(/^[\w-]+(\.[\w-]+)+(\/|$)/.test(input.value) && !/\.md$/.test(input.value) ? 'https://' + input.value : input.value.trim()); }
    if (event.key === 'Escape') { event.preventDefault(); finish(existing?.getAttribute('href') ?? ''); }
  });
  const vague = h('small', { className: 'hint', hidden: !isVague(caretRange()?.toString()) }, 'Say where the link goes, not just “' + (caretRange()?.toString().trim() ?? '') + '”');
  input.addEventListener('blur', () => setTimeout(() => { if (linking && document.activeElement !== input) { linking = false; closeMenu(true); hideTools(); } }, 150));
  placeTools(box, [input, vague]);
  input.focus();
  input.select();
}

/** Close the box of a note, if one is open. What is in it is on the page already. */
let leaveNote = () => {};

/** Write the note of a number right there. */
function editNote(piece, fresh = false) {
  leaveNote();
  linking = true;
  closeMenu(true);
  // What is typed here is a step of its own for Undo.
  typing = 0;
  const { path } = app.doc;
  let timer;
  // The page can be drawn again while the box is open.
  const now = () => root.contains(piece) ? piece : notePieces().find((one) => noteKey(one.dataset.rpNote) === noteKey(piece.dataset.rpNote));
  const written = noteOf(piece);
  const area = h('textarea', { rows: 3, value: written ? noteText(written) : '', placeholder: 'Write the footnote', 'aria-label': 'Footnote' });
  const show = () => {
    clearTimeout(timer);
    const note = root && noteOf(piece);
    if (note) drawNote(note).then(drawUndo).catch(canvas.onNotDrawn);
  };
  const close = (back) => {
    leaveNote = () => {};
    linking = false;
    hideTools();
    if (!root || app.doc?.path !== path) return;
    const last = now();
    if (back && last) { frame.contentWindow.focus(); caretBehind(last); }
    if (fresh && last && !area.value.trim()) removeNote(last); else show();
  };
  const mine = leaveNote = () => close(false);
  const remove = h('button', { type: 'button', onmousedown: (event) => event.preventDefault(), onclick: () => {
    close(true);
    const last = now();
    if (last) removeNote(last);
  } }, 'Remove');
  area.addEventListener('input', () => {
    if (leaveNote !== mine) return;
    // The file gets every letter. The page shows them after a pause.
    writeNote(noteOf(piece) ?? newNote(piece.dataset.rpNote), area.value.trim());
    clearTimeout(timer);
    timer = setTimeout(show, 500);
  });
  area.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) { event.preventDefault(); close(true); }
  });
  area.addEventListener('blur', () => setTimeout(() => { if (leaveNote === mine && document.activeElement !== area) close(false); }, 150));
  placeTools(inWindow(piece.getBoundingClientRect()), [h('div', { className: 'note' }, area, h('div', {}, h('small', {}, 'Enter to finish, Shift+Enter for a new line'), remove))]);
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
}
canvas.onNote = (piece) => editNote(piece);

/** Write the TeX of a formula right there. The page shows it after a pause, and what is wrong with it. */
function editFormula(piece, fresh = false) {
  leaveNote();
  linking = true;
  closeMenu(true);
  typing = 0;
  const { path } = app.doc;
  let timer, display = isDisplay(piece.dataset.rpMd);
  const area = h('textarea', { rows: 2, className: 'mono', spellcheck: false, value: texOf(piece.dataset.rpMd), placeholder: 'x^2 + y^2', 'aria-label': 'Formula in TeX' });
  const problem = h('small', { className: 'problem', role: 'status' });
  const hint = 'Enter to finish, Shift+Enter for a new line';
  const show = () => {
    clearTimeout(timer);
    if (!root?.contains(piece)) return;
    drawFormula(piece).then(() => { problem.textContent = area.value.trim() ? formulaProblem(piece) : ''; drawUndo(); }).catch((error) => toast('The formula could not be shown yet. Its text is kept. ' + error.message));
  };
  const write = () => {
    piece.dataset.rpMd = area.value.trim() ? formulaSource(area.value, display, !!piece.closest('h1, h2, h3, h4, h5, h6, td, th')) : '$ $';
    if (!texOf(piece.dataset.rpMd)) piece.dataset.rpMd = '$ $';
    changed();
    clearTimeout(timer);
    timer = setTimeout(show, 400);
  };
  const close = (back) => {
    leaveNote = () => {};
    linking = false;
    hideTools();
    if (!root || app.doc?.path !== path || !root.contains(piece)) return;
    if (back) { frame.contentWindow.focus(); caretBehind(piece); }
    if (!texOf(piece.dataset.rpMd)) { removeFormula(piece); if (!fresh) changed(); } else show();
  };
  const mine = leaveNote = () => close(false);
  const wide = h('button', { type: 'button', 'aria-pressed': String(display), onmousedown: (event) => event.preventDefault(), onclick: () => {
    display = !display;
    wide.setAttribute('aria-pressed', String(display));
    write();
  } }, 'On its own line');
  area.addEventListener('input', () => { if (leaveNote === mine) write(); });
  area.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) { event.preventDefault(); close(true); }
  });
  area.addEventListener('blur', () => setTimeout(() => { if (leaveNote === mine && document.activeElement !== area) close(false); }, 150));
  placeTools(inWindow(piece.getBoundingClientRect()), [h('div', { className: 'note' }, area, problem, h('div', {}, h('small', {}, hint), wide))]);
  if (!fresh) problem.textContent = formulaProblem(piece);
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
}
canvas.onFormula = (piece) => editFormula(piece);
canvas.onNotDrawn = (error) => toast('The footnote could not be shown yet. Its text is kept. ' + error.message);
/** The last number of a note is gone, so the page does not show the note any more. */
canvas.onLostNotes = (keys) => {
  const { path } = app.doc;
  toast(keys.length === 1 ? 'The number of a footnote is gone. Its note is still at the end of the page.' : 'The numbers of ' + keys.length + ' footnotes are gone. The notes are still at the end of the page.', { label: 'Delete the note' + (keys.length > 1 ? 's' : ''), run: () => {
    if (app.doc?.path !== path || app.mode !== 'visual') return;
    const used = new Set(notePieces().map((piece) => noteKey(piece.dataset.rpNote)));
    for (const note of noteBlocks()) if (keys.includes(noteKey(note.dataset.rpNote)) && !used.has(noteKey(note.dataset.rpNote))) note.remove();
    changed();
  } });
};

// ---- Inserting -----------------------------------------------------------

function insertItems() {
  const block = (label, hint, run, more = '') => ({ label, hint, run, words: more, group: 'Text' });
  const turn = (kind) => () => { const at = caretBlock() ?? blocksIn(root).at(-1); turnInto(at, kind); };
  const shortcode = (component) => ({
    label: component.label, hint: component.description, words: component.name, group: component.custom ? 'Your components' : 'Blocks', run: () => insertComponent(component),
  });
  return [
    block('Heading', key('## '), turn('h2'), 'h2 title'), block('Smaller heading', '### ', turn('h3'), 'h3'),
    block('Bulleted list', '- ', turn('ul'), 'ul bullets'), block('Numbered list', '1. ', turn('ol'), 'ol'), block('Checklist', '[] ', turn('todo'), 'todo tasks'),
    block('Quote', '> ', turn('quote'), 'blockquote'), block('Footnote', 'A numbered note', () => { const piece = insertNote(); if (piece) editNote(piece, true); }, 'note reference annotation'), ...(hasFormulas() ? [block('Formula', '$x^2$', () => { const piece = insertFormula(); if (piece) editFormula(piece, true); }, 'math equation tex latex')] : []), block('Code', '```', () => insertBlocks([newCode('', '')]), 'pre snippet'), ...(hasDiagrams() ? [block('Diagram', 'In Mermaid', insertDiagram, 'mermaid flowchart chart graph sequence pie')] : []),
    { label: 'Image', hint: 'Upload a picture', group: 'Blocks', words: 'photo picture', run: chooseImage },
    { label: 'Table', hint: 'Rows and columns', group: 'Blocks', words: 'grid', run: () => insertBlocks([newTable()]) },
    { label: 'Divider', hint: '---', group: 'Blocks', words: 'hr rule line', run: () => { const rule = page.createElement('hr'); insertBlocks([rule]); writeAfter(rule); } },
    ...app.site.components.filter((component) => component.name !== 'figure').map(shortcode).sort((a, b) => (a.group === b.group ? 0 : a.group === 'Blocks' ? -1 : 1)),
    ...app.site.images.map((url) => ({ label: fileName(url), hint: 'Image on this site', last: true, run: () => showImage(newImage(url, siteAlt(url))) })),
  ];
}

async function insertComponent(component) {
  const attributes = { ...(component.custom ? {} : BUILTIN_ATTRIBUTES[component.name]) };
  for (const field of component.fields) {
    if (attributes[field.name] !== undefined || field.default !== null) continue;
    if (component.custom && field.kind === 'choice') attributes[field.name] = field.options[0];
    else if (component.custom && field.kind === 'text') attributes[field.name] = field.label;
  }
  const near = caretBlock() ?? picked;
  const open = openTag(component.name, attributes);
  const body = await rendered(component.content ? open + ((!component.custom && BUILTIN_BODY[component.name]) || '\n\n') + '{{< /' + component.name + ' >}}' : open);
  insertBlocks(buildBlocks(body.blocks), near?.isConnected ? near : undefined);
  // The words that stand for text are there to be typed over.
  const at = !component.custom && BUILTIN_BODY[component.name]?.trim() && caretRange();
  if (at) selection().selectAllChildren(elementAt(at.startContainer).closest(TEXT_BLOCKS));
  drawDetails();
}

/** Images uploaded just now, which are as small as they get. */
const optimized = new Set();

const bytes = (n) => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(1) + ' MB';

/** The server makes images smaller. Formats that only some browsers open, such as HEIC, become JPEG first. */
async function webImage(file) {
  if (/^image\/(png|jpeg|gif|webp|avif|svg)/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const surface = h('canvas', { width: bitmap.width, height: bitmap.height });
    surface.getContext('2d').drawImage(bitmap, 0, 0);
    const jpeg = await new Promise((done) => surface.toBlob(done, 'image/jpeg', 0.95));
    return new File([jpeg], (file.name || 'image').replace(/\.\w+$/, '') + '.jpg', { type: jpeg.type });
  } catch { return file; }
}

/** Names that say nothing: a pasted picture is `image.png`, a camera counts, and a screenshot has the time. */
const NAMELESS = new RegExp('^(' + [
  '(img|mvimg|dsc[nf]?|pxl|whatsapp image|pasted( image| graphic)?)[\\W_]*[a-z]?\\d{4}.*',
  '(screen ?shot( from)?|cleanshot)[\\W_]*\\d{4}[\\W_]?\\d\\d.*',
  '(img|image|dsc[nf]?|p|photo|pasted( image| graphic)?|clipboard|screen ?shot|unnamed)?\\P{L}*(from ios|copy\\P{L}*)?(\\.\\w+)?',
].join('|') + ')$', 'iu');

/** The last part of a page's address, which its pictures are called after. */
const pageName = (doc) => decodeURI(doc?.url ?? '').split('/').filter(Boolean).at(-1) ?? 'home';

/** The name to save a picture under. One without a name of its own is called after the page it is for. */
function imageName(file) {
  if (file.name && !NAMELESS.test(file.name)) return file.name;
  return pageName(app.doc) + (/\.\w+$/.exec(file.name)?.[0] ?? '.png');
}

function chooseImage() {
  const near = caretBlock();
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: () => { if (near?.isConnected) enterBlock(near, true); addImages([...input.files]); } });
  input.click();
}

function newImage(url, alt) {
  const p = page.createElement('p');
  const image = page.createElement('img');
  image.setAttribute('src', url);
  image.alt = alt;
  image.draggable = false;
  p.append(image);
  return p;
}

/** Put a picture on the page. Typing goes on below it, while the details show its settings. */
function showImage(p) {
  insertBlocks([p]);
  freshImage = p.firstChild;
  writeAfter(freshImage);
  drawDetails();
}

const fileName = (url) => decodeURIComponent(url.split('/').at(-1));
const nameToAlt = (name) => NAMELESS.test(name) ? '' : words(name.replace(/\.\w+$/, ''));

/** A picture called after a page says nothing about what it shows. */
function siteAlt(url) {
  const stem = fileName(url).replace(/\.\w+$/, '').replace(/-\d+$/, '');
  return stem === 'home' || app.site.docs.some((doc) => pageName(doc) === stem) ? '' : nameToAlt(fileName(url));
}

/** Where the caret is, and in which text, to see later whether someone went on writing. */
function caretSpot() {
  // The page keeps its caret while someone types in a field next to it.
  const field = document.activeElement;
  if (field && field !== $('page') && field !== document.body) return [field.id || field.name || field.tagName, field.value].join('|');
  const range = root && caretRange();
  return range ? [blocksIn(root).indexOf(blockAt(range.startContainer)), range.startOffset, elementAt(range.startContainer).textContent].join('|') : '';
}

async function addImages(files) {
  const { doc } = app;
  const left = [];
  let near = caretBlock() ?? picked;
  let spot = caretSpot();
  for (const file of files) {
    const url = await app.upload(file);
    if (!url) continue;
    // Another page may be open by now, and the picture was not meant for that one.
    if (app.opening || app.mode !== 'visual' || !app.doc || (app.doc !== doc && app.doc.path !== doc?.path)) { left.push('static' + url); continue; }
    const alt = nameToAlt(file.name);
    const p = newImage(url, alt);
    if (caretSpot() !== spot) {
      // Someone went on writing. The picture goes where it was meant to be, and the caret stays.
      insertBlocks([p], near?.isConnected ? near : undefined, true);
      say('The picture was added.');
      near = p;
      spot = null;
      continue;
    }
    showImage(p);
    near = p;
    spot = caretSpot();
  }
  if (left.length) toast('Saved as ' + left.join(', ') + ', but not put on a page: you left the page before the upload finished.');
}

canvas.onSlash = (block, range) => {
  const box = range.getBoundingClientRect();
  const shown = box.height ? box : block.getBoundingClientRect();
  const slash = textBefore(block, range).length;
  openMenu(insertItems(), inWindow({ left: shown.left, right: shown.left, top: shown.top, bottom: shown.bottom, width: 0, height: shown.height }), {
    slash: block,
    low: true,
    typed: () => {
      const now = caretRange();
      if (!now || blockAt(now.startContainer) !== block) return null;
      const text = textBefore(block, now);
      return text.length >= slash && text[slash - 1] === '/' ? text.slice(slash) : null;
    },
    onPick: () => {
      // Take the typed command out again.
      const now = caretRange();
      const text = textBefore(block, now);
      for (let left = text.length - slash + 1; left > 0; left -= 1) {
        const at = now.startOffset;
        if (now.startContainer.nodeType === 3 && at >= left) { now.startContainer.deleteData(at - left, left); break; }
        page.execCommand('delete');
      }
      if (block.childNodes.length && block.textContent) return;
      block.replaceChildren(page.createElement('br'));
      placeCaret(block, true);
    },
  });
};

// ---- Block handle --------------------------------------------------------

let handled = null;

canvas.onHover = (event) => {
  if (dragging || menu || app.mode !== 'visual') return;
  const inside = blockAt(event.target);
  const block = inside ?? blocksIn(root).find((one) => { const box = one.getBoundingClientRect(); return event.clientY >= box.top && event.clientY <= box.bottom; });
  if (block && block !== handled) { handled = block; placeHandle(); }
};

function placeHandle() {
  const handle = $('handle');
  if (!handled?.isConnected || frame.hidden) { handle.hidden = true; return; }
  const box = inWindow(handled.getBoundingClientRect());
  const area = $('canvas').getBoundingClientRect();
  const nested = handled.parentElement !== root;
  const lift = parseFloat(page.defaultView.getComputedStyle(handled).lineHeight) || 24;
  handle.hidden = box.bottom < area.top + 8 || box.top > area.bottom - 20;
  // A phone has no margin beside the text, so the handle goes above the end of the line there.
  if (innerWidth <= 760) {
    handle.style.left = area.right - 88 + 'px';
    handle.style.top = Math.max(area.top + 4, box.top - 40) + 'px';
    return;
  }
  // Beside a page with little margin the two buttons stand on top of each other, so they stay off the text.
  handle.classList.toggle('narrow', box.left - area.left < 50);
  handle.style.left = Math.max(area.left + 2, box.left - handle.offsetWidth - (nested ? 20 : 10)) + 'px';
  handle.style.top = Math.max(area.top + 4, box.top + Math.max(0, Math.min(lift, box.height) / 2 - 14)) + 'px';
}

function blockMenu(block) {
  const turns = block.matches(TURNABLE) ? [['p', 'Text'], ['h2', 'Heading'], ['h3', 'Smaller heading'], ['ul', 'Bulleted list'], ['ol', 'Numbered list'], ['todo', 'Checklist'], ['quote', 'Quote'], ['code', 'Code']]
    .map(([kind, label]) => ({ label, group: 'Turn into', run: () => turnInto(block, kind) })) : [];
  const more = phoneActions();
  const group = more.length ? 'Block' : undefined;
  openMenu([
    ...more,
    { label: 'Edit as Markdown', group, hint: '', run: () => editMarkdown(block) },
    { label: 'Duplicate', group, hint: hintKey('Mod+D'), run: () => duplicateBlock(block) },
    { label: 'Move up', group, hint: hintKey('Alt+Shift+↑'), run: () => moveBlock(block, -1) }, { label: 'Move down', group, hint: hintKey('Alt+Shift+↓'), run: () => moveBlock(block, 1) },
    { label: 'Delete', group, danger: true, run: () => removeBlock(block) },
    ...turns,
  ], $('grip').getBoundingClientRect(), { low: true });
}

function editMarkdown(block) {
  const area = h('textarea', { rows: 12, className: 'mono', spellcheck: false, value: blockMarkdown(block) ?? '' });
  ask('Edit as Markdown', [area], 'Apply', async () => {
    const made = await replaceBlock(block, area.value);
    changed();
    if (made?.[0]) enterBlock(made[0]);
  });
  $('dialog').className = 'wide';
}

let dragging = null;

function startDrag(event) {
  if (event.button !== 0 || !handled) return;
  event.preventDefault();
  const block = handled;
  const from = { x: event.clientX, y: event.clientY };
  const grip = $('grip');
  grip.setPointerCapture(event.pointerId);
  let target = null;
  const move = (now) => {
    if (!dragging && Math.hypot(now.clientX - from.x, now.clientY - from.y) < 5) return;
    if (!dragging) {
      dragging = block;
      block.style.opacity = '.4';
      hideTools();
    }
    const area = frame.getBoundingClientRect();
    if (now.clientY < area.top + 50) page.defaultView.scrollBy(0, -14);
    if (now.clientY > area.bottom - 50) page.defaultView.scrollBy(0, 14);
    const y = now.clientY - area.top;
    // Containers take a block when the pointer is well inside them.
    let parent = root;
    for (const host of root.querySelectorAll('[data-rp-host]')) {
      const box = host.getBoundingClientRect();
      if (!block.contains(host) && y > box.top + 10 && y < box.bottom - 10) parent = host;
    }
    const blocks = blocksIn(parent);
    const next = blocks.find((one) => { const box = one.getBoundingClientRect(); return y < box.top + box.height / 2; });
    target = { parent, next, last: blocks.at(-1) };
    const mark = inWindow((next ?? target.last).getBoundingClientRect());
    const line = $('drop-line');
    line.className = 'on-page';
    line.hidden = false;
    line.style.cssText = 'left:' + mark.left + 'px;width:' + mark.width + 'px;top:' + (next ? mark.top - 5 : mark.bottom + 3) + 'px';
  };
  const stop = (now) => {
    grip.removeEventListener('pointermove', move);
    grip.removeEventListener('pointerup', stop);
    grip.removeEventListener('pointercancel', stop);
    $('drop-line').hidden = true;
    if (!dragging) { if (now.type === 'pointerup') blockMenu(block); return; }
    dragging = null;
    block.style.opacity = '';
    if (!block.getAttribute('style')) block.removeAttribute('style');
    if (now.type === 'pointerup' && target && target.next !== block) {
      if (target.next) target.next.before(block);
      else target.last.after(block);
      changed();
    }
    placeHandle();
  };
  grip.addEventListener('pointermove', move);
  grip.addEventListener('pointerup', stop);
  grip.addEventListener('pointercancel', stop);
}

// ---- Wiring --------------------------------------------------------------

memory.read = () => app.doc && JSON.stringify(app.doc.fields);
memory.write = (extra) => {
  if (!app.doc || !extra) return;
  const fields = JSON.parse(extra);
  for (const name of new Set([...Object.keys(fields), ...Object.keys(app.doc.fields)])) {
    if (JSON.stringify(fields[name]) !== JSON.stringify(app.doc.fields[name])) app.doc.set[name] = fields[name] ?? null;
  }
  app.doc.fields = fields;
  for (const name of ['title', 'description']) showField(name, String(fields[name] ?? ''));
  drawBar();
};

canvas.onChange = () => {
  app.change();
  if (menu?.typed) {
    const query = menu.typed();
    if (query === null || / {2}|^ /.test(query)) closeMenu(); else filterMenu(query);
    if (menu && !menu.shown.length && query.length > 12) closeMenu();
  }
  drawUndo();
  requestAnimationFrame(placeHandle);
};
// A box that someone writes in stays, also when the page changes from outside.
canvas.onSelect = () => { drawDetails(); if (!linking) hideTools(); };
canvas.onTitleLeft = () => app.titleLeft();
canvas.onTitle = (field, text) => {
  app.set(field, text || null);
  const input = [...$('details').querySelectorAll('label.field')].find((label) => label.firstChild.textContent === words(field))?.querySelector('input, textarea');
  if (input) input.value = text;
};
canvas.onOwnText = (element, name, value) => {
  if (settingsFor !== element) return;
  settingsValues[name] = value;
  const input = $('details').querySelector('[data-attribute="' + CSS.escape(name) + '"] input');
  if (input) input.value = value;
};
/** Go from the text to what comes after it in the window, or before it. */
canvas.onLeave = (back) => {
  const visible = (element) => element?.checkVisibility() && element.getBoundingClientRect().width > 0;
  if (back) [stops().find((one) => one.tabIndex === 0), $('filter'), $('toggle-sidebar')].find(visible)?.focus();
  else [...$('details').querySelectorAll('button:not(:disabled), input, textarea, select'), $('toggle-details')].find(visible)?.focus();
};
let toldToLeave = false;
canvas.onLeaving = () => {
  const how = 'Press Tab to go to the details, or Shift+Tab to go to the page list.';
  // Shown once. After that it is only read out.
  if (toldToLeave) { say(''); say(how); } else toast(how);
  toldToLeave = true;
};
memory.fresh = () => { app.undone.length = 0; };
canvas.onFiles = addImages;
canvas.onOpenLink = (url) => {
  const { origin, pathname } = new URL(url, location.href);
  const { at } = app.site.languages.find((one) => one.code === app.language) ?? { at: '' };
  const path = pathname.replace(/\.md$/, '/').replace(/index\/$/, '');
  const find = (path) => app.site.docs.find((one) => one.url === path || one.url === path + '/');
  // A link may be typed with the path that the site is published under.
  const below = (top, path) => top && path.startsWith(top + '/') ? path.slice(top.length) : path;
  const doc = origin === location.origin && (find(path) ?? find(below(at, below(app.site.at, path))));
  const made = origin === location.origin && !doc && (findEndpoint(path) ?? findEndpoint(below(at, below(app.site.at, path))));
  // What the language lacks is the original there.
  if (doc) app.open(doc.state === 'missing' ? inPlace(doc.path, { language: '' }) : doc.path);
  else if (made) location.hash = endpointLink(made.entry); else window.open(url, '_blank', 'noopener');
};
canvas.onScroll = () => { placeHandle(); if (!linking) drawTools(); };
canvas.onCaret = () => {
  app.caretMoved();
  if (menu?.typed && menu.typed() === null) closeMenu();
  drawTools();
  const target = settingsTarget();
  if (target !== settingsFor && !$('details').contains(document.activeElement)) drawDetails();
};
canvas.onShortcut = (event) => {
  if (menuKey(event)) return true;
  return shortcut(event);
};
refreshCode = (code) => setTimeout(() => { if (code.isConnected && !$('details').contains(document.activeElement)) redrawCode(code).catch(() => {}); }, 0);

function shortcut(event) {
  const mod = mac ? event.metaKey : event.ctrlKey;
  const inPage = event.view === frame.contentWindow && root;
  const run = (action) => { event.preventDefault(); action(); return true; };
  const pressed = event.key.toLowerCase();
  if (event.altKey && event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && inPage) {
    const block = picked ? blockAt(picked) : caretBlock();
    return block ? run(() => moveBlock(block, event.key === 'ArrowUp' ? -1 : 1)) : false;
  }
  if (!mod || event.altKey) return false;
  if (pressed === 's') return run(() => app.save().then((done) => { if (done) toast('Saved'); }));
  if (pressed === 'p' && !event.shiftKey) return run(() => { document.body.classList.remove('no-sidebar'); $('filter').focus(); $('filter').select(); });
  // Text fields have an Undo of their own, for what was typed in them.
  if ((pressed === 'z' || pressed === 'y') && !(inPage && app.mode === 'visual')) {
    if (event.target.closest?.('#source, dialog') || event.target.closest?.('input, textarea') && undoesItself(event.target)) return false;
    return run(() => event.shiftKey || pressed === 'y' ? redoLatest(event) : undoLatest(event));
  }
  if (!inPage || app.mode !== 'visual') return false;
  if (pressed === 'z') return run(() => event.shiftKey ? redoLatest(event) : undoLatest(event));
  if (pressed === 'y') return run(() => redoLatest(event));
  const field = event.target.closest?.('[data-rp-field], [data-rp-text]');
  // The browser would select the whole page, and the next key would replace it.
  if (pressed === 'a' && field?.dataset.rpText) return run(() => selection().selectAllChildren(field));
  if (field || elementAt(caretRange()?.startContainer)?.closest('pre')) return false;
  if (pressed === 'b') return run(() => toggleMark('strong'));
  if (pressed === 'i') return run(() => toggleMark('em'));
  if (pressed === 'e') return run(() => toggleMark('code'));
  if (pressed === 'k') return run(editLink);
  if (pressed === 'd') { const block = picked ? blockAt(picked) : caretBlock(); return block ? run(() => duplicateBlock(block)) : false; }
  return false;
}

document.addEventListener('keydown', (event) => {
  if (linking || menuKey(event)) return;
  if (event.key === 'Escape' && app.viewing && !$('dialog').open) return app.closeChanges();
  // Where a panel lies over the page, Escape puts it away.
  const over = event.key === 'Escape' && !$('dialog').open && ['sidebar', 'details'].find((name) => getComputedStyle($(name)).position === 'fixed' && $(name).contains(document.activeElement));
  if (over) { document.body.classList.add('no-' + over); $('toggle-' + over).focus(); } else shortcut(event);
});
document.addEventListener('mousedown', (event) => { if (menu && !$('menu').contains(event.target) && !$('tools').contains(event.target)) closeMenu(); });
frame.addEventListener('load', () => {
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.addEventListener('mousedown', () => { pointerDown = true; closeMenu(); });
  doc.addEventListener('mouseup', () => { pointerDown = false; setTimeout(drawTools, 0); });
});

for (const [id, name] of [['toggle-sidebar', 'sidebar'], ['undo', 'undo'], ['redo', 'redo'], ['toggle-details', 'details'], ['add-block', 'plus'], ['grip', 'grip'], ['view', 'view']]) $(id).append(icon(name));
for (const [id, name] of [['new', 'plus'], ['labels', 'tag'], ['broken', 'link'], ['trash', 'trash']]) $(id).prepend(icon(name));
$('filter').before(icon('search'));
const panels = () => { for (const name of ['sidebar', 'details']) $('toggle-' + name).setAttribute('aria-expanded', String(!document.body.classList.contains('no-' + name))); };
new MutationObserver(panels).observe(document.body, { attributes: true, attributeFilter: ['class'] });
panels();
// On a phone the list lies over the start page, also over one that is there already.
$('site-title').onclick = () => { if (innerWidth <= 760) document.body.classList.add('no-sidebar'); };
$('toggle-sidebar').onclick = () => document.body.classList.toggle('no-sidebar');
$('toggle-details').onclick = () => document.body.classList.toggle('no-details');
$('undo').onclick = undoLatest;
$('redo').onclick = redoLatest;
$('visual').onclick = () => app.setMode('visual');
$('markdown').onclick = () => app.setMode('markdown');
$('publish').onclick = async () => {
  if (stateOf(app.doc?.fields ?? {}) === 'Draft' && !await app.readyForOthers()) return;
  if (online.on) return publishDialog();
  if (app.published) return;
  app.setDraft(false);
  drawDetails();
  // On a phone there is only room for one of the two, so View comes back after a moment.
  setTimeout(() => { if (app.published) $('publish').classList.add('over'); }, 1500);
};
$('skip').onclick = () => { ($('welcome').hidden ? app.mode === 'visual' ? frame : $('source') : $('welcome').querySelector('input, button')).focus(); };
$('replace').onclick = () => replaceDialog($('filter').value.trim());
$('as-list').onclick = () => { location.hash = listLink({ show: 'All pages', q: $('filter').value.trim() }); };
$('new').onclick = () => startPage();
$('new-kind').append(icon('down'));
$('new-kind').onclick = () => newMenu();
$('labels').onclick = () => labelsDialog();
$('trash').onclick = () => trashDialog();
$('broken').onclick = () => brokenDialog();
$('filter').oninput = drawTree;
// What a field of the details had when it was entered, or when it was last stored.
let entered = {};
for (const type of ['focusin', 'change']) $('details').addEventListener(type, ({ target }) => { entered = { field: target, value: target.value }; });
// Safari does not tell of every change: not on Enter in a field with suggestions, and not when somebody types again what
// the field had before the editor put something else there. So look after Enter, and when the field is left.
// Its Enter that ends the writing of a Japanese word has the code 229.
const tell = (field) => { if (field === entered.field && field.isConnected && !field.stored && field.value !== entered.value) field.dispatchEvent(new Event('change', { bubbles: true })); };
$('details').addEventListener('focusout', ({ target }) => tell(target));
$('details').addEventListener('keydown', ({ key, keyCode, target, isComposing }) => { if (key === 'Enter' && target.matches('input') && !isComposing && keyCode !== 229) setTimeout(tell, 0, target); });
for (const type of ['focusout', 'change']) $('details').addEventListener(type, () => setTimeout(() => { app.left(); app.titleLeft(); }));
$('filter').onkeydown = (event) => {
  if (event.key === 'Enter' || event.key === 'ArrowDown') { event.preventDefault(); stops().find((one) => one.matches('a, input, .missing'))?.[event.key === 'Enter' ? 'click' : 'focus'](); }
  if (event.key === 'Escape') { event.target.value = ''; drawTree(); showInList(); }
};
$('tree').onpointerdown = dragRow;
// The browser would drag the address of a link instead.
$('tree').ondragstart = (event) => event.preventDefault();
// Shift selects instead of opening, with the mouse and with Enter.
$('tree').addEventListener('click', (event) => {
  const row = event.shiftKey && !choosing() && event.target.closest('a.page:not(.door)');
  if (!row) return;
  event.preventDefault();
  const path = decodeURIComponent(row.getAttribute('href').slice(1));
  if (!app.listing) return startChoosing(path);
  chosenPages.add(path);
  markChosen();
});
$('sidebar').addEventListener('keydown', (event) => { if (event.key === 'Escape' && choosing() && !menu && event.target !== $('filter')) { event.stopPropagation(); stopChoosing(); } });
$('tree').onkeydown = (event) => { if (event.altKey) arrangeKey(event); else listKey(event); };
// Tab comes back to where it left the list.
$('tree').addEventListener('focusin', (event) => { if (event.target.matches('a, button, input')) oneStop(event.target); });
// On a phone the messages stand above what is at the end of the page list.
new ResizeObserver(() => document.body.style.setProperty('--foot', ($('selection').offsetHeight || document.querySelector('#sidebar > footer').offsetHeight) + 'px')).observe($('tree'));
$('grip').onpointerdown = startDrag;
$('grip').onkeydown = (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); blockMenu(handled); } };
/** Start a block below `block`, or in it when it is empty, and ask which kind. */
function addBelow(block) {
  // A second press takes the first one back.
  if (menu?.slash) {
    const asked = menu.slash;
    closeMenu();
    if (asked.textContent !== '/') return;
    asked.replaceChildren(page.createElement('br'));
    placeCaret(asked);
    return changed();
  }
  const p = isEmpty(block) ? block : emptyParagraph();
  if (p !== block) block.after(p);
  frame.contentWindow.focus();
  pick(null);
  placeCaret(p);
  page.execCommand('insertText', false, '/');
}
$('add-block').onclick = () => addBelow(handled);
$('source').onchange = () => { app.sourceLeft(); setTimeout(() => app.titleLeft()); };
$('source').oninput = () => { app.change(); $('visual').disabled = false; };
let leavingSource = false;
$('source').onkeydown = (event) => {
  const leaves = leavingSource && event.key === 'Tab';
  if (event.key !== 'Shift') leavingSource = event.key === 'Escape';
  if (leavingSource) canvas.onLeaving();
  if (leaves) { event.preventDefault(); canvas.onLeave(event.shiftKey); }
  if (leaves || event.key !== 'Tab' || event.shiftKey) return;
  event.preventDefault();
  document.execCommand('insertText', false, '  ');
};
const barMenu = ({ currentTarget }) => openMenu([
  ...(app.doc && !$('visual').checkVisibility() ? [app.mode === 'visual' ? { label: 'Edit as Markdown', run: () => app.setMode('markdown') } : { label: 'Edit on the page', run: () => app.setMode('visual') }] : []),
  // Narrow windows have no room for the buttons.
  ...[['undo', undoLatest], ['redo', redoLatest]].filter(([id]) => !$(id).hidden && !$(id).disabled && !$(id).checkVisibility()).map(([id, run]) => ({ label: $(id).title, run })),
  ...(!$('view').hidden && !$('view').checkVisibility() ? [{ label: 'View the page', run: () => window.open($('view').href, '_blank') }] : []),
  { label: 'Save now', hint: key('Mod+S'), run: () => app.save() },
  ...(app.doc ? [{ label: 'Earlier versions…', run: () => app.showVersions() }] : []),
  { label: app.autosave ? 'Turn autosave off' : 'Turn autosave on', run: () => {
    app.autosave = !app.autosave;
    localStorage.setItem('redpen.autosave', app.autosave ? 'on' : 'off');
    if (app.autosave && app.dirty) app.save(); else app.status();
  } },
  { label: 'Editor colors…', run: () => colorsDialog() },
], currentTarget.getBoundingClientRect());
for (const id of ['status', 'more']) $(id).onclick = barMenu;
$('more').append(icon('more'));
addEventListener('hashchange', () => {
  const listing = listingAt(location.hash) ?? endpointAt(location.hash);
  if (listing) { if (innerWidth <= 760) document.body.classList.add('no-sidebar'); return void app.close(listing); }
  // A page that was left empty is no longer there.
  const path = app.gone.has(addressed()) && !app.site.docs.some((doc) => doc.path === addressed()) ? '' : addressed();
  if (!path) { if (app.doc || app.opening || app.listing || app.endpoint) app.close(); } else if (path !== app.doc?.path || app.opening) app.open(path);
});
addEventListener('resize', () => { fitKeyboard(); if (!onPhone()) hideTools(); placeHandle(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && app.autosave) app.headingLeft();
  if (document.hidden) stopListening(); else listenOutside();
});
addEventListener('beforeunload', (event) => { if (app.dirty) { if (app.autosave) app.save(); event.preventDefault(); } });

/** Follow changes made outside the editor. */
let refreshTimer = 0;
const outside = (event) => {
  const version = Number(event.data.split('-')[1]);
  if (version <= app.version) return;
  clearTimeout(refreshTimer);
  const look = async (tries) => {
    if (saving) await saving;
    // The answer to a request of its own can come after the event about it.
    if (version <= app.version) return;
    // One question that gets no answer must not hide the change. It counts as seen only once it is.
    try { await app.refresh(); app.version = Math.max(app.version, version); } catch { if (tries) refreshTimer = setTimeout(look, 1000, tries - 1); }
  };
  refreshTimer = setTimeout(look, 60, 5);
};
/** Browsers allow six connections to one host, so tabs in the background give theirs up. */
let events = null;
let polling = 0;
const listenOutside = () => {
  if (events || document.hidden) return;
  // The server answers with its version, which catches up on what happened in between.
  events = new EventSource('/_redpen/events');
  // Some proxies hold a stream back until it ends. Ask for the version instead then.
  const timer = setTimeout(() => { events?.close(); polling = setInterval(async () => { const response = await fetch('/_redpen/version').catch(() => null); if (response?.ok) outside({ data: await response.text() }); app.findHooks(); app.findBranch(); }, 2000); }, 4000);
  polling = timer;
  events.addEventListener('ready', () => { clearTimeout(timer); app.findHooks(); app.findBranch(); });
  events.addEventListener('hooks', () => app.findHooks());
  events.addEventListener('branch', () => app.findBranch());
  events.addEventListener('reload', outside);
  // This counts nothing as seen: a page that changed just before may still have to be read.
  events.addEventListener('styles', () => app.doc && app.mode === 'visual' && !app.dirty && app.open(app.doc.path));
};
const stopListening = () => { clearInterval(polling); events?.close(); events = null; };
addEventListener('pagehide', stopListening);
addEventListener('pageshow', listenOutside);

try {
  await app.loadSite();
  app.version = app.site.version;
  listenOutside();
  findPublishing();
  if (innerWidth <= 1100) document.body.classList.add('no-details');
  if (innerWidth <= 760) document.body.classList.add('no-sidebar');
  const start = addressed();
  app.siteError(app.site.error);
  const list = listingAt(location.hash) ?? endpointAt(location.hash);
  if (list) await app.close(list);
  else if (start && (app.site.docs.some((doc) => doc.path === start) || whereIs(start)?.language || versionOf(start))) await app.open(start);
  else { app.address(); welcome(); }
} catch (error) {
  app.notice(error.message);
}
