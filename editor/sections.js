// Arranging docs: the order of pages and sections, by mouse, keys, or menu, and changes to a section.

const docsIn = (slug) => app.site.docs.filter((doc) => doc.kind === 'doc' && doc.section === slug);
const isIndex = (path) => /(^|\/)index\.md$/.test(path);
/** The pages of a section that can change places. Its first page always stays first. */
const movableIn = (slug) => docsIn(slug).filter((doc) => !isIndex(doc.path)).map((doc) => doc.path);
/** Sections that can change places. The pages at the top level always come first. */
const movableSections = () => app.site.sections.map((section) => section.slug).filter(Boolean);
/** The place outside of every section, by the name it has in the page list. */
const topLevel = () => sectionName('') + ' (top level)';
const titleOf = (path) => app.site.docs.find((doc) => doc.path === path)?.title || 'Untitled';

/** Send a change to several files, show the result, and offer to undo it. */
async function arrange(action, body, message) {
  const open = app.doc?.path;
  let done;
  try { done = await app.send(action, body); } catch (error) {
    toast(error.message);
    return null;
  }
  if (!done) return null;
  const { own } = done;
  if (own && !app.doc) {
    drawDetails();
    welcome();
  }
  if (done.error) app.notice(done.error);
  toast(message(done), done.files.length ? { label: 'Undo', files: done.files, path: own ? open : null } : null);
  return done;
}

const linksNote = (done) => done.links ? ' ' + plural(done.links, 'link') + ' updated.' : '';

/** Put a page before another one, or at the end of a section. */
async function placePage(path, slug, before) {
  const pages = movableIn(slug).filter((other) => other !== path);
  const at = before ? pages.indexOf(before) : pages.length;
  pages.splice(at < 0 ? pages.length : at, 0, path);
  const from = app.site.docs.find((doc) => doc.path === path)?.section;
  if (from === slug && pages.join('\n') === movableIn(slug).join('\n')) return path;
  const title = titleOf(path);
  // Counted as the list shows them, with the first page of the section.
  const first = docsIn(slug).length - movableIn(slug).length;
  const done = await arrange('place', { path, section: slug, pages }, (result) => from === slug
    ? '“' + title + '” is now ' + (pages.indexOf(path) + 1 + first) + ' of ' + (pages.length + first) + '.'
    : 'Moved “' + title + '” to ' + sectionName(slug) + '.' + (result.renamed ? ' Its address got a number, because a page there has the same one.' : result.returned ? ' It has its old address again.' : '') + linksNote(result));
  return done?.path ?? null;
}

async function placeSection(slug, before) {
  const sections = movableSections().filter((other) => other !== slug);
  const at = before ? sections.indexOf(before) : sections.length;
  sections.splice(at < 0 ? sections.length : at, 0, slug);
  if (sections.join('\n') === movableSections().join('\n')) return slug;
  return arrange('section', { action: 'order', section: slug, sections }, () => '“' + sectionName(slug) + '” is now section ' + (sections.indexOf(slug) + 1) + ' of ' + sections.length + '.');
}

/** Move an entry of a list one place up or down. */
function step(list, item, by, place) {
  const at = list.indexOf(item);
  const to = at + by;
  if (at < 0 || to < 0 || to >= list.length) { say(at < 0 ? 'This one always comes first.' : by < 0 ? 'Already the first.' : 'Already the last.'); return null; }
  return place(by < 0 ? list[to] : list[to + 1]);
}
const stepPage = (path, by) => { const { section } = app.site.docs.find((doc) => doc.path === path); return step(movableIn(section), path, by, (before) => placePage(path, section, before)); };
const stepSection = (slug, by) => step(movableSections(), slug, by, (before) => placeSection(slug, before));

/** Alt+Shift+arrows on an entry of the page list. */
async function arrangeKey(event) {
  if (!event.altKey || !event.shiftKey || !/^Arrow(Up|Down)$/.test(event.key)) return false;
  const row = document.activeElement.closest('[data-page], [data-key^="doc/"]');
  if (!row) return false;
  event.preventDefault();
  const by = event.key === 'ArrowUp' ? -1 : 1;
  const { page: path, key: group } = row.dataset;
  if (path) await stepPage(path, by); else await stepSection(group.slice(4), by);
  focusRow(path ? (one) => one.dataset.page === path : (one) => one.dataset.key === group);
  return true;
}

