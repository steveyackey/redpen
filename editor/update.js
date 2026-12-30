// A newer theme for the site: the line on the start page, and what every page would look like.

/** What the server offers: `files` with a newer version, and whether the last update can be taken back. */
let offer = {};
let asked = false;

async function findUpdate() {
  asked = true;
  // Only a hint. Without an answer there is no line.
  try { offer = await request('update'); } catch { offer = {}; }
  if (!app.doc && !$('welcome').hidden) welcome();
}

/** The line on the start page, or nothing. */
function updateLine() {
  if (!asked) findUpdate();
  if (offer.files) return h('div', { id: 'offer' }, h('span', {}, 'redpen has a newer theme for this site.'), h('button', { onclick: () => updateDialog() }, 'See what changes'));
  if (offer.undo) return h('div', { id: 'offer' }, h('span', {}, 'This site has the newest theme now.'), h('button', { onclick: () => undoUpdate() }, 'Undo the update'));
  return null;
}

/** Write to the site, and show what the server says when that did not work. */
async function changeTheme(body, done) {
  try { await api('update', body); } catch (error) { toast(plainWords(error.message)); return false; }
  await app.loadSite();
  await findUpdate();
  toast(done);
  return true;
}

const undoUpdate = async () => { if (await changeTheme({ undo: true }, 'The theme is as it was before.')) $('welcome').querySelector('button')?.focus(); };

/** Every page as it is and as it would be, one at a time and in full width. */
async function updateDialog() {
  const dialog = $('dialog');
  const close = h('button', { className: 'icon', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'));
  const show = (...parts) => dialog.replaceChildren(h('div', { className: 'labels' }, h('header', {}, h('h2', { id: 'dialog-title' }, 'A newer theme'), close), ...parts));
  dialog.className = 'wide';
  const wait = h('p', { className: 'muted', role: 'status' }, 'Building the site as it is, and as it would be…');
  show(wait);
  dialog.showModal();
  let found;
  try { found = await api('trial', {}); } catch (error) { found = { error: error.message }; }
  // It may be closed by now, or show something else.
  if (!dialog.open || !wait.isConnected) return;
  const why = found.error ? [found.error] : found.new_problems;
  if (why.length) return show(h('p', {}, found.error ? 'This site can’t be updated here:' : 'The newer theme would break something, so it can’t be used yet:'), h('ul', {}, why.slice(0, 20).map((one) => h('li', {}, plainWords(one)))), h('p', { className: 'muted' }, 'Nothing was changed.'));

  const { new_look: look, new_words: words, added, lost } = found.pages;
  const known = app.site.docs.filter((doc) => !doc.draft);
  let pages = [...look, ...words, ...added];
  // A new style sheet can change every page without a change in its text.
  if (!pages.length || found.files.some((one) => one.path.endsWith('.css'))) pages = [...new Set(['/', ...pages, ...known.map((doc) => doc.url)])];
  const titled = new Map(known.map((doc) => [doc.url, doc.title]));
  // Many updates change little that can be seen, so say in words what is new.
  const news = [...new Set(found.files.filter((one) => one.status === 'update' || one.status === 'new').flatMap((one) => one.changes))];
  const view = h('iframe', { title: 'The page after the update' });
  const list = h('select', { 'aria-label': 'Page', onchange: () => { top = 0; draw(); } }, pages.map((url) => h('option', { value: url }, url === '/' ? 'Home page' : url === '/404.html' ? 'Page not found' : titled.get(url) ?? url)));
  if (pages.includes('/')) list.value = '/';
  let side = 'after';
  let top = 0;
  const draw = () => {
    // A new page has no earlier look.
    now.disabled = added.includes(list.value);
    if (now.disabled) side = 'after';
    now.setAttribute('aria-pressed', String(side === 'now'));
    after.setAttribute('aria-pressed', String(side === 'after'));
    view.title = side === 'now' ? 'The page now' : 'The page after the update';
    view.src = '/_redpen/edit/trial/' + side + list.value;
  };
  const turn = (to) => { top = view.contentWindow.scrollY; side = to; draw(); };
  const now = h('button', { onclick: () => turn('now') }, 'Now');
  const after = h('button', { onclick: () => turn('after') }, 'After');
  view.onload = () => {
    view.contentWindow.scrollTo(0, top);
    // A link would leave the two builds.
    view.contentDocument.addEventListener('click', (event) => { if (event.target.closest('a')) event.preventDefault(); }, true);
  };
  const update = h('button', { className: 'primary', onclick: async () => {
    update.disabled = true;
    if (await changeTheme({}, 'The site has the newer theme.')) dialog.close(); else update.disabled = false;
  } }, 'Update site');
  dialog.className = 'full';
  show(
    h('div', { className: 'row' }, h('div', { className: 'segments', role: 'group', 'aria-label': 'Version' }, now, after), list, h('span', { className: 'spacer' }), update),
    lost.length ? h('p', { className: 'wrong' }, 'These addresses would be gone: ' + lost.slice(0, 10).join(', ') + (lost.length > 10 ? ' and ' + (lost.length - 10) + ' more' : '')) : null,
    h('p', { className: 'muted' }, 'Your pages, pictures and settings stay as they are, and so do theme files that somebody edited.' + (found.hooks_not_run ? ' The commands of this site did not run for this, so what they make can look different here.' : '')),
    news.length ? h('details', {}, h('summary', {}, 'What is new'), h('ul', {}, news.map((one) => h('li', {}, plainWords(one))))) : null,
    view);
  draw();
  after.focus();
}
