const form = document.querySelector('form'), status = document.querySelector('[role=status]'), button = form.querySelector('button');
const asked = new URLSearchParams(location.search);
for (const name of ['repo', 'branch', 'dir']) if (asked.has(name)) form.elements[name].value = asked.get(name);
navigator.serviceWorker.addEventListener('message', (event) => { if (button.disabled) status.textContent = event.data; });
form.onsubmit = async (event) => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = 'Starting…';
  try {
    await navigator.serviceWorker.register('/sw.js', { type: 'module', scope: '/' });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }));
    const body = JSON.stringify({ ...Object.fromEntries(new FormData(form)), api: asked.get('api') ?? undefined });
    const response = await fetch('/_web/api/open', { method: 'POST', body, headers: { 'X-Redpen-Edit': '1' } });
    const answer = await response.json();
    if (!response.ok) throw new Error(answer.error);
    location.href = '/_redpen/edit';
  } catch (error) { status.textContent = error.message; button.disabled = false; }
};
