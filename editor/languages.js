// Translations: the language that is listed, starting a translation, and the original beside it.

const languageName = (code) => app.site.languages.find((one) => one.code === code)?.name ?? code;
/** What addresses of a file's language start with. */
const languageAt = (path) => app.site.languages.find((one) => one.code === (whereIs(path)?.language ?? ''))?.at ?? '';
/** The address of a page below the site, with its language. */
const addressOf = (doc) => doc?.url ? languageAt(doc.path) + doc.url : '';

function drawLanguage() {
  const { languages } = app.site;
  const button = $('language');
  button.hidden = !languages.length;
  if (languages.length) button.firstElementChild.textContent = languageName(app.language);
}

$('language').onclick = () => openMenu(app.site.languages.map(({ code, name }, i) => ({ label: name, hint: i ? '' : 'Main', run: () => { if (code !== app.language) chooseLanguage(code); } })), $('language').getBoundingClientRect());

/** Copy the original to `path`, where its translation belongs, and open that. */
async function translate(path, title) {
  const language = languageName(whereIs(path)?.language);
  const done = await arrange('translate', { path }, () => 'Started “' + title + '” in ' + language + ', as a draft with the text of the original.');
  if (done) await app.open(done.path);
}

/** Someone chose a page that the listed language does not have. */
function askTranslate({ path, title }) {
  const language = languageName(app.language);
  const main = languageName('');
  const from = document.activeElement;
  ask('“' + title + '” is not in ' + language + ' yet.', [h('p', { className: 'muted' }, 'A translation starts as a draft with the text of the original, for you to write over.')], 'Translate this page',
    () => () => { translate(path, title); }, { other: ['Open in ' + main, () => app.open(inPlace(path, { language: '' }))] });
  $('dialog').addEventListener('close', () => { if (from?.isConnected) from.focus(); }, { once: true });
}

/** What the details show about the page in every language. */
function languageRows(doc) {
  // Only an original can be translated.
  const rows = doc.languages.filter((one) => one.state !== 'missing' || (one.code && doc.languages[0].state !== 'missing')).map((one) => {
    if (one.path === doc.path) return h('p', { className: 'page', 'aria-current': 'page' }, h('span', {}, one.name));
    if (one.state !== 'missing') return h('a', { className: 'page', href: linkOf(one.path) }, h('span', {}, one.name), one.state ? h('small', {}, words(one.state)) : null);
    return h('button', { className: 'page', 'aria-label': 'Translate into ' + one.name, onclick: () => translate(one.path, doc.original?.title ?? titleOf(doc.path)) }, h('span', {}, one.name), h('small', {}, 'Translate'));
  });
  return h('section', { className: 'languages' }, h('h2', {}, 'Languages'), ...rows,
    doc.original ? toggle('Show ' + doc.original.language + ' beside the page', beside(), (on) => { localStorage.setItem('redpen.beside', on ? 'on' : 'off'); drawOriginal(); }) : null);
}

/** Whether the original has another text than the one this translation was made from, also while that is not saved. */
function isOutdated(doc) {
  const from = doc?.fields.translation_of;
  return !!from && !!doc.original && !doc.original.old && String(from) !== doc.original.hash;
}

/** The writer has brought the translation up to date with the text of the original that is on the screen. */
function upToDate() {
  app.set('translation_of', app.doc.original.hash);
  drawAbove();
  say('The translation counts as up to date.');
}

// ---- The original beside its translation -----------------------------------

/** Without a choice, it is there where both have room. */
const beside = () => (localStorage.getItem('redpen.beside') ?? (innerWidth >= 1400 ? 'on' : 'off')) === 'on';
/** What the frame with the original shows. */
let original = '';

/**
 * For a page in a frame that only shows it. The frame may not open windows, so a link for a new window does nothing.
 * Safari calls no listeners in a frame without scripts.
 */
function linksLeadNowhere(shown) {
  // Chrome asks the base only for links in HTML, not for those in an SVG.
  for (const element of shown.querySelectorAll('a, area, [target]')) element.setAttribute('target', '_blank');
  shown.head.append(h('base', { target: '_blank' }));
}

function drawOriginal() {
  const { doc } = app;
  const box = $('original');
  const view = $('original-page');
  const on = !!doc?.original && beside();
  box.hidden = !on;
  if (!on) return;
  $('original-title').textContent = doc.original.language;
  // It marks what changed as the file of the translation has it, so that counts here, and not what isn't saved yet.
  const wanted = [doc.path, doc.original.hash, doc.languages.find((one) => one.path === doc.path)?.state].join('\n');
  if (original === wanted) return;
  const same = original.split('\n')[0] === doc.path;
  const top = same ? view.contentWindow.scrollY : 0;
  original = wanted;
  view.title = doc.original.title + ', ' + doc.original.language;
  view.onload = () => {
    if (original !== wanted) return;
    view.contentWindow.scrollTo(0, top);
    linksLeadNowhere(view.contentDocument);
  };
  // Setting `src` would add a step to the browser's history.
  view.contentWindow.location.replace(location.origin + '/_redpen/edit/original?path=' + encodeURIComponent(doc.path));
}

$('original-close').append(icon('close'));
$('original-close').onclick = () => {
  localStorage.setItem('redpen.beside', 'off');
  drawOriginal();
  drawDetails();
  (app.mode === 'visual' ? frame : $('source')).focus();
};
