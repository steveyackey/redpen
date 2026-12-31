// The page list: finding, filtering and grouping the pages of a site.

/** Text without accents and case, for comparing. */
const fold = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** The words of a text with a space before each, so " word" finds only the starts of words. */
const wordsOf = (text) => ' ' + fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const linkOf = (path) => '#' + path.split('/').map(encodeURIComponent).join('/');
/** "3 Mar 2025" */
const dayOf = (date) => { const [year, month, day] = date.slice(0, 10).split('-').map(Number); return day ? day + ' ' + MONTHS[month - 1].slice(0, 3) + ' ' + year : date; };
const sectionName = (slug) => app.site.sections.find((section) => section.slug === slug)?.title || (slug ? words(slug.split('/').at(-1)) : 'Docs');
const placeOf = (doc) => doc.kind === 'post' ? (doc.date ? dayOf(doc.date) : 'Post') : doc.kind === 'page' ? 'Page' : sectionName(doc.section);

let indexed = { site: null, entries: [] };

function searchIndex() {
  if (indexed.site !== app.site) {
    indexed = { site: app.site, entries: app.site.docs.map((doc) => ({
      doc,
      title: wordsOf(doc.title),
      labels: wordsOf([...doc.tags, ...doc.categories, doc.series ?? '', doc.kind === 'doc' ? sectionName(doc.section) : ''].join(' ')),
      path: wordsOf(doc.path.replace(/\.md$/, '') + ' ' + doc.url),
      more: ' ' + doc.kind + (waits(doc) ? ' scheduled' : doc.draft ? ' drafts' : '') + (doc.date ? ' ' + doc.date + ' ' + MONTHS[Number(doc.date.slice(5, 7)) - 1]?.toLowerCase() : ''),
    })) };
  }
  return indexed.entries;
}

/** Pages that match every word of a query, best first: titles, then labels, then addresses and dates. */
function findPages(query, keep = () => true) {
  const terms = fold(query).replace(/\.md\b/g, '').split(/\s+/).flatMap((term) => /^\d{4}-\d\d/.test(term) ? [term] : term.split(/[^\p{L}\p{N}]+/u)).filter(Boolean);
  if (!terms.length) return [];
  const whole = wordsOf(query);
  const score = (entry) => {
    let sum = entry.title === whole ? -4 : entry.title.startsWith(whole) ? -2 : 0;
    for (const term of terms) {
      const start = ' ' + term;
      if (entry.title.includes(start)) sum += (entry.title + ' ').includes(start + ' ') ? 0 : 0.5;
      else if (entry.labels.includes(start)) sum += 2;
      else if (entry.more.includes(start)) sum += 3;
      else if (entry.path.includes(start)) sum += 4;
      else if (entry.title.includes(term)) sum += 6;
      else return null;
    }
    return sum;
  };
  return searchIndex().filter((entry) => keep(entry.doc)).map((entry) => ({ doc: entry.doc, score: score(entry) })).filter((found) => found.score !== null)
    .sort((a, b) => a.score - b.score).map((found) => found.doc);
}

/** Whether two words differ by a letter, or by two when they are long. */
function nearly(one, other) {
  const most = one.length > 7 ? 2 : 1;
  if (Math.abs(one.length - other.length) > most) return false;
  let row = Array.from({ length: other.length + 1 }, (_, i) => i);
  for (let i = 1; i <= one.length; i++) {
    const next = [i];
    for (let j = 1; j <= other.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (one[i - 1] === other[j - 1] ? 0 : 1)));
    if (Math.min(...next) > most) return false;
    row = next;
  }
  return row[other.length] <= most;
}

/** Pages with titles close to a query that finds nothing, for typing mistakes. */
function nearPages(query, keep = () => true) {
  const terms = wordsOf(query).trim().split(' ');
  // Short words and numbers have to be right.
  if (!terms.some((term) => term.length > 3)) return [];
  const exact = ' ' + terms.filter((term) => term.length < 4).join(' ');
  return searchIndex().filter((entry) => { const title = entry.title.trim().split(' '); return keep(entry.doc) && terms.every((term) => title.some((word) => word.startsWith(term) || (term.length > 3 && nearly(term, word)))); })
    .sort((a, b) => b.title.includes(exact) - a.title.includes(exact)).slice(0, 20).map((entry) => entry.doc);
}

