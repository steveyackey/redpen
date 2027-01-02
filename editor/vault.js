// What people copy from Obsidian and other apps for notes that link with [[double brackets]].
//
// Their clipboard has the text as it was typed. The server reads it as Markdown first, so it is known what is code, and
// then the marks of such an app become what they mean here: a link to the page of that name, or a picture. A private
// comment is taken out. What can't be done is said, and stays as it was typed.

const COMMENT = /(?<![\p{L}\p{N}%])%%(?!%)(?:(?!%%)[^])*%%(?![\p{L}\p{N}%])/gu;
/** Not a test of a shell, as in `[[ -f notes ]]`, and not a list in a list, as in `rows[['a']]`. */
const WIKI = /(?<![\p{L}\p{N}\]$])!?\[\[(?!\s)([^[\]|\n]+)(?:\|([^[\]\n]*))?\]\](?!\])/gu;
const PICTURE = /\.(png|jpe?g|gif|webp|avif|svg|bmp|heic|tiff?)$/i;

/** Whether a text as it was typed has marks that only such an app knows. */
const isVault = (text) => text.search(COMMENT) >= 0 || text.search(WIKI) >= 0;
const marksIn = (text) => (text.match(/%%|\[\[[^\]\n]+\]\]/g) ?? []).length;
/** Whether the HTML that came along shows something else in place of these marks. A page about them shows them too. */
const hidesMarks = (html, text) => marksIn(new DOMParser().parseFromString(html, 'text/html').body.textContent) < marksIn(text);
/** Whether a comment may be left in a text. */
const mayHide = (text) => /(?<![\p{L}\p{N}%])%%(?!%)|%%[^]*%%/u.test(text);

/** The parts of a mark: what it names, the heading in that, and the words that it shows. */
function wikiParts([all, name, words = '']) {
  const [target, ...inside] = name.split('#').map((part) => part.trim());
  const heading = inside.at(-1) ?? '';
  return { embed: all.startsWith('!'), target, heading, words: words.trim(), shown: words.trim() || [target, heading.replace(/^\^.*/, '')].filter(Boolean).join(', ') || name };
}

/** The pages that go by a name in someone's notes: by their title, or else by their file. */
function pagesCalled(name) {
  const wanted = fold(name.split('/').at(-1).replace(/\.md$/i, '')).trim();
  const docs = app.site.docs.filter((doc) => doc.url);
  const titled = docs.filter((doc) => fold(doc.title).trim() === wanted);
  return titled.length ? titled : docs.filter((doc) => wordsOf(doc.path.split('/').at(-1).replace(/\.md$/, '').replace(/^\d{4}-\d\d-\d\d-/, '')) === wordsOf(wanted));
}
const pageMeant = ({ target }) => target ? pagesCalled(target) : [app.doc];

/** The addresses of the headings that a text links to, from the pages as they are built: "address#words" to an id. */
async function headingsFor(text) {
  const pages = new Set([...text.matchAll(WIKI)].map(wikiParts).filter((one) => one.heading && !one.heading.startsWith('^')).map(pageMeant).filter((found) => found.length === 1).map(([doc]) => doc.url));
  const ids = new Map();
  await Promise.all([...pages].map(async (url) => {
    try {
      const answer = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (!answer.ok) return;
      for (const one of new DOMParser().parseFromString(await answer.text(), 'text/html').querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]')) if (!ids.has(url + '#' + wordsOf(one.textContent))) ids.set(url + '#' + wordsOf(one.textContent), one.id);
    } catch { /* The link leads to the page then, and that is said. */ }
  }));
  return ids;
}

/** The text of some blocks without their code, and where each letter of it is. */
function wordsAndPlaces(box) {
  const nodes = [];
  let text = '';
  let last = null;
  const walker = page.createTreeWalker(box, 5);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const at = node.nodeType === 1 ? node : node.parentElement;
    if (node.nodeName === 'BR') text += '\n';
    if (node.nodeType !== 3) continue;
    const line = at.closest(TEXT_BLOCKS);
    if (last && line !== last) text += '\n\n';
    last = line;
    if (at.closest('pre, code, [data-rp-md], [data-rp-chrome]')) { text += '\u{fffc}'; continue; }
    nodes.push({ node, from: text.length });
    text += node.data;
  }
  const place = (at, end) => nodes.find(({ node, from }) => end ? from < at && at <= from + node.length : from <= at && at < from + node.length);
  const range = (from, to) => {
    const [first, final] = [place(from, false), place(to, true)];
    const found = page.createRange();
    found.setStart(first.node, from - first.from);
    found.setEnd(final.node, to - final.from);
    return found;
  };
  return { text, range };
}

/** Take out a line that has nothing in it any more, and the list or quote that has nothing else. */
function dropBare(element, box) {
  while (element && element !== box && !element.matches('td, th') && !element.textContent.replace(HOLDERS, '').trim() && !hasThings(element)) {
    const outer = element.parentElement;
    element.remove();
    element = outer;
  }
}

