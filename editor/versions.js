// Older versions of the docs. One version is listed at a time, and what is done to a page changes no other version.

/** The version that a file is in: empty for the current docs, or null when it is no docs page. */
function versionOf(path) {
  const at = app.site.versions.findIndex(({ dir }) => path.startsWith(dir + '/'));
  return at < 0 ? null : at ? app.site.versions[at].name : '';
}

/** " (1.0)" for a file of an older version, in lists of files of all versions. */
const inVersion = (path) => versionOf(path) ? ' (' + versionOf(path) + ')' : '';

function drawVersion() {
  const { versions } = app.site;
  const button = $('docs-version');
  button.hidden = !versions.length;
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
  box.hidden = !version;
  box.dataset.version = version || '';
  box.replaceChildren(...(version ? [h('span', {}, 'This page is in the docs of version ' + version + '.'), h('button', { onclick: () => chooseVersion('') }, 'Go to ' + app.site.versions[0].name)] : []));
}

/** List another version, and open the same page there. */
async function chooseVersion(version) {
  if (version === app.docs) return;
  const { doc } = app;
  await app.leave();
  if (app.doc !== doc || (doc && app.dirty && !await app.save())) return;
  const dirOf = (name) => app.site.versions.find((one, i) => (i ? one.name : '') === name)?.dir;
  const from = doc?.kind === 'doc' ? dirOf(app.docs) : null;
  const title = from && titleOf(doc.path);
  const before = app.docs;
  app.docs = version;
  scrolledTo = null;
  try { await app.loadSite(); } catch (error) { app.docs = before; return toast(error.message); }
  if (app.docs !== version) return toast('This site has no version ' + version + ' of the docs any more.');
  say('Docs ' + (version || app.site.versions[0].name));
  if (!from || app.doc !== doc) return;
  const there = dirOf(version) + doc.path.slice(from.length);
  if (app.site.docs.some((one) => one.path === there)) return app.open(there, true);
  await app.close();
  if (app.doc) return;
  app.address(true);
  toast('“' + title + '” is not in the docs of version ' + (version || app.site.versions[0].name) + '.');
}

$('docs-version').onclick = () => openMenu(app.site.versions.map(({ name }, i) => ({ label: name, hint: i ? '' : 'Current', run: () => chooseVersion(i ? name : '') })), $('docs-version').getBoundingClientRect());