// ---- Filters -------------------------------------------------------------

/** Below this many pages the list is short enough to read. */
const FILTER_FROM = 30;
let filter = null;

function filters() {
  // What a language lacks is no page of it yet.
  const docs = app.site.docs.filter((doc) => doc.state !== 'missing');
  const years = [...new Set(docs.filter((doc) => doc.kind === 'post' && doc.date).map((doc) => doc.date.slice(0, 4)))].sort().reverse();
  return [
    { label: 'Drafts', keep: (doc) => doc.draft && !waits(doc) && doc.state !== 'missing' },
    { label: 'Scheduled', keep: (doc) => waits(doc) && doc.state !== 'missing' },
    { label: 'Not translated', keep: (doc) => doc.state === 'missing' },
    { label: 'Outdated', keep: (doc) => doc.state === 'outdated' },
    { label: 'Posts', keep: (doc) => doc.kind === 'post' },
    { label: 'Pages', keep: (doc) => doc.kind === 'page' },
    { label: 'Docs', keep: (doc) => doc.kind === 'doc' },
    { label: 'Untagged posts', keep: (doc) => doc.kind === 'post' && !doc.tags.length },
    ...years.map((year) => ({ label: year, group: 'Year', keep: (doc) => doc.kind === 'post' && doc.date.startsWith(year) })),
  ].map((one) => ({ ...one, count: app.site.docs.filter(one.keep).length })).filter((one) => one.count && one.count < app.site.docs.length);
}

function setFilter(label) {
  filter = label;
  $('filter').value = '';
  // The open page stays in sight when it is one of these.
  const own = app.doc && app.site.docs.find((doc) => doc.path === app.doc.path);
  const shows = own && (filters().find((one) => one.label === label)?.keep(own) ?? true);
  if (shows) scrolledTo = null;
  if (!shows) $('tree').scrollTop = 0;
  drawTree();
  say(label ? label + ', ' + plural(filters().find((one) => one.label === label)?.count ?? 0, 'page') : 'All pages');
}

function drawFilter() {
  const offered = app.site.docs.length >= FILTER_FROM ? filters() : [];
  const chosen = offered.find((one) => one.label === filter);
  if (!chosen) filter = null;
  $('show').hidden = !offered.length;
  $('select').hidden = !offered.length && !chosenPages;
  $('show').firstElementChild.textContent = chosen ? chosen.label : 'All pages';
  $('show').lastElementChild.textContent = String(chosen ? chosen.count : app.site.docs.length);
  return chosen;
}

const filterMenuItems = () => {
  const entry = (one) => ({ label: one.label, group: one.group, hint: String(one.count), run: () => setFilter(one.label) });
  const all = filters();
  return [
    { label: 'All pages', hint: String(app.site.docs.length), run: () => setFilter(null) },
    ...all.filter((one) => !one.group).map(entry),
    ...all.filter((one) => one.group).map(entry),
  ];
};

// ---- Drawing -------------------------------------------------------------

const LIST_STEP = 100;
/** Posts shown before the rest is a click away. */
const RECENT_POSTS = 8;
/** With more docs than this, only the section that is in use starts open. */
const OPEN_DOCS = 60;
/** With more posts than this, they stand under their years or months. */
const FLAT_POSTS = 40;

const listed = {};
/** Groups that someone opened or closed: {key: open}. */
const chosenGroups = JSON.parse(localStorage.getItem('redpen.groups') ?? 'null') ?? Object.fromEntries(JSON.parse(localStorage.getItem('redpen.closed') ?? '[]').map((key) => [key, false]));
/** Groups that are open because a page in them was opened. */
const visited = new Set();
/** The page the list last scrolled to. */
let scrolledTo = null;

const groupOf = (doc) => doc.kind === 'doc' ? 'doc/' + doc.section : doc.kind;

