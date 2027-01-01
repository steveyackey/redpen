// What part of the site is listed: a version of the docs, and a language. One of each is listed at a time, and what is
// done to a page there changes no other version.

/** Where a file belongs: `{ dir, kind, version, language }`, or nothing. Current docs and the main language are empty. */
const whereIs = (path) => app.site.places.filter(({ dir }) => path.startsWith(dir + '/'))
  // A folder can be inside another one. The innermost counts, as for the server.
  .sort((a, b) => b.dir.length - a.dir.length)[0] ?? null;

/** The version that a file is in: empty for the current docs, or null when it is no docs page. */
function versionOf(path) {
  const place = whereIs(path);
  return place?.kind === 'doc' ? place.version : null;
}

/** The name of a file's folder for another version or language, with the file in it. Nothing where the site has no such place. */
function inPlace(path, wanted) {
  const from = whereIs(path);
  const to = from && app.site.places.find((one) => one.kind === from.kind && one.version === (wanted.version ?? from.version) && one.language === (wanted.language ?? from.language));
  return to ? to.dir + path.slice(from.dir.length) : null;
}

/** " (1.0, Deutsch)" for a file outside of the current docs and the main language, in lists of files of the whole site. */
function inVersion(path) {
  const place = whereIs(path);
  const names = [place?.version, place?.language && languageName(place.language)].filter(Boolean);
  return names.length ? ' (' + names.join(', ') + ')' : '';
}

function drawVersion() {
  const { versions } = app.site;
  const button = $('docs-version');
  button.hidden = !versions.length;
  drawLanguage();
  drawAbove();
  if (!versions.length) return;
  button.classList.toggle('old', !!app.docs);
  button.firstElementChild.textContent = 'Docs ' + (app.docs || versions[0].name);
  button.lastElementChild.textContent = app.docs ? 'Older' : 'Current';
}

/** The line above a page of an older version, and above a translation whose original changed since. */
function drawAbove() {
  const { doc } = app;
  const version = doc && versionOf(doc.path);
  const outdated = !version && isOutdated(doc);
  const text = version ? 'This page is in the docs of version ' + version + '.' : outdated ? 'The ' + doc.original.language + ' page changed since this was translated.' : '';
  const box = $('above');
  drawOriginal();
  const line = app.endpoint && endpointLine();
  if (line) {
    if (box.hidden || box.firstElementChild?.textContent !== line[0].textContent) box.replaceChildren(...line);
    box.hidden = false;
    return;
  }
  if ((box.firstElementChild?.textContent ?? '') === text && box.hidden === !text) return;
  if (box.contains(document.activeElement)) (version === '' && !$('docs-version').hidden ? $('docs-version') : $('status')).focus();
  box.hidden = !text;
  box.replaceChildren(...(text ? [h('span', {}, text), version ? h('button', { onclick: () => chooseVersion('') }, 'Go to ' + app.site.versions[0].name) : h('button', { onclick: upToDate, title: 'You have brought the translation up to date' }, 'Up to date')] : []));
}

const chooseVersion = (version) => choosePlace({ version });
const chooseLanguage = (language) => choosePlace({ language });

/** List another version or language, and open the same page there. What is asked for last counts, as in `open`. */
async function choosePlace(wanted) {
  const turn = ++app.turn;
  app.opening = false;
  try { await listPlace(wanted, turn); } finally {
    // The address may name a page that was about to open.
    if (turn === app.turn) app.address();
  }
}

async function listPlace(wanted, turn) {
  const { doc } = app;
  await app.leave();
  if (turn !== app.turn || (doc && app.dirty && !await app.save()) || turn !== app.turn) return;
  const before = { docs: app.docs, language: app.language };
  const { version = app.docs, language = app.language } = wanted;
  Object.assign(app, { docs: version, language });
  scrolledTo = null;
  try { await app.loadSite(); } catch (error) {
    if (turn === app.turn) Object.assign(app, before);
    return toast(error.message);
  }
  if (turn !== app.turn) return;
  const name = version || app.site.versions[0]?.name;
  if (app.docs !== version) return toast('The site has no version ' + version + ' of the docs right now.');
  if (app.language !== language) return toast('The site does not have this language right now.');
  say(wanted.language === undefined ? 'Docs ' + name : languageName(language));
  const from = doc && whereIs(doc.path);
  if (!from || (wanted.language === undefined ? from.kind !== 'doc' || from.version === version : from.language === language)) return;
  const there = inPlace(doc.path, wanted);
  const listed = app.site.docs.find((one) => one.path === there);
  if (listed && listed.state !== 'missing') return app.open(there, true);
  const title = doc.fields.title || 'This page';
  await app.close();
  if (app.doc || app.opening) return;
  app.address(true);
  if (wanted.language === undefined) toast('“' + title + '” is not in the docs of version ' + name + '.');
  // Only an original can be translated.
  else toast('“' + title + '” is not in ' + languageName(language) + ' yet.', !from.language && there ? { label: 'Translate it', run: () => translate(there, title) } : undefined);
}

$('docs-version').onclick = () => openMenu(app.site.versions.map(({ name }, i) => ({ label: name, hint: i ? '' : 'Current', run: () => chooseVersion(i ? name : '') })), $('docs-version').getBoundingClientRect());
