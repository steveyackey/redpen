// Everything around the page: details, block settings, menus and dialogs.

const $ = (id) => document.getElementById(id);

/** An element with properties, listeners (on...) and children. */
function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    // Whether each letter is stored, and not only what is there on leaving the field.
    if (name === 'oninput') element.stored = true;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name in element && name !== 'list' && name !== 'form') element[name] = value;
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

const ICONS = {
  plus: 'M8 3v10M3 8h10',
  more: 'M3.5 8v.01M8 8v.01M12.5 8v.01',
  grip: 'M6 4v.01M10 4v.01M6 8v.01M10 8v.01M6 12v.01M10 12v.01',
  sidebar: 'M2.5 3.5h11v9h-11zM6 3.5v9',
  details: 'M2.5 3.5h11v9h-11zM10 3.5v9',
  undo: 'M5.5 3 3 5.5 5.5 8M3 5.5h6a3.75 3.75 0 0 1 0 7.5H6',
  redo: 'M10.5 3 13 5.5 10.5 8M13 5.5H7a3.75 3.75 0 0 0 0 7.5h3',
  link: 'M6.5 9.5l3-3M7 4.5l1.2-1.2a2.8 2.8 0 0 1 4 4L11 8.5M9 11.5l-1.2 1.2a2.8 2.8 0 0 1-4-4L5 7.5',
  close: 'M4 4l8 8M12 4l-8 8',
  search: 'M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M10.25 10.25 13.5 13.5',
  tag: 'M2.5 3v4.5l6 6 5-5-6-6H3a.5.5 0 0 0-.5.5M5.5 5.5v.01',
  trash: 'M3 4.5h10M6 4.5v-2h4v2M4.25 4.5l.5 9h6.5l.5-9M7 7v4M9 7v4',
  branch: 'M4.5 5v6M4.5 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M4.5 14a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M11.5 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M11.5 6.5c0 2.5-7 1.5-7 4.5',
  view: 'M7 3.5H3.5v9h9V9M9.5 3h3.5v3.5M13 3 7.5 8.5',
  code: 'M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5',
};

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  if (name === 'grip' || name === 'more') path.setAttribute('stroke-width', '2.2');
  svg.append(path);
  return svg;
}

const words = (name) => name === 'seo_title' ? 'Title in search results' : name.charAt(0).toUpperCase() + name.slice(1).replace(/[_-]+/g, ' ');
const plural = (count, one, many = one + 's') => count + ' ' + (count === 1 ? one : many);

/** A message under the page. One that `stays` is there until it is removed. */
/** Changes to several files that Undo can go back through. */
const CHANGES_KEPT = 20;

function toast(message, action, stays = false) {
  const note = h('div', { className: 'toast' }, h('span', {}, ...[message].flat()));
  // Only the last change offers to be undone; an older one may rest on what it changed.
  if (action) for (const other of [...$('toasts').children]) if (other.querySelector('button')) other.remove();
  let latest = null;
  if (action?.files) {
    // The Undo above the page keeps it after the message is gone.
    latest = { message: note.textContent.replace(/\.$/, ''), files: action.files, path: action.path, after: action.after, note, at: Date.now() };
    app.changes.push(latest);
    if (app.changes.length > CHANGES_KEPT) app.changes.shift();
    app.undone.length = 0;
    drawUndo();
  }
  if (action) note.append(h('button', { onclick: () => {
    note.remove();
    if (!latest) action.run(); else if (app.changes.at(-1) === latest && !app.blocked) app.goBack();
  } }, action.label));
  $('toasts').append(note);
  // It stays while someone reads it or is about to press the button.
  let timer;
  const wait = () => { clearTimeout(timer); if (!stays) timer = setTimeout(() => note.remove(), action ? 9000 : 4000); };
  for (const type of ['pointerenter', 'focusin']) note.addEventListener(type, () => clearTimeout(timer));
  for (const type of ['pointerleave', 'focusout']) note.addEventListener(type, wait);
  wait();
  return note;
}

// ---- Menu ----------------------------------------------------------------

/** Tell people who use a screen reader what changed on the screen. */
function say(message) { if ($('said').textContent !== message) $('said').textContent = message; }

/** The open menu: {items, shown, at, from, onPick, onClose}. `from` is the button that opened it, or the field that searches it. */
let menu = null;

/** Open a list of {label, hint, group, run, danger} next to a rectangle. */
function openMenu(items, box, options = {}) {
  closeMenu();
  menu = { items, shown: items.filter((item) => !item.last), at: 0, ...options };
  menu.box = box;
  const from = document.activeElement;
  if (from?.matches('button, input')) {
    menu.from = from;
    from.setAttribute('aria-expanded', 'true');
    from.setAttribute('aria-controls', 'menu');
  }
  menu.takesFocus = !!from?.matches('button');
  $('menu').className = options.full ? 'full' : '';
  $('menu').setAttribute('role', menu.takesFocus ? 'menu' : 'listbox');
  $('menu').hidden = false;
  drawMenu();
}

function filterMenu(query) {
  const wanted = query.toLowerCase();
  const score = (item) => {
    const label = item.label.toLowerCase();
    // The files of the site show up below the rest, once their name is typed.
    if (item.last) return wanted.length > 1 && label.includes(wanted) ? 2.5 : 3;
    if (label === wanted) return -1;
    if (label.startsWith(wanted)) return 0;
    if (label.split(/\s+/).some((word) => word.startsWith(wanted))) return 1;
    return (label + ' ' + (item.words ?? '') + ' ' + (item.hint ?? '')).toLowerCase().includes(wanted) ? 2 : 3;
  };
  let files = 5;
  menu.shown = menu.items.filter((item) => score(item) < 3 && (!item.last || files-- > 0)).sort((a, b) => wanted ? score(a) - score(b) : 0);
  menu.at = 0;
  menu.query = wanted;
  drawMenu();
}

function drawMenu() {
  const list = $('menu');
  let group;
  list.replaceChildren(...menu.shown.flatMap((item, i) => {
    const heading = item.group !== group && !menu.query ? h('div', { className: 'group' }, item.group ?? '') : null;
    group = item.group;
    return [heading, h('button', {
      role: menu.takesFocus ? 'menuitem' : 'option', id: 'menu-' + i, tabIndex: -1, className: item.danger ? 'danger' : '',
      onmousedown: (event) => event.preventDefault(),
      onmousemove: () => { if (menu.at !== i) { menu.at = i; markMenu(); } },
      onclick: () => pickMenu(i),
    }, h('span', {}, item.label), item.hint ? h('small', {}, item.hint) : null)].filter(Boolean);
  }));
  if (!menu.shown.length) list.append(h('p', {}, menu.empty ?? 'Nothing matches'));
  const { innerWidth, innerHeight } = window;
  const { width, height } = list.getBoundingClientRect();
  const below = menu.box.bottom + 6 + height < innerHeight || menu.box.top < height + 6;
  list.style.left = Math.max(8, Math.min(menu.box.left, innerWidth - width - 8)) + 'px';
  list.style.top = Math.max(8, below ? Math.min(menu.box.bottom + 6, innerHeight - height - 8) : menu.box.top - height - 6) + 'px';
  markMenu();
}

function markMenu() {
  [...$('menu').querySelectorAll('button')].forEach((button, i) => {
    button.classList.toggle('at', i === menu.at);
    if (!menu.takesFocus) button.setAttribute('aria-selected', String(i === menu.at));
    if (i !== menu.at) return;
    button.scrollIntoView({ block: 'nearest' });
    if (menu.takesFocus) button.focus();
    else if (menu.from) menu.from.setAttribute('aria-activedescendant', button.id);
    // The caret is in the page, another document, so the choice is said instead.
    else say(menu.shown[i].label + ', ' + (i + 1) + ' of ' + menu.shown.length);
  });
}

