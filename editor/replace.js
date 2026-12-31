// Replacing words in all pages. Every place is shown before anything changes, and each can be left out.

const FIELD_NAMES = { title: 'Title', description: 'Description', summary: 'Summary', excerpt: 'Excerpt', sidebar_label: 'Sidebar name', section_title: 'Section name' };

async function replaceDialog(query) {
  // What is typed in the open page counts too.
  if (!await app.alone(async () => true)) return;
  let pages = [];
  // The words that the list was made for, or null while another one is on its way.
  let listed = null;
  // Places that someone left out. They stay left out when the list is made again.
  let left = new Set();
  let asked = 0;
  let timer = 0;
  const words = h('input', { type: 'text', value: query, required: true, autocomplete: 'off', oninput: () => look() });
  const other = h('input', { type: 'text', autocomplete: 'off', oninput: () => look() });
  const list = h('div', { className: 'places' });
  const rest = h('p', { className: 'muted', role: 'status' });
  const scope = h('p', { className: 'muted' }, [app.site.languages.length > 1 ? 'Only pages in ' + languageName(app.language) + ' change.' : '', app.site.versions.length > 1 ? 'Other versions of the docs stay as they are.' : ''].filter(Boolean).join(' '));
  scope.hidden = !scope.textContent;
  const go = () => $('dialog').querySelector('.actions .primary');
  const chosen = () => pages.map(({ path, hash, boxes }) => ({ path, hash, places: boxes.flatMap((box, i) => box.checked ? [i] : []) })).filter((page) => page.places.length);
  const count = () => {
    for (const { keys } of pages) for (const key of keys) left.delete(key);
    for (const { boxes, keys } of pages) boxes.forEach((box, i) => { if (!box.checked) left.add(keys[i]); });
    const places = chosen().reduce((sum, page) => sum + page.places.length, 0);
    go().textContent = places ? 'Replace ' + plural(places, 'place') : 'Replace';
    go().disabled = !listed || !places || !other.value;
    for (const { boxes, all } of pages) {
      const on = boxes.filter((box) => box.checked).length;
      all.checked = on === boxes.length;
      all.indeterminate = on > 0 && on < boxes.length;
    }
  };
  const draw = (answer) => {
    const { from, to } = listed;
    pages = answer.pages.map((page) => {
      const keys = page.places.map(({ before, after, field }) => JSON.stringify([from, page.path, field, before, after]));
      const boxes = keys.map((key) => h('input', { type: 'checkbox', checked: !left.has(key), onchange: count }));
      const all = h('input', { type: 'checkbox', onchange: () => { for (const box of boxes) box.checked = all.checked; count(); } });
      const rows = page.places.map(({ before, after, field }, i) => h('label', {}, boxes[i], h('span', {}, field ? h('small', {}, FIELD_NAMES[field] + ': ') : null, before.trimStart(), h('del', {}, from), to ? h('ins', {}, to) : null, after.trimEnd())));
      return { path: page.path, hash: page.hash, keys, boxes, all, element: h('section', { 'aria-label': page.title }, h('label', { className: 'whole' }, all, h('span', {}, page.title || 'Untitled')), ...rows) };
    });
    list.replaceChildren(...pages.map((page) => page.element));
    const found = answer.pages.reduce((sum, page) => sum + page.places.length, 0);
    const stay = answer.others ? plural(answer.others, found ? 'other place stays' : 'place stays', found ? 'other places stay' : 'places stay') + ' as written, such as code, addresses, and settings.' : '';
    const unfit = answer.unfit ? 'The new words don’t fit in ' + plural(answer.unfit, 'place') + ', or the page is too long to tell. Change ' + (answer.unfit === 1 ? 'it' : 'them') + ' on the page.' : '';
    rest.textContent = [found ? plural(found, 'place') + ' on ' + plural(pages.length, 'page') + '.' : '', stay, unfit].filter(Boolean).join(' ') || '“' + from + '” is on none of the pages in the list. Upper and lower case count.';
    count();
  };
  /** Ask for the places again. Until they are there, nothing can be replaced. */
  const look = (wait = 250) => {
    clearTimeout(timer);
    const turn = ++asked;
    listed = null;
    go().disabled = true;
    timer = setTimeout(async () => {
      let answer = { pages: [], others: 0, unfit: 0 };
      let problem = null;
      const [from, to] = [words.value, other.value];
      if (from.trim()) try { answer = await api('places', { from, to }); } catch (error) { problem = error.message; }
      if (turn !== asked || !list.isConnected) return;
      listed = { from, to };
      if (from.trim() || problem) draw(answer); else { pages = []; list.replaceChildren(); rest.textContent = ''; count(); }
      if (problem) rest.textContent = problem;
    }, wait);
  };
  ask('Replace in all pages', [labelled('Find', words), labelled('Replace with', other), scope, list, rest], 'Replace', async () => {
    const choice = chosen();
    if (!listed || !choice.length || !listed.to) return 'Choose a place first.';
    go().disabled = true;
    go().textContent = 'Replacing…';
    let done;
    try { done = await app.send('replace', { ...listed, pages: choice, today: today() }); } catch (error) {
      look(0);
      return error.message;
    }
    if (!done) {
      count();
      return 'Something else is changing the site right now. Try again.';
    }
    return () => {
      if (done.error) app.notice(done.error);
      endSearch();
      toast('Replaced ' + plural(done.places, 'place') + ' on ' + plural(done.pages, 'page') + '.' + linksNote(done), { label: 'Undo', files: done.files, path: done.own ? app.doc?.path : null });
    };
  });
  $('dialog').className = 'wide';
  other.focus();
  look(0);
}