/** What a row says about its page, unless the list is about just that. */
const stateNotes = (doc) => [doc.state === 'missing' ? 'Not translated' : waits(doc) ? 'Scheduled' : doc.draft ? 'Draft' : '', doc.state === 'outdated' ? 'Outdated' : ''].filter((note) => note && note !== filter && note + 's' !== filter);

/** A page that the listed language lacks. A click asks, and makes nothing. */
const missingRow = (doc, className, ...content) => h('button', { className: 'page missing' + className, title: doc.path, disabled: !!chosenPages, 'aria-haspopup': 'dialog', onclick: () => askTranslate(doc) }, ...content);

function pageRow(doc, similar) {
  // A section has the name of its first page, which would else seem to be in there twice.
  const notes = [doc.kind === 'doc' && doc.section && doc.state !== 'missing' && isIndex(doc.path) ? 'First page' : '', ...stateNotes(doc)].filter(Boolean);
  const content = [h('span', {}, doc.title || 'Untitled', similar && doc.date ? h('small', {}, dayOf(doc.date)) : null), notes.length ? h('small', {}, notes.join(' · ')) : null];
  if (doc.state === 'missing') return missingRow(doc, similar ? ' full' : '', ...content);
  if (chosenPages) return choiceRow(doc, 'page' + (similar ? ' full' : ''), ...content);
  return h('a', {
    href: linkOf(doc.path), className: 'page' + (doc.draft ? ' draft' : '') + (similar ? ' full' : ''),
    'aria-current': app.doc?.path === doc.path ? 'page' : undefined, title: doc.path,
    // Where a page stands is for all languages, and changes in the main one.
    'data-page': doc.kind === 'doc' && !app.language ? doc.path : undefined, 'aria-keyshortcuts': doc.kind === 'doc' && !app.language && !isIndex(doc.path) ? 'Alt+Shift+ArrowUp Alt+Shift+ArrowDown' : undefined,
  }, ...content);
}

/** A text with the words of a query in bold. */
function marked(text, query) {
  const terms = query.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // Every second part is a word that was looked for.
  return text.split(new RegExp('((?<![\\p{L}\\p{N}])(?:' + terms.join('|') + '))', 'iu')).map((part, i) => i % 2 ? h('b', {}, part) : part);
}

/** What the filter says about a search: how much it found. */
const showFound = (count, how = 'found') => { $('show').lastElementChild.textContent = count + ' ' + how; };

function resultRow(doc, text) {
  const content = h('span', {}, doc.title || 'Untitled', h('small', {}, text ?? [placeOf(doc), ...stateNotes(doc)].join(' · ')));
  if (doc.state === 'missing') return missingRow(doc, ' full', content);
  if (chosenPages) return choiceRow(doc, 'page full', content);
  return h('a', { href: linkOf(doc.path), className: 'page full', 'aria-current': app.doc?.path === doc.path ? 'page' : undefined, title: doc.path }, content);
}

// ---- Searching the text --------------------------------------------------

/** Shorter words are in nearly every page. */
const TEXT_FROM = 3;
/** The server sends no more than this. */
const TEXT_MOST = 50;
let inText = { site: null, query: '', items: [] };
let textTimer = 0;

/** Empty the search field once the pages it found are gone. */
function endSearch() {
  const query = $('filter').value.trim();
  if (!query || findPages(query).length || inText.query === query && inText.items.some((item) => app.site.docs.some((doc) => doc.path === item.path))) return;
  $('filter').value = '';
  drawTree();
}

