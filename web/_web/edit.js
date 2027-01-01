
// What the editor has more in a browser: its branch can be changed, and another site opened. This is put at the end
// of the editor's own code.
{
  // Another tab can open another site. Then nothing of this page may be written there.
  const plain = globalThis.fetch;
  globalThis.fetch = async (input, options = {}) => {
    if (typeof input !== 'string' || !input.startsWith('/_redpen/')) return plain(input, options);
    const response = await plain(input, { ...options, headers: { ...options.headers, 'X-Redpen-Site': SITE } });
    if (options.method === 'POST' && input.startsWith('/_redpen/api/publish')) setTimeout(look);
    return response;
  };
  // The browser stops the worker when it likes, and the stream of news then falls silent without an error.
  const look = async () => { const response = await plain('/_redpen/version').catch(() => null); if (response?.ok) outside({ data: await response.text() }); };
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
  select.style.cssText = 'max-width: 100%; width: auto; height: auto; min-height: 0; padding: 0; line-height: 1.25; border: 0; background: transparent; color: inherit; font-size: .75rem';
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
  if (!place.signed) toast('You can look around and write, but not publish: this site was opened without an access token.');
  if (place.notes.length) toast('These links are not followed here, so what needs them can be missing: ' + place.notes.join(', '));
}
