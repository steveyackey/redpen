const $ = (selector) => document.querySelector(selector);
const form = $('form'), status = $('[role=status]'), button = form.querySelector('button'), old = $('#old');
const asked = new URLSearchParams(location.search);
for (const name of ['repo', 'branch', 'dir']) if (asked.has(name)) form.elements[name].value = asked.get(name);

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
  if (!form.matches(':focus-within')) for (const name of ['repo', 'branch', 'dir']) if (!asked.has(name) && !form.elements[name].value) form.elements[name].value = place[name];
  const close = old.querySelector('button');
  close.textContent = place.changes ? 'Give the changes up…' : 'Close it';
  let sure = !place.changes;
  close.onclick = async () => {
    if (!sure) { sure = true; close.textContent = 'Really delete what is not published'; return; }
    try { await ask('close', { seen: place.seen }); await showOld(); } catch (error) { await showOld(); status.textContent = error.message; }
  };
}
showOld().catch((error) => { status.textContent = error.message; });

navigator.serviceWorker?.addEventListener('message', (event) => { if (button.disabled) status.textContent = event.data; });
form.onsubmit = async (event) => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = 'Starting…';
  // Without this, a browser may delete what is not published when its disk is full.
  navigator.storage?.persist?.().catch(() => {});
  try {
    await ask('open', { ...Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim()])), api: asked.get('api') ?? undefined });
    location.href = '/_redpen/edit';
  } catch (error) { status.textContent = error.message; button.disabled = false; }
};
