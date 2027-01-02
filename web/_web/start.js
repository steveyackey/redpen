const $ = (selector) => document.querySelector(selector);
const form = $('form'), status = $('#said p'), button = form.querySelector('button:not([type])'), old = $('#old'), list = $('#list'), find = $('#find'), bar = $('progress');
/** A small element. What GitHub says is only ever text. */
const h = (tag, props, ...inside) => { const one = Object.assign(document.createElement(tag), props); one.append(...inside); return one; };
const icon = (name) => { const svg = $('#old svg').cloneNode(true); svg.firstElementChild.setAttribute('href', '#' + name); return svg; };
/** Say what happens, or with `wrong` what did not. */
const say = (text, wrong = false) => { status.textContent = text; $('#said').classList.toggle('wrong-way', wrong && !!text); };
const failed = (error) => say(error.message, true);
// Signing in leads to GitHub and back. What the address asked for waits here.
const query = new URLSearchParams(location.search), end = query.get('signin');
const asked = end ? new URLSearchParams(sessionStorage.getItem('asked') ?? '') : query, api = asked.get('api') ?? undefined;
if (end) history.replaceState(null, '', location.pathname + (asked.size ? '?' + asked : ''));
/** `why` is what GitHub answered when the sign-in asked it for a token, and 0 when nothing whole came in time. */
const notSigned = (why) => 'You are not signed in: ' + (why === '429' ? 'GitHub refuses the editor’s server for a moment. Try again in a minute.'
  : /^[3-5]\d\d$/.test(why) ? `GitHub answered with error ${why}. Try again in a few minutes.` : /^2\d\d$/.test(why) ? 'GitHub gave an answer that redpen does not understand. Try again.' : 'GitHub did not answer, or not completely. Try again.');
const ENDS = { old: 'That sign-in took too long, or began in another window. Try again.', refused: 'You did not let redpen in at GitHub, so you are not signed in.', failed: 'GitHub did not accept this sign-in. Try again.', lost: notSigned(query.get('why')) };
const details = form.querySelector('details'), branch = form.elements.branch, make = form.elements.make, NEW = ' new';
/** Whose branches are in the list, or on their way. */
let known = {};
/** The list of branches, of which at first only the chosen one is known. '' is the default one, while its name is not. */
const showBranches = (chosen, main = '', names = []) => {
  chosen ||= main;
  const others = names.filter((name) => name !== main);
  if (![main, NEW, ...others].includes(chosen)) others.unshift(chosen);
  branch.replaceChildren(new Option(main ? main + ' (default)' : 'Default branch', main), ...others.map((name) => new Option(name)), ...main ? [new Option('New branch…', NEW)] : []);
  branch.value = chosen;
  if (main) $('#make small').textContent = `It starts as a copy of ${main}.`;
  $('#unlisted').hidden = true; $('#unlisted').textContent = '';
  newBranch();
};
const newBranch = () => { const is = branch.value === NEW; $('#make').hidden = make.disabled = !is; if (!is) make.value = ''; free(); button.textContent = is ? 'Create and open' : 'Open'; };
/** A name that is taken already is no new branch. */
const free = () => make.setCustomValidity([...branch.options].some((one) => one.value === make.value) ? `There is already a branch “${make.value}”. Choose it in the list, or take another name.` : '');
/** The branch and the folder of a site. */
const fill = ({ branch = '', dir = '' } = {}) => { known = {}; showBranches(branch ?? ''); form.elements.dir.value = dir ?? ''; };
if (asked.has('repo')) form.elements.repo.value = asked.get('repo');
fill({ branch: asked.get('branch'), dir: asked.get('dir') });
details.open = asked.has('branch') || asked.has('dir');

/** Look for a newer editor, and load this page again with it, unless somebody did something here already or another tab is open. */
let touched = !!end, chose = false;
for (const name of ['pointerdown', 'keydown', 'input']) addEventListener(name, () => { touched = chose = true; }, { once: true });
function newest(worker) {
  const wait = (newer) => newer?.addEventListener('statechange', () => { if (newer.state === 'installed' && !touched) location.reload(); });
  worker.addEventListener('updatefound', () => wait(worker.installing));
  // The browser looks for one by itself when this page is loaded, and can have begun, or be done, before this script runs.
  wait(worker.installing);
  if (worker.waiting && !touched && performance.getEntriesByType('navigation')[0]?.type !== 'reload') location.reload();
  worker.update().catch(() => {});
}

