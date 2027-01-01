const $ = (selector) => document.querySelector(selector);
const form = $('form'), status = $('[role=status]'), button = form.querySelector('button:not([type])'), old = $('#old');
// Signing in leads to GitHub and back. What the address asked for waits here.
const query = new URLSearchParams(location.search), end = query.get('signin');
const asked = end ? new URLSearchParams(sessionStorage.getItem('asked') ?? '') : query, api = asked.get('api') ?? undefined;
if (end) history.replaceState(null, '', location.pathname + (asked.size ? '?' + asked : ''));
const ENDS = { old: 'That sign-in took too long, or began in another window. Try again.', refused: 'You did not let redpen in at GitHub, so you are not signed in.', failed: 'GitHub did not accept this sign-in. Try again.', lost: 'GitHub did not answer, so you are not signed in. Try again.' };
for (const name of ['repo', 'branch', 'dir']) if (asked.has(name)) form.elements[name].value = asked.get(name);
form.querySelector('details').open = asked.has('branch') || asked.has('dir');

/** The worker that answers in the place of `redpen edit`. */
const ready = (async () => {
  if (!navigator.serviceWorker) throw new Error('This browser can’t run the editor here. A private window is often the reason.');
  await navigator.serviceWorker.register('/sw.js', { type: 'module', scope: '/' });
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) await new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }));
})();
const ask = async (action, body) => {
  await ready;
  const response = await fetch('/_web/api/' + action, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { 'X-Redpen-Edit': '1' } });
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.error);
  return answer;
};

/** The site that is open in this browser already. */
async function showOld() {
  const place = await ask('place');
  old.hidden = !place.open;
  if (!place.open) return;
  const changes = place.changes === 1 ? '1 file is not published yet.' : place.changes ? place.changes + ' files are not published yet.' : 'Everything is published.';
  old.querySelector('p').textContent = `${place.repo}, branch ${place.branch}. ${changes}`;
  // Not under the hands of somebody who began to type.
  if (!form.matches(':focus-within') && !asked.has('repo') && !form.elements.repo.value) for (const name of ['repo', 'branch', 'dir']) form.elements[name].value = place[name];
  const close = old.querySelector('button');
  close.textContent = place.changes ? 'Give the changes up…' : 'Close it';
  let sure = !place.changes;
  close.onclick = async () => {
    if (!sure) { sure = true; close.textContent = 'Really delete what is not published'; return; }
    try { await ask('close', { seen: place.seen }); await showOld(); } catch (error) { await showOld(); status.textContent = error.message; }
  };
}
const oldShown = showOld().catch((error) => { status.textContent = error.message; });

/** Sign in, or choose a repository. Where the editor runs without its sign-in, a token is pasted. */
async function showAccount() {
  const { signin, signed, install, repositories, why } = await ask('account', { api });
  $('#in').hidden = !signin || signed;
  $('#signed').hidden = !signed;
  $('#token').hidden = signin;
  form.hidden = signin && !repositories;
  $('#more').hidden = !signed;
  $('#again').hidden = !signed || !!repositories;
  status.textContent = why ?? '';
  if (!repositories) return;
  $('#more a').href = install;
  const before = form.elements.repo, select = before.localName === 'select' ? before : document.createElement('select');
  const { names, why: missing } = repositories, wanted = before.value || asked.get('repo') || '', has = names.includes(wanted);
  Object.assign(select, { name: 'repo', required: true });
  select.replaceChildren(new Option(names.length ? 'Choose one' : 'None yet', ''), ...names.map((one) => new Option(one)));
  select.value = has ? wanted : names.length === 1 ? names[0] : '';
  // The branch and the folder are those of another site.
  select.onchange = () => { form.elements.branch.value = form.elements.dir.value = ''; };
  if (wanted && !has) select.onchange();
  if (select !== before) before.replaceWith(select);
  // What the address asked for is not left out without a word.
  status.textContent = [missing, asked.get('repo') === wanted && wanted && !has && `redpen can’t open ${wanted}. Choose it at GitHub with the link above, or sign in as somebody who may change it.`].filter(Boolean).join(' ');
}
const failed = (error) => { status.textContent = error.message; };
/** A Publish ends as the person who began it, so signing out waits for it. */
const leave = async (then) => { status.textContent = $('#signed').hidden ? 'Going to GitHub…' : 'Signing out. What is going online now comes first…'; try { await ask('out', {}); then(); } catch (error) { failed(error); } };
$('#in button').onclick = () => leave(() => { sessionStorage.setItem('asked', asked); location.href = '/auth/start'; });
$('#out').onclick = () => leave(() => { location.href = '/_web/'; });
const accountShown = () => showAccount().catch((error) => { failed(error); $('#again').hidden = false; });
$('#again').onclick = accountShown;
// Somebody may come back from GitHub with another repository.
oldShown.then(accountShown).then(() => {
  if (ENDS[end]) status.textContent = ENDS[end];
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#signed').hidden && !button.disabled) accountShown(); });
});

navigator.serviceWorker?.addEventListener('message', (event) => { if (button.disabled) status.textContent = event.data; });
form.onsubmit = async (event) => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = 'Starting…';
  // Without this, a browser may delete what is not published when its disk is full.
  navigator.storage?.persist?.().catch(() => {});
  try {
    await ask('open', { ...Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim()])), api });
    location.href = '/_redpen/edit';
  } catch (error) { status.textContent = error.message; button.disabled = false; }
};