/** Pages with the query in their text, under those that have it in the title. */
function searchText(query, found, keep, box, empty) {
  clearTimeout(textTimer);
  const show = () => {
    const titles = new Set(found.map((doc) => doc.path));
    const docs = new Map(app.site.docs.map((doc) => [doc.path, doc]));
    const items = inText.items.filter((item) => docs.has(item.path) && !titles.has(item.path) && (!keep || keep(docs.get(item.path))));
    empty.hidden = found.length > 0 || items.length > 0;
    const more = inText.items.length >= TEXT_MOST;
    if (!items.length) return;
    // Those with the words in their title count first.
    if (!found.length) showFound(items.length + (more ? '+' : ''), 'in text');
    inList = [...found, ...items.map((item) => docs.get(item.path))];
    box.replaceChildren(h('h2', {}, 'In the text'), ...items.map((item) => resultRow(docs.get(item.path), marked(item.text, query))),
      more ? h('p', { className: 'muted' }, 'These are the first ' + TEXT_MOST + '. Another word narrows them down.') : '');
    oneStop();
    if (chosenPages) drawChoice();
    say(plural(found.length, 'page') + ' found, and ' + items.length + ' in the text');
  };
  if (query.length < TEXT_FROM) { empty.hidden = found.length > 0; return; }
  if (inText.site === app.site && inText.query === query) { show(); return; }
  empty.hidden = true;
  const { site } = app;
  textTimer = setTimeout(async () => {
    const answer = await request('text?q=' + encodeURIComponent(query)).catch(() => ({ items: [] }));
    if (site !== app.site || $('filter').value.trim() !== query || !box.isConnected) return;
    inText = { site, query, items: answer.items };
    show();
  }, 150);
}

/** Titles that look the same once they are cut off at the edge of the list. */
function similarTitles(docs) {
  const seen = new Map();
  for (const doc of docs) { const start = fold(doc.title).slice(0, 24); seen.set(start, (seen.get(start) ?? 0) + 1); }
  return (doc) => seen.get(fold(doc.title).slice(0, 24)) > 1;
}

const moreButton = (key, rest) => h('button', { className: 'quiet more', onclick: () => { listed[key] = (listed[key] ?? LIST_STEP) + LIST_STEP * 2; drawTree(); } }, 'Show ' + Math.min(rest, LIST_STEP * 2) + ' more');

/** The first entries of a group, and always the open page. */
function firstOf(key, entries, draw) {
  const count = listed[key] ?? LIST_STEP;
  const at = entries.findIndex((doc) => doc.path === app.doc?.path);
  if (entries.length <= count) return entries.map(draw);
  const near = at >= count ? [h('p', { className: 'gap', 'aria-hidden': 'true' }, '⋯'), ...entries.slice(Math.max(count, at - 1), at + 2).map(draw)] : [];
  return [...entries.slice(0, count).map(draw), ...near, moreButton(key, entries.length - count)];
}

function pageGroup(key, label, entries, open, draw) {
  const shown = visited.has(key) || (chosenGroups[key] ?? open);
  const slug = key.startsWith('doc/') ? key.slice(4) : null;
  const more = slug === null || app.language ? null : h('button', { className: 'icon options', 'aria-label': 'Change section ' + label, title: 'Change section' + (hintKey('x') ? ' (→ from its name)' : ''), 'aria-haspopup': 'menu', onclick: (event) => sectionMenu(slug, event.currentTarget) }, icon('more'));
  // The first page speaks for the section: without it only the pages are published.
  const draft = slug && entries.some((doc) => isIndex(doc.path) && doc.draft);
  return h('section', { className: shown ? '' : 'closed' }, h('div', { className: 'head' }, h('button', { className: 'group', 'aria-expanded': String(shown), onclick: () => {
    visited.delete(key);
    chosenGroups[key] = !shown;
    localStorage.setItem('redpen.groups', JSON.stringify(chosenGroups));
    drawTree();
    [...$('tree').querySelectorAll('.group')].find((button) => button.dataset.key === key)?.focus();
  }, 'data-key': key, 'aria-keyshortcuts': slug && !app.language ? 'Alt+Shift+ArrowUp Alt+Shift+ArrowDown' : undefined }, h('span', {}, label), draft ? h('small', {}, 'Draft') : null, h('small', {}, String(entries.length))), more), ...(shown ? draw(entries) : []));
}

/** Posts under their years, or under months when they are all from one year. */
function postGroups(posts) {
  const years = new Set(posts.map((doc) => doc.date.slice(0, 4)));
  const size = years.size > 1 ? 4 : 7;
  const parts = new Map();
  for (const doc of posts) { const part = doc.date.slice(0, size); if (!parts.has(part)) parts.set(part, []); parts.get(part).push(doc); }
  return [...parts].map(([part, docs], i) => {
    const key = 'post/' + part;
    if (docs.some((doc) => doc.path === app.doc?.path) && scrolledTo !== app.doc.path) visited.add(key);
    return pageGroup(key, !part ? 'No date' : size === 4 ? part : MONTHS[Number(part.slice(5)) - 1] + ' ' + part.slice(0, 4), docs, i === 0, (all) => firstOf(key, all, (doc) => pageRow(doc, true)));
  });
}

