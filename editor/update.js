// A newer theme for the site: the line on the start page, and what every page would look like.

/** Whether the site would look different with a newer theme, and whether the last update can be taken back. */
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
  if (offer.offer) return h('div', { id: 'offer' }, h('span', {}, 'redpen has a newer theme for this site.'), h('button', { onclick: () => updateDialog() }, 'See what changes'));
  if (offer.undo) return h('div', { id: 'offer' }, h('span', {}, 'This site has the newest theme now.'), h('button', { onclick: () => undoUpdate() }, 'Undo the update'));
  return null;
}

/** Write to the site. Fails with the words of the server. */
async function changeTheme(body, done) {
  await api('update', body);
  await app.loadSite();
  await findUpdate();
  toast(done);
}

const undoUpdate = async () => {
  try { await changeTheme({ undo: true }, 'The theme is as it was before.'); } catch (error) { toast(plainWords(error.message)); await findUpdate(); }
  $('welcome').querySelector('button')?.focus();
};

const TRIAL = '/_redpen/edit/trial/';

/** The address of a page as one of a build, for the browser. */
const trialAddress = (side, url) => TRIAL + side + url.split('/').map(encodeURIComponent).join('/');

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
  const refuse = (message, why) => {
    dialog.className = 'wide';
    show(h('p', { role: 'alert' }, message), h('ul', {}, why.slice(0, 20).map((one) => h('li', {}, plainWords(one)))), h('p', { className: 'muted' }, 'Nothing was changed.'));
    close.focus();
  };
  if (found.error) return refuse('This site can’t be updated here:', [found.error]);
  if (found.new_problems.length) return refuse('The newer theme would break something, so it can’t be used yet:', found.new_problems);

  const { new_look: look, new_words: words, added, lost } = found.pages;
  const known = app.site.docs.filter((doc) => !doc.draft);
  let pages = [...look, ...words, ...added];
  // A new style sheet can change every page without a change in its text.
  if (!pages.length || found.new_style) pages = [...new Set(['/', ...pages, ...known.map((doc) => doc.url)])];
  const titled = new Map(known.map((doc) => [doc.url, doc.title]));
  // Many updates change little that can be seen, so say in words what is new.
  const news = [...new Set(found.files.filter((one) => one.status === 'update' || one.status === 'new').flatMap((one) => one.changes))];
  // Without scripts, forms, and pages that move on by themselves.
  const view = h('iframe', { title: 'The page after the update', sandbox: 'allow-same-origin' });
  dialog.addEventListener('close', () => view.remove(), { once: true });
  // Another website doesn't tell its address.
  const away = () => { try { return !view.contentWindow.location.pathname.startsWith(TRIAL); } catch { return true; } };
  const list = h('select', { 'aria-label': 'Page', onchange: () => { top = 0; draw(); } }, pages.map((url) => h('option', { value: url }, url === '/' ? 'Home page' : url === '/404.html' ? 'Page not found' : titled.get(url) ?? url)));
  if (pages.includes('/')) list.value = '/';
  let side = 'after';
  let top = 0;
  let back = false;
  const draw = () => {
    // A new page has no earlier look.
    now.disabled = added.includes(list.value);
    if (now.disabled) side = 'after';
    now.setAttribute('aria-pressed', String(side === 'now'));
    after.setAttribute('aria-pressed', String(side === 'after'));
    view.title = side === 'now' ? 'The page now' : 'The page after the update';
    back = false;
    view.src = trialAddress(side, list.value);
  };
  const turn = (to) => { top = away() ? 0 : view.contentWindow.scrollY; side = to; draw(); };
  const now = h('button', { onclick: () => turn('now') }, 'Now');
  const after = h('button', { onclick: () => turn('after') }, 'After');
  view.onload = () => {
    // Whoever was faster than this is brought back. Once, because the page may be gone, as when redpen has ended.
    if (away()) {
      if (!back) view.src = trialAddress(side, list.value);
      back = true;
      return;
    }
    view.contentWindow.scrollTo(0, top);
    // A link would leave the two builds. This frame may not open windows, so one for a new window does nothing.
    // Safari calls no listeners in a frame without scripts.
    view.contentDocument.head.append(h('base', { target: '_blank' }));
  };
  const update = h('button', { className: 'primary', onclick: async () => {
    update.disabled = true;
    try { await changeTheme({}, 'The site has the newer theme.'); if (view.isConnected) dialog.close(); } catch (error) {
      // Somebody may have closed the window meanwhile.
      if (!view.isConnected) return toast(plainWords(error.message));
      refuse('This site can’t be updated:', [error.message.replace(/; nothing was changed\.$/, '.')]);
    }
  } }, 'Update site');
  dialog.className = 'full';
  show(
    h('div', { className: 'row' }, h('div', { className: 'segments', role: 'group', 'aria-label': 'Version' }, now, after), list, h('span', { className: 'spacer' }), update),
    lost.length ? h('p', { className: 'wrong' }, 'These addresses would be gone: ' + lost.slice(0, 10).join(', ') + (lost.length > 10 ? ' and ' + (lost.length - 10) + ' more' : '')) : null,
    found.moves_on ? h('p', {}, 'If this site is also built somewhere else, such as by a service that publishes it, update redpen there too. An older redpen may refuse the site after this.') : null,
    h('p', { className: 'muted' }, 'Your pages, pictures and settings stay as they are, and so do theme files that somebody edited.' + (found.hooks_not_run ? ' The commands of this site did not run for this, so what they make can look different here.' : '')),
    news.length ? h('details', {}, h('summary', {}, 'What is new'), h('ul', {}, news.map((one) => h('li', {}, plainWords(one))))) : null,
    view);
  draw();
  after.focus();
}