function focusRow(wanted) {
  const row = [...$('tree').querySelectorAll('[data-page], [data-key]')].find(wanted);
  row?.focus();
  row?.scrollIntoView({ block: 'nearest' });
}

// ---- Dragging ------------------------------------------------------------

/** Start to drag a page or a section when the mouse moves. Fingers scroll; they use the menu. */
function dragRow(event) {
  const row = event.target.closest('[data-page], [data-key^="doc/"]');
  if (!row || event.button !== 0 || event.pointerType === 'touch' || $('filter').value.trim()) return;
  const path = row.dataset.page;
  const slug = row.dataset.key?.slice(4);
  if (path ? isIndex(path) : !slug) return;
  const tree = $('tree');
  const line = $('drop-line');
  const from = { x: event.clientX, y: event.clientY };
  let active = false;
  let target = null;
  let waiting = null;
  let last = from;
  let scroller = 0;
  const mark = (box, y) => { line.className = ''; line.hidden = false; line.style.cssText = 'left:' + (box.left + 4) + 'px;width:' + (box.width - 8) + 'px;top:' + (y - 1) + 'px'; };
  const into = (key) => { for (const one of tree.querySelectorAll('.into')) one.classList.remove('into'); if (key) key.classList.add('into'); };
  const aim = () => {
    target = null;
    line.hidden = true;
    into(null);
    const inside = tree.getBoundingClientRect();
    if (last.x < inside.left - 40 || last.x > inside.right + 40) return;
    const y = Math.max(inside.top + 2, Math.min(last.y, inside.bottom - 2));
    if (slug) {
      const heads = [...tree.querySelectorAll('[data-key^="doc/"]')].filter((head) => head.dataset.key !== 'doc/');
      const next = heads.find((head) => { const box = head.closest('section').getBoundingClientRect(); return y < box.top + box.height / 2; });
      const box = (next ?? heads.at(-1)).closest('section').getBoundingClientRect();
      target = { before: next?.dataset.key.slice(4) ?? null };
      mark(box, next ? box.top - 2 : box.bottom + 2);
      return;
    }
    const group = [...tree.querySelectorAll('section')].filter((one) => one.querySelector('[data-key^="doc/"]')).find((one) => { const box = one.getBoundingClientRect(); return y < box.bottom + 4; });
    if (!group || y < group.getBoundingClientRect().top - 8) return;
    const head = group.querySelector('[data-key]');
    const section = head.dataset.key.slice(4);
    const rows = [...group.querySelectorAll('[data-page]')].filter((one) => !isIndex(one.dataset.page));
    if (head.getAttribute('aria-expanded') !== 'true' || y < head.getBoundingClientRect().bottom - 4) {
      target = { section, before: null };
      into(head);
      // Resting on a closed section opens it.
      if (waiting?.section !== section) { clearTimeout(waiting?.timer); waiting = { section, timer: setTimeout(() => { if (active && target?.section === section) { visited.add('doc/' + section); drawTreeNow(); aim(); } }, 700) }; }
      return;
    }
    const next = rows.find((one) => { const box = one.getBoundingClientRect(); return y < box.top + box.height / 2; });
    if (next) {
      target = { section, before: next.dataset.page };
      mark(next.getBoundingClientRect(), next.getBoundingClientRect().top);
    } else {
      // Behind the last page that is shown, which is not always the last one there is.
      const all = movableIn(section);
      const end = rows.at(-1);
      target = { section, before: end ? all[all.indexOf(end.dataset.page) + 1] ?? null : null };
      const box = (end ?? [...group.querySelectorAll('[data-page]')].at(-1) ?? head).getBoundingClientRect();
      mark(box, box.bottom);
    }
  };
  const move = (now) => {
    last = { x: now.clientX, y: now.clientY };
    if (!active) {
      if (Math.hypot(last.x - from.x, last.y - from.y) < 5) return;
      active = true;
      document.body.classList.add('arranging');
      row.classList.add('dragged');
      const roll = () => {
        const box = tree.getBoundingClientRect();
        const by = last.y < box.top + 36 ? -8 : last.y > box.bottom - 36 ? 8 : 0;
        if (by) { tree.scrollTop += by; aim(); }
        scroller = requestAnimationFrame(roll);
      };
      scroller = requestAnimationFrame(roll);
    }
    aim();
  };
  const stop = (now) => {
    for (const [type, run] of [['pointermove', move], ['pointerup', stop], ['pointercancel', stop]]) removeEventListener(type, run);
    removeEventListener('keydown', cancel, true);
    cancelAnimationFrame(scroller);
    clearTimeout(waiting?.timer);
    document.body.classList.remove('arranging');
    line.hidden = true;
    into(null);
    row.classList.remove('dragged');
    if (!active) return;
    // The link under the mouse must not open.
    addEventListener('click', quiet, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', quiet, true), 0);
    if (now?.type !== 'pointerup' || !target) return;
    if (slug) placeSection(slug, target.before);
    else if (target.before !== path) placePage(path, target.section, target.before);
  };
  const quiet = (click) => { click.preventDefault(); click.stopPropagation(); };
  const cancel = (key) => { if (key.key === 'Escape' && active) { key.preventDefault(); key.stopPropagation(); target = null; stop(); } };
  addEventListener('pointermove', move);
  addEventListener('pointerup', stop);
  addEventListener('pointercancel', stop);
  addEventListener('keydown', cancel, true);
}

// ---- Section menu --------------------------------------------------------

function sectionMenu(slug, button) {
  const at = movableSections().indexOf(slug);
  const others = app.site.sections.filter((section) => section.slug !== slug);
  openMenu([
    { label: 'New page here', run: () => newDialog('doc', slug) },
    { label: 'Rename…', run: () => renameSection(slug) },
    ...(slug ? [
      at > 0 ? { label: 'Move up', hint: hintKey('Alt+Shift+↑'), run: () => stepSection(slug, -1) } : null,
      at < movableSections().length - 1 ? { label: 'Move down', hint: hintKey('Alt+Shift+↓'), run: () => stepSection(slug, 1) } : null,
      { label: 'Change address…', run: () => moveSection(slug) },
      others.length ? { label: 'Merge into…', run: () => mergeSection(slug) } : null,
      { label: 'Delete section…', danger: true, run: () => deleteSection(slug) },
    ].filter(Boolean) : []),
  ], button.getBoundingClientRect());
}

function renameSection(slug) {
  const old = sectionName(slug);
  const name = h('input', { type: 'text', required: true, value: old });
  ask('Rename section', [labelled('Name', name), h('p', { className: 'muted' }, 'The name in the sidebar. The address stays the same.')], 'Rename', () => {
    const title = name.value.trim();
    if (title && title !== old) arrange('section', { action: 'rename', section: slug, title }, () => 'Renamed “' + old + '” to “' + title + '”.');
  });
  name.select();
}

function moveSection(slug) {
  const pages = app.site.docs.filter((doc) => doc.kind === 'doc' && doc.path.startsWith(app.collection('doc') + '/' + slug + '/')).map((doc) => doc.path);
  const address = h('input', { type: 'text', required: true, spellcheck: false, value: slug });
  ask('Change address', [labelled('Address', address, h('small', {}, 'A slash puts it inside another section.')),
    h('p', { className: 'muted' }, 'The section and its ' + plural(pages.length, 'page') + ' move. Links between your pages are updated, and the old addresses lead to the new ones.')], 'Change', () => {
    const to = address.value.trim().toLowerCase().replace(/[^\p{L}\p{N}/]+/gu, '-').split('/').map((part) => part.replace(/^-+|-+$/g, '')).filter(Boolean).join('/');
    if (!to || to === slug) return undefined;
    if (docsIn(to).length) return 'There is already a section with this address. To join the two, use Merge.';
    arrange('section', { action: 'address', section: slug, to, pages }, (done) => 'Moved “' + sectionName(slug) + '” to ' + to + '.' + linksNote(done));
    return undefined;
  });
  address.select();
}

const CHOOSE = 'Choose where the pages go.';

/** Sections that can take the pages of another one, and what happens to names that both have. */
function targetChoice(slug) {
  const others = [...new Set(['', ...app.site.sections.map((section) => section.slug)])].filter((other) => other !== slug);
  const parent = slug.split('/').slice(0, -1).join('/');
  const select = h('select', { 'aria-label': 'Section', required: true }, parent ? null : h('option', { value: ' ', selected: true, disabled: true }, 'Choose a section'), others.map((other) => h('option', { value: other, selected: !!parent && other === parent }, other ? sectionName(other) : topLevel())));
  const note = h('p', { className: 'muted', role: 'status' });
  const name = (path) => isIndex(path) ? slug.split('/').at(-1) + '.md' : path.split('/').at(-1);
  const describe = () => {
    note.hidden = !select.selectedOptions[0] || select.value === ' ';
    if (note.hidden) return;
    const taken = new Set(movableIn(select.value).map(name));
    const clashes = docsIn(slug).filter((doc) => taken.has(name(doc.path))).length;
    const inside = app.site.sections.filter((section) => section.slug.startsWith(slug + '/')).map((section) => '“' + section.title + '”');
    note.textContent = 'The pages come after the ones that are already in ' + (select.value ? '“' + sectionName(select.value) + '”' : 'the top level') + '. Links are updated, and the old addresses lead to the new ones.'
      + (clashes ? ' ' + (clashes === 1 ? '1 page has the same address as a page there and gets a number at the end of it.' : clashes + ' pages have the same address as pages there. Each gets a number at the end of its address.') : '')
      + (inside.length ? ' ' + inside.join(', ') + (inside.length === 1 ? ' stays' : ' stay') + ' where ' + (inside.length === 1 ? 'it is.' : 'they are.') : '');
  };
  select.addEventListener('change', describe);
  describe();
  return { select, note };
}

const mergeInto = (slug, to, verb) => {
  const pages = docsIn(slug).map((doc) => doc.path);
  const old = sectionName(slug);
  const name = sectionName(to);
  return arrange('section', { action: 'merge', section: slug, to, pages }, (done) => verb + ' “' + old + '”. Its pages are in ' + name + ' now.' + linksNote(done));
};

function mergeSection(slug) {
  const { select, note } = targetChoice(slug);
  ask('Merge “' + sectionName(slug) + '”', [labelled('Into', select), note], 'Merge', () => {
    if (select.value === ' ' || !select.value && !select.selectedOptions[0]) return CHOOSE;
    mergeInto(slug, select.value, 'Merged');
    return undefined;
  });
}

function deleteSection(slug) {
  const pages = docsIn(slug).map((doc) => doc.path);
  const old = sectionName(slug);
  const { select, note } = targetChoice(slug);
  const keep = h('input', { type: 'radio', name: 'pages', checked: true });
  const drop = h('input', { type: 'radio', name: 'pages' });
  const links = h('p', { className: 'muted', hidden: true });
  let along = false;
  linksLost(pages).then((lost) => { links.textContent = lost.text; ({ along } = lost); show(); }, () => {});
  const show = () => { links.hidden = !drop.checked || !links.textContent; select.disabled = drop.checked; if (drop.checked) note.hidden = true; else select.dispatchEvent(new Event('change')); };
  keep.addEventListener('change', show);
  drop.addEventListener('change', show);
  ask('Delete “' + old + '”', [
    h('div', { className: 'choices', role: 'radiogroup', 'aria-label': 'Its pages' },
      h('label', {}, keep, h('span', {}, 'Move its ' + plural(pages.length, 'page') + ' to')), select, note,
      h('label', {}, drop, h('span', {}, 'Move ' + (pages.length === 1 ? 'its page' : 'all ' + pages.length + ' pages') + ' to the trash')), links),
  ], 'Delete section', () => {
    if (keep.checked && (select.value === ' ' || !select.selectedOptions[0])) return CHOOSE;
    if (keep.checked) mergeInto(slug, select.value, 'Deleted');
    else arrange('section', { action: 'trash', section: slug, pages, along }, () => 'Deleted “' + old + '”. Its pages are in the trash.');
    return undefined;
  }, { danger: true });
}
