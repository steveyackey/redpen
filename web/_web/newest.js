// Replaces an older editor in this browser with the newest one, and then opens the start page. No version keeps this page,
// so it always comes from the web, also where a version is that can't give way by itself. What was written stays.
const status = document.querySelector('[role=status]'), button = document.querySelector('button');
const start = () => location.replace('/_web/');
const stop = (text) => { status.textContent = text; button.hidden = false; };
button.onclick = () => location.reload();

/** What to say when the next step takes long. It goes on all the same. */
let timer;
const within = (ms, text) => { clearTimeout(timer); timer = setTimeout(() => stop(text), ms); };
const SLOW = 'This takes longer than usual. Keep this page open, or check the connection and try again.';

async function newest() {
  within(20000, SLOW);
  const workers = navigator.serviceWorker, all = await workers?.getRegistration();
  if (!all) return start();
  await all.update();
  const newer = all.installing ?? all.waiting;
  if (!newer) return start();
  status.textContent = 'Getting it. Keep this page open…';
  within(60000, SLOW);
  if (newer.state === 'installing') await new Promise((done) => newer.addEventListener('statechange', done, { once: true }));
  if (newer.state === 'redundant') throw new Error('it did not arrive completely');
  newer.addEventListener('statechange', () => { if (newer.state === 'activated') start(); });
  if (newer.state === 'activated') return start();
  // It looks at the other tabs itself, once. An older one may still be busy, such as with a Publish, and the newer one
  // comes when that is done, also under a tab that is opened meanwhile. That tab then says that it is an older one.
  workers.addEventListener('message', ({ data }) => { if (data === 'stay') { clearTimeout(timer); stop('The editor is open in another tab. Close that tab, and try again here.'); } });
  workers.startMessages();
  newer.postMessage('take over');
  within(15000, 'The older editor is still finishing something, such as a Publish. Wait here, and don’t open the editor in another tab.');
}
newest().catch((error) => { clearTimeout(timer); stop(`The newest editor could not be loaded (${error.message}). Check the connection, and try again.`); });
