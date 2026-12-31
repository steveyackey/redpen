// Older versions of the docs. One version is listed at a time, and what is done to a page changes no other version.

/** The version that a file is in: empty for the current docs, or null when it is no docs page. */
function versionOf(path) {
  const { versions, dirs } = app.site;
  // A folder can be inside another one. The innermost counts, as for the server.
  const folders = [...versions.map(({ name, dir }, i) => [dir, i ? name : '']), [dirs.post, null], [dirs.page, null]];
  return folders.filter(([dir]) => path.startsWith(dir + '/')).sort((a, b) => b[0].length - a[0].length)[0]?.[1] ?? null;
}

/** " (1.0)" for a file of an older version, in lists of files of all versions. */
const inVersion = (path) => versionOf(path) ? ' (' + versionOf(path) + ')' : '';

function drawVersion() {
  const { versions } = app.site;
  const button = $('docs-version');
  button.hidden = !versions.length;
  drawOlder();
  if (!versions.length) return;
  button.classList.toggle('old', !!app.docs);
  button.firstElementChild.textContent = 'Docs ' + (app.docs || versions[0].name);
  button.lastElementChild.textContent = app.docs ? 'Older' : 'Current';
}

/** Say above a page of an older version that it is one. */
function drawOlder() {
  const version = app.doc && versionOf(app.doc.path);
  const box = $('older');
  if (box.hidden === !version && box.dataset.version === (version || '')) return;
  if (box.contains(document.activeElement)) $('docs-version').focus();
  box.hidden = !version;
  box.dataset.version = version || '';
  box.replaceChildren(...(version ? [h('span', {}, 'This page is in the docs of version ' + version + '.'), h('button', { onclick: () => chooseVersion('') }, 'Go to ' + app.site.versions[0].name)] : []));
}

/** List another version, and open the same page there. What is asked for last counts, as in `open`. */
async function chooseVersion(version) {
  const turn = ++app.turn;
  app.opening = false;
  try { await listVersion(version, turn); } finally {
    // The address may name a page that was about to open.
    if (turn === app.turn) app.address();
  }
}

async function listVersion(version, turn) {
  const { doc } = app;
  await app.leave();
  if (turn !== app.turn || (doc && app.dirty && !await app.save()) || turn !== app.turn) return;
  const before = app.docs;
  app.docs = version;
  scrolledTo = null;
  try { await app.loadSite(); } catch (error) {
    if (turn === app.turn) app.docs = before;
    return toast(error.message);
  }
  if (turn !== app.turn) return;
  const name = version || app.site.versions[0]?.name;
  if (app.docs !== version) return toast('The site has no version ' + version + ' of the docs right now.');
  say('Docs ' + name);
  const from = doc && versionOf(doc.path);
  if (from === null || from === version) return;
  const dirOf = (one) => app.site.versions.find((other, i) => (i ? other.name : '') === one).dir;
  const there = dirOf(version) + doc.path.slice(dirOf(from).length);
  if (app.site.docs.some((one) => one.path === there)) return app.open(there, true);
  const title = doc.fields.title || 'This page';
  await app.close();
  if (app.doc || app.opening) return;
  app.address(true);
  toast('“' + title + '” is not in the docs of version ' + name + '.');
}

$('docs-version').onclick = () => openMenu(app.site.versions.map(({ name }, i) => ({ label: name, hint: i ? '' : 'Current', run: () => chooseVersion(i ? name : '') })), $('docs-version').getBoundingClientRect());