/** The newest posts, the open one with its neighbors, and the way to all of them. */
function recentPosts(posts) {
  const at = posts.findIndex((doc) => doc.path === app.doc?.path);
  const near = at >= RECENT_POSTS ? [h('p', { className: 'gap', 'aria-hidden': 'true' }, '⋯'), ...posts.slice(Math.max(RECENT_POSTS, at - 1), at + 2).map((doc) => pageRow(doc, true))] : [];
  return [...posts.slice(0, RECENT_POSTS).map((doc) => pageRow(doc, true)), ...near,
    h('button', { className: 'quiet more', onclick: () => { $('show').focus(); setFilter('Posts'); } }, 'All ' + posts.length + ' posts')];
}

const isThere = (doc) => doc.state !== 'missing';

function drawTreeNow() {
  // A page from elsewhere, opened by a link or the Back button: show where it is.
  if (app.doc && scrolledTo !== app.doc.path) {
    const opened = app.site.docs.find((doc) => doc.path === app.doc.path);
    if (filter && opened && !filters().find((one) => one.label === filter)?.keep(opened)) filter = null;
  }
  const chosen = drawFilter();
  drawVersion();
  const query = $('filter').value.trim();
  $('replace').hidden = !query || !!chosenPages;
  const tree = $('tree');
  const scroll = tree.scrollTop;
  const moved = app.doc && scrolledTo !== app.doc.path;
  let parts;
  let textSearch = null;
  if (query) {
    const found = findPages(query, chosen?.keep);
    inList = found.filter(isThere);
    const elsewhere = chosen && !found.length ? findPages(query).length : 0;
    showFound(found.length);
    const near = found.length ? [] : nearPages(query, chosen?.keep);
    if (near.length) showFound(near.length, 'similar');
    const empty = h('div', { hidden: true }, h('p', { className: 'muted' }, 'No page matches “' + query + '”' + (chosen ? ' in ' + chosen.label + '.' : '.')),
      near.length ? h('section', {}, h('h2', {}, 'Similar titles'), ...near.map((doc) => resultRow(doc))) : null,
      elsewhere ? h('button', { className: 'quiet', onclick: () => { filter = null; drawTree(); $('filter').focus(); } }, 'Show ' + plural(elsewhere, 'other match', 'other matches')) : null);
    const box = h('section', { className: 'in-text' });
    parts = [h('section', {}, ...firstOf('found', found, (doc) => resultRow(doc))), empty, box];
    say(plural(found.length, 'page') + ' found');
    textSearch = () => searchText(query, found, chosen?.keep, box, empty);
  } else {
    const docs = chosen ? app.site.docs.filter(chosen.keep) : app.site.docs;
    inList = docs.filter(isThere);
    if (moved) visited.add(groupOf(app.site.docs.find((doc) => doc.path === app.doc.path) ?? { kind: '' }));
    const posts = docs.filter((doc) => doc.kind === 'post');
    const pages = docs.filter((doc) => doc.kind === 'page');
    const manuals = docs.filter((doc) => doc.kind === 'doc');
    const sections = [...new Set(manuals.map((doc) => doc.section))];
    const onlyPosts = posts.length === docs.length;
    const plain = (key) => (entries) => { const similar = similarTitles(entries); return firstOf(key, entries, (doc) => pageRow(doc, similar(doc))); };
    parts = [
      ...(!posts.length ? [] : chosen && onlyPosts && posts.length > FLAT_POSTS ? postGroups(posts)
        : [pageGroup('post', 'Posts', posts, true, !chosen && posts.length > FILTER_FROM ? recentPosts : plain('post'))]),
      pages.length ? pageGroup('page', 'Pages', pages, true, plain('page')) : null,
      sections.length > 1 && (posts.length || pages.length) ? h('h2', { className: 'kind' }, 'Docs') : null,
      ...sections.map((slug) => pageGroup('doc/' + slug, sectionName(slug), manuals.filter((doc) => doc.section === slug), manuals.length <= OPEN_DOCS, plain('doc/' + slug))),
    ];
    if (!docs.length) parts = [h('p', { className: 'muted' }, 'No pages yet.')];
  }
  const focused = tree.contains(document.activeElement) ? rowName(document.activeElement) : null;
  tree.replaceChildren(...parts.filter(Boolean));
  textSearch?.();
  drawChoice();
  if (focused) (stops().find((one) => rowName(one) === focused) ?? stops().find((one) => one.matches('[aria-current]')) ?? $('filter')).focus({ preventScroll: true });
  oneStop();
  tree.scrollTop = scroll;
  if (moved && !query) {
    scrolledTo = app.doc.path;
    showInList();
  }
  if (!app.doc) scrolledTo = null;
}