function pickMenu(i) {
  const item = menu?.shown[i];
  if (!item) return;
  const { onPick } = menu;
  closeMenu(true);
  onPick?.(item);
  item.run?.();
}

function closeMenu(quiet = false) {
  if (!menu) return;
  const { onClose, from, takesFocus } = menu;
  const inside = $('menu').contains(document.activeElement);
  menu = null;
  $('menu').hidden = true;
  from?.removeAttribute('aria-activedescendant');
  from?.setAttribute('aria-expanded', 'false');
  if (takesFocus && inside && from.isConnected) from.focus();
  if (!quiet) onClose?.();
}

/** Keys while a menu is open. Returns whether the key was used. */
function menuKey(event) {
  if (!menu) return false;
  const count = menu.shown.length;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    menu.at = count ? (menu.at + (event.key === 'ArrowDown' ? 1 : count - 1)) % count : 0;
    markMenu();
  } else if ((event.key === 'Enter' || event.key === 'Tab') && count) {
    pickMenu(menu.at);
  } else if (event.key === 'Escape') {
    closeMenu();
  } else {
    return false;
  }
  event.preventDefault();
  return true;
}

// ---- Form fields ---------------------------------------------------------

let listCount = 0;

/** An input that offers known values. */
function suggestInput(props, values) {
  const id = 'values-' + listCount++;
  return [h('input', { type: 'text', autocomplete: 'off', list: id, ...props }), h('datalist', { id }, values.map((value) => h('option', { value })))];
}

/** Chips for a list of labels. A comma ends one, unless one of `allowed` goes on after it, or they are `names`. */
function chips(label, values, known, onChange, allowed = [], names = false) {
  const box = h('div', { className: 'chips' });
  const same = (one, other) => one.toLowerCase() === other.toLowerCase();
  const goesOn = (text) => names || allowed.some((one) => one.toLowerCase().startsWith(text.trimStart().toLowerCase() + ','));
  const draw = (focus) => {
    const [input, list] = suggestInput({ 'aria-label': 'Add to ' + label.toLowerCase(), placeholder: values.length ? '' : 'Add' }, known.filter((name) => !values.includes(name)));
    const add = (stay) => {
      const typed = input.value.trim();
      const whole = names || allowed.some((one) => same(one, typed));
      const added = (whole ? [typed] : typed.split(',')).map((name) => name.trim()).filter(Boolean);
      if (!added.length) return;
      // Take the spelling the site already uses. How a person writes their name is up to the writer.
      const fresh = added.map((name) => (names ? allowed : known).find((other) => same(other, name)) ?? name).filter((name) => !values.includes(name));
      values = [...values, ...fresh];
      onChange(values);
      draw(stay);
    };
    const remove = (at) => { values = values.filter((_, i) => i !== at); onChange(values); draw(true); };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || (event.key === ',' && !goesOn(input.value))) { event.preventDefault(); add(true); }
      if (event.key === 'Backspace' && !input.value && values.length) remove(values.length - 1);
    });
    input.addEventListener('input', (event) => { if (!event.inputType || event.inputType === 'insertReplacementText') add(true); });
    // Whoever leaves the field is somewhere else by now.
    input.addEventListener('change', () => add(false));
    box.replaceChildren(...values.map((name, i) => h('span', { className: 'chip' }, name, h('button', { type: 'button', 'aria-label': 'Remove ' + name, onclick: () => remove(i) }, icon('close')))), input, list);
    if (focus) input.focus();
  };
  draw(false);
  return box;
}

const labelled = (label, ...control) => h('label', { className: 'field' }, h('span', {}, label), ...control);
const grouped = (label, ...control) => h('div', { className: 'field', role: 'group', 'aria-label': label }, h('span', {}, label), ...control);

function toggle(label, on, onChange) {
  return h('label', { className: 'toggle' }, h('span', {}, label), h('input', { type: 'checkbox', checked: on, onchange: (event) => onChange(event.target.checked) }));
}

/** What `post_fields` in site.yaml says about the page that is open. */
const postFields = () => app.doc?.kind === 'post' ? app.site.post_fields : [];

/** The values that site.yaml allows for a field, or none. */
const allowedOf = (field) => postFields().find(({ name }) => name === field)?.values ?? [];

/** Known values of a field: those that are allowed, or else those across the site. */
const valuesOf = (field) => {
  const allowed = allowedOf(field);
  if (allowed.length) return allowed;
  return [...new Set([...(field === 'author' ? app.site.authors : []), ...(app.site.fields[field]?.values ?? []).map((value) => value.name)])];
};

/** What is wrong with each field of `post_fields`, as `redpen check` sees it. */
function fieldProblems() {
  const { fields } = app.doc;
  const there = (value) => Array.isArray(value) ? value.some(there) : value !== null && typeof value === 'object' ? Object.keys(value).length > 0 : value !== undefined && value !== null && String(value).trim() !== '';
  return postFields().map(({ name, required, values }) => {
    const value = name === 'tags' ? [fields.tags, fields.tag].flat() : name === 'description' ? fields.description || fields.summary : fields[name];
    const given = [value].flat().map((one) => (one !== null && typeof one === 'object' ? one.name : one) ?? '');
    // The same rule as `is_allowed` in post_fields.blood: a number counts as such, so 2.5 is 2.50.
    const fits = (one) => values.includes(String(one).trim()) || (typeof one === 'number' && values.some((other) => /^-?\d+(\.\d+)?$/.test(other) && Number(other) === one));
    const wrong = values.length ? given.filter((one) => String(one).trim() && !fits(one)) : [];
    return { name, missing: required && !there(value), wrong };
  });
}

/** Say below a field what is wrong with it. That stops nobody from saving or publishing. */
function markFields() {
  for (const { name, missing, wrong } of fieldProblems()) {
    const control = $('details').querySelector('[data-field="' + CSS.escape(name) + '"]');
    if (!control) continue;
    let mark = control.querySelector('.needs');
    if (!mark) control.append(mark = h('small', { className: 'needs' }));
    mark.textContent = missing ? 'Missing. Every post needs it' : wrong.length ? '“' + wrong.join('”, “') + '” is not one of the choices' : '';
    mark.hidden = !mark.textContent;
  }
}

// ---- Details -------------------------------------------------------------

const SHOWN_FIELDS = ['title', 'description', 'summary', 'date', 'draft', 'tags', 'tag', 'categories', 'series', 'series_order', 'slug', 'order', 'sidebar_label', 'aliases'];
/** Fields redpen understands, offered under "Add a field". */
const KNOWN_FIELDS = { categories: 'list', series: 'text', updated: 'date', image: 'image', author: 'text', seo_title: 'text', excerpt: 'lines', template: 'text', toc: 'toggle', hidden: 'toggle', search: 'toggle', sidebar: 'toggle', section_title: 'text', section_order: 'number' };

/** Safari tells that a typed date changed only when the field is left. A year that is being typed is no date yet. */
const dateEvents = (set) => ({
  oninput: ({ target }) => { if (/^[12]\d{3}-/.test(target.value)) set(target.value); },
  onchange: ({ target }) => set(target.value || null),
});

