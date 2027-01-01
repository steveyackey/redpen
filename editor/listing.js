// The wide list: all posts, pages, or drafts in the middle of the window, with filters. Its address has what it shows.

/** What a list can be about. The bar on the left links to those that have pages. */
const LISTS = [
  { label: 'Posts', keep: (doc) => doc.kind === 'post' },
  { label: 'Pages', keep: (doc) => doc.kind === 'page' },
  { label: 'Docs', keep: (doc) => doc.kind === 'doc' },
  { label: 'Drafts', keep: (doc) => doc.draft && !waits(doc) && doc.state !== 'missing' },
  { label: 'Scheduled', keep: (doc) => waits(doc) && doc.state !== 'missing' },
  { label: 'Not translated', keep: (doc) => doc.state === 'missing' },
  { label: 'Outdated', keep: (doc) => doc.state === 'outdated' },
  { label: 'All pages', keep: () => true },
];
/** Filters by name: what a page has for each, and the words for "all" and for "none of them". */
const FILTERS = {
  // Two sections can have the same title, so the folder counts.
  section: { any: 'Any section', of: (doc) => [doc.kind === 'doc' ? 'doc/' + doc.section : doc.kind] },
  tag: { any: 'Any tag', none: 'No tags', of: (doc) => doc.tags },
  author: { any: 'Any author', none: 'No author', of: (doc) => doc.authors ?? [] },
  year: { any: 'Any year', none: 'No date', of: (doc) => doc.date ? [doc.date.slice(0, 4)] : [] },
};
const SORTS = ['title', '-title', 'date', '-date'];
/** Where a page is, for a list with more than one kind. */
const placeName = (doc) => doc.kind === 'post' ? 'Posts' : doc.kind === 'page' ? 'Pages' : sectionName(doc.section);

/** The list that an address names, or null when it names a page or nothing. */
function listingAt(hash) {
  if (!hash.startsWith('#?')) return null;
  const given = new URLSearchParams(hash.slice(2));
  const show = LISTS.find((one) => one.label === given.get('show'))?.label ?? 'All pages';
  const sort = SORTS.includes(given.get('sort')) ? given.get('sort') : null;
  const unknown = [given.has('show') && given.get('show') !== show && 'show', given.has('sort') && !sort && 'sort'].filter(Boolean).map((name) => name + '=' + given.get(name));
  if (unknown.length) toast('The address of this list has something that the editor does not know: ' + unknown.join(', '));
  return { show, q: given.get('q') ?? '', sort, docs: given.get('docs') ?? '', lang: given.get('lang') ?? '', ...Object.fromEntries(Object.keys(FILTERS).map((name) => [name, given.get(name)])) };
}

/** The address of a list. A filter that is empty and not null looks for pages without any. */
const listingLink = (listing) => '#?' + new URLSearchParams(Object.entries(listing).filter(([name, value]) => value !== null && value !== undefined && (value || name in FILTERS)));
/** The address of a list in the language and the version of the docs that are listed now. */
const listLink = (listing) => listingLink({ ...listing, docs: app.docs, lang: app.language });

/** How far each list was scrolled and unfolded, by its address, for the way back to it. */
const spots = new Map();
/** What was selected in the list that a page was opened from. */
let keptChoice = null;
/** The parts of the list on the screen: they stay while its rows change, so that nobody loses the caret. */
let listed = null;
let listText = { site: null, query: '', items: [] };
let listTimer = 0;

/** Show a list in the place of the page, or take it away. A selection lasts as long as the list is about the same pages. */
function setListing(listing) {
  const spot = spots.get(listed?.link);
  if (spot) spot.top = $('welcome').scrollTop;
  if (listing) {
    const before = app.listing ? { show: app.listing.show, paths: chosenPages } : keptChoice;
    chosenPages = before?.show === listing.show ? before.paths : new Set();
    keptChoice = null;
  } else if (app.listing) {
    keptChoice = chosenPages?.size ? { show: app.listing.show, paths: chosenPages } : null;
    chosenPages = null;
  }
  lastChosen = null;
  app.listing = listing;
  if (!listing) { listed = null; $('welcome').className = ''; }
}

/** Change what the list shows. Typing changes the address in place; everything else is a step for the Back button. */
function relist(change, step = true) {
  const link = listingLink({ ...app.listing, ...change });
  spots.delete(link);
  if (step) { location.hash = link; return; }
  Object.assign(app.listing, change);
  history.replaceState(null, '', link);
  drawListing();
  say(plural(listed.count, nounOf()) + ' found');
}

