// Starting a page: New opens an empty draft at once, with the caret in its title. The file gets its name from the title
// when that is written, and goes away again when nothing was.

const writtenTitle = (doc) => String(doc.fields.title ?? '').trim();
/** Whether the file of a page waits for a title to be called after. */
const isNameless = (doc) => /(^|\/)untitled(-\d+)?\.md$/.test(doc.path);
/** A page that was started without a title, and has none. Drafts from elsewhere may do without one. */
const isUntitled = (doc) => !!doc && !writtenTitle(doc) && (isNameless(doc) || !!app.fresh?.isOpen());

const KINDS = { post: 'Post', page: 'Page', doc: 'Doc' };

/** What New starts: what the site is about, or a page beside the one that is open. */
function kindOfNew() {
  if (app.language) return app.doc?.kind === 'page' || app.listing?.show === 'Pages' ? 'page' : 'post';
  if (app.doc?.kind === 'doc' || app.listing?.show === 'Docs') return 'doc';
  if (app.listing?.show === 'Pages') return 'page';
  const has = (kind) => app.site.docs.some((doc) => doc.kind === kind);
  return !has('post') && has('doc') ? 'doc' : 'post';
}

/** The title as it can be written in, or null: a theme may not show it. */
function titlePlace() {
  if (app.mode === 'visual') return root && page.querySelector('[data-rp-field="title"]');
  return null;
}

