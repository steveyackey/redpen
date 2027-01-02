// Replaces an older editor in this browser with the newest one, and then opens the start page. No version keeps this page,
// so it always comes from the web, also where a version is that can't give way by itself. What was written stays.
const status = document.querySelector('[role=status]'), button = document.querySelector('button');
const start = () => location.replace('/_web/');
const stop = (text) => { status.textContent = text; button.hidden = false; };
button.onclick = () => location.reload();

async function newest() {
  const workers = navigator.serviceWorker, all = await workers?.getRegistration();
  if (!all) return start();
  await all.update();
  const newer = all.installing ?? all.waiting;
  if (!newer) return start();
  status.textContent = 'Getting it. Keep this page open…';
  if (newer.state === 'installing') await new Promise((done) => newer.addEventListener('statechange', done, { once: true }));
  if (newer.state === 'redundant') throw new Error('it did not arrive completely');
  newer.addEventListener('statechange', () => { if (newer.state === 'activated') start(); });
  if (newer.state === 'activated') return start();
  // It looks at the other tabs itself. An older one may still be busy, such as with a Publish.
  workers.addEventListener('message', ({ data }) => { if (data === 'stay') stop('The editor is open in another tab. Close that tab, and try again here.'); });
  workers.startMessages();
  newer.postMessage('take over');
  setTimeout(() => { if (button.hidden) stop('The older editor is still busy. Close its tabs, wait a moment, and try again here.'); }, 15000);
}
newest().catch((error) => stop(`The newest editor could not be loaded (${error.message}). Check the connection, and try again.`));
