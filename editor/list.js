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
      more: ' ' + doc.kind + (doc.draft ? ' drafts' : '') + (doc.date ? ' ' + doc.date + ' ' + MONTHS[Number(doc.date.slice(5, 7)) - 1]?.toLowerCase() : ''),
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

// ---- Filters -------------------------------------------------------------

/** Below this many pages the list is short enough to read. */
const FILTER_FROM = 30;
let filter = null;

function filters() {
  const { docs } = app.site;
  const years = [...new Set(docs.filter((doc) => doc.kind === 'post' && doc.date).map((doc) => doc.date.slice(0, 4)))].sort().reverse();
  return [
    { label: 'Drafts', keep: (doc) => doc.draft },
    { label: 'Posts', keep: (doc) => doc.kind === 'post' },
    { label: 'Pages', keep: (doc) => doc.kind === 'page' },
    { label: 'Docs', keep: (doc) => doc.kind === 'doc' },
    { label: 'Untagged posts', keep: (doc) => doc.kind === 'post' && !doc.tags.length },
    ...years.map((year) => ({ label: year, group: 'Year', keep: (doc) => doc.kind === 'post' && doc.date.startsWith(year) })),
  ].map((one) => ({ ...one, count: docs.filter(one.keep).length })).filter((one) => one.count && one.count < docs.length);
}

function setFilter(label) {
  filter = label;
  $('filter').value = '';
  drawTree();
  $('tree').scrollTop = 0;
  say(label ? label + ', ' + plural(filters().find((one) => one.label === label)?.count ?? 0, 'page') : 'All pages');
}

function drawFilter() {
  const offered = app.site.docs.length >= FILTER_FROM ? filters() : [];
  const chosen = offered.find((one) => one.label === filter);
  if (!chosen) filter = null;
  $('show').hidden = !offered.length;
  $('show').firstElementChild.textContent = chosen ? chosen.label : 'All pages';
  $('show').lastElementChild.textContent = String(chosen ? chosen.count : app.site.docs.length);
  return chosen;
}

const filterMenuItems = () => [
  { label: 'All pages', hint: String(app.site.docs.length), run: () => setFilter(null) },
  ...filters().map((one) => ({ label: one.label, group: one.group, hint: String(one.count), run: () => setFilter(one.label) })),
];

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

function pageRow(doc, similar) {
  return h('a', {
    href: linkOf(doc.path), className: 'page' + (doc.draft ? ' draft' : '') + (similar ? ' full' : ''),
    'aria-current': app.doc?.path === doc.path ? 'page' : undefined, title: doc.path,
    'data-page': doc.kind === 'doc' ? doc.path : undefined, 'aria-keyshortcuts': doc.kind === 'doc' && !isIndex(doc.path) ? 'Alt+Shift+ArrowUp Alt+Shift+ArrowDown' : undefined,
  }, h('span', {}, doc.title || 'Untitled', similar && doc.date ? h('small', {}, dayOf(doc.date)) : null), doc.draft ? h('small', {}, 'Draft') : null);
}

function resultRow(doc) {
  return h('a', { href: linkOf(doc.path), className: 'page full', 'aria-current': app.doc?.path === doc.path ? 'page' : undefined, title: doc.path },
    h('span', {}, doc.title || 'Untitled', h('small', {}, placeOf(doc) + (doc.draft ? ' · Draft' : ''))));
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
  const more = slug === null ? null : h('button', { className: 'icon options', 'aria-label': 'Change section ' + label, title: 'Change section', 'aria-haspopup': 'menu', onclick: (event) => sectionMenu(slug, event.currentTarget) }, icon('more'));
  // The first page speaks for the section: without it only the pages are published.
  const draft = slug && entries.some((doc) => isIndex(doc.path) && doc.draft);
  return h('section', { className: shown ? '' : 'closed' }, h('div', { className: 'head' }, h('button', { className: 'group', 'aria-expanded': String(shown), onclick: () => {
    visited.delete(key);
    chosenGroups[key] = !shown;
    localStorage.setItem('redpen.groups', JSON.stringify(chosenGroups));
    drawTree();
    [...$('tree').querySelectorAll('.group')].find((button) => button.dataset.key === key)?.focus();
  }, 'data-key': key, 'aria-keyshortcuts': slug ? 'Alt+Shift+ArrowUp Alt+Shift+ArrowDown' : undefined }, h('span', {}, label), draft ? h('small', {}, 'Draft') : null, h('small', {}, String(entries.length))), more), ...(shown ? draw(entries) : []));
}

/** Posts under their years, or under months when they are all from one year. */
function postGroups(posts) {
  const years = new Set(posts.map((doc) => doc.date.slice(0, 4)));
  const size = years.size > 1 ? 4 : 7;
  const parts = new Map();
  for (const doc of posts) { const part = doc.date.slice(0, size); if (!parts.has(part)) parts.set(part, []); parts.get(part).push(doc); }
  return [...parts].map(([part, docs], i) => {
    const similar = similarTitles(docs);
    const key = 'post/' + part;
    if (docs.some((doc) => doc.path === app.doc?.path) && scrolledTo !== app.doc.path) visited.add(key);
    return pageGroup(key, !part ? 'No date' : size === 4 ? part : MONTHS[Number(part.slice(5)) - 1] + ' ' + part.slice(0, 4), docs, i === 0, (all) => firstOf(key, all, (doc) => pageRow(doc, similar(doc))));
  });
}

