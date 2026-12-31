// Changing several pages at once: selecting them in the page list, and what can be done with them.

/** Paths of the selected pages. Null when the bar opens pages as usual and there is no wide list. */
let chosenPages = null;
/** The box that was clicked last. Shift selects everything up to the next one. */
let lastChosen = null;
/** Whether the rows of the bar have boxes. The wide list always has them. */
const choosing = () => !!chosenPages && !app.listing;
/** Changes to more pages than this ask first. */
const MANY = 5;
/** Pages that were selected with all others of the wide list, so nobody expects to see each of them. Another list or filter starts anew. */
let takenAll = new Set();
/** The pages the list is about now, also those behind a "Show more" button. */
let inList = [];

function startChoosing(path) {
  chosenPages = new Set(path ? [path] : []);
  lastChosen = path ?? null;
  drawTree();
  const boxes = boxesNow();
  const near = path ?? app.doc?.path;
  (boxes.find((box) => box.value === near) ?? boxes[0])?.focus();
  say('Select pages. Escape ends the selection.');
}

/** Where the keyboard goes when what it was on is gone from the wide list. */
const aboveRows = () => listed.every.disabled ? listed.input : listed.every;

function stopChoosing() {
  if (app.listing) {
    chosenPages.clear();
    markChosen();
    // The button that was pressed is gone.
    if (document.activeElement === document.body) aboveRows().focus({ preventScroll: true });
    return;
  }
  chosenPages = null;
  drawTree();
  ($('tree').querySelector('[aria-current]') ?? $('filter')).focus();
}

/** The boxes of the list that is used for selecting. */
const boxesNow = () => [...(app.listing ? listed.table : $('tree')).querySelectorAll('input[value]:not([name])')];

/** A box that selects a page, and with Shift all up to the one that was clicked before. */
function choiceBox(doc, label) {
  return h('input', { type: 'checkbox', value: doc.path, 'aria-label': label, checked: chosenPages.has(doc.path), onclick: (event) => {
    const { value: path, checked } = event.target;
    const boxes = boxesNow();
    const from = event.shiftKey ? boxes.findIndex((box) => box.value === lastChosen) : -1;
    const to = boxes.indexOf(event.target);
    for (const box of from < 0 ? [event.target] : boxes.slice(Math.min(from, to), Math.max(from, to) + 1)) {
      box.checked = checked;
      if (checked) chosenPages.add(box.value); else chosenPages.delete(box.value);
    }
    lastChosen = path;
    if (app.listing) markChosen(); else drawChoice();
  } });
}

/** A row of the bar with a box to check. */
const choiceRow = (doc, className, ...content) => h('label', { className, title: doc.path }, choiceBox(doc), ...content);

/** Selected pages without a row in the bar now, because of a search or in a closed group, or in the wide list, because of a filter or below its last row. */
const awayFrom = (docs) => { const shown = new Set([...boxesNow().map((box) => box.value), ...(app.listing ? inList.map((doc) => doc.path).filter((path) => takenAll.has(path)) : [])]); return docs.filter((doc) => !shown.has(doc.path)); };

/** What can be done with the selection, in the place of the buttons under the list. */
function drawChoice() {
  $('selection').hidden = !choosing();
  $('selection').nextElementSibling.classList.toggle('away', choosing());
  if (!chosenPages || app.listing && !listed) return;
  const bar = app.listing ? listed.bar : $('selection');
  const there = new Map(app.site.docs.map((doc) => [doc.path, doc]));
  for (const path of chosenPages) if (!there.has(path)) chosenPages.delete(path);
  for (const path of takenAll) if (!chosenPages.has(path)) takenAll.delete(path);
  const docs = [...chosenPages].map((path) => there.get(path));
  const drafts = docs.filter((doc) => doc.draft).length;
  const away = awayFrom(docs).length;
  const rest = inList.filter((doc) => !chosenPages.has(doc.path)).length;
  const focused = bar.contains(document.activeElement) ? document.activeElement.name : null;
  const action = (name, label, count, run, className = '') => h('button', { type: 'button', name, className, disabled: !count, onclick: run }, label);
  // A search in the text ends with the best results, so there can be more pages than these.
  const some = !!$('filter').value.trim();
  const actions = [action('add', 'Add tags…', docs.length, () => addTags(docs)), action('remove', 'Remove tags…', docs.some((doc) => doc.tags.length), () => removeTags(docs)),
    action('publish', 'Publish', drafts, () => confirmMany('publish', docs.filter((doc) => doc.draft))), action('unpublish', 'Unpublish', docs.length - drafts, () => confirmMany('unpublish', docs.filter((doc) => !doc.draft))),
    action('trash', 'Move to trash', docs.length, () => confirmMany('trash', docs), 'danger')];
  if (app.listing) bar.replaceChildren(
    h('div', { role: 'status' }, docs.length ? h('strong', {}, docs.length + ' selected') : h('span', { className: 'muted' }, listed.count < listed.total ? listed.count + ' of ' + listed.total : plural(listed.count, nounOf())), docs.length && away ? h('small', {}, away + ' not shown in the list') : null),
    ...(docs.length ? [h('button', { type: 'button', name: 'done', className: 'quiet', onclick: stopChoosing }, 'Select none'), ...actions] : []));
  else bar.replaceChildren(
    h('div', { className: 'row' }, h('div', { role: 'status' }, h('strong', {}, docs.length ? docs.length + ' selected' : 'Select pages'), away ? h('small', {}, away + ' not shown in the list') : docs.length === 1 && inList.length > 2 && matchMedia('(hover: hover)').matches ? h('small', {}, 'Shift+click selects a range') : null), h('button', { type: 'button', name: 'done', className: 'quiet', onclick: stopChoosing }, 'Done')),
    h('button', { type: 'button', name: 'all', className: 'quiet wide', disabled: !inList.length, onclick: () => {
      if (rest) for (const doc of inList) chosenPages.add(doc.path); else chosenPages.clear();
      for (const box of boxesNow()) box.checked = chosenPages.has(box.value);
      drawChoice();
    } }, rest ? (some ? 'Select these ' : 'Select all ') + inList.length : 'Select none'),
    h('div', { className: 'moves' }, ...actions));
  if (focused) (bar.querySelector('[name="' + focused + '"]:not(:disabled)') ?? bar.querySelector('[name="done"]') ?? aboveRows()).focus({ preventScroll: true });
}