/** The worker that answers in the place of `redpen edit`. */
const ready = (async () => {
  if (!navigator.serviceWorker) throw new Error('This browser can’t run the editor here. A private window is often the reason.');
  const worker = await navigator.serviceWorker.register('/sw.js', { type: 'module', scope: '/' });
  if (navigator.serviceWorker.controller) newest(worker);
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

/** The repository that is chosen in the list, or typed where there is none. */
const chosen = () => ($('#typed input') ?? list.querySelector('[name=repo]:checked'))?.value ?? '';
/** What there is to open: the site of before, or a list, or nothing yet. */
const layout = () => { $('#sites').hidden = old.hidden && form.hidden && $('#again').hidden; };

/** The page that the address asks for, from the link that authors see on their site, and why it can't be shown. */
let wanted = asked.get('page'), missing = '';
/** Go to the editor, with that page. */
async function enter({ repo, branch }) {
  touched = true;
  const page = wanted;
  wanted = null;
  let source = '';
  if (page && repo === asked.get('repo')) {
    // A link may come from anyone, so it can name a page of the site and nothing else.
    let at;
    try { at = new URL(page, location.origin); } catch {}
    if (page.startsWith('/') && at?.origin === location.origin && !/^\/(_web|_redpen|auth)\//.test(at.pathname)) source = (await fetch(at.pathname)).headers.get('X-Redpen-Source');
    if (!source) { missing = `The page ${page} has no file of its own in ${repo}${branch ? ` (${branch})` : ''}. It may have another address there.`; throw new Error(missing); }
  }
  // Back leads to where the link was, and not through this page into the editor again.
  location.replace('/_redpen/edit' + (source && '#' + source));
}

/** The site that is open in this browser already. */
let place = { open: false };
async function showOld() {
  place = await ask('place');
  $('#version').textContent = 'Version ' + place.version;
  old.hidden = !place.open;
  $('#list-name').textContent = place.open ? 'Open another site' : 'Open a site';
  layout();
  if (!place.open) return;
  if (wanted && place.repo === asked.get('repo') && [place.branch, ''].includes(asked.get('branch') ?? '') && place.dir === (asked.get('dir') ?? '')) await enter(place).catch(failed);
  old.querySelector('h2').textContent = place.repo;
  old.querySelector('.branch span').textContent = place.branch;
  const state = old.querySelector('.state');
  state.textContent = place.changes === 1 ? '1 file is not published yet.' : place.changes ? place.changes + ' files are not published yet.' : 'Everything is published.';
  state.classList.toggle('waits', !!place.changes);
  // Not under the hands of somebody who began to type.
  if (!form.matches(':focus-within') && !asked.has('repo') && $('#typed input')?.value === '') { form.elements.repo.value = place.repo; fill(place); }
  const close = $('#close'), keep = $('#keep'), really = $('#really');
  const asks = (is) => { close.hidden = is; keep.hidden = really.hidden = !is; };
  const give = async () => { try { await ask('close', { seen: place.seen }); await showOld(); } catch (error) { await showOld(); failed(error); } };
  close.textContent = place.changes ? 'Give the changes up…' : 'Close it';
  asks(false);
  close.onclick = () => {
    if (!place.changes) return give();
    asks(true);
    // Who clicks twice, or holds a key, has not read the question.
    really.disabled = true;
    setTimeout(() => { really.disabled = false; }, 700);
    keep.focus();
  };
  keep.onclick = () => { asks(false); close.focus(); };
  really.onclick = give;
}
const oldShown = showOld().catch(failed);

const day = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const since = (time) => { const days = Math.round((new Date(time).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return days > -7 ? day.format(Math.min(days, 0), 'day') : days > -30 ? day.format(Math.round(days / 7), 'week') : days > -365 ? day.format(Math.round(days / 30.4), 'month') : day.format(Math.round(days / 365), 'year'); };

/** The branch, the folder, and the button to open it stand below the chosen repository. */
function choose() {
  const row = list.querySelector('li:has([name=repo]:checked)');
  $('#open').hidden = !row;
  if (row) row.append($('#open'));
  loadBranches();
}
/** Ask GitHub for the branches, once somebody looks at them. */
async function loadBranches() {
  const repo = chosen().trim();
  // Nothing is asked in the name of nobody while it is not known yet who is signed in.
  if (!details.open || form.hidden || button.disabled || known.repo === repo || !repo.includes('/')) return;
  const mine = known = { repo }, wait = new Option('Loading the branches…', '');
  wait.disabled = true;
  if (branch.value !== NEW) branch.append(wait);
  $('#unlisted').hidden = true; $('#unlisted').textContent = '';
  try {
    const { main, branches } = await ask('choices', { api, repo, token: form.elements.token.value.trim() });
    // While a site opens, the form stays as it was sent.
    if (known === mine) { if (button.disabled) known = {}; else showBranches(branch.value, main, branches); }
  } catch (error) {
    if (known === mine) {
      known = {};
      // It is said once: opening the site may have failed for the same reason, or is about to say so.
      if (!button.disabled && status.textContent !== error.message) { $('#unlisted').textContent = 'The other branches are not in the list. ' + error.message; $('#unlisted').hidden = false; }
    }
  }
  wait.remove();
}
details.ontoggle = loadBranches;
branch.onchange = () => { newBranch(); if (!make.disabled) make.focus(); };
// Git allows no spaces in the name of a branch.
make.oninput = () => { const at = make.selectionStart; make.value = make.value.replace(/\s/g, '-'); make.setSelectionRange(at, at); free(); };
$('#typed input').onchange = () => { known = {}; showBranches(''); loadBranches(); };
form.elements.token.onchange = () => { known = {}; loadBranches(); };
/** Only the repositories with these words. The chosen one stays, because its button to open it is there. */
function filter() {
  const words = find.value.toLowerCase().split(/\s+/).filter(Boolean);
  let some = false;
  for (const row of list.children) { const fits = words.every((word) => row.dataset.name.includes(word)); row.classList.toggle('fits', fits); some ||= fits; row.hidden = !fits && !row.querySelector('[name=repo]:checked'); }
  list.hidden = ![...list.children].some((row) => !row.hidden);
  $('#none').hidden = some;
  if (!some) $('#none').textContent = list.children.length ? `No repository has “${find.value.trim()}” in its name.` : 'None yet. Choose at GitHub which repositories redpen can open, and come back.';
}
find.oninput = filter;
find.onkeydown = (event) => {
  if (event.key !== 'Enter') return;
  // Enter takes the first one, and doesn’t open what was chosen before.
  event.preventDefault();
  const first = list.querySelector('.fits [name=repo]');
  if (!first?.checked) first?.click();
  first?.focus();
};

let listed = '';
/** The repository that the address asked for, until it is there or another one is chosen. */
let pending = asked.get('repo') ?? '';
function showList(sites) {
  // Who comes back to this page finds it as it was.
  const now = JSON.stringify(sites);
  if (now === listed) return;
  const before = chosen(), at = list.contains(document.activeElement) ? document.activeElement : null, caret = at?.type === 'text' ? [at.selectionStart, at.selectionEnd] : null;
  listed = now;
  $('#typed')?.remove();
  form.append($('#open'));
  list.replaceChildren(...sites.map(({ name, closed, pushed }) => {
    const [owner, repo] = name.split('/');
    const row = h('li', {}, h('label', {}, h('input', { type: 'radio', name: 'repo', value: name, required: true }),
      h('span', {}, h('b', {}, repo), h('small', {}, ...closed ? [icon('lock')] : [], owner, ...closed ? [' · Private'] : [])),
      ...pushed ? [h('time', { dateTime: pushed, title: 'Last change at GitHub' }, since(pushed))] : []));
    row.dataset.name = name.toLowerCase();
    return row;
  }));
  const has = (name) => sites.some((one) => one.name === name);
  // The only one is chosen by itself, but not in the place of another that was asked for.
  const take = has(pending) ? pending : has(before) ? before : sites.length === 1 && !place.open && !pending ? sites[0].name : '';
  // The branch and the folder are those of another site.
  if (take && take === pending) { if (take !== before) fill({ branch: asked.get('branch'), dir: asked.get('dir') }); pending = ''; } else if (before ? take !== before : place.open) fill();
  const radio = [...list.querySelectorAll('[name=repo]')].find((one) => one.value === take);
  if (radio) radio.checked = true;
  find.hidden = sites.length < 7;
  if (find.hidden) find.value = '';
  choose(); filter();
  // Who writes in a field goes on there.
  if (caret) { at.focus(); at.setSelectionRange(...caret); } else if (at) (at.name === 'repo' ? radio : at)?.focus();
}
list.onchange = (event) => {
  if (event.target.name !== 'repo') return;
  pending = '';
  fill(place.open && chosen() === place.repo ? place : {});
  choose(); filter(); say('');
};

let told = '';
/** What the account has to say, only when it is new: it is asked again whenever somebody comes back to this page. */
const tell = (text) => { if (text !== told) say(told = text, true); };
/** Sign in, or choose a repository. Where the editor runs without its sign-in, a token is pasted. */
async function showAccount() {
  const { signin, signed, install, repositories, person, why } = await ask('account', { api });
  // A site opens meanwhile, and this page ends.
  if (button.disabled) return;
  $('#wait').hidden = true;
  $('#in').hidden = !signin || signed;
  $('#signed').hidden = !signed;
  $('#token').hidden = signin;
  form.hidden = signin && !repositories;
  $('#more').hidden = !signed;
  $('#again').hidden = !signed || !!repositories;
  layout();
  loadBranches();
  $('#who').replaceChildren();
  if (person) {
    const picture = h('img', { alt: '', width: 28, height: 28 });
    picture.onerror = () => picture.remove();
    if (person.picture) picture.src = person.picture;
    $('#who').replaceChildren(...person.picture ? [picture] : [], h('span', {}, person.name));
  }
  if (!repositories) { tell([missing, why].filter(Boolean).join(' ')); return; }
  $('#more').href = install;
  showList(repositories.sites);
  // What the address asked for is not left out without a word.
  tell([missing, wanted && place.open && chosen() === asked.get('repo') && `Press Open to edit ${wanted}. That closes ${place.repo} (${place.branch}), which is open now`, ...repositories.why, pending && `redpen can’t open ${pending}. Choose it at GitHub with the link above, or sign in as somebody who may change it.`].filter(Boolean).map((one) => /[.!?]$/.test(one) ? one : one + '.').join(' '));
  // Who wants to edit one page has nothing more to choose, as long as nothing is open and nobody began to choose.
  if (wanted && !chose && !place.open && repositories.sites.some((one) => one.name === asked.get('repo')) && chosen() === asked.get('repo')) { chose = true; form.requestSubmit(); }
}
/** A Publish ends as the person who began it, so signing out waits for it. */
const leave = async (then) => { say($('#signed').hidden ? 'Going to GitHub…' : 'Signing out. What is going online now comes first…'); try { await ask('out', {}); then(); } catch (error) { failed(error); } };
$('#in button').onclick = () => leave(() => { sessionStorage.setItem('asked', asked); if (wanted) location.replace('/auth/start'); else location.href = '/auth/start'; });
$('#out').onclick = () => leave(() => { location.href = '/_web/'; });
const accountShown = () => showAccount().catch((error) => { if (button.disabled) return; $('#wait').hidden = true; $('#again').hidden = false; layout(); tell(error.message); });
$('#again').onclick = accountShown;
// Somebody may come back from GitHub with another repository.
oldShown.then(accountShown).then(() => {
  if (ENDS[end]) say(ENDS[end], true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#signed').hidden && !button.disabled) accountShown(); });
});

// Safari brings a page back as it was left, here in the middle of opening a site.
addEventListener('pageshow', ({ persisted }) => { if (persisted) location.reload(); });

/** While a site opens, nothing else can be chosen. */
const busy = (is) => { button.disabled = form.inert = is; bar.hidden = !is; bar.removeAttribute('value'); if (is) button.textContent = 'Opening…'; else { newBranch(); loadBranches(); } };
navigator.serviceWorker?.addEventListener('message', ({ data }) => {
  if (!button.disabled) return;
  say(data);
  const [, done, all] = data.match(/(\d+) of (\d+)/) ?? [];
  if (all) { bar.max = all; bar.value = done; }
});
form.onsubmit = async (event) => {
  event.preventDefault();
  const asks = { ...Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim()])), api };
  // Who sees “Default branch” chosen means that one, and not the one that is open.
  if (!asks.make && !asks.branch && details.open) asks.main = true;
  if (asks.make) asks.branch = '';
  busy(true);
  $('#unlisted').hidden = true; $('#unlisted').textContent = '';
  say('Starting…');
  // Without this, a browser may delete what is not published when its disk is full.
  navigator.storage?.persist?.().catch(() => {});
  try {
    await ask('open', asks);
    await enter(asks);
  } catch (error) { await showOld().catch(() => {}); busy(false); failed(error); button.focus({ preventScroll: true }); }
};
