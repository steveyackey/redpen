// Replacing words in all pages. Every place is shown before anything changes, and each can be left out.

const FIELD_NAMES = { title: 'Title', description: 'Description', summary: 'Summary', sidebar_label: 'Sidebar name' };

async function replaceDialog(query) {
  // What is typed in the open page counts too.
  if (!await app.alone(async () => true)) return;
  let pages = [];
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
    const places = chosen().reduce((sum, page) => sum + page.places.length, 0);
    go().textContent = places ? 'Replace ' + plural(places, 'place') : 'Replace';
    go().disabled = !places || !other.value;
    for (const { boxes, all } of pages) {
      const on = boxes.filter((box) => box.checked).length;
      all.checked = on === boxes.length;
      all.indeterminate = on > 0 && on < boxes.length;
    }
  };
  const draw = (answer) => {
    const [from, to] = [words.value, other.value];
    pages = answer.pages.map((page) => {
      const boxes = page.places.map(() => h('input', { type: 'checkbox', checked: true, onchange: count }));
      const all = h('input', { type: 'checkbox', onchange: () => { for (const box of boxes) box.checked = all.checked; count(); } });
      const rows = page.places.map(({ before, after, field }, i) => h('label', {}, boxes[i], h('span', {}, field ? h('small', {}, FIELD_NAMES[field] + ': ') : null, before.trimStart(), h('del', {}, from), to ? h('ins', {}, to) : null, after.trimEnd())));
      return { path: page.path, hash: page.hash, boxes, all, element: h('section', { 'aria-label': page.title }, h('label', { className: 'whole' }, all, h('span', {}, page.title || 'Untitled')), ...rows) };
    });
    list.replaceChildren(...pages.map((page) => page.element));
    const found = answer.pages.reduce((sum, page) => sum + page.places.length, 0);
    const stay = answer.others ? plural(answer.others, found ? 'other place stays' : 'place stays', found ? 'other places stay' : 'places stay') + ' as written, such as code, addresses, and settings.' : '';
    rest.textContent = found || answer.others ? [found ? plural(found, 'place') + ' on ' + plural(pages.length, 'page') + '.' : '', stay].filter(Boolean).join(' ') : 'No page has “' + from + '”. Upper and lower case count.';
    count();
  };
  /** Ask for the places again. Until they are there, nothing can be replaced. */
  const look = (wait = 250) => {
    clearTimeout(timer);
    const turn = ++asked;
    go().disabled = true;
    timer = setTimeout(async () => {
      let answer = { pages: [], others: 0 };
      let problem = null;
      if (words.value.trim()) try { answer = await api('places', { from: words.value, to: other.value }); } catch (error) { problem = error.message; }
      if (turn !== asked || !list.isConnected) return;
      if (words.value.trim() || problem) draw(answer); else { pages = []; list.replaceChildren(); rest.textContent = ''; count(); }
      if (problem) rest.textContent = problem;
    }, wait);
  };
  ask('Replace in all pages', [labelled('Find', words), labelled('Replace with', other), scope, list, rest], 'Replace', async () => {
    const choice = chosen();
    if (!choice.length || !other.value || go().disabled) return 'Choose a place first.';
    go().disabled = true;
    let done;
    try { done = await app.send('replace', { from: words.value, to: other.value, pages: choice }); } catch (error) {
      look(0);
      return error.message;
    }
    if (!done) return 'Something else is changing the site right now. Try again.';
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