/** Go to the title of the open page, wherever that is, and write `lines`: the title, and what comes below it. */
function writeTitle(lines = []) {
  const [title = '', ...more] = lines;
  const place = titlePlace();
  if (place) {
    frame.contentWindow.focus();
    placeCaret(place, true);
    if (title) page.execCommand('insertText', false, title);
  } else if (app.mode === 'markdown') {
    const field = $('source');
    const at = /^title: ?"?/m.exec(field.value);
    field.focus();
    if (at) field.setSelectionRange(at.index + at[0].length, at.index + at[0].length);
    if (title) document.execCommand('insertText', false, title.replace(/["\\]/g, '\\$&'));
  } else {
    document.body.classList.remove('no-details');
    const field = $('details').querySelector('[data-field="title"] input');
    field?.focus();
    if (title) document.execCommand('insertText', false, title);
  }
  if (!more.length) return;
  if (app.mode === 'markdown') {
    $('source').setSelectionRange($('source').value.length, $('source').value.length);
    return void document.execCommand('insertText', false, '\n' + more.join('\n\n'));
  }
  frame.contentWindow.focus();
  enterBlock(blocksIn(root)[0]);
  more.forEach((line, i) => {
    if (i) page.execCommand('insertParagraph');
    if (line) page.execCommand('insertText', false, line);
  });
}

/**
 * A field that nobody sees takes what is typed until the page is there. A phone also opens its keyboard only during a
 * tap, and keeps it open when the caret goes on from there. Returns what ends it, which gives the lines.
 */
function typeAhead() {
  const lines = [];
  let composing = null;
  const field = h('input', { type: 'text', className: 'ahead', 'aria-label': 'Title', autocomplete: 'off', onkeydown: (event) => {
    event.stopPropagation();
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    lines.push(field.value);
    field.value = '';
  } });
  field.addEventListener('compositionstart', () => { composing = new Promise((done) => field.addEventListener('compositionend', () => { composing = null; done(); }, { once: true })); });
  document.body.append(field);
  field.focus({ preventScroll: true });
  return {
    focus: () => field.focus({ preventScroll: true }),
    ready: async () => { while (composing) await composing; },
    end: () => { const all = [...lines, field.value]; return all.some(Boolean) || all.length > 1 ? all : []; },
    /** All that was typed, once somebody stops: nobody looks up at the first word of a message. */
    async whole() {
      for (let before = ''; ;) {
        const text = [...lines, field.value].join(' ').trim();
        if (text === before) return text;
        before = text;
        await new Promise((done) => setTimeout(done, 700));
      }
    },
    remove: () => field.remove(),
  };
}

/** The field of `typeAhead` while a page is on its way, or null. */
let starting = null;

/** Start a page and write its title. In the docs it goes into `section`, or beside the page that is open. */
async function startPage(kind = kindOfNew(), section = app.site.docs.find((doc) => doc.path === app.doc?.path)?.section ?? '') {
  // A double click: the button has the keyboard now, and what is typed next belongs in the title.
  if (starting) return starting.focus();
  // The page that is open is such a page already.
  if (app.fresh?.untouched() && app.doc.kind === kind && (kind !== 'doc' || docsIn(section).some((doc) => doc.path === app.doc.path))) {
    if (innerWidth <= 760) document.body.classList.add('no-sidebar');
    return writeTitle();
  }
  const ahead = starting = typeAhead();
  const typed = async () => { const text = await ahead.whole(); return text && ' You typed: ' + text; };
  try {
    const { path } = await api('new', { kind, title: '', untitled: true, today: today(), section: kind === 'doc' ? section : '' });
    app.gone.delete(path);
    await app.loadSite();
    await app.open(path);
    // The page before could not be saved, or somebody went elsewhere meanwhile.
    if (app.doc?.path !== path) {
      const text = await typed();
      await api('discard', { path, base: await hashOf(path) });
      if (app.dirty || text) toast('No page was made.' + (app.dirty ? ' The one that is open is not saved yet.' : '') + text);
      await app.loadSite();
      return;
    }
    app.fresh = new FreshPage(app.doc);
    await ahead.ready();
    writeTitle(ahead.end());
  } catch (error) {
    toast('No page was made. ' + error.message + await typed());
  } finally {
    starting = null;
    ahead.remove();
  }
}

const hashOf = async (path) => (await request('doc?path=' + encodeURIComponent(path))).hash;

/** The page that is open, for as long as its file follows the title. */
class FreshPage {
  /** `source` is what an empty one has. */
  constructor(doc, source = doc.source) {
    this.path = doc.path;
    this.source = source;
    /** The title that the file is called after, and the one that it could not be called after. */
    this.named = this.failed = '';
  }

  /** Whether nothing is in it. A title that was written and deleted takes its line along. */
  untouched() {
    const rest = (source) => source.replace(/^(title|description): *(""|'')? *\n/gm, '').trim();
    return this.isOpen() && !writtenTitle(app.doc) && rest(app.doc.source) === rest(this.source) && !app.pending();
  }

  isOpen() { return app.doc?.path === this.path; }
}

/** The part of `app` about the page that was started last. */
const freshPages = {
  /** The page whose file follows its title, or null. */
  fresh: null,
  /** Files that went away again, which the Back button may still lead to. */
  gone: new Set(),

  /** A draft that waits for a title since an earlier visit gets its name too, once somebody writes in it. */
  takeUp() {
    if (this.doc && this.doc.fields.draft && isNameless(this.doc) && !this.fresh?.isOpen()) this.fresh = new FreshPage(this.doc, '');
  },

  /**
   * Call the file after the title. Ends when it has its name, also where another call, such as that of a title that was
   * just left, began it. Returns whether nothing went wrong. What failed is tried again only with `again`.
   */
  nameFile(again = true) { return this.naming = this.naming.then(() => this.giveName(again)); },
  naming: Promise.resolve(true),

  /** Nobody notices, except in the address: the page stays as it is, with its caret. */
  async giveName(again, tries = 3) {
    const { fresh } = this;
    if (!fresh?.isOpen()) return true;
    const { doc } = this;
    const title = writtenTitle(doc);
    if (!title || title === fresh.named || !again && title === fresh.failed) return true;
    // Which title counts is not known yet.
    if (this.conflict || this.blocked) return false;
    try {
      if (!await this.save()) return false;
      if (this.doc !== doc || this.fresh !== fresh) return true;
      const { path } = doc;
      await this.writing(async () => {
        const done = await api('name', { path, base: doc.hash });
        const own = done.files?.find((file) => file.was === path);
        if (own) {
          fresh.path = own.path;
          Object.assign(doc, { path: own.path, hash: own.hash, url: done.url });
          detailsMoved(path, own.path);
          if (this.doc === doc && this.mode === 'visual' && this.onFrame(path)) frame.contentWindow.history.replaceState(null, '', '/_redpen/edit/page?path=' + encodeURIComponent(own.path));
        }
        return { hash: doc.hash };
      });
      fresh.named = title;
      fresh.failed = '';
      if (this.doc !== doc || doc.path === path) return true;
      // Somebody may be on the way to another page this very moment.
      if (addressed() === path) this.address();
      this.status();
      await this.loadSite();
      if (this.doc !== doc) return true;
      drawBar();
      if (!$('details').contains(document.activeElement)) drawDetails();
      this.refreshPage();
      return true;
    } catch (error) {
      // Somebody else wrote in the file. Their text has to be on the page first.
      if (error.status === 409 && tries) {
        try { await this.refresh(); return this.giveName(again, tries - 1); } catch { /* The next lines say what is wrong. */ }
      }
      fresh.failed = title;
      // With the name it has, a page is only hard to find again.
      toast('The file is not called after its title yet. ' + error.message);
      return false;
    }
  },

  onFrame: (path) => new URLSearchParams(frame.contentWindow.location.search).get('path') === path,

  /** The title was left, or saved without anybody in it. While somebody writes in it, its words are not complete. */
  titleLeft() {
    const field = titlePlace();
    const inTitle = app.mode === 'markdown' ? document.activeElement === $('source') : field && page.activeElement === field && document.activeElement === frame || document.activeElement?.closest?.('[data-field="title"]');
    if (!inTitle && (app.autosave || !app.dirty)) app.nameFile(false);
  },

  /** Another page comes. A page that nobody wrote in goes, and any other one is done with its name. */
  async leaveFresh() {
    const { fresh } = this;
    if (!fresh?.isOpen()) return null;
    if (!fresh.untouched()) { await this.nameFile(); return null; }
    return { path: fresh.path, hash: this.doc.hash };
  },

  /** Take away a page that was left empty. */
  async dropFresh(left) {
    if (!this.fresh?.isOpen()) this.fresh = null;
    if (!left) return;
    const { path, hash } = left;
    // Back doesn't lead there from now on, also while the server is at work.
    this.gone.add(path);
    this.site.docs = this.site.docs.filter((doc) => doc.path !== path);
    try {
      const { gone } = await api('discard', { path, base: hash });
      if (!gone) this.gone.delete(path);
      await this.loadSite();
    } catch {
      // It is an empty draft in the list, like any other.
      this.gone.delete(path);
      await this.loadSite().catch(() => {});
    }
  },

  /** Before others see the page, it has a title, and its file the name for good. Returns whether it can go on. */
  async readyForOthers() {
    const { doc } = this;
    if (isUntitled(doc)) {
      toast('Give it a title first.');
      writeTitle();
      return false;
    }
    this.takeUp();
    if (this.conflict && this.fresh?.isOpen()) {
      toast('Choose between the two versions first.');
      return false;
    }
    return await this.nameFile() && this.doc?.path === (this.fresh?.path ?? doc.path);
  },
};

/** The other things to start, for who wants something else than New gives. */
function newMenu() {
  // Safari gives a button no focus for a click, and the keys of the menu need it.
  $('new-kind').focus();
  const kinds = app.language ? ['post', 'page'] : ['post', 'page', 'doc'];
  openMenu([
    ...kinds.map((kind) => ({ label: KINDS[kind], hint: { post: 'In the blog, with a date', page: 'Such as About', doc: 'In the docs' }[kind], run: () => startPage(kind) })),
    ...(app.language ? [] : [
      { label: 'Docs section…', hint: 'A group of docs', run: () => newDialog('section') },
      { label: 'API docs…', hint: 'From an OpenAPI file', run: () => newDialog('api') }]),
  ], $('new-kind').getBoundingClientRect());
}

// Safari still gives a key to this window when the caret went into the page while it was on its way, and then it is
// lost. Other browsers never do that.
addEventListener('keydown', (event) => {
  if (!event.isTrusted || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey || document.activeElement !== frame || app.mode !== 'visual' || !page?.activeElement?.isContentEditable) return;
  const command = event.key.length === 1 ? 'insertText' : { Enter: event.shiftKey ? 'insertLineBreak' : 'insertParagraph', Backspace: 'delete' }[event.key];
  if (!command) return;
  event.preventDefault();
  event.stopPropagation();
  const { key, code, shiftKey } = event;
  if (page.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, code, shiftKey, bubbles: true, cancelable: true }))) page.execCommand(command, false, key.length === 1 ? key : undefined);
}, true);