function drawDetails() {
  const panel = $('details');
  const { doc } = app;
  // The browser tells that a field changed when it goes, and by now its page may be another one.
  stale = drawnFor !== doc?.path;
  drawnFor = doc?.path;
  try { drawAll(panel, doc); } finally { stale = false; }
  if (app.waits) setTimeout(() => app.left());
}

let drawnFor;
let stale = false;
$('details').addEventListener('change', (event) => { if (stale) event.stopPropagation(); }, true);

const sidebarName = (text) => labelled('Sidebar name', h('input', { type: 'text', value: text('sidebar_label'), placeholder: text('title'), onchange: (event) => app.set('sidebar_label', event.target.value || null) }));

function drawAll(panel, doc) {
  if (!doc) return panel.replaceChildren();
  const block = drawBlock();
  if (doc.problem) return panel.replaceChildren(h('p', { className: 'muted' }, 'Fix the details at the top of the Markdown to edit them here.'));
  const { fields, kind } = doc;
  const text = (name) => typeof fields[name] === 'string' ? fields[name] : fields[name] === undefined || fields[name] === null ? '' : String(fields[name]);
  const number = (name, label) => labelled(label, h('input', { type: 'number', min: 0, value: text(name), onchange: (event) => app.set(name, event.target.value === '' ? null : Number(event.target.value)) }));
  const list = (name, label) => grouped(label, chips(label, asList(name), valuesOf(name), (values) => app.set(name, values.length ? values : null), allowedOf(name)));
  const asList = (name) => {
    const values = Array.isArray(fields[name]) ? fields[name].map(String) : text(name) ? [text(name)] : [];
    return name === 'tags' && text('tag') && !values.includes(text('tag')) ? [...values, text('tag')] : values;
  };
  const named = (name, control) => { control.dataset.field = name; return control; };
  const declared = postFields().map(({ name }) => name);
  const uses = (name) => app.site.fields[name] !== undefined || fields[name] !== undefined || declared.includes(name);

  const description = h('textarea', { rows: 3, value: text('description') || text('summary'), oninput: (event) => { app.set('description', event.target.value || null); count(); } });
  const left = h('small');
  const count = () => { left.textContent = description.value.length ? description.value.length + ' characters. Search results often cut it near 160' : 'Missing. Search results and lists show it; without it they pick a sentence from the page'; };
  count();

  const state = stateOf(fields);
  // A page that went online by itself has the date of that day.
  const timed = !!fields.draft && state === 'Published';
  const status = h('div', { className: 'segments wide', role: 'group', 'aria-label': 'Status' },
    ...['Draft', kind === 'post' || state === 'Scheduled' ? 'Scheduled' : '', 'Published'].filter(Boolean).map((label) => h('button', { 'aria-pressed': String(state === label), onclick: () => {
      if (label === state) return;
      if (label === 'Scheduled') app.schedule(firstTime()); else app.setDraft(label === 'Draft');
      drawDetails();
      if (label === 'Scheduled') $('details').querySelector('[data-field="publish_at"] input')?.focus();
    } }, label)));

  const main = [
    named('draft', grouped('Status', status)),
    ...state === 'Scheduled' ? [named('publish_at', scheduleField(fields))] : [],
    named('title', labelled('Title', h('input', { type: 'text', value: text('title'), placeholder: 'Untitled', oninput: (event) => app.set('title', event.target.value || null) }))),
    named('description', labelled('Description', description, left)),
  ];
  const date = timed ? text('publish_at').trim().slice(0, 10) : text('date');
  const setDate = (value) => {
    if (timed && fields.draft) { app.set('draft', false); app.set('publish_at', null); }
    app.set('date', value);
  };
  if (state !== 'Scheduled' && (kind === 'post' || date)) main.push(named('date', labelled('Date', h('input', { type: /^\d{4}-\d\d-\d\d$/.test(date) || !date ? 'date' : 'text', value: date, ...dateEvents(setDate) }))));
  if (kind === 'post' || uses('tags')) main.push(named('tags', list('tags', 'Tags')));
  // A site that has none finds them under "Add a field".
  if (uses('categories')) main.push(named('categories', list('categories', 'Categories')));
  if (fields.series !== undefined || (kind === 'post' && uses('series')) || declared.includes('series_order')) {
    main.push(h('div', { className: 'pair', 'data-field': 'series' },
      labelled('Series', ...suggestInput({ value: text('series'), placeholder: 'None', onchange: (event) => app.set('series', event.target.value.trim() || null) }, valuesOf('series'))),
      named('series_order', number('series_order', 'Part'))));
  }
  // These have a control further down or beside another.
  for (const name of declared) if (!['slug', 'aliases', 'series_order'].includes(name) && !main.some((control) => control.dataset.field === name)) main.push(otherField(name, true));
  // Where a page stands is for all languages, and changes in the main one.
  if (kind === 'doc' && app.language) main.push(sidebarName(text)); else if (kind === 'doc') {
    const base = app.collection('doc');
    const here = doc.path.slice(base.length + 1).split('/').slice(0, -1).join('/');
    const folders = [...new Set(['', ...app.site.sections.map((section) => section.slug), here, ...app.site.docs.filter((other) => other.kind === 'doc').map((other) => other.section)])];
    const name = (folder) => folder ? app.site.sections.find((section) => section.slug === folder)?.title || words(folder.split('/').at(-1)) : topLevel();
    if (!/(^|\/)index\.md$/.test(doc.path)) {
      main.push(labelled('Section', h('select', { onchange: (event) => placePage(doc.path, event.target.value, null).then((moved) => { if (!moved) drawDetails(); }) },
        folders.map((folder) => h('option', { value: folder, selected: folder === here }, name(folder))))));
    }
    main.push(sidebarName(text));
    const there = movableIn(here);
    const at = there.indexOf(doc.path);
    if (at >= 0 && there.length > 1) main.push(h('div', { className: 'moves', role: 'group', 'aria-label': 'Place in the section' },
      h('button', { disabled: at === 0, title: key('Alt+Shift+↑') + ' in the page list', onclick: () => stepPage(doc.path, -1) }, 'Move up'), h('button', { disabled: at === there.length - 1, title: key('Alt+Shift+↓') + ' in the page list', onclick: () => stepPage(doc.path, 1) }, 'Move down')));
    // Moving sets it, so only few people ever need the number itself.
    main.push(h('details', { className: 'fold' }, h('summary', {}, 'Order number'), h('input', { type: 'number', min: 0, 'aria-label': 'Order number', value: text('order'), onchange: (event) => app.set('order', event.target.value === '' ? null : Number(event.target.value)) })));
  }
  if (!/(^|\/)index\.md$/.test(doc.path)) {
    main.push(named('slug', labelled('Address', h('input', { type: 'text', spellcheck: false, value: doc.url.split('/').filter(Boolean).at(-1) ?? '', onchange: (event) => app.setSlug(event.target.value) }), h('small', {}, addressOf(doc)))));
  }
  if ((Array.isArray(fields.aliases) && fields.aliases.length) || declared.includes('aliases')) main.push(named('aliases', list('aliases', 'Old addresses')));

  const others = Object.keys(fields).filter((name) => !declared.includes(name)).filter((name) => name !== 'publish_at' || !fields.draft || !isSchedule(fields.publish_at)).filter((name) => !SHOWN_FIELDS.includes(name) || (name === 'summary' && text('description')))
    // Sections change places in the page list.
    .filter((name) => name !== 'section_order' || !isIndex(doc.path))
    // The line above the page and its button are about this one.
    .filter((name) => name !== 'translation_of' || !doc.original)
    .filter((name) => !doc.api || !['openapi', 'playground', 'code_languages'].includes(name));
  const add = h('button', { className: 'quiet', onclick: (event) => {
    const known = { ...Object.fromEntries(Object.entries(app.site.fields).filter(([, field]) => field.custom && field.kind !== 'map').map(([name, field]) => [name, field.kind])), ...KNOWN_FIELDS };
    openMenu([
      ...Object.entries(known).filter(([name]) => fields[name] === undefined).map(([name, type]) => ({ label: words(name), hint: app.site.fields[name]?.custom ? 'Used on this site' : '', run: () => startField(name, type) })),
      { label: 'Another field…', run: newField },
    ], event.target.getBoundingClientRect());
  } }, 'Add a field');

  panel.replaceChildren(...[block, h('section', {}, h('h2', {}, 'Page'), ...main), apiSection(doc), doc.languages ? languageRows(doc) : null,
    h('section', {}, others.length ? h('h2', {}, 'More fields') : null, ...others.map((name) => otherField(name)), add),
    h('section', {}, h('button', { className: 'quiet danger', onclick: () => app.trash() }, 'Move to trash'))].filter(Boolean));
  markFields();
}

