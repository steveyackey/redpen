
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
  const ask = async (action, body) => {
    const response = await fetch('/_web/api/' + action, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { 'X-Redpen-Edit': '1' } });
    const answer = await response.json();
    if (!response.ok) throw new Error(answer.error);
    return answer;
  };
  const place = await ask('place');
  const select = h('select', { 'aria-label': 'Branch of ' + place.repo, title: 'Branch of ' + place.repo }, new Option(place.branch));
  const other = new Option('Open another site…', '');
  // Chrome moves the text in by 4 px. It begins where the name above begins.
  select.style.cssText = 'display: block; max-width: calc(100% + .25rem); margin-left: -.25rem; width: auto; height: auto; min-height: 0; padding: 0; line-height: 1.25; border: 0; background: transparent; color: inherit; font-size: .75rem';
  select.append(other);
  // The name of the branch stays where it is; the list lies in its place.
  const name = $('branch');
  name.after(select);
  name.style.display = 'none';
  ask('branches').then(({ branches }) => other.before(...branches.filter((one) => one !== place.branch).map((one) => new Option(one))), (error) => toast('The other branches are not in the list. ' + error.message));
  select.onchange = async () => {
    const wanted = select.value;
    select.value = place.branch;
    if (select.selectedOptions[0] && !wanted) { location.href = '/_web/'; return; }
    select.disabled = true;
    try {
      if (!await app.save()) throw new Error('The page is not saved, so the branch is still the same.');
      await ask('branch', { branch: wanted });
      location.href = '/_redpen/edit';
    } catch (error) { toast(error.message); select.disabled = false; }
  };
  if (!place.signed) toast('You can look around and write, but not publish: you are not signed in to GitHub.');
  if (place.notes.length) toast('These links are not followed here, so what needs them can be missing: ' + place.notes.join(', '));
}
