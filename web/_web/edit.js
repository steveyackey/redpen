
// What the editor has more in a browser: its branch can be changed, and another site opened. This is put at the end
// of the editor's own code.
{
  notRunning = 'The browser stopped the editor for a moment. Try again; your text is still here.';
  // Another tab can open another site. Then nothing of this page may be written there.
  const plain = globalThis.fetch;
  globalThis.fetch = async (input, options = {}) => {
    if (typeof input !== 'string' || !input.startsWith('/_redpen/')) return plain(input, options);
    const ask = () => plain(input, { ...options, headers: { ...options.headers, 'X-Redpen-Site': SITE } }), publish = options.method === 'POST' && input.startsWith('/_redpen/api/publish');
    let response;
    try { response = await ask(); } catch (error) {
      // The browser can stop the worker at any moment, and starts it again for the next question.
      const looks = options.method !== 'POST' || publish && !/"(token|bring)"/.test(options.body);
      if (options.signal?.aborted || !looks && !publish) throw error;
      // The commits that were on their way are stored, so the next Publish finds out.
      response = !looks ? Response.json({ result: { end: 'unsure', why: 'The browser stopped the editor in the middle of this, so it may be online or not. Try again: nothing goes online twice.' } }) : await ask();
    }
    if (publish) setTimeout(look);
    return response;
  };
  // The browser stops the worker when it likes, and the stream of news then falls silent without an error.
  const look = async () => { const data = await plain('/_redpen/version').then((response) => response.ok && response.text()).catch(() => null); if (data) outside({ data }); };
  setInterval(() => { if (!document.hidden) look(); }, 10000);
  const request = async (action, body) => {
    const response = await fetch('/_web/api/' + action, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { 'X-Redpen-Edit': '1' } });
    const answer = await response.json();
    if (!response.ok) throw new Error(answer.error);
    return answer;
  };
  // Without an answer there is no list of branches, and no way to another site. On a page that is being left nobody sees this.
  const place = await request('place').catch((error) => {
    toast('The branch can’t be shown, so load this page again. ' + error.message, { label: 'Load again', run: () => location.reload() }, true);
    return new Promise(() => {});
  });
  // Only the page script can show the link back, and only it takes this out of the address again.
  forMe = (address) => app.site.page_script ? address + '#redpen-edit:' + new URLSearchParams({ repo: place.repo, branch: place.branch, ...place.dir ? { dir: place.dir } : {} }) : address;
  const select = h('select', { 'aria-label': 'Branch of ' + place.repo, title: 'Branch of ' + place.repo }, new Option(place.branch));
  const fresh = new Option('New branch…', ' new'), other = new Option('Open another site…', '');
  select.append(fresh, other);
  // A row of its own, as high as every other field, so that a finger hits it too. It takes the place of the plain name.
  const row = h('div', { id: 'branches' }, icon('branch'), select);
  row.style.cssText = 'position: relative; flex: none; margin: 0 .75rem .5rem';
  row.firstChild.style.cssText = 'position: absolute; top: calc(50% - .5rem); left: .5rem; color: var(--muted); pointer-events: none';
  select.style.cssText = 'padding-left: 1.875rem; border-color: var(--line); text-overflow: ellipsis';
  $('branch').style.display = 'none';
  document.querySelector('#sidebar > header').after(row);
  let names = [place.branch];
  request('branches').then(({ branches }) => { names = [place.branch, ...branches]; return fresh.before(...branches.filter((one) => one !== place.branch).map((one) => new Option(one))); }, (error) => toast('The other branches are not in the list. ' + error.message));
  const newBranch = () => {
    const name = h('input', { type: 'text', required: true, placeholder: 'new-look', autocapitalize: 'none', autocomplete: 'off', spellcheck: false, oninput: () => { const at = name.selectionStart; name.value = name.value.replace(/\s/g, '-'); name.setSelectionRange(at, at); } });
    ask('New branch', [labelled('Name', name), h('p', { className: 'muted' }, `It starts as a copy of ${place.branch}, and what you have not published comes along. Publish then goes to the new branch, and ${place.branch} stays as it is.`)], 'Create', async () => {
      if (names.includes(name.value)) return `There is already a branch “${name.value}”. Choose it in the list, or take another name.`;
      // It can't be called off, and what is typed meanwhile would be lost. So the window stays until there is an answer.
      const dialog = $('dialog'), form = name.form, button = form.querySelector('.primary'), stay = () => dialog.showModal();
      form.inert = true;
      button.textContent = 'Creating…';
      dialog.addEventListener('close', stay);
      try {
        if (!await app.save()) throw new Error('The page is not saved, so no branch was made.');
        await request('branch', { make: name.value, id: SITE });
        location.reload();
        await new Promise(() => {});
      } catch (error) {
        dialog.removeEventListener('close', stay);
        form.inert = false;
        button.textContent = 'Create';
        name.focus();
        return error.message;
      }
    });
  };
  select.onchange = async () => {
    const wanted = select.value;
    select.value = place.branch;
    if (!wanted) { location.href = '/_web/'; return; }
    if (wanted === fresh.value) return newBranch();
    select.disabled = true;
    try {
      if (!await app.save()) throw new Error('The page is not saved, so the branch is still the same.');
      await request('branch', { branch: wanted });
      location.href = '/_redpen/edit';
    } catch (error) { toast(error.message); select.disabled = false; }
  };
  if (!place.signed) toast('You can look around and write, but not publish: you are not signed in to GitHub.');
  if (place.notes.length) toast('These links are not followed here, so what needs them can be missing: ' + place.notes.join(', '));
}