/** The newest posts, the open one with its neighbors, and the way to all of them. */
function recentPosts(posts) {
  const similar = similarTitles(posts.slice(0, RECENT_POSTS));
  const at = posts.findIndex((doc) => doc.path === app.doc?.path);
  const near = at >= RECENT_POSTS ? [h('p', { className: 'gap', 'aria-hidden': 'true' }, '⋯'), ...posts.slice(Math.max(RECENT_POSTS, at - 1), at + 2).map((doc) => pageRow(doc, true))] : [];
  return [...posts.slice(0, RECENT_POSTS).map((doc) => pageRow(doc, similar(doc))), ...near,
    h('button', { className: 'quiet more', onclick: () => { setFilter('Posts'); $('show').focus(); } }, 'All ' + posts.length + ' posts')];
}

function drawTree() {
  const chosen = drawFilter();
  const query = $('filter').value.trim();
  const tree = $('tree');
  const scroll = tree.scrollTop;
  const moved = app.doc && scrolledTo !== app.doc.path;
  let parts;
  if (query) {
    const found = findPages(query, chosen?.keep);
    parts = [h('section', {}, ...firstOf('found', found, resultRow))];
    if (!found.length) {
      const elsewhere = chosen ? findPages(query).length : 0;
      parts = [h('p', { className: 'muted' }, 'No page matches “' + query + '”' + (chosen ? ' in ' + chosen.label + '.' : '.')),
        elsewhere ? h('button', { className: 'quiet', onclick: () => { filter = null; drawTree(); $('filter').focus(); } }, 'Show ' + plural(elsewhere, 'other match', 'other matches')) : null];
    }
    say(plural(found.length, 'page') + ' found');
  } else {
    const docs = chosen ? app.site.docs.filter(chosen.keep) : app.site.docs;
    if (moved) visited.add(groupOf(app.site.docs.find((doc) => doc.path === app.doc.path) ?? { kind: '' }));
    const posts = docs.filter((doc) => doc.kind === 'post');
    const pages = docs.filter((doc) => doc.kind === 'page');
    const manuals = docs.filter((doc) => doc.kind === 'doc');
    const onlyPosts = posts.length === docs.length;
    const plain = (key) => (entries) => { const similar = similarTitles(entries); return firstOf(key, entries, (doc) => pageRow(doc, similar(doc))); };
    parts = [
      ...(!posts.length ? [] : chosen && onlyPosts && posts.length > FLAT_POSTS ? postGroups(posts)
        : [pageGroup('post', 'Posts', posts, true, !chosen && posts.length > FILTER_FROM ? recentPosts : plain('post'))]),
      pages.length ? pageGroup('page', 'Pages', pages, true, plain('page')) : null,
      ...[...new Set(manuals.map((doc) => doc.section))].map((slug) => pageGroup('doc/' + slug, sectionName(slug), manuals.filter((doc) => doc.section === slug), manuals.length <= OPEN_DOCS, plain('doc/' + slug))),
    ];
    if (!docs.length) parts = [h('p', { className: 'muted' }, 'No pages yet.')];
  }
  tree.replaceChildren(...parts.filter(Boolean));
  tree.scrollTop = scroll;
  if (moved && !query) {
    scrolledTo = app.doc.path;
    showInList();
  }
  if (!app.doc) scrolledTo = null;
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
  $('undo').hidden = $('redo').hidden = true;
  const { docs, recent } = app.site;
  const drafts = docs.filter((doc) => doc.draft);
  const edited = recent.map((path) => docs.find((doc) => doc.path === path)).filter((doc) => doc && !doc.draft).slice(0, 6);
  const list = (label, entries, more) => entries.length ? h('div', {}, h('h2', {}, label), ...entries.map((doc) => h('a', { href: linkOf(doc.path) }, doc.title || 'Untitled')), more) : null;
  box.replaceChildren(...[
    h('div', {}, h('h1', {}, app.site.title), docs.length ? null : h('p', { className: 'muted' }, 'This site has no pages yet.'), h('p', {}, h('button', { className: 'primary', onclick: () => newDialog() }, docs.length ? 'Write something new' : 'Write the first page'))),
    list('Drafts', drafts.slice(0, 6), drafts.length > 6 && docs.length >= FILTER_FROM ? h('button', { className: 'quiet', onclick: () => { document.body.classList.remove('no-sidebar'); setFilter('Drafts'); $('show').focus(); } }, 'All ' + drafts.length + ' drafts') : null),
    list('Last edited', edited)].filter(Boolean));
}

// ---- Trash ---------------------------------------------------------------

async function trashDialog() {
  const dialog = $('dialog');
  let items;
  try { ({ items } = await request('trash')); } catch (error) { return toast(error.message); }
  const when = (at) => { const date = new Date(at); return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-'); };
  const restore = async (item) => {
    try {
      const back = await api('restore', { path: item.from, from: item.path });
      await app.loadSite();
      toast('Restored “' + item.title + '”', { label: 'Open', run: () => { dialog.close(); app.open(back.path); } });
    } catch (error) { toast(error.message); }
    return trashDialog();
  };
  dialog.className = 'wide';
  dialog.replaceChildren(h('div', { className: 'labels' },
    h('header', {}, h('h2', { id: 'dialog-title' }, 'Trash'), h('button', { className: 'icon', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'))),
    items.length ? h('ul', { className: 'rows' }, items.slice(0, 300).map((item) => h('li', {}, h('span', { className: 'what' }, item.title, h('small', {}, item.from + ' · ' + (when(item.at) === today() ? 'today' : dayOf(when(item.at))))), h('button', { 'aria-label': 'Restore ' + item.title, onclick: () => restore(item) }, 'Restore')))) : h('p', { className: 'muted' }, 'The trash is empty.'),
    items.length ? h('p', { className: 'muted' }, 'These files are in the folder .redpen-trash of the site. They are not part of the published site.') : null));
  if (!dialog.open) dialog.showModal();
  (dialog.querySelector('.rows button') ?? dialog.querySelector('button')).focus();
}