/** Blocks made from a text that was typed in such an app, as this site has them, and what there is to say about it. */
function fromVault(elements, ids) {
  const told = { comments: 0, lost: [], several: [], headings: [], pictures: [] };
  const box = page.createElement('div');
  box.append(...elements);
  const comments = wordsAndPlaces(box);
  for (const { 0: all, index } of [...comments.text.matchAll(COMMENT)].reverse()) {
    let [from, to] = [index, index + all.length];
    const taken = comments.range(from, to);
    const [first, final] = [taken.startContainer, taken.endContainer].map((node) => node.parentElement.closest(TEXT_BLOCKS));
    // A row without some of its cells is not a table any more.
    if (first !== final && (first?.closest('tr') || final?.closest('tr'))) continue;
    // One of the two spaces around it goes too.
    const { text } = comments;
    if (/^\s?$/.test(text[to] ?? '')) { if (/[^\S\n]/.test(text[from - 1] ?? '') || text[from - 1] === '\n' && text[from - 2] !== '\n') from -= 1; else if (/[^\S\n]/.test(text[to] ?? '')) to += 1; }
    try { comments.range(from, to).deleteContents(); } catch { taken.deleteContents(); }
    told.comments += 1;
    dropBare(final, box);
    dropBare(first, box);
  }
  const words = wordsAndPlaces(box);
  for (const mark of [...words.text.matchAll(WIKI)].reverse()) {
    const { embed, target, heading, words: said, shown } = wikiParts(mark);
    let made;
    if (embed && PICTURE.test(target)) {
      const file = target.split('/').at(-1);
      const there = app.site.images.find((url) => fold(fileName(url)) === fold(file));
      if (!there) told.pictures.unshift(file);
      // A number is a width in those apps.
      made = newImage(there ?? pictureFrom(file), said && !/^\d+(x\d+)?$/.test(said) ? said : nameToAlt(file)).firstChild;
    } else {
      const found = pageMeant({ target });
      if (found.length !== 1) { (found.length ? told.several : told.lost).unshift(target); continue; }
      const id = heading && ids.get(found[0].url + '#' + wordsOf(heading));
      if (heading && !id) told.headings.unshift(heading);
      if (!target && !id) continue;
      made = page.createElement('a');
      made.setAttribute('href', (target ? linkTo(found[0]) : '') + (id ? '#' + id : ''));
      made.textContent = shown;
    }
    const range = words.range(mark.index, mark.index + mark[0].length);
    range.deleteContents();
    range.insertNode(made);
  }
  return { elements: [...box.children], told };
}

/** The address of a picture that is not here yet. */
const pictureFrom = (file) => '/images/' + encodeURIComponent(file);

/** Whether these blocks may still have a comment outside of their code. */
function stillHides(elements) {
  const box = page.createElement('div');
  box.append(...elements.map((element) => element.cloneNode(true)));
  return mayHide(wordsAndPlaces(box).text) || [...box.querySelectorAll('[data-rp-md]')].some(({ dataset }) => /^\s*(<|\{\{)/.test(dataset.rpMd) && mayHide(dataset.rpMd));
}

/** A line from such an app for a title, which has no links. */
function titleFromVault(text) {
  let comments = 0;
  const line = text.replace(COMMENT, () => { comments += 1; return ''; }).replace(WIKI, (...mark) => wikiParts(mark).shown);
  tellVault({ comments, hides: mayHide(line) });
  return line;
}

/** Say what became of a text from such an app, where it is not what somebody would expect. */
function tellVault({ comments = 0, hides = false, lost = [], several = [], headings = [], pictures = [] }, path) {
  const names = (list) => '“' + [...new Set(list)].join('”, “') + '”';
  const said = [];
  if (comments) said.push('Left out ' + plural(comments, 'private comment') + '.');
  if (hides) said.push('“%%” is still in the text. If it marks a private comment, take that out.');
  if (lost.length) said.push('No page here is called ' + names(lost) + ', so that is not a link.');
  if (several.length) said.push('More than one page is called ' + names(several) + ', so that is not a link.');
  if (headings.length) said.push('No heading there is called ' + names(headings) + '.');
  if (pictures.length) said.push('Still in your notes: ' + names(pictures) + '.');
  if (said.length) toast(said.join(' '), pictures.length ? { label: pictures.length === 1 ? 'Add the picture' : 'Add the pictures', run: () => bringPictures(pictures, path) } : undefined, pictures.length > 0 || hides);
}

/** Let somebody choose the pictures of a text that was pasted, and put each where the text has it. */
function bringPictures(pictures, path) {
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async () => {
    const left = new Set(pictures);
    const other = [];
    const aside = [];
    for (const file of input.files) {
      const name = [...left].find((one) => fold(one) === fold(file.name));
      if (!name) { other.push(file.name); continue; }
      const url = await app.upload(file);
      if (!url) continue;
      const here = app.doc?.path === path && app.mode === 'visual' && !app.opening;
      const places = here ? [...root.querySelectorAll('img')].filter((image) => image.getAttribute('src') === pictureFrom(name)) : [];
      if (!here) left.delete(name);
      if (!places.length) { aside.push('static' + url); continue; }
      for (const image of places) image.setAttribute('src', url);
      left.delete(name);
      changed();
    }
    if (aside.length) toast('Saved as ' + aside.join(', ') + ', but not put on a page: the place for it is not on this page any more.');
    if (other.length) toast('The text has no picture called “' + other.join('”, “') + '”.');
    if (left.size) tellVault({ pictures: [...left] }, path);
  } });
  input.click();
}