/** The mouse button or a finger is down on the list, and whether the list waits for its release. */
let pressing = false;
let drawWaits = false;
const press = (on) => {
  pressing = on;
  // The page in its frame would keep a release over it to itself.
  document.body.classList.toggle('pressing', on);
};
const release = () => { press(false); if (drawWaits) drawTree(); };
$('tree').addEventListener('pointerdown', (event) => { if (event.button === 0) press(true); });
// The click follows the release. What it does finds the list free again.
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { if (pressing) setTimeout(release, 50); });
addEventListener('click', () => { if (pressing) press(false); }, true);
// A release that nobody heard of.
addEventListener('pointermove', (event) => { if (pressing && !event.buttons) release(); });

/** Draw the list, but not under a press: a row that is replaced then never gets its click. */
function drawTree() {
  drawWaits = pressing;
  if (!pressing) drawTreeNow();
}

// ---- Keys in the list ----------------------------------------------------

/** What stays the same about a row when the list is drawn again. */
const rowName = (element) => element.className + '\n' + (element.value || element.dataset.key || element.closest('.head')?.firstChild.dataset.key || element.title || element.textContent);
const stops = () => [...$('tree').querySelectorAll('a, button, input')].filter((one) => one.checkVisibility());

/** The Tab key stops once in the list. In it the arrow keys move. */
function oneStop(chosen) {
  const all = stops();
  const at = chosen ?? all.find((one) => one === document.activeElement) ?? all.find((one) => one.matches('[aria-current]')) ?? all[0];
  for (const one of all) one.tabIndex = one === at ? 0 : -1;
}

function listKey(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const here = document.activeElement;
  const rows = stops().filter((one) => !one.matches('.options'));
  const head = here.closest('section')?.querySelector('.head');
  const at = rows.indexOf(here.matches('.options') ? head.firstChild : here);
  const open = here.getAttribute('aria-expanded');
  const to = event.key === 'ArrowDown' ? rows[at + 1] : event.key === 'ArrowUp' ? rows[at - 1] ?? (at === 0 ? $('filter') : null) : event.key === 'Home' ? rows[0] : event.key === 'End' ? rows.at(-1)
    : event.key === 'ArrowRight' && here.matches('.group') ? (open === 'false' ? 'toggle' : head.querySelector('.options'))
    : event.key === 'ArrowLeft' ? (here.matches('.group') ? (open === 'true' ? 'toggle' : null) : head?.firstChild) : undefined;
  if (to === undefined) return;
  event.preventDefault();
  if (to === 'toggle') here.click(); else to?.focus();
  document.activeElement.scrollIntoView({ block: 'nearest' });
}

/** Scroll the list, and only the list, to the open page. */
function showInList() {
  const tree = $('tree');
  const row = tree.querySelector('[aria-current]');
  if (!row) return;
  const list = tree.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  if (box.top < list.top + 8 || box.bottom > list.bottom - 8) tree.scrollTop += box.top - list.top - (list.height - box.height) / 2;
}

// ---- Start page ----------------------------------------------------------

