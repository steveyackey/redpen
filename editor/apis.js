// API docs: a new page for an OpenAPI file, a newer file in its place, and the pages of endpoints, which can be looked at.

/** The text of a file that someone chose. Throws when it is not text, because the bytes would come out changed. */
async function textOf(file) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()); } catch { throw new Error('“' + file.name + '” can’t be read as text (UTF-8).'); }
}

/** Which languages the example requests are in. An order of one's own in the file stays, and the last one can't go. */
function languageChoice({ languages }, { code_languages: given }) {
  const all = languages.map((one) => one.name);
  const usual = (names) => all.filter((name) => names.includes(name));
  // The file may have other names for them, as `C#` and `golang`.
  const named = [given ?? []].flat().map((it) => languages.find((one) => one.names.includes(String(it).trim().toLowerCase()))?.name);
  let chosen = [...new Set(named.filter(Boolean))];
  if (!chosen.length) chosen = all;
  const fields = h('fieldset', { className: 'languages' }, h('legend', {}, 'Example requests in'), ...languages.map(({ name, title }) => h('label', {}, h('input', { type: 'checkbox', checked: chosen.includes(name), disabled: String(chosen) === name, onchange: ({ target }) => {
    const own = String(chosen) !== String(usual(chosen));
    chosen = target.checked ? [...chosen, name] : chosen.filter((one) => one !== name);
    if (!own) chosen = usual(chosen);
    for (const box of fields.querySelectorAll('input')) box.disabled = box.checked && chosen.length === 1;
    app.set('code_languages', String(chosen) === String(all) ? null : chosen);
  } }), ' ', title)));
  return fields;
}

const specInput = () => h('input', { type: 'file', accept: '.yaml,.yml,.json', required: true });

/** What the details say about the API of the open page, or null. */
function apiSection({ api, fields }) {
  if (!api) return null;
  const count = api.endpoints === undefined ? '' : ' It has ' + plural(api.endpoints, 'endpoint') + '.';
  const what = !api.there ? 'The file ' + api.file + ' is missing.' : api.problem ? 'The file ' + api.file + ' has a mistake: ' + api.problem + '.' : 'The endpoints come from ' + api.file + '.' + count;
  return h('section', { className: 'api' }, h('h2', {}, 'API'), h('p', { className: api.there && !api.problem ? 'muted' : 'problem' }, what, api.own ? '' : ' It is not in the docs, so your code keeps it up to date.'),
    api.own ? h('p', {}, h('button', { 'aria-haspopup': 'dialog', onclick: () => newerDialog(app.doc.path, api) }, api.there ? 'Replace file…' : 'Choose file…')) : null,
    toggle('Try it', fields.playground === true, (on) => app.set('playground', on || null)),
    h('small', { className: 'muted' }, 'Readers can send requests from each endpoint’s page. Your API has to allow requests from the address of this site (CORS).'),
    languageChoice(api, fields));
}

/** Some of the names in a list, and how many more there are. */
function nameList(label, names, most = 8) {
  if (!names.length) return null;
  return h('div', {}, h('h3', {}, names.length + ' ' + label), h('ul', { className: 'names' }, ...names.slice(0, most).map((name) => h('li', {}, name)), names.length > most ? h('li', { className: 'muted' }, 'and ' + (names.length - most) + ' more') : null));
}

/** Choose a newer file, and then see what it changes. */
function newerDialog(path, { file, there }) {
  const input = specInput();
  ask((there ? 'Replace ' : 'Choose ') + file.split('/').at(-1), [labelled('OpenAPI file', input), h('p', { className: 'muted' }, 'Next you see what changes.')], 'Continue', async () => {
    let text;
    let news;
    try {
      text = await textOf(input.files[0]);
      news = await api('newer', { path, text });
    } catch (error) { return error.message; }
    if (news.same) return 'This is the same file as the one that is there.';
    return () => confirmNewer(path, text, news);
  });
}

