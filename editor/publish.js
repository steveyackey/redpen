// Putting the site online through Git, where somebody allowed it in the terminal: what would go, and how it ended.

/** What the server says about publishing. */
let online = { on: false, message: '' };

/** Ask once, at the start. */
async function findPublishing() {
  try { online = await request('publish'); } catch { return; }
  drawBar();
  if (online.message && !app.doc && !$('welcome').hidden) welcome();
}

/** Let the server work, and wait for its end. Lists and pushes take as long as Git takes. */
async function publishJob(body) {
  let now = await api('publish', body);
  while (now.running) {
    await new Promise((done) => setTimeout(done, 300));
    // The next question may get through.
    now = await request('publish').catch((error) => { if (error.status) throw error; return error.message.includes('not running') ? { result: { end: 'failed', why: error.message } } : now; });
  }
  namedPages = now.result?.pages ?? {};
  return now.result;
}

const STATES = { new: 'New', changed: 'Changed', gone: 'Removed' };
/** The pages that the last answer named, of all versions of the docs. */
let namedPages = {};
const draftAt = (path) => namedPages[path]?.draft;
const waitAt = (path) => waits(namedPages[path]) ? 'Goes online ' + inShort(new Date(namedPages[path].publish_at)) : '';
const nameOf = (path) => (namedPages[path] ?? app.site.docs.find((doc) => doc.path === path))?.title || path;

/** How long a host may need to build the site before somebody should look there, and how long the editor asks a site that doesn't answer. */
const PATIENCE = 15 * 60000, NO_ANSWER = 60 * 60000;
/** The text of a page on the site as redpen writes it for programs: empty when it is not there. Fails when that can't be known. */
const onSite = async (address) => {
  const response = await fetch(address + 'index.md?' + Date.now(), { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(5000) });
  if (!response.ok && response.status !== 404) throw new Error('The site answers ' + response.status + '.');
  return response.ok ? (await response.text()).trim() : '';
};

/** One of the `files` that go online whose text shows that the site is built again, or null when none can. `first` were not there before. */
async function whatToWatch(files, first) {
  const { live, at, docs } = app.site;
  if (!live) return null;
  const pages = files.map((path) => docs.find((doc) => doc.path === path)).filter((doc) => doc?.url?.endsWith('/') && (!doc.draft || doc.path === first[0])).slice(0, 3);
  const texts = await Promise.all(pages.map((doc) => onSite(at + addressOf(doc))));
  for (const [i, text] of texts.entries()) {
    if (!text) continue;
    const address = live + addressOf(pages[i]);
    // A host may not let others read its answer for a page that isn't there, so here the home page tells whether it can be known.
    const before = first.includes(pages[i].path) ? await onSite(live + '/').then(() => '') : await onSite(address);
    // A new tag or date is not in that text, so it would show nothing.
    if (before !== text) return { title: '“' + pages[i].title + '”', address, text, before };
  }
  return null;
}

/** The address of a page on the site, for who edits it. The editor in a browser adds the way back to it. */
let forMe = (address) => address;

/** What the editor looks for on the site. Each Publish takes the place of the one before. */
let watched = null;
async function untilLive(seen) {
  const from = Date.now();
  watched = seen;
  const say = (message, words, href = seen.address) => {
    watched = null;
    const note = toast([message + ' ', h('a', { href, target: '_blank', rel: 'noopener' }, words)], null, true);
    note.append(h('button', { onclick: () => note.remove() }, 'Close'));
  };
  for (;;) {
    await new Promise((done) => setTimeout(done, Date.now() - from < 60000 ? 5000 : 15000));
    if (watched !== seen) return;
    let now = await onSite(seen.address).catch(() => null);
    const time = Date.now() - from;
    // As at the start: a host may not let others read that a new page isn't there, while the home page answers.
    if (now === null && !seen.before && time >= PATIENCE) now = await onSite(app.site.live + '/').then(() => '', () => null);
    if (watched !== seen) return;
    if (now === seen.text) return say(seen.title + ' is live.', 'See it', forMe(seen.address));
    // No answer says nothing about the page: this computer may have no connection.
    if (now === null ? time < NO_ANSWER : time < PATIENCE) continue;
    return say(now === null ? 'The editor can’t reach your site, so it doesn’t know whether ' + seen.title + ' is there.'
      : !now ? seen.title + ' is still not on the site. Look at what the last build says where the site is published.'
      : now === seen.before ? 'The site still shows ' + seen.title + ' with the same text as before. If you changed it, look at what the last build says where the site is published.'
      : seen.title + ' is on the site with another text than here.', 'Look at the site');
  }
}