function welcome() {
  const box = $('welcome');
  frame.hidden = $('source').hidden = true;
  box.hidden = false;
  drawBar();
  app.status();
  drawUndo();
  const { recent } = app.site;
  const docs = app.site.docs.filter(isThere);
  const drafts = docs.filter((doc) => doc.draft && !waits(doc));
  const next = docs.filter(waits).sort((a, b) => Date.parse(a.publish_at) - Date.parse(b.publish_at));
  const edited = recent.map((path) => docs.find((doc) => doc.path === path)).filter((doc) => doc && !doc.draft).slice(0, 6);
  const list = (label, entries, more) => entries.length ? h('div', {}, h('h2', {}, label), ...entries.map((doc) => h('a', { href: linkOf(doc.path) }, doc.title || 'Untitled', waits(doc) ? h('small', {}, inShort(new Date(doc.publish_at))) : null)), more) : null;
  box.replaceChildren(...[
    updateLine(),
    online.message ? h('div', {}, h('p', { className: 'muted' }, 'The editor can’t put the site online: ' + plainWords(online.message))) : null,
    h('div', {}, h('h1', {}, app.site.title), docs.length ? null : h('p', { className: 'muted' }, app.language ? 'Nothing is in ' + languageName(app.language) + ' yet. Choose a page in the list to translate it.' : 'This site has no pages yet.'), h('p', {}, h('button', { className: 'primary', onclick: () => newDialog() }, docs.length || app.language ? 'Write something new' : 'Write the first page'))),
    list('Drafts', drafts.slice(0, 6), drafts.length > 6 && docs.length >= FILTER_FROM ? h('button', { className: 'quiet', onclick: () => { document.body.classList.remove('no-sidebar'); setFilter('Drafts'); $('show').focus(); } }, 'All ' + drafts.length + ' drafts') : null),
    list('Goes online next', next.slice(0, 6)),
    list('Last edited', edited),
    h('div', {}, h('button', { className: 'quiet', onclick: () => colorsDialog() }, 'Editor colors…'))].filter(Boolean));
}

// ---- Trash ---------------------------------------------------------------