function confirmNewer(path, text, { file, base, added, changed, gone, links, known }) {
  const none = !added.length && !changed.length && !gone.length;
  ask('Replace ' + file.split('/').at(-1) + '?', [
    nameList('new', added), nameList('changed', changed), nameList('gone', gone),
    none ? h('p', { className: 'muted' }, known ? 'No page of an endpoint changes.' : 'What changes can’t be listed until this site has no errors.') : null,
    links.length ? h('p', { className: 'problem' }, plural(links.length, 'page') + (links.length === 1 ? ' links' : ' link') + ' to what is gone: ' + links.slice(0, 5).join(', ') + (links.length > 5 ? ', and ' + (links.length - 5) + ' more' : '') + '. Those links will lead nowhere.') : null,
  ].filter(Boolean), 'Replace', () => () => { arrange('api', { path, text, base }, () => 'Replaced ' + file + '.'); }, { danger: links.length > 0 });
}

// ---- Endpoints -----------------------------------------------------------

/** The address of an endpoint in the editor, in the version and the language that are listed. */
const endpointLink = ({ url, docs = app.docs, lang = app.language }) => '#!' + new URLSearchParams(Object.entries({ url, docs, lang }).filter(([, value]) => value));

/** The endpoint that an address names, or null. */
function endpointAt(hash) {
  if (!hash.startsWith('#!')) return null;
  const given = new URLSearchParams(hash.slice(2));
  return { url: given.get('url') ?? '', docs: given.get('docs') ?? '', lang: given.get('lang') ?? '' };
}

/** The API with the page `url`, and that page. */
function findEndpoint(url) {
  for (const from of app.site.apis) { const entry = from.pages.find((one) => one.url === url || one.url === url + '/'); if (entry) return { from, entry }; }
  return null;
}

function endpointRow(entry) {
  return h('a', { href: endpointLink(entry), className: 'page', 'aria-current': app.endpoint?.url === entry.url ? 'page' : undefined, title: entry.url }, h('span', {}, entry.title), h('small', {}, entry.method || 'Type'));
}

/** The endpoints of the APIs that start in a section, closed until somebody wants them. */
const endpointGroups = (slug) => app.site.apis.filter((from) => app.site.docs.find((doc) => doc.path === from.path)?.section === slug)
  .map((from) => pageGroup('api/' + from.path, titleOf(from.path) + ': endpoints', from.pages, false, (entries) => firstOf('api/' + from.path, entries, endpointRow)));

/** The endpoints with every word of a query in their name, method, address, or group. */
function findEndpoints(query) {
  const terms = fold(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!terms.length) return [];
  return app.site.apis.flatMap((from) => from.pages.filter((one) => { const text = wordsOf([one.title, one.method, one.url, one.group].join(' ')); return terms.every((term) => text.includes(' ' + term)); }));
}

/** The line above an endpoint: where it comes from, and the way to what can be edited. */
function endpointLine() {
  const { from } = findEndpoint(app.endpoint.url) ?? {};
  return from ? [h('span', {}, 'This page comes from ' + from.file + ', so it can’t be edited here.'), h('button', { onclick: () => app.open(from.path) }, 'Open “' + titleOf(from.path) + '”')] : null;
}

/** Show an endpoint as readers see it, in the place of a page that can be edited. */
function drawEndpoint() {
  const found = findEndpoint(app.endpoint.url);
  if (!found) {
    toast('There is no endpoint at ' + app.endpoint.url + ' any more.');
    app.endpoint = null;
    app.address();
    return welcome();
  }
  $('welcome').hidden = $('source').hidden = true;
  frame.hidden = false;
  stopLoading?.(false);
  stopLoading = null;
  const { url } = app.endpoint;
  const shown = frame.contentWindow.location;
  const same = shown.pathname.endsWith('/endpoint') && new URLSearchParams(shown.search).get('url') === url;
  const top = same ? frame.contentWindow.scrollY : 0;
  frame.onload = () => {
    if (app.endpoint?.url !== url) return;
    frame.contentWindow.scrollTo(0, top);
    frame.contentDocument.addEventListener('click', (event) => {
      const link = event.target.closest('a[href]');
      if (!link) return;
      event.preventDefault();
      const href = link.getAttribute('href');
      if (href.startsWith('#')) frame.contentDocument.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView(); else canvas.onOpenLink(link.href);
    }, true);
  };
  // Setting `src` would add a step to the browser's history.
  shown.replace(location.origin + '/_redpen/edit/endpoint?' + endpointLink(app.endpoint).slice(2));
}