/** Fields that were just added and have no value yet. */
function startField(name, type) {
  const { doc } = app;
  if (type === 'toggle') app.set(name, !['toc', 'search', 'sidebar'].includes(name));
  else doc.fields[name] = type === 'list' ? [] : type === 'number' ? null : '';
  drawDetails();
  $('details').querySelector('[data-field="' + CSS.escape(name) + '"] :is(input, textarea)')?.focus();
}

function newField() {
  const name = h('input', { type: 'text', required: true, pattern: '[A-Za-z][A-Za-z0-9_\\-]*', title: 'Letters, numbers, - and _', placeholder: 'category' });
  const type = h('select', {}, [['text', 'Text'], ['list', 'List of labels'], ['toggle', 'On or off'], ['number', 'Number'], ['date', 'Date']].map(([value, label]) => h('option', { value }, label)));
  ask('Add a field', [labelled('Name', name), labelled('Type', type), h('p', { className: 'muted' }, 'Templates read it as page, a dot, and this name.')], 'Add', () => startField(name.value, type.value));
}

/** A field the details have no fixed place for. One that every post has is `fixed`: it can be empty, but not go away. */
function otherField(name, fixed = false) {
  const allowed = allowedOf(name);
  // Without a list of authors, a site has one name for each post, as text.
  const people = allowed.length ? allowed : app.site.authors;
  let value = app.doc.fields[name];
  let type = app.site.fields[name]?.kind ?? KNOWN_FIELDS[name];
  // With values to pick from, what other posts hold does not matter.
  if (allowed.length && type !== 'list') type = 'text';
  if (allowed.length && (typeof value === 'number' || typeof value === 'boolean')) value = String(value);
  const set = (next) => app.set(name, next);
  let control;
  // The spelling that site.yaml has, whatever the writer's capitals. Without one, the writer decides.
  const pick = ({ target }) => { target.value = allowed.find((one) => one.toLowerCase() === target.value.trim().toLowerCase()) ?? target.value; set(target.value || null); };
  if (typeof value === 'boolean' || (fixed && (value ?? null) === null && type === 'toggle')) {
    control = toggle(words(name), !!value, set);
  } else if (name === 'author' && people.length && (Array.isArray(value) ? value.every((item) => typeof item !== 'object') : typeof (value ?? '') !== 'object')) {
    control = grouped('Author', chips('Author', [value ?? []].flat().map(String).filter(Boolean), valuesOf(name), (values) => set(values.length > 1 ? values : values[0] ?? null), people, true));
  } else if (fixed && (value ?? null) === null && type === 'list') {
    control = grouped(words(name), chips(words(name), [], valuesOf(name), (values) => set(values.length ? values : null), allowed));
  } else if (Array.isArray(value) && value.every((item) => typeof item !== 'object')) {
    control = grouped(words(name), chips(words(name), value.map(String), valuesOf(name), (values) => set(values.length ? values : null), allowed));
  } else if (value !== null && typeof value === 'object') {
    control = h('p', { className: 'field muted' }, words(name) + ' has nested values. Edit it in Markdown.');
  } else if (typeof value === 'number' || type === 'number') {
    control = labelled(words(name), h('input', { type: 'number', step: 'any', value: value ?? '', onchange: (event) => set(event.target.value === '' ? null : Number(event.target.value)) }));
  } else if (KNOWN_FIELDS[name] === 'image') {
    control = labelled(words(name), ...imageInput(value ?? '', (next) => set(next || null)));
  } else {
    const date = KNOWN_FIELDS[name] === 'date' && (!value || /^\d{4}-\d\d-\d\d$/.test(value));
    control = labelled(words(name), ...(date ? [h('input', { type: 'date', value: value ?? '', ...dateEvents(set) })]
      : (value ?? '').length > 80 || KNOWN_FIELDS[name] === 'lines' ? [h('textarea', { rows: 3, value: value ?? '', onchange: (event) => set(event.target.value || null) })]
        : suggestInput({ value: value ?? '', onchange: pick }, valuesOf(name))));
  }
  if (fixed) control = h('div', { className: 'fixed' }, control);
  control.dataset.field = name;
  if (fixed) return control;
  return h('div', { className: 'removable' }, control, h('button', { className: 'icon', 'aria-label': 'Remove ' + words(name), title: 'Remove', onclick: () => { set(null); drawDetails(); } }, icon('close')));
}

/** Say how large an image is and offer to make it smaller. */
async function imageSize(input, line) {
  const url = input.value;
  line.replaceChildren();
  if (!url.startsWith('/')) return;
  const draw = (info, done) => {
    if (input.value !== url || !info.bytes) return;
    line.replaceChildren(h('small', {}, bytes(info.bytes) + (info.webp ? ' · WebP ' + bytes(info.webp) : '')));
    if (!info.raster || info.webp || done || optimized.has(url) || info.bytes < 1e5) return;
    line.append(h('button', { type: 'button', className: 'small quiet', onclick: async () => {
      try {
        const next = await api('optimize', { url });
        optimized.add(url);
        draw(next, true);
        toast(next.bytes < info.bytes || next.webp ? 'Visitors now load ' + bytes(Math.min(next.bytes, next.webp ?? next.bytes)) + ' instead of ' + bytes(info.bytes) : 'This image is already small.');
      } catch (error) { toast(error.message); }
    } }, 'Optimize'));
  };
  try { draw(await request('image?url=' + encodeURIComponent(decodeURI(url)))); } catch { /* The size is only a hint. */ }
}

const pictureUrl = (src) => new URL(src, new URL(addressOf(app.doc) || '/', location.origin)).href;

function imageInput(value, onChange) {
  const [input, known] = suggestInput({ value, placeholder: '/images/photo.jpg', spellcheck: false, onchange: (event) => { show(); onChange(event.target.value); } }, app.site.images);
  const preview = h('img', { className: 'thumb', alt: '' });
  const size = h('div', { className: 'size' });
  const show = () => { imageSize(input, size); preview.hidden = !input.value; if (input.value) preview.src = pictureUrl(input.value); };
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const url = await app.upload(file.files[0]);
    if (!url) return;
    input.value = url;
    show();
    onChange(url);
  } });
  show();
  return [preview, size, h('div', { className: 'row' }, input, known, h('button', { type: 'button', onclick: () => file.click() }, 'Choose'), file)];
}

// ---- Block settings ------------------------------------------------------

