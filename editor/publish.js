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
      ended(await publishJob({ token }));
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

  function ended({ end, files, why, ...more }) {
    if (end === 'online') {
      if (here()) dialog.close();
      return toast('It is on its way. The site shows it as soon as it is built where it is published.');
    }
    if (!here()) return toast(end === 'unsure' ? plainWords(why) : end === 'kept' || end === 'failed' ? 'Not online yet. ' + plainWords(why) : 'Not online yet. Choose Publish to see why.');
    if (end === 'moved') return look(h('p', { role: 'alert' }, 'Something changed since you saw the list, so nothing went online yet. This is the new one.'));
    if (end === 'joined') return look(h('div', { role: 'alert' }, h('p', {}, 'Somebody else put changes online meanwhile. They are here now too, together with yours:'), names(files), h('p', {}, 'Yours are not online yet.')));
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