/** The rows of a list in their order: pages, and for those that only have the query in their text, that text. */
function listingPages(listing) {
  const { keep } = LISTS.find((one) => one.label === listing.show);
  const fits = (doc, but) => Object.entries(FILTERS).every(([name, { of }]) => name === but || listing[name] === null || (listing[name] ? of(doc).includes(listing[name]) : !of(doc).length));
  const query = listing.q.trim();
  const base = (query ? findPages(query, keep) : app.site.docs.filter(keep)).map((doc) => ({ doc }));
  // After a change to the site, what was found before stays until the new answer is there.
  if (query && listText.query === query) {
    const there = new Map(app.site.docs.map((doc) => [doc.path, doc]));
    const titles = new Set(base.map(({ doc }) => doc.path));
    for (const { path, text } of listText.items) if (there.has(path) && !titles.has(path) && keep(there.get(path))) base.push({ doc: there.get(path), text });
  }
  const rows = base.filter(({ doc }) => fits(doc));
  if (listing.show === 'Scheduled' && !query) rows.sort((a, b) => Date.parse(a.doc.publish_at) - Date.parse(b.doc.publish_at));
  const by = listing.sort?.replace('-', '');
  const collator = new Intl.Collator(undefined, { numeric: true });
  if (by) rows.sort(({ doc: a }, { doc: b }) => (by === 'title' ? collator.compare(a.title, b.title) : a.date < b.date ? -1 : a.date > b.date ? 1 : 0) * (listing.sort[0] === '-' ? -1 : 1));
  return { rows, known: query.length < TEXT_FROM || listText.site === app.site && listText.query === query, offers: (name) => base.map(({ doc }) => doc).filter((doc) => fits(doc, name)) };
}

/** Look for the query in the text of the pages too, once nobody types. */
function askListText(query) {
  clearTimeout(listTimer);
  const { site } = app;
  listTimer = setTimeout(async () => {
    const answer = await request('text?all=1&q=' + encodeURIComponent(query)).catch((error) => ({ items: [], error: error.message }));
    if (site !== app.site || app.listing?.q.trim() !== query) return;
    listText = { site, query, ...answer };
    drawListing();
  }, 150);
}

