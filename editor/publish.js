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

/** How long a host may need to build the site before somebody should look there. */
const PATIENCE = 15 * 60 * 1000;
/** The text of a page on the site as redpen writes it for programs: empty when it is not there. Fails when the site does not let the editor read it. */
const onSite = async (address) => {
  const response = await fetch(address + 'index.md?' + Date.now(), { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(5000) });
  return response.ok ? (await response.text()).trim() : '';
};

/** A page whose text shows that the site is built again, or null when none can. */
async function whatToWatch(paths) {
  const { live, at, docs } = app.site;
  if (!live) return null;
  const pages = [...new Set(paths)].map((path) => docs.find((doc) => doc.path === path)).filter((doc) => doc?.url?.endsWith('/') && !draftAt(doc.path)).slice(0, 3);
  const texts = await Promise.all(pages.map((doc) => onSite(at + addressOf(doc))));
  for (const [i, text] of texts.entries()) {
    const address = live + addressOf(pages[i]);
    // A host may leave the permission to read away from a page that is not there yet, so the home page is asked too.
    const before = text && await onSite(address).catch(() => onSite(live + '/').then(() => ''));
    // A new tag or date is not in that text, so it would show nothing.
    if (text && before !== text) return { title: pages[i].title, address, text, before };
  }
  return null;
}

/** The page that the editor looks for on the site. A later Publish takes its place. */
let watched = null;
async function untilLive(seen) {
  const alone = !watched, from = Date.now();
  watched = seen;
  const say = (...message) => {
    watched = null;
    const note = toast(message, null, true);
    note.append(h('button', { onclick: () => note.remove() }, 'Close'));
  };
  const link = (words, href) => h('a', { href, target: '_blank', rel: 'noopener' }, words);
  for (;;) {
    await new Promise((done) => setTimeout(done, Date.now() - from < 60000 ? 5000 : 15000));
    if (watched !== seen) return;
    const now = await onSite(seen.address).catch(() => '');
    if (watched !== seen) return;
    // Another version of redpen, or a hook, may write the text in another way there.
    if (now && (now === seen.text || alone && now !== seen.before)) return say('“' + seen.title + '” is live. ', link('See it', seen.address));
    if (Date.now() - from > PATIENCE) return say('“' + seen.title + '” is still not on the site. Look at what the last build says where the site is published.');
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
      const seen = whatToWatch([app.doc?.path, ...list.files.filter((one) => one.state !== 'gone').map((one) => one.path)]).catch(() => null);
      ended(await publishJob({ token }), await seen);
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
      if (seen) untilLive(seen);
      return toast(seen ? 'It is on its way. The editor tells you when “' + seen.title + '” is on the site.' : 'It is on its way. The site shows it as soon as it is built where it is published.');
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