/** What the block section describes: a picked block, or the code or container around the caret. */
let settingsFor = null;

/** What the form of a component holds, also what was typed on the page. */
let settingsValues = {};
/** The picture that was just added. The details show it until someone writes below it. */
let freshImage = null;

function settingsTarget() {
  if (picked) return picked;
  const below = root?.isConnected && freshImage?.isConnected && caretBlock();
  if (below) {
    if (isEmpty(below) && sibling(below, -1)?.contains(freshImage)) return freshImage.closest('[data-rp-name="figure"]') ?? freshImage;
    freshImage = null;
  }
  // The caret is gone from code that was colored again, while someone still fills in its details.
  if (settingsFor && root?.contains(settingsFor) && isCode(settingsFor) && $('details').contains(document.activeElement)) return settingsFor;
  const range = root?.isConnected && caretRange();
  if (!range) return null;
  const element = elementAt(range.startContainer);
  // A block with a title has its code in a figure, which holds the title and the first line.
  const code = element.closest('pre')?.closest('figure.code-frame') ?? element.closest('pre');
  if (code && root.contains(code)) return code;
  const container = element.closest('[data-rp-open]:not(rp-inline), [data-rp-name]:has([data-rp-text])');
  return container && root.contains(container) ? container : null;
}

function drawBlock() {
  settingsFor = settingsTarget();
  const element = settingsFor;
  if (!element) return null;
  const section = (title, ...content) => h('section', { className: 'block-settings' }, h('h2', {}, title), ...content);
  if (element.tagName === 'IMG') return section('Image', ...imageSettings(element));
  if (element.dataset.rpName) return shortcodeSettings(element, section);
  if (isCode(element)) return section('Code', ...codeSettings(element));
  // A footnote is written where its number is.
  if (element.dataset.rpNote !== undefined || element.dataset.rpFormula !== undefined) return null;
  if (element.dataset.rpMd !== undefined) return section(element.tagName === 'RP-INLINE' ? 'Component' : element.dataset.rpKind === 'hidden' ? 'Link targets' : 'Markdown', ...markdownSettings(element));
  return null;
}

/** Images someone marked as decoration since the editor opened. */
const decoration = new Set();

/** How wide a picture is on the page, in pixels. The file keeps its full size, so it can always grow again. */
const SIZES = [['Small', '240'], ['Medium', '440'], ['Full', '']];

/** The choice of a width for the picture `src`, as far as the picture is wide enough. `follow` tells it about another picture. */
function sizeChoice(src, width, onChange) {
  const box = h('div', { hidden: true });
  let natural = 0, shown;
  const draw = () => {
    const sizes = SIZES.filter(([, size]) => Number(size) < natural);
    const focused = box.contains(document.activeElement);
    box.replaceChildren(...(sizes.length < 2 && !width ? [] : [grouped('Size', h('div', { className: 'segments wide' }, sizes.map(([label, size]) => h('button', { type: 'button', 'aria-pressed': String(size === width), onclick: () => { if (size !== width) choose(size); } }, label))))]));
    box.hidden = !box.firstChild;
    if (focused) box.querySelector('[aria-pressed="true"]')?.focus();
  };
  const choose = (size) => { width = size; draw(); onChange(size); };
  const look = (next, swapped) => {
    const probe = shown = new Image();
    probe.onload = () => {
      if (probe !== shown) return;
      natural = probe.naturalWidth;
      // A smaller picture in the place of a large one is not blown up.
      if (swapped && Number(width) > natural) choose('');
      else draw();
    };
    probe.src = pictureUrl(next);
  };
  look(src);
  return { box, follow: (next) => look(next, true) };
}

/** A figure as the server would draw it. Made here, so that no answer comes late, when someone has gone on. */
function newFigure(attributes) {
  const attrs = Object.fromEntries(Object.entries(attributes).filter(([, value]) => value));
  const figure = h('figure', { className: 'figure' }, h('img'), attrs.caption ? h('figcaption', {}, attrs.caption) : null);
  for (const [name, value] of Object.entries({ src: '', alt: '', loading: 'lazy', decoding: 'async', width: attrs.width, height: attrs.height })) if (value !== undefined) figure.firstChild.setAttribute(name, attrs[name] ?? value);
  return buildBlocks([{ kind: 'shortcode', src: openTag('figure', attrs), gap: '', html: figure.outerHTML, name: 'figure', attrs }])[0];
}

/** Put `made` in the place of `element`, with the same picture in it: a new one would load again, and the page would jump. */
function swapFigure(element, made) {
  const old = element.querySelector('img');
  const fresh = made.querySelector('img');
  if (old && old.getAttribute('src') === fresh.getAttribute('src')) {
    // Setting the same address again would load it again.
    for (const { name } of [...old.attributes]) if (!fresh.hasAttribute(name)) old.removeAttribute(name);
    for (const { name, value } of [...fresh.attributes]) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
    fresh.replaceWith(old);
  }
  element.replaceWith(made);
}

/** Draw the figure of a form again. When a size is chosen that leaves neither width nor caption, it is plain Markdown again. */
function redrawFigure(target, attributes, sized) {
  const { element } = target;
  if (!element.isConnected) return;
  const { src = '', alt = '', ...rest } = attributes;
  const plain = sized && !Object.values(rest).some(Boolean);
  const made = plain ? newImage(src, alt) : newFigure(attributes);
  if (!plain) {
    const id = element.dataset.rpId;
    made.dataset.rpId = id;
    blocksById.set(id, { ...blocksById.get(id), pristine: null, tag: made.tagName });
  }
  swapFigure(element, made);
  target.element = made;
  const chosen = settingsFor === element;
  if (picked === element) {
    picked = plain ? null : made;
    if (!plain) made.classList.add('rp-picked');
  }
  if (chosen && plain) pick(made.firstChild);
  else if (chosen) settingsFor = made;
  // A size is a step of its own for Undo, and a word in a field is one step.
  changed(sized ? undefined : 'typing');
}

/** Give a picture that stands alone a size or a caption. */
async function makeFigure(image, attributes) {
  const all = { src: image.getAttribute('src'), alt: image.alt, ...attributes };
  const element = image.parentElement;
  if (!element?.isConnected) return null;
  let made;
  if (componentOf('figure')?.custom) made = (await replaceBlock(element, openTag('figure', all)))?.[0];
  else swapFigure(element, made = newFigure(all));
  if (!made) return null;
  pick(made);
  changed();
  return made;
}

function imageSettings(image) {
  const set = (name, value) => { if (value) image.setAttribute(name, value); else if (name === 'alt') image.setAttribute('alt', ''); else image.removeAttribute(name); changed(); };
  // Markdown has no other mark for decoration than an empty description, so the choice only hides the reminder.
  const decorative = toggle('Only decoration', decoration.has(image.getAttribute('src')), (on) => { decoration[on ? 'add' : 'delete'](image.getAttribute('src')); hint(); });
  const note = h('small');
  const hint = () => {
    decorative.hidden = !!image.alt;
    note.textContent = image.alt ? 'Read aloud to people who cannot see it' : decoration.has(image.getAttribute('src')) ? 'Screen readers skip this image' : 'Missing. People who cannot see the image will not know it is here';
  };
  hint();
  const src = image.getAttribute('src') ?? '';
  const alone = image.parentElement.tagName === 'P' && image.parentElement.childNodes.length === 1;
  const sizes = alone && !image.title && !componentOf('figure')?.custom ? sizeChoice(src, '', (width) => makeFigure(image, { width })) : null;
  return [
    grouped('File', ...imageInput(src, (url) => { set('src', url); sizes?.follow(url); })),
    labelled('Describe the image', h('textarea', { rows: 2, value: image.alt, oninput: (event) => { set('alt', event.target.value); hint(); } }), note),
    decorative,
    sizes?.box,
    alone ? h('button', { className: 'quiet', onclick: async () => {
      if (await makeFigure(image, { caption: image.title || 'Caption' })) $('details').querySelector('[data-attribute="caption"] :is(input, textarea)')?.select();
    } }, 'Add a caption') : null,
  ];
}