/** The choices of one filter with how many pages each leaves, or null when it could not leave anything out. */
function filterField(name, { any, none, of }, docs, chosen) {
  const counts = new Map();
  let without = 0;
  for (const doc of docs) {
    const values = new Set(of(doc));
    if (!values.size) without++;
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  if (chosen && !counts.has(chosen)) counts.set(chosen, 0);
  if (chosen === null && counts.size + (without ? 1 : 0) < 2) return null;
  const names = [...counts.keys()];
  if (name === 'year') names.sort().reverse(); else if (name !== 'section') names.sort((a, b) => a.localeCompare(b));
  // A value and its number of pages, with "any" and "none" apart from what someone could have called a tag.
  const title = (value) => {
    if (name !== 'section') return value;
    const slug = value.replace('doc/', '');
    const label = value === 'post' ? 'Posts' : value === 'page' ? 'Pages' : sectionName(slug);
    return names.some((one) => one !== value && one.startsWith('doc/') && sectionName(one.slice(4)) === label) ? label + ' · ' + slug : label;
  };
  const options = [h('option', { value: 'any' }, any), without || chosen === '' ? h('option', { value: 'none', selected: chosen === '' }, none + ' (' + without + ')') : null,
    ...names.map((value) => h('option', { value: '=' + value, selected: chosen === value }, title(value) + ' (' + counts.get(value) + ')'))];
  return h('select', { 'aria-label': any.replace('Any ', '').replace(/^./, (c) => c.toUpperCase()), name, className: chosen === null ? '' : 'on', onchange: ({ target }) => relist({ [name]: target.value === 'any' ? null : target.value === 'none' ? '' : target.value.slice(1) }) }, options.filter(Boolean));
}

function listingRow(doc, columns, text) {
  // The time counts where people look for what goes online next.
  const when = waits(doc) ? app.listing.show === 'Scheduled' ? inShort(new Date(doc.publish_at)) : dayOf(localTime(new Date(doc.publish_at))) : doc.date ? dayOf(doc.date) : '';
  const notes = stateNotes(doc, app.listing.show).map((note) => h('small', { className: 'note' }, note));
  const title = [h('span', {}, doc.title || 'Untitled'), ...notes, text ? h('small', { className: 'found' }, text) : null, when ? h('small', { className: 'when' }, when) : null];
  return h('tr', { className: chosenPages.has(doc.path) ? 'chosen' : '' },
    h('td', {}, isThere(doc) ? choiceBox(doc, 'Select ' + (doc.title || 'Untitled')) : null),
    h('td', {}, isThere(doc) ? h('a', { href: linkOf(doc.path), title: doc.path }, ...title) : h('button', { className: 'missing', title: doc.path, 'aria-haspopup': 'dialog', onclick: () => askTranslate(doc) }, ...title)),
    ...columns.map((column) => h('td', { className: 'more' }, column === 'date' ? when : column === 'section' ? placeName(doc) : FILTERS[column].of(doc).join(', '))));
}

const nounOf = () => app.listing.show === 'Posts' ? 'post' : 'page';

function startListing(box) {
  const input = h('input', { type: 'search', autocomplete: 'off', oninput: () => relist({ q: input.value, sort: null }, false) });
  listed = { input, title: h('h1', {}), filters: h('div', { className: 'filters' }), bar: h('div', { className: 'choice', role: 'group', 'aria-label': 'Selected pages' }), table: h('table', {}), rest: h('div', { className: 'rest' }) };
  box.replaceChildren(h('div', { className: 'listing' }, listed.title, h('div', { className: 'narrow' }, input, listed.filters), listed.bar, listed.table, listed.rest));
  box.className = 'wide';
}

function drawListing() {
  const box = $('welcome');
  // A row that is replaced under a press never gets its click.
  if (pressing) { drawWaits = true; return; }
  const { listing } = app;
  const link = listingLink(listing);
  if (!listed) startListing(box);
  const fresh = listed.link !== link;
  listed.link = link;
  const spot = spots.get(link) ?? { count: LIST_STEP, top: 0 };
  spots.set(link, spot);
  const { rows, known, offers } = listingPages(listing);
  const query = listing.q.trim();
  // Another list asks again for what failed.
  if (!known || fresh && listText.error) askListText(query);
  inList = rows.map(({ doc }) => doc).filter(isThere);

  const { input, title, filters, bar, table, rest } = listed;
  title.textContent = listing.show;
  input.placeholder = 'Find in ' + listing.show.toLowerCase();
  input.setAttribute('aria-label', input.placeholder);
  if (input.value !== listing.q) input.value = listing.q;

  const focused = box.contains(document.activeElement) ? document.activeElement : null;
  const [name, path, sorts] = [focused?.name, focused?.closest('tr')?.querySelector('[title]')?.title, focused?.dataset.sort];
  const inBox = focused?.matches('input[type=checkbox]');
  const fields = [...Object.entries(FILTERS).map(([key, filter]) => filterField(key, filter, offers(key), listing[key])),
    query ? h('button', { name: 'replace', className: 'quiet', 'aria-haspopup': 'dialog', title: 'Put other words in their place, in all pages', onclick: () => replaceDialog(app.listing.q.trim()) }, 'Replace…') : null].filter(Boolean);
  // A menu that stays the same stays open.
  if (fields.length !== filters.children.length || fields.some((one, i) => one.textContent !== filters.children[i].textContent || one.value !== filters.children[i].value)) filters.replaceChildren(...fields);

  const all = LISTS.find((one) => one.label === listing.show).keep;
  const about = app.site.docs.filter(all);
  const columns = [new Set(about.map(placeName)).size > 1 ? 'section' : null, about.some((doc) => doc.tags.length) ? 'tag' : null, new Set(about.flatMap((doc) => doc.authors ?? [])).size > 1 ? 'author' : null, about.some((doc) => doc.date || waits(doc)) ? 'date' : null].filter(Boolean);
  // Posts come newest first by themselves.
  const order = listing.sort ?? (listing.show === 'Posts' && !query ? '-date' : '');
  const sorter = (by, label) => h('button', { className: 'quiet', 'data-sort': by, onclick: () => relist({ sort: order === by ? '-' + by : order === '-' + by ? by : by === 'date' ? '-date' : by }) }, label, order.endsWith(by) ? h('span', { 'aria-hidden': 'true' }, order[0] === '-' ? '↓' : '↑') : null);
  const sorted = (by) => order === by ? 'ascending' : order === '-' + by ? 'descending' : undefined;
  const head = { section: 'Where', tag: 'Tags', author: 'Author', date: 'Date' };
  const every = h('input', { type: 'checkbox', name: 'every', onclick: () => {
    if (inList.every((doc) => chosenPages.has(doc.path))) for (const doc of inList) chosenPages.delete(doc.path); else for (const doc of inList) chosenPages.add(doc.path);
    markChosen();
  } });
  listed.every = every;
  table.hidden = !rows.length;
  table.replaceChildren(h('thead', {}, h('tr', {}, h('th', {}, every), h('th', { 'aria-sort': sorted('title') }, sorter('title', 'Title'), columns.includes('date') ? h('span', { className: 'when' }, sorter('date', 'Date')) : null),
    ...columns.map((column) => h('th', { className: 'more', 'aria-sort': column === 'date' ? sorted('date') : undefined }, column === 'date' ? sorter('date', 'Date') : head[column])))),
  h('tbody', {}, ...rows.slice(0, spot.count).map(({ doc, text }) => listingRow(doc, columns, text && marked(text, query)))));
  const filtered = query || Object.keys(FILTERS).some((key) => listing[key] !== null);
  const failed = query && listText.query === query ? searchTrouble(listText, () => { listText = { site: null, query: '', items: [] }; drawListing(); }) : null;
  rest.replaceChildren(...[
    rows.length > spot.count ? h('button', { name: 'more', className: 'quiet', onclick: () => { spot.count += LIST_STEP * 2; drawListing(); } }, 'Show ' + Math.min(rows.length - spot.count, LIST_STEP * 2) + ' more') : null,
    failed,
    !rows.length && known && !failed ? h('p', { className: 'muted' }, filtered ? 'No page matches.' : 'Nothing here.') : null,
    !rows.length && known && filtered ? h('button', { name: 'clear', onclick: () => relist({ q: '', ...Object.fromEntries(Object.keys(FILTERS).map((key) => [key, null])) }) }, 'Show all of ' + listing.show.toLowerCase()) : null].filter(Boolean));
  // A page that is not translated yet has a row, but nothing to select.
  Object.assign(listed, { count: rows.length, total: about.length, all: inList.length === about.filter(isThere).length });
  drawChoice();
  markChosen(false);
  if (focused && !focused.isConnected) {
    const row = path && [...table.querySelectorAll('tbody [title]')].find((one) => one.title === path)?.closest('tr');
    (row ? row.querySelector(inBox ? 'input' : 'a, button') : name ? box.querySelector('[name="' + CSS.escape(name) + '"]') : sorts ? [...box.querySelectorAll('[data-sort="' + sorts + '"]')].find((one) => one.checkVisibility()) : null)?.focus({ preventScroll: true });
  }
  if (!fresh) return;
  box.scrollTop = spot.top;
  // Back from a page, the keyboard is where it left the list.
  const row = spot.opened && !document.activeElement?.matches('input, button, a, select') && [...table.querySelectorAll('tbody a')].find((one) => one.title === spot.opened);
  if (row) row.focus({ preventScroll: true });
}

/** Bring the boxes and the line above the list in step with what is selected. */
function markChosen(bar = true) {
  const { every, table } = listed;
  const count = inList.filter((doc) => chosenPages.has(doc.path)).length;
  every.checked = count > 0 && count === inList.length;
  every.indeterminate = count > 0 && count < inList.length;
  every.disabled = !inList.length;
  const label = every.checked ? 'Select none' : 'Select ' + (listed.all ? 'all ' : 'these ') + inList.length;
  every.setAttribute('aria-label', label);
  every.title = label;
  for (const box of table.querySelectorAll('tbody input')) {
    box.checked = chosenPages.has(box.value);
    box.closest('tr').classList.toggle('chosen', box.checked);
  }
  if (bar) drawChoice();
}

/** The arrow keys go up and down in the list, on the titles or on the boxes. */
function listingKey(event) {
  if (event.key === 'Escape' && chosenPages?.size && !menu) { event.preventDefault(); stopChoosing(); return; }
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !/^Arrow(Up|Down)$/.test(event.key)) return;
  const field = event.target === listed.input;
  const row = event.target.closest('tbody tr');
  if (!row && !(field && event.key === 'ArrowDown')) return;
  event.preventDefault();
  const to = field ? listed.table.querySelector('tbody tr') : event.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
  if (to) to.querySelector(event.target.matches('[type=checkbox]') ? 'input' : 'a, button')?.focus(); else if (event.key === 'ArrowUp') listed.input.focus();
}

$('welcome').addEventListener('keydown', (event) => { if (app.listing) listingKey(event); });
$('welcome').addEventListener('pointerdown', (event) => { if (app.listing && event.button === 0 && event.target.closest('a, button, input[type=checkbox]')) press(true); });
// Shift selects instead of opening, as in the bar.
$('welcome').addEventListener('click', (event) => {
  const link = app.listing && event.target.closest('tbody a');
  if (!link) return;
  if (!event.shiftKey) { spots.get(listed.link).opened = link.title; return; }
  const row = link.closest('tr');
  event.preventDefault();
  row.querySelector('input').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true }));
});