/** The links that lead nowhere, each with a way to its page. */
function brokenDialog() {
  const dialog = $('dialog');
  if (!app.broken.length) return dialog.close();
  dialog.className = 'wide';
  dialog.replaceChildren(h('div', { className: 'labels', 'data-broken': '' },
    h('header', {}, h('h2', { id: 'dialog-title' }, 'Broken links'), h('button', { className: 'icon', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'))),
    h('ul', { className: 'rows' }, app.broken.slice(0, 300).map((one) => h('li', {}, h('span', { className: 'what' }, one.link, h('small', {}, BROKEN[one.kind] + ' · in ' + one.title + inVersion(one.path))), h('button', { 'aria-label': 'Go to ' + one.link + ' in ' + one.title, onclick: () => goToLink(one) }, 'Go to it'))))));
  if (!dialog.open) dialog.showModal();
  (dialog.querySelector('.rows button') ?? dialog.querySelector('button')).focus();
  return dialog;
}

/** A message of the server without the marks for code. */
const plainWords = (text) => text.replace(/`([^`]*)`/g, '“$1”');

/** Why a hook failed or can't run, in its own words. */
function hookDialog() {
  const dialog = $('dialog');
  const { hooks, message } = app.hooks;
  const failed = hooks.find((one) => one.failed);
  if (!message && !failed) return;
  dialog.className = 'wide';
  dialog.replaceChildren(h('div', { className: 'labels' },
    h('header', {}, h('h2', { id: 'dialog-title' }, message ? 'Commands of this site' : 'A command failed'), h('button', { className: 'icon', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'))),
    message ? null : h('p', {}, h('code', {}, failed.command)),
    h('pre', { className: 'output', tabIndex: 0 }, plainWords(message) || failed.output.trim() || 'It printed nothing.'),
    message ? null : h('footer', {}, h('button', { className: 'primary', onclick: rerunHooks }, 'Run again'))));
  if (!dialog.open) dialog.showModal();
  const output = dialog.querySelector('.output');
  output.scrollTop = output.scrollHeight;
  (dialog.querySelector('.primary') ?? output).focus();
}

async function rerunHooks() {
  $('dialog').close();
  try { await api('hooks', {}); app.asking = null; app.rerun = true; toast('Running the command again.'); } catch (error) { toast(error.message); }
}

/** Open the page of a link, and put the caret in it. */
async function goToLink({ path, link }) {
  $('dialog').close();
  if (app.doc?.path !== path) await app.open(path);
  if (app.doc?.path !== path || app.mode !== 'visual') return;
  const there = [...root.querySelectorAll('a[href], img[src]')].find((one) => (one.getAttribute('href') ?? one.getAttribute('src')) === link);
  if (!there) return;
  there.scrollIntoView({ block: 'center' });
  if (there.tagName === 'IMG' || !there.isContentEditable) return;
  frame.contentWindow.focus();
  there.closest('[contenteditable="true"]')?.focus({ preventScroll: true });
  selection().selectAllChildren(there);
  selection().collapseToStart();
}

/** What else goes with the pages at `paths`, in words: the links to them, and their translations, which go `along`. */
async function linksLost(paths) {
  const { from, languages } = await api('links', { paths });
  const along = languages.length > 0;
  return { along, text: [along ? (paths.length > 1 ? 'Their translations go along: ' : languages.length > 1 ? 'Its translations go along: ' : 'Its translation goes along: ') + languages.join(', ') + '.' : '', linksTo(from)].filter(Boolean).join(' ') };
}

/** A sentence about pages with links to what goes, or nothing when there are none. */
function linksTo(from) {
  if (!from.length) return '';
  const names = from.slice(0, 5).map((name) => '“' + name + '”').join(', ') + (from.length > 5 ? ' and ' + (from.length - 5) + ' more' : '');
  return from.length === 1 ? names + ' has a link that will lead nowhere.' : 'These pages have links that will lead nowhere: ' + names + '.';
}

/** Say what trashing a page breaks. Resolves to whether it may. */
function confirmBreaking(title, links) {
  return new Promise((done) => {
    ask('Move “' + title + '” to the trash?', [h('p', {}, links)], 'Move to trash', () => done(true));
    $('dialog').addEventListener('close', () => done(false), { once: true });
  });
}

async function trashDialog(restored = null, again = false) {
  const dialog = $('dialog');
  let items;
  try { ({ items } = await request('trash')); } catch (error) { return toast(error.message); }
  // It was closed in the meantime.
  if (again && !dialog.open) return restored ? toast('Restored “' + restored.title + '”.') : undefined;
  const when = (at) => { const date = new Date(at); return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-'); };
  const restore = async (item) => {
    try {
      const back = await api('restore', { path: item.from, from: item.path });
      app.forgetTrashed(item.path);
      await app.loadSite();
      return trashDialog({ title: item.title, path: back.path }, true);
    } catch (error) { toast(error.message); }
    return trashDialog(null, true);
  };
  dialog.className = 'wide';
  dialog.replaceChildren(h('div', { className: 'labels' },
    h('header', {}, h('h2', { id: 'dialog-title' }, 'Trash'), h('button', { className: 'icon', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'))),
    restored ? h('p', { className: 'restored', role: 'status' }, h('span', {}, 'Restored “' + restored.title + '”.'), h('button', { onclick: () => { dialog.close(); app.open(restored.path); } }, 'Open')) : null,
    items.length ? h('ul', { className: 'rows' }, items.slice(0, 300).map((item) => h('li', {}, h('span', { className: 'what' }, item.title, h('small', {}, (item.language ? item.language + ' · ' : '') + item.from + ' · ' + (when(item.at) === today() ? 'today' : dayOf(when(item.at))))), h('button', { 'aria-label': 'Restore ' + item.title, onclick: () => restore(item) }, 'Restore')))) : h('p', { className: 'muted' }, 'The trash is empty.'),
    items.length ? h('p', { className: 'muted' }, 'These files are in the folder .redpen-trash of the site. They are not part of the published site.') : null));
  if (!dialog.open) dialog.showModal();
  (dialog.querySelector('.restored button') ?? dialog.querySelector('.rows button') ?? dialog.querySelector('button')).focus();
}