/** The words of a fence's first line as `code_parse_info` in redpen reads them: `{ text, start, end }`. */
const infoWords = (info) => [...info.matchAll(/title=(?:"(?:\\["\\]|[^"])*"?|'(?:\\['\\]|[^'])*'?|[^ \t\r]*)|(?:[^ \t\r"']|"[^"]*"?|'[^']*'?)+/g)].map((found) => ({ text: found[0], start: found.index, end: found.index + found[0].length }));
const titleIn = (info) => infoWords(info).find((word) => word.text.startsWith('title='));
/** The word that redpen takes for the language, if it is one. Marks for lines, such as `{1,3}`, are for other programs. */
function languageIn(info, bare) {
  const words = infoWords(info);
  // Only in a block with a title does redpen look further than the first word.
  const word = !bare && titleIn(info) ? words.find((one) => !one.text.startsWith('title=') && !one.text.replace(/"[^"]*"?|'[^']*'?/g, '').includes('=')) : words[0];
  return word && !/^\{|=/.test(word.text) ? word : undefined;
}

/** `info` with `text` in the place of `word`, or as a new word after `last`. Every other character stays. */
function withWord(info, word, text, last) {
  const [start, end] = word ? [word.start, word.end] : last ? [last.end, last.end] : [0, 0].fill(/^[ \t]*/.exec(info)[0].length);
  const [before, after] = [info.slice(0, start), info.slice(end)];
  if (word && text) return before + text + after;
  if (word) return before.trim() ? before.trimEnd() + after : before + after.replace(/^[ \t]+/, '');
  if (!text) return info;
  return before + (last ? ' ' : '') + text + (/^[^ \t\r]/.test(after) ? ' ' : '') + after;
}

const titleText = (word) => {
  const value = word?.text.slice(6) ?? '';
  const [, sign, text] = /^(["'])((?:\\(?:\1|\\)|(?!\1)[^])*)/.exec(value) ?? [];
  return sign ? text.replace(/\\(["'\\])/g, (all, one) => (one === sign || one === '\\' ? one : all)) : value;
};

function codeSettings(element) {
  if (element.dataset.rpGuess !== undefined) return [h('p', { className: 'muted' }, 'Switch to Markdown to change the language or title of this one.')];
  // The site shows no titles in quotes.
  const bare = element.dataset.rpBare !== undefined || !!element.closest('blockquote');
  const infoNow = () => element.dataset.rpInfo ?? '';
  const nameNow = () => languageIn(infoNow(), bare)?.text ?? '';
  // Both fields stay as they are meanwhile: someone may be typing in the other one.
  const apply = (next) => whileDrawing(async () => {
    if (next === infoNow()) return;
    element.dataset.rpInfo = next;
    changed();
    hintName();
    const pre = codeOf(element).closest('pre');
    if (pre && (isDiagram(pre) || pre.dataset.rpDiagram)) drawDiagram(pre, 0);
    const made = await redrawCode(element);
    if (!made || made === element) return;
    if (settingsFor === element) settingsFor = made;
    element = made;
  });
  const setLanguage = (value) => {
    // A name is one word, and these characters would end the block or start something else.
    const text = value.trim().split(/\s/)[0].replace(/[`"'=]|^[{~]+/g, '');
    const word = languageIn(infoNow(), bare);
    const marks = text.includes('{') ? '' : /\{.*/.exec(word?.text ?? '')?.[0] ?? '';
    language.value = text;
    if (text !== word?.text) apply(withWord(infoNow(), word, [text, marks].filter(Boolean).join(' ')));
  };
  const setTitle = (value) => {
    const text = value.trim().replaceAll('`', "'");
    title.value = text;
    if (text !== titleText(titleIn(infoNow()))) apply(withWord(infoNow(), titleIn(infoNow()), text && 'title=' + quoted(text), languageIn(infoNow(), bare)));
  };
  const all = app.site.code_languages;
  // Those that this page already has come first.
  const here = new Set([...root?.querySelectorAll('[data-rp-info]') ?? []].map((one) => languageIn(one.dataset.rpInfo)?.text).filter((one) => all.includes(one)).sort());
  const note = h('small', { role: 'status', hidden: true });
  const hintName = () => {
    const name = nameNow();
    note.hidden = true;
    if (!name || all.includes(name) || hasDiagrams() && /^mermaid$/i.test(name)) return;
    request('code?name=' + encodeURIComponent(name)).then(({ colors, meant, plain }) => {
      if (colors || plain || name !== nameNow()) return;
      note.hidden = false;
      note.replaceChildren('redpen has no colors for “' + name + '”. ', meant ? h('button', { type: 'button', className: 'quiet', onclick: () => setLanguage(meant) }, 'Use ' + meant) : 'The code shows without them.');
    }).catch(() => { /* Only a hint. */ });
  };
  const [language, list] = suggestInput({ value: nameNow(), placeholder: 'Plain text', onchange: (event) => setLanguage(event.target.value) }, [...here, ...all.filter((one) => !here.has(one)), ...(hasDiagrams() ? ['mermaid'] : [])]);
  const title = h('input', { type: 'text', value: titleText(titleIn(infoNow())), placeholder: 'config.toml', onchange: (event) => setTitle(event.target.value) });
  hintName();
  return [labelled('Language', language, list), note, bare ? null : labelled('Title', title)];
}

/** Color a code block again after it changed. */
async function redrawCode(element) {
  if (!element.isConnected) return null;
  const markdown = codeMarkdown(element);
  // In a quote, the site leaves a title out.
  if (element.dataset.rpDrawn === markdown || (element.closest('blockquote') && titleIn(element.dataset.rpInfo ?? ''))) return element;
  const id = element.dataset.rpId;
  const body = await rendered(markdown);
  if (!element.isConnected || element.contains(caretRange()?.startContainer ?? null) || codeMarkdown(element) !== markdown || body.blocks.length !== 1) return element;
  const made = buildBlocks(body.blocks)[0];
  if (id === undefined) delete made.dataset.rpId;
  else made.dataset.rpId = id;
  made.dataset.rpDrawn = markdown;
  // In a list or quote, the block still has its place in the file, and the fence from there.
  if (id === undefined) for (const name of ['rpFrom', 'rpLine', 'rpBare', 'rpGuess', 'rpFence', 'rpKnown']) if (element.dataset[name] === undefined) delete made.dataset[name]; else made.dataset[name] = element.dataset[name];
  element.replaceWith(made);
  past[past.length - 1] = snapshot();
  return made;
}

const attributesOf = (element) => JSON.parse(element.dataset.rpAttrs ?? '{}');

/** The opening tag of a shortcode. Only what would end the value, or read as an entity, is written as one. */
function openTag(name, attributes) {
  const parts = Object.entries(attributes).filter(([, value]) => value !== '' && value !== null && value !== undefined).map(([key, value]) => {
    const text = String(value).replace(/\s*\n\s*/g, ' ').replace(/&(?!lt;)(?=#?\w+;)/g, '&amp;').replaceAll('>}}', '&gt;}}');
    return ' ' + key + '=' + (text.includes('"') && !text.includes("'") ? "'" + text + "'" : '"' + text.replaceAll('"', '&quot;') + '"');
  });
  return '{{< ' + name + parts.join('') + ' >}}';
}

const componentOf = (name) => app.site.components.find((component) => component.name === name);

/** The settings a shortcode or component takes, as a form. */
function componentForm(component, attributes, onChange) {
  const fields = [...(component?.fields ?? [])];
  for (const name of Object.keys(attributes)) if (!fields.some((field) => field.name === name)) fields.push({ name, kind: 'text', label: words(name), options: [] });
  return fields.map((field) => {
    const value = attributes[field.name] ?? (field.default === null || field.default === undefined ? '' : String(field.default));
    const set = (next) => onChange(field.name, next);
    let control;
    if (field.kind === 'toggle') control = toggle(field.label, value === 'true', (on) => set(on ? 'true' : field.default === true ? 'false' : ''));
    else if (field.kind === 'choice') control = labelled(field.label, h('select', { onchange: (event) => set(event.target.value) }, [...(field.default || value ? [] : ['']), ...new Set([...field.options, ...(value ? [value] : [])])].map((option) => h('option', { value: option, selected: option === value }, option ? words(option) : 'Not set'))));
    else if (field.kind === 'image') control = grouped(field.label, ...imageInput(value, set));
    else if (field.kind === 'link') control = labelled(field.label, ...suggestInput({ value, placeholder: 'Page or address', oninput: (event) => set(event.target.value) }, app.site.docs.map((doc) => doc.url)));
    else if (field.kind === 'lines') control = labelled(field.label, h('textarea', { rows: 3, value, oninput: (event) => set(event.target.value) }));
    else control = labelled(field.label, h('input', { type: field.kind === 'number' || field.kind === 'color' ? field.kind : 'text', value, oninput: (event) => set(event.target.value) }));
    control.dataset.attribute = field.name;
    return control;
  });
}

function shortcodeSettings(element, section) {
  const component = componentOf(element.dataset.rpName);
  const attributes = settingsValues = attributesOf(element);
  let sizes = null;
  // This form changes this block alone, whatever is selected by the time the server or a picture answers.
  const target = { element, turn: 0 };
  const builtin = element.dataset.rpName === 'figure' && !component?.custom;
  const form = componentForm(component, attributes, (name, value) => {
    attributes[name] = value;
    if (builtin) redrawFigure(target, attributes);
    else applyAttributes(target, attributes);
    if (name === 'src') sizes?.follow(value);
  });
  // A choice in place of numbers, unless someone wrote numbers of their own.
  if (builtin && !attributes.height && SIZES.some(([, size]) => size === (attributes.width ?? ''))) {
    sizes = sizeChoice(attributes.src ?? '', attributes.width ?? '', (width) => {
      attributes.width = width;
      redrawFigure(target, attributes, true);
    });
    form.splice(form.findIndex((control) => control.dataset.attribute === 'width'), 1, sizes.box);
    form.splice(form.findIndex((control) => control.dataset.attribute === 'height'), 1);
  }
  // A card with text on the page needs no second place for it.
  const second = element.dataset.rpName === 'card' && !attributes.description && blocksIn(hostOf(element)).some((block) => !isEmpty(block)) ? form.findIndex((control) => control.dataset.attribute === 'description') : -1;
  if (second >= 0) form.splice(second, 1);
  return section(component?.label ?? words(element.dataset.rpName), component?.description ? h('p', { className: 'muted' }, component.description) : null, ...form,
    form.length ? null : h('p', { className: 'muted' }, 'This block has no settings.'));
}

/** How many forms have text that is not on the page yet. */
let drawing = 0;
async function whileDrawing(work) {
  drawing++;
  try { return await work(); } finally {
    drawing--;
    if (app.waits) setTimeout(() => app.left());
  }
}

/** Draw a shortcode with new attributes. Its content stays where it is. */
const applyAttributes = (target, attributes) => whileDrawing(() => applyNow(target, attributes));
async function applyNow(target, attributes) {
  const turn = ++target.turn;
  await new Promise((done) => setTimeout(done, 120));
  if (turn !== target.turn) return;
  const { element } = target;
  const open = openTag(element.dataset.rpName, attributes);
  const holds = element.dataset.rpOpen !== undefined;
  const body = await rendered(holds ? open + '\n\n' + element.dataset.rpClose : open);
  if (turn !== target.turn || !element.isConnected || body.blocks.length !== 1 || body.blocks[0].kind !== 'shortcode') return;
  const id = element.dataset.rpId;
  const made = buildBlocks(body.blocks)[0];
  if (holds) {
    const spare = blocksIn(hostOf(made));
    spare[0].before(...blocksIn(hostOf(element)));
    for (const child of spare) child.remove();
  }
  made.dataset.rpId = id;
  blocksById.set(id, { ...blocksById.get(id), pristine: null, tag: made.tagName });
  const wasPicked = picked === element;
  element.replaceWith(made);
  target.element = made;
  if (settingsFor === element) settingsFor = made;
  if (wasPicked) {
    picked = made;
    made.classList.add('rp-picked');
  }
  changed();
}

function markdownSettings(element) {
  const area = h('textarea', { rows: 8, className: 'mono', spellcheck: false, value: element.dataset.rpMd });
  return [labelled('Source', area), h('button', { onclick: async () => {
    const block = element.tagName === 'RP-INLINE' ? null : element;
    if (block) {
      const made = await replaceBlock(block, area.value);
      changed();
      if (made?.[0]) enterBlock(made[0]);
    } else {
      const body = await rendered(area.value);
      const made = buildBlocks(body.blocks)[0];
      pick(null);
      element.replaceWith(...(made?.childNodes ?? []));
      changed();
    }
  } }, 'Apply')];
}

// ---- Dialogs -------------------------------------------------------------

/** A dialog with a form. submit may return a message that keeps it open. */
function ask(title, content, action, submit, options = {}) {
  const [label, run] = options.other ?? [];
  const dialog = $('dialog');
  const problem = h('p', { className: 'problem', role: 'alert', hidden: true });
  // What was wrong is being put right.
  const form = h('form', { method: 'dialog', oninput: () => { problem.hidden = true; }, onsubmit: async (event) => {
    event.preventDefault();
    const message = await submit();
    if (typeof message === 'string') {
      problem.textContent = message;
      problem.hidden = false;
    } else {
      dialog.close();
      // Closing gives the focus back to the button that opened the window. Only then can it go elsewhere.
      if (typeof message === 'function') message();
    }
  } }, h('h2', { id: 'dialog-title' }, title), ...content, problem, h('div', { className: 'actions' },
    h('button', { type: 'button', onclick: () => dialog.close() }, 'Cancel'), label ? h('button', { type: 'button', onclick: () => { dialog.close(); run(); } }, label) : null, h('button', { className: options.danger ? 'primary danger' : 'primary' }, action)));
  dialog.className = '';
  dialog.replaceChildren(form);
  if (!dialog.open) dialog.showModal();
  form.querySelector('input, textarea, select')?.focus();
}

/** Starts out with the kind and the section of the open page. */
function newDialog(kind = 'post', folder = app.site.docs.find((doc) => doc.path === app.doc?.path)?.section ?? '') {
  const hasDocs = app.site.docs.some((doc) => doc.kind === 'doc');
  const hasPosts = app.site.docs.some((doc) => doc.kind === 'post');
  if (kind === 'post' && !hasPosts && hasDocs) kind = 'doc';
  // The docs are the same in all languages, so they start in the main one.
  if (app.language && kind !== 'page') kind = 'post';
  const title = h('input', { type: 'text', required: true, placeholder: 'What is it about?' });
  const section = h('select', {}, h('option', { value: '' }, topLevel()), app.site.sections.filter((one) => one.slug).map((one) => h('option', { value: one.slug, selected: one.slug === folder }, one.title)));
  const sections = labelled('Section', section);
  const older = h('p', { className: 'muted' });
  const place = () => {
    const isDoc = kind === 'doc' || kind === 'section' || kind === 'api';
    older.textContent = app.language ? 'It is only in ' + languageName(app.language) + '. A page that you want in several languages starts in ' + languageName('') + '.' : app.docs && isDoc ? 'It goes into the docs of version ' + app.docs + '.' : '';
    older.hidden = !older.textContent;
  };
  const kinds = h('div', { className: 'segments wide', role: 'group', 'aria-label': 'Kind' }, [['post', 'Post'], ['page', 'Page'], ['doc', 'Doc'], ['section', 'Docs section'], ['api', 'API docs']].filter(([value]) => !app.language || value === 'post' || value === 'page').map(([value, label]) => h('button', { type: 'button', value, 'aria-pressed': String(value === kind), onclick: () => {
    kind = value;
    for (const button of kinds.children) button.setAttribute('aria-pressed', String(button.value === kind));
    sections.hidden = kind !== 'doc';
    about.hidden = kind !== 'section';
    drawApi();
    place();
    (kind === 'api' ? spec : title).focus();
  } }, label)));
  sections.hidden = kind !== 'doc';
  const about = h('p', { className: 'muted', hidden: kind !== 'section' }, 'It starts as a draft with a first page. Until you publish that page, the site takes the name of the section from its folder and puts it last.');
  const spec = specInput();
  const named = labelled('Title', title);
  const chosen = labelled('OpenAPI file', spec);
  const pages = h('p', { className: 'muted' }, 'Each endpoint in the file gets a page. They start as drafts, together with a first page for your introduction.');
  // A field that is not shown must not keep the window from closing.
  const drawApi = () => {
    named.hidden = kind === 'api';
    chosen.hidden = pages.hidden = kind !== 'api';
    title.required = kind !== 'api';
    spec.required = kind === 'api';
  };
  drawApi();
  place();
  ask('New page', [kinds, named, chosen, pages, sections, about, older], 'Create', async () => {
    try {
      if (kind === 'api') {
        const made = await api('new', { kind, name: spec.files[0].name, text: await textOf(spec.files[0]) });
        await app.loadSite();
        await app.open(made.path);
        app.siteError(made.error);
        return;
      }
      const made = await api('new', { kind, title: title.value, today: today(), section: kind === 'doc' ? section.value : '' });
      await app.loadSite();
      await app.open(made.path);
    } catch (error) { return error.message; }
    return () => {
      if (!root) return;
      frame.contentWindow.focus();
      enterBlock(blocksIn(root)[0]);
    };
  });
  title.focus();
}

/** Rename, merge and remove labels on every page at once, and group tags into topics. */
function labelsDialog(field = 'tags') {
  const dialog = $('dialog');
  const names = ['tags', 'categories', 'series', ...Object.entries(app.site.fields).filter(([name, info]) => info.custom && info.values.length && (info.kind === 'list' || info.kind === 'text')).map(([name]) => name)];
  const change = async (from, to) => {
    for (const control of dialog.querySelectorAll('button, input')) control.disabled = true;
    dialog.querySelector('h2').textContent = to ? 'Renaming…' : 'Removing…';
    try {
      const done = await app.send('relabel', { field, from, to });
      if (!done) return labelsDialog(field);
      if (done.error) app.notice(done.error);
      const count = plural(done.files.filter((file) => file.path !== 'site.yaml').length, 'page');
      toast(to ? 'Renamed “' + from + '” to “' + to + '” on ' + count : 'Removed “' + from + '” from ' + count, done.files.length ? { label: 'Undo', files: done.files, after: () => { if (dialog.open && dialog.querySelector('.labels.tags')) labelsDialog(field); } } : null);
    } catch (error) { toast(error.message); }
    return labelsDialog(field);
  };
  const values = app.site.fields[field]?.values ?? [];
  const rows = values.map(({ name, count }) => {
    const input = h('input', { type: 'text', value: name, 'aria-label': 'Rename ' + name });
    const note = h('small', {}, plural(count, 'page'));
    const save = h('button', { hidden: true, onclick: () => change(name, input.value.trim()) }, 'Rename');
    input.addEventListener('input', () => {
      const next = input.value.trim();
      save.hidden = !next || next === name;
      save.textContent = values.some((other) => other.name === next && next !== name) ? 'Merge' : 'Rename';
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !save.hidden) save.click();
      if (event.key === 'Escape' && input.value !== name) { event.preventDefault(); input.value = name; save.hidden = true; }
    });
    return h('li', {}, input, note, save, h('button', { className: 'quiet danger', onclick: () => change(name, '') }, 'Remove'));
  });
  const topics = (Array.isArray(app.site.topics) ? app.site.topics : []).map((topic) => ({ ...topic, tags: [...(topic.tags ?? [])].map(String) }));
  const saveTopics = async () => {
    try {
      await api('topics', { topics: topics.filter((topic) => topic.name?.trim()) });
      await app.refresh();
    } catch (error) { toast(error.message); }
  };
  const topicRows = topics.map((topic, i) => h('li', {},
    h('input', { type: 'text', value: topic.name ?? '', placeholder: 'Topic name', 'aria-label': 'Topic name', onchange: (event) => { topic.name = event.target.value.trim(); saveTopics(); } }),
    chips('Tags in this topic', topic.tags, valuesOf('tags'), (next) => { topic.tags = next; if (topic.name) saveTopics(); }),
    h('button', { className: 'quiet danger', onclick: async () => { topics.splice(i, 1); await saveTopics(); labelsDialog(field); } }, 'Remove')));
  dialog.className = 'wide';
  dialog.replaceChildren(h('div', { className: 'labels tags' },
    h('header', {}, h('h2', { id: 'dialog-title' }, 'Tags and categories'), h('button', { className: 'icon', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'))),
    h('div', { className: 'tabs', role: 'group', 'aria-label': 'Kind of label' }, names.map((name) => h('button', { 'aria-pressed': String(name === field), onclick: () => labelsDialog(name) }, words(name)))),
    rows.length ? h('ul', { className: 'rows' }, rows) : h('p', { className: 'muted' }, 'No page has any yet. Add them in the details of a page.'),
    field === 'tags' ? h('section', {}, h('h3', {}, 'Topics'), h('p', { className: 'muted' }, 'A topic is a page that collects every post with any of its tags.'),
      h('ul', { className: 'rows topics' }, topicRows),
      h('button', { onclick: () => {
        const topic = { name: '', tags: [] };
        topics.push(topic);
        dialog.querySelector('.topics').append(h('li', {}, h('input', { type: 'text', placeholder: 'Topic name', 'aria-label': 'Topic name', onchange: async (event) => { topic.name = event.target.value.trim(); if (topic.name) { await saveTopics(); labelsDialog(field); } } })));
        dialog.querySelector('.topics li:last-child input').focus();
      } }, 'Add a topic')) : null));
  if (!dialog.open) dialog.showModal();
}