/** The window that puts the site online. With a draft open, that one is published too. */
async function publishDialog() {
  const dialog = $('dialog');
  const close = h('button', { className: 'icon', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'));
  const show = (...parts) => dialog.replaceChildren(h('div', { className: 'labels', 'data-publish': '' }, h('header', {}, h('h2', { id: 'dialog-title' }, 'Put the site online'), close), ...parts));
  /** Whether this window is still there. */
  const here = () => dialog.open && !!close.isConnected;
  const wait = (text) => { show(h('p', { className: 'muted', role: 'status' }, text)); close.focus(); };
  const names = (paths) => h('ul', {}, paths.map((path) => h('li', {}, nameOf(path))));
  const again = (label) => h('div', { className: 'actions' }, h('button', { className: 'primary', onclick: () => look() }, label));
  const draft = app.doc && stateOf(app.doc.fields) === 'Draft' ? app.doc.path : null;
  /** The draft that is published too, unless Git ignores it. */
  let page = draft;
  const saved = async () => {
    if (await app.save()) return true;
    if (here()) show(h('p', { role: 'alert' }, 'The page is not saved, so nothing went online. Look at what the editor says about it first.'));
    return false;
  };
  const stopped = (error) => { if (here()) show(h('p', { role: 'alert' }, plainWords(error.message)), again('Try again')); else toast(plainWords(error.message)); };

  async function look(before) {
    if (!here()) return;
    wait('Looking at what changed…');
    try {
      if (!await saved()) return;
      const list = await publishJob({});
      if (here()) if (list.end === 'listed') showList(list, before); else ended(list);
    } catch (error) { stopped(error); }
  }

  function showList(list, before) {
    page = list.ignored.includes(draft) ? null : draft;
    const files = list.files.filter((one) => one.path !== page);
    const row = ({ path, state }) => h('li', {}, h('span', { className: 'what' }, nameOf(path), nameOf(path) === path ? null : h('small', {}, path)), h('small', {}, waitAt(path) || (draftAt(path) ? 'Stays a draft' : STATES[state])));
    const ignored = list.ignored.length ? h('div', {}, h('p', {}, 'Git was told to ignore these pages, so they stay on this computer:'), names(list.ignored)) : null;
    if (!files.length && !page && !list.others.length) return show(before, h('p', {}, 'Everything is online.'), ignored);
    const needs = page && app.doc?.path === page ? fieldProblems().filter(({ missing, wrong }) => missing || wrong.length).map(({ name }) => words(name)) : [];
    const go = h('button', { className: 'primary', onclick: () => putOnline(list) }, 'Put online');
    show(before,
      h('ul', { className: 'rows' }, page ? h('li', {}, h('span', { className: 'what' }, nameOf(page), h('small', {}, page)), h('small', {}, 'New on the site')) : null, files.map(row)),
      list.others.length ? h('div', {}, h('p', {}, 'Somebody already committed these other files, so they go along:'), names(list.others)) : null,
      needs.length ? h('p', {}, '“' + nameOf(page) + '” still needs: ' + needs.join(', ') + '.') : null,
      ignored,
      files.some((one) => draftAt(one.path)) ? h('p', { className: 'muted' }, 'A draft or a scheduled page is not on the site yet. Its text goes to Git with the rest, and whoever can see your repository can read it there.') : null,
      app.broken?.length ? h('p', { className: 'muted' }, 'The site has ' + app.broken.length + (app.broken.length === 1 ? ' broken link.' : ' broken links.')) : null,
      h('div', { className: 'actions' }, go));
    go.focus();
  }

  async function putOnline(list) {
    wait('Going online. You can go on writing.');
    try {
      let { token } = list;
      if (page && app.doc?.path === page && stateOf(app.doc.fields) === 'Draft') {
        app.setDraft(false, true);
        drawDetails();
        if (!await saved()) return;
        const next = await publishJob({});
        // Only the page itself may have come to what somebody saw.
        const key = (one) => one.path === page ? '' : one.state + ' ' + one.id + ' ' + one.path;
        const same = (a, b) => JSON.stringify([a.head, a.files.map(key).filter(Boolean)]) === JSON.stringify([b.head, b.files.map(key).filter(Boolean)]);
        if (next.end !== 'listed') return ended(next);
        if (!same(list, next)) return ended({ end: 'moved' });
        ({ token } = next);
      }
      // What goes online is the text of now. Somebody may write on meanwhile.
      const files = list.files.filter((one) => one.state !== 'gone' && one.path !== page), open = app.doc?.path;
      files.sort((a, b) => (b.path === open) - (a.path === open));
      const seen = whatToWatch([...page ? [page] : [], ...files.map((one) => one.path)], [page, ...files.filter((one) => one.state === 'new').map((one) => one.path)]).catch(() => null);
      ended(await publishJob({ token }), seen);
    } catch (error) { stopped(error); }
  }

  /** Both texts of each file, without the lines that are the same at the start and the end, and the choice. */
  function choose({ sides, head, chosen }) {
    const picked = { ...chosen };
    const go = h('button', { className: 'primary', disabled: true, onclick: async () => {
      wait('Bringing both together…');
      try { ended(await publishJob({ bring: head, sides: picked })); } catch (error) { stopped(error); }
    } }, 'Go on');
    const differing = (one, other) => {
      const [a, b] = [one, other].map((text) => text.split('\n'));
      let from = 0;
      let end = 0;
      while (from < a.length && a[from] === b[from]) from++;
      while (end < a.length - from && end < b.length - from && a.at(-1 - end) === b.at(-1 - end)) end++;
      return a.slice(from, a.length - end).join('\n').trim() || '(nothing)';
    };
    const shown = (text, other, gone) => h('pre', { className: 'output', tabIndex: 0 }, gone ? '(removed)' : text === null ? '(not a text)' : other === null ? text : differing(text, other));
    show(h('div', { role: 'alert' }, h('p', {}, 'Somebody else changed the same text as you, so nothing went online. Which one stays? All other changes of both stay anyway.')),
      Object.entries(sides).map(([path, { mine, theirs, gone }], i) => h('section', {}, h('h3', {}, nameOf(path)),
        [['mine', 'Keep yours', mine, theirs], ['theirs', 'Keep theirs', theirs, mine]].map(([side, label, text, other]) => h('div', { className: 'side' },
          h('label', {}, h('input', { type: 'radio', name: 'side' + i, onchange: () => { picked[path] = side; go.disabled = !Object.keys(sides).every((one) => picked[one]); } }), ' ' + label), shown(text, other, gone === side))))),
      h('div', { className: 'actions' }, go));
  }

  function ended({ end, files, why, ...more }, seen) {
    if (end === 'online') {
      if (here()) dialog.close();
      const mine = watched = {}, note = toast('It is on its way. The site shows it as soon as it is built where it is published.');
      // A site that answers slowly holds nothing up.
      seen?.then((it) => {
        if (!it || watched !== mine) return;
        note.firstChild.textContent = 'It is on its way. The editor tells you when ' + it.title + ' is on the site.';
        untilLive(it);
      });
      return;
    }
    if (!here()) return toast(end === 'unsure' ? plainWords(why) : end === 'kept' || end === 'failed' ? 'Not online yet. ' + plainWords(why) : 'Choose Publish to see how it ended.');
    if (end === 'moved') return look(h('p', { role: 'alert' }, 'Something changed since you saw the list. This is the new one.'));
    if (end === 'joined') return look(h('div', { role: 'alert' }, h('p', {}, 'Somebody else put changes online meanwhile. They are here now too, together with yours:'), names(files), h('p', {}, 'This is what is not online yet.')));
    // Only the editor in a browser can ask. Here, Git has both texts.
    if (end === 'clash' && more.sides) return choose(more);
    if (end === 'unsure') return show(h('p', { role: 'alert' }, plainWords(why)), again('Try again'));
    if (end === 'clash') return show(h('div', { role: 'alert' }, h('p', {}, 'Somebody else changed the same text as you, so nothing went online. Your text is as it was. It is about:'), names(files)), h('p', {}, 'Someone has to say which text stays. Ask Claude to “bring in the changes from Git”, or run ', h('code', {}, 'git pull'), ' in a terminal.'), again('Try again'));
    show(h('p', { role: 'alert' }, end === 'kept' ? 'Saved, but not online yet. Git says:' : 'Nothing went online:'), h('pre', { className: 'output', tabIndex: 0 }, plainWords(why) || 'Nothing.'), again('Try again'));
  }

  dialog.className = 'wide';
  show();
  if (!dialog.open) dialog.showModal();
  await look();
}