const CHANGED = {
  tags: (count) => 'Changed the tags of ' + count + '.',
  trash: (count) => 'Moved ' + count + ' to the trash.',
  publish: (count) => ['Published ' + count + '. ', ...ONLINE(count.startsWith('1 ') ? 'It goes' : 'They go')],
  unpublish: (count) => 'Made drafts of ' + count + '.',
};

/** The names of selected pages that are out of sight. Nothing happens to them unseen. */
function awayNote(docs) {
  const away = awayFrom(docs);
  if (!away.length) return null;
  const names = away.slice(0, 8).map((doc) => h('li', {}, doc.title || 'Untitled'));
  if (away.length > names.length) names.push(h('li', {}, 'and ' + (away.length - names.length) + ' more'));
  return h('div', { className: 'muted' }, h('p', {}, (away.length === 1 ? '1 of the pages is' : away.length + ' of the pages are') + ' not shown in the list now:'), h('ul', {}, names));
}

async function confirmMany(action, docs) {
  const note = awayNote(docs);
  let lost = { text: '', along: false };
  if (action === 'trash') try { lost = await linksLost(docs.map((doc) => doc.path)); } catch (error) { return toast(error.message); }
  const more = lost.along ? { along: true } : {};
  if (!note && !lost.text && docs.length <= MANY) return changeMany(action, docs);
  const count = plural(docs.length, 'page');
  const label = { trash: 'Move ' + count + ' to the trash', publish: 'Publish ' + count, unpublish: 'Unpublish ' + count }[action];
  return ask(label + '?', [lost.text && h('p', {}, lost.text), note].filter(Boolean), label, () => () => { changeMany(action, docs, more); }, { danger: action === 'trash' });
}

async function changeMany(action, docs, more = {}) {
  // Hundreds of files take a moment.
  let note = null;
  const waiting = setTimeout(() => { note = toast('Changing ' + plural(docs.length, 'page') + '…', null, true); }, 400);
  const done = await arrange('many', { action, paths: docs.map((doc) => doc.path), today: today(), ...more }, (result) => result.files.length ? CHANGED[action](plural(more.along ? docs.length : result.files.length, 'page')) : 'Nothing to change.');
  clearTimeout(waiting);
  note?.remove();
  // The list may show other pages after this, so what comes next starts with a new selection.
  if (done?.files.length && action === 'trash') endSearch();
  if (done?.files.length && chosenPages) stopChoosing();
}

function addTags(docs) {
  let add = [];
  ask('Add tags to ' + plural(docs.length, 'page'), [grouped('Tags', chips('Tags to add', [], valuesOf('tags'), (names) => { add = names; })), awayNote(docs)].filter(Boolean), 'Add tags',
    () => add.length ? () => { changeMany('tags', docs, { add }); } : 'Write a tag first.');
}

function removeTags(docs) {
  const counts = new Map();
  for (const doc of docs) for (const tag of doc.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const boxes = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, count]) => h('label', {}, h('input', { type: 'checkbox', value: tag }), h('span', {}, tag), h('small', {}, plural(count, 'page'))));
  ask('Remove tags from ' + plural(docs.length, 'page'), [h('div', { className: 'choices long', role: 'group', 'aria-label': 'Tags' }, boxes), awayNote(docs)].filter(Boolean), 'Remove tags', () => {
    const remove = boxes.map((label) => label.firstChild).filter((box) => box.checked).map((box) => box.value);
    return remove.length ? () => { changeMany('tags', docs, { remove }); } : 'Select a tag first.';
  });
}
