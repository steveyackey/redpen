// Starting a page: New opens an empty draft at once, with the caret in its title. The file gets its name from the title
// when that is written, and goes away again when nothing was.

/** A page that has no title yet, and a file name that says so. */
const isUntitled = (doc) => !!doc && !String(doc.fields.title ?? '').trim() && /(^|\/)untitled(-\d+)?\.md$/.test(doc.path);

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
    ready: async () => { while (composing) await composing; },
    end: () => { const all = [...lines, field.value]; return all.some(Boolean) || all.length > 1 ? all : []; },
    remove: () => field.remove(),
  };
}

let starting = false;

/** Start a page and write its title. In the docs it goes into `section`, or beside the page that is open. */
async function startPage(kind = kindOfNew(), section = app.site.docs.find((doc) => doc.path === app.doc?.path)?.section ?? '') {
  if (starting) return;
  // The page that is open is such a page already.
  if (app.fresh?.untouched() && app.doc.kind === kind && (kind !== 'doc' || docsIn(section).some((doc) => doc.path === app.doc.path))) {
    if (innerWidth <= 760) document.body.classList.add('no-sidebar');
    return writeTitle();
  }
  starting = true;
  const ahead = typeAhead();
  try {
    const { path } = await api('new', { kind, title: '', untitled: true, today: today(), section: kind === 'doc' ? section : '' });
    await app.loadSite();
    await app.open(path);
    // The page before could not be saved, or somebody went elsewhere meanwhile.
    if (app.doc?.path !== path) {
      await api('discard', { path, base: await hashOf(path) });
      await app.loadSite();
      return;
    }
    app.fresh = new FreshPage(app.doc);
    await ahead.ready();
    writeTitle(ahead.end());
  } catch (error) {
    const typed = ahead.end().join(' ');
    toast('No page was made. ' + error.message + (typed ? ' You typed: ' + typed : ''));
  } finally {
    starting = false;
    ahead.remove();
  }
}

const hashOf = async (path) => (await request('doc?path=' + encodeURIComponent(path))).hash;

/** The page that was started last, for as long as its file follows the title. */
class FreshPage {
  constructor(doc) {
    this.path = doc.path;
    this.source = doc.source;
    /** The title that the file is called after. */
    this.named = '';
  }

  /** Whether nothing was written in it. */
  untouched() { return this.isOpen() && app.doc.source === this.source && !app.pending(); }

  isOpen() { return app.doc?.path === this.path; }
}

/** The part of `app` about the page that was started last. */
const freshPages = {
  /** The page that was started here, or null. */
  fresh: null,
  /** Files that went away again, which the Back button may still lead to. */
  gone: new Set(),

  /** Ends when the file has its name, also where another call, such as that of a title that was just left, began it. */
  nameFile() { return this.naming = this.naming.then(() => this.giveName()); },
  naming: Promise.resolve(),

  /** Call the file after the title. Nobody notices, except in the address: the page stays as it is, with its caret. */
  async giveName() {
    const { fresh } = this;
    if (!fresh?.isOpen() || this.conflict || this.blocked) return;
    const { doc } = this;
    const title = String(doc.fields.title ?? '').trim();
    if (!title || title === fresh.named) return;
    try {
      if (!await this.save() || this.doc !== doc || this.fresh !== fresh) return;
      fresh.named = title;
      const { path } = doc;
      await this.writing(async () => {
        const done = await api('name', { path });
        const own = done.files?.find((file) => file.was === path);
        if (own) {
          fresh.path = own.path;
          Object.assign(doc, { path: own.path, hash: own.hash, url: done.url });
          if (this.doc === doc && this.mode === 'visual' && this.onFrame(path)) frame.contentWindow.history.replaceState(null, '', '/_redpen/edit/page?path=' + encodeURIComponent(own.path));
        }
        return { hash: doc.hash };
      });
      if (this.doc !== doc || doc.path === path) return;
      this.address();
      this.status();
      await this.loadSite();
      if (this.doc !== doc) return;
      drawBar();
      if (!$('details').contains(document.activeElement)) drawDetails();
      this.refreshPage();
    } catch (error) {
      toast('The file keeps its old name. ' + error.message);
    }
  },

  onFrame: (path) => new URLSearchParams(frame.contentWindow.location.search).get('path') === path,

  /** The title was left, or saved without anybody in it. While somebody writes in it, its words are not complete. */
  titleLeft() {
    const field = titlePlace();
    const inTitle = app.mode === 'markdown' ? document.activeElement === $('source') : field && page.activeElement === field && document.activeElement === frame || document.activeElement?.closest?.('[data-field="title"]');
    if (!inTitle && (app.autosave || !app.dirty)) app.nameFile();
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
    try {
      const { gone } = await api('discard', { path, base: hash });
      if (!gone) return;
      this.gone.add(path);
      await this.loadSite();
    } catch { /* It is an empty draft in the list, like any other. */ }
  },

  /** Before others see the page, it has a title, and its file the name for good. Returns whether the same page can go on. */
  async readyForOthers() {
    const { doc } = this;
    if (isUntitled(doc)) {
      toast('Give it a title first.');
      writeTitle();
      return false;
    }
    await this.nameFile();
    return this.doc?.path === doc.path;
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
