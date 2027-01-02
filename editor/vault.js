// What people copy from Obsidian and other apps for notes that link with [[double brackets]].
//
// Their clipboard has the text as it was typed. The server reads it as Markdown first, so it is known what is code, and
// then the marks of such an app become what they mean here: a link to the page of that name, or a picture. A private
// comment is taken out. What can't be done is said, and stays as it was typed.

/**
 * Where the comments of a text are. Its marks belong together in their order. When one of them can't be the end of a
 * comment, as in `100%% of 50%%` or `${file%%.*}`, nothing says which ones can, and the text has none.
 */
function commentsIn(text) {
  const marks = [...text.matchAll(/%{2,}/g)];
  const found = [];
  for (let i = 0; i + 1 < marks.length; i += 2) {
    const [from, to] = [marks[i].index, marks[i + 1].index + 2];
    if (marks[i][0].length > 2 || marks[i + 1][0].length > 2 || /\d$|\$\{[^}\n]*$/.test(text.slice(Math.max(0, from - 80), from)) || /^[A-Za-z0-9]/.test(text.slice(to, to + 1))) return [];
    found.push({ from, to });
  }
  return found;
}

const WIKI = /!?\[\[(?!\s)([^[\]|\n\u{fffc}]+)(?:\|([^[\]\n]*))?\]\](?!\])/gu;
const PICTURE = /\.(png|jpe?g|gif|webp|avif|svg|bmp|heic|tiff?)$/i;

/** The [[marks]] in a text. Right after a letter or a bracket it is code, as in `rows[[1]]`, unless there is such a page. */
const wikisIn = (text) => [...text.matchAll(WIKI)].filter((mark) => mark[0].startsWith('!') || !/[A-Za-z0-9\]$]/.test(text[mark.index - 1] ?? '') || pageMeant(wikiParts(mark)).length === 1);

/** Whether a text as it was typed has marks that only such an app knows. */
const isVault = (text) => commentsIn(text).length > 0 || wikisIn(text).length > 0;
const marksIn = (text) => (text.match(/%%|\[\[[^\]\n]+\]\]/g) ?? []).length;
/** Whether the HTML that came along shows something else in place of these marks. A page about them shows them too. */
const hidesMarks = (html, text) => marksIn(new DOMParser().parseFromString(html, 'text/html').body.textContent) < marksIn(text);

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
  const pages = new Set(wikisIn(text).map(wikiParts).filter((one) => one.heading && !one.heading.startsWith('^')).map(pageMeant).filter((found) => found.length === 1).map(([doc]) => doc.url));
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
    if (at.closest('pre, code, [data-rp-md], [data-rp-chrome], [data-rp-text]')) { text += '\u{fffc}'; continue; }
    nodes.push({ node, from: text.length });
    text += node.data;
  }
  const place = (at, end) => nodes.find(({ node, from }) => end ? from < at && at <= from + node.length : from <= at && at < from + node.length);
  const range = (from, to) => {
    const [first, final] = [place(from, false), place(to, true)];
    if (!first || !final) return null;
    const found = page.createRange();
    found.setStart(first.node, from - first.from);
    found.setEnd(final.node, to - final.from);
    return found;
  };
  return { text, range };
}

/** Put a line in order from which something was taken out, and take out the line, list, or quote that is empty now. */
function tidyAfter(line, box) {
  for (const gap of line?.querySelectorAll('br') ?? []) {
    let next = gap.nextSibling;
    while (next?.nodeType === 3 && !next.data.trim()) next = next.nextSibling;
    if (!next || next.nodeName === 'BR') gap.remove();
  }
  // The items inside one without words of its own take its place.
  for (let item = line?.closest('li'); item && box.contains(item);) {
    const outer = item.parentElement.closest('li');
    const inner = [...item.children].filter(isList);
    if (inner.length && !hasOwn([...item.childNodes].filter((node) => !inner.includes(node)))) item.replaceWith(...inner.flatMap((list) => [...list.childNodes]));
    item = outer;
  }
  for (let element = line; element && element !== box && box.contains(element) && !element.matches('td, th') && !element.textContent.replace(HOLDERS, '').trim() && !hasThings(element);) {
    const outer = element.parentElement;
    element.remove();
    element = outer;
  }
}

/** Take the comments out of some blocks, and say how many there were. */
function takeComments(box) {
  const { text, range } = wordsAndPlaces(box);
  const numbered = new Set(notePieces(box).map((piece) => noteKey(piece.dataset.rpNote)));
  let count = 0;
  for (let { from, to } of commentsIn(text).reverse()) {
    const ends = range(from, to);
    const lines = [ends.startContainer, ends.endContainer].map((node) => node.parentElement.closest(TEXT_BLOCKS));
    // A row without some of its cells is not a table any more.
    if (lines[0] !== lines[1] && lines.some((line) => line?.closest('tr'))) continue;
    // One of the two spaces around it goes too.
    const isSpace = (at) => /[^\S\n]/.test(text[at] ?? '');
    if (/^\s?$/.test(text[to] ?? '') && isSpace(from - 1)) from -= 1; else if (isSpace(to) && /^\s?$/.test(text[from - 1] ?? '')) to += 1;
    // That space can be in code, which stays.
    (range(from, to) ?? ends).deleteContents();
    count += 1;
    for (const line of lines.reverse()) tidyAfter(line, box);
  }
  // A footnote goes with its number, and the number with its note.
  const left = new Set(notePieces(box).map((piece) => noteKey(piece.dataset.rpNote)));
  for (const note of noteBlocks(box)) {
    const key = noteKey(note.dataset.rpNote);
    const empty = !note.querySelector(TEXT_BLOCKS + ', ' + THINGS);
    if (empty) for (const piece of notePieces(box)) if (noteKey(piece.dataset.rpNote) === key) piece.remove();
    if (empty || numbered.has(key) && !left.has(key)) note.remove();
  }
  return count;
}

/** What a mark shows, with its formatting: its content without the `start` letters before that and the brackets after. */
function shownIn(range, start) {
  const shown = range.cloneContents();
  const cut = (count, last) => {
    const walker = page.createTreeWalker(shown, 4);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of last ? nodes.reverse() : nodes) {
      const some = Math.min(count, node.length);
      node.deleteData(last ? node.length - some : 0, some);
      count -= some;
    }
  };
  cut(start, false);
  cut(2, true);
  return shown;
}

/** Blocks made from a text that was typed in such an app, as this site has them, and what there is to say about it. */
function fromVault(elements, ids) {
  const told = { comments: 0, lost: [], several: [], headings: [], pictures: [] };
  const box = page.createElement('div');
  box.append(...elements);
  told.comments = takeComments(box);
  const words = wordsAndPlaces(box);
  // Headings that are pasted now, or not saved yet, are not on the built page.
  const headingHere = (heading) => [box, root].flatMap((place) => [...place.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]')]).find((one) => wordsOf(one.textContent) === wordsOf(heading))?.id;
  for (const mark of wikisIn(words.text).reverse()) {
    const { embed, target, heading, words: said, shown } = wikiParts(mark);
    const range = words.range(mark.index, mark.index + mark[0].length);
    const own = said && shownIn(range, mark[0].indexOf('|') + 1);
    let made;
    if (embed && PICTURE.test(target)) {
      const file = target.split('/').at(-1);
      const there = app.site.images.find((url) => fold(fileName(url)) === fold(file));
      if (!there) told.pictures.unshift(file);
      // A number is a width in those apps.
      made = newImage(there ?? pictureFrom(file), said && !/^\d+(x\d+)?$/.test(said) ? own.textContent.trim() : nameToAlt(file)).firstChild;
    } else {
      const found = pageMeant({ target });
      if (found.length !== 1) { (found.length ? told.several : told.lost).unshift(target); continue; }
      const id = heading && (!target && headingHere(heading) || ids.get(found[0].url + '#' + wordsOf(heading)));
      if (heading && !id) told.headings.unshift(heading);
      if (!target && !id) continue;
      made = page.createElement('a');
      made.setAttribute('href', (target ? linkTo(found[0]) : '') + (id ? '#' + id : ''));
      made.append(own || shown);
    }
    range.deleteContents();
    range.insertNode(made);
  }
  return { elements: [...box.children], told };
}

/** The address of a picture that is not here yet. */
const pictureFrom = (file) => '/images/' + encodeURIComponent(file);

/** Whether these blocks still have such a mark outside of their code: in their words, or in what they keep unseen. */
function stillHides(elements) {
  const box = page.createElement('div');
  box.append(...elements.map((element) => element.cloneNode(true)));
  for (const code of box.querySelectorAll('pre, code')) code.remove();
  return box.textContent.includes('%%') && wordsAndPlaces(box).text.includes('%%')
    || [...box.querySelectorAll('*')].some((one) => [...one.attributes].some(({ name, value }) => value.includes('%%') && !(name === 'data-rp-md' && /^\s*(`|~~~|\$)/.test(value))));
}

/** A line from such an app for a title, which has no links. */
function titleFromVault(text) {
  const comments = commentsIn(text);
  let line = text;
  for (const { from, to } of comments.reverse()) line = line.slice(0, from) + line.slice(to);
  for (const mark of wikisIn(line).reverse()) line = line.slice(0, mark.index) + wikiParts(mark).shown + line.slice(mark.index + mark[0].length);
  tellVault({ comments: comments.length, hides: line.includes('%%') });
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
